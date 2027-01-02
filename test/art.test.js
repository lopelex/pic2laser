'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Art = require('../src/renderer/art.js');
const LW = require('../src/renderer/linework.js');

const W = 240, H = 160;
/** Testbild: links dunkel, rechts hell, in der Mitte ein schwarzer Kreis. */
const gray = new Uint8ClampedArray(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) gray[y * W + x] = Math.hypot(x - 120, y - 80) < 35 ? 0 : 40 + (x / W) * 215;
const SHAPES = [
  { polys: [[0.1, 0.1, 0.6, 0.1, 0.6, 0.6, 0.1, 0.6, 0.1, 0.1]], fill: '#112233', stroke: null, cover: true },
  { polys: [[0.3, 0.3, 0.5, 0.3, 0.5, 0.5, 0.3, 0.5, 0.3, 0.3]], fill: null, stroke: null, cover: true }, // weiß, verdeckt
  { polys: [[0.1, 0.8, 0.9, 0.8]], fill: null, stroke: '#aa0000', cover: false },
];
const render = (s, more = {}) => Art.render({ gray, w: W, h: H, mmPerPx: 0.25, s: { artStyle: 'hatch', artStrokeMm: 0.15, ...s }, svg: SHAPES, ...more });
const plain = new Map(); // Stil → Zeichnung mit Vorgaben (mehrfach gebraucht)
const drawn = (id) => { if (!plain.has(id)) plain.set(id, render({ artStyle: id })); return plain.get(id); };
const polysOf = (r) => r.layers.flatMap((l) => LW.flatten(l.d));

for (const st of Art.STYLES) {
  test(`Zeichnung: ${st.name} zeichnet, bleibt im Bild und ist wiederholbar`, () => {
    const a = drawn(st.id), b = render({ artStyle: st.id });
    assert.ok(a.layers[0].count > 0, 'Linien vorhanden');
    assert.deepEqual(a, b, 'gleiche Einstellungen, gleiche Zeichnung');
    assert.ok(!/NaN|Infinity/.test(a.layers.map((l) => l.d).join()));
    for (const p of polysOf(a)) for (let i = 0; i < p.length; i += 2) {
      assert.ok(p[i] >= -0.01 && p[i] <= W + 0.01 && p[i + 1] >= -0.01 && p[i + 1] <= H + 0.01, `außerhalb: ${p[i]}, ${p[i + 1]}`);
    }
  });
}

test('Zeichnung: dunkle Stellen bekommen mehr Linie als helle', () => {
  const skip = new Set(['svg', 'maze', 'edges', 'edgelines']); // folgen der Form bzw. füllen gleichmäßig
  for (const st of Art.STYLES) {
    if (skip.has(st.id)) continue;
    let left = 0, right = 0;
    for (const p of polysOf(drawn(st.id))) {
      for (const q of LW.clip([p], (x) => x < 60, 0.5)) left += LW.polyLength(q);
      for (const q of LW.clip([p], (x) => x > W - 60, 0.5)) right += LW.polyLength(q);
    }
    assert.ok(left > right, `${st.id}: links ${left | 0}, rechts ${right | 0}`);
  }
});

test('Zeichnung: freigestellte und radierte Stellen bleiben leer', () => {
  const blocked = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) blocked[y * W + x] = 1;
  for (const id of ['wander', 'hatch', 'spiral', 'dots', 'mesh', 'oneline', 'stones']) {
    for (const p of polysOf(render({ artStyle: id }, { blocked }))) for (let i = 0; i < p.length; i += 2) assert.ok(p[i] >= W / 2 - 1, `${id}: ${p[i]}`);
  }
});

test('Zeichnung: weißes Bild ergibt keine Linien, aber keinen Fehler', () => {
  const white = new Uint8ClampedArray(W * H).fill(255);
  for (const st of Art.STYLES) if (!st.svgOnly) assert.doesNotThrow(() => render({ artStyle: st.id }, { gray: white }), st.id);
  assert.equal(render({ artStyle: 'dots' }, { gray: white }).layers[0].count, 0);
});

