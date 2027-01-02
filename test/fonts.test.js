'use strict';

/** Zusätzliche Schriften: Katalog, Leser für SVG-Schriften, Verwendung in Zeichnung und Testvorlagen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Fonts = require('../src/renderer/fonts.js');
const Linework = require('../src/renderer/linework.js');
const Art = require('../src/renderer/art.js');
const TestSheet = require('../src/renderer/testsheet.js');

// kleine Schrift, Versalhöhe 500: A und breites W, g mit Unterlänge, Ü mit Überstand, Sonderfälle in den Attributen
const SVG = `<svg><defs><font id="t" horiz-adv-x="300"><font-face cap-height="999"/>
<glyph unicode=" " horiz-adv-x="250"/>
<glyph unicode="A" horiz-adv-x="400" d="M 50 0 L 50 500 L 350 500"/>
<glyph unicode="W" horiz-adv-x="1100" d="M 50 0 L 1050 500"/>
<glyph unicode="&#xDC;" horiz-adv-x="400" d="M 0 0 L 0 500 M 100 700 L 200 700"/>
<glyph unicode='g' d="M 0 300 C 0 300 100 -200 200 -200"/>
<glyph unicode="&gt;" horiz-adv-x="200" d="M 0 0 L 100 100"/>
<glyph unicode="fi" horiz-adv-x="200" d="M 0 0 L 9 9"/>
${[...'0123456789,.×m'].map((c) => `<glyph unicode="${c}" horiz-adv-x="300" d="M 20 -150 L 20 550 L 250 0"/>`).join('\n')}
</font></defs></svg>`;
const font = Fonts.parse(SVG);

test('Schriften: Katalog ist vollständig und eindeutig', () => {
  assert.equal(new Set(Fonts.LIST.map((f) => f.id)).size, Fonts.LIST.length);
  const previews = fs.readFileSync(path.join(__dirname, '../src/renderer/font-previews.js'), 'utf8');
  for (const f of Fonts.LIST) {
    assert.match(f.id, /^[a-z-]+$/);
    assert.match(f.sha256, /^[0-9a-f]{64}$/, f.id);
    assert.ok(f.urls.length > 1 && f.urls.every((u) => /^https:\/\/.*[@/][0-9a-f]{40}\/.*\.(svg|txt)$/.test(u)), f.id); // auf einen Commit festgelegt
    assert.ok(f.size > 1000 && f.name && f.group && f.license && f.from, f.id);
    assert.ok(previews.includes(`'${f.id}': [`), `Schriftprobe fehlt: ${f.id} (npm run build:fonts)`);
  }
  assert.equal(Fonts.has('constructor'), false);
});

test('Schriften: SVG-Schrift lesen, Maße in Versalhöhen', () => {
  assert.deepEqual(font.get('A').st.map((q) => q.map((v) => Math.round(v * 1e6) / 1e6)), [[0.1, 1, 0.1, 0, 0.7, 0]]);
  assert.equal(font.get('A').adv, 0.8);
  assert.equal(font.get('g').adv, 0.6); // Vorgabe der Schrift
  assert.ok(Math.max(...font.get('g').st[0]) > 1.39); // Unterlänge unter der Grundlinie
  assert.equal(font.get('Ü').st.length, 2);
  assert.ok(font.has('>') && font.has(' ') && !font.has('fi'));
  assert.throws(() => Fonts.parse('<html>Anmelden</html>'), /keine lesbaren Zeichen/);
});

test('Schriften: Text mit Laufweiten, unbekannte Zeichen entfallen', () => {
  const p = Linework.text('A §A', 10, 5, 2, font);
  assert.equal(p.length, 2);
  assert.ok(Math.abs(p[1][0] - p[0][0] - 2 * (0.8 + 0.5)) < 1e-9);
});

test('Testvorlagen: mit anderer Schrift bleibt alles im Maß', () => {
  for (const w of [12, 40, 100]) for (const h of [12, 20, 60]) for (const text of [2, 4.5, 20]) {
    const r = TestSheet.alignment({ w, h, title: 'ÜgWA', text, mark: 9, border: true, font });
    const b = Linework.bounds(r.polys);
    assert.ok(b[0] >= -1e-6 && b[1] >= -1e-6 && b[2] <= w + 1e-6 && b[3] <= h + 1e-6, `${w} × ${h}, ${text}: ${b}`);
  }
  for (const title of ['', 'ÜgW']) {
    const r = TestSheet.spacing({ from: 0.05, to: 0.2, count: 7, cols: 3, size: 10, gapX: 3, gapY: 1, title, label: 2, font });
    const b = Linework.bounds(r.polys);
    assert.ok(b[0] >= -1e-6 && b[1] >= -1e-6 && b[2] <= r.w + 1e-6 && b[3] <= r.h + 1e-6, `${title}: ${b} in ${r.w} × ${r.h}`);
  }
});

test('Zeichnung: Buchstaben in geladener Schrift, ohne sie mit Hinweis in der mitgelieferten', () => {
  const w = 200, h = 150, gray = new Uint8Array(w * h).fill(60);
  const draw = (id, fontId, artFonts) => Art.render({ gray, w, h, mmPerPx: 0.3, s: { artStyle: id, artParams: { [id]: { letters: 'gA', pick: 'text', font: fontId } }, artStretch: false, artFonts } });
  const id = Fonts.LIST[0].id;
  for (const style of ['lettergrid', 'letters']) {
    const own = draw(style, ''), loaded = draw(style, id, { [id]: font }), missing = draw(style, id, {});
    assert.ok(loaded.layers[0].count > 0 && loaded.layers[0].d !== own.layers[0].d, style);
    assert.equal(loaded.note, '');
    assert.equal(missing.layers[0].d, own.layers[0].d);
    assert.match(missing.note, /nicht geladen/);
  }
  assert.deepEqual(Art.fontsOf(['lettergrid', 'dots', ''], { lettergrid: { font: id } }, 'laser'), [id]);
  assert.deepEqual(Art.fontsOf(['lettergrid'], { lettergrid: { font: 'gibtsnicht' } }, 'laser'), []);
  // Farbkarte mit drei Farben: der Stil im verdeckten fünften Bereich wird nicht gezeichnet und braucht keine Schrift
  const s = { artCombine: 'map', artStyle: 'dots', artExtra: ['hatch', 'hatch', 'hatch', 'lettergrid'], artMap: { colors: ['#000', '#777', '#fff'] } };
  const fontsIn = (colors) => Art.fontsOf(Art.usedStyles({ ...s, artMap: { colors } }), { lettergrid: { font: id } }, 'laser');
  assert.deepEqual(fontsIn(['#000', '#777', '#fff']), []);
  assert.deepEqual(fontsIn(['#000', '#333', '#555', '#777', '#fff']), [id]);
});
