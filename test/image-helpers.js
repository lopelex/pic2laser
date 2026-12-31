'use strict';

/**
 * Prüfbilder und Referenzwerte für Farbtrennung und „Formen begradigen“ (test/fixtures/bild-referenz.json).
 * Die Bilder entstehen nur aus Ganzzahl-Rechnung, damit sie auf jedem System gleich sind.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'fixtures', 'bild-referenz.json');

/** Wiederholbarer Zufall: liefert ganze Zahlen von 0 bis n - 1. */
function random(seed) {
  let s = seed >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
}

const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 < r * r;

/** RGBA-Bild aus einer Farbfunktion, mit 4 × 4 Abtastpunkten je Pixel (Koordinaten in Viertelpixeln). */
function paint(w, h, colorAt) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      for (let k = 0; k < 16; k++) colorAt(x * 4 + (k & 3), y * 4 + (k >> 2)).forEach((v, c) => { sum[c] += v; });
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) rgba[i + c] = (sum[c] + 8) >> 4;
      rgba[i + 3] = 255;
    }
  }
  return { rgba, w, h };
}

/** Farbiges Logo mit weichen Kanten: Ring, Kreis, Balken und feine Striche auf Weiß. */
const logo = () => paint(200, 150, (x, y) => {
  if (inCircle(x, y, 240, 260, 130) && !inCircle(x, y, 240, 260, 80)) return [200, 30, 40];
  if (inCircle(x, y, 540, 220, 110)) return [20, 70, 160];
  if (y > 440 && y < 520 && x > 80 && x < 720) return [250, 200, 20];
  if (y > 540 && y < 570 && x > 80 && x < 720 && x % 48 < 14) return [20, 20, 20];
  return [255, 255, 255];
});

/** Fotoähnlich: Verläufe, weiche Flecken und Rauschen. */
function photo() {
  const w = 180, h = 140, rnd = random(7);
  const img = paint(w, h, (x, y) => {
    const d = Math.min(200, ((x - 380) ** 2 + (y - 260) ** 2) >> 9);
    return [230 - d, 90 + (y >> 3) + (d >> 2), 40 + (x >> 2)];
  });
  for (let i = 0; i < w * h * 4; i++) if ((i & 3) !== 3) img.rgba[i] += rnd(25) - 12;
  return img;
}

/** Schwarz-Weiß-Bild (1 = schwarz) aus verstreuten Scheiben, Löchern, Rechtecken und einzelnen Pixeln. */
function blobs(w, h, seed, specks = 0) {
  const rnd = random(seed), bits = new Uint8Array(w * h);
  for (let k = 0; k < 14; k++) {
    const cx = rnd(w), cy = rnd(h), r = 2 + rnd(Math.max(3, Math.min(w, h) >> 2)), box = rnd(4) === 0, v = k % 3 === 2 ? 0 : 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (box ? Math.abs(x - cx) < r && Math.abs(y - cy) < (r >> 1) + 1 : inCircle(x, y, cx, cy, r)) bits[y * w + x] = v;
      }
    }
  }
  for (let k = 0; k < specks; k++) bits[rnd(w * h)] ^= 1;
  return { bits, w, h };
}

/** Bits des Logos (dunkler als Mittelgrau) – klare Grundformen für „Formen begradigen“. */
function logoBits() {
  const { rgba, w, h } = logo();
  return { bits: Uint8Array.from({ length: w * h }, (_, i) => (rgba[i * 4 + 1] < 128 ? 1 : 0)), w, h };
}

const COLOR_CASES = {
  'Logo, Farbzahl automatisch': [logo, { count: 0, palette: 'image', smoothPasses: 2, minAreaPx: 12, skipBg: true }, 1.5],
  'Logo, Garnfarben, 5 Farben': [logo, { count: 5, palette: 'brother', smoothPasses: 1, minAreaPx: 6, skipBg: true }, 3],
  'Logo, Schriftfarbe und geschützte Pixel': [logo, { count: 4, palette: 'image', smoothPasses: 3, minAreaPx: 40, skipBg: false, text: true }, 0],
  'Foto, Farbzahl automatisch': [photo, { count: 0, palette: 'image', smoothPasses: 2, minAreaPx: 20, skipBg: false }, 2],
  'Foto, Graustufen': [photo, { count: 6, palette: 'gray', smoothPasses: 2, minAreaPx: 8, skipBg: false }, 1],
  'Foto, 12 Farben, Ausschnitt': [photo, { count: 12, palette: 'image', smoothPasses: 0, minAreaPx: 0, skipBg: false, cut: true }, 5.7],
};

const SHAPE_CASES = {
  'Logo, einrasten': [logoBits, { turdSize: 2, alphaMax: 1, optTolerance: 0.2, shapes: true, shapeTol: 1.5, shapeSnap: true }],
  'Logo, frei': [logoBits, { turdSize: 2, alphaMax: 1, optTolerance: 0.2, shapes: true, shapeTol: 0.8, shapeSnap: false }],
  'Flecken, linke Hälfte ausgenommen': [() => blobs(160, 120, 5), { turdSize: 4, alphaMax: 1, optTolerance: 0.4, shapes: true, shapeTol: 2, shapeSnap: true, shapeSkip: [[0, 0, 80, 120]] }],
};

const sha = (data) => crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);

/** Ergebnis der Farbtrennung samt Ebenenmasken (Bilddaten als Prüfsumme). */
function colorResult(Colors, dilate, name) {
  const [image, { text, cut, ...opts }, overlapPx] = COLOR_CASES[name];
  const { rgba, w, h } = image();
  const opaque = new Uint8Array(w * h).fill(1);
  if (cut) for (let i = 0; i < w * h; i++) opaque[i] = i % w > 30 ? 1 : 0;
  if (text) {
    opts.keep = Uint8Array.from({ length: w * h }, (_, i) => (i >= w * 134 && i < w * 144 ? 1 : 0));
    opts.textColors = [{ rgb: [20, 20, 20], weight: 5 }];
  }
  const { labels, layers } = Colors.separate(rgba, opaque, w, h, opts);
  const masks = Colors.layerMasks(labels, w, h, layers, overlapPx, dilate);
  return {
    labels: sha(labels),
    layers: layers.map((l) => ({ label: l.label, hex: l.hex, name: l.name, from: l.from, area: l.area, off: !!l.off })),
    masks: masks.map((m) => sha(m.bits)),
  };
}

const shapeResult = (trace, name) => trace(SHAPE_CASES[name][0](), SHAPE_CASES[name][1]);

/** Alle Referenzwerte mit den übergebenen Fassungen berechnen. */
function results(Colors, dilate, trace) {
  return {
    farben: Object.fromEntries(Object.keys(COLOR_CASES).map((k) => [k, colorResult(Colors, dilate, k)])),
    formen: Object.fromEntries(Object.keys(SHAPE_CASES).map((k) => [k, shapeResult(trace, k)])),
  };
}

/** Processing.dilate aus dem Browser-Skript processing.js. */
function loadDilate(file = path.join(__dirname, '..', 'src', 'renderer', 'processing.js')) {
  return new Function(`${fs.readFileSync(file, 'utf8')};return Processing.dilate;`)();
}

module.exports = { FILE, COLOR_CASES, SHAPE_CASES, blobs, logoBits, colorResult, shapeResult, results, loadDilate };
