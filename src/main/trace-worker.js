'use strict';

/**
 * Läuft als Electron-Utility-Prozess: Potrace-Vektorisierung, ohne den
 * Main-Prozess (und damit das Fenster) zu blockieren.
 *
 * Eingabe ist das Binärbild selbst (1 = schwarz), nicht ein PNG: Das spart das
 * PNG-Kodieren im Renderer und das langsame Dekodieren (Jimp) hier.
 *
 * Pfadsuche, Polygon, Kurven und Ausgabe sind eine schnelle, ergebnisgleiche Neufassung
 * von lib/Potrace.js, lib/utils.js und lib/types/* aus dem npm-Paket potrace 2.1.8
 * (GPL-2.0; JavaScript-Portierung von kilobtye und iwsfg nach Potrace von Peter Selinger).
 * Statt Point-, Sum-, Quad- und Curve-Objekten je Bildpunkt werden Typed Arrays benutzt,
 * das Bild liegt als Bitfeld vor (32 Pixel je Wort), und jeder Pfad wird gleich nach dem
 * Finden fertig gerechnet und ausgegeben.
 *
 * WICHTIG: Die Gleitkomma-Rechenschritte stehen absichtlich in genau der Reihenfolge des
 * Originals – Umstellen oder Ausklammern ändert die Ergebnisse in den letzten Stellen.
 */
const { fitCurve } = require('./shape-fit');

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

/* ------------------------------------------------------------------ */
/* Arbeitsspeicher (wird von Pfad zu Pfad wiederverwendet)             */
/* ------------------------------------------------------------------ */

// Laufrichtung eines Randschritts als Bit; alle vier zusammen = 15
const LEFT = 1, UP = 2, DOWN = 4, RIGHT = 8;

let capN = 0; // Randpunkte je Pfad: Lage und Richtung des Schritts zum nächsten Punkt
let px, py, dirs;
let capP = 0; // Randpunkte je Pfad, der auch weitergerechnet wird (kleine Flecken fallen vorher weg)
let lon, clip0, clip1, seg0, seg1, prev, po, sums, pen;
let corners = new Int32Array(0); // Eckpunkte des Pfads: x, y, Richtung, Index
let capM = 0; // Polygonecken je Pfad
let quad, vx, vy, corner, alphas, curveC;
let convc, areac, ex, ey, ed, fx, fy, fd, bulge, reach, optFrom, optPen, optLen, optC, seq;
let out = new Uint8Array(1 << 16), outLen = 0;

function growPoints() {
  const cap = Math.max(1024, capN * 2);
  const grow = (Type, old) => { const a = new Type(cap); if (capN) a.set(old); return a; };
  px = grow(Int32Array, px); py = grow(Int32Array, py); dirs = grow(Uint8Array, dirs);
  capN = cap;
}

function ensurePolygon(len) {
  if (len <= capP) return;
  const cap = Math.max(1024, len + (len >> 2)), n = cap + 1;
  lon = new Int32Array(n); prev = new Int32Array(n); po = new Int32Array(n);
  clip0 = new Int32Array(n); clip1 = new Int32Array(n); seg0 = new Int32Array(n); seg1 = new Int32Array(n);
  pen = new Float64Array(n); sums = new Float64Array(n * 5);
  capP = cap;
}

function ensureCurve(m) {
  if (m <= capM) return;
  const cap = Math.max(256, m + (m >> 2)), n = cap + 1, f = (k) => new Float64Array(n * k);
  quad = f(6); vx = f(1); vy = f(1); alphas = f(1); curveC = f(6);
  areac = f(1); ex = f(1); ey = f(1); ed = f(1); fx = f(1); fy = f(1); fd = f(1); bulge = f(1); optPen = f(1); optC = f(4);
  corner = new Uint8Array(n); convc = new Int8Array(n);
  reach = new Int32Array(n); optFrom = new Int32Array(n); optLen = new Int32Array(n); seq = new Int32Array(n);
  capM = cap;
}

/** Arbeitsspeicher freigeben: nach sehr großen Bildern (der Prozess läuft weiter) und nach Fehlern. */
function release(all) {
  if (all || capN > 1 << 18) { capN = 0; px = py = dirs = null; }
  if (all || capP > 1 << 18) { capP = 0; lon = clip0 = clip1 = seg0 = seg1 = prev = po = sums = pen = null; }
  if (all || capM > 1 << 16) {
    capM = 0; quad = vx = vy = corner = alphas = curveC = null;
    convc = areac = ex = ey = ed = fx = fy = fd = bulge = reach = optFrom = optPen = optLen = optC = seq = null;
  }
  if (all || corners.length > 1 << 20) corners = new Int32Array(0);
  if (all || out.length > 1 << 22) out = new Uint8Array(1 << 16);
}

/* ------------------------------------------------------------------ */
/* Bitfeld und Pfadsuche                                               */
/* ------------------------------------------------------------------ */

/** 4 Bytes mit 0/1 → 4 Bits. */
const nibble = (v) => Math.imul(v, 0x10204080) >>> 28;

