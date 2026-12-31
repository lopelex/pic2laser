//! Label-Bild (ein Byte je Pixel: Nummer der Farbe): glätten, Kleinstflächen, Hintergrund, Überlappung.

use crate::EMPTY;

#[inline(always)]
fn load(b: &[u8], i: usize) -> u64 {
    u64::from_le_bytes(b[i..i + 8].try_into().unwrap())
}

/// Acht gleiche Bytes.
#[inline(always)]
pub fn splat(v: u8) -> u64 {
    v as u64 * 0x0101_0101_0101_0101
}

/// Zählt die Pixel je Label. Einfarbige Stücke zu 8 Pixeln gehen auf einmal.
pub fn count(labels: &[u8]) -> [u32; 256] {
    let mut cnt = [0; 256];
    let mut it = labels.chunks_exact(8);
    for c in &mut it {
        if load(c, 0) == splat(c[0]) {
            cnt[c[0] as usize] += 8;
        } else {
            for &l in c { cnt[l as usize] += 1; }
        }
    }
    for &l in it.remainder() { cnt[l as usize] += 1; }
    cnt
}

/// Schreibt je Pixel den Tabellenwert seines Labels nach out. Einfarbige Stücke zu 8 Pixeln gehen auf einmal.
pub fn translate(labels: &[u8], table: &[u8; 256], out: &mut [u8]) {
    let mut to = out.chunks_exact_mut(8);
    let mut it = labels.chunks_exact(8);
    for (c, o) in (&mut it).zip(&mut to) {
        if load(c, 0) == splat(c[0]) {
            o.copy_from_slice(&splat(table[c[0] as usize]).to_le_bytes());
        } else {
            for i in 0..8 { o[i] = table[c[i] as usize]; }
        }
    }
    for (l, o) in it.remainder().iter().zip(to.into_remainder()) { *o = table[*l as usize]; }
}

/// Erstes Pixel ab i (vor end) mit dem Label v, sonst end.
#[inline]
fn find_label(l: &[u8], mut i: usize, end: usize, v: u8) -> usize {
    while i + 8 <= end {
        let d = load(l, i) ^ splat(v);
        // niederwertigstes gesetztes Bit = erstes Nullbyte (Trick „haszero“)
        let z = d.wrapping_sub(splat(1)) & !d & splat(0x80);
        if z != 0 {
            return i + z.trailing_zeros() as usize / 8;
        }
        i += 8;
    }
    while i < end && l[i] != v { i += 1; }
    i
}

/// Ruft f(Pixel) für jedes Pixel auf, in dessen Nachbarschaft ein anderes Label vorkommt (aufsteigend).
/// DIAG: 8er- statt 4er-Nachbarschaft. Verglichen werden je 8 Pixel auf einmal.
fn border_pixels<const DIAG: bool>(l: &[u8], w: usize, h: usize, mut f: impl FnMut(usize)) {
    for y in 0..h {
        let row = y * w;
        let (up, down) = (if y > 0 { w } else { 0 }, if y + 1 < h { w } else { 0 });
        let single = |x: usize| {
            let i = row + x;
            let (c, a, b) = (l[i], (x > 0) as usize, (x + 1 < w) as usize);
            l[i - a] != c || l[i + b] != c || l[i - up] != c || l[i + down] != c
                || (DIAG && (l[i - up - a] != c || l[i - up + b] != c || l[i + down - a] != c || l[i + down + b] != c))
        };
        let mut x = 0;
        while x < w {
            if x > 0 && x + 9 <= w {
                let i = row + x;
                let c = load(l, i);
                let mut d = (c ^ load(l, i - 1)) | (c ^ load(l, i + 1)) | (c ^ load(l, i - up)) | (c ^ load(l, i + down));
                if DIAG {
                    d |= (c ^ load(l, i - up - 1)) | (c ^ load(l, i - up + 1)) | (c ^ load(l, i + down - 1)) | (c ^ load(l, i + down + 1));
                }
                while d != 0 {
                    let b = d.trailing_zeros() / 8;
                    f(i + b as usize);
                    d &= !(255 << (b * 8));
                }
                x += 8;
            } else {
                if single(x) {
                    f(row + x);
                }
                x += 1;
            }
        }
    }
}

/// Randpixel (4er-Nachbarschaft) je Label zählen.
pub fn count_border(labels: &[u8], w: usize, h: usize, cnt: &mut [u32; 256]) {
    border_pixels::<false>(labels, w, h, |i| cnt[labels[i] as usize] += 1);
}

