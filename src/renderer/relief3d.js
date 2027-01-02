'use strict';

/**
 * Drehbare 3D-Ansicht des Reliefs (WebGL 2, ohne Bibliothek).
 *
 * Oberer Teil: reine Rechenfunktionen auf einem Höhengitter (laufen auch in den Node-Tests).
 * Unterer Teil: create(canvas) zeichnet zwei Ansichten:
 *   Gravur – genau die Graustufen des Ergebnisses als Platte aus Holz
 *   Foto   – das Foto auf der Tiefenkarte, wahlweise in zwei Ebenen (Motiv vor ergänztem Hintergrund)
 */
const Relief3D = (() => {
  /* ---------------------------------------------------------------- */
  /* Höhengitter                                                      */
  /* ---------------------------------------------------------------- */

  /** Gittergröße mit höchstens maxSide Punkten an der längeren Seite. */
  function gridSize(w, h, maxSide) {
    const sc = Math.min(1, maxSide / Math.max(w, h));
    return { gw: Math.max(2, Math.round(w * sc)), gh: Math.max(2, Math.round(h * sc)) };
  }

  /**
   * Werte 0–255 auf das Gitter mitteln (0–1). Der Mittelwert vieler Pixel liegt zwischen den
   * 256 Stufen – die Fläche bekommt dadurch weniger Treppen. step = Abstand der Werte (RGBA: 4).
   */
  function sampleGrid(data, w, h, gw, gh, step = 1) {
    const out = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      const y0 = Math.floor((y * h) / gh), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / gh));
      for (let x = 0; x < gw; x++) {
        const x0 = Math.floor((x * w) / gw), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / gw));
        let sum = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) sum += data[(yy * w + xx) * step];
        out[y * gw + x] = sum / ((y1 - y0) * (x1 - x0)) / 255;
      }
    }
    return out;
  }

  /** Mittelwert-Filter mit Radius r (laufende Summe), am Rand nur über vorhandene Punkte. */
  function blur(src, w, h, r, passes = 1) {
    let a = Float32Array.from(src);
    const line = (from, to, start, step, n) => {
      let sum = 0, cnt = 0;
      for (let k = 0; k < Math.min(n, r); k++) { sum += from[start + k * step]; cnt++; }
      for (let k = 0; k < n; k++) {
        if (k + r < n) { sum += from[start + (k + r) * step]; cnt++; }
        if (k - r - 1 >= 0) { sum -= from[start + (k - r - 1) * step]; cnt--; }
        to[start + k * step] = sum / cnt;
      }
    };
    for (let p = 0; p < passes; p++) {
      const b = new Float32Array(w * h), c = new Float32Array(w * h);
      for (let y = 0; y < h; y++) line(a, b, y * w, 1, w);
      for (let x = 0; x < w; x++) line(b, c, x, w, h);
      a = c;
    }
    return a;
  }

  /** Maske (0/1) um r Punkte wachsen bzw. schrumpfen lassen (quadratisch). */
  function grow(mask, w, h, r) {
    const pass = (src, count, len, stride, step) => {
      const out = new Uint8Array(w * h);
      for (let j = 0; j < count; j++) {
        let last = -Infinity;
        for (let k = 0; k < len + r; k++) {
          if (k < len && src[j * stride + k * step]) last = k;
          const at = k - r;
          if (at >= 0 && last >= at - r) out[j * stride + at * step] = 1;
        }
      }
      return out;
    };
    return pass(pass(mask, h, w, w, 1), w, h, 1, w);
  }
  const shrink = (mask, w, h, r) => grow(mask.map((v) => (v ? 0 : 1)), w, h, r).map((v) => (v ? 0 : 1));

  /** Kleine lose Flecken entfernen: nur Teile behalten, die mind. share der größten Fläche haben. */
  function keepLarge(mask, w, h, share = 0.05) {
    const id = new Int32Array(w * h), size = [0], stack = [];
    for (let s = 0; s < mask.length; s++) {
      if (!mask[s] || id[s]) continue;
      const n = size.length;
      let cnt = 0;
      id[s] = n;
      stack.push(s);
      while (stack.length) {
        const i = stack.pop(), x = i % w;
        cnt++;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j >= 0 && j < mask.length && mask[j] && !id[j]) { id[j] = n; stack.push(j); }
        }
      }
      size.push(cnt);
    }
    const min = size.reduce((a, b) => Math.max(a, b), 0) * share;
    return mask.map((v, i) => (v && size[id[i]] >= min ? 1 : 0));
  }

  /**
   * Werte aus bekannten Punkten (known = 1) in die Lücken fortsetzen: schrittweise verkleinern
   * (nur Bekanntes mitteln) und beim Vergrößern die Lücken aus der gröberen Stufe füllen.
   */
  function fillGaps(v, known, w, h) {
    if (w < 2 || h < 2) return v;
    const w2 = (w + 1) >> 1, h2 = (h + 1) >> 1;
    const sum = new Float32Array(w2 * h2), wt = new Float32Array(w2 * h2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, j = (y >> 1) * w2 + (x >> 1);
        sum[j] += v[i] * known[i];
        wt[j] += known[i];
      }
    }
    for (let j = 0; j < sum.length; j++) if (wt[j] > 0) { sum[j] /= wt[j]; wt[j] = Math.min(1, wt[j]); }
    const low = fillGaps(sum, wt, w2, h2);
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const fy = Math.min(h2 - 1, Math.max(0, y / 2 - 0.25)), y0 = fy | 0, y1 = Math.min(h2 - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (known[i] >= 1) { out[i] = v[i]; continue; }
        const fx = Math.min(w2 - 1, Math.max(0, x / 2 - 0.25)), x0 = fx | 0, x1 = Math.min(w2 - 1, x0 + 1), tx = fx - x0;
        const up = (low[y0 * w2 + x0] * (1 - tx) + low[y0 * w2 + x1] * tx) * (1 - ty)
          + (low[y1 * w2 + x0] * (1 - tx) + low[y1 * w2 + x1] * tx) * ty;
        out[i] = v[i] * known[i] + up * (1 - known[i]);
      }
    }
    return out;
  }

  /** Ausgleichsgerade to ≈ a · from + b über alle Punkte mit use = 1 (zu wenige oder gleichförmig: null). */
  function fitLine(from, to, use) {
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < from.length; i++) {
      if (!use[i]) continue;
      n++; sx += from[i]; sy += to[i]; sxx += from[i] * from[i]; sxy += from[i] * to[i];
    }
    const det = n * sxx - sx * sx;
    if (n < 16 || det < 1e-6 * n * n) return null;
    const a = (n * sxy - sx * sy) / det;
    return a > 0 ? { a, b: (sy - a * sx) / n } : null; // negativ: passt nicht zusammen
  }

  /** Motiv und Lücke aus der Deckkraft der Maske (0–1) auf dem Gitter. */
  function splitMask(alpha, gw, gh) {
    const subject = keepLarge(Uint8Array.from(alpha, (v) => (v > 0.04 ? 1 : 0)), gw, gh);
    return { subject, hole: grow(subject, gw, gh, Math.max(2, Math.round(Math.max(gw, gh) * 0.012))) };
  }

  /**
   * Zwei Höhenebenen: Motiv (Rand verworfen und von innen fortgesetzt, sonst klebt dort die Tiefe des
   * Hintergrunds) und Hintergrund (in der Lücke die Tiefe des ergänzten Bildes, an die Umgebung angepasst).
   */
  function layers(z, zFilled, alpha, hole, gw, gh) {
    const solid = Uint8Array.from(alpha, (v) => (v > 0.9 ? 1 : 0));
    let inner = shrink(solid, gw, gh, Math.max(1, Math.round(Math.max(gw, gh) / 130)));
    if (!inner.some((v) => v)) inner = solid;
    const outside = Float32Array.from(hole, (v) => (v ? 0 : 1));
    const front = inner.some((v) => v) ? fillGaps(z, Float32Array.from(inner), gw, gh) : Float32Array.from(z);
    const line = zFilled && fitLine(zFilled, z, outside);
    const guess = line ? zFilled.map((v) => line.a * v + line.b) : new Float32Array(gw * gh);
    // Rest zur Umgebung glatt in die Lücke fortsetzen: kein Absatz am Rand der Lücke
    const rest = outside.some((v) => v) ? fillGaps(z.map((v, i) => v - guess[i]), outside, gw, gh) : new Float32Array(gw * gh);
    const back = z.map((v, i) => (hole[i] ? Math.min(1, Math.max(0, guess[i] + rest[i])) : v));
    return { front, back };
  }

  /** Eckpunkte (u, v, z, nx, ny) des Gitters; nx/ny = Steigung je Bildlänge (längere Seite = 1). */
  function vertices(z, gw, gh) {
    const out = new Float32Array(gw * gh * 5), scale = Math.max(gw, gh) - 1;
    for (let y = 0, o = 0; y < gh; y++) {
      const ya = Math.max(0, y - 1), yb = Math.min(gh - 1, y + 1);
      for (let x = 0; x < gw; x++) {
        const xa = Math.max(0, x - 1), xb = Math.min(gw - 1, x + 1);
        out[o++] = x / (gw - 1);
        out[o++] = y / (gh - 1);
        out[o++] = z[y * gw + x];
        out[o++] = (-(z[y * gw + xb] - z[y * gw + xa]) * scale) / (xb - xa);
        out[o++] = ((z[yb * gw + x] - z[ya * gw + x]) * scale) / (yb - ya);
      }
    }
    return out;
  }

  /** Dreiecke des Gitters; keep (optional): nur Felder mit mindestens einem Punkt der Maske. */
  function triangles(gw, gh, keep = null) {
    const out = new Uint32Array((gw - 1) * (gh - 1) * 6);
    let o = 0;
    for (let y = 0; y < gh - 1; y++) {
      for (let x = 0; x < gw - 1; x++) {
        const i = y * gw + x;
        if (keep && !(keep[i] || keep[i + 1] || keep[i + gw] || keep[i + gw + 1])) continue;
        out[o++] = i; out[o++] = i + gw; out[o++] = i + 1;
        out[o++] = i + 1; out[o++] = i + gw; out[o++] = i + gw + 1;
      }
    }
    return out.subarray(0, o);
  }

  /** Seitenwände der Platte rundum: je Randpunkt oben z und unten (z = −1, im Shader die Unterkante). */
  function skirt(z, gw, gh) {
    const ring = [];
    for (let x = 0; x < gw; x++) ring.push([x, 0, 0, 1]);
    for (let y = 0; y < gh; y++) ring.push([gw - 1, y, 1, 0]);
    for (let x = gw - 1; x >= 0; x--) ring.push([x, gh - 1, 0, -1]);
    for (let y = gh - 1; y >= 0; y--) ring.push([0, y, -1, 0]);
    const v = new Float32Array(ring.length * 10), idx = new Uint32Array(ring.length * 6);
    ring.forEach(([x, y, nx, ny], k) => {
      v.set([x / (gw - 1), y / (gh - 1), z[y * gw + x], nx, ny, x / (gw - 1), y / (gh - 1), -1, nx, ny], k * 10);
      const a = k * 2, b = ((k + 1) % ring.length) * 2;
      idx.set([a, a + 1, b, b, a + 1, b + 1], k * 6);
    });
    return { v, idx };
  }

  /* ---------------------------------------------------------------- */
  /* WebGL                                                            */
  /* ---------------------------------------------------------------- */

  const LIMIT = { yaw: 60, pitch: 45, zoomMin: 0.5, zoomMax: 6 };
  /** Kleinstes Rechteck um alle sichtbaren Pixel (RGBA) oder null, wenn nichts zu sehen ist. */
  function bounds(rgba, w, h, min = 8) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0, i = y * w * 4 + 3; x < w; x++, i += 4) {
        if (rgba[i] <= min) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  const CAM = 2.6; // Abstand der Kamera (längere Bildseite = 1)

  const VERT = `#version 300 es
  layout(location=0) in vec2 uv; layout(location=1) in float z; layout(location=2) in vec2 slope;
  uniform vec2 size, pan, rot; uniform float depth, base, aspect, focus, photo, side;
  out vec2 vUv; out vec3 vN; out float vZ;
  void main() {
    vUv = uv; vZ = max(z, 0.);
    // Gravur: Oberkante bei 0, tiefste Stelle bei -depth, darunter die Platte; Foto: Mitte bei 0
    float h = photo > .5 ? (z - .5) * depth : (z < 0. ? -depth - base : (z - 1.) * depth);
    vec3 p = vec3((uv.x - .5) * size.x, (.5 - uv.y) * size.y, h);
    if (photo > .5) p.xy *= (${CAM.toFixed(1)} - h) / ${CAM.toFixed(1)}; // von vorn genau das Foto
    else p.z += (depth + base) * .5;
    vec3 n = side > .5 ? vec3(slope, 0.) : normalize(vec3(slope * depth, 1.));
    float a = cos(rot.x), b = sin(rot.x), c = cos(rot.y), d = sin(rot.y);
    p = vec3(a * p.x + b * p.z, p.y, a * p.z - b * p.x); p = vec3(p.x, c * p.y - d * p.z, d * p.y + c * p.z);
    n = vec3(a * n.x + b * n.z, n.y, a * n.z - b * n.x); vN = vec3(n.x, c * n.y - d * n.z, d * n.y + c * n.z);
    float w = ${CAM.toFixed(1)} - p.z;
    gl_Position = vec4(p.x * focus / aspect + pan.x * w, p.y * focus + pan.y * w, 1.1667 * w - 1.0833, w);
  }`;
  const FRAG = `#version 300 es
  precision highp float;
  in vec2 vUv; in vec3 vN; in float vZ;
  uniform sampler2D tex; uniform vec3 light; uniform float photo;
  out vec4 color;
  void main() {
    if (photo > .5) { color = texture(tex, vUv); if (color.a < .02) discard; return; }
    vec3 wood = mix(vec3(.52, .35, .21), vec3(.86, .69, .48), smoothstep(0., 1., vZ)); // tief = dunkler
    color = vec4(min(wood * (.34 + .86 * max(0., dot(normalize(vN), light))), 1.), 1.);
  }`;

  /**
   * Zeichner für ein Canvas; null, wenn WebGL 2 fehlt.
   * setRelief / setPhoto legen die Daten fest, set ändert Blickwinkel und Darstellung.
   */
  function create(canvas, { onView = null } = {}) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) return null;
    const view = { mode: 'relief', yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, depth: 0.1, light: 135 };
    const data = { relief: null, photo: null }; // zum Wiederaufbau nach verlorenem WebGL-Kontext
    let prog = null, loc = {}, sets = {}, frame = 0;

    function setup() {
      prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(prog, sh);
        gl.deleteShader(sh);
      }
      gl.linkProgram(prog);
      loc = {};
      for (const n of ['size', 'pan', 'rot', 'depth', 'base', 'aspect', 'focus', 'photo', 'side', 'tex', 'light']) loc[n] = gl.getUniformLocation(prog, n);
      sets = {};
    }

    function part(v, idx, image = null, side = 0) {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      [[2, 0], [1, 8], [2, 12]].forEach(([n, off], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, 20, off);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      let tex = null;
      if (image) {
        tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      return { vao, vb, ib, tex, n: idx.length, side };
    }

    function free(name) {
      for (const p of (sets[name] || { parts: [] }).parts) {
        gl.deleteVertexArray(p.vao);
        gl.deleteBuffer(p.vb);
        gl.deleteBuffer(p.ib);
        if (p.tex) gl.deleteTexture(p.tex);
      }
      delete sets[name];
    }

    /** Ergebnis als Platte: z = Höhe 0–1 auf dem Gitter, w/h = Seitenverhältnis. */
    function setRelief(d) {
      free('relief');
      data.relief = d;
      if (d) {
        const wall = skirt(d.z, d.gw, d.gh);
        sets.relief = { w: d.w, h: d.h, parts: [part(vertices(d.z, d.gw, d.gh), triangles(d.gw, d.gh)), part(wall.v, wall.idx, null, 1)] };
      }
      draw();
    }

    /** Foto: Ebenen von hinten nach vorn, je { z, image, keep }. */
    function setPhoto(d) {
      free('photo');
      data.photo = d;
      if (d) sets.photo = { w: d.w, h: d.h, parts: d.layers.map((l) => part(vertices(l.z, d.gw, d.gh), triangles(d.gw, d.gh, l.keep), l.image)) };
      draw();
    }

    /** Zeichnen; scale = Pixel je CSS-Pixel (ohne Angabe die Auflösung des Bildschirms). */
    function paint(scale = 0) {
      frame = 0;
      if (gl.isContextLost()) return;
      const r = scale || Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(canvas.clientWidth * r), ch = Math.round(canvas.clientHeight * r);
      if (!cw || !ch) return;
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      gl.viewport(0, 0, cw, ch);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const set = sets[view.mode];
      if (!set) return;
      const long = Math.max(set.w, set.h), sw = set.w / long, sh = set.h / long, aspect = cw / ch;
      gl.useProgram(prog);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const rad = Math.PI / 180, la = view.light * rad;
      gl.uniform2f(loc.size, sw, sh);
      gl.uniform2f(loc.pan, view.panX, view.panY);
      gl.uniform2f(loc.rot, view.yaw * rad, view.pitch * rad);
      gl.uniform1f(loc.depth, view.depth);
      gl.uniform1f(loc.base, Math.max(0.02, view.depth * 0.25));
      gl.uniform1f(loc.aspect, aspect);
      gl.uniform1f(loc.focus, 2 * CAM * 0.88 * Math.min(aspect / sw, 1 / sh) * view.zoom);
      gl.uniform1f(loc.photo, view.mode === 'photo' ? 1 : 0);
      gl.uniform3f(loc.light, Math.cos(la) * 0.72, Math.sin(la) * 0.72, 0.694);
      gl.uniform1i(loc.tex, 0);
      gl.activeTexture(gl.TEXTURE0);
      for (const p of set.parts) {
        gl.uniform1f(loc.side, p.side);
        gl.bindTexture(gl.TEXTURE_2D, p.tex);
        gl.bindVertexArray(p.vao);
        gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
    }
    const draw = () => { if (!frame) frame = requestAnimationFrame(() => paint()); };

    /**
     * Die gezeigte Ansicht als Bild: Foto in seiner eigenen Auflösung (längere Seite höchstens maxSide),
     * auf den sichtbaren Inhalt beschnitten, daneben durchsichtig. share = Breite im Verhältnis zum ganzen
     * Foto von vorn (unabhängig vom Zoom). null, wenn nichts zu sehen ist.
     */
    function snapshot(maxSide = 2048) {
      const set = sets[view.mode], cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!set || !cw || !ch || gl.isContextLost()) return null;
      const long = Math.max(set.w, set.h);
      const shown = 0.88 * view.zoom * Math.min((cw * long) / set.w, (ch * long) / set.h); // längere Seite in CSS-Pixeln
      const limit = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      const scale = Math.min(Math.min(maxSide, long) / shown, limit / Math.max(cw, ch));
      paint(scale);
      const full = new OffscreenCanvas(canvas.width, canvas.height), ctx = full.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0); // sofort lesen: der Puffer gilt nur bis zum nächsten Bild
      draw(); // wieder in Bildschirmgröße
      const b = bounds(ctx.getImageData(0, 0, full.width, full.height).data, full.width, full.height);
      if (!b) return null;
      const out = new OffscreenCanvas(b.w, b.h);
      out.getContext('2d').drawImage(full, -b.x, -b.y);
      return { image: out, share: (b.w * long) / (shown * scale * set.w) };
    }

    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    function set(patch) {
      Object.assign(view, patch);
      view.yaw = clamp(view.yaw, -LIMIT.yaw, LIMIT.yaw);
      view.pitch = clamp(view.pitch, -LIMIT.pitch, LIMIT.pitch);
      view.zoom = clamp(view.zoom, LIMIT.zoomMin, LIMIT.zoomMax);
      view.panX = clamp(view.panX, -view.zoom, view.zoom);
      view.panY = clamp(view.panY, -view.zoom, view.zoom);
      draw();
      if (onView) onView(view);
    }
    const reset = () => set({ yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 });

    // Drehen: linke Taste bzw. ein Finger; verschieben: mittlere/rechte Taste, Shift oder zwei Finger
    const ptr = new Map();
    let pinch = null;
    const mid = () => {
      const [a, b] = [...ptr.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 1) e.preventDefault(); // kein Auto-Scroll-Modus
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey });
      canvas.setPointerCapture(e.pointerId);
      pinch = ptr.size === 2 ? mid() : null;
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = ptr.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      const panBy = (x, y) => ({ panX: view.panX + (2 * x) / canvas.clientWidth, panY: view.panY - (2 * y) / canvas.clientHeight });
      if (ptr.size === 2 && pinch) {
        const m = mid();
        set({ ...panBy(m.x - pinch.x, m.y - pinch.y), zoom: pinch.d ? (view.zoom * m.d) / pinch.d : view.zoom });
        pinch = m;
      } else if (ptr.size === 1) set(p.pan ? panBy(dx, dy) : { yaw: view.yaw + dx * 0.25, pitch: view.pitch + dy * 0.25 });
    });
    const up = (e) => { ptr.delete(e.pointerId); pinch = null; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('dblclick', reset);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      set({ zoom: view.zoom * Math.exp(-delta * (e.ctrlKey && Math.abs(delta) < 50 ? 0.01 : 0.0015)) });
    }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: { yaw: view.yaw - 5 }, ArrowRight: { yaw: view.yaw + 5 }, ArrowUp: { pitch: view.pitch - 5 }, ArrowDown: { pitch: view.pitch + 5 },
        '+': { zoom: view.zoom * 1.2 }, '-': { zoom: view.zoom / 1.2 } }[e.key];
      if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      set(step);
    });
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      setup();
      setRelief(data.relief);
      setPhoto(data.photo);
    });
    new ResizeObserver(draw).observe(canvas);

    setup();
    return { set, reset, setRelief, setPhoto, draw, snapshot, view };
  }

  return { gridSize, sampleGrid, blur, grow, shrink, keepLarge, fillGaps, fitLine, splitMask, layers, vertices, triangles, skirt, bounds, create, LIMIT };
})();

if (typeof module !== 'undefined') module.exports = Relief3D;
