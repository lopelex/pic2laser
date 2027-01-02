'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Gcode = require('../src/renderer/gcode.js');
const Sim = require('../src/renderer/gcode-sim.js');

const OPT = { mode: 'M4', smax: 1000, travel: 6000, overscan: 2, interval: 0.5, fill: 'both', bidi: true, origin: 'bl' };
const READ = { travel: 6000, smax: 1000 };
const layer = (more) => ({ key: 'a', label: 'A', power: 50, speed: 1000, passes: 1, ...more });
const JOB = {
  w: 40, h: 30, layers: [
    layer({ label: 'Fläche: 1 %', fills: [[[2, 2, 22, 2, 22, 12, 2, 12]]], passes: 2 }),
    layer({ label: 'Bild', speed: 1500, images: [{ x: 5, y: 15, px: 0.5, py: 0.5, w: 4, h: 2, dark: new Uint8Array([255, 0, 128, 255, 0, 0, 0, 60]) }] }),
    layer({ label: 'Leer', passes: 0, lines: [[0, 0, 1, 1]] }),
    layer({ label: 'Umrisslinie', power: 100, speed: 300, lines: [[0, 0, 40, 0, 40, 30, 0, 30, 0, 0]] }),
  ],
};
const near = (a, b, tol, text) => assert.ok(Math.abs(a - b) <= tol, `${text || ''} ${a} ≠ ${b}`);
const sum = (r) => r.e.reduce((n, v) => n + v, 0);

test('Simulation: Zeit, Länge und Fahrbereich wie beim Schreiben, in jeder Einstellung', () => {
  for (const origin of ['bl', 'center', 'tl']) for (const mode of ['M3', 'M4']) for (const overscan of [0, 2]) {
    const { text, stats } = Gcode.build(JOB, { ...OPT, origin, mode, overscan }), sim = Sim.parse(text, READ);
    near(sim.seconds, stats.seconds, 1e-6, 'Zeit');
    near(sim.burn[sim.n], stats.burnMm, 1e-2, 'Länge');
    const b = [Math.min(...sim.x), Math.min(...sim.y), Math.max(...sim.x), Math.max(...sim.y)];
    b.forEach((v, i) => near(v, stats.bounds[i], 1e-3, 'Fahrbereich'));
    near(stats.page[2] - stats.page[0], 40, 1e-9);
    near(stats.page[3] - stats.page[1], 30, 1e-9);
  }
});

test('Simulation: Ebenen in Reihenfolge und lückenlos, Leistung und Art der Bewegung', () => {
  const { text } = Gcode.build(JOB, OPT), sim = Sim.parse(text, READ), lines = text.split('\n');
  assert.deepEqual(sim.layers.map((l) => l.label), ['Fläche: 1 %', 'Bild', 'Umrisslinie']);
  assert.equal(sim.layers[0].from, 0);
  assert.equal(sim.layers[2].to, sim.n);
  for (let i = 1; i < 3; i++) assert.equal(sim.layers[i].from, sim.layers[i - 1].to);
  for (let i = 0; i < sim.n; i++) {
    const t = lines[sim.line[i] - 1];
    assert.equal(sim.kind[i] === Sim.TRAVEL, t.startsWith('G0'), t);
    if (sim.kind[i] !== Sim.BURN) assert.equal(sim.s[i], 0, t);
    assert.ok(sim.t[i + 1] >= sim.t[i]);
  }
  const cut = sim.layers[2];
  assert.deepEqual([...sim.s.slice(cut.from, cut.to)].filter(Boolean), [1, 1, 1, 1]);
  near(Sim.reference(sim), 0.5, 1e-6, 'die Umrisslinie macht die Gravur nicht blass');
  assert.equal(Sim.reference(Sim.parse(Gcode.build({ ...JOB, layers: [JOB.layers[3]] }, OPT).text, READ)), 1);
  assert.equal(Sim.parse(Gcode.build({ w: 5, h: 5, layers: [] }, OPT).text, READ).n, 0);
});

