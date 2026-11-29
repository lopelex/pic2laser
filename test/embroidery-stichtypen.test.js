'use strict';

/**
 * Sticharten mit Richtung entlang der Kontur: Konturfüllung, Satinkante und Satinstich für Umrisslinien.
 * Geprüft wird an einfachen Formen, ob die Stiche die Fläche decken, innerhalb bleiben und quer bzw.
 * parallel zur Kontur liegen. Aufruf: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { E, CMD } = require('./embroidery-helpers');

const { STITCH, JUMP } = CMD;
const circle = (cx, cy, r) => `M${cx - r},${cy} A${r},${r} 0 1,0 ${cx + r},${cy} A${r},${r} 0 1,0 ${cx - r},${cy} Z`;
const rect = (x, y, w, h) => `M${x},${y} h${w} v${h} h${-w} Z`;
const BASE = { spacing: 0.22, len: 4, pull: 0.2, underlay: 'normal', thin: 0.35, angle: 45 };

/** Eine Ebene planen (Stoff Webware, Schnitt ab 3 mm). */
function planOne(d, kind, p) {
  const rings = E.scaleRings(E.pathToRings(d, 0.3, false), 1);
  return E.plan([{ rings, an: kind === 'fill' ? E.analyze(rings) : null, hex: '#000000', kind, name: 'x', p }], { trimMm: 3 });
}

/**
 * Gestickte Strecken [x1, y1, x2, y2] in mm. Die Datei ist auf die Mitte der Stiche zentriert – bei den
 * symmetrischen Prüfformen ist das die Mitte der Form (cx, cy).
 */
function segments(pat, cx, cy) {
  const out = [];
  let x = null, y = null;
  for (const p of pat.ops) {
    const px = p.x / 10 + cx, py = p.y / 10 + cy;
    if (p.c === STITCH && x !== null && (px !== x || py !== y)) out.push([x, y, px, py]);
    if (p.c === STITCH || p.c === JUMP) { x = px; y = py; }
  }
  return out;
}

function distSeg(px, py, [ax, ay, bx, by]) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

test('Konturfüllung: Reihen parallel zum Rand, Fläche gedeckt, nichts außerhalb', () => {
  const R = 10;
  const pat = planOne(circle(0, 0, R), 'fill', { ...BASE, type: 'contour' });
  const segs = segments(pat, 0, 0);
  assert.ok(pat.stats.stitches > 500, `zu wenige Stiche: ${pat.stats.stitches}`);
  // nichts deutlich außerhalb (Rundung auf 0,1 mm)
  for (const [ax, ay, bx, by] of segs) for (const [x, y] of [[ax, ay], [bx, by]]) assert.ok(Math.hypot(x, y) <= R + 0.2, `Stich außerhalb: ${x},${y}`);
  // Deckstiche nahe dem Rand laufen tangential (Reihen parallel zur Kontur)
  let tang = 0, all = 0;
  for (const [ax, ay, bx, by] of segs) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2, l = Math.hypot(bx - ax, by - ay);
    const rr = Math.hypot(mx, my);
    if (rr < R - 2 || rr > R || l < 0.8) continue;
    all++;
    if (Math.abs(((bx - ax) * mx + (by - ay) * my) / (l * rr)) < 0.3) tang++;
  }
  assert.ok(all > 20 && tang / all > 0.85, `nur ${tang} von ${all} Randstichen tangential`);
  // Deckung: jeder Punkt der Fläche liegt nahe an einem Stich
  let worst = 0;
  for (let x = -R + 0.5; x < R; x += 1.1) for (let y = -R + 0.5; y < R; y += 1.1) {
    if (Math.hypot(x, y) > R - 0.3) continue;
    let best = Infinity;
    for (const s of segs) { const d = distSeg(x, y, s); if (d < best) best = d; if (best < 0.2) break; }
    worst = Math.max(worst, best);
  }
  assert.ok(worst < 0.3, `Lücke: ein Punkt ist ${worst.toFixed(2)} mm vom nächsten Stich entfernt`);
});