/// Mehrheitsfilter 3 × 3: Pixel übernimmt die häufigste Nachbarfarbe, wenn sie häufiger ist als die eigene.
/// Jeder Durchgang rechnet mit dem Stand davor: Änderungen werden gesammelt und danach eingetragen. Ab dem
/// zweiten Durchgang kann sich nur noch neben einer Änderung etwas ändern – nur dort wird nachgesehen.
pub fn majority(labels: &mut [u8], w: usize, h: usize, passes: u32) {
    if passes == 0 {
        return;
    }
    let mut votes = [0u8; 256]; // Stimmen je Label (nach jedem Pixel wieder auf 0)
    // Häufigstes Label um Pixel i (am Bildrand zählt der Randpixel doppelt); bei Gleichstand das eigene,
    // sonst das zuerst gefundene
    let mut vote = |l: &[u8], i: usize, x: usize, y: usize| {
        let c = l[i];
        let (u, d) = (i - if y > 0 { w } else { 0 }, i + if y + 1 < h { w } else { 0 });
        let (a, b) = ((x > 0) as usize, (x + 1 < w) as usize);
        let around = [l[u - a], l[u], l[u + b], l[i - a], l[i + b], l[d - a], l[d], l[d + b]];
        let own = 1 + around.iter().map(|&v| (v == c) as u8).sum::<u8>();
        if own >= 5 {
            return c; // absolute Mehrheit
        }
        for &v in &around {
            votes[v as usize] += 1;
        }
        votes[c as usize] = own;
        let (mut best, mut bc) = (c, own);
        for &v in &around {
            if votes[v as usize] > bc {
                bc = votes[v as usize];
                best = v;
            }
        }
        for &v in &around {
            votes[v as usize] = 0;
        }
        votes[c as usize] = 0;
        best
    };
    let mut cur: Vec<(u32, u8)> = Vec::new(); // Änderungen: Pixel → neues Label
    border_pixels::<true>(labels, w, h, |i| {
        let v = vote(labels, i, i % w, i / w);
        if v != labels[i] {
            cur.push((i as u32, v));
        }
    });
    let mut seen = if passes > 1 && !cur.is_empty() { vec![0u8; labels.len()] } else { Vec::new() }; // zuletzt geprüft in Durchgang …
    let mut pass = 1;
    while !cur.is_empty() {
        for &(i, v) in &cur {
            labels[i as usize] = v;
        }
        if pass >= passes {
            break;
        }
        let mut next = Vec::new();
        for &(i, _) in &cur {
            let (y, x) = (i as usize / w, i as usize % w);
            for yy in y.saturating_sub(1)..(y + 2).min(h) {
                for xx in x.saturating_sub(1)..(x + 2).min(w) {
                    let j = yy * w + xx;
                    if seen[j] == pass as u8 {
                        continue;
                    }
                    seen[j] = pass as u8;
                    let v = vote(labels, j, xx, yy);
                    if v != labels[j] {
                        next.push((j as u32, v));
                    }
                }
            }
        }
        cur = next;
        pass += 1;
    }
}

