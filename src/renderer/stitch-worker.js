'use strict';

/* global Embroidery */

/**
 * Web Worker für die Stichplanung: Vektorpfade → Polygone (mm), Formanalyse, Automatik je Ebene und
 * Embroidery.plan. Die Oberfläche bleibt bedienbar, auch wenn große Motive Sekunden brauchen.
 *
 * Nachricht: { id, geoId, geo?, target, fabric, manual, trimMm, patch? } – id kommt in jeder Antwort zurück
 *  - geo ({ layers: [{ d, kind, pad, hex, name, own, join }], mmPerPx }) nur beim ersten Auftrag je geoId
 *    (und nach einem Neustart des Workers) – danach liegt die Geometrie hier im Zwischenspeicher
 *  - target: Motivbreite in mm (0 = Bildgröße), manual: von Hand gesetzte Werte je Ebene (mit Aufnäher-Rand
 *    einer mehr), patch: { hex } = Aufnäher-Rand um das ganze Motiv als letzte Ebene
 * Antwort: { ok, result: { pat, autos: [{ params, why }], f } } bzw. { ok: false, error, needGeo };
 * zwischendurch { progress: { frac, name, units } } (Anteil, gerade geplante Farbe, Aufwand gesamt)
 */
importScripts('embroidery.js');

const geos = new Map(); // geoId → { layers, rings, an, scaled: Map(target → { f, rings, an }) }
const MAX_GEOS = 4;

function geometry(geoId, geo) {
  let g = geos.get(geoId);
  if (g) {
    geos.delete(geoId); // zuletzt benutzt ans Ende
    geos.set(geoId, g);
    return g;
  }
  if (!geo) return null;
  const { layers, mmPerPx } = geo;
  const rings = layers.map((l) => Embroidery.scaleRings(
    Embroidery.pathToRings(l.d, 0.3 / mmPerPx, l.kind === 'line'), mmPerPx, -l.pad * mmPerPx, -l.pad * mmPerPx,
  ));
  g = { layers, rings, an: null, scaled: new Map() };
  geos.set(geoId, g);
  while (geos.size > MAX_GEOS) geos.delete(geos.keys().next().value);
  return g;
}

/** Stickgeometrie in Motivgröße („Breite (mm)“ gilt für das gestickte Motiv), je Breite zwischengespeichert. */
function scaled(g, target) {
  let sc = g.scaled.get(target);
  if (sc) return sc;
  let x0 = Infinity, x1 = -Infinity;
  for (const rs of g.rings) for (const ring of rs) for (let k = 0; k < ring.length; k += 2) {
    if (ring[k] < x0) x0 = ring[k];
    if (ring[k] > x1) x1 = ring[k];
  }
  const f = target > 0 && x1 > x0 ? target / (x1 - x0) : 1;
  const rings = f === 1 ? g.rings : g.rings.map((rs) => Embroidery.scaleRings(rs, f));
  if (f === 1 && !g.an) g.an = g.layers.map((l, i) => (l.kind === 'fill' ? Embroidery.analyze(g.rings[i]) : null));
  const an = f === 1 ? g.an : g.layers.map((l, i) => (l.kind === 'fill' ? Embroidery.analyze(rings[i]) : null));
  sc = { f, rings, an };
  g.scaled.set(target, sc);
  return sc;
}

/** Außenkontur für den Aufnäher-Rand, je Größe und Abstand zwischengespeichert. */
function patchRings(g, sc, gap, bridge) {
  if (!sc.patch) sc.patch = new Map();
  const key = `${gap}|${bridge}`;
  let r = sc.patch.get(key);
  if (!r) {
    r = Embroidery.patchRings(g.layers.map((l, i) => (l.kind === 'line' ? null : sc.rings[i])), gap, bridge);
    sc.patch.set(key, r);
  }
  return r;
}

function plan({ id, geoId, geo, target, fabric, manual, trimMm, patch }) {
  const g = geometry(geoId, geo);
  if (!g) return { needGeo: true };
  const sc = scaled(g, Number(target) || 0);
  // Automatik je Ebene (Winkel abhängig von der Fläche darunter), darüber die Handeinstellungen
  let prevAngle = null;
  const autos = [];
  const layers = g.layers.map((l, i) => {
    const auto = Embroidery.autoParams(sc.an[i], fabric, prevAngle, l.kind, l.join);
    autos.push(auto);
    const p = { ...auto.params, ...((manual && manual[i]) || {}) };
    if (p.type === 'fill' || p.type === 'mirror') prevAngle = Number(p.angle);
    return { rings: sc.rings[i], an: sc.an[i], hex: l.hex, kind: l.kind, name: l.name, p, own: !!l.own };
  });
  if (patch && g.layers.some((l) => l.kind !== 'line')) {
    const auto = Embroidery.autoParams(null, fabric, null, 'patch');
    autos.push(auto);
    const p = { ...auto.params, ...((manual && manual[g.layers.length]) || {}) };
    const gap = Math.max(0, Math.min(10, Number(p.gap) || 0));
    const bridge = Math.max(0, Math.min(20, Number.isFinite(Number(p.bridge)) ? Number(p.bridge) : 3));
    layers.push({ rings: patchRings(g, sc, gap, bridge), an: null, hex: patch.hex || '#000000', kind: 'patch', name: 'Aufnäher-Rand', p, own: true });
  }
  // Fortschritt höchstens alle 100 ms an die Oberfläche (Anteil, Farbe, Aufwand gesamt für die Restzeit)
  let last = 0;
  const onProgress = (frac, name, units) => {
    const now = Date.now();
    if (frac > 0 && now - last < 100) return;
    last = now;
    self.postMessage({ id, progress: { frac, name, units } });
  };
  const pat = Embroidery.plan(layers, { trimMm, onProgress });
  return { pat: pack(pat), autos, f: sc.f };
}

/**
 * Stiche als Int32Array (x, y, Befehl, Ebene je Stich) statt Hunderttausender Objekte: das Kopieren zur
 * Oberfläche kostet sonst dort spürbar Zeit. Die Oberfläche baut daraus wieder pat.ops.
 */
function pack(pat) {
  const n = pat.ops.length;
  const a = new Int32Array(n * 4);
  for (let i = 0, k = 0; i < n; i++, k += 4) {
    const p = pat.ops[i];
    a[k] = p.x;
    a[k + 1] = p.y;
    a[k + 2] = p.c;
    a[k + 3] = p.l == null ? -1 : p.l;
  }
  const { ops, ...rest } = pat;
  return { ...rest, packed: a };
}

self.onmessage = (e) => {
  const { id } = e.data;
  try {
    const result = plan(e.data);
    if (result.needGeo) self.postMessage({ id, ok: false, needGeo: true });
    else self.postMessage({ id, ok: true, result }, [result.pat.packed.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
