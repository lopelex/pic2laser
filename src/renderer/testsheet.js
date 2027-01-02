'use strict';

/* global Linework */

/**
 * Testvorlagen für den Laser: Ausrichtungstest (Marken an Ecken, Seiten und Mitte) und
 * Linienabstandstest (Felder mit wachsendem Linienabstand). Ergebnis: Linienzüge in mm.
 */
const TestSheet = (() => {
  const LW = typeof Linework !== 'undefined' ? Linework : require('./linework.js');

  /**
   * Maße eines Textes bei Schrifthöhe 1: w = Breite, up = Überstand über die Großbuchstaben (Ü, Schwünge),
   * down = Unterkante (Komma, Unterlängen), left = Beginn der Linien.
   */
  function size1(str, font) {
    if (!font) return { w: LW.textWidth(str, 1), up: 0, down: 1.25, left: 0 };
    const b = LW.bounds(LW.text(str, 0, 0, 1, font));
    return b ? { w: b[2] - b[0], up: Math.max(0, -b[1]), down: Math.max(1.25, b[3]), left: b[0] } : { w: 0, up: 0, down: 1.25, left: 0 };
  }
  const centred = (str, x, y, size, font) => { const m = size1(str, font); return LW.text(str, x - (m.left + m.w / 2) * size, y, size, font); };

  /** o: { w, h (mm), title, text (Schrifthöhe mm), mark (mm), border, font (Fonts.parse | null) } */
  function alignment(o) {
    const { w, h } = o, m = Math.min(o.mark, w / 2, h / 2), polys = [];
    polys.push([0, m, 0, 0, m, 0], [w - m, 0, w, 0, w, m], [w, h - m, w, h, w - m, h], [m, h, 0, h, 0, h - m]); // Ecken
    polys.push([w / 2, 0, w / 2, m / 2], [w, h / 2, w - m / 2, h / 2], [w / 2, h, w / 2, h - m / 2], [0, h / 2, m / 2, h / 2]); // Seitenmitten
    polys.push([w / 2 - m / 2, h / 2, w / 2 + m / 2, h / 2], [w / 2, h / 2 - m / 2, w / 2, h / 2 + m / 2]); // Mitte
    const c = [];
    for (let i = 0; i <= 36; i++) c.push(w / 2 + (m / 4) * Math.cos((i * Math.PI) / 18), h / 2 + (m / 4) * Math.sin((i * Math.PI) / 18));
    polys.push(c);
    if (o.border) polys.push([0, 0, w, 0, w, h, 0, h, 0, 0]);
    if (o.title && o.text > 0) {
      // auf die freie Breite verkleinern, unter die Mitte setzen
      // (mit Abstand und Unterlänge des Kommas 1,85 × Schrifthöhe; auf flachen Werkstücken kleiner, sonst liefe der Laser über den Rand)
      const t = size1(o.title, o.font), tall = 0.6 + t.up + t.down;
      const size = Math.min(o.text, (o.text * (w - 2)) / Math.max(1, t.w * o.text), h / 4, (h / 2 - m / 2) / tall);
      if (size < 0.8) return { w, h, polys }; // unlesbar klein: lieber ohne Schrift
      polys.push(...centred(o.title, w / 2, h / 2 + m / 2 + size * (0.6 + t.up), size, o.font));
      const dim = `${String(Math.round(w * 10) / 10).replace('.', ',')} × ${String(Math.round(h * 10) / 10).replace('.', ',')} mm`;
      const d = size1(dim, o.font), s2 = Math.min(size * 0.6, (w - 2) / d.w), y2 = h / 2 + m / 2 + size * (tall - 0.25) + s2 * (0.6 + d.up);
      if (y2 + s2 * (d.down - 0.05) < h - m / 2) polys.push(...centred(dim, w / 2, y2, s2, o.font));
    }
    return { w, h, polys };
  }

  /** o: { from, to (Linienabstand mm), count, cols, size (mm), gapX, gapY, title, label (Schrifthöhe mm, 0 = aus), font } */
  function spacing(o) {
    const n = Math.max(1, Math.round(o.count)), cols = Math.max(1, Math.min(n, Math.round(o.cols))), rows = Math.ceil(n / cols);
    const lab = o.label > 0 ? o.label : 0, head = o.title ? Math.max(3, lab * 1.3) : 0;
    const t = size1(o.title || '', o.font), top = head * Math.max(1.8, t.up + t.down + 0.3);
    const num = size1('0123456789,', o.font), extra = num.up + num.down - 1.25; // Platz über das Maß der eigenen Schrift hinaus
    const polys = [], cell = o.size + o.gapX, rowH = o.size + o.gapY + (lab ? lab * (1.5 + extra) : 0);
    const w = cols * o.size + (cols - 1) * o.gapX, h = top + rows * rowH - o.gapY + lab * 0.25; // das Komma reicht unter die Zeile
    if (head) { const s = Math.min(head, (head * w) / Math.max(1, t.w * head)); polys.push(...LW.text(o.title, -t.left * s, t.up * s, s, o.font)); }
    const steps = [];
    for (let i = 0; i < n; i++) {
      const g = n > 1 ? o.from + ((o.to - o.from) * i) / (n - 1) : o.from, x = (i % cols) * cell, y = top + Math.floor(i / cols) * rowH;
      steps.push(g);
      const k = Math.max(1, Math.floor(o.size / g + 1e-9));
      for (let j = 0; j <= k; j++) { const v = y + j * g; if (v <= y + o.size + 1e-6) polys.push(j & 1 ? [x + o.size, v, x, v] : [x, v, x + o.size, v]); }
      if (lab) {
        const v = g.toFixed(g < 0.1 ? 3 : 2).replace('.', ','), s = Math.min(lab, (lab * o.size) / Math.max(0.1, size1(v, o.font).w * lab));
        polys.push(...centred(v, x + o.size / 2, y + o.size + lab * (0.5 + num.up), s, o.font));
      }
    }
    return { w, h, polys, steps };
  }

  return { alignment, spacing };
})();

if (typeof module !== 'undefined') module.exports = TestSheet;
