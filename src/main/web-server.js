'use strict';

/**
 * Zugriff über den Browser im Heimnetz (z. B. vom Handy).
 *
 * Liefert die Oberfläche (src/renderer) aus und stellt dieselben Endpunkte wie preload.js bereit:
 *   POST /api/<kanal>   Körper: Wire.encode([arg1, arg2, …]) → Antwort: Wire.encode(Ergebnis)
 *                       Fehler: Status 4xx/5xx mit JSON { error }
 *   POST /api/events    Ereignisstrom (model-progress …) als Folge von [4 Byte Länge][Wire-Nachricht]
 *
 * Sicherheit:
 * - Nur Gegenstellen aus privaten Netzen (und vom eigenen Rechner) werden angenommen.
 * - Jeder API-Aufruf braucht den Zugangscode im Header „Authorization: Bearer …“. Der Code kommt per
 *   QR-Code aufs Handy (im #-Teil der Adresse, der nie an einen Server geht).
 * - Keine CORS-Freigaben: Fremde Webseiten können die API nicht aus dem Browser heraus aufrufen.
 * - Ausgeliefert werden nur Dateien unterhalb des Renderer-Ordners mit bekannter Endung.
 * - Nur ein Gerät gleichzeitig: Wer den Ereignisstrom zuletzt öffnet, ist „aktiv“; Aufrufe anderer
 *   Sitzungen lehnt der Server ab (409). Das vorige Gerät bekommt „replaced“.
 *
 * Kein Electron hier drin, damit sich das Modul mit `node --test` prüfen lässt.
 */
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const Wire = require('../renderer/wire.js');

const MAX_BODY = 512 * 1024 * 1024; // Original-Fotos, Tensoren für die KI-Vergrößerung
const SESSION_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const CHANNEL_PATTERN = /^[a-z][a-z0-9-]{0,40}$/;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

/** IPv4-/IPv6-Adresse aus einem privaten Netz oder vom eigenen Rechner? */
function isPrivateAddress(addr) {
  if (typeof addr !== 'string') return false;
  let a = addr.toLowerCase();
  if (a.startsWith('::ffff:')) a = a.slice(7); // IPv4 über IPv6-Socket
  const v4 = a.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [p, q] = [Number(v4[1]), Number(v4[2])];
    return p === 10 || p === 127
      || (p === 172 && q >= 16 && q <= 31)
      || (p === 192 && q === 168)
      || (p === 169 && q === 254);
  }
  if (a === '::1') return true;
  // fc00::/7 (ULA) und fe80::/10 (link-local)
  return /^f[cd][0-9a-f]{0,2}:/.test(a) || /^fe[89ab][0-9a-f]?:/.test(a);
}

/** Adressen dieses Rechners im Heimnetz (für QR-Code und Anzeige), IPv4 zuerst. */
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list || []) {
      if (n.internal || n.family !== 'IPv4' || !isPrivateAddress(n.address)) continue;
      if (n.address.startsWith('169.254.')) continue; // ohne DHCP – vom Handy aus meist nicht erreichbar
      out.push(n.address);
    }
  }
  // 192.168.x.x ist fast immer das WLAN – nach vorn (Docker/VPN liegen oft in 10/8 oder 172.16/12)
  return out.sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')));
}

// Zugangscode, der sich auch abtippen lässt: 20 Zeichen aus Ziffern und Kleinbuchstaben ohne die
// leicht verwechselbaren i, l, o, u (Crockford-Base32) – 100 Bit, im Heimnetz nicht zu erraten.
// Angezeigt in Vierergruppen (abcd-efgh-…); web-api.js entfernt Striche und Leerzeichen beim Eingeben.
const TOKEN_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';
const TOKEN_PATTERN = /^[0-9a-hjkmnp-tv-z]{20}$/;
const newToken = () => Array.from(crypto.randomBytes(20), (b) => TOKEN_ALPHABET[b & 31]).join('');