test('Simulation: Stelle zu jeder Zeit', () => {
  const sim = Sim.parse('G21\nG90\nM4 S0\nG0 X0 Y0\nG1 X10 S500 F600\nG1 Y5\nM5 S0\nG0 X0 Y0\nM2\n', READ);
  assert.equal(sim.n, 3);
  assert.deepEqual(Sim.locate(sim, -1), { i: 0, k: 0 });
  assert.deepEqual(Sim.locate(sim, 0.25), { i: 0, k: 0.25 }); // 10 mm mit 10 mm/s
  assert.deepEqual(Sim.locate(sim, 1), { i: 1, k: 0 });
  assert.deepEqual(Sim.locate(sim, 1.25), { i: 1, k: 0.5 });
  assert.deepEqual(Sim.locate(sim, 99), { i: 2, k: 1 });
});

test('Simulation: Raster verteilt die Energie richtig, auch dünn, schräg und angeschnitten', () => {
  for (const [line, want] of [
    [[10, 20.3, 50, 20.3, 0.1, 1], 4], [[10, 20, 50, 20, 3, 0.5], 60], [[20.5, 60, 20.5, 10, 2, 1], 100],
    [[10, 10, 40, 50, 0.2, 1], 10], [[10, 10, 40, 50, 4, 1], 200], [[-30, 20.5, 10, 20.5, 1, 1], 10], [[5, 5, 5, 5, 3, 1], 0], [[-9, -9, -2, 90, 1, 1], 0],
  ]) {
    const r = new Sim.Raster(80, 70);
    r.line(...line);
    near(sum(r), want, 1e-2, line.join(' '));
    for (let y = 0; y < 70; y++) for (let x = 0; x < 80; x++) if (r.e[y * 80 + x]) assert.ok(x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1, 'geänderter Bereich');
  }
});

test('Simulation: stückweise abgespielt ergibt dasselbe Bild wie in einem Zug', () => {
  const sim = Sim.parse(Gcode.build(JOB, OPT).text, READ), view = { scale: 2.3, ox: 9.4, oy: 77.7 }, end = { i: sim.n - 1, k: 1 };
  const whole = [new Sim.Raster(120, 90), new Sim.Raster(120, 90)], parts = [new Sim.Raster(120, 90), new Sim.Raster(120, 90)];
  Sim.trace(sim, { i: 0, k: 0 }, end, view, 0.1, 0.5, ...whole);
  let at = { i: 0, k: 0 };
  for (let t = 0; t < sim.seconds + 0.31; t += 0.31) { const to = Sim.locate(sim, t); Sim.trace(sim, at, to, view, 0.1, 0.5, ...parts); at = to; }
  whole.forEach((r, j) => r.e.forEach((v, i) => near(parts[j].e[i], v, 2e-3, `Pixel ${i}`)));
  assert.ok(sum(whole[0]) > 0 && sum(whole[1]) > 0);
});

test('Simulation: Zeitachse, Uhr und Zeitraffer', () => {
  assert.deepEqual([0, 7.9, 750, 3750].map(Sim.clock), ['0:00', '0:07', '12:30', '1:02:30']);
  for (const sec of [0.4, 9, 61, 900, 5000, 90000, 1e6]) {
    const t = Sim.ticks(sec, 8);
    assert.ok(t.length >= 1 && t.length <= 9 && t[0] === 0 && t[t.length - 1] <= sec, `${sec}: ${t}`);
  }
  assert.equal(Sim.rateOf('fit:30', 900), 30);
  assert.equal(Sim.rateOf('fit:30', 5), 1); // kurze Aufträge nicht in Zeitlupe
  assert.equal(Sim.rateOf('60', 900), 60);
  assert.ok(Sim.darkness(0) === 0 && Math.abs(Sim.darkness(1) - 0.85) < 1e-9 && Sim.darkness(2) > 0.9 && Sim.darkness(50) <= 1);
});
