'use strict';

/**
 * Browser-Brücke: Läuft die Oberfläche nicht in Electron (kein window.api aus preload.js), sondern im
 * Browser – etwa auf dem Handy über die Freigabe im Heimnetz –, baut diese Datei window.api nach.
 * Aufrufe gehen per fetch an den Server im Hauptprozess (src/main/web-server.js), Ereignisse wie der
 * Download-Fortschritt kommen über einen dauerhaft offenen Ereignisstrom.
 *
 * Was nur am PC geht (Dateidialoge, Dateimanager, Drag & Drop), ersetzt die Brücke:
 * Bild öffnen über die Dateiauswahl des Browsers (am Handy auch die Kamera), Export als Download.
 * Updates stößt das Handy am PC an; nach dem Neustart lädt die Seite die neue Oberfläche.
 *
 * Braucht Wire (wire.js) und muss vor allen anderen Skripten laufen.
 */
(() => {
  if (window.api) return; // Electron: preload.js war schon da

  document.documentElement.dataset.web = '1';

  /* ---- Zugangscode: per QR-Code im #-Teil der Adresse, von Hand eingegeben, QR-Code abfotografiert oder aus dem Speicher ---- */
  const TOKEN_KEY = 'pic2laser-web-token';
  /** Eingabe → Code: Striche/Leerzeichen weg, klein; o → 0, i/l → 1 (kommen im Code nicht vor). */
  const normalizeCode = (s) => String(s || '').toLowerCase().replace(/[^0-9a-z]/g, '')
    .replace(/o/g, '0').replace(/[il]/g, '1');
  const validCode = (c) => /^[0-9a-z]{16,128}$/.test(c);
  function storeToken(t) {
    token = t;
    try { localStorage.setItem(TOKEN_KEY, t); } catch { /* privater Modus: nur für diese Seite */ }
  }
  let token = null;
  const fromHash = /[#&]t=([0-9A-Za-z-]{16,160})/.exec(location.hash);
  if (fromHash && validCode(normalizeCode(fromHash[1]))) {
    storeToken(normalizeCode(fromHash[1]));
    history.replaceState(null, '', location.pathname + location.search); // Code nicht in Verlauf/Lesezeichen
  } else {
    try { token = localStorage.getItem(TOKEN_KEY); } catch { /* egal */ }
  }

  // crypto.randomUUID gibt es ohne HTTPS nicht – getRandomValues schon
  const session = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  const headers = () => ({ Authorization: `Bearer ${token}`, 'X-P2L-Session': session });

  /* ---- Hinweis-Leiste (fehlender Code, Verbindung getrennt, anderes Gerät) ---- */
  let banner = null;
  function notice(text, { blocking = false, reload = false, askCode = false } = {}) {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', () => notice(text, { blocking, reload, askCode }), { once: true });
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.className = 'web-notice';
      banner.setAttribute('role', 'alert');
      document.body.append(banner);
    }
    banner.classList.toggle('blocking', blocking);
    banner.replaceChildren();
    const p = document.createElement('p');
    p.textContent = text;
    banner.append(p);
    if (reload) {
      const b = document.createElement('button');
      b.className = 'btn btn-primary';
      b.textContent = 'Neu laden';
      b.addEventListener('click', () => location.reload());
      banner.append(b);
    }
    if (askCode) banner.append(codeForm());
    banner.hidden = false;
    if (askCode) banner.querySelector('input')?.focus();
  }

  /** Eingabefeld für den Zugangscode (steht am PC unter ⚙ → Handy-Zugriff) – oder den QR-Code abfotografieren. */
  function codeForm() {
    const form = document.createElement('form');
    form.className = 'web-code';
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Zugangscode';
    input.autocomplete = 'off';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('aria-label', 'Zugangscode');
    const btn = document.createElement('button');
    btn.type = 'submit';
    btn.className = 'btn btn-primary';
    btn.textContent = 'Verbinden';
    const scan = document.createElement('button');
    scan.type = 'button';
    scan.className = 'btn web-code-scan';
    scan.textContent = '📷 QR-Code fotografieren';
    scan.title = 'Den QR-Code am PC-Bildschirm (⚙ → „Handy-Zugriff“) mit der Kamera aufnehmen';
    const err = document.createElement('p');
    err.className = 'web-code-error';
    form.append(input, btn, scan, err);
    const useCode = (code) => {
      storeToken(code);
      stopped = false;
      notice('Verbinde …', { blocking: true });
      connect();
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = normalizeCode(input.value);
      if (!validCode(code)) {
        err.textContent = 'Der Code hat 20 Zeichen (Ziffern und Buchstaben).';
        return;
      }
      useCode(code);
    });
    scan.addEventListener('click', async () => {
      err.textContent = '';
      const photo = await openImage({ capture: true });
      if (!photo) return;
      scan.disabled = true;
      const label = scan.textContent;
      scan.textContent = 'Lese QR-Code …';
      try {
        const code = await codeFromPhoto(photo.data);
        if (code) useCode(code);
        else err.textContent = 'Im Foto war kein QR-Code von Pic2Laser zu finden. Bitte näher heran, gerade von vorn und ohne Spiegelung noch einmal versuchen – oder den Code abtippen.';
      } catch (e) {
        err.textContent = `Das Foto ließ sich nicht lesen: ${e.message || e}`;
      } finally {
        scan.disabled = false;
        scan.textContent = label;
      }
    });
    return form;
  }

  /* ---- QR-Code aus einem Foto lesen ----
     Ein Live-Kamerabild (getUserMedia, BarcodeDetector) gibt es nur über HTTPS, die Freigabe im Heimnetz
     läuft aber über HTTP. Darum: Foto über die Dateiauswahl (am Handy direkt die Kamera) und den QR-Code
     selbst lesen (vendor/qr-decode.js, erst bei Bedarf geladen). */
  let qrLib = null;
  function loadQrDecoder() {
    qrLib ||= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/qr-decode.js';
      const fail = (msg) => { qrLib = null; s.remove(); reject(new Error(msg)); }; // nächster Versuch lädt neu
      s.onload = () => (window.QrDecode ? resolve(window.QrDecode) : fail('QR-Leser fehlt'));
      s.onerror = () => fail('QR-Leser ließ sich nicht laden');
      document.head.append(s);
    });
    return qrLib;
  }

  /** Zugangscode aus dem Text im QR-Code: Adresse mit #t=…, zur Not der Code allein. */
  function codeFromQrText(text) {
    const m = /[#&]t=([0-9A-Za-z-]{16,160})/.exec(text || '') || /^\s*([0-9A-Za-z-]{16,160})\s*$/.exec(text || '');
    const code = m && normalizeCode(m[1]);
    return code && validCode(code) ? code : null;
  }

  /** Foto (Dateiinhalt) → Zugangscode oder null. Versucht mehrere Größen: Handyfotos sind riesig, der QR-Code darin oft klein. */
  async function codeFromPhoto(bytes) {
    const [{ decodeQR }, img] = await Promise.all([loadQrDecoder(), loadPhoto(bytes)]);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!w0 || !h0) throw new Error('kein Bild');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const tried = new Set();
    for (const max of [1200, 2000, 800, 3000]) {
      const f = Math.min(1, max / Math.max(w0, h0));
      const w = Math.round(w0 * f);
      const h = Math.round(h0 * f);
      if (tried.has(w)) continue;
      tried.add(w);
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(img, 0, 0, w, h);
      let text = null;
      try { text = decodeQR(ctx.getImageData(0, 0, w, h)); } catch { /* in dieser Größe nicht gefunden */ }
      const code = codeFromQrText(text);
      if (code) return code;
      await new Promise((r) => setTimeout(r, 0)); // Oberfläche zwischendurch atmen lassen
    }
    return null;
  }

  function loadPhoto(bytes) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([bytes]));
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bildformat nicht unterstützt')); };
      img.src = url;
    });
  }

  /* ---- Ereignisstrom ---- */
  const listeners = {}; // Kanal → Set(cb)
  const on = (channel, cb) => {
    (listeners[channel] ||= new Set()).add(cb);
    return () => listeners[channel].delete(cb);
  };

  let readyResolve;
  let ready = new Promise((r) => { readyResolve = r; });
  let stopped = false; // Zugangscode falsch oder von anderem Gerät abgelöst – nicht neu verbinden
  let wasConnected = false;
  let connected = false; // Ereignisstrom offen und begrüßt
  let eventsCtrl = null;
  let pageVersion = null; // Version des PCs, als diese Seite geladen wurde (aus dem ersten „web-hello“)
  let updating = false; // PC hat die Installation angenommen (oder Antwort offen): Unterbrechung ist erwartet
  let lastUpdate = null; // letzter Update-Status vom PC (für openPage)
  on('update-state', (s) => { lastUpdate = s; });
  const RELEASES = 'https://github.com/lopelex/pic2laser/'; // wie PAGE_PREFIX in updater.js

  function dispatch(msg) {
    if (msg.channel === 'web-hello') {
      const version = msg.payload?.version || null;
      if (!wasConnected) pageVersion = version;
      // nach einem Neustart des PCs (z. B. Update): andere Version → neue Oberfläche laden
      else if (version && pageVersion && version !== pageVersion) {
        location.reload();
        return;
      }
      wasConnected = true;
      connected = true;
      if (banner) banner.hidden = true; // auch „Verbinde …“ nach der Code-Eingabe
      readyResolve();
      // Update-Status nach dem (Neu-)Verbinden abgleichen – Ereignisse während der Unterbrechung fehlen
      call('update-state').then((s) => {
        // wieder da mit derselben Version: Installiert der PC noch (Wartezeit läuft, beendet sich gleich),
        // weiter warten – sonst wurde nichts installiert (z. B. Auftrag nie angekommen, Austausch gescheitert)
        if (updating && !s?.installing) {
          updating = false;
          notice('Pic2Laser am PC läuft noch in der bisherigen Version – das Update wurde nicht installiert.', { reload: true });
        }
        for (const cb of listeners['update-state'] || []) {
          try { cb(s); } catch (err) { console.error(err); }
        }
      }).catch(() => {});
      return;
    }
    if (msg.channel === 'web-replaced') {
      stopped = true;
      notice('Pic2Laser wird gerade auf einem anderen Gerät benutzt. Hier neu laden, um es zu übernehmen.', { blocking: true, reload: true });
      return;
    }
    if (msg.channel === 'web-token-changed') {
      // am PC wurde ein neuer Zugangscode erzeugt: alten vergessen und nach dem neuen fragen
      stopped = true;
      try { localStorage.removeItem(TOKEN_KEY); } catch { /* egal */ }
      notice('Am PC wurde ein neuer Zugangscode erzeugt. Bitte den neuen Code eingeben oder den QR-Code neu scannen.', { blocking: true, askCode: true });
      return;
    }
    for (const cb of listeners[msg.channel] || []) {
      try { cb(msg.payload); } catch (err) { console.error(err); }
    }
  }

  async function connect() {
    if (!token) {
      stopped = true;
      notice('Zugangscode eingeben: Er steht in Pic2Laser am PC unter ⚙ → „Handy-Zugriff“. Oder dort den QR-Code scannen.', { blocking: true, askCode: true });
      return;
    }
    let res;
    try {
      eventsCtrl = new AbortController();
      res = await fetch('api/events', { method: 'POST', headers: headers(), cache: 'no-store', signal: eventsCtrl.signal });
    } catch {
      return reconnect();
    }
    if (res.status === 401) {
      stopped = true;
      try { localStorage.removeItem(TOKEN_KEY); } catch { /* egal */ }
      notice('Der Zugangscode stimmt nicht oder ist nicht mehr gültig. Bitte den aktuellen Code aus Pic2Laser am PC (⚙ → „Handy-Zugriff“) eingeben oder den QR-Code neu scannen.', { blocking: true, askCode: true });
      return;
    }
    if (!res.ok || !res.body) return reconnect();

    const reader = res.body.getReader();
    let buf = new Uint8Array(0);
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const next = new Uint8Array(buf.length + value.length);
        next.set(buf);
        next.set(value, buf.length);
        buf = next;
        while (buf.length >= 4) {
          const len = new DataView(buf.buffer, buf.byteOffset, 4).getUint32(0, true);
          if (buf.length < 4 + len) break;
          dispatch(Wire.decode(buf.subarray(4, 4 + len)));
          buf = buf.subarray(4 + len);
        }
      }
    } catch { /* Verbindung abgerissen */ }
    reconnect();
  }

  /** Server meldet „nicht verbunden“, obwohl der Strom hier noch offen scheint: abbrechen und neu verbinden. */
  function forceReconnect() {
    if (connected && eventsCtrl) eventsCtrl.abort(); // die Lese-Schleife endet und ruft reconnect()
  }

  function reconnect() {
    connected = false;
    if (stopped) return;
    // bis zur neuen Verbindung warten neue Aufrufe
    ready = new Promise((r) => { readyResolve = r; });
    if (updating) notice('Pic2Laser am PC wird aktualisiert und neu gestartet – verbinde neu …');
    else if (wasConnected) notice('Verbindung zu Pic2Laser am PC unterbrochen – verbinde neu …');
    else notice('Pic2Laser am PC ist nicht erreichbar – läuft die App und ist „Handy-Zugriff“ eingeschaltet?');
    setTimeout(connect, 2000);
  }

  connect();

  /* ---- Aufrufe ---- */
  async function call(channel, ...args) {
    let res;
    for (let attempt = 0; ; attempt++) {
      await ready;
      res = await fetch(`api/${channel}`, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/octet-stream' },
        body: Wire.encode(args),
        cache: 'no-store',
      });
      // 503: Verbindung kurz weg (Bildschirm gesperrt, WLAN gewechselt) – neu verbinden und wiederholen
      if (res.status !== 503 || attempt >= 3) break;
      forceReconnect();
      await new Promise((r) => setTimeout(r, 300));
    }
    if (!res.ok) {
      let message = res.statusText || `Fehler ${res.status}`;
      try { message = (await res.json()).error || message; } catch { /* kein JSON */ }
      if (res.status === 409) {
        stopped = true;
        notice(message, { blocking: true, reload: true });
      }
      throw new Error(message);
    }
    return Wire.decode(await res.arrayBuffer());
  }

  /* ---- Ersatz für Desktop-Funktionen ---- */

  const MIME = {
    svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', bmp: 'image/bmp',
    pes: 'application/octet-stream', dst: 'application/octet-stream', exp: 'application/octet-stream',
    inf: 'application/octet-stream', jef: 'application/octet-stream', vp3: 'application/octet-stream', gcode: 'text/plain',
    zip: 'application/zip',
  };
  const safeName = (name) => String(name || 'bild').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120) || 'bild';

  function download(name, data, ext) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: MIME[ext] || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /* ZIP ohne Kompression: mehrere Formate in einem Download (Browser blockieren Mehrfach-Downloads) */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(entries) { // [{ name, data: Uint8Array }]
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    const d = new Date();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const e of entries) {
      const name = enc.encode(e.name);
      const crc = crc32(e.data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // Namen in UTF-8
      local.setUint16(10, dosTime, true);
      local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, e.data.length, true);
      local.setUint32(22, e.data.length, true);
      local.setUint16(26, name.length, true);
      parts.push(new Uint8Array(local.buffer), name, e.data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint16(12, dosTime, true);
      cen.setUint16(14, dosDate, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, e.data.length, true);
      cen.setUint32(24, e.data.length, true);
      cen.setUint16(28, name.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + e.data.length;
    }
    const cenSize = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, cenSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: MIME.zip });
  }

  const toBytes = (data) => (typeof data === 'string' ? new TextEncoder().encode(data)
    : data instanceof ArrayBuffer ? new Uint8Array(data)
      : new Uint8Array(data.buffer, data.byteOffset, data.byteLength));

  /** Wie export-files: alle Formate auf einmal – eine Datei direkt, mehrere als ZIP. */
  function exportFiles({ baseName, files }) {
    if (!files || !files.length) return null;
    const stem = safeName(baseName);
    if (files.length === 1) {
      const f = files[0];
      const name = `${stem}.${f.ext}`;
      download(name, toBytes(f.data), f.ext);
      return [name];
    }
    const names = files.map((f) => `${stem}.${f.ext}`);
    download(`${stem}.zip`, zip(files.map((f, i) => ({ name: names[i], data: toBytes(f.data) }))));
    return names;
  }

  /** Bild öffnen über die Dateiauswahl; capture: am Handy direkt die Kamera. */
  function openImage({ capture = false } = {}) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (capture) input.setAttribute('capture', 'environment');
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        resolve(file ? { name: file.name || 'Foto.jpg', data: new Uint8Array(await file.arrayBuffer()) } : null);
      }, { once: true });
      input.addEventListener('cancel', () => resolve(null), { once: true });
      // ältere Browser (iOS-Safari vor 16.4, manche Android-WebViews) melden „Abbrechen“ nicht: Kommt der
      // Fokus zurück und ist nach einigen Sekunden keine Datei gewählt, gilt die Auswahl als abgebrochen.
      // Nur dort – sonst könnte ein großes Kamerafoto, dessen change-Ereignis später kommt, verloren gehen.
      if (!('oncancel' in input)) {
        window.addEventListener('focus', () => setTimeout(() => {
          if (!input.files || !input.files.length) resolve(null);
        }, 4000), { once: true });
      }
      // im Dokument (unsichtbar): manche Safari-Versionen öffnen den Dialog sonst nicht
      input.hidden = true;
      document.body.append(input);
      const cleanup = () => setTimeout(() => input.remove(), 0);
      input.addEventListener('change', cleanup, { once: true });
      input.addEventListener('cancel', cleanup, { once: true });
      input.click();
    });
  }

  const noop = () => {};

  window.api = {
    isWeb: true,
    // erfüllt, sobald die Verbindung mit gültigem Zugangscode steht (z. B. erst dann die Einführungstour)
    whenConnected: () => ready,
    version: () => call('app-version'),
    manual: () => call('manual-read'),
    update: {
      state: () => call('update-state').then((s) => { lastUpdate = s; return s; }),
      check: () => call('update-check'),
      download: () => call('update-download'),
      cancel: () => call('update-cancel'),
      async install() {
        // „updating“ erst, wenn der PC angenommen hat (oder die Antwort abriss) – nicht schon während der Anfrage:
        // lehnt der PC ab, war die Unterbrechung kein Update
        try {
          const r = await call('update-install');
          if (r?.quitting) updating = true;
          return r;
        } catch (err) {
          if (!(err instanceof TypeError)) throw err;
          // Netzwerkfehler: Ob der PC den Auftrag bekommen hat, ist offen. Neu verbinden – „web-hello“ klärt es:
          // neue Version → Seite neu laden; dieselbe und der PC installiert nicht → „nicht installiert“
          updating = true;
          forceReconnect();
          return { quitting: true };
        }
      },
      // die Release-Seite im Browser des Handys öffnen (nicht am PC); synchron, sonst blockt iOS das Fenster
      openPage() {
        const url = lastUpdate?.latest?.pageUrl || '';
        window.open(url.startsWith(RELEASES) ? url : `${RELEASES}releases/latest`, '_blank', 'noopener');
      },
      onRemoteInstall: () => noop,
      onState: (cb) => on('update-state', cb),
    },
    trace: (image, params, lane) => call('trace', image, params, lane),
    system: { profile: () => call('system-profile') },
    perf: {
      status: () => call('perf-status'),
      set: (patch) => call('perf-set', patch),
      clearCache: () => call('perf-cache-clear'),
    },
    presets: {
      list: () => call('presets-list'),
      save: (preset) => call('presets-save', preset),
      remove: (name) => call('presets-delete', name),
    },
    models: {
      status: () => call('model-status'),
      ensure: (id) => call('model-ensure', id),
      remove: (id) => call('model-remove', id),
      run: (id, feeds, outputs) => call('model-run', id, feeds, outputs),
      onProgress: (cb) => on('model-progress', cb),
    },
    fonts: {
      status: () => call('font-status'),
      load: (id) => call('font-load', id),
      remove: (id) => call('font-remove', id),
      onChanged: (cb) => on('fonts-changed', cb),
    },
    openImage,
    cameraAccess: async () => true,
    exportFiles: async (payload) => exportFiles(payload),
    dragPrepare: async () => [],
    dragStart: noop,
    lightburnSend: (payload) => call('lightburn-send', payload),
    cancelAll: () => call('cancel-all'),
    showInFolder: noop,
    history: {
      list: () => call('history-list'),
      save: (entry) => call('history-save', entry),
      load: (id) => call('history-load', id),
      loadResult: (id) => call('history-load-result', id),
      loadPreview: (id) => call('history-load-preview', id),
      duplicate: (id) => call('history-duplicate', id),
      rename: (id, name) => call('history-rename', id, name),
      remove: (id) => call('history-delete', id),
      clear: async () => {
        if (!confirm('Gesamte Historie löschen?\n\nAlle gespeicherten Umwandlungen werden unwiderruflich entfernt.')) return false;
        return call('history-clear');
      },
      exportSvg: async (id) => {
        const { meta, svg } = await call('history-load-result', id);
        const name = `${safeName(meta.name)}.svg`;
        download(name, svg, 'svg');
        return name;
      },
      openFolder: async () => { throw new Error('Im Browser nicht verfügbar'); },
      onChanged: (cb) => on('history-changed', cb),
    },
  };
})();
