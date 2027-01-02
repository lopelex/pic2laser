'use strict';

/** Laden der Schriften im Hauptprozess (main/fonts.js, main/download.js) mit nachgestelltem Electron, ohne Netz. */

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pic2laser-fonts-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

let fetches = [], answer = null; // answer(url) -> Response
const electron = { app: { getPath: () => dir }, net: { fetch: async (url, o) => { fetches.push({ url, signal: o.signal }); return answer(url); } } };
const load = Module._load;
Module._load = function (name, ...rest) { return name === 'electron' ? electron : load.call(this, name, ...rest); };
const { get } = require('../src/renderer/fonts.js');
const fonts = require('../src/main/fonts.js');
const { downloadFile } = require('../src/main/download.js');
Module._load = load;

const CONTENT = '<svg>Schrift</svg>';
const f = get('tech'); // Katalogeintrag auf die Testdatei umstellen
Object.assign(f, { size: CONTENT.length, sha256: crypto.createHash('sha256').update(CONTENT).digest('hex') });
const file = path.join(dir, 'fonts', f.file);

const api = {}, events = [];
fonts.register({ handle: (ch, fn) => { api[ch] = (...a) => fn(null, ...a); } }, (list) => events.push(list.find((x) => x.id === 'tech').available));
const available = async () => (await api['font-status']()).find((x) => x.id === 'tech').available;

test.beforeEach(() => {
  fs.rmSync(path.join(dir, 'fonts'), { recursive: true, force: true });
  fetches = []; events.length = 0;
  answer = () => new Response(CONTENT);
});

test('Laden und Entfernen: einmal herunterladen, jede Änderung melden', async () => {
  assert.equal(await available(), false);
  assert.deepEqual(await Promise.all([api['font-load']('tech'), api['font-load']('tech')]), [CONTENT, CONTENT]);
  assert.equal(await api['font-load']('tech'), CONTENT);
  assert.equal(fetches.length, 1);
  assert.equal(await available(), true);
  await api['font-remove']('tech');
  assert.equal(await available(), false);
  assert.deepEqual(events, [true, false]);
  await assert.rejects(api['font-load']('../../x'), /Unbekannte Schrift/);
});

test('Beschädigte Datei wird neu geladen', async () => {
  for (const bad of ['', CONTENT.slice(0, 5), CONTENT.replace('S', 'X')]) {
    await api['font-load']('tech');
    fs.writeFileSync(file, bad);
    if (bad.length !== CONTENT.length) assert.equal(await available(), false);
    assert.equal(await api['font-load']('tech'), CONTENT);
    assert.equal(fs.readFileSync(file, 'utf8'), CONTENT);
  }
});

test('Beschädigte Datei ohne Netz: Fehler, gilt danach als nicht installiert', async () => {
  await api['font-load']('tech');
  fs.writeFileSync(file, CONTENT.replace('S', 'X'));
  events.length = 0;
  answer = () => { throw new Error('offline'); };
  await assert.rejects(api['font-load']('tech'), /offline/);
  assert.equal(await available(), false);
  assert.deepEqual(events, [false]);
});

test('Schreibfehler: Meldung statt „cancelled“, Verbindung wird geschlossen', async () => {
  const part = { url: 'https://example.invalid/x', sha256: f.sha256 };
  await assert.rejects(downloadFile(part, path.join(dir, 'fehlt', 'x.svg'), () => {}, {}), /ENOENT/);
  assert.equal(fetches[0].signal.aborted, true);
  // gelungen: nicht abgebrochen
  await downloadFile(part, path.join(dir, 'x.svg'), () => {}, {});
  assert.equal(fetches[1].signal.aborted, false);
});