/** Bild (0 = weiß, sonst schwarz) als Bitfeld, Pixel i = Bit i & 31 in Wort i >> 5. */
function packBits(bits, size) {
  const words = new Int32Array((size >> 5) + 1);
  let i = 0;
  if (bits instanceof Uint8Array && (bits.byteOffset & 3) === 0) {
    // je 4 Pixel auf einmal (alle unterstützten Plattformen sind Little Endian)
    const quads = new Uint32Array(bits.buffer, bits.byteOffset, size >> 2);
    const full = size >> 5;
    for (let k = 0, q = 0; k < full; k++, q += 8) {
      const a = quads[q], b = quads[q + 1], c = quads[q + 2], d = quads[q + 3];
      const e = quads[q + 4], f = quads[q + 5], g = quads[q + 6], z = quads[q + 7];
      const any = a | b | c | d | e | f | g | z;
      if (any === 0) continue; // leer – der häufigste Fall
      if (any & 0xfefefefe) { // andere Werte als 0/1: einzeln
        for (let j = k << 5, end = j + 32; j < end; j++) if (bits[j]) words[k] |= 1 << (j & 31);
        continue;
      }
      words[k] = nibble(a) | nibble(b) << 4 | nibble(c) << 8 | nibble(d) << 12
        | nibble(e) << 16 | nibble(f) << 20 | nibble(g) << 24 | nibble(z) << 28;
    }
    i = full << 5;
  }
  for (; i < size; i++) if (bits[i]) words[i >> 5] |= 1 << (i & 31);
  return words;
}

/** Bits a … b-1 umkehren. */
function flip(words, a, b) {
  const wa = a >> 5, wb = b >> 5;
  const ma = -1 << (a & 31), mb = (1 << (b & 31)) - 1;
  if (wa === wb) { words[wa] ^= ma & mb; return; }
  words[wa] ^= ma;
  for (let k = wa + 1; k < wb; k++) words[k] = ~words[k];
  words[wb] ^= mb;
}

/** Mehrheit der Pixel um eine mehrdeutige Kreuzung (wie im Original). */
function majority(words, w, h, x, y) {
  const get = (gx, gy) => {
    if (gx < 0 || gx >= w || gy < 0 || gy >= h) return -1;
    const p = w * gy + gx;
    return (words[p >> 5] >>> (p & 31)) & 1 ? 1 : -1;
  };
  for (let i = 2; i < 5; i++) {
    let ct = 0;
    for (let a = -i + 1; a <= i - 1; a++) {
      ct += get(x + a, y + i - 1) + get(x + i - 1, y + a - 1) + get(x + a - 1, y - i) + get(x - i, y + a);
    }
    if (ct > 0) return true;
    if (ct < 0) return false;
  }
  return false;
}

/**
 * Zerlegt das Binärbild in Randpfade (wie Potrace._bmToPathlist mit Schwelle 128, schwarz
 * auf weiß) und ruft für jeden Pfad mit Fläche > turdSize onPath(n, minX, minY, maxX, maxY, area)
 * auf; die Punkte stehen dann in px/py/dirs. Anders als im Original (potrace-js) gilt alles
 * außerhalb des Bildes als weiß – dort las ein Zugriff bei x === w das erste Pixel der nächsten
 * Zeile, was am rechten Rand Formen außerhalb der viewBox und verzerrte Konturen erzeugte.
 *
 * Das Vorzeichen eines Pfads ist im Original immer „+“ (das gefundene Pixel ist nach dem
 * Umkehren immer schwarz), deshalb gibt es hier weder Vorzeichen noch das Umdrehen der Pfade.
 */
function eachPath(bits, w, h, turdSize, turnPolicy, onPath) {
  const size = w * h;
  const words = packBits(bits, size);
  const nWords = words.length;
  const minority = turnPolicy === 'minority', byMajority = turnPolicy === 'majority';
  const always = turnPolicy === 'right' || turnPolicy === 'black';

  for (let wi = 0; wi < nWords;) {
    const word = words[wi];
    if (word === 0) { wi++; continue; }
    const start = (wi << 5) + 31 - Math.clz32(word & -word);
    const y0 = (start / w) | 0, x0 = start - y0 * w;

    // Rand ablaufen: l/r = Pixel vorn links/rechts; Start nach unten
    let x = x0, y = y0, dir = DOWN, n = 0, area = 0;
    let minX = x0, maxX = x0, maxY = y0; // minY = y0 (erstes Pixel in Leserichtung)
    let X = px, Y = py, D = dirs, cap = capN;
    for (;;) {
      if (n === cap) { growPoints(); X = px; Y = py; D = dirs; cap = capN; }
      X[n] = x; Y[n] = y; D[n] = dir;
      n++;
      let l = 0, r = 0;
      if (dir === DOWN) {
        y++; area -= x;
        if (y > maxY) maxY = y;
        if (y < h) {
          const p = w * y + x;
          if (x < w) l = (words[p >> 5] >>> (p & 31)) & 1;
          if (x > 0) r = (words[(p - 1) >> 5] >>> ((p - 1) & 31)) & 1;
        }
      } else if (dir === RIGHT) {
        x++;
        if (x > maxX) maxX = x;
        if (x < w) {
          const p = w * y + x;
          if (y > 0) l = (words[(p - w) >> 5] >>> ((p - w) & 31)) & 1;
          if (y < h) r = (words[p >> 5] >>> (p & 31)) & 1;
        }
      } else if (dir === UP) {
        y--; area += x;
        if (x === x0 && y === y0) break;
        if (y > 0) {
          const p = w * (y - 1) + x;
          if (x > 0) l = (words[(p - 1) >> 5] >>> ((p - 1) & 31)) & 1;
          if (x < w) r = (words[p >> 5] >>> (p & 31)) & 1;
        }
      } else {
        x--;
        if (x === x0 && y === y0) break;
        if (x < minX) minX = x;
        if (x > 0) {
          const p = w * y + x - 1;
          if (y < h) l = (words[p >> 5] >>> (p & 31)) & 1;
          if (y > 0) r = (words[(p - w) >> 5] >>> ((p - w) & 31)) & 1;
        }
      }
      if (r) {
        // r ohne l: mehrdeutige Kreuzung, sonst rechts abbiegen
        if (l || always || (minority && !majority(words, w, h, x, y)) || (byMajority && majority(words, w, h, x, y))) {
          dir = dir === DOWN ? LEFT : dir === LEFT ? UP : dir === UP ? RIGHT : DOWN;
        } else {
          dir = dir === DOWN ? RIGHT : dir === RIGHT ? UP : dir === UP ? LEFT : DOWN;
        }
      } else if (!l) {
        dir = dir === DOWN ? RIGHT : dir === RIGHT ? UP : dir === UP ? LEFT : DOWN;
      }
    }

    // Inneres des Pfads umkehren. Jede Zeile hat gerade viele senkrechte Kanten, daher ist
    // die Bezugsspalte frei wählbar; die Mitte hält die Strecken kurz.
    const mid = (minX + maxX) >> 1;
    for (let i = 0; i < n; i++) {
      const d = D[i];
      if (d === DOWN || d === UP) {
        const row = (d === DOWN ? Y[i] : Y[i] - 1) * w, ix = X[i];
        if (ix < mid) flip(words, row + ix, row + mid);
        else if (ix > mid) flip(words, row + mid, row + ix);
      }
    }
    if (area > turdSize) onPath(n, minX, y0, maxX, maxY, area);
  }
}

