'use strict';

/* global Linework, Fonts, Delaunator, Processing */

/**
 * Modus „Zeichnung“: Zeichenstile, die ein Foto in Laserlinien verwandeln – freie Striche, Schraffuren,
 * gleichmäßige Linien, Spiralen, Raster, Punkte (Stippling, Netz, Einlinien-Bild …) und Kacheln.
 * Läuft im Pipeline-Worker, in den Tests und (nur STYLES für die Bedienelemente) im Fenster.
 *
 * Alle Stile arbeiten auf einer Karte der Dunkelheit T (0 = weiß, 1 = schwarz, höchstens MAP_SIDE Pixel
 * lang) und liefern Linienzüge in deren Pixeln. Maße der Einstellungen sind mm. Gleiche Einstellungen
 * und gleicher Zufallswert ergeben immer dieselbe Zeichnung.
 */
const Art = (() => {
  const LW = typeof Linework !== 'undefined' ? Linework : require('./linework.js');
  const Fo = typeof Fonts !== 'undefined' ? Fonts : require('./fonts.js');
  const Del = () => (typeof Delaunator !== 'undefined' ? Delaunator : require('./vendor/delaunator.js'));
  const Proc = () => (typeof Processing !== 'undefined' ? Processing : require('./processing.js'));
  const TAU = Math.PI * 2;
  const MAP_SIDE = 1400;
  const MAX_POINTS = 120000, MAX_ROUTE = 40000; // Obergrenze der Punkte bzw. der Punkte einer Einlinien-Route

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const rad = (deg) => (deg * Math.PI) / 180;

  /* ------------------------------------------------------------------ */
  /* Karten                                                             */
  /* ------------------------------------------------------------------ */

  /** Weichzeichnen (dreimal Kastenfilter ≈ Gauß) mit Standardabweichung sigma. */
  function blur(src, w, h, sigma) {
    const r = Math.round(Math.sqrt((12 * sigma * sigma) / 3 + 1) / 2 - 0.5);
    if (r < 1) return Float32Array.from(src);
    let a = Float32Array.from(src), b = new Float32Array(src.length);
    const pass = (from, to, n, m, sn, sm) => { // n Zeilen mit je m Werten, Schrittweiten sn/sm
      const k = 1 / (2 * r + 1);
      for (let j = 0; j < n; j++) {
        const o = j * sn;
        let s = 0;
        for (let i = -r; i <= r; i++) s += from[o + clamp(i, 0, m - 1) * sm];
        for (let i = 0; i < m; i++) {
          to[o + i * sm] = s * k;
          s += from[o + Math.min(m - 1, i + r + 1) * sm] - from[o + Math.max(0, i - r) * sm];
        }
      }
    };
    for (let i = 0; i < 3; i++) {
      pass(a, b, h, w, w, 1);
      pass(b, a, w, h, 1, w);
    }
    return a;
  }

  /** Zeichenfläche eines Stils: Dunkelheit, Maße und (erst bei Bedarf) Kantenrichtung und -stärke. */
  function makeCtx(T, w, h, mm, lineMm, seed, blank) {
    const ctx = { T, w, h, mm, lw: Math.max(0.3, lineMm / mm), rnd: rng(seed), blank, note: '' };
    ctx.at = (x, y) => {
      x = clamp(x, 0, w - 1); y = clamp(y, 0, h - 1);
      const x0 = x | 0, y0 = y | 0, x1 = x0 < w - 1 ? x0 + 1 : x0, y1 = y0 < h - 1 ? y0 + 1 : y0;
      const fx = x - x0, fy = y - y0;
      return (T[y0 * w + x0] * (1 - fx) + T[y0 * w + x1] * fx) * (1 - fy) + (T[y1 * w + x0] * (1 - fx) + T[y1 * w + x1] * fx) * fy;
    };
    const maps = new Map();
    /** Kanten: { mag: 0…1, tan: Richtung entlang der Kante (0…π), coh: wie eindeutig sie ist } – Strukturtensor. */
    ctx.edges = (sigmaMm = 0.6) => {
      const key = `e${sigmaMm}`;
      if (maps.has(key)) return maps.get(key);
      const s = blur(T, w, h, Math.max(0.8, (sigmaMm * 0.4) / mm));
      const xx = new Float32Array(w * h), xy = new Float32Array(w * h), yy = new Float32Array(w * h), mag = new Float32Array(w * h);
      let top = 1e-6;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          const gx = (s[i + 1] - s[i - 1]) / 2, gy = (s[i + w] - s[i - w]) / 2;
          xx[i] = gx * gx; xy[i] = gx * gy; yy[i] = gy * gy;
          mag[i] = Math.hypot(gx, gy);
          if (mag[i] > top) top = mag[i];
        }
      }
      const sg = Math.max(1, sigmaMm / mm);
      const a = blur(xx, w, h, sg), b = blur(xy, w, h, sg), c = blur(yy, w, h, sg);
      const tan = new Float32Array(w * h), coh = new Float32Array(w * h);
      for (let i = 0; i < tan.length; i++) {
        tan[i] = 0.5 * Math.atan2(2 * b[i], a[i] - c[i]) + Math.PI / 2;
        const t = a[i] + c[i];
        coh[i] = t > 1e-7 ? Math.hypot(a[i] - c[i], 2 * b[i]) / t : 0;
        mag[i] = Math.min(1, mag[i] / (top * 0.6));
      }
      const res = { mag, tan, coh };
      maps.set(key, res);
      return res;
    };
    return ctx;
  }

  /* ------------------------------------------------------------------ */
  /* KI-Karten: Form (Tiefe) und Umrisse (Strichzeichnung)              */
  /* ------------------------------------------------------------------ */

  /** Graubild { data, w, h } auf w × h Pixel bringen (0…1): beim Verkleinern gemittelt, sonst bilinear. */
  function resample(img, w, h) {
    const out = new Float32Array(w * h), kx = img.w / w, ky = img.h / h, nx = Math.max(1, Math.round(kx)), ny = Math.max(1, Math.round(ky));
    const at = (x, y) => {
      x = clamp(x, 0, img.w - 1); y = clamp(y, 0, img.h - 1);
      const x0 = x | 0, y0 = y | 0, x1 = Math.min(img.w - 1, x0 + 1), y1 = Math.min(img.h - 1, y0 + 1), fx = x - x0, fy = y - y0, d = img.data;
      return (d[y0 * img.w + x0] * (1 - fx) + d[y0 * img.w + x1] * fx) * (1 - fy) + (d[y1 * img.w + x0] * (1 - fx) + d[y1 * img.w + x1] * fx) * fy;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) s += at((x + (i + 0.5) / nx) * kx - 0.5, (y + (j + 0.5) / ny) * ky - 0.5);
        out[y * w + x] = s / (nx * ny * 255);
      }
    }
    return out;
  }

  /**
   * Strichrichtung aus der Tiefenkarte: θ(x, y, Ersatzwinkel). 'across' läuft das Gefälle hinab, also um die Form herum
   * (wie Reifen um ein Fass), 'along' auf gleicher Tiefe an der Form entlang. Wo die Fläche eben zum Betrachter steht,
   * gibt es keine Richtung – dort gelten die Umgebung und zuletzt der Ersatzwinkel. θ.sure(x, y): wie deutlich die
   * Richtung ist (0 = eben, geht gegen 1).
   */
  function formField(depth, w, h, mode) {
    const side = Math.max(w, h);
    // die Tiefenkarte hat nur 256 Stufen und ist gröber als die Karte: erst glätten, sonst folgen die Striche den Stufen
    const D = blur(resample(depth, w, h), w, h, Math.max(1, side * 0.01));
    const A = new Float32Array(w * h), B = new Float32Array(w * h);
    const m0 = 0.25 / side; // Gefälle, ab dem die Richtung zählt: ein Viertel der Tiefe über das ganze Bild
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, gx = (D[i + 1] - D[i - 1]) / 2, gy = (D[i + w] - D[i - w]) / 2, m2 = gx * gx + gy * gy;
        if (m2 < 1e-12) continue;
        // doppelter Winkel (Richtung ohne Vorzeichen); Sprünge am Rand des Motivs zählen nicht mehr als eine Rundung
        const f = 1 / (m2 + m0 * m0);
        A[i] = (gx * gx - gy * gy) * f;
        B[i] = 2 * gx * gy * f;
      }
    }
    const near = Math.max(1, side * 0.012), far = Math.max(2, side * 0.06);
    const a1 = blur(A, w, h, near), b1 = blur(B, w, h, near), a2 = blur(A, w, h, far), b2 = blur(B, w, h, far);
    for (let i = 0; i < A.length; i++) { A[i] = a1[i] + 0.25 * a2[i]; B[i] = b1[i] + 0.25 * b2[i]; }
    const turn = mode === 'along' ? Math.PI / 2 : 0;
    const at = (x, y) => clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1), REST = 0.06; // Gewicht des Ersatzwinkels
    const dir = (x, y, rest = 0) => {
      const i = at(x, y), r = 2 * (rest - turn);
      return 0.5 * Math.atan2(B[i] + REST * Math.sin(r), A[i] + REST * Math.cos(r)) + turn;
    };
    dir.sure = (x, y) => { const i = at(x, y), m = Math.hypot(A[i], B[i]); return m / (m + REST); };
    return dir;
  }

  /** Linienzug entlang glätten (Gauß); die Enden bleiben liegen, geschlossene Züge bleiben geschlossen. */
  function relax(q, sigma) {
    const n = q.length / 2, closed = n > 4 && q[0] === q[2 * n - 2] && q[1] === q[2 * n - 1], m = closed ? n - 1 : n;
    const s = closed ? Math.min(sigma, m / 12) : sigma, R = Math.ceil(2.5 * s);
    if (s < 0.3 || m < 3) return q;
    const out = [];
    for (let k = 0; k < m; k++) {
      const r = closed ? R : Math.min(R, k, m - 1 - k);
      let x = 0, y = 0, sum = 0;
      for (let i = -r; i <= r; i++) { const j = (k + i + m) % m, g = Math.exp(-(i * i) / (2 * s * s)); x += q[2 * j] * g; y += q[2 * j + 1] * g; sum += g; }
      out.push(x / sum, y / sum);
    }
    if (closed) out.push(out[0], out[1]);
    return out;
  }

  /**
   * Umrisse aus der KI-Strichzeichnung { data (dunkel auf weiß), w, h }: Striche als Mittellinien, breite dunkle Flächen
   * (Haare, Pupillen) als Rand. amount 0…1: wie schwache Linien noch zählen, mm: mm je Pixel dieses Bildes.
   * Ergebnis: Linienzüge in dessen Pixeln.
   */
  function outlines(lines, amount, minMm, mm) {
    const { w, h, data } = lines, n = w * h;
    if (w < 8 || h < 8) return [];
    const strong = 0.9 - 0.75 * clamp(amount, 0, 1), weak = strong * 0.6; // Dunkelheit
    // schwache Stellen zählen nur im Anschluss an kräftige: Linien reißen nicht ab, Schmutz bleibt weg
    const bits = new Uint8Array(n), stack = [];
    const dark = (i) => 1 - data[i] / 255;
    for (let i = 0; i < n; i++) if (dark(i) > strong) { bits[i] = 1; stack.push(i); }
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i / w) | 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
        const j = yy * w + xx;
        if (!bits[j] && dark(j) > weak) { bits[j] = 1; stack.push(j); }
      }
    }
    const P = Proc(), R = Math.max(4, Math.max(w, h) * 0.008), min = Math.max(3, minMm / mm);
    let out = [];
    // breite Flächen: was nach Abtragen um R noch übrig ist, wieder um R erweitert
    const depth2 = P.distanceTransformSq(bits, w, h, 0), core = new Uint8Array(n);
    let any = false;
    for (let i = 0; i < n; i++) if (bits[i] && depth2[i] > R * R) { core[i] = 1; any = true; }
    if (any) {
      const d2 = P.distanceTransformSq(core, w, h, 1), F = new Float32Array(n);
      for (let i = 0; i < n; i++) if (bits[i] && d2[i] <= (R + 1) * (R + 1)) { F[i] = 1; bits[i] = 0; }
      for (let x = 0; x < w; x++) F[x] = F[n - 1 - x] = 0;
      for (let y = 0; y < h; y++) F[y * w] = F[y * w + w - 1] = 0;
      out = contour(blur(F, w, h, 1), w, h, 0.5);
    }
    out.push(...LW.chain(P.centerEdges(bits, w, h, Math.min(min, 12)), (i) => [i % w, (i / w) | 0]));
    return out.filter((q) => LW.polyLength(q) >= min).map((q) => relax(q, 1.6));
  }

  const idx = (ctx, x, y) => clamp(Math.round(y), 0, ctx.h - 1) * ctx.w + clamp(Math.round(x), 0, ctx.w - 1);

  /* ------------------------------------------------------------------ */
  /* Richtungsfelder                                                    */
  /* ------------------------------------------------------------------ */

  /** Richtungsfeld θ(x, y) nach Art. scaleMm: Größe der Muster. */
  function field(ctx, kind, { scaleMm = 20, angle = 0, strength = 1 } = {}) {
    const { w, h, mm, rnd } = ctx;
    const sc = Math.max(4, scaleMm / mm);
    if (kind === 'edge') {
      const e = ctx.edges(1.2), edge = (x, y) => e.tan[idx(ctx, x, y)];
      return ctx.form ? (x, y) => ctx.form(x, y, edge(x, y)) : edge;
    }
    if (kind === 'wave') {
      const a = rad(angle), c = Math.cos(a), s = Math.sin(a);
      return (x, y) => a + strength * 0.9 * Math.sin((TAU * (c * x + s * y)) / (2 * sc));
    }
    if (kind === 'swirl') {
      // mehrere Wirbel mit wechselndem Drehsinn, gewichtet nach Abstand
      const n = clamp(Math.round((w * h) / (sc * sc * 6)), 1, 40);
      const v = Array.from({ length: n }, (_, i) => [rnd() * w, rnd() * h, i & 1 ? -1 : 1]);
      return (x, y) => {
        let fx = 0, fy = 0;
        for (const [cx, cy, d] of v) {
          const dx = x - cx, dy = y - cy, q = d / (dx * dx + dy * dy + sc);
          fx -= dy * q; fy += dx * q;
        }
        return Math.atan2(fy, fx) + 0.25 * strength;
      };
    }
    // Felder aus Höhenlinien einer Funktion: Linien laufen senkrecht zum Gefälle
    let f;
    if (kind === 'petal') {
      const cx = w / 2, cy = h / 2, n = Math.max(2, Math.round(angle) || 6);
      f = (x, y) => Math.hypot(x - cx, y - cy) / (1 + 0.28 * strength * Math.cos(n * Math.atan2(y - cy, x - cx)));
    } else if (kind === 'rings') {
      // Ringe wie ein Fingerabdruck, von den Helligkeiten verbogen
      const b = blur(ctx.T, w, h, Math.max(2, sc / 3));
      const cx = w / 2, cy = h / 2;
      const at = (x, y) => b[idx(ctx, x, y)];
      f = (x, y) => Math.hypot(x - cx, (y - cy) * 0.8) + strength * sc * 3.2 * at(x, y);
    } else { // 'current': weiche Strömung aus Zufallswellen
      const k = Array.from({ length: 7 }, () => {
        const a = rnd() * TAU, q = (TAU / (sc * 4)) * (0.5 + rnd());
        return [Math.cos(a) * q, Math.sin(a) * q, rnd() * TAU, 1 / (q * sc)];
      });
      f = (x, y) => { let s = 0; for (const [a, b, p, g] of k) s += g * Math.sin(a * x + b * y + p); return s; };
    }
    const e = kind === 'rings' ? Math.max(1, sc / 8) : 0.75;
    return (x, y) => Math.atan2(f(x + e, y) - f(x - e, y), -(f(x, y + e) - f(x, y - e)));
  }

  /* ------------------------------------------------------------------ */
  /* Freie Striche                                                      */
  /* ------------------------------------------------------------------ */

  /** Rest-Dunkelheit: jeder Strich verbraucht die Farbe, die er aufträgt. */
  function makeInk(ctx, src, gain) {
    const { w, h, lw } = ctx;
    const R = Float32Array.from(src);
    for (let i = 0; i < R.length; i++) if (ctx.T[i] <= ctx.blank) R[i] = 0;
    let total = 0;
    for (let i = 0; i < R.length; i++) total += R[i];
    const r = Math.max(1, Math.ceil(lw / 2));
    const k = [];
    let sum = 0;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const g = Math.exp(-(x * x + y * y) / (0.5 * (lw * lw + 1))); k.push([x, y, g]); sum += g; }
    for (const q of k) q[2] *= (lw * gain) / sum; // je Pixel Weg so viel, wie die Linie breit ist
    const ink = { R, total, left: total };
    ink.carve = (x0, y0, x1, y1) => {
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len)), f = len / n;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
        for (const [kx, ky, g] of k) {
          const px = x + kx, py = y + ky;
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const j = py * w + px, old = R[j], now = Math.max(-0.35, old - g * f);
          R[j] = now;
          ink.left -= Math.max(0, old) - Math.max(0, now);
        }
      }
    };
    ink.carvePoly = (p) => { for (let i = 2; i < p.length; i += 2) ink.carve(p[i - 2], p[i - 1], p[i], p[i + 1]); };
    /** Dunkelster von n zufälligen Punkten. */
    ink.darkest = (n) => {
      let best = -1, bv = 0;
      for (let i = 0; i < n; i++) { const j = (ctx.rnd() * R.length) | 0; if (R[j] > bv) { bv = R[j]; best = j; } }
      return best < 0 ? null : { x: best % w, y: (best / w) | 0, v: bv };
    };
    return ink;
  }

  /** Mittlere Rest-Dunkelheit entlang eines Linienzugs (außerhalb des Bildes zählt als −1). */
  function pathInk(ctx, R, p) {
    const { w, h } = ctx;
    let s = 0, n = 0;
    for (let i = 2; i < p.length; i += 2) {
      const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1];
      const m = Math.max(1, Math.round(Math.hypot(dx, dy) / 1.5));
      for (let j = 1; j <= m; j++) {
        const x = Math.round(p[i - 2] + (dx * j) / m), y = Math.round(p[i - 1] + (dy * j) / m);
        s += x < 0 || y < 0 || x >= w || y >= h ? -1 : R[y * w + x];
        n++;
      }
    }
    return s / n;
  }

  const ellipse = (x0, y0, x1, y1, ratio, n = 20) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = Math.hypot(x1 - x0, y1 - y0) / 2, b = a * ratio, t0 = Math.atan2(y1 - y0, x1 - x0);
    const p = [];
    for (let i = 0; i < n; i++) {
      const t = (TAU * i) / n + Math.PI, c = a * Math.cos(t), s = b * Math.sin(t);
      p.push(cx + c * Math.cos(t0) - s * Math.sin(t0), cy + c * Math.sin(t0) + s * Math.cos(t0));
    }
    p.push(p[0], p[1]);
    return p;
  };

  /**
   * Freie Striche: vom Ende des letzten Strichs in die dunkelste erreichbare Richtung, bis der
   * gewünschte Anteil der Dunkelheit gezeichnet ist. kind: line | maze | rect | ellipse | bend | sbend | sweep
   */
  function strokes(ctx, p, kind) {
    const { mm, rnd } = ctx;
    const edge = p.follow > 0 || p.edge > 0 ? ctx.edges(0.5) : null;
    let src = ctx.T;
    if (p.edge > 0) {
      src = Float32Array.from(ctx.T);
      for (let i = 0; i < src.length; i++) if (src[i] > ctx.blank || edge.mag[i] > 0.15) src[i] += p.edge * 0.5 * edge.mag[i];
    }
    const ink = makeInk(ctx, src, 1);
    const { R } = ink, form = ctx.form;
    const stop = ink.total * (1 - clamp(p.coverage, 1, 100) / 100);
    const lo = Math.max(1, Math.min(p.min, p.max) / mm), hi = Math.max(1, Math.max(p.min, p.max) / mm);
    const dirs = Math.max(2, Math.round(p.dirs || 18));
    const change = (p.change ?? 30) / 100;
    const a0 = rad(p.angle || 0);
    const out = [];
    let misses = 0;
    while (ink.left > stop && misses < 40) {
      const st = ink.darkest(160);
      if (!st || st.v < 0.06) { misses++; continue; }
      let x = st.x, y = st.y, head = null, start = 0, steps = 0;
      const run = [x, y];
      for (; steps < (p.run || 400); steps++) {
        let best = null, bs = -Infinity, bi = 0, bh = 0;
        const along = form ? form(x, y) : 0, pull = form ? 0.5 * form.sure(x, y) : 0;
        for (let i = 0; i < dirs; i++) {
          const len = lo + (hi - lo) * rnd();
          let q, ang, h2;
          if (kind === 'maze') {
            ang = a0 + (Math.floor(rnd() * 4) * Math.PI) / 2;
            q = [x, y, x + len * Math.cos(ang), y + len * Math.sin(ang)];
          } else if (kind === 'rect') {
            const u = (rnd() < 0.5 ? -1 : 1) * len, v = (rnd() < 0.5 ? -1 : 1) * (lo + (hi - lo) * rnd());
            const c = Math.cos(a0), s = Math.sin(a0);
            ang = Math.atan2(v, u);
            q = [x, y, x + c * u, y + s * u, x + c * u - s * v, y + s * u + c * v];
          } else if (kind === 'sweep') {
            // Bogen, der in der bisherigen Richtung beginnt: die Linie knickt nie ab
            const h0 = head ?? rnd() * TAU, turn = (2 * rnd() - 1) * (0.25 + 2.2 * p.bend);
            const n = Math.max(3, Math.ceil(len / 2.5));
            q = [x, y];
            let px = x, py = y, t = h0;
            for (let j = 0; j < n; j++) { t += turn / n; px += (len / n) * Math.cos(t); py += (len / n) * Math.sin(t); q.push(px, py); }
            ang = h0 + turn / 2; h2 = t;
          } else {
            ang = rnd() * TAU;
            const ex = x + len * Math.cos(ang), ey = y + len * Math.sin(ang);
            if (kind === 'ellipse') q = ellipse(x, y, ex, ey, 0.35 + 0.4 * rnd(), 14);
            else if (kind === 'bend' || kind === 'sbend') {
              const b = (2 * rnd() - 1) * len * p.bend, nx = -Math.sin(ang) * b, ny = Math.cos(ang) * b;
              const g = kind === 'sbend' ? -1 : 1;
              const c1x = x + (ex - x) / 3 + nx, c1y = y + (ey - y) / 3 + ny, c2x = x + (2 * (ex - x)) / 3 + g * nx, c2y = y + (2 * (ey - y)) / 3 + g * ny;
              const n = Math.max(3, Math.min(16, Math.ceil(len / 3)));
              q = [x, y];
              for (let j = 1; j <= n; j++) {
                const t = j / n, u = 1 - t;
                q.push(u * u * u * x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex, u * u * u * y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey);
              }
            } else q = [x, y, ex, ey];
          }
          const d = pathInk(ctx, R, q);
          let sc = d;
          if (p.straight > 0 && head !== null) sc += (p.straight / 100) * 0.5 * Math.cos(ang - head);
          if (p.follow > 0) { const e = idx(ctx, x, y); sc += (p.follow / 100) * edge.mag[e] * Math.abs(Math.cos(ang - edge.tan[e])); }
          if (form) sc += pull * Math.abs(Math.cos(ang - along));
          if (p.chance > 0) sc += (p.chance / 100) * 0.4 * (rnd() - 0.5);
          if (sc > bs) { bs = sc; best = q; bi = d; bh = h2 ?? ang; }
        }
        if (!best || bi < 0.05) break;
        if (!steps) start = bi;
        else if (steps >= 6 && bi < start * (1 - change)) break;
        ink.carvePoly(best);
        if (kind === 'ellipse') {
          out.push(best);
          const m = (best.length >> 2) * 2 & ~1; // gegenüberliegender Punkt: dort geht es weiter
          x = best[m]; y = best[m + 1];
        } else {
          for (let j = 2; j < best.length; j++) run.push(best[j]);
          x = best[best.length - 2]; y = best[best.length - 1];
        }
        head = bh;
        if (ink.left <= stop) { steps++; break; }
      }
      if (run.length >= 4) out.push(run);
      // zu kurze Ansätze nicht endlos wiederholen: die Stelle gilt als erledigt
      if (!steps) { misses++; R[st.y * ctx.w + st.x] = 0; } else misses = 0;
    }
    return out;
  }

  /** Striche entlang eines Richtungsfelds, am dunkelsten Punkt begonnen und beidseitig verlängert. */
  function fieldStrokes(ctx, p, dir) {
    const { w, h, mm } = ctx;
    const ink = makeInk(ctx, ctx.T, 1), { R } = ink;
    const stop = ink.total * (1 - clamp(p.coverage, 1, 100) / 100);
    const maxN = Math.max(3, p.len / mm), minN = Math.max(2, 0.8 / mm);
    const out = [];
    let misses = 0;
    while (ink.left > stop && misses < 60) {
      const st = ink.darkest(160);
      if (!st || st.v < 0.06) { misses++; continue; }
      const limit = Math.max(0.05, st.v * 0.35);
      const half = (sign) => {
        const q = [];
        let x = st.x, y = st.y, a = null;
        for (let i = 0; i < maxN / 2; i++) {
          let t = dir(x, y) + (sign < 0 ? Math.PI : 0);
          if (a !== null && Math.cos(t - a) < 0) t += Math.PI; // Felder ohne Vorzeichen nicht umkehren
          a = t;
          x += Math.cos(t); y += Math.sin(t);
          if (x < 0 || y < 0 || x > w - 1 || y > h - 1 || R[idx(ctx, x, y)] < limit) break;
          q.push(x, y);
        }
        return q;
      };
      const f = half(1), b = half(-1);
      const q = [];
      for (let i = b.length - 2; i >= 0; i -= 2) q.push(b[i], b[i + 1]);
      q.push(st.x, st.y, ...f);
      if (q.length / 2 < minN) { misses += 0.02; R[st.y * w + st.x] = Math.min(R[st.y * w + st.x], 0.05); continue; }
      misses = 0;
      ink.carvePoly(q);
      out.push(q);
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Schraffur, Zeilen, Spirale                                         */
  /* ------------------------------------------------------------------ */

  /** Parallele Linien über das ganze Bild: fn(x0, y0, x1, y1, k) je Linie. */
  function eachLine(ctx, angle, gap, fn) {
    const { w, h } = ctx;
    const a = rad(angle), c = Math.cos(a), s = Math.sin(a);
    const us = [0, c * w, s * h, c * w + s * h], vs = [0, -s * w, c * h, -s * w + c * h];
    const v0 = Math.min(...vs), v1 = Math.max(...vs), u0 = Math.min(...us), u1 = Math.max(...us);
    for (let k = 0, v = v0 + gap / 2; v < v1; v += gap, k++) {
      // Schnitt mit dem Bildrechteck
      let lo = u0, hi = u1;
      const cut = (o, d, max) => {
        if (Math.abs(d) < 1e-9) { if (o < 0 || o > max) hi = lo - 1; return; }
        const t0 = (0 - o) / d, t1 = (max - o) / d;
        lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
      };
      cut(-s * v, c, w - 1); cut(c * v, s, h - 1);
      if (hi - lo > 1) fn(c * lo - s * v, s * lo + c * v, c * hi - s * v, s * hi + c * v, k);
    }
  }

  /** Linien dort, wo test(x, y) gilt; kürzere Stücke als min Pixel entfallen, kürzere Lücken werden überbrückt. */
  function dashLine(x0, y0, x1, y1, test, min, bridge, out) {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len)), ux = (x1 - x0) / n, uy = (y1 - y0) / n;
    let a = -1, b = -1;
    const flush = () => { if (a >= 0 && b - a >= min) out.push([x0 + ux * a, y0 + uy * a, x0 + ux * b, y0 + uy * b]); a = -1; };
    for (let i = 0; i <= n; i++) {
      if (test(x0 + ux * i, y0 + uy * i)) { if (a < 0) a = i; b = i; }
      else if (a >= 0 && i - b > bridge) flush();
    }
    flush();
  }

  function hatching(ctx, p) {
    const out = [];
    const gap = Math.max(0.8, p.gap / ctx.mm), L = Math.round(p.layers);
    const from = Math.max(ctx.blank, p.start);
    const min = Math.max(1, p.min / ctx.mm);
    for (let i = 0; i < L; i++) {
      const th = L > 1 ? from + ((0.82 - from) * i) / (L - 1) : from;
      if (ctx.form) { const off = rad([0, 90, 45, 135][i]); out.push(...formLines(ctx, th, gap, p.min, (x, y) => ctx.form(x, y, rad(p.angle)) + off)); continue; }
      eachLine(ctx, p.angle + [0, 90, 45, 135][i], gap, (x0, y0, x1, y1) => dashLine(x0, y0, x1, y1, (x, y) => ctx.at(x, y) > th, min, 2, out));
    }
    return out;
  }

  /** Linien in gleichem Abstand gap (Pixel) entlang dir, nur wo es dunkler als th ist. */
  function formLines(ctx, th, gap, minMm, dir) {
    const { w, h, mm } = ctx, B = (ctx.soft ??= blur(ctx.T, w, h, 0.8)), S = new Float32Array(w * h);
    for (let i = 0; i < S.length; i++) S[i] = B[i] > th && ctx.T[i] > ctx.blank ? 1 : 0;
    const sub = makeCtx(S, w, h, mm, ctx.lw * mm, 1, 0.5);
    return evenLines(sub, { gapDark: gap * mm, gapLight: gap * mm, min: minMm }, dir);
  }

  const WAVE_SHAPES = {
    sine: Math.sin,
    zigzag: (t) => { const u = (((t / TAU) % 1) + 1) % 1; return u < 0.25 ? 4 * u : u < 0.75 ? 2 - 4 * u : 4 * u - 4; },
    saw: (t) => 2 * ((((t / TAU) % 1) + 1) % 1) - 1,
    square: (t) => (Math.sin(t) >= 0 ? 1 : -1),
  };

  /**
   * Linie, die entlang einer Leitlinie schwingt: dunkel = hoch und dicht. base(s) → [x, y, Richtung],
   * s von 0 bis len in Pixeln. Ergebnis: Linienzüge (mehrere, wenn helle Stellen leer bleiben).
   */
  function wiggle(ctx, base, len, p, gap) {
    const out = [];
    const shape = WAVE_SHAPES[p.shape] || null; // null = Schlaufen
    const perPx = Math.max(0, p.density) * ctx.mm * TAU; // Phase je Pixel bei Schwarz
    const amp = (p.height / 2) * gap;
    let cur = null, ph = 0, s = 0;
    const dens = (d) => perPx * (p.slow + (1 - p.slow) * d);
    for (;;) {
      const [x, y, a] = base(s);
      const inside = x >= -1 && y >= -1 && x <= ctx.w && y <= ctx.h;
      const d = inside ? ctx.at(x, y) : 0;
      const calm = d <= Math.max(p.calm, ctx.blank);
      if (!inside || (calm && p.skip)) cur = null;
      else {
        const A = calm ? 0 : amp * Math.min(1, 0.15 + d * 0.95);
        let ox, oy;
        if (shape) { const v = A * shape(ph); ox = -Math.sin(a) * v; oy = Math.cos(a) * v; }
        else { const u = A * Math.cos(ph), v = A * Math.sin(ph); ox = Math.cos(a) * u - Math.sin(a) * v; oy = Math.sin(a) * u + Math.cos(a) * v; }
        if (!cur) { cur = []; out.push(cur); }
        // Ausschläge am Bildrand anlegen statt abschneiden: eine durchgehende Linie bleibt eine
        cur.push(clamp(x + ox, 0, ctx.w - 1), clamp(y + oy, 0, ctx.h - 1));
      }
      if (s >= len) break;
      const w = calm ? 0 : dens(d);
      // fein genug für die Welle, aber höchstens ein Pixel weit
      const ds = Math.min(1, w > 0 ? TAU / 12 / w : 1);
      ph += w * ds;
      s = Math.min(len, s + ds);
    }
    return out.filter((q) => q.length >= 4);
  }

  function rows(ctx, p) {
    const gap = Math.max(1, p.gap / ctx.mm);
    let out = [];
    for (const turn of p.cross ? [0, 90] : [0]) {
      const lines = [];
      eachLine(ctx, p.angle + turn, gap, (x0, y0, x1, y1, k) => {
        if (k & 1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
        const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), c = Math.cos(a), s = Math.sin(a);
        lines.push(...wiggle(ctx, (t) => [x0 + c * t, y0 + s * t, a], len, p, gap));
      });
      if (p.link && !p.skip && lines.length) { const q = []; for (const l of lines) for (const v of l) q.push(v); out.push(q); }
      else out = out.concat(lines);
    }
    return out;
  }

  function spiral(ctx, p) {
    const { w, h } = ctx;
    const gap = Math.max(1, p.gap / ctx.mm);
    const cx = (w * p.cx) / 100, cy = (h * p.cy) / 100;
    const R = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
    const k = gap / TAU; // archimedische Spirale r = k·θ
    const len = (R * R) / (2 * k);
    // Winkel mit der Länge mitführen: dθ = ds / √(r² + k²)
    let th = 0, last = 0;
    return wiggle(ctx, (s) => {
      th += (s - last) / Math.hypot(k * th, k); last = s;
      const r = k * th;
      return [cx + r * Math.cos(th), cy + r * Math.sin(th), th + Math.atan2(r, k)];
    }, len, p, gap);
  }

  /* ------------------------------------------------------------------ */
  /* Gleichmäßige Linien                                                */
  /* ------------------------------------------------------------------ */

  /**
   * Linien entlang eines Richtungsfelds, die sich nicht berühren: Abstand nach Dunkelheit zwischen
   * gapDark und gapLight. Jede Linie hält um sich herum einen Streifen frei (nach Jobard & Lefer).
   */
  function evenLines(ctx, p, dir) {
    const { w, h, mm } = ctx;
    const g0 = Math.max(1.2, p.gapDark / mm), g1 = Math.max(g0, p.gapLight / mm);
    const gapAt = (x, y) => clamp(g0 / Math.max(0.02, ctx.at(x, y)), g0, g1);
    const owner = new Int32Array(w * h), pos = new Int32Array(w * h);
    const free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && ctx.at(x, y) > ctx.blank;
    const stamp = (x, y, id, at) => {
      const r = gapAt(x, y) * 0.78, r2 = r * r;
      for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(h - 1, y + r); j++) {
        const dx = Math.sqrt(Math.max(0, r2 - (j - y) ** 2));
        for (let i = Math.max(0, Math.ceil(x - dx)); i <= Math.min(w - 1, x + dx); i++) {
          const k = j * w + i;
          if (!owner[k]) { owner[k] = id; pos[k] = at; }
        }
      }
    };
    const minLen = Math.max(4, p.min / mm);
    const out = [];
    let id = 0;
    const trace = (sx, sy) => {
      id++;
      const pts = [];
      for (const sign of [1, -1]) {
        let x = sx, y = sy, a = null, n = 0;
        const q = [], maxN = 20000;
        while (n < maxN) {
          let t = dir(x, y) + (sign < 0 ? Math.PI : 0);
          if (a !== null && Math.cos(t - a) < 0) t += Math.PI;
          if (a !== null) { let d = Math.atan2(Math.sin(t - a), Math.cos(t - a)); d = clamp(d, -0.35, 0.35); t = a + d; } // keine Haken an Störstellen
          a = t;
          x += Math.cos(t); y += Math.sin(t); n++;
          if (!free(x, y)) break;
          const k = (y | 0) * w + (x | 0), at = sign * n;
          // fremder Streifen oder der eigene von früher (die Linie läuft in sich zurück)
          if (owner[k] && (owner[k] !== id || Math.abs(pos[k] - at) > 4 * gapAt(x, y) + 4)) break;
          q.push(x, y);
          if (n % 3 === 0) stamp(x, y, id, at);
        }
        if (sign > 0) pts.push(q);
        else { const r = []; for (let i = q.length - 2; i >= 0; i -= 2) r.push(q[i], q[i + 1]); pts.unshift(r); }
      }
      const line = [...pts[0], sx, sy, ...pts[1]];
      if (line.length / 2 >= minLen) { stamp(sx, sy, id, 0); out.push(line); return line; }
      // zu kurz: Streifen wieder freigeben, sonst bliebe dort ein Loch
      for (let i = 0; i < line.length; i += 2) {
        const r = Math.ceil(gapAt(line[i], line[i + 1]) * 0.8);
        for (let yy = Math.max(0, (line[i + 1] | 0) - r); yy <= Math.min(h - 1, (line[i + 1] | 0) + r); yy++) {
          for (let xx = Math.max(0, (line[i] | 0) - r); xx <= Math.min(w - 1, (line[i] | 0) + r); xx++) { const k = yy * w + xx; if (owner[k] === id) owner[k] = 0; }
        }
      }
      return null;
    };
    const open = (x, y) => free(x, y) && !owner[(y | 0) * w + (x | 0)];
    const queue = [];
    const neighbours = (line) => {
      for (let i = 2; i < line.length; i += 2 * Math.max(2, Math.round(g0))) {
        const a = Math.atan2(line[i + 1] - line[i - 1], line[i] - line[i - 2]) + Math.PI / 2, g = gapAt(line[i], line[i + 1]);
        queue.push(line[i] + g * Math.cos(a), line[i + 1] + g * Math.sin(a), line[i] - g * Math.cos(a), line[i + 1] - g * Math.sin(a));
      }
    };
    const grow = (x, y) => {
      if (!open(x, y)) return;
      const l = trace(x, y);
      if (l) neighbours(l);
      // erst dicht neben vorhandenen Linien weiter – das ergibt die gleichmäßigsten Abstände
      for (let i = 0; i < queue.length; i += 2) if (open(queue[i], queue[i + 1])) { const q = trace(queue[i], queue[i + 1]); if (q) neighbours(q); }
      queue.length = 0;
    };
    const step = Math.max(2, Math.round(g0));
    const seeds = [];
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) seeds.push([x, y, ctx.at(x, y) + 0.2 * ctx.rnd()]);
    seeds.sort((a, b) => b[2] - a[2]);
    for (const [x, y] of seeds) grow(x, y);
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Formen und Raster                                                  */
  /* ------------------------------------------------------------------ */

  /** Geschlossene Form um (x, y) mit Radius r, Drehung a. */
  function shape(kind, x, y, r, a = 0) {
    const poly = (n, f) => {
      const q = [];
      for (let i = 0; i < n; i++) { const t = a + (TAU * i) / n - Math.PI / 2, k = r * f(i); q.push(x + k * Math.cos(t), y + k * Math.sin(t)); }
      q.push(q[0], q[1]);
      return q;
    };
    if (kind === 'square') return poly(4, () => 1);
    if (kind === 'triangle') return poly(3, () => 1.1);
    if (kind === 'hexagon') return poly(6, () => 1);
    if (kind === 'star') return poly(10, (i) => (i & 1 ? 0.45 : 1.1));
    if (kind === 'flower') return poly(60, (i) => 0.7 + 0.35 * Math.cos((5 * TAU * i) / 60));
    if (kind === 'heart') return poly(40, (i) => { const t = (TAU * i) / 40; return 0.75 - 0.35 * Math.cos(t) + (0.35 * Math.cos(t) * Math.sqrt(Math.abs(Math.sin(t))) * -1) / (Math.cos(t) < 0 ? 2 : 1.2) + 0.05; });
    return poly(Math.max(10, Math.min(48, Math.round(6 + r * 4))), () => 1);
  }
  const cross = (x, y, r, a) => [[x - r * Math.cos(a), y - r * Math.sin(a), x + r * Math.cos(a), y + r * Math.sin(a)], [x + r * Math.sin(a), y - r * Math.cos(a), x - r * Math.sin(a), y + r * Math.cos(a)]];

  function mark(kind, x, y, r, a) { return kind === 'cross' ? cross(x, y, r, a) : [shape(kind, x, y, r, a)]; }

  /** Zellen eines gedrehten Rasters: fn(x, y, Spalte, Zeile). */
  function grid(ctx, gap, angle, stagger, fn) {
    const { w, h } = ctx;
    const a = rad(angle), c = Math.cos(a), s = Math.sin(a), n = Math.ceil(Math.hypot(w, h) / 2 / gap) + 1;
    for (let j = -n; j <= n; j++) {
      for (let i0 = -n; i0 <= n; i0++) {
        const i = j & 1 ? -i0 : i0;
        const u = (i + (stagger && j & 1 ? 0.5 : 0)) * gap, v = j * gap;
        const x = w / 2 + c * u - s * v, y = h / 2 + s * u + c * v;
        if (x >= 0 && y >= 0 && x < w && y < h) fn(x, y, i + n, j + n);
      }
    }
  }

  /** Ausrichtung einer Marke nach Auswahl. */
  function turner(ctx, mode, angle) {
    if (ctx.form) {
      const own = turner({ ...ctx, form: null }, mode, angle); // gilt, wo die Fläche eben ist
      return (x, y) => ctx.form(x, y, own(x, y));
    }
    if (mode === 'random') return () => ctx.rnd() * Math.PI;
    if (mode === 'along' || mode === 'across') { const e = ctx.edges(0.8), o = mode === 'across' ? Math.PI / 2 : 0; return (x, y) => e.tan[idx(ctx, x, y)] + o; }
    return () => rad(angle || 0);
  }

  function halftone(ctx, p) {
    const gap = Math.max(1.5, p.gap / ctx.mm), out = [];
    const turn = turner(ctx, p.turn, 0);
    const mean = blur(ctx.T, ctx.w, ctx.h, gap / 3.5);
    grid(ctx, gap, p.angle, p.stagger, (x, y) => {
      const d = mean[idx(ctx, x, y)];
      if (d <= ctx.blank) return;
      const r = (gap / 2) * p.size * Math.sqrt(d), a = turn(x, y);
      for (let k = 0; k < p.rings; k++) { const q = (r * (p.rings - k)) / p.rings; if (q > 0.25) out.push(...mark(p.shape, x, y, q, a)); }
    });
    return out;
  }

  /**
   * Zeichen aus p.letters in der gewählten Schrift: Map Zeichen → Linienzüge, Mitte im Ursprung, Versalhöhe 1.
   * Geladene Schriften sind breiter und höher als die eigene – dann werden alle Zeichen gemeinsam kleiner, damit sie in
   * ihr Feld passen. Die Grundlinie bleibt gleich.
   */
  function letterFace(ctx, p) {
    const face = new Map(), font = p.font ? ctx.fonts && ctx.fonts[p.font] : null;
    if (!font) {
      if (p.font) ctx.note = `Die Schrift „${Fo.get(p.font).name}“ ist nicht geladen – gezeichnet wird mit der mitgelieferten.`;
      for (const c of String(p.letters || '').toUpperCase()) if (LW.glyph(c)) face.set(c, LW.glyph(c).map((q) => q.map((v, i) => v - (i & 1 ? 0.5 : 1 / 3))));
      return face;
    }
    let w = 0, y0 = 0, y1 = 1;
    for (const c of String(p.letters || '')) {
      const st = font.get(c)?.st, b = st && LW.bounds(st);
      if (!b || face.has(c)) continue;
      const mid = (b[0] + b[2]) / 2;
      face.set(c, st.map((q) => q.map((v, i) => (i & 1 ? v : v - mid))));
      w = Math.max(w, b[2] - b[0]); y0 = Math.min(y0, b[1]); y1 = Math.max(y1, b[3]);
    }
    const f = Math.min(1, 1 / w, 1.15 / (y1 - y0)), my = (y0 + y1) / 2;
    for (const [c, st] of face) face.set(c, st.map((q) => q.map((v, i) => (i & 1 ? v - my : v) * f)));
    return face;
  }
  /** Liefert je Stelle das nächste Zeichen (als Linienzüge, null = Leerzeichen). */
  function letterPicker(ctx, p) {
    const face = letterFace(ctx, p), ink = new Map([...face].map(([c, st]) => [c, st.reduce((s, q) => s + LW.polyLength(q), 0)]));
    // nach Tintenmenge sortiert (hell → dunkel)
    const sorted = [...face.keys()].sort((a, b) => ink.get(a) - ink.get(b)).map((c) => face.get(c));
    const text = [...(p.font && ctx.fonts?.[p.font] ? String(p.letters || '') : String(p.letters || '').toUpperCase())].filter((c) => c === ' ' || face.has(c)).map((c) => face.get(c) || null);
    let n = 0;
    if (!sorted.length) return () => null;
    if (p.pick === 'text') return () => text[n++ % text.length];
    if (p.pick === 'random') return () => sorted[(ctx.rnd() * sorted.length) | 0];
    return (d) => sorted[clamp(Math.round(d * (sorted.length - 1)), 0, sorted.length - 1)];
  }
  function putLetter(strokes, x, y, size, a, out) {
    const c = Math.cos(a) * size, s = Math.sin(a) * size;
    for (const st of strokes) {
      const q = [];
      for (let i = 0; i < st.length; i += 2) { const u = st[i], v = st[i + 1]; q.push(x + c * u - s * v, y + s * u + c * v); }
      out.push(q);
    }
  }
  const upright = (a) => { a = ((a % Math.PI) + Math.PI) % Math.PI; return a > Math.PI / 2 ? a - Math.PI : a; }; // nie auf dem Kopf

  function letterGrid(ctx, p) {
    const gap = Math.max(2, p.gap / ctx.mm), out = [], pick = letterPicker(ctx, p), turn = turner(ctx, p.turn, 0);
    const mean = blur(ctx.T, ctx.w, ctx.h, gap / 3.5);
    const cells = [];
    grid(ctx, gap, p.angle, p.stagger, (x, y, i, j) => cells.push([x, y, i, j]));
    cells.sort((a, b) => a[3] - b[3] || a[2] - b[2]); // Leserichtung, damit sich der Text buchstabieren lässt
    for (const [x, y] of cells) {
      const d = mean[idx(ctx, x, y)];
      if (d <= ctx.blank) continue;
      const ch = pick(d);
      if (ch) putLetter(ch, x, y, gap * p.size * (p.grow ? 0.35 + 0.75 * d : 0.85), upright(turn(x, y)) + (p.turn === 'none' ? rad(p.angle) : 0), out);
    }
    return out;
  }

  function dashGrid(ctx, p) {
    const gap = Math.max(1.5, p.gap / ctx.mm), out = [], turn = turner(ctx, p.turn, p.dashAngle);
    grid(ctx, gap, p.angle, p.stagger, (x, y) => {
      const d = ctx.at(x, y);
      if (d <= ctx.blank) return;
      const r = (gap / 2) * p.size * d, a = turn(x, y), c = r * Math.cos(a), s = r * Math.sin(a);
      if (r > 0.3) out.push([x - c, y - s, x + c, y + s]);
    });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Punkte                                                             */
  /* ------------------------------------------------------------------ */

  /** Nächster Punkt je Pixel (Voronoi) durch zweimaliges Durchreichen der Nachbarn. */
  function labelMap(ctx, X, Y, n, labels) {
    const { w, h } = ctx;
    // alte Zuordnung gilt als Startwert weiter: zwischen zwei Glättungen wandern die Punkte kaum
    if (!labels) labels = new Int32Array(w * h).fill(-1);
    for (let i = 0; i < n; i++) labels[idx(ctx, X[i], Y[i])] = i;
    const test = (k, x, y, m) => {
      const b = labels[m];
      if (b < 0 || b === labels[k]) return;
      const a = labels[k];
      if (a < 0 || (X[b] - x) ** 2 + (Y[b] - y) ** 2 < (X[a] - x) ** 2 + (Y[a] - y) ** 2) labels[k] = b;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if (x) test(k, x, y, k - 1);
        if (y) { test(k, x, y, k - w); if (x) test(k, x, y, k - w - 1); if (x < w - 1) test(k, x, y, k - w + 1); }
      }
      for (let x = w - 2; x >= 0; x--) test(y * w + x, x, y, y * w + x + 1);
    }
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) {
        const k = y * w + x;
        if (x < w - 1) test(k, x, y, k + 1);
        if (y < h - 1) { test(k, x, y, k + w); if (x) test(k, x, y, k + w - 1); if (x < w - 1) test(k, x, y, k + w + 1); }
      }
      for (let x = 1; x < w; x++) test(y * w + x, x, y, y * w + x - 1);
    }
    return labels;
  }

  /**
   * Punkte nach Dunkelheit verteilen. place: 'quick' (Fehlerdiffusion, leicht zufällig), 'even' (danach
   * gewichtete Voronoi-Glättung) oder 'crisp' (zusätzlich volle Zellen teilen, leere entfernen).
   * Ergebnis: { X, Y, n, gap(i) }
   */
  /*
   * Mittlerer Restfehler der Fehlerdiffusion bei fester Schwelle 0,5, gemessen für die Dichten 1, 1/2, 1/4 …: erst wenn er
   * aufgebaut ist, stimmt die Punktzahl. Um ihn gesenkt, stimmt sie ab der ersten Zeile und an jeder Tonwertkante.
   */
  const ERROR_LEVEL = [-0.18, 0, 0.104, 0.146, 0.178, 0.198, 0.215, 0.232, 0.245, 0.254, 0.262, 0.265, 0.265];
  const errorLevel = (r) => {
    const e = clamp(-Math.log2(r), 0, ERROR_LEVEL.length - 1.001), i = Math.floor(e);
    return ERROR_LEVEL[i] + (ERROR_LEVEL[i + 1] - ERROR_LEVEL[i]) * (e - i);
  };

  function points(ctx, p, max = MAX_POINTS) {
    const { w, h, T, mm, rnd } = ctx;
    const g0 = Math.max(0.9, p.gapDark / mm), g1 = Math.max(g0, p.gapLight / mm);
    const rho = new Float32Array(w * h);
    let sum = 0;
    for (let i = 0; i < rho.length; i++) {
      const d = T[i];
      if (d <= ctx.blank) continue;
      const g = clamp(g0 / Math.pow(d, p.contrast / 2 + 0.25), g0, g1);
      rho[i] = Math.min(1, 1 / (0.866 * g * g));
      sum += rho[i];
    }
    if (sum > max) {
      const f = max / sum;
      for (let i = 0; i < rho.length; i++) rho[i] *= f;
      ctx.note = `Punktzahl auf ${max.toLocaleString('de-DE')} begrenzt – für mehr Zeichnung den Punktabstand vergrößern.`;
    }
    // Fehlerdiffusion in Schlangenlinien: gleichmäßiger als Würfeln, folgt den Tönen genau. Bei weit auseinanderliegenden
    // Punkten auf einem gröberen Raster (Felder mit b × b Pixeln), sonst bräuchte der erste Punkt hunderte Zeilen Anlauf.
    let peak = 0;
    for (let i = 0; i < rho.length; i++) if (rho[i] > peak) peak = rho[i];
    const b = peak > 0 ? clamp(Math.floor(Math.sqrt(0.12 / peak)), 1, Math.max(1, Math.min(w, h) >> 2)) : 1;
    const cw = Math.ceil(w / b), ch = Math.ceil(h / b);
    let cells = rho;
    if (b > 1) {
      cells = new Float32Array(cw * ch);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) cells[Math.floor(y / b) * cw + Math.floor(x / b)] += rho[i];
    }
    let X = [], Y = [];
    const put = (x, y) => { X.push(x + (rnd() - 0.5) * 0.9); Y.push(y + (rnd() - 0.5) * 0.9); };
    const putIn = (cx, cy, sum) => { // Pixel im Feld nach Dunkelheit auswürfeln
      let left = rnd() * sum, px = -1, py = -1;
      for (let y = cy * b; y < Math.min(h, (cy + 1) * b) && left >= 0; y++) for (let x = cx * b; x < Math.min(w, (cx + 1) * b) && left >= 0; x++) {
        const r = rho[y * w + x];
        if (r > 0) { px = x; py = y; left -= r; }
      }
      if (px >= 0) put(px, py);
    };
    let err = new Float32Array(cw + 2), next = new Float32Array(cw + 2);
    for (let y = 0; y < ch; y++) {
      const ltr = !(y & 1), s = ltr ? 1 : -1;
      for (let c = 0; c < cw; c++) {
        const x = ltr ? c : cw - 1 - c, r = cells[y * cw + x], v = r + err[x + 1];
        const on = r > 0 && v > 0.5 - errorLevel(r) + 0.35 * (rnd() - 0.5) ? 1 : 0;
        const e = r > 0 ? v - on : 0;
        if (on) { if (b > 1) putIn(x, y, r); else put(x, y); }
        err[x + 1 + s] += (e * 7) / 16; next[x + 1 - s] += (e * 3) / 16; next[x + 1] += (e * 5) / 16; next[x + 1 + s] += e / 16;
      }
      [err, next] = [next, err];
      next.fill(0);
    }
    const passes = p.place === 'quick' ? 0 : Math.round(p.passes);
    let labels = null;
    for (let it = 0; it < passes && X.length > 2; it++) {
      const n = X.length;
      labels = labelMap(ctx, X, Y, n, labels);
      const M = new Float64Array(n), W = new Float64Array(n), SX = new Float64Array(n), SY = new Float64Array(n);
      const even = p.place === 'even';
      for (let k = 0, y = 0; y < h; y++) {
        for (let x = 0; x < w; x++, k++) {
          const r = rho[k];
          if (!r) continue;
          // gleichmäßig: quadratisch gewichtet, damit die Dichte beim Glätten erhalten bleibt
          const l = labels[k], q = even ? r * r : r;
          M[l] += r; W[l] += q; SX[l] += q * x; SY[l] += q * y;
        }
      }
      if (even) {
        for (let i = 0; i < n; i++) if (W[i]) { X[i] = SX[i] / W[i]; Y[i] = SY[i] / W[i]; }
      } else {
        const nx = [], ny = [];
        const tol = 0.45 + 0.35 * (it / passes); // am Anfang strenger teilen und entfernen
        for (let i = 0; i < n; i++) {
          if (M[i] < 1 - tol) continue;
          const x = SX[i] / W[i], y = SY[i] / W[i];
          if (M[i] > 1 + tol && nx.length < max * 1.2) {
            const a = rnd() * TAU, r = 0.35 / Math.sqrt(Math.max(1e-6, rho[idx(ctx, x, y)] || 0.01));
            nx.push(clamp(x + r * Math.cos(a), 0, w - 1), clamp(x - r * Math.cos(a), 0, w - 1));
            ny.push(clamp(y + r * Math.sin(a), 0, h - 1), clamp(y - r * Math.sin(a), 0, h - 1));
          } else { nx.push(x); ny.push(y); }
        }
        if (nx.length !== n) labels = null;
        else if (nx.some((v, i) => Math.abs(v - X[i]) > 50)) labels = null;
        X = nx; Y = ny;
      }
    }
    const local = new Float32Array(X.length);
    for (let i = 0; i < X.length; i++) {
      const r = rho[idx(ctx, X[i], Y[i])] || 1 / (0.866 * g1 * g1);
      local[i] = 1 / Math.sqrt(0.866 * r);
    }
    return { X, Y, n: X.length, gap: local };
  }

  function triangulate(P) {
    const c = new Float64Array(P.n * 2);
    for (let i = 0; i < P.n; i++) { c[2 * i] = P.X[i]; c[2 * i + 1] = P.Y[i]; }
    return new (Del())(c);
  }
  /** Kanten der Triangulierung (jede einmal): [a, b, a, b, …] */
  function meshEdges(D) {
    const e = [];
    for (let i = 0; i < D.triangles.length; i++) if (i > D.halfedges[i]) e.push(D.triangles[i], D.triangles[i % 3 === 2 ? i - 2 : i + 1]);
    return e;
  }

  const sizeOf = (p, g, ctx) => (p.fit ? g * p.size : p.fixed / ctx.mm);

  const SPOT_MM = 0.1; // „einzelner Punkt“: etwa eine Strahlbreite, kürzere Wege macht der Motor nicht mit

  function pointMarks(ctx, p, kind) {
    const P = points(ctx, p), out = [];
    const turn = kind === 'dots' ? null : turner(ctx, p.turn, p.angle);
    const pick = kind === 'letters' ? letterPicker(ctx, p) : null;
    for (let i = 0; i < P.n; i++) {
      const x = P.X[i], y = P.Y[i], s = sizeOf(p, P.gap[i], ctx);
      if (kind === 'dots') {
        if (p.dot === 'spot') out.push([x - SPOT_MM / 2 / ctx.mm, y, x + SPOT_MM / 2 / ctx.mm, y]);
        else out.push(shape('circle', x, y, Math.max(0.2, s / 2)));
      } else if (kind === 'dashes') {
        const a = turn(x, y), c = (s / 2) * Math.cos(a), q = (s / 2) * Math.sin(a);
        out.push([x - c, y - q, x + c, y + q]);
      } else if (kind === 'letters') {
        const ch = pick(ctx.at(x, y));
        if (ch) putLetter(ch, x, y, s, upright(turn(x, y)), out);
      } else if (kind === 'tiles') out.push(shape('square', x, y, (s / 2) * Math.SQRT2, turn(x, y) + Math.PI / 4));
      else out.push(...mark(p.shape, x, y, s / 2, turn(x, y)));
    }
    return out;
  }

  function mesh(ctx, p) {
    const P = points(ctx, p);
    if (P.n < 3) return [];
    const D = triangulate(P), e = meshEdges(D), keep = [];
    for (let i = 0; i < e.length; i += 2) {
      const a = e[i], b = e[i + 1], l = Math.hypot(P.X[a] - P.X[b], P.Y[a] - P.Y[b]);
      if (!p.longest || l <= p.longest * 0.5 * (P.gap[a] + P.gap[b])) keep.push(a, b);
    }
    return LW.chain(keep, (i) => [P.X[i], P.Y[i]]);
  }

  function cells(ctx, p) {
    const P = points(ctx, p);
    if (P.n < 3) return [];
    const D = triangulate(P), { triangles: t, halfedges: he } = D, C = D.coords;
    const cc = new Float64Array((t.length / 3) * 2);
    for (let i = 0; i < t.length; i += 3) {
      const ax = C[2 * t[i]], ay = C[2 * t[i] + 1], dx = C[2 * t[i + 1]] - ax, dy = C[2 * t[i + 1] + 1] - ay, ex = C[2 * t[i + 2]] - ax, ey = C[2 * t[i + 2] + 1] - ay;
      const bl = dx * dx + dy * dy, cl = ex * ex + ey * ey, d = 0.5 / (dx * ey - dy * ex);
      cc[(i / 3) * 2] = ax + (ey * bl - dy * cl) * d; cc[(i / 3) * 2 + 1] = ay + (dx * cl - ex * bl) * d;
    }
    const inside = (k) => { const x = cc[2 * k], y = cc[2 * k + 1]; return x >= 0 && y >= 0 && x <= ctx.w && y <= ctx.h; };
    const e = [];
    for (let i = 0; i < he.length; i++) {
      if (he[i] <= i) continue;
      const a = (i / 3) | 0, b = (he[i] / 3) | 0;
      if (!inside(a) || !inside(b)) continue;
      // Wände in weißen Lücken (z. B. quer über den freigestellten Hintergrund) weglassen
      const l = Math.hypot(cc[2 * a] - cc[2 * b], cc[2 * a + 1] - cc[2 * b + 1]);
      if (l > 4 * (P.gap[t[i]] + 1)) continue;
      e.push(a, b);
    }
    return LW.chain(e, (k) => [cc[2 * k], cc[2 * k + 1]]);
  }

  /** Union-Find */
  function groups(n) {
    const p = new Int32Array(n).map((_, i) => i);
    const find = (i) => { while (p[i] !== i) { p[i] = p[p[i]]; i = p[i]; } return i; };
    return { find, join(a, b) { a = find(a); b = find(b); if (a === b) return false; p[a] = b; return true; } };
  }

  function sortedEdges(P) {
    const e = meshEdges(triangulate(P)), m = e.length / 2;
    const len = new Float64Array(m), ord = new Uint32Array(m);
    for (let i = 0; i < m; i++) { len[i] = Math.hypot(P.X[e[2 * i]] - P.X[e[2 * i + 1]], P.Y[e[2 * i]] - P.Y[e[2 * i + 1]]); ord[i] = i; }
    ord.sort((a, b) => len[a] - len[b]);
    return { e, len, ord };
  }

  function branches(ctx, p) {
    const P = points(ctx, p);
    if (P.n < 3) return [];
    const { e, len, ord } = sortedEdges(P), g = groups(P.n), keep = [];
    for (const i of ord) {
      const a = e[2 * i], b = e[2 * i + 1];
      if (p.longest && len[i] > p.longest * 0.5 * (P.gap[a] + P.gap[b])) continue;
      if (g.join(a, b)) keep.push(a, b);
    }
    return LW.chain(keep, (i) => [P.X[i], P.Y[i]]);
  }

  /**
   * Eine Linie durch alle Punkte: kurze Kanten der Triangulierung zu Ketten verbinden, Ketten aneinander-
   * hängen, dann Kreuzungen auflösen (2-opt mit Nachbarlisten). Ergebnis: Reihenfolge der Punkte.
   */
  function route(P, effort) {
    const n = P.n;
    if (n < 4) return Array.from({ length: n }, (_, i) => i);
    const { e, ord } = sortedEdges(P), g = groups(n);
    const deg = new Uint8Array(n), nb = new Int32Array(2 * n).fill(-1);
    const near = Array.from({ length: n }, () => []);
    for (const i of ord) {
      const a = e[2 * i], b = e[2 * i + 1];
      if (near[a].length < 7) near[a].push(b);
      if (near[b].length < 7) near[b].push(a);
      if (deg[a] < 2 && deg[b] < 2 && g.join(a, b)) { nb[2 * a + deg[a]++] = b; nb[2 * b + deg[b]++] = a; }
    }
    // Ketten ablaufen und in kurzer Reihenfolge verbinden
    const seen = new Uint8Array(n), parts = [];
    for (let i = 0; i < n; i++) {
      if (seen[i] || deg[i] === 2) continue;
      const c = [];
      for (let v = i; v >= 0;) { seen[v] = 1; c.push(v); const q = nb[2 * v], r = nb[2 * v + 1]; v = q >= 0 && !seen[q] ? q : r >= 0 && !seen[r] ? r : -1; }
      parts.push(c);
    }
    const ends = parts.map((c, k) => { const a = c[0], b = c[c.length - 1], q = [P.X[a], P.Y[a], P.X[b], P.Y[b]]; q.layer = k; return q; });
    const tour = new Int32Array(n);
    let m = 0;
    for (const q of LW.order(ends)) {
      const c = parts[q.layer];
      const fwd = P.X[c[0]] === q[0] && P.Y[c[0]] === q[1];
      for (let i = 0; i < c.length; i++) tour[m++] = c[fwd ? i : c.length - 1 - i];
    }
    const { X, Y } = P;
    const dist = (a, b) => Math.hypot(X[a] - X[b], Y[a] - Y[b]);
    const pos = new Int32Array(n);
    for (let i = 0; i < n; i++) pos[tour[i]] = i;
    const flip = (i, j) => { // Abschnitt i … j umkehren (über das Ende hinweg, falls das kürzer ist)
      let len = ((j - i + n) % n) + 1;
      if (len * 2 > n) { const t = i; i = (j + 1) % n; j = (t - 1 + n) % n; len = n - len; }
      for (let k = len >> 1; k > 0; k--) {
        const a = tour[i], b = tour[j];
        tour[i] = b; pos[b] = i; tour[j] = a; pos[a] = j;
        i = i + 1 === n ? 0 : i + 1; j = j ? j - 1 : n - 1;
      }
      return len;
    };
    let budget = 6e7 * effort;
    const queue = Array.from({ length: n }, (_, i) => tour[i]), inQ = new Uint8Array(n).fill(1);
    for (let qi = 0; qi < queue.length && budget > 0; qi++) {
      const a = queue[qi];
      inQ[a] = 0;
      if (qi > 200000) { queue.splice(0, qi); qi = 0; }
      for (let again = true; again && budget > 0;) {
        again = false;
        for (const dirn of [1, -1]) {
          const b = tour[(pos[a] + dirn + n) % n], ab = dist(a, b);
          for (const c of near[a]) {
            const ac = dist(a, c);
            if (ac >= ab) break;
            const d = tour[(pos[c] + dirn + n) % n];
            if (c === b || d === a) continue;
            budget -= 1;
            if (ac + dist(b, d) < ab + dist(c, d) - 1e-9) {
              budget -= dirn > 0 ? flip(pos[b], pos[c]) : flip(pos[c], pos[b]);
              for (const v of [a, b, c, d]) if (!inQ[v]) { inQ[v] = 1; queue.push(v); }
              again = true;
              break;
            }
          }
          if (again) break;
        }
      }
    }
    // Lin-Kernighan: einfaches Entkreuzen lässt einzelne lange Striche quer durchs Bild stehen. Hier wandert das Ende
    // eines Strichs Schritt für Schritt auf seinen Anfang zu (lange Striche dürfen mehr Schritte); behalten wird der Stand
    // mit dem kürzesten Weg. Längste Striche zuerst.
    budget += 6e7 * effort;
    const step = (v, dir) => tour[(pos[v] + dir + n) % n];
    const turn = (t1, from, to) => (step(t1, 1) === from ? flip(pos[from], pos[to]) : flip(pos[to], pos[from])); // Stück from … to hinter t1 umkehren
    const starts = Array.from({ length: n }, (_, i) => i), edge = new Float64Array(n);
    for (let round = 0; round < 6 && budget > 0; round++) {
      let won = 0;
      for (let v = 0; v < n; v++) edge[v] = Math.max(dist(v, step(v, 1)), dist(v, step(v, -1)));
      starts.sort((a, b) => edge[b] - edge[a] || a - b);
      const usual = Math.max(1e-6, edge[starts[n >> 1]]);
      for (const t1 of starts) {
        if (budget <= 0) break;
        for (const side of [1, -1]) {
          let t2 = step(t1, side), gain = 0, best = 0, keep = 0;
          const done = []; // [t2, t3, t4] je Schritt
          const depth = Math.min(1500, 30 + 6 * Math.ceil(dist(t1, t2) / usual));
          while (done.length < depth) {
            const dir = step(t1, 1) === t2 ? 1 : -1, open = gain + dist(t1, t2);
            let t3 = -1, t4 = -1, top = -Infinity;
            for (const c of near[t2]) {
              const tc = dist(t2, c);
              if (tc >= open) break;
              const q = step(c, -dir);
              if (c === t1 || q === t2 || done.some((x) => (x[0] === c && x[1] === q) || (x[0] === q && x[1] === c))) continue;
              const win = dist(c, q) - tc - dist(t1, q);
              if (win > top) { top = win; t3 = c; t4 = q; }
            }
            if (t3 < 0) break;
            gain += dist(t1, t2) + dist(t3, t4) - dist(t2, t3) - dist(t1, t4);
            budget -= turn(t1, t2, t4) + 8;
            done.push([t2, t3, t4]);
            if (gain > best + 1e-9) { best = gain; keep = done.length; }
            t2 = t4;
          }
          while (done.length > keep) { const [x2, , x4] = done.pop(); budget -= turn(t1, x4, x2); }
          won += best;
        }
      }
      if (won < 1e-6) break;
    }
    // Rundweg an der längsten Kante öffnen
    let cut = 0, worst = -1;
    for (let i = 0; i < n; i++) { const l = dist(tour[i], tour[(i + 1) % n]); if (l > worst) { worst = l; cut = i + 1; } }
    return Array.from({ length: n }, (_, i) => tour[(cut + i) % n]);
  }

  function oneLine(ctx, p) {
    const P = points(ctx, p, MAX_ROUTE);
    if (P.n < 2) return [];
    const q = [];
    for (const i of route(P, p.tidy)) q.push(P.X[i], P.Y[i]);
    return [p.round > 0 ? LW.smooth(q, 1 - p.round, 1.5) : q];
  }

  function loopLine(ctx, p) {
    const P = points(ctx, p, MAX_ROUTE);
    if (P.n < 2) return [];
    const r = route(P, p.tidy), q = [];
    let ph = 0;
    for (let k = 0; k + 1 < r.length; k++) {
      const a = r[k], b = r[k + 1], steps = Math.max(4, Math.ceil(p.loops * 12));
      for (let j = 0; j < steps; j++) {
        const t = j / steps, R = ((P.gap[a] * (1 - t) + P.gap[b] * t) * p.size) / 2;
        q.push(clamp(P.X[a] + (P.X[b] - P.X[a]) * t + R * Math.cos(ph), 0, ctx.w - 1), clamp(P.Y[a] + (P.Y[b] - P.Y[a]) * t + R * Math.sin(ph), 0, ctx.h - 1));
        ph += (TAU * p.loops) / steps;
      }
    }
    return [q];
  }

  /* ------------------------------------------------------------------ */
  /* Kacheln                                                            */
  /* ------------------------------------------------------------------ */

  const tileAngle = (ctx, p, k, x, y) => (ctx.form ? (ctx.form(x, y, rad(tileAngle({ ...ctx, form: null }, p, k, x, y))) * 180) / Math.PI : p.turn === 'random' ? ctx.rnd() * 180 : p.turn === 'along' ? (ctx.edges(1.2).tan[idx(ctx, x, y)] * 180) / Math.PI : k & 1 ? 135 : 45);

  /** Kacheln als Vielecke [{ poly, d: mittlere Dunkelheit, x, y }] schraffieren. */
  function hatchTiles(ctx, p, tiles) {
    const g0 = Math.max(0.8, p.gap / ctx.mm), out = [];
    tiles.forEach((t, k) => {
      if (t.d <= ctx.blank) return;
      out.push(...LW.hatch([t.poly], tileAngle(ctx, p, k, t.x, t.y), g0 / Math.max(0.06, t.d), ctx.rnd()));
      if (p.outline) out.push([...t.poly, t.poly[0], t.poly[1]]);
    });
    return out;
  }

  /** Ränder zwischen Bereichen einer Pixelkarte als geglättete Linienzüge. */
  function borders(labels, w, h, keep) {
    const e = [], W = w + 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = y * w + x, a = labels[k];
        if (x < w - 1 && labels[k + 1] !== a && (keep(a) || keep(labels[k + 1]))) e.push(y * W + x + 1, (y + 1) * W + x + 1);
        if (y < h - 1 && labels[k + w] !== a && (keep(a) || keep(labels[k + w]))) e.push((y + 1) * W + x, (y + 1) * W + x + 1);
      }
    }
    return LW.chain(e, (i) => [(i % W) - 0.5, Math.floor(i / W) - 0.5]).map((q) => LW.simplify(q, 0.9));
  }

  /** Bereiche einer Pixelkarte (labels 0 … n−1) schraffieren. */
  function hatchLabels(ctx, p, labels, n) {
    const { w, h, T } = ctx;
    const sum = new Float64Array(n), cnt = new Uint32Array(n), box = new Float64Array(n * 4);
    for (let i = 0; i < n; i++) { box[4 * i] = box[4 * i + 1] = Infinity; box[4 * i + 2] = box[4 * i + 3] = -Infinity; }
    for (let y = 0, k = 0; y < h; y++) {
      for (let x = 0; x < w; x++, k++) {
        const l = labels[k], b = 4 * l;
        if (l < 0) continue;
        sum[l] += T[k]; cnt[l]++;
        if (x < box[b]) box[b] = x; if (y < box[b + 1]) box[b + 1] = y; if (x > box[b + 2]) box[b + 2] = x; if (y > box[b + 3]) box[b + 3] = y;
      }
    }
    const g0 = Math.max(0.8, p.gap / ctx.mm), out = [];
    const min = Math.max(1.5, 0.3 / ctx.mm);
    for (let l = 0; l < n; l++) {
      const d = cnt[l] ? sum[l] / cnt[l] : 0;
      if (d <= ctx.blank) continue;
      const b = box.subarray(4 * l, 4 * l + 4), x0 = b[0] - 0.5, y0 = b[1] - 0.5, x1 = b[2] + 0.5, y1 = b[3] + 0.5;
      const lines = LW.hatch([[x0, y0, x1, y0, x1, y1, x0, y1]], tileAngle(ctx, p, l, (x0 + x1) / 2, (y0 + y1) / 2), g0 / Math.max(0.06, d), ctx.rnd());
      for (const q of lines) dashLine(q[0], q[1], q[2], q[3], (x, y) => labels[idx(ctx, x, y)] === l, min, 1, out);
    }
    if (p.outline) out.push(...borders(labels, w, h, (l) => l >= 0 && cnt[l] > 0 && sum[l] / cnt[l] > ctx.blank));
    return out;
  }

  function stones(ctx, p) {
    const { w, h, rnd } = ctx, n = Math.round(p.tiles);
    const X = Array.from({ length: n }, () => rnd() * (w - 1)), Y = Array.from({ length: n }, () => rnd() * (h - 1));
    let labels = null;
    for (let it = 0; it < 4; it++) {
      labels = labelMap(ctx, X, Y, n, labels);
      if (it === 3) break;
      const c = new Float64Array(n), sx = new Float64Array(n), sy = new Float64Array(n);
      for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) { const l = labels[k]; c[l]++; sx[l] += x; sy[l] += y; }
      for (let i = 0; i < n; i++) if (c[i]) { X[i] = sx[i] / c[i]; Y[i] = sy[i] / c[i]; }
    }
    return hatchLabels(ctx, p, labels, n);
  }

  function triangles(ctx, p) {
    const { w, h, rnd } = ctx, n = Math.round(p.tiles);
    const X = [0, w - 1, 0, w - 1], Y = [0, 0, h - 1, h - 1];
    const side = Math.max(2, Math.round(Math.sqrt(n) / 3));
    for (let i = 1; i < side; i++) { const t = i / side; X.push(t * (w - 1), t * (w - 1), 0, w - 1); Y.push(0, h - 1, t * (h - 1), t * (h - 1)); }
    // dunkle Stellen bekommen mehr Ecken; Mindestabstand gegen Splitter
    const min2 = (w * h) / n / 6, cell = Math.sqrt(min2), G = new Map();
    for (let tries = 0; X.length < n && tries < n * 60; tries++) {
      const x = rnd() * (w - 1), y = rnd() * (h - 1);
      if (rnd() > 0.08 + 0.92 * Math.pow(ctx.at(x, y), p.contrast)) continue;
      const gx = (x / cell) | 0, gy = (y / cell) | 0;
      let ok = true;
      for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) for (const q of G.get((gy + j) * 65536 + gx + i) || []) if ((X[q] - x) ** 2 + (Y[q] - y) ** 2 < min2) { ok = false; break; }
      if (!ok) continue;
      const k = gy * 65536 + gx;
      if (G.has(k)) G.get(k).push(X.length); else G.set(k, [X.length]);
      X.push(x); Y.push(y);
    }
    const D = triangulate({ X, Y, n: X.length }), t = D.triangles, tiles = [];
    for (let i = 0; i < t.length; i += 3) {
      const P = [X[t[i]], Y[t[i]], X[t[i + 1]], Y[t[i + 1]], X[t[i + 2]], Y[t[i + 2]]];
      let d = 0;
      const S = 5;
      let c = 0;
      for (let a = 0; a <= S; a++) for (let b = 0; a + b <= S; b++) { const u = a / S, v = b / S, q = 1 - u - v; d += ctx.at(u * P[0] + v * P[2] + q * P[4], u * P[1] + v * P[3] + q * P[5]); c++; }
      tiles.push({ poly: P, d: d / c, x: (P[0] + P[2] + P[4]) / 3, y: (P[1] + P[3] + P[5]) / 3 });
    }
    return hatchTiles(ctx, p, tiles);
  }

  function rectangles(ctx, p) {
    const { w, h, T } = ctx, W = w + 1;
    const S = new Float64Array(W * (h + 1)), Q = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) {
      let s = 0, q = 0;
      for (let x = 0; x < w; x++) { const v = T[y * w + x]; s += v; q += v * v; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + s; Q[(y + 1) * W + x + 1] = Q[y * W + x + 1] + q; }
    }
    const box = (A, x0, y0, x1, y1) => A[y1 * W + x1] - A[y0 * W + x1] - A[y1 * W + x0] + A[y0 * W + x0];
    const lo = Math.max(3, p.min / ctx.mm), hi = Math.max(lo * 2, p.max / ctx.mm), tiles = [];
    const stack = [[0, 0, w, h]];
    while (stack.length) {
      const [x0, y0, x1, y1] = stack.pop(), a = x1 - x0, b = y1 - y0, n = a * b;
      const m = box(S, x0, y0, x1, y1) / n, sd = Math.sqrt(Math.max(0, box(Q, x0, y0, x1, y1) / n - m * m));
      const long = Math.max(a, b);
      if (long >= 2 * lo && (long > hi || sd > p.split)) {
        const t = Math.round(clamp(long * (0.5 + 0.16 * (ctx.rnd() - 0.5)), lo, long - lo));
        if (a >= b) stack.push([x0, y0, x0 + t, y1], [x0 + t, y0, x1, y1]); else stack.push([x0, y0, x1, y0 + t], [x0, y0 + t, x1, y1]);
      } else tiles.push({ poly: [x0, y0, x1, y0, x1, y1, x0, y1], d: m, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
    }
    return hatchTiles(ctx, p, tiles);
  }

  /** Bereiche ähnlicher Helligkeit (Superpixel nach SLIC, hier nur mit der Dunkelheit). */
  function regions(ctx, p) {
    const { w, h, T } = ctx;
    const S = Math.max(3, Math.sqrt((w * h) / p.tiles)), C = [];
    for (let y = S / 2; y < h; y += S) for (let x = S / 2; x < w; x += S) C.push([x, y, ctx.at(x, y)]);
    const labels = new Int32Array(w * h).fill(-1), best = new Float32Array(w * h);
    const k = ((0.012 + 0.3 * p.tidy) / S) ** 2;
    for (let it = 0; it < 7; it++) {
      best.fill(Infinity);
      C.forEach(([cx, cy, cd], i) => {
        for (let y = Math.max(0, Math.round(cy - S)); y <= Math.min(h - 1, cy + S); y++) {
          for (let x = Math.max(0, Math.round(cx - S)); x <= Math.min(w - 1, cx + S); x++) {
            const j = y * w + x, d = (T[j] - cd) ** 2 + k * ((x - cx) ** 2 + (y - cy) ** 2);
            if (d < best[j]) { best[j] = d; labels[j] = i; }
          }
        }
      });
      const s = new Float64Array(C.length * 4);
      for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) { const l = labels[j]; if (l < 0) continue; s[4 * l] += x; s[4 * l + 1] += y; s[4 * l + 2] += T[j]; s[4 * l + 3]++; }
      C.forEach((c, i) => { const n = s[4 * i + 3]; if (n) { c[0] = s[4 * i] / n; c[1] = s[4 * i + 1] / n; c[2] = s[4 * i + 2] / n; } });
    }
    return hatchLabels(ctx, p, labels, C.length);
  }

  /* ------------------------------------------------------------------ */
  /* Skizze                                                             */
  /* ------------------------------------------------------------------ */

  /** Höhenlinien (Marching Squares) der Karte F bei Wert v; ok(i) entscheidet je Pixelzelle. */
  function contour(F, w, h, v, ok = null) {
    const e = [], n = w * h;
    // Knoten: waagerechte Kante (x,y)-(x+1,y) = i, senkrechte (x,y)-(x,y+1) = n + i
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const i = y * w + x;
        const c = (F[i] > v ? 1 : 0) | (F[i + 1] > v ? 2 : 0) | (F[i + w + 1] > v ? 4 : 0) | (F[i + w] > v ? 8 : 0);
        if (!c || c === 15 || (ok && !ok(i))) continue;
        const t = i, r = n + i + 1, b = i + w, l = n + i;
        if (c === 1 || c === 14) e.push(l, t);
        else if (c === 2 || c === 13) e.push(t, r);
        else if (c === 4 || c === 11) e.push(r, b);
        else if (c === 8 || c === 7) e.push(b, l);
        else if (c === 3 || c === 12) e.push(l, r);
        else if (c === 6 || c === 9) e.push(t, b);
        else if (c === 5) e.push(l, t, r, b);
        else e.push(t, r, b, l);
      }
    }
    return LW.chain(e, (k) => {
      const i = k >= n ? k - n : k, x = i % w, y = (i / w) | 0, j = k >= n ? i + w : i + 1;
      const f = clamp((v - F[i]) / (F[j] - F[i] || 1e-9), 0, 1);
      return k >= n ? [x, y + f] : [x + f, y];
    });
  }

  function sketch(ctx, p) {
    const { T, w, h, mm, rnd } = ctx, out = [];
    const sg = Math.max(0.8, p.smooth / mm), B = blur(T, w, h, sg);
    const min = p.min / mm;
    let lines = [];
    if (p.sens > 0 && !ctx.outlined) { // mit KI-Umrissen als eigener Ebene wären es doppelte Linien
      // Umrisse: Nulldurchgänge der Differenz zweier Weichzeichnungen, nur wo sich die Helligkeit stark ändert
      const C = blur(T, w, h, sg * 1.8), D = new Float32Array(w * h);
      for (let i = 0; i < D.length; i++) D[i] = B[i] - C[i];
      const th = 0.045 * (1.05 - p.sens);
      const g = (i) => Math.hypot(B[i + 1] - B[i], B[i + w] - B[i]) * sg;
      lines = lines.concat(contour(D, w, h, 0, (i) => i % w < w - 1 && i + w < w * h && g(i) > th));
    }
    for (let k = 1; k <= p.levels; k++) lines = lines.concat(contour(B, w, h, k / (p.levels + 1)));
    for (const l of lines) {
      if (LW.polyLength(l) < min) continue;
      let q = LW.simplify(l, 0.35);
      if (p.rough > 0) {
        const r = p.rough / mm;
        q = LW.smooth(q.map((v) => v + (rnd() - 0.5) * 2 * r), 0, 2);
      }
      out.push(q);
    }
    if (p.shade < 1) { // lange Schrägstriche über die dunklen Stellen
      const len = p.len / mm;
      if (ctx.form) {
        for (const q of formLines(ctx, p.shade, Math.max(1, p.gap / mm), 0.8, (x, y) => ctx.form(x, y, rad(p.angle)))) {
          // in Striche zerlegen wie unten, Punkte liegen 1 Pixel auseinander
          const m = q.length / 2, n = Math.max(1, Math.round(m / (len * (0.7 + 0.6 * rnd()))));
          for (let i = 0; i < n; i++) {
            const a = Math.floor((i * m) / n), b = Math.floor(((i + 1) * m) / n - (n > 1 ? (0.06 * m) / n : 0)), jx = ((rnd() - 0.5) * (p.rough + 0.1)) / mm, jy = ((rnd() - 0.5) * (p.rough + 0.1)) / mm;
            if (b - a > 1) out.push(q.slice(2 * a, 2 * b).map((v, j) => v + (j & 1 ? jy : jx)));
          }
        }
      } else eachLine(ctx, p.angle, Math.max(1, p.gap / mm), (x0, y0, x1, y1) => {
        const seg = [];
        dashLine(x0, y0, x1, y1, (x, y) => ctx.at(x, y) > Math.max(p.shade, ctx.blank), Math.max(2, 0.8 / mm), 3, seg);
        for (const s of seg) {
          const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.round(L / (len * (0.7 + 0.6 * rnd())))), jit = (p.rough + 0.1) / mm;
          for (let i = 0; i < n; i++) {
            const a = i / n, b = (i + 1) / n - (n > 1 ? 0.06 : 0), j = () => (rnd() - 0.5) * jit;
            out.push([s[0] + (s[2] - s[0]) * a + j(), s[1] + (s[3] - s[1]) * a + j(), s[0] + (s[2] - s[0]) * b + j(), s[1] + (s[3] - s[1]) * b + j()]);
          }
        }
      });
    }
    if (p.scribble < 1) { // Gekritzel in den dunkelsten Stellen
      const D = T.map((v) => (v > p.scribble ? v * 0.7 : 0));
      const sub = { ...ctx, T: D, blank: 0.01 };
      for (const q of strokes(sub, { coverage: 75, min: 1, max: 4, dirs: 14, run: 300, change: 60, straight: 10, follow: 0, edge: 0, chance: 10 }, 'line')) out.push(LW.smooth(q, 0.3, 2));
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* SVG-Vorlage                                                        */
  /* ------------------------------------------------------------------ */

  /** Formen einer SVG-Vorlage (siehe svg-geo.js: Koordinaten als Anteil der Bildgröße) als Umriss und Schraffur. */
  function svgDrawing(ctx, p, shapes) {
    const out = [], colors = [];
    const push = (q, color) => {
      let k = 0;
      if (p.colors) { k = colors.indexOf(color); if (k < 0) k = colors.push(color) - 1; }
      q.layer = k;
      out.push(q);
    };
    const { w, h } = ctx;
    const list = (shapes || []).map((s) => ({ ...s, polys: s.polys.map((q) => q.map((v, i) => v * (i & 1 ? h : w))) }));
    // Oberste deckende Form je Pixel: was andere Formen verdecken (auch weiße), wird nicht gezeichnet
    const top = new Int32Array(w * h).fill(-1), covered = new Uint8Array(list.length);
    list.forEach((s, i) => {
      // Umrisse ohne Füllung stehen nicht in top: über ihre eigenen Pixel lässt sich nichts sagen → immer prüfen
      if (!s.cover) { covered[i] = 1; return; }
      for (const r of LW.hatch(s.polys, 0, 1, 0.5, s.nonzero)) {
        const y = Math.floor(r[1]);
        if (y < 0 || y >= h) continue;
        for (let x = Math.max(0, Math.round(Math.min(r[0], r[2]))), e = Math.min(w, Math.round(Math.max(r[0], r[2]))); x < e; x++) {
          const o = top[y * w + x];
          if (o >= 0) covered[o] = 1;
          top[y * w + x] = i;
        }
      }
    });
    const at = (x, y) => top[clamp(Math.floor(y), 0, h - 1) * w + clamp(Math.floor(x), 0, w - 1)];
    list.forEach((s, i) => {
      // Umriss: sichtbar, solange rundum nicht alles verdeckt ist (gemeinsame Kanten zweier Formen bleiben)
      const edge = (x, y) => { for (let dy = -1.5; dy <= 1.5; dy += 1.5) for (let dx = -1.5; dx <= 1.5; dx += 1.5) if (at(x + dx, y + dy) <= i) return true; return false; };
      const show = (polys, keep) => (covered[i] ? LW.clip(polys, keep, 0.5) : polys);
      if (s.stroke || (p.outline && s.fill)) for (const q of show(s.polys, edge)) push(q.slice(), s.stroke || s.fill);
      if (p.hatch && s.fill) {
        for (const a of p.cross ? [p.angle, p.angle + 90] : [p.angle]) for (const q of show(LW.hatch(s.polys, a, Math.max(0.3, p.gap / ctx.mm), 0.5, s.nonzero), (x, y) => at(x, y) <= i)) push(q, s.fill);
      }
    });
    out.colors = p.colors ? colors : null;
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Liste der Stile mit ihren Reglern                                  */
  /* ------------------------------------------------------------------ */

  const num = (key, label, def, min, max, step, unit = '', title = '') => ({ key, label, type: 'num', def, min, max, step, unit, title });
  const sel = (key, label, def, options, title = '') => ({ key, label, type: 'sel', def, options, title });
  const chk = (key, label, def, title = '') => ({ key, label, type: 'chk', def, title });
  const txt = (key, label, def, title = '') => ({ key, label, type: 'txt', def, title });
  const only = (param, key, ...values) => ({ ...param, if: [key, values] }); // nur zeigen, wenn key einen der Werte hat

  const SHAPES = [['circle', 'Kreise'], ['square', 'Quadrate'], ['triangle', 'Dreiecke'], ['hexagon', 'Sechsecke'], ['star', 'Sterne'], ['cross', 'Kreuze'], ['flower', 'Blüten'], ['heart', 'Herzen']];
  const TURN = [['along', 'entlang der Kanten'], ['across', 'quer zu den Kanten'], ['random', 'zufällig'], ['none', 'fester Winkel']];

  const strokeParams = (o = {}) => [
    num('coverage', 'Deckung', o.coverage ?? 70, 5, 100, 1, '%', 'Anteil der Dunkelheit, der gezeichnet wird – weniger = lockere Skizze, mehr = dunkler und längere Gravur'),
    num('min', 'Kürzester Strich', o.min ?? 0.4, 0.2, 20, 0.1, 'mm'),
    num('max', 'Längster Strich', o.max ?? 4, 0.5, 50, 0.5, 'mm', 'Kurz = feine Einzelheiten, lang = lockere, große Striche'),
    num('dirs', 'Geprüfte Richtungen', o.dirs ?? 18, 2, 90, 1, '', 'Mehr = die Linie schmiegt sich enger an dunkle Stellen, rechnet länger'),
    num('run', 'Längste Linie', 400, 5, 3000, 5, 'Striche', 'Nach so vielen Strichen setzt der Laser ab und beginnt an einer neuen dunklen Stelle'),
    num('change', 'Erlaubter Tonwechsel', o.change ?? 45, 0, 100, 5, '%', 'Die Linie endet, sobald es so viel heller wird als an ihrem Anfang'),
    num('straight', 'Geradlinigkeit', o.straight ?? 0, 0, 100, 1, '%'),
    num('follow', 'Kanten folgen', o.follow ?? 0, 0, 100, 1, '%', 'Striche laufen entlang der Umrisse statt quer darüber'),
    num('edge', 'Kanten betonen', o.edge ?? 0, 0, 10, 0.1, '×', 'Zusätzliche Striche an den Umrissen'),
    num('chance', 'Zufall', o.chance ?? 0, 0, 100, 1, '%'),
  ];
  const fieldParams = (scale, extra = []) => [
    num('coverage', 'Deckung', 75, 5, 100, 1, '%', 'Anteil der Dunkelheit, der gezeichnet wird'),
    num('len', 'Längster Strich', 14, 1, 100, 1, 'mm'),
    num('scale', 'Größe der Muster', scale, 3, 100, 1, 'mm'),
    num('strength', 'Stärke', 1, 0, 2, 0.05, '×'),
    ...extra,
  ];
  const waveParams = (o) => [
    num('gap', o.turns ? 'Abstand der Windungen' : 'Zeilenabstand', o.gap, 0.3, 8, 0.05, 'mm', 'Weniger = feinere Einzelheiten, dunkler und längere Gravur'),
    sel('shape', 'Wellenform', o.shape, [['sine', 'Sinus'], ['zigzag', 'Zickzack'], ['saw', 'Sägezahn'], ['square', 'Rechteck'], ['loops', 'Schlaufen']]),
    num('height', 'Wellenhöhe', o.height ?? 1, 0.1, 2, 0.05, '×', 'Anteil am Abstand – bei 1 berühren sich benachbarte Wellen an den dunkelsten Stellen'),
    num('density', 'Wellendichte', o.density, 0.1, 8, 0.1, '/ mm', 'Wellen je mm an den dunkelsten Stellen'),
    num('slow', 'Dichte an hellen Stellen', o.slow ?? 0.2, 0, 1, 0.05, '×', 'Im Verhältnis zu den dunklen Stellen; 1 = überall gleich dicht'),
    num('calm', 'Gerade unter Dunkelheit', o.calm ?? 0.05, 0, 0.5, 0.01, '', 'Hellere Stellen bekommen eine gerade Linie'),
    chk('skip', 'Helle Stellen auslassen', false, 'Laser dort aus, statt gerade Linien zu ziehen'),
  ];
  const lineGaps = [
    num('gapDark', 'Abstand dunkel', 0.35, 0.1, 5, 0.05, 'mm', 'Linienabstand an den dunkelsten Stellen'),
    num('gapLight', 'Abstand hell', 2.5, 0.3, 20, 0.1, 'mm', 'Größter Abstand an hellen Stellen'),
    num('min', 'Kürzeste Linie', 2, 0, 30, 0.5, 'mm'),
  ];
  const pointParams = (o) => [
    sel('place', 'Verteilung', 'even', [['even', 'gleichmäßig (Voronoi)'], ['quick', 'schnell (leicht zufällig)'], ['crisp', 'scharfe Töne']], 'Gleichmäßig: sehr ruhige Abstände. Schnell: ohne Glättung. Scharf: teilt volle und entfernt leere Zellen – klarere Tonwertkanten.'),
    num('gapDark', 'Abstand dunkel', o.dark, 0.1, 5, 0.01, 'mm', 'Abstand der Punkte an den dunkelsten Stellen – kleiner = dunkler und längere Gravur'),
    num('gapLight', 'Abstand hell', o.light ?? 3, 0.3, 20, 0.1, 'mm', 'Größter Abstand an hellen Stellen'),
    num('contrast', 'Tonwert-Kontrast', o.contrast ?? 1.2, 0.3, 4, 0.05, '', 'Mehr = hellere Lichter mit weniger Punkten'),
    only(num('passes', 'Glättungen', 12, 1, 60, 1), 'place', 'even', 'crisp'),
  ];
  const sizeParams = (what, fixed, size = 1, fit = false) => [
    chk('fit', `${what} folgt dem Abstand`, fit, 'An: größer, wo die Punkte weiter auseinanderliegen. Aus: überall gleich groß.'),
    only(num('size', `${what} (Anteil am Abstand)`, size, 0.1, 3, 0.05, '×'), 'fit', true),
    only(num('fixed', what, fixed, 0.05, 10, 0.05, 'mm'), 'fit', false),
  ];
  const routeParam = num('tidy', 'Weg verkürzen', 1, 0, 5, 0.5, '×', 'Rechenaufwand, um Kreuzungen und Umwege aufzulösen');
  const letterParams = [
    txt('letters', 'Zeichen', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'Nur diese Zeichen werden verwendet – ein Wort oder Name geht auch (Großbuchstaben, Ziffern, Umlaute; mit geladenen Schriften auch Kleinbuchstaben)'),
    sel('font', 'Schrift', '', Fo.OPTIONS, 'Weitere Schriften werden bei der Auswahl einmalig geladen'),
    sel('pick', 'Welches Zeichen wohin', 'tone', [['tone', 'nach Helligkeit'], ['random', 'zufällig'], ['text', 'der Reihe nach (Text)']]),
  ];
  const tileParams = (o) => [
    num('tiles', o.label || 'Anzahl Kacheln', o.tiles, 20, o.max || 8000, 10),
    ...(o.extra || []),
    num('gap', 'Schraffurabstand dunkel', 0.3, 0.1, 5, 0.05, 'mm', 'Abstand in den dunkelsten Kacheln, hellere bekommen weitere Abstände'),
    sel('turn', 'Schraffurwinkel', 'random', [['random', 'je Kachel zufällig'], ['alt', 'abwechselnd 45° / 135°'], ['along', 'entlang der Kanten']]),
    chk('outline', 'Ränder der Kacheln zeichnen', false),
  ];
  const gridParams = (gap) => [num('gap', 'Rastergröße', gap, 0.3, 15, 0.05, 'mm'), num('angle', 'Rasterwinkel', 0, 0, 90, 1, '°'), chk('stagger', 'Jede zweite Zeile versetzen', true)];
  const bendParam = (def) => num('bend', 'Biegung', def, 0, 1.5, 0.05, '×');

  const STYLES = [
    { id: 'wander', group: 'Freie Striche', name: 'Wanderlinien', desc: 'Gerade Striche, jeder in die dunkelste Richtung – lockere Linien, die sich in den Schatten verdichten.', params: strokeParams(), draw: (c, p) => strokes(c, p, 'line') },
    { id: 'maze', group: 'Freie Striche', name: 'Labyrinth', desc: 'Nur rechte Winkel, wie ein Irrgarten oder eine Leiterplatte.', params: [...strokeParams({ max: 3, dirs: 8 }), num('angle', 'Rasterwinkel', 45, 0, 90, 1, '°')], draw: (c, p) => strokes(c, p, 'maze') },
    { id: 'edges', group: 'Freie Striche', name: 'Kantenstriche', desc: 'Wanderlinien mit zusätzlichen Strichen an den Umrissen – Formen treten deutlicher hervor.', params: strokeParams({ edge: 2.5, follow: 50 }), draw: (c, p) => strokes(c, p, 'line') },
    { id: 'boxes', group: 'Freie Striche', name: 'Kästchen und Ovale', desc: 'Kleine Rechtecke oder Ovale, die sich an dunklen Stellen häufen.', params: [sel('form', 'Form', 'rect', [['rect', 'Rechtecke'], ['ellipse', 'Ovale']]), ...strokeParams({ max: 8 })], draw: (c, p) => strokes(c, p, p.form) },
    { id: 'bend', group: 'Freie Striche', name: 'Bogenstriche', desc: 'Jeder Strich ist ein Bogen (oder eine S-Kurve) – weicher als Wanderlinien.', params: [sel('form', 'Bogen', 'bend', [['bend', 'ein Bogen'], ['sbend', 'S-Kurve']]), bendParam(0.6), ...strokeParams({ min: 1.5, max: 5, dirs: 30 })], draw: (c, p) => strokes(c, p, p.form) },
    { id: 'flow', group: 'Freie Striche', name: 'Fließende Kurven', desc: 'Durchgehend weiche Kurven, die den dunklen Stellen folgen.', params: [num('stiff', 'Steifigkeit', 0.1, 0, 1, 0.05, '', '0 = rund, 1 = gerade Stücke'), ...strokeParams({ min: 1.5, max: 6, straight: 15 })], draw: (c, p) => strokes(c, p, 'line').map((q) => LW.smooth(q, p.stiff, 1.5)) },
    { id: 'curly', group: 'Freie Striche', name: 'Kringel', desc: 'Kurze, lockige Kurven wie schnelles Gekritzel.', params: [num('stiff', 'Steifigkeit', 0, 0, 1, 0.05), ...strokeParams({ min: 0.8, max: 2.5, dirs: 12, chance: 30 })], draw: (c, p) => strokes(c, p, 'line').map((q) => LW.smooth(q, p.stiff, 1)) },
    { id: 'sweep', group: 'Freie Striche', name: 'Lange Schwünge', desc: 'Lange, sanft gebogene Züge ohne Knicke – gut für Porträts und Figuren.', params: [bendParam(0.5), ...strokeParams({ min: 2, max: 8, dirs: 28 })], draw: (c, p) => strokes(c, p, 'sweep') },
    { id: 'swirl', group: 'Freie Striche', name: 'Wirbelstriche', desc: 'Striche folgen unsichtbaren Wirbeln, in den Schatten dicht an dicht.', params: fieldParams(18), draw: (c, p) => fieldStrokes(c, p, field(c, 'swirl', { scaleMm: p.scale, strength: p.strength })) },
    { id: 'wavestrokes', group: 'Freie Striche', name: 'Wellenstriche', desc: 'Striche folgen einer gleichmäßigen Wellenbewegung.', params: fieldParams(10, [num('angle', 'Winkel', 0, 0, 180, 1, '°')]), draw: (c, p) => fieldStrokes(c, p, field(c, 'wave', { scaleMm: p.scale, strength: p.strength, angle: p.angle })) },
    { id: 'petalstrokes', group: 'Freie Striche', name: 'Blütenstriche', desc: 'Striche laufen in blütenförmigen Ringen um die Bildmitte.', params: [...fieldParams(18).filter((x) => x.key !== 'scale'), num('petals', 'Blütenblätter', 6, 2, 16, 1)], draw: (c, p) => fieldStrokes(c, p, field(c, 'petal', { strength: p.strength, angle: p.petals })) },
    {
      id: 'sketch', group: 'Freie Striche', name: 'Künstlerskizze', desc: 'Umrisse, Höhenlinien und Schattenstriche wie in einer schnellen Skizze.',
      params: [
        num('sens', 'Umrisse', 0.6, 0, 1, 0.05, '', 'Wie schwache Kanten noch einen Umriss bekommen; 0 = keine Umrisse'),
        num('levels', 'Höhenlinien', 2, 0, 20, 1, '', 'Linien gleicher Helligkeit, wie auf einer Landkarte'),
        num('smooth', 'Linien glätten', 0.4, 0.1, 2, 0.05, 'mm'),
        num('min', 'Kürzeste Linie', 1.5, 0, 15, 0.5, 'mm'),
        num('rough', 'Unruhe', 0.03, 0, 0.5, 0.01, 'mm', 'Zittrige Hand: Linien leicht verwackeln'),
        num('shade', 'Schatten ab Dunkelheit', 0.5, 0.05, 1, 0.05, '', '1 = ohne Schattenstriche'),
        num('gap', 'Abstand der Schattenstriche', 0.8, 0.2, 5, 0.05, 'mm'),
        num('len', 'Länge der Schattenstriche', 12, 1, 60, 1, 'mm'),
        num('angle', 'Winkel der Schattenstriche', 120, 0, 180, 1, '°'),
        num('scribble', 'Gekritzel ab Dunkelheit', 0.75, 0.05, 1, 0.05, '', '1 = ohne Gekritzel'),
      ],
      draw: sketch,
    },

    { id: 'hatch', group: 'Schraffur', name: 'Schraffur in Lagen', desc: 'Klassische Gravur: je dunkler, desto mehr Linienlagen in neuen Richtungen.', params: [num('gap', 'Linienabstand', 0.45, 0.1, 5, 0.05, 'mm'), num('layers', 'Lagen', 4, 1, 4, 1), num('angle', 'Winkel der ersten Lage', 45, 0, 180, 1, '°'), num('start', 'Hellster gezeichneter Ton', 0.16, 0.02, 0.9, 0.01), num('min', 'Kürzeste Linie', 0.4, 0, 5, 0.1, 'mm')], draw: hatching },
    { id: 'rows', group: 'Schraffur', name: 'Wellenzeilen', desc: 'Parallele Zeilen in beliebigem Winkel, die in dunklen Stellen schwingen – als Welle, Zickzack, Sägezahn oder Schlaufen.', params: [...waveParams({ gap: 0.6, shape: 'sine', density: 2.4, height: 1.1 }), num('angle', 'Zeilenwinkel', 45, -90, 90, 1, '°'), chk('link', 'Zeilen verbinden (eine Linie)', true, 'Der Laser setzt nicht ab; ohne Wirkung mit „Helle Stellen auslassen“'), chk('cross', 'Zweite Lage quer dazu', false)], draw: rows },
    { id: 'loops', group: 'Schraffur', name: 'Schlaufenzeilen', desc: 'Schräge Reihen kleiner Schlaufen, alles eine durchgehende Linie.', params: [...waveParams({ gap: 1.1, shape: 'loops', density: 1.6, height: 1.2 }), num('angle', 'Zeilenwinkel', -54, -90, 90, 1, '°'), chk('link', 'Zeilen verbinden (eine Linie)', true), chk('cross', 'Zweite Lage quer dazu', false)], draw: rows },
    { id: 'zigzag', group: 'Schraffur', name: 'Zickzackzeilen', desc: 'Feine, dichte Zickzacklinien wie in einem Kupferstich.', params: [...waveParams({ gap: 1, shape: 'zigzag', density: 2.4, height: 1 }), num('angle', 'Zeilenwinkel', -54, -90, 90, 1, '°'), chk('link', 'Zeilen verbinden (eine Linie)', true), chk('cross', 'Zweite Lage quer dazu', false)], draw: rows },

    { id: 'rings', group: 'Gleichmäßige Linien', name: 'Fingerabdruck', desc: 'Ringe, die sich um die Helligkeiten biegen und sich nie berühren.', params: [...lineGaps, num('scale', 'Größe der Muster', 12, 3, 60, 1, 'mm'), num('strength', 'Verbiegung', 1, 0, 3, 0.05, '×')], draw: (c, p) => evenLines(c, p, field(c, 'rings', { scaleMm: p.scale, strength: p.strength })) },
    { id: 'current', group: 'Gleichmäßige Linien', name: 'Strömung', desc: 'Ruhige Linien wie in fließendem Wasser.', params: [...lineGaps, num('scale', 'Größe der Muster', 15, 3, 80, 1, 'mm')], draw: (c, p) => evenLines(c, p, field(c, 'current', { scaleMm: p.scale })) },
    { id: 'edgelines', group: 'Gleichmäßige Linien', name: 'Kantenlinien', desc: 'Linien laufen entlang der Umrisse und Formen im Bild.', params: lineGaps, draw: (c, p) => evenLines(c, p, field(c, 'edge')) },
    { id: 'petallines', group: 'Gleichmäßige Linien', name: 'Blütenringe', desc: 'Gleichmäßige Ringe in Blütenform um die Bildmitte.', params: [...lineGaps, num('petals', 'Blütenblätter', 6, 2, 16, 1), num('strength', 'Stärke', 1, 0, 2, 0.05, '×')], draw: (c, p) => evenLines(c, p, field(c, 'petal', { strength: p.strength, angle: p.petals })) },

    ...[['spiral', 'Wellenspirale', 'sine', 1.5, 'Eine einzige Linie von der Mitte nach außen, die in dunklen Stellen schwingt.'], ['loopspiral', 'Schlaufenspirale', 'loops', 1.5, 'Eine Spirale aus kleinen Schlaufen.'], ['zigzagspiral', 'Zickzackspirale', 'zigzag', 2.4, 'Eine Spirale aus dichtem Zickzack, wie ein Kupferstich.']].map(([id, name, shp, density, desc]) => ({
      id, group: 'Spiralen', name, desc, params: [...waveParams({ gap: 1, shape: shp, density, turns: true }), num('cx', 'Mitte waagerecht', 50, 0, 100, 1, '%', 'Am besten auf die wichtigste Stelle legen, z. B. ein Auge'), num('cy', 'Mitte senkrecht', 50, 0, 100, 1, '%')], draw: spiral,
    })),

    { id: 'halftone', group: 'Raster', name: 'Halbtonraster', desc: 'Ein ordentliches Raster aus Formen, die mit der Dunkelheit wachsen – wie im Zeitungsdruck.', params: [sel('shape', 'Form', 'circle', SHAPES), ...gridParams(1), num('size', 'Größte Form', 1.1, 0.2, 2, 0.05, '×', 'Im Verhältnis zur Rastergröße; über 1 überlappen die Formen'), num('rings', 'Ringe je Form', 2, 1, 6, 1), sel('turn', 'Formen drehen', 'none', TURN)], draw: halftone },
    { id: 'lettergrid', group: 'Raster', name: 'Buchstabenzeilen', desc: 'Buchstaben in Zeilen, größer und kräftiger im Dunkeln – ein Wort oder Text läuft über das ganze Bild.', params: [...letterParams, ...gridParams(1.4), num('size', 'Zeichengröße', 1, 0.3, 2, 0.05, '×'), chk('grow', 'Im Dunkeln größer', true), sel('turn', 'Zeichen drehen', 'none', TURN.map(([v, l]) => [v, v === 'none' ? 'aufrecht' : l]))], draw: letterGrid },
    { id: 'dashgrid', group: 'Raster', name: 'Strichraster', desc: 'Je Rasterfeld ein Strich, im Dunkeln länger.', params: [...gridParams(0.7), num('size', 'Längster Strich', 2.5, 0.2, 5, 0.05, '×', 'Im Verhältnis zur Rastergröße'), sel('turn', 'Strichrichtung', 'along', TURN), only(num('dashAngle', 'Winkel', 45, 0, 180, 1, '°'), 'turn', 'none')], draw: dashGrid },

    { id: 'dots', group: 'Punkte', name: 'Punkte (Stippling)', desc: 'Tausende kleine Punkte, im Dunkeln dicht an dicht.', params: [...pointParams({ dark: 0.28, light: 2.5, contrast: 1.1 }), sel('dot', 'Punktform', 'circle', [['circle', 'kleiner Kreis'], ['spot', 'einzelner Punkt (schnell)']]), ...sizeParams('Punktgröße', 0.25).map((x) => (x.if ? x : only(x, 'dot', 'circle')))], draw: (c, p) => pointMarks(c, p, 'dots') },
    { id: 'dashes', group: 'Punkte', name: 'Kurze Striche', desc: 'Statt Punkten kurze Striche, die wie Pinselstriche den Formen folgen.', params: [...pointParams({ dark: 0.35, light: 3.5 }), ...sizeParams('Strichlänge', 0.8), sel('turn', 'Strichrichtung', 'along', TURN), only(num('angle', 'Winkel', 45, 0, 180, 1, '°'), 'turn', 'none')], draw: (c, p) => pointMarks(c, p, 'dashes') },
    { id: 'letters', group: 'Punkte', name: 'Buchstaben', desc: 'Buchstaben frei verteilt, im Dunkeln dichter.', params: [...letterParams, ...pointParams({ dark: 0.8, light: 4 }), ...sizeParams('Zeichengröße', 1.1, 1.1), sel('turn', 'Zeichen drehen', 'none', TURN.map(([v, l]) => [v, v === 'none' ? 'aufrecht' : l]))], draw: (c, p) => pointMarks(c, { ...p, angle: 0 }, 'letters') },
    { id: 'shapes', group: 'Punkte', name: 'Formen', desc: 'Kreise, Sterne, Herzen oder Blüten statt Punkten.', params: [sel('shape', 'Form', 'triangle', SHAPES), ...pointParams({ dark: 0.5, light: 4 }), ...sizeParams('Größe', 0.6, 0.9), sel('turn', 'Formen drehen', 'random', TURN)], draw: (c, p) => pointMarks(c, { ...p, angle: 0 }, 'shapes') },
    { id: 'flowers', group: 'Punkte', name: 'Blütenteppich', desc: 'Blüten, deren Größe den freien Raum füllt – klein im Dunkeln, groß im Hellen.', params: [...pointParams({ dark: 0.7, light: 6 }), ...sizeParams('Größe', 1, 1, true)], draw: (c, p) => pointMarks(c, { ...p, shape: 'flower', turn: 'random' }, 'shapes') },
    { id: 'tiles', group: 'Punkte', name: 'Quadratmosaik', desc: 'Kleine Quadrate, die sich an den Kanten ausrichten.', params: [...pointParams({ dark: 0.5, light: 4 }), ...sizeParams('Kantenlänge', 0.4, 0.8, true), sel('turn', 'Ausrichtung', 'along', TURN)], draw: (c, p) => pointMarks(c, { ...p, angle: 0 }, 'tiles') },
    { id: 'cells', group: 'Punkte', name: 'Zellen', desc: 'Zellwände um jeden Punkt, wie rissige Erde oder Blattadern.', params: pointParams({ dark: 0.35, light: 5, contrast: 1.4 }), draw: cells },
    { id: 'mesh', group: 'Punkte', name: 'Dreiecksnetz', desc: 'Alle Nachbarpunkte verbunden – ein Netz aus Dreiecken.', params: [...pointParams({ dark: 0.45, light: 6, contrast: 1.5 }), num('longest', 'Längste Verbindung', 4, 0, 20, 0.5, '×', 'Im Verhältnis zum Punktabstand; 0 = alle')], draw: mesh },
    { id: 'branches', group: 'Punkte', name: 'Verästelung', desc: 'Das kürzeste Netz ohne Schleifen – wie Äste, Flüsse oder Risse.', params: [...pointParams({ dark: 0.25, light: 3, contrast: 1.5 }), num('longest', 'Längster Ast', 0, 0, 20, 0.5, '×', 'Im Verhältnis zum Punktabstand; 0 = alle, ein zusammenhängender Baum')], draw: branches },
    { id: 'oneline', group: 'Punkte', name: 'Eine Linie', desc: 'Eine einzige Linie durch alle Punkte, ohne Absetzen (Einlinien-Kunst, „TSP-Art“).', params: [...pointParams({ dark: 0.35, light: 4, contrast: 1.5 }), num('round', 'Rundung', 0, 0, 1, 0.05), routeParam], draw: oneLine },
    { id: 'loopline', group: 'Punkte', name: 'Schlaufenlinie', desc: 'Eine Linie, die um jeden Punkt eine Schlaufe zieht.', params: [...pointParams({ dark: 0.4, light: 4, contrast: 1.6 }), num('size', 'Schlaufengröße', 1.4, 0.1, 3, 0.05, '×'), num('loops', 'Schlaufen je Punkt', 1.1, 0.2, 4, 0.1), routeParam], draw: loopLine },

    { id: 'stones', group: 'Schraffierte Kacheln', name: 'Steine', desc: 'Unregelmäßige Steine, je dunkler, desto dichter schraffiert.', params: tileParams({ tiles: 600 }), draw: stones },
    { id: 'triangles', group: 'Schraffierte Kacheln', name: 'Dreiecke', desc: 'Dreiecke, im Dunkeln kleiner, jedes schraffiert.', params: tileParams({ tiles: 900, label: 'Anzahl Ecken', extra: [num('contrast', 'Tonwert-Kontrast', 1, 0.3, 4, 0.05)] }), draw: triangles },
    { id: 'rectangles', group: 'Schraffierte Kacheln', name: 'Rechtecke', desc: 'Detailreiche Stellen werden in kleine, ruhige in große Rechtecke geteilt.', params: [num('min', 'Kleinste Kachel', 1, 0.3, 20, 0.1, 'mm'), num('max', 'Größte Kachel', 12, 1, 80, 1, 'mm'), num('split', 'Teilen ab Helligkeitsunterschied', 0.08, 0.01, 0.5, 0.01), ...tileParams({ tiles: 0 }).slice(1)], draw: rectangles },
    { id: 'regions', group: 'Schraffierte Kacheln', name: 'Bildbereiche', desc: 'Kacheln folgen den Formen im Bild: jede ist ein Bereich ähnlicher Helligkeit.', params: tileParams({ tiles: 400, max: 4000, extra: [num('tidy', 'Ordentliche Ränder', 0.3, 0, 1, 0.05)] }), draw: regions },

    {
      id: 'svg', group: 'Vorlage', name: 'SVG-Zeichnung', desc: 'Zeichnet die Pfade der geladenen SVG-Datei direkt nach, ohne sie in Pixel umzuwandeln – Umrisse und schraffierte Flächen, je Farbe eine Ebene.', svgOnly: true,
      params: [chk('outline', 'Umrisse zeichnen', true, 'Auch gefüllte Flächen bekommen eine Umrisslinie; Linien der Vorlage werden immer gezeichnet'), chk('hatch', 'Gefüllte Flächen schraffieren', true), only(num('gap', 'Schraffurabstand', 0.3, 0.05, 5, 0.05, 'mm'), 'hatch', true), only(num('angle', 'Schraffurwinkel', 45, 0, 180, 1, '°'), 'hatch', true), only(chk('cross', 'Kreuzschraffur', false), 'hatch', true), chk('colors', 'Je Farbe eine Ebene', true)],
      draw: null,
    },
  ];
  const BY_ID = new Map(STYLES.map((s) => [s.id, s]));

  /*
   * Grundwerte fürs Sticken: Garn ist rund 0,4 mm dick, ein Stich mindestens 0,5 mm lang. Deshalb weitere Abstände,
   * höchstens etwa eine Welle je mm, längere Striche und gröbere Punkte als beim Laser. Nur was abweicht.
   */
  const GARN_STROKE = { min: 1.5, max: 6 };
  const GARN_LINES = { gapDark: 0.8, gapLight: 5, min: 6 };
  const GARN_TILES = { gap: 1 };
  const GARN = {
    wander: GARN_STROKE, maze: GARN_STROKE, edges: GARN_STROKE, boxes: { min: 1.5, max: 10 }, bend: { min: 2, max: 7 }, flow: { min: 2, max: 7 }, curly: { min: 1.5, max: 4 }, sweep: { min: 3, max: 10 },
    swirl: { len: 20 }, wavestrokes: { len: 20 }, petalstrokes: { len: 20 },
    sketch: { smooth: 0.8, min: 4, gap: 1.4, len: 15, rough: 0 },
    hatch: { gap: 1.2, min: 2 },
    rows: { gap: 1.4, density: 0.9 }, loops: { gap: 2.2, density: 0.6 }, zigzag: { gap: 1.4, density: 1 },
    rings: GARN_LINES, current: GARN_LINES, edgelines: GARN_LINES, petallines: GARN_LINES,
    spiral: { gap: 1.4, density: 0.9 }, loopspiral: { gap: 2.2, density: 0.6 }, zigzagspiral: { gap: 1.4, density: 1 },
    halftone: { gap: 4, rings: 1 }, lettergrid: { gap: 5 }, dashgrid: { gap: 2 },
    dots: { gapDark: 1.2, gapLight: 5, fixed: 0.8 }, dashes: { gapDark: 1.2, gapLight: 5, fixed: 2.5 }, letters: { gapDark: 4, gapLight: 9, fixed: 5 }, shapes: { gapDark: 2.5, gapLight: 8, fixed: 3 },
    flowers: { gapDark: 2.5, gapLight: 9 }, tiles: { gapDark: 1.8, gapLight: 7 }, cells: { gapDark: 1.5, gapLight: 8 }, mesh: { gapDark: 1.6, gapLight: 8 }, branches: { gapDark: 1.2, gapLight: 6 },
    oneline: { gapDark: 0.9, gapLight: 5 }, loopline: { gapDark: 1.6, gapLight: 6 },
    stones: { tiles: 250, ...GARN_TILES }, triangles: { tiles: 350, ...GARN_TILES }, rectangles: { min: 3, max: 18, ...GARN_TILES }, regions: { tiles: 200, ...GARN_TILES },
    svg: { gap: 1 },
  };

  /**
   * Stile aus lauter Einzelteilen: zum Sticken ungeeignet, weil die Maschine hunderte Male absetzt, vernäht und schneidet.
   * Gemessen an zwei Fotos, 100 mm breit, mit den Grundwerten oben (die übrigen Stile kommen mit weniger Sprüngen aus).
   */
  const GARN_BAD = new Set(['halftone', 'lettergrid', 'dashgrid', 'dots', 'dashes', 'letters', 'shapes', 'flowers', 'tiles', 'cells', 'branches', 'stones', 'triangles', 'rectangles', 'regions']);

  /** Stile mit Strichrichtung: sie können der Form aus der Tiefenkarte folgen (artForm). */
  const FORM = new Set(['wander', 'edges', 'bend', 'flow', 'curly', 'sweep', 'sketch', 'hatch', 'edgelines', 'dashgrid', 'dashes', 'tiles', 'stones', 'triangles', 'rectangles', 'regions']);

  /** Vorgabe eines Reglers: für den Laser die des Stils, fürs Sticken (use = 'emb') ggf. die gröbere. */
  const defOf = (id, q, use) => (use === 'emb' && GARN[id] && q.key in GARN[id] ? GARN[id][q.key] : q.def);
  /** Platz der eigenen Werte eines Stils in artParams – Laser und Garn haben getrennte. */
  const paramKey = (id, use) => (use === 'emb' ? `${id}:garn` : id);

  /** Werte eines Stils: Standard (je nach use), überschrieben durch die gespeicherten (nur gültige). */
  function paramsOf(id, all, use = 'laser') {
    const st = BY_ID.get(id) || STYLES[0], own = (all && all[paramKey(st.id, use)]) || {}, out = {};
    for (const q of st.params) {
      const def = defOf(st.id, q, use);
      let v = own[q.key];
      if (q.type === 'num') { v = Number(v ?? def); v = Number.isFinite(v) ? clamp(v, q.min, q.max) : def; }
      else if (q.type === 'chk') v = typeof v === 'boolean' ? v : def;
      else if (q.type === 'sel') v = q.options.some(([o]) => o === v) ? v : def;
      else v = typeof v === 'string' ? v.slice(0, 2000) : def;
      out[q.key] = v;
    }
    return out;
  }

  /** Ebenenfarben: LightBurn-Palette ohne Rot (Rot gehört der Umrisslinie). */
  const LAYER_COLORS = ['#000000', '#0000ff', '#00e000', '#d0d000', '#ff8000', '#00e0e0', '#ff00ff', '#b4b4b4', '#0000a0', '#00a000', '#a0a000', '#c08000', '#00a0ff', '#a000a0', '#808080', '#7d87b9'];

  /* ------------------------------------------------------------------ */
  /* Gesamte Zeichnung                                                  */
  /* ------------------------------------------------------------------ */

  /** Dunkelheit in Kartengröße (Mittelwert) aus Graustufen; blocked: 1 = freigestellt oder radiert. */
  function toneMap(gray, w, h, blocked, stretch) {
    const f = Math.min(1, MAP_SIDE / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * f)), th = Math.max(1, Math.round(h * f));
    const T = new Float32Array(tw * th), hist = new Uint32Array(256), closed = new Uint8Array(tw * th); // closed: ganz freigestellt
    let total = 0;
    for (let y = 0; y < th; y++) {
      const y0 = Math.floor((y * h) / th), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / th));
      for (let x = 0; x < tw; x++) {
        const x0 = Math.floor((x * w) / tw), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / tw));
        let s = 0, open = 0;
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = j * w + i; if (blocked && blocked[k]) s += 255; else { s += gray[k]; open = 1; } }
        const g = s / ((y1 - y0) * (x1 - x0));
        T[y * tw + x] = 1 - g / 255;
        if (!open) closed[y * tw + x] = 1;
        if (open) { hist[Math.round(g)]++; total++; }
      }
    }
    if (stretch && total) {
      const pct = (q) => { let c = 0; for (let i = 0; i < 256; i++) { c += hist[i]; if (c >= q * total) return i; } return 255; };
      const lo = 1 - pct(0.99) / 255, hi = 1 - pct(0.01) / 255;
      if (hi - lo > 0.05) for (let i = 0; i < T.length; i++) T[i] = clamp((T[i] - lo) / (hi - lo), 0, 1);
    }
    return { T, tw, th, closed };
  }

  /** Bereichskarte aus der gespeicherten Kurzform (Lauflängen) auf w × h. */
  function decodeMap(map, w, h) {
    if (!map || !map.w || !map.h || !Array.isArray(map.rle)) return null;
    const src = new Uint8Array(map.w * map.h);
    let o = 0;
    for (let i = 0; i + 1 < map.rle.length; i += 2) { src.fill(map.rle[i + 1], o, Math.min(src.length, o + map.rle[i])); o += map.rle[i]; }
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = src[Math.min(map.h - 1, Math.floor(((y + 0.5) * map.h) / h)) * map.w + Math.min(map.w - 1, Math.floor(((x + 0.5) * map.w) / w))];
    return out;
  }

  /** Bereichskarte aus einem Bild mit Farbflächen: die (höchstens 6) größten Farben, größte zuerst. */
  function encodeMap(rgba, w, h) {
    const hist = new Map();
    for (let i = 0; i < w * h; i++) { const k = ((rgba[4 * i] >> 4) << 8) | ((rgba[4 * i + 1] >> 4) << 4) | (rgba[4 * i + 2] >> 4); hist.set(k, (hist.get(k) || 0) + 1); }
    const top = [];
    for (const [k, n] of [...hist].sort((a, b) => b[1] - a[1])) {
      if (top.length >= 6 || (top.length && n < w * h * 0.003)) break; // die häufigste Farbe zählt immer
      const c = [((k >> 8) & 15) * 17, ((k >> 4) & 15) * 17, (k & 15) * 17];
      // Nachbarstufen (JPEG-Rauschen, weiche Ränder) gehören zur selben Farbe
      if (!top.some((t) => Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2]) < 60)) top.push(c);
    }
    const lab = new Uint8Array(w * h), cnt = new Array(top.length).fill(0);
    for (let i = 0; i < w * h; i++) {
      let b = 0, bd = Infinity;
      top.forEach((t, k) => { const d = (t[0] - rgba[4 * i]) ** 2 + (t[1] - rgba[4 * i + 1]) ** 2 + (t[2] - rgba[4 * i + 2]) ** 2; if (d < bd) { bd = d; b = k; } });
      lab[i] = b; cnt[b]++;
    }
    const rank = cnt.map((_, i) => i).sort((a, b) => cnt[b] - cnt[a]), to = [];
    rank.forEach((k, i) => { to[k] = i; });
    const rle = [];
    for (let i = 0; i < lab.length;) { let j = i + 1; while (j < lab.length && lab[j] === lab[i]) j++; rle.push(j - i, to[lab[i]]); i = j; }
    return { w, h, rle, colors: rank.map((k) => `#${top[k].map((v) => v.toString(16).padStart(2, '0')).join('')}`) };
  }

  /** Linienzüge nach der Dunkelheit darunter auf n Ebenen verteilen (0 = dunkelste). */
  function splitByTone(ctx, polys, n, minPx) {
    const lo = Math.max(ctx.blank, 0), lay = (x, y) => clamp(Math.floor((1 - (ctx.at(x, y) - lo) / (1 - lo)) * n), 0, n - 1);
    const out = [];
    for (const p of polys) {
      const len = LW.polyLength(p);
      if (len < 2 * minPx) { // kleine Marken (Punkte, Buchstaben) bleiben ganz
        const m = (p.length >> 2) * 2 & ~1;
        p.layer = lay((p[0] + p[m]) / 2, (p[1] + p[m + 1]) / 2);
        out.push(p);
        continue;
      }
      // dicht abtasten, zu kurze Stücke dem vorigen zuschlagen
      let cur = [p[0], p[1]], l = lay(p[0], p[1]), run = 0, want = l, since = 0;
      const flush = () => { if (cur.length >= 4) { cur.layer = l; out.push(cur); } };
      for (let i = 2; i < p.length; i += 2) {
        const x0 = p[i - 2], y0 = p[i - 1], dx = p[i] - x0, dy = p[i + 1] - y0, d = Math.hypot(dx, dy), k = Math.max(1, Math.ceil(d / 2));
        for (let j = 1; j <= k; j++) {
          const x = x0 + (dx * j) / k, y = y0 + (dy * j) / k, q = lay(x, y);
          run += d / k;
          if (q === l) since = 0;
          else { since = q === want ? since + d / k : d / k; want = q; }
          if (q !== l && since >= minPx / 2 && run >= minPx) { cur.push(x, y); flush(); cur = [x, y]; l = q; run = 0; since = 0; }
        }
        if (cur[cur.length - 2] !== p[i] || cur[cur.length - 1] !== p[i + 1]) cur.push(p[i], p[i + 1]);
      }
      flush();
    }
    return out;
  }

  /** Stile, die wirklich gezeichnet werden: bei einer Farbkarte nur so viele Plätze, wie sie Farben hat (ohne Karte drei). */
  function usedStyles(s) {
    const n = { stack: 3, tones: 3, map: s.artMap ? clamp((s.artMap.colors || []).length, 1, 6) : 3 }[s.artCombine] || 1;
    return [...new Set([s.artStyle, ...(Array.isArray(s.artExtra) ? s.artExtra : [])].slice(0, n).filter((id) => BY_ID.has(id)))];
  }
  /** Nur die SVG-Zeichnung, kein Stil, der nach Helligkeit zeichnet? */
  const onlySvg = (s) => usedStyles(s).every((id) => BY_ID.get(id).svgOnly);

  /**
   * Zeichnung rechnen.
   * o: { gray (Uint8, w × h), w, h, blocked (Uint8 | null: 1 = nichts zeichnen), mmPerPx, s (Einstellungen), svg,
   *      lines, depth ({ data, w, h } | null: KI-Strichzeichnung und Tiefenkarte in eigener Auflösung) }
   * Ergebnis: { layers: [{ id, label, color, thread, d }], note } – Pfade in Pixeln von w × h; color: Farbe der Ebene
   * im SVG (LightBurn-Palette), thread: Garnfarbe in der Stickdatei
   */
  function render({ gray, w, h, blocked = null, mmPerPx, s, svg = null, lines = null, depth = null }) {
    const { T, tw, th, closed } = toneMap(gray, w, h, blocked, s.artStretch !== false);
    const k = w / tw, mm = mmPerPx * k;
    const lineMm = clamp(Number(s.artStrokeMm) || 0.15, 0.02, 3), blank = clamp(Number(s.artBlank) || 0, 0, 0.9), seed = Number(s.artSeed) || 1;
    const combine = ['stack', 'tones', 'map'].includes(s.artCombine) ? s.artCombine : 'one';
    const slots = [s.artStyle, ...(Array.isArray(s.artExtra) ? s.artExtra : [])];
    let note = '';
    // KI-Umrisse: in den Stil eingearbeitet (die Linien machen das Bild dort dunkel) oder unten als eigene Ebene.
    // Die SVG-Zeichnung richtet sich nicht nach der Helligkeit – steht sie allein, bleibt nur die Ebene.
    const inStyle = !!lines && s.artLinesUse === 'tone' && !onlySvg(s);
    if (inStyle) {
      const L = resample(lines, tw, th), weak = 0.5 * (1 - clamp(Number(s.artLinesAmount ?? 0.5), 0, 1));
      for (let i = 0; i < T.length; i++) if (!closed[i]) T[i] = Math.max(T[i], clamp((1 - L[i] - weak) / (1 - weak), 0, 1));
    }
    const form = depth && ['across', 'along'].includes(s.artForm) ? formField(depth, tw, th, s.artForm) : null;
    const drawOne = (id, map, slotSeed) => {
      const st = BY_ID.get(id);
      if (!st) return [];
      const ctx = makeCtx(map, tw, th, mm, lineMm, slotSeed, blank), p = paramsOf(id, s.artParams, s.artUse);
      ctx.fonts = s.artFonts; // { [id]: gelesene Schrift }, siehe Fonts.parse
      ctx.form = form && FORM.has(id) ? form : null;
      ctx.outlined = !!lines && !inStyle;
      let q = st.svgOnly ? svgDrawing(ctx, p, svg) : st.draw(ctx, p);
      if (st.svgOnly) {
        // SVG-Pfade liegen exakt, die übrigen Stile auf Pixelmitten: auf deren Maß bringen, unten kommt für alle + 0,5 dazu
        const colors = q.colors;
        q = q.map((r) => { const m = r.map((v) => v - 0.5); m.layer = r.layer; return m; });
        q.colors = colors;
      }
      if (ctx.note) note = ctx.note;
      return q;
    };
    const base = makeCtx(T, tw, th, mm, lineMm, seed, blank);
    const groups = []; // [{ label, polys, thread }]
    const grays = (n, i) => { const v = Math.round((n > 1 ? i / (n - 1) : 0) * 176).toString(16).padStart(2, '0'); return `#${v}${v}${v}`; };
    if (combine === 'one') {
      const polys = drawOne(s.artStyle, T, seed), n = clamp(Math.round(Number(s.artLayers) || 1), 1, 6), name = (BY_ID.get(s.artStyle) || STYLES[0]).name;
      if (polys.colors && polys.colors.length) polys.colors.forEach((c, i) => groups.push({ label: `${name} ${c}`, polys: polys.filter((q) => q.layer === i), thread: c }));
      else if (n > 1) {
        // Garn: erst nach längeren Stücken wechseln, jeder Wechsel kostet einen Fadenschnitt
        const parts = splitByTone(base, polys, n, Math.max(3, (s.artUse === 'emb' ? 8 : 1) / mm));
        for (let i = 0; i < n; i++) groups.push({ label: `Ton ${i + 1}/${n}${i ? (i === n - 1 ? ' hell' : '') : ' dunkel'}`, polys: parts.filter((q) => q.layer === i), thread: grays(n, i) });
      } else groups.push({ label: name, polys, thread: '#000000' });
    } else if (combine === 'stack') {
      slots.slice(0, 3).forEach((id, i) => { if (BY_ID.has(id)) groups.push({ label: BY_ID.get(id).name, polys: drawOne(id, T, seed + i * 101), thread: grays(3, i) }); });
    } else {
      const map = combine === 'map' ? decodeMap(s.artMap, tw, th) : null, count = map ? 6 : 3;
      if (combine === 'map' && !map) note = 'Noch keine Farbkarte geladen – solange gelten drei Helligkeitsbereiche.';
      let region = map;
      if (!map) {
        // Helligkeitsbereiche leicht weichgezeichnet, sonst zerfransen die Ränder
        const B = blur(T, tw, th, Math.max(1, 0.8 / mm));
        region = new Uint8Array(tw * th);
        for (let i = 0; i < region.length; i++) region[i] = B[i] > 0.62 ? 0 : B[i] > 0.3 ? 1 : 2;
      }
      for (let r = 0; r < count; r++) {
        const id = slots[r];
        if (!BY_ID.has(id) || !region.includes(r)) continue;
        const part = Float32Array.from(T);
        for (let i = 0; i < part.length; i++) if (region[i] !== r) part[i] = 0;
        const polys = LW.clip(drawOne(id, part, seed + r * 101), (x, y) => region[idx(base, x, y)] === r, 0.7);
        groups.push({ label: `${map ? `Bereich ${r + 1}` : ['Dunkel', 'Mitte', 'Hell'][r]}: ${BY_ID.get(id).name}`, polys, thread: map ? (s.artMap.colors || [])[r] : grays(3, r) });
      }
    }
    if (lines && !inStyle) {
      const f = tw / lines.w, g = th / lines.h;
      // Pixelmitten beider Karten aufeinanderlegen, unten kommt für alle + 0,5 dazu
      const polys = outlines(lines, Number(s.artLinesAmount ?? 0.5), Number(s.artLinesMinMm) || 0, mm * f).map((q) => q.map((v, j) => (v + 0.5) * (j & 1 ? g : f) - 0.5));
      groups.push({ label: 'KI-Umrisse', polys, thread: '#000000' });
    }
    const tol = 0.02 / mmPerPx;
    const layers = groups.map((g, i) => {
      // zurück in Bildpixel; Pixelmitten der Karte liegen bei (i + 0,5) · k
      let polys = g.polys.map((q) => q.map((v) => (v + 0.5) * k));
      const inside = polys.every((q) => q.every((v, j) => v >= 0 && v <= (j & 1 ? h : w)));
      if (blocked || !inside) {
        polys = LW.clip(polys, (x, y) => x >= 0 && y >= 0 && x <= w && y <= h && !(blocked && blocked[Math.min(h - 1, y | 0) * w + Math.min(w - 1, x | 0)]), Math.max(0.5, 0.05 / mmPerPx));
      }
      polys = LW.order(polys.map((q) => LW.simplify(q, tol)));
      return { id: `zeichnung-${i + 1}`, label: g.label, color: LAYER_COLORS[i % LAYER_COLORS.length], thread: /^#[0-9a-f]{6}$/i.test(g.thread || '') ? g.thread : LAYER_COLORS[i % LAYER_COLORS.length], d: LW.toPath(polys), count: polys.length };
    });
    return { layers, note };
  }

  /** Zusätzliche Schriften, die die verwendeten Stile brauchen (ids aus Fonts.LIST). */
  function fontsOf(ids, all, use) {
    return [...new Set(ids.filter((id) => BY_ID.has(id)).map((id) => paramsOf(id, all, use).font).filter(Boolean))];
  }

  return { STYLES, LAYER_COLORS, fontsOf, style: (id) => BY_ID.get(id) || STYLES[0], has: (id) => BY_ID.has(id), paramsOf, defOf, paramKey, garnBad: (id) => GARN_BAD.has(id), followsForm: (id) => FORM.has(id), usedStyles, onlySvg, render, encodeMap, decodeMap };
})();

if (typeof module !== 'undefined') module.exports = Art;
