'use strict';

/**
 * Übertragungsformat für den Zugriff über den Browser (Heimnetz): bildet nach, was Electron-IPC
 * per Structured Clone leistet – vor allem Typed Arrays (Bitmaps für Potrace, Tensoren für die KI)
 * ohne Umweg über JSON-Zahlenlisten oder Base64.
 *
 * Aufbau: [4 Byte Kopf-Länge (LE)] [Kopf als JSON (UTF-8)] [Füllbytes bis Vielfaches von 8] [Puffer …]
 * Im Kopf steht jeder Puffer als { __buf: Index } bzw. { __buf: Index, t: 'Float32Array' };
 * b = [[Versatz, Länge in Bytes, Typ], …]. Jeder Puffer beginnt auf einer durch 8 teilbaren Stelle.
 *
 * Läuft im Renderer (global `Wire`) und im Hauptprozess (require). Node-Buffer kommen als Uint8Array an
 * (wie über IPC). undefined in Objekten fällt weg, in Feldern wird es zu null (wie bei JSON).
 */
const Wire = (() => {
  const TYPES = {
    ArrayBuffer, Uint8Array, Int8Array, Uint8ClampedArray, Uint16Array, Int16Array,
    Uint32Array, Int32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array,
  };
  const align8 = (n) => (n + 7) & ~7;

  /** Typname eines Puffers; Node-Buffer und unbekannte Unterklassen zählen als ihr Grundtyp. */
  function typeOf(v) {
    if (v instanceof ArrayBuffer) return 'ArrayBuffer';
    if (ArrayBuffer.isView(v) && !(v instanceof DataView)) {
      for (const name of Object.keys(TYPES)) {
        if (name !== 'ArrayBuffer' && Object.getPrototypeOf(v) === TYPES[name].prototype) return name;
      }
      if (v instanceof Uint8Array) return 'Uint8Array'; // Node-Buffer
      for (const name of Object.keys(TYPES)) if (name !== 'ArrayBuffer' && v instanceof TYPES[name]) return name;
    }
    return null;
  }

  /** Wert → Uint8Array. */
  function encode(value) {
    const bufs = [];
    const json = JSON.stringify(value === undefined ? null : value, function (key, v) {
      // JSON.stringify ruft toJSON (Buffer) vor dem Replacer auf – deshalb das Original aus dem Elternobjekt holen
      const raw = this[key];
      const t = typeOf(raw);
      if (t) {
        bufs.push(raw);
        return t === 'Uint8Array' ? { __buf: bufs.length - 1 } : { __buf: bufs.length - 1, t };
      }
      if (typeof raw === 'bigint') return { __big: raw.toString() };
      if (typeof raw === 'number' && !Number.isFinite(raw)) return { __num: String(raw) };
      return v;
    });
    const layout = [];
    let off = 0;
    for (const b of bufs) {
      const len = b.byteLength;
      layout.push([off, len, typeOf(b)]);
      off = align8(off + len);
    }
    const head = new TextEncoder().encode(JSON.stringify({ v: json, b: layout }));
    const start = align8(4 + head.length);
    const out = new Uint8Array(start + off);
    new DataView(out.buffer).setUint32(0, head.length, true);
    out.set(head, 4);
    bufs.forEach((b, i) => {
      const bytes = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
      out.set(bytes, start + layout[i][0]);
    });
    return out;
  }

  /** Uint8Array/ArrayBuffer/Node-Buffer → Wert. Die Puffer werden kopiert (unabhängig vom Eingang). */
  function decode(input) {
    const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    if (bytes.length < 4) throw new Error('Ungültige Daten (zu kurz)');
    const headLen = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
    if (4 + headLen > bytes.length) throw new Error('Ungültige Daten (Kopf)');
    const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headLen)));
    const start = align8(4 + headLen);
    const layout = Array.isArray(head.b) ? head.b : [];
    const bufs = layout.map(([off, len, t]) => {
      const Ctor = TYPES[t];
      if (!Ctor || !(off >= 0) || !(len >= 0) || start + off + len > bytes.length) throw new Error('Ungültige Daten (Puffer)');
      const copy = bytes.slice(start + off, start + off + len).buffer;
      if (Ctor === ArrayBuffer) return copy;
      if (len % Ctor.BYTES_PER_ELEMENT) throw new Error('Ungültige Daten (Pufferlänge)');
      return new Ctor(copy);
    });
    return JSON.parse(head.v, (_k, v) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (Number.isInteger(v.__buf) && Object.keys(v).length <= 2) {
          if (!(v.__buf in bufs)) throw new Error('Ungültige Daten (Verweis)');
          return bufs[v.__buf];
        }
        if (typeof v.__big === 'string' && Object.keys(v).length === 1) return BigInt(v.__big);
        if (typeof v.__num === 'string' && Object.keys(v).length === 1) return Number(v.__num);
      }
      return v;
    });
  }

  return { encode, decode };
})();

if (typeof module !== 'undefined') module.exports = Wire;
