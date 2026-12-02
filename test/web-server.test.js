'use strict';

/**
 * Handy-Zugriff: Übertragungsformat (wire.js) und Server (web-server.js) ohne Electron.
 * Der Server läuft auf einem freien Port; Anfragen kommen von 127.0.0.1 (gilt als privat).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const Wire = require('../src/renderer/wire.js');
const { createWebServer, isPrivateAddress, tokenMatches, TOKEN_PATTERN } = require('../src/main/web-server.js');

/* ---- Übertragungsformat ---- */

test('Wire: Typed Arrays, Buffer, Sonderwerte und Verschachtelung', () => {
  const value = {
    bits: new Uint8Array([1, 0, 1]),
    tensor: { data: new Float32Array([0.5, -1, 3.25]), dims: [1, 3] },
    node: Buffer.from('PNG'),
    raw: new ArrayBuffer(5),
    part: new Int16Array([7, 8, 9, 10]).subarray(1, 3),
    big: new BigInt64Array([2n ** 40n]),
    nums: [NaN, Infinity, -Infinity, 1],
    text: 'Grüße ✓',
    nil: null,
  };
  const r = Wire.decode(Wire.encode(value));
  assert.deepEqual(Array.from(r.bits), [1, 0, 1]);
  assert.ok(r.tensor.data instanceof Float32Array);
  assert.deepEqual(Array.from(r.tensor.data), [0.5, -1, 3.25]);
  assert.deepEqual(r.tensor.dims, [1, 3]);
  assert.ok(r.node instanceof Uint8Array);
  assert.equal(Buffer.from(r.node).toString(), 'PNG');
  assert.ok(r.raw instanceof ArrayBuffer);
  assert.equal(r.raw.byteLength, 5);
  assert.ok(r.part instanceof Int16Array);
  assert.deepEqual(Array.from(r.part), [8, 9]);
  assert.equal(r.big[0], 2n ** 40n);
  assert.ok(Number.isNaN(r.nums[0]));
  assert.deepEqual(r.nums.slice(1), [Infinity, -Infinity, 1]);
  assert.equal(r.text, 'Grüße ✓');
  assert.equal(r.nil, null);
});

test('Wire: Einzelwerte und undefined', () => {
  assert.equal(Wire.decode(Wire.encode(undefined)), null);
  assert.equal(Wire.decode(Wire.encode('x')), 'x');
  assert.deepEqual(Wire.decode(Wire.encode([1, undefined])), [1, null]);
  assert.deepEqual(Array.from(Wire.decode(Wire.encode(new Float64Array([1.5])))), [1.5]);
});

test('Wire: kaputte Daten werfen statt falsch zu lesen', () => {
  const good = Wire.encode({ a: new Uint8Array(16) });
  assert.throws(() => Wire.decode(good.subarray(0, 3)));
  assert.throws(() => Wire.decode(good.subarray(0, good.length - 8)));
});

/* ---- Hilfsfunktionen ---- */

test('Private Adressen', () => {
  for (const a of ['127.0.0.1', '::1', '::ffff:192.168.1.20', '10.0.0.5', '172.16.0.1', '172.31.255.255', '192.168.178.2', 'fd12::1', 'fe80::1']) {
    assert.ok(isPrivateAddress(a), a);
  }
  for (const a of ['8.8.8.8', '172.32.0.1', '172.15.0.1', '::ffff:1.2.3.4', '2001:db8::1', '', undefined, '192.169.0.1']) {
    assert.ok(!isPrivateAddress(a), String(a));
  }
});

test('Zugangscode: abtippbar, keine verwechselbaren Zeichen', async () => {
  const seen = new Set();
  for (let i = 0; i < 50; i++) {
    const srv = createWebServer({ handlers: {}, staticRoot: __dirname, log: { warn: () => {} } });
    const { token } = await srv.start({ port: 0 });
    await srv.stop();
    assert.match(token, TOKEN_PATTERN);
    assert.doesNotMatch(token, /[ilou]/);
    seen.add(token);
  }
  assert.equal(seen.size, 50);
});

