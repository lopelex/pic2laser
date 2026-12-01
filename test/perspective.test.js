'use strict';

// Verzerrung korrigieren (src/renderer/perspective.js): Abbildung, Entzerren, Ecken erkennen
const test = require('node:test');
const assert = require('node:assert');
const P = require('../src/renderer/perspective.js');

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} statt ${b}`);

/** Synthetisches Bild: weißer Hintergrund, orange Fläche im Viereck quad (Bildpunkte). */
function quadImage(w, h, quad) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const H = P.homography(quad, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = P.applyH(H, x + 0.5, y + 0.5);
      if (p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) {
        const o = (y * w + x) * 4;
        data[o] = 253; data[o + 1] = 149; data[o + 2] = 8;
        // dunkler Streifen in der linken Hälfte: zeigt beim Entzerren, wo links ist
        if (p.x < 0.5) { data[o] = 40; data[o + 1] = 50; data[o + 2] = 120; }
      }
    }
  }
  return data;
}

const QUAD = [{ x: 60, y: 50 }, { x: 330, y: 70 }, { x: 310, y: 210 }, { x: 75, y: 190 }];

test('Homographie bildet die vier Ecken genau ab', () => {
  const map = P.mapper(P.withMids(QUAD), { shape: 'flat' });
  const unit = [[0, 0], [1, 0], [1, 1], [0, 1]];
  unit.forEach(([u, v], i) => {
    const p = map(u, v);
    close(p.x, QUAD[i].x, 1e-6, `Ecke ${i} x`);
    close(p.y, QUAD[i].y, 1e-6, `Ecke ${i} y`);
  });
});

test('Zylinder: Ecken und Mitten liegen auf den Ziehpunkten, Ränder zusammengedrückt', () => {
  const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }, { x: 50, y: 10 }, { x: 50, y: 60 }];
  const map = P.mapper(pts, { shape: 'cylinder', arc: 120 });
  assert.deepStrictEqual(map(0, 0), { x: 0, y: 0 });
  assert.deepStrictEqual(map(1, 1), { x: 100, y: 50 });
  const m = map(0.5, 0);
  close(m.x, 50, 1e-9, 'Mitte oben x');
  close(m.y, 10, 1e-9, 'Mitte oben y');
  // ein Zehntel der abgewickelten Breite liegt im Bild weniger als ein Zehntel vom Rand entfernt
  assert.ok(P.cylT(0.1, 120) < 0.1);
  close(P.cylT(0.3, 0), 0.3, 1e-12, 'ohne Bogen unverändert');
  // abgewickelt breiter als die Sehne
  assert.ok(P.outputSize(pts, { shape: 'cylinder', arc: 120 }).w > 100);
});

test('Ecken eines schräg fotografierten Schilds werden erkannt', () => {
  const w = 400, h = 260;
  const c = P.detect(quadImage(w, h, QUAD), w, h);
  assert.ok(c, 'keine Fläche erkannt');
  c.forEach((p, i) => {
    close(p.x * w, QUAD[i].x, 2, `Ecke ${i} x`);
    close(p.y * h, QUAD[i].y, 2, `Ecke ${i} y`);
  });
});

test('Ohne abgehobene Fläche wird nichts erkannt', () => {
  const w = 120, h = 80;
  assert.strictEqual(P.detect(new Uint8ClampedArray(w * h * 4).fill(255), w, h), null);
});

test('Entzerren ergibt ein gerades Rechteck (links dunkel, rechts orange)', () => {
  const w = 400, h = 260;
  const src = quadImage(w, h, QUAD);
  const pts = P.withMids(QUAD);
  const { w: ow, h: oh } = P.outputSize(pts, { shape: 'flat' });
  const out = P.warp(src, w, h, pts, { shape: 'flat' }, ow, oh);
  const at = (x, y) => Array.from(out.subarray((y * ow + x) * 4, (y * ow + x) * 4 + 3));
  // Ecken innen und beide Hälften: keine weißen Ränder, Streifen genau links
  for (const [x, y] of [[3, 3], [3, oh - 4], [Math.floor(ow * 0.25), oh >> 1]]) assert.deepStrictEqual(at(x, y), [40, 50, 120]);
  for (const [x, y] of [[ow - 4, 3], [ow - 4, oh - 4], [Math.floor(ow * 0.75), oh >> 1]]) assert.deepStrictEqual(at(x, y), [253, 149, 8]);
});

test('Zylinder: gleich breite Streifen auf einer Flasche werden wieder gleich breit', () => {
  // Etikett mit 10 abwechselnd hellen und dunklen Streifen, auf einen Zylinder (Bogen 120°) gelegt
  const w = 300, h = 200, opts = { shape: 'cylinder', arc: 120 };
  const pts = [{ x: 40, y: 50 }, { x: 260, y: 50 }, { x: 260, y: 150 }, { x: 40, y: 150 }, { x: 150, y: 65 }, { x: 150, y: 165 }];
  const map = P.mapper(pts, opts);
  const src = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let j = 0; j <= 2000; j++) {
    for (let k = 0; k <= 400; k++) {
      const u = j / 2000, v = k / 400, p = map(u, v);
      const o = (Math.floor(p.y) * w + Math.floor(p.x)) * 4;
      const dark = Math.floor(u * 10) % 2 === 1 && u < 1;
      src[o] = src[o + 1] = src[o + 2] = dark ? 0 : 200;
    }
  }
  const { w: ow, h: oh } = P.outputSize(pts, opts);
  const out = P.warp(src, w, h, pts, opts, ow, oh);
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(((i + 0.5) / 10) * ow), y = oh >> 1;
    assert.strictEqual(out[(y * ow + x) * 4], i % 2 ? 0 : 200, `Streifen ${i}`);
  }
});

test('Ohne Zuschneiden bleibt das ganze Foto erhalten, die Fläche liegt gerade darin', () => {
  const w = 400, h = 260;
  const src = quadImage(w, h, QUAD);
  const pts = P.withMids(QUAD), opts = { shape: 'flat', crop: false };
  const ext = P.extent(pts, opts, w, h);
  // das Foto reicht auf allen Seiten über die Fläche hinaus
  assert.ok(ext.u0 < 0 && ext.u1 > 1 && ext.v0 < 0 && ext.v1 > 1, JSON.stringify(ext));
  const { w: ow, h: oh } = P.outputSize(pts, opts, 40e6, ext);
  const out = P.warp(src, w, h, pts, opts, ow, oh, ext);
  // Mitte der Fläche (u = v = 0,5) in Ergebnispixeln: dort orange, links davon (u = 0,25) dunkel
  const px = (u, v) => {
    const x = Math.floor(((u - ext.u0) / (ext.u1 - ext.u0)) * ow), y = Math.floor(((v - ext.v0) / (ext.v1 - ext.v0)) * oh);
    return Array.from(out.subarray((y * ow + x) * 4, (y * ow + x) * 4 + 3));
  };
  assert.deepStrictEqual(px(0.75, 0.5), [253, 149, 8]);
  assert.deepStrictEqual(px(0.25, 0.5), [40, 50, 120]);
  // Umgebung (weiß) bleibt erhalten
  assert.deepStrictEqual(px(0.5, -0.05), [255, 255, 255]);
  // zugeschnitten = genau die Fläche
  assert.deepStrictEqual(P.extent(pts, { shape: 'flat' }, w, h), { u0: 0, u1: 1, v0: 0, v1: 1 });
});