/** Pfadliste mit Punktobjekten wie Potrace._pathlist (für Prüfungen von außen). */
function bitsToPathlist(bits, w, h, turdSize, turnPolicy) {
  const list = [];
  eachPath(bits, w, h, turdSize, turnPolicy, (len, minX, minY, maxX, maxY, area) => {
    const pt = new Array(len);
    for (let i = 0; i < len; i++) pt[i] = { x: px[i], y: py[i] };
    list.push({ area, len, curve: {}, pt, minX, minY, maxX, maxY, sign: '+' });
  });
  release(false);
  return list;
}

/* ------------------------------------------------------------------ */
/* Pfad → Polygon → Kurven                                             */
/* ------------------------------------------------------------------ */

/** Liegt b zyklisch in [a, c)? */
function cyclic(a, b, c) {
  return a <= c ? a <= b && b < c : a <= b || b < c;
}

/** calcSums: Präfixsummen x, y, xy, x², y² (ganzzahlig und damit exakt). */
function calcSums(n) {
  const X = px, Y = py, s = sums, x0 = X[0], y0 = Y[0];
  let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0;
  s[0] = s[1] = s[2] = s[3] = s[4] = 0;
  for (let i = 0, o = 5; i < n; i++, o += 5) {
    const x = X[i] - x0, y = Y[i] - y0;
    sx += x; sy += y; sxy += x * y; sxx += x * x; syy += y * y;
    s[o] = sx; s[o + 1] = sy; s[o + 2] = sxy; s[o + 3] = sxx; s[o + 4] = syy;
  }
}

/**
 * calcLon: für jeden Punkt der weiteste Punkt, bis zu dem eine Gerade möglich ist (lon).
 *
 * Gerechnet wird mit fortlaufenden Positionen (nach dem Pfadende + n), damit genügen einfache
 * Vergleiche. Gesucht ist je Punkt i das Ende der Geraden (im Original pivk[i]); lon[i] ist
 * das kleinste Ende ab i. Sobald feststeht, dass die Gerade ab i mindestens bis zum Ende der
 * Geraden ab i + 1 reicht, kann die Suche deshalb abbrechen.
 * Die Kreuzprodukte bleiben unter 2 · (w + 1) · (h + 1) und passen damit in 32 Bit.
 */
function calcLon(n) {
  const X = px, Y = py, D = dirs, L = lon;
  // Eckpunkte des Pfads (der Startpunkt ist immer einer)
  let count = 1;
  for (let i = 1; i < n; i++) if (D[i] !== D[i - 1]) count++;
  if (corners.length < count * 4) corners = new Int32Array((count + (count >> 2)) * 4);
  const K = corners, end = count * 4;
  for (let i = 0, o = 0; i < n; i++) {
    if (i > 0 && D[i] === D[i - 1]) continue;
    K[o] = X[i]; K[o + 1] = Y[i]; K[o + 2] = D[i]; K[o + 3] = i;
    o += 4;
  }

  const imul = Math.imul;
  let limit = 0x7fffffff; // Ende der Geraden ab i + 1
  for (let run = end - 4; run >= 0; run -= 4) {
    const runDir = K[run + 2], runStart = K[run + 3];
    const wrapped = run + 4 === end;
    const next = wrapped ? 0 : run + 4, nextShift = wrapped ? n : 0;
    for (let i = (wrapped ? n : K[next + 3]) - 1; i >= runStart; i--) {
      const xi = X[i], yi = Y[i];
      let c0x = 0, c0y = 0, c1x = 0, c1y = 0; // Grenzen des noch möglichen Winkelbereichs
      let mask = runDir, d = runDir, pos = i, cx = 0, cy = 0; // letzter erreichter Eckpunkt
      let c = next, shift = nextShift;
      for (;;) {
        const kx = K[c] - xi, ky = K[c + 1] - yi;
        if ((imul(c0x, ky) - imul(c0y, kx) | 0) < 0 || (imul(c1x, ky) - imul(c1y, kx) | 0) > 0) {
          // Grenze zwischen dem letzten und diesem Eckpunkt überschritten: wie weit reicht es?
          const dx = d === RIGHT ? 1 : d === LEFT ? -1 : 0, dy = d === DOWN ? 1 : d === UP ? -1 : 0;
          const b = c0x * dy - c0y * dx, e = c1x * dy - c1y * dx;
          let j = 10000000;
          if (b < 0) j = Math.floor((c0x * cy - c0y * cx) / -b);
          if (e > 0) j = Math.min(j, Math.floor(-(c1x * cy - c1y * cx) / e));
          pos += j;
          if (pos < limit) limit = pos;
          break;
        }
        if (kx > 1 || kx < -1 || ky > 1 || ky < -1) {
          let ox = kx + (ky > 0 || (ky === 0 && kx < 0) ? 1 : -1);
          let oy = ky + (kx < 0 || (kx === 0 && ky < 0) ? 1 : -1);
          if ((imul(c0x, oy) - imul(c0y, ox) | 0) >= 0) { c0x = ox; c0y = oy; }
          ox = kx + (ky < 0 || (ky === 0 && kx < 0) ? 1 : -1);
          oy = ky + (kx > 0 || (kx === 0 && ky < 0) ? 1 : -1);
          if ((imul(c1x, oy) - imul(c1y, ox) | 0) <= 0) { c1x = ox; c1y = oy; }
        }
        pos = K[c + 3] + shift;
        if (pos >= limit) break;
        d = K[c + 2];
        mask |= d;
        if (mask === 15) { limit = pos; break; } // alle vier Richtungen: keine Gerade mehr
        cx = kx; cy = ky;
        c += 4;
        if (c === end) { c = 0; shift = n; }
      }
      L[i] = limit >= n ? limit - n : limit;
    }
  }

  // Punkte am Pfadende, deren Gerade über den Startpunkt hinaus bis hinter lon[0] reichte
  const j = L[0];
  for (let i = n - 1; i >= 0 && cyclic(i + 1 === n ? 0 : i + 1, j, L[i]); i--) L[i] = j;
}

