//! Histogramm der Farben und gewichtetes k-Means über seine Fächer.

use crate::{bin_key, BINS, BITS, EMPTY, MAX_COLORS, SHIFT};

type V3 = [f64; 3];

const AUTO_MAX: usize = 10;
/// Hält bei den Schranken Rundungsfehler und Gleichstände heraus (dann voller Vergleich).
const SAFE: f64 = 1e-6;

#[link(wasm_import_module = "env")]
extern "C" {
    /// Grobe Umrechnung Lab → RGB für leere Zentren (labToApproxRgb in colors.js).
    fn approx_rgb(l: f64, a: f64, b: f64, channel: u32) -> f64;
    /// Math.cbrt – f64::cbrt rundet in der letzten Stelle teils anders als die JavaScript-Engine, und
    /// labOf in colors.js soll genau dieselben Werte liefern.
    fn cbrt(x: f64) -> f64;
}

/// sRGB (0 … 255, abgeschnitten) → Lab, wie labOf in colors.js.
fn lab_of(lin: &[f64; 256], c: V3) -> V3 {
    let (r, g, b) = (lin[c[0] as usize & 255], lin[c[1] as usize & 255], lin[c[2] as usize & 255]);
    let f = |t: f64| if t > 216.0 / 24389.0 { unsafe { cbrt(t) } } else { (24389.0 / 27.0 * t + 16.0) / 116.0 };
    let x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
    let y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
    let z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
    [116.0 * y - 16.0, 500.0 * (x - y), 200.0 * (y - z)]
}

#[inline(always)]
fn dist2(a: &V3, b: &V3) -> f64 {
    let (x, y, z) = (a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    x * x + y * y + z * z
}

/// Auf Float32 gerundet, gerechnet wird in f64.
fn round32(v: V3) -> V3 {
    v.map(|x| x as f32 as f64)
}

/// Farbpaar für die Prüfung auf Mischfarben: Strecke in RGB bzw. Lab mit erlaubtem Abstand².
#[derive(Clone, Copy)]
struct Seg {
    a: V3,
    u: V3,
    len2: f64,
    max: f64,
}

impl Seg {
    fn new(a: &V3, b: &V3, floor: f64, share: f64) -> Seg {
        let u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        Seg { a: *a, u, len2: u[0] * u[0] + u[1] * u[1] + u[2] * u[2], max: f64::max(floor, share * dist2(a, b)) }
    }

    /// Liegt p nah genug an der Strecke?
    #[inline(always)]
    fn near(&self, p: &V3) -> bool {
        let (a, u) = (&self.a, &self.u);
        let mut t = 0.0;
        if self.len2 > 0.0 {
            t = ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1] + (p[2] - a[2]) * u[2]) / self.len2;
        }
        t = if t < 0.0 { 0.0 } else if t > 1.0 { 1.0 } else { t };
        dist2(p, &[a[0] + t * u[0], a[1] + t * u[1], a[2] + t * u[2]]) <= self.max
    }
}

/// Belegte Fächer und Zustand von k-Means.
///
/// k-Means rechnet nur nach, wo sich etwas ändern kann (Schranken nach Hamerly): Je Fach sind eine
/// Obergrenze für den Abstand zum eigenen und eine Untergrenze (lo) für den Abstand zu allen anderen
/// Zentren bekannt; gap ist die Lücke dazwischen. Solange die Verschiebungen der Zentren die Lücke nicht
/// aufbrauchen, bleibt die Zuordnung – das Ergebnis ist dasselbe wie beim vollen Vergleich. Die
/// Verschiebungen werden je Zentrum aufsummiert (used, used_lo); gap und lo gelten bezogen auf diese
/// Summen und müssen deshalb nicht in jedem Durchgang angepasst werden.
#[derive(Default)]
pub struct Cluster {
    pub n: usize,
    pub keys: Vec<u32>,
    rgb: Vec<V3>,
    lab: Vec<V3>,
    wt: Vec<f64>,
    wrgb: Vec<[f64; 4]>, // Farbe · Gewicht und Gewicht
    wlab: Vec<[f64; 4]>,
    total: f64,
    pub asg: Vec<u8>, // Zentrum je Fach
    pub cen: Vec<V3>, // Zentren (Lab)
    pub mean: Vec<V3>, // ihre mittlere Farbe (RGB)
    gap: Vec<f64>,
    lo: Vec<f64>,
    used: [f64; MAX_COLORS],
    used_lo: [f64; MAX_COLORS],
    d2: Vec<f64>, // Abstand² zum eigenen Zentrum (gültig, solange exact)
    exact: bool,
}

