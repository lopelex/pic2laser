'use strict';

/**
 * Laser-Simulation: liest fertigen G-Code (gcode.js) zurück und spielt ihn mit Zeitachse und Zeitraffer ab.
 * parse, locate und Raster laufen ohne DOM (Pipeline-Worker, Tests), der Dialog nur im Fenster.
 */
const GcodeSim = (() => {
  const TRAVEL = 0, DARK = 1, BURN = 2; // Eilgang, Vorschub ohne Leistung (Überlauf, Lücken), Laser an

  /* ---------- G-Code lesen ---------- */

  /**
   * o: { travel (mm/min), smax }. Gelesen wird, was Gcode.build schreibt: G0/G1 absolut in mm, S, F, M3/M4/M5
   * und die Kommentare „; Ebene Name: 50 %, 1000 mm/min, 1x“.
   * Ergebnis: { n, x, y (n + 1 Punkte in mm), t (Sekunden je Punkt), burn (gebrannte mm je Punkt), kind, s (0 … 1),
   *   f (mm/min), line (Zeile im G-Code) je Bewegung, layers: [{ label, from, to }], seconds }
   */
  function parse(text, o) {
    let max = 1;
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) max++;
    const x = new Float32Array(max + 1), y = new Float32Array(max + 1), t = new Float64Array(max + 1), burn = new Float32Array(max + 1);
    const kind = new Uint8Array(max), s = new Float32Array(max), f = new Float32Array(max), line = new Uint32Array(max);
    const layers = [], smax = Number(o.smax) || 1000, travel = Number(o.travel) || 6000;
    // px, py doppelt genau mitführen: die Länge soll dieselbe sein wie beim Schreiben
    let n = 0, px = 0, py = 0, known = false, g = 0, sv = 0, feed = 0, on = false, sec = 0, mm = 0, no = 0;
    for (let a = 0; a < text.length;) {
      let e = text.indexOf('\n', a);
      if (e < 0) e = text.length;
      no++;
      if (text.charCodeAt(a) === 59) { // ;
        const m = /^; Ebene (.*): [\d.]+ %, [\d.]+ mm\/min, \d+x$/.exec(text.slice(a, e));
        if (m) layers.push({ label: m[1], from: n, to: n });
        a = e + 1;
        continue;
      }
      let nx = px, ny = py, moved = false;
      while (a < e) {
        const c = text.charCodeAt(a++);
        if (c === 32) continue;
        let b = text.indexOf(' ', a);
        if (b < 0 || b > e) b = e;
        const v = Number(text.slice(a, b));
        a = b;
        if (c === 88) { nx = v; moved = true; } // X
        else if (c === 89) { ny = v; moved = true; } // Y
        else if (c === 83) sv = v; // S
        else if (c === 70) feed = v; // F
        else if (c === 71) { if (v < 2) g = v; } // G0, G1
        else if (c === 77) { if (v === 3 || v === 4) on = true; else if (v === 5) on = false; } // M3, M4, M5
      }
      a = e + 1;
      if (!moved) continue;
      if (!known) { // wo der Kopf vorher stand, weiß niemand: die Zeit beginnt am ersten Punkt
        known = true;
        x[0] = px = nx; y[0] = py = ny;
        continue;
      }
      const d = Math.hypot(nx - px, ny - py), k = g === 0 ? TRAVEL : on && sv > 0 ? BURN : DARK, v = g === 0 ? travel : feed;
      if (v > 0) sec += (d / v) * 60;
      if (k === BURN) mm += d;
      kind[n] = k; s[n] = k === BURN ? Math.min(1, sv / smax) : 0; f[n] = v; line[n] = no;
      n++;
      x[n] = px = nx; y[n] = py = ny; t[n] = sec; burn[n] = mm;
    }
    layers.forEach((l, i) => { l.to = i + 1 < layers.length ? layers[i + 1].from : n; });
    return {
      n, x: x.slice(0, n + 1), y: y.slice(0, n + 1), t: t.slice(0, n + 1), burn: burn.slice(0, n + 1),
      kind: kind.slice(0, n), s: s.slice(0, n), f: f.slice(0, n), line: line.slice(0, n), layers, seconds: sec,
    };
  }

  /** Bewegung zur Zeit sec: { i, k } mit k = Anteil (0 … 1) der Bewegung i. Am Ende: letzte Bewegung, k = 1. */
  function locate(sim, sec) {
    if (!sim.n || sec <= 0) return { i: 0, k: 0 };
    if (sec >= sim.seconds) return { i: sim.n - 1, k: 1 };
    let lo = 0, hi = sim.n; // t[lo] <= sec < t[hi]
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sim.t[m] <= sec) lo = m; else hi = m; }
    return { i: lo, k: (sec - sim.t[lo]) / (sim.t[hi] - sim.t[lo]) };
  }

  /* ---------- Zeichnen ---------- */

  /**
   * Bild der eingebrannten Energie: jede Linie addiert ihre Leistung mal Flächendeckung. So stimmt der Ton auch
   * verkleinert (viele Zeilen je Pixel), Durchgänge werden dunkler, und ein Bild lässt sich stückweise fortsetzen –
   * zwei halbe Linien ergeben genau dasselbe wie eine ganze.
   */
  class Raster {
    constructor(w, h) { this.w = w; this.h = h; this.e = new Float32Array(w * h); this.clean(); }
    clear() { this.e.fill(0); this.x0 = this.y0 = 0; this.x1 = this.w; this.y1 = this.h; }
    /** Geänderter Bereich ist übernommen. */
    clean() { this.x0 = this.w; this.y0 = this.h; this.x1 = this.y1 = 0; }
    /** Linie in Pixeln, width: Breite in Pixeln, a: Leistung. */
    line(ax, ay, bx, by, width, a) {
      const { w, h, e } = this, flat = Math.abs(bx - ax) >= Math.abs(by - ay);
      // u: Achse, auf der die Linie länger ist – v: quer dazu
      let u0 = flat ? ax : ay, v0 = flat ? ay : ax, u1 = flat ? bx : by, v1 = flat ? by : bx;
      if (u0 > u1) { let q = u0; u0 = u1; u1 = q; q = v0; v0 = v1; v1 = q; }
      if (u0 === u1) return;
      const nu = flat ? w : h, nv = flat ? h : w, m = (v1 - v0) / (u1 - u0);
      // genau nach Fläche, auch dünner als ein Pixel – sonst bekämen dichte Zeilen ein Streifenmuster
      const half = (width / 2) * Math.sqrt(1 + m * m);
      if (u1 <= 0 || u0 >= nu || Math.max(v0, v1) + half <= 0 || Math.min(v0, v1) - half >= nv) return;
      const from = Math.max(0, u0), to = Math.min(nu, u1), du = flat ? 1 : w, dv = flat ? w : 1;
      let lo = nv, hi = -1;
      for (let c = Math.floor(from); c < to; c++) {
        const p = Math.max(from, c), q = Math.min(to, c + 1), mid = v0 + m * ((p + q) / 2 - u0), k = a * (q - p);
        const t = Math.max(0, mid - half), b = Math.min(nv, mid + half);
        if (b <= t) continue;
        const r0 = Math.floor(t), r1 = Math.ceil(b) - 1;
        for (let r = r0, i = c * du + r0 * dv; r <= r1; r++, i += dv) e[i] += k * (Math.min(b, r + 1) - Math.max(t, r));
        if (r0 < lo) lo = r0;
        if (r1 > hi) hi = r1;
      }
      if (hi < lo) return;
      const ua = Math.floor(from), ub = Math.ceil(to);
      this.x0 = Math.min(this.x0, flat ? ua : lo); this.x1 = Math.max(this.x1, flat ? ub : hi + 1);
      this.y0 = Math.min(this.y0, flat ? lo : ua); this.y1 = Math.max(this.y1, flat ? hi + 1 : ub);
    }
  }

  /**
   * Bewegungen von { i, k } bis { i, k } zeichnen. view: { scale (Pixel je mm), ox, oy } (Nullpunkt in Pixeln, y nach oben),
   * beam: Strahlbreite in mm, ref: Leistung, die voll zählt. burn / moves: Raster für Gebranntes und Leerwege (oder null).
   */
  function trace(sim, a, b, view, beam, ref, burn, moves) {
    const { x, y, s, kind } = sim, { scale, ox, oy } = view, width = beam * scale;
    for (let i = a.i; i <= b.i && i < sim.n; i++) {
      const lit = kind[i] === BURN, r = lit ? burn : moves;
      if (!r) continue;
      let x0 = x[i], y0 = y[i], x1 = x[i + 1], y1 = y[i + 1];
      const dx = x1 - x0, dy = y1 - y0;
      if (i === b.i && b.k < 1) { x1 = x0 + dx * b.k; y1 = y0 + dy * b.k; }
      if (i === a.i && a.k > 0) { x0 += dx * a.k; y0 += dy * a.k; }
      if (lit) r.line(ox + x0 * scale, oy - y0 * scale, ox + x1 * scale, oy - y1 * scale, width, Math.min(1, s[i] / ref));
      else r.line(ox + x0 * scale, oy - y0 * scale, ox + x1 * scale, oy - y1 * scale, 1, 1);
    }
  }

  /** Leistung, die in der Anzeige voll zählt: die höchste der Gravur – das Schneiden der Umrisslinie zählt nur, wenn es allein ist. */
  function reference(sim) {
    let all = 0, engrave = 0;
    for (const l of sim.layers.length ? sim.layers : [{ label: '', from: 0, to: sim.n }]) {
      let m = 0;
      for (let i = l.from; i < l.to; i++) if (sim.s[i] > m) m = sim.s[i];
      all = Math.max(all, m);
      if (l.label !== 'Umrisslinie') engrave = Math.max(engrave, m);
    }
    return engrave || all || 1;
  }

  /** Schwärze (0 … 1) zur Energie: bis zum ersten vollen Durchgang gleichmäßig, danach langsam bis Schwarz. */
  const darkness = (e) => (e <= 1 ? 0.85 * e : 1 - 0.15 * Math.exp(2 - 2 * e));

  /** Uhrzeit-Schreibweise: 0:07, 12:30, 1:02:30. */
  function clock(sec) {
    const v = Math.max(0, Math.floor(sec + 1e-6)), h = Math.floor(v / 3600), m = Math.floor(v / 60) % 60, z = (q) => String(q).padStart(2, '0');
    return h ? `${h}:${z(m)}:${z(v % 60)}` : `${m}:${z(v % 60)}`;
  }

  /** Marken der Zeitachse: runde Abstände, höchstens max Stück. */
  function ticks(seconds, max) {
    const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400];
    const step = steps.find((v) => seconds / v <= max) || Math.ceil(seconds / max / 86400) * 86400, out = [];
    for (let v = 0; v <= seconds; v += step) out.push(v);
    return out;
  }

  /** Abspieltempo zur Auswahl: Zahl = Vielfaches der Echtzeit, „fit:30“ = ganzer Auftrag in 30 s (nie langsamer als echt). */
  const rateOf = (value, seconds) => (String(value).startsWith('fit:') ? Math.max(1, seconds / Number(String(value).slice(4))) : Number(value) || 1);

  /* ---------- Dialog (nur im Fenster) ---------- */

  const $ = (q) => document.querySelector(q);
  const DEFAULTS = { speed: 'fit:30', moves: false, ahead: true, beam: 0.1 };
  let prefs = { ...DEFAULTS }, savePrefs = () => {};
  let sim = null; // offener Auftrag
  let now = 0, playing = false, last = 0, frame = 0;
  let view = null, W = 0, H = 0, dpr = 1;
  let burn = null, moves = null, ahead = null, image = null, pixels = null;
  let drawn = null; // bis hierhin ist gezeichnet ({ i, k }), null: neu zeichnen

  const num = (v, d = 1) => v.toFixed(d).replace('.', ',');

  /** Ganze Seite samt Überlauf zeigen. */
  function fit() {
    const b = sim.box, w = Math.max(0.1, b[2] - b[0]), h = Math.max(0.1, b[3] - b[1]);
    const scale = Math.min((W * 0.94) / w, (H * 0.88) / h);
    view = { scale, ox: W / 2 - ((b[0] + b[2]) / 2) * scale, oy: H / 2 + ((b[1] + b[3]) / 2) * scale };
    drawn = null;
  }

  /** Flächen auf die Größe der Ansicht bringen; false, wenn sie keine hat. */
  function resize() {
    const box = $('#sim-view'), d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(box.clientWidth * d), h = Math.round(box.clientHeight * d);
    if (!w || !h) return false;
    if (w === W && h === H && burn) return true;
    const old = view && W ? { k: Math.min(w / W, h / H), cx: (W / 2 - view.ox) / view.scale, cy: (view.oy - H / 2) / view.scale } : null;
    W = w; H = h; dpr = d;
    for (const c of box.querySelectorAll('canvas')) { c.width = w; c.height = h; }
    burn = new Raster(w, h); moves = new Raster(w, h); ahead = new Raster(w, h);
    image = new ImageData(w, h); pixels = new Uint32Array(image.data.buffer);
    if (old) { const scale = view.scale * old.k; view = { scale, ox: W / 2 - old.cx * scale, oy: H / 2 + old.cy * scale }; } // Mitte und Ausschnitt behalten
    drawn = null;
    return true;
  }

  /** Energie → Farbe, nur im geänderten Bereich. */
  function paint(x0, y0, x1, y1) {
    if (x1 <= x0 || y1 <= y0) return;
    const p = sim.page, left = view.ox + p[0] * view.scale, right = view.ox + p[2] * view.scale, top = view.oy - p[3] * view.scale, bottom = view.oy - p[1] * view.scale;
    for (let y = y0; y < y1; y++) {
      const inY = y + 0.5 >= top && y + 0.5 < bottom;
      for (let x = x0, i = y * W + x0; x < x1; x++, i++) {
        let r = inY && x + 0.5 >= left && x + 0.5 < right ? 255 : 226, g = r, b = r;
        const a = prefs.ahead ? 0.2 * darkness(ahead.e[i]) : 0, m = prefs.moves ? 0.55 * Math.min(1, moves.e[i]) : 0, d = darkness(burn.e[i]);
        if (a) { r -= a * r; g -= a * g; b -= a * b; }
        if (m) { r += m * (40 - r); g += m * (120 - g); b += m * (235 - b); }
        if (d) { r += d * (34 - r); g += d * (20 - g); b += d * (12 - b); }
        pixels[i] = 0xff000000 | (b << 16) | (g << 8) | r; // RGBA, kleinstes Byte zuerst
      }
    }
    $('#sim-canvas').getContext('2d').putImageData(image, 0, 0, x0, y0, x1 - x0, y1 - y0);
  }

  /** Zeichnen bis zur aktuellen Zeit: vorwärts nur das Neue, sonst von vorn. */
  function draw() {
    if (!sim || !resize()) return;
    if (!view) fit();
    const at = locate(sim, now);
    const fresh = !drawn || at.i < drawn.i || (at.i === drawn.i && at.k < drawn.k);
    if (fresh) {
      if (!drawn && prefs.ahead) { ahead.clear(); trace(sim, { i: 0, k: 0 }, { i: sim.n - 1, k: 1 }, view, prefs.beam, sim.ref, ahead, null); }
      burn.clear();
      moves.clear();
    }
    trace(sim, fresh ? { i: 0, k: 0 } : drawn, at, view, prefs.beam, sim.ref, burn, prefs.moves ? moves : null);
    drawn = at;
    paint(Math.min(burn.x0, moves.x0), Math.min(burn.y0, moves.y0), Math.max(burn.x1, moves.x1), Math.max(burn.y1, moves.y1));
    burn.clean();
    moves.clean();
    drawHead(at);
    readout(at);
  }

  /** Rahmen der Ausgabegröße, Nullpunkt und Laserkopf. */
  function drawHead({ i, k }) {
    const ctx = $('#sim-head').getContext('2d'), X = (v) => view.ox + v * view.scale, Y = (v) => view.oy - v * view.scale, p = sim.page;
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = dpr;
    ctx.strokeStyle = '#9aa1ad';
    ctx.strokeRect(X(p[0]), Y(p[3]), (p[2] - p[0]) * view.scale, (p[3] - p[1]) * view.scale);
    ctx.strokeStyle = '#2e9e5b';
    ctx.beginPath();
    ctx.moveTo(X(0) - 7 * dpr, Y(0)); ctx.lineTo(X(0) + 7 * dpr, Y(0));
    ctx.moveTo(X(0), Y(0) - 7 * dpr); ctx.lineTo(X(0), Y(0) + 7 * dpr);
    ctx.stroke();
    const hx = X(sim.x[i] + (sim.x[i + 1] - sim.x[i]) * k), hy = Y(sim.y[i] + (sim.y[i + 1] - sim.y[i]) * k);
    const lit = sim.kind[i] === BURN && k < 1;
    if (lit) {
      const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 14 * dpr);
      glow.addColorStop(0, 'rgba(255, 90, 54, .9)');
      glow.addColorStop(1, 'rgba(255, 90, 54, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(hx, hy, 14 * dpr, 0, 7); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(hx, hy, 4 * dpr, 0, 7);
    ctx.fillStyle = lit ? '#ff3b1f' : '#fff';
    ctx.strokeStyle = lit ? '#fff' : '#2878eb';
    ctx.lineWidth = 1.5 * dpr;
    ctx.fill(); ctx.stroke();
  }

  const put = (id, text) => { const el = $(id); if (el.textContent !== text) el.textContent = text; };

  function readout({ i, k }) {
    const lit = sim.kind[i] === BURN, l = sim.layers.findIndex((q) => i >= q.from && i < q.to);
    put('#sim-clock', `${clock(now)} / ${clock(sim.seconds)}`);
    put('#sim-layer', l < 0 ? '–' : sim.layers[l].label);
    put('#sim-pos', `X ${num(sim.x[i] + (sim.x[i + 1] - sim.x[i]) * k)} · Y ${num(sim.y[i] + (sim.y[i + 1] - sim.y[i]) * k)} mm`);
    put('#sim-power', lit ? `${num(sim.s[i] * 100, 0)} %` : sim.kind[i] === TRAVEL ? 'aus (Eilgang)' : 'aus');
    put('#sim-feed', `${Math.round(sim.f[i]).toLocaleString('de-DE')} mm/min`);
    const mm = sim.burn[i] + (sim.burn[i + 1] - sim.burn[i]) * k;
    put('#sim-burn', mm >= 1000 ? `${num(mm / 1000, 2)} m` : `${num(mm)} mm`);
    put('#sim-line', sim.line[i].toLocaleString('de-DE'));
    const slider = $('#sim-time');
    slider.value = sim.seconds ? (now / sim.seconds) * 1000 : 0;
    slider.setAttribute('aria-valuetext', `${clock(now)} von ${clock(sim.seconds)}`);
    $('#sim-blocks').querySelectorAll('button').forEach((b, j) => b.classList.toggle('active', j === l));
  }

  /** Im nächsten Bild zeichnen – beim Abspielen vorher die Zeit weiterstellen. */
  function request() { if (!frame && sim) frame = requestAnimationFrame(tick); }
  function tick(ms) {
    frame = 0;
    if (!sim) return;
    if (playing) {
      // nach einer Pause (Fenster verdeckt, großes Bild) nicht springen
      if (last) now = Math.min(sim.seconds, now + (Math.min(100, ms - last) / 1000) * rateOf(prefs.speed, sim.seconds));
      last = ms;
      if (now >= sim.seconds) play(false);
    }
    draw();
    if (playing) request();
  }

  function play(on) {
    if (on && now >= sim.seconds) now = 0; // am Ende: von vorn
    playing = on;
    last = 0;
    const b = $('#sim-play');
    b.textContent = on ? '⏸' : '▶';
    b.title = b.ariaLabel = on ? 'Pause (Leertaste)' : 'Abspielen (Leertaste)';
    request();
  }

  function seek(sec) { now = Math.min(sim.seconds, Math.max(0, sec)); request(); }

  /** Zur nächsten oder vorigen einzelnen Bewegung. */
  function step(dir) {
    play(false);
    const { i, k } = locate(sim, now);
    let j = dir > 0 ? i + 1 : k > 0 ? i : i - 1;
    while (j > 0 && j < sim.n && sim.t[j] === now) j += dir; // Bewegungen ohne Dauer überspringen
    seek(sim.t[Math.min(sim.n, Math.max(0, j))]);
  }

  function syncRate() { put('#sim-rate', `= ${Math.round(rateOf(prefs.speed, sim.seconds) * 10) / 10}×`.replace('.', ',')); }

  /** Blöcke der Ebenen und Zeitmarken unter dem Regler. */
  function buildTimeline() {
    const blocks = $('#sim-blocks'), used = new Map();
    blocks.hidden = sim.layers.length < 2;
    blocks.replaceChildren(...sim.layers.map((l) => {
      const from = sim.t[l.from], to = sim.t[l.to], b = document.createElement('button'), dot = document.createElement('i');
      // gleichnamige Ebenen stehen in derselben Reihenfolge wie im Ergebnis
      const same = sim.colors.filter((c) => c.label === l.label), no = used.get(l.label) || 0;
      used.set(l.label, no + 1);
      dot.className = 'swatch-dot';
      dot.style.background = (same[no] || same[0] || { color: '#000' }).color;
      b.type = 'button';
      b.style.flexGrow = Math.max(1e-6, to - from);
      b.title = `${l.label}: ${clock(from)} bis ${clock(to)} – anklicken springt zum Anfang`;
      b.append(dot, l.label);
      b.addEventListener('click', () => seek(from));
      return b;
    }));
    const max = $('#sim-view').clientWidth < 600 ? 4 : 9;
    $('#sim-ticks').replaceChildren(...ticks(sim.seconds, max).map((v) => {
      const e = document.createElement('span');
      e.style.setProperty('--at', sim.seconds ? v / sim.seconds : 0);
      e.textContent = clock(v);
      return e;
    }));
  }

  /**
   * Dialog öffnen. o: { text, stats (von Gcode.build), travel, smax, name, colors: [{ label, color }],
   * parse: (text, { travel, smax }) → Promise (im Worker) }
   */
  async function open(o) {
    const dlg = $('#sim-dialog'), data = await o.parse(o.text, { travel: o.travel, smax: o.smax });
    if (!data.n) throw new Error('Der G-Code enthält keine Bewegung.');
    const p = o.stats.page, b = o.stats.bounds;
    sim = { ...data, ref: reference(data), page: p, box: [Math.min(p[0], b[0]), Math.min(p[1], b[1]), Math.max(p[2], b[2]), Math.max(p[3], b[3])], colors: o.colors || [] };
    view = null; drawn = null; now = 0;
    $('#sim-sub').textContent = `${o.name} · ${num(p[2] - p[0])} × ${num(p[3] - p[1])} mm · Zeit ohne Beschleunigen und Bremsen`;
    if (!dlg.open) dlg.showModal();
    buildTimeline();
    syncRate();
    $('#sim-play').focus();
    play(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /** o: { prefs, save(prefs) } – gemerkte Anzeige-Einstellungen. */
  function bind(o) {
    prefs = { ...DEFAULTS, ...o.prefs };
    savePrefs = () => o.save(prefs);
    const dlg = $('#sim-dialog'), box = $('#sim-view'), speed = $('#sim-speed');
    speed.value = prefs.speed;
    if (!speed.value) speed.value = prefs.speed = DEFAULTS.speed;
    speed.addEventListener('change', () => { prefs.speed = speed.value; savePrefs(); syncRate(); });
    for (const [id, key] of [['#sim-moves', 'moves'], ['#sim-ahead', 'ahead']]) {
      $(id).checked = prefs[key];
      $(id).addEventListener('change', (e) => { prefs[key] = e.target.checked; savePrefs(); drawn = null; request(); });
    }
    const beam = $('#sim-beam');
    beam.value = prefs.beam;
    beam.addEventListener('input', () => {
      const v = Number(beam.value);
      if (!(v >= Number(beam.min) && v <= Number(beam.max))) return; // während der Eingabe
      prefs.beam = v; savePrefs(); drawn = null; request();
    });
    beam.addEventListener('blur', () => { beam.value = prefs.beam; });
    $('#sim-play').addEventListener('click', () => play(!playing));
    $('#sim-start').addEventListener('click', () => seek(0));
    $('#sim-end').addEventListener('click', () => { play(false); seek(sim.seconds); });
    $('#sim-back').addEventListener('click', () => step(-1));
    $('#sim-next').addEventListener('click', () => step(1));
    $('#sim-fit').addEventListener('click', () => { fit(); request(); });
    $('#sim-time').addEventListener('input', (e) => seek((Number(e.target.value) / 1000) * sim.seconds));
    dlg.addEventListener('close', () => { // „close“ kommt verzögert – nicht den schon wieder geöffneten Dialog leeren
      if (dlg.open) return;
      playing = false;
      sim = view = drawn = burn = moves = ahead = image = pixels = null;
    });
    dlg.addEventListener('keydown', (e) => {
      if (!sim || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('select, input[type=number]')) return;
      const jump = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (e.key === ' ' && !e.target.matches('button, input[type=checkbox]')) play(!playing);
      else if (jump && e.shiftKey) step(jump);
      else if (jump) seek(now + (jump * sim.seconds) / 100);
      else if (e.key === 'Home') seek(0);
      else if (e.key === 'End') seek(sim.seconds);
      else return;
      e.preventDefault();
    });

    // Zoomen und Verschieben (Maus, ein und zwei Finger)
    const at = (e) => { const r = box.getBoundingClientRect(); return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr }; };
    const zoomAt = (q, scale, mmX, mmY) => {
      scale = Math.min(400 * dpr, Math.max(0.05, scale));
      view = { scale, ox: q.x - mmX * scale, oy: q.y + mmY * scale };
      drawn = null;
      request();
    };
    const mmAt = (q) => [(q.x - view.ox) / view.scale, (view.oy - q.y) / view.scale];
    box.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (view) { const q = at(e); zoomAt(q, view.scale * Math.exp(-e.deltaY * 0.0015), ...mmAt(q)); }
    }, { passive: false });
    const fingers = new Map();
    let hold = null; // { mm: Punkt unter dem Zeiger bzw. der Fingermitte, d: Fingerabstand, scale }
    const mid = () => {
      const q = [...fingers.values()].slice(0, 2), n = q.length;
      return { x: q.reduce((v, p) => v + p.x, 0) / n, y: q.reduce((v, p) => v + p.y, 0) / n, d: n > 1 ? Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) : 0 };
    };
    const grab = () => { const m = fingers.size ? mid() : null; hold = m && { mm: mmAt(m), d: m.d, scale: view.scale }; box.classList.toggle('dragging', !!hold); };
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !view || e.target.closest('.emb-view-tools')) return;
      try { box.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg – Ziehen geht trotzdem */ }
      fingers.set(e.pointerId, at(e));
      grab();
    });
    box.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId) || !hold || !view) return;
      fingers.set(e.pointerId, at(e));
      const m = mid();
      zoomAt(m, hold.d && m.d ? hold.scale * (m.d / hold.d) : hold.scale, ...hold.mm);
    });
    const release = (e) => { if (fingers.delete(e.pointerId) && view) grab(); };
    box.addEventListener('pointerup', release);
    box.addEventListener('pointercancel', release);
    box.addEventListener('dblclick', (e) => { if (view && !e.target.closest('.emb-view-tools')) { fit(); request(); } });
    new ResizeObserver(() => { if (sim) { buildTimeline(); request(); } }).observe(box);
  }

  return { parse, locate, trace, reference, darkness, clock, ticks, rateOf, Raster, TRAVEL, DARK, BURN, open, bind };
})();

if (typeof module !== 'undefined') module.exports = GcodeSim;
