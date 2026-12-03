'use strict';

// Bereiche aufhellen (Pinsel) und Schatten im Gesicht aufhellen (src/renderer/light.js)
const test = require('node:test');
const assert = require('node:assert');
const Light = require('../src/renderer/light.js');

/** Einfarbiges RGBA-Bild. */
function solid(w, h, [r, g, b]) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; }
  return d;
}
const px = (d, w, x, y) => d[(y * w + x) * 4];
const fill = (d, w, x0, y0, x1, y1, [r, g, b]) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * w + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
};

test('Pinsel: hellt nur unter dem Strich auf, Schwarz und Weiß bleiben', () => {
  const w = 200, h = 100;
  const d = solid(w, h, [100, 100, 100]);
  fill(d, w, 90, 40, 95, 60, [0, 0, 0]);
  fill(d, w, 105, 40, 110, 60, [255, 255, 255]);
  const strokes = [{ m: 1, r: 0.1, p: [[0.4, 0.5], [0.6, 0.5]] }];
  assert.ok(Light.apply(d, w, h, { strokes, strength: 0.6 }));
  assert.ok(px(d, w, 100, 50) > 150, `Mitte aufgehellt (${px(d, w, 100, 50)})`);
  assert.strictEqual(px(d, w, 5, 50), 100, 'weit weg unverändert');
  assert.strictEqual(px(d, w, 92, 50), 0, 'Schwarz bleibt schwarz');
  assert.strictEqual(px(d, w, 107, 50), 255, 'Weiß bleibt weiß');
  // weicher Rand: zwischen Mitte und außen liegt ein Übergang
  const edge = px(d, w, 100, 50 + 15); // Radius 20 px, voller Kern bis 9 px
  assert.ok(edge > 100 && edge < px(d, w, 100, 50), `weicher Rand (${edge})`);
});

test('Pinsel: Abdunkeln, Stärke 0 und überlappende Striche', () => {
  const w = 100, h = 100;
  const dark = solid(w, h, [150, 150, 150]);
  Light.apply(dark, w, h, { strokes: [{ m: -1, r: 0.1, p: [[0.5, 0.5]] }], strength: 1 });
  assert.ok(px(dark, w, 50, 50) < 90, `abgedunkelt (${px(dark, w, 50, 50)})`);

  const none = solid(w, h, [150, 150, 150]);
  assert.strictEqual(Light.apply(none, w, h, { strokes: [{ m: 1, r: 0.1, p: [[0.5, 0.5]] }], strength: 0 }), false);
  assert.strictEqual(px(none, w, 50, 50), 150);

  // zweimal über dieselbe Stelle gemalt wirkt wie einmal (kein Aufsummieren)
  const once = solid(w, h, [100, 100, 100]);
  const twice = solid(w, h, [100, 100, 100]);
  const st = { m: 1, r: 0.1, p: [[0.5, 0.5]] };
  Light.apply(once, w, h, { strokes: [st], strength: 0.6 });
  Light.apply(twice, w, h, { strokes: [st, st], strength: 0.6 });
  assert.deepStrictEqual(twice, once);
});

test('Schatten im Gesicht: Schatten wird hell, Nasenloch und Haare bleiben dunkel', () => {
  const w = 300, h = 300;
  const skin = [200, 150, 120];
  const d = solid(w, h, [40, 40, 40]);
  // Gesicht (Hautfarbe) mit Rahmen 75..225 × 60..240
  fill(d, w, 70, 55, 230, 250, skin);
  // Haare oben (dunkelbraun) im Gesichtsrahmen
  fill(d, w, 70, 55, 230, 80, [45, 30, 20]);
  // Schlagschatten unter der Nase: gleiche Farbe, halbe Helligkeit
  fill(d, w, 115, 170, 185, 195, skin.map((v) => v * 0.5));
  // Nasenloch: klein und fast schwarz
  fill(d, w, 140, 172, 146, 178, [25, 15, 12]);
  const faces = [{ x1: 75 / w, y1: 60 / h, x2: 225 / w, y2: 240 / h }];
  const before = { shadow: px(d, w, 125, 185), nostril: px(d, w, 143, 175), hair: px(d, w, 150, 66), cheek: px(d, w, 100, 140) };
  assert.ok(Light.liftFaceShadows(d, w, h, faces, 1));
  const after = { shadow: px(d, w, 125, 185), nostril: px(d, w, 143, 175), hair: px(d, w, 150, 66), cheek: px(d, w, 100, 140) };
  assert.ok(after.shadow > before.shadow * 1.5, `Schatten aufgehellt (${before.shadow} → ${after.shadow})`);
  assert.ok(after.nostril < 80, `Nasenloch bleibt dunkel (${before.nostril} → ${after.nostril})`);
  assert.ok(after.hair < 80, `Haare bleiben dunkel (${before.hair} → ${after.hair})`);
  assert.ok(Math.abs(after.cheek - before.cheek) <= 3, `beleuchtete Haut unverändert (${before.cheek} → ${after.cheek})`);
  // Farbton bleibt: Verhältnis Rot zu Grün wie vorher
  const i = (185 * w + 125) * 4;
  assert.ok(Math.abs(d[i] / d[i + 1] - skin[0] / skin[1]) < 0.06, 'Farbton erhalten');
});

