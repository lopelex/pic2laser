'use strict';

/**
 * Modus „Farben“: zerlegt ein Bild in wenige Farbflächen (z. B. für Stickerei oder Laser mit
 * mehreren Ebenen). Ablauf:
 *  1. Farbhistogramm (6 Bit je Kanal) der deckenden Pixel, Farbabstand im Lab-Farbraum (CIE76)
 *  2. gewichtetes k-Means über die Histogramm-Fächer (deterministisch: k-Means++ ohne Zufall)
 *     – „Auto“ erhöht k, bis fast jedes Pixel durch eine Farbe oder eine Mischung zweier Farben
 *       (Kantenglättung) erklärt ist
 *  3. Mischfarben an Kanten (schmale Säume, die zwischen zwei anderen Farben liegen) auflösen,
 *     Hintergrund (vom Bildrand aus) entfernen
 *  4. optional Graustufen (vorab in Grau gerechnet) oder auf eine Garnpalette einrasten, Bearbeitungen (ausblenden, umfärben, zusammenführen)
 *  5. Glätten (Mehrheitsfilter) und Kleinstflächen der Nachbarfarbe zuschlagen
 *  6. Ebenen nach Fläche sortiert (größte unten)
 * Läuft im Pipeline-Worker; ohne DOM-Abhängigkeiten. Die Schleifen über Pixel und Farbfächer (1–3, 5
 * und die Überlappung der Ebenen) rechnet WebAssembly (Rust, Quelltext in wasm/colors, eingebettet in
 * wasm/colors-wasm.js); diese Datei steuert den Ablauf und entscheidet über Farben und Namen.
 */
