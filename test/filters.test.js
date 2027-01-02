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
  for (const [t, p] of [['blur', { radius: 15 }], ['unsharp', { radius: 15, amount: 2 }], ['median', { radius: 6 }], ['edges', { strength: 3 }],
    ['ink', { width: 4, shade: 40 }], ['auto', { clip: 1, mid: true }], ['clahe', { amount: 3 }], ['flat', { radius: 40 }], ['smooth', { radius: 20, tol: 10 }]]) {
    const a = run(scene(big), big, big / 8, [t, p]), b = run(scene(small), small, small / 8, [t, p]);
    let sum = 0, n = 0;
    for (let y = 20; y < small / 8 - 20; y += 9) for (let x = 20; x < small - 20; x += 9) { sum += Math.abs(px(a, big, 2 * x, 2 * y)[0] - px(b, small, x, y)[0]); n++; }
    assert.ok(sum / n < 6, `${t}: Abweichung ${(sum / n).toFixed(1)}`);
  }
});

test('Auto-Tonwerte: streckt flaue Bilder, lässt einfarbige in Ruhe, entfernt den Farbstich', () => {
  const w = 101, dull = image(w, 10, (x) => 100 + Math.round(x / 2)); // 100…150
  const out = run(dull, w, 10, ['auto', { clip: 0 }]);
  assert.equal(px(out, w, 0, 0)[0], 0);
  assert.equal(px(out, w, 100, 0)[0], 255);
  const plain = image(20, 20, (x, y) => 120 + ((x + y) % 3));
  assert.deepEqual(run(plain, 20, 20, ['auto']), plain);
  // dunkles Bild: „Mitteltöne ausgleichen“ bringt den mittleren Wert in die Mitte
  const dark = image(w, 1, (x) => 255 * (x / 100) ** 2), mid = run(dark, w, 1, ['auto', { clip: 0, mid: true }]);
  assert.ok(Math.abs(px(mid, w, 50, 0)[0] - 128) < 6);
  const yellow = image(w, 1, (x) => [x * 2, x * 1.8, x]), [r, g, b] = px(run(yellow, w, 1, ['auto', { clip: 0, cast: true }]), w, 100, 0);
  assert.deepEqual([r, g, b], [255, 255, 255]);
  // schmaler Farbkanal: wird mitgestreckt, sonst entstünde ein neuer Farbstich
  const faded = image(w, 1, (x) => [225 + x * 0.15, 215 + x * 0.1, 190 + x * 0.15]), cast = run(faded, w, 1, ['auto', { clip: 0, cast: true }]);
  assert.deepEqual(px(cast, w, 0, 0), [0, 0, 0, 255]);
  assert.deepEqual(px(cast, w, 100, 0), [255, 255, 255, 255]);
  const keep = px(run(yellow, w, 1, ['auto', { clip: 0 }]), w, 50, 0);
  assert.ok(keep[0] > keep[2] + 50, 'ohne den Haken bleibt die Farbe');
});

test('Lokaler Kontrast: verstärkt schwache Zeichnung im Dunkeln und im Hellen, Schwarz und Weiß bleiben', () => {
  const w = 400, d = image(w, 200, (x, y) => (x < 200 ? 40 : 200) + (x % 13)); // feine Rampe, 12 Stufen
  const out = run(d, w, 200, ['clahe', { amount: 4, tiles: 4 }]);
  const range = (x) => px(out, w, x + 12, 100)[0] - px(out, w, x, 100)[0];
  assert.ok(range(39) > 24 && range(338) > 24, `${range(39)} / ${range(338)}`);
  const same = run(d, w, 200, ['clahe', { amount: 1 }]);
  assert.ok(same.every((v, i) => Math.abs(v - d[i]) <= 1), 'Stärke 1 ändert nichts');
  const bw = image(w, 200, (x) => (x % 40 < 20 ? 0 : 255));
  assert.deepEqual(run(bw, w, 200, ['clahe']), bw);
});