/// Zusammenhängende Flächen unter min_px Pixeln der Nachbarfarbe mit der längsten gemeinsamen
/// Grenze zuschlagen (4er-Nachbarschaft). Auch kleine Lücken (EMPTY) werden gefüllt.
pub fn remove_small(labels: &mut [u8], w: usize, h: usize, min_px: f64) {
    if !(min_px >= 2.0) {
        return;
    }
    let n = w * h;
    // Flächen aus waagerechten Läufen gleicher Farbe zusammensetzen (Union-Find; Wurzel = erster Lauf)
    let mut start: Vec<u32> = Vec::new(); // Anfang je Lauf
    let mut row_run = Vec::with_capacity(h + 1); // erster Lauf je Zeile
    for y in 0..h {
        row_run.push(start.len());
        let row = &labels[y * w..y * w + w];
        start.push((y * w) as u32);
        let mut x = 1;
        while x < w {
            if x + 8 <= w {
                let d = load(row, x) ^ load(row, x - 1);
                if d == 0 {
                    x += 8;
                    continue;
                }
                x += d.trailing_zeros() as usize / 8;
                start.push((y * w + x) as u32);
            } else if row[x] != row[x - 1] {
                start.push((y * w + x) as u32);
            }
            x += 1;
        }
    }
    let runs = start.len();
    row_run.push(runs);
    let mut root: Vec<u32> = (0..runs as u32).collect();
    fn find(root: &mut [u32], mut a: u32) -> u32 {
        while root[a as usize] != a {
            let p = root[root[a as usize] as usize];
            root[a as usize] = p;
            a = p;
        }
        a
    }
    for y in 1..h {
        // a: Lauf darüber, b: Lauf dieser Zeile – beide Zeilen gemeinsam durchgehen
        let (end_a, end_b, end) = (row_run[y], row_run[y + 1], (y * w + w) as u32);
        let (mut a, mut b) = (row_run[y - 1], end_a);
        while a < end_a && b < end_b {
            if labels[start[a] as usize] == labels[start[b] as usize] {
                let (p, q) = (find(&mut root, a as u32), find(&mut root, b as u32));
                root[p.max(q) as usize] = p.min(q);
            }
            let next_a = if a + 1 < end_a { start[a + 1] + w as u32 } else { end };
            let next_b = if b + 1 < end_b { start[b + 1] } else { end };
            a += (next_a <= next_b) as usize;
            b += (next_b <= next_a) as usize;
        }
    }
    start.push(n as u32);
    let mut sizes = vec![0u32; runs];
    for a in 0..runs {
        sizes[find(&mut root, a as u32) as usize] += start[a + 1] - start[a];
    }
    let mut small: Vec<usize> = (0..runs).filter(|&a| root[a] as usize == a && (sizes[a] as f64) < min_px).collect();
    if small.is_empty() {
        return;
    }
    small.sort_by_key(|&a| sizes[a]); // stabil: gleich große in Bildreihenfolge
    // erneut fluten (inzwischen zugeschlagene Nachbarn können die Fläche vergrößert haben)
    let mut seen = vec![0u32; n];
    let (mut list, mut stack): (Vec<u32>, Vec<u32>) = (Vec::new(), Vec::new());
    for (stamp, &id) in small.iter().enumerate() {
        let stamp = stamp as u32 + 1;
        let s = start[id] as usize;
        let lab = labels[s];
        let mut count = [0u32; 256];
        list.clear();
        stack.clear();
        stack.push(s as u32);
        seen[s] = stamp;
        while (list.len() as f64) < min_px {
            let Some(i) = stack.pop() else { break };
            list.push(i);
            let i = i as usize;
            let x = i % w;
            let mut visit = |j: usize| {
                if labels[j] != lab {
                    count[labels[j] as usize] += 1;
                } else if seen[j] != stamp {
                    seen[j] = stamp;
                    stack.push(j as u32);
                }
            };
            if x > 0 { visit(i - 1); }
            if x + 1 < w { visit(i + 1); }
            if i >= w { visit(i - w); }
            if i + w < n { visit(i + w); }
        }
        if list.len() as f64 >= min_px || !stack.is_empty() {
            continue; // inzwischen groß genug
        }
        let (mut best, mut bc) = (0, 0);
        for (v, &c) in count.iter().enumerate() {
            if c > bc {
                bc = c;
                best = v;
            }
        }
        if bc == 0 {
            continue; // ganzes Bild eine Fläche
        }
        for &i in &list {
            labels[i as usize] = best as u8;
        }
    }
}

/// Entfernt vom Bildrand aus alles, was mit ihm in der Farbe label verbunden ist (→ EMPTY; zeilenweises Fluten).
pub fn clear_from_border(labels: &mut [u8], w: usize, h: usize, label: u8) {
    let mut stack: Vec<(usize, usize)> = Vec::new();
    // Lauf um Pixel i leeren und merken; Rückgabe: Ende des Laufs
    let fill = |labels: &mut [u8], stack: &mut Vec<(usize, usize)>, i: usize| {
        let row = i - i % w;
        let (mut a, mut b) = (i, i + 1);
        while a > row && labels[a - 1] == label { a -= 1; }
        while b + 8 <= row + w && load(labels, b) == splat(label) { b += 8; }
        while b < row + w && labels[b] == label { b += 1; }
        labels[a..b].fill(EMPTY);
        stack.push((a, b));
        b
    };
    let mut from = |i: usize| {
        if labels[i] != label {
            return;
        }
        fill(labels, &mut stack, i);
        while let Some((a, b)) = stack.pop() {
            let mut row = |mut i: usize, end: usize| loop {
                i = find_label(labels, i, end, label);
                if i >= end { break; }
                i = fill(labels, &mut stack, i);
            };
            if a >= w { row(a - w, b - w); }
            if b <= w * (h - 1) { row(a + w, b + w); }
        }
    };
    for x in 0..w {
        from(x);
        from((h - 1) * w + x);
    }
    for y in 0..h {
        from(y * w);
        from(y * w + w - 1);
    }
}

