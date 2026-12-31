'use strict';

/**
 * Vektorisierung: Die Neufassung in trace-worker.js muss dieselben Pfade liefern wie das npm-Paket potrace
 * (nur Entwicklungsabhängigkeit); „Formen begradigen“ wird mit gespeicherten Pfaden verglichen.
 * Aufruf: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { Potrace } = require('potrace');
const Bitmap = require('potrace/lib/types/Bitmap');
const { trace } = require('../src/main/trace-worker.js');
const { FILE, SHAPE_CASES, blobs, logoBits, shapeResult } = require('./image-helpers');

/**
 * Pfad aus dem unveränderten Paket. Das Bild bekommt rechts eine weiße Spalte: Dort liest das Paket sonst
 * das erste Pixel der nächsten Zeile (in trace-worker.js behoben, siehe BUGS.md).
 */
function reference({ bits, w, h }, params) {
  const p = new Potrace({ threshold: 128, blackOnWhite: true, turnPolicy: Potrace.TURNPOLICY_MINORITY, ...params });
  const bitmap = new Bitmap(w + 1, h);
  bitmap.data.fill(255);
  for (let i = 0; i < w * h; i++) if (bits[i]) bitmap.data[((i / w) | 0) * (w + 1) + (i % w)] = 0;
  p._luminanceData = bitmap;
  p._imageLoaded = true;
  return / d="([^"]*)"/.exec(p.getPathTag('#000'))[1];
}

const PARAMS = [
  { turdSize: 0, alphaMax: 1, optCurve: true, optTolerance: 0.2 },
  { turdSize: 5, alphaMax: 1.3334, optCurve: true, optTolerance: 1 },
  { turdSize: 2, alphaMax: 0, optCurve: true, optTolerance: 0.2 },
  { turdSize: 2, alphaMax: 0.8, optCurve: false, optTolerance: 0.2 },
];

const IMAGES = {
  Logo: [logoBits()],
  Flecken: Array.from({ length: 12 }, (_, i) => blobs(60 + i * 9, 50 + i * 7, i + 1)),
  'Flecken mit Rauschen': Array.from({ length: 8 }, (_, i) => blobs(70, 60 + i, i + 40, 60 * (i + 1))),
  'Kleinste Bilder': [[1, 1], [2, 3], [7, 1], [1, 9]].map(([w, h]) => ({ bits: new Uint8Array(w * h).fill(1), w, h })),
  'Leeres Bild': [{ bits: new Uint8Array(100), w: 10, h: 10 }],
};

for (const [name, images] of Object.entries(IMAGES)) {
  test(`Vektorisierung wie im Paket potrace: ${name}`, () => {
    for (const img of images) for (const p of PARAMS) assert.equal(trace(img, p), reference(img, p), `${img.w} × ${img.h}, ${JSON.stringify(p)}`);
  });
}

const expected = JSON.parse(fs.readFileSync(FILE, 'utf8')).formen;
for (const name of Object.keys(SHAPE_CASES)) {
  test(`Formen begradigen: ${name}`, () => assert.equal(shapeResult(trace, name), expected[name]));
}