test('Schatten im Gesicht: ohne Gesicht oder Stärke 0 keine Änderung', () => {
  const d = solid(50, 50, [90, 60, 50]);
  const copy = Uint8ClampedArray.from(d);
  assert.strictEqual(Light.liftFaceShadows(d, 50, 50, [], 1), false);
  assert.strictEqual(Light.liftFaceShadows(d, 50, 50, [{ x1: 0.2, y1: 0.2, x2: 0.8, y2: 0.8 }], 0), false);
  assert.deepStrictEqual(d, copy);
});

test('Pinsel: weicher Rand – hart bleibt bis zum Radius voll, weich läuft früher aus', () => {
  const w = 200, h = 200;
  const st = [{ m: 1, r: 0.1, p: [[0.5, 0.5]] }]; // Radius 20 px
  const hard = solid(w, h, [100, 100, 100]);
  const soft = solid(w, h, [100, 100, 100]);
  Light.apply(hard, w, h, { strokes: st, strength: 0.6, feather: 0 });
  Light.apply(soft, w, h, { strokes: st, strength: 0.6, feather: 1 });
  const full = px(hard, w, 100, 100);
  assert.strictEqual(px(hard, w, 100 + 17, 100), full, 'hart: kurz vor dem Rand noch volle Wirkung');
  assert.ok(px(soft, w, 100 + 17, 100) < full - 20, `weich: am Rand schon deutlich schwächer (${px(soft, w, 117, 100)})`);
  assert.strictEqual(px(hard, w, 100 + 25, 100), 100, 'außerhalb des Radius unverändert');
  assert.strictEqual(px(soft, w, 100, 100), full, 'Mitte bei beiden gleich');
});

test('Pinsel: Aufhellen und Abdunkeln mit getrennter Stärke und weichem Rand', () => {
  const w = 200, h = 100;
  const strokes = [{ m: 1, r: 0.1, p: [[0.25, 0.5]] }, { m: -1, r: 0.1, p: [[0.75, 0.5]] }];
  // Abdunkeln aus: nur der Aufhellen-Strich wirkt
  const onlyLight = solid(w, h, [120, 120, 120]);
  Light.apply(onlyLight, w, h, { strokes, strength: { light: 0.6, dark: 0 } });
  assert.ok(px(onlyLight, w, 50, 50) > 150, 'aufgehellt');
  assert.strictEqual(px(onlyLight, w, 150, 50), 120, 'Abdunkeln mit Stärke 0 wirkt nicht');
  // unterschiedliche Stärke je Art
  const both = solid(w, h, [120, 120, 120]);
  Light.apply(both, w, h, { strokes, strength: { light: 0.2, dark: 1 } });
  assert.ok(120 - px(both, w, 150, 50) > px(both, w, 50, 50) - 120, 'Abdunkeln stärker als Aufhellen');
  // weicher Rand je Art: Aufhellen hart, Abdunkeln weich – 17 px neben der Mitte (Radius 20 px)
  const fe = solid(w, h, [120, 120, 120]);
  Light.apply(fe, w, h, { strokes, strength: { light: 1, dark: 1 }, feather: { light: 0, dark: 1 } });
  assert.strictEqual(px(fe, w, 50 + 17, 50), px(fe, w, 50, 50), 'Aufhellen: harter Rand');
  assert.ok(px(fe, w, 150 + 17, 50) > px(fe, w, 150, 50) + 20, 'Abdunkeln: weicher Rand');
});
