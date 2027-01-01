'use strict';

/** Filter vor der Umwandlung (src/renderer/filters.js): Wirkung, Reihenfolge, Ränder, Durchsichtigkeit, Maßstab. */
const test = require('node:test');
const assert = require('node:assert');
const Filters = require('../src/renderer/filters.js');

const image = (w, h, fn) => {
  const d = new Uint8ClampedArray(4 * w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const v = fn(x, y); // Grauwert oder [r, g, b, a?]
    if (typeof v === 'number') { d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } else { d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = v[3] ?? 255; }
  }
  return d;
};
const run = (d, w, h, ...list) => Filters.apply(Uint8ClampedArray.from(d), w, h, list.map(([t, p = {}, on]) => ({ t, p, on })));
const px = (d, w, x, y) => [...d.slice(4 * (y * w + x), 4 * (y * w + x) + 4)];
// wiederholbares Testbild mit Verlauf, Kante und Rauschen
const noisy = (w, h) => image(w, h, (x, y) => [(x * 200) / w, (y * 200) / h, (x * 7919 + y * 104729) % 256]);

test('Kennlinien: bekannte Werte', () => {
  const g = image(4, 1, (x) => [0, 64, 128, 255][x]);
  const out = (t, p) => [0, 1, 2, 3].map((x) => px(run(g, 4, 1, [t, p]), 4, x, 0)[0]);
  assert.deepEqual(out('tone', { brightness: 0, contrast: 0 }), [0, 64, 128, 255]);
  assert.deepEqual(out('invert'), [255, 191, 127, 0]);
  assert.deepEqual(out('exposure', { stops: 1 }), [0, 128, 255, 255]);
  assert.deepEqual(out('gamma', { gamma: 1 }), [0, 64, 128, 255]);
  assert.deepEqual(out('levels', { black: 0, mid: 1, white: 100 }), [0, 64, 128, 255]);
  assert.deepEqual(out('posterize', { levels: 2 }), [0, 0, 255, 255]);
  assert.deepEqual(out('threshold', { level: 50 }), [0, 0, 255, 255]);
});

test('Farbton / Sättigung: neutral ändert nichts, 120° macht aus Rot Grün, -100 entfärbt', () => {
  const d = noisy(40, 30), same = run(d, 40, 30, ['hsb', { hue: 0, sat: 0, value: 0 }]);
  for (let i = 0; i < d.length; i++) assert.ok(Math.abs(d[i] - same[i]) <= 1, `Pixelwert ${i}: ${d[i]} → ${same[i]}`);
  const red = image(1, 1, () => [200, 0, 0]);
  assert.deepEqual(px(run(red, 1, 1, ['hsb', { hue: 120, sat: 0, value: 0 }]), 1, 0, 0), [0, 200, 0, 255]);
  assert.deepEqual(px(run(red, 1, 1, ['hsb', { hue: -120, sat: 0, value: 0 }]), 1, 0, 0), [0, 0, 200, 255]);
  const [r, g, b] = px(run(red, 1, 1, ['hsb', { hue: 0, sat: -100, value: 0 }]), 1, 0, 0);
  assert.ok(r === g && g === b);
});

test('Graustufen: der Farbfilter wählt den Kanal', () => {
  const d = image(1, 1, () => [200, 100, 20]);
  assert.equal(px(run(d, 1, 1, ['gray', { mix: 'red' }]), 1, 0, 0)[1], 200);
  assert.equal(px(run(d, 1, 1, ['gray', { mix: 'blue' }]), 1, 0, 0)[1], 20);
  assert.equal(px(run(d, 1, 1, ['gray']), 1, 0, 0)[0], Math.round(0.299 * 200 + 0.587 * 100 + 0.114 * 20));
});

test('Weichzeichnen: Fläche bleibt gleich, auch am Rand; genaue und schnelle Rechnung passen zusammen', () => {
  const flat = image(300, 50, () => 90);
  for (const radius of [1, 9, 20]) assert.ok(run(flat, 300, 50, ['blur', { radius }]).every((v, i) => v === flat[i]), `Radius ${radius}`);
  // Streuung der verwischten Kante = Radius (1000 px breites Bild: Radius in Pixeln)
  const w = 1000;
  for (const radius of [2.5, 3.5]) {
    // Breite der verwischten Kante zwischen 10 und 90 %
    const bar = image(w, 3, (x) => (x >= 500 ? 255 : 0)), out = run(bar, w, 3, ['blur', { radius }]);
    const at = (v) => { let x = 0; while (px(out, w, x, 1)[0] < v) x++; return x; };
    assert.ok(Math.abs((at(229) - at(26)) / 2.563 - radius) < 0.6, `Kantenbreite bei Radius ${radius}`);
  }
});

