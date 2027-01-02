'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/renderer/relief3d.js');

const near = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('3D-Ansicht: Gitter hält Seitenverhältnis und Grenze ein', () => {
  assert.deepEqual(R.gridSize(4000, 2000, 640), { gw: 640, gh: 320 });
  assert.deepEqual(R.gridSize(100, 50, 640), { gw: 100, gh: 50 }); // kleine Bilder nicht vergrößern
  assert.deepEqual(R.gridSize(5000, 1, 640), { gw: 640, gh: 2 });
});

test('3D-Ansicht: Gitterwerte sind Mittelwerte, auch aus RGBA', () => {
  const g = R.sampleGrid([0, 255, 255, 0, 51, 51, 51, 51], 4, 2, 2, 1);
  near(g[0], (0 + 255 + 51 + 51) / 4 / 255);
  near(g[1], (255 + 0 + 51 + 51) / 4 / 255);
  near(R.sampleGrid([255, 9, 9, 9, 0, 9, 9, 9], 2, 1, 1, 1, 4)[0], 0.5);
});

test('3D-Ansicht: Weichzeichnen lässt Flächen gleich und verteilt Spitzen', () => {
  for (const v of R.blur(new Float32Array(35).fill(0.4), 7, 5, 2, 2)) near(v, 0.4);
  const b = R.blur([0, 0, 0, 9, 0, 0, 0], 7, 1, 1);
  [0, 0, 3, 3, 3, 0, 0].forEach((v, i) => near(b[i], v));
  for (const v of R.blur([1, 2, 3], 3, 1, 9)) near(v, 2); // Radius größer als das Bild
});

test('3D-Ansicht: Maske wachsen und schrumpfen', () => {
  const m = new Uint8Array(81);
  m[4 * 9 + 4] = 1;
  const g = R.grow(m, 9, 9, 2);
  assert.equal(g.reduce((a, b) => a + b, 0), 25);
  assert.equal(g[2 * 9 + 2], 1);
  assert.equal(g[1 * 9 + 2], 0);
  assert.deepEqual([...R.shrink(g, 9, 9, 2)], [...m]);
});

test('3D-Ansicht: lose Flecken fallen weg, das Motiv bleibt', () => {
  const w = 20, m = new Uint8Array(w * w);
  for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) m[y * w + x] = 1;
  m[0] = 1;
  const k = R.keepLarge(m, w, w, 0.05);
  assert.equal(k[0], 0);
  assert.equal(k.reduce((a, b) => a + b, 0), 100);
  assert.equal(R.keepLarge(new Uint8Array(4), 2, 2).some((v) => v), false); // leere Maske
});

test('3D-Ansicht: Lücken werden aus der Umgebung gefüllt, Bekanntes bleibt', () => {
  const w = 32, v = new Float32Array(w * w), known = new Float32Array(w * w);
  for (let i = 0; i < v.length; i++) {
    const x = i % w, y = (i / w) | 0;
    known[i] = x > 10 && x < 22 && y > 10 && y < 22 ? 0 : 1;
    v[i] = known[i] ? x / w : 99;
  }
  const f = R.fillGaps(v, known, w, w);
  for (let i = 0; i < v.length; i++) {
    if (known[i]) near(f[i], v[i]);
    else assert.ok(f[i] >= 0 && f[i] <= 1, `Lücke übernimmt den unbekannten Wert: ${f[i]}`);
  }
  near(f[16 * w + 16], 0.5, 0.1);
});

test('3D-Ansicht: Ausgleichsgerade nur aus brauchbaren Punkten', () => {
  const a = Float32Array.from({ length: 40 }, (_, i) => i / 40), b = a.map((v) => v * 0.5 + 0.2), use = new Uint8Array(40).fill(1);
  b[3] = 50; use[3] = 0;
  const l = R.fitLine(a, b, use);
  near(l.a, 0.5); near(l.b, 0.2);
  assert.equal(R.fitLine(a, b, new Uint8Array(40)), null);
  assert.equal(R.fitLine(new Float32Array(40), b, use), null);
  assert.equal(R.fitLine(a, a.map((v) => -v), use), null);
});