impl Cluster {
    pub fn new(px: &[u32], opaque: &[u8], lin: &[f64; 256]) -> Cluster {
        // je Fach: Anzahl und Summe der Reste (untere SHIFT Bit) je Kanal – die oberen Bit stecken im Fach
        let mut acc = vec![[0u32; 4]; BINS];
        let low = (1 << SHIFT) - 1;
        for (&v, &o) in px.iter().zip(opaque) {
            if o != 0 {
                let a = &mut acc[bin_key(v)];
                a[0] += 1;
                a[1] += v & low;
                a[2] += v >> 8 & low;
                a[3] += v >> 16 & low;
            }
        }
        let n = acc.iter().filter(|a| a[0] != 0).count();
        let mut s = Cluster { n, ..Default::default() };
        s.keys.reserve_exact(n);
        s.rgb.reserve_exact(n);
        s.lab.reserve_exact(n);
        s.wt.reserve_exact(n);
        let top = (1 << BITS) - 1;
        for (k, a) in acc.iter().enumerate() {
            if a[0] == 0 {
                continue;
            }
            let (k, c) = (k as u32, a[0] as f64);
            let ch = |bits: u32, rest: u32| ((bits << SHIFT) as f64 * c + rest as f64) / c;
            let rgb = [ch(k >> (2 * BITS), a[1]), ch(k >> BITS & top, a[2]), ch(k & top, a[3])];
            s.keys.push(k);
            s.rgb.push(round32(rgb));
            s.lab.push(round32(lab_of(lin, rgb)));
            s.wt.push(c);
            s.total += c;
        }
        let weighted = |v: &[V3]| v.iter().zip(&s.wt).map(|(p, &w)| [p[0] * w, p[1] * w, p[2] * w, w]).collect();
        (s.wrgb, s.wlab) = (weighted(&s.rgb), weighted(&s.lab));
        s.asg = vec![0; n];
        s.gap = vec![f64::NEG_INFINITY; n];
        s.lo = vec![f64::INFINITY; n];
        s.d2 = vec![f64::INFINITY; n];
        s
    }

    /// k-Means mit fester (count > 0) oder automatischer Farbanzahl. must: Lab-Farben erkannter Schrift (nach Gewicht
    /// absteigend) – bei automatischer Anzahl bekommt jede eine eigene Farbe, wenn keine nahe genug liegt
    /// (einheitliche Schrift sähe sonst wie eine Kantenmischung zweier anderer Farben aus).
    pub fn run(&mut self, count: usize, must: &[f64]) -> usize {
        let mut first = 0;
        for j in 1..self.n {
            if self.wt[j] > self.wt[first] {
                first = j;
            }
        }
        let want = if count > 0 { count.min(MAX_COLORS) } else { AUTO_MAX }.min(self.n);
        self.add_center(self.lab[first]);
        for _ in 2..=want {
            if count == 0 && self.explained(10.0, 0.001) {
                break;
            }
            match self.next_seed() {
                Some(seed) => self.add_center(seed),
                None => break,
            }
        }
        if count == 0 {
            for m in must.chunks_exact(3) {
                if self.cen.len() >= AUTO_MAX {
                    break;
                }
                let m = [m[0], m[1], m[2]];
                if self.cen.iter().all(|q| dist2(&m, q) > 100.0) {
                    self.add_center(m);
                }
            }
        }
        self.settle();
        self.cen.len()
    }

    /// Zuordnung und d2 für den aktuellen Stand der Zentren genau berechnen (falls noch nicht geschehen).
    fn settle(&mut self) {
        if !self.exact {
            self.assign(true);
        }
        self.exact = true;
    }

