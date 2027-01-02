'use strict';

/**
 * Zusätzliche Strichschriften: Download bei Bedarf nach <userData>/fonts, geprüft per SHA-256.
 * Der Katalog (Quelle, Größe, Prüfsumme, Lizenz) steht in renderer/fonts.js, gelesen werden die Dateien im Fenster.
 */

const { app } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');
const crypto = require('crypto');

const { LIST, get } = require('../renderer/fonts.js');
const { downloadFile, cleanupPartials } = require('./download');

const DIR = () => path.join(app.getPath('userData'), 'fonts');
const STALL_MS = 8000; // je Quelle: die Dateien sind klein und die Zeichnung wartet darauf
const jobs = new Map(); // id -> { ctrl, promise }
let changed = () => {}; // (status) – eine Schrift kam dazu oder ist weg

function fileOf(id) {
  const f = get(id);
  if (!f) throw new Error(`Unbekannte Schrift: ${id}`);
  return path.join(DIR(), f.file);
}

/** Installiert ist eine Schrift nur in voller Größe; die Prüfsumme prüft read() beim Lesen. */
function status() {
  return LIST.map((f) => ({ id: f.id, available: fsSync.statSync(fileOf(f.id), { throwIfNoEntry: false })?.size === f.size }));
}

/** Inhalt der Schriftdatei; null, wenn sie fehlt oder beschädigt ist. */
async function read(id) {
  const data = await fs.readFile(fileOf(id)).catch(() => null);
  return data && crypto.createHash('sha256').update(data).digest('hex') === get(id).sha256 ? data.toString('utf8') : null;
}

function download(id) {
  if (jobs.has(id)) return jobs.get(id).promise;
  const job = { ctrl: null, cancelled: false };
  job.promise = (async () => {
    await fs.mkdir(DIR(), { recursive: true });
    if (await read(id)) return; // gerade von einem anderen Aufruf geladen
    const damaged = fsSync.existsSync(fileOf(id));
    if (damaged) await fs.rm(fileOf(id), { force: true });
    if (job.cancelled) throw new Error('cancelled');
    const { urls, sha256 } = get(id);
    for (const [i, url] of urls.entries()) {
      try {
        await downloadFile({ url, sha256, stallMs: STALL_MS }, fileOf(id), () => {}, job);
        changed(status());
        return;
      } catch (err) {
        if (damaged && (job.cancelled || i === urls.length - 1)) changed(status()); // die beschädigte ist weg
        if (job.cancelled) throw new Error('cancelled');
        if (i === urls.length - 1) throw err;
        console.warn(`Schrift ${id}: ${err.message} – nächste Quelle`);
      }
    }
  })().finally(() => { if (jobs.get(id) === job) jobs.delete(id); });
  jobs.set(id, job);
  return job.promise;
}

/** Inhalt der Schriftdatei (SVG); fehlt sie oder ist sie beschädigt, wird sie zuerst geladen. */
async function load(id) {
  fileOf(id); // unbekannte Schrift: Fehler
  let svg = await read(id);
  if (!svg) {
    await download(id);
    svg = await read(id);
  }
  if (!svg) throw new Error('Die Schriftdatei lässt sich nicht lesen.');
  return svg;
}

/** Laufenden Download abbrechen; ein neuer Aufruf lädt danach frisch. */
function cancel(id) {
  const job = jobs.get(id);
  if (!job) return null;
  jobs.delete(id);
  job.cancelled = true;
  if (job.ctrl) job.ctrl.abort();
  return job.promise.catch(() => {});
}

async function remove(id) {
  const file = fileOf(id);
  await cancel(id);
  await fs.rm(file, { force: true });
  const list = status();
  changed(list);
  return list;
}

/** onChange(status) wird aufgerufen, wenn eine Schrift geladen oder entfernt wurde. */
function register(ipcMain, onChange) {
  changed = onChange;
  ipcMain.handle('font-status', () => status());
  ipcMain.handle('font-load', (_e, id) => load(id));
  ipcMain.handle('font-remove', (_e, id) => remove(id));
}

module.exports = { register, cancelAll: () => { for (const id of [...jobs.keys()]) cancel(id); }, cleanupPartials: () => cleanupPartials(DIR()) };
