'use strict';

/**
 * Filter: verändern das Bild, bevor der Modus es umwandelt. Die Liste (Einstellung „filters“) läuft von oben nach
 * unten: [{ t: Filter, on: eingeschaltet, p: { [Regler]: Wert } }].
 *
 * Gerechnet wird im Worker (pipeline-worker.js); im Fenster dient die Datei nur als Verzeichnis der Filter und Regler.
 * Radien gelten für 1000 Pixel der längeren Bildseite. So wirkt ein Filter in der kleinen Vorschau genauso stark wie
 * im großen Bild.
 */
const Filters = (() => {
  const num = (key, label, min, max, step, def, unit = '', title = '') => ({ key, label, type: 'num', min, max, step, def, unit, title });
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const RADIUS = 'Bezogen auf 1000 Pixel der längeren Bildseite – wirkt bei jeder Bildgröße gleich.';

  /**
   * tone(p) → v ↦ v': gleiche Kennlinie für jeden Farbkanal (0…255, darf darüber hinausgehen).
   * pixels(data, w, h, p, seen): verändert die RGBA-Pixel direkt. def: Startwerte – so gewählt, dass man etwas sieht.
   * seen (Uint8, 255 = Motiv, 128 = halb durchsichtiger Rand, 0 = Hintergrund, oder null = ganzes Bild): Filter, die das Bild auswerten (area: true), messen nur hier –
   * sonst verfälschte der freigestellte Hintergrund das Ergebnis. cut: Freistellmaske, wenn das Bild erst danach
   * freigestellt wird (sonst null).
   */
  const FILTERS = [
    {
      id: 'tone', name: 'Helligkeit / Kontrast', desc: 'Macht das Bild heller oder dunkler und verstärkt oder mildert die Unterschiede.',
      params: [num('brightness', 'Helligkeit', -100, 100, 1, 0), num('contrast', 'Kontrast', -100, 100, 1, 15)],
      tone: (p) => {
        const c = p.contrast * 2.55, f = (259 * (c + 255)) / (255 * (259 - c)), b = p.brightness * 2.55;
        return (v) => f * (v + b - 128) + 128;
      },
    },
    {
      id: 'exposure', name: 'Belichtung', desc: 'Wie länger oder kürzer belichtet: +1 verdoppelt die Helligkeit. Schwarz bleibt schwarz.',
      params: [num('stops', 'Blendenstufen', -3, 3, 0.05, 0.5)],
      tone: (p) => { const f = 2 ** p.stops; return (v) => v * f; },
    },
    {
      id: 'gamma', name: 'Gamma', desc: 'Hellt die Mitteltöne auf (über 1) oder dunkelt sie ab (unter 1). Schwarz und Weiß bleiben.',
      params: [num('gamma', 'Gamma', 0.1, 4, 0.05, 1.5)],
      tone: (p) => (v) => 255 * (clamp(v, 0, 255) / 255) ** (1 / p.gamma),
    },
    {
      id: 'levels', name: 'Tonwertkorrektur', desc: 'Legt fest, ab wann etwas ganz schwarz bzw. ganz weiß ist. Gut für flaue Fotos.',
      params: [num('black', 'Schwarzpunkt', 0, 99, 1, 10, '%', 'Alles, was dunkler ist, wird schwarz.'), num('mid', 'Mitteltöne', 0.1, 4, 0.05, 1, '', 'Über 1 heller, unter 1 dunkler.'), num('white', 'Weißpunkt', 1, 100, 1, 90, '%', 'Alles, was heller ist, wird weiß.')],
      tone: (p) => {
        const lo = p.black * 2.55, hi = Math.max(lo + 1, p.white * 2.55);
        return (v) => 255 * clamp((v - lo) / (hi - lo), 0, 1) ** (1 / p.mid);
      },
    },
    {
      id: 'auto', name: 'Auto-Tonwerte', desc: 'Sucht Schwarz- und Weißpunkt selbst: Die dunkelste Stelle wird schwarz, die hellste weiß. Passt sich jedem Foto an.',
      params: [
        num('clip', 'Ränder abschneiden', 0, 5, 0.1, 0.5, '%', 'So viel der dunkelsten und der hellsten Pixel zählt nicht mit. Höher = mehr Kontrast, Lichter und Schatten verlieren Zeichnung.'),
        { key: 'mid', label: 'Mitteltöne ausgleichen', type: 'chk', def: false, title: 'Hellt zu dunkle Bilder auf und dunkelt zu helle ab' },
        { key: 'cast', label: 'Farbstich entfernen', type: 'chk', def: false, title: 'Jeden Farbkanal einzeln strecken, z. B. gegen vergilbtes Papier oder gelbes Lampenlicht' },
      ],
      area: true, pixels: autoLevels,
    },
    {
      id: 'clahe', name: 'Lokaler Kontrast', desc: 'Verstärkt den Kontrast in jedem Bildteil für sich. Holt Zeichnung aus Fell, Haaren, Wolken und dunkler Kleidung, ohne helle Säume.',
      params: [num('amount', 'Stärke', 1, 8, 0.1, 3, '', 'So stark dürfen Unterschiede höchstens wachsen. 1 = unverändert'), num('tiles', 'Feinheit', 2, 16, 1, 6, '', 'Anzahl der Felder auf der längeren Bildseite: wenige = ruhig und großflächig, viele = kleinteilig')],
      area: true, pixels: clahe,
    },
    {
      id: 'flat', name: 'Hintergrund ausgleichen', desc: 'Entfernt Schatten und Lichtverläufe von Papier, Holz oder einer Tafel. Für abfotografierte Zeichnungen, Schrift und Gravuren.',
      params: [
        num('radius', 'Größe', 2, 100, 1, 25, '', `Größer als die breiteste dunkle Stelle wählen, die erhalten bleiben soll. ${RADIUS}`),
        num('amount', 'Stärke', 0, 100, 1, 100, '%'),
        { key: 'light', label: 'Heller Hintergrund', type: 'chk', def: true, title: 'Aus: helle Zeichnung auf dunklem Grund, z. B. Kreidetafel' },
      ],
      area: true, pixels: flatten,
    },
    {
      id: 'hsb', name: 'Farbton / Sättigung', desc: 'Verschiebt Farben, macht sie kräftiger oder blasser. Im Modus Farben am deutlichsten zu sehen.',
      params: [num('hue', 'Farbton', -180, 180, 1, 0, '°'), num('sat', 'Sättigung', -100, 100, 1, 50), num('value', 'Helligkeit', -100, 100, 1, 0)],
      pixels: hsb,
    },
    {
      id: 'swap', name: 'Farbe ersetzen', desc: 'Macht aus einer Farbe eine andere: Stempel, Karolinien, Flecken oder farbiges Papier weiß, eine zu helle Schrift schwarz.',
      params: [
        { key: 'from', label: 'Diese Farbe', type: 'col', def: '#d02828', title: 'Farbfeld anklicken, dann mit der Pipette ins Original klicken' },
        { key: 'to', label: 'Ersetzen durch', type: 'col', def: '#ffffff', title: 'Weiß wird nicht graviert' },
        num('tol', 'Toleranz', 1, 100, 1, 25, '', 'Wie ähnlich eine Farbe sein muss. Bei bunten Farben zählen hellere und dunklere Töne mit.'),
        num('soft', 'Weicher Übergang', 0, 100, 1, 40, '%', 'Ähnliche Farben knapp über der Toleranz werden noch teilweise ersetzt – vermeidet harte Ränder.'),
      ],
      pixels: swapColor,
    },
    {
      id: 'gray', name: 'Graustufen', desc: 'Nimmt die Farbe heraus. Der Farbfilter bestimmt, welche Farben dabei hell werden – z. B. Haut mit „Rot“.',
      params: [{ key: 'mix', label: 'Farbfilter', type: 'sel', def: 'normal', options: [['normal', 'Keiner (wie das Auge)'], ['red', 'Rot – Haut und Rotes hell, Himmel dunkel'], ['green', 'Grün – Blätter hell'], ['blue', 'Blau – Himmel hell, Haut dunkel']] }],
      pixels: (data, w, h, p) => {
        const [r, g, b] = { red: [1, 0, 0], green: [0, 1, 0], blue: [0, 0, 1] }[p.mix] || [0.299, 0.587, 0.114];
        for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = r * data[i] + g * data[i + 1] + b * data[i + 2];
      },
    },
    {
      id: 'invert', name: 'Invertieren', desc: 'Negativ: Hell und Dunkel werden vertauscht.', params: [],
      tone: () => (v) => 255 - clamp(v, 0, 255),
    },
    {
      id: 'posterize', name: 'Tonstufen', desc: 'Fasst Helligkeiten zu wenigen Stufen zusammen, wie bei einem Plakat. Beim Relief entstehen Terrassen.',
      params: [num('levels', 'Stufen', 2, 16, 1, 4)],
      tone: (p) => { const n = p.levels - 1; return (v) => (Math.round((clamp(v, 0, 255) / 255) * n) / n) * 255; },
    },
    {
      id: 'threshold', name: 'Schwelle', desc: 'Nur noch Schwarz und Weiß, ohne Zwischentöne.',
      params: [num('level', 'Schwelle', 0, 100, 1, 50, '%', 'Dunklere Stellen werden schwarz, hellere weiß.')],
      pixels: (data, w, h, p) => {
        const t = p.level * 2.55;
        for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = luma(data, i) < t ? 0 : 255;
      },
    },
    {
      id: 'blur', name: 'Weichzeichnen', desc: 'Verwischt feine Einzelheiten und Rauschen gleichmäßig.',
      params: [num('radius', 'Radius', 0, 20, 0.1, 3, '', RADIUS)],
      pixels: (data, w, h, p) => eachPlane(data, w, h, (plane) => blur(plane, w, h, p.radius * unit(w, h))),
    },
    {
      id: 'unsharp', name: 'Unscharf maskieren', desc: 'Schärft das Bild. Kleiner Radius hebt Einzelheiten hervor, großer Radius macht flaue Bereiche plastischer.',
      params: [num('radius', 'Radius', 0.1, 20, 0.1, 2, '', RADIUS), num('amount', 'Stärke', 0, 5, 0.05, 1.5)],
      pixels: (data, w, h, p) => eachPlane(data, w, h, (plane) => {
        const soft = blur(plane, w, h, p.radius * unit(w, h));
        for (let i = 0; i < plane.length; i++) plane[i] += p.amount * (plane[i] - soft[i]);
        return plane;
      }),
    },
    {
      id: 'median', name: 'Median', desc: 'Entfernt Körnung und kleine Flecken, Kanten bleiben scharf. Vereinfacht das Bild leicht.',
      params: [num('radius', 'Radius', 1, 6, 0.5, 3, '', RADIUS)],
      pixels: (data, w, h, p) => eachPlane(data, w, h, (plane) => median(plane, w, h, Math.max(1, Math.round(p.radius * unit(w, h))))),
    },
    {
      id: 'smooth', name: 'Flächen glätten', desc: 'Macht aus unruhigen Stellen glatte Flächen, kräftige Kanten und dünne Linien bleiben. Gut für Farben und zum Sticken.',
      params: [num('radius', 'Radius', 1, 60, 1, 20, '', RADIUS), num('tol', 'Toleranz', 1, 50, 1, 12, '%', 'Kleinere Unterschiede werden geglättet, größere gelten als Kante und bleiben.')],
      area: true, pixels: smoothAreas,
    },
    {
      id: 'edges', name: 'Kanten finden', desc: 'Zeichnet nur die Kanten des Bildes, Flächen werden leer.',
      params: [num('strength', 'Stärke', 0.1, 5, 0.05, 1.5), { key: 'dark', label: 'Dunkle Kanten auf Weiß', type: 'chk', def: true, title: 'Aus: helle Kanten auf Schwarz' }],
      pixels: edges,
    },
    {
      id: 'ink', name: 'Tusche', desc: 'Kräftige Linien und gefüllte Schatten wie mit Tusche oder im Holzschnitt, dazwischen bleibt es weiß. Ohne KI.',
      params: [
        num('width', 'Strichbreite', 0.5, 6, 0.1, 1.5, '', `Größer = weniger, kräftigere Linien. ${RADIUS}`),
        num('lines', 'Linien', 0, 100, 1, 50, '%', 'Höher = auch schwache Kanten werden zu Linien. 0 = nur Schatten.'),
        num('shade', 'Schatten', 0, 100, 1, 30, '%', 'Was dunkler ist, wird schwarz gefüllt. 0 = nur Linien.'),
      ],
      area: true, pixels: ink,
    },
  ];

  const byId = new Map(FILTERS.map((f) => [f.id, f]));
  const luma = (data, i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const unit = (w, h) => Math.max(w, h) / 1000;

  function hsb(data, w, h, p) {
    const dh = p.hue / 60, fs = 1 + p.sat / 100, fv = 1 + p.value / 100;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
      const v = Math.min(255, max * fv);
      if (!d) { data[i] = data[i + 1] = data[i + 2] = v; continue; }
      let t = (max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) + dh;
      t = ((t % 6) + 6) % 6;
      const c = v * Math.min(1, (d / max) * fs); // Abstand zwischen stärkstem und schwächstem Kanal
      for (let k = 0; k < 3; k++) {
        // Anteil des Kanals am Farbkreis (Rot bei 0, Grün bei 2, Blau bei 4)
        const q = (t - 2 * k + 9) % 6; // 3 = genau auf dem Kanal
        data[i + k] = v - c * clamp(Math.abs(q - 3) - 1, 0, 1);
      }
    }
  }

  /** Jeden Farbkanal als Float32Array bearbeiten; graue Bilder nur einmal statt dreimal. */
  function eachPlane(data, w, h, fn) {
    const n = w * h;
    let gray = true;
    for (let i = 0; i < data.length && gray; i += 4) gray = data[i] === data[i + 1] && data[i] === data[i + 2];
    for (let c = 0; c < (gray ? 1 : 3); c++) {
      const plane = new Float32Array(n);
      for (let p = 0, i = c; p < n; p++, i += 4) plane[p] = data[i];
      const out = fn(plane);
      for (let p = 0, i = c; p < n; p++, i += 4) data[i] = out[p];
    }
    if (gray) for (let i = 0; i < data.length; i += 4) data[i + 1] = data[i + 2] = data[i];
  }

  /**
   * Gaußscher Weichzeichner, Randpixel werden fortgesetzt. Kleine Radien genau, große als drei gleitende Mittelwerte
   * – die Rechenzeit hängt dann nicht vom Radius ab.
   */
  function blur(src, w, h, sigma) {
    if (!(sigma > 0.15)) return src.slice();
    let pass;
    if (sigma < 3) {
      const r = Math.ceil(sigma * 3), k = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
      const sum = k.reduce((a, v) => a + v, 0);
      const weights = k.map((v) => v / sum);
      pass = (line, n, out, at, step) => {
        for (let x = 0; x < n; x++) {
          let a = 0;
          for (let j = -r; j <= r; j++) a += weights[j + r] * line[clamp(x + j, 0, n - 1)];
          out[at + x * step] = a;
        }
      };
    } else {
      // Breiten nach der üblichen Näherung: drei Mittelwerte mit zusammen gleicher Streuung
      const ideal = Math.sqrt(4 * sigma * sigma + 1), lo = Math.floor(ideal) - (Math.floor(ideal) % 2 ? 0 : 1);
      const few = Math.round((12 * sigma * sigma - 3 * lo * lo - 12 * lo - 9) / (-4 * lo - 4));
      const radii = [0, 1, 2].map((i) => ((i < few ? lo : lo + 2) - 1) / 2);
      const buf = new Float32Array(Math.max(w, h));
      pass = (line, n, out, at, step) => {
        let a = line, b = buf;
        for (const r of radii) {
          let sum = 0;
          for (let j = -r; j <= r; j++) sum += a[clamp(j, 0, n - 1)];
          for (let x = 0; x < n; x++) {
            b[x] = sum / (2 * r + 1);
            sum += a[Math.min(n - 1, x + r + 1)] - a[Math.max(0, x - r)];
          }
          [a, b] = [b, a];
        }
        for (let x = 0; x < n; x++) out[at + x * step] = a[x];
      };
    }
    const line = new Float32Array(Math.max(w, h)), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) line[x] = src[y * w + x];
      pass(line, w, out, y * w, 1);
    }
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) line[y] = out[y * w + x];
      pass(line, h, out, x, w);
    }
    return out;
  }

  /**
   * Median im Quadrat mit Radius r: gleitendes Histogramm, der Median wandert nur ein Stück mit. Bei großem Radius
   * zählt nur jede zweite, dritte … Zeile (höchstens 17) – das ist viel schneller und kaum zu unterscheiden.
   */
  function median(src, w, h, r) {
    const out = new Float32Array(w * h), hist = new Int32Array(256);
    const gap = Math.ceil(r / 8), side = Math.floor(r / gap); // Zeilenabstand und Zeilen je Seite
    const rows = new Int32Array(2 * side + 1);
    const half = ((2 * r + 1) * rows.length) >> 1; // so viele Werte liegen unter dem Median
    for (let y = 0; y < h; y++) {
      for (let j = -side; j <= side; j++) rows[j + side] = clamp(y + j * gap, 0, h - 1) * w;
      hist.fill(0);
      let m = 0, below = 0; // below: Anzahl der Werte < m
      for (const row of rows) for (let i = -r; i <= r; i++) hist[src[row + clamp(i, 0, w - 1)] | 0]++;
      for (let x = 0; x < w; x++) {
        if (x) {
          const gone = Math.max(0, x - r - 1), come = Math.min(w - 1, x + r);
          for (let j = 0; j < rows.length; j++) {
            const a = src[rows[j] + gone] | 0, b = src[rows[j] + come] | 0;
            hist[a]--; if (a < m) below--;
            hist[b]++; if (b < m) below++;
          }
        }
        while (below > half) below -= hist[--m];
        while (below + hist[m] <= half) below += hist[m++];
        out[y * w + x] = m;
      }
    }
    return out;
  }

  /** Kanten (Sobel) auf der Helligkeit. Der Abstand der Messpunkte wächst mit dem Bild, damit die Kanten gleich breit bleiben. */
  function edges(data, w, h, p) {
    const n = w * h, d = Math.max(1, Math.round(unit(w, h)));
    let g = new Float32Array(n);
    for (let i = 0, q = 0; q < n; i += 4, q++) g[q] = luma(data, i);
    if (d > 1) g = blur(g, w, h, d * 0.6);
    for (let y = 0; y < h; y++) {
      const u = Math.max(0, y - d) * w, m = y * w, o = Math.min(h - 1, y + d) * w;
      for (let x = 0; x < w; x++) {
        const l = Math.max(0, x - d), r = Math.min(w - 1, x + d);
        const gx = g[u + r] + 2 * g[m + r] + g[o + r] - g[u + l] - 2 * g[m + l] - g[o + l];
        const gy = g[o + l] + 2 * g[o + x] + g[o + r] - g[u + l] - 2 * g[u + x] - g[u + r];
        const v = (Math.hypot(gx, gy) / 4) * p.strength;
        const i = 4 * (m + x);
        data[i] = data[i + 1] = data[i + 2] = p.dark ? 255 - v : v;
      }
    }
  }

  const isGray = (data) => {
    for (let i = 0; i < data.length; i += 4) if (data[i] !== data[i + 1] || data[i] !== data[i + 2]) return false;
    return true;
  };

  /** Schwarz- und Weißpunkt aus der Verteilung der Helligkeit (cast: je Farbkanal), auf Wunsch auch die Mitteltöne. */
  function autoLevels(data, w, h, p, seen) {
    const hist = Array.from({ length: p.cast ? 3 : 1 }, () => new Uint32Array(256));
    let total = 0;
    for (let i = 0, q = 0; i < data.length; i += 4, q++) {
      if (seen && seen[q] < 255) continue; // halb durchsichtige Ränder sind schon mit Weiß gemischt
      total++;
      if (p.cast) for (let c = 0; c < 3; c++) hist[c][data[i + c]]++;
      else hist[0][Math.round(luma(data, i))]++;
    }
    if (!total) return;
    /** Grauwert, unter dem der Anteil f der Pixel liegt. */
    const at = (hi, f) => { let v = 0, sum = hi[0]; while (v < 255 && sum <= f * total) sum += hi[++v]; return v; };
    const ranges = hist.map((hi) => {
      let up = 255;
      for (let sum = hi[255]; up > 0 && sum <= (p.clip / 100) * total;) sum += hi[--up];
      return [at(hi, p.clip / 100), up];
    });
    // Fast einfarbiges Bild: nicht strecken, das verstärkte nur das Rauschen. Das gilt für alle Farbkanäle gemeinsam –
    // bliebe nur der schmalste stehen, entstünde ein neuer Farbstich.
    const flat = Math.max(...ranges.map(([lo, up]) => up - lo)) < 12;
    const luts = hist.map((hi, c) => {
      const lut = new Uint8ClampedArray(256), [lo, up] = ranges[c];
      const even = flat || up - lo < 2, from = even ? 0 : lo, span = even ? 255 : up - lo;
      const m = clamp((at(hi, 0.5) - from) / span, 0.02, 0.98);
      const g = p.mid ? clamp(Math.log(0.5) / Math.log(m), 0.4, 2.5) : 1;
      for (let v = 0; v < 256; v++) lut[v] = 255 * clamp((v - from) / span, 0, 1) ** g;
      return lut;
    });
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = luts[c % luts.length][data[i + c]];
  }

  /**
   * Lokaler Kontrast (CLAHE): je Feld eine eigene Kennlinie aus der Verteilung der Helligkeit, begrenzt durch „Stärke“,
   * zwischen den Feldern fließend. Farbbilder ändern nur die Helligkeit.
   */
  function clahe(data, w, h, p, seen) {
    const side = Math.max(w, h) / p.tiles, nx = Math.max(1, Math.round(w / side)), ny = Math.max(1, Math.round(h / side));
    const hists = Array.from({ length: nx * ny }, () => new Float32Array(256)), all = new Float32Array(256);
    const tile = (v, n, size) => Math.min(n - 1, Math.floor((v * n) / size));
    const col = Int32Array.from({ length: w }, (_, x) => tile(x, nx, w));
    const count = new Float64Array(nx * ny);
    for (let y = 0, q = 0; y < h; y++) {
      const row = tile(y, ny, h) * nx;
      for (let x = 0; x < w; x++, q++) {
        if (seen && seen[q] < 255) continue;
        const v = Math.round(luma(data, 4 * q));
        hists[row + col[x]][v]++;
        count[row + col[x]]++;
      }
    }
    let total = 0;
    hists.forEach((hi, i) => { total += count[i]; for (let v = 0; v < 256; v++) all[v] += hi[v]; });
    if (!total) return;
    const area = (w * h) / (nx * ny);
    const luts = hists.map((hi, i) => {
      // Felder mit viel freigestelltem Hintergrund: Der Rest zählt wie das ganze Motiv
      const fill = Math.max(0, area - count[i]) / total, sum = count[i] + fill * total;
      for (let v = 0; v < 256; v++) hi[v] += fill * all[v];
      // Kein Grauwert darf – samt seinem Teil des verteilten Überschusses – mehr als das „Stärke“-Fache des Durchschnitts
      // haben. Bei 1 bleibt so alles, wie es ist.
      const most = (p.amount * sum) / 256;
      let lo = 0, limit = most, over = 0;
      for (let k = 0; k < 16; k++) {
        const cut = (lo + limit) / 2;
        over = 0;
        for (let v = 0; v < 256; v++) if (hi[v] > cut) over += hi[v] - cut;
        if (cut + over / 256 > most) limit = cut; else lo = cut;
      }
      over = 0;
      for (let v = 0; v < 256; v++) if (hi[v] > lo) { over += hi[v] - lo; hi[v] = lo; }
      const lut = new Float32Array(256);
      for (let v = 0, acc = 0; v < 256; v++) {
        const n = hi[v] + over / 256;
        lut[v] = acc + n / 2;
        acc += n;
      }
      // Schwarz bleibt Schwarz, Weiß bleibt Weiß
      const first = lut[0], span = lut[255] - first;
      return lut.map((v) => (255 * (v - first)) / span);
    });
    /** Nachbarfelder und Anteil für eine Zeile oder Spalte. */
    const between = (v, n, size) => {
      const t = ((v + 0.5) * n) / size - 0.5, a = clamp(Math.floor(t), 0, n - 1);
      return [a, Math.min(n - 1, a + 1), clamp(t - a, 0, 1)];
    };
    const xs = Array.from({ length: w }, (_, x) => between(x, nx, w));
    for (let y = 0, i = 0; y < h; y++) {
      const [ya, yb, fy] = between(y, ny, h);
      for (let x = 0; x < w; x++, i += 4) {
        const [xa, xb, fx] = xs[x], l = luma(data, i), v = Math.round(l);
        const a = luts[ya * nx + xa][v] * (1 - fx) + luts[ya * nx + xb][v] * fx;
        const b = luts[yb * nx + xa][v] * (1 - fx) + luts[yb * nx + xb][v] * fx;
        const d = a * (1 - fy) + b * fy - l;
        data[i] += d; data[i + 1] += d; data[i + 2] += d;
      }
    }
  }

  /** Größter Wert (sign = 1) bzw. kleinster (sign = -1) im Quadrat mit Radius r; NaN = unbekannt, zählt nicht. */
  function extreme(src, w, h, r, sign) {
    const pass = (from, n, lines, step, next) => {
      const out = new Float32Array(w * h);
      for (let l = 0; l < lines; l++) for (let x = 0; x < n; x++) {
        let best = NaN;
        for (let k = Math.max(0, x - r), end = Math.min(n - 1, x + r); k <= end; k++) {
          const v = from[l * next + k * step];
          if (v === v && !(sign * v <= sign * best)) best = v;
        }
        out[l * next + x * step] = best;
      }
      return out;
    };
    return pass(pass(src, w, h, 1, w), h, w, w, 1);
  }

  /**
   * Hintergrund ausgleichen: Der Untergrund wird auf einem groben Raster geschätzt (dunkle Stellen bis zur „Größe“
   * zugewachsen, dann verwischt) und das Bild dadurch geteilt – Papier wird überall gleich weiß, auch im Schatten.
   */
  function flatten(data, w, h, p, seen) {
    const f = Math.min(1, 250 / Math.max(w, h)), gw = Math.max(1, Math.round(w * f)), gh = Math.max(1, Math.round(h * f));
    const exact = (p.radius * Math.max(gw, gh)) / 1000, r = Math.max(1, Math.round(exact)), t = p.amount / 100;
    const soft = Math.max(1, exact) / 2; // nicht gerundet, damit jede Stufe des Reglers wirkt
    const gx = Int32Array.from({ length: w }, (_, x) => Math.min(gw - 1, Math.floor((x * gw) / w)));
    // Lage jeder Spalte zwischen zwei Rasterpunkten
    const pos = (v, n, size) => { const u = clamp(((v + 0.5) * n) / size - 0.5, 0, n - 1), a = Math.min(Math.max(0, n - 2), Math.floor(u)); return [a, Math.min(n - 1, a + 1), u - a]; };
    const xs = Array.from({ length: w }, (_, x) => pos(x, gw, w));
    for (let c = 0, n = isGray(data) ? 1 : 3; c < n; c++) {
      const sum = new Float32Array(gw * gh), cnt = new Float32Array(gw * gh);
      for (let y = 0, q = 0; y < h; y++) {
        const row = Math.min(gh - 1, Math.floor((y * gh) / h)) * gw;
        for (let x = 0; x < w; x++, q++) {
          if (seen && seen[q] < 255) continue;
          const v = data[4 * q + c], g = row + gx[x];
          sum[g] += p.light ? v : 255 - v;
          cnt[g]++;
        }
      }
      const known = extreme(extreme(sum.map((v, i) => (cnt[i] ? v / cnt[i] : NaN)), gw, gh, r, 1), gw, gh, r, -1);
      // verwischen, ohne unbekannte Stellen mitzuzählen
      const base = blur(known.map((v) => v || 0), gw, gh, soft), share = blur(known.map((v) => (v === v ? 1 : 0)), gw, gh, soft);
      let top = 0;
      for (let i = 0; i < base.length; i++) { base[i] = share[i] > 0.01 ? base[i] / share[i] : NaN; if (base[i] > top) top = base[i]; }
      // höchstens vierfach aufhellen: sonst würden große dunkle Flächen zu Rauschen
      const least = Math.max(8, top / 4);
      for (let i = 0; i < base.length; i++) base[i] = base[i] === base[i] ? Math.max(least, base[i]) : 255;
      for (let y = 0, i = c; y < h; y++) {
        const [ya, yb, fy] = pos(y, gh, h), a = ya * gw, b = yb * gw;
        for (let x = 0; x < w; x++, i += 4) {
          const [xa, xb, fx] = xs[x];
          const bg = (base[a + xa] * (1 - fx) + base[a + xb] * fx) * (1 - fy) + (base[b + xa] * (1 - fx) + base[b + xb] * fx) * fy;
          const v = p.light ? data[i] : 255 - data[i], out = v + t * ((255 * v) / bg - v);
          data[i] = p.light ? out : 255 - out;
        }
      }
      if (n === 1) for (let i = 0; i < data.length; i += 4) data[i + 1] = data[i + 2] = data[i];
    }
  }

  /**
   * Flächen glätten, Kanten behalten (Domain Transform, rekursiv – Gastal/Oliveira 2011): Jeder Pixel übernimmt Farbe von
   * seinen Nachbarn, an einer Kante reißt die Weitergabe ab. Die Rechenzeit hängt nicht vom Radius ab.
   */
  function smoothAreas(data, w, h, p, seen) {
    const n = isGray(data) ? 1 : 3, size = w * h, rounds = 3, CUT = 766; // CUT: Rand des freigestellten Motivs
    const sigma = p.radius * unit(w, h), slope = sigma / (p.tol * 2.55 * 3);
    // Unterschied zum linken bzw. oberen Nachbarn: Summe der drei Farbkanäle, 0…765
    const diff = (step, skip) => {
      const d = new Uint16Array(size);
      for (let q = step; q < size; q++) {
        if (skip(q)) continue;
        const i = 4 * q, j = i - 4 * step;
        d[q] = seen && (seen[q] < 128) !== (seen[q - step] < 128) ? CUT : Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]);
      }
      return d;
    };
    const dx = diff(1, (q) => q % w === 0), dy = diff(w, () => false);
    const keeps = Array.from({ length: rounds }, (_, k) => {
      const s = (sigma * Math.sqrt(3) * 2 ** (rounds - 1 - k)) / Math.sqrt(4 ** rounds - 1);
      return Float32Array.from({ length: CUT + 1 }, (_, d) => (d === CUT ? 0 : Math.exp((-Math.SQRT2 / s) * (1 + slope * d))));
    });
    // ein Farbkanal nach dem anderen: bei großen Fotos zählt jeder Zwischenspeicher
    const a = new Float32Array(size);
    for (let c = 0; c < n; c++) {
      for (let q = 0; q < size; q++) a[q] = data[4 * q + c];
      for (const keep of keeps) {
        for (let y = 0; y < h; y++) {
          const first = y * w, last = first + w - 1;
          for (let q = first + 1; q <= last; q++) a[q] += keep[dx[q]] * (a[q - 1] - a[q]);
          for (let q = last - 1; q >= first; q--) a[q] += keep[dx[q + 1]] * (a[q + 1] - a[q]);
        }
        for (let q = w; q < size; q++) a[q] += keep[dy[q]] * (a[q - w] - a[q]);
        for (let q = size - w - 1; q >= 0; q--) a[q] += keep[dy[q + w]] * (a[q + w] - a[q]);
      }
      for (let q = 0; q < size; q++) for (let k = c; k < (n === 1 ? 3 : c + 1); k++) data[4 * q + k] = a[q];
    }
  }

  /**
   * Tusche (nach XDoG, Winnemöller 2012): Linien sind die dunkle Seite einer Kante – Unterschied zweier verschieden stark
   * verwischter Bilder. Dazu alles schwarz, was dunkler ist als „Schatten“; helle Kanten bleiben darin ausgespart.
   * Freigestelltes liegt auf Weiß (cut), dadurch bekommt ein dunkles Motiv wie in der Vorschau eine Kontur.
   */
  function ink(data, w, h, p, seen, cut) {
    const size = w * h, sigma = p.width * unit(w, h), g = new Float32Array(size);
    for (let i = 0, q = 0; q < size; i += 4, q++) g[q] = cut ? 255 + ((luma(data, i) - 255) * cut[q]) / 255 : luma(data, i);
    const fine = blur(g, w, h, sigma), wide = blur(g, w, h, sigma * 1.6);
    const least = 14 * 0.03 ** (p.lines / 100), level = p.shade * 2.55; // schwächste Kante, die noch eine Linie wird (Grauwerte)
    for (let q = 0, i = 0; q < size; q++, i += 4) {
      const edge = fine[q] - wide[q];
      const line = p.lines ? clamp((-edge - least) / least, 0, 1) : 0;
      const shade = p.shade ? clamp((level - fine[q] - 6 * edge) / 16 + 0.5, 0, 1) : 0;
      data[i] = data[i + 1] = data[i + 2] = 255 * (1 - Math.max(line, shade));
    }
  }

  const LINEAR = Float32Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  /** sRGB → CIELAB: Abstände entsprechen etwa dem Sehen. */
  function lab(r, g, b) {
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), R = LINEAR[r], G = LINEAR[g], B = LINEAR[b];
    const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

  /** Farbe ersetzen. Bei bunten Farben zählt die Helligkeit weniger – dann werden auch Schattierungen der Farbe getroffen. */
  function swapColor(data, w, h, p) {
    const [l, a, b] = lab(...rgbOf(p.from)), to = rgbOf(p.to), light = 1 - 0.6 * Math.min(1, Math.hypot(a, b) / 40);
    const far = p.tol * (1 + p.soft / 100);
    const known = new Uint8Array(1 << 24); // Anteil je Farbe + 1 (0 = noch nicht berechnet)
    for (let i = 0; i < data.length; i += 4) {
      const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      let t = known[key];
      if (!t) {
        const c = lab(data[i], data[i + 1], data[i + 2]), d = Math.hypot(light * (c[0] - l), c[1] - a, c[2] - b);
        t = known[key] = 1 + Math.round(254 * (d <= p.tol ? 1 : d >= far ? 0 : (far - d) / (far - p.tol)));
      }
      if (t > 1) for (let k = 0; k < 3; k++) data[i + k] += ((to[k] - data[i + k]) * (t - 1)) / 254;
    }
  }

  /** Deckung des Motivs in drei Stufen: 255 = deckend, 128 = halb durchsichtiger Rand, 0 = Hintergrund. */
  function motif(alpha, mask) {
    const out = new Uint8Array((alpha || mask).length);
    let full = 0, half = 0;
    for (let q = 0; q < out.length; q++) {
      const a = alpha && mask ? (alpha[q] * mask[q]) / 255 : (alpha || mask)[q];
      if (a >= 250) { out[q] = 255; full++; } else if (a >= 128) { out[q] = 128; half++; }
    }
    // durchgehend halb durchsichtiges Motiv: dann zählt eben das
    if (full < half / 10) for (let q = 0; q < out.length; q++) if (out[q]) out[q] = 255;
    return out;
  }

  /** Startwerte eines Filters. */
  const defaults = (id) => Object.fromEntries((byId.get(id)?.params || []).map((q) => [q.key, q.def]));

  /** Liste aus Einstellungen prüfen: Unbekanntes fällt weg, fehlende und ungültige Werte werden ersetzt. */
  function clean(list) {
    if (!Array.isArray(list)) return [];
    return list.filter((f) => f && byId.has(f.t)).slice(0, 30).map((f) => {
      const p = {};
      for (const q of byId.get(f.t).params) {
        const v = f.p ? f.p[q.key] : undefined;
        if (q.type === 'num') p[q.key] = typeof v === 'number' && Number.isFinite(v) ? clamp(v, q.min, q.max) : q.def;
        else if (q.type === 'col') p[q.key] = /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : q.def;
        else if (q.type === 'chk') p[q.key] = typeof v === 'boolean' ? v : q.def;
        else p[q.key] = q.options.some(([o]) => o === v) ? v : q.def;
      }
      return { t: f.t, on: f.on !== false, p };
    });
  }

  /** Nur die eingeschalteten Filter. */
  const active = (list) => clean(list).filter((f) => f.on);

  /** Wertet ein wirksamer Filter das Bild aus? Dann gehört die Freistellmaske zur Rechnung (apply: mask) und zur Kennung. */
  const usesMask = (list) => active(list).some((f) => byId.get(f.t).area);

  /** Kennung der wirksamen Filter ('' = keine). */
  const sig = (list) => active(list).map((f) => `${f.t}(${Object.values(f.p).join()})`).join('>');

  /**
   * Filter der Reihe nach auf RGBA-Pixel anwenden (verändert data). Durchsichtige Stellen zählen als Weiß, die
   * Deckkraft bleibt. Aufeinanderfolgende Kennlinien werden zu einer verrechnet – so gehen keine Tonwerte verloren.
   * mask (Deckung der Freistellmaske in w × h, 0…255, oder null): Das Bild wird erst nach den Filtern freigestellt; was außerhalb
   * liegt, zählt für auswertende Filter nicht.
   */
  function apply(data, w, h, list, mask = null) {
    const todo = active(list);
    if (!todo.length) return data;
    let alpha = null;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { alpha = new Uint8ClampedArray(w * h); break; }
    if (alpha) {
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const a = alpha[p] = data[i + 3];
        for (let c = 0; c < 3; c++) data[i + c] = 255 + ((data[i + c] - 255) * a) / 255;
        data[i + 3] = 255;
      }
    }
    const seen = alpha || mask ? motif(alpha, mask) : null;
    for (let k = 0; k < todo.length;) {
      const f = byId.get(todo[k].t);
      if (f.tone) {
        const steps = [];
        for (; k < todo.length && byId.get(todo[k].t).tone; k++) steps.push(byId.get(todo[k].t).tone(todo[k].p));
        const lut = new Uint8ClampedArray(256);
        // jede Kennlinie begrenzt wie bei einzelner Anwendung auf 0…255
        for (let v = 0; v < 256; v++) lut[v] = steps.reduce((x, fn) => clamp(fn(x), 0, 255), v);
        for (let i = 0; i < data.length; i += 4) { data[i] = lut[data[i]]; data[i + 1] = lut[data[i + 1]]; data[i + 2] = lut[data[i + 2]]; }
      } else {
        f.pixels(data, w, h, todo[k].p, seen, mask);
        k++;
      }
    }
    if (alpha) for (let p = 0; p < alpha.length; p++) data[4 * p + 3] = alpha[p];
    return data;
  }

  return { FILTERS, get: (id) => byId.get(id), defaults, clean, active, usesMask, sig, apply };
})();

if (typeof module !== 'undefined') module.exports = Filters;
