'use strict';

/** Geprüfte Downloads für KI-Modelle (models.js) und Schriften (fonts.js). */

const { net } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');
const crypto = require('crypto');

// Ohne neue Daten so lange → Download gilt als hängend und wird abgebrochen
const STALL_MS = 60000;

/**
 * Lädt eine Datei, prüft die SHA-256-Prüfsumme und legt sie erst danach ab.
 * part: { url, sha256 }; job.ctrl ist währenddessen der AbortController zum Abbrechen (Fehler „cancelled“).
 */
async function downloadFile(part, target, onBytes, job) {
  // eindeutige Zwischendatei: ein abgebrochener und ein neu gestarteter Download derselben Datei stören sich nicht
  const tmp = `${target}.${process.pid}-${crypto.randomUUID().slice(0, 8)}.part`;
  const ctrl = new AbortController();
  job.ctrl = ctrl;
  // Zeitüberwachung: hängt die Verbindung, wird abgebrochen statt ewig zu warten
  let stalled = false;
  let timer = null;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { stalled = true; ctrl.abort(); }, STALL_MS);
  };
  alive();
  try {
    return await downloadFileInner(part, target, tmp, (n) => { alive(); onBytes(n); }, ctrl.signal, alive);
  } catch (err) {
    await fs.rm(tmp, { force: true });
    if (stalled) throw new Error('Download hängt (keine Daten seit 60 s) – bitte Internetverbindung prüfen.');
    throw ctrl.signal.aborted ? new Error('cancelled') : err;
  } finally {
    clearTimeout(timer);
    job.ctrl = null;
  }
}

async function downloadFileInner(part, target, tmp, onBytes, signal, alive) {
  const res = await net.fetch(part.url, { signal });
  if (!res.ok) throw new Error(`Download fehlgeschlagen (HTTP ${res.status})`);
  const hash = crypto.createHash('sha256');
  const out = fsSync.createWriteStream(tmp);
  let received = 0;
  let lastReport = 0;
  try {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      hash.update(value);
      received += value.length;
      if (!out.write(value)) await new Promise((r) => out.once('drain', r));
      const now = Date.now();
      if (now - lastReport > 150) {
        lastReport = now;
        onBytes(received);
      }
    }
    await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
  } catch (err) {
    out.destroy();
    await fs.rm(tmp, { force: true });
    throw err;
  }
  if (part.sha256 && hash.digest('hex') !== part.sha256) {
    await fs.rm(tmp, { force: true });
    throw new Error('Prüfsumme der heruntergeladenen Datei stimmt nicht.');
  }
  await fs.rename(tmp, target);
}

/**
 * Beim Start (nur eine Instanz läuft): Reste abgebrochener Downloads löschen. Die Zwischendateien
 * haben eindeutige Namen und würden nach einem harten Beenden sonst liegen bleiben.
 */
async function cleanupPartials(dir) {
  try {
    for (const name of await fs.readdir(dir)) {
      if (name.endsWith('.part')) await fs.rm(path.join(dir, name), { force: true });
    }
  } catch { /* Ordner gibt es noch nicht */ }
}

module.exports = { downloadFile, cleanupPartials };