    /// Ein Durchgang: ordnet jedes Fach seinem nächsten Zentrum zu (bei Gleichstand der kleineren Nummer).
    /// exact: dabei d2 für alle Fächer genau berechnen. true, wenn sich eine Zuordnung geändert hat.
    fn assign(&mut self, exact: bool) -> bool {
        let n = self.n;
        let (cen, used, used_lo) = (&self.cen[..], &self.used, &self.used_lo);
        let (lab, asg, gap, lo, d2) = (&self.lab[..n], &mut self.asg[..n], &mut self.gap[..n], &mut self.lo[..n], &mut self.d2[..n]);
        let mut changed = false;
        for j in 0..n {
            let own = asg[j] as usize % MAX_COLORS;
            if !exact && gap[j] > used[own] {
                continue;
            }
            let p = &lab[j];
            let d = dist2(p, &cen[own]);
            let free = lo[j] - used_lo[own] - d.sqrt() - SAFE;
            if free > 0.0 {
                gap[j] = free + used[own];
                d2[j] = d;
                continue;
            }
            // nächstes Zentrum und Abstand² zum zweitnächsten
            let (mut best, mut bd, mut sd) = (0, f64::INFINITY, f64::INFINITY);
            for (c, q) in cen.iter().enumerate() {
                let f = dist2(p, q);
                if f < bd {
                    sd = bd;
                    bd = f;
                    best = c;
                } else if f < sd {
                    sd = f;
                }
            }
            let best = best % MAX_COLORS;
            changed |= best != own;
            asg[j] = best as u8;
            d2[j] = bd;
            let l = sd.sqrt() - SAFE;
            lo[j] = l + used_lo[best];
            gap[j] = l - bd.sqrt() + used[best];
        }
        changed
    }

    /// Je Zentrum die Summe der gewichteten Farben v und das Gewicht.
    fn sums(&self, v: &[[f64; 4]]) -> [[f64; 4]; MAX_COLORS] {
        let mut acc = [[0.0; 4]; MAX_COLORS];
        // aufeinanderfolgende Fächer gehören meist zum selben Zentrum: dessen Summe so lange in s halten
        let (mut own, mut s) = (0, [0.0; 4]);
        for (&a, p) in self.asg.iter().zip(v) {
            let a = a as usize % MAX_COLORS;
            if a != own {
                acc[own] = s;
                own = a;
                s = acc[a];
            }
            s = [s[0] + p[0], s[1] + p[1], s[2] + p[2], s[3] + p[3]];
        }
        acc[own] = s;
        acc
    }

    /// Summe R, G, B (gewichtet) und Gewicht je Farbe.
    pub fn color_sums(&self) -> [[f64; 4]; MAX_COLORS] {
        self.sums(&self.wrgb)
    }