/** Helles Quadrat (Höhe 0,9) vor einem Verlauf; die Tiefe des „ergänzten“ Bildes ist anders skaliert. */
function scene(n = 64) {
  const bgAt = (x) => 0.1 + (0.4 * x) / n;
  const z = new Float32Array(n * n), alpha = new Float32Array(n * n), filled = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x, inside = x >= 20 && x < 44 && y >= 20 && y < 44;
      alpha[i] = inside ? 1 : 0;
      z[i] = inside ? (x === 20 || x === 43 || y === 20 || y === 43 ? 0.4 : 0.9) : bgAt(x); // Rand verwaschen
      filled[i] = bgAt(x) * 2 - 0.1;
    }
  }
  return { n, z, alpha, filled, bgAt };
}

test('3D-Ansicht: zwei Ebenen – Motiv ohne verwaschenen Rand, Hintergrund läuft dahinter weiter', () => {
  const { n, z, alpha, filled, bgAt } = scene();
  const { subject, hole } = R.splitMask(alpha, n, n);
  assert.equal(subject.reduce((a, b) => a + b, 0), 24 * 24);
  assert.ok(hole[19 * n + 30] && !hole[10 * n + 30]);
  const { front, back } = R.layers(z, filled, alpha, hole, n, n);
  near(front[20 * n + 20], 0.9, 0.01);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) near(back[y * n + x], bgAt(x), 0.02);
});

test('3D-Ansicht: Motiv füllt das ganze Bild – gültige Höhen statt NaN', () => {
  const n = 24, z = new Float32Array(n * n).fill(0.5), alpha = new Float32Array(n * n).fill(1);
  const { hole } = R.splitMask(alpha, n, n);
  const { front, back } = R.layers(z, z, alpha, hole, n, n);
  for (const v of [...front, ...back]) assert.ok(Number.isFinite(v) && v >= 0 && v <= 1);
});

test('3D-Ansicht: Eckpunkte und Steigung', () => {
  const gw = 11, gh = 6;
  const v = R.vertices(Float32Array.from({ length: gw * gh }, (_, i) => (i % gw) / 10), gw, gh);
  assert.equal(v.length, gw * gh * 5);
  for (let i = 0; i < gw * gh; i++) { near(v[i * 5 + 3], -1); near(v[i * 5 + 4], 0); } // steigt um 1 je Bildlänge nach rechts
  near(v[(gw * gh - 1) * 5], 1);
  near(v[(gw * gh - 1) * 5 + 1], 1);
});

test('3D-Ansicht: Dreiecke, Ausschnitt und Seitenwände', () => {
  assert.equal(R.triangles(5, 4).length, 4 * 3 * 6);
  const keep = new Uint8Array(20);
  keep[0] = 1;
  assert.deepEqual([...R.triangles(5, 4, keep)], [0, 5, 1, 1, 5, 6]);
  const { v, idx } = R.skirt(new Float32Array(20).fill(0.3), 5, 4);
  const points = v.length / 5;
  assert.equal(points, 2 * (5 + 4 + 5 + 4));
  assert.ok(idx.every((i) => i < points));
  for (let i = 0; i < points; i++) near(v[i * 5 + 2], i % 2 ? -1 : 0.3);
});

test('3D-Ansicht: Rechteck um den sichtbaren Inhalt', () => {
  const w = 6, h = 5, d = new Uint8ClampedArray(w * h * 4);
  assert.equal(R.bounds(d, w, h), null);
  d[(1 * w + 4) * 4 + 3] = 255;
  d[(3 * w + 2) * 4 + 3] = 90;
  d[(4 * w + 0) * 4 + 3] = 3; // fast durchsichtig zählt nicht
  assert.deepEqual(R.bounds(d, w, h), { x: 2, y: 1, w: 3, h: 3 });
});