test('Satinkante: Stiche am Rand stehen quer zur Kontur, Fläche innen weiterhin gefüllt', () => {
  const R = 10, W = 2;
  const pat = planOne(circle(0, 0, R), 'fill', { ...BASE, type: 'fill', border: W });
  const segs = segments(pat, 0, 0);
  let radial = 0, all = 0;
  for (const [ax, ay, bx, by] of segs) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2, l = Math.hypot(bx - ax, by - ay), rr = Math.hypot(mx, my);
    if (rr < R - W || rr > R || l < W * 0.8) continue;
    const c = Math.abs(((bx - ax) * mx + (by - ay) * my) / (l * rr));
    if (c < 0.5) continue; // Unterlage: Steppstich in der Mitte der Kante, entlang der Kontur
    all++;
    if (c > 0.95) radial++;
  }
  assert.ok(all > 200, `zu wenige Satinstiche: ${all}`);
  assert.ok(radial / all > 0.95, `nur ${radial} von ${all} Satinstichen quer zur Kontur`);
  // Satin reicht bis zum Rand (plus halber Zugausgleich), nicht weiter
  let maxR = 0;
  for (const [ax, ay, bx, by] of segs) maxR = Math.max(maxR, Math.hypot(ax, ay), Math.hypot(bx, by));
  assert.ok(maxR > R - 0.05 && maxR < R + 0.25, `äußerster Stich bei ${maxR.toFixed(2)} mm statt ${R} mm`);
  // ohne Kante: gleiche Fläche, weniger Stiche am Rand – und das alte Ergebnis bleibt unverändert
  const plain = planOne(circle(0, 0, R), 'fill', { ...BASE, type: 'fill', border: 0 });
  const plain2 = planOne(circle(0, 0, R), 'fill', { ...BASE, type: 'fill' });
  assert.deepEqual([...plain.ops].map((p) => `${p.x},${p.y},${p.c}`), [...plain2.ops].map((p) => `${p.x},${p.y},${p.c}`));
});

test('Satinkante an schmalen Stellen: reicht nur bis zur Mitte, kein Stich über die andere Seite hinaus', () => {
  // Steg 2 mm breit, Kante 3 mm: von beiden Seiten je höchstens bis zur Mitte
  const pat = planOne(rect(0, 0, 30, 2), 'fill', { ...BASE, type: 'fill', border: 3 });
  const segs = segments(pat, 15, 1);
  for (const [ax, ay, bx, by] of segs) for (const y of [ay, by]) assert.ok(y > -0.25 && y < 2.25, `Stich bei y = ${y.toFixed(2)} außerhalb des Stegs`);
});

test('Satinstich für die Umrisslinie: Stiche quer zur Linie, Breite wie eingestellt', () => {
  // Rahmen 40 × 20 mm, Linie 1 mm breit, Satin 2 mm
  const pat = planOne(`${rect(0, 0, 40, 20)} ${rect(1, 1, 38, 18)}`, 'run', { type: 'satin', satinW: 2, pull: 0 });
  const segs = segments(pat, 20, 10);
  let across = 0, all = 0, wsum = 0;
  for (const [ax, ay, bx, by] of segs) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    // nur die Mitte der langen Seiten oben und unten, abseits der Ecken
    if (mx < 8 || mx > 32 || (my > 3 && my < 17)) continue;
    const l = Math.hypot(bx - ax, by - ay);
    if (l < 1.5) continue;
    if (Math.abs(by - ay) / l < 0.5) continue; // Unterlage in der Mitte der Linie
    all++;
    wsum += Math.abs(by - ay);
    if (Math.abs(by - ay) / l > 0.95) across++;
  }
  assert.ok(all > 100, `zu wenige Satinstiche: ${all}`);
  assert.ok(across / all > 0.95, `nur ${across} von ${all} Stichen quer zur Linie`);
  const w = wsum / all;
  assert.ok(Math.abs(w - 2) < 0.2, `Satinbreite ${w.toFixed(2)} mm statt 2 mm`);
});