test('Zugangscode-Vergleich', () => {
  const t = 'a'.repeat(43);
  assert.ok(tokenMatches(`Bearer ${t}`, t));
  assert.ok(!tokenMatches(`Bearer ${'b'.repeat(43)}`, t));
  assert.ok(!tokenMatches(`Bearer ${t}x`, t));
  assert.ok(!tokenMatches(t, t));
  assert.ok(!tokenMatches(undefined, t));
  assert.ok(!tokenMatches(`Bearer ${t}`, null));
});

/* ---- Server ---- */

function request(port, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

/** Ereignisstrom öffnen; liefert empfangene Nachrichten fortlaufend in `messages`. */
function openEvents(port, token, session) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const waiters = [];
    let buf = Buffer.alloc(0);
    const req = http.request({
      host: '127.0.0.1', port, method: 'POST', path: '/api/events',
      headers: { Authorization: `Bearer ${token}`, 'X-P2L-Session': session },
    }, (res) => {
      if (res.statusCode !== 200) { reject(new Error(`Status ${res.statusCode}`)); return; }
      res.on('data', (c) => {
        buf = Buffer.concat([buf, c]);
        while (buf.length >= 4) {
          const len = buf.readUInt32LE(0);
          if (buf.length < 4 + len) break;
          const msg = Wire.decode(buf.subarray(4, 4 + len));
          buf = buf.subarray(4 + len);
          messages.push(msg);
          for (const w of waiters.splice(0)) w();
        }
      });
      const stream = {
        messages,
        ended: new Promise((r) => res.on('end', r)),
        /** Wartet auf eine Nachricht im Kanal. */
        next: async (channel) => {
          for (;;) {
            const found = messages.find((m) => m.channel === channel && !m.seen);
            if (found) { found.seen = true; return found; }
            await new Promise((r) => waiters.push(r));
          }
        },
        close: () => req.destroy(),
      };
      stream.next('web-hello').then(() => resolve(stream));
    });
    req.on('error', (err) => { if (err.code !== 'ECONNRESET') reject(err); });
    req.end();
  });
}

async function withServer(handlers, fn) {
  const changes = [];
  const ended = [];
  const srv = createWebServer({
    handlers,
    staticRoot: path.join(__dirname, '..', 'src', 'renderer'),
    onChange: (s) => changes.push(s),
    onSessionEnd: (session) => ended.push(session),
    log: { warn: () => {} },
    maxBody: 1024 * 1024,
    reconnectGrace: 150,
  });
  const st = await srv.start({ port: 0 });
  try {
    await fn({ port: st.port, token: st.token, srv, changes, ended });
  } finally {
    await srv.stop();
  }
}

const call = (port, token, session, channel, args) => request(port, {
  method: 'POST',
  path: `/api/${channel}`,
  headers: { Authorization: `Bearer ${token}`, 'X-P2L-Session': session, 'Content-Type': 'application/octet-stream' },
  body: Buffer.from(Wire.encode(args)),
});

