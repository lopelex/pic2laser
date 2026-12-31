'use strict';

/**
 * Modus Farben: Farbtrennung und Ebenenmasken (Rust-Code in wasm/colors) gegen gespeicherte Referenzwerte,
 * und ob die eingebetteten WASM-Module zum Rust-Quelltext passen. Aufruf: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const Colors = require('../src/renderer/colors.js');
const { MODULES, sourceHash, outFile } = require('../build/build-wasm.js');
const { FILE, COLOR_CASES, colorResult, loadDilate } = require('./image-helpers');

const expected = JSON.parse(fs.readFileSync(FILE, 'utf8')).farben;
const dilate = loadDilate();

for (const name of Object.keys(COLOR_CASES)) {
  test(`Farbtrennung: ${name}`, () => assert.deepEqual(colorResult(Colors, dilate, name), expected[name]));
}

for (const { name } of MODULES) {
  test(`WASM-Modul ${name} ist aus dem aktuellen Rust-Quelltext gebaut`, () => {
    const m = /^\/\/ Quelltext: sha256 ([0-9a-f]{64})\r?$/m.exec(fs.readFileSync(outFile(name), 'utf8'));
    assert.ok(m, 'Prüfsumme fehlt in der erzeugten Datei');
    assert.equal(m[1], sourceHash(name), `wasm/${name} wurde geändert: „npm run build:wasm -- ${name}“ ausführen`);
  });
}