/** bestPolygon: optimales Polygon, Eckindizes in po; liefert die Zahl der Ecken. */
function bestPolygon(n) {
  const X = px, Y = py, S = sums, P = pen, V = prev, C0 = clip0, C1 = clip1, S0 = seg0, S1 = seg1;
  for (let i = 0; i < n; i++) {
    let c = lon[i === 0 ? n - 1 : i - 1] - 1;
    if (c < 0) c = n - 1;
    if (c === i) c = i + 1 === n ? 0 : i + 1;
    C0[i] = c < i ? n : c;
  }
  for (let i = 0, j = 1; i < n; i++) while (j <= C0[i]) C1[j++] = i;
  let m = 0;
  for (let i = 0; i < n; m++) { S0[m] = i; i = C0[i]; }
  S0[m] = n;
  for (let i = n, j = m; j > 0; j--) { S1[j] = i; i = C1[i]; }
  S1[0] = 0;

  const x0 = X[0], y0 = Y[0], sn = n * 5;
  P[0] = 0;
  for (let j = 1; j <= m; j++) {
    const kMax = S0[j - 1];
    for (let i = S1[j], iEnd = S0[j]; i <= iEnd; i++) {
      // penalty3 für die Strecke k → i; i === n ist wieder der Startpunkt (dessen Summen sind 0)
      const o = i === n ? sn : i * 5 + 5;
      const xs = S[o], ys = S[o + 1], xys = S[o + 2], xxs = S[o + 3], yys = S[o + 4];
      const xi = i === n ? x0 : X[i], yi = i === n ? y0 : Y[i];
      let best = -1, bk = 0;
      for (let k = kMax, kEnd = C1[i], q = kMax * 5; k >= kEnd; k--, q -= 5) {
        const pk = P[k];
        // Strafe ≥ 0: kann nicht mehr besser werden (gleiche Entscheidung wie nach der Rechnung)
        if (best >= 0 && pk >= best) continue;
        const x = xs - S[q], y = ys - S[q + 1], xy = xys - S[q + 2], x2 = xxs - S[q + 3], y2 = yys - S[q + 4];
        const cnt = i + 1 - k;
        const xk = X[k], yk = Y[k];
        const mx = (xk + xi) / 2 - x0, my = (yk + yi) / 2 - y0;
        const gy = xi - xk, gx = yk - yi;
        const a = (x2 - 2 * x * mx) / cnt + mx * mx;
        const b = (xy - x * my - y * mx) / cnt + mx * my;
        const c = (y2 - 2 * y * my) / cnt + my * my;
        const t = Math.sqrt(gx * gx * a + 2 * gx * gy * b + gy * gy * c) + pk;
        if (best < 0 || t < best) { bk = k; best = t; }
      }
      V[i] = bk;
      P[i] = best;
    }
  }
  for (let i = n, j = m - 1; i > 0; j--) { i = V[i]; po[j] = i; }
  return m;
}