test('Median: gleich wie die einfache Rechnung mit Sortieren', () => {
  const w = 37, h = 23, d = noisy(w, h), out = run(d, w, h, ['median', { radius: 1 }]);
  const cl = (v, n) => Math.min(n - 1, Math.max(0, v));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const vals = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) vals.push(px(d, w, cl(x + i, w), cl(y + j, h))[c]);
    assert.equal(px(out, w, x, y)[c], vals.sort((a, b) => a - b)[4], `${x}/${y}/${c}`);
  }
});

test('Unscharf maskieren verstärkt die Kante, Kanten finden zeichnet nur sie', () => {
  const w = 60, d = image(w, 9, (x) => (x < 30 ? 100 : 160));
  const sharp = run(d, w, 9, ['unsharp', { radius: 20, amount: 1 }]);
  assert.ok(px(sharp, w, 29, 4)[0] < 100 && px(sharp, w, 30, 4)[0] > 160);
  const e = run(d, w, 9, ['edges', { strength: 2, dark: true }]);
  assert.equal(px(e, w, 5, 4)[0], 255);
  assert.ok(px(e, w, 30, 4)[0] < 160);
  const light = run(d, w, 9, ['edges', { strength: 2, dark: false }]);
  assert.equal(px(light, w, 5, 4)[0], 0);
});

test('Filter laufen von oben nach unten, ausgeschaltete bleiben aus', () => {
  const g = image(1, 1, () => 64);
  assert.equal(px(run(g, 1, 1, ['exposure', { stops: 1 }], ['invert']), 1, 0, 0)[0], 127);
  assert.equal(px(run(g, 1, 1, ['invert'], ['exposure', { stops: 1 }]), 1, 0, 0)[0], 255);
  assert.equal(px(run(g, 1, 1, ['invert', {}, false]), 1, 0, 0)[0], 64);
  // zusammengefasste Kennlinien: abdunkeln und wieder aufhellen verliert keine Tonwerte
  const ramp = image(256, 1, (x) => x);
  assert.deepEqual(run(ramp, 256, 1, ['exposure', { stops: -3 }], ['exposure', { stops: 3 }]), ramp);
});

test('Durchsichtige Stellen zählen als Weiß und bleiben durchsichtig', () => {
  const d = image(9, 9, (x) => (x < 4 ? [0, 0, 0, 0] : [255, 255, 255, 255]));
  const out = run(d, 9, 9, ['blur', { radius: 20 }], ['median'], ['edges']);
  for (let x = 0; x < 9; x++) {
    assert.equal(px(out, 9, x, 4)[3], x < 4 ? 0 : 255);
    assert.equal(px(out, 9, x, 4)[0], 255, 'kein dunkler Saum');
  }
});

test('Jeder Filter: Startwerte verändern das Bild, Ergebnis wiederholbar', () => {
  const w = 500, h = 40, d = noisy(w, h);
  for (const f of Filters.FILTERS) {
    const a = run(d, w, h, [f.id, Filters.defaults(f.id)]), b = run(d, w, h, [f.id, Filters.defaults(f.id)]);
    assert.deepEqual(a, b, f.name);
    assert.ok(a.some((v, i) => v !== d[i]), `${f.name} ohne Wirkung`);
    assert.ok(f.name && f.desc);
  }
});

test('Vorschau und großes Bild: gleiche Wirkung bei halber Auflösung', () => {
  const scene = (w) => image(w, w / 8, (x, y) => 128 + 90 * Math.sin((x / w) * 25) * Math.cos((y / w) * 25));
  const big = 2000, small = 1000; // Vorschau und Foto: ab 1000 Pixeln gilt der Maßstab genau
  for (const [t, p] of [['blur', { radius: 15 }], ['unsharp', { radius: 15, amount: 2 }], ['median', { radius: 6 }], ['edges', { strength: 3 }]]) {
    const a = run(scene(big), big, big / 8, [t, p]), b = run(scene(small), small, small / 8, [t, p]);
    let sum = 0, n = 0;
    for (let y = 20; y < small / 8 - 20; y += 9) for (let x = 20; x < small - 20; x += 9) { sum += Math.abs(px(a, big, 2 * x, 2 * y)[0] - px(b, small, x, y)[0]); n++; }
    assert.ok(sum / n < 6, `${t}: Abweichung ${(sum / n).toFixed(1)}`);
  }
});

test('Ungültige Einstellungen werden bereinigt', () => {
  assert.deepEqual(Filters.clean(null), []);
  assert.deepEqual(Filters.clean([{ t: 'gibtsnicht' }, null, 5]), []);
  const [f] = Filters.clean([{ t: 'tone', p: { brightness: 9999, contrast: 'x' } }]);
  assert.deepEqual(f, { t: 'tone', on: true, p: { brightness: 100, contrast: 15 } });
  assert.equal(Filters.sig([{ t: 'invert', on: false }]), '');
  assert.notEqual(Filters.sig([{ t: 'blur', p: { radius: 1 } }]), Filters.sig([{ t: 'blur', p: { radius: 2 } }]));
});
