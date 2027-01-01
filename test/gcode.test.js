'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Gcode = require('../src/renderer/gcode.js');
const TestSheet = require('../src/renderer/testsheet.js');
const LW = require('../src/renderer/linework.js');

// encoders.js ist ein klassisches Skript (Browser): hier nur für parseSvg/svgDocument laden
const Encoders = new Function(`${fs.readFileSync(path.join(__dirname, '../src/renderer/encoders.js'), 'utf8')}; return Encoders;`)();
globalThis.Encoders = Encoders;

/** Kleiner GRBL-Leser: liefert alle Bewegungen mit Leistung und prüft dabei die Syntax. */
function run(text) {
  const moves = [];
  let x = 0, y = 0, s = 0, f = 0, on = null, g = 0, first = true;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/;.*$/, '').trim();
    if (!line) continue;
    assert.match(line, /^([GMXYSF]-?\d+(\.\d{1,3})?)( [GMXYSF]-?\d+(\.\d{1,3})?)*$/, `Syntax: ${line}`);
    const w = Object.fromEntries(line.split(' ').map((t) => [t[0], Number(t.slice(1))]));
    if ('M' in w) { if (w.M === 3 || w.M === 4) on = w.M; if (w.M === 5 || w.M === 2) on = null; }
    if ('S' in w) s = w.S;
    if ('F' in w) f = w.F;
    if ('G' in w && w.G < 2) g = w.G;
    if ('X' in w || 'Y' in w) {
      const nx = w.X ?? x, ny = w.Y ?? y;
      if (g === 1) assert.ok(f > 0, 'G1 ohne Tempo');
      if (g === 0) assert.equal(s, 0, 'Leerweg mit Leistung');
      if (first) assert.equal(g, 0, 'erste Bewegung ist ein Leerweg');
      first = false;
      moves.push({ x0: x, y0: y, x1: nx, y1: ny, s: on && g === 1 ? s : 0, g, f });
      x = nx; y = ny;
    }
  }
  assert.equal(on, null, 'Laser am Ende aus');
  return moves;
}
const burned = (m) => m.filter((q) => q.s > 0);
const len = (m) => m.reduce((n, q) => n + Math.hypot(q.x1 - q.x0, q.y1 - q.y0), 0);
const OPT = { mode: 'M4', smax: 1000, travel: 6000, overscan: 0, interval: 0.5, fill: 'fill', bidi: true, origin: 'bl' };
const layer = (more) => ({ key: 'a', label: 'A', power: 50, speed: 1000, passes: 1, ...more });

test('G-Code: Linien mit Leistung, Tempo und y nach oben', () => {
  const r = Gcode.build({ w: 20, h: 10, layers: [layer({ lines: [[1, 1, 5, 1, 5, 5]] })] }, OPT), m = burned(run(r.text));
  assert.deepEqual(m.map((q) => [q.x0, q.y0, q.x1, q.y1, q.s, q.f]), [[1, 9, 5, 9, 500, 1000], [5, 9, 5, 5, 500, 1000]]);
  assert.match(r.text, /^G21$/m); assert.match(r.text, /^G90$/m); assert.match(r.text, /^M4 S0$/m);
  assert.ok(Math.abs(r.stats.burnMm - 8) < 1e-6);
});

test('G-Code: Nullpunkt Mitte und oben links, M3', () => {
  const job = { w: 20, h: 10, layers: [layer({ lines: [[0, 0, 20, 10]] })] };
  assert.deepEqual(burned(run(Gcode.build(job, { ...OPT, origin: 'center' }).text)).map((q) => [q.x0, q.y0, q.x1, q.y1]), [[-10, 5, 10, -5]]);
  const tl = Gcode.build(job, { ...OPT, origin: 'tl', mode: 'M3' }).text;
  assert.deepEqual(burned(run(tl)).map((q) => [q.x0, q.y0, q.x1, q.y1]), [[0, 0, 20, -10]]);
  assert.match(tl, /^M3 S0$/m);
});

test('G-Code: Flächen zeilenweise mit Loch, Überlauf ohne Leistung', () => {
  const fills = [[[5, 2, 15, 2, 15, 8, 5, 8], [8, 4, 12, 4, 12, 6, 8, 6]]];
  for (const bidi of [true, false]) for (const overscan of [0, 2]) {
    const m = run(Gcode.build({ w: 20, h: 10, layers: [layer({ fills })] }, { ...OPT, bidi, overscan }).text), b = burned(m);
    assert.ok(Math.abs(len(b) * 0.5 - 52) < 1.5, `Fläche ${len(b) * 0.5}`); // 60 − 8 mm²
    for (const q of b) {
      assert.equal(q.y0, q.y1);
      assert.ok(Math.min(q.x0, q.x1) >= 5 - 1e-6 && Math.max(q.x0, q.x1) <= 15 + 1e-6);
      const inHole = q.y0 > 4.01 && q.y0 < 5.99 && Math.max(q.x0, q.x1) > 8.01 && Math.min(q.x0, q.x1) < 11.99;
      assert.ok(!inHole, 'Loch bleibt frei');
    }
    const dirs = new Set(b.map((q) => Math.sign(q.x1 - q.x0)));
    assert.equal(dirs.size, bidi ? 2 : 1);
    if (overscan) assert.ok(m.some((q) => Math.min(q.x0, q.x1) <= 3 + 1e-6 && q.s === 0));
  }
});