/** adjustVertices: Polygonecken auf die bestpassenden Lagen schieben (vx/vy). */
function adjustVertices(n, m) {
  const S = sums, Q = quad, x0 = px[0], y0 = py[0], sn = n * 5;
  const nx = S[sn], ny = S[sn + 1], nxy = S[sn + 2], nx2 = S[sn + 3], ny2 = S[sn + 4];

  for (let i = 0, o = 0; i < m; i++, o += 6) {
    // pointslope: Schwerpunkt und Hauptrichtung der Punkte zwischen zwei Ecken
    const a0 = po[i];
    const b0 = po[i + 1 === m ? 0 : i + 1], r = b0 < a0 ? 1 : 0;
    const u = a0 * 5, t = b0 * 5 + 5;
    const x = S[t] - S[u] + r * nx, y = S[t + 1] - S[u + 1] + r * ny;
    const xy = S[t + 2] - S[u + 2] + r * nxy, x2 = S[t + 3] - S[u + 3] + r * nx2, y2 = S[t + 4] - S[u + 4] + r * ny2;
    const k = b0 + 1 - a0 + r * n;
    const cx = x / k, cy = y / k;
    let a = (x2 - x * x / k) / k;
    const b = (xy - x * y / k) / k;
    let c = (y2 - y * y / k) / k;
    const lambda2 = (a + c + Math.sqrt((a - c) * (a - c) + 4 * b * b)) / 2;
    a -= lambda2;
    c -= lambda2;
    let dx = 0, dy = 0;
    if (Math.abs(a) >= Math.abs(c)) {
      const l = Math.sqrt(a * a + b * b);
      if (l !== 0) { dx = -b / l; dy = a / l; }
    } else {
      const l = Math.sqrt(c * c + b * b);
      if (l !== 0) { dx = -c / l; dy = b / l; }
    }
    // quadratische Form des Abstands zur Geraden (symmetrisch, daher nur 6 Werte)
    const d = dx * dx + dy * dy;
    if (d === 0) {
      Q[o] = Q[o + 1] = Q[o + 2] = Q[o + 3] = Q[o + 4] = Q[o + 5] = 0;
    } else {
      const v0 = dy, v1 = -dx, v2 = -v1 * cy - v0 * cx;
      Q[o] = v0 * v0 / d; Q[o + 1] = v0 * v1 / d; Q[o + 2] = v0 * v2 / d;
      Q[o + 3] = v1 * v1 / d; Q[o + 4] = v1 * v2 / d; Q[o + 5] = v2 * v2 / d;
    }
  }

  for (let i = 0, o = 0; i < m; i++, o += 6) {
    const pi = po[i], sx = px[pi] - x0, sy = py[pi] - y0;
    const g = i === 0 ? (m - 1) * 6 : o - 6;
    let q00 = Q[g] + Q[o], q01 = Q[g + 1] + Q[o + 1], q02 = Q[g + 2] + Q[o + 2];
    let q11 = Q[g + 3] + Q[o + 3], q12 = Q[g + 4] + Q[o + 4], q22 = Q[g + 5] + Q[o + 5];
    let wx, wy;
    for (;;) {
      const det = q00 * q11 - q01 * q01;
      if (det !== 0) {
        wx = (-q02 * q11 + q12 * q01) / det;
        wy = (q02 * q01 - q12 * q00) / det;
        break;
      }
      let v0, v1;
      if (q00 > q11) { v0 = -q01; v1 = q00; } else if (q11) { v0 = -q11; v1 = q01; } else { v0 = 1; v1 = 0; }
      const d = v0 * v0 + v1 * v1;
      const v2 = -v1 * sy - v0 * sx;
      q00 += v0 * v0 / d; q01 += v0 * v1 / d; q02 += v0 * v2 / d;
      q11 += v1 * v1 / d; q12 += v1 * v2 / d; q22 += v2 * v2 / d;
    }
    if (Math.abs(wx - sx) <= 0.5 && Math.abs(wy - sy) <= 0.5) {
      vx[i] = wx + x0;
      vy[i] = wy + y0;
      continue;
    }

    // Lösung liegt außerhalb des Einheitsquadrats um den Punkt: bester Randpunkt
    const form = (x, y) => x * q00 * x + x * q01 * y + x * q02 + y * q01 * x + y * q11 * y + y * q12 + q02 * x + q12 * y + q22;
    let min = form(sx, sy), xmin = sx, ymin = sy;
    if (q00 !== 0) {
      for (let z = 0; z < 2; z++) {
        const y = sy - 0.5 + z, x = -(q01 * y + q02) / q00;
        const cand = form(x, y);
        if (Math.abs(x - sx) <= 0.5 && cand < min) { min = cand; xmin = x; ymin = y; }
      }
    }
    if (q11 !== 0) {
      for (let z = 0; z < 2; z++) {
        const x = sx - 0.5 + z, y = -(q01 * x + q12) / q11;
        const cand = form(x, y);
        if (Math.abs(y - sy) <= 0.5 && cand < min) { min = cand; xmin = x; ymin = y; }
      }
    }
    for (let l = 0; l < 2; l++) {
      for (let k = 0; k < 2; k++) {
        const x = sx - 0.5 + l, y = sy - 0.5 + k;
        const cand = form(x, y);
        if (cand < min) { min = cand; xmin = x; ymin = y; }
      }
    }
    vx[i] = xmin + x0;
    vy[i] = ymin + y0;
  }
}

/** smooth: Ecken und Kurven; curveC hält je Abschnitt 3 Punkte (x, y). */
function smooth(m, alphaMax) {
  const VX = vx, VY = vy, C = curveC;
  for (let i = 0; i < m; i++) {
    const j = i + 1 === m ? 0 : i + 1, k = j + 1 === m ? 0 : j + 1;
    const xi = VX[i], yi = VY[i], xj = VX[j], yj = VY[j], xk = VX[k], yk = VY[k];
    const denom = Math.abs(xk - xi) + Math.abs(yk - yi);
    let alpha;
    if (denom !== 0) {
      const dd = Math.abs(((xj - xi) * (yk - yi) - (xk - xi) * (yj - yi)) / denom);
      alpha = (dd > 1 ? 1 - 1 / dd : 0) / 0.75;
    } else {
      alpha = 4 / 3;
    }
    const o = j * 6;
    C[o + 4] = xk + 0.5 * (xj - xk);
    C[o + 5] = yk + 0.5 * (yj - yk);
    if (alpha >= alphaMax) {
      corner[j] = 1;
      C[o + 2] = xj;
      C[o + 3] = yj;
    } else {
      if (alpha < 0.55) alpha = 0.55; else if (alpha > 1) alpha = 1;
      const f = 0.5 + 0.5 * alpha;
      corner[j] = 0;
      C[o] = xi + f * (xj - xi);
      C[o + 1] = yi + f * (yj - yi);
      C[o + 2] = xk + f * (xj - xk);
      C[o + 3] = yk + f * (yj - yk);
    }
    alphas[j] = alpha;
  }
}

