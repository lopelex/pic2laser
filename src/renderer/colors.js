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
 * Läuft im Pipeline-Worker; ohne DOM-Abhängigkeiten.
 */
const Colors = (() => {
  const EMPTY = 255; // Label: transparent / freigestellt / weggelassen
  const BITS = 6; // Auflösung des Histogramms je Kanal
  const SHIFT = 8 - BITS;
  const BINS = 1 << (3 * BITS);
  const AUTO_MAX = 10;
  const MAX_COLORS = 24;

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

  /** Kopie des Bildes in Graustufen (Alpha bleibt). */
  function grayImage(rgba) {
    const out = new Uint8ClampedArray(rgba.length);
    for (let i = 0; i < rgba.length; i += 4) {
      const v = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
      out[i] = out[i + 1] = out[i + 2] = v;
      out[i + 3] = rgba[i + 3];
    }
    return out;
  }

  /* ---------------- Histogramm und k-Means ---------------- */

  const binKey = (r, g, b) => ((r >> SHIFT) << (2 * BITS)) | ((g >> SHIFT) << BITS) | (b >> SHIFT);

  /** Belegte Fächer: mittlere Farbe (RGB), Lab und Gewicht. opaque: Pixel, die zählen. */
  function histogram(rgba, opaque) {
    const cnt = new Uint32Array(BINS);
    const sum = new Float64Array(BINS * 3);
    for (let p = 0, i = 0; p < opaque.length; p++, i += 4) {
      if (!opaque[p]) continue;
      const k = binKey(rgba[i], rgba[i + 1], rgba[i + 2]);
      cnt[k]++;
      sum[k * 3] += rgba[i]; sum[k * 3 + 1] += rgba[i + 1]; sum[k * 3 + 2] += rgba[i + 2];
    }
    const keys = [];
    for (let k = 0; k < BINS; k++) if (cnt[k]) keys.push(k);
    const n = keys.length;
    const rgb = new Float32Array(n * 3), lab = new Float32Array(n * 3), wt = new Float64Array(n);
    let total = 0;
    for (let j = 0; j < n; j++) {
      const k = keys[j], c = cnt[k];
      const r = sum[k * 3] / c, g = sum[k * 3 + 1] / c, b = sum[k * 3 + 2] / c;
      rgb[j * 3] = r; rgb[j * 3 + 1] = g; rgb[j * 3 + 2] = b;
      const L = labOf(r, g, b);
      lab[j * 3] = L[0]; lab[j * 3 + 1] = L[1]; lab[j * 3 + 2] = L[2];
      wt[j] = c;
      total += c;
    }
    return { keys, n, rgb, lab, wt, total };
  }

  /** Gewichtetes k-Means (Lloyd) mit festen Startzentren; liefert Zentren (Lab) und Zuordnung. */
  function kmeans(H, init, maxIter = 40) {
    const k = init.length;
    const cen = init.map((c) => c.slice());
    const asg = new Int32Array(H.n).fill(-1);
    for (let it = 0; it < maxIter; it++) {
      let changed = 0;
      for (let j = 0; j < H.n; j++) {
        const L = H.lab[j * 3], A = H.lab[j * 3 + 1], B = H.lab[j * 3 + 2];
        let best = 0, bd = Infinity;
        for (let c = 0; c < k; c++) {
          const q = cen[c];
          const d = (L - q[0]) ** 2 + (A - q[1]) ** 2 + (B - q[2]) ** 2;
          if (d < bd) { bd = d; best = c; }
        }
        if (asg[j] !== best) { asg[j] = best; changed++; }
      }
      const acc = Array.from({ length: k }, () => [0, 0, 0, 0]);
      for (let j = 0; j < H.n; j++) {
        const a = acc[asg[j]], w = H.wt[j];
        a[0] += H.lab[j * 3] * w; a[1] += H.lab[j * 3 + 1] * w; a[2] += H.lab[j * 3 + 2] * w; a[3] += w;
      }
      for (let c = 0; c < k; c++) if (acc[c][3] > 0) cen[c] = [acc[c][0] / acc[c][3], acc[c][1] / acc[c][3], acc[c][2] / acc[c][3]];
      if (!changed) break;
    }
    // mittlere Farbe (RGB) je Zentrum – Kantenglättung mischt im RGB-Raum, nicht in Lab
    const acc = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let j = 0; j < H.n; j++) {
      const a = acc[asg[j]], w = H.wt[j];
      a[0] += H.rgb[j * 3] * w; a[1] += H.rgb[j * 3 + 1] * w; a[2] += H.rgb[j * 3 + 2] * w; a[3] += w;
    }
    const rgb = acc.map((a, c) => (a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : labToApproxRgb(cen[c])));
    return { cen, asg, rgb };
  }

  /** Nächstes Startzentrum (k-Means++ ohne Zufall): größtes Gewicht · Abstand² zu den bisherigen Zentren. */
  function nextSeed(H, cen) {
    let best = -1, bs = -1;
    for (let j = 0; j < H.n; j++) {
      const L = H.lab[j * 3], A = H.lab[j * 3 + 1], B = H.lab[j * 3 + 2];
      let bd = Infinity;
      for (const q of cen) bd = Math.min(bd, (L - q[0]) ** 2 + (A - q[1]) ** 2 + (B - q[2]) ** 2);
      const sc = Math.sqrt(H.wt[j]) * bd;
      if (sc > bs) { bs = sc; best = j; }
    }
    return best < 0 ? null : [H.lab[best * 3], H.lab[best * 3 + 1], H.lab[best * 3 + 2]];
  }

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
   * q, a, b: { rgb, lab }
   */
  function isBlend(q, a, b) {
    return segDist2(q.rgb, a.rgb, b.rgb) <= Math.max(14 * 14, 0.015 * dist2(a.rgb, b.rgb))
      || segDist2(q.lab, a.lab, b.lab) <= Math.max(36, 0.04 * dist2(a.lab, b.lab));
  }

  /**
   * Anteil der Pixel, die weder nah an einer Farbe noch an einer Mischung zweier Farben liegen
   * (Mischungen entstehen an kantengeglätteten Rändern und zählen nicht als eigene Farbe).
   */
  function unexplained(H, { cen, rgb }, tol) {
    const t2 = tol * tol;
    let miss = 0;
    for (let j = 0; j < H.n; j++) {
      const p = [H.lab[j * 3], H.lab[j * 3 + 1], H.lab[j * 3 + 2]];
      const q = [H.rgb[j * 3], H.rgb[j * 3 + 1], H.rgb[j * 3 + 2]];
      let ok = false;
      for (let a = 0; a < cen.length && !ok; a++) {
        if (dist2(p, cen[a]) <= t2) ok = true;
        for (let b = a + 1; b < cen.length && !ok; b++) {
          if (isBlend({ rgb: q, lab: p }, { rgb: rgb[a], lab: cen[a] }, { rgb: rgb[b], lab: cen[b] })) ok = true;
        }
      }
      if (!ok) miss += H.wt[j];
    }
    return miss / H.total;
  }

  /**
   * k-Means mit fester oder automatischer Farbanzahl. must: Lab-Farben erkannter Schrift (nach Gewicht
   * absteigend) – bei automatischer Anzahl bekommt jede eine eigene Farbe, wenn keine nahe genug liegt
   * (einheitliche Schrift sähe sonst wie eine Kantenmischung zweier anderer Farben aus).
   */
  function cluster(H, count, must = []) {
    const first = (() => {
      let best = 0;
      for (let j = 1; j < H.n; j++) if (H.wt[j] > H.wt[best]) best = j;
      return [H.lab[best * 3], H.lab[best * 3 + 1], H.lab[best * 3 + 2]];
    })();
    const want = count > 0 ? Math.min(count, H.n, MAX_COLORS) : Math.min(AUTO_MAX, H.n);
    let res = kmeans(H, [first]);
    for (let k = 2; k <= want; k++) {
      if (count <= 0 && unexplained(H, res, 10) < 0.001) break;
      const seed = nextSeed(H, res.cen);
      if (!seed) break;
      res = kmeans(H, [...res.cen, seed]);
    }
    if (count <= 0) {
      for (const m of must) {
        if (res.cen.length >= AUTO_MAX) break;
        if (res.cen.every((q) => dist2(m, q) > 10 * 10)) res = kmeans(H, [...res.cen, m.slice()]);
      }
    }
    return res;
  }

  /* ---------------- Label-Bild ---------------- */

  /** Mehrheitsfilter 3 × 3: Pixel übernimmt die häufigste Nachbarfarbe, wenn sie häufiger ist als die eigene. */
  function majority(labels, w, h, passes) {
    let src = labels;
    let dst = new Uint8Array(labels.length);
    const nb = new Uint8Array(9);
    for (let pass = 0; pass < passes; pass++) {
      let changed = 0;
      for (let y = 0; y < h; y++) {
        const y0 = y > 0 ? y - 1 : y, y1 = y < h - 1 ? y + 1 : y;
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const c = src[i];
          const x0 = x > 0 ? x - 1 : x, x1 = x < w - 1 ? x + 1 : x;
          nb[0] = src[y0 * w + x0]; nb[1] = src[y0 * w + x]; nb[2] = src[y0 * w + x1];
          nb[3] = src[y * w + x0]; nb[4] = c; nb[5] = src[y * w + x1];
          nb[6] = src[y1 * w + x0]; nb[7] = src[y1 * w + x]; nb[8] = src[y1 * w + x1];
          let same = true;
          for (let k = 0; k < 9; k++) if (nb[k] !== c) { same = false; break; }
          if (same) { dst[i] = c; continue; }
          let own = 0;
          for (let k = 0; k < 9; k++) if (nb[k] === c) own++;
          let best = c, bc = own;
          for (let a = 0; a < 9; a++) {
            const v = nb[a];
            if (v === c || v === best) continue;
            let n = 0;
            for (let k = 0; k < 9; k++) if (nb[k] === v) n++;
            if (n > bc) { bc = n; best = v; }
          }
          dst[i] = best;
          if (best !== c) changed++;
        }
      }
      [src, dst] = [dst, src];
      if (!changed) break;
    }
    if (src !== labels) labels.set(src);
    return labels;
  }

  /**
   * Zusammenhängende Flächen unter minPx Pixeln der Nachbarfarbe mit der längsten gemeinsamen
   * Grenze zuschlagen (4er-Nachbarschaft). Auch kleine Lücken (EMPTY) werden gefüllt.
   */
  function removeSmall(labels, w, h, minPx) {
    if (!(minPx >= 2)) return labels;
    const n = w * h;
    const comp = new Int32Array(n).fill(-1);
    const stack = new Int32Array(n);
    const starts = [], sizes = [];
    for (let s = 0; s < n; s++) {
      if (comp[s] >= 0) continue;
      const id = starts.length, lab = labels[s];
      let sp = 0, size = 0;
      stack[sp++] = s; comp[s] = id;
      while (sp) {
        const i = stack[--sp];
        size++;
        const x = i % w;
        if (x > 0 && comp[i - 1] < 0 && labels[i - 1] === lab) { comp[i - 1] = id; stack[sp++] = i - 1; }
        if (x < w - 1 && comp[i + 1] < 0 && labels[i + 1] === lab) { comp[i + 1] = id; stack[sp++] = i + 1; }
        if (i >= w && comp[i - w] < 0 && labels[i - w] === lab) { comp[i - w] = id; stack[sp++] = i - w; }
        if (i < n - w && comp[i + w] < 0 && labels[i + w] === lab) { comp[i + w] = id; stack[sp++] = i + w; }
      }
      starts.push(s); sizes.push(size);
    }
    const small = [];
    for (let id = 0; id < sizes.length; id++) if (sizes[id] < minPx) small.push(id);
    if (!small.length) return labels;
    small.sort((a, b) => sizes[a] - sizes[b]);
    // erneut fluten (inzwischen zugeschlagene Nachbarn können die Fläche vergrößert haben)
    const seen = new Int32Array(n);
    const count = new Float64Array(256);
    const list = new Int32Array(n);
    let stamp = 0;
    for (const id of small) {
      const s = starts[id], lab = labels[s];
      stamp++;
      let sp = 0, cnt = 0;
      stack[sp++] = s; seen[s] = stamp;
      count.fill(0);
      while (sp && cnt < minPx) {
        const i = stack[--sp];
        list[cnt++] = i;
        const x = i % w;
        const visit = (j) => {
          if (labels[j] === lab) {
            if (seen[j] !== stamp) { seen[j] = stamp; stack[sp++] = j; }
          } else count[labels[j]]++;
        };
        if (x > 0) visit(i - 1);
        if (x < w - 1) visit(i + 1);
        if (i >= w) visit(i - w);
        if (i < n - w) visit(i + w);
      }
      if (cnt >= minPx || sp) continue; // inzwischen groß genug
      let best = -1, bc = 0;
      for (let v = 0; v < 256; v++) if (count[v] > bc) { bc = count[v]; best = v; }
      if (best < 0) continue; // ganzes Bild eine Fläche
      for (let k = 0; k < cnt; k++) labels[list[k]] = best;
    }
    return labels;
  }

  /* ---------------- Zerlegen ---------------- */

  /**
   * Zerlegt das Bild in Farbflächen.
   * rgba: Pixel (auf Weiß), opaque: 1 = Pixel zählt (nicht transparent/freigestellt)
   * opts: { count (0 = Auto), palette ('image'|'gray'|'brother'), smoothPasses, minAreaPx, skipBg,
   *         edits: [{ from: '#rrggbb', to?: '#rrggbb', off?: bool, into?: '#rrggbb' }],
   *         keep: Uint8Array|null – Pixel, die Glätten und Kleinstflächen nicht verändern,
   *         textColors: [{ rgb, weight }] – Farben erkannter Schrift (siehe cluster) }
   * Ergebnis: { labels (Uint8Array, EMPTY = leer), layers: [{ label, rgb, hex, name, thread, from, merged, area, off, edited }] }
   * – Ebenen von unten (größte Fläche) nach oben.
   */
  function separate(rgba, opaque, w, h, opts = {}) {
    const n = w * h;
    // Graustufen: schon vor der Farbtrennung in Grau rechnen – die Stufen folgen der Helligkeit
    const gray = opts.palette === 'gray';
    if (gray) rgba = grayImage(rgba);
    const nameOf = gray ? grayName : colorName;
    const labels = new Uint8Array(n).fill(EMPTY);
    const H = histogram(rgba, opaque);
    if (!H.n) return { labels, layers: [] };

    // Schriftfarben als feste Zentren – bei Graustufen ebenfalls in Grau (sonst ein farbiges Zentrum ohne Pixel)
    const must = (opts.textColors || []).slice().sort((a, b) => b.weight - a.weight).map((t) => labOf(...(gray ? toGray(t.rgb) : t.rgb)));
    const { cen, rgb: cenRgb } = cluster(H, Math.round(Number(opts.count) || 0), must);
    const k = cen.length;
    // Anzeige- und Ausgabefarbe: Mittelwert der zugehörigen Pixel (RGB), nicht die Lab-Rückrechnung
    const meanRgb = () => {
      const acc = Array.from({ length: k }, () => [0, 0, 0, 0]);
      for (let j = 0; j < H.n; j++) {
        let best = 0, bd = Infinity;
        const p = [H.lab[j * 3], H.lab[j * 3 + 1], H.lab[j * 3 + 2]];
        for (let c = 0; c < k; c++) { const d = dist2(p, cen[c]); if (d < bd) { bd = d; best = c; } }
        const a = acc[best], wgt = H.wt[j];
        a[0] += H.rgb[j * 3] * wgt; a[1] += H.rgb[j * 3 + 1] * wgt; a[2] += H.rgb[j * 3 + 2] * wgt; a[3] += wgt;
      }
      return acc.map((a, c) => (a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : labToApproxRgb(cen[c])));
    };

    // Zuordnung Fach → Farbe über eine Tabelle (je Fach einmal rechnen)
    const binLabel = new Uint8Array(BINS).fill(EMPTY);
    const assignBins = (alive) => {
      for (let j = 0; j < H.n; j++) {
        const p = [H.lab[j * 3], H.lab[j * 3 + 1], H.lab[j * 3 + 2]];
        let best = EMPTY, bd = Infinity;
        for (let c = 0; c < k; c++) {
          if (!alive[c]) continue;
          const d = dist2(p, cen[c]);
          if (d < bd) { bd = d; best = c; }
        }
        binLabel[H.keys[j]] = best;
      }
    };
    const paint = () => {
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        labels[p] = opaque[p] ? binLabel[binKey(rgba[i], rgba[i + 1], rgba[i + 2])] : EMPTY;
      }
    };
    let alive = new Array(k).fill(true);
    assignBins(alive);
    paint();

    // Mischfarben an Kanten auflösen: Farbe liegt zwischen zwei anderen und besteht fast nur aus Rand
    if (k >= 3) {
      const area = new Float64Array(k), edge = new Float64Array(k), text = new Float64Array(k);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x, c = labels[i];
          if (c === EMPTY) continue;
          area[c]++;
          if (opts.keep && opts.keep[i]) text[c]++;
          if ((x > 0 && labels[i - 1] !== c) || (x < w - 1 && labels[i + 1] !== c)
            || (y > 0 && labels[i - w] !== c) || (y < h - 1 && labels[i + w] !== c)) edge[c]++;
        }
      }
      const total = area.reduce((a, b) => a + b, 0) || 1;
      let any = false;
      for (let c = 0; c < k; c++) {
        if (!area[c] || edge[c] / area[c] < 0.5 || area[c] / total > 0.15) continue;
        // überwiegend erkannte Schrift: eine echte Farbe, auch wenn dünne Buchstaben fast nur Rand sind
        if (text[c] >= area[c] * 0.3) continue;
        let blend = false;
        for (let a = 0; a < k && !blend; a++) {
          if (a === c || !alive[a]) continue;
          for (let b = a + 1; b < k && !blend; b++) {
            if (b === c || !alive[b]) continue;
            if (isBlend({ rgb: cenRgb[c], lab: cen[c] }, { rgb: cenRgb[a], lab: cen[a] }, { rgb: cenRgb[b], lab: cen[b] })) blend = true;
          }
        }
        if (blend) { alive[c] = false; any = true; }
      }
      if (any) { assignBins(alive); paint(); }
    }

    // Hintergrund: die Farbe, die am Bildrand überwiegt – nur ihre mit dem Rand verbundene Fläche
    // entfällt; dieselbe Farbe innerhalb des Motivs (z. B. weiße Schrift im Logo) bleibt erhalten.
    // Vor den Bearbeitungen, damit Zusammenführen oder Umfärben den Hintergrund nicht verschiebt
    if (opts.skipBg) {
      const border = new Float64Array(256);
      let borderTotal = 0;
      const edgePx = [];
      for (let x = 0; x < w; x++) { edgePx.push(x); if (h > 1) edgePx.push((h - 1) * w + x); }
      for (let y = 1; y < h - 1; y++) { edgePx.push(y * w); if (w > 1) edgePx.push(y * w + w - 1); }
      for (const p of edgePx) { border[labels[p]]++; borderTotal++; }
      let bgLabel = -1, bb = 0;
      for (let c = 0; c < k; c++) if (border[c] > bb) { bb = border[c]; bgLabel = c; }
      if (bgLabel >= 0 && bb >= 0.4 * borderTotal) {
        const stack = [];
        for (const p of edgePx) if (labels[p] === bgLabel) { labels[p] = EMPTY; stack.push(p); }
        while (stack.length) {
          const i = stack.pop();
          const x = i % w;
          if (x > 0 && labels[i - 1] === bgLabel) { labels[i - 1] = EMPTY; stack.push(i - 1); }
          if (x < w - 1 && labels[i + 1] === bgLabel) { labels[i + 1] = EMPTY; stack.push(i + 1); }
          if (i >= w && labels[i - w] === bgLabel) { labels[i - w] = EMPTY; stack.push(i - w); }
          if (i < n - w && labels[i + w] === bgLabel) { labels[i + w] = EMPTY; stack.push(i + w); }
        }
      }
    }

    // Farben (Mittelwert) und Herkunft (für Bearbeitungen) je Zentrum
    let rgbs = meanRgb();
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
      for (let p = 0; p < n; p++) if (labels[p] !== EMPTY) labels[p] = remap[labels[p]];
    }

    // Glätten und Kleinstflächen
    // (Pixel in opts.keep – erkannte Schrift – behalten ihre Farbe)
    const kept = opts.keep ? labels.slice() : null;
    if (opts.smoothPasses > 0) majority(labels, w, h, Math.min(12, Math.round(opts.smoothPasses)));
    if (opts.minAreaPx > 0) removeSmall(labels, w, h, opts.minAreaPx);
    if (kept) for (let p = 0; p < n; p++) if (opts.keep[p]) labels[p] = kept[p];

    const area = new Float64Array(256);
    for (let p = 0; p < n; p++) area[labels[p]]++;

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
    return { labels, layers };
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
    const above = new Uint8Array(n); // Pixel der Ebenen darüber
    const masks = new Array(vis.length);
    for (let li = vis.length - 1; li >= 0; li--) {
      const lab = vis[li].label;
      let m = new Uint8Array(n);
      for (let p = 0; p < n; p++) if (labels[p] === lab) m[p] = 1;
      const own = m;
      if (overlapPx > 0 && li < vis.length - 1) {
        const grown = dilate(own, w, h, overlapPx);
        m = new Uint8Array(n);
        for (let p = 0; p < n; p++) m[p] = own[p] || (grown[p] && above[p]) ? 1 : 0;
      }
      for (let p = 0; p < n; p++) if (own[p]) above[p] = 1;
      masks[li] = m;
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