test('Satin und Konturfüllung: kein Stich länger als 12,1 mm, auch bei großer Kante', () => {
  for (const p of [{ ...BASE, type: 'contour', border: 5 }, { ...BASE, type: 'fill', border: 5, pull: 0.6 }]) {
    const pat = planOne(`${circle(0, 0, 15)} ${circle(4, 0, 4)}`, 'fill', p);
    let x = 0, y = 0, longest = 0;
    for (const o of pat.ops) {
      if (o.c === STITCH) longest = Math.max(longest, Math.hypot(o.x - x, o.y - y));
      if (o.c === STITCH || o.c === JUMP) { x = o.x; y = o.y; }
    }
    assert.ok(longest <= 121, `längster Stich ${longest / 10} mm`);
  }
});

/** Längster Stich eines Musters in mm. */
function longestStitch(pat) {
  let x = 0, y = 0, longest = 0;
  for (const o of pat.ops) {
    if (o.c === STITCH) longest = Math.max(longest, Math.hypot(o.x - x, o.y - y));
    if (o.c === STITCH || o.c === JUMP) { x = o.x; y = o.y; }
  }
  return longest / 10;
}

test('Satinsäule: schmale Striche werden quer von Rand zu Rand gestickt, breite Flächen bleiben Füllstich', () => {
  // „T“ aus 2 mm breiten Strichen, Stamm senkrecht von y = 2 bis 20
  const T = 'M0,0 L14,0 L14,2 L8,2 L8,20 L6,20 L6,2 L0,2 Z';
  const pat = planOne(T, 'fill', { ...BASE, type: 'fill', satinMax: 5, pull: 0 });
  const segs = segments(pat, 7, 10);
  let across = 0, all = 0, wsum = 0;
  for (const [ax, ay, bx, by] of segs) {
    const my = (ay + by) / 2, l = Math.hypot(bx - ax, by - ay);
    if (my < 6 || my > 16 || l < 1.2) continue; // Mitte des Stamms
    if (Math.abs(bx - ax) / l < 0.5) continue; // Unterlage
    all++;
    wsum += Math.abs(bx - ax);
    if (Math.abs(bx - ax) / l > 0.95) across++;
  }
  assert.ok(all > 40, `zu wenige Satinstiche im Stamm: ${all}`);
  assert.ok(across / all > 0.95, `nur ${across} von ${all} Stichen quer zum Stamm`);
  assert.ok(Math.abs(wsum / all - 2) < 0.25, `Säulenbreite ${(wsum / all).toFixed(2)} mm statt 2 mm`);
  // ein breiter Kreis bleibt Füllstich: gleiche Stiche wie ohne Satinsäule
  const a = planOne(circle(0, 0, 10), 'fill', { ...BASE, type: 'fill', satinMax: 5 });
  const b = planOne(circle(0, 0, 10), 'fill', { ...BASE, type: 'fill', satinMax: 0 });
  assert.deepEqual([...a.ops].map((p) => `${p.x},${p.y},${p.c}`), [...b.ops].map((p) => `${p.x},${p.y},${p.c}`));
});

test('Breiter Satin: Stiche über 7 mm werden geteilt', () => {
  const pat = planOne(circle(0, 0, 20), 'fill', { ...BASE, type: 'fill', border: 8, satinUnder: 'none' });
  assert.ok(longestStitch(pat) <= 7.1, `längster Stich ${longestStitch(pat)} mm`);
});

test('Gespiegelte Füllung: links im Stichwinkel, rechts spiegelbildlich', () => {
  const pat = planOne(rect(0, 0, 20, 20), 'fill', { ...BASE, type: 'mirror', underlay: 'none', angle: 45 });
  const segs = segments(pat, 10, 10);
  let left = 0, leftOk = 0, right = 0, rightOk = 0;
  for (const [ax, ay, bx, by] of segs) {
    const l = Math.hypot(bx - ax, by - ay), mx = (ax + bx) / 2;
    if (l < 2 || Math.abs(mx - 10) < 1) continue;
    const s = (bx - ax) * (by - ay);
    if (mx < 10) { left++; if (s > 0) leftOk++; } else { right++; if (s < 0) rightOk++; }
  }
  assert.ok(left > 50 && right > 50, `zu wenige Reihen: links ${left}, rechts ${right}`);
  assert.ok(leftOk / left > 0.95 && rightOk / right > 0.95, `Richtung: links ${leftOk}/${left}, rechts ${rightOk}/${right}`);
});