test('Zeichnung: Ebenen nach Helligkeit enthalten zusammen die ganze Zeichnung', () => {
  const len = (r) => polysOf(r).reduce((n, p) => n + LW.polyLength(p), 0);
  const one = render({ artStyle: 'rows' }), four = render({ artStyle: 'rows', artLayers: 4 });
  assert.equal(four.layers.length, 4);
  assert.ok(Math.abs(len(one) - len(four)) < len(one) * 0.02, `${len(one)} / ${len(four)}`);
  assert.equal(new Set(four.layers.map((l) => l.color)).size, 4);
  assert.ok(four.layers.every((l) => l.color !== '#ff0000'), 'Rot gehört der Umrisslinie');
  assert.match(four.layers[0].label, /^Ton 1\/4/);
});

test('Zeichnung: Stile übereinander, nach Helligkeit und nach Farbkarte', () => {
  const stack = render({ artCombine: 'stack', artExtra: ['dots', ''] });
  assert.equal(stack.layers.length, 2);
  const tones = render({ artCombine: 'tones', artExtra: ['dots', 'rings'] });
  assert.equal(tones.layers.length, 3);
  // Karte: linke Hälfte rot (mehr Fläche), rechts blau
  const rgba = new Uint8ClampedArray(60 * 40 * 4);
  for (let i = 0; i < 60 * 40; i++) rgba.set(i % 60 < 35 ? [255, 0, 0, 255] : [0, 0, 255, 255], 4 * i);
  const map = Art.encodeMap(rgba, 60, 40);
  assert.deepEqual(map.colors, ['#ff0000', '#0000ff']);
  const r = render({ artCombine: 'map', artMap: map, artExtra: ['rows'] });
  assert.equal(r.layers.length, 2);
  const edge = (35 / 60) * W;
  for (const p of LW.flatten(r.layers[0].d)) for (let i = 0; i < p.length; i += 2) assert.ok(p[i] <= edge + 2);
  for (const p of LW.flatten(r.layers[1].d)) for (let i = 0; i < p.length; i += 2) assert.ok(p[i] >= edge - 2);
  assert.match(render({ artCombine: 'map', artMap: null, artExtra: ['rows'] }).note, /Farbkarte/);
});

test('Zeichnung: SVG-Formen je Farbe eine Ebene, Verdecktes fehlt', () => {
  const r = render({ artStyle: 'svg' });
  assert.equal(r.layers.length, 2);
  // im weißen Quadrat (x 72…120, y 48…80) liegt keine Schraffur
  for (const p of LW.flatten(r.layers[0].d)) for (const q of LW.clip([p], (x, y) => x > 75 && x < 117 && y > 51 && y < 77, 0.5)) assert.fail(`Linie im verdeckten Teil: ${q}`);
  assert.deepEqual(LW.flatten(r.layers[1].d), [[24, 128, 216, 128]]);
});

test('Zeichnung: SVG-Füllregel – überlappende Teilpfade sind mit nonzero gefüllt', () => {
  const polys = [[0.1, 0.1, 0.6, 0.1, 0.6, 0.6, 0.1, 0.6], [0.3, 0.3, 0.9, 0.3, 0.9, 0.9, 0.3, 0.9]];
  const inOverlap = (nonzero) => {
    const r = render({ artStyle: 'svg', artParams: { svg: { outline: false } } }, { svg: [{ polys, fill: '#000000', stroke: null, cover: true, nonzero }] });
    return LW.clip(LW.flatten(r.layers[0].d), (x, y) => x > 0.35 * W && x < 0.55 * W && y > 0.35 * H && y < 0.55 * H, 0.5).length;
  };
  assert.ok(inOverlap(true) > 5);
  assert.equal(inOverlap(false), 0);
});

