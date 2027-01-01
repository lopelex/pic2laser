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
   * pixels(data, w, h, p): verändert die RGBA-Pixel direkt. def: Startwerte – so gewählt, dass man etwas sieht.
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
      id: 'hsb', name: 'Farbton / Sättigung', desc: 'Verschiebt Farben, macht sie kräftiger oder blasser. Im Modus Farben am deutlichsten zu sehen.',
      params: [num('hue', 'Farbton', -180, 180, 1, 0, '°'), num('sat', 'Sättigung', -100, 100, 1, 50), num('value', 'Helligkeit', -100, 100, 1, 0)],
      pixels: hsb,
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
      id: 'edges', name: 'Kanten finden', desc: 'Zeichnet nur die Kanten des Bildes, Flächen werden leer.',
      params: [num('strength', 'Stärke', 0.1, 5, 0.05, 1.5), { key: 'dark', label: 'Dunkle Kanten auf Weiß', type: 'chk', def: true, title: 'Aus: helle Kanten auf Schwarz' }],
      pixels: edges,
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
        else if (q.type === 'chk') p[q.key] = typeof v === 'boolean' ? v : q.def;
        else p[q.key] = q.options.some(([o]) => o === v) ? v : q.def;
      }
      return { t: f.t, on: f.on !== false, p };
    });
  }

  /** Nur die eingeschalteten Filter. */
  const active = (list) => clean(list).filter((f) => f.on);

  /** Kennung der wirksamen Filter ('' = keine). */
  const sig = (list) => active(list).map((f) => `${f.t}(${Object.values(f.p).join()})`).join('>');

  /**
   * Filter der Reihe nach auf RGBA-Pixel anwenden (verändert data). Durchsichtige Stellen zählen als Weiß, die
   * Deckkraft bleibt. Aufeinanderfolgende Kennlinien werden zu einer verrechnet – so gehen keine Tonwerte verloren.
   */
  function apply(data, w, h, list) {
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
        f.pixels(data, w, h, todo[k].p);
        k++;
      }
    }
    if (alpha) for (let p = 0; p < alpha.length; p++) data[4 * p + 3] = alpha[p];
    return data;
  }

  return { FILTERS, get: (id) => byId.get(id), defaults, clean, active, sig, apply };
})();

if (typeof module !== 'undefined') module.exports = Filters;
