'use strict';

/**
 * Modus Farben, Pixel-Look: Einrasten der Farbflächen auf ein Feldraster und die daraus erzeugten
 * Pfade (zusammenhängende Felder als eine Fläche bzw. einzelne Quadrate mit Fuge).
 * Aufruf: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Colors = require('../src/renderer/colors.js');
const { E } = require('./embroidery-helpers');

const { EMPTY } = Colors;

/** Labels aus Zeichenketten: „.“ = leer, Ziffer = Farbe. */
function labelsOf(rows) {
  const h = rows.length, w = rows[0].length;
  const labels = new Uint8Array(w * h);
  rows.forEach((r, y) => [...r].forEach((c, x) => { labels[y * w + x] = c === '.' ? EMPTY : Number(c); }));
  return { labels, w, h };
}

/** Fläche eines Pfades aus M/L/H/V/Z (absolut) nach der Schuhbandformel, je Teilpfad mit Vorzeichen. */
function signedAreas(d) {
  const areas = [];
  for (const sub of d.split('M').filter(Boolean)) {
    const toks = sub.replace(/Z/g, '').match(/[LHV]|[-\d.]+/g);
    const pts = [[Number(toks[0]), Number(toks[1])]];
    let cmd = 'L';
    for (let i = 2; i < toks.length;) {
      if (/[LHV]/.test(toks[i])) { cmd = toks[i++]; continue; }
      const [x, y] = pts[pts.length - 1];
      if (cmd === 'L') { pts.push([Number(toks[i]), Number(toks[i + 1])]); i += 2; }
      else if (cmd === 'H') { pts.push([Number(toks[i++]), y]); }
      else { pts.push([x, Number(toks[i++])]); }
    }
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      a += x1 * y2 - x2 * y1;
    }
    areas.push(a / 2);
  }
  return areas;
}

test('pixelate: jedes Feld bekommt die überwiegende Farbe, leer nur bei Mehrheit', () => {
  const { labels, w, h } = labelsOf([
    '0011',
    '0111',
    '..2.',
    '.22.',
  ]);
  const px = Colors.pixelate(labels, w, h, 2);
  assert.equal(px.gw, 2);
  assert.equal(px.gh, 2);
  // links oben 0 (3×), rechts oben 1 (4×), links unten leer (3×), rechts unten Gleichstand 2/leer → 2
  assert.deepEqual([...px.grid], [0, 1, EMPTY, 2]);
});

test('pixelate: gebrochene Feldgröße und Randfelder', () => {
  const { labels, w, h } = labelsOf(['11111', '11111', '11111']);
  const px = Colors.pixelate(labels, w, h, 2.5);
  assert.equal(px.gw, 2);
  assert.equal(px.gh, 2);
  assert.ok([...px.grid].every((l) => l === 1));
  const back = Colors.unpixelate(px, w, h);
  assert.deepEqual([...back], [...labels]);
});

test('pixelPath ohne Fuge: verbundene Felder ergeben eine Fläche mit geraden Kanten', () => {
  // L-Form aus drei Feldern + ein Loch in einem Ring
  const grid = Uint8Array.from([
    1, 1, 0,
    1, 0, 0,
    0, 0, 0,
  ]);
  const px = { grid, gw: 3, gh: 3, cell: 10 };
  const d = Colors.pixelPath(px, 1, 30, 30);
  assert.equal((d.match(/M/g) || []).length, 1);
  assert.equal(Math.abs(signedAreas(d)[0]), 300);
  // nur Ecken: L-Form hat 6
  assert.equal(d.split(/[ML]/).filter(Boolean).length, 6);
});

test('pixelPath ohne Fuge: Ring mit Loch und diagonal berührende Felder', () => {
  const ring = Uint8Array.from([
    1, 1, 1,
    1, 0, 1,
    1, 1, 1,
  ]);
  const d = Colors.pixelPath({ grid: ring, gw: 3, gh: 3, cell: 1 }, 1, 3, 3);
  const a = signedAreas(d);
  assert.equal(a.length, 2);
  assert.equal(Math.abs(a.reduce((s, v) => s + v, 0)), 8); // außen 9, Loch 1 (Gegenrichtung)

  const diag = Uint8Array.from([1, 0, 0, 1]);
  const d2 = Colors.pixelPath({ grid: diag, gw: 2, gh: 2, cell: 1 }, 1, 2, 2);
  const a2 = signedAreas(d2);
  assert.equal(a2.length, 2);
  assert.deepEqual(a2.map(Math.abs), [1, 1]);
});

