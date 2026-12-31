'use strict';

/**
 * Baut die WebAssembly-Module (Rust, wasm32-unknown-unknown) und bettet sie als Base64 in
 * src/renderer/wasm/<name>-wasm.js ein. Die erzeugten Dateien liegen im Repository, damit
 * „npm start“ und die Releases ohne Rust funktionieren; nur nach Änderungen am Rust-Code nötig:
 *   npm run build:wasm   (braucht cargo und das Ziel wasm32-unknown-unknown)
 * Eingebettet statt als .wasm-Datei, weil die Oberfläche über file:// läuft (dort kein fetch).
 */
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const MODULES = [{ name: 'sine', global: 'SINE_WASM_B64' }, { name: 'colors', global: 'COLORS_WASM_B64' }];

/**
 * Prüfsumme über den Rust-Quelltext eines Moduls. Sie steht in der erzeugten Datei; npm test erkennt
 * daran, ob nach einer Änderung in wasm/ neu gebaut wurde. Zeilenenden zählen nicht (Windows-Checkout).
 */
function sourceHash(name) {
  const dir = path.join(root, 'wasm', name);
  const files = ['Cargo.toml', 'Cargo.lock', ...fs.readdirSync(path.join(dir, 'src')).sort().map((f) => `src/${f}`)];
  const hash = crypto.createHash('sha256');
  for (const f of files) hash.update(`${f}\n${fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n')}\n`);
  return hash.digest('hex');
}

/** Erzeugte Datei eines Moduls. */
const outFile = (name) => path.join(root, 'src', 'renderer', 'wasm', `${name}-wasm.js`);

function build(m) {
  const dir = path.join(root, 'wasm', m.name);
  execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown'], { cwd: dir, stdio: 'inherit' });
  const wasm = fs.readFileSync(path.join(dir, 'target', 'wasm32-unknown-unknown', 'release', `${m.name}.wasm`));
  const out = outFile(m.name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  // erst nach dem Bauen: cargo kann Cargo.lock anpassen
  fs.writeFileSync(out, `// Erzeugt von build/build-wasm.js aus wasm/${m.name} – nicht von Hand ändern.\n// Quelltext: sha256 ${sourceHash(m.name)}\nglobalThis.${m.global} = '${wasm.toString('base64')}';\n`);
  console.log(`${path.relative(root, out)}: ${(wasm.length / 1024).toFixed(1)} KB WASM`);
}

if (require.main === module) {
  const only = process.argv.slice(2); // z. B. „npm run build:wasm -- colors“: nur dieses Modul
  const unknown = only.filter((name) => !MODULES.some((m) => m.name === name));
  if (unknown.length) {
    console.error(`Unbekanntes Modul: ${unknown.join(', ')} (möglich: ${MODULES.map((m) => m.name).join(', ')})`);
    process.exit(1);
  }
  MODULES.filter((m) => !only.length || only.includes(m.name)).forEach(build);
}

module.exports = { MODULES, sourceHash, outFile };