test('Hintergrund ausgleichen: Papier wird überall weiß, auch im Schatten; die Zeichnung bleibt dunkel', () => {
  const w = 600, h = 400, line = (x) => x % 100 >= 48 && x % 100 < 53;
  const paper = (x) => (x < 300 ? 230 : 110) - x / 20; // harter Schatten ab der Mitte
  const out = run(image(w, h, (x) => paper(x) * (line(x) ? 0.25 : 1)), w, h, ['flat', { radius: 20 }]);
  for (const x of [20, 130, 420, 580]) assert.ok(px(out, w, x, 200)[0] > 240, `Papier ${x}: ${px(out, w, x, 200)[0]}`);
  for (const x of [50, 150, 450, 550]) assert.ok(px(out, w, x, 200)[0] < 80, `Linie ${x}: ${px(out, w, x, 200)[0]}`);
  // helle Zeichnung auf dunklem, wolkigem Grund
  const board = run(image(w, h, (x) => (line(x) ? 220 : 30 + x / 12)), w, h, ['flat', { radius: 20, light: false }]);
  for (const x of [20, 580]) assert.ok(px(board, w, x, 200)[0] < 15);
  assert.ok(px(board, w, 250, 200)[0] > 180);
  // jede Stufe von „Größe“ wirkt
  const wavy = image(w, 60, (x, y) => 160 + 60 * Math.sin(x / 9) * Math.cos(y / 7));
  assert.notDeepEqual(run(wavy, w, 60, ['flat', { radius: 20 }]), run(wavy, w, 60, ['flat', { radius: 21 }]));
  const grey = image(50, 50, () => 90);
  assert.ok(run(grey, 50, 50, ['flat', { amount: 0 }]).every((v, i) => v === grey[i]), 'Stärke 0 ändert nichts');
  assert.ok(run(image(50, 50, () => 0), 50, 50, ['flat']).every((v, i) => v === (i % 4 === 3 ? 255 : 0)), 'Schwarz bleibt Schwarz');
});

test('Flächen glätten: Unruhe verschwindet, Kante und dünne Linie bleiben scharf', () => {
  const w = 400, h = 100, d = image(w, h, (x, y) => (x === 100 ? 20 : x < 200 ? 200 : 60) + ((x * 7919 + y * 104729) % 9) - 4);
  const out = run(d, w, h, ['smooth', { radius: 40, tol: 12 }]);
  const row = [10, 20, 30, 40, 50, 60].map((x) => px(out, w, x, 50)[0]);
  assert.ok(Math.max(...row) - Math.min(...row) <= 3, row.join());
  assert.ok(px(out, w, 199, 50)[0] - px(out, w, 200, 50)[0] > 120, 'Kante');
  assert.ok(px(out, w, 100, 50)[0] < 70, 'Linie');
});

test('Farbe ersetzen: trifft die Farbe samt Schattierungen, lässt andere in Ruhe', () => {
  const d = image(6, 1, (x) => [[200, 40, 40], [150, 30, 30], [20, 20, 20], [250, 250, 250], [40, 60, 200], [128, 128, 128]][x]);
  const out = run(d, 6, 1, ['swap', { from: '#c82828', to: '#ffffff', tol: 25 }]);
  assert.deepEqual(px(out, 6, 0, 0), [255, 255, 255, 255]);
  assert.deepEqual(px(out, 6, 1, 0), [255, 255, 255, 255]);
  for (const x of [2, 3, 4, 5]) assert.deepEqual(px(out, 6, x, 0), px(d, 6, x, 0), `Farbe ${x}`);
  // Grau: nur ähnlich helle Töne, nicht alles Unbunte
  const grey = run(d, 6, 1, ['swap', { from: '#808080', to: '#000000', tol: 20 }]);
  assert.deepEqual([2, 3, 5].map((x) => px(grey, 6, x, 0)[0]), [20, 250, 0]);
  // weicher Übergang: dazwischen gibt es Zwischenwerte, ohne ihn nicht
  const ramp = image(256, 1, (x) => x), steps = (soft) => new Set(run(ramp, 256, 1, ['swap', { from: '#000000', to: '#ffffff', tol: 30, soft }]).filter((v, i) => i % 4 === 0 && i / 4 > 60 && i / 4 < 120)).size;
  assert.ok(steps(100) > 20);
  assert.deepEqual(Filters.clean([{ t: 'swap', p: { from: 'rot', to: '#ABCDEF' } }])[0].p, { ...Filters.defaults('swap'), to: '#abcdef' });
});

