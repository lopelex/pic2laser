'use strict';

/**
 * Bereiche aufhellen/abdunkeln (Pinsel) und „Schatten im Gesicht aufhellen“.
 * Beide arbeiten auf den RGBA-Pixeln des Arbeitsbildes, bevor der Modus es umwandelt – so wirken sie
 * in allen Modi gleich, auch auf die KI-Strichzeichnung. Läuft im Pipeline-Worker; ohne DOM, damit es
 * auch in Node läuft.
 */
const Light = (() => {
  /** Pinselmaske wird in dieser Größe (längste Seite) berechnet und weich hochgerechnet. */
  const GRID = 512;
  /** Gesichter werden für die Schattenschätzung auf diese Breite verkleinert. */
  const FACE_GRID = 160;
  /** Stärkste Aufhellung eines Schattens (Faktor auf die Helligkeit). */
  const MAX_GAIN = 3;
  /** Weicher Rand des Pinsels als Anteil des Radius (Voreinstellung). */
  const DEFAULT_FEATHER = 0.55;

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  /**
   * Wert getrennt für Aufhellen und Abdunkeln: eine Zahl gilt für beide, sonst { light, dark }.
   * Fehlende oder ungültige Werte → def.
   */
  const pair = (v, def) => {
    const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== '' ? Number(x) : def);
    return v && typeof v === 'object' ? { light: num(v.light), dark: num(v.dark) } : { light: num(v), dark: num(v) };
  };
  const smooth = (t) => t * t * (3 - 2 * t);

  /** Gauß-Weichzeichner (getrennt, Rand wiederholt). */
  function blur(src, w, h, sigma) {
    if (!(sigma > 0.3)) return Float32Array.from(src);
    const r = Math.ceil(sigma * 3);
    const k = new Float32Array(2 * r + 1);
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
    for (let i = 0; i < k.length; i++) k[i] /= sum;
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let i = -r; i <= r; i++) {
          const xx = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i;
          acc += src[row + xx] * k[i + r];
        }
        tmp[row + x] = acc;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let i = -r; i <= r; i++) {
          const yy = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i;
          acc += tmp[yy * w + x] * k[i + r];
        }
        out[y * w + x] = acc;
      }
    }
    return out;
  }

  /** Wert eines kleinen Rasters an einer Stelle (Rasterkoordinaten, bilinear, Rand wiederholt). */
  function sample(grid, gw, gh, x, y) {
    x = x < 0 ? 0 : x > gw - 1 ? gw - 1 : x;
    y = y < 0 ? 0 : y > gh - 1 ? gh - 1 : y;
    const x0 = x | 0, y0 = y | 0;
    const x1 = x0 + 1 < gw ? x0 + 1 : x0, y1 = y0 + 1 < gh ? y0 + 1 : y0;
    const fx = x - x0, fy = y - y0;
    const a = grid[y0 * gw + x0] + (grid[y0 * gw + x1] - grid[y0 * gw + x0]) * fx;
    const b = grid[y1 * gw + x0] + (grid[y1 * gw + x1] - grid[y1 * gw + x0]) * fx;
    return a + (b - a) * fy;
  }

  /**
   * Pinselabdruck entlang einer Strecke: innen voll, zum Rand (Radius r) weich auslaufend.
   * feather 0..1: Anteil des Radius, über den der Rand ausläuft (0 = harter Rand, 1 = von der Mitte an).
   */
  function stampSegment(map, gw, gh, ax, ay, bx, by, r, feather = DEFAULT_FEATHER) {
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)), x1 = Math.min(gw - 1, Math.ceil(Math.max(ax, bx) + r));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r)), y1 = Math.min(gh - 1, Math.ceil(Math.max(ay, by) + r));
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    // mindestens ein knappes Rasterfeld Übergang, sonst gezackte Kante (Pinselmaske ist verkleinert)
    const core = Math.max(0, Math.min(r * (1 - feather), r - 0.75));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
        if (d >= r) continue;
        const v = d <= core ? 1 : smooth((r - d) / (r - core));
        const i = y * gw + x;
        if (v > map[i]) map[i] = v;
      }
    }
  }

  /**
   * Pinselstriche → weiche Masken (0..1) zum Aufhellen und Abdunkeln.
   * strokes: [{ m: 1 (aufhellen) | -1 (abdunkeln), r: Radius als Anteil der längeren Bildseite,
   * p: [[x, y], …] als Anteil der Bildbreite/-höhe }]. Überlappende Striche derselben Art addieren
   * sich nicht (Maximum) – ein Bereich wird nicht dunkler/heller, nur weil zweimal darübergemalt wurde.
   * feather: weicher Rand für beide Arten (Zahl) oder getrennt { light, dark }.
   */
  function brushMasks(strokes, w, h, feather = DEFAULT_FEATHER) {
    const fe = pair(feather, DEFAULT_FEATHER);
    fe.light = clamp01(fe.light);
    fe.dark = clamp01(fe.dark);
    const f = Math.min(1, GRID / Math.max(w, h));
    const gw = Math.max(1, Math.round(w * f)), gh = Math.max(1, Math.round(h * f));
    const side = Math.max(gw, gh);
    const light = new Float32Array(gw * gh), dark = new Float32Array(gw * gh);
    let any = false;
    for (const st of strokes || []) {
      const pts = Array.isArray(st && st.p) ? st.p : [];
      if (!pts.length) continue;
      const map = st.m < 0 ? dark : light;
      const r = Math.max(1, (Number(st.r) || 0.03) * side);
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k], b = pts[k + 1] || a;
        if (k > 0 && !pts[k + 1]) break; // letzter Punkt: schon als Ende der vorigen Strecke gestempelt
        stampSegment(map, gw, gh, a[0] * gw, a[1] * gh, b[0] * gw, b[1] * gh, r, st.m < 0 ? fe.dark : fe.light);
      }
      any = true;
    }
    return any ? { light, dark, gw, gh } : null;
  }

  /**
   * Pinsel anwenden: aufhellen/abdunkeln per Gamma – Schwarz und Weiß bleiben, Mitteltöne und
   * Schatten verschieben sich am stärksten. strength 0..1, feather 0..1 (weicher Rand, siehe stampSegment) –
   * jeweils eine Zahl für beide Arten oder getrennt { light, dark }.
   */
  function applyBrush(rgba, w, h, strokes, strength, feather = DEFAULT_FEATHER) {
    const st = pair(strength, 0);
    const kl = 2.2 * Math.max(0, st.light), kd = 2.2 * Math.max(0, st.dark);
    if (!(kl > 0) && !(kd > 0)) return false;
    // Striche einer Art mit Stärke 0 wirken nicht – gar nicht erst stempeln
    const used = (strokes || []).filter((s) => (s && s.m < 0 ? kd : kl) > 0);
    const m = brushMasks(used, w, h, feather);
    if (!m) return false;
    const sx = m.gw / w, sy = m.gh / h;
    let changed = false;
    for (let y = 0; y < h; y++) {
      const gy = (y + 0.5) * sy - 0.5;
      for (let x = 0; x < w; x++) {
        const gx = (x + 0.5) * sx - 0.5;
        const l = sample(m.light, m.gw, m.gh, gx, gy), d = sample(m.dark, m.gw, m.gh, gx, gy);
        if (l < 0.003 && d < 0.003) continue;
        const e = (1 + kd * d) / (1 + kl * l);
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) rgba[i + c] = 255 * Math.pow(rgba[i + c] / 255, e);
        changed = true;
      }
    }
    return changed;
  }

  /**
   * Schatten im Gesicht aufhellen: Die großflächige Helligkeit der Haut (stark weichgezeichnet, nur
   * aus Hautpixeln) wird an die beleuchtete Haut angeglichen. Feine dunkle Details (Augen, Brauen,
   * Nasenlöcher, Lippenfuge) bleiben, weil der Faktor nur der groben Helligkeit folgt und sehr dunkle
   * oder andersfarbige Stellen (Haare, Bart, Mütze) kaum mit aufgehellt werden.
   * faces: Rahmen relativ zum Bild { x1, y1, x2, y2 }; strength 0..1.
   */
  function liftFaceShadows(rgba, w, h, faces, strength) {
    if (!(strength > 0) || !faces || !faces.length) return false;
    let changed = false;
    for (const f of faces) {
      const fw = (f.x2 - f.x1) * w, fh = (f.y2 - f.y1) * h;
      if (fw < 12 || fh < 12) continue;
      const cx = ((f.x1 + f.x2) / 2) * w, cy = ((f.y1 + f.y2) / 2) * h + fh * 0.05;
      const rx = fw * 0.62, ry = fh * 0.62;
      const bx0 = Math.max(0, Math.floor(cx - rx)), bx1 = Math.min(w - 1, Math.ceil(cx + rx));
      const by0 = Math.max(0, Math.floor(cy - ry)), by1 = Math.min(h - 1, Math.ceil(cy + ry));
      if (bx1 - bx0 < 8 || by1 - by0 < 8) continue;

      // 1. Bereich verkleinern (Blockmittel): Helligkeit und Farbanteile je Feld
      const sc = Math.min(1, FACE_GRID / fw);
      const sw = Math.max(2, Math.ceil((bx1 - bx0 + 1) * sc)), sh = Math.max(2, Math.ceil((by1 - by0 + 1) * sc));
      const sr = new Float32Array(sw * sh), sg = new Float32Array(sw * sh), sb = new Float32Array(sw * sh), cnt = new Float32Array(sw * sh);
      for (let y = by0; y <= by1; y++) {
        const gy = Math.min(sh - 1, ((y - by0) * sc) | 0);
        for (let x = bx0; x <= bx1; x++) {
          const g = gy * sw + Math.min(sw - 1, ((x - bx0) * sc) | 0), i = (y * w + x) * 4;
          sr[g] += rgba[i]; sg[g] += rgba[i + 1]; sb[g] += rgba[i + 2]; cnt[g]++;
        }
      }
      const n = sw * sh;
      const lum = new Float32Array(n), rc = new Float32Array(n), gc = new Float32Array(n), ell = new Float32Array(n);
      const core = [];
      for (let g = 0; g < n; g++) {
        const c = cnt[g] || 1;
        const r = sr[g] / c, gg = sg[g] / c, b = sb[g] / c;
        lum[g] = 0.299 * r + 0.587 * gg + 0.114 * b;
        const s = r + gg + b + 1e-3;
        rc[g] = r / s; gc[g] = gg / s;
        const x = bx0 + ((g % sw) + 0.5) / sc, y = by0 + (((g / sw) | 0) + 0.5) / sc;
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        const d = Math.sqrt(nx * nx + ny * ny);
        ell[g] = d <= 0.6 ? 1 : d >= 1 ? 0 : smooth((1 - d) / 0.4);
        // Kern des Gesichts (Wangen, Stirn, Nase) für Hautfarbe und Helligkeit beleuchteter Haut
        if (Math.abs((x - cx) / fw) < 0.3 && (y - cy) / fh > -0.4 && (y - cy) / fh < 0.25) core.push(g);
      }
      if (core.length < 8) continue;

      // 2. Hautfarbe (Farbanteile sind unabhängig von der Beleuchtung) und Helligkeit beleuchteter Haut
      const med = (arr) => { arr.sort((a, b) => a - b); return arr[arr.length >> 1]; };
      const coreMed = med(core.map((k) => lum[k]));
      const lit = core.filter((g) => lum[g] >= coreMed);
      const rc0 = med(lit.map((g) => rc[g])), gc0 = med(lit.map((g) => gc[g]));
      const skinChroma = (g) => clamp01((0.075 - Math.hypot(rc[g] - rc0, gc[g] - gc0)) / 0.04);
      const skinCore = core.filter((g) => skinChroma(g) > 0.5).map((g) => lum[g]).sort((a, b) => a - b);
      if (skinCore.length < 4) continue;
      const ref = skinCore[Math.min(skinCore.length - 1, Math.round(skinCore.length * 0.75))];
      if (!(ref > 30)) continue;

      // 3. Hautgewicht: passende Farbe und nicht fast schwarz (Haare, Nasenlöcher, Pupillen)
      const wt = new Float32Array(n);
      for (let g = 0; g < n; g++) {
        const dark = clamp01((lum[g] / ref - 0.18) / 0.17);
        // sehr dunkle Felder haben unzuverlässige Farbanteile – dort zählt nur die Helligkeit
        const chroma = lum[g] < 40 ? 0.5 : skinChroma(g);
        wt[g] = chroma * dark * ell[g];
      }

      // 4. großflächige Helligkeit der Haut (normierte Faltung: Nicht-Haut zieht nicht nach unten)
      const sigma = 0.06 * fw * sc;
      const num = new Float32Array(n);
      for (let g = 0; g < n; g++) num[g] = lum[g] * wt[g];
      const bn = blur(num, sw, sh, sigma), bw = blur(wt, sw, sh, sigma);
      const wSoft = blur(wt, sw, sh, 1.2);
      const gain = new Float32Array(n);
      for (let g = 0; g < n; g++) {
        const base = bw[g] > 0.05 ? bn[g] / bw[g] : ref;
        const raw = base < ref ? Math.min(MAX_GAIN, ref / Math.max(1, base)) : 1;
        // Gewicht enthält schon die Ellipse: zum Rand des Gesichts läuft die Aufhellung weich aus
        gain[g] = 1 + (Math.pow(raw, strength) - 1) * clamp01(wSoft[g] * 1.25);
      }

      // 5. auf die vollen Pixel übertragen – gleicher Faktor für R, G, B (Farbton bleibt)
      for (let y = by0; y <= by1; y++) {
        const gy = (y - by0 + 0.5) * sc - 0.5;
        for (let x = bx0; x <= bx1; x++) {
          const k = sample(gain, sw, sh, (x - bx0 + 0.5) * sc - 0.5, gy);
          if (k <= 1.002) continue;
          const i = (y * w + x) * 4;
          rgba[i] = Math.min(255, rgba[i] * k);
          rgba[i + 1] = Math.min(255, rgba[i + 1] * k);
          rgba[i + 2] = Math.min(255, rgba[i + 2] * k);
          changed = true;
        }
      }
    }
    return changed;
  }

  /**
   * Beide Schritte auf ein RGBA-Bild (wird verändert). opts: { strokes, strength, feather, faces, shadow }
   * (strength/feather: Zahl für beide Pinselarten oder { light, dark }).
   * Erst die Gesichtsschatten (automatisch), dann der Pinsel (von Hand, hat das letzte Wort).
   */
  function apply(rgba, w, h, opts) {
    let changed = false;
    if (opts.shadow > 0 && opts.faces && opts.faces.length) changed = liftFaceShadows(rgba, w, h, opts.faces, opts.shadow) || changed;
    if (opts.strokes && opts.strokes.length) changed = applyBrush(rgba, w, h, opts.strokes, opts.strength, opts.feather ?? DEFAULT_FEATHER) || changed;
    return changed;
  }

  return { apply, applyBrush, liftFaceShadows, brushMasks, DEFAULT_FEATHER };
})();

if (typeof module !== 'undefined') module.exports = Light;