/// Welcher Teil der Kreisscheibe um ein Randpixel fehlt noch?
#[derive(Clone, Copy)]
enum Part {
    Full,
    Right,
    Bottom,
}

/// Überlappung der Ebenen: Um jedes Randpixel einer Ebene (ein 4er-Nachbar hat eine andere Farbe) die
/// Kreisscheibe mit Radius r setzen, soweit sie unter höheren Ebenen liegt. Das deckt genau die Pixel ab,
/// die höchstens r von der Ebene entfernt sind. Ist das Pixel links oder darüber ebenfalls Randpixel
/// derselben Farbe, fehlt nur noch die Kante seiner Scheibe.
#[derive(Default)]
pub struct Grow {
    r: usize,
    half: Vec<usize>, // halbe Breite der Scheibe je Zeile (bzw. halbe Höhe je Spalte)
    at: Vec<Vec<(u32, Part)>>, // Randpixel je Ebene
}

impl Grow {
    /// false, wenn der Aufwand eine Distanztransformation je Ebene übersteigt.
    pub fn prepare(&mut self, labels: &[u8], w: usize, h: usize, rank: &[i32; 256], top: usize, r: f64) -> bool {
        if r > 256.0 {
            return false;
        }
        let r2 = r * r;
        let sq = |v: usize| (v * v) as f64;
        let mut big = 0;
        while sq(big + 1) <= r2 { big += 1; }
        if big == 0 {
            return true;
        }
        let mut half = Vec::with_capacity(2 * big + 1);
        let mut disc = 0;
        for d in 0..=2 * big {
            let mut x = 0;
            while sq(x + 1) + sq(d.abs_diff(big)) <= r2 { x += 1; }
            half.push(x);
            disc += 2 * x + 1;
        }
        let mut at = vec![Vec::new(); top];
        let mut seen = vec![usize::MAX; w]; // Zeile + 1 des letzten Randpixels je Spalte
        let (mut cost, mut last) = (0u64, usize::MAX);
        border_pixels::<false>(labels, w, h, |i| {
            let (y, x, c) = (i / w, i % w, labels[i]);
            let li = rank[c as usize];
            if li >= 0 && (li as usize) < top {
                let part = if x > 0 && last == i - 1 && labels[i - 1] == c {
                    Part::Right
                } else if seen[x] == y && y > 0 && labels[i - w] == c {
                    Part::Bottom
                } else {
                    Part::Full
                };
                cost += if matches!(part, Part::Full) { disc } else { 2 * big + 1 } as u64;
                at[li as usize].push((i as u32, part));
            }
            last = i;
            seen[x] = y + 1;
        });
        if cost > 4 * labels.len() as u64 * top as u64 {
            return false;
        }
        *self = Grow { r: big, half, at };
        true
    }

    /// Überlappung der Ebene li in ihre Maske eintragen.
    pub fn apply(&self, mask: &mut [u8], labels: &[u8], w: usize, h: usize, rank: &[i32; 256], li: i32) {
        let Some(at) = self.at.get(li as usize) else { return };
        let above: [u8; 256] = std::array::from_fn(|l| (rank[l] > li) as u8);
        let mut set = |p: usize| mask[p] |= above[labels[p] as usize];
        let r = self.r;
        for &(i, part) in at {
            let (y, x) = (i as usize / w, i as usize % w);
            // d: Zeile (bzw. Spalte) der Scheibe, 0 … 2r
            let rows = r.saturating_sub(y)..(2 * r + 1).min(h + r - y);
            match part {
                Part::Right => for d in rows {
                    let xx = x + self.half[d];
                    if xx < w { set((y + d - r) * w + xx); }
                },
                Part::Bottom => for d in r.saturating_sub(x)..(2 * r + 1).min(w + r - x) {
                    let yy = y + self.half[d];
                    if yy < h { set(yy * w + x + d - r); }
                },
                Part::Full => for d in rows {
                    let (hw, row) = (self.half[d], (y + d - r) * w);
                    for p in row + x.saturating_sub(hw)..=row + (x + hw).min(w - 1) { set(p); }
                },
            }
        }
    }
}