    /// Nimmt ein weiteres Zentrum (Lab) auf und rechnet gewichtetes k-Means (Lloyd) bis zum Stillstand.
    fn add_center(&mut self, seed: V3) {
        // erste Zuordnung: das bisher nächste Zentrum gegen das neue
        if !self.cen.is_empty() {
            self.settle();
        }
        self.exact = false;
        let neu = self.cen.len();
        self.cen.push(seed);
        for j in 0..self.n {
            let f = dist2(&self.lab[j], &seed);
            let old = self.d2[j];
            if f < old {
                // das bisher nächste wird zum zweitnächsten
                let l = old.sqrt() - SAFE;
                self.lo[j] = l + self.used_lo[neu];
                self.gap[j] = l - f.sqrt() + self.used[neu];
                self.asg[j] = neu as u8;
                self.d2[j] = f;
            } else {
                let a = self.asg[j] as usize;
                let l = f.sqrt() - SAFE + self.used_lo[a];
                if l < self.lo[j] {
                    self.lo[j] = l;
                    self.gap[j] = l - self.used_lo[a] - old.sqrt() + self.used[a];
                }
            }
        }
        for it in 0..40 {
            if it > 0 && !self.assign(false) {
                break; // nichts geändert: die Zentren stimmen schon
            }
            let acc = self.sums(&self.wlab);
            let mut moved = [0.0; MAX_COLORS];
            let (mut m1, mut m2, mut far) = (0.0, 0.0, usize::MAX); // größte und zweitgrößte Verschiebung
            for (c, q) in self.cen.iter_mut().enumerate() {
                let w = acc[c][3];
                if w > 0.0 {
                    let v = [acc[c][0] / w, acc[c][1] / w, acc[c][2] / w];
                    moved[c] = dist2(&v, q).sqrt();
                    *q = v;
                }
                let m = moved[c];
                if m > m1 {
                    m2 = m1;
                    m1 = m;
                    far = c;
                } else if m > m2 {
                    m2 = m;
                }
            }
            for c in 0..self.cen.len() {
                let others = if c == far { m2 } else { m1 };
                self.used_lo[c] += others;
                self.used[c] += moved[c] + others;
            }
        }
        // mittlere Farbe (RGB) je Zentrum – Kantenglättung mischt im RGB-Raum, nicht in Lab
        let acc = self.color_sums();
        self.mean = (0..self.cen.len())
            .map(|c| {
                let (a, q) = (acc[c], self.cen[c]);
                if a[3] != 0.0 {
                    [a[0] / a[3], a[1] / a[3], a[2] / a[3]]
                } else {
                    [0, 1, 2].map(|i| unsafe { approx_rgb(q[0], q[1], q[2], i) })
                }
            })
            .collect();
    }

    /// Nächstes Startzentrum (k-Means++ ohne Zufall): größtes Gewicht · Abstand² zu den bisherigen Zentren.
    fn next_seed(&mut self) -> Option<V3> {
        self.settle();
        let (mut best, mut bs) = (None, -1.0);
        for j in 0..self.n {
            let sc = self.wt[j].sqrt() * self.d2[j];
            if sc > bs {
                bs = sc;
                best = Some(self.lab[j]);
            }
        }
        best
    }

    /// Erklären die Farben das Bild? Gezählt werden die Pixel, die weder nah an einer Farbe noch an einer
    /// Mischung zweier Farben liegen (Mischungen entstehen an kantengeglätteten Rändern und zählen nicht
    /// als eigene Farbe; siehe isBlend in colors.js). true, wenn ihr Anteil unter limit bleibt.
    fn explained(&mut self, tol: f64, limit: f64) -> bool {
        self.settle();
        let (k, t2) = (self.cen.len(), tol * tol);
        let mut pairs = Vec::with_capacity(k * k / 2);
        for a in 0..k {
            for b in a + 1..k {
                pairs.push((
                    Seg::new(&self.mean[a], &self.mean[b], 14.0 * 14.0, 0.015),
                    Seg::new(&self.cen[a], &self.cen[b], 36.0, 0.04),
                ));
            }
        }
        let (mut miss, mut hit) = (0.0, 0);
        for j in 0..self.n {
            if self.d2[j] <= t2 {
                continue;
            }
            let on = |p: &(Seg, Seg)| p.0.near(&self.rgb[j]) || p.1.near(&self.lab[j]);
            // benachbarte Fächer liegen meist auf derselben Mischung: das letzte Paar zuerst
            if pairs.get(hit).is_some_and(on) {
                continue;
            }
            if let Some(o) = pairs.iter().position(on) {
                hit = o;
                continue;
            }
            miss += self.wt[j];
            if !(miss / self.total < limit) {
                return false;
            }
        }
        true
    }

    /// Nächste Farbe zu Fach j unter denen, deren Bit in alive gesetzt ist.
    pub fn nearest(&self, j: usize, alive: u32) -> u8 {
        let (mut best, mut bd) = (EMPTY, f64::INFINITY);
        for (c, q) in self.cen.iter().enumerate() {
            if alive >> c & 1 != 0 {
                let d = dist2(&self.lab[j], q);
                if d < bd {
                    bd = d;
                    best = c as u8;
                }
            }
        }
        best
    }
}