test('G-Code: Rasterbild pixelgenau, Leistung nach Dunkelheit', () => {
  const dark = new Uint8Array([0, 255, 255, 0, 128, 0, 0, 255]);
  const job = { w: 10, h: 10, layers: [layer({ power: 100, images: [{ x: 2, y: 3, px: 0.5, py: 0.5, w: 4, h: 2, dark }] })] };
  const b = burned(run(Gcode.build(job, { ...OPT, bidi: false, overscan: 1 }).text));
  assert.deepEqual(b.map((q) => [q.x0, q.x1, q.y0, q.s]), [[2.5, 3.5, 6.75, 1000], [2, 2.5, 6.25, 500], [3.5, 4, 6.25, 1000]]);
});

test('G-Code: Durchgänge, ausgelassene Ebenen, leeres Ergebnis', () => {
  const lines = [[1, 1, 2, 1]];
  const r = Gcode.build({ w: 5, h: 5, layers: [layer({ lines, passes: 3 }), layer({ key: 'b', lines, passes: 0 })] }, OPT);
  assert.equal(burned(run(r.text)).length, 3);
  const empty = Gcode.build({ w: 5, h: 5, layers: [] }, OPT);
  assert.equal(run(empty.text).length, 0);
  assert.equal(empty.stats.bounds, null);
});

test('G-Code: aus dem Ergebnis-SVG mit Ebenen, Fläche und Umrisslinie', async () => {
  const svg = Encoders.svgDocument({
    w: 100, h: 50, widthMm: 50, fillPath: 'M10 10H20V20H10Z',
    layers: [
      { id: 'zeichnung-1', label: 'Ton 1/2 dunkel', color: '#000000', items: [{ kind: 'stroke', d: 'M0 0L100 0', width: 1 }] },
      { id: 'zeichnung-2', label: 'Ton 2/2 hell', color: '#0000ff', items: [{ kind: 'stroke', d: 'M0 50L100 50', width: 1 }] },
    ],
    outline: { d: 'M0 0H120V70H0Z', pad: 10 },
  });
  assert.deepEqual(Gcode.layersOf(svg).map((l) => [l.key, l.label, l.color]), [
    ['inhalt', 'Fläche', '#000000'], ['zeichnung-1', 'Ton 1/2 dunkel', '#000000'], ['zeichnung-2', 'Ton 2/2 hell', '#0000ff'], ['umriss', 'Umrisslinie', '#ff0000'],
  ]);
  const s = { gcMode: 'M4', gcSmax: 1000, gcPower: 40, gcSpeed: 2000, gcPasses: 1, gcTravel: 6000, gcFill: 'fill', gcInterval: 0.1, gcBidi: true, gcOverscan: 0, gcOrigin: 'bl', gcCutPower: 100, gcCutSpeed: 300, gcCutPasses: 2, gcLayers: { Fläche: { power: 70 } } };
  const m = burned(run((await Gcode.fromSvg({ svg, mmPerPx: 0.5, s, name: 'Test' })).text));
  const at = (p) => m.filter((q) => q.s === p);
  // Seite 60 × 35 mm (5 mm Rand); Ton 1 oben, Ton 2 unten
  assert.deepEqual(at(400).map((q) => [q.y0, Math.min(q.x0, q.x1), Math.max(q.x0, q.x1)]), [[30, 5, 55]]);
  assert.deepEqual(at(200).map((q) => [q.y0, Math.min(q.x0, q.x1), Math.max(q.x0, q.x1)]), [[5, 5, 55]]);
  assert.ok(Math.abs(len(at(700)) * 0.1 - 25) < 0.6, 'Fläche 5 × 5 mm');
  const cut = at(1000);
  assert.ok(Math.abs(len(cut) - 2 * 190) < 1e-6, 'Umriss zweimal');
  assert.equal(m[m.length - 1].s, 1000, 'Schneiden zuletzt');
  assert.ok(cut.every((q) => q.f === 300));
});

test('G-Code: eigene Werte hängen am Namen der Ebene, nicht an ihrer Nummer', () => {
  const doc = (labels) => Encoders.svgDocument({ w: 10, h: 10, widthMm: 10, layers: labels.map((label, i) => ({ id: `zeichnung-${i + 1}`, label, color: '#000000', items: [{ kind: 'stroke', d: 'M0 0L9 0', width: 1 }] })) });
  const s = { gcPower: 30, gcSpeed: 1000, gcPasses: 1, gcLayers: { 'Ton 1/4 dunkel': { passes: 0 } } };
  const passes = (labels) => Gcode.layersOf(doc(labels)).map((l) => Gcode.layerSettings(l, s).passes);
  assert.deepEqual(passes(['Ton 1/4 dunkel', 'Ton 2/4']), [0, 1]);
  assert.deepEqual(passes(['Schraffur in Lagen']), [1], 'eine Ebene: alter Wert gilt nicht mehr');
  assert.deepEqual(Gcode.layersOf(doc(['Spirale', 'Spirale'])).map((l) => l.slot), ['Spirale', 'Spirale (2)']);
});

