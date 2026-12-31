//! Farbtrennung (Modus „Farben“) für Pic2Laser: alle Schleifen über Pixel und Farbfächer.
//!
//! Ablauf und Farblogik (Garnpalette, Bearbeitungen, Namen) stehen in src/renderer/colors.js; hier
//! laufen Histogramm, k-Means, Einfärben, Glätten, Kleinstflächen und die Überlappung der Ebenen.
//!
//! Schnittstelle ohne wasm-bindgen: begin(…) legt die Puffer an, JavaScript schreibt über die …_ptr-
//! Funktionen hinein und ruft die Schritte der Reihe nach auf, end() gibt alles frei. Zahlen gehen
//! über io_ptr() (f64) hin und zurück. Zeiger erst nach dem letzten Aufruf holen, der Speicher belegt:
//! Wächst der WASM-Speicher, sind alte Ansichten ungültig.
//!
//! WICHTIG: Die Reihenfolge der Gleitkomma-Schritte bestimmt das Ergebnis (letzte Stellen, Gleichstände).

mod cluster;
mod labels;

use cluster::Cluster;

pub const EMPTY: u8 = 255; // transparent / freigestellt / weggelassen
const BITS: u32 = 6; // Auflösung des Histogramms je Kanal
pub const SHIFT: u32 = 8 - BITS;
pub const BINS: usize = 1 << (3 * BITS);
pub const MAX_COLORS: usize = 24;
const IO: usize = 1024;

pub struct State {
    w: usize,
    h: usize,
    px: Vec<u32>,
    opaque: Vec<u8>,
    labels: Vec<u8>,
    keep: Vec<u8>,
    mask: Vec<u8>,
    io: Vec<f64>,
    lin: [f64; 256],
    clu: Cluster,
    bin_label: Vec<u8>,
    grow: labels::Grow,
    rank: [i32; 256],
}

static mut STATE: Option<State> = None;

#[allow(static_mut_refs)]
fn st() -> &'static mut State {
    // Ein Worker, ein Aufruf nach dem anderen – es gibt nie zwei gleichzeitige Zugriffe
    unsafe {
        STATE.get_or_insert_with(|| State {
            w: 0,
            h: 0,
            px: Vec::new(),
            opaque: Vec::new(),
            labels: Vec::new(),
            keep: Vec::new(),
            mask: Vec::new(),
            io: vec![0.0; IO],
            lin: [0.0; 256],
            clu: Cluster::default(),
            bin_label: Vec::new(),
            grow: labels::Grow::default(),
            rank: [-1; 256],
        })
    }
}

/// Fach eines Pixels (R im untersten Byte).
#[inline(always)]
pub fn bin_key(v: u32) -> usize {
    ((((v & 255) >> SHIFT) << (2 * BITS)) | (((v >> 8 & 255) >> SHIFT) << BITS) | ((v >> 16 & 255) >> SHIFT)) as usize
}

/// Puffer für w × h Pixel. image: auch für das Farbbild, keep: auch für die Schrift-Pixel,
/// io: so viele Zahlen müssen in den Austauschpuffer passen.
#[no_mangle]
pub extern "C" fn begin(w: usize, h: usize, image: bool, keep: bool, io: usize) {
    let s = st();
    let n = w * h;
    s.w = w;
    s.h = h;
    s.labels = vec![EMPTY; n];
    if image {
        s.px = vec![0; n];
        s.opaque = vec![0; n];
    }
    if keep {
        s.keep = vec![0; n];
    }
    if s.io.len() < io {
        s.io.resize(io, 0.0);
    }
}

#[no_mangle]
pub extern "C" fn end() {
    let s = st();
    s.px = Vec::new();
    s.opaque = Vec::new();
    s.labels = Vec::new();
    s.keep = Vec::new();
    s.mask = Vec::new();
    s.bin_label = Vec::new();
    s.clu = Cluster::default();
    s.grow = labels::Grow::default();
}

#[no_mangle]
pub extern "C" fn px_ptr() -> *const u32 { st().px.as_ptr() }
#[no_mangle]
pub extern "C" fn opaque_ptr() -> *const u8 { st().opaque.as_ptr() }
#[no_mangle]
pub extern "C" fn labels_ptr() -> *const u8 { st().labels.as_ptr() }
#[no_mangle]
pub extern "C" fn keep_ptr() -> *const u8 { st().keep.as_ptr() }
#[no_mangle]
pub extern "C" fn mask_ptr() -> *const u8 { st().mask.as_ptr() }
#[no_mangle]
pub extern "C" fn io_ptr() -> *const f64 { st().io.as_ptr() }
/// Tabelle sRGB (0 … 255) → linear, einmal von JavaScript gefüllt.
#[no_mangle]
pub extern "C" fn lin_ptr() -> *const f64 { st().lin.as_ptr() }

/// Bild in Graustufen umrechnen (Rec. 601, Deckkraft bleibt).
#[no_mangle]
pub extern "C" fn to_gray() {
    for v in st().px.iter_mut() {
        let c = *v;
        let g = 0.299 * (c & 255) as f64 + 0.587 * (c >> 8 & 255) as f64 + 0.114 * (c >> 16 & 255) as f64;
        *v = (c & 0xff00_0000) | (g + 0.5) as u32 * 0x0001_0101;
    }
}