test('Zeichnung: einzelne Punkte sind lang genug für den Motor', () => {
  const r = render({ artStyle: 'dots', artParams: { dots: { dot: 'spot' } } }), mm = LW.flatten(r.layers[0].d).map((q) => LW.polyLength(q) * 0.25).sort((a, b) => a - b);
  assert.ok(mm.length > 100);
  assert.ok(Math.abs(mm[mm.length >> 1] - 0.1) < 0.01, `${mm[mm.length >> 1]} mm`);
});

test('Zeichnung: unbekannte oder kaputte Einstellungen fallen auf die Vorgaben zurück', () => {
  const p = Art.paramsOf('hatch', { hatch: { gap: 'x', unbekannt: 5 } }), d = Art.paramsOf('hatch', null);
  assert.deepEqual(p, d);
  for (const st of Art.STYLES) for (const q of st.params) {
    if (q.type === 'num') assert.ok(q.def >= q.min && q.def <= q.max, `${st.id}.${q.key}`);
    if (q.if) assert.ok(st.params.some((x) => x.key === q.if[0]), `${st.id}.${q.key}: Bedingung`);
  }
});

/* ---- Sticken ---- */

const Embroidery = require('../src/renderer/embroidery.js');
const MM = 0.25;
/** Stickmuster einer Zeichnung, wie es stitch-worker.js plant. */
const stitch = (r, over = {}) => Embroidery.plan(r.layers.map((l) => {
  const auto = Embroidery.autoParams(null, 'woven', null, 'line', 2.5);
  return { rings: Embroidery.scaleRings(Embroidery.pathToRings(l.d, 0.3 / MM, true), MM), hex: l.thread, kind: 'line', name: l.label, p: { ...auto.params, ...over } };
}), { trimMm: 3 });
const jumps = (pat) => pat.ops.filter((o) => o.c === Embroidery.CMD.JUMP).length;

test('Zeichnung: Grundwerte für Garn sind gröber, gültig und getrennt gespeichert', () => {
  const polyLen = (r) => polysOf(r).reduce((s, p) => s + LW.polyLength(p), 0);
  for (const st of Art.STYLES) {
    for (const q of st.params) {
      const def = Art.defOf(st.id, q, 'emb');
      if (q.type === 'num') assert.ok(def >= q.min && def <= q.max, `${st.id}.${q.key}`);
      assert.equal(Art.defOf(st.id, q, 'laser'), q.def);
    }
    assert.deepEqual(Object.keys(Art.paramsOf(st.id, null, 'emb')), st.params.map((q) => q.key));
  }
  for (const id of ['rows', 'spiral', 'oneline', 'hatch']) assert.ok(polyLen(render({ artStyle: id, artUse: 'emb' })) < 0.7 * polyLen(drawn(id)), id);
  const all = { rows: { gap: 0.5 }, 'rows:garn': { gap: 2 } };
  assert.equal(Art.paramsOf('rows', all).gap, 0.5);
  assert.equal(Art.paramsOf('rows', all, 'emb').gap, 2);
  // höchstens etwa eine Welle je mm, sonst sticht die Maschine nur noch Zickzack
  for (const id of ['rows', 'loops', 'zigzag', 'spiral', 'loopspiral', 'zigzagspiral']) assert.ok(Art.paramsOf(id, null, 'emb').density <= 1 && Art.paramsOf(id, null, 'emb').gap >= 1.4, id);
});

test('Zeichnung: je Ebene eine Garnfarbe', () => {
  const threads = (s, more) => render({ artUse: 'emb', ...s }, more).layers.map((l) => l.thread);
  assert.deepEqual(threads({ artStyle: 'rows' }), ['#000000']);
  assert.deepEqual(threads({ artStyle: 'rows', artLayers: 3 }), ['#000000', '#585858', '#b0b0b0']);
  assert.deepEqual(threads({ artStyle: 'hatch', artCombine: 'stack', artExtra: ['rows', ''] }), ['#000000', '#585858']);
  assert.deepEqual(threads({ artStyle: 'svg' }).sort(), ['#112233', '#aa0000'], 'Farben der SVG-Datei');
});