function tokenMatches(header, token) {
  const m = /^Bearer ([0-9a-z]{16,128})$/.exec(header || '');
  if (!m || !token) return false;
  const a = Buffer.from(m[1]);
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * handlers: { kanal: (event, ...args) => Ergebnis } – dieselben Funktionen wie für ipcMain.handle.
 *   event.sender verhält sich wie webContents (send, isDestroyed), Nachrichten gehen in den Ereignisstrom.
 * staticRoot: Ordner der Oberfläche.
 * onChange(status): Aufruf bei Verbinden/Trennen eines Geräts.
 */
/**
 * onSessionEnd(session): Gerät endgültig weg (abgelöst, Freigabe aus, neuer Code oder nach einem
 * Verbindungsabbruch nicht innerhalb von reconnectGrace ms zurück). main.js bricht dann die
 * Vektorisierungen des Handys ab; KI-Berechnungen laufen im gemeinsamen KI-Prozess zu Ende.
 * version: App-Version, geht mit „web-hello“ ans Gerät (nach einem Update lädt es die Seite neu).
 */
function createWebServer({
  handlers, staticRoot, onChange = () => {}, onSessionEnd = () => {}, log = console,
  maxBody = MAX_BODY, reconnectGrace = 30000, version = null,
}) {
  let server = null;
  let token = null;
  let port = 0;
  let active = null; // { id, address, res, closed }

  const root = path.resolve(staticRoot);

  function status() {
    return {
      running: !!server,
      port,
      token,
      addresses: server ? lanAddresses() : [],
      client: active && !active.closed ? { address: active.address, since: active.since } : null,
    };
  }

  const changed = () => { try { onChange(status()); } catch (err) { log.warn(err); } };

  // Sitzungsende: sofort (abgelöst, gestoppt) oder nach einer Frist – ein Handy mit gesperrtem Bildschirm
  // oder kurz weg aus dem WLAN verbindet mit derselben Sitzung neu und soll seine Arbeit behalten
  let pending = null; // { session, timer }: Verbindung weg, Frist läuft
  const endNow = (session) => { try { onSessionEnd(session); } catch (err) { log.warn(err); } };
  /** Laufende Frist auflösen: kommt dieselbe Sitzung zurück (keep), bleibt ihre Arbeit; sonst sofort beenden. */
  function settlePending({ keep } = {}) {
    if (!pending) return;
    clearTimeout(pending.timer);
    const gone = pending.session;
    pending = null;
    if (gone !== keep) endNow(gone);
  }
  function sessionEnded(session, { now = false } = {}) {
    settlePending({ keep: session }); // eine andere wartende Sitzung ist damit endgültig weg
    if (now) { endNow(session); return; }
    pending = {
      session,
      timer: setTimeout(() => {
        pending = null;
        if (!active || active.id !== session) endNow(session);
      }, reconnectGrace),
    };
  }

  function sendError(res, code, message) {
    if (res.headersSent) { res.destroy(); return; }
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: message }));
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const declared = Number(req.headers['content-length']);
      if (declared > maxBody) { reject(Object.assign(new Error('Anfrage zu groß'), { status: 413 })); return; }
      let chunks = [];
      let size = 0;
      req.on('data', (c) => {
        if (!chunks) return; // zu groß: Rest verwerfen (nicht abbrechen – sonst sieht der Browser nur einen Verbindungsfehler)
        size += c.length;
        if (size > maxBody) {
          chunks = null;
          reject(Object.assign(new Error('Anfrage zu groß'), { status: 413 }));
          return;
        }
        chunks.push(c);
      });
      req.on('end', () => { if (chunks) resolve(Buffer.concat(chunks)); });
      req.on('error', reject);
    });
  }

  /** Nachricht in den Ereignisstrom des aktiven Geräts. */
  function push(client, channel, payload) {
    if (!client || client.closed) return;
    const msg = Wire.encode({ channel, payload });
    const len = Buffer.alloc(4);
    len.writeUInt32LE(msg.length, 0);
    client.res.write(len);
    client.res.write(msg);
  }

  function openEvents(req, res, session) {
    const prev = active;
    const client = { id: session, address: remoteOf(req), res, closed: false, since: Date.now() };
    active = client;
    if (prev && !prev.closed) {
      // dieselbe Sitzung verbindet neu (alter Strom noch nicht als tot erkannt) – kein Gerätewechsel
      if (prev.id !== session) push(prev, 'web-replaced', null);
      prev.closed = true;
      prev.res.end();
    }
    if (prev && prev.id !== session) sessionEnded(prev.id, { now: true });
    settlePending({ keep: session }); // rechtzeitig zurück: Arbeit bleibt; ein anderes Gerät: die alte Sitzung endet
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    push(client, 'web-hello', { session, version });
    // regelmäßig ein Lebenszeichen, damit WLAN-Router und Handy die Verbindung nicht schließen
    const ping = setInterval(() => push(client, 'web-ping', null), 25000);
    const close = () => {
      clearInterval(ping);
      const wasActive = active === client;
      client.closed = true;
      if (!wasActive) return; // abgelöst oder Server gestoppt – schon gemeldet
      active = null;
      sessionEnded(client.id);
      changed();
    };
    res.on('error', () => {}); // Schreiben nach Verbindungsabbruch
    req.on('close', close);
    res.on('close', close);
    changed();
  }

  /** Gegenüber von event.sender (webContents) für die Handler. */
  function senderFor(session) {
    return {
      isDestroyed: () => !active || active.closed || active.id !== session,
      send: (channel, payload) => { if (active && active.id === session) push(active, channel, payload); },
    };
  }

  async function handleApi(req, res, name) {
    if (req.method !== 'POST') return sendError(res, 405, 'Nur POST');
    if (!tokenMatches(req.headers.authorization, token)) return sendError(res, 401, 'Zugangscode fehlt oder ist falsch');
    const session = String(req.headers['x-p2l-session'] || '');
    if (!SESSION_PATTERN.test(session)) return sendError(res, 400, 'Sitzung fehlt');

    if (name === 'events') return openEvents(req, res, session);
    // kein Ereignisstrom offen (z. B. kurz nach einem Verbindungsabbruch): neu verbinden und wiederholen
    if (!active || active.closed) return sendError(res, 503, 'Nicht verbunden – verbinde neu …');
    if (active.id !== session) {
      return sendError(res, 409, 'Ein anderes Gerät ist verbunden. Seite neu laden, um es zu übernehmen.');
    }
    if (!CHANNEL_PATTERN.test(name) || !Object.hasOwn(handlers, name)) return sendError(res, 404, `Unbekannter Kanal: ${name}`);

    let args;
    try {
      args = Wire.decode(await readBody(req));
      if (!Array.isArray(args)) throw new Error('Argumente fehlen');
    } catch (err) {
      return sendError(res, err.status || 400, err.message);
    }
    try {
      const result = await handlers[name]({ sender: senderFor(session), web: true }, ...args);
      const body = Wire.encode(result);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': body.length });
      res.end(body);
    } catch (err) {
      sendError(res, 500, String(err && err.message ? err.message : err));
    }
  }

  async function handleStatic(req, res, urlPath) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendError(res, 405, 'Nur GET');
    let rel;
    try { rel = decodeURIComponent(urlPath); } catch { return sendError(res, 400, 'Ungültiger Pfad'); }
    if (rel === '/' || rel === '') rel = '/index.html';
    if (rel.includes('\0')) return sendError(res, 400, 'Ungültiger Pfad');
    const file = path.resolve(root, `.${rel}`);
    if (!file.startsWith(root + path.sep)) return sendError(res, 404, 'Nicht gefunden');
    const type = MIME[path.extname(file).toLowerCase()];
    if (!type) return sendError(res, 404, 'Nicht gefunden');
    let data;
    try { data = await fs.readFile(file); } catch { return sendError(res, 404, 'Nicht gefunden'); }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : data);
  }

  function remoteOf(req) {
    const a = req.socket.remoteAddress || '';
    return a.startsWith('::ffff:') ? a.slice(7) : a;
  }

  function onRequest(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    if (!isPrivateAddress(req.socket.remoteAddress)) {
      req.socket.destroy();
      return;
    }
    const urlPath = (req.url || '/').split('?')[0];
    const api = /^\/api\/([^/]+)$/.exec(urlPath);
    const done = api ? handleApi(req, res, api[1]) : handleStatic(req, res, urlPath);
    Promise.resolve(done).catch((err) => {
      log.warn('Web-Zugriff:', err);
      sendError(res, 500, 'Interner Fehler');
    });
  }

  /** Startet den Server (Port belegt → freier Port). Rückgabe: status(). */
  async function start({ port: wanted = 0, token: savedToken } = {}) {
    if (server) return status();
    // gespeicherter Code in älterer Form (lang, nicht abtippbar) → neuer Code
    token = savedToken && TOKEN_PATTERN.test(savedToken) ? savedToken : newToken();
    const srv = http.createServer(onRequest);
    srv.requestTimeout = 0; // KI-Berechnungen können Minuten dauern
    srv.headersTimeout = 30000;
    const listen = (p) => new Promise((resolve, reject) => {
      const onErr = (err) => { srv.off('listening', onOk); reject(err); };
      const onOk = () => { srv.off('error', onErr); resolve(); };
      srv.once('error', onErr);
      srv.once('listening', onOk);
      srv.listen(p); // ohne Host: alle Schnittstellen (IPv6 und IPv4)
    });
    try {
      await listen(wanted);
    } catch (err) {
      if (err.code !== 'EADDRINUSE' || !wanted) throw err;
      await listen(0);
    }
    server = srv;
    port = srv.address().port;
    changed();
    return status();
  }

  async function stop() {
    if (!server) return status();
    const srv = server;
    server = null;
    if (active) {
      const gone = active;
      active.closed = true;
      active.res.end();
      active = null;
      sessionEnded(gone.id, { now: true });
    } else {
      settlePending(); // Freigabe aus: auch ein gerade getrenntes Gerät ist endgültig weg
    }
    await new Promise((resolve) => {
      srv.close(() => resolve());
      srv.closeAllConnections?.();
    });
    port = 0;
    changed();
    return status();
  }

  /** Neuer Zugangscode: das verbundene Gerät wird getrennt und muss den neuen QR-Code scannen. */
  function rotateToken() {
    token = newToken();
    if (active) {
      const gone = active;
      push(active, 'web-token-changed', null); // das Handy fragt nach dem neuen Code (nicht „anderes Gerät“)
      active.closed = true;
      active.res.end();
      active = null;
      sessionEnded(gone.id, { now: true });
    }
    changed();
    return status();
  }

  /** Ereignis an das verbundene Gerät (z. B. „history-changed“, wenn am PC gespeichert wurde). */
  function send(channel, payload) {
    if (active && !active.closed) push(active, channel, payload);
  }

  return { start, stop, status, rotateToken, send };
}

module.exports = { createWebServer, isPrivateAddress, lanAddresses, tokenMatches, TOKEN_PATTERN };