test('G-Code: Farbflächen – Weiß bleibt aus, Graustufen nach ihrem Anteil', () => {
  const s = { gcPower: 50, gcSpeed: 1000, gcPasses: 1, gcLayers: {} };
  const of = (label, color, key = 'farbe-1') => { const v = Gcode.layerSettings({ key, label, slot: label, color }, s); return [v.power, v.passes]; };
  assert.deepEqual(of('1 Weiß (#ffffff)', '#ffffff'), [50, 0]);
  assert.deepEqual(of('1 Rosa (#fae8e4)', '#fae8e4'), [50, 0]);
  assert.deepEqual(of('1 Gelb (#ffd400)', '#ffd400'), [50, 1]);
  assert.deepEqual(of('2 Grau 60 % (#666666)', '#666666'), [30, 1]);
  assert.deepEqual(of('Logo: 1 Weiß (#ffffff)', '#ffffff', 'ebene-historie-1'), [50, 0], 'vereinigtes Ergebnis');
  assert.deepEqual(of('Kreise', '#ffffff', 'zeichnung-1'), [50, 1], 'nur Farbflächen');
  s.gcLayers = { '1 Weiß (#ffffff)': { passes: 2 } };
  assert.deepEqual(of('1 Weiß (#ffffff)', '#ffffff'), [50, 2], 'von Hand einschaltbar');
});

test('Testvorlagen: Maße stimmen, alles liegt im Blatt', () => {
  const a = TestSheet.alignment({ w: 100, h: 60, title: 'Ausrichtung Test', text: 4.5, mark: 9, border: true });
  const s = TestSheet.spacing({ from: 0.05, to: 0.2, count: 7, cols: 4, size: 10, gapX: 3, gapY: 4, title: 'Linienabstand', label: 2 });
  assert.deepEqual([a.w, a.h], [100, 60]);
  assert.equal(s.steps.length, 7); assert.equal(s.w, 49);
  for (const r of [a, s]) for (const p of r.polys) for (let i = 0; i < p.length; i += 2) {
    assert.ok(p[i] >= -0.01 && p[i] <= r.w + 0.01 && p[i + 1] >= -0.01 && p[i + 1] <= r.h + 0.01, `${p[i]}, ${p[i + 1]} außerhalb ${r.w} × ${r.h}`);
  }
  const first = s.polys.filter((p) => p.length === 4 && Math.abs(LW.polyLength(p) - 10) < 1e-9 && Math.max(p[0], p[2]) <= 10.001);
  assert.ok(Math.abs(first[1][1] - first[0][1] - 0.05) < 1e-9, 'Abstand im ersten Feld');
});

test('Testvorlagen: Schrift bleibt auch auf flachen Werkstücken auf dem Blatt', () => {
  for (const h of [4, 10, 15, 20, 25, 40, 60]) for (const mark of [0, 9, 30]) for (const title of ['Ausrichtung', 'Test, groß']) {
    const a = TestSheet.alignment({ w: 100, h, title, text: 4.5, mark, border: true });
    for (const p of a.polys) for (let i = 0; i < p.length; i += 2) {
      assert.ok(p[i] >= -1e-9 && p[i] <= 100 + 1e-9 && p[i + 1] >= -1e-9 && p[i + 1] <= h + 1e-9, `${h} mm, Marke ${mark}: ${p[i]}, ${p[i + 1]}`);
    }
  }
});

test('Presets und Historie lassen die Maschinenwerte in Ruhe', () => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const app = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8').replace(/\r\n/g, '\n');
  const part = (from, to) => { const i = app.indexOf(from), j = app.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return app.slice(i, j + to.length); };
  const { keepGcode, DEFAULTS } = vm.runInNewContext(`${part('const DEFAULTS = Object.freeze({', '\n});')}
    ${part('const GC_MACHINE_KEYS = ', ';\n')} ${part('function keepGcode(', '\n}')} ({ keepGcode, DEFAULTS })`);
  const cur = { ...DEFAULTS, gcSmax: 255, gcMode: 'M3', gcOrigin: 'center', gcTravel: 3000, gcPower: 12 };
  const full = keepGcode({ ...DEFAULTS, gcPower: 45 }, cur); // Eintrag mit allen Standardwerten
  assert.deepEqual([full.gcSmax, full.gcMode, full.gcOrigin, full.gcTravel, full.gcPower], [255, 'M3', 'center', 3000, 45]);
  const old = keepGcode({ mode: 'vector' }, cur); // aus einer Version ohne G-Code
  assert.deepEqual([old.gcSmax, old.gcPower], [255, 12]);
});