test('Zeichnung sticken: durchgehende Linien ohne Absetzen, Stiche in sinnvoller Länge', () => {
  for (const id of ['rows', 'loops', 'zigzag', 'oneline', 'loopline']) {
    const pat = stitch(render({ artStyle: id, artUse: 'emb', artStrokeMm: 0.4 }));
    assert.ok(pat.stats.stitches > 50, `${id}: ${pat.stats.stitches} Stiche`);
    assert.equal(jumps(pat), 1, `${id}: nur der Anfang`);
    for (let i = 1; i < pat.ops.length; i++) {
      const a = pat.ops[i - 1], b = pat.ops[i];
      if (b.c === Embroidery.CMD.STITCH) assert.ok(Math.hypot(b.x - a.x, b.y - a.y) <= 27, `${id}: Stich ${i}`);
    }
  }
});

test('Zeichnung sticken: „Lücken übersticken“ spart Sprünge, mehrere Ebenen sind mehrere Garne', () => {
  const r = render({ artStyle: 'hatch', artUse: 'emb', artStrokeMm: 0.4 });
  assert.ok(jumps(stitch(r)) < 0.7 * jumps(stitch(r, { join: 0 })), `${jumps(stitch(r))} / ${jumps(stitch(r, { join: 0 }))}`);
  assert.equal(stitch(render({ artStyle: 'rows', artLayers: 3, artUse: 'emb' })).threads.length, 3);
  // Wellen (klassisch) setzen weiter ab wie bisher
  assert.equal(Embroidery.autoParams(null, 'woven', null, 'line').params.join, 0);
});

test('Zeichnung: „Eine Linie“ ist ein Zug ohne lange Querstriche', () => {
  const w = 300, h = 300, g = new Uint8ClampedArray(w * h).fill(150);
  for (const [cx, cy, r] of [[50, 60, 40], [240, 50, 35], [60, 240, 45], [250, 230, 30], [150, 150, 20]]) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - cx, y - cy) < r) g[y * w + x] = 20;
  for (const artSeed of [3, 4]) { // hier blieben Striche von 65 und 82 mm quer durchs Bild stehen
    const polys = polysOf(Art.render({ gray: g, w, h, mmPerPx: 1 / 3, s: { artStyle: 'oneline', artStrokeMm: 0.15, artSeed, artStretch: false } }));
    assert.equal(polys.length, 1);
    const q = polys[0];
    let longest = 0;
    for (let i = 2; i < q.length; i += 2) longest = Math.max(longest, Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]) / 3);
    assert.ok(longest < 10, `längster Strich ${longest.toFixed(1)} mm`);
  }
});

/* ---- Punktverteilung, Farbkarte, SVG-Lage ---- */

test('Zeichnung: weit auseinanderliegende Punkte fehlen nirgends', () => {
  const n = 600, mm = 1 / 6; // 100 × 100 mm
  for (const dark of [0.2, 0.5]) {
    const g = new Uint8ClampedArray(n * n).fill(Math.round(255 * (1 - dark)));
    for (const id of ['shapes', 'tiles', 'dots']) {
      const s = { artStyle: id, artUse: 'emb', artStrokeMm: 0.4, artStretch: false }, p = Art.paramsOf(id, null, 'emb');
      const gap = Math.min(p.gapLight, p.gapDark / (1 - g[0] / 255) ** (p.contrast / 2 + 0.25)), want = 100 * 25 / (0.866 * gap * gap);
      const quarter = [0, 0, 0, 0];
      for (const q of polysOf(Art.render({ gray: g, w: n, h: n, mmPerPx: mm, s }))) quarter[Math.min(3, Math.floor((q[1] * 4) / n))]++;
      for (const c of quarter) assert.ok(c > 0.7 * want && c < 1.4 * want, `${id} bei ${dark}: ${quarter} statt je ${want.toFixed(0)}`);
    }
  }
});