test('Server: Oberfläche ausliefern, aber nichts außerhalb', async () => {
  await withServer({}, async ({ port }) => {
    const index = await request(port, { path: '/' });
    assert.equal(index.status, 200);
    assert.match(index.headers['content-type'], /text\/html/);
    assert.match(index.body.toString(), /web-api\.js/);
    const wire = await request(port, { path: '/wire.js' });
    assert.equal(wire.status, 200);
    assert.match(wire.headers['content-type'], /javascript/);
    const qr = await request(port, { path: '/vendor/qr-decode.js' }); // QR-Code abfotografieren
    assert.equal(qr.status, 200);
    assert.match(qr.body.toString(), /var QrDecode/);
    for (const p of ['/../main/main.js', '/..%2fmain%2fmain.js', '/%2e%2e/%2e%2e/package.json', '/vendor/../../main/preload.js', '/nicht-da.js', '/index.html%00.js']) {
      const r = await request(port, { path: p });
      assert.equal(r.status === 404 || r.status === 400, true, `${p}: ${r.status}`);
      assert.doesNotMatch(r.body.toString(), /require\(|ipcMain|contextBridge/, p);
    }
  });
});

test('Server: API nur mit Zugangscode und aktiver Sitzung', async () => {
  const handlers = { 'app-version': () => '9.9.9' };
  await withServer(handlers, async ({ port, token }) => {
    assert.equal((await call(port, 'x'.repeat(43), 'sitzung-1', 'app-version', [])).status, 401);
    assert.equal((await request(port, { method: 'POST', path: '/api/app-version' })).status, 401);
    // gültiger Code, aber kein Ereignisstrom offen → 503 (neu verbinden), nicht „anderes Gerät“
    assert.equal((await call(port, token, 'sitzung-1', 'app-version', [])).status, 503);
    const ev = await openEvents(port, token, 'sitzung-1');
    const ok = await call(port, token, 'sitzung-1', 'app-version', []);
    assert.equal(ok.status, 200);
    assert.equal(Wire.decode(ok.body), '9.9.9');
    assert.equal((await call(port, token, 'sitzung-1', 'gibt-es-nicht', [])).status, 404);
    assert.equal((await call(port, token, 'sitzung-1', 'constructor', [])).status, 404);
    assert.equal((await request(port, { path: '/api/app-version' })).status, 405);
    ev.close();
  });
});

test('Server: Binärdaten hin und zurück, Fehler und Ereignisse', async () => {
  const handlers = {
    trace: (_e, image, params, lane) => ({ sum: image.bits.reduce((a, b) => a + b, 0), w: image.w, params, lane }),
    'model-run': (e, id, feeds) => {
      e.sender.send('model-progress', { id, phase: 'run' });
      return { out: { data: feeds.input.data.map((v) => v * 2), dims: feeds.input.dims } };
    },
    'history-load': () => ({ meta: { id: 'x' }, original: Buffer.from([1, 2, 3]) }),
    kaputt: () => { throw new Error('LOW_MEMORY: zu wenig Speicher'); },
    web: (e) => e.web,
  };
  await withServer(handlers, async ({ port, token }) => {
    const ev = await openEvents(port, token, 'sitzung-2');
    const t = Wire.decode((await call(port, token, 'sitzung-2', 'trace', [{ bits: new Uint8Array([1, 1, 0, 1]), w: 2, h: 2 }, { turdSize: 2 }, 'outline'])).body);
    assert.deepEqual(t, { sum: 3, w: 2, params: { turdSize: 2 }, lane: 'outline' });

    const m = Wire.decode((await call(port, token, 'sitzung-2', 'model-run', ['u2netp', { input: { data: new Float32Array([1, 2.5]), dims: [1, 2] } }])).body);
    assert.ok(m.out.data instanceof Float32Array);
    assert.deepEqual(Array.from(m.out.data), [2, 5]);
    assert.deepEqual((await ev.next('model-progress')).payload, { id: 'u2netp', phase: 'run' });

    const h = Wire.decode((await call(port, token, 'sitzung-2', 'history-load', ['x'])).body);
    assert.deepEqual(Array.from(h.original), [1, 2, 3]);

    const err = await call(port, token, 'sitzung-2', 'kaputt', []);
    assert.equal(err.status, 500);
    assert.equal(JSON.parse(err.body).error, 'LOW_MEMORY: zu wenig Speicher');

    assert.equal(Wire.decode((await call(port, token, 'sitzung-2', 'web', [])).body), true);

    const big = await call(port, token, 'sitzung-2', 'trace', [{ bits: new Uint8Array(2 * 1024 * 1024) }]);
    assert.equal(big.status, 413);
    ev.close();
  });
});

test('Server: Ereignisse vom PC an das verbundene Gerät (send)', async () => {
  await withServer({}, async ({ port, token, srv }) => {
    srv.send('history-changed', null); // niemand verbunden – darf nichts tun
    const ev = await openEvents(port, token, 'geraet-c');
    srv.send('history-changed', null);
    assert.equal((await ev.next('history-changed')).payload, null);
    ev.close();
  });
});

test('Server: Sitzungsende – abgelöst sofort, Verbindungsabbruch erst nach der Frist', async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await withServer({ ping: () => 'pong' }, async ({ port, token, ended }) => {
    // kurz weg und rechtzeitig mit derselben Sitzung zurück: Arbeit bleibt
    let a = await openEvents(port, token, 'geraet-x');
    a.close();
    await wait(50);
    a = await openEvents(port, token, 'geraet-x');
    await wait(250);
    assert.deepEqual(ended, []);
    // anderes Gerät übernimmt: sofort beendet
    const b = await openEvents(port, token, 'geraet-y');
    await a.next('web-replaced');
    assert.deepEqual(ended, ['geraet-x']);
    // weg und nicht zurück: nach der Frist beendet
    b.close();
    await wait(50);
    assert.deepEqual(ended, ['geraet-x']);
    await wait(250);
    assert.deepEqual(ended, ['geraet-x', 'geraet-y']);
  });
});