/// Histogramm und k-Means (count = 0: Anzahl automatisch), danach jedes deckende Pixel einfärben.
/// io beim Aufruf: Lab-Farben erkannter Schrift (3 je Farbe). Rückgabe: Zahl der Farben k; io dann je
/// Farbe 11 Werte: Zentrum (Lab), mittlere Farbe beim letzten k-Means (RGB), Summe R·Gewicht, G, B,
/// Gewicht, Zahl der Randpixel im Label-Bild. 0, wenn kein Pixel deckt.
#[no_mangle]
pub extern "C" fn separate(count: usize, must: usize) -> usize {
    let s = st();
    s.clu = Cluster::new(&s.px, &s.opaque, &s.lin);
    if s.clu.n == 0 {
        return 0;
    }
    let k = s.clu.run(count, &s.io[..must * 3]);
    let mut table = vec![EMPTY; BINS];
    for (j, &key) in s.clu.keys.iter().enumerate() {
        table[key as usize] = s.clu.asg[j];
    }
    for ((l, &v), &o) in s.labels.iter_mut().zip(&s.px).zip(&s.opaque) {
        if o != 0 {
            *l = table[bin_key(v)];
        }
    }
    s.bin_label = table;
    let sums = s.clu.color_sums();
    let mut edge = [0u32; 256];
    if k >= 3 {
        labels::count_border(&s.labels, s.w, s.h, &mut edge);
    }
    for c in 0..k {
        let o = &mut s.io[c * 11..c * 11 + 11];
        o[..3].copy_from_slice(&s.clu.cen[c]);
        o[3..6].copy_from_slice(&s.clu.mean[c]);
        o[6..10].copy_from_slice(&sums[c]);
        o[10] = edge[c] as f64;
    }
    k
}

/// Pixel je Label zählen, die in keep stehen (→ io[0 … 255]).
#[no_mangle]
pub extern "C" fn count_keep() {
    let s = st();
    let mut cnt = [0u32; 256];
    for (&l, &k) in s.labels.iter().zip(&s.keep) {
        cnt[l as usize] += (k != 0) as u32;
    }
    for i in 0..256 {
        s.io[i] = cnt[i] as f64;
    }
}

/// Aufgelöste Mischfarben (Bit c in alive = 0) auf die nächste verbliebene Farbe verteilen.
#[no_mangle]
pub extern "C" fn dissolve(alive: u32) {
    let s = st();
    let gone = |c: u8| alive >> c & 1 == 0;
    for j in 0..s.clu.n {
        if gone(s.clu.asg[j]) {
            s.bin_label[s.clu.keys[j] as usize] = s.clu.nearest(j, alive);
        }
    }
    for (l, &v) in s.labels.iter_mut().zip(&s.px) {
        if *l != EMPTY && gone(*l) {
            *l = s.bin_label[bin_key(v)];
        }
    }
}

/// Vom Bildrand aus entfernen, was mit ihm in der Farbe label zusammenhängt.
#[no_mangle]
pub extern "C" fn clear_from_border(label: u32) {
    let s = st();
    labels::clear_from_border(&mut s.labels, s.w, s.h, label as u8);
}

/// Farben zusammenführen: io[c] = neues Label der Farbe c (k Farben).
#[no_mangle]
pub extern "C" fn remap(k: usize) {
    let s = st();
    let mut to: [u8; 256] = std::array::from_fn(|i| i as u8);
    for c in 0..k {
        to[c] = s.io[c] as u8;
    }
    for l in s.labels.iter_mut() {
        *l = to[*l as usize];
    }
}

/// Glätten und Kleinstflächen; Pixel in keep behalten ihre Farbe. Fläche je Label → io[0 … 255].
#[no_mangle]
pub extern "C" fn smooth(passes: u32, min_px: f64) {
    let s = st();
    let kept = if s.keep.is_empty() { Vec::new() } else { s.labels.clone() };
    labels::majority(&mut s.labels, s.w, s.h, passes);
    labels::remove_small(&mut s.labels, s.w, s.h, min_px);
    for ((l, &o), &k) in s.labels.iter_mut().zip(&kept).zip(&s.keep) {
        if k != 0 {
            *l = o;
        }
    }
    let cnt = labels::count(&s.labels);
    for i in 0..256 {
        s.io[i] = cnt[i] as f64;
    }
}

/// Ebenenmasken vorbereiten: io[0 … 255] = Nummer der Ebene je Label (-1 = keine), top = oberste
/// Nummer, r = Überlappung in Pixeln. false, wenn eine Distanztransformation je Ebene günstiger ist
/// (dann liefert layer_mask die Ebenen ohne Überlappung).
#[no_mangle]
pub extern "C" fn layers_begin(top: usize, r: f64) -> bool {
    let s = st();
    for i in 0..256 {
        s.rank[i] = s.io[i] as i32;
    }
    s.mask = vec![0; s.labels.len()];
    s.grow = labels::Grow::default();
    !(r > 0.0 && top > 0 && top < 256) || s.grow.prepare(&s.labels, s.w, s.h, &s.rank, top, r)
}

/// Maske der Ebene li nach mask_ptr() schreiben.
#[no_mangle]
pub extern "C" fn layer_mask(li: i32) {
    let s = st();
    let own: [u8; 256] = std::array::from_fn(|l| (s.rank[l] == li) as u8);
    labels::translate(&s.labels, &own, &mut s.mask);
    s.grow.apply(&mut s.mask, &s.labels, s.w, s.h, &s.rank, li);
}
