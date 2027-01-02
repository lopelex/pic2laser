'use strict';

/**
 * Werkzeuge für Linienzeichnungen: SVG-Pfade in Linienzüge zerlegen, schreiben, vereinfachen,
 * beschneiden, schraffieren und in eine kurze Reihenfolge bringen, dazu eine eigene Strichschrift.
 * Läuft im Fenster, in den Workern und in den Tests (ohne DOM).
 *
 * Ein Linienzug ist ein flaches Array [x0, y0, x1, y1, …]; geschlossen heißt: letzter Punkt = erster.
 */
const Linework = (() => {
  /* ---------------- SVG-Pfade ---------------- */

  const ARGS = { M: 2, L: 2, T: 2, C: 6, S: 4, Q: 4, H: 1, V: 1, A: 7, Z: 0 };

  /** Pfad in Befehle zerlegen; Bogen-Flags dürfen ohne Trennzeichen stehen („a1 1 0 01.5.5“). */
  function tokens(d) {
    const out = [];
    const num = /[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/y;
    const flag = /[\s,]*([01])/y;
    const cmdRe = /[\s,]*([A-Za-z])/y;
    d = String(d || '');
    let i = 0, cmd = null;
    while (i < d.length) {
      cmdRe.lastIndex = i;
      const c = cmdRe.exec(d);
      if (c) {
        cmd = c[1];
        i = cmdRe.lastIndex;
        if (cmd.toUpperCase() === 'Z') { out.push({ c: cmd, v: [] }); continue; }
      } else if (!cmd || cmd.toUpperCase() === 'Z') break;
      const k = ARGS[cmd.toUpperCase()];
      if (!k) break;
      const v = [];
      for (let j = 0; j < k; j++) {
        const re = cmd.toUpperCase() === 'A' && (j === 3 || j === 4) ? flag : num;
        re.lastIndex = i;
        const m = re.exec(d);
        if (!m) break;
        v.push(Number(m[1]));
        i = re.lastIndex;
      }
      if (v.length < k) break; // unvollständig oder Ende: bis hierher gilt der Pfad (wie im Browser)
      out.push({ c: cmd, v });
      if (cmd === 'M') cmd = 'L'; // weitere Paare nach M sind Linien
      else if (cmd === 'm') cmd = 'l';
    }
    return out;
  }

  /**
   * Pfad in Linienzüge zerlegen. m: Matrix [a b c d e f], tol: größte Abweichung von Kurven (Zieleinheiten).
   */
  function flatten(d, m = [1, 0, 0, 1, 0, 0], tol = 0.1) {
    const polys = [];
    let cur = null;
    let x = 0, y = 0, sx = 0, sy = 0; // aktueller Punkt, Anfang des Teilpfads
    let px = 0, py = 0, last = ''; // letzter Kontrollpunkt (für S und T)
    const X = (a, b) => m[0] * a + m[2] * b + m[4];
    const Y = (a, b) => m[1] * a + m[3] * b + m[5];
    const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    const add = (a, b) => {
      if (!cur) { cur = [X(x, y), Y(x, y)]; polys.push(cur); }
      cur.push(X(a, b), Y(a, b));
      x = a; y = b;
    };
    const cubic = (x1, y1, x2, y2, x3, y3) => {
      // Teilzahl aus der zweiten Differenz (obere Schranke der Abweichung)
      const dd = Math.max(Math.hypot(x - 2 * x1 + x2, y - 2 * y1 + y2), Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3)) * scale;
      const n = Math.min(200, Math.max(1, Math.ceil(Math.sqrt((0.75 * dd) / tol))));
      const x0 = x, y0 = y;
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
        add(b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3, b0 * y0 + b1 * y1 + b2 * y2 + b3 * y3);
      }
    };
    const arc = (rx, ry, rot, large, sweep, x2, y2) => {
      rx = Math.abs(rx); ry = Math.abs(ry);
      if (!rx || !ry || (x === x2 && y === y2)) { add(x2, y2); return; }
      const f = (rot * Math.PI) / 180, cf = Math.cos(f), sf = Math.sin(f);
      const dx = (x - x2) / 2, dy = (y - y2) / 2;
      const a = cf * dx + sf * dy, b = -sf * dx + cf * dy;
      const l = (a * a) / (rx * rx) + (b * b) / (ry * ry);
      if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
      const den = rx * rx * b * b + ry * ry * a * a;
      const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den)) * (large === sweep ? -1 : 1);
      const cxp = (q * rx * b) / ry, cyp = (-q * ry * a) / rx;
      const cx = cf * cxp - sf * cyp + (x + x2) / 2, cy = sf * cxp + cf * cyp + (y + y2) / 2;
      const t1 = Math.atan2((b - cyp) / ry, (a - cxp) / rx);
      let dt = Math.atan2((-b - cyp) / ry, (-a - cxp) / rx) - t1;
      if (sweep && dt < 0) dt += 2 * Math.PI;
      if (!sweep && dt > 0) dt -= 2 * Math.PI;
      const r = Math.max(rx, ry) * scale;
      const n = Math.min(400, Math.max(2, Math.ceil(Math.abs(dt) / (2 * Math.acos(Math.max(0.5, 1 - tol / Math.max(r, tol)))))));
      for (let i = 1; i < n; i++) {
        const t = t1 + (dt * i) / n, c = rx * Math.cos(t), s = ry * Math.sin(t);
        add(cf * c - sf * s + cx, sf * c + cf * s + cy);
      }
      add(x2, y2);
    };
    for (const { c, v } of tokens(d)) {
      const up = c.toUpperCase(), rel = c !== up;
      const ox = rel ? x : 0, oy = rel ? y : 0;
      if (up === 'M') { x = ox + v[0]; y = oy + v[1]; sx = x; sy = y; cur = null; }
      else if (up === 'L') add(ox + v[0], oy + v[1]);
      else if (up === 'H') add(ox + v[0], y);
      else if (up === 'V') add(x, oy + v[0]);
      else if (up === 'C') { px = ox + v[2]; py = oy + v[3]; cubic(ox + v[0], oy + v[1], px, py, ox + v[4], oy + v[5]); }
      else if (up === 'S') {
        const ax = last === 'C' || last === 'S' ? 2 * x - px : x, ay = last === 'C' || last === 'S' ? 2 * y - py : y;
        px = ox + v[0]; py = oy + v[1];
        cubic(ax, ay, px, py, ox + v[2], oy + v[3]);
      } else if (up === 'Q' || up === 'T') {
        if (up === 'Q') { px = ox + v[0]; py = oy + v[1]; }
        else { const refl = last === 'Q' || last === 'T'; px = refl ? 2 * x - px : x; py = refl ? 2 * y - py : y; }
        const ex = ox + v[up === 'Q' ? 2 : 0], ey = oy + v[up === 'Q' ? 3 : 1];
        cubic(x + (2 * (px - x)) / 3, y + (2 * (py - y)) / 3, ex + (2 * (px - ex)) / 3, ey + (2 * (py - ey)) / 3, ex, ey);
      } else if (up === 'A') arc(v[0], v[1], v[2], !!v[3], !!v[4], ox + v[5], oy + v[6]);
      else if (up === 'Z') { if (cur && (x !== sx || y !== sy)) add(sx, sy); x = sx; y = sy; cur = null; }
      last = up;
    }
    return polys.filter((p) => p.length >= 4);
  }

  /** Linienzüge als SVG-Pfad. digits: Nachkommastellen. */
  function toPath(polys, digits = 2) {
    const f = 10 ** digits;
    const r = (v) => Math.round(v * f) / f;
    const out = [];
    for (const p of polys) {
      if (p.length < 4) continue;
      const n = p.length;
      const closed = n > 6 && p[0] === p[n - 2] && p[1] === p[n - 1];
      let lx = r(p[0]), ly = r(p[1]);
      const part = [`M${lx} ${ly}`];
      for (let i = 2; i < (closed ? n - 2 : n); i += 2) {
        const x = r(p[i]), y = r(p[i + 1]);
        if (x === lx && y === ly) continue;
        part.push(`L${x} ${y}`);
        lx = x; ly = y;
      }
      if (part.length === 1) part.push(`L${r(p[0] + 1 / f)} ${ly}`); // Punkt: kürzest mögliche Linie
      if (closed) part.push('Z');
      out.push(part.join(''));
    }
    return out.join('');
  }

  const polyLength = (p) => {
    let l = 0;
    for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    return l;
  };

  /** Punkte weglassen, die höchstens tol neben der Linie liegen (Douglas-Peucker, ohne Rekursion). */
  function simplify(p, tol) {
    const n = p.length >> 1;
    if (n < 3 || tol <= 0) return p;
    const keep = new Uint8Array(n);
    keep[0] = keep[n - 1] = 1;
    const stack = [0, n - 1];
    const t2 = tol * tol;
    while (stack.length) {
      const b = stack.pop(), a = stack.pop();
      const ax = p[2 * a], ay = p[2 * a + 1], dx = p[2 * b] - ax, dy = p[2 * b + 1] - ay;
      const len = dx * dx + dy * dy;
      let best = -1, far = t2;
      for (let i = a + 1; i < b; i++) {
        let ux = p[2 * i] - ax, uy = p[2 * i + 1] - ay;
        if (len) {
          const t = Math.max(0, Math.min(1, (ux * dx + uy * dy) / len));
          ux -= t * dx; uy -= t * dy;
        }
        const d = ux * ux + uy * uy;
        if (d > far) { far = d; best = i; }
      }
      if (best > 0) { keep[best] = 1; stack.push(a, best, best, b); }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push(p[2 * i], p[2 * i + 1]);
    return out;
  }

  /** Weiche Kurve durch die Punkte (Catmull-Rom). stiff: 0 = rund, 1 = gerade Stücke. */
  function smooth(p, stiff = 0, step = 2) {
    const n = p.length >> 1;
    if (n < 3 || stiff >= 1) return p;
    const k = (1 - stiff) / 2;
    const at = (i) => Math.max(0, Math.min(n - 1, i)) * 2;
    const out = [p[0], p[1]];
    for (let i = 0; i < n - 1; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      const m1x = k * (p[c] - p[a]), m1y = k * (p[c + 1] - p[a + 1]);
      const m2x = k * (p[d] - p[b]), m2y = k * (p[d + 1] - p[b + 1]);
      const s = Math.max(1, Math.min(24, Math.ceil(Math.hypot(p[c] - p[b], p[c + 1] - p[b + 1]) / step)));
      for (let j = 1; j <= s; j++) {
        const t = j / s, t2 = t * t, t3 = t2 * t;
        const h1 = 2 * t3 - 3 * t2 + 1, h2 = t3 - 2 * t2 + t, h3 = -2 * t3 + 3 * t2, h4 = t3 - t2;
        out.push(h1 * p[b] + h2 * m1x + h3 * p[c] + h4 * m2x, h1 * p[b + 1] + h2 * m1y + h3 * p[c + 1] + h4 * m2y);
      }
    }
    return out;
  }

  /**
   * Linienzüge auf die Stellen beschneiden, an denen keep(x, y) wahr ist (Abtastung alle step Einheiten).
   */
  function clip(polys, keep, step = 0.5) {
    const out = [];
    for (const p of polys) {
      let cur = null, cut = false;
      const parts = [];
      let x0 = p[0], y0 = p[1];
      let on = keep(x0, y0);
      if (on) { cur = [x0, y0]; parts.push(cur); } else cut = true;
      for (let i = 2; i < p.length; i += 2) {
        const x1 = p[i], y1 = p[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
        for (let j = 1; j <= n; j++) {
          const t = j / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
          const now = keep(x, y);
          if (now === on) continue;
          cut = true;
          const tp = (j - 1) / n, qx = x0 + (x1 - x0) * tp, qy = y0 + (y1 - y0) * tp;
          if (on) { if (cur.length > 2 || qx !== cur[0] || qy !== cur[1]) cur.push(qx, qy); cur = null; }
          else { cur = [x, y]; parts.push(cur); }
          on = now;
        }
        if (on && cur) cur.push(x1, y1);
        x0 = x1; y0 = y1;
      }
      if (!cut) { out.push(p); continue; }
      for (const q of parts) if (q.length >= 4) out.push(q);
    }
    return out;
  }

  /**
   * Flächen (Linienzüge) mit parallelen Linien füllen: gerade-ungerade oder mit nonzero nach Umlaufsinn (Vorgabe in SVG).
   * angle in Grad, gap = Linienabstand; serpentine: jede zweite Linie rückwärts (kurze Wege).
   */
  function hatch(polys, angle, gap, phase = 0.5, nonzero = false) {
    if (!(gap > 0)) return [];
    const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    // Kanten im gedrehten Koordinatensystem (Linien waagerecht), nach Anfangszeile einsortiert
    let lo = Infinity, hi = -Infinity;
    const edges = [];
    for (const p of polys) {
      const n = p.length;
      if (n < 6) continue;
      for (let i = 0; i < n; i += 2) {
        const j = i + 2 < n ? i + 2 : 0;
        const u0 = c * p[i] + s * p[i + 1], v0 = -s * p[i] + c * p[i + 1];
        const u1 = c * p[j] + s * p[j + 1], v1 = -s * p[j] + c * p[j + 1];
        if (v0 === v1) continue;
        edges.push(v0 < v1 ? [v0, v1, u0, u1, 1] : [v1, v0, u1, u0, -1]);
        lo = Math.min(lo, v0, v1); hi = Math.max(hi, v0, v1);
      }
    }
    if (!edges.length || (hi - lo) / gap > 200000) return [];
    edges.sort((e, f) => e[0] - f[0]);
    const out = [];
    let next = 0, active = [];
    const first = Math.ceil(lo / gap - phase);
    for (let k = first; (k + phase) * gap < hi; k++) {
      const v = (k + phase) * gap;
      while (next < edges.length && edges[next][0] <= v) active.push(edges[next++]);
      active = active.filter((e) => e[1] > v);
      const at = (e) => e[2] + ((v - e[0]) / (e[1] - e[0])) * (e[3] - e[2]);
      let xs;
      if (nonzero) {
        xs = [];
        let wind = 0;
        for (const [x, d] of active.map((e) => [at(e), e[4]]).sort((p, q) => p[0] - q[0])) {
          if (!wind || !(wind + d)) xs.push(x); // Anfang bzw. Ende der Füllung
          wind += d;
        }
      } else xs = active.map(at).sort((p, q) => p - q);
      const row = [];
      for (let i = 0; i + 1 < xs.length; i += 2) {
        if (xs[i + 1] - xs[i] < 1e-6) continue;
        row.push([c * xs[i] - s * v, s * xs[i] + c * v, c * xs[i + 1] - s * v, s * xs[i + 1] + c * v]);
      }
      if (k & 1) { row.reverse(); for (const q of row) q.push(...q.splice(0, 2)); }
      out.push(...row);
    }
    return out;
  }

  /**
   * Kanten (Paare von Knotennummern) zu möglichst langen Linienzügen verketten; jede Kante genau einmal.
   * xy(i) → [x, y]
   */
  function chain(edges, xy) {
    const m = edges.length >> 1;
    const adj = new Map();
    for (let e = 0; e < m; e++) {
      for (const v of [edges[2 * e], edges[2 * e + 1]]) {
        const l = adj.get(v);
        if (l) l.push(e); else adj.set(v, [e]);
      }
    }
    const used = new Uint8Array(m);
    const out = [];
    const walk = (v) => {
      const p = [...xy(v)];
      for (;;) {
        const l = adj.get(v);
        let e = -1;
        while (l.length) { const c = l.pop(); if (!used[c]) { e = c; break; } }
        if (e < 0) break;
        used[e] = 1;
        v = edges[2 * e] === v ? edges[2 * e + 1] : edges[2 * e];
        p.push(...xy(v));
      }
      if (p.length >= 4) out.push(p);
    };
    // erst an Enden und ungeraden Knoten beginnen, dann die übrigen geschlossenen Züge
    for (const [v, l] of adj) if (l.length & 1) walk(v);
    for (const [v, l] of adj) while (l.some((e) => !used[e])) walk(v);
    return out;
  }

  /**
   * Reihenfolge mit kurzen Leerwegen: vom Ende jedes Zugs zum nächstgelegenen Anfang oder Ende
   * (Zug dann rückwärts). Nachbarsuche über ein Raster.
   */
  function order(polys) {
    const n = polys.length;
    if (n < 3) return polys;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const ends = new Float64Array(n * 4);
    polys.forEach((p, i) => {
      const e = [p[0], p[1], p[p.length - 2], p[p.length - 1]];
      ends.set(e, i * 4);
      x0 = Math.min(x0, e[0], e[2]); x1 = Math.max(x1, e[0], e[2]);
      y0 = Math.min(y0, e[1], e[3]); y1 = Math.max(y1, e[1], e[3]);
    });
    const cell = Math.max(1e-6, Math.sqrt(((x1 - x0 + 1e-3) * (y1 - y0 + 1e-3)) / n) * 1.5);
    const gw = Math.floor((x1 - x0) / cell) + 1, gh = Math.floor((y1 - y0) / cell) + 1;
    const grid = new Map();
    const key = (x, y) => Math.floor((y - y0) / cell) * gw + Math.floor((x - x0) / cell);
    for (let i = 0; i < n * 2; i++) {
      const k = key(ends[i * 2], ends[i * 2 + 1]);
      const l = grid.get(k);
      if (l) l.push(i); else grid.set(k, [i]);
    }
    const done = new Uint8Array(n);
    const out = [];
    let cx = x0, cy = y0, first = 0;
    const MAX_RING = 12;
    for (let c = 0; c < n; c++) {
      let best = -1, bd = Infinity;
      const gx = Math.floor((cx - x0) / cell), gy = Math.floor((cy - y0) / cell);
      for (let r = 0; r <= MAX_RING && (best < 0 || (r - 1) * cell < Math.sqrt(bd)); r++) {
        for (let y = gy - r; y <= gy + r; y++) {
          if (y < 0 || y >= gh) continue;
          const stepX = y === gy - r || y === gy + r ? 1 : 2 * r || 1;
          for (let x = gx - r; x <= gx + r; x += stepX) {
            if (x < 0 || x >= gw) continue;
            const l = grid.get(y * gw + x);
            if (!l) continue;
            for (let j = l.length - 1; j >= 0; j--) {
              const i = l[j];
              if (done[i >> 1]) { l[j] = l[l.length - 1]; l.pop(); continue; }
              const d = (ends[i * 2] - cx) ** 2 + (ends[i * 2 + 1] - cy) ** 2;
              if (d < bd) { bd = d; best = i; }
            }
          }
        }
      }
      if (best < 0) { // in der Nähe ist nichts mehr: mit dem nächsten offenen Zug weitermachen
        while (done[first]) first++;
        best = first * 2;
      }
      const i = best >> 1;
      done[i] = 1;
      let p = polys[i];
      if (best & 1) {
        const q = new Array(p.length);
        for (let a = 0, b = p.length - 2; b >= 0; a += 2, b -= 2) { q[a] = p[b]; q[a + 1] = p[b + 1]; }
        if (p.layer !== undefined) q.layer = p.layer;
        p = q;
      }
      out.push(p);
      cx = p[p.length - 2]; cy = p[p.length - 1];
    }
    return out;
  }

  /* ---------------- Strichschrift ---------------- */

  // Eigene Einlinien-Schrift, Raster 4 × 6 (y nach unten, 6 = Grundlinie): je Strich die Punkte als Ziffern xy
  const GLYPHS = {
    A: '0602204246 0444', B: '06003041423303 3344453606', C: '4130100105163645', D: '06003041453606',
    E: '40000646 0333', F: '400006 0333', G: '41301001051636454323', H: '0006 4046 0343', I: '1030 2026 1636',
    J: '404536160504', K: '0006 400346', L: '000646', M: '0600234046', N: '06004640', O: '103041453616050110',
    P: '06003041423303', Q: '103041453616050110 2446', R: '06003041423303 2346', S: '413010010213334445361605',
    T: '0040 2026', U: '000516364540', V: '002640', W: '0016233640', X: '0046 4006', Y: '002340 2326', Z: '00400646',
    Ä: '0603214346 0444 1011 3031', Ö: '123243453616050312 1011 3031', Ü: '020516364542 1011 3031',
    0: '103041453616050110 1531', 1: '112026 1636', 2: '01103041420646', 3: '01103041423323 334445361605',
    4: '36300444', 5: '400003334445361605', 6: '4130100105163645443303', 7: '004016',
    8: '13020110304142331304051636454433', 9: '0516364541301001021343',
    '.': '2526', ',': '2517', '-': '1333', '+': '1333 2224', '/': '0640', ':': '2122 2526', '=': '0242 0444',
    '%': '0640 0010110100 3545463635', '!': '2024 2526', '?': '01103041422324 2526', '(': '30212536', ')': '10212516',
    '#': '1016 3036 0242 0444', "'": '2021', '&': '46110110213003041526354 3'.replace(' ', ''), '*': '1135 3115 0343', '·': '2324', '×': '1135 3115',
  };
  const glyphCache = new Map();

  /** Striche eines Zeichens: [[x, y, …], …], Höhe 1, Breite 2/3, Ursprung oben links; null = Leerzeichen/unbekannt. */
  function glyph(ch) {
    if (!glyphCache.has(ch)) {
      const src = GLYPHS[ch];
      glyphCache.set(ch, src ? src.split(' ').map((st) => [...st].map((c) => Number(c) / 6)) : null);
    }
    return glyphCache.get(ch);
  }

  /**
   * Text als Linienzüge. x, y = oben links, size = Höhe der Großbuchstaben. font: geladene Schrift (Fonts.parse),
   * sonst die eigene Strichschrift (nur Großbuchstaben). Zeichen, die es in der Schrift nicht gibt, entfallen.
   */
  function text(str, x, y, size, font = null) {
    const out = [];
    if (font) {
      for (const ch of String(str)) {
        const g = font.get(ch);
        if (!g) continue;
        for (const st of g.st) out.push(st.map((v, i) => (i & 1 ? y : x) + v * size));
        x += g.adv * size;
      }
      return out;
    }
    for (const ch of String(str).toUpperCase()) {
      for (const st of glyph(ch) || []) out.push(st.map((v, i) => (i & 1 ? y : x) + v * size));
      x += size;
    }
    return out;
  }
  /** Breite eines Textes (Zeichen 2/3 breit, 1/3 Abstand). */
  const textWidth = (str, size) => Math.max(0, String(str).toUpperCase().length * size - size / 3);

  /** Umschließendes Rechteck [x0, y0, x1, y1] von Linienzügen, null ohne Punkte. */
  function bounds(polys) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of polys) for (let i = 0; i < p.length; i += 2) {
      if (p[i] < b[0]) b[0] = p[i]; if (p[i] > b[2]) b[2] = p[i];
      if (p[i + 1] < b[1]) b[1] = p[i + 1]; if (p[i + 1] > b[3]) b[3] = p[i + 1];
    }
    return b[0] <= b[2] ? b : null;
  }

  return { flatten, toPath, polyLength, simplify, smooth, clip, hatch, chain, order, glyph, text, textWidth, bounds, GLYPHS };
})();

if (typeof module !== 'undefined') module.exports = Linework;