/**
 * optiCurve: aufeinanderfolgende Kurven zusammenfassen. Füllt optFrom/optC und schreibt die
 * verbleibenden Abschnitte (Index j in 1 … m) nach seq; liefert deren Zahl.
 */
function optiCurve(m, tol) {
  const VX = vx, VY = vy, C = curveC, conv = convc, A = alphas, AR = areac;
  const EX = ex, EY = ey, ED = ed, FX = fx, FY = fy, FD = fd, B = bulge, R = reach;
  const from = optFrom, PEN = optPen, LEN = optLen, OC = optC;
  const v0x = VX[0], v0y = VY[0];

  // Kanten zwischen Ecken (E…) und zwischen Kurvenendpunkten (F…) einmal vorab
  let area = 0;
  AR[0] = 0;
  for (let i = 0; i < m; i++) {
    const i1 = i + 1 === m ? 0 : i + 1, h = i === 0 ? m - 1 : i - 1;
    const xi = VX[i], yi = VY[i], x1 = VX[i1], y1 = VY[i1];
    if (corner[i]) conv[i] = 0;
    else {
      const hx = VX[h], hy = VY[h];
      const cr = (xi - hx) * (y1 - hy) - (x1 - hx) * (yi - hy);
      conv[i] = cr > 0 ? 1 : cr < 0 ? -1 : 0;
    }
    const dx = x1 - xi, dy = y1 - yi;
    EX[i] = dx; EY[i] = dy; ED[i] = Math.sqrt(dx * dx + dy * dy);
    const cx = C[i * 6 + 4], cy = C[i * 6 + 5], c1x = C[i1 * 6 + 4], c1y = C[i1 * 6 + 5];
    const gx = c1x - cx, gy = c1y - cy, gd = Math.sqrt(gx * gx + gy * gy);
    const al = A[i1];
    const tri = gx * (y1 - cy) - (x1 - cx) * gy;
    FX[i] = gx; FY[i] = gy; FD[i] = gd;
    B[i] = tri / gd * (0.75 * al);
    if (!corner[i1]) {
      area += 0.3 * al * (4 - al) * ((x1 - cx) * gy - gx * (y1 - cy)) / 2;
      area += ((cx - v0x) * (c1y - v0y) - (c1x - v0x) * (cy - v0y)) / 2;
    }
    AR[i + 1] = area;
    R[i] = i + 1;
  }

  from[0] = -1; PEN[0] = 0; LEN[0] = 0;
  for (let J = 1; J <= m; J++) {
    const j = J === m ? 0 : J;
    from[J] = J - 1; PEN[J] = PEN[J - 1]; LEN[J] = LEN[J - 1] + 1;
    const p2x0 = VX[j], p2y0 = VY[j], p3x = C[j * 6 + 4], p3y = C[j * 6 + 5];

    // Abschnitte i+1 … J zu einer Kurve? Beim ersten Fehlschlag ist Schluss (wie im Original).
    scan: for (let i = J - 2; i >= 0; i--) {
      // Gleiche Krümmungsrichtung und zusammen weniger als 179°. Die Bedingung gilt je Kante und
      // wird deshalb nur für die seit dem letzten Mal hinzugekommenen Kanten geprüft.
      let k = R[i];
      if (k < 0) break;
      if (k < J) {
        const cv = conv[i + 1], xa = EX[i], ya = EY[i], d = ED[i];
        if (cv === 0) { R[i] = -1; break; }
        for (; k < J; k++) {
          const k1 = k + 1 === m ? 0 : k + 1;
          const xb = EX[k1], yb = EY[k1];
          const cr = xa * yb - xb * ya;
          if (conv[k1] !== cv || (cr > 0 ? 1 : cr < 0 ? -1 : 0) !== cv
            || xa * xb + ya * yb < d * ED[k1] * -0.999847695156) {
            R[i] = -1;
            break scan;
          }
        }
        R[i] = J;
      }

      const p0x = C[i * 6 + 4], p0y = C[i * 6 + 5];
      let p1x = VX[i + 1], p1y = VY[i + 1], p2x = p2x0, p2y = p2y0;
      let ar = AR[j] - AR[i];
      ar -= ((p0x - v0x) * (p3y - v0y) - (p3x - v0x) * (p0y - v0y)) / 2;
      if (i >= j) ar += AR[m];
      const A1 = (p1x - p0x) * (p2y - p0y) - (p2x - p0x) * (p1y - p0y);
      const A2 = (p1x - p0x) * (p3y - p0y) - (p3x - p0x) * (p1y - p0y);
      const A3 = (p2x - p0x) * (p3y - p0y) - (p3x - p0x) * (p2y - p0y);
      const A4 = A1 + A3 - A2;
      if (A2 === A1) break;
      let t = A3 / (A3 - A4);
      const s = A2 / (A2 - A1);
      const AA = A2 * t / 2;
      if (AA === 0) break;
      const alpha = 2 - Math.sqrt(4 - ar / AA / 0.3);
      const ta = t * alpha, sa = s * alpha;
      const q1x = p0x + ta * (p1x - p0x), q1y = p0y + ta * (p1y - p0y);
      const q2x = p3x + sa * (p2x - p3x), q2y = p3y + sa * (p2y - p3y);
      // Point.copy() im Original macht aus NaN (Wurzel aus negativer Zahl) eine 0
      p1x = q1x || 0; p1y = q1y || 0; p2x = q2x || 0; p2y = q2y || 0;

      const d0x = p1x - p0x, d0y = p1y - p0y, d1x = p2x - p1x, d1y = p2y - p1y, d2x = p3x - p2x, d2y = p3y - p2y;
      let pn = 0;
      // 1. Durchgang: Abstand der Tangentenpunkte zu den Polygonkanten,
      // 2. Durchgang: Abstand zu den Sehnen zwischen den bisherigen Kurvenendpunkten
      for (let pass = 0; pass < 2; pass++) {
        for (k = pass === 0 ? i + 1 : i; k < J; k++) {
          const gx = pass === 0 ? EX[k] : FX[k], gy = pass === 0 ? EY[k] : FY[k];
          // tangent: Kurvenparameter mit zur Kante paralleler Tangente
          const a0 = d0x * gy - gx * d0y, b0 = d1x * gy - gx * d1y, c0 = d2x * gy - gx * d2y;
          const a = a0 - 2 * b0 + c0, b = -2 * a0 + 2 * b0;
          const disc = b * b - 4 * a * a0;
          if (a === 0 || disc < 0) break scan;
          const root = Math.sqrt(disc);
          t = (-b + root) / (2 * a);
          if (!(t >= 0 && t <= 1)) {
            t = (-b - root) / (2 * a);
            if (!(t >= 0 && t <= 1)) break scan;
          }
          const u = 1 - t;
          const w0 = u * u * u, w1 = 3 * (u * u * t), w2 = 3 * (t * t * u), w3 = t * t * t;
          const qx = w0 * p0x + w1 * p1x + w2 * p2x + w3 * p3x;
          const qy = w0 * p0y + w1 * p1y + w2 * p2y + w3 * p3y;
          if (pass === 0) {
            const d = ED[k];
            if (d === 0) break scan;
            const hx = qx - VX[k], hy = qy - VY[k];
            const e = (gx * hy - hx * gy) / d;
            if (Math.abs(e) > tol) break scan;
            const k1 = k + 1 === m ? 0 : k + 1;
            if (gx * hx + gy * hy < 0 || -gx * (qx - VX[k1]) + -gy * (qy - VY[k1]) < 0) break scan;
            pn += e * e;
          } else {
            const d = FD[k];
            if (d === 0) break scan;
            let e = (gx * (qy - C[k * 6 + 5]) - (qx - C[k * 6 + 4]) * gy) / d;
            let f = B[k];
            if (f < 0) { e = -e; f = -f; }
            if (e < f - tol) break scan;
            if (e < f) pn += (e - f) * (e - f);
          }
        }
      }
      const cost = PEN[i] + pn;
      if (LEN[J] > LEN[i] + 1 || (LEN[J] === LEN[i] + 1 && PEN[J] > cost)) {
        from[J] = i; PEN[J] = cost; LEN[J] = LEN[i] + 1;
        const o = J * 4;
        OC[o] = q1x; OC[o + 1] = q1y; OC[o + 2] = q2x; OC[o + 3] = q2y;
      }
    }
  }
  const om = LEN[m];
  for (let i = om - 1, j = m; i >= 0; i--) { seq[i] = j; j = from[j]; }
  return om;
}

