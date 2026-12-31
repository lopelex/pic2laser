'use strict';

/**
 * „Ruhige Linien“ (Processing.cleanLines): Kleine geschlossene Linien müssen auch bei starker Glättung
 * erhalten bleiben. Aufruf: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'processing.js'), 'utf8');
const Processing = new Function(`${src};return Processing;`)();

/** Ring mit mittlerem Radius r und Strichbreite width in der Mitte eines quadratischen Bildes. */
function ring(r, width) {
  const size = 2 * Math.ceil(r) + 21, c = size >> 1;
  const bits = Uint8Array.from({ length: size * size }, (_, i) => (Math.abs(Math.hypot((i % size) - c, Math.floor(i / size) - c) - r) <= width / 2 ? 1 : 0));
  return { bits, size, c };
}

/** Mittlerer Abstand der schwarzen Pixel von der Bildmitte. */
function meanRadius(bits, size, c) {
  let sum = 0, n = 0;
  bits.forEach((b, i) => { if (b) { sum += Math.hypot((i % size) - c, Math.floor(i / size) - c); n++; } });
  return n ? sum / n : 0;
}

for (const smoothPx of [1, 3, 8, 14, 20, 50]) {
  test(`Kleine Kreise bleiben bei Glättung ${smoothPx} px erhalten`, () => {
    for (const r of [4, 5, 6.3, 8, 9.7, 12, 15.5, 20, 40]) for (const width of [1.5, 2, 3, 4]) {
      const { bits, size, c } = ring(r, width);
      const out = Processing.cleanLines(bits, size, size, smoothPx, 5);
      const got = meanRadius(out, size, c);
      assert.ok(got > r * 0.8 && got < r * 1.1, `Radius ${r} px, Strich ${width} px: wurde ${got.toFixed(1)} px`);
      assert.equal(out[c * size + c], 0, `Radius ${r} px, Strich ${width} px: Mitte muss frei bleiben`);
    }
  });
}

test('Schlaufe an einem Strich („P“) bleibt bei starker Glättung offen', () => {
  const w = 60, h = 70;
  for (const r of [6, 8, 11]) {
    const cx = 20 + r, cy = 12 + r;
    const bits = Uint8Array.from({ length: w * h }, (_, i) => {
      const x = i % w, y = Math.floor(i / w);
      return Math.abs(Math.hypot(x - cx, y - cy) - r) <= 1 || (Math.abs(x - 20) <= 1 && y >= cy && y < 60) ? 1 : 0;
    });
    const area = (b) => { // eingeschlossene weiße Pixel: vom Rand aus nicht erreichbar
      const seen = new Uint8Array(w * h), stack = [0];
      while (stack.length) {
        const i = stack.pop();
        if (seen[i] || b[i]) continue;
        seen[i] = 1;
        if (i % w > 0) stack.push(i - 1);
        if (i % w < w - 1) stack.push(i + 1);
        if (i >= w) stack.push(i - w);
        if (i < w * (h - 1)) stack.push(i + w);
      }
      return b.reduce((sum, v, i) => sum + (!v && !seen[i] ? 1 : 0), 0);
    };
    const before = area(bits), after = area(Processing.cleanLines(bits, w, h, 20, 5));
    assert.ok(after > before * 0.6, `Radius ${r} px: Innenraum ${before} → ${after} px`);
  }
});
