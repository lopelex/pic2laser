'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const LW = require('../src/renderer/linework.js');

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const signedArea = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; };

test('Linien: SVG-Pfade mit allen Befehlen auflösen', () => {
  const [a] = LW.flatten('M1 2l3 0v4H1z');
  assert.deepEqual(a, [1, 2, 4, 2, 4, 6, 1, 6, 1, 2]);
  // Kreis aus zwei Bögen: Umfang und Fläche stimmen
  const [c] = LW.flatten('M0 10a10 10 0 1 0 20 0a10 10 0 1 0 -20 0z', undefined, 0.001);
  near(LW.polyLength(c), 2 * Math.PI * 10, 0.02);
  near(Math.abs(signedArea(c)), Math.PI * 100, 0.1);
  // zusammengeschriebene Zahlen und Bogen-Schalter, wie sie SVGO erzeugt
  const [d] = LW.flatten('M.5.5a5 5 0 1110 0');
  near(d[d.length - 2], 10.5); near(d[d.length - 1], 0.5);
  // gespiegelte Kontrollpunkte (S, T) und Transformation
  const s = LW.flatten('M0 0C0 1 1 1 1 0S2-1 2 0', [2, 0, 0, 3, 10, 20]);
  near(s[0][0], 10); near(s[0][s[0].length - 2], 14); near(s[0][s[0].length - 1], 20);
});

test('Linien: Schreiben und Lesen ergibt dieselben Linien', () => {
  const polys = [[0, 0, 10.25, 3.5, 4, 8], [1, 1, 5, 1, 5, 5, 1, 1]];
  assert.deepEqual(LW.flatten(LW.toPath(polys)), polys);
});

test('Linien: Schraffur füllt nur die Fläche, Löcher bleiben frei', () => {
  const ring = [[0, 0, 20, 0, 20, 20, 0, 20, 0, 0], [5, 5, 15, 5, 15, 15, 5, 15, 5, 5]];
  for (const angle of [0, 30, 45, 90]) {
    let len = 0;
    for (const q of LW.hatch(ring, angle, 0.5)) {
      len += LW.polyLength(q);
      const mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2;
      assert.ok(mx > -1e-6 && mx < 20 + 1e-6 && my > -1e-6 && my < 20 + 1e-6, 'innerhalb');
      assert.ok(!(mx > 5.01 && mx < 14.99 && my > 5.01 && my < 14.99), 'nicht im Loch');
    }
    near(len * 0.5, 300, 6); // Länge × Abstand = Fläche
  }
});

test('Linien: Beschneiden, Ordnen und Vereinfachen', () => {
  const cut = LW.clip([[0, 0, 10, 0]], (x) => x < 3 || x > 7, 0.1);
  assert.equal(cut.length, 2);
  near(LW.polyLength(cut[0]), 3, 0.11); near(LW.polyLength(cut[1]), 3, 0.11);
  const travel = (l) => l.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - l[i][l[i].length - 2], p[1] - l[i][l[i].length - 1]), 0);
  const lines = Array.from({ length: 60 }, (_, i) => { const y = (i * 37) % 60; return [0, y, 10, y]; });
  const sorted = LW.order(lines.map((p) => p.slice()));
  assert.equal(sorted.length, 60);
  assert.ok(travel(sorted) < travel(lines) / 5, 'Leerwege deutlich kürzer');
  assert.deepEqual(LW.simplify([0, 0, 1, 0.001, 2, 0, 3, 0, 3, 5], 0.01), [0, 0, 3, 0, 3, 5]);
});

test('Linien: Schrift für alle Zeichen der Testvorlagen', () => {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜß0123456789.,-×') assert.ok(LW.text(c, 0, 0, 10).length, `Zeichen ${c}`);
  assert.ok(LW.textWidth('ABC', 10) > LW.textWidth('AB', 10));
});
