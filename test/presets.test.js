'use strict';

// Mitgelieferte Vorlagen: gültige Einstellungen, gültige Filter, eindeutige Namen, Anzahl wie in der Doku.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Filters = require('../src/renderer/filters.js');
const Art = require('../src/renderer/art.js');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const app = read('src/renderer/app.js');
/** Abschnitt aus app.js (läuft sonst nur im Fenster) vom Anfang der Deklaration bis zu ihrem Ende. */
const part = (from, to) => {
  const a = app.indexOf(from), b = app.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `nicht gefunden: ${from}`);
  return app.slice(a, b + to.length);
};
const { DEFAULTS, BUILTIN_PRESETS: presets } = vm.runInNewContext(`
  ${part('const DEFAULTS = Object.freeze({', '\n});')}
  ${part('const EMB_ART = ', ';\n')}
  ${part('const EMB_LOGO = ', ';\n')}
  ${part('const presetFilter = ', ';\n')}
  ${part('const BUILTIN_PRESETS = [', '\n];')}
  ({ DEFAULTS, BUILTIN_PRESETS })`, { Filters });
const plain = (v) => JSON.parse(JSON.stringify(v));

test('Vorlagen: Namen sind eindeutig, Beschreibung und Gruppe vorhanden', () => {
  assert.equal(new Set(presets.map((p) => p.name)).size, presets.length);
  for (const p of presets) assert.ok(p.group && p.desc.length > 20, p.name);
});

test('Vorlagen: nur bekannte Einstellungen mit passendem Typ', () => {
  for (const p of presets) {
    for (const [k, v] of Object.entries(p.settings)) {
      assert.ok(k in DEFAULTS, `${p.name}: ${k}`);
      assert.equal(typeof v, typeof DEFAULTS[k], `${p.name}: ${k}`);
    }
  }
});

test('Vorlagen: Filter und ihre Werte sind gültig', () => {
  const list = presets.filter((p) => p.settings.filters);
  assert.ok(list.length >= 15);
  // clean() verwirft Unbekanntes und begrenzt Werte – bleibt die Liste gleich, stimmt alles
  for (const p of list) {
    const f = plain(p.settings.filters);
    assert.deepEqual(Filters.clean(f), f, p.name);
    for (const { t, p: values } of f) assert.deepEqual(Object.keys(values).sort(), Object.keys(Filters.defaults(t)).sort(), `${p.name}: ${t}`);
  }
});

test('Vorlagen: Zeichenstile und ihre Regler gibt es', () => {
  const styles = new Map(Art.STYLES.map((s) => [s.id, s]));
  for (const { name, settings: s } of presets.filter((p) => p.settings.mode === 'art')) {
    for (const id of [s.artStyle, ...(s.artExtra || [])].filter(Boolean)) assert.ok(styles.has(id), `${name}: ${id}`);
    for (const [key, values] of Object.entries(s.artParams || {})) {
      // „[Stil]:garn“ gilt nur fürs Sticken – sonst liefen die Werte ins Leere
      const id = key.replace(/:garn$/, '');
      assert.equal(key, Art.paramKey(id, s.artUse || 'laser'), `${name}: ${key}`);
      for (const [k, v] of Object.entries(values)) {
        const q = styles.get(id).params.find((x) => x.key === k);
        assert.ok(q, `${name}: ${id}.${k}`);
        if (q.type === 'num') assert.ok(v >= q.min && v <= q.max, `${name}: ${id}.${k}`);
      }
    }
  }
});

test('Vorlagen: Zeichnungen zum Sticken nutzen die Grundwerte für Garn', () => {
  const list = presets.filter((p) => p.settings.mode === 'art' && p.group.startsWith('Stickerei'));
  assert.ok(list.length >= 4);
  for (const { name, settings: s } of list) {
    assert.equal(s.artUse, 'emb', name);
    assert.ok(s.fmtPes && s.widthMm, name);
    assert.ok(!Art.garnBad(s.artStyle), name);
  }
  for (const p of presets.filter((x) => x.settings.mode === 'art' && !x.group.startsWith('Stickerei'))) assert.ok(!p.settings.artUse, p.name);
});

test('Vorlagen: Anzahl stimmt mit Handbuch und FUNCTION.md überein', () => {
  const emb = presets.filter((p) => p.use === 'both' || p.group.startsWith('Stickerei')).length;
  const laser = presets.filter((p) => !p.group.startsWith('Stickerei')).length;
  const doc = read('FUNCTION.md'), manual = read('HANDBUCH.md');
  assert.ok(doc.includes(`**${presets.length} Vorlagen**`), `FUNCTION.md: ${presets.length}`);
  assert.ok(doc.includes(`*Lasern* (${laser})`) && doc.includes(`*Sticken* (${emb})`), `FUNCTION.md: ${laser}/${emb}`);
  assert.equal(manual.split(`${laser} Vorlagen`).length - 1, 2, `HANDBUCH.md: ${laser}`);
  assert.equal(manual.split(`${emb} Vorlagen`).length - 1, 2, `HANDBUCH.md: ${emb}`);
});