/* ------------------------------------------------------------------ */
/* Ausgabe                                                             */
/* ------------------------------------------------------------------ */

function growOut(need) {
  const a = new Uint8Array(Math.max(out.length * 2, need));
  a.set(out.subarray(0, outLen));
  out = a;
}

/** Zahl wie v.toFixed(3).replace('.000', '') an die Ausgabe anhängen. */
function putNumber(v) {
  const O = out;
  let p = outLen;
  if (v >= 0 && v < 1e6) {
    const y = v * 1000;
    let n = y | 0;
    const rest = y - n;
    // knapp an der Rundungsgrenze entscheidet toFixed (v * 1000 ist selbst gerundet)
    if (rest < 0.499999 || rest > 0.500001) {
      if (rest > 0.5) n++;
      const whole = (n / 1000) | 0, frac = n - whole * 1000;
      let div = whole < 10 ? 1 : whole < 100 ? 10 : whole < 1000 ? 100 : whole < 10000 ? 1000 : whole < 100000 ? 10000 : whole < 1000000 ? 100000 : 1000000;
      let q = whole;
      for (; div >= 10; div = (div / 10) | 0) {
        const z = (q / div) | 0;
        O[p++] = 48 + z;
        q -= z * div;
      }
      O[p++] = 48 + q;
      if (frac !== 0) {
        const h = (frac / 100) | 0, z = ((frac - h * 100) / 10) | 0;
        O[p++] = 46;
        O[p++] = 48 + h;
        O[p++] = 48 + z;
        O[p++] = 48 + frac - h * 100 - z * 10;
      }
      outLen = p;
      return;
    }
  }
  const s = v.toFixed(3).replace('.000', '');
  for (let i = 0; i < s.length; i++) O[p++] = s.charCodeAt(i);
  outLen = p;
}

function putPair(x, y) {
  putNumber(x);
  out[outLen++] = 32;
  putNumber(y);
}