test('Farbkarte: auch ein Bild aus lauter verschiedenen Farben ergibt eine Karte', () => {
  const w = 120, h = 120, px = new Uint8ClampedArray(4 * w * h);
  for (let i = 0, v = 1; i < px.length; i++) { v = (v * 1103515245 + 12345) % 2147483648; px[i] = i % 4 === 3 ? 255 : v >> 16; }
  const map = Art.encodeMap(px, w, h);
  assert.ok(map.colors.length >= 1 && map.colors.every((c) => /^#[0-9a-f]{6}$/.test(c)));
  assert.equal(Art.decodeMap(map, w, h).length, w * h);
});

test('SVG-Zeichnung liegt allein und kombiniert an derselben Stelle', () => {
  const box = (s) => {
    const v = LW.flatten(render({ artStyle: 'svg', artParams: { svg: { hatch: false, colors: false } }, ...s }).layers[0].d).flat();
    const x = v.filter((_, i) => !(i & 1)), y = v.filter((_, i) => i & 1);
    return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
  };
  const one = box({}), stack = box({ artCombine: 'stack', artExtra: ['hatch', ''] });
  one.forEach((v, i) => assert.ok(Math.abs(v - stack[i]) < 0.02, `${one} / ${stack}`));
  assert.ok(Math.abs(one[0] - 0.1 * W) < 0.02, `links bei ${one[0]}`);
});

/* ---- KI-Karten: Umrisse und Form ---- */

/** Künstliche Tiefenkarte, f(x, y) mit x, y von 0 bis 1 → 0…1. */
const depthOf = (f, w = 120, h = 80) => ({ w, h, data: Uint8Array.from({ length: w * h }, (_, i) => Math.round(255 * f((i % w) / w, ((i / w) | 0) / h))) });
/** stehende Säule über die ganze Bildbreite */
const COLUMN = depthOf((x) => Math.sqrt(Math.max(0, 1 - (2 * x - 1) ** 2)));
/** Anteil der Linienlänge, der eher waagerecht läuft (ohne den Scheitel der Säule, dort ist sie eben) */
const level = (r) => {
  let flat = 0, all = 0;
  for (const p of polysOf(r)) for (let i = 2; i < p.length; i += 2) {
    if (Math.abs(p[i] - W / 2) < 25) continue;
    const dx = Math.abs(p[i] - p[i - 2]), dy = Math.abs(p[i + 1] - p[i - 1]), d = Math.hypot(dx, dy);
    all += d; if (dx > dy) flat += d;
  }
  return flat / all;
};
const GREY = new Uint8ClampedArray(W * H).fill(150);

test('Zeichnung: Striche folgen der Form – um eine Säule herum oder an ihr entlang', () => {
  const draw = (artStyle, artForm, params) => level(render({ artStyle, artForm, artStretch: false, artParams: { [artStyle]: params } }, { gray: GREY, depth: COLUMN }));
  for (const [id, params, limit] of [['hatch', { layers: 1 }, 0.9], ['edgelines', {}, 0.9], ['dashes', {}, 0.9], ['regions', {}, 0.85], ['wander', { max: 2 }, 0.65]]) {
    const across = draw(id, 'across', params), along = draw(id, 'along', params);
    assert.ok(across > limit, `${id} herum: ${across.toFixed(2)}`);
    assert.ok(along < 1 - limit, `${id} entlang: ${along.toFixed(2)}`);
  }
});

test('Zeichnung: Form wirkt bei allen Stilen mit Strichrichtung, bei den übrigen nicht', () => {
  for (const st of Art.STYLES) {
    const a = drawn(st.id), b = render({ artStyle: st.id, artForm: 'across' }, { depth: COLUMN });
    assert.ok(b.layers[0].count > 0 && !/NaN|Infinity/.test(b.layers[0].d), st.id);
    if (Art.followsForm(st.id)) assert.notEqual(a.layers[0].d, b.layers[0].d, st.id);
    else assert.deepEqual(a, b, st.id);
  }
  // ohne Tiefenkarte (Download abgelehnt) bleibt alles beim Alten
  assert.deepEqual(render({ artStyle: 'hatch', artForm: 'across' }), drawn('hatch'));
});

test('Zeichnung: ebene Fläche – die Schraffur behält ihren eingestellten Winkel', () => {
  const r = render({ artStyle: 'hatch', artForm: 'across', artStretch: false, artParams: { hatch: { layers: 1, angle: 30 } } }, { gray: GREY, depth: depthOf(() => 0.5) });
  for (const p of polysOf(r)) {
    const a = (Math.atan2(p[p.length - 1] - p[1], p[p.length - 2] - p[0]) * 180) / Math.PI;
    assert.ok(Math.abs((((a % 180) + 180) % 180) - 30) < 3, `${a}`);
  }
});

/** Strichzeichnung in eigener Auflösung: Ring (r = 50, 6 px breit), ein kurzer Strich und eine volle Scheibe (r = 30). */
const LINES = { w: 480, h: 320, data: new Uint8Array(480 * 320).fill(255) };
for (let y = 0; y < 320; y++) for (let x = 0; x < 480; x++) {
  const ring = Math.abs(Math.hypot(x - 120, y - 160) - 50) < 3, tick = x > 230 && x < 242 && Math.abs(y - 40) < 3, disc = Math.hypot(x - 360, y - 160) < 30;
  if (ring || tick || disc) LINES.data[y * 480 + x] = 20;
}
const outline = (s, more) => render({ artLines: 'contour', artLinesUse: 'layer', artLinesAmount: 0.5, artLinesMinMm: 2, ...s }, { lines: LINES, ...more }).layers.find((l) => l.label === 'KI-Umrisse');

test('Zeichnung: KI-Umrisse – Striche als Mittellinie, Flächen als Rand, kurze entfallen', () => {
  const l = outline({}), polys = LW.flatten(l.d);
  assert.equal(polys.length, 2);
  const [ring, disc] = polys.sort((a, b) => a[0] - b[0]);
  // im Ergebnis (240 × 160) ist alles halb so groß
  for (let i = 0; i < ring.length; i += 2) assert.ok(Math.abs(Math.hypot(ring[i] - 60, ring[i + 1] - 80) - 25) < 1, `Ring: ${ring[i]}, ${ring[i + 1]}`);
  for (let i = 0; i < disc.length; i += 2) assert.ok(Math.abs(Math.hypot(disc[i] - 180, disc[i + 1] - 80) - 15) < 1.2, `Scheibe: ${disc[i]}, ${disc[i + 1]}`);
  assert.ok(Math.abs(LW.polyLength(ring) - 2 * Math.PI * 25) < 8, 'Ring geschlossen');
  assert.equal(LW.flatten(outline({ artLinesMinMm: 0.5 }).d).length, 3, 'kurzer Strich mit kleiner Mindestlänge');
});

test('Zeichnung: KI-Umrisse sind eine eigene Ebene, der Stil bleibt gleich', () => {
  const r = render({ artLines: 'contour', artLinesUse: 'layer' }, { lines: LINES });
  assert.equal(r.layers.length, 2);
  assert.equal(r.layers[0].d, drawn('hatch').layers[0].d);
  assert.notEqual(r.layers[1].color, r.layers[0].color);
  assert.equal(r.layers[1].thread, '#000000');
  // freigestellt: links bleibt leer, der Ring liegt dort
  const blocked = Uint8Array.from({ length: W * H }, (_, i) => (i % W < W / 2 ? 1 : 0));
  for (const p of LW.flatten(outline({}, { blocked }).d)) for (let i = 0; i < p.length; i += 2) assert.ok(p[i] >= W / 2 - 1);
});

test('Zeichnung: KI-Umrisse im Stil – Striche sammeln sich auf den Linien', () => {
  const white = new Uint8ClampedArray(W * H).fill(255);
  const r = render({ artStyle: 'dots', artLines: 'contour', artLinesUse: 'tone', artStretch: false }, { gray: white, lines: LINES });
  assert.equal(r.layers.length, 1);
  const polys = polysOf(r);
  assert.ok(polys.length > 50);
  for (const p of polys) {
    const ring = Math.abs(Math.hypot(p[0] - 60, p[1] - 80) - 25) < 4, disc = Math.hypot(p[0] - 180, p[1] - 80) < 18, tick = Math.hypot(p[0] - 118, p[1] - 20) < 7;
    assert.ok(ring || disc || tick, `${p[0]}, ${p[1]}`);
  }
});

/** Anteil der Strichlänge je Richtung: eher waagerecht */
const flatShare = (r) => {
  let flat = 0, all = 0;
  for (const p of polysOf(r)) for (let i = 2; i < p.length; i += 2) { const dx = Math.abs(p[i] - p[i - 2]), dy = Math.abs(p[i + 1] - p[i - 1]), d = Math.hypot(dx, dy); all += d; if (dx > dy) flat += d; }
  return flat / all;
};

test('Zeichnung: ebene Fläche – freie Striche bekommen keine Richtung aufgezwungen', () => {
  for (const id of ['wander', 'flow', 'sweep']) for (const artForm of ['across', 'along']) {
    const f = flatShare(render({ artStyle: id, artForm, artStretch: false }, { gray: GREY, depth: depthOf(() => 0.5) }));
    assert.ok(f > 0.3 && f < 0.7, `${id} ${artForm}: ${f.toFixed(2)} waagerecht`);
  }
});

test('Zeichnung: ebene Fläche – kurze Striche, Strichraster und Kacheln behalten ihre eigene Richtung', () => {
  for (const [id, params, want] of [['dashes', { turn: 'none', angle: 60 }, [60]], ['dashgrid', { turn: 'none', dashAngle: 60 }, [60]], ['regions', { turn: 'alt' }, [45, 135]]]) {
    const r = render({ artStyle: id, artForm: 'across', artStretch: false, artParams: { [id]: params } }, { gray: GREY, depth: depthOf(() => 0.5) }), seen = new Set();
    for (const p of polysOf(r)) {
      if (LW.polyLength(p) < 2) continue;
      const a = (((Math.atan2(p[3] - p[1], p[2] - p[0]) * 180) / Math.PI) + 180) % 180, hit = want.find((v) => Math.abs(a - v) < 4);
      assert.ok(hit, `${id}: ${a.toFixed(0)}°`);
      seen.add(hit);
    }
    assert.equal(seen.size, want.length, id);
  }
});

test('Zeichnung: KI-Umrisse „im Stil“ werden bei der SVG-Zeichnung zur eigenen Ebene', () => {
  const s = { artLines: 'contour', artLinesUse: 'tone' };
  assert.ok(render({ ...s, artStyle: 'svg' }, { lines: LINES }).layers.some((l) => l.label === 'KI-Umrisse' && l.count));
  assert.ok(!render({ ...s, artStyle: 'svg', artCombine: 'stack', artExtra: ['hatch', ''] }, { lines: LINES }).layers.some((l) => l.label === 'KI-Umrisse'));
});

test('Zeichnung: gezeichnete Stile – ungenutzte Plätze zählen nicht', () => {
  const s = { artStyle: 'dots', artExtra: ['mesh', 'cells', 'spiral', 'hatch', ''] };
  assert.deepEqual(Art.usedStyles({ ...s, artCombine: 'one' }), ['dots']);
  assert.deepEqual(Art.usedStyles({ ...s, artCombine: 'stack' }), ['dots', 'mesh', 'cells']);
  assert.deepEqual(Art.usedStyles({ ...s, artCombine: 'map', artMap: null }), ['dots', 'mesh', 'cells']);
  assert.deepEqual(Art.usedStyles({ ...s, artCombine: 'map', artMap: { w: 1, h: 1, rle: [1, 0], colors: ['#ff0000', '#00ff00'] } }), ['dots', 'mesh']);
  assert.equal(Art.usedStyles({ ...s, artCombine: 'map', artMap: { w: 1, h: 1, rle: [1, 0], colors: Array(6).fill('#ff0000') } }).length, 5);
});
