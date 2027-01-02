'use strict';

/* global Linework, Encoders */

/**
 * G-Code für GRBL-Laser (LaserGRBL, LightBurn-Import, UGS …) aus dem fertigen Ergebnis-SVG.
 * Linien fahren mit G1 und der Leistung ihrer Ebene, Flächen und Bilder Zeile für Zeile mit Überlauf,
 * Leerwege mit G0 und S0. Läuft im Pipeline-Worker und (build) in den Tests.
 */
const Gcode = (() => {
  const LW = typeof Linework !== 'undefined' ? Linework : require('./linework.js');
  const num = (v) => { const r = Math.round(v * 1000) / 1000; return String(r === 0 ? 0 : r); };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /**
   * job: { w, h (mm, ganze Seite), name, layers: [{ key, label, power (%), speed (mm/min), passes,
   *        lines: [Linienzug in mm, y nach unten], fills: [[Linienzug, …], …] (gerade-ungerade),
   *        images: [{ x, y, px, py (mm je Pixel), w, h, dark: Uint8 (0 = weiß, 255 = volle Leistung) }] }] }
   * o: { mode: 'M4' | 'M3', smax, travel (mm/min), overscan (mm), interval (mm), fill: 'fill' | 'line' | 'both',
   *      bidi, origin: 'bl' | 'center' | 'tl' }
   * Ergebnis: { text, stats: { seconds, burnMm, travelMm, lines, bounds, page } } – bounds: Fahrbereich, page: die Seite (G-Code-Koordinaten)
   */
  function build(job, o) {
    const out = [];
    let chunk = [];
    const smax = clamp(Math.round(Number(o.smax) || 1000), 1, 100000);
    const travel = clamp(Number(o.travel) || 6000, 1, 100000), over = clamp(Number(o.overscan) || 0, 0, 50);
    const ox = o.origin === 'center' ? -job.w / 2 : 0;
    const Y = o.origin === 'tl' ? (y) => -y : o.origin === 'center' ? (y) => job.h / 2 - y : (y) => job.h - y;
    let x = 0, y = 0, known = false; // Position in G-Code-Koordinaten (Start: unbekannt)
    let feed = null, lastS = null, burn = 0, move = 0, seconds = 0, lines = 0;
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    const put = (t) => { chunk.push(t); lines++; if (chunk.length > 20000) { out.push(chunk.join('\n')); chunk = []; } };
    /** Fahrt nach (px, py) in mm der Seite; s = null: Leerweg. */
    const go = (px, py, s, f) => {
      const nx = Number(num(px + ox)), ny = Number(num(Y(py)));
      if (known && nx === x && ny === y && s === null) return;
      const d = known ? Math.hypot(nx - x, ny - y) : 0;
      let t = s === null ? 'G0' : 'G1';
      if (!known || nx !== x) t += ` X${num(nx)}`;
      if (!known || ny !== y) t += ` Y${num(ny)}`;
      const sv = s === null ? 0 : s;
      if (sv !== lastS) { t += ` S${sv}`; lastS = sv; }
      if (s !== null && f !== feed) { t += ` F${num(f)}`; feed = f; }
      if (t.length > 2) put(t);
      if (s === null) { move += d; seconds += (d / travel) * 60; }
      else { if (s > 0) burn += d; else move += d; seconds += (d / f) * 60; }
      b[0] = Math.min(b[0], nx); b[1] = Math.min(b[1], ny); b[2] = Math.max(b[2], nx); b[3] = Math.max(b[3], ny);
      x = nx; y = ny; known = true;
    };

    /**
     * Eine Zeile: runs = [[x0, x1, S], …] aufsteigend. Große Lücken im Eilgang überspringen, davor und
     * danach Überlauf, damit der Kopf beim Brennen schon die volle Geschwindigkeit hat.
     */
    const scanRow = (runs, py, back, f) => {
      const gap = Math.max(10, 4 * over);
      let parts = [], cur = null;
      for (const r of runs) {
        if (!cur || r[0] - cur[cur.length - 1][1] > gap) parts.push((cur = []));
        cur.push(r);
      }
      if (back) parts = parts.reverse();
      for (const q of parts) {
        const list = back ? q.slice().reverse().map(([a, c, s]) => [c, a, s]) : q;
        const dir = back ? -1 : 1;
        go(list[0][0] - dir * over, py, null);
        if (over) go(list[0][0], py, 0, f);
        let at = list[0][0];
        for (const [a, c, s] of list) {
          if (Math.abs(a - at) > 5e-4) go(a, py, 0, f);
          go(c, py, s, f);
          at = c;
        }
        if (over) go(at + dir * over, py, 0, f);
      }
    };

    put(`; Pic2Laser – ${String(job.name || 'Ergebnis').replace(/[^\x20-\x7eäöüÄÖÜß–]/g, '_')}`);
    put(`; Groesse ${num(job.w)} x ${num(job.h)} mm, Nullpunkt ${{ center: 'Mitte', tl: 'oben links' }[o.origin] || 'unten links'}`);
    put(`; S${smax} = 100 % (muss zu $30 passen), Lasermodus $32=1`);
    put('G21'); // Millimeter
    put('G90'); // absolute Koordinaten
    put(`${o.mode === 'M3' ? 'M3' : 'M4'} S0`);
    lastS = 0;
    let rowNo = 0;
    for (const l of job.layers) {
      const f = clamp(Number(l.speed) || 1000, 1, 100000), pw = clamp(Number(l.power) || 0, 0, 100) / 100, s = Math.round(smax * pw);
      const passes = clamp(Math.round(Number(l.passes) || 0), 0, 50);
      if (!passes || !(l.lines?.length || l.fills?.length || l.images?.length)) continue;
      put(`; Ebene ${String(l.label || l.key).replace(/[\r\n]/g, ' ')}: ${num(pw * 100)} %, ${num(f)} mm/min, ${passes}x`);
      for (let p = 0; p < passes; p++) {
        for (const im of l.images || []) {
          for (let r = 0; r < im.h; r++) {
            const runs = [], o0 = r * im.w;
            for (let c = 0; c < im.w;) {
              // Leistung in 64 Stufen: weniger Zeilen, im Material nicht zu unterscheiden
              const q = Math.round((im.dark[o0 + c] / 255) * 64);
              let e = c + 1;
              while (e < im.w && Math.round((im.dark[o0 + e] / 255) * 64) === q) e++;
              const sv = Math.round((s * q) / 64);
              if (sv > 0) runs.push([im.x + c * im.px, im.x + e * im.px, sv]);
              c = e;
            }
            if (runs.length) scanRow(runs, im.y + (r + 0.5) * im.py, o.bidi && rowNo++ & 1, f);
          }
        }
        if (o.fill !== 'line') {
          for (const polys of l.fills || []) {
            let row = null, rows = [];
            for (const q of LW.hatch(polys, 0, Math.max(0.01, Number(o.interval) || 0.1))) {
              if (!row || Math.abs(row.y - q[1]) > 1e-6) rows.push((row = { y: q[1], runs: [] }));
              row.runs.push([Math.min(q[0], q[2]), Math.max(q[0], q[2]), s]);
            }
            for (const r of rows) { r.runs.sort((a, c) => a[0] - c[0]); scanRow(r.runs, r.y, o.bidi && rowNo++ & 1, f); }
          }
        }
        const lines2 = [...(l.lines || [])];
        if (o.fill !== 'fill') for (const polys of l.fills || []) for (const q of polys) lines2.push(q[0] === q[q.length - 2] && q[1] === q[q.length - 1] ? q : [...q, q[0], q[1]]);
        for (const q of lines2) {
          go(q[0], q[1], null);
          for (let i = 2; i < q.length; i += 2) go(q[i], q[i + 1], s, f);
        }
      }
    }
    put('M5 S0');
    lastS = 0;
    if (known) go(-ox, o.origin === 'center' ? job.h / 2 : o.origin === 'tl' ? 0 : job.h, null); // zurück zum Nullpunkt
    put('M2');
    if (chunk.length) out.push(chunk.join('\n'));
    return { text: `${out.join('\n')}\n`, stats: { seconds, burnMm: burn, travelMm: move, lines, bounds: b[0] === Infinity ? null : b, page: [ox, Y(job.h), ox + job.w, Y(0)] } };
  }

  /** Ebenen eines Ergebnis-SVG (ohne es ganz zu lesen): [{ key, label, color }], Umrisslinie zuletzt. */
  function layersOf(svg) {
    svg = String(svg || '');
    const un = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const groups = [];
    let depth = null, loose = false, outline = false;
    for (let i = svg.indexOf('<'); i >= 0; i = svg.indexOf('<', i + 1)) {
      if (svg.startsWith('</g>', i)) { depth = null; continue; }
      const end = svg.indexOf('>', i);
      if (end < 0) break;
      if (svg.startsWith('<g ', i)) {
        const t = svg.slice(i, end);
        depth = { key: (/ id="([^"]*)"/.exec(t) || [])[1] || `ebene-${groups.length + 1}`, label: un((/ inkscape:label="([^"]*)"/.exec(t) || [])[1] || 'Ebene'), color: null };
        groups.push(depth);
      } else if (svg.startsWith('<path ', i) || svg.startsWith('<image ', i)) {
        // Pfad- und Bilddaten können viele MB lang sein: nur Anfang und Ende des Elements ansehen
        const t = end - i > 2000 ? `${svg.slice(i, i + 200)} ${svg.slice(end - 400, end)}` : svg.slice(i, end);
        const c = (/ stroke="(#[0-9a-fA-F]{3,6})"/.exec(t) || / fill="(#[0-9a-fA-F]{3,6})"/.exec(t) || [])[1] || '#000000';
        if (depth) depth.color = depth.color || c;
        else if (/^#(f00|ff0000)$/i.test(c) && / fill="none"/.test(t)) outline = true;
        else loose = true;
      }
      i = end;
    }
    const out = groups.filter((g) => g.color);
    if (loose) out.unshift({ key: 'inhalt', label: out.length ? 'Fläche' : 'Gravur', color: '#000000' });
    if (outline) out.push({ key: 'umriss', label: 'Umrisslinie', color: '#ff0000' });
    // slot: Name, unter dem eigene Werte gespeichert sind. Die Nummer der Ebene (key) taugt dafür nicht – nach einer
    // Änderung an Stil, Farben oder Ebenenzahl steht an derselben Stelle etwas anderes.
    const seen = new Map();
    for (const l of out) {
      const n = (seen.get(l.label) || 0) + 1;
      seen.set(l.label, n);
      l.slot = n > 1 ? `${l.label} (${n})` : l.label;
    }
    return out;
  }

  /** Dunkelheit einer Farbe (#rgb oder #rrggbb): 0 = weiß, 1 = schwarz. */
  function darknessOf(hex) {
    let h = String(hex || '#000000').slice(1);
    if (h.length === 3) h = [...h].map((c) => c + c).join('');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  /**
   * Leistung, Tempo und Durchgänge einer Ebene: von Hand gesetzt, sonst die Grundwerte. Tonebenen der
   * Zeichnung (Ton 1 = dunkel …) bekommen von sich aus bis zur halben Leistung abgestuft, Graustufen-Ebenen
   * („Grau 60 %“) ihren Anteil. Weiße und fast weiße Farbflächen bleiben aus (0 Durchgänge).
   */
  function layerSettings(layer, s) {
    const own = (s.gcLayers && s.gcLayers[layer.slot || layer.label]) || {};
    let power = Number(s.gcPower), speed = Number(s.gcSpeed), passes = Number(s.gcPasses);
    if (layer.key === 'umriss') { power = Number(s.gcCutPower); speed = Number(s.gcCutSpeed); passes = Number(s.gcCutPasses); }
    const tone = /^Ton (\d+)\/(\d+)/.exec(layer.label || '');
    if (tone && Number(tone[2]) > 1) power = Math.round(power * (1 - (0.5 * (Number(tone[1]) - 1)) / (Number(tone[2]) - 1)));
    if (/^(farbe|ebene-aktuell|ebene-historie)-\d/.test(layer.key)) { // Farbflächen, auch aus vereinigten Ergebnissen
      const gray = /\bGrau (\d+) %/.exec(layer.label || '');
      if (gray) power = Math.round((power * Number(gray[1])) / 100);
      if (darknessOf(layer.color) < 0.1) passes = 0;
    }
    return { power: own.power ?? power, speed: own.speed ?? speed, passes: own.passes ?? passes };
  }

  const optionsOf = (s) => ({
    mode: s.gcMode, smax: s.gcSmax, travel: s.gcTravel, overscan: s.gcOverscan, interval: s.gcInterval, fill: s.gcFill, bidi: !!s.gcBidi, origin: s.gcOrigin,
  });

  /** Dunkelheit eines PNG (Base64) in seiner eigenen Auflösung – Punktraster bleiben so unverändert. */
  async function decodeImage(b64) {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const { width: w, height: h } = bmp, ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    const d = ctx.getImageData(0, 0, w, h).data, dark = new Uint8Array(w * h);
    for (let i = 0; i < dark.length; i++) dark[i] = 255 - Math.round(0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]);
    return { w, h, dark };
  }

  /** G-Code aus einem Ergebnis-SVG. mm: Breite eines Pixels, s: Einstellungen (gc…), name: für den Kopf. */
  async function fromSvg({ svg, mmPerPx, s, name }) {
    const doc = Encoders.parseSvg(svg);
    if (!doc) throw new Error('Das Ergebnis ist nicht lesbar.');
    const { pad, w0, h0 } = doc, k = mmPerPx;
    const page = (m) => Encoders.mulMatrix([k, 0, 0, k, pad * k, pad * k], m);
    const infos = new Map(layersOf(svg).map((l) => [l.key, l]));
    const layers = new Map();
    const layer = (key, label) => {
      if (!layers.has(key)) { const l = infos.get(key) || { key, label }; layers.set(key, { key, label: l.label, ...layerSettings(l, s), lines: [], fills: [], images: [] }); }
      return layers.get(key);
    };
    for (const it of doc.items) {
      const l = layer(it.group ? it.group.id : 'inhalt', it.group ? it.group.label : 'Gravur'), m = page(it.m);
      if (it.kind === 'image') {
        const im = await decodeImage(it.b64);
        // Ergebnis-SVGs kennen nur Skalierung und Verschiebung
        l.images.push({ w: im.w, h: im.h, dark: im.dark, px: (it.w * m[0]) / im.w, py: (it.h * m[3]) / im.h, x: m[0] * it.x + m[4], y: m[3] * it.y + m[5] });
      } else {
        const polys = LW.flatten(it.d, m, 0.01);
        if (it.kind === 'fill') l.fills.push(polys);
        else for (const q of polys) l.lines.push(q);
      }
    }
    if (doc.outline) layer('umriss', 'Umrisslinie').lines.push(...LW.flatten(doc.outline.d, page([1, 0, 0, 1, doc.outline.x, doc.outline.y]), 0.01));
    const list = [...layers.values()];
    for (const l of list) if (l.lines.length > 2) l.lines = LW.order(l.lines);
    return build({ w: (w0 + 2 * pad) * k, h: (h0 + 2 * pad) * k, name, layers: list }, optionsOf(s));
  }

  return { build, layersOf, layerSettings, optionsOf, fromSvg };
})();

if (typeof module !== 'undefined') module.exports = Gcode;