test('pixelPath mit Fuge: jedes Feld ein eingerücktes Quadrat, am Bildrand beschnitten', () => {
  const grid = Uint8Array.from([1, 1, 1, 1]);
  const d = Colors.pixelPath({ grid, gw: 2, gh: 2, cell: 10 }, 1, 15, 20, 2);
  const a = signedAreas(d).map(Math.abs);
  assert.equal(a.length, 4);
  assert.deepEqual(a, [64, 3 * 8, 64, 3 * 8]);
});

test('Pixel-Pfade lassen sich als Füllstich planen', () => {
  const grid = Uint8Array.from([
    1, 1, 0,
    1, 1, 1,
    0, 1, 1,
  ]);
  const d = Colors.pixelPath({ grid, gw: 3, gh: 3, cell: 5 }, 1, 15, 15); // 5 mm je Feld bei 1 px = 1 mm
  const rings = E.scaleRings(E.pathToRings(d, 0.3, false), 1);
  const pat = E.plan([{ rings, an: E.analyze(rings), hex: '#ff0000', kind: 'fill', name: 'x', p: { spacing: 0.4, len: 4, pull: 0.2, underlay: 'normal', angle: 45 } }], { trimMm: 3 });
  assert.ok(pat.ops.length > 50);
});

test('Graustufen: Farben werden nach Helligkeit getrennt, Ebenen grau mit Schwärze im Namen', () => {
  // Rot und Grün gleicher Helligkeit landen in derselben Stufe, Schwarz und Weiß getrennt
  const w = 40, h = 10, rgba = new Uint8ClampedArray(w * h * 4), opaque = new Uint8Array(w * h).fill(1);
  const cols = [[0, 0, 0], [200, 60, 60], [86, 125, 86], [255, 255, 255]];
  for (let p = 0; p < w * h; p++) rgba.set([...cols[Math.floor((p % w) / 10)], 255], p * 4);
  const { layers } = Colors.separate(rgba, opaque, w, h, { count: 3, palette: 'gray' });
  assert.equal(layers.length, 3);
  for (const l of layers) {
    assert.equal(l.rgb[0], l.rgb[1]);
    assert.equal(l.rgb[1], l.rgb[2]);
    assert.match(l.name, /^Grau \d+ %$/);
  }
  assert.ok(layers.some((l) => l.name === 'Grau 100 %'));
  assert.ok(layers.some((l) => l.name === 'Grau 0 %'));
  assert.equal(layers[0].area, 200); // die beiden mittleren Spalten zusammen
});

test('Pixel-Treppen als Satinsäulen: Stiche bleiben im Motiv (Regression BUGS.md S6)', () => {
  // kleinste Auswahl aus einem Gruppenfoto im Pixel-Look (Pixel des Arbeitsbildes, 0,1 mm je Pixel)
  const d = [
    'M860 60L880 60L880 80L860 80Z', 'M1280 540L1300 540L1300 600L1320 600L1320 620L1280 620Z',
    'M1320 540L1340 540L1340 580L1360 580L1360 540L1380 540L1380 640L1360 640L1360 620L1340 620L1340 600L1320 600Z',
    'M740 600L720 600L720 620L740 620Z', 'M720 680L700 680L700 700L720 700Z', 'M800 680L800 700L820 700L820 720L840 720L840 680Z',
    'M380 720L380 740L420 740L420 720Z',
    'M620 740L600 740L600 760L620 760L620 780L600 780L600 800L580 800L580 820L600 820L600 800L620 800L620 820L640 820L640 840L660 840L660 820L640 820L640 780L660 780L660 800L700 800L700 780L720 780L720 760L680 760L680 780L660 780L660 760L620 760Z',
    'M440 760L420 760L420 800L440 800L440 840L500 840L500 800L540 800L540 780L500 780L500 800L480 800L480 780L440 780Z',
    'M1020 760L1000 760L1000 780L1020 780L1020 800L1000 800L1000 820L1020 820L1020 920L980 920L980 960L1020 960L1020 920L1040 920L1040 840L1060 840L1060 800L1040 800L1040 780L1020 780Z',
    'M780 800L780 820L800 820L800 860L840 860L840 800Z', 'M880 800L880 820L920 820L920 800Z',
    'M280 840L280 860L240 860L240 880L260 880L260 920L280 920L280 960L300 960L300 980L340 980L340 940L360 940L360 920L340 920L340 900L280 900L280 860L320 860L320 840Z',
    'M920 840L900 840L900 860L920 860Z', 'M540 860L520 860L520 960L540 960Z', 'M580 900L560 900L560 960L580 960Z',
    'M640 900L620 900L620 940L640 940Z', 'M860 900L840 900L840 960L880 960L880 940L860 940Z',
  ].join('');
  const rings = E.scaleRings(E.pathToRings(d, 3, false), 0.1);
  const an = E.analyze(rings);
  const p = { type: 'fill', spacing: 0.22, len: 4, pull: 0.2, underlay: 'normal', thin: 0.35, border: 0, satinMax: 6, satinUnder: 'auto', satinPitch: 0.4, angle: 45 };
  const pat = E.plan([{ rings, an, hex: '#000000', kind: 'fill', name: 'x', p }], { trimMm: 3 });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of pat.ops) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  // Motiv 114 × 92 mm (Einheit der Stiche: 0,1 mm)
  assert.ok((x1 - x0) / 10 < 120, `Breite ${(x1 - x0) / 10} mm`);
  assert.ok((y1 - y0) / 10 < 100, `Höhe ${(y1 - y0) / 10} mm`);
});

