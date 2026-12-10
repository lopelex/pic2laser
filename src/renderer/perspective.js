'use strict';

/**
 * Verzerrung korrigieren: schräg fotografierte (Perspektive) oder gewölbte Flächen (Zylinder,
 * z. B. Etikett auf Flasche oder Becher) gerade ziehen.
 *
 * Punkte (pts) in Bildkoordinaten, immer sechs: [oben links, oben rechts, unten rechts, unten links,
 * Mitte oben, Mitte unten]. Die beiden Mittelpunkte zählen nur beim Zylinder – sie legen fest, wie
 * stark die obere und untere Kante gebogen sind.
 *
 * Läuft im Renderer (Ziehpunkte, Hilfslinien), im Pipeline-Worker (Entzerren, Ecken erkennen) und in
 * den Node-Tests.
 */
const Perspective = (() => {
  const TL = 0, TR = 1, BR = 2, BL = 3, MT = 4, MB = 5;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

  /** Vier Ecken zu sechs Punkten ergänzen (Mitten = Kantenmitten, also gerade Kanten). */
  function withMids(corners) {
    const c = corners.slice(0, 4).map((p) => ({ x: p.x, y: p.y }));
    return [...c, mid(c[TL], c[TR]), mid(c[BL], c[BR])];
  }

  /** Gültige Punktliste (sechs endliche Punkte)? */
  function valid(pts) {
    return Array.isArray(pts) && pts.length === 6 && pts.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  }

  /** Lineares Gleichungssystem (n × n+1, erweitert) mit Pivotsuche lösen. */
  function solveLinear(M) {
    const n = M.length;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((row, i) => row[n] / row[i]);
  }

  /** Homographie (3 × 3, zeilenweise, h22 = 1), die die vier Punkte src auf dst abbildet. */
  function homography(src, dst) {
    const M = [];
    for (let i = 0; i < 4; i++) {
      const { x, y } = src[i], { x: u, y: v } = dst[i];
      M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      M.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    const h = solveLinear(M);
    return h && [...h, 1];
  }

  function applyH(H, x, y) {
    const w = H[6] * x + H[7] * y + H[8];
    return { x: (H[0] * x + H[1] * y + H[2]) / w, y: (H[3] * x + H[4] * y + H[5]) / w };
  }

  /** Quadratische Kurve durch a (t=0), m (t=0,5) und b (t=1). */
  function curve(a, m, b, t) {
    const cx = 2 * m.x - (a.x + b.x) / 2, cy = 2 * m.y - (a.y + b.y) / 2;
    const s = 1 - t;
    return { x: s * s * a.x + 2 * s * t * cx + t * t * b.x, y: s * s * a.y + 2 * s * t * cy + t * t * b.y };
  }

  /**
   * Zylinder: waagrechte Lage u (0..1, abgewickelt) → Lage t (0..1) im Bild. Ein Zylinder zeigt die
   * Ränder zusammengedrückt: x ~ sin(Winkel). arcDeg = sichtbarer Bogen der Fläche (0 = flach).
   */
  function cylT(u, arcDeg) {
    const half = (Math.min(179.9, Math.max(0, arcDeg)) * Math.PI) / 360;
    if (half < 1e-3) return u;
    return (Math.sin((u - 0.5) * 2 * half) / Math.sin(half) + 1) / 2;
  }

  /**
   * Abbildung Ergebnis → Bild: (u, v) in 0..1 (u waagrecht, v senkrecht) → Bildpunkt.
   * opts: { shape: 'flat' | 'cylinder', arc (Grad) }
   */
  function mapper(pts, opts = {}) {
    if (opts.shape === 'cylinder') {
      const arc = opts.arc ?? 0;
      return (u, v) => {
        const t = cylT(u, arc);
        return lerp(curve(pts[TL], pts[MT], pts[TR], t), curve(pts[BL], pts[MB], pts[BR], t), v);
      };
    }
    const H = homography([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], pts.slice(0, 4));
    if (!H) return null;
    // hinter dem Horizont (w ≤ 0) gibt es keinen Bildpunkt – sonst erschiene das Bild gespiegelt
    return (u, v) => (H[6] * u + H[7] * v + 1 > 1e-9 ? applyH(H, u, v) : null);
  }

  /** Größter sinnvoller Bereich von u beim Zylinder: Winkel ±90° (dahinter ist die Rückseite). */
  function uLimit(opts) {
    const arc = Math.min(180, Math.max(0, opts.arc ?? 0));
    if (opts.shape !== 'cylinder' || arc < 0.1) return [-Infinity, Infinity];
    return [0.5 - 90 / arc, 0.5 + 90 / arc];
  }

  /**
   * Bereich des entzerrten Bildes in Einheiten der Fläche (Fläche = 0..1): beim Zuschneiden genau die
   * Fläche, sonst alles, was vom Foto (sw × sh) sichtbar bleibt – höchstens limit Flächen weit daneben.
   */
  function extent(pts, opts, sw, sh, limit = 3) {
    if (opts.crop !== false) return { u0: 0, u1: 1, v0: 0, v1: 1 };
    const map = mapper(pts, opts);
    if (!map) return { u0: 0, u1: 1, v0: 0, v1: 1 };
    const [ul, uh] = uLimit(opts);
    const lo = Math.max(-limit, ul), hi = Math.min(1 + limit, uh);
    const N = 400, du = (hi - lo) / N, dv = (1 + 2 * limit) / N;
    let u0 = 0, u1 = 1, v0 = 0, v1 = 1;
    for (let j = 0; j <= N; j++) {
      const v = -limit + j * dv;
      for (let i = 0; i <= N; i++) {
        const u = lo + i * du;
        const p = map(u, v);
        if (!p || !(p.x >= 0 && p.x <= sw && p.y >= 0 && p.y <= sh)) continue;
        if (u < u0) u0 = u;
        if (u > u1) u1 = u;
        if (v < v0) v0 = v;
        if (v > v1) v1 = v;
      }
    }
    // Rasterweite als Rand: der echte Bildrand liegt höchstens einen Schritt weiter
    return {
      u0: Math.max(lo, u0 - du), u1: Math.min(hi, u1 + du),
      v0: Math.max(-limit, v0 - dv), v1: Math.min(1 + limit, v1 + dv),
    };
  }

  /** Länge einer Kurve des Zylinders (Bildpunkte), angenähert über 32 Teilstücke. */
  function curveLength(a, m, b) {
    let len = 0, prev = a;
    for (let i = 1; i <= 32; i++) {
      const p = curve(a, m, b, i / 32);
      len += dist(prev, p);
      prev = p;
    }
    return len;
  }

  /**
   * Größe des entzerrten Bildes in Pixeln: Breite und Höhe wie im Bild gemessen (Mittel der
   * gegenüberliegenden Kanten), beim Zylinder abgewickelt (Bogen statt Sehne). maxPixels begrenzt.
   */
  function outputSize(pts, opts = {}, maxPixels = 40e6, ext = null) {
    let w, h;
    if (opts.shape === 'cylinder') {
      const chord = (curveLength(pts[TL], pts[MT], pts[TR]) + curveLength(pts[BL], pts[MB], pts[BR])) / 2;
      const half = (Math.min(179.9, Math.max(0, opts.arc ?? 0)) * Math.PI) / 360;
      w = half < 1e-3 ? chord : (chord * half) / Math.sin(half);
      h = (dist(pts[TL], pts[BL]) + dist(pts[TR], pts[BR]) + dist(pts[MT], pts[MB])) / 3;
    } else {
      w = (dist(pts[TL], pts[TR]) + dist(pts[BL], pts[BR])) / 2;
      h = (dist(pts[TL], pts[BL]) + dist(pts[TR], pts[BR])) / 2;
    }
    if (ext) {
      w *= ext.u1 - ext.u0;
      h *= ext.v1 - ext.v0;
    }
    const f = Math.min(1, Math.sqrt(maxPixels / Math.max(1, w * h)));
    return { w: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
  }

  /**
   * Entzerren: RGBA-Daten (sw × sh) → neues RGBA-Bild (ow × oh), bilinear abgetastet.
   * Punkte außerhalb des Bildes bleiben durchsichtig.
   */
  function warp(src, sw, sh, pts, opts, ow, oh, ext = { u0: 0, u1: 1, v0: 0, v1: 1 }) {
    const map = mapper(pts, opts);
    if (!map) throw new Error('Die Ecken liegen auf einer Linie');
    const U = (x) => ext.u0 + ((x + 0.5) / ow) * (ext.u1 - ext.u0);
    const out = new Uint8ClampedArray(ow * oh * 4);
    const cyl = opts.shape === 'cylinder';
    // Zylinder: je Spalte die Punkte auf oberer und unterer Kurve vorrechnen
    let top = null, bot = null;
    if (cyl) {
      top = new Float64Array(ow * 2);
      bot = new Float64Array(ow * 2);
      for (let x = 0; x < ow; x++) {
        const t = cylT(U(x), opts.arc ?? 0);
        const a = curve(pts[TL], pts[MT], pts[TR], t), b = curve(pts[BL], pts[MB], pts[BR], t);
        top[2 * x] = a.x; top[2 * x + 1] = a.y;
        bot[2 * x] = b.x; bot[2 * x + 1] = b.y;
      }
    }
    for (let y = 0; y < oh; y++) {
      const v = ext.v0 + ((y + 0.5) / oh) * (ext.v1 - ext.v0);
      for (let x = 0; x < ow; x++) {
        let px, py;
        if (cyl) {
          px = top[2 * x] + (bot[2 * x] - top[2 * x]) * v;
          py = top[2 * x + 1] + (bot[2 * x + 1] - top[2 * x + 1]) * v;
        } else {
          const p = map(U(x), v);
          if (!p) continue;
          ({ x: px, y: py } = p);
        }
        // Pixelmitten: Koordinate k + 0,5 ist die Mitte von Pixel k
        px -= 0.5; py -= 0.5;
        if (px < -0.5 || py < -0.5 || px > sw - 0.5 || py > sh - 0.5) continue;
        const x0 = Math.max(0, Math.min(sw - 1, Math.floor(px))), y0 = Math.max(0, Math.min(sh - 1, Math.floor(py)));
        const x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
        const fx = Math.max(0, Math.min(1, px - x0)), fy = Math.max(0, Math.min(1, py - y0));
        const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
        const o = (y * ow + x) * 4;
        for (let c = 0; c < 4; c++) {
          const a = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx;
          const b = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
          out[o + c] = a + (b - a) * fy;
        }
      }
    }
    return out;
  }

  /* ---------------- Ecken automatisch erkennen ---------------- */

  /** Schwellwert nach Otsu für Werte 0..255. */
  function otsu(hist, total) {
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, thr = 0;
    for (let i = 0; i < 256; i++) {
      wB += hist[i];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += i * hist[i];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; thr = i; }
    }
    return thr;
  }

  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  /** Konvexe Hülle (Andrew), gegen den Uhrzeigersinn in mathematischer Lage. */
  function hull(points) {
    const p = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    if (p.length < 3) return p;
    const lower = [], upper = [];
    for (const q of p) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
      lower.push(q);
    }
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
      upper.push(q);
    }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  const triArea = (a, b, c) => Math.abs(cross(a, b, c)) / 2;

  /** Größtes Viereck mit Ecken auf der (konvexen) Hülle: Indizes i < j < k < l. */
  function maxQuad(h) {
    const n = h.length;
    let best = -1, out = null;
    for (let i = 0; i < n; i++) {
      for (let k = i + 2; k < n; k++) {
        let bj = -1, aj = -1;
        for (let j = i + 1; j < k; j++) { const a = triArea(h[i], h[j], h[k]); if (a > aj) { aj = a; bj = j; } }
        let bl = -1, al = -1;
        for (let l = k + 1; l < n + i; l++) { const a = triArea(h[i], h[k], h[l % n]); if (a > al) { al = a; bl = l % n; } }
        if (bj < 0 || bl < 0) continue;
        if (aj + al > best) { best = aj + al; out = [h[i], h[bj], h[k], h[bl]]; }
      }
    }
    return out && { quad: out, area: best };
  }

  /** Gerade durch Punkte (kleinste Abstandsquadrate senkrecht zur Geraden): { p (Schwerpunkt), d (Richtung) }. */
  function fitLine(points) {
    let mx = 0, my = 0;
    for (const p of points) { mx += p.x; my += p.y; }
    mx /= points.length; my /= points.length;
    let sxx = 0, sxy = 0, syy = 0;
    for (const p of points) {
      const dx = p.x - mx, dy = p.y - my;
      sxx += dx * dx; sxy += dx * dy; syy += dy * dy;
    }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return { p: { x: mx, y: my }, d: { x: Math.cos(ang), y: Math.sin(ang) } };
  }

  function intersect(a, b) {
    const den = a.d.x * b.d.y - a.d.y * b.d.x;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / den;
    return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
  }

  /** Ecken im Uhrzeigersinn (Bildlage, y nach unten) ordnen, beginnend oben links. */
  function orderCorners(q) {
    const c = { x: q.reduce((s, p) => s + p.x, 0) / 4, y: q.reduce((s, p) => s + p.y, 0) / 4 };
    const s = q.slice().sort((a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x));
    let start = 0;
    s.forEach((p, i) => { if (p.x + p.y < s[start].x + s[start].y) start = i; });
    return [0, 1, 2, 3].map((i) => s[(start + i) % 4]);
  }

  /**
   * Größte viereckige Fläche finden, die sich vom Hintergrund (Farbe am Bildrand) abhebt –
   * z. B. ein schräg fotografiertes Schild, Blatt oder Etikett.
   * data: RGBA (w × h). Ergebnis: vier Ecken als Anteil der Bildgröße (0..1) oder null.
   */
  function detect(data, w, h) {
    const n = w * h;
    // Hintergrundfarbe: Median je Kanal der Randpixel
    const border = [];
    for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
    for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
    const med = [0, 1, 2].map((c) => {
      const v = border.map((i) => data[i * 4 + c]).sort((a, b) => a - b);
      return v[v.length >> 1];
    });
    // Abstand zur Hintergrundfarbe (durchsichtig = Hintergrund)
    const d8 = new Uint8Array(n);
    const hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      const a = data[o + 3] / 255;
      const dd = Math.hypot(data[o] - med[0], data[o + 1] - med[1], data[o + 2] - med[2]) * a;
      const v = Math.min(255, Math.round(dd / 1.7));
      d8[i] = v;
      hist[v]++;
    }
    const thr = Math.max(12, otsu(hist, n));
    // größte zusammenhängende Fläche (4er-Nachbarschaft)
    const label = new Int32Array(n).fill(-1);
    const queue = new Int32Array(n);
    let bestId = -1, bestSize = 0;
    for (let s = 0, id = 0; s < n; s++) {
      if (label[s] !== -1 || d8[s] <= thr) continue;
      let head = 0, tail = 0, size = 0;
      queue[tail++] = s;
      label[s] = id;
      while (head < tail) {
        const i = queue[head++];
        size++;
        const x = i % w, y = (i - x) / w;
        if (x > 0 && label[i - 1] === -1 && d8[i - 1] > thr) { label[i - 1] = id; queue[tail++] = i - 1; }
        if (x < w - 1 && label[i + 1] === -1 && d8[i + 1] > thr) { label[i + 1] = id; queue[tail++] = i + 1; }
        if (y > 0 && label[i - w] === -1 && d8[i - w] > thr) { label[i - w] = id; queue[tail++] = i - w; }
        if (y < h - 1 && label[i + w] === -1 && d8[i + w] > thr) { label[i + w] = id; queue[tail++] = i + w; }
      }
      if (size > bestSize) { bestSize = size; bestId = id; }
      id++;
    }
    if (bestId < 0 || bestSize < n * 0.02 || bestSize > n * 0.98) return null;
    // Randpunkte der Fläche (Pixelmitten)
    const edge = [];
    for (let i = 0; i < n; i++) {
      if (label[i] !== bestId) continue;
      const x = i % w, y = (i - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1
        || label[i - 1] !== bestId || label[i + 1] !== bestId || label[i - w] !== bestId || label[i + w] !== bestId) {
        edge.push({ x: x + 0.5, y: y + 0.5 });
      }
    }
    let hl = hull(edge);
    if (hl.length < 4) return null;
    // Hülle ausdünnen (Laufzeit maxQuad ~ n³)
    if (hl.length > 160) {
      const step = hl.length / 160;
      hl = Array.from({ length: 160 }, (_, i) => hl[Math.floor(i * step)]);
    }
    const mq = maxQuad(hl);
    if (!mq) return null;
    // nur echte Vierecke: das Viereck deckt fast die ganze Fläche
    if (mq.area < bestSize * 0.85) return null;
    let q = orderCorners(mq.quad);
    // Kanten verfeinern: Gerade durch die Randpunkte nahe jeder Kante (ohne die Eckbereiche),
    // Ecken = Schnittpunkte. Abgerundete Ecken liegen so dort, wo die geraden Kanten sich treffen.
    const diag = Math.hypot(w, h);
    const lines = [];
    for (let e = 0; e < 4; e++) {
      const a = q[e], b = q[(e + 1) % 4];
      const len = dist(a, b);
      if (len < 1) return null;
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const tol = Math.max(2, diag * 0.01);
      const near = edge.filter((p) => {
        const t = ((p.x - a.x) * ux + (p.y - a.y) * uy) / len;
        const dn = Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux);
        return t > 0.15 && t < 0.85 && dn < tol;
      });
      lines.push(near.length >= 5 ? fitLine(near) : { p: a, d: { x: ux, y: uy } });
    }
    const refined = [0, 1, 2, 3].map((e) => intersect(lines[(e + 3) % 4], lines[e]));
    const ok = refined.every((p, i) => p && dist(p, q[i]) < diag * 0.05);
    if (ok) q = refined;
    return q.map((p) => ({ x: p.x / w, y: p.y / h }));
  }

  return { withMids, valid, homography, applyH, mapper, curve, cylT, extent, outputSize, warp, detect, fitLine, intersect, TL, TR, BR, BL, MT, MB };
})();

if (typeof module !== 'undefined') module.exports = Perspective;