test('Konturfüllung aus der Mitte: beginnt innen, endet am Rand', () => {
  const pat = planOne(circle(0, 0, 10), 'fill', { ...BASE, type: 'contour', order: 'out', underlay: 'none' });
  const st = [...pat.ops].filter((p) => p.c === STITCH);
  const first = st[0], last = st[st.length - 1];
  assert.ok(Math.hypot(first.x, first.y) / 10 < 1.5, `erster Stich ${Math.hypot(first.x, first.y) / 10} mm von der Mitte`);
  assert.ok(Math.hypot(last.x, last.y) / 10 > 8.5, `letzter Stich ${Math.hypot(last.x, last.y) / 10} mm von der Mitte`);
});

test('Aufnäher-Rand: eine Linie um alle Teile, Lücken werden überbrückt, Satin liegt außen', () => {
  const sets = [E.scaleRings(E.pathToRings(`${rect(0, 0, 20, 20)} ${rect(24, 0, 20, 20)}`, 0.3), 1)];
  assert.equal(E.patchRings(sets, 1, 0).length, 2, 'ohne Überbrücken: je Quadrat ein Rand');
  const rings = E.patchRings(sets, 1, 3);
  assert.equal(rings.length, 1, 'mit Überbrücken (Lücke 4 mm): ein gemeinsamer Rand');
  const pat = E.plan([{ rings, hex: '#000000', kind: 'patch', name: 'Rand', p: { type: 'satin', satinW: 3, pull: 0, satinUnder: 'none' } }], { trimMm: 3 });
  // Satin außen am Rand: kein Stich tiefer als 0,4 mm in den Quadraten (Mitte des Musters = Mitte der Quadrate)
  for (const [ax, ay, bx, by] of segments(pat, 22, 10)) {
    for (const [x, y] of [[ax, ay], [bx, by]]) {
      const inA = x > 0.4 && x < 19.6 && y > 0.4 && y < 19.6, inB = x > 24.4 && x < 43.6 && y > 0.4 && y < 19.6;
      assert.ok(!inA && !inB, `Stich bei ${x.toFixed(2)},${y.toFixed(2)} liegt im Motiv`);
    }
  }
});

test('Konturfüllung von außen: beginnt am Rand und endet innen, auch nach der Unterlage', () => {
  const pat = planOne(circle(0, 0, 10), 'fill', { ...BASE, type: 'contour', order: 'in', underlay: 'normal' });
  const st = [...pat.ops].filter((p) => p.c === STITCH);
  // Deckstich = letzte 80 % der Stiche: Mittel je Zehntel muss fallen
  const top = st.slice(Math.floor(st.length * 0.2));
  const tenth = (k) => {
    const part = top.slice(Math.floor((top.length * k) / 10), Math.floor((top.length * (k + 1)) / 10));
    return part.reduce((a, p) => a + Math.hypot(p.x, p.y), 0) / part.length / 10;
  };
  assert.ok(tenth(0) > tenth(9) + 4, `Reihenfolge: außen ${tenth(0).toFixed(1)} mm, zuletzt ${tenth(9).toFixed(1)} mm`);
});

test('Satinsäule: Teile ohne Säule werden nur einmal gefüllt', () => {
  // Plus aus 2 mm breiten, kurzen Armen: zu kurz für Säulen
  const plus = 'M2,0 L4,0 L4,2 L6,2 L6,4 L4,4 L4,6 L2,6 L2,4 L0,4 L0,2 L2,2 Z';
  const a = planOne(plus, 'fill', { ...BASE, type: 'fill', satinMax: 6 });
  const b = planOne(plus, 'fill', { ...BASE, type: 'fill', satinMax: 0 });
  assert.ok(a.stats.stitches < b.stats.stitches * 1.4, `${a.stats.stitches} Stiche mit Satinsäule gegen ${b.stats.stitches} ohne`);
});