test('pixelPath Überlappung: nur Kanten zu höheren Ebenen rücken nach außen', () => {
  // 0 unten (links), 1 oben (rechts); 0 reicht 2 px unter 1, 1 bleibt unverändert
  const grid = Uint8Array.from([0, 1]);
  const px = { grid, gw: 2, gh: 1, cell: 10 };
  const rank = new Int32Array(256).fill(-1);
  rank[0] = 0; rank[1] = 1;
  const overlap = { px: 2, rank };
  assert.equal(Math.abs(signedAreas(Colors.pixelPath(px, 0, 20, 10, 0, overlap))[0]), 120);
  assert.equal(Math.abs(signedAreas(Colors.pixelPath(px, 1, 20, 10, 0, overlap))[0]), 100);
  // Stufe: die rechte Kante von 0 grenzt oben an 1 (versetzt), unten an leer (bleibt)
  const g2 = Uint8Array.from([0, 1, 0, EMPTY]);
  const d = Colors.pixelPath({ grid: g2, gw: 2, gh: 2, cell: 10 }, 0, 20, 20, 0, overlap);
  assert.equal(Math.abs(signedAreas(d)[0]), 200 + 2 * 10);
  assert.equal(d.split(/[ML]/).filter(Boolean).length, 6); // Stufe: 4 Ecken + 2
});

test('pixelate mit Vorrang: Kontur gewinnt Felder auch ohne Mehrheit', () => {
  const { labels, w, h } = labelsOf(['0000', '0000', '0000', '0000']);
  const bits = new Uint8Array(w * h);
  bits[0] = 1; // ein Pixel im linken oberen Feld
  const px = Colors.pixelate(labels, w, h, 2, { bits, label: 254, minPx: 1 });
  assert.deepEqual([...px.grid], [254, 0, 0, 0]);
});

test('unpixelate nutzt dieselben Feldgrenzen wie pixelate', () => {
  // Feld 2,4 px: Grenzen bei 0, 2, 4, 7 (abgerundet)
  const w = 7;
  const grid = Uint8Array.from([0, 1, 2]);
  const back = Colors.unpixelate({ grid, gw: 3, gh: 1, cell: 2.4 }, w, 1);
  assert.deepEqual([...back], [0, 0, 1, 1, 2, 2, 2]);
});

test('pixelPath Überlappung: diagonal berührende Felder ragen nicht ineinander', () => {
  // 0 diagonal (links oben, rechts unten), dazwischen die höhere Ebene 1
  const grid = Uint8Array.from([0, 1, 1, 0]);
  const rank = new Int32Array(256).fill(-1);
  rank[0] = 0; rank[1] = 1;
  const d = Colors.pixelPath({ grid, gw: 2, gh: 2, cell: 10 }, 0, 20, 20, 0, { px: 2, rank });
  // keine Teilfläche darf in das andere Feld ragen (sonst hebt evenodd die Überschneidung auf)
  for (const sub of d.split('M').filter(Boolean)) {
    const pts = sub.replace('Z', '').split('L').map((q) => q.split(' ').map(Number));
    const left = pts.reduce((a, q) => a + q[0], 0) / pts.length < 10;
    if (left) assert.ok(!pts.some(([x, y]) => x > 10 && y > 10), sub);
    else assert.ok(!pts.some(([x, y]) => x < 10 && y < 10), sub);
  }
  assert.equal(signedAreas(d).map(Math.abs).reduce((a, b) => a + b), 2 * (100 + 2 * 10 + 2 * 10));
});
