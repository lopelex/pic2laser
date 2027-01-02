'use strict';

/**
 * Bildverarbeitung: Bitmap -> Graustufen -> Anpassungen -> Binärbild (1 = schwarz/gravieren).
 */
const Processing = (() => {
  const MAX_PIXELS = 36e6; // Schutz gegen zu große Arbeitsbilder

  /** Zielgröße des Arbeitsbildes in Pixeln. */
  function targetSize(srcW, srcH, s) {
    let w;
    if (s.mode === 'dither' || s.mode === 'relief' || s.mode === 'sine' || s.mode === 'art') {
      w = Math.round((s.widthMm / 25.4) * s.dpi);
    } else {
      const longSide = Math.max(srcW, srcH);
      const scale = Math.min(s.workRes / longSide, 4); // max. 4-fach hochskalieren
      w = Math.round(srcW * scale);
    }
    w = Math.max(1, w);
    let h = Math.max(1, Math.round((w * srcH) / srcW));
    const maxPixels = s.maxMegapixels ? s.maxMegapixels * 1e6 : MAX_PIXELS; // je nach Arbeitsspeicher
    if (w * h > maxPixels) {
      const f = Math.sqrt(maxPixels / (w * h));
      w = Math.max(1, Math.floor(w * f));
      h = Math.max(1, Math.floor(h * f));
    }
    return { w, h };
  }

  /** Zeichnet die Quelle skaliert (weißer Hintergrund) und liefert Graustufen 0..255 als Float32Array. */
  /** Farbpixel (RGBA) des Bildes in w × h, auf Weiß gezeichnet. */
  function rgbaOf(bitmap, w, h) {
    const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  }

  /** Quelle auf Weiß in w × h zeichnen (mit Weichzeichnen) und die RGBA-Pixel liefern. */
  function drawSource(bitmap, w, h, s) {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (s.blur > 0) {
      // Weichzeichner relativ zur Bildbreite, damit er unabhängig von der Auflösung wirkt.
      // Erst auf weißen Grund skalieren, dann mit über den Rand gezogenen Randpixeln weichzeichnen –
      // sonst mischt der Filter am Bildrand Transparenz ein und der Rand wird heller.
      const radius = (s.blur * w) / 1000;
      const m = Math.ceil(radius * 3) + 1;
      const pad = new OffscreenCanvas(w + 2 * m, h + 2 * m);
      const pctx = pad.getContext('2d');
      pctx.imageSmoothingEnabled = false; // Randstreifen exakt verlängern, ohne Nachbarzeilen einzumischen
      const base = new OffscreenCanvas(w, h);
      const bctx = base.getContext('2d');
      bctx.fillStyle = '#fff';
      bctx.fillRect(0, 0, w, h);
      bctx.imageSmoothingEnabled = true;
      bctx.imageSmoothingQuality = 'high';
      bctx.drawImage(bitmap, 0, 0, w, h);
      pctx.drawImage(base, 0, 0, w, h, m, m, w, h);
      // Ränder spiegeln nicht nötig – Randpixel strecken reicht für den Weichzeichner
      pctx.drawImage(base, 0, 0, w, 1, m, 0, w, m);
      pctx.drawImage(base, 0, h - 1, w, 1, m, m + h, w, m);
      pctx.drawImage(pad, m, 0, 1, h + 2 * m, 0, 0, m, h + 2 * m);
      pctx.drawImage(pad, m + w - 1, 0, 1, h + 2 * m, m + w, 0, m, h + 2 * m);
      ctx.filter = `blur(${radius}px)`;
      ctx.drawImage(pad, -m, -m);
      ctx.filter = 'none';
    } else {
      ctx.drawImage(bitmap, 0, 0, w, h);
    }

    return ctx.getImageData(0, 0, w, h).data;
  }

  function toGray(bitmap, w, h, s) {
    return grayOf(drawSource(bitmap, w, h, s));
  }

  /** Helligkeit 0..255 der RGBA-Pixel als Float32Array. */
  function grayOf(data) {
    const gray = new Float32Array(data.length >> 2);
    for (let i = 0, p = 0; p < gray.length; i += 4, p++) {
      gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return gray;
  }

  function sharpen(gray, w, h, amount) {
    if (amount <= 0) return gray;
    const out = new Float32Array(gray.length);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const up = y > 0 ? row - w : row;
      const down = y < h - 1 ? row + w : row;
      // Werte links/Mitte/rechts wandern mit – je Pixel nur drei neue Zugriffe
      let l = gray[row], c = l;
      for (let x = 0; x < w; x++) {
        const r = x < w - 1 ? gray[row + x + 1] : c;
        const lap = 4 * c - gray[up + x] - gray[down + x] - l - r;
        out[row + x] = c + amount * lap;
        l = c;
        c = r;
      }
    }
    return out;
  }

  /** Helligkeit, Kontrast, Gamma, Invertieren. Ergebnis auf 0..255 begrenzt. */
  function adjustLut(s) {
    const b = s.brightness * 2.55;
    const c = s.contrast * 2.55;
    const cf = (259 * (c + 255)) / (255 * (259 - c));
    const invGamma = 1 / s.gamma;
    const lut = new Float32Array(256);
    for (let v = 0; v < 256; v++) {
      let x = v + b;
      x = cf * (x - 128) + 128;
      x = Math.min(255, Math.max(0, x));
      x = 255 * Math.pow(x / 255, invGamma);
      if (s.invert) x = 255 - x;
      lut[v] = x;
    }
    return lut;
  }

  /** Anpassungen auf ein Graustufenbild; into: Zielpuffer (darf gray selbst sein, spart Speicher). */
  function adjust(gray, s, into = null) {
    const lut = adjustLut(s);
    const out = into || new Float32Array(gray.length);
    if (lut.every((v, i) => v === i)) {
      // Kennlinie ohne Wirkung (Grundeinstellung): die Interpolation liefert genau den Eingangswert
      for (let i = 0; i < gray.length; i++) {
        const v = gray[i];
        out[i] = v <= 0 ? 0 : v >= 255 ? 255 : v;
      }
      return out;
    }
    const slope = new Float64Array(256); // Unterschied zum nächsten Wert der Kennlinie
    for (let v = 0; v < 255; v++) slope[v] = lut[v + 1] - lut[v];
    for (let i = 0; i < gray.length; i++) {
      const v = gray[i];
      const vi = v <= 0 ? 0 : v >= 255 ? 255 : v;
      const lo = vi | 0;
      out[i] = lut[lo] + slope[lo] * (vi - lo);
    }
    return out;
  }

  /** Otsu-Schwellwert auf dem angepassten Graustufenbild. */
  function otsu(gray) {
    const hist = new Float64Array(256);
    for (let i = 0; i < gray.length; i++) hist[Math.max(0, Math.min(255, gray[i] | 0))]++;
    const total = gray.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sumB = 0, wB = 0, best = 0, bestT = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; bestT = t; }
    }
    return Math.max(1, Math.min(254, bestT));
  }

  function threshold(gray, t) {
    const out = new Uint8Array(gray.length);
    for (let i = 0; i < gray.length; i++) out[i] = gray[i] < t ? 1 : 0;
    return out;
  }

  const KERNELS = {
    floyd: { div: 16, k: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]] },
    atkinson: { div: 8, k: [[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]] },
    jarvis: {
      div: 48,
      k: [[1, 0, 7], [2, 0, 5], [-2, 1, 3], [-1, 1, 5], [0, 1, 7], [1, 1, 5], [2, 1, 3],
          [-2, 2, 1], [-1, 2, 3], [0, 2, 5], [1, 2, 3], [2, 2, 1]],
    },
    stucki: {
      div: 42,
      k: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2],
          [-2, 2, 1], [-1, 2, 2], [0, 2, 4], [1, 2, 2], [2, 2, 1]],
    },
  };

  /** Fehlerdiffusion mit Serpentinen-Durchlauf (weniger Artefakte). */
  function errorDiffusion(gray, w, h, algo) {
    if (algo === 'floyd') return floydSteinberg(gray, w, h);
    const { div, k } = KERNELS[algo];
    // Kernel als flache Typed Arrays (schneller als verschachtelte JS-Arrays)
    const n = k.length;
    const kdx = new Int32Array(n), kdy = new Int32Array(n), kw = new Float64Array(n);
    for (let j = 0; j < n; j++) { kdx[j] = k[j][0]; kdy[j] = k[j][1]; kw[j] = k[j][2]; }
    // Index-Versatz je Nachbar für beide Laufrichtungen (Innenbereich ohne Randprüfung)
    const offL = new Int32Array(n), offR = new Int32Array(n);
    let reach = 0;
    for (let j = 0; j < n; j++) {
      offL[j] = kdy[j] * w + kdx[j];
      offR[j] = kdy[j] * w - kdx[j];
      reach = Math.max(reach, Math.abs(kdx[j]), kdy[j]);
    }
    const buf = new Float32Array(gray);
    const out = new Uint8Array(gray.length);
    for (let y = 0; y < h; y++) {
      const ltr = (y & 1) === 0;
      const sx = ltr ? 1 : -1;
      const off = ltr ? offL : offR;
      const row = y * w;
      const inner = y < h - reach;
      for (let i = 0; i < w; i++) {
        const x = ltr ? i : w - 1 - i;
        const idx = row + x;
        const old = buf[idx];
        const black = old < 128;
        out[idx] = black ? 1 : 0;
        const err = old - (black ? 0 : 255);
        if (err === 0) continue;
        if (inner && x >= reach && x < w - reach) {
          for (let j = 0; j < n; j++) buf[idx + off[j]] += (err * kw[j]) / div;
          continue;
        }
        for (let j = 0; j < n; j++) {
          const nx = x + sx * kdx[j];
          const ny = y + kdy[j];
          if (nx < 0 || nx >= w || ny >= h) continue;
          buf[ny * w + nx] += (err * kw[j]) / div;
        }
      }
    }
    return out;
  }

  /**
   * Floyd-Steinberg (7/3/5/1 Sechzehntel, Serpentinen): gleiche Rechnung wie die allgemeine
   * Fehlerdiffusion, aber nur mit zwei Zeilen Zwischenspeicher. Jede Summe wird wie dort auf
   * Float32 gerundet – das Ergebnis ist bitgleich. Die Zeilen haben links und rechts ein Randfeld,
   * das den Fehler außerhalb des Bildes aufnimmt.
   */
  function floydSteinberg(gray, w, h) {
    const fround = Math.fround;
    const out = new Uint8Array(w * h);
    let next = new Float32Array(w + 2); // Zeile darunter: Bildwert + bisher verteilter Fehler
    for (let x = 0; x < w && h > 0; x++) next[x + 1] = gray[x];
    let cur = new Float32Array(w + 2);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const t = cur; cur = next; next = t;
      if (y < h - 1) for (let x = 0, p = row + w; x < w; x++, p++) next[x + 1] = gray[p];
      else next.fill(0);
      const ltr = (y & 1) === 0;
      const sx = ltr ? 1 : -1;
      let x = ltr ? 1 : w; // Feld im Zeilenpuffer (mit Randfeld)
      let old = cur[x];
      for (let i = 0; i < w; i++, x += sx) {
        const black = old < 128;
        out[row + x - 1] = black ? 1 : 0;
        const err = old - (black ? 0 : 255);
        next[x - sx] += err * 0.1875;
        next[x] += err * 0.3125;
        next[x + sx] += err * 0.0625;
        old = fround(cur[x + sx] + err * 0.4375);
      }
    }
    return out;
  }

  const BAYER8 = (() => {
    const m = [[0]];
    let size = 1;
    let mat = m;
    while (size < 8) {
      const n = size * 2;
      const next = Array.from({ length: n }, () => new Array(n));
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const v = mat[y][x] * 4;
          next[y][x] = v;
          next[y][x + size] = v + 2;
          next[y + size][x] = v + 3;
          next[y + size][x + size] = v + 1;
        }
      }
      mat = next;
      size = n;
    }
    return mat;
  })();

  function ordered(gray, w, h) {
    const out = new Uint8Array(gray.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = ((BAYER8[y & 7][x & 7] + 0.5) / 64) * 255;
        out[y * w + x] = gray[y * w + x] < t ? 1 : 0;
      }
    }
    return out;
  }

  /** Graustufen (0 = schwarz) mit dem gewählten Verfahren in ein Binärbild wandeln (1 = schwarz). */
  function ditherGray(gray, w, h, algo) {
    if (algo === 'threshold') return threshold(gray, 128);
    if (algo === 'ordered') return ordered(gray, w, h);
    return errorDiffusion(gray, w, h, KERNELS[algo] ? algo : 'floyd');
  }

  /** Transparente Pixel der Quelle auf Weiß ziehen (nach adjust, also auch nach dem Invertieren). */
  function whitenTransparent(gray, bitmap, w, h) {
    whiten(gray, maskAlpha(bitmap, w, h));
  }

  /** Graustufen dort auf Weiß ziehen, wo die Deckung alpha (0..1) unter 1 liegt. */
  function whiten(gray, alpha) {
    for (let i = 0; i < gray.length; i++) {
      const a = alpha[i];
      if (a < 1) gray[i] = gray[i] * a + 255 * (1 - a);
    }
  }

  /** Liest den Alphakanal einer Maske in Zielgröße (0..1). */
  function maskAlpha(maskCanvas, w, h) {
    const c = new OffscreenCanvas(w, h);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(maskCanvas, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const a = new Float32Array(w * h);
    for (let i = 0, p = 0; p < a.length; i += 4, p++) a[p] = d[i + 3] / 255;
    return a;
  }

  /**
   * Euklidische Distanztransformation (exakt), als QUADRIERTER Abstand (px²) jedes Pixels
   * zum nächsten Pixel mit set[i] === want (Standard 1). Kein Pixel gesetzt → Infinity.
   * Schritt 1 (spaltenweise, nach Meijster) läuft zeilenweise über den Speicher und ist
   * damit cachefreundlich; Schritt 2 ist die untere Parabel-Hülle nach Felzenszwalb je Zeile.
   * Zeilen ohne endlichen Wert werden übersprungen.
   * maxDist: Abstände bis maxDist sind exakt, größere nur „größer als maxDist“ (deutlich schneller,
   * wenn nur ein Radius-Vergleich gebraucht wird).
   */
  function distanceTransformSq(set, w, h, want = 1, maxDist = Infinity) {
    const INF = Infinity;
    const g = new Float32Array(w * h); // erst senkrechter Abstand, am Ende quadrierter Abstand
    // senkrechter Abstand: von oben nach unten, dann von unten nach oben
    const on = want === 1;
    for (let x = 0; x < w; x++) g[x] = (set[x] !== 0) === on ? 0 : INF;
    for (let y = 1; y < h; y++) {
      const row = y * w, prev = row - w;
      for (let x = 0; x < w; x++) g[row + x] = (set[row + x] !== 0) === on ? 0 : g[prev + x] + 1;
    }
    for (let y = h - 2; y >= 0; y--) {
      const row = y * w, next = row + w;
      for (let x = 0; x < w; x++) {
        const below = g[next + x] + 1;
        if (below < g[row + x]) g[row + x] = below;
      }
    }

    const f = new Float64Array(w);
    const v = new Int32Array(w);
    const z = new Float64Array(w + 1);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      // Zeile in Abschnitte zwischen gesetzten Pixeln (Abstand 0) teilen: Über ein gesetztes Pixel
      // hinweg ist nie etwas näher, jeder Abschnitt (samt seinen Endpixeln) steht also für sich
      for (let from = 0; from < w;) {
        if (g[row + from] === 0 && (from + 1 === w || g[row + from + 1] === 0)) { from++; continue; }
        let to = from + 1;
        while (to < w && g[row + to] !== 0) to++;
        hull(g, row, from, Math.min(w - 1, to), maxDist, f, v, z);
        from = to;
      }
    }
    return g;
  }

  /** Untere Parabel-Hülle für die Pixel from..to einer Zeile (siehe distanceTransformSq). */
  function hull(g, row, from, to, maxDist, f, v, z) {
    const INF = Infinity;
    // nur Parabeln mit endlichem Scheitel in die Hülle aufnehmen
    let k = -1;
    for (let q = from; q <= to; q++) {
      const gq = g[row + q];
      if (!(gq <= maxDist) || gq === INF) continue; // Infinity (unerreichbar) und NaN auslassen – sonst Endlosschleife
      const fq = gq * gq;
      f[q] = fq;
      if (k < 0) {
        k = 0; v[0] = q; z[0] = -INF; z[1] = INF;
        continue;
      }
      let s0;
      for (;;) { // endet spätestens bei k = 0, weil z[0] = -Infinity
        const r = v[k];
        s0 = (fq + q * q - (f[r] + r * r)) / (2 * q - 2 * r);
        if (s0 > z[k]) break;
        k--;
      }
      k++;
      v[k] = q; z[k] = s0; z[k + 1] = INF;
    }
    if (k < 0) {
      for (let q = from; q <= to; q++) g[row + q] = INF;
      return;
    }
    k = 0;
    for (let q = from; q <= to; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      g[row + q] = (q - r) * (q - r) + f[r];
    }
  }

  /**
   * Welche Pixel liegen höchstens r Pixel (euklidisch, r > 0) von einem Pixel mit set[i] === want
   * entfernt (1 = ja)? Gleiches Ergebnis wie der Vergleich distanceTransformSq(…) <= r², aber ohne
   * Parabel-Hülle: Ein Pixel im senkrechten Abstand d deckt in einer Zeile die halbe Breite der
   * Kreisscheibe in dieser Höhe ab. Bei ruhigen Bildern werden ganze waagrechte Abschnitte
   * verbreitert (coverByRuns), bei sehr vielen Abschnitten (Rauschen) zählt jedes Pixel (coverByPixels).
   */
  function withinRadius(set, w, h, r, want) {
    const n = w * h;
    const out = new Uint8Array(n);
    const r2 = r * r;
    if (!(r <= 4000)) { // riesiger Radius: Tabelle und 16-Bit-Abstände reichen nicht
      const d2 = distanceTransformSq(set, w, h, want, r);
      for (let i = 0; i < n; i++) out[i] = d2[i] <= r2 ? 1 : 0;
      return out;
    }
    const cap = Math.floor(r) + 1; // senkrechter Abstand „zu weit weg“
    const half = new Int32Array(cap + 1); // halbe Breite der Scheibe je senkrechtem Abstand
    half[cap] = -0x20000000;
    for (let d = 0, k = cap; d < cap; d++) {
      while (k * k + d * d > r2) k--;
      half[d] = k;
    }
    if (!coverByRuns(set, w, h, want === 1, half, out)) coverByPixels(set, w, h, want === 1, half, out);
    return out;
  }

  /**
   * withinRadius über waagrechte Abschnitte: Jede Zeile bekommt die Abschnitte der Zeilen bis zum
   * Radius darüber und darunter, je um die halbe Scheibenbreite verlängert. Liefert false (ohne out zu
   * verändern), wenn das wegen vieler Abschnitte langsamer wäre als coverByPixels.
   */
  function coverByRuns(set, w, h, on, half, out) {
    const reach = half.length - 2; // Zeilen nach oben und unten
    const limit = Math.floor((0.4 * w * h) / (2 * reach + 1)); // gemessen: ab hier sind beide etwa gleich schnell
    let from = new Int32Array(1024), to = new Int32Array(1024), n = 0; // Abschnitt: Spalten from … to - 1
    const rowStart = new Int32Array(h + 1);
    for (let y = 0; y < h; y++) {
      rowStart[y] = n;
      const row = y * w, rowEnd = row + w;
      for (let i = row; ;) {
        if (on) while (i < rowEnd && set[i] === 0) i++;
        else while (i < rowEnd && set[i] !== 0) i++;
        if (i === rowEnd) break;
        if (n === from.length) {
          if (n > limit) return false;
          from = grown(from); to = grown(to);
        }
        from[n] = i - row;
        if (on) while (i < rowEnd && set[i] !== 0) i++;
        else while (i < rowEnd && set[i] === 0) i++;
        to[n++] = i - row;
      }
    }
    rowStart[h] = n;
    if (n > limit) return false;
    const edge = new Int32Array(w + 1); // +1 am Anfang, -1 hinter dem Ende jedes verlängerten Abschnitts
    const used = new Int32Array((w >> 5) + 1); // Bit je Spalte: edge ist dort belegt
    for (let y = 0; y < h; y++) {
      const y1 = Math.min(h - 1, y + reach);
      for (let v = Math.max(0, y - reach); v <= y1; v++) {
        const e = half[v < y ? y - v : v - y];
        for (let k = rowStart[v], end = rowStart[v + 1]; k < end; k++) {
          const a = Math.max(0, from[k] - e), b = Math.min(w, to[k] + e);
          edge[a]++; used[a >> 5] |= 1 << a;
          edge[b]--; used[b >> 5] |= 1 << b;
        }
      }
      // nur die belegten Spalten besuchen und dazwischen ganze Stücke füllen
      let open = 0, start = 0;
      for (let u = 0; u < used.length; u++) {
        for (let bits = used[u]; bits; bits &= bits - 1) {
          const x = (u << 5) + 31 - Math.clz32(bits & -bits);
          const before = open;
          open += edge[x];
          edge[x] = 0;
          if (!before) start = x;
          else if (!open) out.fill(1, y * w + start, y * w + x);
        }
        used[u] = 0;
      }
    }
    return true;
  }

  /** Int32Array in doppelter Länge mit gleichem Anfang. */
  function grown(arr) {
    const g = new Int32Array(arr.length * 2);
    g.set(arr);
    return g;
  }

  /**
   * withinRadius Pixel für Pixel: erst der senkrechte Abstand, dann zeigt je Zeile die weiteste
   * Deckung von links und von rechts, ob ein Pixel gedeckt ist.
   */
  function coverByPixels(set, w, h, on, half, out) {
    const n = w * h, cap = half.length - 1;
    const g = new Uint16Array(n); // senkrechter Abstand, erst nur nach oben
    for (let x = 0; x < w; x++) g[x] = (set[x] !== 0) === on ? 0 : cap;
    for (let i = w; i < n; i++) {
      const d = g[i - w];
      g[i] = (set[i] !== 0) === on ? 0 : d < cap ? d + 1 : cap;
    }
    for (let y = h - 1; y >= 0; y--) {
      const row = y * w;
      let sum = 0;
      if (y < h - 1) {
        for (let i = row, e = row + w; i < e; i++) {
          const below = g[i + w] + 1;
          let d = g[i];
          if (below < d) { d = below; g[i] = d; }
          sum += d;
        }
      } else {
        for (let i = row, e = row + w; i < e; i++) sum += g[i];
      }
      if (sum === cap * w) continue; // nichts in Reichweite
      if (sum === 0) { out.fill(1, row, row + w); continue; }
      let far = -1; // bis hierhin reicht die Deckung von links
      for (let x = 0; x < w; x++) {
        const e = x + half[g[row + x]];
        if (e > far) far = e;
        if (far >= x) out[row + x] = 1;
      }
      far = w;
      for (let x = w - 1; x >= 0; x--) {
        const e = x - half[g[row + x]];
        if (e < far) far = e;
        if (far <= x) out[row + x] = 1;
      }
    }
  }

  function dilate(bits, w, h, r) {
    if (r <= 0) return bits;
    return withinRadius(bits, w, h, r, 1);
  }

  function erode(bits, w, h, r) {
    if (r <= 0) return bits;
    const out = withinRadius(bits, w, h, r, 0); // Pixel nahe am Hintergrund (oder darin) fallen weg
    for (let i = 0; i < out.length; i++) out[i] ^= 1;
    return out;
  }

  /** Füllt alle Löcher (Bereiche, die nicht mit dem Bildrand verbunden sind). */
  function fillHoles(bits, w, h) {
    const out = new Uint8Array(bits.length).fill(1); // 0 = außen
    const stack = [];
    // Außenbereich vom Rand her füllen, immer gleich ganze waagrechte Abschnitte
    const fill = (start) => {
      stack.push(start);
      while (stack.length) {
        const i = stack.pop();
        if (!out[i]) continue;
        const row = i - (i % w), end = row + w;
        let l = i, r = i + 1;
        while (l > row && !bits[l - 1] && out[l - 1]) l--;
        while (r < end && !bits[r] && out[r]) r++;
        for (let k = l; k < r; k++) out[k] = 0;
        for (let side = 0; side < 2; side++) {
          if (side ? end >= bits.length : row === 0) continue;
          const d = side ? w : -w;
          let open = false; // je freiem Abschnitt der Nachbarzeile genügt ein Startpixel
          for (let k = l + d; k < r + d; k++) {
            const free = !bits[k] && out[k] === 1;
            if (free && !open) stack.push(k);
            open = free;
          }
        }
      }
    };
    const seed = (i) => { if (!bits[i] && out[i]) fill(i); };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    return out;
  }

  const TAN22 = Math.tan(Math.PI / 8), TAN67 = Math.tan((3 * Math.PI) / 8);

  /** Canny-Kantenerkennung. sensitivity 1..100 (höher = mehr Kanten). */
  function canny(gray, w, h, sensitivity) {
    const n = w * h;
    const high = 20 + (100 - sensitivity) * 6;
    const low = high * 0.4;
    const out = new Uint8Array(n);
    if (high <= 0) return out.fill(1); // jede Stärke (auch 0) reicht
    // Kantenstärke. Werte unter der unteren Schwelle bleiben 0: Sie werden nie zur Kante, und als
    // Nachbar sind sie in jedem Fall schwächer als ein Pixel über der Schwelle
    const cut = low * low * (1 - 1e-6); // knapp darunter, damit die Rundung der Wurzel nichts verschluckt
    const mag = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) {
      const row = y * w, up = row - w, down = row + w;
      let tl = gray[up], t = gray[up + 1];
      let l = gray[row], c = gray[row + 1];
      let bl = gray[down], b = gray[down + 1];
      for (let x = 1; x < w - 1; x++) {
        const tr = gray[up + x + 1], r = gray[row + x + 1], br = gray[down + x + 1];
        const gx = -tl - 2 * l - bl + tr + 2 * r + br;
        const gy = -tl - 2 * t - tr + bl + 2 * b + br;
        const m2 = gx * gx + gy * gy;
        if (!(m2 < cut)) mag[row + x] = Math.sqrt(m2);
        tl = t; t = tr; l = c; c = r; bl = b; b = br;
      }
    }
    // Non-Maximum-Suppression: 1 = mögliche, 2 = sichere Kante
    const edge = new Uint8Array(n);
    for (let y = 1; y < h - 1; y++) {
      for (let i = y * w + 1, e = y * w + w - 1; i < e; i++) {
        const m = mag[i];
        if (!(m >= low)) continue;
        const tl = gray[i - w - 1], t = gray[i - w], tr = gray[i - w + 1];
        const l = gray[i - 1], r = gray[i + 1];
        const bl = gray[i + w - 1], b = gray[i + w], br = gray[i + w + 1];
        const gx = -tl - 2 * l - bl + tr + 2 * r + br;
        const gy = -tl - 2 * t - tr + bl + 2 * b + br;
        // Richtung in 4 Sektoren (0°, 45°, 90°, 135°) ohne atan2: Vergleich über tan(22,5°)/tan(67,5°)
        const ax = gx < 0 ? -gx : gx, ay = gy < 0 ? -gy : gy;
        const o = ay < TAN22 * ax ? 1 : ay >= TAN67 * ax ? w : (gx > 0) === (gy > 0) ? w + 1 : w - 1;
        if (m >= mag[i - o] && m >= mag[i + o]) edge[i] = m >= high ? 2 : 1;
      }
    }
    // Hysterese: von sicheren Kanten aus über mögliche weiterlaufen (Randpixel sind nie Kante,
    // deshalb liegen alle acht Nachbarn im Bild)
    const stack = new Int32Array(n); // jedes Pixel kommt höchstens einmal auf den Stapel
    for (let i = 0; i < n; i++) {
      if (edge[i] !== 2) continue;
      let sp = 0;
      edge[i] = 0; out[i] = 1;
      stack[sp++] = i;
      while (sp) {
        const j = stack[--sp];
        for (let k = j - w; k <= j + w; k += w) {
          if (edge[k - 1]) { edge[k - 1] = 0; out[k - 1] = 1; stack[sp++] = k - 1; }
          if (edge[k]) { edge[k] = 0; out[k] = 1; stack[sp++] = k; }
          if (edge[k + 1]) { edge[k + 1] = 0; out[k + 1] = 1; stack[sp++] = k + 1; }
        }
      }
    }
    return out;
  }

  /**
   * Vollständige Verarbeitung.
   * @param bitmap     Quelle – bei KI-Linien die Strichzeichnung, bei Relief die Tiefenkarte
   * @param maskCanvas optionale Freistellmaske (Alphakanal = Motiv)
   * @returns {{ w, h, bits: Uint8Array|null, gray8: Uint8ClampedArray|null, alpha: Float32Array|null }}
   */
  function process(bitmap, s, maskCanvas = null, textSource = null) {
    const { w, h } = targetSize(bitmap.width, bitmap.height, s);
    const hasText = !!(s.textClean && s.textBlocks && s.textBlocks.length);
    // Ohne Weichzeichner und eigene Textvorlage rechnet „Schrift & Logos“ mit denselben Pixeln wie das Bild
    const sameForText = hasText && !textSource && !(s.blur > 0);
    let rgba = drawSource(bitmap, w, h, s);
    let gray = grayOf(rgba);
    if (!sameForText) rgba = null;
    gray = sharpen(gray, w, h, s.sharpen);
    adjust(gray, s, gray);
    // Transparente Bereiche der Quelle (z. B. PNG-Logo) bleiben weiß – auch mit „Invertieren“,
    // das sonst den weiß hinterlegten Hintergrund schwarz (= graviert) machen würde
    if (s.invert) whitenTransparent(gray, bitmap, w, h);

    // Gesichtszüge hervorheben: lokaler Kontrast im Gesichtsbereich
    let textGray = sameForText ? gray : null; // Graustufen für die Schrift (ohne Gesichtszüge)
    if (s.faceBoost && s.faces && s.faces.length && s.mode !== 'relief' && !(s.mode === 'edges' && s.edgeMethod === 'ai')) {
      if (textGray) textGray = gray.slice();
      enhanceFaces(gray, w, h, s.faces, s.faceStrength, faceFeatureLevels(s));
    }

    // Freigestellter Hintergrund wird weiß (= wird nicht graviert)
    let alpha = null;
    if (maskCanvas) {
      alpha = maskAlpha(maskCanvas, w, h);
      whiten(gray, alpha);
      if (textGray && textGray !== gray) whiten(textGray, alpha);
    }

    // Wellen und Zeichnung: Graustufen werden im Worker zu Linien (Sine, Art)
    if (s.mode === 'sine' || s.mode === 'art') return { w, h, bits: null, gray8: new Uint8ClampedArray(gray), alpha8: null, alpha };

    // Relief: Graustufen bleiben erhalten (Laserleistung = Tiefe)
    if (s.mode === 'relief') {
      const gray8 = new Uint8ClampedArray(gray);
      const alpha8 = s.reliefTransparent ? reliefAlpha(gray8, w, h, alpha) : null;
      return { w, h, bits: null, gray8, alpha8, alpha };
    }

    let bits, smoothed = null;
    const mmPerPx = s.widthMm / w;
    // „Formen verbessern“ vor oder nach „Schrift & Logos“: davor = erkannte Schrift bleibt, wie die
    // Schrifterkennung sie zeichnet; danach = die Verbesserung gilt auch für die Schrift
    const improveAfterText = hasText && s.shapeOrder !== 'before';
    const cleanAll = (b) => cleanLines(b, w, h, (Number(s.lineSmoothMm) || 0) / mmPerPx, (Number(s.lineMinMm) || 0) / mmPerPx);
    // Ruhige Linien: vor dem Verbreitern, damit die Striche gleichmäßig breit bleiben
    const calm = (b) => (s.lineClean && !improveAfterText ? cleanAll(b) : b);
    if (s.mode === 'edges' && s.edgeMethod === 'ai') {
      bits = calm(threshold(gray, s.threshold));
      const r = s.lineBoldMm / mmPerPx / 2;
      if (r >= 0.5) bits = dilate(bits, w, h, r);
    } else if (s.mode === 'edges') {
      bits = calm(canny(gray, w, h, s.edgeSensitivity));
      const r = Math.max(0, s.lineWidthMm / mmPerPx / 2 - 0.5);
      bits = dilate(bits, w, h, r);
    } else if (s.mode === 'vector' && s.smoothContours) {
      // Glatte Konturen: Treppenstufen des hochskalierten Bildes vor dem Schwellwert verwischen
      // (Stärke wächst mit der Vergrößerung beim Zeichnen auf die Arbeitsgröße)
      smoothed = gaussBlur(gray, w, h, Math.max(0.8, 0.45 * (w / bitmap.width)));
      bits = threshold(smoothed, s.threshold);
    } else if (s.mode === 'vector' || s.ditherAlgo === 'threshold') {
      bits = threshold(gray, s.threshold);
    } else if (s.ditherAlgo === 'ordered') {
      bits = ordered(gray, w, h);
    } else {
      bits = errorDiffusion(gray, w, h, s.ditherAlgo);
    }
    // Schrift & Logos: in erkannten Textbereichen sauber gefüllt statt gerastert/nachgezeichnet
    if (hasText) {
      let tg = textGray;
      if (!tg) {
        rgba = rgbaOf(textSource || bitmap, w, h);
        tg = sharpen(grayOf(rgba), w, h, s.sharpen);
        adjust(tg, s, tg);
        // wie beim Hauptbild: Transparenz und freigestellter Hintergrund bleiben weiß
        // (sonst entstünden mit „Invertieren“ schwarze Kästen um die Schrift)
        if (s.invert) whitenTransparent(tg, textSource || bitmap, w, h);
        if (alpha) whiten(tg, alpha);
      }
      // Glatte Konturen auch in den Schriftbereichen (gleiche Glättung wie im übrigen Bild)
      if (s.mode === 'vector' && s.smoothContours && improveAfterText) {
        tg = tg === gray ? smoothed : gaussBlur(tg, w, h, Math.max(0.8, 0.45 * (w / (textSource || bitmap).width)));
      }
      cleanText(bits, tg, rgba, w, h, s.textBlocks, s.textPad ?? 1, s.textBold ?? 0);
      // Ruhige Linien nach der Schrifterkennung: auch die Schrift wird entlang ihrer Mitte geglättet
      // (Strichbreite bleibt, da sie aus den Strichen selbst gemessen wird)
      if (s.mode === 'edges' && s.lineClean && improveAfterText) bits = cleanAll(bits);
    }

    return { w, h, bits, gray8: null, alpha };
  }

  /**
   * Modus Farben: Farbpixel in Arbeitsgröße mit Bildanpassung je Kanal (Weichzeichnen, Schärfen,
   * Helligkeit, Kontrast, Gamma, Invertieren) und Deckung: opaque = 0 für transparente Pixel der
   * Quelle und freigestellten Hintergrund.
   * @returns {{ w, h, rgba: Uint8ClampedArray, opaque: Uint8Array, textKeep: Uint8Array|null, textColors: Array|null }}
   */
  function processColor(bitmap, s, maskCanvas = null) {
    const { w, h } = targetSize(bitmap.width, bitmap.height, s);
    const n = w * h;
    const rgba = drawSource(bitmap, w, h, s);
    if (!(s.sharpen <= 0)) {
      const c = new Float32Array(n);
      for (let ch = 0; ch < 3; ch++) {
        for (let p = 0, i = ch; p < n; p++, i += 4) c[p] = rgba[i];
        const sharp = sharpen(c, w, h, s.sharpen);
        adjust(sharp, s, sharp);
        for (let p = 0, i = ch; p < n; p++, i += 4) rgba[i] = sharp[p];
      }
    } else {
      // ohne Schärfen hängt jeder Kanal nur vom eigenen Wert ab: Kennlinie direkt anwenden
      const lut = new Uint8ClampedArray(adjustLut(s));
      if (!lut.every((v, i) => v === i)) {
        for (let i = 0; i < rgba.length; i += 4) {
          rgba[i] = lut[rgba[i]]; rgba[i + 1] = lut[rgba[i + 1]]; rgba[i + 2] = lut[rgba[i + 2]];
        }
      }
    }
    // Gesichtszüge hervorheben: auf der Helligkeit rechnen und die Änderung auf alle drei Kanäle
    // übertragen – Farbton bleibt, Lippen, Augen und Nase heben sich deutlicher ab
    if (s.faceBoost && s.faces && s.faces.length) {
      const gray = new Float32Array(n);
      for (let p = 0, i = 0; p < n; p++, i += 4) gray[p] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      const orig = Float32Array.from(gray);
      enhanceFaces(gray, w, h, s.faces, s.faceStrength, faceFeatureLevels(s));
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        const d = gray[p] - orig[p];
        if (d) { rgba[i] += d; rgba[i + 1] += d; rgba[i + 2] += d; }
      }
    }
    const srcA = maskAlpha(bitmap, w, h);
    const m = maskCanvas ? maskAlpha(maskCanvas, w, h) : null;
    const opaque = new Uint8Array(n);
    for (let p = 0; p < n; p++) opaque[p] = srcA[p] >= 0.5 && (!m || m[p] >= 0.5) ? 1 : 0;
    // Schrift & Logos: Buchstaben als einheitliche Farbfläche mit scharfem Saum
    const text = s.textClean && s.textBlocks && s.textBlocks.length
      ? cleanTextColor(rgba, opaque, w, h, s.textBlocks, s.textPad ?? 1, s.textBold ?? 0)
      : null;
    return { w, h, rgba, opaque, textKeep: text ? text.keep : null, textColors: text ? text.colors : null };
  }

  /**
   * Silhouette für die Umrisslinie: Motiv (Maske oder schwarze Pixel),
   * um offsetPx erweitert, Lücken bis closePx geschlossen, Löcher gefüllt.
   * Das Ergebnis ist um pad Pixel auf jeder Seite größer.
   */
  function silhouette(src, w, h, offsetPx, closePx) {
    const pad = Math.ceil(offsetPx + closePx) + 2;
    const pw = w + 2 * pad, ph = h + 2 * pad;
    let m = new Uint8Array(pw * ph);
    for (let y = 0; y < h; y++) m.set(src.subarray(y * w, y * w + w), (y + pad) * pw + pad);
    if (closePx > 0) m = erode(dilate(m, pw, ph, offsetPx + closePx), pw, ph, closePx);
    else m = dilate(m, pw, ph, offsetPx);
    m = fillHoles(m, pw, ph);
    return { bits: m, w: pw, h: ph, pad };
  }

  /** Binärbild als Canvas (schwarz auf weiß oder schwarz auf transparent). */
  function bitsToCanvas(bits, w, h, transparent) {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const px = new Uint32Array(img.data.buffer); // ein Zugriff je Pixel: 0xAABBGGRR
    const off = transparent ? 0x00ffffff : 0xffffffff;
    for (let p = 0; p < bits.length; p++) px[p] = bits[p] ? 0xff000000 : off;
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /**
   * Hebt Augen, Brauen, Nase und Mund hervor: Unscharfe Maskierung mit einem
   * Radius in Größe der Gesichtsdetails, elliptisch weich auf das Gesicht begrenzt.
   */
  /**
   * Gesichtsmerkmale relativ zur Gesichtsbox der Erkennung (UltraFace: Stirn bis Kinn).
   * Die Positionen sind an Porträts nachgemessen.
   *  y/dx: Mittelpunkt (Anteil Boxhöhe / Abstand zur Mitte als Anteil Boxbreite)
   *  rx/ry: Halbachsen der Ellipse; rad: Detailradius; dark/light: Verstärkung
   *  floor: Rauschschwelle in Graustufen – feinere Unterschiede werden ignoriert
   *  inner: Glättungsradius (Anteil von rad) – Punkte kleiner als Falten (Poren, Sommersprossen) entfallen
   *  line: größere Ellipse für das Nachzeichnen im Modus Linien
   */
  const FACE_FEATURES = {
    mouth: [{ dx: 0, y: 0.80, rx: 0.30, ry: 0.12, rad: 0.035, dark: 3.5, light: 0.6, floor: 2, line: { rx: 0.38, ry: 0.16 } }],
    nose: [{ dx: 0, y: 0.62, rx: 0.18, ry: 0.14, rad: 0.03, dark: 3.2, light: 0.5, floor: 2, line: { rx: 0.22, ry: 0.16 } }],
    chin: [{ dx: 0, y: 0.97, rx: 0.30, ry: 0.12, rad: 0.04, dark: 3.0, light: 0.4, floor: 5, inner: 0.35, line: { rx: 0.36, ry: 0.15 } }],
    cheeks: [
      { dx: -0.27, y: 0.66, rx: 0.15, ry: 0.15, rad: 0.05, dark: 2.4, light: 0.5, floor: 4, inner: 0.4, line: { rx: 0.18, ry: 0.18 } },
      { dx: 0.27, y: 0.66, rx: 0.15, ry: 0.15, rad: 0.05, dark: 2.4, light: 0.5, floor: 4, inner: 0.4, line: { rx: 0.18, ry: 0.18 } },
    ],
  };

  /**
   * Bereiche eines Merkmals für ein Gesicht (relativ zum Bild). Mit Face Parsing (f.parts) liegt
   * die Ellipse genau auf dem Merkmal, sonst wird sie aus dem Gesichtsrahmen geschätzt.
   */
  function faceFeatureRegions(f, key, forLines = false) {
    const fw = f.x2 - f.x1, fh = f.y2 - f.y1, fcx = (f.x1 + f.x2) / 2;
    const exact = f.parts?.[key];
    if (exact && exact.length === (FACE_FEATURES[key] || []).length) {
      return FACE_FEATURES[key].map((d, i) => {
        const e = exact[i];
        return {
          cx: e.cx, cy: e.cy, rx: forLines ? e.lrx : e.rx, ry: forLines ? e.lry : e.ry,
          rad: d.rad, dark: d.dark, light: d.light, floor: d.floor || 0, inner: d.inner || 0,
        };
      });
    }
    return (FACE_FEATURES[key] || []).map((d) => ({
      cx: fcx + d.dx * fw,
      cy: f.y1 + d.y * fh,
      rx: (forLines ? d.line.rx : d.rx) * fw,
      ry: (forLines ? d.line.ry : d.ry) * fh,
      rad: d.rad, dark: d.dark, light: d.light, floor: d.floor || 0, inner: d.inner || 0,
    }));
  }

  /** Stärken der Merkmal-Regler aus den Einstellungen (0 = aus). */
  function faceFeatureLevels(s) {
    return {
      mouth: s.mouthStrength ?? 1,
      nose: s.noseStrength ?? 0.5,
      chin: s.chinStrength ?? 0,
      cheeks: s.cheekStrength ?? 0,
    };
  }

  /**
   * Hebt Gesichtszüge hervor: lokaler Kontrast im ganzen Gesicht (Augen, Brauen)
   * plus gezielte, feinere Verstärkung von Mund, Nase, Kinn und Wangen.
   */
  function enhanceFaces(gray, w, h, faces, strength, levels) {
    for (const f of faces) {
      const fw = (f.x2 - f.x1) * w, fh = (f.y2 - f.y1) * h;
      // Ausgangswerte merken: Die Schritte unten überlagern sich (Gesicht, Mund, Nase, Kinn, Wangen)
      // und würden tiefe Falten und Schatten sonst bis ins Schwarze ziehen
      const bx0 = Math.max(0, Math.floor(((f.x1 + f.x2) / 2) * w - fw * 0.8));
      const bx1 = Math.min(w - 1, Math.ceil(((f.x1 + f.x2) / 2) * w + fw * 0.8));
      const by0 = Math.max(0, Math.floor(((f.y1 + f.y2) / 2) * h - fh * 0.85));
      const by1 = Math.min(h - 1, Math.ceil(((f.y1 + f.y2) / 2) * h + fh * 0.85));
      const bw = bx1 - bx0 + 1;
      const orig = new Float32Array(bw * Math.max(0, by1 - by0 + 1));
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) orig[(y - by0) * bw + x - bx0] = gray[y * w + x];
      // 1. ganzes Gesicht: Details in Größe von Augen/Brauen/Nase
      localContrast(gray, w, h, {
        cx: ((f.x1 + f.x2) / 2) * w, cy: ((f.y1 + f.y2) / 2) * h, rx: fw * 0.75, ry: fh * 0.8,
        rad: Math.max(2, Math.round(Math.min(fw, fh) * 0.06)),
        dark: strength * 2.1, light: strength * 1.1,
      });
      // 2. einzelne Merkmale (Lippen, Nase, Kinn, Wangen haben oft fast Hauttöne)
      for (const [key, level] of Object.entries(levels)) {
        if (!(level > 0)) continue;
        for (const r of faceFeatureRegions(f, key)) {
          localContrast(gray, w, h, {
            cx: r.cx * w, cy: r.cy * h, rx: r.rx * w, ry: r.ry * h,
            rad: Math.max(1, Math.round(fh * r.rad)),
            dark: level * r.dark, light: level * r.light, floor: r.floor,
            inner: r.inner ? Math.max(1, Math.round(fh * r.rad * r.inner)) : 0,
          });
        }
      }
      // Gesamtänderung je Pixel weich begrenzen: feine Unterschiede (Lippen, Lidfalte) werden voll
      // verstärkt, deutliche Falten und Schatten nur noch wenig – keine schwarzen Flecken
      const capDark = FACE_CAP_DARK * Math.max(0.5, Math.min(1.5, strength));
      const capLight = FACE_CAP_LIGHT * Math.max(0.5, Math.min(1.5, strength));
      for (let y = by0; y <= by1; y++) {
        for (let x = bx0; x <= bx1; x++) {
          const i = y * w + x, o = orig[(y - by0) * bw + x - bx0];
          const d = gray[i] - o;
          if (d < 0) gray[i] = o - capDark * Math.tanh(-d / capDark);
          else if (d > 0) gray[i] = o + capLight * Math.tanh(d / capLight);
        }
      }
    }
  }

  /** Höchste Gesamtänderung (Graustufen) durch „Gesichtszüge hervorheben“ bei Stärke 100 %. */
  const FACE_CAP_DARK = 38;
  const FACE_CAP_LIGHT = 30;

  /**
   * Unscharfe Maskierung (lokaler Kontrast), elliptisch weich begrenzt.
   * dark/light: Verstärkung für dunkle bzw. helle Details.
   */
  function localContrast(gray, w, h, { cx, cy, rx, ry, rad, dark, light, floor = 0, inner = 0 }) {
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(w - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(h - 1, Math.ceil(cy + ry));
    const rw = x1 - x0 + 1, rh = y1 - y0 + 1;
    if (rw < 4 || rh < 4) return;

    // Integralbild des Bereichs für schnelle Box-Mittelwerte
    const iw = rw + 1;
    const integ = new Float64Array(iw * (rh + 1));
    for (let y = 0; y < rh; y++) {
      let rowSum = 0;
      for (let x = 0; x < rw; x++) {
        rowSum += gray[(y0 + y) * w + x0 + x];
        integ[(y + 1) * iw + x + 1] = integ[y * iw + x + 1] + rowSum;
      }
    }
    for (let y = 0; y < rh; y++) {
      const ya = Math.max(0, y - rad), yb = Math.min(rh - 1, y + rad);
      const ny = (y0 + y - cy) / ry;
      for (let x = 0; x < rw; x++) {
        const nx = (x0 + x - cx) / rx;
        const d = nx * nx + ny * ny;
        if (d >= 1) continue;
        const t = d < 0.55 ? 1 : (1 - d) / 0.45;
        const wgt = t * t * (3 - 2 * t);
        const xa = Math.max(0, x - rad), xb = Math.min(rw - 1, x + rad);
        const sum = integ[(yb + 1) * iw + xb + 1] - integ[ya * iw + xb + 1] - integ[(yb + 1) * iw + xa] + integ[ya * iw + xa];
        const mean = sum / ((xb - xa + 1) * (yb - ya + 1));
        const i = (y0 + y) * w + x0 + x;
        // Bandpass: statt des Einzelpixels ein leicht geglätteter Wert (entfernt Poren/Sommersprossen)
        let center = gray[i];
        if (inner > 0) {
          const ia = Math.max(0, y - inner), ib = Math.min(rh - 1, y + inner);
          const ja = Math.max(0, x - inner), jb = Math.min(rw - 1, x + inner);
          center = (integ[(ib + 1) * iw + jb + 1] - integ[ia * iw + jb + 1] - integ[(ib + 1) * iw + ja] + integ[ia * iw + ja])
            / ((jb - ja + 1) * (ib - ia + 1));
        }
        let detail = center - mean;
        // Rauschschwelle: feine Hautstruktur nicht verstärken
        if (floor > 0) detail = detail > 0 ? Math.max(0, detail - floor) : Math.min(0, detail + floor);
        // Verstärkung nimmt mit der Größe des Unterschieds ab: schwache Konturen (Lippen mit
        // fast Hautton) werden betont, ohnehin dunkle Falten und Schatten nicht vervielfacht
        const k = (detail < 0 ? dark : light) / (1 + Math.abs(detail) / 24);
        gray[i] = Math.max(0, Math.min(255, gray[i] + wgt * k * detail));
      }
    }
  }

  /** Otsu-Schwelle innerhalb eines Rechtecks. */
  function otsuRect(gray, w, x0, y0, x1, y1) {
    const hist = new Float64Array(256);
    let total = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        hist[Math.max(0, Math.min(255, gray[y * w + x] | 0))]++;
        total++;
      }
    }
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sumB = 0, wB = 0, best = -1, bestT = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; bestT = t + 0.5; }
    }
    return bestT;
  }

  /**
   * Zusammenhängende Flächen einer Maske (ungleich 0). diag: auch schräg benachbarte Pixel gehören
   * zusammen. Arbeitet mit waagrechten Abschnitten statt einzelner Pixel. Die Flächen sind nach
   * ihrem ersten Pixel (zeilenweise gelesen) nummeriert. Rückgabe: { count (Anzahl), sizes, x0, y0,
   * x1, y1 (Rahmen je Fläche), paint(keep, out, value): setzt out für alle Pixel der Flächen mit keep[Nummer] }.
   */
  function labelParts(mask, w, h, diag) {
    let n = 0;
    let from = new Int32Array(1024), to = new Int32Array(1024), parent = new Int32Array(1024); // Abschnitt from..to (Index im Bild)
    const rowStart = new Int32Array(h + 1); // erster Abschnitt je Zeile
    const reach = diag ? 1 : 0;
    const root = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
    for (let y = 0; y < h; y++) {
      rowStart[y] = n;
      let up = y > 0 ? rowStart[y - 1] : 0;
      const upEnd = n, end = y * w + w;
      for (let i = y * w; i < end; i++) {
        if (!mask[i]) continue;
        const a = i;
        while (i + 1 < end && mask[i + 1]) i++;
        if (n === from.length) { from = grown(from); to = grown(to); parent = grown(parent); }
        from[n] = a; to[n] = i;
        // mit den berührten Abschnitten der Zeile darüber verbinden (kleinste Nummer gewinnt)
        const lo = a - w - reach, hi = i - w + reach;
        while (up < upEnd && to[up] < lo) up++;
        let r = n;
        parent[n] = n;
        for (let u = up; u < upEnd && from[u] <= hi; u++) {
          const q = root(u);
          if (q === r) continue;
          if (q < r) { parent[r] = q; r = q; } else parent[q] = r;
        }
        n++;
      }
    }
    rowStart[h] = n;
    const id = new Int32Array(n); // Flächennummer je Abschnitt
    const sizes = [], x0 = [], y0 = [], x1 = [], y1 = [];
    for (let y = 0; y < h; y++) {
      for (let k = rowStart[y]; k < rowStart[y + 1]; k++) {
        const r = root(k), a = from[k] - y * w, b = to[k] - y * w;
        if (r === k) {
          id[k] = sizes.length;
          sizes.push(b - a + 1); x0.push(a); x1.push(b); y0.push(y); y1.push(y);
          continue;
        }
        const c = id[k] = id[r];
        sizes[c] += b - a + 1;
        if (a < x0[c]) x0[c] = a;
        if (b > x1[c]) x1[c] = b;
        y1[c] = y;
      }
    }
    const paint = (keep, out, value) => {
      for (let k = 0; k < n; k++) if (keep[id[k]]) for (let i = from[k]; i <= to[k]; i++) out[i] = value;
    };
    return { count: sizes.length, sizes, x0, y0, x1, y1, paint };
  }

  /**
   * Flächen (8er-Nachbarschaft) der Maske ink (rw × rh, Ausschnitt des Bildes), die den Rand des
   * Ausschnitts nicht berühren und mindestens minArea Pixel groß sind (kleinere sind Bildrauschen,
   * z. B. dunkle Laubpunkte zwischen den Zeilen). Rückgabe: Maske und Anzahl der Pixel.
   */
  function innerParts(ink, rw, rh, minArea = 0) {
    const parts = labelParts(ink, rw, rh, true);
    const mask = new Uint8Array(rw * rh);
    let count = 0;
    const keep = parts.sizes.map((size, k) => {
      const ok = parts.x0[k] > 0 && parts.y0[k] > 0 && parts.x1[k] < rw - 1 && parts.y1[k] < rh - 1 && size >= minArea;
      if (ok) count += size;
      return ok;
    });
    parts.paint(keep, mask, 1);
    return { mask, count };
  }

  /**
   * Farbgruppen im Rechteck (k-Means, k = 3, RGB): je Gruppe eine Maske des Rechtecks (1 = gehört dazu).
   * bold > 0 rechnet Pixel, die fast so nah an einer anderen Gruppe liegen, mit dazu (fetter).
   */
  function colorGroups(rgba, w, x0, y0, x1, y1, bold) {
    const n = (x1 - x0 + 1) * (y1 - y0 + 1);
    const step = Math.max(1, Math.floor(Math.sqrt(n / 20000)));
    const px = [];
    for (let y = y0; y <= y1; y += step) {
      for (let x = x0; x <= x1; x += step) { const j = (y * w + x) * 4; px.push([rgba[j], rgba[j + 1], rgba[j + 2]]); }
    }
    if (px.length < 9) return [];
    const lum = Float64Array.from(px, (c) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114);
    const sorted = Array.from(px.keys()).sort((a, b) => lum[a] - lum[b]).map((i) => px[i]);
    // Start bei 10 %, 50 % und 90 % der Helligkeit (reproduzierbar, kein Zufall)
    let centers = [0.1, 0.5, 0.9].map((q) => sorted[Math.floor(q * (sorted.length - 1))].slice());
    const d2 = (r, g, b, c) => (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
    for (let it = 0; it < 10; it++) {
      const sum = centers.map(() => [0, 0, 0, 0]);
      const [ca, cb, cc] = centers;
      for (const c of px) {
        const da = d2(c[0], c[1], c[2], ca), db = d2(c[0], c[1], c[2], cb), dc = d2(c[0], c[1], c[2], cc);
        const t = sum[db < da ? (dc < db ? 2 : 1) : dc < da ? 2 : 0];
        t[0] += c[0]; t[1] += c[1]; t[2] += c[2]; t[3]++;
      }
      const before = centers;
      centers = centers.map((c, k) => (sum[k][3] ? [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] : c));
      if (centers.every((c, k) => c.every((v, i) => v === before[k][i]))) break; // eingeschwungen
    }
    const [ca, cb, cc] = centers;
    const ma = new Uint8Array(n), mb = new Uint8Array(n), mc = new Uint8Array(n);
    let last = -1, bits = 0; // gleiche Farbe wie beim vorigen Pixel → gleiches Ergebnis
    for (let y = y0, p = 0; y <= y1; y++) {
      for (let j = (y * w + x0) * 4, e = (y * w + x1) * 4; j <= e; j += 4, p++) {
        const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2];
        const rgb = r << 16 | g << 8 | b;
        if (rgb !== last) {
          last = rgb;
          const da = Math.sqrt(d2(r, g, b, ca)), db = Math.sqrt(d2(r, g, b, cb)), dc = Math.sqrt(d2(r, g, b, cc));
          bits = (da - Math.min(db, dc) < bold ? 1 : 0) | (db - Math.min(da, dc) < bold ? 2 : 0) | (dc - Math.min(da, db) < bold ? 4 : 0);
        }
        ma[p] = bits & 1; mb[p] = bits >> 1 & 1; mc[p] = bits >> 2;
      }
    }
    return [ma, mb, mc];
  }

  /**
   * Schrift & Logos sauber darstellen: In jedem Textblock werden die Buchstaben mit einem lokal
   * optimalen Schwellwert (Otsu) bestimmt und scharf gefüllt – statt Rasterpunkten oder Umrisslinien.
   * Als Buchstaben zählen nur Flächen, die ganz im Schriftbereich liegen. Der Hintergrund läuft über
   * den Rand hinaus und behält seine Darstellung – sonst würde er im Kasten hart gefüllt und der
   * Schriftbereich als Rechteck sichtbar. Farbige Schrift mit ähnlicher Helligkeit wie der Grund
   * (z. B. gelb vor Wolken) wird über ihre Farbe abgegrenzt. Helle Schrift auf dunklem Grund wird hell
   * gezeichnet. Grafikelemente, die direkt an dunkle Schrift grenzen (Logo-Symbole), werden über
   * zusammenhängende Flächen mit erfasst.
   * rgba: Farbpixel (w × h) für die Farbgruppen oder null.
   * pad: Suchradius für Logo-Elemente in Zeilenhöhen; bold: Schwellwert-Versatz (+ = fetter).
   */
  function cleanText(bits, gray, rgba, w, h, blocks, pad, bold) {
    textRegions(gray, rgba, w, h, blocks, pad, bold, ({ tm, halo, bx0, by0, rw, rh, ink }) => {
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const k = y * rw + x;
          const i = (by0 + y) * w + bx0 + x;
          if (tm[k]) bits[i] = ink;
          else if (halo[k]) bits[i] = 1 - ink;
        }
      }
    });
  }

  /**
   * Schrift & Logos im Modus Farben: Die Buchstaben (samt einbezogener Logo-Elemente) bekommen je
   * Textblock eine einheitliche Farbe (Mittel ihrer Pixel), der schmale Saum darum die mittlere Farbe
   * des Grundes – so wird die Schrift beim Zerlegen zu einer sauberen Farbfläche statt ausgefranst.
   * rgba wird verändert. Rückgabe: { keep: Maske der Schrift- und Saumpixel (die das Glätten nicht
   * verändern soll), colors: [{ rgb, weight }] Schriftfarben } oder null, wenn nichts gefunden wurde.
   */
  /**
   * Liegt die Farbe (r, g, b) nahe der Strecke zwischen Schriftfarbe f und Grundfarbe bg, also ist sie
   * eine Kantenmischung der beiden (oder fast reiner Grund)? Abstand in RGB-Einheiten.
   */
  function isBlend(r, g, b, f, bg) {
    const dx = bg[0] - f[0], dy = bg[1] - f[1], dz = bg[2] - f[2];
    const len2 = dx * dx + dy * dy + dz * dz;
    const px = r - f[0], py = g - f[1], pz = b - f[2];
    const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / len2)) : 1;
    const ex = px - t * dx, ey = py - t * dy, ez = pz - t * dz;
    // höchstens 45 von der Strecke entfernt (die Form der Buchstaben bestimmt allein die Maske)
    return ex * ex + ey * ey + ez * ez <= 45 * 45;
  }

  function cleanTextColor(rgba, opaque, w, h, blocks, pad, bold) {
    const n = w * h;
    const src = rgba.slice(); // Analyse auf den unveränderten Farben (Blöcke können sich überlappen)
    const gray = new Float32Array(n);
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      gray[p] = opaque[p] ? 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2] : 255;
    }
    const keep = new Uint8Array(n);
    const colors = []; // Schriftfarben: { rgb, weight }
    let any = false;
    textRegions(gray, src, w, h, blocks, pad, bold, ({ tm, halo, bx0, by0, rw, rh }) => {
      const m = rw * rh;
      const index = new Int32Array(m); // Rechteck → Bildpixel
      for (let y = 0, k = 0; y < rh; y++) for (let x = 0, i = (by0 + y) * w + bx0; x < rw; x++) index[k++] = i++;
      const gi = (k) => index[k];
      // Grund je Saum-Pixel: Farbe des nächsten Pixels außerhalb des Saums (Ausbreitung von außen nach
      // innen). Ein gemeinsamer Mittelwert für den ganzen Block mischt sonst verschiedene Gründe – z. B.
      // Zahlen auf Weiß neben einem gelben Wappen bekämen einen gelben Rand.
      const from = new Int32Array(m).fill(-1); // Bildpixel, dessen Farbe der Grund hier hat
      const queue = new Int32Array(m);
      let qh = 0, qt = 0;
      const bg = [0, 0, 0, 0]; // Mittel des ganzen Blocks – nur Ersatz, wenn kein Grund erreichbar ist
      for (let k = 0; k < m; k++) {
        const i = gi(k);
        if (!opaque[i]) continue;
        if (!halo[k]) { from[k] = i; queue[qt++] = k; continue; }
        if (!tm[k]) { const j = i * 4; bg[0] += src[j]; bg[1] += src[j + 1]; bg[2] += src[j + 2]; bg[3]++; }
      }
      while (qh < qt) {
        const k = queue[qh++];
        const x = k % rw, y = (k / rw) | 0;
        for (const nb of [x > 0 ? k - 1 : -1, x < rw - 1 ? k + 1 : -1, y > 0 ? k - rw : -1, y < rh - 1 ? k + rw : -1]) {
          if (nb < 0 || from[nb] >= 0 || tm[nb] || !halo[nb] || !opaque[gi(nb)]) continue;
          from[nb] = from[k];
          queue[qt++] = nb;
        }
      }
      const blockBg = bg[3] ? bg.slice(0, 3).map((v) => v / bg[3]) : null;
      const bgAt = (k) => (from[k] >= 0 ? [src[from[k] * 4], src[from[k] * 4 + 1], src[from[k] * 4 + 2]] : blockBg);
      // nächstes Schriftpixel je Saum-Pixel (Ausbreitung von der Schrift nach außen)
      const near = new Int32Array(m).fill(-1);
      qh = 0; qt = 0;
      for (let k = 0; k < m; k++) if (tm[k] && opaque[gi(k)]) { near[k] = k; queue[qt++] = k; }
      while (qh < qt) {
        const k = queue[qh++];
        const x = k % rw, y = (k / rw) | 0;
        for (const nb of [x > 0 ? k - 1 : -1, x < rw - 1 ? k + 1 : -1, y > 0 ? k - rw : -1, y < rh - 1 ? k + rw : -1]) {
          if (nb < 0 || near[nb] >= 0 || !halo[nb]) continue;
          near[nb] = near[k];
          queue[qt++] = nb;
        }
      }

      // Schriftfarbe je zusammenhängendem Teil (Buchstabe, Ziffer, Logo-Element): rote Zahlen neben einem
      // schwarzen Logo-Symbol bleiben rot. Je Teil das Mittel der Hälfte seiner Pixel, die sich am
      // deutlichsten vom angrenzenden Grund abheben (Kern der Striche) – geglättete Kanten mischen sonst
      // den Grund hinein (dünne Schrift wird zu hell).
      const comp = new Int32Array(m).fill(-1);
      const fill = new Int32Array(m);
      const compColor = [];
      const local = []; // Farben dieses Blocks, ähnliche zusammengefasst
      for (let s0 = 0; s0 < m; s0++) {
        if (!tm[s0] || comp[s0] >= 0 || !opaque[gi(s0)]) continue;
        const id = compColor.length;
        const px = [];
        const ref = [0, 0, 0, 0];
        let sp = 0;
        comp[s0] = id; fill[sp++] = s0;
        while (sp) {
          const k = fill[--sp];
          px.push(k);
          const x = k % rw, y = (k / rw) | 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= rw || ny >= rh) continue;
              const nb = ny * rw + nx;
              if (tm[nb]) {
                if (comp[nb] < 0 && opaque[gi(nb)]) { comp[nb] = id; fill[sp++] = nb; }
              } else if (from[nb] >= 0) {
                const j = from[nb] * 4;
                ref[0] += src[j]; ref[1] += src[j + 1]; ref[2] += src[j + 2]; ref[3]++;
              }
            }
          }
        }
        const bc = ref[3] ? ref.slice(0, 3).map((v) => v / ref[3]) : blockBg;
        const far = (k) => {
          const j = gi(k) * 4;
          return bc ? (src[j] - bc[0]) ** 2 + (src[j + 1] - bc[1]) ** 2 + (src[j + 2] - bc[2]) ** 2 : 0;
        };
        const core = bc ? px.map((k) => [far(k), k]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(1, Math.ceil(px.length / 2))).map((e) => e[1]) : px;
        const fc = [0, 0, 0];
        for (const k of core) { const j = gi(k) * 4; fc[0] += src[j]; fc[1] += src[j + 1]; fc[2] += src[j + 2]; }
        for (let c = 0; c < 3; c++) fc[c] /= core.length;
        // ähnliche Farben (Buchstaben eines Wortes) zu einer zusammenfassen: einheitliche Schrift und
        // keine zusätzlichen Palettenfarben
        let hit = local.find((e) => (e.rgb[0] - fc[0]) ** 2 + (e.rgb[1] - fc[1]) ** 2 + (e.rgb[2] - fc[2]) ** 2 < 40 * 40);
        if (hit) {
          const wsum = hit.weight + px.length;
          for (let c = 0; c < 3; c++) hit.rgb[c] = (hit.rgb[c] * hit.weight + fc[c] * px.length) / wsum;
          hit.weight = wsum;
        } else {
          hit = { rgb: fc, weight: px.length };
          local.push(hit);
        }
        compColor.push(hit.rgb);
      }
      if (!compColor.length) return;
      colors.push(...local);
      for (let k = 0; k < m; k++) {
        const i = gi(k);
        if (!opaque[i] || !halo[k]) continue;
        const j = i * 4;
        let c;
        if (tm[k]) c = compColor[comp[k]];
        else {
          // Saum: nur Kantenpixel (Mischung aus Schrift- und Grundfarbe) bekommen die Grundfarbe.
          // Andere Farben im Saum bleiben unverändert – z. B. ein schmaler weißer Streifen zwischen
          // schwarzer Kontur und roter Linie oder das Innere einer „8“, das der Grund nicht erreicht.
          const b = from[k] >= 0 ? bgAt(k) : null;
          const f = near[k] >= 0 && comp[near[k]] >= 0 ? compColor[comp[near[k]]] : null;
          if (!b || !f || !isBlend(src[j], src[j + 1], src[j + 2], f, b)) continue;
          c = b;
        }
        if (!c) continue;
        rgba[j] = c[0]; rgba[j + 1] = c[1]; rgba[j + 2] = c[2];
        keep[i] = 1;
        any = true;
      }
    });
    return any ? { keep, colors } : null;
  }

  /**
   * Schriftbereiche bestimmen (siehe cleanText): ruft je Textblock fn({ tm, halo, bx0, by0, rw, rh, ink })
   * auf – tm = Buchstaben samt Logo-Elementen, halo = tm um einen schmalen Saum erweitert
   * (Rechteck bx0, by0, rw × rh), ink = Farbe der Schrift im Binärbild (1 = schwarz).
   */
  function textRegions(gray, rgba, w, h, blocks, pad, bold, fn) {
    for (const b of blocks) {
      const lineH = Math.max(2, b.lineH * h);
      let bx0 = Math.max(0, Math.floor(b.x1 * w)), by0 = Math.max(0, Math.floor(b.y1 * h));
      let bx1 = Math.min(w - 1, Math.ceil(b.x2 * w)), by1 = Math.min(h - 1, Math.ceil(b.y2 * h));
      if (bx1 - bx0 < 3 || by1 - by0 < 3) continue;

      // Schriftbereich selbst (mit kleinem Rand) und dessen Schwellwert
      const m = Math.round(lineH * 0.15);
      const tx0 = Math.max(0, bx0 - m), ty0 = Math.max(0, by0 - m);
      const tx1 = Math.min(w - 1, bx1 + m), ty1 = Math.min(h - 1, by1 + m);
      const tw = tx1 - tx0 + 1, th = ty1 - ty0 + 1;
      const minArea = Math.max(4, Math.round((lineH * 0.08) ** 2)); // kleinere Flächen: kein Buchstabenteil
      const otsu = otsuRect(gray, w, tx0, ty0, tx1, ty1);

      // Welche Pixel sind die Buchstaben? Kandidaten: dunkle bzw. helle Seite der Schwelle und die
      // Farbgruppen. Gewählt wird der mit den meisten abgegrenzten Pixeln (Flächen, die ganz im
      // Bereich liegen); eine Farbgruppe nur, wenn sie mindestens doppelt so viel findet wie die
      // Helligkeit – sonst gewinnt bei dunkler Schrift vor Laub leicht „Schrift + dunkle Blätter“.
      // „fetter“ (bold > 0) = mehr Pixel auf der Seite der Schrift.
      const dark = new Uint8Array(tw * th), light = new Uint8Array(tw * th);
      for (let y = ty0, k = 0; y <= ty1; y++) {
        for (let i = y * w + tx0, e = y * w + tx1; i <= e; i++, k++) {
          if (gray[i] < otsu + bold) dark[k] = 1;
          if (gray[i] >= otsu - bold) light[k] = 1;
        }
      }
      let best = null;
      for (const [kind, side] of [['dark', dark], ['light', light]]) {
        const parts = innerParts(side, tw, th, minArea);
        if (!best || parts.count > best.parts.count) best = { kind, parts };
      }
      if (rgba) {
        const gray0 = best.parts;
        // Spalten (je eine Zeilenhöhe breit) mit Buchstabenpixeln – wie weit die Schrift entlang der Zeile reicht
        const bins = Math.max(1, Math.ceil(tw / lineH));
        const spread = (mask) => {
          const cols = new Uint8Array(tw); // Spalten mit Buchstabenpixeln
          for (let k = 0, x = 0; k < mask.length; k++) {
            if (mask[k]) cols[x] = 1;
            if (++x === tw) x = 0;
          }
          const seen = new Uint8Array(bins);
          for (let x = 0; x < tw; x++) if (cols[x]) seen[Math.min(bins - 1, Math.floor(x / lineH))] = 1;
          return seen.reduce((a, v) => a + v, 0);
        };
        const graySpread = spread(gray0.mask);
        for (const group of colorGroups(rgba, w, tx0, ty0, tx1, ty1, bold)) {
          const parts = innerParts(group, tw, th, minArea);
          if (parts.count <= best.parts.count) continue;
          let take = parts.count > gray0.count * 2;
          // Farbige Schrift vor einem Verlauf: Die Helligkeit trennt nur einen Teil der Buchstaben (dort,
          // wo der Grund heller/dunkler ist). Die Farbgruppe enthält diese fast vollständig und reicht
          // deutlich weiter entlang der Zeile – dann sind die zusätzlichen Pixel die übrigen Buchstaben
          // (bei Schrift vor Laub deckt die dunkle Schrift schon die ganze Zeile ab)
          if (!take && gray0.count) {
            let inside = 0;
            for (let k = 0; k < parts.mask.length; k++) if (gray0.mask[k] && parts.mask[k]) inside++;
            const sp = spread(parts.mask);
            take = inside >= gray0.count * 0.9 && sp >= graySpread * 1.25 && sp - graySpread >= 2;
          }
          if (take) best = { kind: 'color', parts };
        }
      }
      const glyphs = best.parts;
      if (!glyphs.count) continue; // nichts Abgegrenztes gefunden – Bereich unverändert lassen

      // Hell zeichnen nur, wenn die Schrift deutlich heller ist als ihre Umgebung im Bereich – sonst
      // (dunkle Schrift oder kaum Unterschied, z. B. gelb vor Wolken) schwarz, damit sie lesbar bleibt
      let gs = 0, gn = 0, bs = 0, bn = 0;
      for (let y = ty0; y <= ty1; y++) {
        for (let x = tx0; x <= tx1; x++) {
          if (glyphs.mask[(y - ty0) * tw + x - tx0]) { gs += gray[y * w + x]; gn++; } else { bs += gray[y * w + x]; bn++; }
        }
      }
      const ink = bn && gs / gn > bs / bn + 40 ? 0 : 1; // Farbe der Schrift im Ergebnis (1 = schwarz)

      // übernommene Logo-Elemente (Fenster und Maske darin)
      let logo = null;

      // Logo-Elemente neben der Schrift einbeziehen – nur bei dunkler Schrift: Bei heller oder farbiger
      // Schrift auf einem Foto wären das Bildteile daneben (Äste, Wiese, Wolken), keine Logos
      if (pad > 0 && best.kind === 'dark') {
        const p = Math.round(lineH * pad);
        const wx0 = Math.max(0, bx0 - p), wy0 = Math.max(0, by0 - p);
        const wx1 = Math.min(w - 1, bx1 + p), wy1 = Math.min(h - 1, by1 + p);
        const ww = wx1 - wx0 + 1, wh = wy1 - wy0 + 1;
        const t0 = otsuRect(gray, w, wx0, wy0, wx1, wy1);
        const inkMask = new Uint8Array(ww * wh);
        for (let y = 0, k = 0; y < wh; y++) {
          for (let i = (wy0 + y) * w + wx0, e = i + ww; i < e; i++, k++) if (gray[i] < t0) inkMask[k] = 1;
        }
        // alle dunklen, zusammenhängenden Elemente, die vollständig im Suchfenster liegen
        const parts = labelParts(inkMask, ww, wh, true);
        const comps = parts.sizes.map((count, k) => {
          const cx0 = parts.x0[k], cy0 = parts.y0[k], cx1 = parts.x1[k], cy1 = parts.y1[k];
          const inside = (cx0 > 0 || wx0 === 0) && (cy0 > 0 || wy0 === 0) && (cx1 < ww - 1 || wx1 === w - 1) && (cy1 < wh - 1 || wy1 === h - 1);
          return {
            x0: wx0 + cx0, y0: wy0 + cy0, x1: wx0 + cx1, y1: wy0 + cy1,
            ok: inside && count > 4 && count < ww * wh * 0.4,
          };
        });
        // schrittweise wachsen: Elemente an der Schrift, dann Elemente an diesen (z. B. Zahnrad → Ähren)
        const near = Math.round(lineH * 0.5);
        let ux0 = bx0, uy0 = by0, ux1 = bx1, uy1 = by1;
        const used = new Uint8Array(comps.length);
        for (let pass = 0; pass < 4; pass++) {
          let grew = false;
          comps.forEach((c, k) => {
            if (used[k] || !c.ok) return;
            if (c.x0 <= ux1 + near && c.x1 >= ux0 - near && c.y0 <= uy1 + near && c.y1 >= uy0 - near) {
              used[k] = 1;
              grew = true;
              ux0 = Math.min(ux0, c.x0); uy0 = Math.min(uy0, c.y0);
              ux1 = Math.max(ux1, c.x1); uy1 = Math.max(uy1, c.y1);
            }
          });
          if (!grew) break;
        }
        bx0 = Math.max(wx0, ux0); by0 = Math.max(wy0, uy0); bx1 = Math.min(wx1, ux1); by1 = Math.min(wy1, uy1);
        inkMask.fill(0); // ab hier: nur noch die übernommenen Elemente
        parts.paint(used, inkMask, 1);
        logo = { wx0, wy0, ww, wh, mask: inkMask };
      }

      // Schrift werden nur: abgegrenzte Buchstaben im Textbereich + genau die übernommenen Logo-Elemente
      bx0 = Math.min(bx0, tx0); by0 = Math.min(by0, ty0);
      bx1 = Math.max(bx1, tx1); by1 = Math.max(by1, ty1);
      const rw = bx1 - bx0 + 1, rh = by1 - by0 + 1;
      const tm = new Uint8Array(rw * rh);
      const add = (mask, mx, my, mw, mh) => { // Maske (Bildlage mx, my) auf das Rechteck beschnitten übernehmen
        const xa = Math.max(bx0, mx), xb = Math.min(bx1, mx + mw - 1);
        for (let y = Math.max(by0, my); y <= Math.min(by1, my + mh - 1); y++) {
          for (let x = xa, k = (y - my) * mw + xa - mx, o = (y - by0) * rw + xa - bx0; x <= xb; x++, k++, o++) if (mask[k]) tm[o] = 1;
        }
      };
      add(glyphs.mask, tx0, ty0, tw, th);
      if (logo) add(logo.mask, logo.wx0, logo.wy0, logo.ww, logo.wh);
      // Schrift in ihrer Farbe, schmaler Saum darum in der Gegenfarbe (scharfe Kanten); der übrige
      // Hintergrund behält seine Darstellung (Rasterung/Linien) – keine Kästen
      const halo = boxDilate(tm, rw, rh, Math.max(1, Math.round(lineH * 0.08)));
      fn({ tm, halo, bx0, by0, rw, rh, ink });
    }
  }

  /** Quadratische Dilatation (separabel, gleitendes Fenster). */
  function boxDilate(src, w, h, r) {
    const tmp = new Uint8Array(w * h);
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      let cnt = 0;
      for (let x = -r; x < w + r; x++) {
        const add = x + r, rem = x - r - 1;
        if (add >= 0 && add < w) cnt += src[y * w + add];
        if (rem >= 0 && rem < w) cnt -= src[y * w + rem];
        if (x >= 0 && x < w) tmp[y * w + x] = cnt > 0 ? 1 : 0;
      }
    }
    // senkrecht: Anzahl je Spalte, zeilenweise über den Speicher (cachefreundlich)
    const cnt = new Int32Array(w);
    for (let y = -r; y < h; y++) {
      const add = (y + r) * w, rem = (y - r - 1) * w;
      if (y + r < h) for (let x = 0; x < w; x++) cnt[x] += tmp[add + x];
      if (rem >= 0) for (let x = 0; x < w; x++) cnt[x] -= tmp[rem + x];
      if (y >= 0) for (let x = 0, o = y * w; x < w; x++, o++) out[o] = cnt[x] > 0 ? 1 : 0;
    }
    return out;
  }

  /**
   * Deckkraft (0…255) für „Weißen Hintergrund transparent“ im Relief.
   * Mit Freistellmaske gilt die Maske (weiche Kante; helle = nahe Stellen im Motiv bleiben erhalten),
   * sonst wird reines Weiß transparent, das mit dem Bildrand zusammenhängt.
   */
  function reliefAlpha(gray8, w, h, maskAlpha) {
    const n = w * h;
    const a = new Uint8ClampedArray(n).fill(255);
    if (maskAlpha) {
      for (let i = 0; i < n; i++) a[i] = Math.round(maskAlpha[i] * 255);
      return a;
    }
    const WHITE = 254;
    const stack = [];
    const push = (i) => { if (a[i] && gray8[i] >= WHITE) { a[i] = 0; stack.push(i); } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (i >= w) push(i - w);
      if (i < n - w) push(i + w);
    }
    return a;
  }

  /** Graustufenbild (Relief) als Canvas – optional mit Deckkraft (alpha8). */
  function grayToCanvas(gray8, w, h, alpha8 = null) {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const px = new Uint32Array(img.data.buffer); // ein Zugriff je Pixel: 0xAABBGGRR
    if (alpha8) for (let p = 0; p < gray8.length; p++) px[p] = (gray8[p] * 0x010101) | (alpha8[p] << 24);
    else for (let p = 0; p < gray8.length; p++) px[p] = (gray8[p] * 0x010101) | 0xff000000;
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /** Farbbild (Modus Farben) als Canvas – leere Pixel transparent oder weiß. */
  function rgbaToCanvas(rgba8, w, h, transparent) {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!transparent) {
      const tmp = new OffscreenCanvas(w, h);
      tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba8), w, h), 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(tmp, 0, 0);
    } else {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba8), w, h), 0, 0);
    }
    return canvas;
  }

  /** Ergebnis (Binär- oder Graustufenbild) als Canvas. */
  function resultCanvas(r, transparent) {
    if (r.rgba8) return rgbaToCanvas(r.rgba8, r.w, r.h, transparent);
    return r.gray8 ? grayToCanvas(r.gray8, r.w, r.h, transparent ? r.alpha8 : null) : bitsToCanvas(r.bits, r.w, r.h, transparent);
  }

  /**
   * Motivkontur: setzt eine dünne schwarze Linie innen entlang der Grenze
   * zwischen Motiv und Hintergrund (aus der Maske). Wo das Motiv am Rand schon
   * dunkel ist, ändert sich nichts – sichtbar wird die Linie genau dort,
   * wo Motiv und Hintergrund nach der Umwandlung ineinander übergehen.
   * Die Bildränder zählen nicht als Grenze.
   * alpha: Deckung der Maske in w × h, falls schon gelesen (sonst aus maskCanvas).
   */
  function addSubjectLine(bits, maskCanvas, w, h, widthPx, alpha = maskAlpha(maskCanvas, w, h)) {
    const bg = new Uint8Array(w * h);
    let any = false;
    for (let i = 0; i < bg.length; i++) {
      if (alpha[i] < 0.5) { bg[i] = 1; any = true; }
    }
    if (!any) return bits;
    const r = Math.max(0.75, widthPx);
    const near = withinRadius(bg, w, h, r, 1);
    for (let i = 0; i < bits.length; i++) if (near[i] && !bg[i]) bits[i] = 1;
    return bits;
  }

  /** Gaußscher Weichzeichner (separabel) auf einem Float32-Graustufenbild. */
  function gaussBlur(gray, w, h, sigma) {
    if (!(sigma > 0.2)) return gray;
    const r = Math.ceil(sigma * 3);
    const k = new Float32Array(2 * r + 1);
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
    for (let i = 0; i < k.length; i++) k[i] /= sum;
    // Beide Richtungen sammeln zeilenweise in acc (Float64) – in derselben Reihenfolge der
    // Gewichte wie die einfache Doppelschleife, damit das Ergebnis bitgleich bleibt
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const acc = new Float64Array(w);
    const at = new Int32Array(2 * r + 1); // Anfang der Quellzeile je Gewicht
    const line = new Float32Array(w + 2 * r); // Zeile mit fortgesetzten Rändern
    for (let i = 0; i < at.length; i++) at[i] = i;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      line.fill(gray[row], 0, r);
      line.set(gray.subarray(row, row + w), r);
      line.fill(gray[row + w - 1], r + w);
      weightedRows(line, at, k, acc);
      tmp.set(acc, row);
    }
    for (let y = 0; y < h; y++) {
      for (let i = -r; i <= r; i++) at[i + r] = Math.min(h - 1, Math.max(0, y + i)) * w;
      weightedRows(tmp, at, k, acc);
      out.set(acc, y * w);
    }
    return out;
  }

  /** acc[x] = Summe über j von src[at[j] + x] · k[j], in der Reihenfolge der j (mindestens drei Gewichte, ungerade Anzahl). */
  function weightedRows(src, at, k, acc) {
    const n = acc.length;
    {
      const a = at[0], b = at[1], c = at[2], ka = k[0], kb = k[1], kc = k[2];
      for (let x = 0; x < n; x++) acc[x] = src[a + x] * ka + src[b + x] * kb + src[c + x] * kc;
    }
    let j = 3;
    for (; j + 3 < at.length; j += 4) {
      const a = at[j], b = at[j + 1], c = at[j + 2], d = at[j + 3];
      const ka = k[j], kb = k[j + 1], kc = k[j + 2], kd = k[j + 3];
      for (let x = 0; x < n; x++) acc[x] = acc[x] + src[a + x] * ka + src[b + x] * kb + src[c + x] * kc + src[d + x] * kd;
    }
    if (j < at.length) {
      const a = at[j], b = at[j + 1], ka = k[j], kb = k[j + 1];
      for (let x = 0; x < n; x++) acc[x] = acc[x] + src[a + x] * ka + src[b + x] * kb;
    }
  }

  /* ---------------- Ruhige Linien ---------------- */

  /**
   * Zhang-Suen-Verdünnung: Fällt ein Pixel weg? Je Teilschritt eine Tabelle über seine acht Nachbarn
   * (Bit 0 = oben, dann im Uhrzeigersinn).
   */
  const THIN_STEP = [0, 1].map((step) => Uint8Array.from({ length: 256 }, (_, around) => {
    const p = Array.from({ length: 8 }, (_, k) => around >> k & 1);
    const set = p.reduce((a, v) => a + v, 0);
    if (set < 2 || set > 6) return 0;
    let rises = 0; // Wechsel leer → gesetzt im Kreis
    for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) rises++;
    if (rises !== 1) return 0;
    const [up, , right, , down, , left] = p;
    return (step === 0 ? (up && right && down) || (right && down && left) : (up && right && left) || (up && down && left)) ? 0 : 1;
  }));

  /** Skelett (Zhang-Suen-Verdünnung) eines Binärbildes. */
  function thin(bits, w, h) {
    const img = new Uint8Array(bits);
    for (let x = 0; x < w; x++) { img[x] = 0; img[(h - 1) * w + x] = 0; }
    for (let y = 0; y < h; y++) { img[y * w] = 0; img[y * w + w - 1] = 0; }
    // Ob ein Pixel wegfällt, hängt nur von seinen acht Nachbarn ab (THIN_STEP je Teilschritt). Nach dem
    // ersten Durchlauf muss deshalb nur noch geprüft werden, wo ein Nachbar weggefallen ist.
    let count = 0;
    for (let i = 0; i < img.length; i++) if (img[i] !== 0) count++;
    const first = new Int32Array(count);
    const queued = new Uint8Array(img.length); // Bit je Teilschritt: Pixel steht schon in der Liste
    for (let i = 0, k = 0; k < count; i++) if (img[i] !== 0) { img[i] = 1; queued[i] = 3; first[k++] = i; }
    const work = [first, first.slice()]; // je Teilschritt: zu prüfende Pixel
    const len = [count, count];
    const del = new Int32Array(count);
    const nb = NB8(w);
    while (len[0] || len[1]) {
      for (let step = 0; step < 2; step++) {
        const list = work[step], n = len[step], bit = step + 1, table = THIN_STEP[step];
        len[step] = 0;
        let d = 0;
        for (let c = 0; c < n; c++) {
          const i = list[c];
          queued[i] &= ~bit;
          if (!img[i]) continue;
          const around = img[i - w] | img[i - w + 1] << 1 | img[i + 1] << 2 | img[i + w + 1] << 3
            | img[i + w] << 4 | img[i + w - 1] << 5 | img[i - 1] << 6 | img[i - w - 1] << 7;
          if (table[around]) del[d++] = i;
        }
        for (let c = 0; c < d; c++) img[del[c]] = 0;
        for (let c = 0; c < d; c++) {
          for (let o = 0; o < 8; o++) {
            const j = del[c] + nb[o];
            if (!img[j] || queued[j] === 3) continue;
            if (!(queued[j] & 1)) work[0][len[0]++] = j;
            if (!(queued[j] & 2)) work[1][len[1]++] = j;
            queued[j] = 3;
          }
        }
      }
    }
    return img;
  }

  const NB8 = (w) => [-w - 1, -w, -w + 1, 1, w + 1, w, w - 1, -1];

  /**
   * Skelett in Linienzüge zerlegen. Knoten sind Endpunkte (1 Nachbar) und Verzweigungen (≥ 3).
   * Rückgabe: [{ pts: Int32Array-artige Indexliste, closed }]
   */
  function skeletonPaths(sk, w, h) {
    const nb = Int32Array.from(NB8(w));
    const deg = new Uint8Array(sk.length);
    const pix = [];
    for (let i = 0; i < sk.length; i++) {
      if (!sk[i]) continue;
      pix.push(i);
      deg[i] = sk[i - w - 1] + sk[i - w] + sk[i - w + 1] + sk[i - 1] + sk[i + 1] + sk[i + w - 1] + sk[i + w] + sk[i + w + 1];
    }
    const isNode = (i) => deg[i] !== 2;
    const used = new Uint8Array(sk.length); // Nicht-Knoten-Pixel schon einem Linienzug zugeordnet
    const paths = [];
    const walk = (start, next) => {
      const pts = [start];
      let prev = start, cur = next;
      for (;;) {
        pts.push(cur);
        if (isNode(cur)) break;
        used[cur] = 1;
        let nxt = -1;
        for (let k = 0; k < 8; k++) {
          const j = cur + nb[k];
          if (!sk[j] || j === prev) continue;
          if (j === start ? pts.length > 2 : !(used[j] && !isNode(j))) { nxt = j; if (isNode(j) || j === start) break; }
        }
        if (nxt < 0 || nxt === start && pts.length < 3) break;
        prev = cur; cur = nxt;
        if (cur === start) { pts.push(cur); break; }
      }
      return pts;
    };
    for (const i of pix) {
      if (!isNode(i) || deg[i] === 0) continue;
      for (let k = 0; k < 8; k++) {
        const j = i + nb[k];
        if (!sk[j]) continue;
        if (isNode(j)) {
          if (j < i) continue; // direkt benachbarte Knoten nur einmal verbinden (schon von j aus erledigt)
          paths.push({ pts: [i, j], closed: false });
        } else if (!used[j]) {
          paths.push({ pts: walk(i, j), closed: false });
        }
      }
    }
    // geschlossene Schleifen ohne Knoten
    for (const i of pix) {
      if (used[i] || isNode(i)) continue;
      used[i] = 1;
      let nxt = -1;
      for (const o of nb) if (sk[i + o] && !used[i + o]) { nxt = i + o; break; }
      if (nxt < 0) continue;
      const pts = walk(i, nxt);
      paths.push({ pts, closed: pts[pts.length - 1] === i });
    }
    return { paths, deg };
  }

  /**
   * Quadrierter Abstand einzelner Pixel zum nächsten Hintergrundpixel – wie
   * distanceTransformSq(bits, w, h, 0, maxDist), aber nur für die Pixel gerechnet, die gefragt werden
   * (die Mittellinien sind ein kleiner Teil des Bildes). maxDist: höchstens 254.
   */
  function backgroundDistance(bits, w, h, maxDist) {
    const n = w * h, cap = maxDist + 1;
    const g = new Uint8Array(n); // senkrechter Abstand, cap = zu weit weg
    for (let i = 0; i < n; i++) {
      if (!bits[i]) continue;
      const d = i >= w ? g[i - w] : cap;
      g[i] = d < cap ? d + 1 : cap;
    }
    for (let i = n - w - 1; i >= 0; i--) {
      const d = g[i];
      if (d > 1 && d > g[i + w] + 1) g[i] = g[i + w] + 1; // 0 und 1 sind schon kleinstmöglich
    }
    return (i) => {
      const x = i % w, right = w - 1 - x, end = Math.max(x, right);
      let best = g[i] < cap ? g[i] * g[i] : Infinity;
      for (let dx = 1; dx <= end && dx * dx < best; dx++) {
        if (dx <= x && g[i - dx] < cap) best = Math.min(best, dx * dx + g[i - dx] * g[i - dx]);
        if (dx <= right && g[i + dx] < cap) best = Math.min(best, dx * dx + g[i + dx] * g[i + dx]);
      }
      return Math.fround(best);
    };
  }

  /** Ausläufer (ein Ende frei, anderes an einer Verzweigung) und kurze Einzelstriche aus den Linienzügen eines Skeletts entfernen. */
  function pruneSkeleton(paths, deg, w, h, minLenPx) {
    const len = (pts) => {
      let L = 0;
      for (let k = 1; k < pts.length; k++) {
        // Skelettpixel liegen nie am Bildrand: Versatz ±1 und ±w ist gerade, alles andere schräg
        const o = Math.abs(pts[k] - pts[k - 1]);
        L += o === 1 || o === w ? 1 : Math.SQRT2;
      }
      return L;
    };
    for (let pass = 0; pass < 2; pass++) {
      const nodeUse = new Uint8Array(w * h); // Linienenden je Knoten (höchstens zwei je Nachbar)
      for (const p of paths) {
        if (p.closed) continue;
        nodeUse[p.pts[0]]++;
        nodeUse[p.pts[p.pts.length - 1]]++;
      }
      const isFree = (i) => deg[i] <= 1 || nodeUse[i] === 1;
      paths = paths.filter((p) => {
        if (p.closed) return len(p.pts) >= minLenPx;
        const a = p.pts[0], b = p.pts[p.pts.length - 1];
        const fa = isFree(a), fb = isFree(b);
        const L = len(p.pts);
        if (fa && fb) return L >= minLenPx; // einzelner Strich
        if (fa || fb) return L >= minLenPx * 0.5; // Ausläufer an einer Verzweigung
        return true;
      });
    }
    return paths;
  }

  /** Mittellinien der Striche eines Binärbildes als Kanten zwischen Pixeln [a, b, a, b, …], ohne kurze Ausläufer. */
  function centerEdges(bits, w, h, minLenPx) {
    const { paths, deg } = skeletonPaths(thin(bits, w, h), w, h);
    const e = [];
    for (const { pts } of pruneSkeleton(paths, deg, w, h, minLenPx)) for (let k = 1; k < pts.length; k++) e.push(pts[k - 1], pts[k]);
    // An Treppenstufen bilden drei Pixel ein Dreieck, das eine durchgehende Linie zerteilen würde: die Schräge
    // entfällt, wenn es auch über Eck geht.
    const key = (a, b) => (a < b ? a * n + b : b * n + a), n = w * h, have = new Set();
    for (let i = 0; i < e.length; i += 2) have.add(key(e[i], e[i + 1]));
    const out = [];
    for (let i = 0; i < e.length; i += 2) {
      const a = e[i], b = e[i + 1], dy = Math.round((b - a) / w), dx = b - a - dy * w;
      if (dx && dy && [a + dx, a + dy * w].some((c) => have.has(key(a, c)) && have.has(key(c, b)))) continue;
      out.push(a, b);
    }
    return out;
  }

  /**
   * Ruhige Linien: Striche auf ihre Mittellinie reduzieren, Ausläufer und kurze Striche
   * entfernen, die Mittellinien glätten und mit gleichmäßiger Breite (Median je Strich) neu zeichnen.
   * smoothPx: Glättung (Gauß-Sigma entlang der Linie), minLenPx: kürzere Striche/Ausläufer entfallen.
   */
  function cleanLines(bits, w, h, smoothPx, minLenPx) {
    const depth2 = backgroundDistance(bits, w, h, 64);
    const sk = thin(bits, w, h);
    let { paths, deg } = skeletonPaths(sk, w, h);
    paths = pruneSkeleton(paths, deg, w, h, minLenPx);

    const out = new Uint8Array(w * h);
    const stamp = (x0, y0, x1, y1, r) => {
      const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r)), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + r));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r)), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + r));
      const vx = x1 - x0, vy = y1 - y0, l2 = vx * vx + vy * vy;
      const rr = (r + 0.05) * (r + 0.05);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (out[y * w + x]) continue;
          let t = l2 > 0 ? ((x - x0) * vx + (y - y0) * vy) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = x - x0 - t * vx, dy = y - y0 - t * vy;
          if (dx * dx + dy * dy <= rr) out[y * w + x] = 1;
        }
      }
    };
    const sigmaAll = Math.max(0, smoothPx);
    const gauss = (sigma) => {
      const R = Math.ceil(sigma * 2.5);
      const kern = new Float64Array(2 * R + 1);
      for (let i = -R; i <= R; i++) kern[i + R] = sigma > 0 ? Math.exp(-(i * i) / (2 * sigma * sigma)) : (i === 0 ? 1 : 0);
      const kernSum = new Float64Array(R + 1); // Summe der Gewichte je Fensterradius
      for (let r = 0; r <= R; r++) for (let i = -r; i <= r; i++) kernSum[r] += kern[i + R];
      return { R, kern, kernSum };
    };
    const gaussAll = gauss(sigmaAll);
    // Arbeitspuffer für alle Linien gemeinsam (viele kurze Linien: Anlegen je Linie kostet mehr als das Rechnen)
    let most = 0;
    for (const p of paths) most = Math.max(most, p.pts.length);
    const X = new Float64Array(most), Y = new Float64Array(most), GX = new Float64Array(most), GY = new Float64Array(most);
    const allWidths = new Float64Array(most);
    for (const p of paths) {
      let pts = p.pts;
      if (p.closed && pts.length > 1 && pts[0] === pts[pts.length - 1]) pts = pts.slice(0, -1);
      const n = pts.length;
      const widths = allWidths.subarray(0, n);
      for (let k = 0; k < n; k++) {
        X[k] = pts[k] % w; Y[k] = (pts[k] / w) | 0;
        widths[k] = 2 * Math.sqrt(depth2(pts[k])) - 1;
      }
      widths.sort();
      const width = Math.max(1, widths[widths.length >> 1]);
      // glätten (Enden bleiben fest, damit Verbindungen an Verzweigungen erhalten bleiben)
      let SX = X, SY = Y;
      // Geschlossene Linien zieht das Glätten nach innen, einen Kreis aus n Punkten auf das
      // exp(-2π²·sigma²/n²)-Fache. Höchstens n/12 (rund 13 %), sonst schrumpfen kleine Kreise zum Punkt.
      // Das gilt auch für Schlaufen an einer Verzweigung (Bogen im „P“): offen, aber Enden (fast) am selben Ort.
      const loop = p.closed || (n > 8 && Math.max(Math.abs(X[0] - X[n - 1]), Math.abs(Y[0] - Y[n - 1])) <= 3);
      const sigma = loop ? Math.min(sigmaAll, n / 12) : sigmaAll;
      if (sigma > 0.3 && n > 2) {
        const { R, kern, kernSum } = sigma === sigmaAll ? gaussAll : gauss(sigma);
        SX = GX; SY = GY;
        for (let k = 0; k < n; k++) {
          let ax = 0, ay = 0;
          // offene Linien: Fenster zum Ende hin verkleinern
          const r = p.closed ? R : Math.min(R, k, n - 1 - k);
          for (let i = -r; i <= r; i++) {
            const j = p.closed ? (k + i + n) % n : k + i; // geschlossen: R < n, der Index bleibt also positiv
            const wt = kern[i + R];
            ax += X[j] * wt; ay += Y[j] * wt;
          }
          SX[k] = ax / kernSum[r]; SY[k] = ay / kernSum[r];
        }
      }
      const r = width / 2;
      if (n === 1) stamp(SX[0], SY[0], SX[0], SY[0], r);
      for (let k = 1; k < n; k++) stamp(SX[k - 1], SY[k - 1], SX[k], SY[k], r);
      if (p.closed && n > 2) stamp(SX[n - 1], SY[n - 1], SX[0], SY[0], r);
    }
    return out;
  }

  return { faceFeatureRegions, faceFeatureLevels, process, processColor, rgbaToCanvas, ditherGray, bitsToCanvas, grayToCanvas, resultCanvas, otsu, targetSize, toGray, sharpen, adjust, silhouette, dilate, distanceTransformSq, labelParts, addSubjectLine, cleanLines, centerEdges, gaussBlur, thin, maskAlpha };
})();

if (typeof module !== 'undefined') module.exports = Processing;