/** Kurve als SVG-Pfaddaten anhängen (wie utils.renderCurve); count Abschnitte, opti: über seq. */
function putCurve(count, m, opti) {
  const C = curveC;
  const last = opti ? 0 : (count - 1) * 6; // Endpunkt des letzten Abschnitts (seq endet bei m ≡ 0)
  if (outLen + 256 > out.length) growOut(outLen + 256);
  out[outLen++] = 77; out[outLen++] = 32; // "M "
  putPair(C[last + 4], C[last + 5]);
  for (let i = 0; i < count; i++) {
    // höchstens 6 Zahlen zu je höchstens 26 Zeichen
    if (outLen + 256 > out.length) growOut(outLen + 256);
    const J = opti ? seq[i] : i, j = J === m ? 0 : J, o = j * 6;
    out[outLen++] = 32;
    if (opti && optFrom[J] !== J - 1) {
      const q = J * 4;
      out[outLen++] = 67; out[outLen++] = 32; // "C "
      putPair(optC[q], optC[q + 1]);
      out[outLen++] = 44; out[outLen++] = 32; // ", "
      putPair(optC[q + 2], optC[q + 3]);
      out[outLen++] = 44; out[outLen++] = 32;
    } else if (corner[j]) {
      out[outLen++] = 76; out[outLen++] = 32; // "L "
      putPair(C[o + 2], C[o + 3]);
      out[outLen++] = 32;
    } else {
      out[outLen++] = 67; out[outLen++] = 32;
      putPair(C[o], C[o + 1]);
      out[outLen++] = 44; out[outLen++] = 32;
      putPair(C[o + 2], C[o + 3]);
      out[outLen++] = 44; out[outLen++] = 32;
    }
    putPair(C[o + 4], C[o + 5]);
  }
}

function putString(s) {
  if (outLen + s.length > out.length) growOut(outLen + s.length);
  for (let i = 0; i < s.length; i++) out[outLen++] = s.charCodeAt(i);
}

/** Kurve als Objekt { n, tag, c } wie im potrace-Paket (für shape-fit.js). */
function curveObject(count, m, opti) {
  const C = curveC, tag = new Array(count), c = new Array(count * 3);
  for (let i = 0; i < count; i++) {
    const J = opti ? seq[i] : i, j = J === m ? 0 : J, o = j * 6;
    if (opti && optFrom[J] !== J - 1) {
      const q = J * 4;
      tag[i] = 'CURVE';
      c[i * 3] = { x: optC[q], y: optC[q + 1] };
      c[i * 3 + 1] = { x: optC[q + 2], y: optC[q + 3] };
    } else {
      tag[i] = corner[j] ? 'CORNER' : 'CURVE';
      c[i * 3] = corner[j] ? undefined : { x: C[o], y: C[o + 1] };
      c[i * 3 + 1] = { x: C[o + 2], y: C[o + 3] };
    }
    c[i * 3 + 2] = { x: C[o + 4], y: C[o + 5] };
  }
  return { n: count, tag, c };
}

function trace({ bits, w, h }, params) {
  const turdSize = clamp(Number(params.turdSize) || 0, 0, 100000);
  const alphaMax = clamp(Number(params.alphaMax), 0, 1.3334);
  const optCurve = params.optCurve !== false;
  const optTolerance = clamp(Number(params.optTolerance) || 0.2, 0.01, 5);
  if (!(w > 0 && h > 0) || !bits || bits.length < w * h) throw new Error('Ungültiges Bild für die Vektorisierung');

  // Formen begradigen: Potrace-Kurven durch Geraden, Bögen, Kreise und Ellipsen ersetzen
  const shapes = params.shapes ? {
    tol: clamp(Number(params.shapeTol) || 1.5, 0.5, 50),
    snap: params.shapeSnap !== false,
    snapDeg: 4,
    renderOriginal: () => null, // null = die Kurve liegt noch im Arbeitsspeicher, putCurve gibt sie aus
  } : null;
  // Begradigen vor „Schrift & Logos“: Konturen ganz innerhalb eines Schriftbereichs bleiben unverändert
  const skip = Array.isArray(params.shapeSkip) ? params.shapeSkip : [];

  outLen = 0;
  let ok = false;
  try {
    eachPath(bits, w, h, turdSize, 'minority', (n, minX, minY, maxX, maxY) => {
      ensurePolygon(n);
      calcSums(n);
      calcLon(n);
      const m = bestPolygon(n);
      ensureCurve(m);
      adjustVertices(n, m);
      smooth(m, alphaMax);
      const count = optCurve ? optiCurve(m, optTolerance) : m;

      if (outLen > 0) putString(' ');
      let d = null;
      if (shapes && !skip.some(([x0, y0, x1, y1]) => minX >= x0 && maxX <= x1 && minY >= y0 && maxY <= y1)) {
        d = fitCurve(curveObject(count, m, optCurve), shapes);
      }
      if (d === null) putCurve(count, m, optCurve);
      else putString(d);
    });
    // Nur das "d"-Attribut zurückgeben; das SVG baut der Renderer selbst (mit mm-Maßen)
    const d = Buffer.from(out.buffer, 0, outLen).latin1Slice(0, outLen);
    ok = true;
    return d;
  } finally {
    release(!ok);
  }
}

if (process.parentPort) process.parentPort.on('message', (e) => {
  const { id, image, params } = e.data;
  try {
    // Modus Farben: mehrere Ebenen gleicher Größe in einem Auftrag (Ergebnis: ein Pfad je Ebene)
    const d = Array.isArray(image && image.layers)
      ? image.layers.map((bits) => trace({ bits, w: image.w, h: image.h }, params))
      : trace(image, params);
    process.parentPort.postMessage({ id, ok: true, d });
  } catch (err) {
    process.parentPort.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
});

module.exports = { trace, bitsToPathlist };