test('Tusche: Linie an der Kante, Schatten gefüllt, Flächen weiß', () => {
  const w = 300, d = image(w, 40, (x) => (x < 100 ? 20 : x < 200 ? 140 : 230));
  const row = (p) => { const o = run(d, w, 40, ['ink', p]); return (x) => px(o, w, x, 20)[0]; };
  const both = row({ width: 5, lines: 50, shade: 30 });
  assert.deepEqual([50, 150, 250].map(both), [0, 255, 255]);
  assert.ok(Math.min(...[195, 196, 197, 198, 199].map(both)) < 40, 'Linie auf der dunklen Seite');
  const only = row({ width: 5, lines: 50, shade: 0 });
  assert.equal(only(50), 255, 'ohne Schatten bleibt die dunkle Fläche leer');
  const none = row({ width: 5, lines: 0, shade: 30 });
  assert.equal(none(198), 255, 'ohne Linien nur Schatten');
});

test('Auswertende Filter messen nur im Motiv – mit Maske wie mit durchsichtigem Hintergrund', () => {
  const w = 400, h = 300, inside = (x, y) => (x - 200) ** 2 + (y - 150) ** 2 < 100 ** 2;
  const motif = (x, y) => 90 + ((x * 3 + y * 5) % 60);
  const bg = (fill) => image(w, h, (x, y) => (inside(x, y) ? motif(x, y) : fill(x, y)));
  const mask = Uint8Array.from({ length: w * h }, (_, q) => (inside(q % w, Math.floor(q / w)) ? 255 : 0));
  const cut = image(w, h, (x, y) => { const v = motif(x, y); return inside(x, y) ? [v, v, v, 255] : [0, 0, 0, 0]; });
  for (const f of Filters.FILTERS.filter((x) => x.area)) {
    const list = [{ t: f.id }];
    assert.ok(Filters.usesMask(list));
    const a = Filters.apply(bg(() => 0), w, h, list, mask), b = Filters.apply(bg((x) => (x % 50) * 5), w, h, list, mask), c = Filters.apply(cut.slice(), w, h, list);
    for (let y = 0; y < h; y += 7) for (let x = 0; x < w; x += 7) {
      if (!inside(x, y)) continue;
      const [v] = px(a, w, x, y);
      assert.ok(Math.abs(v - px(b, w, x, y)[0]) <= 1 && Math.abs(v - px(c, w, x, y)[0]) <= 1, `${f.name} bei ${x}/${y}`);
    }
  }
  // weicher Maskenrand: die Vorschau mischt ihn mit Weiß, das darf den Weißpunkt nicht verschieben
  const soft = Uint8Array.from({ length: w * h }, (_, q) => Math.max(0, Math.min(255, (110 - Math.hypot(q % w - 200, Math.floor(q / w) - 150)) * 12)));
  const edge = image(w, h, (x, y) => { const v = motif(x, y); return [v, v, v, soft[y * w + x]]; });
  for (const t of ['auto', 'clahe', 'ink']) {
    const a = Filters.apply(image(w, h, motif), w, h, [{ t }], soft), b = Filters.apply(edge.slice(), w, h, [{ t }]);
    for (let y = 70; y < 230; y += 7) for (let x = 120; x < 280; x += 7) if (soft[y * w + x] === 255) assert.ok(Math.abs(px(a, w, x, y)[0] - px(b, w, x, y)[0]) <= 2, `${t}, weicher Rand, ${x}/${y}`);
  }
  assert.ok(!Filters.usesMask([{ t: 'auto', on: false }, { t: 'blur' }]));
  // leere Maske: kein Absturz, nichts zu messen
  for (const f of Filters.FILTERS) Filters.apply(bg(() => 0), w, h, [{ t: f.id }], new Uint8Array(w * h));
});

test('Ungültige Einstellungen werden bereinigt', () => {
  assert.deepEqual(Filters.clean(null), []);
  assert.deepEqual(Filters.clean([{ t: 'gibtsnicht' }, null, 5]), []);
  const [f] = Filters.clean([{ t: 'tone', p: { brightness: 9999, contrast: 'x' } }]);
  assert.deepEqual(f, { t: 'tone', on: true, p: { brightness: 100, contrast: 15 } });
  assert.equal(Filters.sig([{ t: 'invert', on: false }]), '');
  assert.notEqual(Filters.sig([{ t: 'blur', p: { radius: 1 } }]), Filters.sig([{ t: 'blur', p: { radius: 2 } }]));
});
