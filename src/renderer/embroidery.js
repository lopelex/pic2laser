'use strict';

/**
 * Stickdateien aus den Vektorflächen (Modi Fläche, Linien und Farben).
 *
 * Flächen werden mit Füllstich (Tatami) gestickt: parallele Stichreihen im gewählten Winkel,
 * versetzte Einstichpunkte, darunter eine lockere Unterlage quer zur Stichrichtung und an den
 * Reihenenden ein Zugausgleich gegen das Zusammenziehen des Stoffes. Wahlweise als Konturfüllung
 * (Reihen parallel zum Rand) und/oder mit Satinkante (Stiche quer zur Kontur, drehen mit dem Rand);
 * beides beruht auf einem Abstandsfeld der Fläche. Die Umrisslinie wird als Steppstich gestickt,
 * wahlweise als Satinstich. Reihenfolge je Farbe: Fläche für Fläche, jeweils Unterlage, dann Deckstich.
 * Wege zwischen den Teilflächen innerhalb der Fläche werden mitgestickt (liegen unter dem
 * späteren Deckstich oder in derselben Farbe darauf), sonst gesprungen; längere Sprünge mit
 * Fadenschnitt und Vernähen.
 *
 * Ausgabe:
 *  - PES (Brother, Version 1): PES-Teil für PE-Design u. a., PEC-Teil für die Stickmaschine
 *  - DST (Tajima): Industriestandard, ohne Farbinformation (Farben an der Maschine zuordnen)
 *  - EXP (Melco): Stichformat von Melco (DesignShop, Melco-Maschinen), ebenfalls ohne Farben
 *  - INF: Farben zu EXP/DST (gleicher Dateiname), liest z. B. Melco DesignShop ab Version 12
 *  - JEF (Janome, Elna): mit Janome-Garnnummern
 *  - VP3 (Husqvarna Viking, Pfaff): mit den genauen Garnfarben
 * Koordinaten in den Dateien: 0,1 mm, Mitte des Motivs = Nullpunkt.
 */