/* global COLORS_WASM_B64 */
const Colors = (() => {
  const EMPTY = 255; // Label: transparent / freigestellt / weggelassen

  /* ---------------- Farbräume ---------------- */

  const LIN = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function labOf(r, g, b) {
    const R = LIN[r | 0], G = LIN[g | 0], B = LIN[b | 0];
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
    const x = f((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047);
    const y = f(0.2126729 * R + 0.7151522 * G + 0.072175 * B);
    const z = f((0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }

  const hex2 = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  const toHex = ([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
  function fromHex(h) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ''));
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  /* ---------------- Garnpaletten ---------------- */

  // Brother-Standardfarben (PEC-Palette der PES-Dateien); Farbwerte wie in gängigen Stickprogrammen,
  // auf dem Bildschirm nur eine Näherung an das echte Garn
  const BROTHER = [
    ['Preußischblau', 14, 31, 124], ['Blau', 10, 85, 163], ['Blaugrün', 0, 135, 119], ['Kornblumenblau', 75, 107, 175],
    ['Rot', 237, 23, 31], ['Rotbraun', 209, 92, 0], ['Magenta', 145, 54, 151], ['Hellflieder', 228, 154, 203],
    ['Flieder', 145, 95, 172], ['Mintgrün', 158, 214, 125], ['Tiefgold', 232, 169, 0], ['Orange', 254, 186, 53],
    ['Gelb', 255, 255, 0], ['Limettengrün', 112, 188, 31], ['Messing', 186, 152, 0], ['Silber', 168, 168, 168],
    ['Rostbraun', 125, 111, 0], ['Cremebraun', 255, 255, 179], ['Zinngrau', 79, 85, 86], ['Schwarz', 0, 0, 0],
    ['Ultramarin', 11, 61, 145], ['Königspurpur', 119, 1, 118], ['Dunkelgrau', 41, 49, 51], ['Dunkelbraun', 42, 19, 1],
    ['Tiefrosa', 246, 74, 138], ['Hellbraun', 178, 118, 36], ['Lachsrosa', 252, 187, 197], ['Zinnoberrot', 254, 55, 15],
    ['Weiß', 240, 240, 240], ['Violett', 106, 28, 138], ['Meeresgrün', 168, 221, 196], ['Himmelblau', 37, 132, 187],
    ['Kürbis', 254, 179, 67], ['Cremegelb', 255, 243, 107], ['Khaki', 208, 166, 96], ['Lehmbraun', 209, 84, 0],
    ['Blattgrün', 102, 186, 73], ['Pfauenblau', 19, 74, 70], ['Grau', 135, 135, 135], ['Warmgrau', 216, 204, 198],
    ['Dunkeloliv', 67, 86, 7], ['Leinen', 253, 217, 222], ['Pink', 249, 147, 188], ['Tiefgrün', 0, 56, 34],
    ['Lavendel', 178, 175, 212], ['Glyzinienviolett', 104, 106, 176], ['Beige', 239, 227, 185], ['Karmin', 247, 56, 102],
    ['Amberrot', 181, 75, 100], ['Olivgrün', 19, 43, 26], ['Dunkelfuchsia', 199, 1, 86], ['Mandarine', 254, 158, 50],
    ['Hellblau', 168, 222, 235], ['Smaragdgrün', 0, 103, 62], ['Purpur', 78, 41, 144], ['Moosgrün', 47, 126, 32],
    ['Hautrosa', 255, 204, 204], ['Erntegold', 255, 217, 17], ['Elektroblau', 9, 91, 166], ['Zitronengelb', 240, 249, 112],
    ['Frischgrün', 227, 243, 91],
  ].map(([name, r, g, b], i) => ({ name: `${name} (${i + 1})`, rgb: [r, g, b], lab: labOf(r, g, b) }));

  const PALETTES = { brother: BROTHER };

  function nearestThread(palette, lab) {
    let best = palette[0], bd = Infinity;
    for (const t of palette) {
      const d = dist2(t.lab, lab);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  /** Kurzer deutscher Farbname (für Bildfarben ohne Garnpalette). */
  function colorName([r, g, b]) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 510;
    const d = (mx - mn) / 255;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (sat < 0.15 || d < 0.08) {
      if (l > 0.9) return 'Weiß';
      if (l < 0.12) return 'Schwarz';
      return l > 0.65 ? 'Hellgrau' : l < 0.35 ? 'Dunkelgrau' : 'Grau';
    }
    let hue;
    if (mx === r) hue = ((g - b) / (mx - mn) + 6) % 6;
    else if (mx === g) hue = (b - r) / (mx - mn) + 2;
    else hue = (r - g) / (mx - mn) + 4;
    hue *= 60;
    // gedeckte Rot-/Orangetöne: Haut, Holz, Leder
    if ((hue < 45 || hue >= 345) && sat < (l > 0.55 ? 0.65 : 0.5)) {
      if (l > 0.55) return hue >= 10 && hue < 45 ? 'Beige' : 'Altrosa';
      return l < 0.3 ? 'Dunkelbraun' : 'Braun';
    }
    let name;
    if (hue < 15 || hue >= 345) name = 'Rot';
    else if (hue < 40) name = l < 0.4 ? 'Braun' : 'Orange';
    else if (hue < 65) name = l < 0.35 ? 'Oliv' : 'Gelb';
    else if (hue < 90) name = 'Gelbgrün';
    else if (hue < 160) name = 'Grün';
    else if (hue < 195) name = 'Türkis';
    else if (hue < 255) name = 'Blau';
    else if (hue < 290) name = 'Violett';
    else if (hue < 330) name = 'Magenta';
    else name = l > 0.6 ? 'Rosa' : 'Rot';
    if (name === 'Braun' || name === 'Oliv') return name;
    if (name === 'Rot' && l > 0.7) return 'Rosa';
    if (l > 0.75) return `Hell${name.toLowerCase()}`;
    if (l < 0.28) return `Dunkel${name.toLowerCase()}`;
    return name;
  }

  /* ---------------- Graustufen ---------------- */

  /** Helligkeit (Rec. 601) als Grauwert [v, v, v]. */
  const toGray = ([r, g, b]) => { const v = Math.round(0.299 * r + 0.587 * g + 0.114 * b); return [v, v, v]; };
  /** Name einer Graustufe nach ihrer Schwärze – entspricht dem Anteil der Laserleistung. */
  const grayName = ([v]) => `Grau ${Math.round((1 - v / 255) * 100)} %`;

  /* ---------------- WebAssembly ---------------- */

  const KEEP_MEMORY = 256 * 1024 * 1024; // größer gewordener WASM-Speicher wird nach dem Lauf freigegeben
  let mod = null, inst = null;

  function wasm() {
    if (inst) return inst;
    if (!mod) {
      if (typeof COLORS_WASM_B64 === 'undefined') require('./wasm/colors-wasm.js'); // Node (Tests)
      const bin = atob(COLORS_WASM_B64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      mod = new WebAssembly.Module(bytes);
    }
    inst = new WebAssembly.Instance(mod, {
      env: { cbrt: Math.cbrt, approx_rgb: (L, A, B, channel) => labToApproxRgb([L, A, B])[channel] },
    }).exports;
    const lin = inst.lin_ptr(); // vor dem Zugriff auf den Speicher: der Aufruf kann ihn wachsen lassen
    new Float64Array(inst.memory.buffer, lin, 256).set(LIN);
    return inst;
  }

  /**
   * Führt fn(ex) mit angelegten Puffern aus (begin … end). WASM-Speicher schrumpft nie: Nach sehr
   * großen Bildern und nach Fehlern (z. B. zu wenig Speicher) wird das Modul deshalb verworfen.
   */
  function withWasm(w, h, image, keep, io, fn) {
    const ex = wasm();
    let ok = false;
    try {
      ex.begin(w, h, image, keep, io);
      const out = fn(ex);
      ex.end();
      ok = true;
      return out;
    } finally {
      if (!ok || ex.memory.buffer.byteLength > KEEP_MEMORY) inst = null;
    }
  }

  // Ansichten auf den WASM-Speicher – nach jedem Aufruf, der Speicher belegt, neu holen
  const bytesAt = (ex, ptr, n) => new Uint8Array(ex.memory.buffer, ptr, n);
  const ioOf = (ex, n = 256) => {
    const ptr = ex.io_ptr();
    return new Float64Array(ex.memory.buffer, ptr, n);
  };

  /* ---------------- Mischfarben ---------------- */

  /** Quadrierter Abstand von p zur Strecke a–b (Lab). */
  function segDist2(p, a, b) {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
    let t = len2 > 0 ? ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return dist2(p, [a[0] + t * ab[0], a[1] + t * ab[1], a[2] + t * ab[2]]);
  }

  /**
   * Liegt eine Farbe auf der Mischung zweier anderer? Kantenglättung mischt im RGB-Raum (dort ist
   * die Mischung eine Gerade); JPEG-Farbsäume (Farbunterabtastung) liegen eher auf der Geraden in Lab.
   * q, a, b: { rgb, lab }. Dieselbe Prüfung für ganze Bilder: explained in wasm/colors/src/cluster.rs.
   */
  function isBlend(q, a, b) {
    return segDist2(q.rgb, a.rgb, b.rgb) <= Math.max(14 * 14, 0.015 * dist2(a.rgb, b.rgb))
      || segDist2(q.lab, a.lab, b.lab) <= Math.max(36, 0.04 * dist2(a.lab, b.lab));
  }

  /* ---------------- Zerlegen ---------------- */

  /**
   * Zerlegt das Bild in Farbflächen.
   * rgba: Pixel (auf Weiß), opaque: 1 = Pixel zählt (nicht transparent/freigestellt)
   * opts: { count (0 = Auto), palette ('image'|'gray'|'brother'), smoothPasses, minAreaPx, skipBg,
   *         edits: [{ from: '#rrggbb', to?: '#rrggbb', off?: bool, into?: '#rrggbb' }],
   *         keep: Uint8Array|null – Pixel, die Glätten und Kleinstflächen nicht verändern,
   *         textColors: [{ rgb, weight }] – Farben erkannter Schrift (siehe run in wasm/colors/src/cluster.rs) }
   * Ergebnis: { labels (Uint8Array, EMPTY = leer), layers: [{ label, rgb, hex, name, thread, from, merged, area, off, edited }] }
   * – Ebenen von unten (größte Fläche) nach oben.
   */
  function separate(rgba, opaque, w, h, opts = {}) {
    // Graustufen: schon vor der Farbtrennung in Grau rechnen – die Stufen folgen der Helligkeit
    const gray = opts.palette === 'gray';
    // Schriftfarben als feste Zentren – bei Graustufen ebenfalls in Grau (sonst ein farbiges Zentrum ohne Pixel)
    const must = (opts.textColors || []).slice().sort((a, b) => b.weight - a.weight).flatMap((t) => labOf(...(gray ? toGray(t.rgb) : t.rgb)));
    return withWasm(w, h, true, !!opts.keep, must.length, (ex) => {
      bytesAt(ex, ex.px_ptr(), w * h * 4).set(rgba);
      bytesAt(ex, ex.opaque_ptr(), w * h).set(opaque);
      if (opts.keep) bytesAt(ex, ex.keep_ptr(), w * h).set(opts.keep);
      if (gray) ex.to_gray();
      ioOf(ex, must.length).set(must);
      const layers = splitColors(ex, w, h, opts, gray, must.length / 3);
      return { labels: bytesAt(ex, ex.labels_ptr(), w * h).slice(), layers };
    });
  }

  /** Ablauf von separate auf den vorbereiteten Puffern: füllt das Label-Bild und liefert die Ebenen. */
  function splitColors(ex, w, h, opts, gray, mustCount) {
    const n = w * h;
    const nameOf = gray ? grayName : colorName;
    const k = ex.separate(Math.max(0, Math.min(255, Math.round(Number(opts.count) || 0))), mustCount);
    if (!k) return [];
    // je Farbe: Zentrum (Lab), Farbe für die Mischprüfung (RGB), Mittelwert der Pixel (RGB), Pixel, Randpixel
    const cols = Array.from({ length: k }, (_, c) => {
      const a = Array.from(ioOf(ex, k * 11).subarray(c * 11, c * 11 + 11));
      const cen = a.slice(0, 3), area = a[9];
      return {
        lab: cen, rgb: a.slice(3, 6), area, edge: a[10],
        // Anzeige- und Ausgabefarbe: Mittelwert der zugehörigen Pixel (RGB), nicht die Lab-Rückrechnung
        mean: area ? [a[6] / area, a[7] / area, a[8] / area] : labToApproxRgb(cen),
      };
    });
    const alive = new Array(k).fill(true);

    // Mischfarben an Kanten auflösen: Farbe liegt zwischen zwei anderen und besteht fast nur aus Rand
    if (k >= 3) {
      let text = null;
      if (opts.keep) { ex.count_keep(); text = ioOf(ex).slice(); }
      const total = cols.reduce((a, c) => a + c.area, 0) || 1;
      for (let c = 0; c < k; c++) {
        const { area, edge } = cols[c];
        if (!area || edge / area < 0.5 || area / total > 0.15) continue;
        // überwiegend erkannte Schrift: eine echte Farbe, auch wenn dünne Buchstaben fast nur Rand sind
        if (text && text[c] >= area * 0.3) continue;
        let blend = false;
        for (let a = 0; a < k && !blend; a++) {
          if (a === c || !alive[a]) continue;
          for (let b = a + 1; b < k && !blend; b++) {
            if (b === c || !alive[b]) continue;
            if (isBlend(cols[c], cols[a], cols[b])) blend = true;
          }
        }
        if (blend) alive[c] = false;
      }
      if (alive.includes(false)) ex.dissolve(alive.reduce((bits, on, c) => (on ? bits | (1 << c) : bits), 0));
    }

    // Hintergrund: die Farbe, die am Bildrand überwiegt – nur ihre mit dem Rand verbundene Fläche
    // entfällt; dieselbe Farbe innerhalb des Motivs (z. B. weiße Schrift im Logo) bleibt erhalten.
    // Vor den Bearbeitungen, damit Zusammenführen oder Umfärben den Hintergrund nicht verschiebt
    if (opts.skipBg) {
      const labels = bytesAt(ex, ex.labels_ptr(), n);
      const border = new Float64Array(256);
      for (let x = 0; x < w; x++) { border[labels[x]]++; if (h > 1) border[labels[(h - 1) * w + x]]++; }
      for (let y = 1; y < h - 1; y++) { border[labels[y * w]]++; if (w > 1) border[labels[y * w + w - 1]]++; }
      const borderTotal = border.reduce((a, b) => a + b, 0);
      let bgLabel = -1, bb = 0;
      for (let c = 0; c < k; c++) if (border[c] > bb) { bb = border[c]; bgLabel = c; }
      if (bgLabel >= 0 && bb >= 0.4 * borderTotal) ex.clear_from_border(bgLabel);
    }

    // Farben (Mittelwert) und Herkunft (für Bearbeitungen) je Zentrum
    const rgbs = cols.map((c) => c.mean);
    const from = rgbs.map(toHex);
    const out = rgbs.map((rgb) => (gray ? toGray(rgb) : rgb)).map((rgb) => ({ rgb, name: nameOf(rgb), thread: null }));

    // Garnpalette: auf das nächste Garn einrasten, gleiche Garne zusammenführen
    const palette = PALETTES[opts.palette];
    const remap = Array.from({ length: k }, (_, c) => c);
    if (palette) {
      const byThread = new Map();
      for (let c = 0; c < k; c++) {
        if (!alive[c]) continue;
        const t = nearestThread(palette, labOf(...out[c].rgb));
        out[c] = { rgb: t.rgb.slice(), name: t.name, thread: t.name };
        if (byThread.has(t.name)) remap[c] = byThread.get(t.name);
        else byThread.set(t.name, c);
      }
    }

    // Bearbeitungen: zur Farbe mit der ähnlichsten Herkunft (ΔE < 12)
    const edits = Array.isArray(opts.edits) ? opts.edits : [];
    const findByHex = (hex) => {
      const rgb = fromHex(hex);
      if (!rgb) return -1;
      const L = labOf(...rgb);
      let best = -1, bd = 144;
      for (let c = 0; c < k; c++) {
        if (!alive[c]) continue;
        const d = dist2(labOf(...fromHex(from[c])), L);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    };
    const editOf = new Array(k).fill(null);
    for (const e of edits) {
      const c = findByHex(e.from);
      if (c >= 0) editOf[c] = e;
    }
    for (let c = 0; c < k; c++) {
      const e = editOf[c];
      if (!e) continue;
      if (e.into) {
        const t = findByHex(e.into);
        if (t >= 0 && t !== c) remap[c] = remap[t] === c ? t : remap[t];
      }
      const to = fromHex(e.to);
      if (to) {
        if (palette) {
          const t = nearestThread(palette, labOf(...to));
          out[c] = { rgb: t.rgb.slice(), name: t.name, thread: t.name };
        } else {
          const rgb = gray ? toGray(to) : to;
          out[c] = { rgb, name: nameOf(rgb), thread: null };
        }
      }
    }
    // Zusammenführen auflösen (Ketten a → b → c)
    for (let c = 0; c < k; c++) {
      let t = c, guard = 0;
      while (remap[t] !== t && guard++ < k) t = remap[t];
      remap[c] = t;
    }
    if (remap.some((t, c) => t !== c)) {
      ioOf(ex, k).set(remap);
      ex.remap(k);
    }

    // Glätten und Kleinstflächen
    // (Pixel in opts.keep – erkannte Schrift – behalten ihre Farbe)
    ex.smooth(opts.smoothPasses > 0 ? Math.min(12, Math.round(opts.smoothPasses)) : 0, opts.minAreaPx > 0 ? opts.minAreaPx : 0);
    const area = ioOf(ex).slice();

    const layers = [];
    for (let c = 0; c < k; c++) {
      if (!area[c]) continue;
      // Bearbeitung der Farbe selbst und aller hineingeführten Farben
      const e = editOf[c];
      const off = !!(e && e.off);
      const merged = [];
      for (let o = 0; o < k; o++) if (o !== c && remap[o] === c && alive[o]) merged.push(from[o]);
      layers.push({
        label: c,
        rgb: out[c].rgb.map((v) => Math.round(v)),
        hex: toHex(out[c].rgb),
        name: out[c].name,
        thread: out[c].thread,
        from: from[c],
        merged,
        area: area[c],
        off,
        edited: !!(e && (e.to || e.off)),
      });
    }
    layers.sort((a, b) => b.area - a.area);
    return layers;
  }

  /** Grobe Lab → RGB-Rückrechnung (nur als Notlösung für leere Zentren). */
  function labToApproxRgb([L, A, B]) {
    const fy = (L + 16) / 116, fx = fy + A / 500, fz = fy - B / 200;
    const inv = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
    const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
    const lin = [
      3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
      -0.969266 * X + 1.8760108 * Y + 0.041556 * Z,
      0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
    ];
    return lin.map((c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055));
  }

  /**
   * Binärmasken der sichtbaren Ebenen (von unten nach oben). Mit Überlappung reicht jede Ebene
   * um overlapPx unter die darüberliegenden Ebenen – so entstehen beim Sticken (Stoffverzug) bzw.
   * zwischen den einzeln vektorisierten Pfaden keine Lücken. dilate: Processing.dilate.
   */
  function layerMasks(labels, w, h, layers, overlapPx, dilate) {
    const n = w * h;
    const vis = layers.filter((l) => !l.off);
    const rank = new Float64Array(256).fill(-1); // Label → Nummer der Ebene (höher = weiter oben)
    vis.forEach((l, li) => { rank[l.label] = li; });
    let grown = false;
    const masks = withWasm(w, h, false, false, 0, (ex) => {
      bytesAt(ex, ex.labels_ptr(), n).set(labels);
      ioOf(ex).set(rank);
      grown = ex.layers_begin(vis.length - 1, overlapPx > 0 ? overlapPx : 0);
      return vis.map((_, li) => { ex.layer_mask(li); return bytesAt(ex, ex.mask_ptr(), n).slice(); });
    });
    if (!grown) {
      // sehr viele Randpixel oder großer Radius: über die Distanztransformation (Aufwand unabhängig davon)
      for (let li = 0; li < vis.length - 1; li++) {
        const m = masks[li], wide = dilate(m, w, h, overlapPx);
        for (let p = 0; p < n; p++) if (wide[p] && rank[labels[p]] > li) m[p] = 1;
      }
    }
    return vis.map((l, i) => ({ layer: l, bits: masks[i] }));
  }

  /* ---------------- Pixel-Look ---------------- */

  /**
   * Rastert die Farbflächen auf Felder von cellPx × cellPx Pixeln (cellPx darf gebrochen sein,
   * damit die Feldgröße in mm genau stimmt). Jedes Feld bekommt die Farbe, die darin überwiegt –
   * auch „leer“, wenn der Hintergrund überwiegt. Ergebnis: Feldraster gw × gh mit Labels.
   * over: { bits, label, minPx } – Vorrang (z. B. Motivkontur): Felder mit mindestens minPx
   * gesetzten Pixeln in bits bekommen label, egal welche Farbe überwiegt.
   */
  function pixelate(labels, w, h, cellPx, over = null) {
    const cell = Math.max(1, Number(cellPx) || 1);
    const gw = Math.max(1, Math.ceil(w / cell - 1e-9)), gh = Math.max(1, Math.ceil(h / cell - 1e-9));
    const grid = new Uint8Array(gw * gh).fill(EMPTY);
    const counts = new Uint32Array(256);
    const used = [];
    for (let gy = 0; gy < gh; gy++) {
      const y0 = Math.floor(gy * cell), y1 = Math.min(h, Math.floor((gy + 1) * cell));
      for (let gx = 0; gx < gw; gx++) {
        const x0 = Math.floor(gx * cell), x1 = Math.min(w, Math.floor((gx + 1) * cell));
        let ob = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0, p = y * w + x0; x < x1; x++, p++) {
            const l = labels[p];
            if (!counts[l]++) used.push(l);
            if (over && over.bits[p]) ob++;
          }
        }
        let best = EMPTY, bc = 0;
        // bei Gleichstand gewinnt die Farbe vor „leer“, sonst die kleinere Nummer (deterministisch)
        for (const l of used) {
          const c = counts[l];
          if (c > bc || (c === bc && (best === EMPTY || (l !== EMPTY && l < best)))) { best = l; bc = c; }
          counts[l] = 0;
        }
        used.length = 0;
        grid[gy * gw + gx] = over && ob && ob >= over.minPx ? over.label : best;
      }
    }
    return { grid, gw, gh, cell };
  }

  /** Feldraster zurück auf Pixel (w × h) – für die Farbliste, Umrisslinie und Rasterexporte. */
  function unpixelate({ grid, gw, cell }, w, h) {
    const labels = new Uint8Array(w * h);
    // dieselben Feldgrenzen wie in pixelate (abgerundet), damit Pixel und Feld zusammenpassen
    const cellOf = (n, count) => {
      const of = new Int32Array(n);
      for (let g = 0, v = 0; v < n; v++) {
        while (g < count - 1 && v >= Math.floor((g + 1) * cell)) g++;
        of[v] = g;
      }
      return of;
    };
    const gxOf = cellOf(w, gw), gyOf = cellOf(h, Math.ceil(grid.length / gw));
    for (let y = 0; y < h; y++) {
      const row = gyOf[y] * gw;
      for (let x = 0, p = y * w; x < w; x++, p++) labels[p] = grid[row + gxOf[x]];
    }
    return labels;
  }

  const fmtN = (v) => String(Math.round(v * 100) / 100);

  /**
   * SVG-Pfad (Pixel des Arbeitsbildes) einer Farbe im Pixel-Look.
   * Ohne Fuge: zusammenhängende Felder als eine Fläche mit exakt geraden Kanten (weniger Teile –
   * wichtig beim Sticken). Mit Fuge (gapPx > 0): jedes Feld ein eigenes Quadrat, ringsum um die
   * halbe Fuge eingerückt.
   * overlap: { px, rank } (nur ohne Fuge) – Kanten zu Feldern einer höheren Ebene (rank[Label]
   * größer als der eigene) rücken um px nach außen, die Farbe reicht also unter die obere
   * (wie die Überlappung ohne Pixel-Look; beim Sticken gegen Lücken durch Stoffverzug).
   */
  function pixelPath({ grid, gw, gh, cell }, label, w, h, gapPx = 0, overlap = null) {
    const X = (gx) => Math.min(w, gx * cell), Y = (gy) => Math.min(h, gy * cell);
    const parts = [];
    if (gapPx > 0) {
      const g = Math.min(gapPx, cell * 0.9) / 2;
      for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          if (grid[gy * gw + gx] !== label) continue;
          const x0 = X(gx) + g, y0 = Y(gy) + g, x1 = X(gx + 1) - g, y1 = Y(gy + 1) - g;
          if (x1 - x0 <= 0 || y1 - y0 <= 0) continue;
          parts.push(`M${fmtN(x0)} ${fmtN(y0)}H${fmtN(x1)}V${fmtN(y1)}H${fmtN(x0)}Z`);
        }
      }
      return parts.join('');
    }
    // Randkanten im Uhrzeigersinn (y nach unten, Fläche rechts), Eckpunkte als gx + gy·(gw+1)
    const in_ = (gx, gy) => gx >= 0 && gy >= 0 && gx < gw && gy < gh && grid[gy * gw + gx] === label;
    const W1 = gw + 1;
    const next = new Map(); // Startpunkt → Endpunkte der Kanten
    const add = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
    // Überlappung je Kante (Schlüssel Start·NV + Ende): Nachbarfeld gehört zu einer höheren Ebene
    const NV = W1 * (gh + 1);
    const off = new Map();
    const ov = overlap && overlap.px > 0 ? Math.min(overlap.px, cell / 2) : 0;
    const own = ov ? overlap.rank[label] : 0;
    const edge = (a, b, nx, ny) => {
      add(a, b);
      if (!ov || nx < 0 || ny < 0 || nx >= gw || ny >= gh) return;
      if (overlap.rank[grid[ny * gw + nx]] > own) off.set(a * NV + b, ov);
    };
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        if (!in_(gx, gy)) continue;
        const tl = gy * W1 + gx, tr = tl + 1, bl = tl + W1, br = bl + 1;
        if (!in_(gx, gy - 1)) edge(tl, tr, gx, gy - 1);
        if (!in_(gx + 1, gy)) edge(tr, br, gx + 1, gy);
        if (!in_(gx, gy + 1)) edge(br, bl, gx, gy + 1);
        if (!in_(gx - 1, gy)) edge(bl, tl, gx - 1, gy);
      }
    }
    const pt = (k) => [k % W1, Math.floor(k / W1)];
    for (const start of [...next.keys()]) {
      while (next.get(start)?.length) {
        const loop = [start];
        let cur = start, prev = null;
        for (;;) {
          const outs = next.get(cur);
          if (!outs || !outs.length) break;
          // Berühren sich zwei Felder nur an der Ecke, rechts abbiegen (hält die Schleifen getrennt)
          let i = 0;
          if (outs.length > 1 && prev != null) {
            const [px, py] = pt(prev), [cx, cy] = pt(cur);
            const dx = cx - px, dy = cy - py;
            i = outs.findIndex((o) => { const [ox, oy] = pt(o); return ox - cx === -dy && oy - cy === dx; });
            if (i < 0) i = 0;
          }
          const nx = outs.splice(i, 1)[0];
          if (!outs.length) next.delete(cur);
          prev = cur;
          cur = nx;
          if (cur === start) break;
          loop.push(cur);
        }
        // Eckpunkte in Pixeln; Kanten mit Überlappung nach außen versetzt (außen = links der
        // Laufrichtung, Normale (dy, −dx)). Wechselt der Versatz auf einer Geraden, entsteht eine Stufe.
        const n = loop.length, raw = [];
        for (let j = 0; j < n; j++) {
          const a = loop[(j + n - 1) % n], b = loop[j], c = loop[(j + 1) % n];
          const [ax, ay] = pt(a), [bx, by] = pt(b), [cx, cy] = pt(c);
          const o1 = off.get(a * NV + b) || 0, o2 = off.get(b * NV + c) || 0;
          const n1x = by - ay, n1y = ax - bx, n2x = cy - by, n2y = bx - cx;
          const px = X(bx), py = Y(by);
          if (n1x === n2x && n1y === n2y) {
            if (o1 === o2) continue; // Punkt auf einer Geraden
            raw.push([px + n1x * o1, py + n1y * o1], [px + n2x * o2, py + n2y * o2]);
          } else if (o1 && o2 && in_(bx + (n1x + n2x < 0 ? -1 : 0), by + (n1y + n2y < 0 ? -1 : 0))) {
            // Ecke zeigt in ein Feld derselben Farbe (nur diagonal berührend): nicht hineinragen,
            // sonst überdecken sich die Teilflächen und heben sich (evenodd) gegenseitig auf
            raw.push([px + n1x * o1, py + n1y * o1], [px, py], [px + n2x * o2, py + n2y * o2]);
          } else raw.push([px + n1x * o1 + n2x * o2, py + n1y * o1 + n2y * o2]);
        }
        // nur Ecken behalten (Punkte auf einer Geraden fallen weg)
        const m = raw.length, pts = [];
        for (let j = 0; j < m; j++) {
          const [ax, ay] = raw[(j + m - 1) % m], [bx, by] = raw[j], [cx, cy] = raw[(j + 1) % m];
          if (Math.abs((bx - ax) * (cy - by) - (by - ay) * (cx - bx)) > 1e-9) pts.push([bx, by]);
        }
        if (pts.length < 4) continue;
        parts.push('M' + pts.map(([x, y]) => `${fmtN(x)} ${fmtN(y)}`).join('L') + 'Z');
      }
    }
    return parts.join('');
  }

  return { separate, layerMasks, pixelate, unpixelate, pixelPath, colorName, toHex, fromHex, labOf, EMPTY, palettes: PALETTES };
})();

if (typeof module !== 'undefined') module.exports = Colors;