test('Server: Sitzungsende – während der Frist kommt ein anderes Gerät oder die Freigabe geht aus', async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await withServer({}, async ({ port, token, srv, ended }) => {
    // Verbindung von A weg, in der Frist verbindet B (oder A nach Neuladen mit neuer Sitzung): A endet sofort
    const a = await openEvents(port, token, 'geraet-a');
    a.close();
    await wait(50);
    const b = await openEvents(port, token, 'geraet-b');
    assert.deepEqual(ended, ['geraet-a']);
    await wait(250);
    assert.deepEqual(ended, ['geraet-a']); // kein zweites Mal nach der Frist
    // B weg, in der Frist wird die Freigabe ausgeschaltet: B endet sofort, nicht erst nach der Frist
    b.close();
    await wait(50);
    await srv.stop();
    assert.deepEqual(ended, ['geraet-a', 'geraet-b']);
    await wait(250);
    assert.deepEqual(ended, ['geraet-a', 'geraet-b']);
  });
});

test('Server: nur ein Gerät – das neue löst das alte ab', async () => {
  await withServer({ ping: () => 'pong' }, async ({ port, token, srv }) => {
    const a = await openEvents(port, token, 'geraet-a');
    assert.equal((await call(port, token, 'geraet-a', 'ping', [])).status, 200);
    const b = await openEvents(port, token, 'geraet-b');
    await a.next('web-replaced');
    await a.ended;
    assert.equal((await call(port, token, 'geraet-a', 'ping', [])).status, 409);
    assert.equal((await call(port, token, 'geraet-b', 'ping', [])).status, 200);
    assert.ok(srv.status().client);

    // neuer Zugangscode: verbundenes Gerät fliegt raus, alter Code gilt nicht mehr
    const { token: fresh } = srv.rotateToken();
    await b.next('web-token-changed'); // eigenes Ereignis: Handy fragt nach dem neuen Code
    assert.notEqual(fresh, token);
    assert.equal((await call(port, token, 'geraet-b', 'ping', [])).status, 401);
    assert.equal(srv.status().client, null);
  });
});

test('Server: gespeicherter Zugangscode bleibt, Port belegt → anderer Port', async () => {
  const saved = 'abcd0123efgh4567jkmn';
  const a = createWebServer({ handlers: {}, staticRoot: __dirname, log: { warn: () => {} } });
  const sa = await a.start({ port: 0, token: saved });
  assert.equal(sa.token, saved);
  const b = createWebServer({ handlers: {}, staticRoot: __dirname, log: { warn: () => {} } });
  const sb = await b.start({ port: sa.port, token: 'zu-kurz' });
  assert.notEqual(sb.port, sa.port);
  assert.notEqual(sb.token, 'zu-kurz');
  assert.match(sb.token, TOKEN_PATTERN);
  // alter, langer Code (vor dem abtippbaren Format) wird ersetzt
  const c = createWebServer({ handlers: {}, staticRoot: __dirname, log: { warn: () => {} } });
  const sc = await c.start({ port: 0, token: 'A'.repeat(43) });
  assert.match(sc.token, TOKEN_PATTERN);
  await c.stop();
  await a.stop();
  await b.stop();
  assert.equal(a.status().running, false);
});