const Embroidery = (() => {
  const STITCH = 0, JUMP = 1, TRIM = 2, COLOR = 3, END = 4;
  const MAX_UNCUT_MM = 24; // längster Sprung ohne Schnitt: in DST 2 Sprünge à 12,1 mm

  /* ---------------- SVG-Pfad → Polygone ---------------- */

  const TOKENS = /[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

  /**
   * Zerlegt einen SVG-Pfad in geschlossene Polygone [[x0, y0, x1, y1, …], …].
   * Kurven und Bögen werden in Stücke von höchstens seg (Pfadeinheiten) zerlegt.
   */
  function pathToRings(d, seg, open = false) {
    const tok = String(d || '').match(TOKENS) || [];
    const rings = [];
    let ring = null, i = 0, cmd = '';
    let x = 0, y = 0, sx = 0, sy = 0, lcx = 0, lcy = 0, lqx = 0, lqy = 0, last = '';
    const isNum = () => i < tok.length && tok[i].charCodeAt(0) < 65; // Befehle sind Buchstaben, Zahlen beginnen mit Ziffer, Punkt oder Vorzeichen
    const num = () => Number(tok[i++]);
    const close = () => {
      if (ring && ring.length >= (open ? 4 : 6)) rings.push(ring);
      ring = null;
    };
    const lineTo = (nx, ny) => {
      if (!ring) ring = [x, y];
      ring.push(nx, ny);
      x = nx;
      y = ny;
    };
    const cubic = (x1, y1, x2, y2, x3, y3) => {
      const len = Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
      const n = Math.min(100, Math.max(1, Math.ceil(len / seg)));
      const x0 = x, y0 = y;
      for (let k = 1; k <= n; k++) {
        const t = k / n, u = 1 - t;
        const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
        lineTo(a * x0 + b * x1 + c * x2 + e * x3, a * y0 + b * y1 + c * y2 + e * y3);
      }
      x = x3;
      y = y3;
    };
    const arc = (rx, ry, rot, large, sweep, x2, y2) => {
      rx = Math.abs(rx);
      ry = Math.abs(ry);
      if (!rx || !ry || (x === x2 && y === y2)) { lineTo(x2, y2); return; }
      // Endpunkt- in Mittelpunktdarstellung (SVG 1.1, Anhang F.6.5)
      const phi = (rot * Math.PI) / 180, cp = Math.cos(phi), sp = Math.sin(phi);
      const dx = (x - x2) / 2, dy = (y - y2) / 2;
      const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
      const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
      if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
      const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
      let co = den ? Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den)) : 0;
      if (!!large === !!sweep) co = -co;
      const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
      const cx = cp * cxp - sp * cyp + (x + x2) / 2, cy = sp * cxp + cp * cyp + (y + y2) / 2;
      const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
      let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
      if (!sweep && dt > 0) dt -= 2 * Math.PI;
      else if (sweep && dt < 0) dt += 2 * Math.PI;
      const n = Math.min(200, Math.max(1, Math.ceil((Math.abs(dt) * Math.max(rx, ry)) / seg)));
      for (let k = 1; k < n; k++) {
        const t = t1 + (dt * k) / n, ct = Math.cos(t), st = Math.sin(t);
        lineTo(cx + rx * ct * cp - ry * st * sp, cy + rx * ct * sp + ry * st * cp);
      }
      lineTo(x2, y2);
    };

    while (i < tok.length) {
      if (!isNum()) cmd = tok[i++];
      const rel = cmd === cmd.toLowerCase();
      const ox = rel ? x : 0, oy = rel ? y : 0;
      switch (cmd.toUpperCase()) {
        case 'M': {
          close();
          x = num() + ox;
          y = num() + oy;
          sx = x;
          sy = y;
          cmd = rel ? 'l' : 'L'; // weitere Koordinatenpaare sind Linien
          break;
        }
        case 'L': lineTo(num() + ox, num() + oy); break;
        case 'H': lineTo(num() + ox, y); break;
        case 'V': lineTo(x, num() + oy); break;
        case 'C': {
          const x1 = num() + ox, y1 = num() + oy, x2 = num() + ox, y2 = num() + oy;
          lcx = x2; lcy = y2;
          cubic(x1, y1, x2, y2, num() + ox, num() + oy);
          break;
        }
        case 'S': {
          const x1 = last === 'C' ? 2 * x - lcx : x, y1 = last === 'C' ? 2 * y - lcy : y;
          const x2 = num() + ox, y2 = num() + oy;
          lcx = x2; lcy = y2;
          cubic(x1, y1, x2, y2, num() + ox, num() + oy);
          break;
        }
        case 'Q':
        case 'T': {
          let qx, qy;
          if (cmd.toUpperCase() === 'Q') { qx = num() + ox; qy = num() + oy; }
          else { qx = last === 'Q' ? 2 * x - lqx : x; qy = last === 'Q' ? 2 * y - lqy : y; }
          const ex = num() + ox, ey = num() + oy;
          lqx = qx; lqy = qy;
          cubic(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey);
          break;
        }
        case 'A': {
          const rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
          arc(rx, ry, rot, large, sweep, num() + ox, num() + oy);
          break;
        }
        case 'Z':
          if (open && ring) ring.push(sx, sy); // offene Linien: geschlossenen Teilpfad bis zum Start führen
          close();
          x = sx;
          y = sy;
          break;
        default:
          i++; // unbekanntes Zeichen überspringen
      }
      last = cmd.toUpperCase() === 'S' ? 'C' : cmd.toUpperCase() === 'T' ? 'Q' : cmd.toUpperCase();
      if (!Number.isFinite(x) || !Number.isFinite(y)) return rings; // kaputter Pfad
    }
    close();
    return rings;
  }

  /** Polygone (Pfadeinheiten) → mm: x * scale + dx. */
  function scaleRings(rings, scale, dx = 0, dy = 0) {
    return rings.map((r) => {
      const o = new Float64Array(r.length);
      for (let k = 0; k < r.length; k += 2) {
        o[k] = r[k] * scale + dx;
        o[k + 1] = r[k + 1] * scale + dy;
      }
      return o;
    });
  }

  /* ---------------- Füllstich: Reihen und Blöcke ---------------- */

  /**
   * Schneidet die Fläche (gerade-ungerade gefüllt) mit Reihen im Abstand spacing quer zur
   * Stichrichtung angle. Gedrehte Koordinaten: u entlang der Reihe, v quer dazu.
   */
  function scanRows(rings, angle, spacing) {
    const ca = Math.cos(angle), sa = Math.sin(angle);
    let vmin = Infinity, vmax = -Infinity;
    const edges = [];
    for (const r of rings) {
      const n = r.length / 2;
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const x1 = r[2 * k], y1 = r[2 * k + 1], x2 = r[2 * j], y2 = r[2 * j + 1];
        const v1 = -x1 * sa + y1 * ca, v2 = -x2 * sa + y2 * ca;
        if (v1 === v2) continue;
        edges.push(x1 * ca + y1 * sa, v1, x2 * ca + y2 * sa, v2);
        if (v1 < vmin) vmin = v1;
        if (v1 > vmax) vmax = v1;
      }
    }
    if (!edges.length) return null;
    const span = vmax - vmin;
    const n = Math.max(1, Math.round(span / spacing));
    const v0 = vmin + (span - (n - 1) * spacing) / 2; // Reihen mittig, auch schmale Flächen bekommen eine
    const xs = Array.from({ length: n }, () => []);
    for (let e = 0; e < edges.length; e += 4) {
      const u1 = edges[e], v1 = edges[e + 1], u2 = edges[e + 2], v2 = edges[e + 3];
      const lo = Math.min(v1, v2), hi = Math.max(v1, v2);
      const k0 = Math.max(0, Math.ceil((lo - v0) / spacing));
      const k1 = Math.min(n - 1, Math.floor((hi - v0) / spacing));
      for (let k = k0; k <= k1; k++) {
        const v = v0 + k * spacing;
        if (v < lo || v >= hi) continue; // halboffen: Ecken zählen genau einmal
        xs[k].push(u1 + ((v - v1) * (u2 - u1)) / (v2 - v1));
      }
    }
    const rows = xs.map((a, k) => {
      sortNumbers(a);
      const segs = [];
      for (let j = 0; j + 1 < a.length; j += 2) if (a[j + 1] - a[j] > 1e-6) segs.push({ k, a: a[j], b: a[j + 1], blk: null, hits: 0 });
      return segs;
    });
    return { ca, sa, v0, spacing, rows };
  }

  /** Aufsteigend sortieren; die üblichen kurzen Listen (Schnittpunkte je Reihe) durch Einfügen. */
  function sortNumbers(a) {
    if (a.length > 24) return a.sort((p, q) => p - q);
    for (let i = 1; i < a.length; i++) {
      const v = a[i];
      let j = i - 1;
      while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; }
      a[j + 1] = v;
    }
    return a;
  }

  /**
   * Zerlegt die Reihen in Blöcke, die sich in einem Zug hin und her sticken lassen
   * (je Reihe genau ein Abschnitt, Abschnitte benachbarter Reihen überlappen).
   * Zusammenhängende Blöcke bekommen dieselbe Flächennummer (region).
   */
  function buildBlocks(sc) {
    const blocks = [];
    let open = [];
    for (const segs of sc.rows) {
      // Abschnitte liegen aufsteigend nebeneinander: je offenem Block der erste überlappende und ihre Zahl
      for (const bl of open) {
        const l = bl.rows[bl.rows.length - 1];
        let lo = 0, hi = segs.length;
        while (lo < hi) { const c = (lo + hi) >> 1; if (l.a < segs[c].b) hi = c; else lo = c + 1; }
        bl.next = lo;
        for (; lo < segs.length && segs[lo].a < l.b; lo++) segs[lo].hits++;
        bl.count = lo - bl.next;
      }
      const next = [];
      for (const bl of open) {
        const s = bl.count === 1 ? segs[bl.next] : null;
        if (s && s.hits === 1) {
          bl.rows.push(s);
          s.blk = bl;
          next.push(bl);
        }
      }
      for (const s of segs) {
        if (s.blk) continue;
        const bl = { rows: [s], id: blocks.length, next: 0, count: 0 };
        blocks.push(bl);
        s.blk = bl;
        next.push(bl);
      }
      open = next;
    }
    // Flächen: Blöcke, deren Abschnitte in benachbarten Reihen überlappen, hängen zusammen
    const parent = blocks.map((_, k) => k);
    const find = (k) => { while (parent[k] !== k) k = parent[k] = parent[parent[k]]; return k; };
    for (let k = 1; k < sc.rows.length; k++) {
      const prev = sc.rows[k - 1], cur = sc.rows[k];
      let j = 0;
      for (const s of cur) {
        while (j < prev.length && prev[j].b <= s.a) j++;
        for (let m = j; m < prev.length && prev[m].a < s.b; m++) {
          const a = find(s.blk.id), b = find(prev[m].blk.id);
          if (a !== b) parent[a] = b;
        }
      }
    }
    for (const bl of blocks) bl.region = find(bl.id);
    return blocks;
  }

  /**
   * Wege innerhalb der Fläche (für Verbindungsstiche statt Sprung und Schnitt).
   * Raster aus den Reihen des Deckstichs (Zeilen = Reihen, Spalten alle cu mm); Suche per A*,
   * bereits gestickte Zellen kosten mehr – Verbindungen laufen bevorzugt unter dem späteren Deckstich.
   */
  function makeRouter(sc, o) {
    const cu = 0.5, margin = 0.15;
    let umin = Infinity, umax = -Infinity;
    for (const row of sc.rows) for (const s of row) { if (s.a < umin) umin = s.a; if (s.b > umax) umax = s.b; }
    const n = sc.rows.length, m = Math.max(1, Math.ceil((umax - umin) / cu));
    const N = n * m;
    if (!Number.isFinite(umin) || N > 4e6) return null;
    const cell = new Uint8Array(N); // 0 = außen, 1 = frei, 2 = schon gestickt
    const colOf = (u) => Math.floor((u - umin) / cu);
    sc.rows.forEach((row, k) => {
      for (const s of row) {
        const j0 = Math.max(0, Math.ceil((s.a + margin - umin) / cu - 0.5)), j1 = Math.min(m - 1, Math.floor((s.b - margin - umin) / cu - 0.5));
        for (let j = j0; j <= j1; j++) cell[k * m + j] = 1;
      }
    });
    const toUV = (x, y) => [x * sc.ca + y * sc.sa, -x * sc.sa + y * sc.ca];
    const rowOf = (v) => Math.round((v - sc.v0) / sc.spacing);
    const inside = (x, y) => {
      const u = x * sc.ca + y * sc.sa, v = -x * sc.sa + y * sc.ca;
      const row = sc.rows[rowOf(v)];
      if (!row) return false;
      // Abschnitte liegen aufsteigend nebeneinander: nur der letzte, der links von u beginnt, kommt in Frage
      let lo = 0, hi = row.length;
      while (lo < hi) { const c = (lo + hi) >> 1; if (u >= row[c].a - 0.15) lo = c + 1; else hi = c; }
      return lo > 0 && u <= row[lo - 1].b + 0.15;
    };
    const covered = (x, y) => {
      const [u, v] = toUV(x, y);
      const k = rowOf(v), j = colOf(u);
      return k >= 0 && k < n && j >= 0 && j < m && cell[k * m + j] === 2;
    };
    // nächste freie Zelle zu einem Punkt (Blockenden liegen am Rand, knapp außerhalb des Rasters)
    const near = (x, y) => {
      const [u, v] = toUV(x, y);
      const k0 = rowOf(v), j0 = colOf(u);
      let best = -1, bd = Infinity;
      for (let dk = -2; dk <= 2; dk++) {
        const k = k0 + dk;
        if (k < 0 || k >= n) continue;
        for (let dj = -3; dj <= 3; dj++) {
          const j = j0 + dj;
          if (j < 0 || j >= m || !cell[k * m + j]) continue;
          const d = (dk * sc.spacing) ** 2 + (dj * cu) ** 2;
          if (d < bd) { bd = d; best = k * m + j; }
        }
      }
      return best;
    };
    // Zusammenhängende Gebiete der freien Zellen (schräg geht es nur über zwei freie Nachbarn, also zählt die
    // 4er-Nachbarschaft; besetzte Zellen werden nie wieder „außen“): ohne Verbindung ist jede Suche vergeblich
    let area = null;
    const connected = (a, b) => {
      if (!area) {
        const runs = [];
        for (let k = 0; k < n; k++) {
          for (let j = 0; j < m; j++) {
            if (!cell[k * m + j]) continue;
            const j0 = j;
            while (j < m && cell[k * m + j]) j++;
            runs.push(k, j0, j);
          }
        }
        area = new Int32Array(N);
        regions(runs).forEach((id, r) => area.fill(id, runs[3 * r] * m + runs[3 * r + 1], runs[3 * r] * m + runs[3 * r + 2]));
      }
      return area[a] === area[b];
    };
    // A* mit wiederverwendeten Feldern (Stempel statt Neuanlage je Suche)
    const g = new Float64Array(N), from = new Int32Array(N), stamp = new Uint32Array(N), shut = new Uint32Array(N);
    let run = 0, heapK = new Float64Array(1024), heapV = new Int32Array(1024), size = 0;
    const hpush = (key, v) => {
      if (size === heapK.length) {
        const k = new Float64Array(2 * size), w = new Int32Array(2 * size);
        k.set(heapK);
        w.set(heapV);
        heapK = k;
        heapV = w;
      }
      let i = size++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapK[p] <= key) break;
        heapK[i] = heapK[p]; heapV[i] = heapV[p];
        i = p;
      }
      heapK[i] = key; heapV[i] = v;
    };
    const hpop = () => {
      const top = heapV[0], k = heapK[--size], v = heapV[size];
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let c = i, ck = k;
        if (l < size && heapK[l] < ck) { c = l; ck = heapK[l]; }
        if (r < size && heapK[r] < ck) { c = r; ck = heapK[r]; }
        if (c === i) break;
        heapK[i] = heapK[c]; heapV[i] = heapV[c];
        i = c;
      }
      heapK[i] = k; heapV[i] = v;
      return top;
    };
    const sp = sc.spacing, dg = Math.hypot(sp, cu);
    // Nachbarn: Zeile, Spalte, Kosten über freie Zellen und über Gesticktes – dort entlang der Reihen fast
    // unsichtbar (liegt in der Stichstruktur), quer dazu teuer
    const NB = [[0, 1, cu], [0, -1, cu], [1, 0, sp], [-1, 0, sp], [1, 1, dg], [1, -1, dg], [-1, 1, dg], [-1, -1, dg]];
    const nk = Int32Array.from(NB, (e) => e[0]), nj = Int32Array.from(NB, (e) => e[1]);
    const free = Float64Array.from(NB, (e) => e[2]), over = Float64Array.from(NB, (e) => e[2] * (e[0] ? 6 : 1.5));
    // Luftlinie zum Ziel je Zeilen- und Spaltenabstand, bei Bedarf gerechnet (0 = noch nicht)
    const air = new Float64Array(N);
    const search = (a, b, limit) => {
      if (!connected(a, b)) return null;
      run++;
      size = 0;
      const bk = (b / m) | 0, bj = b % m;
      const hfun = (k, j) => {
        const dk = Math.abs(k - bk), dj = Math.abs(j - bj), q = dk * m + dj;
        return air[q] || (air[q] = Math.hypot(dk * sp, dj * cu));
      };
      g[a] = 0; stamp[a] = run; from[a] = -1;
      hpush(hfun((a / m) | 0, a % m), a);
      let steps = 0;
      while (size) {
        const c = hpop();
        if (shut[c] === run) continue;
        shut[c] = run;
        if (c === b) break;
        if (++steps > limit) return null;
        const ck = (c / m) | 0, cj = c - ck * m, gc = g[c];
        for (let e = 0; e < 8; e++) {
          const k = ck + nk[e], j = cj + nj[e];
          if (k < 0 || k >= n || j < 0 || j >= m) continue;
          const q = k * m + j, t = cell[q];
          if (!t || shut[q] === run) continue;
          // diagonal nur, wenn beide Nachbarn frei sind (nicht über eine Ecke nach außen)
          if (e > 3 && (!cell[ck * m + j] || !cell[k * m + cj])) continue;
          const ng = gc + (t === 2 ? over[e] : free[e]);
          if (stamp[q] === run && ng >= g[q]) continue;
          stamp[q] = run; g[q] = ng; from[q] = c;
          hpush(ng + hfun(k, j), q);
        }
      }
      if (shut[b] !== run) return null;
      const path = [];
      for (let c = b; c >= 0; c = from[c]) path.push(c);
      return path.reverse();
    };
    const step = [[0, Math.hypot(0, cu)], [Math.hypot(sp, 0), dg]]; // Länge je Schritt: [Zeile gewechselt][Spalte gewechselt]
    return {
      inside,
      /** Gestickte Reihen eines Blocks als belegt markieren. */
      cover(bl) {
        for (const s of bl.rows) {
          const j0 = Math.max(0, colOf(s.a)), j1 = Math.min(m - 1, colOf(s.b));
          for (let j = j0; j <= j1; j++) if (cell[s.k * m + j]) cell[s.k * m + j] = 2;
        }
      },
      /** Weg von (x1, y1) nach (x2, y2) als Punktliste [x, y, …] ohne Startpunkt, oder null. */
      route(x1, y1, x2, y2) {
        const d = Math.hypot(x2 - x1, y2 - y1);
        // kurze gerade Strecke in der Fläche, die nicht über Gesticktes läuft: direkt
        let straight = insideLine(inside, x1, y1, x2, y2);
        if (straight && d > 1.5) {
          const k = Math.ceil(d / 0.5);
          for (let i = 1; i < k && straight; i++) if (covered(x1 + ((x2 - x1) * i) / k, y1 + ((y2 - y1) * i) / k)) straight = false;
        }
        if (straight) return [x2, y2];
        const a = near(x1, y1), b = near(x2, y2);
        if (a < 0 || b < 0) return null;
        const cells = search(a, b, 400000);
        if (!cells) return null;
        const pts = [x1, y1];
        for (const c of cells) {
          const k = (c / m) | 0, j = c % m;
          const u = umin + (j + 0.5) * cu, v = sc.v0 + k * sp;
          pts.push(u * sc.ca - v * sc.sa, u * sc.sa + v * sc.ca);
        }
        pts.push(x2, y2);
        // Länge des Wegs und Anteil über schon Gesticktem (läge sichtbar obenauf)
        let len = 0, on = 0;
        for (let i = 1; i < cells.length; i++) {
          const a0 = cells[i - 1], b0 = cells[i];
          const l = step[((b0 / m) | 0) === ((a0 / m) | 0) ? 0 : 1][b0 % m === a0 % m ? 0 : 1];
          len += l;
          if (cell[b0] === 2) on += l;
        }
        if (len > Math.max(3 * d, d + 20) || on > o.overMax) return null; // großer Umweg: springen
        const simple = simplifyLine(pts, 0.25);
        return simple.slice(2);
      },
    };
  }

  /** Douglas-Peucker für eine offene Linie [x, y, …]. */
  function simplifyLine(p, tol) {
    const n = p.length / 2;
    if (n < 3) return p;
    const keep = new Uint8Array(n);
    keep[0] = keep[n - 1] = 1;
    const stack = [[0, n - 1]], t2 = tol * tol;
    while (stack.length) {
      const [a, b] = stack.pop();
      const ax = p[2 * a], ay = p[2 * a + 1], dx = p[2 * b] - ax, dy = p[2 * b + 1] - ay, l2 = dx * dx + dy * dy;
      let mi = -1, md = t2;
      for (let k = a + 1; k < b; k++) {
        const px = p[2 * k] - ax, py = p[2 * k + 1] - ay;
        const d = l2 ? (px * dy - py * dx) ** 2 / l2 : px * px + py * py;
        if (d > md) { md = d; mi = k; }
      }
      if (mi >= 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    const out = [];
    for (let k = 0; k < n; k++) if (keep[k]) out.push(p[2 * k], p[2 * k + 1]);
    return out;
  }

  /**
   * Einstiegsmöglichkeiten eines Blocks: erste oder letzte Reihe, linkes oder rechtes Ende.
   * ext: Verlängerung der Reihenenden (Zugausgleich, negativ = Einzug für die Unterlage).
   */
  function blockEntries(bl, sc, ext) {
    const f = bl.rows[0], l = bl.rows[bl.rows.length - 1];
    const vf = sc.v0 + f.k * sc.spacing, vl = sc.v0 + l.k * sc.spacing;
    return [
      [f.a - ext, vf, true, true], [f.b + ext, vf, true, false],
      [l.a - ext, vl, false, true], [l.b + ext, vl, false, false],
    ].map(([u, v, top, left]) => ({ x: u * sc.ca - v * sc.sa, y: u * sc.sa + v * sc.ca, top, left }));
  }

  /**
   * Stichpunkte (mm) eines Blocks: Reihen hin und her, Einstiche auf einem versetzten Raster
   * (Tatami: je Reihe um 1/stagger der Stichlänge verschoben), Reihenenden um ext verlängert.
   */
  function stitchBlock(bl, sc, entry, o) {
    const rows = entry.top ? bl.rows : bl.rows.slice().reverse();
    const L = o.len, minGap = Math.min(0.5, L / 3);
    const pts = [];
    let ltr = entry.left;
    for (const s of rows) {
      const a = s.a - o.ext, b = s.b + o.ext;
      if (b - a < o.minRow) continue; // Unterlage: zu schmal nach dem Einzug
      const v = sc.v0 + s.k * sc.spacing;
      const ph = o.stagger ? (((s.k * 3) % o.stagger) / o.stagger) * L : 0;
      const us = [];
      const j0 = Math.ceil((a + minGap - ph) / L), j1 = Math.floor((b - minGap - ph) / L);
      for (let j = j0; j <= j1; j++) us.push(ph + j * L);
      if (!ltr) us.reverse();
      us.unshift(ltr ? a : b);
      us.push(ltr ? b : a);
      for (const u of us) pts.push(u * sc.ca - v * sc.sa, u * sc.sa + v * sc.ca);
      ltr = !ltr;
    }
    return pts;
  }

  /* ---------------- Reihenfolge: nächster Nachbar ---------------- */

  /**
   * Gitterindex für die Suche nach dem nächsten Einstieg. items: [{ entries: [{x, y}] }];
   * entfernte Einträge (item.used) werden übergangen.
   */
  function makeIndex(items, cell) {
    let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
    for (const it of items) {
      for (const e of it.entries) {
        const gx = Math.floor(e.x / cell), gy = Math.floor(e.y / cell);
        if (gx < gx0) gx0 = gx;
        if (gx > gx1) gx1 = gx;
        if (gy < gy0) gy0 = gy;
        if (gy > gy1) gy1 = gy;
      }
    }
    // Zellen als Feld; nur bei riesiger Ausdehnung (Ausreißer im Pfad) als Map
    const gw = gx1 - gx0 + 1, count = gw * (gy1 - gy0 + 1);
    const map = count <= 1e6 ? null : new Map(), grid = map ? null : new Array(Math.max(0, count) || 0).fill(null);
    for (const it of items) {
      for (const e of it.entries) {
        const key = (Math.floor(e.y / cell) - gy0) * gw + Math.floor(e.x / cell) - gx0;
        const list = map ? map.get(key) : grid[key];
        if (list) list.push({ it, e });
        else if (map) map.set(key, [{ it, e }]);
        else grid[key] = [{ it, e }];
      }
    }
    let left = items.filter((it) => it.entries.length).length;
    for (const it of items) if (!it.entries.length) it.used = true;
    return {
      get left() { return left; },
      take(it) { if (!it.used) { it.used = true; left--; } },
      nearest(x, y) {
        if (!left) return null;
        const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
        const maxR = Math.max(Math.abs(cx - gx0), Math.abs(cx - gx1), Math.abs(cy - gy0), Math.abs(cy - gy1));
        let best = null, bd = Infinity;
        const visit = (gx, gy) => {
          if (gx < gx0 || gx > gx1 || gy < gy0 || gy > gy1) return;
          const key = (gy - gy0) * gw + gx - gx0, list = map ? map.get(key) : grid[key];
          if (!list) return;
          let n = 0;
          for (let k = 0; k < list.length; k++) {
            const c = list[k];
            if (c.it.used) continue;
            list[n++] = c; // Verbrauchte dabei austragen, Reihenfolge bleibt
            const d = (c.e.x - x) ** 2 + (c.e.y - y) ** 2;
            if (d < bd) { bd = d; best = c; }
          }
          list.length = n;
        };
        for (let r = 0; r <= maxR; r++) {
          if (best && (r - 1) * cell > Math.sqrt(bd)) break;
          if (!r) { visit(cx, cy); continue; }
          for (let gx = Math.max(gx0, cx - r), e = Math.min(gx1, cx + r); gx <= e; gx++) { visit(gx, cy - r); visit(gx, cy + r); }
          for (let gy = Math.max(gy0, cy - r + 1), e = Math.min(gy1, cy + r - 1); gy <= e; gy++) { visit(cx - r, gy); visit(cx + r, gy); }
        }
        return best;
      },
    };
  }

  /* ---------------- Stichfolge (Nadelweg) ---------------- */

  /** Sammelt Stiche, Sprünge, Schnitte und Farbwechsel (mm, absolut). */
  function makePen(o) {
    const ops = [];
    let px = null, py = null, tie = true, lastDx = 0, lastDy = 0, stitched = false, layer = 0;
    const push = (x, y, c) => {
      ops.push({ x, y, c, l: layer });
      if (c === STITCH) {
        if (px !== null && (x !== px || y !== py)) { lastDx = x - px; lastDy = y - py; }
        stitched = true;
      }
      px = x;
      py = y;
    };
    // Vernähen am Ende (vor Schnitt/Farbwechsel): kurz zurück und wieder vor
    const tieOff = () => {
      if (!stitched || px === null) return;
      const l = Math.hypot(lastDx, lastDy);
      if (!l) return;
      const ux = lastDx / l, uy = lastDy / l, t = o.tieLen;
      const ex = px, ey = py;
      push(ex - ux * t, ey - uy * t, STITCH);
      push(ex, ey, STITCH);
      push(ex - ux * t, ey - uy * t, STITCH);
      push(ex, ey, STITCH);
    };
    /** Stich zum Punkt; lange Strecken werden in Stiche von höchstens maxLen geteilt. */
    const lineTo = (x, y, maxLen = o.maxLen) => {
      if (px === null) { push(x, y, JUMP); tie = true; }
      const dx = x - px, dy = y - py, d = Math.hypot(dx, dy);
      if (tie) {
        // Vernähen am Anfang: am Einstich vor und zurück (liegt unter den folgenden Stichen)
        tie = false;
        const ax = px, ay = py;
        push(ax, ay, STITCH);
        if (d > 0) {
          const t = Math.min(o.tieLen, d / 2), ux = dx / d, uy = dy / d;
          push(ax + ux * t, ay + uy * t, STITCH);
          push(ax, ay, STITCH);
          push(ax + ux * t, ay + uy * t, STITCH);
          push(ax, ay, STITCH);
        }
      }
      if (d < 1e-9) return;
      const n = Math.max(1, Math.ceil(d / maxLen - 1e-9));
      const sx = px, sy = py;
      for (let k = 1; k <= n; k++) push(sx + (dx * k) / n, sy + (dy * k) / n, STITCH);
    };
    return {
      ops,
      /** Faden wird beim nächsten Stich neu vernäht (nach Sprung, Farbwechsel oder am Anfang). */
      get tied() { return tie; },
      get pos() { return px === null ? null : { x: px, y: py }; },
      lineTo,
      /** Zum Anfang des nächsten Abschnitts: innerhalb der Fläche mitsticken, sonst springen. */
      moveTo(x, y, router) {
        if (px === null) { push(x, y, JUMP); tie = true; return; }
        const d = Math.hypot(x - px, y - py);
        if (d < 1e-9) return;
        const path = !tie && router ? router.route(px, py, x, y) : null;
        if (path) {
          for (let k = 0; k < path.length; k += 2) lineTo(path[k], path[k + 1], o.travelLen);
          return;
        }
        tieOff();
        // längere Sprünge immer schneiden: DST braucht dafür 3+ Sprünge, das werten Maschinen als Schnitt
        if (stitched && d >= Math.min(o.trimMm, MAX_UNCUT_MM)) ops.push({ x: px, y: py, c: TRIM, l: layer });
        push(x, y, JUMP);
        tie = true;
      },
      /** Zustand merken/zurücksetzen (Farbe ohne Stiche wieder entfernen) */
      save() { return { n: ops.length, px, py, tie, lastDx, lastDy, stitched }; },
      restore(s) { ops.length = s.n; ({ px, py, tie, lastDx, lastDy, stitched } = s); },
      /** Ebene (Index in der Liste) für die folgenden Stiche – für Vorschau und Statistik */
      set layer(i) { layer = i; },
      colorChange() {
        tieOff();
        ops.push({ x: px, y: py, c: TRIM, l: layer });
        ops.push({ x: px, y: py, c: COLOR, l: layer });
        tie = true;
        stitched = false;
      },
      end() {
        tieOff();
        if (px !== null) {
          ops.push({ x: px, y: py, c: TRIM, l: layer });
          ops.push({ x: px, y: py, c: END, l: layer });
        }
      },
    };
  }

  /** Verläuft die Strecke innerhalb der Fläche? (Stichproben alle 0,25 mm) */
  function insideLine(inside, x1, y1, x2, y2) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(d / 0.25));
    for (let k = 0; k <= n; k++) if (!inside(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n)) return false;
    return true;
  }

  /* ---------------- Flächen und Linien sticken ---------------- */

  /** Füllstich einer Farbe: je zusammenhängender Fläche erst die Unterlage, dann der Deckstich. */
  function fillLayer(pen, rings, o) {
    const ang = (o.angle * Math.PI) / 180;
    const top = scanRows(rings, ang, o.spacing);
    if (!top) return;
    const topBlocks = buildBlocks(top);
    const router = makeRouter(top, o);
    // kräftige Unterlage: zuerst ein Steppstich entlang der Kanten (Wege dazwischen innerhalb der Fläche)
    if (o.edgeRun) runLayer(pen, rings, { runLen: 2.5 }, router);
    const regions = new Map();
    const regionOf = (id) => {
      let r = regions.get(id);
      if (!r) regions.set(id, (r = { top: [], under: [], entries: [] }));
      return r;
    };
    if (!o.underOnly) for (const bl of topBlocks) regionOf(bl.region).top.push(bl);

    let under = null;
    if (o.underlay) {
      under = scanRows(rings, ang + Math.PI / 2, o.underSpacing);
      if (under) {
        const inTop = (x, y) => {
          const u = x * top.ca + y * top.sa, v = -x * top.sa + y * top.ca;
          const row = top.rows[Math.round((v - top.v0) / top.spacing)];
          return row && row.find((s) => u >= s.a && u <= s.b);
        };
        for (const bl of buildBlocks(under)) {
          // Fläche über einen Punkt des Blocks bestimmen (Mitte der mittleren Reihe)
          const s = bl.rows[bl.rows.length >> 1];
          const v = under.v0 + s.k * under.spacing, u = (s.a + s.b) / 2;
          const hit = inTop(u * under.ca - v * under.sa, u * under.sa + v * under.ca);
          regionOf(hit ? hit.blk.region : `u${bl.id}`).under.push(bl);
        }
      }
    }
    const topOpt = { len: o.len, ext: o.pull, minRow: 0, stagger: 4 };
    const underOpt = { len: o.underLen, ext: -o.inset, minRow: 0.6, stagger: 0 };
    for (const r of regions.values()) {
      for (const bl of r.under) bl.entries = blockEntries(bl, under, underOpt.ext);
      for (const bl of r.top) bl.entries = blockEntries(bl, top, topOpt.ext);
      r.entries = (r.under.length ? r.under : r.top).flatMap((bl) => bl.entries);
    }
    const regionIdx = makeIndex([...regions.values()], 5);
    // Beginn an einer vorgegebenen Stelle (gespiegelte Füllung: an der Mittelachse), danach nächster Nachbar
    let start = o.startAt || null;
    // eine Gruppe von Blöcken in der Reihenfolge des jeweils nächsten Einstiegs sticken
    const runBlocks = (blocks, sc, so) => {
      const idx = makeIndex(blocks, 3);
      while (idx.left) {
        const p = start || pen.pos || { x: 0, y: 0 };
        start = null;
        const c = idx.nearest(p.x, p.y);
        idx.take(c.it);
        const pts = stitchBlock(c.it, sc, c.e, so);
        if (pts.length < 2) continue;
        pen.moveTo(pts[0], pts[1], router);
        for (let k = 2; k < pts.length; k += 2) pen.lineTo(pts[k], pts[k + 1], o.maxLen);
        if (router && sc === top) router.cover(c.it);
      }
    };
    while (regionIdx.left) {
      const p = start || pen.pos || { x: 0, y: 0 };
      const c = regionIdx.nearest(p.x, p.y);
      regionIdx.take(c.it);
      if (c.it.under.length) runBlocks(c.it.under, under, underOpt);
      if (c.it.top.length) runBlocks(c.it.top, top, topOpt);
    }
  }

  /** Douglas-Peucker für eine geschlossene Linie (flaches Array), tol in mm. */
  function simplifyRing(r, tol) {
    const n = r.length / 2;
    if (n < 4) return r;
    const keep = new Uint8Array(n);
    keep[0] = 1;
    // zweiter Ankerpunkt: der am weitesten vom ersten entfernte
    let far = 0, fd = -1;
    for (let k = 1; k < n; k++) {
      const d = (r[2 * k] - r[0]) ** 2 + (r[2 * k + 1] - r[1]) ** 2;
      if (d > fd) { fd = d; far = k; }
    }
    keep[far] = 1;
    const stack = [[0, far], [far, n]];
    const t2 = tol * tol;
    while (stack.length) {
      const [a, b] = stack.pop();
      if (b - a < 2) continue;
      const ax = r[2 * a], ay = r[2 * a + 1], bx = r[2 * (b % n)], by = r[2 * (b % n) + 1];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      let m = -1, md = t2;
      for (let k = a + 1; k < b; k++) {
        const px = r[2 * k] - ax, py = r[2 * k + 1] - ay;
        const d = l2 ? (px * dy - py * dx) ** 2 / l2 : px * px + py * py;
        if (d > md) { md = d; m = k; }
      }
      if (m >= 0) {
        keep[m] = 1;
        stack.push([a, m], [m, b]);
      }
    }
    const out = [];
    for (let k = 0; k < n; k++) if (keep[k]) out.push(r[2 * k], r[2 * k + 1]);
    return out;
  }

  /**
   * Steppstich entlang geschlossener Linien (Umrisslinie, Kontur schmaler Flächen, Kantenunterlage).
   * triple: Dreifachstich (jeder Stich vor, zurück, vor) – kräftigere Linie.
   * router: Wege zwischen den Linien innerhalb einer Fläche mitsticken.
   */
  function runLayer(pen, rings, o, router = null, triple = false) {
    const items = rings.map((r) => {
      const s = simplifyRing(r, 0.05);
      const n = s.length / 2;
      const step = Math.max(1, Math.floor(n / 24)); // Einstieg an bis zu ~24 Stellen der Linie
      const entries = [];
      for (let k = 0; k < n; k += step) entries.push({ x: s[2 * k], y: s[2 * k + 1], k });
      return { s, entries };
    });
    const idx = makeIndex(items, 5);
    while (idx.left) {
      const p = pen.pos || { x: 0, y: 0 };
      const c = idx.nearest(p.x, p.y);
      idx.take(c.it);
      const { s } = c.it, n = s.length / 2;
      if (n < 2) continue;
      pen.moveTo(s[2 * c.e.k], s[2 * c.e.k + 1], router);
      for (let j = 1; j <= n; j++) {
        const k = (c.e.k + j) % n;
        const tx = s[2 * k], ty = s[2 * k + 1];
        if (!triple) { pen.lineTo(tx, ty, o.runLen); continue; }
        const q = pen.pos, d = Math.hypot(tx - q.x, ty - q.y);
        const m = Math.max(1, Math.ceil(d / o.runLen - 1e-9));
        for (let t = 1; t <= m; t++) {
          const ax = q.x + ((tx - q.x) * (t - 1)) / m, ay = q.y + ((ty - q.y) * (t - 1)) / m;
          const bx = q.x + ((tx - q.x) * t) / m, by = q.y + ((ty - q.y) * t) / m;
          pen.lineTo(bx, by, 1e9);
          pen.lineTo(ax, ay, 1e9);
          pen.lineTo(bx, by, 1e9);
        }
      }
    }
  }

  /**
   * Offene Linien (Modus Zeichnung) im Steppstich bzw. Dreifachstich: Einstieg am näheren Ende jeder Linie,
   * die Stiche folgen der Linie mit höchstens o.tol Abweichung, sind nicht länger als o.runLen und nicht
   * kürzer als o.minLen (zu kurze Stiche reißen den Faden bzw. stechen an derselben Stelle ein).
   * o.join > 0 (Modus Zeichnung): Lücken bis zu dieser Weite werden überstickt, statt abzusetzen.
   */
  function lineLayer(pen, lines, o, triple = false) {
    const items = lines.map((r) => {
      const s = simplifyLine(r, o.tol);
      const n = s.length / 2;
      return { s, entries: n < 2 ? [] : [{ x: s[0], y: s[1], rev: false }, { x: s[2 * n - 2], y: s[2 * n - 1], rev: true }] };
    });
    const idx = makeIndex(items, 5);
    while (idx.left) {
      const p = pen.pos || { x: 0, y: 0 };
      const c = idx.nearest(p.x, p.y);
      idx.take(c.it);
      const n = c.it.s.length / 2;
      const at = (k) => (c.e.rev ? n - 1 - k : k);
      const px = (k) => c.it.s[2 * at(k)], py = (k) => c.it.s[2 * at(k) + 1];
      const gap = pen.pos ? Math.hypot(px(0) - pen.pos.x, py(0) - pen.pos.y) : Infinity;
      if (o.join > 0 && gap <= o.join && !pen.tied) pen.lineTo(px(0), py(0), o.runLen);
      else pen.moveTo(px(0), py(0), null);
      let lx = px(0), ly = py(0);
      for (let k = 1; k < n; k++) {
        const x = px(k), y = py(k);
        // zu kurze Stücke zusammenfassen (der letzte Punkt wird immer gestickt)
        if (k < n - 1 && Math.hypot(x - lx, y - ly) < o.minLen) continue;
        if (!triple) pen.lineTo(x, y, o.runLen);
        else {
          const m = Math.max(1, Math.ceil(Math.hypot(x - lx, y - ly) / o.runLen - 1e-9));
          for (let t = 1; t <= m; t++) {
            const ax = lx + ((x - lx) * (t - 1)) / m, ay = ly + ((y - ly) * (t - 1)) / m;
            const bx = lx + ((x - lx) * t) / m, by = ly + ((y - ly) * t) / m;
            pen.lineTo(bx, by, 1e9);
            pen.lineTo(ax, ay, 1e9);
            pen.lineTo(bx, by, 1e9);
          }
        }
        lx = x;
        ly = y;
      }
    }
  }

  /* ---------------- Abstandsfeld: Satinkante und Konturfüllung ---------------- */

  /**
   * Vorzeichenbehafteter Abstand zum Rand der Fläche (gerade-ungerade gefüllt) auf einem Raster:
   * innen positiv, außen negativ (mm). Daraus entstehen die versetzten Konturen der Konturfüllung,
   * die verkleinerte Fläche unter einer Satinkante und die Richtung „nach innen“ an jedem Randpunkt.
   * Raster höchstens ca. 2,5 Mio. Punkte (0,05–0,3 mm je Punkt), Abstände exakt (Felzenszwalb).
   * Ohne pad braucht niemand die Abstände weit außerhalb der Fläche: dort steht nur FAR (siehe computeField).
   */
  function distanceField(rings, union = null, pad = 0) {
    // union: mehrere Polygongruppen, jede für sich gerade-ungerade gefüllt, zusammen vereinigt
    const sets = union || [rings];
    const sig = fieldSig(sets, pad);
    const hit = fieldCache.find((e) => sameSig(e.sig, sig));
    if (hit) {
      fieldCache.splice(fieldCache.indexOf(hit), 1);
      fieldCache.push(hit); // zuletzt benutzt ans Ende
      return hit.fd;
    }
    const fd = computeField(sets, pad);
    if (fd) {
      fieldCache.push({ sig, fd });
      let bytes = 0;
      for (const e of fieldCache) bytes += e.fd.F.byteLength + e.sig.byteLength;
      while (fieldCache.length > 1 && bytes > FIELD_CACHE_BYTES) {
        const old = fieldCache.shift();
        bytes -= old.fd.F.byteLength + old.sig.byteLength;
      }
    }
    return fd;
  }

  /**
   * Zwischenspeicher der Abstandsfelder: Beim Verstellen eines Reglers im Dialog „Je Farbe einstellen…“
   * wird das ganze Muster neu geplant, die Flächen bleiben aber meist gleich – ohne Speicher kostet das
   * Feld (Satinkante, Konturfüllung, Satinsäulen) je Farbe und Planung den Großteil der Zeit. Schlüssel
   * sind die Koordinaten selbst (exakter Vergleich, keine Prüfsumme), das Feld wird nur gelesen.
   */
  const fieldCache = [];
  const FIELD_CACHE_BYTES = 96e6;

  /** Alle Koordinaten, Ringlängen und Gruppengrenzen als ein Float64Array (Schlüssel für fieldCache). */
  function fieldSig(sets, pad) {
    let n = 2;
    for (const rs of sets) { n++; for (const r of rs) n += r.length + 1; }
    const a = new Float64Array(n);
    let k = 0;
    a[k++] = pad;
    a[k++] = sets.length;
    for (const rs of sets) {
      a[k++] = rs.length;
      for (const r of rs) {
        a[k++] = r.length;
        for (let i = 0; i < r.length; i++) a[k++] = r[i];
      }
    }
    return a;
  }

  function sameSig(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function computeField(sets, pad) {
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const rs of sets) for (const r of rs) for (let k = 0; k < r.length; k += 2) {
      if (r[k] < bx0) bx0 = r[k];
      if (r[k] > bx1) bx1 = r[k];
      if (r[k + 1] < by0) by0 = r[k + 1];
      if (r[k + 1] > by1) by1 = r[k + 1];
    }
    if (!Number.isFinite(bx0)) return null;
    bx0 -= pad; by0 -= pad; bx1 += pad; by1 += pad;
    const res = Math.min(0.3, Math.max(0.05, Math.sqrt(((bx1 - bx0 + 1) * (by1 - by0 + 1)) / 2.5e6)));
    const M = 3; // Rand aus Außenpunkten: alle Konturen schließen sich
    const x0 = bx0 - M * res, y0 = by0 - M * res;
    const W = Math.ceil((bx1 - bx0) / res) + 2 * M + 1, H = Math.ceil((by1 - by0) / res) + 2 * M + 1;
    const inside = new Uint8Array(W * H);
    for (const rs of sets) rasterize(rs, inside, W, H, x0, y0, res);
    const first = signedDistance(inside, W, H, res, pad === 0), { max, runs } = first;
    let { F } = first;
    /**
     * Abstand an einer beliebigen Stelle (bilinear), außerhalb des Rasters deutlich negativ. Weit außerhalb
     * der Fläche stimmt ohne pad nur das Vorzeichen; exact: auch dort der genaue Wert (das Feld wird dann
     * einmal vollständig gerechnet – kommt nur bei Splittern vor, die das Raster nicht trifft).
     */
    const at = (x, y, exact = false) => {
      const gx = (x - x0) / res - 0.5, gy = (y - y0) / res - 0.5;
      if (gx < 0 || gy < 0 || gx >= W - 1 || gy >= H - 1) return -1;
      const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, q = j * W + i;
      if (exact && (F[q] === FAR || F[q + 1] === FAR || F[q + W] === FAR || F[q + W + 1] === FAR)) {
        fd.F = F = signedDistance(Uint8Array.from(F, (v) => (v > 0 ? 1 : 0)), W, H, res, false).F;
      }
      return (F[q] * (1 - fx) + F[q + 1] * fx) * (1 - fy) + (F[q + W] * (1 - fx) + F[q + W + 1] * fx) * fy;
    };
    const fd = { F, W, H, x0, y0, res, max, runs, at };
    return fd;
  }

  /**
   * Außerhalb der Fläche sind ohne pad nur die Abstände bis BAND Rasterpunkte genau, weiter weg steht FAR:
   * Satinbahnen und Höhenlinien (innen) lesen dort höchstens das Vorzeichen, und bei verteilten Teilflächen
   * liegt der größte Teil des Rasters außerhalb.
   */
  const BAND = 8, FAR = -(2 ** 30);

  /** Polygone (gerade-ungerade) auf das Raster der Punktmitten setzen (inside |= Fläche). */
  function rasterize(rings, inside, W, H, x0, y0, res) {
    const xs = Array.from({ length: H }, () => []);
    for (const r of rings) {
      const n = r.length / 2;
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const xa = r[2 * k], ya = r[2 * k + 1], xb = r[2 * j], yb = r[2 * j + 1];
        if (ya === yb) continue;
        const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
        const j0 = Math.max(0, Math.ceil((lo - y0) / res - 0.5)), j1 = Math.min(H - 1, Math.ceil((hi - y0) / res - 0.5) - 1);
        for (let row = j0; row <= j1; row++) {
          const y = y0 + (row + 0.5) * res;
          xs[row].push(xa + ((y - ya) * (xb - xa)) / (yb - ya));
        }
      }
    }
    for (let row = 0; row < H; row++) {
      const a = xs[row];
      if (a.length < 2) continue;
      sortNumbers(a);
      for (let t = 0; t + 1 < a.length; t += 2) {
        const i0 = Math.max(0, Math.ceil((a[t] - x0) / res - 0.5)), i1 = Math.min(W - 1, Math.ceil((a[t + 1] - x0) / res - 0.5) - 1);
        for (let i = i0; i <= i1; i++) inside[row * W + i] = 1;
      }
    }
  }

  /**
   * Vorzeichenbehafteter Abstand (mm) jedes Rasterpunkts zum nächsten Punkt der anderen Seite: innen
   * (√d − 0,5) · res, außen negativ. Exakt in ganzen Zahlen (Meijster/Felzenszwalb): je Spalte der Abstand
   * zum nächsten Wechsel innen/außen, dann je Zeile die untere Hülle der Parabeln. Der nächste Punkt der
   * anderen Seite liegt nie jenseits der Enden des eigenen Zeilenabschnitts (deren Nachbarn gehören schon
   * zur anderen Seite) – jeder Abschnitt wird deshalb für sich und jeder Punkt nur einmal gerechnet.
   * near: außen nur bis BAND Punkte genau, weiter weg FAR. runs: Zeilenabschnitte der Fläche [y, x0, x1, …]
   * in Rasterreihenfolge. Der Rand des Rasters muss außen sein (computeField, M).
   */
  function signedDistance(inside, W, H, res, near) {
    const N = W * H, F = new Float32Array(N);
    if (near) F.fill(FAR);
    const runs = [];
    for (let y = 0; y < H; y++) {
      const row = inside.subarray(y * W, y * W + W);
      for (let a = row.indexOf(1), b; a >= 0; a = row.indexOf(1, b)) {
        b = row.indexOf(0, a);
        runs.push(y, a, b);
      }
    }
    // Senkrechter Abstand zum nächsten Punkt der anderen Seite; 0 = keiner (near: keiner bis BAND)
    const g = new Int32Array(N);
    if (near) {
      // von beiden Seiten her über die Fläche, vom Rand aus bis zu BAND Punkte nach außen
      const spread = (q, dir) => {
        for (let t = 1, r = q + dir; t <= BAND && r >= 0 && r < N && !inside[r] && !(g[r] && g[r] <= t); t++, r += dir) g[r] = t;
      };
      for (let k = 0; k < runs.length; k += 3) {
        for (let q = runs[k] * W + runs[k + 1], e = runs[k] * W + runs[k + 2]; q < e; q++) {
          if (inside[q - W]) g[q] = g[q - W] + 1;
          else { g[q] = 1; spread(q, -W); }
        }
      }
      for (let k = runs.length - 3; k >= 0; k -= 3) {
        for (let q = runs[k] * W + runs[k + 1], e = runs[k] * W + runs[k + 2]; q < e; q++) {
          if (!inside[q + W]) { g[q] = 1; spread(q, W); } else if (g[q + W] + 1 < g[q]) g[q] = g[q + W] + 1;
        }
      }
    } else {
      for (let q = W; q < N; q++) g[q] = inside[q] !== inside[q - W] ? 1 : g[q - W] && g[q - W] + 1;
      for (let q = N - W - 1; q >= 0; q--) {
        const v = inside[q] !== inside[q + W] ? 1 : g[q + W] && g[q + W] + 1;
        if (v && (!g[q] || v < g[q])) g[q] = v;
      }
    }
    const from = new Int32Array(W + 2), apex = new Int32Array(W + 2), dist = new Float64Array(W + 2); // Hülle: Beginn, Scheitel, Abstand² im Scheitel
    let max = 0;
    /** Zeilenabschnitt a…b − 1: Hülle über seine Punkte und die beiden Nachbarn auf der anderen Seite (Abstand 0). */
    const segment = (row, a, b, side) => {
      let k = -1;
      if (a > 0) { k = 0; from[0] = a; apex[0] = a - 1; dist[0] = 0; }
      for (let u = a; u <= b; u++) {
        let d = 0;
        if (u < b) {
          const v = g[row + u];
          if (!v) continue;
          d = v * v;
        } else if (b === W) break;
        let start = a;
        while (k >= 0) {
          const t = from[k], p = apex[k];
          if ((t - p) * (t - p) + dist[k] > (t - u) * (t - u) + d) { k--; continue; }
          start = Math.floor((u * u - p * p + d - dist[k]) / (2 * (u - p))) + 1;
          break;
        }
        if (start < b) { k++; from[k] = start; apex[k] = u; dist[k] = d; }
      }
      if (k < 0) { // near: weit weg; sonst nur ganz ohne Fläche: nirgends ein Punkt der anderen Seite
        if (!near) F.fill(-(1e10 - 0.5) * res, row + a, row + b);
        return;
      }
      for (let hi = b; k >= 0; hi = from[k], k--) {
        const p = apex[k], d = dist[k];
        if (side) {
          for (let x = from[k]; x < hi; x++) {
            const v = (Math.sqrt((x - p) * (x - p) + d) - 0.5) * res;
            F[row + x] = v;
            if (v > max) max = v;
          }
        } else if (near) {
          for (let x = Math.max(from[k], p - BAND), e = Math.min(hi, p + BAND + 1); x < e; x++) {
            const v = (x - p) * (x - p) + d;
            if (v <= BAND * BAND) F[row + x] = -(Math.sqrt(v) - 0.5) * res;
          }
        } else for (let x = from[k]; x < hi; x++) F[row + x] = -(Math.sqrt((x - p) * (x - p) + d) - 0.5) * res;
      }
    };
    for (let y = 0, k = 0; y < H; y++) {
      let a = 0;
      for (; runs[k] === y; k += 3) {
        segment(y * W, a, runs[k + 1], 0);
        segment(y * W, runs[k + 1], runs[k + 2], 1);
        a = runs[k + 2];
      }
      segment(y * W, a, W, 0);
    }
    return { F, max: Math.fround(max), runs };
  }

  /**
   * Höhenlinien des Abstandsfelds (Marching Squares) für die Abstände start, start + step, …
   * (count Stufen, step > 0). Ergebnis je Stufe eine Liste geschlossener Polygone (mm).
   */
  function isoRings(fd, start, step, count) {
    const { F, W, H, x0, y0, res } = fd;
    const segs = Array.from({ length: count }, () => []);
    // Stufe je Rasterpunkt, zeilenweise: Zellen, deren vier Ecken in derselben Stufe liegen, schneidet keine Linie
    let up = new Int32Array(W).fill(-1), low = new Int32Array(W).fill(-1);
    // Linien innen (start ≥ 0): je Zeile nur der Bereich, in dem Fläche liegt, der Rest ist überall -1
    const lo = new Int32Array(H).fill(start < 0 ? 0 : W), hi = new Int32Array(H).fill(start < 0 ? W : 0);
    if (start >= 0) {
      for (let k = 0; k < fd.runs.length; k += 3) {
        const y = fd.runs[k];
        if (fd.runs[k + 1] < lo[y]) lo[y] = fd.runs[k + 1];
        if (fd.runs[k + 2] > hi[y]) hi[y] = fd.runs[k + 2];
      }
    }
    const steps = (j, out) => {
      for (let i = lo[j], q = j * W + i; i < hi[j]; i++, q++) {
        const v = Math.floor((F[q] - start) / step);
        out[i] = v < 0 ? -1 : v < count ? v : count - 1; // außerhalb der gesuchten Stufen
      }
    };
    steps(0, up);
    for (let j = 0; j + 1 < H; j++) {
      steps(j + 1, low);
      const to = Math.min(W - 1, Math.max(hi[j], hi[j + 1]));
      for (let i = Math.max(0, Math.min(lo[j], lo[j + 1]) - 1); i < to; i++) {
        const sa = up[i], sb = up[i + 1], sc = low[i + 1], sd = low[i];
        if (sa === sb && sa === sc && sa === sd) continue;
        const q = j * W + i;
        const a = F[q], b = F[q + 1], c = F[q + W + 1], d = F[q + W];
        const min = Math.min(a, b, c, d), max = Math.max(a, b, c, d);
        const k0 = Math.min(sa, sb, sc, sd) + 1, k1 = Math.max(sa, sb, sc, sd);
        const eT = 2 * q, eB = 2 * (q + W), eL = 2 * q + 1, eR = 2 * (q + 1) + 1;
        for (let k = k0; k <= k1; k++) {
          const L = start + k * step;
          if (!(min < L && L <= max)) continue;
          const T = (a >= L) !== (b >= L), R = (b >= L) !== (c >= L), B = (d >= L) !== (c >= L), Lf = (a >= L) !== (d >= L);
          const s = segs[k];
          if (T && R && B && Lf) {
            // Sattel: Mittelwert entscheidet, welche Ecken verbunden sind
            const mid = (a + b + c + d) / 4 >= L;
            if ((a >= L) === mid) s.push(eT, eR, eB, eL); // um b und d
            else s.push(eL, eT, eR, eB); // um a und c
          } else if (T) s.push(eT, R ? eR : B ? eB : eL); // sonst genau zwei Kanten
          else if (R) s.push(eR, B ? eB : eL);
          else s.push(eB, eL);
        }
      }
      const t = up;
      up = low;
      low = t.fill(-1, lo[j], hi[j] > lo[j] ? hi[j] : lo[j]);
    }
    return segs.map((s, k) => {
      const L = start + k * step;
      const ns = s.length / 2;
      if (!ns) return [];
      // Je Rasterkante die beiden Strecken, die sich dort treffen (Streuspeicher, höchstens halb voll)
      let size = 16;
      while (size < 2 * s.length) size *= 2;
      const key = new Int32Array(size).fill(-1), m1 = new Int32Array(size), m2 = new Int32Array(size).fill(-1), mask = size - 1;
      const slot = (e) => {
        let h = Math.imul(e, 0x9e3779b1) >>> 7 & mask;
        while (key[h] !== e && key[h] >= 0) h = (h + 1) & mask;
        return h;
      };
      const at = new Int32Array(2 * ns); // Platz im Speicher je Streckenende
      for (let t = 0; t < 2 * ns; t++) {
        const h = slot(s[t]);
        at[t] = h;
        if (key[h] < 0) { key[h] = s[t]; m1[h] = t >> 1; } else m2[h] = t >> 1;
      }
      const used = new Uint8Array(ns);
      const out = [];
      let pts;
      const point = (e) => {
        const q = e >> 1, i = q % W, j = (q / W) | 0;
        const q2 = e & 1 ? q + W : q + 1;
        const va = F[q], vb = F[q2];
        const t = vb === va ? 0.5 : Math.min(1, Math.max(0, (L - va) / (vb - va)));
        if (e & 1) pts.push(x0 + (i + 0.5) * res, y0 + (j + 0.5 + t) * res);
        else pts.push(x0 + (i + 0.5 + t) * res, y0 + (j + 0.5) * res);
      };
      for (let t0 = 0; t0 < ns; t0++) {
        if (used[t0]) continue;
        used[t0] = 1;
        const e0 = s[2 * t0];
        pts = [];
        point(e0);
        let prev = t0, end = 2 * t0 + 1, ok = true; // end: Streckenende, an dem es weitergeht
        while (s[end] !== e0) {
          point(s[end]);
          const h = at[end], nx = m1[h] === prev ? m2[h] : m1[h];
          if (nx < 0 || used[nx]) { ok = false; break; }
          used[nx] = 1;
          end = s[2 * nx] === s[end] ? 2 * nx + 1 : 2 * nx;
          prev = nx;
        }
        if (ok && pts.length >= 6) out.push(simplifyRing(pts, Math.min(0.03, res / 3)));
      }
      return out;
    });
  }

  /** Länge eines geschlossenen Polygons. */
  function ringLength(r) {
    let len = 0;
    const n = r.length / 2;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      len += Math.hypot(r[2 * j] - r[2 * k], r[2 * j + 1] - r[2 * k + 1]);
    }
    return len;
  }

  /**
   * Geschlossene Schleifen nacheinander sticken, jeweils am nächsten Einstieg.
   * items: [{ entries: [{x, y, …}], go(entry) }]; maxTravel: weitere Wege werden gesprungen statt gestickt.
   */
  function runLoops(pen, items, router, maxTravel = Infinity, first = null) {
    const idx = makeIndex(items, 3);
    while (idx.left) {
      const p = pen.pos || { x: 0, y: 0 };
      let c;
      if (first && first.entries.length) {
        // vorgegebene erste Schleife, Einstieg am nächsten Punkt
        let e = first.entries[0], bd = Infinity;
        for (const q of first.entries) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (d < bd) { bd = d; e = q; } }
        c = { it: first, e };
        first = null;
      } else c = idx.nearest(p.x, p.y);
      idx.take(c.it);
      const near = pen.pos && Math.hypot(c.e.x - p.x, c.e.y - p.y) <= maxTravel;
      pen.moveTo(c.e.x, c.e.y, near ? router : null);
      c.it.go(c.e);
    }
  }

  /** Steppstich-Schleife um ein Polygon mit Einstiegen alle ca. 1 mm (auch mitten auf einer Kante). */
  function loopItem(pen, r, len) {
    const n = r.length / 2;
    const L = ringLength(r);
    const every = Math.max(1, L / 300);
    const entries = [];
    let acc = 0, next = 0;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const xa = r[2 * k], ya = r[2 * k + 1], d = Math.hypot(r[2 * j] - xa, r[2 * j + 1] - ya);
      while (next < acc + d) {
        const t = d ? (next - acc) / d : 0;
        entries.push({ x: xa + (r[2 * j] - xa) * t, y: ya + (r[2 * j + 1] - ya) * t, k });
        next += every;
      }
      acc += d;
    }
    return {
      entries,
      go(e) {
        for (let m = 1; m <= n; m++) {
          const v = (e.k + m) % n;
          pen.lineTo(r[2 * v], r[2 * v + 1], len);
        }
        pen.lineTo(e.x, e.y, len);
      },
    };
  }

  const BORDER_OVERLAP = 0.3; // Fläche reicht so weit unter die Satinkante

  /**
   * Füllstich oder Konturfüllung einer Ebene, wahlweise mit Satinkante.
   * Teilflächen schmaler als o.thin werden wie beim Füllstich als Kontur (Steppstich) gestickt.
   */
  function areaLayer(pen, l, o) {
    const comps = (l.an && l.an.comps) || components(l.rings);
    const thin = [], main = [];
    for (const c of comps) for (const k of c.rings) (o.thin > 0 && c.width < o.thin ? thin : main).push(l.rings[k]);
    if (main.length) {
      const fd = distanceField(main);
      if (fd) {
        // Fläche unter der Kante: um die Kantenbreite verkleinert (überlappt die Kante etwas)
        const inset = o.border > 0 ? Math.max(0, o.border - BORDER_OVERLAP) : 0;
        let body = main;
        if (inset > 0) {
          body = isoRings(fd, inset, 1, 1)[0];
          // Splitter (schmaler als ein Faden) weglassen – die Kante deckt dort
          const keep = components(body).filter((c) => c.width >= 0.25 && c.area >= 0.3);
          body = keep.flatMap((c) => c.rings.map((k) => body[k]));
        }
        if (body.length) {
          if (o.type === 'contour') contourFill(pen, body, fd, inset, o);
          else if (o.type === 'mirror') mirrorFill(pen, body, { ...o, thin: 0 });
          else fillByWidth(pen, { rings: body }, { ...o, thin: 0 });
        }
        if (o.border > 0) satinBorder(pen, main, fd, o);
      }
    }
    if (thin.length) runLayer(pen, thin, { ...o, runLen: 2 });
  }

  /**
   * Polygone an der senkrechten Linie x = X abschneiden (Sutherland-Hodgman je Ring); left: linke Hälfte.
   * Gerade-ungerade bleibt erhalten, Kanten auf der Schnittlinie haben keine Fläche.
   */
  function clipHalf(rings, X, left) {
    const inside = (x) => (left ? x <= X : x >= X);
    const out = [];
    for (const r of rings) {
      const n = r.length / 2, pts = [];
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const ax = r[2 * k], ay = r[2 * k + 1], bx = r[2 * j], by = r[2 * j + 1];
        const ai = inside(ax), bi = inside(bx);
        if (ai) pts.push(ax, ay);
        if (ai !== bi) pts.push(X, ay + ((X - ax) * (by - ay)) / (bx - ax));
      }
      if (pts.length >= 6) out.push(Float64Array.from(pts));
    }
    return out;
  }

  /**
   * Gespiegelte Füllung (z. B. Wappen): links der Mittelachse des Motivs im Stichwinkel, rechts
   * spiegelbildlich (180° − Winkel). Jede Hälfte beginnt an der Mittelachse und geht nach außen.
   */
  function mirrorFill(pen, rings, o) {
    const X = o.axisX, Y = o.axisY;
    const halves = [[clipHalf(rings, X, true), o.angle], [clipHalf(rings, X, false), 180 - o.angle]];
    for (const [half, angle] of halves) {
      if (half.length) fillByWidth(pen, { rings: half }, { ...o, angle, startAt: { x: X, y: Y } });
    }
  }

  /**
   * Konturfüllung: Stichreihen parallel zum Rand (Höhenlinien des Abstandsfelds im Reihenabstand),
   * von außen nach innen oder (o.order 'out') aus der Mitte nach außen – dann endet die Füllung mit der
   * Reihe am Rand; darunter die Unterlage wie beim Füllstich.
   */
  function contourFill(pen, body, fd, inset, o) {
    if (o.underlay) fillByWidth(pen, { rings: body }, { ...o, thin: 0, underOnly: true });
    const start = inset + o.spacing / 2;
    const count = Math.max(0, Math.floor((fd.max - start) / o.spacing) + 1);
    if (!count) return;
    const levels = isoRings(fd, start, o.spacing, Math.min(count, 4000));
    const len = Math.min(o.len, 3);
    const items = [];
    levels.forEach((rs, k) => {
      for (const r of rs) {
        if (ringLength(r) < 0.6) continue;
        const it = loopItem(pen, r, len);
        it.level = k;
        it.r = r;
        items.push(it);
      }
    });
    const sc = scanRows(body, 0, Math.max(0.2, o.spacing));
    const router = sc ? makeRouter(sc, o) : null;
    let first = null;
    if (o.order !== 'out' && items.length) {
      // von außen: mit der äußersten Reihe beginnen (der nächsten zur Nadel), danach nach innen
      const p = pen.pos || { x: o.axisX, y: o.axisY };
      let bd = Infinity;
      for (const it of items) {
        if (it.level !== 0) continue;
        for (const e of it.entries) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; first = it; } }
      }
    } else if (items.length) {
      // innerste Reihe zuerst, bei mehreren die nächste zur Motivmitte
      const top = Math.max(...items.map((it) => it.level));
      let bd = Infinity;
      for (const it of items) {
        if (it.level !== top) continue;
        const d = Math.hypot(it.r[0] - o.axisX, it.r[1] - o.axisY);
        if (d < bd) { bd = d; first = it; }
      }
    }
    runLoops(pen, items, router, Math.max(1.2, 3 * o.spacing), first);
  }

  /**
   * Stichpunkte einer Satinbahn entlang eines Polygons: Abtastung alle h mm, Richtung der Stiche quer
   * zur (geglätteten) Kontur. rail(P, n) liefert für den Randpunkt P und die Normale n nach innen
   * [außen, innen, Mitte] als Abstände entlang n. Ergebnis { O, I, C } (je [x, y, …]) oder null.
   */
  function satinRails(r, fd, h, win, rail) {
    const n = r.length / 2;
    const cum = new Float64Array(n + 1);
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      cum[k + 1] = cum[k] + Math.hypot(r[2 * j] - r[2 * k], r[2 * j + 1] - r[2 * k + 1]);
    }
    const L = cum[n];
    if (L < 4 * h) return null;
    let N = Math.max(4, Math.round(L / h));
    if (N % 2) N++; // gerade: Zickzack schließt sich am Anfang wieder an
    let seg = 0;
    const pos = (s) => {
      s = ((s % L) + L) % L;
      // Segment suchen (meist nahe am letzten)
      if (s < cum[seg] || s > cum[seg + 1]) {
        let lo = 0, hi = n - 1;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= s) lo = m; else hi = m - 1; }
        seg = lo;
      }
      const k = seg, j = (k + 1) % n, d = cum[k + 1] - cum[k], t = d ? (s - cum[k]) / d : 0;
      return [r[2 * k] + (r[2 * j] - r[2 * k]) * t, r[2 * k + 1] + (r[2 * j + 1] - r[2 * k + 1]) * t];
    };
    const P = new Float64Array(2 * N), Nn = new Float64Array(2 * N);
    let vote = 0;
    for (let i = 0; i < N; i++) {
      const s = (i * L) / N;
      const [px, py] = pos(s);
      const [ax, ay] = pos(s - win), [bx, by] = pos(s + win);
      let tx = bx - ax, ty = by - ay;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      P[2 * i] = px; P[2 * i + 1] = py;
      Nn[2 * i] = -ty; Nn[2 * i + 1] = tx;
      const e = Math.max(0.15, fd.res);
      vote += Math.sign(fd.at(px - ty * e, py + tx * e, true) - fd.at(px + ty * e, py - tx * e, true));
    }
    const sgn = vote >= 0 ? 1 : -1;
    const raw = [];
    for (let i = 0; i < N; i++) {
      Nn[2 * i] *= sgn; Nn[2 * i + 1] *= sgn;
      raw.push(rail(P[2 * i], P[2 * i + 1], Nn[2 * i], Nn[2 * i + 1]));
    }
    // Breite entlang der Bahn glätten (gegen Zacken durch das Raster)
    const O = new Float64Array(2 * N), I = new Float64Array(2 * N), C = new Float64Array(2 * N);
    for (let i = 0; i < N; i++) {
      let so = 0, si = 0;
      for (let d = -2; d <= 2; d++) { const q = raw[(i + d + N) % N]; so += q[0]; si += q[1]; }
      so /= 5; si /= 5;
      const own = raw[i];
      const out = Math.max(own[0], so - 0.1), inn = Math.min(own[1], si + 0.1); // nie über die gemessene Breite hinaus
      const px = P[2 * i], py = P[2 * i + 1], nx = Nn[2 * i], ny = Nn[2 * i + 1];
      O[2 * i] = px + nx * out; O[2 * i + 1] = py + ny * out;
      I[2 * i] = px + nx * inn; I[2 * i + 1] = py + ny * inn;
      C[2 * i] = px + nx * (out + inn) / 2; C[2 * i + 1] = py + ny * (out + inn) / 2;
    }
    return { O, I, C, N };
  }

  /** Unterlagen einer Satinbahn je nach Einstellung und Breite (wie Ink/Stitch: schmal Mittellauf, breit Kantenlauf + Zickzack). */
  function satinUnderPasses(mode, w) {
    if (mode === 'none') return [];
    if (mode === 'center') return ['center'];
    if (mode === 'edge') return w < 1.2 ? ['center'] : ['edge'];
    if (mode === 'zigzag') return ['zigzag'];
    if (mode === 'edgezig') return w < 1.2 ? ['center'] : ['edge', 'zigzag'];
    return w < 1 ? [] : w < 3 ? ['center'] : w < 4.5 ? ['edge'] : ['edge', 'zigzag'];
  }

  const SATIN_SPLIT = 7; // längere Satinstiche werden geteilt (bleiben sonst hängen)

  /**
   * Satinbahn sticken. rails { O, I, C, N }: Punkte der beiden Seiten und der Mitte je Abtaststelle;
   * seq: Reihenfolge der Abtaststellen (geschlossene Bahn: zurück zum Anfang). Zuerst die Unterlagen
   * (Mittellauf, Kantenlauf, Zickzack), dann der Zickzack von Seite zu Seite. Bei engen Bögen wird auf der
   * gestauchten Seite jeder zweite Stich gekürzt, Stiche über SATIN_SPLIT mm werden versetzt geteilt.
   */
  function stitchSatin(pen, rails, seq, o) {
    const { O, I, C } = rails;
    const at = (i, t) => [O[2 * i] + (I[2 * i] - O[2 * i]) * t, O[2 * i + 1] + (I[2 * i + 1] - O[2 * i + 1]) * t];
    const width = (i) => Math.hypot(O[2 * i] - I[2 * i], O[2 * i + 1] - I[2 * i + 1]);
    const ws = seq.map(width).sort((a, b) => a - b);
    const w = ws[ws.length >> 1] || 0;
    let cur = seq;
    const walk = (list, t) => {
      const pts = [];
      for (const i of list) pts.push(...(t < 0 ? [C[2 * i], C[2 * i + 1]] : at(i, t)));
      const s = simplifyLine(pts, 0.05);
      for (let k = 0; k < s.length; k += 2) pen.lineTo(s[k], s[k + 1], 2);
    };
    for (const pass of satinUnderPasses(o.satinUnder, w)) {
      const rev = cur.slice().reverse();
      if (pass === 'center') { walk(cur, -1); cur = rev; } else if (pass === 'edge') {
        walk(cur, 0.2);
        walk(rev, 0.8);
      } else {
        // Zickzack-Unterlage: alle ca. 2 mm von Seite zu Seite (20 % eingerückt)
        const every = Math.max(2, Math.round(2 / Math.max(0.05, o.satinPitch / 2)));
        let side = 0;
        for (let m = 0; m < cur.length; m += every) {
          pen.lineTo(...at(cur[m], side ? 0.8 : 0.2), 2);
          side ^= 1;
        }
        pen.lineTo(...at(cur[cur.length - 1], side ? 0.8 : 0.2), 2);
        cur = rev;
      }
    }
    // Deckstich
    const n = cur.length;
    let cnt = 0;
    for (let m = 0; m < n; m++) {
      const i = cur[m], inner = i % 2 === 1;
      const R = inner ? I : O, Q = inner ? O : I;
      let x = R[2 * i], y = R[2 * i + 1];
      // gestauchte Seite: Abstand zum vorigen Punkt derselben Seite viel kleiner als auf der Gegenseite
      if (m >= 2) {
        const p = cur[m - 2], q1 = cur[m - 1];
        const same = Math.hypot(R[2 * i] - R[2 * p], R[2 * i + 1] - R[2 * p + 1]);
        const other = Math.hypot(Q[2 * q1] - Q[2 * p], Q[2 * q1 + 1] - Q[2 * p + 1]) + Math.hypot(Q[2 * i] - Q[2 * q1], Q[2 * i + 1] - Q[2 * q1 + 1]);
        if (same < 0.6 * other && width(i) > 1 && (cnt++ % 2 === 1)) {
          x = Q[2 * i] + (x - Q[2 * i]) * 0.6;
          y = Q[2 * i + 1] + (y - Q[2 * i + 1]) * 0.6;
        }
      }
      const s = pen.pos;
      const d = s ? Math.hypot(x - s.x, y - s.y) : 0;
      if (s && d > SATIN_SPLIT) {
        const k = Math.ceil(d / SATIN_SPLIT);
        for (let j = 1; j < k; j++) {
          const t = (j - (m % 2 ? 0.5 : 0)) / k;
          pen.lineTo(s.x + (x - s.x) * t, s.y + (y - s.y) * t, 1e9);
        }
      }
      pen.lineTo(x, y, 1e9);
    }
  }

  /** Geschlossene Satinbahn (Kante, Satinlinie) als Schleife mit Einstiegen etwa jeden Millimeter. */
  function satinItem(pen, rails, o) {
    const { C, N } = rails;
    const step = Math.max(2, 2 * Math.round(1 / o.satinPitch)); // gerade Indizes: Beginn außen
    const entries = [];
    for (let i = 0; i < N; i += step) entries.push({ x: C[2 * i], y: C[2 * i + 1], i });
    return {
      entries,
      go(e) {
        const seq = [];
        for (let m = 0; m <= N; m++) seq.push((e.i + m) % N);
        stitchSatin(pen, rails, seq, o);
        pen.lineTo(C[2 * e.i], C[2 * e.i + 1], 1e9); // zurück zur Mitte: Ende liegt unter den Stichen
      },
    };
  }

  /** Bis wohin reicht die Kante nach innen? Bis zur Breite oder bis zur Mitte einer schmalen Stelle. */
  function ridgeDepth(fd, px, py, nx, ny, maxD) {
    const st = Math.min(0.1, fd.res);
    let prev = fd.at(px, py);
    for (let t = st; t <= maxD + 1e-9; t += st) {
      const v = fd.at(px + nx * t, py + ny * t);
      if (v < 0 || v - prev < 0.2 * st) return Math.max(0.15, t - st); // Mitte erreicht (Abstand wächst nicht mehr)
      prev = v;
    }
    return maxD;
  }

  /** Satinkante entlang aller Ränder (außen und Löcher) einer Fläche, Stiche quer zur Kontur. */
  function satinBorder(pen, rings, fd, o) {
    const w = o.border;
    const h = o.satinPitch / 2;
    const win = Math.min(1.5, Math.max(0.25, w / 2));
    const ext = o.pull / 2; // Zugausgleich: außen etwas über den Rand
    const items = [];
    for (const r of rings) {
      const rails = satinRails(r, fd, h, win, (px, py, nx, ny) => [-ext, ridgeDepth(fd, px, py, nx, ny, w)]);
      if (rails) items.push(satinItem(pen, rails, o));
    }
    runLoops(pen, items, null);
  }

  /**
   * Satinstich für schmale Ringe (Umrisslinie, Motivkontur): eine Bahn der Breite o.satinW mittig
   * über dem Ring, entlang seiner Außenkontur. Breitere Flächen bekommen nur eine Kante dieser Breite.
   */
  function satinLineLayer(pen, rings, o) {
    const fd = distanceField(rings);
    if (!fd) return;
    const comps = components(rings);
    const w = o.satinW;
    const h = o.satinPitch / 2;
    const win = Math.min(1.5, Math.max(0.25, w / 2));
    const items = [];
    for (const c of comps) {
      const r = rings[c.outer];
      const rails = satinRails(r, fd, h, win, (px, py, nx, ny) => {
        // Breite des Rings an dieser Stelle: bis zum Austritt auf der anderen Seite
        const st = Math.min(0.1, fd.res);
        let t = st;
        while (t < 2 * w + 4 && fd.at(px + nx * t, py + ny * t) > 0) t += st;
        const mid = t < 2 * w + 4 ? t / 2 : w / 2;
        return [mid - w / 2 - o.pull / 2, mid + w / 2 + o.pull / 2];
      });
      if (rails) items.push(satinItem(pen, rails, o));
    }
    runLoops(pen, items, null);
  }

  /* ---------------- Satinsäule für schmale Formen ---------------- */

  /** Skelett der Maske (Zhang-Suen-Verdünnung): 1 Punkt breite Mittellinien. */
  function thin(mask, W, H, runs) {
    // Ob ein Punkt entfällt, hängt nur von seinen acht Nachbarn ab: nach dem ersten Durchgang wird ein Punkt
    // erst wieder geprüft, wenn ein Nachbar entfernt wurde (statt in jedem Durchgang die ganze Fläche)
    const around = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
    const queue = [[], []], queued = new Uint8Array(W * H); // je Teilschritt; queued: Bit 1 bzw. 2 = steht schon an
    for (let k = 0; k < runs.length; k += 3) {
      for (let q = runs[k] * W + runs[k + 1], e = runs[k] * W + runs[k + 2]; q < e; q++) {
        if (mask[q - 1] && mask[q + 1] && mask[q - W - 1] && mask[q - W] && mask[q - W + 1] && mask[q + W - 1] && mask[q + W] && mask[q + W + 1]) continue;
        queue[0].push(q);
        queue[1].push(q);
        queued[q] = 3;
      }
    }
    while (queue[0].length || queue[1].length) {
      for (let sub = 0; sub < 2; sub++) {
        const todo = queue[sub], bit = sub + 1, del = [];
        queue[sub] = [];
        for (const q of todo) {
          queued[q] &= ~bit;
          if (!mask[q]) continue;
          const n = mask[q - W] | mask[q - W + 1] << 1 | mask[q + 1] << 2 | mask[q + W + 1] << 3
            | mask[q + W] << 4 | mask[q + W - 1] << 5 | mask[q - 1] << 6 | mask[q - W - 1] << 7;
          if (THIN_DROP[n] & bit) del.push(q);
        }
        for (const q of del) mask[q] = 0;
        for (const q of del) {
          for (let k = 0; k < 8; k++) {
            const r = q + around[k];
            if (!mask[r]) continue;
            if (!(queued[r] & 1)) queue[0].push(r);
            if (!(queued[r] & 2)) queue[1].push(r);
            queued[r] = 3;
          }
        }
      }
    }
    const list = []; // in Rasterreihenfolge
    for (let k = 0; k < runs.length; k += 3) {
      for (let q = runs[k] * W + runs[k + 1], e = runs[k] * W + runs[k + 2]; q < e; q++) if (mask[q]) list.push(q);
    }
    return list;
  }

  /** Verdünnung je Nachbarschaft (Bit 0…7 = p2…p9, im Uhrzeigersinn ab oben): Bit 1/2 = entfällt im 1./2. Teilschritt. */
  const THIN_DROP = Uint8Array.from({ length: 256 }, (_, n) => {
    const p = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (n >> k) & 1);
    const [p2, , p4, , p6, , p8] = p;
    const b = p.reduce((s, v) => s + v, 0);
    const a = p.filter((v, k) => !v && p[(k + 1) % 8]).length; // Wechsel außen → innen
    if (b < 2 || b > 6 || a !== 1) return 0;
    return (p2 * p4 * p6 || p4 * p6 * p8 ? 0 : 1) | (p2 * p4 * p8 || p2 * p6 * p8 ? 0 : 2);
  });

  /**
   * Mittellinien eines Skeletts als Linienzüge (Rasterindizes): Verzweigungen trennen die Züge, kurze
   * Seitenäste (kürzer als die Breite an der Verzweigung) werden entfernt, an Stellen mit nur zwei
   * Zügen werden diese verbunden. Ergebnis [{ pix: [q, …], closed, freeA, freeB }].
   */
  function skeletonPaths(sk, list, fd) {
    const { W, F, res } = fd;
    const NB = [-W, 1, W, -1, -W + 1, W + 1, W - 1, -W - 1]; // erst 4er-, dann Diagonalnachbarn
    const nbs = (q) => NB.map((d) => q + d).filter((r) => sk[r]);
    const ring = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
    const kind = new Uint8Array(sk.length); // 1 normal, 2 Ende, 3 Verzweigung
    for (const q of list) {
      let b = 0, a = 0;
      for (let k = 0; k < 8; k++) {
        const v = sk[q + ring[k]], u = sk[q + ring[(k + 1) % 8]];
        b += v;
        if (!v && u) a++;
      }
      kind[q] = b <= 1 ? 2 : a >= 3 ? 3 : 1;
    }
    // Verzweigungen, die sich berühren, bilden einen Knoten
    const node = new Map();
    let nid = 0;
    for (const q of list) {
      if (kind[q] < 2 || node.has(q)) continue;
      const id = nid++, st = [q];
      node.set(q, id);
      while (st.length) {
        const c = st.pop();
        if (kind[c] !== 3) continue;
        for (const r of nbs(c)) if (kind[r] === 3 && !node.has(r)) { node.set(r, id); st.push(r); }
      }
    }
    const seen = new Uint8Array(sk.length);
    let edges = [];
    const trace = (p, q) => {
      const pix = [p, q];
      let prev = p, cur = q;
      seen[cur] = 1;
      while (kind[cur] === 1) {
        let next = -1;
        for (const r of nbs(cur)) {
          if (r === prev || (kind[r] === 1 && seen[r]) || r === p) continue;
          if (node.has(r) && node.get(r) === node.get(p) && pix.length < 3) continue;
          next = r;
          break;
        }
        if (next < 0) break;
        prev = cur;
        cur = next;
        if (kind[cur] === 1) seen[cur] = 1;
        pix.push(cur);
      }
      return { a: node.get(p), b: node.has(cur) ? node.get(cur) : -1, pix };
    };
    for (const q of list) {
      if (!node.has(q)) continue;
      for (const r of nbs(q)) {
        if (kind[r] === 1 && !seen[r]) edges.push(trace(q, r));
        else if (kind[r] >= 2 && node.get(r) !== node.get(q) && node.get(r) > node.get(q)) edges.push({ a: node.get(q), b: node.get(r), pix: [q, r] });
      }
    }
    // Ringe ohne Verzweigung (z. B. „O“)
    const closed = [];
    for (const q of list) {
      if (kind[q] !== 1 || seen[q]) continue;
      const pix = [q];
      seen[q] = 1;
      let cur = q;
      for (;;) {
        const next = nbs(cur).find((r) => kind[r] === 1 && !seen[r]);
        if (next === undefined) break;
        seen[next] = 1;
        pix.push(next);
        cur = next;
      }
      if (pix.length > 4) closed.push({ pix, closed: true });
    }
    const lenMm = (e) => e.pix.length * res;
    // Seitenäste kürzen und Züge an Knoten mit zwei Enden verbinden
    for (let round = 0; round < 6; round++) {
      const deg = new Map();
      for (const e of edges) for (const v of [e.a, e.b]) if (v >= 0) deg.set(v, (deg.get(v) || 0) + 1);
      const free = (v) => v < 0 || deg.get(v) === 1;
      let changed = false;
      edges = edges.filter((e) => {
        const fa = free(e.a), fb = free(e.b);
        if (fa === fb) return true; // freier Zug oder zwischen zwei Verzweigungen
        const j = fa ? e.pix[e.pix.length - 1] : e.pix[0];
        if (lenMm(e) < F[j] * 1.1 + 0.3) { changed = true; return false; }
        return true;
      });
      // verbinden
      const deg2 = new Map();
      for (const e of edges) for (const v of [e.a, e.b]) if (v >= 0) deg2.set(v, (deg2.get(v) || 0) + 1);
      for (const [v, d] of deg2) {
        if (d !== 2) continue;
        const two = edges.filter((e) => e.a === v || e.b === v);
        if (two.length !== 2 || two[0] === two[1]) continue;
        let [e1, e2] = two;
        if (e1.b !== v) e1 = { a: e1.b, b: e1.a, pix: e1.pix.slice().reverse() };
        if (e2.a !== v) e2 = { a: e2.b, b: e2.a, pix: e2.pix.slice().reverse() };
        const merged = { a: e1.a, b: e2.b, pix: e1.pix.concat(e2.pix.slice(1)) };
        edges = edges.filter((e) => e !== two[0] && e !== two[1]);
        if (merged.a === merged.b && merged.a === v) { closed.push({ pix: merged.pix, closed: true }); continue; }
        edges.push(merged);
        changed = true;
      }
      if (!changed) break;
    }
    const deg = new Map();
    for (const e of edges) for (const v of [e.a, e.b]) if (v >= 0) deg.set(v, (deg.get(v) || 0) + 1);
    return edges
      .map((e) => ({ pix: e.pix, closed: false, freeA: e.a < 0 || deg.get(e.a) === 1, freeB: e.b < 0 || deg.get(e.b) === 1 }))
      .concat(closed);
  }

  /**
   * Satinsäule aus einer Mittellinie (mm, geglättet): Abtastung alle h mm, an freien Enden bis kurz vor den
   * Rand verlängert; die Stiche gehen quer zur Mittellinie von Rand zu Rand (gemessen im Abstandsfeld).
   */
  function columnRails(pts, closed, freeA, freeB, fd, o) {
    const h = o.satinPitch / 2;
    // freie Enden verlängern: die Verdünnung endet um etwa die halbe Breite vor der Spitze
    const extend = (x, y, dx, dy) => {
      const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, out = [];
      const lim = fd.at(x, y) + 0.3;
      for (let t = h; t <= lim; t += h) {
        const px = x + ux * t, py = y + uy * t;
        if (fd.at(px, py) < 0.12) break;
        out.push(px, py);
      }
      return out;
    };
    let p = pts;
    const n0 = p.length / 2;
    if (!closed && n0 >= 2) {
      const k = Math.min(n0 - 1, Math.max(1, Math.round(0.6 / fd.res)));
      if (freeA) {
        const e = extend(p[0], p[1], p[0] - p[2 * k], p[1] - p[2 * k + 1]);
        const rev = [];
        for (let i = e.length - 2; i >= 0; i -= 2) rev.push(e[i], e[i + 1]);
        p = rev.concat(p);
      }
      if (freeB) {
        const n = p.length / 2;
        p = p.concat(extend(p[2 * n - 2], p[2 * n - 1], p[2 * n - 2] - p[2 * (n - 1 - k)], p[2 * n - 1] - p[2 * (n - 1 - k) + 1]));
      }
    }
    // gleichmäßig abtasten
    const n = p.length / 2;
    const cum = [0];
    for (let i = 1; i < n + (closed ? 1 : 0); i++) {
      const a = (i - 1) % n, b = i % n;
      cum.push(cum[i - 1] + Math.hypot(p[2 * b] - p[2 * a], p[2 * b + 1] - p[2 * a + 1]));
    }
    const L = cum[cum.length - 1];
    if (L < 2 * h) return null;
    let N = Math.max(2, Math.round(L / h) + (closed ? 0 : 1));
    if (closed && N % 2) N++;
    const pos = (s) => {
      let lo = 0, hi = cum.length - 1;
      while (lo < hi - 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
      const d = cum[hi] - cum[lo], t = d ? (s - cum[lo]) / d : 0, a = lo % n, b = hi % n;
      return [p[2 * a] + (p[2 * b] - p[2 * a]) * t, p[2 * a + 1] + (p[2 * b + 1] - p[2 * a + 1]) * t];
    };
    const step = closed ? L / N : L / (N - 1);
    const C = new Float64Array(2 * N), O = new Float64Array(2 * N), I = new Float64Array(2 * N);
    const tp = new Float64Array(N), tm = new Float64Array(N), nx = new Float64Array(N), ny = new Float64Array(N);
    const win = Math.max(0.3, 2 * h);
    for (let i = 0; i < N; i++) {
      const s = i * step;
      const [cx, cy] = pos(s);
      const wrap = (v) => (closed ? ((v % L) + L) % L : Math.min(L, Math.max(0, v)));
      const [ax, ay] = pos(wrap(s - win)), [bx, by] = pos(wrap(s + win));
      const tl = Math.hypot(bx - ax, by - ay) || 1;
      C[2 * i] = cx; C[2 * i + 1] = cy;
      nx[i] = -(by - ay) / tl; ny[i] = (bx - ax) / tl;
      const lim = Math.max(0.3, 2 * fd.at(cx, cy) + 0.3); // Außenseite von Knicken liegt weiter weg als die halbe Breite
      const cross = (sx, sy) => {
        const st = Math.min(0.05, fd.res / 2);
        let prev = fd.at(cx, cy);
        // Mittelpunkt (nach dem Glätten) schon außerhalb, z. B. an Treppenstufen: keine Breite auf dieser
        // Seite – sonst teilte die Formel unten durch fast null (Stiche kilometerweit daneben)
        if (prev <= 0) return 0;
        for (let t = st; t <= lim; t += st) {
          const v = fd.at(cx + sx * t, cy + sy * t);
          if (v <= 0) return Math.min(lim, t - st + (st * prev) / Math.max(1e-9, prev - v));
          prev = v;
        }
        return lim;
      };
      tp[i] = cross(nx[i], ny[i]);
      tm[i] = cross(-nx[i], -ny[i]);
    }
    const ext = o.pull / 2;
    for (let i = 0; i < N; i++) {
      // Breite über 5 Stellen glätten (gegen Rasterzacken), aber nie über die gemessene hinaus
      let sp = 0, sm = 0, c = 0;
      for (let d = -2; d <= 2; d++) {
        const j = closed ? (i + d + N) % N : i + d;
        if (j < 0 || j >= N) continue;
        sp += tp[j]; sm += tm[j]; c++;
      }
      const a = Math.min(tp[i] + 0.1, sp / c) + ext, b = Math.min(tm[i] + 0.1, sm / c) + ext;
      O[2 * i] = C[2 * i] + nx[i] * a; O[2 * i + 1] = C[2 * i + 1] + ny[i] * a;
      I[2 * i] = C[2 * i] - nx[i] * b; I[2 * i + 1] = C[2 * i + 1] - ny[i] * b;
    }
    return { O, I, C, N, closed };
  }

  /** Stickstück einer Satinsäule: Einstieg an einem der Enden (geschlossen: etwa jeden Millimeter). */
  function columnItem(pen, rails, o) {
    if (rails.closed) return satinItem(pen, rails, o);
    const { C, N } = rails;
    const fwd = Array.from({ length: N }, (_, i) => i);
    return {
      entries: [{ x: C[0], y: C[1], rev: false }, { x: C[2 * N - 2], y: C[2 * N - 1], rev: true }],
      go(e) { stitchSatin(pen, rails, e.rev ? fwd.slice().reverse() : fwd, o); },
    };
  }

  /**
   * Teilflächen, die sich als Satinsäule sticken lassen: höchstens o.satinMax breit (doppelter größter
   * Randabstand), mindestens 0,5 mm, länglich (halber Umfang ≥ 2,5 × Breite).
   * Ergebnis { satin: [Teilflächen], rest: [Polygone] }.
   */
  function splitSatin(rings, comps, o) {
    const cand = [], rest = [];
    for (const c of comps) {
      const rs = c.rings.map((k) => rings[k]);
      if (o.satinMax > 0 && c.width >= o.thin && c.width <= o.satinMax && c.per / 2 >= 2.5 * Math.max(0.5, c.width)) cand.push({ c, rs });
      else rest.push(...rs);
    }
    if (!cand.length) return { satin: [], rest };
    const fd = distanceField(cand.flatMap((x) => x.rs));
    if (!fd) return { satin: [], rest: rest.concat(cand.flatMap((x) => x.rs)) };
    // zusammenhängende Gebiete des Rasters mit ihrer Breite: 90 % der Mittellinie (Kammpunkte des
    // Abstandsfelds) sind höchstens so breit – Verdickungen an Kreuzungen zählen nicht. Satin nur bei
    // gleichmäßiger Breite (90-%-Wert höchstens doppelt so groß wie der 25-%-Wert)
    const { W, H, F } = fd;
    const { runs } = fd, ids = regions(runs);
    const lab = new Int32Array(W * H), maxF = [], even = [], ridges = []; // lab: Gebiet + 1, 0 = außen
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k], ridge = ridges[id] || (ridges[id] = []);
      for (let c = runs[3 * k] * W + runs[3 * k + 1], e = runs[3 * k] * W + runs[3 * k + 2]; c < e; c++) {
        lab[c] = id + 1;
        const v = F[c];
        if (v >= F[c - 1] && v >= F[c + 1] && v >= F[c - W] && v >= F[c + W] && v >= F[c - W - 1] && v >= F[c - W + 1] && v >= F[c + W - 1] && v >= F[c + W + 1]) ridge.push(v);
      }
    }
    for (const list of ridges) {
      const ridge = Float64Array.from(list).sort();
      maxF.push(ridge.length ? ridge[Math.floor(ridge.length * 0.9)] : 0);
      // gleichmäßig breit? Schrift und Linien ja, Haare, Körper, Flecken nicht
      even.push(ridge.length ? ridge[Math.floor(ridge.length * 0.9)] <= 2 * ridge[Math.floor(ridge.length * 0.25)] : false);
    }
    // Gebiet je Teilfläche: Rasterpunkt innen nahe einer Ecke der Außenkontur
    const labelOf = (r) => {
      for (let k = 0; k < r.length; k += 2) {
        const i = Math.floor((r[k] - fd.x0) / fd.res), j = Math.floor((r[k + 1] - fd.y0) / fd.res);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const q = (j + dj) * W + i + di;
          if (q >= 0 && q < W * H && lab[q] > 0) return lab[q] - 1;
        }
      }
      return -1;
    };
    const satin = [], keep = new Set();
    for (const x of cand) {
      const id = labelOf(rings[x.c.outer]);
      const w = id >= 0 ? 2 * maxF[id] : Infinity;
      if (w <= o.satinMax && w >= 0.5 && x.c.per / 2 >= 2.5 * w && even[id]) { x.id = id; satin.push(x); keep.add(id); } else rest.push(...x.rs);
    }
    return { satin, rest, fd, lab, ids, keep };
  }

  /**
   * Zusammenhängende Gebiete (4er-Nachbarschaft) aus Zeilenabschnitten [y, x0, x1, …] in Rasterreihenfolge:
   * Nummer (ab 0) je Abschnitt.
   */
  function regions(runs) {
    const n = runs.length / 3, parent = new Int32Array(n), ids = new Int32Array(n);
    const find = (k) => { while (parent[k] !== k) k = parent[k] = parent[parent[k]]; return k; };
    for (let k = 0, p = 0; k < n; k++) { // p: erster Abschnitt der Zeile darüber, der noch berühren kann
      parent[k] = k;
      const y = runs[3 * k], a = runs[3 * k + 1], b = runs[3 * k + 2];
      while (runs[3 * p] < y - 1 || (runs[3 * p] === y - 1 && runs[3 * p + 2] <= a)) p++;
      for (let m = p; runs[3 * m] === y - 1 && runs[3 * m + 1] < b; m++) {
        const r = find(k), t = find(m);
        if (r < t) parent[t] = r; else parent[r] = t;
      }
    }
    let count = 0;
    for (let k = 0; k < n; k++) ids[k] = parent[k] === k ? count++ : ids[find(k)];
    return ids;
  }

  /**
   * Satinsäulen sticken: Skelett der gewählten Gebiete, Mittellinien geglättet, je Zug eine Säule.
   * Gebiete, aus denen keine Säule entsteht (z. B. ein Punkt), kommen als Polygone zurück.
   */
  function satinColumns(pen, sp, o) {
    if (!sp.satin.length) return [];
    const { fd, lab, ids, keep } = sp;
    const { W, H, F, x0, y0, res } = fd;
    const runs = []; // Zeilenabschnitte der gewählten Gebiete
    for (let k = 0; k < ids.length; k++) if (keep.has(ids[k])) runs.push(fd.runs[3 * k], fd.runs[3 * k + 1], fd.runs[3 * k + 2]);
    const mask = new Uint8Array(W * H), mask0 = new Uint8Array(W * H); // mask0 für die Deckung (thin verändert mask)
    for (let k = 0; k < runs.length; k += 3) {
      const row = runs[k] * W;
      mask.fill(1, row + runs[k + 1], row + runs[k + 2]);
      mask0.fill(1, row + runs[k + 1], row + runs[k + 2]);
    }
    const list = thin(mask, W, H, runs);
    const paths = skeletonPaths(mask, list, fd);
    const items = [], done = new Set();
    for (const pth of paths) {
      if (pth.pix.length < 2) continue;
      let pix = pth.pix;
      if (!pth.closed) {
        // an Verzweigungen kurz vor der Mitte aufhören: sonst fächern die Stiche dort sternförmig auf –
        // die Kreuzung deckt die Reste-Füllung
        const trim = (list) => {
          const e = list[0], ex = e % W, ey = (e / W) | 0, lim = (0.8 * F[e]) / res;
          let k = 0;
          while (k < list.length - 2 && Math.hypot((list[k] % W) - ex, ((list[k] / W) | 0) - ey) < lim) k++;
          return list.slice(k);
        };
        if (!pth.freeA) pix = trim(pix);
        if (!pth.freeB) pix = trim(pix.slice().reverse()).reverse();
        if (pix.length < 2) continue;
      }
      const pts = [];
      for (const q of pix) pts.push(x0 + ((q % W) + 0.5) * res, y0 + (((q / W) | 0) + 0.5) * res);
      // glätten (gleitender Mittelwert über ±3 Punkte, Enden fest)
      const n = pts.length / 2, sm = new Float64Array(2 * n);
      for (let i = 0; i < n; i++) {
        let sx = 0, sy = 0, c = 0;
        for (let d = -3; d <= 3; d++) {
          let j = i + d;
          if (pth.closed) j = (j + n) % n;
          else if (j < 0 || j >= n) continue;
          sx += pts[2 * j]; sy += pts[2 * j + 1]; c++;
        }
        sm[2 * i] = !pth.closed && (i === 0 || i === n - 1) ? pts[2 * i] : sx / c;
        sm[2 * i + 1] = !pth.closed && (i === 0 || i === n - 1) ? pts[2 * i + 1] : sy / c;
      }
      const rails = columnRails(Array.from(sm), pth.closed, pth.freeA, pth.freeB, fd, o);
      if (!rails) continue;
      // sehr kurze Stücke (kürzer als ihre Breite) würden gefächert wie ein Stern – die Reste-Füllung deckt sie
      const ws = [];
      for (let i = 0; i < rails.N; i++) ws.push(Math.hypot(rails.O[2 * i] - rails.I[2 * i], rails.O[2 * i + 1] - rails.I[2 * i + 1]));
      ws.sort((a, b) => a - b);
      if (!rails.closed && rails.N * (o.satinPitch / 2) < 1.2 * ws[ws.length >> 1]) continue;
      items.push(columnItem(pen, rails, o));
      done.add(lab[pix[0]] - 1);
      cover(rails, mask0, fd, 1.5 * o.satinPitch);
    }
    // Reste, die keine Säule erreicht (Ecken an Verzweigungen, runde Knicke): darunter als Füllstich –
    // nur in Gebieten mit Säule (Gebiete ganz ohne Säule füllt der Aufrufer wie eingestellt)
    for (let k = 0; k < ids.length; k++) {
      if (!done.has(ids[k])) mask0.fill(0, fd.runs[3 * k] * W + fd.runs[3 * k + 1], fd.runs[3 * k] * W + fd.runs[3 * k + 2]);
    }
    const rest = leftover(mask0, fd, runs);
    if (rest.length) fillByWidth(pen, { rings: rest }, { ...o, underlay: false, edgeRun: false, thin: 0 });
    runLoops(pen, items, null);
    return sp.satin.filter((x) => !done.has(x.id)).flatMap((x) => x.rs);
  }

  /** Von einer Satinbahn gedeckte Rasterpunkte in mask (Wert 1) auf 2 setzen (nur dicht genug gestickte Stellen). */
  function cover(rails, mask, fd, maxGap) {
    const { O, I, N, closed } = rails;
    const { W, H, x0, y0, res } = fd;
    const quad = new Float64Array(8), cut = new Float64Array(4); // Viereck zwischen zwei Stichen, Schnittpunkte je Zeile
    for (let i = 0; i < N - (closed ? 0 : 1); i++) {
      const j = (i + 1) % N;
      // gefächerte Stellen (Knicke): Stiche liegen am Rand zu weit auseinander und decken dort nicht
      if (Math.hypot(O[2 * j] - O[2 * i], O[2 * j + 1] - O[2 * i + 1]) > maxGap || Math.hypot(I[2 * j] - I[2 * i], I[2 * j + 1] - I[2 * i + 1]) > maxGap) continue;
      quad[0] = O[2 * i]; quad[1] = O[2 * i + 1]; quad[2] = O[2 * j]; quad[3] = O[2 * j + 1];
      quad[4] = I[2 * j]; quad[5] = I[2 * j + 1]; quad[6] = I[2 * i]; quad[7] = I[2 * i + 1];
      let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity;
      for (let k = 0; k < 8; k += 2) { ax = Math.min(ax, quad[k]); bx = Math.max(bx, quad[k]); ay = Math.min(ay, quad[k + 1]); by = Math.max(by, quad[k + 1]); }
      const i0 = Math.max(0, Math.floor((ax - x0) / res - 0.5)), i1 = Math.min(W - 1, Math.ceil((bx - x0) / res - 0.5));
      const j0 = Math.max(0, Math.floor((ay - y0) / res - 0.5)), j1 = Math.min(H - 1, Math.ceil((by - y0) / res - 0.5));
      for (let r = j0; r <= j1; r++) {
        // wie inRing: innen, wenn rechts vom Punkt eine ungerade Zahl von Kanten liegt – die Schnittpunkte
        // der Kanten mit der Zeile gelten für alle Punkte der Zeile
        const y = y0 + (r + 0.5) * res;
        let n = 0, cl = Infinity, cr = -Infinity;
        for (let k = 0, m = 6; k < 8; m = k, k += 2) {
          const yi = quad[k + 1], yj = quad[m + 1];
          if ((yi > y) === (yj > y)) continue;
          const x = ((quad[m] - quad[k]) * (y - yi)) / (yj - yi) + quad[k];
          cut[n++] = x;
          if (x < cl) cl = x;
          if (x > cr) cr = x;
        }
        if (!n) continue;
        const c0 = Math.max(i0, Math.floor((cl - x0) / res - 0.5) - 1), c1 = Math.min(i1, Math.ceil((cr - x0) / res - 0.5) + 1);
        for (let c = c0; c <= c1; c++) {
          const p = r * W + c;
          if (mask[p] !== 1) continue;
          const x = x0 + (c + 0.5) * res;
          let inside = false;
          for (let k = 0; k < n; k++) if (x < cut[k]) inside = !inside;
          if (inside) mask[p] = 2;
        }
      }
    }
  }

  /**
   * Ungedeckte Reste (mask === 1, nur in den Zeilenabschnitten runs) als Polygone, etwas vergrößert;
   * Splitter unter 0,8 mm² entfallen.
   */
  function leftover(mask, fd, runs) {
    const { W, H, res } = fd;
    const grow = Math.max(1, Math.round(0.15 / res));
    const F = new Float32Array(W * H).fill(-1);
    const grown = [];
    for (let k = 0; k < runs.length; k += 3) {
      const j = runs[k], row = j * W;
      for (let i = runs[k + 1]; i < runs[k + 2]; i++) {
        if (mask[row + i] !== 1) continue;
        let e = i + 1;
        while (e < runs[k + 2] && mask[row + e] === 1) e++;
        for (let y = Math.max(0, j - grow); y <= Math.min(H - 1, j + grow); y++) {
          const a = Math.max(0, i - grow), b = Math.min(W, e + grow);
          for (let c = a; c < b; c++) if (mask[y * W + c]) F[y * W + c] = 1; // nur innerhalb der Fläche wachsen
          grown.push(y, a, b);
        }
        i = e;
      }
    }
    const rings = isoRings({ ...fd, F, runs: grown }, 0, 1, 1)[0];
    if (!rings.length) return [];
    return components(rings).filter((c) => c.area >= 0.8 && c.width >= 0.3).flatMap((c) => c.rings.map((k) => rings[k]));
  }

  /**
   * Fläche einer Farbe (Füllstich, gespiegelt, Konturfüllung): mit o.satinMax schmale, längliche
   * Teilflächen als Satinsäule, den Rest wie eingestellt.
   */
  function areaWithSatin(pen, l, o) {
    const body = (lay) => {
      if (o.type === 'fill' && !o.border) fillByWidth(pen, lay, o);
      else if (o.type === 'mirror' && !o.border) mirrorFill(pen, lay.rings, o);
      else areaLayer(pen, lay, o);
    };
    if (!(o.satinMax > 0)) { body(l); return; }
    const comps = (l.an && l.an.comps) || components(l.rings);
    const sp = splitSatin(l.rings, comps, o);
    if (!sp.satin.length) { body(l); return; }
    if (sp.rest.length) body({ rings: sp.rest });
    const left = satinColumns(pen, sp, o);
    if (left.length) body({ rings: left });
  }

  /* ---------------- Aufnäher-Rand ---------------- */

  /**
   * Außenkontur des ganzen Motivs (Vereinigung aller Flächen), um gap mm nach außen versetzt; Lücken und
   * Einbuchtungen bis 2 × bridge mm werden geschlossen (erst um gap + bridge erweitert, dann um bridge
   * zurück). Nur die äußersten Ringe – Löcher und Inseln darin gehören nicht zum Rand; Splitter unter
   * 1 mm² entfallen.
   */
  function patchRings(sets, gap, bridge = 0) {
    const fd0 = distanceField(null, sets.filter((rs) => rs && rs.length), gap + bridge + 1);
    if (!fd0) return [];
    let all = isoRings(fd0, -(gap + bridge), 1, 1)[0];
    if (bridge > 0 && all.length) {
      const fd1 = distanceField(all, null, 1);
      all = fd1 ? isoRings(fd1, bridge, 1, 1)[0] : all;
    }
    const info = all.map((r) => {
      let a = 0;
      const n = r.length / 2;
      for (let k = 0; k < n; k++) { const j = (k + 1) % n; a += r[2 * k] * r[2 * j + 1] - r[2 * j] * r[2 * k + 1]; }
      return Math.abs(a) / 2;
    });
    return all.filter((r, k) => info[k] >= 1 && !all.some((q, j) => j !== k && info[j] > info[k] && inRing(q, r[0], r[1])));
  }

  /**
   * Aufnäher-Rand als Satin: die Bahn liegt außen an der Randlinie (Breite satinW) und reicht 0,3 mm
   * nach innen über die Motivkante – danach wird an der Außenkante ausgeschnitten.
   */
  function patchSatin(pen, rings, o) {
    const fd = distanceField(rings, null, o.satinW + 1);
    if (!fd) return;
    const w = o.satinW, h = o.satinPitch / 2;
    const win = Math.min(1.5, Math.max(0.25, w / 2));
    const items = [];
    for (const r of rings) {
      const rails = satinRails(r, fd, h, win, () => [-(w - 0.3) - o.pull / 2, 0.3 + o.pull / 2]);
      if (rails) items.push(satinItem(pen, rails, o));
    }
    runLoops(pen, items, null);
  }

  /* ---------------- Stickparameter je Farbe ---------------- */

  const clamp = (v, lo, hi, def) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
  };

  /**
   * Unterlage: Reihenabstand = max(min, mult × Deckstich-Abstand), Einzug vom Rand;
   * „kräftig“ zusätzlich mit Steppstich entlang der Kanten.
   */
  const UNDERLAY = {
    none: null,
    light: { mult: 8, min: 2, inset: 0.5, edge: false },
    normal: { mult: 5, min: 1, inset: 0.4, edge: false },
    strong: { mult: 3.5, min: 0.8, inset: 0.4, edge: true },
  };
  const UNDERLAY_ORDER = ['none', 'light', 'normal', 'strong'];

  /**
   * Stoffarten: Grundwerte für die Automatik, abgeglichen mit Hersteller-Dokumentation und Fachartikeln:
   * - Reihenabstand = tatsächlicher Abstand benachbarter Reihen (wie Ink/Stitch, Vorgabe 0,25 mm, und
   *   PE-Design, Vorgabe 4,5 Linien/mm = 0,22 mm). Wilcom & Co. messen zwischen zwei Hinreihen (die
   *   Rückreihe liegt dazwischen) – deren üblichen 0,38–0,45 mm entsprechen hier etwa 0,2–0,22 mm.
   *   Verhältnisse aus der Literatur: Strick/Polo/Fleece etwa 10–25 % lockerer (gegen Verziehen),
   *   Frottee 10–15 % dichter, Leder etwa 50 % lockerer (Perforation)
   * - Stichlänge: Wilcom und Ink/Stitch 4 mm, Leder 4–5 mm
   * - Zugausgleich (Wilcom-Tabelle): Baumwolle/Drill 0,20, T-Shirt 0,35, Fleece 0,40 mm; Polo 0,35–0,40;
   *   Leder geringer
   * - Unterlage: Baumwolle wenig, Strick/Polo/Fleece/Frottee kräftig (Kantenlauf + Fläche), Leder sparsam
   * - Satinsäule: schmale Teile bis 6 mm (Webware) bzw. 5 mm (dehnbare, flauschige Stoffe, Leder) –
   *   übliche Obergrenze 7 mm, darüber werden die Stiche lang und bleiben hängen
   */
  const FABRICS = {
    woven: { name: 'Webware (Baumwolle, Twill, Jeans)', spacing: 0.22, len: 4, pull: 0.2, underlay: 'normal', satin: 6 },
    knit: { name: 'Strick / Jersey (T-Shirt)', spacing: 0.25, len: 4, pull: 0.35, underlay: 'strong', satin: 5 },
    pique: { name: 'Piqué (Polo-Shirt)', spacing: 0.25, len: 4, pull: 0.35, underlay: 'strong', satin: 5 },
    fleece: { name: 'Fleece / Sweat', spacing: 0.26, len: 4, pull: 0.4, underlay: 'strong', satin: 5 },
    pile: {
      name: 'Frottee / Handtuch', spacing: 0.2, len: 4, pull: 0.4, underlay: 'strong', satin: 5,
      note: 'Frottee: wasserlösliche Folie (Topping) obenauf, damit die Schlaufen nicht durchstechen',
    },
    leather: {
      name: 'Leder / Kunstleder', spacing: 0.33, len: 4.5, pull: 0.1, underlay: 'light', satin: 5,
      note: 'Leder: weniger Einstiche gegen Perforation, spitze Nadel (70) verwenden',
    },
  };

  const ANGLES = [45, 135, 30, 60, 120, 150];
    // Teilflächen schmaler als das (im Mittel) als Kontur sticken: zwei Steppstichlinien am Rand decken nur,
  // solange die Fläche kaum breiter als der Faden (ca. 0,4 mm) ist – breitere deckt der Füllstich besser
  // (sonst bliebe innen eine Lücke, z. B. das Weiß in kleinen Augen). Gemessen an einem Comic-Logo:
  // 1 mm → Augenweiß fehlt, 0,5 mm → 1,3 % Lücken (Konturbänder wechselnder Breite), 0,35 mm → 0,4 %
  // (nur Kantenglättung), 0 (alles Füllstich) → ebenso 0,4 %, aber 30 % mehr Stiche und 3× so viele Sprünge.
  const THIN_MM = 0.35;
  const angDiff = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };

  /** Punkt in Polygon (gerade-ungerade), Polygon als flaches Array. */
  function inRing(r, x, y) {
    let inside = false;
    const n = r.length / 2;
    for (let k = 0, j = n - 1; k < n; j = k++) {
      const yi = r[2 * k + 1], yj = r[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < ((r[2 * j] - r[2 * k]) * (y - yi)) / (yj - yi) + r[2 * k]) inside = !inside;
    }
    return inside;
  }

  /**
   * Zerlegt die Polygone einer Ebene in zusammenhängende Teilflächen (Außenkontur + Löcher)
   * mit Fläche, Umfang und mittlerer Breite (2 × Fläche / Umfang).
   */
  function components(rings) {
    const info = rings.map((r) => {
      let a = 0, len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const n = r.length / 2;
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const xa = r[2 * k], ya = r[2 * k + 1], xb = r[2 * j], yb = r[2 * j + 1];
        a += xa * yb - xb * ya;
        len += Math.hypot(xb - xa, yb - ya);
        if (xa < x0) x0 = xa;
        if (xa > x1) x1 = xa;
        if (ya < y0) y0 = ya;
        if (ya > y1) y1 = ya;
      }
      return { area: Math.abs(a) / 2, len, box: [x0, y0, x1, y1], depth: 0, parent: -1 };
    });
    // Verschachtelungstiefe: von wie vielen anderen Konturen ein Punkt der Kontur umschlossen ist
    const order = info.map((_, k) => k).sort((a, b) => info[b].area - info[a].area);
    const boxes = new Float64Array(4 * order.length); // Umrahmungen in dieser Reihenfolge (bei vielen Flecken zählt jeder Vergleich)
    for (let ii = 0; ii < order.length; ii++) {
      const k = order[ii], r = rings[k], px = r[0], py = r[1];
      boxes.set(info[k].box, 4 * ii);
      let best = -1;
      for (let jj = 0; jj < ii; jj++) {
        const b = 4 * jj;
        if (px < boxes[b] || px > boxes[b + 2] || py < boxes[b + 1] || py > boxes[b + 3]) continue;
        const j = order[jj];
        if (!inRing(rings[j], px, py)) continue;
        info[k].depth++;
        if (best < 0 || info[j].area < info[best].area) best = j;
      }
      info[k].parent = best;
    }
    const comps = new Map();
    info.forEach((it, k) => {
      const outer = it.depth % 2 === 0 ? k : it.parent;
      if (outer < 0) return;
      let c = comps.get(outer);
      if (!c) comps.set(outer, (c = { rings: [], area: 0, per: 0, outer }));
      c.rings.push(k);
      c.area += k === outer ? it.area : -it.area;
      c.per += it.len;
    });
    return [...comps.values()].map((c) => ({ ...c, area: Math.max(0, c.area), width: c.per ? (2 * Math.max(0, c.area)) / c.per : 0 }));
  }

  /**
   * Form einer Ebene vermessen: Fläche (mm²), Umfang (mm), Teilflächen mit Breite, Flächenanteil der
   * schmalen Teile (< 0,9 mm) und je Kandidatenwinkel die Zahl der Blöcke (mehr = mehr Wege/Sprünge).
   */
  function analyze(rings) {
    const comps = components(rings);
    let area = 0, per = 0, thinArea = 0;
    for (const c of comps) {
      area += c.area;
      per += c.per;
      if (c.width < THIN_MM) thinArea += c.area;
    }
    const coarse = Math.max(0.6, Math.sqrt(area) / 80);
    const blocks = {};
    for (const a of ANGLES) {
      const sc = scanRows(rings, (a * Math.PI) / 180, coarse);
      blocks[a] = sc ? buildBlocks(sc).length : 0;
    }
    return { area, perimeter: per, width: per ? (2 * area) / per : 0, thinShare: area ? thinArea / area : 0, comps, blocks };
  }

  const mm = (v, d = 1) => `${Number(v).toFixed(d).replace('.', ',')} mm`;

  /**
   * Automatische Stickparameter einer Ebene aus Form und Stoff.
   * prevAngle: Winkel der Fläche darunter (benachbarte Farben sollen sich im Winkel absetzen).
   * join: nur offene Linien (kind 'line') der Zeichnung – Lücken bis zu dieser Weite (mm) übersticken.
   * Ergebnis: { params: { type, angle, spacing, len, underlay, pull }, why: [Begründungen] }
   */
  function autoParams(an, fabric, prevAngle, kind, join = 0) {
    const f = FABRICS[fabric] || FABRICS.woven;
    const pitch = Math.round(Math.min(0.8, Math.max(0.3, f.spacing * 1.8)) * 20) / 20;
    if (kind === 'run') return { params: { type: 'run', len: 2.5, satinW: 1.5, pull: f.pull, satinPitch: pitch, satinUnder: 'auto' }, why: ['Umrisslinie als Steppstich – als Satinstich kräftiger, mit Stichen quer zur Linie'] };
    if (kind === 'patch') {
      return {
        params: { type: 'satin', satinW: 3, gap: 0, bridge: 3, len: 2.5, pull: f.pull, satinPitch: pitch, satinUnder: 'auto' },
        why: [
          'Aufnäher-Rand: 3 mm Satinstich um das ganze Motiv, als Letztes gestickt',
          'Nach dem Sticken knapp außen an der Satinkante ausschneiden (oder heiß abschneiden)',
          `Unterlage ${'automatisch nach Breite'}, Dichte ${mm(pitch, 2)} Spitze zu Spitze`,
        ],
      };
    }
    if (kind === 'line' && join > 0) {
      return {
        params: { type: 'run', len: 2.5, min: 0.6, tol: 0.12, join },
        why: [
          'Linien der Zeichnung als Steppstich: die Stiche folgen der Linie mit höchstens 0,12 mm Abweichung',
          'Stiche 0,6–2,5 mm – kürzere fasst die Maschine schlecht, längere glätten die Kurven',
          `Lücken bis ${mm(join)} werden überstickt, statt abzusetzen – weniger Knoten und lose Fäden`,
          'Zu dünn? Dreifachstich (Bohnenstich) macht kräftigere Linien, mit dreimal so vielen Stichen',
        ],
      };
    }
    if (kind === 'line') {
      return {
        params: { type: 'run', len: 2, min: 0.5, tol: 0.1, join: 0 },
        why: [
          'Wellen als Steppstich: die Stiche folgen der Linie mit höchstens 0,1 mm Abweichung',
          'Stiche 0,5–2 mm – kürzere fasst die Maschine schlecht, längere glätten die Wellen',
          'Bei dichten Wellen (über ca. 1 Welle/mm) gehen feine Schwingungen verloren – Wellendichte senken oder Dreifachstich für kräftigere Linien',
        ],
      };
    }
    const why = [];
    if (an && an.area > 0 && an.thinShare > 0.9) {
      why.push(`fast nur schmale Linien (im Mittel ${mm(an.width, 2)}) – Füllstich deckt hier nicht, deshalb Kontur als Steppstich`);
      return { params: { type: 'run', len: 2 }, why };
    }
    const params = { type: 'fill', spacing: f.spacing, len: f.len, pull: f.pull, underlay: f.underlay, thin: THIN_MM, border: 0, satinMax: f.satin, satinUnder: 'auto', satinPitch: pitch };
    // Winkel: wenigste Blöcke, Diagonalen bevorzugt, anders als die Fläche darunter
    let best = 45, bs = Infinity;
    const minB = an ? Math.min(...ANGLES.map((a) => an.blocks[a] || 0)) : 0;
    for (const a of ANGLES) {
      let sc = an ? an.blocks[a] || 0 : 0;
      if (a !== 45 && a !== 135) sc = sc * 1.05 + 0.5;
      // benachbarte Flächen: gleicher Winkel verzahnt und öffnet Lücken, 90° Unterschied hält am besten
      if (prevAngle != null) sc = angDiff(a, prevAngle) < 45 ? sc * 1.25 + 1 : sc * (1 + (0.06 * (90 - angDiff(a, prevAngle))) / 45);
      if (sc < bs - 1e-9) { bs = sc; best = a; }
    }
    params.angle = best;
    const reasons = [];
    if (an && (an.blocks[best] || 0) <= minB) reasons.push('wenigste Wege und Sprünge');
    if (prevAngle != null && angDiff(best, prevAngle) >= 45) reasons.push(`${angDiff(best, prevAngle)}° gegen die Farbe darunter (${prevAngle}°) – setzt sich ab, weniger Lücken`);
    if (!reasons.length) reasons.push('diagonal – bewährte Grundrichtung, kaum Unterschied zwischen den Winkeln');
    why.push(`Füllstich ${best}°${reasons.length ? ` – ${reasons.join(', ')}` : ''}`);
    why.push(`Reihenabstand ${mm(f.spacing, 2)} (${(1 / f.spacing).toFixed(1).replace('.', ',')} Linien/mm), Stichlänge ${mm(f.len)}, Zugausgleich ${mm(f.pull, 2)}, Unterlage ${UNDERLAY_NAMES[f.underlay]} – Werte für ${f.name}`);
    if (f.note) why.push(f.note);
    if (an) {
      const thin = an.comps.filter((c) => c.width < THIN_MM).length;
      const narrow = an.comps.filter((c) => c.width >= THIN_MM && c.width < 5).length;
      if (thin) why.push(`${thin} schmale ${thin === 1 ? 'Stelle' : 'Stellen'} unter ${mm(THIN_MM)} als Kontur (Steppstich)`);
      // Satinsäule: Vorauswahl über die mittlere Breite (entschieden wird beim Sticken über die größte Breite)
      const sat = an.comps.filter((c) => c.width >= THIN_MM && c.width <= f.satin && c.per / 2 >= 2.5 * Math.max(0.5, c.width)).length;
      if (sat) why.push(`schmale, längliche Teile bis ${mm(f.satin, 0)} Breite als Satinsäule – Stiche quer von Rand zu Rand, glänzt und deckt besser als Füllstich (hier bis zu ${sat} ${sat === 1 ? 'Teil' : 'Teile'})`);
      if (narrow && f.underlay !== 'none') why.push('schmale Teilflächen bekommen weniger Unterlage');
    }
    return { params, why };
  }

  const UNDERLAY_NAMES = { none: 'aus', light: 'leicht', normal: 'normal', strong: 'kräftig' };

  /** Höchste sinnvolle Unterlage für eine Teilfläche dieser Breite (schmal = sie schaute seitlich hervor). */
  const underlayCap = (w) => (w < 1.5 ? 0 : w < 3 ? 1 : w < 5 ? 2 : 3);

  /** Parameter einer Ebene → interne Optionen. */
  function layerOpts(g, p, kind) {
    const ok = kind === 'line' ? ['run', 'triple', 'off'] : kind === 'patch' ? ['satin', 'run', 'triple', 'off'] : kind === 'run' ? ['fill', 'mirror', 'contour', 'run', 'triple', 'satin', 'off'] : ['fill', 'mirror', 'contour', 'run', 'triple', 'off'];
    const type = ok.includes(p.type) ? p.type : kind === 'patch' ? 'satin' : kind === 'run' || kind === 'line' ? 'run' : 'fill';
    const spacing = clamp(p.spacing, 0.1, 5, 0.22);
    const len = clamp(p.len, 1, 12, type === 'fill' ? 3.5 : 2.5);
    const ul = p.underlay === true ? UNDERLAY.normal : UNDERLAY[p.underlay] || null;
    return {
      ...g,
      type,
      spacing,
      len,
      angle: clamp(p.angle, -360, 360, 45),
      pull: clamp(p.pull, 0, 2, 0.2),
      underlay: !!ul,
      underSpacing: ul ? Math.max(ul.min, spacing * ul.mult) : 0,
      inset: ul ? ul.inset : 0.4,
      edgeRun: !!(ul && ul.edge),
      underlayLevel: ul ? UNDERLAY_ORDER.indexOf(p.underlay === true ? 'normal' : p.underlay) : 0,
      thin: clamp(p.thin, 0, 5, 0),
      underLen: len, // wie Ink/Stitch: Unterlage mit der Stichlänge des Deckstichs
      runLen: Math.min(len, 6),
      maxLen: Math.max(len, 3),
      minLen: clamp(p.min, 0.1, 3, 0.5),
      tol: clamp(p.tol, 0.02, 1, 0.1),
      join: clamp(p.join, 0, 5, 0), // offene Linien: Lücken bis zu dieser Weite übersticken
      border: clamp(p.border, 0, 10, 0), // Satinkante (mm), 0 = keine
      satinMax: clamp(p.satinMax, 0, 10, 0), // schmale Teilflächen bis zu dieser Breite als Satinsäule
      satinUnder: ['auto', 'none', 'center', 'edge', 'zigzag', 'edgezig'].includes(p.satinUnder) ? p.satinUnder : 'auto',
      order: p.order === 'out' ? 'out' : 'in', // Konturfüllung: von außen nach innen bzw. aus der Mitte
      satinW: clamp(p.satinW, 0.5, 10, 1.5),
      gap: clamp(p.gap, 0, 10, 0), // Aufnäher-Rand: Abstand zum Motiv
      bridge: clamp(p.bridge, 0, 20, 3), // Aufnäher-Rand: Lücken bis zur doppelten Weite schließen // Breite des Satinstichs (Umrisslinie, Motivkontur)
      // Zickzack von Spitze zu Spitze auf einer Seite: üblich 0,4 mm (Ink/Stitch), lockerer bei lockerem Stoff
      satinPitch: clamp(p.satinPitch, 0.25, 1, Math.min(0.8, Math.max(0.3, spacing * 1.8))),
    };
  }

  /**
   * Stichmuster planen.
   * layers: [{ rings (mm), hex, kind: 'fill' | 'run' | 'line' (offene Linien), p?: { type, angle, spacing, len, underlay, pull } }]
   *   – Reihenfolge = Stickreihenfolge; type: 'fill' Füllstich, 'mirror' Füllstich gespiegelt an der
   *     Mittelachse des Motivs (rechts 180° − angle), 'contour' Konturfüllung (Reihen parallel zum Rand,
   *     order 'in' von außen bzw. 'out' aus der Mitte), 'run' Steppstich (Kontur), 'triple' Dreifachstich, 'satin' Satinstich (nur Umrisslinie/
   *     Motivkontur, Breite satinW), 'off' nicht sticken; underlay: 'none' | 'light' | 'normal' | 'strong';
   *     border: Satinkante in mm zu Füllstich und Konturfüllung (0 = keine)
   * opts: Vorgaben für Ebenen ohne p ({ spacing, len, angle, underlay, pull }) und trimMm
   * Ergebnis: { ops: [{x, y, c, l}] in 0,1 mm (Mitte = 0), threads, layers: [{hex, stitches}], stats, bounds }
   */
  function plan(layers, opts = {}) {
    const g = {
      trimMm: clamp(opts.trimMm, 0.5, 50, 3),
      travelLen: 2.5,
      tieLen: 0.5,
      overMax: 40, // Verbindungen über schon Gesticktes: höchstens so lang (mm), sonst Sprung/Schnitt
      maxLen: 3.5,
    };
    const defaults = { spacing: 0.22, len: 4, angle: 45, underlay: 'normal', pull: 0.2, ...opts };
    // Mitte des ganzen Motivs: Spiegelachse der gespiegelten Füllung, Beginn der Konturfüllung „aus der Mitte“
    let mx0 = Infinity, mx1 = -Infinity, my0 = Infinity, my1 = -Infinity;
    for (const l of layers) for (const r of l.rings || []) for (let k = 0; k < r.length; k += 2) {
      if (r[k] < mx0) mx0 = r[k];
      if (r[k] > mx1) mx1 = r[k];
      if (r[k + 1] < my0) my0 = r[k + 1];
      if (r[k + 1] > my1) my1 = r[k + 1];
    }
    g.axisX = Number.isFinite(mx0) ? (mx0 + mx1) / 2 : 0;
    g.axisY = Number.isFinite(my0) ? (my0 + my1) / 2 : 0;
    const pen = makePen(g);
    const threads = [];
    // Fortschritt (opts.onProgress(Anteil, Name, Aufwand gesamt)): grob geschätzter Aufwand je Ebene
    const opt = layers.map((l) => (l.rings && l.rings.length ? layerOpts(g, l.p || defaults, l.kind) : null));
    const cost = layers.map((l, i) => planCost(l, opt[i]));
    const total = cost.reduce((a, b) => a + b, 0);
    let doneCost = 0;
    const report = (name) => { if (opts.onProgress && total > 0) opts.onProgress(doneCost / total, name, total); };
    layers.forEach((l, i) => {
      report(l.name || '');
      doneCost += cost[i];
      if (!l.rings || !l.rings.length) return;
      const o = opt[i];
      if (o.type === 'off') return;
      const before = pen.save();
      // gleiche Garnfarbe wie zuvor (z. B. schwarze Fläche + Umrisslinie): ohne Farbwechsel weiter –
      // außer die Ebene verlangt einen eigenen Faden (own, z. B. je Bild einer Vereinigung)
      const same = threads.length && !l.own && threads[threads.length - 1].hex.toLowerCase() === String(l.hex).toLowerCase();
      if (threads.length && !same) pen.colorChange();
      pen.layer = i;
      const mark = pen.ops.length;
      if (l.kind === 'line') lineLayer(pen, l.rings, o, o.type === 'triple');
      else if (o.type === 'fill' || o.type === 'mirror' || o.type === 'contour') areaWithSatin(pen, l, o);
      else if (o.type === 'satin' && l.kind === 'patch') patchSatin(pen, l.rings, o);
      else if (o.type === 'satin') satinLineLayer(pen, l.rings, o);
      else runLayer(pen, l.rings, o, null, o.type === 'triple');
      if (pen.ops.length === mark) { pen.restore(before); return; } // nichts gestickt
      if (!same) threads.push({ hex: l.hex, rgb: hexRgb(l.hex), name: l.name || '' });
    });
    pen.end();
    const pat = finalize(pen.ops, threads, layers.length);
    pat.layers = layers.map((l, i) => ({ hex: l.hex, rgb: hexRgb(l.hex), stitches: pat.perLayer[i] }));
    return pat;
  }

  /**
   * Geschätzter Aufwand einer Ebene für die Fortschrittsanzeige (Einheiten ≈ Flächen von 50 mm²):
   * Abstandsfelder (Satin, Konturfüllung, Kante) kosten ein Mehrfaches des einfachen Füllstichs.
   */
  function planCost(l, o) {
    if (!o || o.type === 'off') return 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
    for (const r of l.rings) for (let k = 0; k < r.length; k += 2) {
      n++;
      if (r[k] < x0) x0 = r[k];
      if (r[k] > x1) x1 = r[k];
      if (r[k + 1] < y0) y0 = r[k + 1];
      if (r[k + 1] > y1) y1 = r[k + 1];
    }
    const area = l.an ? l.an.area : 0, box = Math.max(0, (x1 - x0) * (y1 - y0));
    let c = 0.2 + n / 5000 + area / 50;
    if (o.type === 'contour') c += (area / 50) * 2;
    if (o.border > 0 || o.satinMax > 0) c += box / 400; // Abstandsfeld über die ganze Ebene
    if (o.type === 'satin') c += box / 200;
    return c;
  }

  /**
   * Füllstich einer Ebene, Teilflächen nach Breite: schmaler als thin als Kontur (Steppstich),
   * die Unterlage je Teilfläche höchstens so kräftig, wie es die Breite zulässt.
   */
  function fillByWidth(pen, l, o) {
    const comps = (l.an && l.an.comps) || components(l.rings);
    const groups = new Map(); // Unterlagen-Stufe → Polygone; -1 = Kontur
    for (const c of comps) {
      const key = o.thin > 0 && c.width < o.thin ? -1 : o.underlay ? Math.min(o.underlayLevel, underlayCap(c.width)) : 0;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      for (const k of c.rings) g.push(l.rings[k]);
    }
    for (const key of [3, 2, 1, 0]) {
      const rings = groups.get(key);
      if (!rings) continue;
      const name = UNDERLAY_ORDER[key];
      const ul = UNDERLAY[name];
      fillLayer(pen, rings, {
        ...o,
        underlay: !!ul,
        underSpacing: ul ? Math.max(ul.min, o.spacing * ul.mult) : 0,
        inset: ul ? ul.inset : 0.4,
        edgeRun: !!(ul && ul.edge),
      });
    }
    if (groups.has(-1)) runLayer(pen, groups.get(-1), { ...o, runLen: 2 });
  }

  /** mm → 0,1 mm (gerundet), Motiv um den Nullpunkt zentriert, doppelte Einstiche entfernt. */
  function finalize(raw, threads, nLayers = 0) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of raw) {
      if (p.c !== STITCH && p.c !== JUMP) continue;
      if (p.x < x0) x0 = p.x;
      if (p.x > x1) x1 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.y > y1) y1 = p.y;
    }
    const ops = [];
    const perLayer = new Array(nLayers).fill(0);
    if (!threads.length || !Number.isFinite(x0)) return { ops, threads: [], perLayer, stats: { stitches: 0, jumps: 0, trims: 0, colors: 0 }, bounds: [0, 0, 0, 0] };
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let lx = null, ly = null, prev = null;
    const st = { stitches: 0, jumps: 0, trims: 0, colors: threads.length };
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const p of raw) {
      const x = Math.round((p.x - cx) * 10), y = Math.round((p.y - cy) * 10);
      if (p.c === STITCH) {
        if (prev === STITCH && x === lx && y === ly) continue; // gleiche Stelle nach dem Runden
        st.stitches++;
        if (p.l < nLayers) perLayer[p.l]++;
      } else if (p.c === JUMP) {
        if (prev === JUMP) { ops[ops.length - 1].x = x; ops[ops.length - 1].y = y; lx = x; ly = y; continue; }
        st.jumps++;
      } else if (p.c === TRIM) {
        if (prev === TRIM) continue;
        st.trims++;
      }
      ops.push({ x, y, c: p.c, l: p.l });
      if (p.c === STITCH || p.c === JUMP) {
        lx = x;
        ly = y;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
      prev = p.c;
    }
    return { ops, threads, perLayer, stats: st, bounds: [bx0, by0, bx1, by1] };
  }

  function hexRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    const v = m ? parseInt(m[1], 16) : 0;
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  /* ---------------- Dateien schreiben ---------------- */

  /** Einfacher Byte-Puffer (little endian). */
  function makeBuf() {
    let a = new Uint8Array(1 << 16), n = 0;
    const grow = (k) => {
      if (n + k <= a.length) return;
      const b = new Uint8Array(Math.max(a.length * 2, n + k));
      b.set(a);
      a = b;
    };
    const dv = () => new DataView(a.buffer);
    return {
      get pos() { return n; },
      u8(v) { grow(1); a[n++] = v & 255; },
      u16(v) { grow(2); a[n++] = v & 255; a[n++] = (v >> 8) & 255; },
      u24(v) { grow(3); a[n++] = v & 255; a[n++] = (v >> 8) & 255; a[n++] = (v >> 16) & 255; },
      u32(v) { grow(4); dv().setUint32(n, v >>> 0, true); n += 4; },
      f32(v) { grow(4); dv().setFloat32(n, v, true); n += 4; },
      str(s) { for (const ch of s) this.u8(ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 63); },
      bytes(arr) { grow(arr.length); a.set(arr, n); n += arr.length; },
      put16(at, v) { a[at] = v & 255; a[at + 1] = (v >> 8) & 255; },
      put24(at, v) { a[at] = v & 255; a[at + 1] = (v >> 8) & 255; a[at + 2] = (v >> 16) & 255; },
      put32(at, v) { dv().setUint32(at, v >>> 0, true); },
      done() { return a.slice(0, n); },
    };
  }

  /** Dateiname im Kopf: nur ASCII (Umlaute umschreiben). */
  function asciiName(name, max) {
    const s = String(name || 'pic2laser')
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')
      .replace(/[^\x20-\x7e]/g, '_');
    return s.slice(0, max);
  }

  /* ---- DST (Tajima) ---- */

  /** Ein DST-Datensatz (3 Byte): Verschiebung je Achse -121…121 (0,1 mm), y nach oben. */
  function dstRecord(dx, dy, jump) {
    let y = -dy, x = dx, b0 = 0, b1 = 0, b2 = 0x03;
    if (jump) b2 |= 0x80;
    if (x > 40) { b2 |= 0x04; x -= 81; }
    if (x < -40) { b2 |= 0x08; x += 81; }
    if (x > 13) { b1 |= 0x04; x -= 27; }
    if (x < -13) { b1 |= 0x08; x += 27; }
    if (x > 4) { b0 |= 0x04; x -= 9; }
    if (x < -4) { b0 |= 0x08; x += 9; }
    if (x > 1) { b1 |= 0x01; x -= 3; }
    if (x < -1) { b1 |= 0x02; x += 3; }
    if (x > 0) { b0 |= 0x01; x -= 1; }
    if (x < 0) { b0 |= 0x02; x += 1; }
    if (y > 40) { b2 |= 0x20; y -= 81; }
    if (y < -40) { b2 |= 0x10; y += 81; }
    if (y > 13) { b1 |= 0x20; y -= 27; }
    if (y < -13) { b1 |= 0x10; y += 27; }
    if (y > 4) { b0 |= 0x20; y -= 9; }
    if (y < -4) { b0 |= 0x10; y += 9; }
    if (y > 1) { b1 |= 0x80; y -= 3; }
    if (y < -1) { b1 |= 0x40; y += 3; }
    if (y > 0) { b0 |= 0x80; y -= 1; }
    if (y < 0) { b0 |= 0x40; y += 1; }
    if (x || y) throw new Error('DST: Schritt zu groß');
    return [b0, b1, b2];
  }

  /** Strecke in gleich lange Teilschritte von höchstens max je Achse zerlegen. */
  function splitMove(dx, dy, max) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / max));
    const out = [];
    let px = 0, py = 0;
    for (let k = 1; k <= n; k++) {
      const x = Math.round((dx * k) / n), y = Math.round((dy * k) / n);
      out.push([x - px, y - py]);
      px = x;
      py = y;
    }
    return out;
  }

  /** Bricht ab, wenn eine Koordinate keine endliche Zahl ist (sonst entstünde still eine kaputte Datei). */
  function checkPattern(pat) {
    for (const p of pat.ops) {
      if ((p.c === STITCH || p.c === JUMP) && !(Number.isFinite(p.x) && Number.isFinite(p.y))) {
        throw new Error('Stickmuster enthält ungültige Koordinaten');
      }
    }
  }

  function toDst(pat, name) {
    checkPattern(pat);
    const rec = [];
    let x = 0, y = 0, colors = 0;
    for (const p of pat.ops) {
      if (p.c === STITCH || p.c === JUMP) {
        for (const [dx, dy] of splitMove(p.x - x, p.y - y, 121)) rec.push(dstRecord(dx, dy, p.c === JUMP));
        x = p.x;
        y = p.y;
      } else if (p.c === TRIM) {
        // Schnitt: drei Sprünge ohne Nettobewegung (so erkennen Tajima-kompatible Maschinen den Fadenschnitt)
        rec.push(dstRecord(2, 2, true), dstRecord(-4, -4, true), dstRecord(2, 2, true));
      } else if (p.c === COLOR) {
        rec.push([0, 0, 0xc3]);
        colors++;
      }
    }
    rec.push([0, 0, 0xf3]);
    const [bx0, by0, bx1, by1] = pat.bounds;
    const b = makeBuf();
    const pad = (v, w) => String(v).padStart(w, ' ');
    const sign = (v) => (v < 0 ? '-' : '+') + pad(Math.abs(v), 5);
    b.str(`LA:${asciiName(name, 16).padEnd(16, ' ')}\r`);
    b.str(`ST:${pad(rec.length - 1, 7)}\r`);
    b.str(`CO:${pad(colors, 3)}\r`);
    b.str(`+X:${pad(Math.abs(bx1), 5)}\r`);
    b.str(`-X:${pad(Math.abs(bx0), 5)}\r`);
    b.str(`+Y:${pad(Math.abs(by0), 5)}\r`); // DST: y nach oben → oberer Rand = kleinstes y
    b.str(`-Y:${pad(Math.abs(by1), 5)}\r`);
    b.str(`AX:${sign(x)}\r`);
    b.str(`AY:${sign(-y)}\r`);
    b.str(`MX:${sign(0)}\r`);
    b.str(`MY:${sign(0)}\r`);
    b.str('PD:******\r');
    b.u8(0x1a);
    while (b.pos < 512) b.u8(0x20);
    for (const r of rec) b.bytes(r);
    return b.done();
  }

  /* ---- EXP (Melco) ---- */

  /**
   * EXP: ohne Kopf, je Stich 2 Byte Verschiebung (x, y; 0,1 mm, y nach oben, -127…127, Zweierkomplement).
   * Steuerbefehle beginnen mit 0x80: 0x80 0x04 dx dy = Sprung, 0x80 0x01 0 0 = Farbwechsel,
   * 0x80 0x80 0x07 0x00 = Fadenschnitt.
   */
  function toExp(pat) {
    checkPattern(pat);
    const out = [];
    let x = 0, y = 0;
    for (const p of pat.ops) {
      if (p.c === STITCH || p.c === JUMP) {
        for (const [dx, dy] of splitMove(p.x - x, p.y - y, 127)) {
          if (p.c === JUMP) out.push(0x80, 0x04);
          out.push(dx & 0xff, -dy & 0xff);
        }
        x = p.x;
        y = p.y;
      } else if (p.c === TRIM) {
        out.push(0x80, 0x80, 0x07, 0x00);
      } else if (p.c === COLOR) {
        out.push(0x80, 0x01, 0x00, 0x00);
      }
    }
    return new Uint8Array(out).buffer;
  }

  /* ---- INF (Farben zu EXP/DST) ---- */

  /**
   * INF: Farbliste zu einer Stichdatei gleichen Namens (Bernina/Melco). Alle Zahlen big-endian:
   * 1, 8, Länge des Rests (32 Bit), Zahl der Farben (32 Bit), dann je Farbblock: Satzlänge (16 Bit),
   * Nummer ab 0 (16 Bit), R, G, B, Nadel ab 1 (16 Bit), Name und Garnkarte als Text mit 0-Byte am Ende.
   */
  function toInf(pat) {
    const enc = (s) => [...asciiName(s, 60)].map((ch) => ch.charCodeAt(0));
    const recs = pat.threads.map((t, i) => {
      const name = enc(t.name || t.hex), chart = enc('RGB');
      const len = 2 + 2 + 3 + 2 + name.length + 1 + chart.length + 1;
      return [len >> 8, len & 255, i >> 8, i & 255, ...t.rgb, (i + 1) >> 8, (i + 1) & 255, ...name, 0, ...chart, 0];
    });
    const body = recs.flat();
    const u32 = (v) => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
    return new Uint8Array([...u32(1), ...u32(8), ...u32(4 + body.length), ...u32(recs.length), ...body]).buffer;
  }

  /* ---- JEF (Janome) ---- */

  // Janome-Standardgarne in der Reihenfolge der JEF-Farbnummern 1–78 (0 = Stopp ohne Farbwechsel)
  const JEF_THREADS = [
    ['000000', 'Black', '002'], ['ffffff', 'White', '001'], ['ffff17', 'Yellow', '204'], ['ff6600', 'Orange', '203'],
    ['2f5933', 'Olive Green', '219'], ['237336', 'Green', '226'], ['65c2c8', 'Sky', '217'], ['ab5a96', 'Purple', '208'],
    ['f669a0', 'Pink', '201'], ['ff0000', 'Red', '225'], ['b1704e', 'Brown', '214'], ['0b2f84', 'Blue', '207'],
    ['e4c35d', 'Gold', '003'], ['481a05', 'Dark Brown', '205'], ['ac9cc7', 'Pale Violet', '209'], ['fcf294', 'Pale Yellow', '210'],
    ['f999b7', 'Pale Pink', '211'], ['fab381', 'Peach', '212'], ['c9a480', 'Beige', '213'], ['970533', 'Wine Red', '215'],
    ['a0b8cc', 'Pale Sky', '216'], ['7fc21c', 'Yellow Green', '218'], ['e5e5e5', 'Silver Gray', '220'], ['889b9b', 'Gray', '221'],
    ['98d6bd', 'Pale Aqua', '227'], ['b2e1e3', 'Baby Blue', '228'], ['368ba0', 'Powder Blue', '229'], ['4f83ab', 'Bright Blue', '230'],
    ['386a91', 'Slate Blue', '231'], ['071650', 'Navy Blue', '232'], ['f999a2', 'Salmon Pink', '233'], ['f9676b', 'Coral', '234'],
    ['e3311f', 'Burnt Orange', '235'], ['e2a188', 'Cinnamon', '236'], ['b59474', 'Umber', '237'], ['e4cf99', 'Blond', '238'],
    ['ffcb00', 'Sunflower', '239'], ['e1add4', 'Orchid Pink', '240'], ['c3007e', 'Peony Purple', '241'], ['80004b', 'Burgundy', '242'],
    ['540571', 'Royal Purple', '243'], ['b10525', 'Cardinal Red', '244'], ['cae0c0', 'Opal Green', '245'], ['899856', 'Moss Green', '246'],
    ['5c941a', 'Meadow Green', '247'], ['003114', 'Dark Green', '248'], ['5dae94', 'Aquamarine', '249'], ['4cbf8f', 'Emerald Green', '250'],
    ['007772', 'Peacock Green', '251'], ['595b61', 'Dark Gray', '252'], ['fffff2', 'Ivory White', '253'], ['b15818', 'Hazel', '254'],
    ['cb8a07', 'Toast', '255'], ['986c80', 'Salmon', '256'], ['98692d', 'Cocoa Brown', '257'], ['4d3419', 'Sienna', '258'],
    ['4c330b', 'Sepia', '259'], ['33200a', 'Dark Sepia', '260'], ['523a97', 'Violet Blue', '261'], ['0d217e', 'Blue Ink', '262'],
    ['1e77ac', 'Sola Blue', '263'], ['b2dd53', 'Green Dust', '264'], ['f33689', 'Crimson', '265'], ['de649e', 'Floral Pink', '266'],
    ['984161', 'Wine', '267'], ['4c5612', 'Olive Drab', '268'], ['4c881f', 'Meadow', '269'], ['e4de79', 'Mustard', '270'],
    ['cb8a1a', 'Yellow Ocher', '271'], ['cba21c', 'Old Gold', '272'], ['ff9805', 'Honey Dew', '273'], ['fcb257', 'Tangerine', '274'],
    ['ffe505', 'Canary Yellow', '275'], ['f0331f', 'Vermilion', '202'], ['1a842d', 'Bright Green', '206'], ['386cae', 'Ocean Blue', '222'],
    ['e3c4b4', 'Beige Gray', '223'], ['e3ac81', 'Bamboo', '224'],
  ];
  const JEF_RGB = JEF_THREADS.map(([h]) => hexRgb(`#${h}`));

  /** JEF-Farbnummer (1–78) je Farbblock: nächstliegendes Janome-Garn, verschiedene Farben verschiedene Garne. */
  function jefIndices(threads) {
    return paletteIndices(threads, JEF_RGB);
  }

  // Janome-Rahmen: Nummer im Kopf, Breite × Höhe (0,1 mm), kleinster passender zuerst
  const JEF_HOOPS = [[1, 500, 500], [0, 1100, 1100], [3, 1260, 1100], [2, 1400, 2000], [4, 2000, 2000]];

  /**
   * JEF: Kopf 116 Byte (Stichbeginn, Datum, Farben, Stichzahl, Rahmen, Ausdehnung), Garnnummern, dann
   * je Stich 2 Byte (x, y; 0,1 mm, y nach oben, -127…127). Befehle: 0x80 0x02 dx dy = Sprung,
   * 0x80 0x01 0 0 = Farbwechsel, 0x80 0x10 = Ende. JEF kennt keinen Schnittbefehl: der Schnitt wird wie
   * bei Janome-Software als drei Sprünge ohne Bewegung geschrieben (Maschinen und Programme schneiden
   * dort bzw. vor längeren Sprüngen). opts.date: 14 Ziffern JJJJMMTTHHMMSS (sonst jetzt).
   */
  function toJef(pat, opts = {}) {
    checkPattern(pat);
    if (!pat.ops.some((p) => p.c === STITCH)) throw new Error('Stickmuster ist leer');
    const codes = jefIndices(pat.threads);
    const body = [];
    let x = 0, y = 0;
    for (const p of pat.ops) {
      if (p.c === STITCH || p.c === JUMP) {
        for (const [dx, dy] of splitMove(p.x - x, p.y - y, 127)) {
          if (p.c === JUMP) body.push(0x80, 0x02);
          body.push(dx & 0xff, -dy & 0xff);
        }
        x = p.x;
        y = p.y;
      } else if (p.c === TRIM) {
        for (let k = 0; k < 3; k++) body.push(0x80, 0x02, 0, 0);
      } else if (p.c === COLOR) {
        body.push(0x80, 0x01, 0, 0);
      }
    }
    body.push(0x80, 0x10);
    const [bx0, by0, bx1, by1] = pat.bounds;
    // Ausdehnung vom Nullpunkt (Rahmenmitte): links, oben, rechts, unten
    const ext = [-bx0, -by0, bx1, by1].map((v) => Math.max(0, v));
    const halfW = Math.max(ext[0], ext[2]), halfH = Math.max(ext[1], ext[3]);
    const hoop = (JEF_HOOPS.find(([, w, h]) => 2 * halfW <= w && 2 * halfH <= h) || JEF_HOOPS[JEF_HOOPS.length - 1])[0];
    const date = String(opts.date || jefDate(new Date())).replace(/\D/g, '').padEnd(14, '0').slice(0, 14);
    const b = makeBuf();
    b.u32(0x74 + codes.length * 8); // Beginn der Stiche
    b.u32(0x14);
    b.str(date);
    b.u8(0);
    b.u8(0);
    b.u32(codes.length);
    b.u32(body.length / 2); // Stiche und Befehle in 2-Byte-Einheiten
    b.u32(hoop);
    for (const v of ext) b.u32(v);
    // Abstand zum Rand der Rahmen 110 × 110, 50 × 50, 140 × 200 und eigener Rahmen (wie 140 × 200); -1 = passt nicht
    for (const [w, h] of [[1100, 1100], [500, 500], [1400, 2000], [1400, 2000]]) {
      const edge = [w / 2 - ext[0], h / 2 - ext[1], w / 2 - ext[2], h / 2 - ext[3]];
      for (const v of edge.some((e) => e < 0) ? [-1, -1, -1, -1] : edge) b.u32(v);
    }
    for (const c of codes) b.u32(c);
    for (let k = 0; k < codes.length; k++) b.u32(0x0d);
    b.bytes(body);
    return b.done();
  }

  const jefDate = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((v, i) => String(v).padStart(i ? 2 : 4, '0')).join('');

  /* ---- VP3 (Husqvarna Viking / Pfaff) ---- */

  /**
   * VP3: verschachtelte Blöcke (Kennung 00 0x 00, Länge bis zum Blockende, 32 Bit big-endian), Lagen in
   * 1/1000 mm mit y nach oben. Je Farbblock die genaue RGB-Farbe mit Name, dann die Stiche als 2 Byte
   * (x, y; 0,1 mm, y nach unten). Befehle: 0x80 0x01 dx dy (je 16 Bit) 0x80 0x02 = Sprung (Weg ohne Einstich),
   * 0x80 0x03 = Fadenschnitt. Jeder Farbblock beginnt an seinem ersten Stich: Sprünge am Blockanfang stehen
   * nicht als 80 01 in den Stichen (manche Leser nähen das als langen Stich), sondern als Startpunkt im Blockkopf.
   */
  function toVp3(pat) {
    checkPattern(pat);
    if (!pat.ops.some((p) => p.c === STITCH)) throw new Error('Stickmuster ist leer');
    // Farbblöcke: Befehle zwischen den Farbwechseln mit Startpunkt
    const blocks = [{ x: 0, y: 0, ops: [] }];
    let x = 0, y = 0;
    for (const p of pat.ops) {
      if (p.c === COLOR) blocks.push({ x, y, ops: [] });
      else if (p.c !== END) blocks[blocks.length - 1].ops.push(p);
      if (p.c === STITCH || p.c === JUMP) { x = p.x; y = p.y; }
    }
    // Sprünge am Blockanfang (auch nach einem Schnitt) in den Startpunkt verlegen
    for (const blk of blocks) {
      let k = 0, trims = 0;
      while (k < blk.ops.length && (blk.ops[k].c === JUMP || blk.ops[k].c === TRIM)) {
        if (blk.ops[k].c === JUMP) { blk.x = blk.ops[k].x; blk.y = blk.ops[k].y; } else trims++;
        k++;
      }
      blk.ops = blk.ops.slice(k);
      if (trims && blk.ops.length) blk.ops.unshift({ c: TRIM }); // Schnitt vor dem ersten Stich behalten
    }
    if (blocks.length > 255) throw new Error('VP3: höchstens 255 Farbblöcke möglich');
    const [bx0, by0, bx1, by1] = pat.bounds;
    const cx = Math.round((bx0 + bx1) / 2), cy = Math.round((by0 + by1) / 2);
    const b = makeBuf();
    const be16 = (v) => { b.u8(v >> 8); b.u8(v); };
    const be32 = (v) => { b.u8(v >>> 24); b.u8(v >> 16); b.u8(v >> 8); b.u8(v); };
    const str16 = (s) => { be16(s.length * 2); for (const ch of s) be16(ch.charCodeAt(0)); };
    const str8 = (s) => { const a = s ? asciiName(s, 200) : ''; be16(a.length); b.str(a); }; // leer bleibt leer
    const open = (id) => { b.bytes([0, id, 0]); const at = b.pos; be32(0); return at; };
    const close = (at) => patchBe32(b, at, b.pos - at - 4); // Länge bis zum Blockende
    const PRODUCER = 'Produced by     Software Ltd';
    b.str('%vsm%');
    b.u8(0);
    str16(PRODUCER);
    const fileAt = open(2);
    str16('');
    be32(bx1 * 100);
    be32(-by0 * 100);
    be32(bx0 * 100);
    be32(-by1 * 100);
    be32(pat.ops.filter((p) => p.c === STITCH || p.c === JUMP).length);
    b.bytes([0, blocks.length, 12, 0, 1]); // 1 Motiv
    const designAt = open(3);
    be32(cx * 100);
    be32(-cy * 100);
    b.bytes([0, 0, 0]);
    const w = bx1 - bx0, h = by1 - by0;
    be32(-Math.round(w / 2) * 100);
    be32(Math.round(w / 2) * 100);
    be32(-Math.round(h / 2) * 100);
    be32(Math.round(h / 2) * 100);
    be32(w * 100);
    be32(h * 100);
    str16('');
    b.bytes([0x64, 0x64]);
    be32(4096); be32(0); be32(0); be32(4096);
    b.str('xxPP');
    b.bytes([1, 0]);
    str16(PRODUCER);
    be16(blocks.length);
    blocks.forEach((blk, i) => {
      const t = pat.threads[i] || pat.threads[pat.threads.length - 1] || { hex: '#000000', rgb: [0, 0, 0] };
      const blockAt = open(5);
      be32((blk.x - cx) * 100);
      be32(-(blk.y - cy) * 100);
      // Garn: eine Farbe ohne Verlauf, RGB, Rayon 40er
      b.bytes([1, 0, ...t.rgb, 0, 0, 0, 5, 0x28]);
      str8('');
      str8(t.name || t.hex);
      str8('');
      let ex = blk.x, ey = blk.y;
      for (const p of blk.ops) if (p.c === STITCH || p.c === JUMP) { ex = p.x; ey = p.y; }
      be32((ex - blk.x) * 100);
      be32(-(ey - blk.y) * 100);
      const stitchAt = open(1);
      b.bytes([0x0a, 0xf6, 0x00]);
      let px = blk.x, py = blk.y, trimmed = false;
      for (const p of blk.ops) {
        if (p.c === STITCH) {
          for (const [dx, dy] of splitMove(p.x - px, p.y - py, 127)) b.bytes([dx & 0xff, dy & 0xff]);
          trimmed = false;
        } else if (p.c === JUMP) {
          for (const [dx, dy] of splitMove(p.x - px, p.y - py, 32767)) {
            b.bytes([0x80, 0x01]);
            be16(dx & 0xffff);
            be16(dy & 0xffff);
            b.bytes([0x80, 0x02]);
          }
        } else if (p.c === TRIM) {
          if (!trimmed) b.bytes([0x80, 0x03]);
          trimmed = true;
          continue;
        } else continue;
        px = p.x;
        py = p.y;
      }
      close(stitchAt);
      b.u8(0);
      close(blockAt);
    });
    close(designAt);
    close(fileAt);
    return b.done();
  }

  /** 32 Bit big-endian an einer früheren Stelle nachtragen. */
  function patchBe32(b, at, v) {
    b.put32(at, ((v & 255) << 24) | (((v >> 8) & 255) << 16) | (((v >> 16) & 255) << 8) | ((v >>> 24) & 255));
  }

  /* ---- PES / PEC (Brother) ---- */

  // Brother-Standardfarben (PEC-Palette, Index 1–64)
  const PEC_RGB = [
    [14, 31, 124], [10, 85, 163], [0, 135, 119], [75, 107, 175], [237, 23, 31], [209, 92, 0], [145, 54, 151], [228, 154, 203],
    [145, 95, 172], [158, 214, 125], [232, 169, 0], [254, 186, 53], [255, 255, 0], [112, 188, 31], [186, 152, 0], [168, 168, 168],
    [125, 111, 0], [255, 255, 179], [79, 85, 86], [0, 0, 0], [11, 61, 145], [119, 1, 118], [41, 49, 51], [42, 19, 1],
    [246, 74, 138], [178, 118, 36], [252, 187, 197], [254, 55, 15], [240, 240, 240], [106, 28, 138], [168, 221, 196], [37, 132, 187],
    [254, 179, 67], [255, 243, 107], [208, 166, 96], [209, 84, 0], [102, 186, 73], [19, 74, 70], [135, 135, 135], [216, 204, 198],
    [67, 86, 7], [253, 217, 222], [249, 147, 188], [0, 56, 34], [178, 175, 212], [104, 106, 176], [239, 227, 185], [247, 56, 102],
    [181, 75, 100], [19, 43, 26], [199, 1, 86], [254, 158, 50], [168, 222, 235], [0, 103, 62], [78, 41, 144], [47, 126, 32],
    [255, 204, 204], [255, 217, 17], [9, 91, 166], [240, 249, 112], [227, 243, 91], [255, 153, 0], [255, 240, 141], [255, 200, 200],
  ];

  /** Farbabstand „redmean“ (wie in gängigen Stickprogrammen für die Garnzuordnung). */
  function redmean(a, b) {
    const rm = Math.round((a[0] + b[0]) / 2), r = a[0] - b[0], g = a[1] - b[1], bl = a[2] - b[2];
    return (((512 + rm) * r * r) >> 8) + 4 * g * g + (((767 - rm) * bl * bl) >> 8);
  }

  /**
   * PEC-Farbnummer (1–64) je Farbblock: jede verschiedene Farbe bekommt das nächste noch freie
   * Brother-Garn, gleiche Farben dasselbe.
   */
  function pecIndices(threads) {
    return paletteIndices(threads, PEC_RGB);
  }

  /**
   * Garnnummer (1 … Länge der Palette) je Farbblock: jede verschiedene Farbe bekommt das nächste noch
   * freie Garn der Palette, gleiche Farben dasselbe (PES: Brother, JEF: Janome).
   */
  function paletteIndices(threads, palette) {
    const free = palette.map((_, k) => k + 1);
    const byHex = new Map();
    return threads.map((t) => {
      const key = t.rgb.join(',');
      if (byHex.has(key)) return byHex.get(key);
      let best = free[0], bd = Infinity;
      for (const k of free.length ? free : palette.map((_, j) => j + 1)) {
        const d = redmean(t.rgb, palette[k - 1]);
        if (d < bd) { bd = d; best = k; }
      }
      const at = free.indexOf(best);
      if (at >= 0) free.splice(at, 1);
      byHex.set(key, best);
      return best;
    });
  }

  /** Vorschaubild 48 × 38 (1 Bit) mit Rahmen; lines: Stichfolgen [[x, y, …], …] */
  function pecIcon(lines, bounds, margin) {
    const W = 48, H = 38, g = new Uint8Array(6 * H);
    const set = (x, y) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      g[y * 6 + (x >> 3)] |= 1 << (x & 7);
    };
    // Rahmen mit abgerundeten Ecken
    for (let x = 4; x < 44; x++) { set(x, 1); set(x, 36); }
    for (let y = 4; y < 34; y++) { set(1, y); set(46, y); }
    set(3, 2); set(2, 3); set(44, 2); set(45, 3); set(3, 35); set(2, 34); set(44, 35); set(45, 34);
    const [x0, y0, x1, y1] = bounds;
    const s = Math.min((W - margin) / Math.max(1, x1 - x0), (H - margin) / Math.max(1, y1 - y0));
    const tx = W / 2 - ((x0 + x1) / 2) * s, ty = H / 2 - ((y0 + y1) / 2) * s;
    for (const l of lines) {
      for (let k = 0; k + 3 < l.length; k += 2) {
        let ax = Math.floor(l[k] * s + tx), ay = Math.floor(l[k + 1] * s + ty);
        const bx = Math.floor(l[k + 2] * s + tx), by = Math.floor(l[k + 3] * s + ty);
        const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
        let err = dx + dy;
        for (;;) {
          set(ax, ay);
          if (ax === bx && ay === by) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; ax += sx; }
          if (e2 <= dx) { err += dx; ay += sy; }
        }
      }
      if (l.length === 2) set(Math.floor(l[0] * s + tx), Math.floor(l[1] * s + ty));
    }
    return g;
  }

  /** Stichfolgen je Farbblock (für die Vorschaubilder). */
  function colorRuns(pat) {
    const blocks = [[]];
    let run = null;
    for (const p of pat.ops) {
      if (p.c === STITCH) {
        if (!run) { run = []; blocks[blocks.length - 1].push(run); }
        run.push(p.x, p.y);
      } else if (p.c === COLOR) {
        blocks.push([]);
        run = null;
      } else run = null;
    }
    return blocks;
  }

  /** PEC-Teil: Kopf (Farben), Stichdaten, Vorschaubilder. */
  function writePec(b, pat, name, codes) {
    const [bx0, by0, bx1, by1] = pat.bounds;
    b.str(`LA:${asciiName(name, 8).padEnd(16, ' ')}\r`);
    b.str(' '.repeat(12));
    b.u8(0xff);
    b.u8(0x00);
    b.u8(6); // Bytes je Zeile des Vorschaubilds (48 px)
    b.u8(38); // Höhe des Vorschaubilds
    b.str(' '.repeat(12));
    b.u8(codes.length - 1);
    for (const c of codes) b.u8(c);
    for (let k = codes.length; k < 463; k++) b.u8(0x20);

    const start = b.pos;
    b.u16(0);
    b.u24(0); // Länge des Stichblocks (wird nachgetragen)
    b.bytes([0x31, 0xff, 0xf0]);
    b.u16(bx1 - bx0);
    b.u16(by1 - by0);
    b.u16(0x1e0);
    b.u16(0x1b0);
    const val = (v, flag) => {
      if (flag === undefined && v > -64 && v < 63) { b.u8(v & 0x7f); return; }
      const w = (v & 0x0fff) | 0x8000 | ((flag || 0) << 8);
      b.u8((w >> 8) & 255);
      b.u8(w & 255);
    };
    let x = 0, y = 0, first = true, jumping = true, trim = false, two = true;
    for (const p of pat.ops) {
      if (p.c === STITCH) {
        const dx = p.x - x, dy = p.y - y;
        if (jumping) {
          if (dx !== 0 && dy !== 0) { val(0); val(0); }
          jumping = false;
        }
        trim = false;
        for (const [sx, sy] of splitMove(dx, dy, 2047)) { val(sx); val(sy); }
        x = p.x;
        y = p.y;
      } else if (p.c === JUMP) {
        for (const [sx, sy] of splitMove(p.x - x, p.y - y, 2047)) {
          const flag = first ? 0x10 : trim ? 0x20 : 0x10;
          val(sx, flag);
          val(sy, flag);
          first = false;
        }
        trim = false;
        jumping = true;
        x = p.x;
        y = p.y;
      } else if (p.c === TRIM) {
        trim = true;
      } else if (p.c === COLOR) {
        if (jumping) { val(0); val(0); jumping = false; }
        b.bytes([0xfe, 0xb0, two ? 2 : 1]);
        two = !two;
      } else if (p.c === END) {
        b.u8(0xff);
        break;
      }
    }
    b.put24(start + 2, b.pos - start);

    const runs = colorRuns(pat);
    b.bytes(pecIcon(runs.flat(), pat.bounds, 4));
    for (const blk of runs) b.bytes(pecIcon(blk, pat.bounds, 5));
  }

  /**
   * PES Version 1: kurzer PES-Teil (Stichgruppen mit Farbnummern, für PE-Design und andere
   * Programme), danach der PEC-Teil, den die Maschine liest.
   */
  function toPes(pat, name) {
    checkPattern(pat);
    if (!pat.ops.some((p) => p.c === STITCH)) throw new Error('Stickmuster ist leer');
    const codes = pecIndices(pat.threads);
    // PEC speichert die Zahl der Farbblöcke in einem Byte
    if (codes.length > 256) throw new Error('PES: höchstens 256 Farbwechsel möglich');
    const b = makeBuf();
    const [bx0, by0, bx1, by1] = pat.bounds;
    const width = bx1 - bx0, height = by1 - by0;
    b.str('#PES0001');
    const pecAt = b.pos;
    b.u32(0);
    b.u16(1); // an Rahmen anpassen
    b.u16(width <= 1000 && height <= 1000 ? 0 : 1); // Rahmen: 0 = 100 × 100, 1 = 130 × 180 mm
    b.u16(1); // ein Objekt
    b.u16(0xffff);
    b.u16(0);
    b.u16(7);
    b.str('CEmbOne');
    for (let k = 0; k < 8; k++) b.u16(0);
    // Lage im Rahmen (Transformationsmatrix wie in PE-Design-Dateien)
    b.f32(1); b.f32(0); b.f32(0); b.f32(1);
    b.f32(350 + 1300 / 2 - width / 2);
    b.f32(100 + height + 1800 / 2 - height / 2);
    b.u16(1);
    b.u16(0);
    b.u16(0);
    b.u16(width);
    b.u16(height);
    b.bytes(new Uint8Array(8));
    const sectionsAt = b.pos;
    b.u16(0);
    b.u16(0xffff);
    b.u16(0);
    b.u16(7);
    b.str('CSewSeg');
    // Stichgruppen: Stiche (0) und Sprünge (1) mit Farbnummer, Koordinaten relativ zu links/unten
    const ax = bx0, ay = by1;
    let sections = 0, color = 0, prevCode = -1, sx = 0, sy = 0;
    const log = [];
    const section = (flag, pts) => {
      if (sections) b.u16(0x8003);
      const code = codes[color] || codes[codes.length - 1];
      if (code !== prevCode) { log.push([sections, code]); prevCode = code; }
      b.u16(flag);
      b.u16(code);
      b.u16(pts.length / 2);
      for (let k = 0; k < pts.length; k++) b.u16((pts[k] - (k % 2 ? ay : ax)) & 0xffff);
      sections++;
    };
    const ops = pat.ops;
    for (let k = 0; k < ops.length;) {
      const c = ops[k].c;
      let e = k;
      while (e < ops.length && ops[e].c === c) e++;
      if (c === JUMP) {
        section(1, [sx, sy, ops[e - 1].x, ops[e - 1].y]);
      } else if (c === STITCH) {
        // Stichzahl je Abschnitt ist 16 Bit: lange Stichfolgen auf mehrere Abschnitte verteilen,
        // jeder weitere beginnt am letzten Punkt des vorigen
        for (let j0 = k; ;) {
          const end = Math.min(e, j0 + 65535), pts = [];
          for (let j = j0; j < end; j++) pts.push(ops[j].x, ops[j].y);
          section(0, pts);
          if (end >= e) break;
          j0 = end - 1;
        }
        sx = ops[e - 1].x;
        sy = ops[e - 1].y;
      } else if (c === COLOR) {
        color += e - k;
      }
      k = e;
    }
    b.u16(log.length);
    for (const [s, c] of log) { b.u16(s); b.u16(c); }
    b.u16(0);
    b.u16(0);
    b.put16(sectionsAt, sections);
    b.put32(pecAt, b.pos);
    writePec(b, pat, name, codes);
    return b.done();
  }

  /* ---------------- Vorschau ---------------- */

  /**
   * Zeichnet die Stiche auf ein Canvas (Fadenfarbe, Fadenbreite ca. 0,35 mm).
   * scale = Pixel je 0,1 mm, ox/oy = Lage des Nullpunkts in Pixeln.
   * highlight: Index einer Ebene, die anderen werden blass gezeichnet (-1 = alle normal).
   */
  function draw(ctx, pat, scale, ox, oy, highlight = -1) {
    let x = null, y = null, cur = -1;
    const lw = Math.max(0.6, 3.5 * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const stroke = () => {
      if (cur < 0) return;
      const t = (pat.layers && pat.layers[cur]) || pat.threads[0];
      const [r, g, b] = t ? t.rgb : [0, 0, 0];
      ctx.globalAlpha = highlight >= 0 && cur !== highlight ? 0.16 : 1;
      // Rand, darauf der Faden: einzelne Stiche bleiben erkennbar (dunkle Garne mit hellem Rand)
      const dark = 0.299 * r + 0.587 * g + 0.114 * b < 70;
      const edge = (v) => (dark ? v + (255 - v) * 0.4 : v * 0.55) | 0;
      ctx.strokeStyle = `rgb(${edge(r)},${edge(g)},${edge(b)})`;
      // Faden etwas schmaler als echt (0,35 mm), damit Reihen und Stichrichtung erkennbar bleiben
      ctx.lineWidth = lw * 1.15;
      ctx.stroke();
      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = lw * 0.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    // Sichtbarer Bereich (ohne Drehung im Canvas): Stiche ganz außerhalb entfallen – beim Hineinzoomen
    // der größte Teil. Stiche unter 0,4 Pixel werden mit dem folgenden zusammengefasst (Übersicht großer Muster).
    const tr = ctx.getTransform ? ctx.getTransform() : null;
    const cull = tr && !tr.b && !tr.c && tr.a > 0 && tr.d > 0;
    const m = lw;
    const vx0 = cull ? -tr.e / tr.a - m : -Infinity, vy0 = cull ? -tr.f / tr.d - m : -Infinity;
    const vx1 = cull ? (ctx.canvas.width - tr.e) / tr.a + m : Infinity, vy1 = cull ? (ctx.canvas.height - tr.f) / tr.d + m : Infinity;
    const MIN2 = 0.4 * 0.4;
    let open = false; // Teilpfad endet an (x, y)
    ctx.beginPath();
    for (const p of pat.ops) {
      if (p.c === STITCH) {
        const l = p.l || 0;
        const px = ox + p.x * scale, py = oy + p.y * scale;
        if (l !== cur) { stroke(); ctx.beginPath(); cur = l; open = false; }
        else if (x !== null && (px - x) * (px - x) + (py - y) * (py - y) < MIN2) continue;
        if (x !== null) {
          if ((x < vx0 && px < vx0) || (x > vx1 && px > vx1) || (y < vy0 && py < vy0) || (y > vy1 && py > vy1)) open = false;
          else {
            if (!open) { ctx.moveTo(x, y); open = true; }
            ctx.lineTo(px, py);
          }
        }
        x = px;
        y = py;
      } else if (p.c === JUMP) {
        x = ox + p.x * scale;
        y = oy + p.y * scale;
        open = false;
      }
    }
    stroke();
  }

  /**
   * Stiche als SVG (Einheit 0,1 mm) – gleiche Darstellung wie draw(), aber gestochen scharf bei jedem
   * Zoom (Ergebnis-Vorschau). pxPerUnit bestimmt nur die natürliche Größe des Bildes.
   */
  function toSvg(pat, margin = 12, pxPerUnit = 1) {
    const [x0, y0, x1, y1] = pat.bounds;
    const vw = x1 - x0 + 2 * margin, vh = y1 - y0 + 2 * margin;
    const lw = 3.5;
    const parts = [];
    let d = [], cur = -1, x = null, y = null, open = false;
    const flush = () => {
      if (cur >= 0 && d.length) {
        const t = (pat.layers && pat.layers[cur]) || pat.threads[0];
        const [r, g, b] = t ? t.rgb : [0, 0, 0];
        const dark = 0.299 * r + 0.587 * g + 0.114 * b < 70;
        const edge = (v) => (dark ? v + (255 - v) * 0.4 : v * 0.55) | 0;
        const path = d.join('');
        // Rand, darauf der Faden (wie draw)
        parts.push(`<path d="${path}" stroke="rgb(${edge(r)},${edge(g)},${edge(b)})" stroke-width="${(lw * 1.15).toFixed(3)}"/>`,
          `<path d="${path}" stroke="rgb(${r},${g},${b})" stroke-width="${(lw * 0.6).toFixed(2)}"/>`);
      }
      d = [];
    };
    const n = (v) => String(Math.round(v * 10) / 10);
    for (const p of pat.ops) {
      if (p.c === STITCH) {
        const l = p.l || 0;
        const px = p.x - x0 + margin, py = p.y - y0 + margin;
        if (l !== cur) { flush(); cur = l; open = false; }
        else if (x !== null && (px - x) * (px - x) + (py - y) * (py - y) < 0.16) continue;
        if (x !== null) {
          if (!open) { d.push(`M${n(x)} ${n(y)}`); open = true; }
          d.push(`L${n(px)} ${n(py)}`);
        }
        x = px;
        y = py;
      } else if (p.c === JUMP) {
        x = p.x - x0 + margin;
        y = p.y - y0 + margin;
        open = false;
      }
    }
    flush();
    const w = Math.max(1, Math.round(vw * pxPerUnit)), h = Math.max(1, Math.round(vh * pxPerUnit));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}">`
      + `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g></svg>`;
  }

  return {
    pathToRings, scaleRings, patchRings, plan, analyze, autoParams, FABRICS, UNDERLAY_NAMES, THIN_MM, toDst, toExp, toInf, toPes, toJef, toVp3, draw, toSvg, pecIndices, jefIndices, JEF_THREADS,
    CMD: { STITCH, JUMP, TRIM, COLOR, END },
  };
})();

if (typeof module !== 'undefined') module.exports = Embroidery;
