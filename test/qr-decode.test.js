'use strict';

/**
 * QR-Code abfotografieren (Handy-Zugriff): Der mitgelieferte Leser (vendor/qr-decode.js) muss die QR-Codes
 * lesen, die der Dialog „Handy-Zugriff“ mit vendor/qrcode.js erzeugt – auch verrauscht, ungleich
 * beleuchtet und gedreht wie auf einem Handyfoto vom Bildschirm.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const qrcode = require('../src/renderer/vendor/qrcode.js');
const vendor = path.join(__dirname, '../src/renderer/vendor/qr-decode.js');
// klassisches Skript (globales QrDecode) wie im Browser
const QrDecode = vm.runInThisContext(`${fs.readFileSync(vendor, 'utf8')}\n;QrDecode`, { filename: vendor });

/** QR-Code als „Foto“: Graustufen-RGBA, skaliert, gedreht, mit Rauschen und Helligkeitsverlauf. */
function photo(text, { scale = 7, angle = 0, noise = 50, seed = 1 } = {}) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const size = (n + 8) * scale;
  const W = Math.ceil(size * 1.6);
  const H = Math.ceil(size * 1.8);
  const data = new Uint8ClampedArray(W * H * 4);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let r = seed;
  const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Bildpunkt → Modul (um die Bildmitte gedreht)
      const dx = x - W / 2;
      const dy = y - H / 2;
      const u = (cos * dx + sin * dy) / scale + n / 2;
      const v = (-sin * dx + cos * dy) / scale + n / 2;
      const c = Math.floor(u);
      const rr = Math.floor(v);
      const inside = u >= -4 && v >= -4 && u < n + 4 && v < n + 4;
      const dark = rr >= 0 && c >= 0 && rr < n && c < n && qr.isDark(rr, c);
      let g = dark ? 45 : inside ? 220 : 90; // Bildschirm im dunkleren Raum
      g += (rnd() - 0.5) * noise + (x / W) * 25;
      const i = (y * W + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
  return { width: W, height: H, data };
}

const URL_WITH_CODE = 'http://192.168.178.23:47811/#t=0123456789abcdefghjk';

test('QR-Leser: liest die Adresse mit Zugangscode aus dem Dialog', () => {
  assert.equal(QrDecode.decodeQR(photo(URL_WITH_CODE)), URL_WITH_CODE);
});

test('QR-Leser: schräg aufgenommen und verrauscht', () => {
  assert.equal(QrDecode.decodeQR(photo(URL_WITH_CODE, { angle: 0.35, noise: 70, seed: 7 })), URL_WITH_CODE);
});

test('QR-Leser: ohne QR-Code ein Fehler statt eines Ergebnisses', () => {
  const W = 300;
  const H = 200;
  const data = new Uint8ClampedArray(W * H * 4).fill(128);
  assert.throws(() => QrDecode.decodeQR({ width: W, height: H, data }));
});
