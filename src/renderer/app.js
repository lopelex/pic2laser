'use strict';

/* global Processing, Encoders, Segmentation, AI, Perspective, Art, Fonts, FontPreviews, Gcode, SvgGeo, TestSheet, qrcode */

// Im Browser (Freigabe im Heimnetz, web-api.js) statt im Desktop-Fenster: keine Dateidialoge,
// kein Drag & Drop nach außen, Export als Download
const WEB = !!window.api.isWeb;
// Schmale Ansicht (Handy): Vorschau über den Einstellungen, Leiste unten (styles.css, bindMobileTabs)
const MOBILE = window.matchMedia('(max-width: 760px)');

window.api.version().then((v) => {
  const el = document.getElementById('appVersion');
  if (el) el.textContent = `v${v}`;
}).catch(() => {});

const DEFAULTS = Object.freeze({
  mode: 'vector',
  brightness: 0,
  contrast: 0,
  gamma: 1,
  blur: 0,
  sharpen: 0,
  invert: false,
  threshold: 128,
  turdSize: 4,
  alphaMax: 1,
  optTolerance: 0.2,
  workRes: 1600,
  ditherAlgo: 'floyd',
  dpi: 254,
  widthMm: 100,
  transparent: true,
  fmtSvg: true,
  fmtPng: false,
  fmtJpg: false,
  fmtBmp: false,
  fmtPes: false, // Stickdatei Brother
  fmtDst: false, // Stickdatei Tajima
  fmtExp: false, // Stickdatei Melco (DesignShop)
  fmtJef: false, // Stickdatei Janome/Elna
  fmtVp3: false, // Stickdatei Husqvarna Viking/Pfaff
  fmtGcode: false, // G-Code für GRBL-Laser
  // G-Code (siehe gcode.js); ändert das Ergebnis nicht
  gcMode: 'M4', // 'M4' = Leistung folgt dem Tempo, 'M3' = gleichbleibende Leistung
  gcSmax: 1000, // S-Wert für 100 % (GRBL $30)
  gcPower: 30, // Leistung in %
  gcSpeed: 1500, // Tempo in mm/min
  gcPasses: 1,
  gcTravel: 6000, // Tempo der Leerwege, nur für die Zeitschätzung (G0 fährt so schnell wie die Maschine)
  gcFill: 'fill', // Flächen: 'fill' = zeilenweise, 'line' = nur Kontur, 'both' = beides
  gcInterval: 0.1, // Zeilenabstand der Flächen in mm
  gcBidi: true, // Zeilen hin und zurück
  gcOverscan: 2.5, // Überlauf je Zeile in mm
  gcOrigin: 'bl', // Nullpunkt: 'bl' = unten links, 'center' = Mitte, 'tl' = oben links
  gcCutPower: 100, // Umrisslinie (Schneiden)
  gcCutSpeed: 300,
  gcCutPasses: 1,
  gcLayers: {}, // je Bild: { [Name der Ebene]: { power, speed, passes } } – von Hand gesetzt (siehe slot in gcode.js)
  // Stickdatei (PES/DST/EXP/JEF/VP3): Füllstich und Umrisslinie
  embFabric: 'woven', // Stoffart: Grundwerte der Automatik je Farbe
  embTrimMm: 3, // längere Sprünge mit Fadenschnitt
  embLayers: {}, // je Bild: { [Ebenen-Schlüssel]: { type, angle, spacing, len, pull, underlay, thin } } – von Hand gesetzt
  embPreview: false, // Stiche statt Flächen in der Vorschau
  embPatch: false, // Aufnäher-Rand: Satin um das ganze Motiv als letzte Ebene
  embPatchHex: '#000000',
  // Freistellen
  bgRemove: 'none',
  maskThreshold: 0.5,
  // Maske verfeinern (für alle Methoden)
  maskShiftMm: 0,
  maskSmoothMm: 0,
  maskSpeckPct: 0,
  maskHolePct: 0,
  maskLargest: false,
  bgTolerance: 20,
  bgBorder: true,
  bgSeeds: [],
  samPoints: [],
  // Verbesserung
  perspective: false, // Verzerrung korrigieren (vor allen anderen Schritten)
  perspShape: 'flat', // 'flat' = schräg fotografierte Fläche, 'cylinder' = gewölbt (Flasche, Becher)
  perspArc: 90, // Zylinder: sichtbarer Bogen der Fläche in Grad
  perspCrop: true, // true = nur die Fläche behalten, false = ganzes Foto mit entzerren
  perspPoints: null, // je Bild: sechs Punkte (Anteil der Bildgröße) – Ecken TL, TR, BR, BL, Mitte oben, Mitte unten
  upscale: false,
  // Linien
  edgeMethod: 'ai',
  lineStyle: 'fine',
  lineRes: 768,
  lineBoldMm: 0,
  edgeSensitivity: 60,
  lineWidthMm: 0.4,
  // Relief
  depthRes: '518',
  depthModel: 'small', // 'small' (Apache-2.0), 'base' / 'large' (CC BY-NC 4.0)
  reliefTransparent: false,
  // Wellen (Sinuswellen-Schattierung) – intern ein eigener Modus 'sine', in der Oberfläche der Stil „Wellen (klassisch)“ der Zeichnung
  sineSpacingMm: 1.2, // Abstand der Wellen
  sineAmplitude: 0.4, // Ausschlag als Anteil des Abstands (0,5 = Wellen berühren sich)
  sineDensity: 1.5, // Wellen je mm bei Schwarz
  sineMinDensity: 0, // Wellen je mm bei Weiß (0 = gerade Linie)
  sineStrokeMm: 0.15, // Strichbreite in Vorschau und Rasterexporten
  sineDirection: 'h', // 'h' = waagrecht, 'v' = senkrecht
  sineSkipWhite: false, // weiße Flächen auslassen (keine Linie)
  sineNormalize: true, // Helligkeitsumfang des Bildes auf die Wellendichte strecken
  // Filter vor der Umwandlung, von oben nach unten (siehe filters.js): [{ t, on, p }]
  filters: [],
  // Zeichnung (Zeichenstile, siehe art.js)
  artStyle: 'wander',
  artUse: 'laser', // Grundwerte der Stile: 'laser' = fein, 'emb' = gröber, für Garn (siehe GARN in art.js)
  artParams: {}, // { [Stil]: { [Regler]: Wert } } – nur, was von den Vorgaben abweicht; fürs Sticken unter „[Stil]:garn“
  artCombine: 'one', // 'one' = ein Stil, 'stack' = übereinander, 'tones' = je Helligkeitsbereich, 'map' = je Farbe der Farbkarte
  artExtra: ['hatch', 'dots', 'rings', 'cells', 'spiral'], // weitere Stile (stack/tones: zwei, map: fünf); '' = leer
  artLayers: 1, // ein Stil: Linien nach Helligkeit auf so viele Ebenen verteilen
  artMap: null, // je Bild: Farbkarte { w, h, rle, colors } (Art.encodeMap)
  artStrokeMm: 0.15, // Strichbreite in Vorschau und Rasterexporten, zugleich Maß für die Deckung
  artBlank: 0.04, // hellere Stellen bleiben leer (Dunkelheit 0…1)
  artSeed: 1, // Zufallswert
  artStretch: true, // Helligkeitsumfang des Bildes strecken
  artLines: 'none', // KI-Umrisse: 'none' oder Modell wie lineStyle ('fine', 'contour', 'sketch', 'portrait', 'teed')
  artLinesUse: 'layer', // 'layer' = eigene Ebene aus Mittellinien, 'tone' = in den Stil eingearbeitet
  artLinesAmount: 0.5, // wie schwache Linien noch zählen (0…1)
  artLinesMinMm: 2, // kürzere Umrisse weglassen (nur eigene Ebene)
  artForm: 'none', // Striche folgen der Form (KI-Tiefenkarte): 'across' = um die Form herum, 'along' = an ihr entlang
  // Farben (Farbflächen, z. B. für Stickerei)
  colorCount: 0, // Anzahl Farben, 0 = automatisch
  colorPalette: 'image', // 'image' = Bildfarben, 'gray' = Graustufen, 'brother' = Brother-Garnfarben
  colorSmoothMm: 0.15, // Kanten glätten (Mehrheitsfilter)
  colorMinAreaMm2: 0.5, // kleinere Flächen gehen in der Nachbarfarbe auf
  colorOverlapMm: 0.1, // untere Ebenen reichen so weit unter die oberen
  colorSkipBg: true, // Hintergrundfarbe (überwiegt am Bildrand) weglassen
  colorPixel: false, // Pixel-Look: Farbflächen auf ein Raster gleich großer Felder einrasten
  colorPixelMm: 2, // Feldgröße (Kantenlänge) im Pixel-Look
  colorPixelGapMm: 0, // Fuge zwischen den Feldern (0 = Felder einer Farbe verschmelzen)
  colorEdits: [], // je Bild: [{ from, to?, off?, into? }] – Farben ausblenden, umfärben, zusammenführen
  // Umrisslinie
  outline: false,
  outlineOffsetMm: 2,
  outlineCloseMm: 2,
  outlineOnly: false,
  // Formen verbessern
  shapeFit: false,
  shapeTolMm: 0.1,
  shapeSnap: true,
  shapeOrder: 'after', // „Formen verbessern“ zusammen mit „Schrift & Logos“: 'before' = erkannte Schrift bleibt unverändert, 'after' = gilt auch für die Schrift
  smoothContours: false,
  lineClean: false,
  lineSmoothMm: 0.3,
  lineMinMm: 1,
  // Motivkontur
  subjectLine: false,
  subjectLineMm: 0.3,
  // Gesichtszüge hervorheben
  faceBoost: false,
  faceStrength: 1,
  mouthStrength: 1,
  noseStrength: 0.5,
  chinStrength: 0.5,
  cheekStrength: 0,
  faceShadow: false, // Schatten im Gesicht aufhellen (z. B. unter Nase und Kinn)
  faceShadowStrength: 0.7,
  // Bereiche aufhellen/abdunkeln (Pinsel im Original)
  lightOn: false, // Hauptschalter – aus: Striche bleiben erhalten, wirken aber nicht
  lightStrokes: [], // je Bild: [{ m: 1 | -1, r: Radius (Anteil der längeren Seite), p: [[x, y], …] (Anteil) }]
  lightBrushMode: 'light', // Art neuer Striche: 'light' = aufhellen, 'dark' = abdunkeln
  // je Pinselart getrennt (light… = Aufhellen, dark… = Abdunkeln):
  lightStrength: 0.6, // Stärke – gilt für alle Striche dieser Art, nachträglich einstellbar
  lightFeather: 0.55, // weicher Rand als Anteil des Pinselradius (0 = hart) – ebenso
  lightBrushSize: 4, // Radius neuer Striche in % der längeren Bildseite
  darkStrength: 0.5,
  darkFeather: 0.55,
  darkBrushSize: 4,
  // Ergebnis radieren (Pinsel in der Ergebnis-Vorschau)
  eraseStrokes: [], // je Bild: [{ r: Radius (Anteil der längeren Seite), p: [[x, y], …] (Anteil am Ergebnis ohne Rand der Umrisslinie) }]
  eraseBrushSize: 2, // Radius neuer Striche in % der längeren Bildseite
  // Maßstab: Strecke im (entzerrten) Original, auf deren Länge die Ausgabe skaliert wird
  scaleLine: null, // je Bild: Strecke { a: [x, y], b: [x, y] } oder Kreis { kind: 'circle', p: [[x, y] × 3] } (Anteile am Bild), dazu mm: zuletzt eingegebenes Sollmaß oder null
  faceOrder: 'before', // Gesichter erkennen: 'before' = ganzes Bild, 'after' = nur im freigestellten Motiv
  faceLocate: 'box', // Merkmale: 'box' = aus dem Gesichtsrahmen geschätzt, 'parse' = Face Parsing (nicht kommerziell)
  // Altes Foto restaurieren
  restoreOn: false, // Hauptschalter „Altes Foto restaurieren“
  restoreDenoise: false,
  restoreScratches: false,
  scratchSensitivity: 50,
  scratchProtect: 'points', // Gesichtsschutz: 'points' = aus 5 Gesichtspunkten, 'parse' = Face Parsing (nicht kommerziell)
  restoreFaces: false,
  faceRestoreStrength: 1,
  faceRestoreModel: 'restoreformer', // 'restoreformer' (Apache-2.0) oder 'codeformer' (nicht kommerziell)
  faceFidelity: 0.7, // CodeFormer: 0 = stärker restauriert, 1 = näher am Original
  restoreOrder: 'before', // 'before' = ganzes Bild restaurieren, 'after' = erst freistellen, dann nur das Motiv
  // Schrift & Logos
  textClean: false,
  textOrder: 'before', // Schrift erkennen: 'before' = vor dem Freistellen (ganzes Bild), 'after' = nur im freigestellten Motiv
  textPad: 1,
  textBold: 0,
  textModel: 'text', // 'text' = PP-OCRv4 (mitgeliefert), 'text_v5' = PP-OCRv5 mobil, 'text_v5_server' = PP-OCRv5 Server
  // Erweiterte Erkennung (Voreinstellungen = Verhalten bis 1.21.0)
  textSens: 50, // Empfindlichkeit 0..100: höher findet blassere Schrift, niedriger weniger Fehltreffer
  textRes: 1280, // längste Bildseite für die Erkennung (px)
  textUnclip: 1.5, // Rahmen um die Schrift (Erweiterung des erkannten Kerns)
  textMerge: 0.6, // Zeilen zusammenfassen bis zu diesem Abstand (× Zeilenhöhe)
  textMinPct: 0, // kleinste Schrifthöhe in % der Bildhöhe (0 = nur Krümel verwerfen)
  textMaxPct: 25, // größte Zeilenhöhe in % der Bildhöhe (100 = keine Grenze; flache Zeilen gelten immer)
  textFaces: true, // Bereiche in Gesichtern ignorieren
  textMulti: false, // zusätzlich in doppelter Auflösung suchen (kleine Schrift)
});

const SETTINGS_STORAGE_KEY = 'pic2laser.settings';

// Reine Anzeige-Vorlieben (nicht in Presets/Historie, kein Einfluss auf das Ergebnis)
const UI_STORAGE_KEY = 'pic2laser.ui';
const ui = (() => {
  try { return { hideBackground: false, ...JSON.parse(localStorage.getItem(UI_STORAGE_KEY) || '{}') }; } catch { return { hideBackground: false }; }
})();
function saveUi() {
  try { localStorage.setItem(UI_STORAGE_KEY, JSON.stringify(ui)); } catch { /* ignorieren */ }
}
// Die App startet immer im Bereich „Lasern“; „Sticken“ gilt nur bis zum Beenden
ui.presetTab = 'laser';
const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16];
const ZOOM_MIN = 0.5; // kleiner als Einpassen: Rand um das Bild, z. B. für Punkte am Bildrand
const ZOOM_MAX = 16;

const MODE_HINTS = {
  vector: 'Ideal für Logos, Schriften, Strichzeichnungen und Silhouetten. Ergebnis sind echte Vektorpfade – in LightBurn als Füllung (Fill) gravieren.',
  edges: 'Zeichnet die Kanten und Randkonturen des Bildes als Linien nach – ergibt eine Strichzeichnung als Vektor. In LightBurn als Füllung (Fill) gravieren.',
  color: 'Zerlegt das Bild in wenige Farbflächen – je Farbe eine eigene Ebene im SVG. Für Stickerei (Ink/Stitch, Hatch, Wilcom …) und Laser mit mehreren Farben/Ebenen.',
  sine: 'Zeichnet das Bild mit Sinuswellen: dunkle Stellen ergeben dichte Wellen, helle flache Linien. Ergebnis sind Vektorlinien – in LightBurn im Modus Linie (Line) gravieren.',
  art: 'Zeichnet das Bild mit Linien in einem von vielen Stilen: Kritzelstriche, Schraffur, Wellen, Spirale, Punkte, Netz, Kacheln … Zum Lasern als Vektorlinien – in LightBurn im Modus Linie (Line) gravieren oder als G-Code speichern –, zum Sticken als Steppstich.',
  relief: 'Erzeugt per KI eine Tiefenkarte des Fotos als Graustufenbild – für 3D-Reliefgravur in Holz (Laserleistung bestimmt die Tiefe).',
  dither: 'Ideal für Fotos. Graustufen werden in Punktmuster umgewandelt. Für LightBurn am besten zusätzlich PNG/BMP exportieren und als Bild im Modus „Passthrough" gravieren.',
};

const state = {
  settings: loadSettings(),
  source: null, // { name, ext, bytes: Uint8Array, bitmap, url, savedId, before: Bild vor „3D-Ansicht übernehmen“ }
  result: null, // { w, h, bits, svg, widthMm, heightMm, dpi, ... } – angezeigtes Ergebnis (ggf. vereinigt)
  baseResult: null, // Ergebnis der Umwandlung selbst, vor dem Vereinigen
  merge: null, // { id, name, svg, mode, widthMm, ditherAlgo, top: 'current'|'history', opacity } – vereinigter Historie-Eintrag
  mergePending: false, // Vereinigen-Einstellung geändert, neues Ergebnis noch nicht fertig
  processing: false, // eine Umwandlung (runProcess) läuft
  lightPaint: false, // „Bereiche aufhellen“: Malen im Original aktiv
  lightLive: null, // Strich, der gerade gemalt wird
  lightCursor: null, // Pinselspitze in der Marker-Ebene (bleibt beim Neuzeichnen erhalten)
  lightGeo: null, // Lage des Bildes in der Marker-Ebene beim letzten Zeichnen der Striche
  erasePaint: false, // „Ergebnis radieren“: Radieren in der Ergebnis-Vorschau aktiv
  eraseLive: null, // Radierstrich, der gerade gezogen wird
  eraseCursor: null, // Pinselspitze in der Radier-Ebene
  eraseGeo: null, // Lage des Ergebnisses in der Radier-Ebene beim letzten Zeichnen
  scaleTool: false, // „Maßstab“: Strecke im Original ziehen aktiv
  scaleLive: null, // Strecke bzw. Kreis, der gerade gesetzt oder verschoben wird
  scaleHover: null, // Kreis mit zwei Punkten: Mauszeiger als Vorschau des dritten
  scaleKind: 'line', // Art neuer Maße: 'line' = Strecke, 'circle' = Kreis durch drei Punkte (Werkzeug, kein Preset)
  checkTool: false, // „Maß prüfen“: im Ergebnis messen (ändert nichts, gilt nur bis zum nächsten Bild)
  checkKind: 'line', // 'line' = Strecke, 'circle' = Kreis durch drei Punkte
  snapEdges: true, // Punkte an Kanten einrasten (Maßstab, Maß prüfen, Ecken anpassen; Alt hält es an)
  perspSnapNote: '', // Hinweis im Entzerren-Kasten: Ecken an die Kanten angepasst
  toolPrevView: null, // Handy: Ansicht vor dem Werkzeug (toolView)
  relief3d: false, // 3D-Ansicht des Reliefs offen
  relief3dFill: false, // darin „Hintergrund ergänzen“ (gilt bis zum Beenden, lädt beim ersten Mal ein Modell)
  reliefSrc: null, // Daten des letzten Relief-Durchlaufs für die 3D-Ansicht { source, s, gray8, w, h, widthMm, depth, photo, mask }
  checkLine: null, // gemessenes Maß (Anteile am Ergebnis ohne Rand der Umrisslinie)
  checkLive: null,
  checkHover: null,
  lastLitBase: null, // aufgehelltes bzw. gefiltertes Arbeitsbild des letzten Durchlaufs (Pipette, Farbklick)
  cancelRetries: 0, // Neustarts nach geerbtem Abbruch (siehe runProcess)
  cache: new Map(), // Zwischenergebnisse der KI-Modelle für das aktuelle Bild (Promises)
  inflight: new Map(), // Cache-Schlüssel → Startzeit noch laufender Berechnungen
  mask: null, // { key, canvas }
  maskRaw: null, // { key, canvas } – Maske vor dem Verfeinern
  models: [], // Status der KI-Modelle
  sys: null, // Speicher/CPU des Rechners und daraus abgeleitete Grenzen
  presets: [], // eigene Presets
  activePreset: null, // { key, settings } – zuletzt angewendetes Preset
  originalViewKey: null,
  historyId: null,
  historyName: null, // Name des geöffneten Historie-Eintrags (auch umbenannt) – Name der exportierten Dateien
  history: [],
  generation: 0,
  zoom: 1,
  viewMode: 'split',
  resultUrl: null,
  resultRaster: false, // angezeigtes Ergebnis ist ein Rasterbild (PNG), kein SVG
  resultBlob: null, // angezeigtes Ergebnis als Blob (zu state.resultUrl)
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* ------------------------------------------------------------------ */
/* Einstellungen                                                      */
/* ------------------------------------------------------------------ */

/**
 * Standardwerte ergänzen. Ältere Einstellungen/Presets ohne Hauptschalter für die Restaurierung:
 * eingeschaltet, sobald eine Restaurierungsoption aktiv ist.
 */
/** Exportformate, Stick- und G-Code-Einstellungen: ändern das berechnete Ergebnis nicht, bleiben bei Vorlagen erhalten. */
const isOutputKey = (k) => k.startsWith('fmt') || k.startsWith('emb') || k.startsWith('gc');
/** Einstellungen des Pinsels, die nur neue Striche betreffen (ändern das Ergebnis nicht). */
const LIGHT_BRUSH_KEYS = ['lightBrushMode', 'lightBrushSize', 'darkBrushSize'];
/** Einstellungen des Radierers, die nur neue Striche betreffen (ändern das Ergebnis nicht). */
const ERASE_TOOL_KEYS = ['eraseBrushSize'];
/** Maßstab-Strecke: ändert das Ergebnis nicht (erst „Skalieren“ setzt die Breite). */
const SCALE_TOOL_KEYS = ['scaleLine'];
/** Einstellungen von „Bereiche aufhellen“, die nur über lightSig ins Ergebnis eingehen. */
const LIGHT_PARAM_KEYS = ['lightOn', 'lightStrokes', 'lightStrength', 'lightFeather', 'darkStrength', 'darkFeather'];
/** Einstellung der Pinselart: 'Strength', 'Feather' oder 'BrushSize' für Aufhellen (m > 0) bzw. Abdunkeln (m < 0). */
const brushVal = (s, m, name) => Number(s[`${m < 0 ? 'dark' : 'light'}${name}`]) || 0;
/** Wirkt mindestens ein Pinselstrich (Häkchen an, Striche dieser Art mit Stärke > 0)? */
const brushActive = (s) => !!s.lightOn && Array.isArray(s.lightStrokes)
  && s.lightStrokes.some((st) => brushVal(s, st.m, 'Strength') > 0);
const outputPrefs = (s) => Object.fromEntries(Object.keys(DEFAULTS).filter(isOutputKey).map((k) => [k, s[k]]));
const laserFormats = (s) => s.fmtSvg || s.fmtPng || s.fmtJpg || s.fmtBmp || s.fmtGcode;
const EMB_MODES = ['vector', 'edges', 'color', 'sine', 'art']; // Modi mit Stickdatei
const ART_STROKE = { laser: 0.15, emb: 0.4 }; // Strichbreite der Zeichnung: Laserpunkt bzw. Garn
const EMB_ART_JOIN = 2.5; // Zeichnung sticken: Lücken bis so viele mm übersticken, statt abzusetzen
/**
 * Stickdatei möglich: nur in Modi mit Vektorflächen bzw. -linien (nicht Foto/Relief) – oder bei einer
 * Vereinigung, die als Vektor nachgezeichnet sein kann. Sonst gelten die Stickformate als abgewählt (die Haken
 * bleiben gespeichert und gelten wieder, sobald man in einen passenden Modus wechselt).
 */
const embModeOk = (s) => EMB_MODES.includes(s.mode) || !!state.merge;
/** Exportformate mit Stickdatei. */
const EMB_FMT_KEYS = ['fmtPes', 'fmtDst', 'fmtExp', 'fmtJef', 'fmtVp3'];
window.EMB_FMT_KEYS = EMB_FMT_KEYS; // auch für die Tour
const anyEmbFormat = (s) => EMB_FMT_KEYS.some((k) => s[k]);
const embFormats = (s) => embModeOk(s) && anyEmbFormat(s);

function withDefaults(settings = {}) {
  const restoreOn = settings.restoreOn ?? !!(settings.restoreDenoise || settings.restoreScratches || settings.restoreFaces);
  return { ...DEFAULTS, ...settings, restoreOn };
}

/** G-Code-Werte, die zur Maschine gehören und nicht zum Motiv oder Material. */
const GC_MACHINE_KEYS = ['gcSmax', 'gcMode', 'gcOrigin', 'gcTravel'];

/**
 * G-Code-Werte beim Laden von Presets und Historie: Was zur Maschine gehört (S-Wert, Lasermodus, Nullpunkt, Leerweg),
 * bleibt immer, wie es ist – gespeicherte Einträge enthalten es auch dann, wenn es nie eingestellt wurde, und ein
 * falscher S-Wert ließe den Laser mit voller Leistung fahren. Die übrigen Werte (Leistung, Tempo …) kommen nur dann aus den aktuellen
 * Einstellungen, wenn sie fehlen, etwa bei Einträgen aus Versionen ohne G-Code.
 */
function keepGcode(settings, cur) {
  const out = { ...settings };
  for (const k of GC_MACHINE_KEYS) out[k] = cur[k];
  for (const k of Object.keys(DEFAULTS)) if (k.startsWith('gc') && k !== 'gcLayers' && !(k in out)) out[k] = cur[k];
  return out;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) return withDefaults(JSON.parse(raw));
  } catch { /* ignorieren */ }
  return { ...DEFAULTS };
}

function persistSettings() {
  try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state.settings)); } catch { /* ignorieren */ }
}

const FORMATTERS = {
  brightness: (v) => (v > 0 ? `+${v}` : `${v}`),
  contrast: (v) => (v > 0 ? `+${v}` : `${v}`),
  gamma: (v) => Number(v).toFixed(2),
  blur: (v) => (v ? Number(v).toFixed(1) : 'aus'),
  sharpen: (v) => (v ? Number(v).toFixed(1) : 'aus'),
  threshold: (v) => `${v}`,
  turdSize: (v) => `${v} px`,
  alphaMax: (v) => Number(v).toFixed(2),
  optTolerance: (v) => Number(v).toFixed(2),
  workRes: (v) => `${v} px`,
  perspArc: (v) => (Number(v) ? `${v}°` : 'flach'),
  maskThreshold: (v) => Number(v).toFixed(2),
  maskShiftMm: (v) => (Number(v) ? `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(1).replace('.', ',')} mm` : 'aus'),
  maskSmoothMm: (v) => (Number(v) ? `${Number(v).toFixed(1).replace('.', ',')} mm` : 'aus'),
  maskSpeckPct: (v) => (Number(v) ? `< ${Number(v).toFixed(1).replace('.', ',')} %` : 'aus'),
  maskHolePct: (v) => (Number(v) ? `< ${Number(v).toFixed(1).replace('.', ',')} %` : 'aus'),
  bgTolerance: (v) => `${v}`,
  edgeSensitivity: (v) => `${v}`,
  lineRes: (v) => `${v} px`,
  lineBoldMm: (v) => (Number(v) ? `${Number(v).toFixed(2)} mm` : 'aus'),
  lineWidthMm: (v) => `${Number(v).toFixed(2)} mm`,
  sineSpacingMm: (v) => `${Number(v).toFixed(1).replace('.', ',')} mm`,
  sineAmplitude: (v) => `${Math.round(Number(v) * 200)} %`,
  sineDensity: (v) => `${Number(v).toFixed(1).replace('.', ',')} / mm`,
  sineMinDensity: (v) => (Number(v) ? `${Number(v).toFixed(1).replace('.', ',')} / mm` : 'gerade'),
  colorCount: (v) => (Number(v) ? String(v) : 'Auto'),
  colorSmoothMm: (v) => (Number(v) ? `${Number(v).toFixed(2).replace('.', ',')} mm` : 'aus'),
  colorMinAreaMm2: (v) => (Number(v) ? `${Number(v).toFixed(1).replace('.', ',')} mm²` : 'aus'),
  colorOverlapMm: (v) => (Number(v) ? `${Number(v).toFixed(2).replace('.', ',')} mm` : 'aus'),
  colorPixelMm: (v) => `${Number(v).toFixed(1).replace('.', ',')} mm`,
  colorPixelGapMm: (v) => (Number(v) ? `${Number(v).toFixed(2).replace('.', ',')} mm` : 'aus'),
  embTrimMm: (v) => `${Number(v).toFixed(1).replace('.', ',')} mm`,
  artStrokeMm: (v) => `${Number(v).toFixed(2).replace('.', ',')} mm`,
  artLinesAmount: (v) => `${Math.round(Number(v) * 100)} %`,
  artLinesMinMm: (v) => (Number(v) ? `${Number(v).toFixed(1).replace('.', ',')} mm` : 'alle'),
  artLayers: (v) => (Number(v) > 1 ? String(v) : 'eine'),
  artBlank: (v) => (Number(v) ? `heller als ${Math.round((1 - Number(v)) * 100)} %` : 'nichts'),
  gcOverscan: (v) => (Number(v) ? `${Number(v).toFixed(1).replace('.', ',')} mm` : 'aus'),
  sineStrokeMm: (v) => `${Number(v).toFixed(2).replace('.', ',')} mm`,
  outlineOffsetMm: (v) => `${Number(v).toFixed(1)} mm`,
  shapeTolMm: (v) => `${Number(v).toFixed(2).replace('.', ',')} mm`,
  lineSmoothMm: (v) => (Number(v) ? `${Number(v).toFixed(2).replace('.', ',')} mm` : 'aus'),
  lineMinMm: (v) => (Number(v) ? `< ${Number(v).toFixed(1).replace('.', ',')} mm` : 'aus'),
  outlineCloseMm: (v) => (Number(v) ? `${Number(v).toFixed(1)} mm` : 'aus'),
  subjectLineMm: (v) => `${Number(v).toFixed(2)} mm`,
  faceStrength: (v) => `${Math.round(Number(v) * 100)} %`,
  mouthStrength: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'aus'),
  noseStrength: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'aus'),
  chinStrength: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'aus'),
  cheekStrength: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'aus'),
  faceShadowStrength: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'aus'),
  lightStrength: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'aus'),
  lightBrushSize: (v) => `${Number(v).toFixed(1).replace('.', ',')} %`,
  lightFeather: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'hart'),
  darkStrength: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'aus'),
  darkBrushSize: (v) => `${Number(v).toFixed(1).replace('.', ',')} %`,
  darkFeather: (v) => (Number(v) ? `${Math.round(Number(v) * 100)} %` : 'hart'),
  eraseBrushSize: (v) => `${Number(v).toFixed(1).replace('.', ',')} %`,
  scratchSensitivity: (v) => `${v}`,
  faceRestoreStrength: (v) => `${Math.round(Number(v) * 100)} %`,
  faceFidelity: (v) => `${Math.round(Number(v) * 100)} %`,
  textPad: (v) => (Number(v) ? `${Number(v).toFixed(1)} × Zeilenhöhe` : 'nur Schrift'),
  textBold: (v) => (Number(v) > 0 ? `+${v}` : `${v}`),
  textSens: (v) => `${v}`,
  textUnclip: (v) => `${Number(v).toFixed(1)}×`,
  textMerge: (v) => (Number(v) ? `${Number(v).toFixed(1)} × Zeilenhöhe` : 'nur überlappende'),
  textMinPct: (v) => (Number(v) ? `${Number(v).toFixed(2).replace(/0$/, '')} % der Höhe` : 'aus'),
  textMaxPct: (v) => (Number(v) >= 100 ? 'keine Grenze' : `${v} % der Höhe`),
};

/** Hinweis unter der Modellauswahl (Modus Linien, KI). */
const LINE_HINTS = {
  fine: 'Zeichnet Fotos wie von Hand nach, mit vielen Details und Schraffur. Höherer Detailgrad = feinere Linien, dauert länger.',
  contour: 'Dicke, geschlossene Umrisse mit wenig Schraffur – gut für kleine Gravuren. Höherer Detailgrad = mehr Umrisse.',
  sketch: 'Zarte, lockere Bleistiftstriche mit wenig Details. Bei blassem Ergebnis die Linienschwelle erhöhen.',
  portrait: 'Nur für Porträts: Gesicht wie mit Tusche gezeichnet, Haare als dunkle Fläche. Rechnet immer mit 512 px (kein Detailgrad) – Gesicht möglichst groß und mittig.',
  teed: 'Kantendetektor: feine, durchgehende Umrisse. Zeichnet auch Strukturen wie Stoff oder Holzmaserung mit – ggf. vorher freistellen.',
};

/** Stickformate im Modus Foto und Relief ausgegraut (dort entsteht keine Stickdatei), Stickeinstellungen nur mit einem Stickformat. */
function syncEmbFormats() {
  const s = state.settings;
  for (const el of $$(EMB_FMT_KEYS.map((k) => `[data-key="${k}"]`).join(', '))) {
    el.disabled = !embModeOk(s);
    el.closest('label').classList.toggle('disabled', el.disabled);
  }
  $('#emb-group').hidden = !embFormats(s);
}

function syncControls() {
  const s = state.settings;
  for (const el of $$('[data-key]')) {
    const key = el.dataset.key;
    if (el.type === 'checkbox') el.checked = !!s[key];
    else el.value = s[key];
  }
  for (const out of $$('output[data-for]')) {
    const key = out.dataset.for;
    out.textContent = FORMATTERS[key] ? FORMATTERS[key](s[key]) : s[key];
  }
  // Modus ohne Stickdatei (Foto, Relief) gewählt, z. B. aus der Historie: zurück zu den Laser-Presets
  if (presetTab() === 'emb' && !EMB_MODES.includes(s.mode)) {
    ui.presetTab = 'laser';
    saveUi();
    renderPresets();
  }
  for (const btn of $$('#mode button')) {
    // „Wellen (klassisch)“ ist ein Stil der Zeichnung
    btn.classList.toggle('active', btn.dataset.value === (s.mode === 'sine' ? 'art' : s.mode));
    // Presets „Sticken“: Foto und Relief ausgegraut
    btn.disabled = presetTab() === 'emb' && !EMB_MODES.includes(btn.dataset.value);
    if (btn.dataset.tip === undefined) btn.dataset.tip = btn.title;
    btn.title = btn.disabled ? 'Liefert keine Stickdatei – zum Lasern oben bei den Presets auf „Lasern“ umschalten' : btn.dataset.tip;
  }
  for (const g of $$('[data-mode]')) g.hidden = !g.dataset.mode.split(' ').includes(s.mode);
  syncEmbFormats();
  for (const el of $$('[data-algo]')) el.hidden = s.ditherAlgo !== el.dataset.algo;
  for (const el of $$('[data-bg]')) el.hidden = !el.dataset.bg.split(' ').includes(s.bgRemove);
  for (const el of $$('[data-edge]')) el.hidden = el.dataset.edge !== s.edgeMethod;
  for (const el of $$('[data-line-hide]')) el.hidden = el.dataset.lineHide.split(' ').includes(s.lineStyle);
  $('#line-model-hint').textContent = LINE_HINTS[s.lineStyle] || LINE_HINTS.fine;
  for (const el of $$('[data-show]')) el.hidden = !s[el.dataset.show];
  // data-if="schlüssel:wert1 wert2" – sichtbar, wenn die Einstellung einen der Werte hat
  for (const el of $$('[data-if]')) {
    const [key, values] = el.dataset.if.split(':');
    el.hidden = !values.split(' ').includes(String(s[key]));
  }
  syncFilterUi();
  syncArtUi();
  syncGcodeUi();
  const seeds = s.bgSeeds.length;
  $('#btn-clear-seeds').textContent = seeds ? `Klickpunkte zurücksetzen (${seeds})` : 'Klickpunkte zurücksetzen';
  $('#btn-clear-seeds').disabled = !seeds;
  const pts = s.samPoints.length;
  $('#btn-clear-sam').textContent = pts ? `Punkte zurücksetzen (${pts})` : 'Punkte zurücksetzen';
  $('#btn-clear-sam').disabled = !pts;
  updatePickUi();
  syncPerspUi();
  setLightPaint(state.lightPaint); // prüft Häkchen und Modus erneut (Preset, Historie) und zeichnet die Knöpfe
  setErasePaint(state.erasePaint);
  setScaleTool(state.scaleTool);
  setCheckTool(state.checkTool);
  setRelief3d(state.relief3d); // schließt beim Wechsel in einen anderen Modus

  $('#face-info').hidden = !(s.faceBoost || s.faceShadow);
  $('#mode-hint').textContent = MODE_HINTS[s.mode];
  refreshInfoToggles();
  updateHeightField();
  refreshStages();
}

/*
 * Lange Erklärungen (.hint.info) sind standardmäßig eingeklappt und lassen sich je Abschnitt über
 * ein kleines ⓘ in der Überschrift einblenden. Der Zustand bleibt je Abschnitt gespeichert.
 */
const INFO_KEY = 'pic2laser.infoOpen';

function loadInfoOpen() {
  try { return new Set(JSON.parse(localStorage.getItem(INFO_KEY) || '[]')); } catch { return new Set(); }
}

function bindInfoToggles() {
  const open = loadInfoOpen();
  const makeButton = (id, label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'info-btn';
    btn.textContent = 'i';
    btn.title = 'Erklärungen ein-/ausblenden';
    btn.setAttribute('aria-label', `Erklärungen zu „${label}“ ein-/ausblenden`);
    btn.groups = []; // Abschnitte, deren Erklärungen dieses ⓘ ein-/ausblendet
    btn.apply = (on) => {
      for (const g of btn.groups) g.classList.toggle('info-open', on);
      btn.setAttribute('aria-expanded', String(on));
    };
    btn.addEventListener('click', () => {
      const on = btn.getAttribute('aria-expanded') !== 'true';
      btn.apply(on);
      const shownGroup = btn.groups.find((g) => !g.closest('[hidden]'));
      if (on && shownGroup) revealInStage(shownGroup);
      const ids = [...loadInfoOpen()].filter((x) => x !== id);
      if (on) ids.push(id);
      try { localStorage.setItem(INFO_KEY, JSON.stringify(ids)); } catch { /* nur Komfort */ }
    });
    return btn;
  };
  const barButtons = new Map(); // Kopfzeile eines Bereichs → ein gemeinsames ⓘ
  for (const group of $$('.group')) {
    const h3 = group.querySelector('h3');
    if (!h3 || !group.querySelector('.hint.info')) continue;
    // Einzige Abschnitte eines Bereichs (z. B. je Modus einer, Überschrift = Kopfzeile des Bereichs):
    // ein gemeinsames ⓘ in der Kopfzeile statt eines je Abschnitt
    const bar = group.classList.contains('solo') ? group.closest('.stage')?.querySelector('.stage-bar') : null;
    if (bar) {
      const stage = bar.closest('.stage');
      const id = `stage:${stage.dataset.stage}`;
      let btn = barButtons.get(bar);
      if (!btn) {
        btn = makeButton(id, stage.querySelector('.stage-title')?.textContent.trim() || 'Bereich');
        barButtons.set(bar, btn);
        bar.append(btn);
      }
      btn.groups.push(group);
      // früher hatte jeder Abschnitt ein eigenes ⓘ (gemerkt unter seiner Überschrift) – das übernehmen
      btn.apply(open.has(id) || btn.groups.some((g) => open.has(g.querySelector('h3').textContent.trim())));
      continue;
    }
    const id = h3.textContent.trim();
    const btn = makeButton(id, id);
    btn.groups.push(group);
    btn.apply(open.has(id));
    // Kompakte Abschnitte (nur eine Checkbox, Überschrift unsichtbar): ⓘ hinter die Checkbox
    const host = group.classList.contains('compact') ? group.querySelector(':scope > label.check') : null;
    if (host) host.append(btn);
    else {
      h3.classList.add('has-info');
      h3.append(btn);
    }
  }
}

/** ⓘ nur zeigen, wenn in seinen Abschnitten gerade eine Erklärung sichtbar wäre (abhängig von Modus/Optionen). */
function refreshInfoToggles() {
  for (const btn of $$('.info-btn')) {
    const groups = btn.groups || [btn.closest('.group')];
    btn.hidden = !groups.some((g) => [...g.querySelectorAll('.hint.info')].some((h) => h.textContent.trim() && !h.closest('[hidden]')));
  }
}

/*
 * Einklappbare Bereiche der Seitenleiste (Vorbereitung, Einstellungen des Modus, Vektorisierung, Formen verbessern, Schrift & Konturen, Ausgabe). Eingeklappt zeigt die Kopfzeile,
 * was darin eingeschaltet ist; ein Punkt markiert Bereiche, in denen etwas vom Standard abweicht.
 * Beim Start der App sind alle Bereiche eingeklappt.
 */
const STAGE_DEFAULT_COLLAPSED = { mode: false, vectorize: false, shapes: false, prep: true, extras: false, output: false };
// Kurznamen für die Kopfzeilen von „Vektorisierung“ und „Formen verbessern“
const VECTORIZE_NAMES = { threshold: 'Schwellwert', turdSize: 'Flecken', alphaMax: 'Ecken', optTolerance: 'Kurven', workRes: 'Auflösung' };
const SHAPE_NAMES = { smoothContours: 'Glatte Konturen', lineClean: 'Ruhige Linien', shapeFit: 'Formen begradigen' };
const BG_SHORT = {
  ai: 'U²-Net', isnet: 'IS-Net', ben2: 'BEN2', birefnet: 'BiRefNet', modnet: 'MODNet',
  sam: 'MobileSAM', sam2: 'SAM 2.1', sky: 'Himmel', skyai: 'Himmel (BEN2)', color: 'nach Farbe',
};
const ADJUST_KEYS = ['brightness', 'contrast', 'gamma', 'blur', 'sharpen', 'invert'];
const FORMAT_KEYS = [['fmtSvg', 'SVG'], ['fmtPng', 'PNG'], ['fmtJpg', 'JPG'], ['fmtBmp', 'BMP'], ['fmtPes', 'PES'], ['fmtDst', 'DST'], ['fmtExp', 'EXP'], ['fmtJef', 'JEF'], ['fmtVp3', 'VP3'], ['fmtGcode', 'G-Code']];

function stageCollapsed(id) {
  const c = ui.stages || {};
  return id in c ? !!c[id] : !!STAGE_DEFAULT_COLLAPSED[id];
}

function setStageCollapsed(stage, collapsed, remember = true) {
  stage.classList.toggle('collapsed', collapsed);
  stage.querySelector('.stage-head').setAttribute('aria-expanded', String(!collapsed));
  if (remember) {
    ui.stages = { ...(ui.stages || {}), [stage.dataset.stage]: collapsed };
    saveUi();
  }
}

/** Öffnet den Bereich, in dem ein Element liegt (z. B. für die Tour). */
const tempOpenStages = new Set(); // von der Tour nur vorübergehend aufgeklappt

function revealInStage(el, temporary = false) {
  const stage = el?.closest?.('.stage');
  if (!stage || !stage.classList.contains('collapsed')) return;
  setStageCollapsed(stage, false, !temporary);
  if (temporary) tempOpenStages.add(stage);
  refreshStagesAll();
}

/** Nach der Tour: Bereiche, die sie aufgeklappt hat, wieder zuklappen (sofern nicht inzwischen von Hand bedient). */
function restoreRevealedStages() {
  for (const stage of tempOpenStages) {
    if (stageCollapsed(stage.dataset.stage)) setStageCollapsed(stage, true, false);
  }
  tempOpenStages.clear();
  refreshStagesAll();
}
window.revealInStage = revealInStage;
window.restoreRevealedStages = restoreRevealedStages;

function bindStages() {
  for (const stage of $$('.stage')) {
    // Bei jedem Start alles eingeklappt (Handy und PC) – und so merken, damit die Tour
    // die von ihr geöffneten Bereiche danach wieder zuklappt
    setStageCollapsed(stage, true);
    stage.querySelector('.stage-head').addEventListener('click', () => {
      tempOpenStages.delete(stage);
      setStageCollapsed(stage, !stage.classList.contains('collapsed'));
      refreshStagesAll();
    });
  }
  // Knopf in der Modus-Überschrift: alle sichtbaren Bereiche auf- bzw. zuklappen
  $('#btn-stages-all').addEventListener('click', () => {
    const stages = $$('.stage').filter((s) => !s.hidden);
    const expand = stages.some((s) => s.classList.contains('collapsed'));
    for (const s of stages) setStageCollapsed(s, !expand);
    tempOpenStages.clear();
    refreshStagesAll();
  });
}

/** Alle Bereiche einklappen (Zurücksetzen der Einstellungen) – und so merken. */
function collapseAllStages() {
  for (const s of $$('.stage')) setStageCollapsed(s, true);
  tempOpenStages.clear();
  refreshStagesAll();
}

/** Symbol und Tooltip des Knopfs „Alle auf-/zuklappen“ passend zum Zustand. */
function refreshStagesAll() {
  const btn = $('#btn-stages-all');
  const expand = $$('.stage').some((s) => !s.hidden && s.classList.contains('collapsed'));
  const label = expand ? 'Alle Bereiche aufklappen' : 'Alle Bereiche einklappen';
  btn.classList.toggle('expand', expand);
  btn.title = label;
  btn.setAttribute('aria-label', label);
}

const shown = (el) => !!el && !el.closest('[hidden]');

/** Kurzfassung je Bereich: aktive Punkte – leer, wenn nichts eingeschaltet ist. */
function stageActive(id) {
  const s = state.settings;
  const parts = [];
  if (id === 'output') {
    const h = $('#heightMm').value;
    parts.push(`${String(round1(s.widthMm)).replace('.', ',')}${h ? ` × ${String(h).replace('.', ',')}` : ''} mm`);
    const fmts = FORMAT_KEYS.filter(([k]) => s[k] && !$(`[data-key="${k}"]`)?.disabled).map(([, n]) => n);
    parts.push(fmts.length ? fmts.join(', ') : 'kein Format');
    return parts;
  }
  if (id === 'mode') return []; // Kopfzeile zeigt das Verfahren (stageContents), kein Punkt
  if (id === 'vectorize') {
    for (const [k, name] of Object.entries(VECTORIZE_NAMES)) {
      const out = $(`#stage-vectorize output[data-for="${k}"]`);
      if (shown(out) && s[k] !== DEFAULTS[k]) parts.push(`${name} ${out.textContent}`);
    }
    return parts;
  }
  if (id === 'shapes') {
    for (const [k, name] of Object.entries(SHAPE_NAMES)) {
      const cb = $(`#stage-shapes [data-key="${k}"]`);
      if (shown(cb) && cb.checked) parts.push(name);
    }
    return parts;
  }
  // In der Reihenfolge der Abschnitte (= Verarbeitungsreihenfolge). Kompakte Abschnitte: Hauptschalter
  // (erste Checkbox) an und Abschnitt im Modus sichtbar
  for (const g of $$(`#stage-${id} .stage-body > .group`)) {
    if (g.hidden) continue;
    const title = g.querySelector('h3')?.firstChild?.textContent.trim();
    if (g.classList.contains('compact')) {
      // jeder eigene Schalter des Abschnitts zählt (Gesichter: hervorheben oder Schatten aufhellen)
      // Bereiche aufhellen: erst aktiv, wenn auch ein Strich wirkt
      if (g.dataset.sum === 'Bereiche') {
        if (brushActive(s)) parts.push(g.dataset.sum);
      } else if ([...g.querySelectorAll(':scope > label.check input[type=checkbox]')].some((c) => c.checked)) parts.push(g.dataset.sum);
    } else if (g.dataset.sum === 'Radieren') {
      if (s.eraseStrokes.length) parts.push(`Radiert (${s.eraseStrokes.length})`);
    } else if (title === 'Freistellen') {
      if (s.bgRemove !== 'none') parts.push(`Freistellen (${BG_SHORT[s.bgRemove] || s.bgRemove})`);
    } else if (title === 'Verbesserung') {
      if (s.perspective) parts.push('Verzerrung');
      if (s.upscale) parts.push('KI-Vergrößerung');
    } else if (title === 'Bildanpassung') {
      if (ADJUST_KEYS.some((k) => s[k] !== DEFAULTS[k])) parts.push('Bildanpassung');
    } else if (title === 'Filter') {
      const n = Filters.active(s.filters).length;
      if (n) parts.push(n > 1 ? `Filter (${n})` : 'Filter');
    }
  }
  return parts;
}

/** Inhalt eines Bereichs (für die Kopfzeile, wenn nichts eingeschaltet ist). */
function stageContents(stage) {
  if (stage.dataset.stage === 'vectorize') return ['Standardwerte'];
  if (stage.dataset.stage === 'mode') {
    // erste Auswahl des sichtbaren Abschnitts, z. B. „KI-Strichzeichnung“ bei Linien
    const sel = [...stage.querySelectorAll('.stage-body > .group:not([hidden]) select')].find(shown);
    return sel?.selectedOptions[0] ? [sel.selectedOptions[0].textContent.trim()] : [];
  }
  if (stage.dataset.stage === 'shapes') {
    return Object.entries(SHAPE_NAMES).filter(([k]) => shown($(`#stage-shapes [data-key="${k}"]`))).map(([, n]) => n);
  }
  return [...stage.querySelectorAll('.stage-body > .group')]
    .filter((g) => !g.hidden)
    .map((g) => g.dataset.sum || g.querySelector('h3')?.firstChild?.textContent.trim())
    .filter(Boolean);
}

function refreshStages() {
  for (const stage of $$('.stage')) {
    const id = stage.dataset.stage;
    stage.hidden = ![...stage.querySelectorAll('.stage-body > .group')].some((g) => !g.hidden);
    if (id === 'mode' && !stage.hidden) {
      // Titel = Abschnitt des gewählten Modus (Linien, Zeichnung, Farben …)
      const h3 = stage.querySelector('.stage-body > .group:not([hidden]) > h3');
      stage.querySelector('.stage-title').textContent = h3?.firstChild?.textContent.trim() || 'Modus';
    }
    const active = stageActive(id);
    const sum = stage.querySelector('.stage-sum');
    stage.querySelector('.stage-dot').hidden = id === 'output' || !active.length;
    const on = id === 'output' || active.length > 0;
    sum.textContent = (on ? active : stageContents(stage)).join(' · ');
    sum.classList.toggle('on', on);
    sum.title = sum.textContent;
  }
  refreshStagesAll();
}

/** Zahnrad oben rechts: KI-Modelle, Schriften, Leistung … */
function bindAppMenu() {
  const btn = $('#btn-app-menu');
  const menu = $('#app-menu');
  const place = () => {
    const r = btn.getBoundingClientRect();
    menu.style.top = `${r.bottom + 6}px`;
    menu.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
  };
  const open = (on) => {
    menu.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    btn.classList.toggle('active', on);
    if (on) { place(); menu.querySelector('.menu-item')?.focus(); }
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(menu.hidden); });
  for (const item of menu.querySelectorAll('.menu-item')) item.addEventListener('click', () => open(false));
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) open(false);
  });
  window.addEventListener('keydown', (e) => {
    if (menu.hidden || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open(false);
    btn.focus();
  }, true);
  window.addEventListener('resize', () => { if (!menu.hidden) place(); });
}

function updateHeightField() {
  const h = $('#heightMm');
  if (document.activeElement === h) return;
  if (state.source) {
    const { width, height } = state.source.bitmap;
    h.value = round1((state.settings.widthMm * height) / width);
    h.disabled = false;
  } else {
    h.value = '';
    h.disabled = true;
  }
}

function round1(v) { return Math.round(v * 10) / 10; }

function setSetting(key, value) {
  const lightBefore = LIGHT_PARAM_KEYS.includes(key) ? lightSig(state.settings) : null;
  // Wechsel zwischen Graustufen und Farbe: die Bearbeitungen hängen an Farben der jeweils anderen
  // Trennung und würden sonst zufällig auf eine andere Ebene treffen
  if (key === 'colorPalette' && (value === 'gray') !== (state.settings.colorPalette === 'gray')) state.settings.colorEdits = [];
  // Zeichnung: Strichbreite mit umstellen, solange sie noch auf der Vorgabe steht
  if (key === 'artUse' && value !== state.settings.artUse && state.settings.artStrokeMm === ART_STROKE[state.settings.artUse]) state.settings.artStrokeMm = ART_STROKE[value];
  state.settings[key] = value;
  if (PERSP_KEYS.includes(key)) perspChanged(key);
  persistSettings();
  syncControls();
  if (key === 'bgSeeds' || key === 'samPoints' || key === 'bgRemove' || key === 'lightStrokes' || key === 'lightFeather' || key === 'darkFeather' || key === 'eraseStrokes' || key === 'scaleLine' || PERSP_KEYS.includes(key)) renderMarkers();
  // Abschnitt gibt es im Relief nicht; ausgeschaltet wird nicht weiter gemalt
  if ((key === 'mode' && state.settings.mode === 'relief') || (key === 'lightOn' && !state.settings.lightOn)) setLightPaint(false);
  updatePresetHint();
  if (key === 'widthMm' || key === 'scaleLine') { syncScaleUi(); syncCheckUi(); }
  if (LIGHT_BRUSH_KEYS.includes(key) || ERASE_TOOL_KEYS.includes(key) || SCALE_TOOL_KEYS.includes(key) || (lightBefore !== null && lightBefore === lightSig(state.settings))) {
    // nur Werkzeug für neue Striche bzw. ohne Wirkung (Häkchen aus, Regler einer ungenutzten Pinselart)
  } else if (key.startsWith('emb') || EMB_FMT_KEYS.includes(key)) {
    scheduleEmbRefresh(); // Stiche neu planen (Vorschau, Herausziehen) – ohne neue Berechnung
  } else if (!isOutputKey(key)) {
    state.cancelRetries = 0; // neue Eingabe: wieder Neustarts erlauben
    dragReady = false; // bis zum neuen Ergebnis nicht das veraltete herausziehen
    scheduleProcess();
  } else scheduleDragPrepare(); // andere Formate bzw. G-Code zum Herausziehen
}

function bindControls() {
  for (const el of $$('[data-key]')) {
    const key = el.dataset.key;
    const handler = () => {
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.type === 'range' || el.type === 'number') {
        if (el.value.trim() === '') return; // leeres Feld (neue Zahl wird gerade getippt) ist nicht 0
        v = Number(el.value);
        if (!Number.isFinite(v)) return;
        if (el.type === 'number') {
          const min = Number(el.min), max = Number(el.max);
          if (v < min || v > max) return; // Während der Eingabe ungültige Werte ignorieren
        }
      } else v = el.value;
      setSetting(key, v);
    };
    el.addEventListener(el.type === 'range' ? 'input' : 'change', handler);
    if (el.type === 'number') {
      el.addEventListener('input', handler);
      // leer gelassen: beim Verlassen wieder den geltenden Wert zeigen
      el.addEventListener('blur', () => { if (el.value.trim() === '') el.value = state.settings[key]; });
    }
  }

  $('#heightMm').addEventListener('input', (e) => {
    const h = Number(e.target.value);
    if (!state.source || !(h >= 1 && h <= 2000)) return;
    const { width, height } = state.source.bitmap;
    // nie 0 mm (sehr schmale Bilder mit kleiner Höhe) – sonst Division durch 0 in der Verarbeitung
    setSetting('widthMm', Math.max(0.1, round1((h * width) / height)));
  });

  for (const btn of $$('#mode button')) {
    btn.addEventListener('click', () => (btn.dataset.value === 'art' ? enterArtMode() : setSetting('mode', btn.dataset.value)));
  }
  $('#btn-clear-seeds').addEventListener('click', () => setSetting('bgSeeds', []));
  $('#btn-clear-sam').addEventListener('click', () => setSetting('samPoints', []));
  $('#btn-color-reset').addEventListener('click', () => setSetting('colorEdits', []));

  // Anzeige: entfernten Hintergrund rot markieren oder ausblenden (nur Vorschau)
  $('#bg-hide').checked = ui.hideBackground;
  $('#bg-hide').addEventListener('change', async (e) => {
    ui.hideBackground = e.target.checked;
    saveUi();
    const v = state.lastView;
    if (state.source && v && v.mask) {
      try {
        await updateOriginalView(v.s, v.mask, v.base);
      } catch (err) {
        console.error(err);
      }
    }
  });

  // Klick ins Original: Hintergrundpunkt (nach Farbe) bzw. Motiv-/Ausschlusspunkt (Objekt anklicken).
  // Ein Klick auf einen vorhandenen Punkt (Plus/Minus) entfernt ihn wieder.
  const pickPoints = () => (usesSeeds(state.settings.bgRemove) ? state.settings.bgSeeds : state.settings.samPoints);
  const pickActive = () => !!state.source && (usesSeeds(state.settings.bgRemove) || isSam(state.settings.bgRemove));
  const pick = (e, negative) => {
    if (state.perspEdit || state.lightPaint || state.scaleTool) return; // Ecken anpassen / Malen / Maßstab: Klicks gehören dem Werkzeug
    // Pipette (Modus Farbflächen) hat Vorrang, solange sie für eine Farbe scharf ist
    if (Eyedrop.target || (!pickActive() && colorPickActive())) { eyedropClick(e); return; }
    if (!pickActive()) return;
    const mode = state.settings.bgRemove;
    const hit = markerAt(e.currentTarget, e, pickPoints());
    if (hit >= 0) {
      const points = pickPoints().filter((_, i) => i !== hit);
      setSetting(usesSeeds(mode) ? 'bgSeeds' : 'samPoints', points);
      return;
    }
    const p = imagePointFromEvent(e.currentTarget, e);
    if (!p) return;
    if (usesSeeds(mode)) setSetting('bgSeeds', [...state.settings.bgSeeds, p]);
    else setSetting('samPoints', [...state.settings.samPoints, { ...p, positive: !negative }]);
  };
  $('#img-original').addEventListener('click', (e) => pick(e, e.altKey));
  $('#img-original').addEventListener('contextmenu', (e) => {
    if (state.perspEdit || state.lightPaint || state.scaleTool) return;
    if (Eyedrop.target) { e.preventDefault(); armEyedrop(null, true); return; } // Rechtsklick bricht die Pipette ab
    if (!isSam(state.settings.bgRemove)) return;
    e.preventDefault();
    pick(e, true);
  });
  // Mauszeiger: Hand über einem Punkt (anklicken = entfernen), sonst Fadenkreuz
  $('#img-original').addEventListener('mousemove', (e) => {
    if (state.lightPaint || state.scaleTool) return; // Pinselspitze bzw. Maßstab zeigt die Marker-Ebene
    const over = !state.perspEdit && !Eyedrop.target && pickActive() && markerAt(e.currentTarget, e, pickPoints()) >= 0;
    e.currentTarget.style.cursor = over ? 'pointer' : '';
    e.currentTarget.title = over ? 'Klicken, um diesen Punkt zu entfernen' : '';
  });

  // Doppelklick auf einen Regler setzt ihn zurück
  for (const el of $$('input[type=range][data-key]')) {
    el.addEventListener('dblclick', () => setSetting(el.dataset.key, DEFAULTS[el.dataset.key]));
  }

  $('#btn-auto-threshold').addEventListener('click', (e) => {
    e.preventDefault();
    if (!state.source) return;
    const s = state.settings;
    // wie in der Umwandlung: das gefilterte bzw. aufgehellte Bild, nicht das Original
    const bmp = state.lastLitBase || state.lastViewBase || state.source.bitmap;
    const { w, h } = Processing.targetSize(bmp.width, bmp.height, s);
    let gray = Processing.toGray(bmp, w, h, s);
    gray = Processing.sharpen(gray, w, h, s.sharpen);
    gray = Processing.adjust(gray, s);
    setSetting('threshold', Processing.otsu(gray));
    toast(`Schwellwert automatisch auf ${state.settings.threshold} gesetzt`);
  });

  $('#btn-reset').addEventListener('click', () => {
    const keep = outputPrefs(state.settings);
    for (const k of Object.keys(keep)) if (k.startsWith('emb')) delete keep[k]; // Stickeinstellungen zurücksetzen
    state.settings = { ...DEFAULTS, ...keep, bgSeeds: [], samPoints: [], colorEdits: [], lightStrokes: [], eraseStrokes: [], scaleLine: null };
    state.scaleLive = null; // angefangener Kreis gehört zur verworfenen Einstellung
    state.scaleHover = null;
    setPerspEdit(false);
    setLightPaint(false);
    setErasePaint(false);
    state.activePreset = null;
    state.cancelRetries = 0;
    dragReady = false;
    renderPresets();
    persistSettings();
    syncControls();
    collapseAllStages(); // frischer Start: alle Bereiche zu (Handy und PC)
    scheduleProcess();
  });
}

/* ------------------------------------------------------------------ */
/* Presets                                                            */
/* ------------------------------------------------------------------ */

// Mitgelieferte Vorlagen, gegliedert nach Art des Eingangsbilds
// (nur die Abweichungen von den Standardwerten; Ausgabegröße und Exportformate bleiben erhalten)
/** Gemeinsame Einstellungen der Stickerei-Vorlagen mit Zeichenstilen: Grundwerte für Garn, PES-Export. */
const EMB_ART = { mode: 'art', artUse: 'emb', artStrokeMm: 0.4, fmtPes: true };
/** Gemeinsame Einstellungen der Stickerei-Vorlagen: Farbflächen auf Brother-Garne, PES-Export. */
const EMB_LOGO = { mode: 'color', colorCount: 0, colorPalette: 'brother', colorSmoothMm: 0.3, colorSkipBg: true, workRes: 2000, alphaMax: 1.1, fmtPes: true };

/** Eintrag der Filterliste für eine Vorlage; nicht genannte Regler stehen auf ihrem Startwert. */
const presetFilter = (t, p) => ({ t, on: true, p: { ...Filters.defaults(t), ...p } });

const BUILTIN_PRESETS = [
  // ---- Logos, Schrift & Grafik ----
  {
    group: 'Logos, Schrift & Grafik', name: 'Logo / Schrift (sauber)',
    desc: 'Für saubere Logos, Schriftzüge und Vektorgrafiken mit klaren Kanten.',
    settings: { mode: 'vector', threshold: 128, turdSize: 4, alphaMax: 1, optTolerance: 0.2, workRes: 2000 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Logo aus kleinem Bild / Screenshot',
    desc: 'Für kleine, verpixelte oder unscharfe Logos (z. B. aus dem Internet): KI-Vergrößerung glättet die Kanten.',
    settings: { mode: 'vector', upscale: true, blur: 0.5, threshold: 128, turdSize: 8, alphaMax: 1.1, optTolerance: 0.3, workRes: 2400 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Strichzeichnung mit Logo / Schrift',
    desc: 'Für Fotos mit Logo oder Schriftzug (z. B. Fahrzeuge, Schilder, Werbung): Motiv als Strichzeichnung, Schrift und Logos sauber gefüllt.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineRes: 1024, threshold: 150, textClean: true, textPad: 1.5, textBold: 0 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Fotogravur mit Logo / Schrift',
    desc: 'Für Fotos mit Logo oder Schriftzug: Motiv gerastert, Schrift und Logos scharf und gefüllt statt gepunktet.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, contrast: 15, sharpen: 0.6, textClean: true, textPad: 1.5, textBold: 0 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Clipart / Comic',
    desc: 'Für Comics, Cliparts und Malvorlagen mit schwarzen Konturen – feine Linien bleiben erhalten.',
    settings: { mode: 'vector', threshold: 140, turdSize: 3, alphaMax: 0.9, optTolerance: 0.15, workRes: 2400 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Handschrift / Unterschrift (Scan)',
    desc: 'Für eingescannte oder fotografierte Handschrift auf Papier: hebt den Kontrast und entfernt Papierflecken.',
    settings: { mode: 'vector', contrast: 35, brightness: 10, blur: 0.5, threshold: 135, turdSize: 12, alphaMax: 1.2, optTolerance: 0.3, workRes: 2500 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Bleistift- / Tuschezeichnung (Scan)',
    desc: 'Für gescannte Zeichnungen und Skizzen: helle Striche werden kräftiger, Papierstruktur verschwindet.',
    settings: { mode: 'vector', contrast: 45, brightness: 15, gamma: 0.8, sharpen: 0.4, threshold: 160, turdSize: 6, workRes: 2500 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Schild / Piktogramm (exakte Formen)',
    desc: 'Für Schilder, Piktogramme und technische Grafiken: Kanten werden zu exakten Geraden, Kreisen und rechten Winkeln.',
    settings: { mode: 'vector', threshold: 128, turdSize: 8, alphaMax: 1, optTolerance: 0.2, workRes: 2400, shapeFit: true, shapeTolMm: 0.15, shapeSnap: true },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Pixeliges Logo / Icon glätten',
    desc: 'Für winzige Logos, Icons und Favicons mit sichtbaren Pixelstufen: KI vergrößert und rundet die Umrisse.',
    settings: { mode: 'vector', smoothContours: true, threshold: 128, turdSize: 8, alphaMax: 1.2, optTolerance: 0.3, workRes: 2400 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Stempel (Gummi, invertiert)',
    desc: 'Für Gummistempel: Der Hintergrund wird graviert, das Motiv bleibt erhaben. In LightBurn spiegeln!',
    settings: { mode: 'vector', invert: true, threshold: 128, turdSize: 10, alphaMax: 1, optTolerance: 0.2, workRes: 2400 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Fahrzeug / Maschine mit Schriftzug – Linien',
    desc: 'Für Autos, Traktoren und Maschinen: kräftige, ruhige Umrisse, Schriftzüge und Logos bleiben gefüllt.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'contour', lineRes: 1024, threshold: 150, lineClean: true, lineSmoothMm: 0.3, lineMinMm: 1.5, textClean: true, textPad: 1.5, shapeOrder: 'before' },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Helles farbiges Logo (Gelb, Orange, Rot)',
    desc: 'Für Logos in Gelb, Orange oder Rot auf weißem Grund, die sonst zu hell sind und verschwinden: Der Farbfilter „Blau“ macht sie schwarz. Für hellblaue oder grüne Logos im Filter „Graustufen“ auf „Rot“ stellen.',
    settings: { mode: 'vector', filters: [presetFilter('gray', { mix: 'blue' }), presetFilter('levels', { black: 20, white: 90 })], threshold: 150, turdSize: 6, alphaMax: 1, optTolerance: 0.2, workRes: 2000 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Kreidetafel / helle Schrift auf Dunkel',
    desc: 'Für Kreidetafeln, Blaupausen und weiße Schrift auf dunklem Grund: Das Bild wird umgekehrt, graviert wird nur die helle Zeichnung. Wolkige Flecken vom Wischen verschwinden.',
    settings: { mode: 'vector', filters: [presetFilter('gray'), presetFilter('invert'), presetFilter('unsharp', { radius: 20, amount: 1.5 }), presetFilter('levels', { black: 25, white: 80 })], threshold: 120, turdSize: 10, alphaMax: 1.1, optTolerance: 0.3, workRes: 2400 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Skizze / Notiz abfotografiert (mit Schatten)',
    desc: 'Für Zeichnungen und Handschrift, mit dem Handy auf dem Tisch fotografiert: gleicht Schatten und graues Papier aus, übrig bleiben nur die Striche.',
    settings: { mode: 'vector', filters: [presetFilter('gray'), presetFilter('flat', { radius: 30 }), presetFilter('levels', { black: 20, white: 90 })], threshold: 150, turdSize: 12, alphaMax: 1.1, optTolerance: 0.3, workRes: 2500 },
  },

  // ---- Porträts & Personen ----
  {
    group: 'Porträts & Personen', name: 'Porträt – Fotogravur',
    desc: 'Für Porträtfotos: Person freigestellt, Dithering mit feiner Kontur zwischen Person und Hintergrund.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, contrast: 15, sharpen: 0.6, bgRemove: 'modnet', subjectLine: true, subjectLineMm: 0.25, faceBoost: true, faceStrength: 1, mouthStrength: 0.8, noseStrength: 0.5, chinStrength: 0.5, cheekStrength: 0.3 },
  },
  {
    group: 'Porträts & Personen', name: 'Porträt – Schablone (Stencil)',
    desc: 'Für Porträts als flächige Schwarz-Weiß-Grafik im Stencil-Stil, z. B. für Holzschilder.',
    settings: { mode: 'vector', bgRemove: 'modnet', contrast: 25, blur: 2, gamma: 1.25, threshold: 100, turdSize: 40, alphaMax: 1.2, optTolerance: 0.4, subjectLine: true, subjectLineMm: 0.4, faceBoost: true, faceStrength: 1, mouthStrength: 1, noseStrength: 0.6, chinStrength: 0.6, cheekStrength: 0.3 },
  },
  {
    group: 'Porträts & Personen', name: 'Porträt – Strichzeichnung',
    desc: 'Für Porträtfotos: KI zeichnet das Gesicht wie von Hand nach.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineRes: 832, threshold: 150, bgRemove: 'modnet', faceBoost: true, faceStrength: 1, mouthStrength: 0.8, noseStrength: 0, chinStrength: 0.4, cheekStrength: 0.3 },
  },
  {
    group: 'Porträts & Personen', name: 'Porträt – Tuschezeichnung',
    desc: 'Für Porträts mit großem, mittigem Gesicht: wie mit Tusche gezeichnet, Haare als dunkle Fläche.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'portrait', threshold: 150, bgRemove: 'modnet' },
  },
  {
    group: 'Porträts & Personen', name: 'Porträt – Bleistiftskizze',
    desc: 'Für Porträts als lockere, zarte Skizze mit wenigen Strichen.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'sketch', lineRes: 896, threshold: 170, bgRemove: 'modnet', faceBoost: true, faceStrength: 0.8, mouthStrength: 1, noseStrength: 0.6, chinStrength: 0.4, cheekStrength: 0 },
  },
  {
    group: 'Porträts & Personen', name: 'Altes Porträtfoto restaurieren',
    desc: 'Für alte, verrauschte oder zerkratzte Porträts: Rauschen und Kratzer entfernen, Gesichter per KI restaurieren, dann Fotogravur.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, contrast: 15, sharpen: 0.3, restoreDenoise: true, restoreScratches: true, scratchSensitivity: 50, restoreFaces: true, faceRestoreStrength: 1, faceBoost: true, faceStrength: 0.8, mouthStrength: 0.8, noseStrength: 0.4, chinStrength: 0.4, cheekStrength: 0.2 },
  },
  {
    group: 'Porträts & Personen', name: 'Gruppenfoto / Person im Alltag',
    desc: 'Für Fotos mit mehreren Personen oder unruhigem Hintergrund: präzises Freistellen, Dithering.',
    settings: { mode: 'dither', ditherAlgo: 'floyd', dpi: 254, contrast: 15, sharpen: 0.5, bgRemove: 'isnet', subjectLine: true, subjectLineMm: 0.25, faceBoost: true, faceStrength: 1, mouthStrength: 0.8, noseStrength: 0.4, chinStrength: 0.4, cheekStrength: 0.2 },
  },
  {
    group: 'Porträts & Personen', name: 'Porträt – helle, glatte Haut',
    desc: 'Für Porträts, die graviert fleckig oder zu dunkel wirken: Der Farbfilter „Rot“ hellt die Haut auf, Rötungen und kleine Unreinheiten treten zurück. Person freigestellt, Dithering.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, filters: [presetFilter('gray', { mix: 'red' }), presetFilter('levels', { black: 5, mid: 0.9, white: 97 }), presetFilter('unsharp', { radius: 1.5, amount: 1 })], bgRemove: 'modnet', subjectLine: true, subjectLineMm: 0.25 },
  },
  {
    group: 'Porträts & Personen', name: 'Porträt – Linolschnitt',
    desc: 'Person freigestellt als kräftiger Hochdruck in Schwarz und Weiß: Einzelheiten werden vereinfacht, Licht und Schatten stark getrennt. Gut für Holz und Stempel.',
    settings: { mode: 'vector', filters: [presetFilter('gray'), presetFilter('median', { radius: 2 }), presetFilter('unsharp', { radius: 7, amount: 2 })], bgRemove: 'modnet', threshold: 105, turdSize: 12, alphaMax: 1.2, optTolerance: 0.4, subjectLine: true, subjectLineMm: 0.4 },
  },

  // ---- Tiere ----
  {
    group: 'Tiere', name: 'Haustier – Fotogravur',
    desc: 'Für Hunde, Katzen & Co.: Fell bleibt detailreich, Hintergrund wird entfernt.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, contrast: 20, sharpen: 0.8, bgRemove: 'birefnet', subjectLine: true, subjectLineMm: 0.25 },
  },
  {
    group: 'Tiere', name: 'Haustier – Schablone',
    desc: 'Für Haustierfotos als kontrastreiche Schwarz-Weiß-Grafik.',
    settings: { mode: 'vector', bgRemove: 'birefnet', contrast: 25, blur: 1, threshold: 105, turdSize: 20, alphaMax: 1.2, optTolerance: 0.4, subjectLine: true, subjectLineMm: 0.4 },
  },
  {
    group: 'Tiere', name: 'Haustier – Strichzeichnung',
    desc: 'Für Haustierfotos als Linienzeichnung, z. B. für Gedenktafeln.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineRes: 896, threshold: 145, bgRemove: 'birefnet' },
  },
  {
    group: 'Tiere', name: 'Silhouette (gefüllt)',
    desc: 'Für jedes Motiv: komplett schwarz gefüllte Silhouette ohne Innendetails.',
    settings: { mode: 'vector', bgRemove: 'birefnet', brightness: -100, threshold: 254, turdSize: 30, alphaMax: 1.2, optTolerance: 0.4 },
  },
  {
    group: 'Tiere', name: 'Haustier – Linolschnitt (Fell)',
    desc: 'Tier freigestellt in Schwarz und Weiß: Fellzeichnung, Augen und Schnurrhaare als kräftige Striche wie in Holz geschnitten.',
    settings: { mode: 'vector', filters: [presetFilter('gray'), presetFilter('median', { radius: 2 }), presetFilter('unsharp', { radius: 10, amount: 3 })], bgRemove: 'birefnet', threshold: 115, turdSize: 12, alphaMax: 1.2, optTolerance: 0.4, subjectLine: true, subjectLineMm: 0.4 },
  },

  // ---- Fotos & Landschaft ----
  {
    group: 'Fotos & Landschaft', name: 'Foto allgemein – Dithering',
    desc: 'Für normale Fotos ohne Freistellen.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, contrast: 15, sharpen: 0.6 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Landschaft / Architektur',
    desc: 'Für Landschafts- und Gebäudefotos mit vielen feinen Details.',
    settings: { mode: 'dither', ditherAlgo: 'stucki', dpi: 300, contrast: 20, sharpen: 0.9 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Landschaft als Linienzeichnung',
    desc: 'Für Landschaften, Gebäude und Skylines als feine Strichzeichnung.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineRes: 1024, threshold: 150 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Himmel entfernen – Fotogravur',
    desc: 'Für Fahrzeuge, Gebäude und Landschaften: Der Himmel wird nicht graviert, alles darunter bleibt vollständig erhalten. Das Motiv wird per KI (BEN2) geschützt.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, contrast: 15, sharpen: 0.6, bgRemove: 'skyai', bgTolerance: 20, maskSpeckPct: 0.2, subjectLine: true, subjectLineMm: 0.25 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Himmel entfernen – Strichzeichnung',
    desc: 'Für Fahrzeuge, Gebäude und Landschaften als Strichzeichnung ohne Himmel; Schriftzüge bleiben gefüllt.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineRes: 1024, threshold: 150, bgRemove: 'skyai', bgTolerance: 20, maskSpeckPct: 0.2, subjectLine: true, subjectLineMm: 0.3, textClean: true, textPad: 1.5 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Gebäude – gerade Linien',
    desc: 'Für Häuser, Kirchen und Brücken: ruhige Umrisse, Kanten werden zu exakten Geraden und Bögen.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'contour', lineRes: 1024, threshold: 150, lineClean: true, lineSmoothMm: 0.2, lineMinMm: 1.5, shapeFit: true, shapeTolMm: 0.2, shapeSnap: true },
  },
  {
    group: 'Fotos & Landschaft', name: 'Ausmalbild / Malvorlage',
    desc: 'Für Kinder-Ausmalbilder aus Fotos: Motiv freigestellt, wenige, geschlossene und gleichmäßig dicke Umrisse ohne Krümel.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'contour', lineRes: 640, threshold: 150, bgRemove: 'ben2', subjectLine: true, subjectLineMm: 0.4, lineClean: true, lineSmoothMm: 0.6, lineMinMm: 4, lineBoldMm: 0.2 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Dunkles / kontrastarmes Foto',
    desc: 'Für unterbelichtete, flaue oder alte Fotos: hellt auf und verstärkt den Kontrast.',
    settings: { mode: 'dither', ditherAlgo: 'floyd', dpi: 254, brightness: 15, contrast: 35, gamma: 1.3, sharpen: 0.5 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Altes / kleines Foto restaurieren',
    desc: 'Für alte Fotos ohne Personen im Vordergrund: Rauschen und Kratzer entfernen, KI-Vergrößerung, dann Dithering.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, upscale: true, contrast: 20, sharpen: 0.4, restoreDenoise: true, restoreScratches: true, scratchSensitivity: 50 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Flaues / nebliges Foto – plastisch',
    desc: 'Für Dunst, Nebel, Gegenlicht und blasse Fotos: nutzt den ganzen Umfang von Schwarz bis Weiß und arbeitet Formen heraus.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, filters: [presetFilter('auto'), presetFilter('clahe', { amount: 2.5, tiles: 4 }), presetFilter('unsharp', { radius: 1.5, amount: 0.8 })] },
  },
  {
    group: 'Fotos & Landschaft', name: 'Verrauschtes / dunkles Handyfoto',
    desc: 'Für Aufnahmen am Abend oder in Innenräumen: entfernt die Körnung, hellt auf und schärft danach.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, filters: [presetFilter('median', { radius: 3 }), presetFilter('auto', { mid: true }), presetFilter('unsharp', { radius: 2, amount: 1.2 })] },
  },
  {
    group: 'Fotos & Landschaft', name: 'Vergilbtes Foto / altes Dokument',
    desc: 'Für vergilbte Abzüge, Postkarten und Urkunden: Der Farbfilter „Rot“ macht gelbes und braunes Papier wieder weiß, die Zeichnung bleibt dunkel.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 254, filters: [presetFilter('gray', { mix: 'red' }), presetFilter('auto', { clip: 0.2 }), presetFilter('levels', { black: 3, mid: 1.3, white: 86 }), presetFilter('unsharp', { radius: 1.5, amount: 1 })] },
  },
  {
    group: 'Fotos & Landschaft', name: 'Landschaft – dramatischer Himmel',
    desc: 'Für blauen Himmel mit Wolken, wie mit Rotfilter fotografiert: Der Himmel wird dunkel, die Wolken bleiben hell und treten hervor.',
    settings: { mode: 'dither', ditherAlgo: 'stucki', dpi: 300, filters: [presetFilter('gray', { mix: 'red' }), presetFilter('unsharp', { radius: 15, amount: 0.8 }), presetFilter('gamma', { gamma: 1.3 }), presetFilter('unsharp', { radius: 1.5, amount: 0.8 })] },
  },

  // ---- Material ----
  {
    group: 'Material', name: 'Holz – Fotogravur',
    desc: 'Für Fotos auf Holz: Atkinson-Dithering wirkt auf Holz heller und sauberer.',
    settings: { mode: 'dither', ditherAlgo: 'atkinson', dpi: 254, contrast: 20, sharpen: 0.6, gamma: 1.1 },
  },
  {
    group: 'Material', name: 'Schiefer / Glas / eloxiertes Alu (invertiert)',
    desc: 'Für Materialien, auf denen die Gravur hell erscheint: Bild wird invertiert.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 300, invert: true, contrast: 20, sharpen: 0.6 },
  },
  {
    group: 'Material', name: 'Leder – Gravur',
    desc: 'Für Leder: gröbere Auflösung und mehr Kontrast, damit nichts verbrennt.',
    settings: { mode: 'dither', ditherAlgo: 'floyd', dpi: 200, contrast: 25, gamma: 1.2, sharpen: 0.4 },
  },
  {
    group: 'Material', name: 'Acryl – Flächengravur',
    desc: 'Für Grafiken auf Acryl: klare Flächen als Vektor. Für Rückseitengravur in LightBurn spiegeln.',
    settings: { mode: 'vector', threshold: 128, turdSize: 6, alphaMax: 1, optTolerance: 0.2, workRes: 2000 },
  },
  {
    group: 'Material', name: 'Schiefer / Glas – leuchtende Konturen',
    desc: 'Nur die Kanten des Fotos werden graviert und erscheinen auf dunklem Material hell, Flächen bleiben leer. Schnell, auch für unruhige Motive, ohne KI.',
    settings: { mode: 'dither', ditherAlgo: 'jarvis', dpi: 300, filters: [presetFilter('median', { radius: 2 }), presetFilter('edges', { strength: 3, dark: true }), presetFilter('levels', { black: 25, white: 85 })] },
  },

  // ---- Schneiden & Relief ----
  {
    group: 'Schneiden & Relief', name: 'Sticker mit Schnittkontur',
    desc: 'Motiv freigestellt plus rote Schnittlinie mit 3 mm Abstand.',
    settings: { mode: 'vector', bgRemove: 'ai', outline: true, outlineOffsetMm: 3, outlineCloseMm: 3 },
  },
  {
    group: 'Schneiden & Relief', name: 'Holzaufsteller / Figur ausschneiden',
    desc: 'Für Figuren aus Holz: Gravur plus Schnittlinie mit 5 mm Rand und geschlossenen Lücken.',
    settings: { mode: 'dither', ditherAlgo: 'atkinson', dpi: 254, contrast: 20, sharpen: 0.6, bgRemove: 'birefnet', subjectLine: true, subjectLineMm: 0.3, outline: true, outlineOffsetMm: 5, outlineCloseMm: 6 },
  },
  {
    group: 'Schneiden & Relief', name: 'Nur Schnittkontur',
    desc: 'Nur die Außenkontur des Motivs als Schnittlinie, ohne Gravur.',
    settings: { mode: 'vector', bgRemove: 'ai', outline: true, outlineOnly: true, outlineOffsetMm: 2, outlineCloseMm: 4 },
  },
  {
    group: 'Schneiden & Relief', name: 'Holz-Relief (3D)',
    desc: 'Für Objekte und Landschaften: Tiefenkarte für 3D-Reliefgravur.',
    settings: { mode: 'relief', depthRes: '770', dpi: 254, blur: 1, contrast: 10 },
  },
  {
    group: 'Schneiden & Relief', name: 'Porträt-Relief (3D)',
    desc: 'Für Porträts: Person freigestellt, glatte Tiefenkarte für Reliefgravur.',
    settings: { mode: 'relief', depthRes: '770', dpi: 254, blur: 1.5, contrast: 15, bgRemove: 'modnet' },
  },
  {
    group: 'Schneiden & Relief', name: 'Relief-Motiv freigestellt (PNG, transparent)',
    desc: 'Für Objekte und Figuren: nur das Motiv als Tiefenkarte, Hintergrund transparent – als PNG direkt in LightBurn.',
    settings: { mode: 'relief', depthRes: '770', dpi: 254, blur: 1, contrast: 10, bgRemove: 'ben2', reliefTransparent: true, fmtPng: true },
  },
  {
    group: 'Schneiden & Relief', name: 'Relief – maximale Details (nicht kommerziell)',
    desc: 'Plastischste Tiefe mit Depth Anything V2 Large und höchster Auflösung. Download ca. 1,3 GB, braucht ca. 3,5 GB RAM, ca. 30 s. Lizenz CC BY-NC 4.0 – nicht für verkaufte Gravuren.',
    settings: { mode: 'relief', depthModel: 'large', depthRes: '1022', dpi: 254, blur: 0.5, contrast: 10 },
  },
  {
    group: 'Schneiden & Relief', name: 'Relief in Höhenstufen (Schichten)',
    desc: 'Tiefenkarte in 8 ebenen Stufen wie bei einem Schichtmodell oder einer Höhenkarte. Die Zahl der Stufen steht im Filter „Tonstufen“.',
    settings: { mode: 'relief', depthRes: '770', dpi: 254, filters: [presetFilter('blur', { radius: 3 }), presetFilter('posterize', { levels: 8 })] },
  },
  // ---- Wellen (Sinuswellen-Linienkunst) ----
  // Getestet mit Porträt, Katze, Pavian, S/W-Foto, Kaffeetasse, Bergpanorama, Eiffelturm und Pferde-Silhouette.
  // Gamma > 1 hellt die Mitteltöne auf – sonst wirken sie fast so dicht wie Schwarz (jede Welle deckt Fläche).
  // Mit „Weiße Flächen auslassen“ senkt eine leicht negative Helligkeit die Lichter unter Reinweiß, damit nur der
  // freigestellte Hintergrund (immer 255) leer bleibt und keine Löcher im Motiv entstehen.
  {
    group: 'Porträts & Personen', name: 'Porträt – Wellenlinien',
    desc: 'Porträt als waagrechte Sinuswellen (Linienkunst): Person freigestellt, Hintergrund bleibt leer. Ab ca. 100 mm Breite, in LightBurn als Linie gravieren.',
    settings: { mode: 'sine', bgRemove: 'modnet', maskLargest: true, sineSkipWhite: true, sineSpacingMm: 1, sineAmplitude: 0.45, sineDensity: 2, brightness: -6, contrast: 10, gamma: 1.3, blur: 0.5, faceBoost: true, faceStrength: 0.8, mouthStrength: 0.5, noseStrength: 0.3, chinStrength: 0.3 },
  },
  {
    group: 'Porträts & Personen', name: 'Porträt – Wellen senkrecht (fein)',
    desc: 'Feinere, senkrechte Wellen – mehr Gesichtsdetails, aber längere Gravur. Am besten ab ca. 150 mm Breite.',
    settings: { mode: 'sine', bgRemove: 'modnet', maskLargest: true, sineSkipWhite: true, sineDirection: 'v', sineSpacingMm: 0.8, sineAmplitude: 0.5, sineDensity: 2.5, sineStrokeMm: 0.12, brightness: -8, contrast: 15, gamma: 1.4, blur: 0.4, faceBoost: true, faceStrength: 0.8, mouthStrength: 0.5, noseStrength: 0.3, chinStrength: 0.3 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Foto – Wellenlinien',
    desc: 'Ganzes Foto als waagrechte Sinuswellen – helle Flächen (Himmel) werden ruhige, fast gerade Linien. Liniengravur statt Punktraster.',
    settings: { mode: 'sine', sineSpacingMm: 1, sineAmplitude: 0.45, sineDensity: 1.6, contrast: 20, gamma: 1.8, blur: 0.5 },
  },
  {
    group: 'Fotos & Landschaft', name: 'Landschaft – Wellen, Himmel frei',
    desc: 'Für Berge, Gebäude und Landschaften: Himmel entfernt (Motiv per BEN2 geschützt, Download ca. 131 MB, ca. 3 GB RAM), das Motiv in ruhigen, breiten Wellen. Schnee und helle Flächen bleiben erhalten.',
    settings: { mode: 'sine', bgRemove: 'skyai', bgTolerance: 20, sineSkipWhite: true, sineSpacingMm: 1.4, sineAmplitude: 0.45, sineDensity: 1.4, brightness: -8, contrast: 10, gamma: 1.3, blur: 0.8 },
  },
  {
    group: 'Tiere', name: 'Haustier – Wellenlinien',
    desc: 'Tier freigestellt (BEN2, Download ca. 131 MB, ca. 3 GB RAM) in feinen Wellen – Augen, Nase und Fellzeichnung treten hervor, der Hintergrund bleibt leer.',
    settings: { mode: 'sine', bgRemove: 'ben2', maskLargest: true, sineSkipWhite: true, sineSpacingMm: 1, sineAmplitude: 0.42, sineDensity: 2, brightness: -10, contrast: 15, gamma: 2, sharpen: 0.4 },
  },
  {
    group: 'Logos, Schrift & Grafik', name: 'Silhouette / Logo – mit Wellen gefüllt',
    desc: 'Dunkle Flächen einer Grafik werden mit gleichmäßigen Wellen gefüllt, Weiß bleibt leer – Wellen-Effekt für Logos und Schattenrisse.',
    settings: { mode: 'sine', sineSkipWhite: true, sineSpacingMm: 1.2, sineAmplitude: 0.45, sineDensity: 1.2, contrast: 40, blur: 0.3 },
  },
  // ---- Zeichnung (Zeichenstile, art.js) ----
  {
    group: 'Zeichnung', name: 'Zeichnung – Kritzelzeichnung',
    desc: 'Für Porträts, Tiere, Landschaften: lockere Striche, die sich in den Schatten verdichten und den Kanten folgen.',
    settings: { mode: 'art', artStyle: 'wander', artParams: { wander: { max: 2.5, follow: 50, edge: 1.5, coverage: 80 } }, contrast: 15, gamma: 1.2 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Schraffur wie ein Kupferstich',
    desc: 'Für Porträts und Gebäude: je dunkler, desto mehr Linienlagen in neuen Richtungen.',
    settings: { mode: 'art', artStyle: 'hatch', contrast: 15, gamma: 1.3, blur: 0.5 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Stich, der der Form folgt (KI)',
    desc: 'Für Porträts, Figuren und Tiere: die Schraffur legt sich um Gesicht und Körper, dazu klare KI-Umrisse als eigene Ebene (Downloads ca. 99 MB und 9 MB).',
    settings: { mode: 'art', artStyle: 'hatch', artParams: { hatch: { layers: 2 } }, artForm: 'across', artLines: 'contour', contrast: 15, gamma: 1.3, blur: 0.5 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Spirale',
    desc: 'Für Gesichter und runde Motive in der Bildmitte: eine einzige Linie von innen nach außen.',
    settings: { mode: 'art', artStyle: 'spiral', contrast: 20, gamma: 1.3 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Eine einzige Linie',
    desc: 'Für Porträts und Tiere: ein durchgehender Linienzug ohne Absetzen.',
    settings: { mode: 'art', artStyle: 'oneline', contrast: 20, gamma: 1.3 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Punkte (Stippling)',
    desc: 'Für Porträts und Pflanzen: gleichmäßig verteilte Punkte, dichter im Dunkeln.',
    settings: { mode: 'art', artStyle: 'dots', contrast: 15, gamma: 1.2 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Dreiecksnetz (Low Poly)',
    desc: 'Für Tiere und Gegenstände: Motiv freigestellt als Netz aus Dreiecken.',
    settings: { mode: 'art', artStyle: 'mesh', bgRemove: 'isnet', maskLargest: true, contrast: 20 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Mosaik',
    desc: 'Für kräftige Motive und Dekor: Steine, die den Formen im Bild folgen.',
    settings: { mode: 'art', artStyle: 'stones', contrast: 20 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Drei Stile nach Helligkeit',
    desc: 'Für Landschaften und Plakate: Schraffur im Dunkeln, Punkte in der Mitte, Wellenspirale im Hellen – je eine Ebene.',
    settings: { mode: 'art', artCombine: 'tones', artStyle: 'hatch', artExtra: ['dots', 'spiral', '', '', ''], contrast: 15 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Vier Helligkeitsebenen',
    desc: 'Für Holz: Kritzellinien auf vier Ebenen verteilt – im G-Code oder in LightBurn bekommt jede ihre eigene Leistung.',
    settings: { mode: 'art', artStyle: 'flow', artLayers: 4, contrast: 15, gamma: 1.2 },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – SVG-Datei mit Schraffur',
    desc: 'Nur für geladene SVG-Dateien (Logos, Zeichnungen): Umrisse und Schraffur direkt aus den Pfaden, je Farbe eine Ebene.',
    settings: { mode: 'art', artStyle: 'svg' },
  },
  {
    group: 'Zeichnung', name: 'Zeichnung – Comic-Raster (Pop-Art)',
    desc: 'Für Porträts, Tiere und Gegenstände: runde Rasterpunkte in wenigen festen Größen, wie in einem alten Comic-Heft. Helle Stellen bleiben leer.',
    settings: { mode: 'art', artStyle: 'halftone', artParams: { halftone: { rings: 3 } }, filters: [presetFilter('gray'), presetFilter('median', { radius: 4 }), presetFilter('levels', { black: 10, mid: 1.3, white: 75 }), presetFilter('posterize', { levels: 4 })] },
  },
  // ---- Farben (Farbflächen je Ebene) ----
  {
    group: 'Farben', use: 'both', name: 'Farbiges Logo – Farbflächen',
    desc: 'Erkennt die Farben eines Logos automatisch, je Farbe eine Ebene im SVG; weißer Hintergrund entfällt. Für LightBurn mit mehreren Ebenen oder als Vorlage fürs Sticken.',
    settings: { mode: 'color', colorCount: 0, workRes: 2000 },
  },
  {
    group: 'Farben', use: 'both', name: 'Comic / Illustration – 8 Farben',
    desc: 'Grafiken mit vielen Farben auf 8 Farbflächen reduziert, Rauschen leicht geglättet.',
    settings: { mode: 'color', colorCount: 8, blur: 0.4, colorSmoothMm: 0.25, colorMinAreaMm2: 1.5, workRes: 2000 },
  },
  {
    group: 'Farben', name: 'Foto als Farbposter – 6 Farben',
    desc: 'Foto stark vereinfacht zu 6 ruhigen Farbflächen (Poster-Effekt). Mit Freistellen bleibt nur das Motiv.',
    settings: { mode: 'color', colorCount: 6, colorSkipBg: false, blur: 1.5, colorSmoothMm: 0.5, colorMinAreaMm2: 4, turdSize: 10, alphaMax: 1.2, optTolerance: 0.4 },
  },
  {
    group: 'Farben', name: 'Pop-Art – kräftige Farben',
    desc: 'Foto als Plakat mit 8 leuchtenden, ruhigen Farbflächen, je Farbe eine Ebene. Im Filter „Farbton / Sättigung“ verschiebt „Farbton“ alle Farben.',
    settings: { mode: 'color', colorCount: 8, colorSkipBg: false, filters: [presetFilter('median', { radius: 2 }), presetFilter('smooth', { radius: 30, tol: 10 }), presetFilter('hsb', { sat: 80 }), presetFilter('tone', { contrast: 20 })], colorSmoothMm: 0.4, colorMinAreaMm2: 3, turdSize: 10, alphaMax: 1.2, optTolerance: 0.4 },
  },
  // Graustufen und Pixel-Look: Überlappung aus, sonst graviert der Laser die Ränder doppelt
  {
    group: 'Farben', name: 'Graustufen-Gravur – Ebenen für LightBurn',
    desc: 'Foto in 6 Graustufen als Vektorflächen, je Stufe eine Ebene („Grau 60 %“ = Leistung). Mit „An LightBurn senden“ übertragen und dort die Leistung je Ebene einstellen – ruhige Flächen statt Punktmuster.',
    settings: { mode: 'color', colorPalette: 'gray', colorCount: 6, colorSkipBg: false, blur: 1, colorSmoothMm: 0.4, colorMinAreaMm2: 2, colorOverlapMm: 0, turdSize: 10, alphaMax: 1.2, optTolerance: 0.4 },
  },
  {
    group: 'Farben', name: 'Pixel-Logo / Icon (Retro)',
    desc: 'Logo oder Icon als Retro-Pixelgrafik: Farben automatisch, Felder 1,5 mm, gerade Kanten. Schrift wird vorher sauber nachgezogen, weißer Hintergrund entfällt.',
    settings: { mode: 'color', colorCount: 0, colorSkipBg: true, textClean: true, colorPixel: true, colorPixelMm: 1.5, colorPixelGapMm: 0, colorOverlapMm: 0, workRes: 2000 },
  },
  {
    group: 'Farben', name: 'Pixel-Porträt in Graustufen',
    desc: 'Porträt freigestellt (MODNet, Download ca. 26 MB) als Pixelbild aus 6 Graustufen, Felder 1,5 mm – je Stufe eine LightBurn-Ebene mit eigener Leistung. Am besten 60–120 mm breit.',
    settings: { mode: 'color', colorPalette: 'gray', colorCount: 6, colorSkipBg: false, bgRemove: 'modnet', maskLargest: true, blur: 1, colorSmoothMm: 0.3, colorMinAreaMm2: 1, colorPixel: true, colorPixelMm: 1.5, colorPixelGapMm: 0, colorOverlapMm: 0 },
  },
  {
    group: 'Farben', name: 'Mosaik mit Fuge (Graustufen)',
    desc: 'Foto als Mosaik aus einzelnen Quadraten (2 mm) mit 0,3 mm Fuge in 5 Graustufen – die Fugen bleiben stehen, das Bild wirkt heller und gekachelt. Für Holz und Schiefer.',
    settings: { mode: 'color', colorPalette: 'gray', colorCount: 5, colorSkipBg: false, blur: 1, colorSmoothMm: 0.3, colorMinAreaMm2: 1, colorPixel: true, colorPixelMm: 2, colorPixelGapMm: 0.3, colorOverlapMm: 0 },
  },
  // ---- Stickerei: Stickdatei (PES) mit Stoff, Motivbreite und Brother-Garnen ----
  {
    group: 'Stickerei – nach Stoff', name: 'Stickerei – Logo auf T-Shirt (Jersey)',
    desc: 'Brustlogo 90 mm breit für Strick/Jersey: lockerere Füllung, 0,35 mm Zugausgleich, kräftige Unterlage mit Kantenlauf, 0,4 mm Überlappung gegen Lücken durch Verziehen. Brother-Garne, PES-Export. Mit weichem Schnittvlies (Cut-away) sticken.',
    settings: { ...EMB_LOGO, embFabric: 'knit', widthMm: 90, colorOverlapMm: 0.4, colorMinAreaMm2: 2 },
  },
  {
    group: 'Stickerei – nach Stoff', name: 'Stickerei – Brustlogo auf Polo-Shirt (Piqué)',
    desc: 'Brustlogo 80 mm breit für Piqué: wie Jersey, kleinste Flächen 3 mm² (feine Details versinken in der Waffelstruktur). Brother-Garne, PES-Export.',
    settings: { ...EMB_LOGO, embFabric: 'pique', widthMm: 80, colorOverlapMm: 0.4, colorMinAreaMm2: 3 },
  },
  {
    group: 'Stickerei – nach Stoff', name: 'Stickerei – Logo auf Fleece / Sweatshirt',
    desc: 'Logo 100 mm breit für Fleece und Sweat (große Motive auf der Vorderseite bis etwa 240 mm): 0,40 mm Zugausgleich, kräftige Unterlage, kleinste Flächen 3 mm². Brother-Garne, PES-Export.',
    settings: { ...EMB_LOGO, embFabric: 'fleece', widthMm: 100, colorOverlapMm: 0.4, colorMinAreaMm2: 3 },
  },
  {
    group: 'Stickerei – nach Stoff', name: 'Stickerei – Handtuch (Frottee)',
    desc: 'Motiv 100 mm breit für Frottee: dichtere Füllung, kräftige Unterlage, kleinste Flächen 4 mm² und stärker geglättet – feine Details versinken in den Schlaufen. Wasserlösliche Folie obenauf legen. Brother-Garne, PES-Export.',
    settings: { ...EMB_LOGO, embFabric: 'pile', widthMm: 100, colorOverlapMm: 0.4, colorMinAreaMm2: 4, colorSmoothMm: 0.4 },
  },
  {
    group: 'Stickerei – nach Stoff', name: 'Stickerei – Jeans, Canvas, Tasche (Webware)',
    desc: 'Logo 100 mm breit für feste Webware (Baumwolle, Twill, Jeans, Canvas): Standarddichte 4,5 Linien/mm, 0,20 mm Zugausgleich, 0,3 mm Überlappung. Brother-Garne, PES-Export.',
    settings: { ...EMB_LOGO, embFabric: 'woven', widthMm: 100, colorOverlapMm: 0.3, colorMinAreaMm2: 2 },
  },
  {
    group: 'Stickerei – nach Stoff', name: 'Stickerei – Leder / Kunstleder (Patch)',
    desc: 'Motiv 70 mm breit für Leder: lockere Füllung und wenig Unterlage gegen Perforation, kleinste Flächen 3 mm², wenig Überlappung (Leder verzieht kaum). Spitze Nadel (70) verwenden. Brother-Garne, PES-Export.',
    settings: { ...EMB_LOGO, embFabric: 'leather', widthMm: 70, colorOverlapMm: 0.2, colorMinAreaMm2: 3 },
  },
  {
    group: 'Stickerei – nach Stoff', name: 'Stickerei – Schriftzug / Silhouette einfarbig',
    desc: 'Schwarze Fläche aus Logo, Schrift oder Schattenriss als einfarbige Stickdatei, 100 mm breit, für Webware. Die Garnfarbe wählt man an der Maschine; schmale Linien unter 1 mm werden als Kontur gestickt.',
    settings: { mode: 'vector', alphaMax: 1.1, turdSize: 10, widthMm: 100, fmtPes: true, embFabric: 'woven' },
  },

  // ---- Stickerei nach Stil: Linien, Tusche, Skizze, Fläche, Wellen, Farben ----
  // Setzen Breite und PES, lassen den gewählten Stoff stehen. Getestet mit Porträt, Ente, Landschaft und
  // Vereinslogo: Linien mit „Ruhige Linien“ und etwas verstärkt (0,6–0,9 mm breit, ruhiger Füllstich statt
  // Krümeln, wenige Sprünge), Wellen höchstens etwa 1 Welle/mm mit 1,4–1,8 mm Abstand (Steppstich folgt
  // der Welle noch), Farben auf Brother-Garne (gleiche Garne werden zusammengelegt – 16 ergibt oft 10–12).
  {
    group: 'Stickerei – Linien, Tusche & Skizze', name: 'Stickerei – Linienzeichnung (Motiv freigestellt)',
    desc: 'Motiv aus einem Foto freigestellt (BEN2, Download ca. 131 MB) als ruhige, kräftige Umrisslinien, 100 mm breit – ca. 6.000–10.000 Stiche. Kurze Striche und Krümel werden entfernt, damit wenig Sprünge entstehen. PES-Export, Stoff bleibt.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'contour', lineRes: 768, threshold: 150, bgRemove: 'ben2', maskLargest: true, lineClean: true, lineSmoothMm: 0.4, lineMinMm: 3, lineBoldMm: 0.3, widthMm: 100, fmtPes: true },
  },
  {
    group: 'Stickerei – Linien, Tusche & Skizze', name: 'Stickerei – Porträt als Linienzeichnung',
    desc: 'Porträt freigestellt als klare Umrisslinien wie gezeichnet, 100 mm breit, Gesichtszüge verstärkt. Wenige, ca. 0,9 mm breite Linien – gut für Kissen, Taschen und Shirts.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'contour', lineRes: 768, threshold: 150, bgRemove: 'modnet', maskLargest: true, lineClean: true, lineSmoothMm: 0.4, lineMinMm: 3, lineBoldMm: 0.3, faceBoost: true, faceStrength: 1, mouthStrength: 0.8, noseStrength: 0.4, chinStrength: 0.4, cheekStrength: 0, widthMm: 100, fmtPes: true },
  },
  {
    group: 'Stickerei – Linien, Tusche & Skizze', name: 'Stickerei – Gebäude / Fahrzeug (gerade Linien)',
    desc: 'Häuser, Kirchen, Autos und Maschinen als Linienstickerei, 120 mm breit: Kanten werden zu exakten Geraden und Bögen, Schriftzüge bleiben gefüllt.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'contour', lineRes: 1024, threshold: 150, lineClean: true, lineSmoothMm: 0.3, lineMinMm: 4, lineBoldMm: 0.3, shapeFit: true, shapeTolMm: 0.2, shapeSnap: true, textClean: true, textPad: 1.5, shapeOrder: 'before', widthMm: 120, fmtPes: true },
  },
  {
    group: 'Stickerei – Linien, Tusche & Skizze', name: 'Stickerei – Tusche-Porträt',
    desc: 'Porträt wie mit Tusche gezeichnet (U²-Net, Download 176 MB), Haare und dunkle Kleidung als gefüllte Fläche, 100 mm breit. Kräftiger Stil, ca. 20.000–25.000 Stiche – auf Webware oder mit Vlies sticken.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'portrait', threshold: 150, bgRemove: 'modnet', maskLargest: true, lineClean: true, lineSmoothMm: 0.4, lineMinMm: 2, widthMm: 100, fmtPes: true },
  },
  {
    group: 'Stickerei – Linien, Tusche & Skizze', name: 'Stickerei – Tuschezeichnung / Comic (Scan)',
    desc: 'Gescannte oder fotografierte Tusche- und Comiczeichnung, 100 mm breit: Striche werden geschlossen und geglättet, Papierstruktur verschwindet. Haarfeine Striche (unter 0,35 mm) werden automatisch als Kontur gestickt.',
    settings: { mode: 'vector', contrast: 45, brightness: 15, gamma: 0.8, sharpen: 0.3, blur: 0.4, threshold: 150, turdSize: 12, alphaMax: 1.1, optTolerance: 0.3, workRes: 2400, widthMm: 100, fmtPes: true },
  },
  {
    group: 'Stickerei – Linien, Tusche & Skizze', name: 'Stickerei – Bleistiftskizze Porträt',
    desc: 'Porträt als lockere, zarte Skizze mit wenigen Strichen, 100 mm breit – ca. 8.000 Stiche. Striche leicht verstärkt, damit der Faden deckt.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'sketch', lineRes: 768, threshold: 170, bgRemove: 'modnet', maskLargest: true, lineClean: true, lineSmoothMm: 0.3, lineMinMm: 2, lineBoldMm: 0.2, faceBoost: true, faceStrength: 0.8, mouthStrength: 1, noseStrength: 0.6, chinStrength: 0.4, cheekStrength: 0, widthMm: 100, fmtPes: true },
  },
  {
    group: 'Stickerei – Linien, Tusche & Skizze', name: 'Stickerei – Skizze Tier / Motiv',
    desc: 'Haustier oder Gegenstand freigestellt (BEN2, Download ca. 131 MB) als leichte Bleistiftskizze, 100 mm breit.',
    settings: { mode: 'edges', edgeMethod: 'ai', lineStyle: 'sketch', lineRes: 832, threshold: 165, bgRemove: 'ben2', maskLargest: true, lineClean: true, lineSmoothMm: 0.3, lineMinMm: 2, lineBoldMm: 0.2, widthMm: 100, fmtPes: true },
  },
  {
    group: 'Stickerei – Fläche & Wellen', name: 'Stickerei – Silhouette aus Foto (gefüllt)',
    desc: 'Motiv freigestellt (BEN2, Download ca. 131 MB) als komplett gefüllter Schattenriss ohne Innendetails, 90 mm breit – eine ruhige Füllstichfläche mit kaum Sprüngen, ideal für Tiere und Personen.',
    settings: { mode: 'vector', bgRemove: 'ben2', maskLargest: true, brightness: -100, threshold: 254, turdSize: 30, alphaMax: 1.2, optTolerance: 0.4, widthMm: 90, fmtPes: true },
  },
  {
    group: 'Stickerei – Fläche & Wellen', name: 'Stickerei – Porträt als Schablone (Stencil)',
    desc: 'Porträt als flächige Schwarz-Weiß-Grafik (Stencil), 80 mm breit (passt hochkant in den 130 × 180-mm-Rahmen): große, zusammenhängende Flächen, kleine Inseln entfernt – einfarbig gestickt.',
    settings: { mode: 'vector', bgRemove: 'modnet', maskLargest: true, contrast: 25, blur: 2, gamma: 1.25, threshold: 100, turdSize: 60, alphaMax: 1.2, optTolerance: 0.4, faceBoost: true, faceStrength: 1, mouthStrength: 1, noseStrength: 0.6, chinStrength: 0.6, cheekStrength: 0.3, widthMm: 80, fmtPes: true },
  },
  {
    group: 'Stickerei – Fläche & Wellen', name: 'Stickerei – Kleiner Schriftzug / Monogramm (Cap)',
    desc: 'Schrift, Initialen oder kleines Logo einfarbig, 55 mm breit – z. B. für Mützen, Ärmel und Handtuch-Monogramme. Kleine Flächen werden geglättet, haarfeine Stellen als Kontur gestickt.',
    settings: { mode: 'vector', threshold: 128, blur: 0.3, turdSize: 8, alphaMax: 1.1, optTolerance: 0.2, workRes: 2400, widthMm: 55, fmtPes: true },
  },
  {
    group: 'Stickerei – Fläche & Wellen', name: 'Stickerei – Porträt in Wellen',
    desc: 'Porträt freigestellt als waagrechte Wellenlinien im Steppstich, 120 mm breit (Rahmen ab 130 × 180 mm), ca. 15.000–20.000 Stiche. Für kräftigere Linien unter „Je Farbe einstellen…“ den Dreifachstich wählen.',
    settings: { mode: 'sine', bgRemove: 'modnet', maskLargest: true, sineSkipWhite: true, sineSpacingMm: 1.4, sineAmplitude: 0.45, sineDensity: 1.2, brightness: -6, contrast: 15, gamma: 1.4, blur: 0.6, faceBoost: true, faceStrength: 0.8, mouthStrength: 0.5, noseStrength: 0.3, chinStrength: 0.3, widthMm: 120, fmtPes: true },
  },
  {
    group: 'Stickerei – Fläche & Wellen', name: 'Stickerei – Haustier in Wellen',
    desc: 'Tier freigestellt (BEN2, Download ca. 131 MB) in Wellen mit 1,4 mm Abstand, 110 mm breit – Augen und Fellzeichnung bleiben erkennbar, der Hintergrund bleibt leer.',
    settings: { mode: 'sine', bgRemove: 'ben2', maskLargest: true, sineSkipWhite: true, sineSpacingMm: 1.4, sineAmplitude: 0.45, sineDensity: 1.2, brightness: -10, contrast: 15, gamma: 1.8, sharpen: 0.4, blur: 0.4, widthMm: 110, fmtPes: true },
  },
  {
    group: 'Stickerei – Fläche & Wellen', name: 'Stickerei – Landschaft / Foto in Wellen',
    desc: 'Ganzes Foto als ruhige, breite Wellen mit 1,8 mm Abstand, 120 mm breit – wenige Stiche (ca. 5.000–8.000), helle Flächen werden fast gerade Linien.',
    settings: { mode: 'sine', sineSpacingMm: 1.8, sineAmplitude: 0.45, sineDensity: 1, contrast: 20, gamma: 1.6, blur: 1, widthMm: 120, fmtPes: true },
  },
  {
    group: 'Stickerei – Fläche & Wellen', name: 'Stickerei – Silhouette / Logo mit Wellen gefüllt',
    desc: 'Dunkle Flächen einer Grafik oder eines Schattenrisses werden mit gleichmäßigen Wellen gefüllt, Weiß bleibt leer, 100 mm breit – leichter Stickeffekt statt schwerer Füllung.',
    settings: { mode: 'sine', sineSkipWhite: true, sineSpacingMm: 1.5, sineAmplitude: 0.45, sineDensity: 1, contrast: 40, blur: 0.3, widthMm: 100, fmtPes: true },
  },
  // Zeichenstile mit den Grundwerten für Garn (artUse 'emb'): vor allem durchgehende Linien, damit die Maschine kaum absetzt
  {
    group: 'Stickerei – Zeichnung', name: 'Stickerei – Porträt als eine Linie',
    desc: 'Porträt freigestellt als eine einzige durchgehende Linie im Steppstich, 120 mm breit, ca. 5.000–9.000 Stiche, fast ohne Fadenschnitt. Wirkt mit etwas Abstand am besten; das Gesicht möglichst groß ins Bild nehmen.',
    settings: { ...EMB_ART, artStyle: 'oneline', artParams: { 'oneline:garn': { gapDark: 0.7, gapLight: 2, contrast: 2.2, round: 0.4 } }, bgRemove: 'modnet', maskLargest: true, contrast: 20, gamma: 0.7, faceBoost: true, faceStrength: 0.8, mouthStrength: 0.8, noseStrength: 0.4, chinStrength: 0.3, widthMm: 120 },
  },
  {
    group: 'Stickerei – Zeichnung', name: 'Stickerei – Haustier als Kritzelzeichnung',
    desc: 'Tier freigestellt (BEN2, Download ca. 131 MB) mit lockeren Strichen gekritzelt, Augen und Umrisse betont, 110 mm breit, ca. 7.000 Stiche. Die Maschine setzt etwa hundertmal ab.',
    settings: { ...EMB_ART, artStyle: 'edges', artParams: { 'edges:garn': { max: 4 } }, bgRemove: 'ben2', maskLargest: true, contrast: 15, gamma: 1.4, sharpen: 0.4, widthMm: 110 },
  },
  {
    group: 'Stickerei – Zeichnung', name: 'Stickerei – Motiv als Spirale',
    desc: 'Foto mit ruhigem, hellem Hintergrund als Wellenspirale, 120 mm breit, ca. 13.000 Stiche. Die Mitte der Spirale mit den Reglern auf die wichtigste Stelle legen. Der Hintergrund wird mitgestickt.',
    settings: { ...EMB_ART, artStyle: 'spiral', artParams: { 'spiral:garn': { gap: 1.2, density: 1 } }, contrast: 30, blur: 0.4, widthMm: 120 },
  },
  {
    group: 'Stickerei – Zeichnung', name: 'Stickerei – Motiv als Schlaufenlinie',
    desc: 'Motiv freigestellt (BEN2, Download ca. 131 MB) aus lauter Schlaufen, fast alles eine Linie, 110 mm breit, ca. 13.000 Stiche – weicher, verspielter Look für Tiere, Blumen und Figuren.',
    settings: { ...EMB_ART, artStyle: 'loopline', artParams: { 'loopline:garn': { gapDark: 1.4, gapLight: 5, contrast: 1.2 } }, bgRemove: 'ben2', maskLargest: true, contrast: 20, gamma: 0.9, widthMm: 110 },
  },
  {
    group: 'Stickerei – Farben (4–16)', name: 'Stickerei – 4 Farben (Logo / Wappen)',
    desc: 'Logo, Wappen oder Vereinsemblem auf höchstens 4 Brother-Garne reduziert, 90 mm breit – wenige Farbwechsel, kräftige Flächen. Weißer Hintergrund entfällt.',
    settings: { ...EMB_LOGO, colorCount: 4, blur: 0.4, colorMinAreaMm2: 2, colorOverlapMm: 0.3, widthMm: 90 },
  },
  {
    group: 'Stickerei – Farben (4–16)', name: 'Stickerei – 6 Farben (Comic / Clipart)',
    desc: 'Comic, Clipart oder Sticker-Motiv mit bis zu 6 Brother-Garnen, 100 mm breit. Leicht geglättet, Flächen unter 2 mm² gehen in der Nachbarfarbe auf.',
    settings: { ...EMB_LOGO, colorCount: 6, blur: 0.4, colorMinAreaMm2: 2, colorOverlapMm: 0.3, widthMm: 100 },
  },
  {
    group: 'Stickerei – Farben (4–16)', name: 'Stickerei – 8 Farben (Illustration)',
    desc: 'Illustration oder farbiges Motiv mit bis zu 8 Brother-Garnen, 100 mm breit, kleinste Flächen 3 mm² – guter Kompromiss aus Farbtreue und Farbwechseln.',
    settings: { ...EMB_LOGO, colorCount: 8, blur: 0.8, colorSmoothMm: 0.4, colorMinAreaMm2: 3, colorOverlapMm: 0.3, widthMm: 100 },
  },
  {
    group: 'Stickerei – Farben (4–16)', name: 'Stickerei – 10 Farben (Foto vereinfacht)',
    desc: 'Foto als Farbposter mit bis zu 10 Brother-Garnen, 90 mm breit, kräftig geglättet. Motiv freigestellt (BEN2, Download ca. 131 MB) – der Hintergrund wird nicht gestickt.',
    settings: { ...EMB_LOGO, colorCount: 10, colorSkipBg: false, bgRemove: 'ben2', maskLargest: true, blur: 1.2, colorSmoothMm: 0.5, colorMinAreaMm2: 4, colorOverlapMm: 0.3, turdSize: 10, alphaMax: 1.2, optTolerance: 0.4, widthMm: 90 },
  },
  {
    group: 'Stickerei – Farben (4–16)', name: 'Stickerei – 12 Farben (Foto / Landschaft)',
    desc: 'Foto oder Landschaft mit bis zu 12 Brother-Garnen, 110 mm breit – mehr Farbabstufungen, ca. 30.000–40.000 Stiche. Ähnliche Garne werden zusammengelegt, oft bleiben 8–10 Farben.',
    settings: { ...EMB_LOGO, colorCount: 12, colorSkipBg: false, blur: 1.2, colorSmoothMm: 0.5, colorMinAreaMm2: 4, colorOverlapMm: 0.3, turdSize: 10, alphaMax: 1.2, optTolerance: 0.4, widthMm: 110 },
  },
  {
    group: 'Stickerei – Farben (4–16)', name: 'Stickerei – 16 Farben (Porträt / Foto, maximal)',
    desc: 'Größte Farbtreue mit bis zu 16 Brother-Garnen für Porträts und Fotos, Motiv freigestellt (BEN2, Download ca. 131 MB), 100 mm breit. Ähnliche Garne werden zusammengelegt (oft 10–12 Farben); viele Farbwechsel und ca. 40.000–50.000 Stiche.',
    settings: { ...EMB_LOGO, colorCount: 16, colorSkipBg: false, bgRemove: 'ben2', maskLargest: true, blur: 1.5, colorSmoothMm: 0.5, colorMinAreaMm2: 4, colorOverlapMm: 0.3, turdSize: 10, alphaMax: 1.2, optTolerance: 0.4, widthMm: 100 },
  },
  {
    group: 'Stickerei – Farben (4–16)', name: 'Stickerei – Pop-Art (6 kräftige Farben)',
    desc: 'Motiv freigestellt (BEN2, Download ca. 131 MB) in bis zu 6 leuchtenden Brother-Garnen, 100 mm breit. Große, ruhige Flächen und wenige Farbwechsel.',
    settings: { ...EMB_LOGO, colorCount: 6, colorSkipBg: false, bgRemove: 'ben2', maskLargest: true, filters: [presetFilter('median', { radius: 3 }), presetFilter('smooth', { radius: 30, tol: 10 }), presetFilter('hsb', { sat: 80 }), presetFilter('tone', { contrast: 20 })], colorSmoothMm: 0.5, colorMinAreaMm2: 4, colorOverlapMm: 0.3, turdSize: 10, alphaMax: 1.2, optTolerance: 0.4, widthMm: 100 },
  },
  // Pixel-Look ohne Fuge: zusammenhängende Felder als eine Fläche (wenige Fadenschnitte); mit Fuge würde
  // jedes Feld einzeln gestickt (doppelt so viele Stiche und Schnitte). Felder ab 2,5 mm, sonst nur Krümel.
  {
    group: 'Stickerei – Pixel-Look', name: 'Stickerei – Pixel-Logo / Icon',
    desc: 'Logo oder Icon als Retro-Pixelgrafik auf Brother-Garne, Felder 2,5 mm, 90 mm breit. Gleich große Felder verschmelzen je Farbe zu einer Fläche mit geraden Kanten – oft sogar weniger Stiche als ohne Pixel-Look. Für Icons und kräftige Formen; Schrift unter etwa 15 mm Höhe wird unleserlich.',
    settings: { ...EMB_LOGO, textClean: true, colorPixel: true, colorPixelMm: 2.5, colorPixelGapMm: 0, colorMinAreaMm2: 2, colorOverlapMm: 0.3, widthMm: 90 },
  },
  {
    group: 'Stickerei – Pixel-Look', name: 'Stickerei – Pixel-Motiv (Tier, Figur, 6 Farben)',
    desc: 'Tier, Figur oder Gegenstand freigestellt (BEN2, Download ca. 131 MB) als Pixelgrafik mit bis zu 6 Brother-Garnen, Felder 3 mm, 100 mm breit. Für Porträts ungeeignet – Gesichtszüge gehen in so großen Feldern verloren.',
    settings: { ...EMB_LOGO, colorCount: 6, colorSkipBg: false, bgRemove: 'ben2', maskLargest: true, blur: 0.8, colorSmoothMm: 0.4, colorMinAreaMm2: 3, colorPixel: true, colorPixelMm: 3, colorPixelGapMm: 0, colorOverlapMm: 0.3, widthMm: 100 },
  },
];

// Werte, die zum einzelnen Bild gehören und nicht in Presets gespeichert werden
const PER_IMAGE_KEYS = ['bgSeeds', 'samPoints', 'colorEdits', 'embLayers', 'gcLayers', 'artMap', 'perspPoints', 'lightStrokes', 'eraseStrokes', 'scaleLine'];

function presetSettingsFromCurrent() {
  const out = { ...state.settings };
  for (const k of PER_IMAGE_KEYS) delete out[k];
  return out;
}

/**
 * Wendet ein Preset an. Vorlagen behalten Ausgabegröße, Exportformate und Stickeinstellungen bei –
 * außer sie setzen sie selbst (Stickerei-Vorlagen: Breite, PES, Stoff).
 */
function applyPreset(key) {
  const [kind, ...rest] = key.split(':');
  const name = rest.join(':');
  const preset = kind === 'builtin'
    ? BUILTIN_PRESETS.find((p) => p.name === name)
    : state.presets.find((p) => p.name === name);
  if (!preset) return;
  const cur = state.settings;
  const keep = kind === 'builtin'
    ? { widthMm: cur.widthMm, ...outputPrefs(cur) }
    : {};

  // „Bereiche aufhellen“ gehört zum Bild (wie die Striche): Presets ohne eigene Werte lassen ihn, wie er ist
  for (const k of [...LIGHT_PARAM_KEYS, ...LIGHT_BRUSH_KEYS]) {
    if (k !== 'lightStrokes' && !(k in preset.settings)) keep[k] = cur[k];
  }
  for (const k of ERASE_TOOL_KEYS) if (!(k in preset.settings)) keep[k] = cur[k];
  state.settings = {
    ...withDefaults(keepGcode({ ...keep, ...preset.settings }, cur)),
    bgSeeds: cur.bgSeeds,
    samPoints: cur.samPoints,
    colorEdits: cur.colorEdits,
    embLayers: cur.embLayers,
    gcLayers: cur.gcLayers,
    artMap: cur.artMap,
    perspPoints: cur.perspPoints,
    lightStrokes: cur.lightStrokes,
    eraseStrokes: cur.eraseStrokes,
    scaleLine: cur.scaleLine,
  };
  // wie in setSetting: Bearbeitungen passen nicht zwischen Graustufen und Farbe
  if ((state.settings.colorPalette === 'gray') !== (cur.colorPalette === 'gray')) state.settings.colorEdits = [];
  state.activePreset = { key, settings: presetSettingsFromCurrent() };
  state.cancelRetries = 0;
  dragReady = false;
  persistSettings();
  syncControls();
  renderPresets();
  scheduleProcess(0);
}

async function refreshPresets() {
  try {
    state.presets = await window.api.presets.list();
  } catch {
    state.presets = [];
  }
  renderPresets();
}

/**
 * Wofür ein Preset gedacht ist: 'laser', 'emb' (Sticken) oder 'both' (in beiden Listen).
 * Mitgelieferte: Gruppen „Stickerei …“ zum Sticken, sonst Lasern, außer use ist gesetzt.
 * Eigene: die Liste, in der sie gespeichert wurden (use); ältere ohne use: Sticken, wenn ein Stickformat
 * gewählt sind und der Modus eine Stickdatei liefert, sonst Lasern.
 */
function presetUse(p, kind) {
  if (kind === 'user') {
    // Eigene Presets erscheinen in der Liste, in der sie gespeichert wurden; ältere Presets ohne diese
    // Angabe werden wie bisher nach ihrem Inhalt einsortiert (Stickformat + Stickmodus = Sticken)
    if (p.use === 'emb' || p.use === 'laser') return p.use;
    const s = p.settings || {};
    return anyEmbFormat(s) && EMB_MODES.includes(s.mode) ? 'emb' : 'laser';
  }
  return p.use || (p.group.startsWith('Stickerei') ? 'emb' : 'laser');
}
const presetTab = () => (ui.presetTab === 'emb' ? 'emb' : 'laser');
const inPresetTab = (p, kind) => ['both', presetTab()].includes(presetUse(p, kind));
// In der Liste „Sticken“ ist der Vorsatz „Stickerei – “ überflüssig
const presetLabel = (s) => (presetTab() === 'emb' ? s.replace(/^Stickerei – /, '') : s);

function renderPresets() {
  for (const b of $$('#preset-tab button')) b.classList.toggle('active', b.dataset.value === presetTab());
  const sel = $('#preset-select');
  sel.replaceChildren();
  const placeholder = new Option('– Preset wählen –', '');
  sel.append(placeholder);
  const group = (label, items, kind) => {
    items = items.filter((p) => inPresetTab(p, kind));
    if (!items.length) return;
    const g = document.createElement('optgroup');
    g.label = presetLabel(label);
    for (const p of items) g.append(new Option(presetLabel(p.name), `${kind}:${p.name}`));
    sel.append(g);
  };
  group('Eigene Presets', state.presets, 'user');
  let groups = [...new Set(BUILTIN_PRESETS.map((p) => p.group))];
  // Sticken: eigene Stickerei-Gruppen zuerst, gemeinsame Laser-Vorlagen (ohne PES) danach
  if (presetTab() === 'emb') groups = [...groups.filter((n) => n.startsWith('Stickerei')), ...groups.filter((n) => !n.startsWith('Stickerei'))];
  for (const name of groups) {
    const label = presetTab() === 'emb' && !name.startsWith('Stickerei') ? `${name} – SVG-Ebenen für Stickprogramme` : name;
    group(label, BUILTIN_PRESETS.filter((p) => p.group === name), 'builtin');
  }
  const active = state.activePreset?.key || '';
  sel.value = Array.from(sel.options).some((o) => o.value === active) ? active : '';
  $('#btn-preset-delete').disabled = !sel.value.startsWith('user:');
  updatePresetHint();
}

function updatePresetHint() {
  const a = state.activePreset;
  const hint = $('#preset-hint');
  if (!a) { hint.textContent = ''; return; }
  const cur = presetSettingsFromCurrent();
  const changed = Object.keys(cur).some((k) => JSON.stringify(cur[k]) !== JSON.stringify(a.settings[k]));
  const builtin = a.key.startsWith('builtin:') && BUILTIN_PRESETS.find((p) => `builtin:${p.name}` === a.key);
  const parts = [];
  if (builtin) parts.push(builtin.desc);
  if (changed) parts.push('Einstellungen wurden seit dem Anwenden geändert.');
  hint.textContent = parts.join(' ');
}

/** Rückfrage beim Überschreiben – nennt es, wenn das Preset dabei in die andere Liste wechselt. */
function presetOverwriteText(name) {
  const old = state.presets.find((p) => p.name.toLowerCase() === name.toLowerCase());
  const tabName = { laser: 'Lasern', emb: 'Sticken' };
  const from = old && presetUse(old, 'user');
  const to = presetTab();
  return from && from !== to
    ? `Preset „${old.name}“ gibt es bereits unter „${tabName[from]}“. Überschreiben? Es steht danach unter „${tabName[to]}“.`
    : `Preset „${name}“ existiert bereits. Überschreiben?`;
}

async function savePreset() {
  const input = $('#preset-name');
  const name = input.value.trim();
  if (!name) return;
  if (state.presets.some((p) => p.name.toLowerCase() === name.toLowerCase())
      && !confirm(presetOverwriteText(name))) return;
  try {
    const settings = presetSettingsFromCurrent();
    state.presets = await window.api.presets.save({ name, settings, use: presetTab() });
    const saved = state.presets.find((p) => p.name.toLowerCase() === name.toLowerCase());
    state.activePreset = { key: `user:${saved.name}`, settings };
    input.value = '';
    $('#btn-preset-save').disabled = true;
    showPresetSave(false);
    renderPresets();
    toast(`Preset „${saved.name}“ gespeichert`);
  } catch (err) {
    toast(`Preset konnte nicht gespeichert werden: ${cleanError(err)}`, true);
  }
}

/** Namensfeld zum Speichern eines Presets ein- bzw. ausblenden (statt dauerhaft sichtbar). */
function showPresetSave(on) {
  $('#preset-save').hidden = !on;
  $('#btn-preset-new').setAttribute('aria-expanded', String(on));
  if (on) $('#preset-name').focus();
  else { $('#preset-name').value = ''; $('#btn-preset-save').disabled = true; }
}

function bindPresets() {
  $('#btn-preset-new').addEventListener('click', () => showPresetSave($('#preset-save').hidden));
  $('#btn-preset-cancel').addEventListener('click', () => showPresetSave(false));
  for (const b of $$('#preset-tab button')) {
    b.addEventListener('click', () => {
      if (presetTab() === b.dataset.value) return;
      // Sticken: Foto und Relief liefern keine Stickdatei – auf Fläche wechseln
      if (b.dataset.value === 'emb' && !EMB_MODES.includes(state.settings.mode)) {
        setSetting('mode', 'vector');
        toast('Zum Sticken auf Modus Fläche gewechselt – Foto und Relief liefern keine Stickdatei.');
      }
      ui.presetTab = b.dataset.value;
      saveUi();
      renderPresets();
      // Zeichnung: feine Grundwerte zum Lasern, gröbere für Garn
      if (state.settings.mode === 'art' && state.settings.artUse !== presetTab()) setSetting('artUse', presetTab());
      else syncControls();
    });
  }
  $('#preset-select').addEventListener('change', (e) => {
    if (e.target.value) applyPreset(e.target.value);
    else {
      state.activePreset = null;
      renderPresets();
    }
  });
  $('#preset-name').addEventListener('input', (e) => {
    $('#btn-preset-save').disabled = !e.target.value.trim();
  });
  $('#preset-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') savePreset();
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); showPresetSave(false); }
  });
  $('#btn-preset-save').addEventListener('click', savePreset);
  $('#btn-preset-delete').addEventListener('click', async () => {
    const key = $('#preset-select').value;
    if (!key.startsWith('user:')) return;
    const name = key.slice(5);
    if (!confirm(`Preset „${name}“ löschen?`)) return;
    state.presets = await window.api.presets.remove(name);
    state.activePreset = null;
    renderPresets();
  });
}

/* ------------------------------------------------------------------ */
/* Bild laden                                                         */
/* ------------------------------------------------------------------ */

/** Ist das eine SVG-Datei? (Endung oder Inhalt, z. B. beim Einfügen ohne Namen) */
function isSvgFile(name, bytes) {
  if (/\.svg$/i.test(name)) return true;
  const head = new TextDecoder().decode(bytes.subarray(0, 1024)).replace(/^\uFEFF/, '').trimStart();
  return /^<(\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head);
}

const SVG_RASTER_PX = 3000; // längere Seite beim Rastern von SVG-Vorlagen (reicht für alle Arbeitsauflösungen)

/**
 * SVG als Bild laden: im Browser (ohne Skripte) gerendert und auf SVG_RASTER_PX gerastert,
 * Transparenz bleibt erhalten. widthMm: Breite aus dem width-Attribut, falls in mm/cm/in angegeben.
 */
async function rasterizeSvg(bytes) {
  const text = new TextDecoder().decode(bytes);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('Kein gültiges SVG');
  const unit = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6 };
  const parseLen = (v) => {
    const m = /^\s*([\d.]+)\s*(mm|cm|in|pt|pc|px)?\s*$/i.exec(v || '');
    return m ? { v: Number(m[1]), u: (m[2] || 'px').toLowerCase() } : null;
  };
  const vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const hasVb = vb.length === 4 && vb[2] > 0 && vb[3] > 0;
  const wa = parseLen(root.getAttribute('width')), ha = parseLen(root.getAttribute('height'));
  // Seitenverhältnis: viewBox, sonst width/height, sonst Standardgröße des Browsers
  let aspect = hasVb ? vb[2] / vb[3] : wa && ha && wa.v > 0 && ha.v > 0 ? wa.v / ha.v : 0;
  const widthMm = wa && unit[wa.u] && wa.v > 0 ? wa.v * unit[wa.u] : null;
  if (!aspect) aspect = 2;
  const W = Math.round(aspect >= 1 ? SVG_RASTER_PX : SVG_RASTER_PX * aspect);
  const H = Math.round(aspect >= 1 ? SVG_RASTER_PX / aspect : SVG_RASTER_PX);
  // feste Pixelgröße setzen, damit der Browser in voller Auflösung rendert (nicht 300 × 150)
  // ohne viewBox: Koordinaten sind CSS-Pixel (96 je Zoll) – Maße in mm/in usw. umrechnen
  const px = (l) => l.v * (l.u === 'px' ? 1 : (unit[l.u] * 96) / 25.4);
  if (!hasVb && wa && ha) root.setAttribute('viewBox', `0 0 ${px(wa)} ${px(ha)}`);
  root.setAttribute('width', W);
  root.setAttribute('height', H);
  root.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = new OffscreenCanvas(W, H);
    c.getContext('2d').drawImage(img, 0, 0, W, H);
    return { bitmap: await createImageBitmap(c), widthMm };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadImage(name, bytes, { historyId = null, settings = null, before = null } = {}) {
  const svg = isSvgFile(name, bytes);
  const ext = svg ? 'svg' : (name.split('.').pop() || 'png').toLowerCase();
  const blob = new Blob([bytes], svg ? { type: 'image/svg+xml' } : {});
  let bitmap, svgWidthMm = null;
  try {
    if (svg) ({ bitmap, widthMm: svgWidthMm } = await rasterizeSvg(bytes));
    else bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    toast(svg ? 'Diese SVG-Datei kann nicht gelesen werden.' : 'Dieses Bildformat kann nicht gelesen werden.', true);
    return;
  }

  if (state.source) freeSource(state.source);
  setPerspEdit(false);
  const url = URL.createObjectURL(blob);
  // Pipette und Farbwähler gehören zum alten Bild (Farbänderungen gelten nur je Bild)
  if (ColorPop.input) closeColorPop(false);
  armEyedrop(null);
  // raw: unverändertes Bild; bitmap/url: Arbeitsbild (bei „Verzerrung korrigieren“ entzerrt, siehe syncPerspective)
  state.source = { name, ext, bytes, bitmap, url, raw: { bitmap, url }, perspSig: '', perspJob: null, savedId: historyId, before };
  state.historyId = historyId;
  state.historyName = null; // setzt openHistoryEntry bzw. saveToHistory
  state.result = null;
  state.baseResult = null;
  state.merge = null; // gehört zum vorigen Bild (ein Historie-Eintrag stellt seine Vereinigung danach wieder her)
  state.mergePending = false;
  renderMergePanel();
  state.cancelRetries = 0;
  dragReady = false; // altes Ergebnis lässt sich nicht mehr herausziehen
  renderResultInfo(null);
  resetOriginalDrag();
  state.cache = new Map();
  state.inflight = new Map();
  state.faceCount = null;
  state.restoreFaceCount = null;
  state.restoreInfo = '';
  $('#restore-info').textContent = '';
  $('#face-info').textContent = '';
  $('#text-info').textContent = '';
  state.mask = null;
  state.maskRaw = null;
  state.originalViewKey = null;
  state.originalViewPending = null;
  state.lastViewBase = null; // altes (restauriertes) Bild nicht im Speicher halten
  state.lastLitBase = null;
  state.look = null;
  state.reliefSrc = null; // das Bild wird gleich freigegeben
  updateRelief3d();
  setFilterBase(null);
  state.lastTextBlocks = null;
  state.lastView = null;
  $('#persp-info').textContent = '';
  state.perspFound = null; // Ergebnis der Eckensuche gehört zum vorigen Bild
  state.checkLine = null; // „Maß prüfen“ gehört zum vorigen Bild
  state.perspSnapNote = '';
  state.checkLive = null;
  state.checkHover = null;
  state.scaleLive = null; // angefangener Kreis des Maßstabs ebenso
  state.scaleHover = null;

  if (settings) {
    state.settings = withDefaults(keepGcode(settings, state.settings));
  } else {
    state.settings = { ...state.settings, bgSeeds: [], samPoints: [], colorEdits: [], embLayers: {}, gcLayers: {}, artMap: null, perspPoints: null, lightStrokes: [], eraseStrokes: [], scaleLine: null }; // Klickpunkte, Farb- und Stickänderungen, Ecken, Pinsel-, Radierstriche und Maßstab gelten nur für ein Bild
    // SVG mit Maßangabe (mm/cm/in): diese Breite übernehmen
    if (svgWidthMm && svgWidthMm >= 1 && svgWidthMm <= 2000) {
      state.settings.widthMm = round1(svgWidthMm);
      toast(`SVG übernommen – Breite ${String(round1(svgWidthMm)).replace('.', ',')} mm aus der Datei.`);
    }
  }
  persistSettings();

  $('#img-original').src = url;
  document.body.classList.add('has-image');
  $('#btn-export').disabled = false;
  $('#btn-lightburn').disabled = lightburnBusy;
  $('#btn-save-history').disabled = false;
  syncControls();
  renderHistory();
  scheduleProcess(0);
}

async function readFile(file) {
  if (!file) return;
  if (file.type && !file.type.startsWith('image/')) {
    toast('Bitte eine Bilddatei verwenden.', true);
    return;
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  await loadImage(file.name || 'eingefuegt.png', bytes);
}

function bindDragDrop() {
  let depth = 0;
  const dz = $('#dropzone');
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    depth++;
    dz.classList.add('dragging');
  });
  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    depth = Math.max(0, depth - 1);
    if (!depth) dz.classList.remove('dragging');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    dz.classList.remove('dragging');
    const file = Array.from(e.dataTransfer.files || []).find((f) => !f.type || f.type.startsWith('image/'));
    if (file) readFile(file);
    else toast('Keine Bilddatei erkannt.', true);
  });

  // Linux: Loslassen der mittleren Maustaste fügt die Zwischenablage ein (Middle-Click-Paste).
  // Beim Verschieben mit der mittleren Taste darf das kein neues Bild laden – nur Strg+V bzw. Menü.
  let middleUpAt = -Infinity;
  // pointerup statt mouseup: preventDefault beim Drücken (Verschieben) unterdrückt die Maus-Ereignisse
  window.addEventListener('pointerup', (e) => {
    if (e.button === 1) middleUpAt = performance.now();
  }, true);
  window.addEventListener('paste', (e) => {
    if (performance.now() - middleUpAt < 500) { e.preventDefault(); return; }
    const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'));
    if (file) readFile(file);
  });

  const open = async (e) => {
    e?.preventDefault();
    const res = await window.api.openImage();
    if (res) await loadImage(res.name, new Uint8Array(res.data));
  };
  $('#btn-open').addEventListener('click', open);
  $('#drop-open').addEventListener('click', open);
}

/* ------------------------------------------------------------------ */
/* Verarbeitung                                                       */
/* ------------------------------------------------------------------ */

/**
 * Web Worker für die schwere Bildverarbeitung. Läuft schon eine Berechnung,
 * wird sie bei einem neuen Auftrag sofort abgebrochen (Worker neu gestartet),
 * damit nur die aktuellen Einstellungen gerechnet werden.
 */
const Pipeline = (() => {
  function cancelled() {
    const err = new Error('cancelled');
    err.cancelled = true;
    return err;
  }

  /**
   * Eine Spur = ein eigener Worker. Neue Aufträge brechen nur Aufträge derselben Spur ab:
   * Die Vorschau des Originals (cutout) darf die eigentliche Berechnung nicht abbrechen und umgekehrt.
   */
  function makeLane() {
    let worker = null;
    let job = null; // { reject }
    return {
      call(type, payload, transfer = []) {
        this.cancel();
        if (!worker) worker = new Worker('pipeline-worker.js');
        return new Promise((resolve, reject) => {
          const w = worker;
          const mine = { reject };
          job = mine;
          w.onmessage = (e) => {
            if (job === mine) job = null;
            if (e.data.ok) resolve(e.data.result);
            else reject(new Error(e.data.error));
          };
          w.onerror = (e) => {
            e.preventDefault();
            if (job === mine) job = null;
            w.terminate();
            if (worker === w) worker = null;
            reject(new Error(e.message || 'Fehler im Verarbeitungs-Worker'));
          };
          w.postMessage({ type, payload }, transfer);
        });
      },
      /** Laufenden Auftrag sofort abbrechen (Worker beenden). */
      cancel() {
        if (!job) return;
        worker.terminate();
        worker = null;
        job.reject(cancelled());
        job = null;
      },
    };
  }

  const work = makeLane(); // Umwandlung: render, colorMask, refineMask
  const view = makeLane(); // Vorschau des Originals: cutout
  const mix = makeLane(); // Vereinigen mit einem Historie-Ergebnis
  const persp = makeLane(); // Verzerrung korrigieren: Ecken erkennen, Bild entzerren
  const code = makeLane(); // G-Code erzeugen
  const look = makeLane(); // Ansicht „Angepasst“
  const mini = makeLane(); // kleine Vorschau der Filter
  const probe = makeLane(); // Bild für die Pipette eines Filters

  return {
    /** Alle laufenden Aufträge sofort abbrechen. */
    cancel() {
      work.cancel();
      view.cancel();
      mix.cancel();
      persp.cancel();
      code.cancel();
      look.cancel();
      mini.cancel();
      probe.cancel();
    },
    /** G-Code aus dem Ergebnis-SVG: { text, stats }. */
    gcode(payload) {
      return code.call('gcode', payload);
    },
    /** Bild nach Freistellen und Bildanpassung als PNG-Bytes. */
    async filtered(source, mask, s) {
      const src = await createImageBitmap(source);
      const m = mask ? await createImageBitmap(mask) : null;
      return look.call('filtered', { source: src, mask: m, s }, m ? [src, m] : [src]);
    },
    async perspWarp(source, pts, opts, maxPixels) {
      const src = await createImageBitmap(source);
      return persp.call('perspWarp', { source: src, pts, opts, maxPixels }, [src]);
    },
    async perspDetect(source) {
      const src = await createImageBitmap(source);
      return persp.call('perspDetect', { source: src }, [src]);
    },
    merge(payload) {
      return mix.call('merge', payload, [payload.bits, payload.gray8].filter(Boolean).map((a) => a.buffer));
    },
    async render(source, mask, s, lineMask = null, textSource = null, shapes = null, maps = {}) {
      const src = await createImageBitmap(source);
      const m = mask ? await createImageBitmap(mask) : null;
      const lm = lineMask ? await createImageBitmap(lineMask) : null;
      const ts = textSource ? await createImageBitmap(textSource) : null;
      const lines = maps.lines ? await createImageBitmap(maps.lines) : null;
      const depth = maps.depth ? await createImageBitmap(maps.depth) : null;
      return work.call('render', { source: src, mask: m, lineMask: lm, textSource: ts, s, shapes, lines, depth }, [src, m, lm, ts, lines, depth].filter(Boolean));
    },
    async cutout(source, mask, markers, boxes = [], hideBackground = false, faceBoxes = []) {
      const src = await createImageBitmap(source);
      const m = mask ? await createImageBitmap(mask) : null;
      return view.call('cutout', { source: src, mask: m, markers, boxes, hideBackground, faceBoxes }, m ? [src, m] : [src]);
    },
    async skyMask(source, tolerance, seeds, protect = null) {
      const src = await createImageBitmap(source);
      const p = protect ? await createImageBitmap(protect) : null;
      return work.call('skyMask', { source: src, tolerance, seeds, protect: p }, p ? [src, p] : [src]);
    },
    async colorMask(source, tolerance, border, seeds) {
      const src = await createImageBitmap(source);
      return work.call('colorMask', { source: src, tolerance, border, seeds }, [src]);
    },
    async refineMask(mask, opts) {
      const m = await createImageBitmap(mask);
      return work.call('refineMask', { mask: m, opts }, [m]);
    },
    /** Filter auf das Arbeitsbild anwenden (ImageBitmap). */
    async filter(source, filters, mask = null) {
      const src = await createImageBitmap(source);
      const m = mask ? await createImageBitmap(mask) : null;
      return work.call('filter', { source: src, filters, mask: m }, m ? [src, m] : [src]);
    },
    /** Wie filter, in eigener Spur: Bild für die Pipette, ohne die Berechnung abzubrechen. */
    async filterProbe(source, filters, mask = null) {
      const src = await createImageBitmap(source);
      const m = mask ? await createImageBitmap(mask) : null;
      return probe.call('filter', { source: src, filters, mask: m }, m ? [src, m] : [src]);
    },
    /** Kleine Filter-Vorschau; lists: statt einer Liste mehrere für die Auswahl. Ein neuer Auftrag wartet, bis der alte fertig ist. */
    async filterMini(source, { filters = null, lists = null }) {
      const src = await createImageBitmap(source);
      return lists ? mini.call('filterThumbs', { source: src, lists }, [src]) : mini.call('filter', { source: src, filters }, [src]);
    },
    async light(source, opts) {
      const src = await createImageBitmap(source);
      return work.call('light', { source: src, opts }, [src]);
    },
  };
})();

/** Gehört dieser Durchlauf-Kontext zu einem überholten Durchlauf? */
const isStaleRun = (s) => !!s && s.gen != null && (s.gen !== state.generation || s.source !== state.source); // auch: Bild gewechselt

/** Überholter Durchlauf: still aussteigen (wie ein Abbruch), statt die Worker des aktuellen zu belegen. */
function throwIfStale(s) {
  if (!isStaleRun(s)) return;
  const err = new Error('cancelled');
  err.cancelled = true;
  throw err;
}

const isCancelled = (err) => !!err && (err.cancelled || /cancelled$/.test(String(err.message)));

let processTimer = null;

/** Kennung der Einstellungen ohne Exportformate und Stickeinstellungen (die ändern das Ergebnis nicht). */
const resultSig = (s) => JSON.stringify([
  ...Object.keys(s).filter((k) => !isOutputKey(k) && !LIGHT_BRUSH_KEYS.includes(k) && !ERASE_TOOL_KEYS.includes(k) && !SCALE_TOOL_KEYS.includes(k) && !LIGHT_PARAM_KEYS.includes(k)).sort().map((k) => [k, s[k]]),
  ['light', lightSig(s)], // Pinsel- und Schatten-Einstellungen zählen nur, soweit sie wirken
]);

/** Passt das angezeigte Ergebnis noch zu den aktuellen Einstellungen? */
const resultIsCurrent = (r) => !!r && !!r.settings && resultSig(r.settings) === resultSig(state.settings) && !state.mergePending;

function scheduleProcess(delay = 120) {
  if (!state.source) return;
  clearTimeout(processTimer);
  processTimer = setTimeout(runProcess, delay);
}

/* ------------------------------------------------------------------ */
/* Restzeit-Schätzung                                                 */
/* ------------------------------------------------------------------ */

/**
 * Gelernte Laufzeiten pro Schritt (ms je Einheit, z. B. je Megapixel oder je Modellaufruf).
 * Startwerte stammen aus Messungen; danach passt sich die Schätzung dem Rechner an.
 */
const Timing = (() => {
  const KEY = 'pic2laser.timing';
  let stats = {};
  try { stats = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ignorieren */ }
  return {
    est(key, units, seedPerUnit) {
      return (stats[key] ?? seedPerUnit) * units;
    },
    learn(key, units, ms) {
      if (!(units > 0) || !(ms > 0)) return;
      const v = ms / units;
      stats[key] = stats[key] == null ? v : stats[key] * 0.6 + v * 0.4;
      try { localStorage.setItem(KEY, JSON.stringify(stats)); } catch { /* ignorieren */ }
    },
  };
})();

function fmtDuration(ms) {
  if (ms < 1500) return 'gleich fertig';
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `noch ca. ${sec} s`;
  return `noch ca. ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min`;
}

/** Fortschritt eines Berechnungsdurchlaufs mit Restzeit-Anzeige. */
const Run = {
  cur: null,
  timer: null,
  downloading: false,

  start(steps) {
    this.cur = {
      t0: performance.now(),
      steps: new Map(steps.map((st) => [st.id, { ...st, done: false, frac: null }])),
    };
    clearInterval(this.timer);
    this.timer = setInterval(() => this.render(), 250);
  },

  /** Verfolgt einen Schritt; nach Abschluss wird die tatsächliche Dauer gelernt. */
  async track(id, promise) {
    const st = this.cur?.steps.get(id);
    if (st && st.started == null) st.started = performance.now();
    const hits = AI.cacheHits;
    this.render();
    const res = await promise;
    if (st && !st.done) {
      st.done = true;
      // aus dem Festplatten-Cache geholt → nicht als Rechendauer lernen
      if (!st.inherited && AI.cacheHits === hits) Timing.learn(st.tkey, st.units, performance.now() - st.started);
    }
    return res;
  },

  progress(id, frac) {
    const st = this.cur?.steps.get(id);
    if (st) st.frac = frac;
  },

  /** Geplanter Schritt entfällt (nichts zu tun oder fehlgeschlagen) – ohne Dauer zu lernen. */
  skip(id) {
    const st = this.cur?.steps.get(id);
    if (st) st.done = true;
  },

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.cur = null;
    if (!this.downloading) hideProgress();
  },

  render() {
    const r = this.cur;
    if (!r || this.downloading) return;
    const now = performance.now();
    let rem = 0;
    let label = null;
    let overrun = false;
    for (const st of r.steps.values()) {
      if (st.done) continue;
      if (!label) label = st.label;
      if (st.started == null) {
        rem += st.est;
        continue;
      }
      const el = now - st.started;
      let left = st.frac > 0.03 ? el / st.frac - el : st.est - el;
      if (left < 0) {
        // länger als geschätzt: keine erfundene Zahl anzeigen
        left = Math.max(st.est * 0.1, 500);
        if (label === st.label) overrun = true;
      }
      rem += left;
    }
    const el = now - r.t0;
    if (!label || (el < 700 && el + rem < 1500)) return; // kurze Berechnung: nur der Spinner
    const eta = overrun ? 'dauert etwas länger …' : fmtDuration(rem);
    showProgress(`${label} · ${eta}`, Math.min(0.97, el / (el + rem)));
  },
};

/* ------------------------------------------------------------------ */
/* Zwischenspeicher & Schlüssel                                       */
/* ------------------------------------------------------------------ */

const SEG_MODEL = { ai: 'u2netp', isnet: 'isnet', birefnet: 'birefnet', ben2: 'ben2', modnet: 'modnet', sam: 'sam_encoder', sam2: 'sam2_encoder' };
/** Freistellen per Klickpunkten (MobileSAM oder SAM 2.1)? */
const isSam = (method) => method === 'sam' || method === 'sam2';
/** Methoden mit Hintergrund-Klickpunkten (bgSeeds). */
const usesSeeds = (method) => method === 'color' || isSky(method);
/** Himmel entfernen – ohne bzw. mit KI-Schutz des Motivs (BEN2). */
const isSky = (method) => method === 'sky' || method === 'skyai';
/** Embedding und Maske je Klick-Modell. */
const SAM_IMPL = {
  sam: { decoder: 'sam_decoder', embed: (b) => AI.samEmbedding(b), mask: (e, p, w, h) => AI.samMask(e, p, w, h), embMs: 2500, maskMs: 500 },
  sam2: { decoder: 'sam2_decoder', embed: (b) => AI.sam2Embedding(b), mask: (e, p, w, h) => AI.sam2Mask(e, p, w, h), embMs: 3500, maskMs: 400 },
};
const SEG_SEED_MS = { ai: 1500, isnet: 4000, birefnet: 26000, ben2: 14000, modnet: 2200 };
const MODEL_NAMES = {
  u2netp: 'Motiv – schnell (U²-Net)', isnet: 'Motiv – präzise (IS-Net)', birefnet: 'Motiv – beste Qualität (BiRefNet)', ben2: 'Motiv – gut & sparsam (BEN2)',
  modnet: 'Motiv – Porträt & Haare (MODNet)', sam_encoder: 'Objekt anklicken – schnell (MobileSAM)', sam_decoder: 'Objekt anklicken – schnell (MobileSAM)',
  sam2_encoder: 'Objekt anklicken – genau (SAM 2.1)', sam2_decoder: 'Objekt anklicken – genau (SAM 2.1)',
  lineart: 'KI-Strichzeichnung', lineart_contour: 'KI-Strichzeichnung (Konturen)', lineart_sketch: 'KI-Strichzeichnung (Skizze)',
  lineart_portrait: 'KI-Strichzeichnung (Tusche-Porträt)', lineart_teed: 'KI-Strichzeichnung (Kanten)', esrgan: 'KI-Vergrößerung', depth: 'Tiefenkarte', faces: 'Gesichtserkennung',
  depth_base: 'Tiefenkarte (fein)', depth_large: 'Tiefenkarte (sehr fein)', codeformer: 'Gesichter restaurieren (CodeFormer)',
  faceparse: 'Gesichtsmerkmale (Face Parsing)',
  scunet: 'Rauschen entfernen', lama: 'Kratzer & Lücken auffüllen (LaMa)', restoreformer: 'Gesichter restaurieren', yunet: 'Gesichtspunkte',
  text: 'Texterkennung (PP-OCRv4)', text_v5: 'Texterkennung – genauer (PP-OCRv5)', text_v5_server: 'Texterkennung – beste Qualität (PP-OCRv5 Server)',
};

/** Kennung der Restaurierungs-Einstellungen ('' = keine Restaurierung). */
function restoreSig(s) {
  if (!s.restoreOn || (!s.restoreDenoise && !s.restoreScratches && !s.restoreFaces)) return '';
  const scratch = s.restoreScratches ? `S${s.scratchSensitivity}${s.scratchProtect === 'parse' ? 'p' : ''}` : '';
  const faces = s.restoreFaces ? `F${s.faceRestoreStrength}${s.faceRestoreModel === 'codeformer' ? `c${s.faceFidelity}` : ''}` : '';
  return `r${s.restoreDenoise ? 'D' : ''}${scratch}${faces}`;
}
// Alle KI-Zwischenergebnisse hängen am Eingangsbild: Restaurierung + Vergrößerung
// Restaurierung nach dem Freistellen: Maske kommt vom unbearbeiteten Original, Restaurierung hängt an der Maske
const restoreAfterCut = (s) => s.restoreOrder === 'after' && !!restoreSig(s) && s.bgRemove !== 'none';
const upTag = (s) => {
  const sig = restoreSig(s);
  if (!sig) return s.upscale ? 'up' : 'orig';
  return `${s.upscale ? 'up' : 'orig'}|${sig}${restoreAfterCut(s) ? `@${maskKeyFor(s)}` : ''}`;
};
/** Kennung des Bildes, aus dem die Maske berechnet wird. */
const maskTag = (s) => (restoreAfterCut(s) ? 'src' : upTag(s));
/** Kennung der Restaurierung (inkl. Maske, wenn erst freigestellt wird). */
const restoreKey = (s) => `${restoreSig(s)}${restoreAfterCut(s) ? `@${maskKeyFor(s)}` : ''}`;
const KEYS = {
  seg: (method, up) => `seg:${method}:${up}`,
  samEmb: (up, method = 'sam') => `sam-emb:${method === 'sam' ? '' : `${method}:`}${up}`,
  samMask: (up, points, method = 'sam') => `sam-mask:${method === 'sam' ? '' : `${method}:`}${up}:${JSON.stringify(points)}`,
  lineart: (up, res, maskKey, style = 'fine') => `lineart${style === 'fine' ? '' : `-${style}`}:${up}:${res}:${maskKey}`,
  depth: (up, res, model = 'depth') => `depth${model === 'depth' ? '' : `-${model}`}:${up}:${res}`,
  faces: (up, maskKey = null) => (maskKey ? `faces:${up}:cut:${maskKey}` : `faces:${up}`),
  faceParts: (up, maskKey = null) => `${KEYS.faces(up, maskKey)}:parse`,
  text: (up, maskKey = null, sig = '') => `text:${up}${maskKey ? `:cut:${maskKey}` : ''}${sig ? `:${sig}` : ''}`,
  smooth: (up) => `upscale:smooth:${up}`, // „Glatte Konturen“: Vergrößerung nur für die Fläche
  light: (lit) => `light:${lit}`, // Bereiche aufhellen / Schatten im Gesicht aufhellen
  filter: (tag) => `filter:${tag}`, // Filter (Kennung samt Filterliste)
};

const textWanted = (s) => s.textClean && s.mode !== 'relief' && s.mode !== 'sine' && s.mode !== 'art';

const TEXT_MODELS = new Set(['text', 'text_v5', 'text_v5_server']);
/** Modell der Texterkennung (unbekannte Werte aus alten Presets → PP-OCRv4). */
const textModelOf = (s) => (TEXT_MODELS.has(s.textModel) ? s.textModel : 'text');

/** Einstellungen der Texterkennung für AI.detectText (Regler → Modellparameter). */
function textOpts(s) {
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const sens = Math.max(0, Math.min(100, num(s.textSens, 50)));
  return {
    model: textModelOf(s),
    limit: Math.max(320, Math.min(2560, num(s.textRes, 1280))),
    thresh: 0.3 - (sens - 50) * 0.004, // 0,5 … 0,1
    boxScore: 0.55 - (sens - 50) * 0.006, // 0,85 … 0,25
    unclip: num(s.textUnclip, 1.5),
    merge: num(s.textMerge, 0.6),
    minLine: num(s.textMinPct, 0) / 100,
    maxLine: num(s.textMaxPct, 25) / 100,
    faces: s.textFaces !== false,
    multi: !!s.textMulti,
  };
}
/** Kennung der Erkennungs-Einstellungen für den Zwischenspeicher ('' = Voreinstellung). */
function textSig(s) {
  const o = textOpts(s), d = AI.TEXT_DEFAULTS;
  const parts = ['model', 'limit', 'thresh', 'boxScore', 'unclip', 'merge', 'minLine', 'maxLine', 'faces', 'multi'];
  return parts.every((k) => o[k] === d[k]) ? '' : parts.map((k) => `${o[k]}`).join(',');
}
/** Aufwand der Texterkennung relativ zu einem Durchlauf mit 1280 px (für die Restzeit). */
function textUnits(s) {
  const o = textOpts(s);
  const one = (o.limit / 1280) ** 2;
  return o.multi ? one * 5 : one; // zweiter Durchlauf in doppelter Auflösung ≈ 4× so viele Pixel
}
const TEXT_SEED_MS = { text: 900, text_v5: 1000, text_v5_server: 7000 };

/** Maske, auf die sich die Texterkennung bezieht (null = ganzes Bild). */
const textMaskKey = (s) => (s.textOrder === 'after' ? maskKeyFor(s) : null);

const facesWanted = (s) => (s.faceBoost || faceShadowOn(s)) && s.mode !== 'relief';
const faceShadowOn = (s) => !!s.faceShadow && s.faceShadowStrength > 0 && s.mode !== 'relief';
/** Merkmale per Face Parsing – nur „Gesichtszüge hervorheben“ verwendet sie. */
const faceParseWanted = (s) => s.faceBoost && s.faceLocate === 'parse';

/** Kurze Prüfsumme (FNV-1a) für Zwischenspeicher-Schlüssel mit langen Daten (Pinselstriche). */
function hashStr(str) {
  // zwei unabhängige 32-bit-Summen (FNV-1a und eine Variante mit anderem Startwert/Faktor): ein
  // Zufallstreffer würde sonst still das Bild anderer Pinselstriche aus dem Zwischenspeicher liefern
  let h = 0x811c9dc5, g = 0x9747b28c;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h = Math.imul(h ^ c, 0x01000193);
    g = Math.imul(g ^ c, 0x5bd1e995);
    g ^= g >>> 15;
  }
  return `${(h >>> 0).toString(36)}${(g >>> 0).toString(36)}`;
}

/**
 * Kennung von „Bereiche aufhellen“ und „Schatten im Gesicht aufhellen“ ('' = beides aus).
 * Hängt nur an Einstellungen (die Gesichter folgen aus Bild und Reihenfolge) – so kennt auch die
 * Schrittplanung den Schlüssel schon vor der Gesichtserkennung.
 */
function lightSig(s, withShadow = true) {
  if (s.mode === 'relief') return '';
  const brush = brushActive(s);
  const shadow = withShadow && faceShadowOn(s);
  if (!brush && !shadow) return '';
  const parts = [];
  if (shadow) parts.push(`S${s.faceShadowStrength}${s.faceOrder === 'after' ? `@${maskKeyFor(s)}` : ''}`);
  if (brush) {
    // nur Striche und Werte der Pinselarten, die tatsächlich wirken (Stärke > 0) – ein Regler einer
    // ungenutzten Art und Striche mit Stärke 0 ändern nichts und dürfen keine Neuberechnung auslösen
    const active = s.lightStrokes.filter((st) => brushVal(s, st.m, 'Strength') > 0);
    const used = new Set(active.map((st) => (st.m < 0 ? 'dark' : 'light')));
    const vals = [...used].sort().map((k) => `${k[0]}${s[`${k}Strength`]}f${s[`${k}Feather`]}`).join('');
    parts.push(`B${vals}:${hashStr(JSON.stringify(active))}`);
  }
  return parts.join('|');
}
/**
 * Kennung des Bildes, das der Modus umwandelt: Arbeitsbild plus Aufhellen/Abdunkeln. Nach litBitmap
 * steht in s.litTag, was tatsächlich angewendet wurde (z. B. ohne Schatten, wenn kein Gesicht gefunden
 * wurde) – KI-Strichzeichnung & Co. hängen dann an diesem Schlüssel.
 */
const litTag = (s, withShadow = true) => {
  if (withShadow && s.litTag) return s.litTag;
  const sig = lightSig(s, withShadow);
  return sig ? `${upTag(s)}|L${sig}` : upTag(s);
};
/**
 * Kennung eines Bildes nach den Filtern; ohne wirksamen Filter unverändert. maskKey: Freistellmaske (null = keine) –
 * sie zählt nur bei Filtern, die das Bild auswerten.
 */
const filterTag = (s, tag, maskKey) => {
  const sig = Filters.sig(s.filters);
  if (!sig) return tag;
  return `${tag}|F${sig}${maskKey && Filters.usesMask(s.filters) ? `|cut:${maskKey}` : ''}`;
};
/** Beschriftung des Schritts in der Fortschrittsanzeige. */
const lightStepLabel = (s) => (brushActive(s) ? 'Bereiche aufhellen' : 'Schatten im Gesicht aufhellen');
const faceMaskKey = (s) => (s.faceOrder === 'after' ? maskKeyFor(s) : null);

/** Schlüssel der Freistellmaske für die aktuellen Einstellungen (null = keine Maske). */
function maskKeyFor(s) {
  const base = rawMaskKeyFor(s);
  if (!base) return null;
  const r = maskRefineSig(s);
  return r ? `${base}|${r}` : base;
}

/** Schlüssel der Maske vor dem Verfeinern. */
function rawMaskKeyFor(s) {
  const method = s.bgRemove;
  if (method === 'none' || (isSam(method) && !s.samPoints.length)) return null;
  const up = maskTag(s);
  if (method === 'color') return `color:${up}:${s.bgTolerance}:${s.bgBorder}:${JSON.stringify(s.bgSeeds)}`;
  if (isSky(method)) return `${method}:${up}:${s.bgTolerance}:${JSON.stringify(s.bgSeeds)}`;
  if (isSam(method)) return `${method}:${up}:${s.maskThreshold}:${JSON.stringify(s.samPoints)}`;
  return `${method}:${up}:${s.maskThreshold}`;
}

/** Kennung der Maskenverfeinerung ('' = keine). Angaben in mm hängen von der Ausgabebreite ab. */
function maskRefineSig(s) {
  const mm = Number(s.maskShiftMm) || 0, smooth = Number(s.maskSmoothMm) || 0;
  const speck = Number(s.maskSpeckPct) || 0, hole = Number(s.maskHolePct) || 0;
  if (!mm && !smooth && !speck && !hole && !s.maskLargest) return '';
  return `r${mm}:${smooth}:${speck}:${hole}:${s.maskLargest ? 1 : 0}${mm || smooth ? `@${s.widthMm}` : ''}`;
}

/** Verfeinerungs-Optionen in Pixeln der Maske (die Maske deckt die volle Ausgabebreite ab). */
function maskRefineOpts(s, maskWidth) {
  const pxPerMm = maskWidth / s.widthMm;
  return {
    shiftPx: (Number(s.maskShiftMm) || 0) * pxPerMm,
    smoothPx: (Number(s.maskSmoothMm) || 0) * pxPerMm,
    speckPct: Number(s.maskSpeckPct) || 0,
    holePct: Number(s.maskHolePct) || 0,
    largestOnly: !!s.maskLargest,
  };
}

/** Zwischenspeicher pro Bild: gleiche Anfrage → gleiches Promise. Laufende Berechnungen werden vermerkt. */
/**
 * Zwischenspeicher eines Durchlaufs. runProcess hält den Cache des Bildes fest (s.cache), mit dem
 * er gestartet ist: Ein veralteter Durchlauf schreibt nach einem Bildwechsel so nie in den Cache
 * des neuen Bildes.
 */
const cacheOf = (s) => (s && s.cache) || state.cache;

// Höchstens so viele fertige Ergebnisse je Schrittart (z. B. „restore“, „lineart“) im Speicher.
// Beim Ziehen eines Reglers entsteht je Zwischenwert ein Eintrag – ohne Grenze wüchse der Speicher
// (Restaurierung und 4×-Vergrößerung belegen je Eintrag Dutzende MB).
const CACHE_PER_KIND = 6;
// große Bilder (Restaurierung, 4×-Vergrößerung): nur die letzten zwei behalten
const CACHE_LIMIT = { restore: 2, upscale: 2, light: 2, filter: 2 };
const settledKeys = new WeakMap(); // cache -> Set fertiger Schlüssel

function trimCache(cache, kind) {
  const done = settledKeys.get(cache);
  if (!done) return;
  const keys = [...cache.keys()].filter((k) => k.split(':')[0] === kind && done.has(k));
  for (const k of keys.slice(0, Math.max(0, keys.length - (CACHE_LIMIT[kind] ?? CACHE_PER_KIND)))) {
    cache.delete(k);
    done.delete(k);
  }
}

function cached(key, fn, s = null) {
  const cache = cacheOf(s);
  if (cache.has(key)) {
    // zuletzt benutzt → ans Ende (Map hält die Einfügereihenfolge)
    const p = cache.get(key);
    cache.delete(key);
    cache.set(key, p);
    return p;
  }
  const p = fn();
  cache.set(key, p);
  const inflight = cache === state.cache ? state.inflight : null;
  if (inflight) inflight.set(key, performance.now());
  p.then(() => {
    if (!settledKeys.has(cache)) settledKeys.set(cache, new Set());
    settledKeys.get(cache).add(key);
    trimCache(cache, key.split(':')[0]);
  }, () => cache.delete(key)).finally(() => { if (inflight) inflight.delete(key); });
  return p;
}

function cleanError(err) {
  return String(err?.message || err)
    .replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
    .replace(/^LOW_MEMORY: /, '');
}

const isLowMemory = (err) => /LOW_MEMORY|bad_alloc|Arbeitsspeicher/.test(String(err?.message || err));

/* ------------------------------------------------------------------ */
/* Systemressourcen                                                   */
/* ------------------------------------------------------------------ */

/** Speicher und Leistungsstufe des Rechners abfragen und die Verarbeitungsgrenzen anwenden. */
async function refreshSystem() {
  try {
    state.sys = await window.api.system.profile();
  } catch {
    return;
  }
  const l = state.sys.limits;
  Restore.configure({ maxSide: l.restoreMaxSide, denoiseTile: l.denoiseTile });
  AI.configure({ upscaleMaxInput: l.upscaleMaxInput });
  renderSystemInfo();
}

const fmtGB = (mb) => `${(mb / 1024).toFixed(1).replace('.', ',')} GB`;

function renderSystemInfo() {
  const sys = state.sys;
  if (!sys) return;
  $('#system-info').textContent =
    `Dieser Rechner: ${fmtGB(sys.totalMB)} RAM (${fmtGB(sys.availMB)} frei) · ${sys.cores} Kerne · Leistungsstufe „${sys.tier}“`;
}

/** Wendet die Grenzen des Rechners auf die Einstellungen eines Durchlaufs an. */
function applyLimits(s) {
  const l = state.sys?.limits;
  if (!l) return s;
  s.maxMegapixels = l.maxMegapixels;
  s.lineRes = Math.min(Number(s.lineRes), l.lineResMax);
  return s;
}

const upscaleApplies = (bitmap) => Math.max(bitmap.width, bitmap.height) < 2048;
/** „Glatte Konturen“ vergrößert per KI, wenn das nicht schon „KI-Vergrößerung“ getan hat. */
const smoothUpscaleApplies = (s, size) => s.mode === 'vector' && s.smoothContours && !s.upscale
  && upscaleApplies({ width: size.w ?? size.width, height: size.h ?? size.height });

/**
 * Plant die Schritte eines Durchlaufs mit geschätzter Dauer.
 * Bereits zwischengespeicherte Ergebnisse entfallen; noch laufende werden mit ihrer Startzeit übernommen.
 */
function planSteps(s) {
  const b = state.source.bitmap;
  const up = upTag(s);
  const steps = [];
  const add = (id, label, tkey, units, seed, cacheKey = null) => {
    let started = null;
    if (cacheKey && state.cache.has(cacheKey)) {
      if (!state.inflight.has(cacheKey)) return; // schon fertig
      started = state.inflight.get(cacheKey);
    }
    steps.push({ id, label, tkey, units, est: Timing.est(tkey, units, seed), started, inherited: started != null });
  };

  let work = { w: b.width, h: b.height };
  const sig = restoreSig(s);
  if (sig) {
    const sc = Math.min(1, Restore.MAX_SIDE / Math.max(b.width, b.height));
    work = { w: Math.round(b.width * sc), h: Math.round(b.height * sc) };
    const key = `restore:${restoreKey(s)}`;
    if (s.restoreDenoise) add('restore-denoise', 'Rauschen entfernen', 'restore-denoise', Restore.denoiseTiles(work.w, work.h), 6000, key);
    if (s.restoreScratches) add('restore-scratch', 'Kratzer & Staub entfernen', 'restore-scratch', 1, 6000, key);
    if (s.restoreFaces) {
      const cf = s.faceRestoreModel === 'codeformer';
      add('restore-faces', 'Gesichter restaurieren', cf ? 'restore-faces:codeformer' : 'restore-faces', state.restoreFaceCount ?? 1, cf ? 5500 : 5000, key);
    }
  }
  if (s.upscale && upscaleApplies({ width: work.w, height: work.h })) {
    const sc = Math.min(1, 1024 / Math.max(work.w, work.h));
    const iw = Math.round(work.w * sc), ih = Math.round(work.h * sc);
    add('upscale', 'KI-Vergrößerung', 'upscale', Math.ceil(iw / 192) * Math.ceil(ih / 192), 450, `upscale:${restoreKey(s)}`);
    work = { w: iw * 4, h: ih * 4 };
  }

  const method = s.bgRemove;
  const maskKey = maskKeyFor(s);
  if (maskKey && !(state.mask && state.mask.key === maskKey)) {
    if (state.maskRaw && state.maskRaw.key === rawMaskKeyFor(s)) {
      // Rohmaske liegt schon vor – nur neu verfeinern
    } else if (method === 'color' || isSky(method)) {
      const a = Segmentation.analysisSize({ width: work.w, height: work.h });
      if (method === 'skyai') add('seg', MODEL_NAMES[SEG_MODEL.ben2], 'seg:ben2', 1, SEG_SEED_MS.ben2, KEYS.seg('ben2', maskTag(s)));
      add('colormask', isSky(method) ? 'Himmel entfernen' : 'Freistellen nach Farbe', 'colormask', (a.w * a.h) / 1e6, 250);
    } else if (isSam(method)) {
      const impl = SAM_IMPL[method];
      add('sam-emb', 'Objekt erkennen', method === 'sam' ? 'sam-emb' : `sam-emb:${method}`, 1, impl.embMs, KEYS.samEmb(maskTag(s), method));
      add('sam-mask', 'Objekt auswählen', method === 'sam' ? 'sam-mask' : `sam-mask:${method}`, 1, impl.maskMs, KEYS.samMask(maskTag(s), s.samPoints, method));
    } else {
      add('seg', MODEL_NAMES[SEG_MODEL[method]], `seg:${method}`, 1, SEG_SEED_MS[method], KEYS.seg(method, maskTag(s)));
    }
    if (maskRefineSig(s)) {
      const a = Segmentation.analysisSize({ width: work.w, height: work.h });
      add('maskrefine', 'Maske verfeinern', 'maskrefine', (a.w * a.h) / 1e6, 300);
    }
  }

  if (facesWanted(s)) {
    add('faces', 'Gesichtserkennung', 'faces', 1, 300, KEYS.faces(up, faceMaskKey(s)));
    if (faceParseWanted(s) && (state.faceCount ?? 1) > 0) {
      add('face-parse', 'Gesichtsmerkmale finden', 'face-parse', state.faceCount ?? 1, 300, KEYS.faceParts(up, faceMaskKey(s)));
    }
  }
  if (textWanted(s)) {
    const model = textModelOf(s);
    add('text', MODEL_NAMES[model], model === 'text' ? 'text' : `text:${model}`, textUnits(s), TEXT_SEED_MS[model], KEYS.text(up, textMaskKey(s), textSig(s)));
  }

  // Bereiche aufhellen / Schatten im Gesicht aufhellen: verändert das Bild, das der Modus umwandelt
  // wie litBitmap: ohne gefundenes Gesicht (letzte Erkennung) kein Schatten im Schlüssel
  let lit = litTag(s, (state.faceCount ?? 1) > 0);
  const unfiltered = lit;
  if (lit !== up) add('light', lightStepLabel(s), 'light', (work.w * work.h) / 1e6, 300, KEYS.light(lit));
  // Filter: beim Relief erst nach der Tiefenkarte (siehe unten)
  const filtered = filterTag(s, lit, maskKey);
  if (filtered !== lit && s.mode !== 'relief') {
    add('filter', 'Filter', filterTimeKey(s), (work.w * work.h) / 1e6, 250, KEYS.filter(filtered));
    lit = filtered;
  }

  let src = work;
  if (smoothUpscaleApplies(s, work)) {
    const sc = Math.min(1, 1024 / Math.max(work.w, work.h));
    const iw = Math.round(work.w * sc), ih = Math.round(work.h * sc);
    add('upscale-smooth', 'KI-Vergrößerung (glatte Konturen)', 'upscale', Math.ceil(iw / 192) * Math.ceil(ih / 192), 450, KEYS.smooth(lit));
    src = { w: iw * 4, h: ih * 4 };
  }
  if (s.mode === 'edges' && s.edgeMethod === 'ai') {
    const sc = Number(s.lineRes) / Math.max(work.w, work.h);
    src = { w: Math.round(work.w * sc), h: Math.round(work.h * sc) };
    const lineKey = KEYS.lineart(lit, s.lineRes, maskKey || 'none', s.lineStyle);
    const lineModel = AI.lineModel(s.lineStyle);
    add('lineart', MODEL_NAMES[lineModel], lineModel, (src.w * src.h) / 1e6, 6000, lineKey);
    if (s.faceBoost) {
      const n = state.faceCount ?? 1;
      if (n > 0) add('lineart-faces', 'Gesichtsdetails zeichnen', 'lineart-face', n, 2500, lineFacesKey(lineKey, s, maskKey));
    }
  } else if (s.mode === 'relief') {
    const sc = Number(s.depthRes) / Math.max(work.w, work.h);
    const model = AI.depthModel(s.depthModel);
    add('depth', MODEL_NAMES[model], model, (work.w * sc * work.h * sc) / 1e6, DEPTH_SEED_MS[model], KEYS.depth(up, s.depthRes, model));
    if (filtered !== lit) add('filter', 'Filter', filterTimeKey(s), (work.w * sc * work.h * sc) / 1e6, 250);
  }
  if (artLinesOn(s)) {
    const model = AI.lineModel(s.artLines), res = artLineRes(), sc = res / Math.max(work.w, work.h);
    add('lineart', MODEL_NAMES[model], model, (work.w * sc * work.h * sc) / 1e6, 6000, KEYS.lineart(lit, res, maskKey || 'none', s.artLines));
  }
  if (artFormOn(s)) {
    const sc = ART_DEPTH_RES / Math.max(work.w, work.h);
    add('depth', MODEL_NAMES.depth, 'depth', (work.w * sc * work.h * sc) / 1e6, DEPTH_SEED_MS.depth, KEYS.depth(unfiltered, ART_DEPTH_RES));
  }
  if (s.subjectLine && !maskKey && s.mode !== 'relief') {
    add('contour', 'Motivkontur', `seg:ai`, 1, SEG_SEED_MS.ai, KEYS.seg('ai', up));
  }

  if (s.mode === 'art' && artFontIds(s).some((id) => !fontsAvailable.has(id))) add('font', 'Schrift laden', 'font', 1, 1500);

  const out = Processing.targetSize(src.w, src.h, s);
  const mp = (out.w * out.h) / 1e6;
  const variant = s.mode === 'edges' ? `:${s.edgeMethod}` : s.mode === 'dither' ? `:${s.ditherAlgo}` : s.mode === 'art' ? `:${s.artCombine}:${s.artStyle}${artFormOn(s) ? ':form' : ''}` : '';
  const renderSeed = { vector: 250, edges: s.edgeMethod === 'ai' ? 300 : 700, dither: 700, relief: 250, sine: 400, art: 1200, color: 900 }[s.mode] + (s.outline ? 1500 : 0);
  add('render', 'Bildverarbeitung', `render:${s.mode}${variant}${s.outline ? '+outline' : ''}`, mp, renderSeed);
  if (!(s.outline && s.outlineOnly) && (s.mode === 'vector' || s.mode === 'edges' || s.mode === 'color')) {
    add('trace', 'Vektorisierung', `trace:${s.mode}${variant}`, mp, 1000);
  }
  if (s.outline) add('trace-outline', 'Umrisslinie', 'trace-outline', mp, 300);
  return steps;
}

/* ------------------------------------------------------------------ */
/* Durchlauf                                                          */
/* ------------------------------------------------------------------ */

async function runProcess() {
  if (!state.source) return;
  const gen = ++state.generation;
  AI.beginRun();
  // Verzerrung korrigieren: Arbeitsbild vor allen anderen Schritten entzerren (tauscht state.source.bitmap
  // und leert den Cache – deshalb vor dem Durchlauf-Kontext)
  try {
    await syncPerspective();
  } catch (err) {
    if (gen !== state.generation) return;
    setBusy(false);
    if (!isCancelled(err)) {
      console.error(err);
      toast(`Verzerrung korrigieren fehlgeschlagen: ${cleanError(err)}`, true);
    }
    return;
  }
  if (gen !== state.generation || !state.source) return;
  const settingsSnap = { ...state.settings }; // Einstellungen, zu denen das Ergebnis gehört (Export/Historie)
  // Durchlauf-Kontext: eigener Cache-Verweis und Generation (siehe cached / isStaleRun)
  const s = { ...state.settings, gen, maskKey: null };
  // nicht aufzählbar: wird weder an Worker geschickt (Promises sind nicht kopierbar) noch gespeichert
  Object.defineProperty(s, 'cache', { value: state.cache, enumerable: false });
  Object.defineProperty(s, 'source', { value: state.source, enumerable: false }); // Bild dieses Durchlaufs
  setBusy(true);
  state.processing = true;

  // UI erst neu zeichnen lassen, bevor gerechnet wird
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  if (gen !== state.generation) return;

  let finished = false; // neues Ergebnis da
  try {
    const t0 = performance.now();
    const stale = () => gen !== state.generation;
    // Grenzen hängen nur von der Leistungsstufe ab: einmal abwarten, danach nur im
    // Hintergrund aktualisieren (Anzeige des freien Speichers), statt jeden Durchlauf zu bremsen
    if (state.sys) refreshSystem();
    else await refreshSystem();
    if (stale()) return;
    applyLimits(s);
    Run.start(planSteps(s));

    // Restaurierung nach dem Freistellen: Maske zuerst aus dem unbearbeiteten Original
    const restoreAfter = restoreAfterCut(s);
    const preMask = restoreAfter ? await ensureMask(s, state.source.bitmap) : null;
    if (stale()) return;

    // 1. Optional Restaurierung und KI-Vergrößerung
    const work = await workingBitmap(s, preMask);
    if (stale()) return;
    const viewBase = restoreSig(s) ? await restoredBitmap(s, preMask) : state.source.bitmap;
    $('#restore-info').textContent = restoreSig(s) ? (viewBase.restoreInfo || '') : '';

    // Schrift & Logos erkennen – je nach Einstellung vor oder nach dem Freistellen
    // (immer vor der Vorschau, damit die Bereiche dort markiert werden)
    const textAfterCut = s.textOrder === 'after';
    s.textBlocks = textWanted(s) && !textAfterCut ? await detectText(s, work) : [];
    if (stale()) return;

    // 2. Freistellen
    const mask = restoreAfter ? preMask : await ensureMask(s, work);
    if (stale()) return;
    if (textWanted(s) && textAfterCut) {
      s.textBlocks = await detectText(s, work, mask);
      if (stale()) return;
    }
    state.lastTextBlocks = s.textBlocks;

    // Gesichter erkennen (für „Gesichtszüge hervorheben“) – vor der Vorschau, damit sie dort markiert werden
    s.faces = facesWanted(s) ? await detectFaces(s, work, s.faceOrder === 'after' ? mask : null) : [];
    if (stale()) return;

    state.lastViewBase = viewBase;
    // genau diese Ansicht merken: „Hintergrund ausblenden“ zeichnet sie neu (nicht state.mask/state.settings,
    // die zu einem anderen Stand gehören können)
    state.lastView = { s: { ...s, textBlocks: s.textBlocks, faces: s.faces }, mask, base: viewBase };
    await updateOriginalView(s, mask, viewBase);
    if (stale()) return;
    scheduleOriginalDrag(s, work, mask);

    // Bereiche aufhellen/abdunkeln und Schatten im Gesicht aufhellen (nach der Gesichtserkennung,
    // vor dem Modus – wirkt so auch auf die KI-Strichzeichnung)
    let lit = await litBitmap(s, work);
    if (stale()) return;
    const unfiltered = { bitmap: lit, tag: litTag(s) };
    // Filter verändern das Bild vor dem Modus – beim Relief erst die Tiefenkarte
    if (s.mode !== 'relief') {
      setFilterBase(lit, mask);
      lit = await filteredBitmap(s, lit, mask);
      if (stale()) return;
    }
    // Pipette und Farbklick (Modus Farben) lesen das Bild, das wirklich umgewandelt wird
    state.lastLitBase = lit !== work ? lit : null;

    // 3. KI-Quelle je nach Modus (Strichzeichnung, Tiefenkarte) oder das Bild selbst
    let source = await contentSource(s, lit, mask);
    if (stale()) return;
    if (s.mode === 'relief') {
      setFilterBase(source, mask);
      source = await filteredBitmap(s, source, mask);
      if (stale()) return;
    }

    // Zeichnung: Umrisse und Form per KI
    const maps = await artMaps(s, lit, mask, unfiltered);
    if (stale()) return;

    // Motivkontur ohne Freistellen: Grenze per schneller KI ermitteln, Hintergrund bleibt erhalten
    let lineMask = null;
    if (s.subjectLine && !mask && s.mode !== 'relief') {
      lineMask = await contourMask(s, work);
      if (stale()) return;
    }

    // Zeichnung: geladene Schriften der Buchstaben-Stile (nur in s, nicht in den gespeicherten Einstellungen)
    if (s.mode === 'art') {
      s.artFonts = await Run.track('font', artFonts(s));
      if (stale()) return;
    }

    // 4. Rasterverarbeitung im Worker (blockiert die Oberfläche nicht)
    let { w, h, bits, gray8, alpha8, trace, imagePng, imageB64, sil, strokePath, colorLayers, colorMasks, colorPaths, colorContour, contourBits, artLayers, artNote } =
      await Run.track('render', Pipeline.render(source, mask, s, lineMask, textSourceFor(s, source, lit), svgShapes(s), maps));
    if (stale()) return;
    // Ansicht „Angepasst“. KI-Linien: source ist schon die Strichzeichnung, auf die auch die Bildanpassung wirkt –
    // gezeigt wird das Bild, das die KI bekommt
    if (s.mode === 'edges' && s.edgeMethod === 'ai') setLook(lit, mask, { ...s, brightness: 0, contrast: 0, gamma: 1, blur: 0, sharpen: 0, invert: false, faceBoost: false });
    else setLook(source, mask, s);
    const widthMm = Math.max(0.1, s.widthMm);
    const heightMm = (widthMm * h) / w;
    const mmPerPx = widthMm / w;
    // Immer die tatsächliche Auflösung: wurde das Bild wegen der Pixelgrenze verkleinert, stimmt s.dpi
    // nicht mehr – Rasterdateien wären in LightBurn sonst kleiner als das SVG
    const dpi = w / (widthMm / 25.4);
    const dpiWarn = (s.mode === 'dither' || s.mode === 'relief' || s.mode === 'sine' || s.mode === 'art') && dpi < s.dpi * 0.98 ? `${Math.round(dpi)}/${s.dpi}` : null;
    if (dpiWarn && state.dpiWarn !== dpiWarn) {
      toast(`Auflösung auf ${Math.round(dpi)} DPI begrenzt (Arbeitsspeicher). Die Größe in mm bleibt korrekt.`);
    }
    state.dpiWarn = dpiWarn;

    // 5. Vektorisierung (Potrace im eigenen Prozess) – Füllung und Umrisslinie parallel
    // Modus Farben: alle Farbebenen in einem Auftrag (ein Pfad je Ebene)
    const fillJob = colorMasks && colorMasks.length
      ? Run.track('trace', window.api.trace({ layers: colorMasks, w, h }, traceParams(s, mmPerPx, w, h, s.textBlocks), 'fill'))
      : trace
        ? Run.track('trace', window.api.trace({ bits, w, h }, traceParams(s, mmPerPx, w, h, s.textBlocks), 'fill'))
        : contourBits && !(s.outline && s.outlineOnly)
          // Wellen mit Motivkontur: der Ring als gefüllte Fläche (die Wellen sind schon Vektorpfade)
          ? Run.track('trace', window.api.trace({ bits: contourBits, w, h }, { turdSize: 2, alphaMax: 1, optTolerance: 0.2 }, 'fill'))
          : null;
    const outlineJob = sil
      ? Run.track('trace-outline', window.api.trace({ bits: sil.bits, w: sil.w, h: sil.h }, {
        turdSize: Math.round(sil.w * sil.h * 0.0005), // Kleinteile ignorieren
        alphaMax: 1.2,
        optTolerance: 0.5,
      }, 'outline'))
      : null;
    // beide abwarten, auch wenn einer scheitert (sonst bliebe eine Ablehnung unbehandelt)
    const [fillRes, outlineRes] = await Promise.allSettled([fillJob, outlineJob]);
    if (stale()) return;
    if (fillRes.status === 'rejected') throw fillRes.reason;
    if (outlineRes.status === 'rejected') throw outlineRes.reason;
    // Pixel-Look: die Farbpfade kommen fertig aus dem Raster, vektorisiert wurde nur die Motivkontur
    const colorD = colorPaths ? [...colorPaths, ...(fillRes.value || [])] : fillRes.value || [];
    const colors = colorLayers ? colorSvgLayers(colorLayers, colorD, colorContour) : null;
    // Zeichnung: je Ebene (Stil, Ton, Bereich) eine eigene Ebene im SVG, die Motivkontur kommt als letzte dazu
    const layers = artLayers ? artSvgLayers(artLayers, fillRes.value, s.artStrokeMm / mmPerPx, !!(s.outline && s.outlineOnly)) : null;
    const fillPath = colors || layers ? null : fillRes.value;
    // Farben: Rasterexporte, Vorschaubild und Herausziehen zeigen genau die vektorisierten Flächen
    const rgba8 = colors ? rasterizeColors(colors, w, h) : null;
    if (colorLayers && !colors.some((c) => c.d) && !(s.outline && s.outlineOnly)) {
      toast(colorLayers.length ? 'Alle Farben sind ausgeblendet – das Ergebnis ist leer.' : 'Keine Farben gefunden – das Bild ist leer oder vollständig freigestellt.', true);
    }
    // Formen begradigt: Rasterexporte (PNG/JPG/BMP) und Vereinigen sollen dieselben Formen zeigen wie das SVG
    if (s.shapeFit && fillPath && bits && !strokePath) bits = rasterizePath(fillPath, w, h);
    // leere Silhouette (alles unter der Mindestgröße): keine Umrisslinie – sonst hätte das SVG einen Rand, die Rasterbilder nicht
    const outline = sil && String(outlineRes.value || '').trim() ? { d: outlineRes.value, pad: sil.pad } : null;
    if (sil && !outline && s.outlineOnly) toast('Kein Motiv für die Umrisslinie gefunden – das Ergebnis ist leer.', true);

    const stroke = strokePath != null ? { d: strokePath, width: s.sineStrokeMm / mmPerPx } : null;
    if (stroke && !stroke.d) toast('Keine Wellen – das Bild ist vollständig weiß.', true);
    if (layers && !layers.length && !(s.outline && s.outlineOnly)) toast(artNote || 'Keine Linien – das Bild ist vollständig weiß.', true);
    const doc = { w, h, widthMm, fillPath, imageB64, stroke, colors, layers, outline };
    const svg = Encoders.svgDocument(doc);
    const previewSvg = Encoders.svgDocument({ ...doc, preview: true });

    const pad = outline ? outline.pad : 0;
    const totalW = (w + 2 * pad) * mmPerPx, totalH = (h + 2 * pad) * mmPerPx;
    state.baseResult = {
      w, h, bits, gray8, alpha8, rgba8, svg, widthMm, heightMm, dpi, mode: s.mode,
      colorLayers: colorLayers || null, // Modus Farben: Ebenen für die Farbliste
      artNote: artNote || '', // Hinweis des Zeichenstils
      fontsMissing: s.mode === 'art' ? artFontIds(s).filter((id) => !s.artFonts[id]) : [], // nicht ladbare Schriften
      emb: embSource({ mode: s.mode, colors, fillPath, stroke, layers, outline, outlineOnly: !!(s.outline && s.outlineOnly), mmPerPx }),
      // Relief: eigene Option „Weißen Hintergrund transparent“ (gilt für PNG/SVG)
      transparent: s.mode === 'relief' ? !!alpha8 : s.transparent,
      mmPerPx, outline, outlineOnly: !!(s.outline && s.outlineOnly), // für Rasterexporte mit Umrisslinie
      textBlocks: s.textBlocks, // für „Formen verbessern vor Schrift & Logos“ beim Vereinigen
      totalWmm: totalW, totalHmm: totalH, // inkl. Umrisslinie (SVG-Gesamtgröße)
      settings: settingsSnap,
      // Rasterergebnisse ohne Umriss als PNG anzeigen (schärfer), sonst das SVG
      preview: imagePng && !outline
        ? { blob: new Blob([imagePng], { type: 'image/png' }), pixelated: s.mode === 'dither' }
        : { blob: new Blob([previewSvg], { type: 'image/svg+xml' }), pixelated: false },
    };
    state.reliefSrc = s.mode === 'relief'
      ? { source: state.source, s, gray8, w, h, widthMm, depth: source, photo: lit, mask }
      : null;
    updateRelief3d();
    state.cancelRetries = 0;
    renderColorList();
    await composeMerged(true); // mit Historie-Eintrag vereinigen (falls gewählt) und anzeigen
    if (stale()) return;

    const ms = Math.round(performance.now() - t0);
    const kb = ((state.result || state.baseResult).svg.length / 1024).toFixed(0);
    $('#status').textContent =
      `${w} × ${h} px · ${round1(totalW)} × ${round1(totalH)} mm · ${Math.round(dpi)} DPI · SVG ${kb} KB · ${ms} ms`;
    finished = true;
  } catch (err) {
    if (gen !== state.generation) return;
    if (isCancelled(err)) {
      // Aktueller Durchlauf wurde nicht vom Benutzer abgebrochen, hat aber ein abgebrochenes
      // Zwischenergebnis eines früheren Durchlaufs geerbt (gemeinsamer Cache) → einmal neu starten
      if (state.cancelRetries < 2) {
        state.cancelRetries++;
        scheduleProcess(0);
      } else {
        toast('Die Berechnung wurde mehrfach unterbrochen – bitte eine Einstellung ändern oder neu laden.', true);
      }
      return;
    }
    console.error(err);
    toast(`Umwandlung fehlgeschlagen: ${cleanError(err)}`, true);
  } finally {
    if (gen === state.generation) {
      setBusy(false);
      state.processing = false;
      Run.stop();
      // nur nach einem neuen Ergebnis: ein gescheiterter Durchlauf lässt das alte stehen und würde sich endlos wiederholen
      if (finished) redrawForFonts();
      refreshPerf(); // GPU/CPU je Modell und Cache-Größe aktualisieren
    }
  }
}

/**
 * Vorlage für die Schriftbereiche: Ist die Bildquelle eine KI-Strichzeichnung, wird die Schrift
 * aus dem Arbeitsbild gerechnet. Bei „Glatte Konturen“ ist die Quelle dasselbe Bild, nur per KI
 * vergrößert – nach der Schrifterkennung bekommt auch die Schrift die Vergrößerung, davor bleibt
 * sie wie ohne „Glatte Konturen“.
 */
function textSourceFor(s, source, work) {
  if (!s.textBlocks.length || source === work) return null;
  if (smoothUpscaleApplies(s, work) && s.shapeOrder !== 'before') return null;
  return work;
}

/**
 * Parameter für Potrace (inkl. „Formen begradigen“, Toleranz in Pixeln des Arbeitsbildes).
 * Begradigen vor „Schrift & Logos“: Die Bereiche der Schrift (samt einbezogener Logo-Elemente)
 * gehen in Pixeln mit; Konturen darin bleiben, wie die Schrifterkennung sie zeichnet.
 */
function traceParams(s, mmPerPx, w = 0, h = 0, textBlocks = null) {
  const skip = s.shapeFit && s.shapeOrder === 'before' && s.textClean && textBlocks?.length && w && h
    ? textBlocks.map((b) => {
      // wie in cleanText: Schrift + „Logos einbeziehen“ (Vielfaches der Zeilenhöhe), mind. eine halbe Zeile
      const m = Math.max(2, (b.lineH || 0) * h * Math.max(0.5, Number(s.textPad ?? 1)));
      return [b.x1 * w - m, b.y1 * h - m, b.x2 * w + m, b.y2 * h + m];
    })
    : null;
  return {
    shapeSkip: skip,
    turdSize: s.turdSize,
    alphaMax: s.alphaMax,
    optTolerance: s.optTolerance,
    shapes: !!s.shapeFit,
    shapeTol: Math.max(0.5, (Number(s.shapeTolMm) || 0.1) / mmPerPx),
    shapeSnap: s.shapeSnap !== false,
  };
}

/** SVG-Pfad (gerade/gerade-ungerade gefüllt) als Binärbild w × h (1 = schwarz). */
function rasterizePath(d, w, h) {
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fill(new Path2D(d), 'evenodd');
  const data = ctx.getImageData(0, 0, w, h).data;
  const bits = new Uint8Array(w * h);
  for (let p = 0, i = 3; p < bits.length; p++, i += 4) bits[p] = data[i] >= 128 ? 1 : 0;
  return bits;
}

/**
 * Modus Farben: Ebenen fürs SVG (Pfad, Farbe, Name) – Reihenfolge von unten nach oben,
 * nur sichtbare Farben (paths gehört zu den sichtbaren Ebenen in dieser Reihenfolge).
 */
function colorSvgLayers(layers, paths, contour = false) {
  const vis = layers.filter((l) => !l.off);
  const out = vis.map((l, i) => ({
    d: String(paths[i] || '').trim(), hex: l.hex, label: `${i + 1} ${l.name} (${l.hex})`,
    name: l.name, key: `c${l.from}`, // Schlüssel für die Stickparameter: ursprüngliche Bildfarbe
  }));
  // Motivkontur: letzte Maske, eigene schwarze Ebene ganz oben
  if (contour) {
    out.push({
      d: String(paths[vis.length] || '').trim(), hex: '#000000', label: `${vis.length + 1} Motivkontur (#000000)`,
      name: 'Motivkontur', key: 'contour',
    });
  }
  return out;
}

/** Farbebenen (SVG-Pfade) als RGBA-Bild w × h, leere Stellen transparent. */
function rasterizeColors(colors, w, h) {
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (const c of colors) {
    if (!c.d) continue;
    ctx.fillStyle = c.hex;
    ctx.fill(new Path2D(c.d), 'evenodd');
  }
  return ctx.getImageData(0, 0, w, h).data;
}

/** Modus Zeichnung: Ebenen fürs SVG, dazu die Motivkontur als gefüllter Ring in der nächsten freien Farbe. */
function artSvgLayers(artLayers, contourPath, width, outlineOnly) {
  if (outlineOnly) return [];
  const out = artLayers.filter((l) => l.d).map((l) => ({ id: l.id, label: l.label, color: l.color, thread: l.thread, items: [{ kind: 'stroke', d: l.d, width }] }));
  const ring = String(contourPath || '').trim();
  if (ring) out.push({ id: 'motivkontur', label: 'Motivkontur', color: Art.LAYER_COLORS[artLayers.length % Art.LAYER_COLORS.length], items: [{ kind: 'fill', d: ring }] });
  return out;
}

/** Formen der geladenen SVG-Datei für den Stil „SVG-Zeichnung“ – null bei anderen Bildern oder anderen Stilen. */
function svgShapes(s) {
  const src = s.source;
  if (s.mode !== 'art' || src.ext !== 'svg' || !artSlots(s).some((id) => Art.has(id) && Art.style(id).svgOnly)) return null;
  if (src.bitmap !== src.raw.bitmap) return null; // entzerrt: die Formen lägen daneben
  if (!src.svgGeo) {
    try {
      src.svgGeo = SvgGeo.extract(src.bytes, src.bitmap.width / src.bitmap.height);
    } catch (err) {
      console.error(err);
      src.svgGeo = { shapes: [], hasText: false };
    }
  }
  return src.svgGeo.shapes;
}

/* ---- Stickdateien (PES/DST/EXP) ---- */

/**
 * Vektordaten fürs Sticken: Farbflächen bzw. die Fläche (schwarz) als Füllstich, die Umrisslinie
 * als Steppstich; Wellen und Zeichnung als offene Linien, die Zeichnung mit einer Garnfarbe je Ebene.
 * Nur Modi mit Vektordaten (nicht Foto und Relief). drawn: Ebenen der Zeichnung (artSvgLayers).
 */
function embSource({ mode, colors, fillPath, stroke = null, layers: drawn = null, outline, outlineOnly, mmPerPx }) {
  if (!EMB_MODES.includes(mode)) return null;
  const layers = [];
  if (!outlineOnly) {
    if (mode === 'sine') {
      // Wellen: offene Linien als Steppstich
      if (stroke && stroke.d) layers.push({ d: stroke.d, hex: '#000000', name: 'Wellen', key: 'sine', kind: 'line', pad: 0 });
      // Motivkontur (schmaler Ring) als Steppstich entlang seiner Ränder
      if (fillPath && String(fillPath).trim()) layers.push({ d: fillPath, hex: '#000000', name: 'Motivkontur', key: 'contour', kind: 'run', pad: 0 });
    } else if (drawn) {
      for (const l of drawn) {
        const it = l.items[0];
        // wie bei den Wellen: Motivkontur als Steppstich entlang ihrer Ränder
        if (it.kind === 'fill') { layers.push({ d: it.d, hex: '#000000', name: l.label, key: 'contour', kind: 'run', pad: 0 }); continue; }
        // Schlüssel aus dem Namen: Handeinstellungen bleiben beim Stil bzw. Tonbereich, auch wenn Ebenen dazukommen
        const n = layers.filter((x) => x.name === l.label).length;
        layers.push({ d: it.d, hex: l.thread || '#000000', name: l.label, key: `art:${l.label}${n ? `:${n + 1}` : ''}`, kind: 'line', pad: 0, join: EMB_ART_JOIN });
      }
    } else if (colors) {
      for (const c of colors) if (c.d) layers.push({ d: c.d, hex: c.hex, name: c.name || c.label, key: c.key || c.hex, kind: c.kind || 'fill', pad: 0, own: !!c.own });
    } else if (fillPath && String(fillPath).trim()) {
      layers.push({ d: fillPath, hex: '#000000', name: 'Fläche', key: 'fill', kind: 'fill', pad: 0 });
    }
  }
  // Umrisslinie: Pfad im Koordinatensystem des erweiterten Bildes (Bild bei pad/pad)
  if (outline && outline.d) layers.push({ d: outline.d, hex: '#000000', name: 'Umrisslinie', key: 'outline', kind: 'run', pad: outline.pad || 0 });
  return layers.length ? { layers, mmPerPx } : null;
}

/*
 * Stichplanung im Worker (stitch-worker.js): Polygone, Formanalyse, Automatik und Stiche. Die Geometrie
 * eines Ergebnisses geht nur einmal hinüber und bleibt dort zwischengespeichert. Gleiche Anfragen teilen
 * sich eine Planung. Eine neue Planung für dasselbe Ergebnis (z. B. Regler im Dialog) lässt den Worker
 * mit seinen Zwischenspeichern weiterlaufen und folgt dem laufenden Auftrag; für ein anderes Ergebnis
 * wird der Worker beendet und neu gestartet.
 */
// busy: der Worker rechnet noch (evtl. an einem abgelösten Auftrag), queued: danach zu sendender Auftrag
const stitchPlanner = { worker: null, sent: new Set(), job: null, seq: 0, jobSeq: 0, busy: false, queued: null };

const embKey = (s) => JSON.stringify([s.embFabric, s.embTrimMm, s.embLayers || {}, s.widthMm, !!s.embPatch, s.embPatch ? s.embPatchHex : '']);

/** Ebenen der Stickdatei: aus dem Ergebnis, dazu wahlweise der Aufnäher-Rand (entsteht erst im Worker). */
function embLayerList(r, s = state.settings) {
  const ls = r.emb.layers;
  // Rand nur um Flächen und Linien mit Breite – reine Wellen und Zeichnungen (offene Linien) haben keine Außenkontur
  return s.embPatch && ls.some((l) => l.kind !== 'line') ? [...ls, { key: 'patch', name: 'Aufnäher-Rand', hex: s.embPatchHex || '#000000', kind: 'patch', d: '', pad: 0 }] : ls;
}

function stitchCancelled(user = false) {
  const err = new Error('cancelled');
  err.cancelled = true;
  err.user = user; // „Abbrechen“ gedrückt – keine neuere Planung folgt
  return err;
}

/** Laufende Stichplanung abbrechen (Worker beenden – die Planung selbst lässt sich nicht unterbrechen). */
function cancelStitchPlan(user = false) {
  const sp = stitchPlanner;
  if (!sp.job) return;
  sp.userCancelled = user;
  sp.worker.terminate();
  sp.worker = null;
  sp.sent = new Set();
  sp.busy = false;
  sp.queued = null;
  const job = sp.job;
  sp.job = null;
  StitchProgress.stop(job, false);
  job.reject(stitchCancelled(user));
  if (user) renderEmbInfo();
}

/** Stiche aus dem Worker: Int32Array (x, y, Befehl, Ebene) → pat.ops wie bei Embroidery.plan. */
function unpackStitches(pat) {
  const a = pat.packed;
  const ops = new Array(a.length / 4);
  for (let i = 0, k = 0; i < ops.length; i++, k += 4) {
    ops[i] = a[k + 3] < 0 ? { x: a[k], y: a[k + 1], c: a[k + 2] } : { x: a[k], y: a[k + 1], c: a[k + 2], l: a[k + 3] };
  }
  delete pat.packed;
  pat.ops = ops;
  return pat;
}

/**
 * Geplante Stiche des Ergebnisses (Promise; null ohne Stickdaten), zwischengespeichert je Stoff,
 * Schnittlänge, Handeinstellungen und Breite in r.embCache = { key, pat, autos, f }.
 * Wird die Planung von einer neueren abgelöst, endet das Promise mit err.cancelled.
 */
function planStitches(r, s = state.settings) {
  if (!r || !r.emb) return Promise.resolve(null);
  const key = embKey(s);
  if (r.embCache && r.embCache.key === key) return Promise.resolve(r.embCache.pat);
  const sp = stitchPlanner;
  if (sp.job && sp.job.r === r && sp.job.key === key) return sp.job.promise;
  if (sp.job && sp.job.r === r && sp.worker) {
    // Gleiche Geometrie (z. B. Regler im Dialog „Je Farbe einstellen…“): Worker nicht beenden – er behält
    // Geometrie, Formanalyse und Abstandsfelder. Der laufende Auftrag rechnet zu Ende (Ergebnis verworfen),
    // danach folgt nur der neueste.
    const old = sp.job;
    sp.job = null;
    StitchProgress.stop(old, false);
    old.reject(stitchCancelled(false));
  } else cancelStitchPlan();
  stitchPlanner.userCancelled = false;
  const e = r.emb;
  if (!e.geoId) e.geoId = ++sp.seq;
  const manualAll = s.embLayers || {};
  const msg = {
    geoId: e.geoId,
    target: Number(s.widthMm) || 0,
    fabric: s.embFabric,
    manual: embLayerList(r, s).map((l) => manualAll[l.key] || null),
    patch: s.embPatch ? { hex: s.embPatchHex || '#000000' } : null,
    trimMm: s.embTrimMm,
  };
  const job = { r, key, id: ++sp.jobSeq };
  msg.id = job.id;
  job.promise = new Promise((resolve, reject) => { job.resolve = resolve; job.reject = reject; });
  job.promise.catch(() => {}); // abgebrochen und von niemandem erwartet: keine Fehlermeldung
  sp.job = job;
  if (!sp.worker) sp.worker = new Worker('stitch-worker.js');
  const w = sp.worker;
  const post = (withGeo) => {
    if (withGeo) {
      msg.geo = { layers: e.layers.map(({ d, kind, pad, hex, name, own, join }) => ({ d, kind, pad, hex, name, own, join })), mmPerPx: e.mmPerPx };
      sp.sent.add(e.geoId);
    }
    w.postMessage(msg);
    sp.busy = true;
    delete msg.geo;
  };
  w.onmessage = (ev) => {
    const d = ev.data;
    if (!d.progress) sp.busy = false;
    if (d.id !== job.id || sp.job !== job) { // Antwort auf einen abgelösten Auftrag
      if (!d.progress && sp.queued) { const q = sp.queued; sp.queued = null; q(); }
      return;
    }
    if (d.progress) { StitchProgress.update(job, d.progress); return; }
    if (!d.ok && d.needGeo) { post(true); return; }
    sp.job = null;
    StitchProgress.stop(job, d.ok);
    if (!d.ok) { job.reject(new Error(d.error)); return; }
    const pat = unpackStitches(d.result.pat);
    pat.widthMm = (pat.bounds[2] - pat.bounds[0]) / 10;
    pat.heightMm = (pat.bounds[3] - pat.bounds[1]) / 10;
    r.embCache = { key, pat, autos: d.result.autos, f: d.result.f };
    if (state.scaleTool && r === state.baseResult) syncScaleUi(); // gestickte Länge der Maßstab-Strecke
    if (state.checkTool && r === state.baseResult) syncCheckUi();
    job.resolve(pat);
  };
  w.onerror = (ev) => {
    ev.preventDefault();
    if (sp.worker === w) { sp.worker = null; sp.sent = new Set(); sp.busy = false; sp.queued = null; }
    w.terminate();
    if (sp.job !== job) return;
    sp.job = null;
    StitchProgress.stop(job, false);
    job.reject(new Error(ev.message || 'Fehler bei der Stichplanung'));
  };
  const first = () => post(!sp.sent.has(e.geoId));
  if (sp.busy) sp.queued = first; // Worker rechnet noch am abgelösten Auftrag
  else first();
  StitchProgress.start(job);
  return job.promise;
}

/**
 * Fortschrittsbalken oben für die Stichplanung: Anteil aus dem Worker (je Farbe nach geschätztem Aufwand),
 * Restzeit aus der gelernten Dauer je Aufwandseinheit, sobald genug Fortschritt da ist aus dem bisherigen
 * Tempo. Erst nach 0,7 s sichtbar (kurze Planungen ohne Balken); eine laufende Bildberechnung hat Vorrang.
 */
const StitchProgress = {
  job: null, t0: 0, frac: 0, name: '', units: 0, timer: null, shown: false,
  start(job) {
    this.stop(this.job, false);
    Object.assign(this, { job, t0: performance.now(), frac: 0, name: '', units: 0, shown: false });
    this.timer = setInterval(() => this.render(), 250);
  },
  update(job, p) {
    if (job !== this.job) return;
    this.frac = Math.max(this.frac, Number(p.frac) || 0);
    this.name = p.name || '';
    if (p.units) this.units = p.units;
    this.render();
  },
  stop(job, ok) {
    if (!job || job !== this.job) return;
    clearInterval(this.timer);
    this.timer = null;
    if (ok && this.units) Timing.learn('stitch', this.units, performance.now() - this.t0);
    if (this.shown && !Run.cur && !Run.downloading) hideProgress();
    this.job = null;
    this.shown = false;
  },
  render() {
    if (!this.job || Run.cur || Run.downloading) return;
    const el = performance.now() - this.t0;
    const est = this.units ? Timing.est('stitch', this.units, 40) : 0;
    if (!this.shown && (el < 700 || (est && est < 1000 && el < 1500))) return; // kurze Planung: kein Balken
    let rem;
    if (this.frac > 0.1) rem = el / this.frac - el;
    else if (est) rem = Math.max(est - el, est * 0.1);
    const name = this.name ? ` – ${this.name}` : '';
    const frac = rem != null ? Math.min(0.97, el / (el + rem)) : null;
    showProgress(`Stiche planen${name} · ${rem != null ? fmtDuration(rem) : '…'}`, frac);
    this.shown = true;
  },
};

/** Zuletzt geplante Stiche, wenn sie zu den Einstellungen passen (sonst null) – ohne neu zu planen. */
function plannedStitches(r, s = state.settings) {
  return r && r.embCache && r.embCache.key === embKey(s) ? r.embCache.pat : null;
}

/**
 * Stickparameter je Ebene: Automatik aus Stoff und Form (aus der letzten Planung), darüber die von Hand
 * gesetzten Werte (s.embLayers[key]). null, solange noch nichts geplant ist.
 * Ergebnis: [{ key, name, hex, kind, auto: {params, why}, manual, params }]
 */
function embLayerParams(r, s = state.settings) {
  const c = r && r.emb && r.embCache;
  if (!c) return null;
  const manualAll = s.embLayers || {};
  return embLayerList(r, s).map((l, i) => {
    const auto = c.autos[i] || { params: {}, why: [] }; // Ebene neu (z. B. Aufnäher-Rand), Planung läuft noch
    const manual = manualAll[l.key] || {};
    return { key: l.key, name: l.name, hex: l.hex, kind: l.kind, auto, manual, params: { ...auto.params, ...manual } };
  });
}

const EMB_MAX_MM = 400; // größere Motive passen in keinen Stickrahmen (und sprengen PES-Sprünge)

/** Stickdateien (PES/DST/EXP/JEF/VP3) des Ergebnisses (leer, wenn nicht gewählt oder nichts zu sticken). */
async function embroideryFiles(r, s) {
  if (!embFormats(s) || !r.emb) return [];
  const pat = await planStitches(r, s);
  if (!pat || !pat.stats.stitches || Math.max(pat.widthMm, pat.heightMm) > EMB_MAX_MM) return [];
  const files = [];
  if (s.fmtPes) files.push({ ext: 'pes', data: Embroidery.toPes(pat, baseName()) });
  if (s.fmtDst) files.push({ ext: 'dst', data: Embroidery.toDst(pat, baseName()) });
  if (s.fmtExp) files.push({ ext: 'exp', data: Embroidery.toExp(pat) });
  // Farben zu EXP (und DST mit gleichem Namen) für Melco DesignShop 12
  if (s.fmtExp) files.push({ ext: 'inf', data: Embroidery.toInf(pat) });
  if (s.fmtJef) files.push({ ext: 'jef', data: Embroidery.toJef(pat) });
  if (s.fmtVp3) files.push({ ext: 'vp3', data: Embroidery.toVp3(pat) });
  return files;
}

/**
 * Hinweis, warum keine Stickdatei entsteht (oder null). pat: die geplanten Stiche – ohne pat nur die
 * Gründe, die ohne Planung feststehen (falscher Modus, leeres Ergebnis).
 */
function embroideryProblem(r, s, pat = null) {
  if (!embFormats(s) || !r) return null;
  if (!r.emb) {
    return EMB_MODES.includes(r.mode) || r.merge
      ? 'Keine Stickdatei – das Ergebnis ist leer.'
      : 'Stickdateien (PES, DST, EXP, JEF, VP3) gibt es nur in den Modi Fläche, Linien, Zeichnung und Farben.';
  }
  if (!pat) return null;
  if (!pat.stats.stitches) return 'Keine Stickdatei – die Flächen sind zu klein für Stiche.';
  if (Math.max(pat.widthMm, pat.heightMm) > EMB_MAX_MM) return `Keine Stickdatei – das Motiv ist größer als ${EMB_MAX_MM} mm. Breite unter „Ausgabegröße“ verringern.`;
  return null;
}

/** Bis zu so vielen Stichen zeigt die Ergebnis-Vorschau die Stiche als SVG, darüber als PNG. */
const EMB_SVG_MAX_STITCHES = 60000;

/**
 * Stiche als Vorschaubild (Fadenfarben): SVG, das beim Zoomen scharf bleibt; sehr große Muster als PNG
 * mit bis zu 4096 px. Natürliche Größe etwa wie das Ergebnis.
 */
async function stitchPreviewBlob(r, s) {
  const pat = await planStitches(r, s);
  if (!pat || !pat.stats.stitches) return null;
  const [x0, y0, x1, y1] = pat.bounds;
  const scale = Math.min(0.1 / (r.emb.mmPerPx * r.embCache.f), 2400 / Math.max(1, x1 - x0), 2400 / Math.max(1, y1 - y0)); // px je 0,1 mm
  // Als SVG: bleibt beim Zoomen scharf (ein PNG fester Größe wurde hochskaliert und unscharf).
  // Die natürliche Größe entspricht etwa der des Ergebnisses (nur für die Lage in der Ansicht).
  if (pat.stats.stitches <= EMB_SVG_MAX_STITCHES) return new Blob([Embroidery.toSvg(pat, 12, scale)], { type: 'image/svg+xml' });
  // Sehr große Muster: ein SVG mit jedem Stich würde Anzeige und Zoom bremsen – PNG in hoher Auflösung
  const big = Math.min(4096 / Math.max(1, x1 - x0), 4096 / Math.max(1, y1 - y0));
  const sc = Math.max(scale, big);
  const margin = 12;
  const c = new OffscreenCanvas(Math.ceil((x1 - x0) * sc) + 2 * margin, Math.ceil((y1 - y0) * sc) + 2 * margin);
  Embroidery.draw(c.getContext('2d'), pat, sc, margin - x0 * sc, margin - y0 * sc);
  return c.convertToBlob({ type: 'image/png' });
}

const fmtInt = (v) => Math.round(v).toLocaleString('de-DE');
const fmtMm = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');

/** Kennzahlen der Stickdatei im Abschnitt „Stickdatei“ (nur wenn die Stiche schon geplant sind). */
function renderEmbInfo(r = state.result) {
  renderEmbManualInfo();
  const el = $('#emb-info');
  const s = state.settings;
  if (!r || !embFormats(s)) { el.textContent = ''; return; }
  const pat = plannedStitches(r, s);
  if (!pat) {
    el.textContent = r.emb
      ? (stitchPlanner.userCancelled ? 'Stichplanung abgebrochen – Vorschau oder Export plant neu.' : 'Stiche werden geplant …')
      : (embroideryProblem(r, s) || '');
    return;
  }
  const problem = embroideryProblem(r, s, pat);
  // Vereinigen: Rasterbild-Ebenen (Foto, abgeschwächte Ebene) lassen sich nicht sticken
  const skipped = r.embSkipped && r.embSkipped.length
    ? ` Ohne ${r.embSkipped.map((n) => `„${n}“`).join(', ')} – Rasterbilder lassen sich nicht sticken.`
    : '';
  el.textContent = problem || embSummary(pat) + skipped;
}

/** Kennzahlen einer Stickdatei als Text (Stiche, Farben, Schnitte, Größe, Rahmen). */
function embSummary(pat) {
  const st = pat.stats;
  const parts = [
    `${fmtInt(st.stitches)} Stiche`,
    `${st.colors} ${st.colors === 1 ? 'Farbe' : 'Farben'}`,
    `${fmtInt(st.trims)} ${st.trims === 1 ? 'Fadenschnitt' : 'Fadenschnitte'}`,
    `${fmtMm(pat.widthMm)} × ${fmtMm(pat.heightMm)} mm`,
  ].map((t) => t.replace(/ /g, '\u00a0')); // Zahl und Einheit nicht trennen
  // übliche Rahmen bis 130 × 180 mm (in beiden Lagen)
  const fits = (a, b) => (pat.widthMm <= a && pat.heightMm <= b) || (pat.widthMm <= b && pat.heightMm <= a);
  const hoop = fits(100, 100) ? 'passt in den Rahmen 100\u00a0×\u00a0100\u00a0mm'
    : fits(130, 180) ? 'passt in den Rahmen 130\u00a0×\u00a0180\u00a0mm'
      : 'größer als 130\u00a0×\u00a0180\u00a0mm – großer Stickrahmen nötig';
  return `${parts.join(' · ')} – ${hoop}`;
}

/** Hinweis neben „Je Farbe einstellen…“: wie viele Farben von Hand angepasst sind. */
function renderEmbManualInfo() {
  const n = Object.keys(state.settings.embLayers || {}).length;
  $('#emb-manual-info').textContent = n ? `${n} ${n === 1 ? 'Farbe' : 'Farben'} von Hand angepasst` : 'Automatik je Farbe';
  $('#btn-emb-dialog').disabled = !(state.result && state.result.emb);
}

let embTimer = null;

/** Stickeinstellungen geändert: Stiche neu planen, Vorschau und Herausziehen aktualisieren. */
function scheduleEmbRefresh() {
  // Dialog offen: nur dort neu zeichnen, Vorschau und Herausziehen beim Schließen
  if ($('#emb-dialog').open) {
    embDlg.dirty = true;
    scheduleEmbDialog();
    return;
  }
  clearTimeout(embTimer);
  embTimer = setTimeout(() => {
    const r = state.result;
    if (!r) return;
    showPreview(r);
    scheduleDragPrepare(0);
  }, 200);
}

/* ---- Dialog: Stickparameter je Farbe ---- */

const embDlg = { sel: 0, view: null, timer: null, sig: '', dpr: 1 };
const EMB_TYPES_FILL = [['fill', 'Füllstich'], ['mirror', 'Füllstich gespiegelt (z. B. Wappen)'], ['contour', 'Konturfüllung (Reihen folgen dem Rand)'], ['run', 'Kontur – Steppstich'], ['triple', 'Kontur – Dreifachstich'], ['off', 'Nicht sticken']];
const EMB_TYPES_RUN = [['run', 'Steppstich'], ['triple', 'Dreifachstich'], ['satin', 'Satinstich (quer zur Linie)'], ['off', 'Nicht sticken']];
const EMB_TYPES_LINE = [['run', 'Steppstich'], ['triple', 'Dreifachstich'], ['off', 'Nicht sticken']];
const EMB_TYPES_PATCH = [['satin', 'Satinstich'], ['run', 'Steppstich'], ['triple', 'Dreifachstich'], ['off', 'Nicht sticken']];
// Sticharten je Ebenenart (für „Auf alle Farben übertragen“)
const EMB_TYPES_OK = { fill: EMB_TYPES_FILL, run: EMB_TYPES_RUN, line: EMB_TYPES_LINE, patch: EMB_TYPES_PATCH };
const EMB_SATIN_UNDER = [['auto', 'Automatisch (nach Breite)'], ['none', 'Keine'], ['center', 'Mittellauf'], ['edge', 'Kantenlauf'], ['zigzag', 'Zickzack'], ['edgezig', 'Kantenlauf + Zickzack']];
const EMB_SATIN_UNDER_TITLE = 'Unterlage unter dem Satinstich: Mittellauf für schmale Bahnen, Kantenlauf hält die Ränder sauber, Zickzack gibt breiten Bahnen Höhe. Automatisch: unter 1 mm keine, bis 3 mm Mittellauf, bis 4,5 mm Kantenlauf, darüber Kantenlauf + Zickzack.';
const EMB_ORDERS = [['in', 'Von außen nach innen'], ['out', 'Aus der Mitte nach außen']];
const EMB_UNDERLAYS = [['none', 'Aus'], ['light', 'Leicht'], ['normal', 'Normal'], ['strong', 'Kräftig (mit Kantenlauf)']];
const EMB_TYPE_NAMES = { fill: 'Füllstich', mirror: 'Füllstich gespiegelt', contour: 'Konturfüllung', run: 'Kontur (Steppstich)', triple: 'Kontur (Dreifachstich)', satin: 'Satinstich', off: 'nicht sticken' };
// Regler im Dialog: [Parameter, Beschriftung, min, max, Schritt, Format, Hinweis]
const EMB_SLIDERS = {
  fill: [
    ['angle', 'Stichwinkel', 0, 175, 5, (v) => `${Math.round(v)}°`, 'Richtung der Stichreihen (0° = waagrecht); gespiegelt: Winkel der linken Hälfte, rechts spiegelbildlich'],
    ['spacing', 'Reihenabstand', 0.15, 0.6, 0.01, (v) => `${fmtMm2(v)} · ${(1 / Number(v)).toFixed(1).replace('.', ',')}/mm`, 'Tatsächlicher Abstand benachbarter Stichreihen – kleiner = dichter. Üblich 0,20–0,25 mm (PE-Design: 4,5 Linien/mm = 0,22 mm; Ink/Stitch 0,25 mm). Wilcom misst zwischen zwei Hinreihen: dessen 0,40 mm entsprechen hier 0,20 mm.'],
    ['len', 'Stichlänge', 2, 7, 0.5, (v) => fmtMm1(v), 'Längster Stich im Füllstich, üblich 3–4 mm'],
    ['pull', 'Zugausgleich', 0, 0.6, 0.05, (v) => (Number(v) ? fmtMm2(v) : 'aus'), 'Reihen werden an beiden Enden so weit verlängert – gleicht das Zusammenziehen des Stoffs aus'],
    ['thin', 'Schmale Stellen als Kontur', 0, 2, 0.1, (v) => (Number(v) ? `unter ${fmtMm1(v)}` : 'aus'), 'Teilflächen schmaler als dieser Wert werden als Kontur im Steppstich gestickt (Füllstich deckt dort nicht)'],
    ['border', 'Satinkante', 0, 8, 0.5, (v) => (Number(v) ? fmtMm1(v) : 'aus'), 'Satinstich entlang des Rands, die Stiche stehen überall quer zur Kontur und drehen in Kurven mit. Deckt die Reihenenden ab und gibt eine saubere Kante. Die Fläche darunter wird um die Kantenbreite kleiner; an schmalen Stellen reicht die Kante bis zur Mitte.'],
  ],
  satin: [
    ['satinW', 'Breite', 0.5, 8, 0.5, (v) => fmtMm1(v), 'Breite des Satinstichs – die Stiche stehen überall quer zur Linie; über 7 mm werden sie versetzt geteilt'],
    ['pull', 'Zugausgleich', 0, 0.6, 0.05, (v) => (Number(v) ? fmtMm2(v) : 'aus'), 'Die Stiche werden an beiden Seiten zusammen so viel breiter – gleicht das Zusammenziehen des Stoffs aus'],
  ],
  // Satin allgemein (Satinsäule, Satinkante, Satinstich, Aufnäher-Rand)
  satinExtra: [
    ['satinPitch', 'Satindichte', 0.25, 1, 0.05, (v) => `${fmtMm2(v)} Spitze–Spitze`, 'Abstand der Satinstiche auf einer Seite – kleiner = dichter und glänzender, größer = lockerer für dünne Stoffe. Üblich 0,35–0,45 mm.'],
  ],
  satinMax: ['satinMax', 'Schmale Teile als Satinsäule bis', 0, 8, 0.5, (v) => (Number(v) ? fmtMm1(v) : 'aus'), 'Schmale, längliche Teilflächen (Schrift, Linien, Ränder) bis zu dieser Breite werden als Satinsäule gestickt: Stiche quer von Rand zu Rand, entlang der Mittellinie. Breitere bekommen den Füllstich. Üblich bis 5–7 mm.'],
  bridge: ['bridge', 'Lücken schließen bis', 0, 10, 0.5, (v) => (Number(v) ? fmtMm1(2 * v) : 'aus'), 'Lücken und Einbuchtungen bis zu dieser Weite werden überbrückt – der Rand läuft dann als eine ruhige Linie um alle Teile (z. B. Wappen und Schriftzug darunter)'],
  gap: ['gap', 'Abstand zum Motiv', 0, 5, 0.5, (v) => (Number(v) ? fmtMm1(v) : 'direkt am Motiv'), 'Wie weit die Randlinie außen um das Motiv läuft; der Satin liegt außen daran und reicht 0,3 mm nach innen'],
  run: [['len', 'Stichlänge', 1, 4, 0.5, (v) => fmtMm1(v), 'Länge der Steppstiche – kürzer folgt Rundungen genauer']],
  line: [
    ['len', 'Längster Stich', 1, 4, 0.5, (v) => fmtMm1(v), 'Gerade Stücke werden in Stiche höchstens dieser Länge geteilt'],
    ['min', 'Kürzester Stich', 0.3, 1.5, 0.1, (v) => fmtMm1(v), 'Kürzere Stücke werden zusammengefasst – sehr kurze Stiche fasst die Maschine schlecht (Fadenriss, Knoten)'],
    ['tol', 'Genauigkeit', 0.03, 0.3, 0.01, (v) => `± ${fmtMm2(v)}`, 'Wie genau die Stiche der Linie folgen – kleiner = mehr Stiche, rundere Kurven'],
    ['join', 'Lücken übersticken bis', 0, 5, 0.5, (v) => (Number(v) ? fmtMm1(v) : 'aus'), 'Liegt die nächste Linie so nah, sticht die Maschine hinüber, statt abzusetzen – weniger Sprünge, Knoten und Fadenschnitte. Größer = auch an hellen Stellen sichtbare Verbindungsstiche.'],
  ],
};
const fmtMm1 = (v) => `${Number(v).toFixed(1).replace('.', ',')} mm`;
const fmtMm2 = (v) => `${Number(v).toFixed(2).replace('.', ',')} mm`;
const escHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Handy: unter der Stichvorschau Farbliste („layers“) oder Einstellungen der gewählten Farbe („edit“) zeigen. */
function setEmbTab(tab) {
  $('#emb-dialog .emb-body').dataset.etab = tab;
  for (const b of $$('#emb-tabs button')) b.classList.toggle('active', b.dataset.etab === tab);
}

function openEmbDialog() {
  const r = state.result;
  if (!r || !r.emb) return toast(embroideryProblem(r, state.settings) || 'Kein Ergebnis zum Sticken.', true);
  embDlg.sel = Math.max(0, Math.min(embDlg.sel, embLayerList(r).length - 1));
  embDlg.view = null; // beim ersten Zeichnen einpassen
  embDlg.sig = '';
  setEmbTab('layers');
  $('#emb-dialog').showModal();
  renderEmbDialog();
}

/** Von Hand gesetzte Werte einer Ebene ändern (undefined = zurück zur Automatik). */
function setEmbManual(key, patch) {
  const all = { ...(state.settings.embLayers || {}) };
  const cur = { ...(all[key] || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete cur[k];
    else cur[k] = v;
  }
  if (Object.keys(cur).length) all[key] = cur;
  else delete all[key];
  setSetting('embLayers', all);
}

function embLayerSummary(lp, pat, i) {
  const p = lp.params;
  let t = lp.kind === 'line' && p.type !== 'off' ? (p.type === 'triple' ? 'Dreifachstich' : 'Steppstich') : EMB_TYPE_NAMES[p.type] || p.type;
  if (p.type === 'fill') t += ` ${Math.round(p.angle)}° · ${fmtMm2(p.spacing)}`;
  if (p.type === 'mirror') t += ` ${Math.round(p.angle)}°/${Math.round(180 - p.angle)}° · ${fmtMm2(p.spacing)}`;
  if (p.type === 'contour') t += `${p.order === 'out' ? ' aus der Mitte' : ''} · ${fmtMm2(p.spacing)}`;
  if ((p.type === 'fill' || p.type === 'mirror' || p.type === 'contour') && Number(p.border)) t += ` · Satinkante ${fmtMm1(p.border)}`;
  if (p.type === 'satin') t += ` ${fmtMm1(p.satinW)}`;
  if (pat && p.type !== 'off' && pat.layers && pat.layers[i]) t += ` · ${fmtInt(pat.layers[i].stitches)} Stiche`;
  return t;
}

/** Liste, Einstellungen der gewählten Farbe, Stichvorschau. */
function renderEmbDialog() {
  const r = state.result;
  if (!r || !r.emb) { $('#emb-dialog').close(); return; }
  const lp = embLayerParams(r);
  if (lp) { // sonst erst nach der Planung (scheduleEmbDialog)
    embDlg.sel = Math.min(embDlg.sel, lp.length - 1);
    renderEmbLayerList(lp, plannedStitches(r));
    renderEmbEdit(lp);
  } else {
    $('#emb-layers').replaceChildren();
    $('#emb-edit').replaceChildren();
    embDlg.sig = '';
  }
  scheduleEmbDialog(0);
}

function renderEmbLayerList(lp, pat) {
  const list = $('#emb-layers');
  list.replaceChildren(...lp.map((l, i) => {
    const row = document.createElement('div');
    row.className = 'emb-layer';
    row.classList.toggle('sel', i === embDlg.sel);
    row.classList.toggle('off', l.params.type === 'off');
    row.dataset.i = i;
    const manual = Object.keys(l.manual).length;
    row.innerHTML = `<input type="checkbox" title="Diese Farbe sticken" ${l.params.type !== 'off' ? 'checked' : ''} />`
      + `<span class="emb-swatch" style="background:${escHtml(l.hex)}"></span>`
      + `<span class="emb-layer-name">${i + 1} ${escHtml(l.name)}${manual ? '<span class="emb-badge">● von Hand</span>' : ''}</span>`
      + `<span class="emb-layer-sum">${escHtml(embLayerSummary(l, pat, i))}</span>`;
    row.title = 'Farbe auswählen – rechts einstellen';
    return row;
  }));
}

/** Einstellungen der gewählten Farbe; gleiche Ebene und Stichart: Werte nur aktualisieren (Regler nicht neu bauen). */
function renderEmbEdit(lp) {
  const box = $('#emb-edit');
  const l = lp[embDlg.sel];
  if (!l) { box.replaceChildren(); return; }
  const p = l.params;
  const group = p.type === 'fill' || p.type === 'mirror' || p.type === 'contour' ? 'fill' : p.type === 'off' ? 'off' : p.type === 'satin' ? 'satin' : 'run';
  const sig = `${embDlg.sel}|${l.key}|${p.type}|${l.kind}`;
  const defs = (group === 'fill' ? [...EMB_SLIDERS.fill, EMB_SLIDERS.satinMax, ...EMB_SLIDERS.satinExtra]
    : group === 'satin' ? [...(l.kind === 'patch' ? [EMB_SLIDERS.gap, EMB_SLIDERS.bridge] : []), ...EMB_SLIDERS.satin, ...EMB_SLIDERS.satinExtra]
      : l.kind === 'line' ? EMB_SLIDERS.line : EMB_SLIDERS.run);
  const underSel = `<label class="field" title="${escHtml(EMB_SATIN_UNDER_TITLE)}"><span>Satin-Unterlage <i data-m="satinUnder"></i></span><select data-p="satinUnder">${EMB_SATIN_UNDER.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  const why = `<b>Automatik:</b><ul>${l.auto.why.map((w) => `<li>${escHtml(w)}</li>`).join('')}</ul>`;
  if (sig !== embDlg.sig) {
    embDlg.sig = sig;
    const types = EMB_TYPES_OK[l.kind] || EMB_TYPES_RUN;
    let html = `<div class="emb-edit-head"><span class="emb-swatch" style="background:${escHtml(l.hex)}"></span><b>${embDlg.sel + 1} ${escHtml(l.name)}</b></div>`
      + `<div class="emb-why">${why}</div>`
      + `<label class="field"><span>Stichart <i data-m="type"></i></span><select data-p="type">${types.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
    if (group === 'fill') {
      // Konturfüllung: Reihen folgen dem Rand, einen Stichwinkel gibt es dort nicht
      if (p.type === 'contour') html += `<label class="field" title="Aus der Mitte: die Füllung beginnt innen und endet mit der Reihe am Rand – der Stoff wird zum Rand hin glatt gezogen."><span>Richtung <i data-m="order"></i></span><select data-p="order">${EMB_ORDERS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
      html += defs.slice(p.type === 'contour' ? 1 : 0, 4).map(embSliderHtml).join('');
      html += `<label class="field" title="Lockere Stichlage unter dem Deckstich: hält den Stoff, gibt dem Deckstich Halt. Schmale Teilflächen bekommen automatisch weniger."><span>Unterlage <i data-m="underlay"></i></span><select data-p="underlay">${EMB_UNDERLAYS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
      html += defs.slice(4).map(embSliderHtml).join('') + underSel;
    } else if (group === 'satin') {
      html += defs.map(embSliderHtml).join('') + underSel;
    } else if (group !== 'off') {
      html += defs.map(embSliderHtml).join('');
    }
    html += `<div class="emb-edit-actions">
        <button class="btn btn-small" id="emb-auto-one" title="Alle Handeinstellungen dieser Farbe verwerfen">Automatik für diese Farbe</button>
        <button class="btn btn-small" id="emb-copy-all" title="Die von Hand gesetzten Werte dieser Farbe auf alle anderen Farben übertragen">Auf alle Farben übertragen</button>
      </div>
      <p class="hint">Doppelklick auf einen Regler = zurück zur Automatik.</p>`;
    box.innerHTML = html;
  } else {
    box.querySelector('.emb-why').innerHTML = why;
  }
  // Werte und Kennzeichnung „von Hand“
  for (const el of box.querySelectorAll('[data-p]')) {
    const k = el.dataset.p;
    const v = p[k];
    if (document.activeElement !== el && v !== undefined) el.value = v;
    const out = box.querySelector(`output[data-o="${k}"]`);
    if (out) {
      const def = defs.find((d) => d[0] === k);
      out.textContent = def ? def[5](el.value) : el.value;
      out.classList.toggle('manual', k in l.manual);
    }
    const mark = box.querySelector(`i[data-m="${k}"]`);
    if (mark) mark.className = k in l.manual ? 'manual' : '';
  }
  $('#emb-auto-one').disabled = !Object.keys(l.manual).length;
  $('#emb-copy-all').disabled = !Object.keys(l.manual).length || lp.length < 2;
}

function embSliderHtml([k, label, min, max, step, , title]) {
  return `<label class="slider" title="${escHtml(title)}"><span>${label} <output data-o="${k}"></output></span>`
    + `<input type="range" data-p="${k}" min="${min}" max="${max}" step="${step}" /></label>`;
}

/** Stiche neu planen und zeichnen (nach kurzer Pause, damit Regler flüssig bleiben). */
function scheduleEmbDialog(delay = 120) {
  clearTimeout(embDlg.timer);
  $('#emb-busy').hidden = false;
  embDlg.timer = setTimeout(async () => {
    const r = state.result;
    if (!$('#emb-dialog').open || !r || !r.emb) return;
    let pat;
    try {
      pat = await planStitches(r);
    } catch (err) {
      if (err.cancelled) return; // neuere Planung läuft, die zeichnet
      $('#emb-busy').hidden = true;
      $('#emb-stats').textContent = `Stichplanung fehlgeschlagen: ${cleanError(err)}`;
      return;
    }
    if (!$('#emb-dialog').open || r !== state.result || pat !== plannedStitches(r)) return; // inzwischen geändert
    $('#emb-busy').hidden = true;
    embDlg.pat = pat;
    const lp = embLayerParams(r);
    embDlg.sel = Math.min(embDlg.sel, lp.length - 1);
    renderEmbLayerList(lp, pat);
    renderEmbEdit(lp);
    drawEmbCanvas();
    if (embDlg.refocus) {
      embDlg.refocus = false;
      if ($('#emb-zoom').checked) animateEmbView(embFitView(true));
    }
    const sel = lp[embDlg.sel];
    const selText = sel && pat.layers && pat.layers[embDlg.sel]
      ? ` · gewählt: ${embDlg.sel + 1} ${sel.name} – ${fmtInt(pat.layers[embDlg.sel].stitches)} Stiche` : '';
    $('#emb-stats').textContent = pat.stats.stitches ? embSummary(pat) + selText : 'Keine Stiche – alle Farben ausgeschaltet oder zu klein.';
    renderEmbManualInfo();
  }, delay);
}

/** Umriss der Stiche einer Farbe (0,1 mm), je Stichmuster zwischengespeichert; null = keine Stiche. */
const embLayerBoundsCache = new WeakMap();
function embLayerBounds(pat, layer) {
  let all = embLayerBoundsCache.get(pat);
  if (!all) {
    all = new Map();
    for (const p of pat.ops) {
      if (p.c !== Embroidery.CMD.STITCH) continue;
      const l = p.l || 0;
      const b = all.get(l);
      if (!b) all.set(l, [p.x, p.y, p.x, p.y]);
      else {
        if (p.x < b[0]) b[0] = p.x;
        if (p.y < b[1]) b[1] = p.y;
        if (p.x > b[2]) b[2] = p.x;
        if (p.y > b[3]) b[3] = p.y;
      }
    }
    embLayerBoundsCache.set(pat, all);
  }
  return all.get(layer) || null;
}

/**
 * Ansicht, die das ganze Motiv zeigt – oder mit focus und „Auf gewählte Farbe zoomen“ die Stiche der
 * gewählten Farbe (mindestens 15 mm Ausschnitt, damit kleine Farben nicht riesig werden).
 */
function embFitView(focus = false) {
  const pat = embDlg.pat;
  const view = $('#emb-view');
  const W = view.clientWidth, H = view.clientHeight;
  if (!pat || !W || !H) return null;
  const fit = ([x0, y0, x1, y1], margin) => Math.min(W / Math.max(1, x1 - x0), H / Math.max(1, y1 - y0)) * margin;
  let box = pat.bounds;
  let scale = fit(box, 0.92);
  const lb = focus && $('#emb-zoom').checked ? embLayerBounds(pat, embDlg.sel) : null;
  if (lb) {
    const MIN = 150; // 15 mm
    const cx = (lb[0] + lb[2]) / 2, cy = (lb[1] + lb[3]) / 2;
    const w = Math.max(MIN, lb[2] - lb[0]), h = Math.max(MIN, lb[3] - lb[1]);
    box = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
    // Rand für die Werkzeugleiste oben; nie kleiner als das ganze Motiv
    scale = Math.max(scale, fit(box, 0.78));
  }
  return { scale, ox: W / 2 - ((box[0] + box[2]) / 2) * scale, oy: H / 2 - ((box[1] + box[3]) / 2) * scale };
}

function fitEmbView(focus = false) {
  const v = embFitView(focus);
  if (v) embDlg.view = v;
}

/** Sanft zur neuen Ansicht zoomen (0,35 s); bei „Bewegung reduzieren“ sofort. */
let embAnim = 0;
function animateEmbView(target) {
  if (!target) return;
  const from = embDlg.view;
  const run = ++embAnim;
  if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    embDlg.view = target;
    drawEmbCanvas();
    return;
  }
  // im logarithmischen Maßstab überblenden, Bildpunkt unter der Mitte gleitet mit
  const view = $('#emb-view');
  const W = view.clientWidth, H = view.clientHeight;
  const c0 = { x: (W / 2 - from.ox) / from.scale, y: (H / 2 - from.oy) / from.scale };
  const c1 = { x: (W / 2 - target.ox) / target.scale, y: (H / 2 - target.oy) / target.scale };
  const t0 = performance.now();
  const ease = (k) => 1 - (1 - k) ** 3;
  const frame = (now) => {
    if (run !== embAnim || !$('#emb-dialog').open) return;
    const k = Math.min(1, (now - t0) / 350);
    const e = ease(k);
    const scale = Math.exp(Math.log(from.scale) + (Math.log(target.scale) - Math.log(from.scale)) * e);
    const cx = c0.x + (c1.x - c0.x) * e, cy = c0.y + (c1.y - c0.y) * e;
    embDlg.view = { scale, ox: W / 2 - cx * scale, oy: H / 2 - cy * scale };
    // während der Animation nur das Zwischenbild bewegen, am Ende scharf
    if (k < 1) {
      if (!blitEmbRaster()) drawEmbCanvas();
      requestAnimationFrame(frame);
    } else drawEmbCanvas();
  };
  requestAnimationFrame(frame);
}

/**
 * Zeichnen der Stichvorschau in zwei Stufen: drawEmbCanvas() zeichnet alle Stiche scharf in ein
 * Zwischenbild (mit Rand für das Verschieben) und kopiert es aufs Canvas. Beim Zoomen, Verschieben
 * und in Zoom-Animationen (requestEmbDraw) wird nur dieses Zwischenbild skaliert und verschoben –
 * das kostet unabhängig von der Stichzahl fast nichts. Ruht die Ansicht 150 ms, folgt das scharfe Bild.
 */
const EMB_RASTER_MARGIN = 0.25; // Rand je Seite (Anteil der Ansicht), damit beim Verschieben nichts fehlt
const embRaster = { canvas: null, view: null, pat: null, W: 0, H: 0, dpr: 1 };
let embDrawQueued = false, embSharpTimer = 0;

/** Ansicht geändert: im nächsten Bild das Zwischenbild versetzt zeigen, nach einer Pause scharf zeichnen. */
function requestEmbDraw() {
  clearTimeout(embSharpTimer);
  embSharpTimer = setTimeout(drawEmbCanvas, 150);
  if (embDrawQueued) return;
  embDrawQueued = true;
  requestAnimationFrame(() => {
    embDrawQueued = false;
    if (!blitEmbRaster()) drawEmbCanvas();
  });
}

/** Sichtbares Canvas auf die Größe der Ansicht bringen; null, wenn die Ansicht keine Größe hat. */
function embCanvasCtx() {
  const view = $('#emb-view');
  const canvas = $('#emb-canvas');
  const dpr = window.devicePixelRatio || 1;
  const W = view.clientWidth, H = view.clientHeight;
  if (!W || !H) return null;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return { ctx, W, H, dpr };
}

/** Zwischenbild in der aktuellen Ansicht zeigen (skaliert/verschoben); false = keins passend vorhanden. */
function blitEmbRaster() {
  const er = embRaster;
  const pat = embDlg.pat, v = embDlg.view;
  if (!er.canvas || !v || er.pat !== pat) return false;
  const c = embCanvasCtx();
  if (!c) return true;
  if (c.W !== er.W || c.H !== er.H || c.dpr !== er.dpr) return false;
  const k = v.scale / er.view.scale;
  const mx = er.W * EMB_RASTER_MARGIN, my = er.H * EMB_RASTER_MARGIN;
  c.ctx.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
  c.ctx.imageSmoothingEnabled = true;
  c.ctx.drawImage(er.canvas, v.ox - k * (er.view.ox + mx), v.oy - k * (er.view.oy + my),
    (er.W + 2 * mx) * k, (er.H + 2 * my) * k);
  return true;
}

/** Alle Stiche scharf in der aktuellen Ansicht zeichnen (auch nach neuer Planung, Farbwahl, „Blass“). */
function drawEmbCanvas() {
  clearTimeout(embSharpTimer);
  const c = embCanvasCtx();
  if (!c) return;
  const pat = embDlg.pat;
  if (!pat || !pat.stats.stitches) { embRaster.pat = null; return; }
  if (!embDlg.view) fitEmbView(true);
  const v = embDlg.view;
  const er = embRaster;
  const mx = c.W * EMB_RASTER_MARGIN, my = c.H * EMB_RASTER_MARGIN;
  const rw = Math.round((c.W + 2 * mx) * c.dpr), rh = Math.round((c.H + 2 * my) * c.dpr);
  if (!er.canvas) er.canvas = document.createElement('canvas');
  if (er.canvas.width !== rw || er.canvas.height !== rh) {
    er.canvas.width = rw;
    er.canvas.height = rh;
  }
  const rc = er.canvas.getContext('2d');
  rc.setTransform(1, 0, 0, 1, 0, 0);
  rc.clearRect(0, 0, rw, rh);
  rc.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
  Embroidery.draw(rc, pat, v.scale, v.ox + mx, v.oy + my, $('#emb-dim').checked ? embDlg.sel : -1);
  Object.assign(er, { view: { ...v }, pat, W: c.W, H: c.H, dpr: c.dpr });
  blitEmbRaster();
}

function bindEmbDialog() {
  $('#btn-emb-dialog').addEventListener('click', openEmbDialog);
  $('#emb-dialog').addEventListener('close', () => {
    // „close“ kommt verzögert – wurde der Dialog inzwischen wieder geöffnet, nicht dessen Planung abbrechen
    if ($('#emb-dialog').open) return;
    clearTimeout(embDlg.timer);
    if (embDlg.dirty) {
      embDlg.dirty = false;
      scheduleEmbRefresh();
    }
  });
  $('#emb-layers').addEventListener('click', (e) => {
    const row = e.target.closest('.emb-layer');
    if (!row) return;
    const i = Number(row.dataset.i);
    const r = state.result;
    if (e.target.matches('input[type=checkbox]')) {
      const l = embLayerParams(r)[i];
      const on = e.target.checked;
      // einschalten: zurück zur automatischen Stichart (bzw. Füllstich, falls die Automatik „aus“ hätte)
      setEmbManual(l.key, { type: on ? (l.auto.params.type !== 'off' ? undefined : 'fill') : 'off' });
    }
    if (embDlg.sel !== i) embDlg.refocus = true;
    embDlg.sel = i;
    renderEmbDialog();
    // Handy: Tipp auf eine Farbe (nicht aufs Häkchen) zeigt gleich ihre Einstellungen
    if (MOBILE.matches && !e.target.matches('input[type=checkbox]')) setEmbTab('edit');
  });
  for (const b of $$('#emb-tabs button')) b.addEventListener('click', () => setEmbTab(b.dataset.etab));
  const edit = $('#emb-edit');
  const onInput = (e) => {
    const el = e.target.closest('[data-p]');
    if (!el) return;
    const l = embLayerParams(state.result)[embDlg.sel];
    const k = el.dataset.p;
    const v = el.tagName === 'SELECT' ? el.value : Number(el.value);
    setEmbManual(l.key, { [k]: v });
    if (el.tagName === 'SELECT') renderEmbDialog();
    else renderEmbEdit(embLayerParams(state.result)); // Anzeige sofort, Stiche nach kurzer Pause
  };
  edit.addEventListener('input', onInput);
  edit.addEventListener('dblclick', (e) => {
    const el = e.target.closest('.slider, .field');
    const inp = el && el.querySelector('[data-p]');
    if (!inp) return;
    const l = embLayerParams(state.result)[embDlg.sel];
    setEmbManual(l.key, { [inp.dataset.p]: undefined });
    renderEmbDialog();
  });
  edit.addEventListener('click', (e) => {
    const lp = embLayerParams(state.result);
    const l = lp[embDlg.sel];
    if (e.target.id === 'emb-auto-one') {
      const all = { ...(state.settings.embLayers || {}) };
      delete all[l.key];
      setSetting('embLayers', all);
      renderEmbDialog();
    } else if (e.target.id === 'emb-copy-all') {
      const all = { ...(state.settings.embLayers || {}) };
      for (const o of lp) {
        if (o.key === l.key || o.kind === 'patch' || l.kind === 'patch') continue;
        // nur passende Werte übertragen (Umrisslinie kennt keinen Füllstich)
        const patch = { ...l.manual };
        if (o.kind === 'run') for (const k of Object.keys(patch)) if (!['len', 'type', 'satinW'].includes(k)) delete patch[k];
        if (patch.type && !(EMB_TYPES_OK[o.kind] || []).some(([v]) => v === patch.type)) delete patch.type;
        if (Object.keys(patch).length) all[o.key] = { ...(all[o.key] || {}), ...patch };
      }
      setSetting('embLayers', all);
      renderEmbDialog();
      toast('Einstellungen auf alle Farben übertragen.');
    }
  });
  $('#emb-reset-all').addEventListener('click', () => {
    setSetting('embLayers', {});
    renderEmbDialog();
  });
  $('#emb-dim').addEventListener('change', drawEmbCanvas);
  $('#emb-zoom').checked = !!ui.embZoom;
  $('#emb-zoom').addEventListener('change', (e) => {
    ui.embZoom = e.target.checked;
    saveUi();
    animateEmbView(embFitView(e.target.checked));
  });
  $('#emb-fit').addEventListener('click', () => animateEmbView(embFitView(false))); // immer das ganze Motiv
  // Zoom und Verschieben
  const view = $('#emb-view');
  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    embAnim++; // laufende Zoom-Animation abbrechen
    if (!embDlg.view) return;
    const rect = view.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const f = Math.exp(-e.deltaY * 0.0015);
    const v = embDlg.view;
    const scale = Math.min(60, Math.max(0.02, v.scale * f));
    const k = scale / v.scale;
    embDlg.view = { scale, ox: mx - (mx - v.ox) * k, oy: my - (my - v.oy) * k };
    requestEmbDraw();
  }, { passive: false });
  let drag = null;
  // zwei Finger: zoomen; der Stichpunkt unter der Fingermitte bleibt dort (absolut gerechnet)
  const fingers = new Map(); // pointerId → { x, y }
  let pinch = null;
  const mid = () => {
    const [a, b] = [...fingers.values()];
    const rect = view.getBoundingClientRect();
    return { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  view.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.emb-view-tools') || !embDlg.view) return;
    embAnim++;
    try { view.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg – Ziehen geht trotzdem */ }
    if (e.pointerType === 'touch') {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {
        drag = null;
        const m = mid(), v = embDlg.view;
        pinch = { d: m.d, scale: v.scale, px: (m.x - v.ox) / v.scale, py: (m.y - v.oy) / v.scale };
        return;
      }
      if (fingers.size > 2) return;
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: embDlg.view.ox, oy: embDlg.view.oy };
    view.classList.add('dragging');
  });
  view.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size === 2) {
      const m = mid();
      if (!pinch.d) return;
      const scale = Math.min(60, Math.max(0.02, pinch.scale * (m.d / pinch.d)));
      embDlg.view = { scale, ox: m.x - pinch.px * scale, oy: m.y - pinch.py * scale };
      requestEmbDraw();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    embDlg.view = { ...embDlg.view, ox: drag.ox + e.clientX - drag.x, oy: drag.oy + e.clientY - drag.y };
    requestEmbDraw();
  });
  const end = (e) => {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    if (drag && drag.id !== e.pointerId) return;
    drag = null;
    view.classList.remove('dragging');
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
  view.addEventListener('dblclick', (e) => {
    if (e.target.closest('.emb-view-tools')) return;
    animateEmbView(embFitView(false));
  });
  new ResizeObserver(() => { if ($('#emb-dialog').open) requestEmbDraw(); }).observe(view);
}

function showResult(blob, pixelated) {
  if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
  state.resultUrl = URL.createObjectURL(blob);
  const img = $('#img-result');
  img.classList.toggle('pixelated', pixelated);
  state.resultRaster = blob.type !== 'image/svg+xml'; // Lupe bei „Maß prüfen“: Rasterbild direkt lesen
  state.resultBlob = blob; // SVG für die Vektor-Lupe (fetch auf die Blob-Adresse verbietet die CSP)
  if (state.checkTool) hideLoupe(); // Lupe zeigte noch das alte Ergebnis
  img.src = state.resultUrl;
}

/* ------------------------------------------------------------------ */
/* KI-Schritte                                                        */
/* ------------------------------------------------------------------ */

/** Bild nach optionaler KI-Vergrößerung. */
async function workingBitmap(s, mask = null) {
  const bitmap = await restoredBitmap(s, mask);
  if (!s.upscale) return bitmap;
  if (!upscaleApplies(bitmap)) {
    if (!cacheOf(s).has('upscale-skip')) {
      cacheOf(s).set('upscale-skip', Promise.resolve());
      toast('Das Bild ist bereits groß genug – KI-Vergrößerung wird übersprungen.');
    }
    return bitmap;
  }
  const key = `upscale:${restoreKey(s)}`;
  if (!cacheOf(s).has(key)) await ensureModelReady('esrgan');
  return Run.track('upscale', cached(key, () =>
    AI.upscale(bitmap, (done, total) => Run.progress('upscale', done / total)), s));
}

/** Altes Foto restaurieren: Rauschen, Kratzer/Staub, Gesichter (zwischengespeichert). */
async function restoredBitmap(s, mask = null) {
  const sig = restoreSig(s);
  if (!sig) return state.source.bitmap;
  const key = `restore:${restoreKey(s)}`;
  // nur das Motiv restaurieren (Gesichter und Kratzer im Hintergrund bleiben unberührt)
  const subject = restoreAfterCut(s) ? mask : null;
  if (!cacheOf(s).has(key)) {
    // Modelle vorher laden, damit der Download nicht in die Zeitmessung fällt
    if (s.restoreDenoise) await ensureModelReady('scunet');
    if (s.restoreScratches) await ensureModelReady('lama');
    if (s.restoreFaces || s.restoreScratches) await ensureModelReady('yunet');
    if (s.restoreScratches && s.scratchProtect === 'parse') await ensureModelReady('faceparse');
    if (s.restoreFaces) await ensureModelReady(s.faceRestoreModel === 'codeformer' ? 'codeformer' : 'restoreformer');
  }
  const restored = await cached(key, async () => {
    const canvas = Restore.workingCopy(state.source.bitmap);
    const info = [];
    if (s.restoreDenoise) {
      await Run.track('restore-denoise', Restore.denoise(canvas, (d, t) => Run.progress('restore-denoise', d / t)));
      info.push('Rauschen entfernt');
    }
    let faces = s.restoreFaces || s.restoreScratches ? await Restore.landmarks(canvas) : [];
    const inside = subject ? maskAlpha(subject, canvas.width, canvas.height) : null;
    if (inside) faces = faces.filter((f) => inside[Math.round(f.kps[2][1]) * canvas.width + Math.round(f.kps[2][0])] > 127);
    if (s.restoreScratches) {
      await Run.track('restore-scratch', (async () => {
        const parsed = s.scratchProtect === 'parse' && faces.length ? await AI.faceProtectZones(canvas, faces, Restore.alignFace) : null;
        const { mask, count } = Restore.detectScratches(canvas, s.scratchSensitivity, Restore.protectZones(faces, parsed));
        if (inside) for (let i = 0; i < mask.length; i++) if (inside[i] <= 127) mask[i] = 0;
        if (count) await Restore.inpaint(canvas, mask, (d, t) => Run.progress('restore-scratch', d / t));
        info.push(count ? `${count} Kratzer/Staubstellen aufgefüllt` : 'keine Kratzer gefunden');
      })());
    }
    if (s.restoreFaces) {
      canvas.restoreFaceCount = faces.length;
      await Run.track('restore-faces', Restore.restoreFaces(canvas, faces, s.faceRestoreStrength,
        (d, t) => Run.progress('restore-faces', d / t),
        { model: s.faceRestoreModel === 'codeformer' ? 'codeformer' : 'restoreformer', fidelity: Number(s.faceFidelity) }));
      info.push(faces.length ? `${faces.length} Gesicht${faces.length === 1 ? '' : 'er'} restauriert` : 'kein Gesicht gefunden');
    }
    // Info gehört zum Ergebnis (bei einem Cache-Treffer passt sie so zur angezeigten Restaurierung)
    canvas.restoreInfo = info.join(' · ');
    return canvas;
  }, s);
  if (s.cache === state.cache) {
    state.restoreInfo = restored.restoreInfo || '';
    if (restored.restoreFaceCount != null) state.restoreFaceCount = restored.restoreFaceCount;
  }
  return restored;
}

/** Deckkraft der Maske (0..255) je Pixel in der Größe w × h. */
function maskAlpha(mask, w, h) {
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(mask, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const a = new Uint8Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return a;
}

async function ensureModelReady(id) {
  const info = state.models.find((m) => m.id === id);
  if (info && info.available) return;
  await ensureModel(id);
}

/**
 * Sparsamere Ausweichmodelle, falls der Speicher nicht reicht: BiRefNet (ca. 6,7 GB) → BEN2
 * (ca. 3 GB, bei sauberen Fotos fast gleich gut) → IS-Net (ca. 0,75 GB).
 */
const SEG_FALLBACK = { birefnet: 'ben2', ben2: 'isnet' };
const SEG_LABEL = { birefnet: '„Motiv – beste Qualität“ (BiRefNet)', ben2: '„Motiv – gut & sparsam“ (BEN2)', isnet: '„Motiv – präzise“ (IS-Net)' };

/**
 * Rohe KI-Maske. Der Hauptprozess hat bei LOW_MEMORY schon alle anderen Modelle freigegeben und
 * den KI-Prozess neu gestartet – reicht es dann immer noch nicht, das nächstsparsamere Modell nehmen.
 */
async function segmentWithFallback(method, bitmap, up, s) {
  let current = method;
  for (;;) {
    try {
      const run = cached(KEYS.seg(current, up), () => AI.segment(current, bitmap), s);
      const raw = await (current === method ? Run.track('seg', run) : run);
      if (current !== method) {
        toast(`Auch nach dem Freigeben aller anderen KI-Modelle reicht der Arbeitsspeicher nicht für ${SEG_LABEL[method]} – es wurde ${SEG_LABEL[current]} verwendet. Andere Programme schließen und erneut versuchen.`);
      }
      return raw;
    } catch (err) {
      const next = SEG_FALLBACK[current];
      if (!next || !isLowMemory(err)) throw err;
      current = next;
      await ensureModelReady(SEG_MODEL[current]);
    }
  }
}

/**
 * Motivmaske für „Himmel entfernen (KI-geschützt)“: BEN2 (bei Speichermangel IS-Net). Steht keine KI
 * zur Verfügung, wird der Himmel ohne Schutz entfernt statt abzubrechen.
 */
async function skyProtectMask(s, bitmap, up) {
  try {
    await ensureModelReady(SEG_MODEL.ben2);
    const raw = await segmentWithFallback('ben2', bitmap, up, s);
    return Segmentation.aiMask(raw, bitmap, 0.5);
  } catch (err) {
    if (isCancelled(err)) throw err;
    console.error(err);
    toast(`KI-Schutz des Motivs nicht möglich (${cleanError(err)}) – Himmel wurde ohne Schutz entfernt.`, true);
    return null;
  }
}

/** Liefert die Freistellmaske (zwischengespeichert) oder null. */
async function ensureMask(s, bitmap) {
  const method = s.bgRemove;
  const key = maskKeyFor(s);
  if (!key) return null;
  if (state.mask && state.mask.key === key) {
    s.maskKey = key;
    return state.mask.canvas;
  }
  const up = maskTag(s);
  const rawKey = rawMaskKeyFor(s);

  let canvas;
  try {
    if (state.maskRaw && state.maskRaw.key === rawKey) {
      canvas = state.maskRaw.canvas; // nur die Verfeinerung hat sich geändert
    } else if (method === 'color') {
      throwIfStale(s);
      canvas = await Run.track('colormask', Pipeline.colorMask(bitmap, s.bgTolerance, s.bgBorder, s.bgSeeds));
    } else if (isSky(method)) {
      throwIfStale(s);
      const protect = method === 'skyai' ? await skyProtectMask(s, bitmap, up) : null;
      throwIfStale(s);
      canvas = await Run.track('colormask', Pipeline.skyMask(bitmap, s.bgTolerance, s.bgSeeds, protect));
    } else {
      await ensureModelReady(SEG_MODEL[method]);
      let raw;
      if (isSam(method)) {
        const impl = SAM_IMPL[method];
        await ensureModelReady(impl.decoder);
        const emb = await Run.track('sam-emb', cached(KEYS.samEmb(up, method), () => impl.embed(bitmap), s));
        const { w, h } = Segmentation.analysisSize(bitmap);
        raw = await Run.track('sam-mask', cached(KEYS.samMask(up, s.samPoints, method), () => impl.mask(emb, s.samPoints, w, h), s));
      } else {
        raw = await segmentWithFallback(method, bitmap, up, s);
      }
      canvas = Segmentation.aiMask(raw, bitmap, s.maskThreshold);
    }
    // Ein veralteter Durchlauf (z. B. nach Bildwechsel) darf die gemeinsame Maske nicht überschreiben
    if (!isStaleRun(s)) state.maskRaw = { key: rawKey, canvas };
    if (maskRefineSig(s)) {
      throwIfStale(s); // ein veralteter Durchlauf darf die Worker-Spur des aktuellen nicht abbrechen
      canvas = await Run.track('maskrefine', Pipeline.refineMask(canvas, maskRefineOpts(s, canvas.width)));
    }
  } catch (err) {
    if (isCancelled(err)) throw err;
    console.error(err);
    toast(`Freistellen fehlgeschlagen: ${cleanError(err)}`, true);
    return null;
  }
  if (!isStaleRun(s)) state.mask = { key, canvas };
  s.maskKey = key; // Schlüssel der Maske, die dieser Durchlauf tatsächlich verwendet
  return canvas;
}

/** Erkennt Schrift im (ggf. vergrößerten) Bild und zeigt die Anzahl der Bereiche an. */
async function detectText(s, bitmap, mask = null) {
  try {
    const maskKey = mask ? s.maskKey : null;
    const key = KEYS.text(upTag(s), maskKey, textSig(s));
    if (!cacheOf(s).has(key)) await ensureModelReady(textModelOf(s));
    const blocks = await Run.track('text', cached(key, () => AI.detectText(mask ? maskedBitmap(bitmap, mask) : bitmap, textOpts(s)), s));
    $('#text-info').textContent = blocks.length
      ? `${blocks.length} Schriftbereich${blocks.length === 1 ? '' : 'e'} erkannt (im Original blau markiert).`
      : 'Keine Schrift erkannt.';
    return blocks;
  } catch (err) {
    if (isCancelled(err)) throw err;
    console.error(err);
    toast(`Texterkennung fehlgeschlagen: ${cleanError(err)}`, true);
    return [];
  }
}

/** Bild mit ausgeblendetem Hintergrund (transparent → bei der Erkennung weiß). */
function maskedBitmap(bitmap, mask) {
  const c = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0, c.width, c.height);
  return c;
}

/** Erkennt Gesichter im (ggf. vergrößerten) Bild und zeigt die Anzahl an. */
async function detectFaces(s, bitmap, mask = null) {
  try {
    const maskKey = mask ? s.maskKey : null;
    let faces = await Run.track('faces', cached(KEYS.faces(upTag(s), maskKey), () => AI.detectFaces(mask ? maskedBitmap(bitmap, mask) : bitmap), s));
    state.faceCount = faces.length;
    if (faceParseWanted(s) && faces.length) {
      const key = KEYS.faceParts(upTag(s), maskKey);
      if (!cacheOf(s).has(key)) await ensureModelReady('faceparse');
      const found = faces;
      faces = await Run.track('face-parse', cached(key, () => AI.faceParts(bitmap, found), s));
    }
    $('#face-info').textContent = faces.length
      ? `${faces.length} Gesicht${faces.length === 1 ? '' : 'er'} erkannt (im Original orange markiert).`
      : 'Kein Gesicht erkannt – die Option wirkt nur auf Gesichter.';
    return faces;
  } catch (err) {
    if (isCancelled(err)) throw err;
    console.error(err);
    toast(`Gesichtserkennung fehlgeschlagen: ${cleanError(err)}`, true);
    return [];
  }
}

/** Maske nur für die Motivkontur (schnelle KI), wenn nicht freigestellt wird. */
async function contourMask(s, bitmap) {
  const up = upTag(s);
  try {
    await ensureModelReady('u2netp');
    const raw = await Run.track('contour', cached(KEYS.seg('ai', up), () => AI.segment('ai', bitmap), s));
    return await cached(`contour-mask:${up}`, async () => Segmentation.aiMask(raw, bitmap, 0.5), s);
  } catch (err) {
    if (isCancelled(err)) throw err;
    console.error(err);
    toast(`Motivkontur fehlgeschlagen: ${cleanError(err)}`, true);
    return null;
  }
}

/** Schlüssel der hochaufgelöst nachgezeichneten Gesichter; enthält auch, wo die Gesichter gesucht wurden (vor/nach dem Freistellen). */
function lineFacesKey(lineKey, s, maskKey) {
  const where = s.faceOrder === 'after' && maskKey ? `cut:${maskKey}` : 'all';
  return `${lineKey}:faces:${where}:${s.faceLocate === 'parse' ? 'parse:' : ''}${s.faceStrength}:${s.mouthStrength}:${s.noseStrength}:${s.chinStrength}:${s.cheekStrength}`;
}

// Erste Schätzung der Rechendauer je Tiefenmodell in ms pro Megapixel (aus Messungen hochgerechnet, wird gelernt)
const DEPTH_SEED_MS = { depth: 6000, depth_base: 15000, depth_large: 35000 };
// Reicht der Speicher nicht: nächstkleineres Tiefenmodell
const DEPTH_FALLBACK = { depth_large: 'depth_base', depth_base: 'depth' };

/**
 * KI-Tiefenkarte mit dem gewählten Modell. Reicht der Arbeitsspeicher auch nach dem Freigeben aller
 * anderen Modelle nicht (LOW_MEMORY), wird das nächstkleinere Modell genommen.
 */
async function depthWithFallback(s, bitmap, up) {
  const wanted = AI.depthModel(s.depthModel);
  let model = wanted;
  for (;;) {
    const key = KEYS.depth(up, s.depthRes, model);
    try {
      if (!cacheOf(s).has(key)) await ensureModelReady(model);
      const run = cached(key, () => AI.depthMap(bitmap, Number(s.depthRes), model), s);
      const map = await (model === wanted ? Run.track('depth', run) : run);
      if (model !== wanted) {
        toast(`Zu wenig Arbeitsspeicher für „${MODEL_NAMES[wanted]}“ – es wurde „${MODEL_NAMES[model]}“ verwendet. Andere Programme schließen oder ein geringeres Tiefen-Detail wählen.`);
      }
      return map;
    } catch (err) {
      const next = DEPTH_FALLBACK[model];
      if (!next || !isLowMemory(err)) throw err;
      model = next;
    }
  }
}

/**
 * Arbeitsbild mit „Bereiche aufhellen“ (Pinsel) und „Schatten im Gesicht aufhellen“ (zwischengespeichert).
 * Ohne beides das Arbeitsbild selbst. Die Gesichter (s.faces) sind zu diesem Zeitpunkt schon erkannt.
 */
async function litBitmap(s, work) {
  const brush = brushActive(s);
  const faces = faceShadowOn(s) ? (s.faces || []).map((f) => ({ x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2 })) : [];
  // Schatten nur im Schlüssel, wenn auch Gesichter da sind: Schlägt die Erkennung einmal fehl, darf das
  // Bild ohne Schatten nicht unter dem Schlüssel mit Schatten liegen (sonst später fälschlich wiederverwendet)
  const lit = litTag(s, faces.length > 0);
  s.litTag = lit;
  if (lit === upTag(s)) {
    Run.skip('light'); // geplant, aber nichts zu tun (z. B. kein Gesicht gefunden)
    return work;
  }
  const opts = {
    strokes: brush ? s.lightStrokes : [],
    strength: { light: Number(s.lightStrength) || 0, dark: Number(s.darkStrength) || 0 },
    feather: { light: Number(s.lightFeather), dark: Number(s.darkFeather) },
    faces,
    shadow: faces.length ? Number(s.faceShadowStrength) : 0,
  };
  try {
    return await Run.track('light', cached(KEYS.light(lit), () => {
      throwIfStale(s); // ein veralteter Durchlauf darf die Worker-Spur des aktuellen nicht abbrechen
      return Pipeline.light(work, opts);
    }, s));
  } catch (err) {
    if (isCancelled(err)) throw err;
    console.error(err);
    toast(`Aufhellen fehlgeschlagen: ${cleanError(err)}`, true);
    Run.skip('light');
    s.litTag = upTag(s); // weiter mit dem unveränderten Arbeitsbild – und dessen Schlüsseln
    return work;
  }
}

/** Laufzeiten getrennt lernen: Weichzeichner & Co. brauchen viel länger als reine Kennlinien. */
const filterTimeKey = (s) => `filter:${[...new Set(Filters.active(s.filters).map((f) => f.t))].sort().join('+')}`;

/**
 * Bild nach den Filtern (zwischengespeichert), ohne wirksamen Filter das Bild selbst. Danach hängen KI-Strichzeichnung
 * und Vergrößerung am Schlüssel des gefilterten Bildes (s.litTag). Freigestellt wird erst später; mask sagt den Filtern,
 * die das Bild auswerten, welcher Teil zählt.
 */
async function filteredBitmap(s, bitmap, mask) {
  const before = litTag(s), tag = filterTag(s, before, mask ? s.maskKey : null);
  if (tag === before) return bitmap;
  const run = () => {
    throwIfStale(s); // wie litBitmap: ein veralteter Durchlauf belegt die Worker-Spur nicht
    return Pipeline.filter(bitmap, Filters.active(s.filters), Filters.usesMask(s.filters) ? mask : null);
  };
  try {
    // Tiefenkarte: nicht zwischenspeichern – bei wenig Arbeitsspeicher kann sie von einem anderen Modell stammen
    if (s.mode === 'relief') return await Run.track('filter', run());
    const out = await Run.track('filter', cached(KEYS.filter(tag), run, s));
    s.litTag = tag;
    return out;
  } catch (err) {
    if (isCancelled(err)) throw err;
    console.error(err);
    toast(`Filter fehlgeschlagen: ${cleanError(err)}`, true);
    Run.skip('filter');
    return bitmap;
  }
}

/** Bild für die KI-Strichzeichnung: freigestellten Hintergrund vorher entfernen, damit dort keine Linien entstehen. */
function lineArtInput(bitmap, mask) {
  if (!mask) return bitmap;
  const c = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0, bitmap.width, bitmap.height);
  return c;
}

/* ---- Zeichnung: KI-Umrisse und Form ---- */

const ART_DEPTH_RES = 518; // wie die Vorgabe beim Relief (gleicher Zwischenspeicher); für Strichrichtungen reicht das
/** Auflösung der Strichzeichnung für die KI-Umrisse, begrenzt durch die Leistungsstufe. */
const artLineRes = () => Math.min(1024, state.sys?.limits?.lineResMax ?? 1024);
const artLinesOn = (s) => s.mode === 'art' && s.artLines in LINE_HINTS;
/** Folgen Striche der Form? Nur, wenn ein verwendeter Stil überhaupt eine Strichrichtung hat. */
const artFormOn = (s) => s.mode === 'art' && ['across', 'along'].includes(s.artForm) && Art.usedStyles(s).some((id) => Art.followsForm(id));

/**
 * KI-Karten für den Modus Zeichnung: { lines: Strichzeichnung | null, depth: Tiefenkarte | null }.
 * Die Strichzeichnung sieht das gefilterte Bild, die Tiefenkarte das ungefilterte (Tonstufen oder Kanten würden sie stören).
 * Fehlt eine Karte (Download oder Berechnung gescheitert), wird ohne sie gezeichnet.
 */
async function artMaps(s, bitmap, mask, unfiltered) {
  const maps = { lines: null, depth: null };
  const load = async (name, step, key, model, what, fn) => {
    try {
      if (!cacheOf(s).has(key)) await ensureModelReady(model);
      throwIfStale(s);
      maps[name] = await Run.track(step, cached(key, fn, s));
    } catch (err) {
      if (isCancelled(err)) throw err;
      console.error(err);
      toast(`${what}: ${cleanError(err)}`, true);
      Run.skip(step);
    }
  };
  if (artLinesOn(s)) {
    const res = artLineRes();
    await load('lines', 'lineart', KEYS.lineart(litTag(s), res, mask ? s.maskKey : 'none', s.artLines), AI.lineModel(s.artLines),
      'Zeichnung ohne KI-Umrisse', () => AI.lineArt(lineArtInput(bitmap, mask), res, s.artLines));
  }
  if (artFormOn(s)) {
    await load('depth', 'depth', KEYS.depth(unfiltered.tag, ART_DEPTH_RES), 'depth',
      'Striche folgen nicht der Form', () => AI.depthMap(unfiltered.bitmap, ART_DEPTH_RES, 'depth'));
  }
  return maps;
}

/** Bild, das tatsächlich umgewandelt wird: Original, KI-Strichzeichnung oder KI-Tiefenkarte. */
async function contentSource(s, bitmap, mask) {
  const up = litTag(s); // bitmap ist das aufgehellte Arbeitsbild (litBitmap)
  if (s.mode === 'edges' && s.edgeMethod === 'ai') {
    const key = KEYS.lineart(up, s.lineRes, mask ? s.maskKey : 'none', s.lineStyle);
    if (!cacheOf(s).has(key)) await ensureModelReady(AI.lineModel(s.lineStyle));
    const lineInput = () => lineArtInput(bitmap, mask);
    const base = await Run.track('lineart', cached(key, () => AI.lineArt(lineInput(), Number(s.lineRes), s.lineStyle), s));
    if (!s.faceBoost || !s.faces.length) return base;
    // Gesichter zusätzlich in hoher Auflösung nachzeichnen
    const facesKey = lineFacesKey(key, s, s.maskKey);
    return Run.track('lineart-faces', cached(facesKey, () =>
      AI.enhanceFacesLineArt(lineInput(), base, s.faces, s.faceStrength, Processing.faceFeatureLevels(s), s.lineStyle), s));
  }
  if (smoothUpscaleApplies(s, bitmap)) {
    const key = KEYS.smooth(up);
    if (!cacheOf(s).has(key)) await ensureModelReady('esrgan');
    return Run.track('upscale-smooth', cached(key, () =>
      AI.upscale(bitmap, (done, total) => Run.progress('upscale-smooth', done / total)), s));
  }
  if (s.mode === 'relief') return depthWithFallback(s, bitmap, up);
  return bitmap;
}

/** Zeigt im Original-Fenster das freigestellte Bild bzw. das unveränderte Original. */
async function updateOriginalView(s, mask, base = state.source.bitmap) {
  const markers = []; // Klickpunkte zeichnet die Marker-Ebene (renderMarkers) – immer gleich groß
  const boxes = s.textBlocks || [];
  // erkannte Gesichter: nur als Hinweis in der Vorschau (nur der Rahmen, keine weiteren Daten)
  const faceBoxes = (s.faces || []).map((f) => ({ x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2 }));
  const hideBg = ui.hideBackground;
  const key = `${mask ? s.maskKey : 'plain'}|${JSON.stringify(markers)}|${JSON.stringify(boxes)}|${JSON.stringify(faceBoxes)}|${restoreKey(s)}|${hideBg}`;
  // Ecken anpassen: das Original zeigt das unveränderte Bild (setPerspEdit baut die Ansicht danach neu)
  if (state.perspEdit) {
    state.originalViewKey = null;
    state.originalViewPending = null;
    return;
  }
  if (state.originalViewKey === key) {
    state.originalViewPending = null; // eine noch laufende, andere Ansicht ist überholt
    return;
  }
  const img = $('#img-original');
  const source = state.source;
  if (!mask && !markers.length && !boxes.length && !faceBoxes.length && base === source.bitmap) {
    state.originalViewPending = null;
    state.originalViewKey = key;
    if (state.originalUrl) URL.revokeObjectURL(state.originalUrl);
    state.originalUrl = null;
    img.src = source.url;
    $('#pane-original').classList.remove('checker');
    return;
  }
  // Ansicht ist nur eine Vorschau: Fehler hier dürfen die Umwandlung nicht scheitern lassen.
  // Der Schlüssel wird erst nach Erfolg gesetzt – sonst würde ein abgebrochener Aufbau nie wiederholt.
  state.originalViewPending = key;
  let png;
  try {
    png = await Pipeline.cutout(base, mask, markers, boxes, hideBg, faceBoxes);
  } catch (err) {
    if (!isCancelled(err)) console.error('Vorschau des Originals fehlgeschlagen:', err);
    return;
  }
  // inzwischen neues Bild oder neuere Ansicht angefordert → dieses Ergebnis verwerfen
  if (state.source !== source || state.originalViewPending !== key || state.perspEdit) return;
  if (state.originalUrl) URL.revokeObjectURL(state.originalUrl);
  state.originalUrl = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  state.originalViewKey = key;
  img.src = state.originalUrl;
  $('#pane-original').classList.toggle('checker', !!mask && hideBg);
}

/* ------------------------------------------------------------------ */
/* Verzerrung korrigieren (Perspektive, Zylinder)                     */
/* ------------------------------------------------------------------ */

const PERSP_KEYS = ['perspective', 'perspShape', 'perspArc', 'perspCrop', 'perspPoints'];
const PERSP_FULL = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const round4 = (v) => Math.round(v * 10000) / 10000;

/** Kennung der Entzerrung ('' = keine). Beim flachen Entzerren zählen nur die vier Ecken. */
function perspSig(s) {
  if (!s.perspective || !Perspective.valid(s.perspPoints)) return '';
  const cyl = s.perspShape === 'cylinder';
  const pts = (cyl ? s.perspPoints : s.perspPoints.slice(0, 4)).map((p) => `${round4(p.x)},${round4(p.y)}`).join(';');
  const crop = s.perspCrop === false ? ':ganz' : '';
  return cyl ? `cyl:${s.perspArc}${crop}:${pts}` : `flat${crop}:${pts}`;
}

/** Bild freigeben (unverändertes und ggf. entzerrtes). */
function freeSource(src) {
  if (src.bitmap !== src.raw.bitmap) {
    src.bitmap.close();
    URL.revokeObjectURL(src.url);
  }
  src.raw.bitmap.close();
  URL.revokeObjectURL(src.raw.url);
  src.perspJob = null;
}

/** Alle Zwischenergebnisse, die am Arbeitsbild hängen, verwerfen. */
function resetImageState() {
  state.cache = new Map();
  state.inflight = new Map();
  state.mask = null;
  state.maskRaw = null;
  state.originalViewKey = null;
  state.originalViewPending = null;
  state.lastViewBase = null;
  state.lastLitBase = null;
  state.look = null;
  state.reliefSrc = null; // das Bild wird gleich freigegeben
  updateRelief3d();
  setFilterBase(null);
  state.lastTextBlocks = null;
  state.lastView = null;
  resetOriginalDrag();
}

/**
 * Eine Einstellung der Entzerrung wurde geändert (setSetting). Ändert sich dadurch das Arbeitsbild,
 * passen Klickpunkte fürs Freistellen nicht mehr dazu – sie werden verworfen.
 */
function perspChanged(key) {
  const s = state.settings;
  // Hinweis „an die Kanten angepasst“ gilt nur für die Punkte, für die er gesetzt wurde
  if (key !== 'perspPoints') state.perspSnapNote = '';
  if (key === 'perspective' && !s.perspective) setPerspEdit(false);
  const src = state.source;
  if (!src || perspSig(s) === src.perspSig) return;
  if (key === 'perspPoints' && !s.perspPoints && !s.perspective) return;
  if (s.bgSeeds.length || s.samPoints.length) {
    s.bgSeeds = [];
    s.samPoints = [];
    toast('Klickpunkte fürs Freistellen zurückgesetzt – das entzerrte Bild hat andere Maße.');
  }
  if (s.lightStrokes.length) {
    s.lightStrokes = [];
    toast('Pinselstriche von „Bereiche aufhellen“ zurückgesetzt – das entzerrte Bild hat andere Maße.');
  }
  if (s.eraseStrokes.length) {
    s.eraseStrokes = [];
    toast('Radierstriche zurückgesetzt – das entzerrte Bild hat andere Maße.');
  }
  if (state.checkLine || state.checkLive) { // Ergebnis bekommt andere Maße
    state.checkLine = null;
    state.checkLive = null;
    state.checkHover = null;
  }
  if (s.scaleLine) {
    toast(`Maßstab-${isScaleCircle(s.scaleLine) ? 'Kreis' : 'Strecke'} zurückgesetzt – das entzerrte Bild hat andere Maße. Bitte neu setzen.`);
    s.scaleLine = null;
    state.scaleLive = null;
  }
}

/**
 * Arbeitsbild an „Verzerrung korrigieren“ anpassen: fehlende Ecken suchen, Bild entzerren und gegen
 * state.source.bitmap tauschen (bzw. das unveränderte Bild zurückholen). Läuft vor jedem Durchlauf.
 */
async function syncPerspective() {
  const src = state.source;
  if (!src) return;
  const s = state.settings;
  if (s.perspective && !Perspective.valid(s.perspPoints)) {
    setBusy(true);
    $('#persp-info').textContent = 'Ecken werden gesucht …';
    const corners = await Pipeline.perspDetect(src.raw.bitmap);
    if (state.source !== src || !state.settings.perspective || Perspective.valid(state.settings.perspPoints)) return;
    state.settings.perspPoints = Perspective.withMids(corners || PERSP_FULL);
    // gefunden wird auf einem verkleinerten Bild: Ecken in voller Auflösung an die Kanten anpassen
    state.perspSnapNote = '';
    if (corners && state.snapEdges) {
      const r = refinePerspPoints(state.settings.perspPoints);
      if (r) {
        state.settings.perspPoints = r.pts;
        state.perspSnapNote = 'Ecken erkannt und an die Kanten angepasst ✓';
      }
    }
    persistSettings();
    syncPerspUi();
    if (!corners) {
      toast('Keine schräge Fläche erkannt – bitte die vier Punkte im Original auf die Ecken der Fläche ziehen.');
      setPerspEdit(true);
    }
    state.perspFound = !!corners;
    renderMarkers();
  }
  const sig = perspSig(state.settings);
  if (src.perspSig === sig) return;
  let next = src.raw;
  if (sig) {
    if (!src.perspJob || src.perspJob.sig !== sig) {
      const raw = src.raw.bitmap;
      // ganzes Foto: Ränder werden durch die Entzerrung oft stark gedehnt – mehr Pixel zulassen
      const maxPixels = Math.min(36e6, raw.width * raw.height * (state.settings.perspCrop === false ? 3 : 1.5));
      const st = state.settings;
      const job = { sig, p: Pipeline.perspWarp(raw, st.perspPoints, { shape: st.perspShape, arc: st.perspArc, crop: st.perspCrop !== false }, maxPixels) };
      job.p.catch(() => { if (src.perspJob === job) src.perspJob = null; });
      src.perspJob = job;
    }
    const job = src.perspJob;
    setBusy(true);
    const r = await job.p;
    // inzwischen anderes Bild, andere Ecken oder schon getauscht (paralleler Durchlauf)
    if (state.source !== src || perspSig(state.settings) !== sig || src.perspSig === sig) return;
    if (!r.url) r.url = URL.createObjectURL(r.blob);
    next = { bitmap: r.bitmap, url: r.url };
  }
  if (src.bitmap !== src.raw.bitmap) {
    src.bitmap.close();
    URL.revokeObjectURL(src.url);
  }
  if (src.perspJob && src.perspJob.sig !== sig) src.perspJob = null; // Ergebnis eben freigegeben
  src.bitmap = next.bitmap;
  src.url = next.url;
  src.perspSig = sig;
  resetImageState();
  if (!state.perspEdit) $('#img-original').src = src.url;
  $('#persp-info').textContent = sig
    ? `Entzerrt auf ${src.bitmap.width} × ${src.bitmap.height} px${state.perspFound === false ? ' – Ecken bitte von Hand setzen.' : '.'}`
    : '';
  updateHeightField();
  refreshStages();
}

/**
 * Ecken anpassen: Das Original zeigt das unveränderte Bild mit ziehbaren Punkten
 * (Ecken, beim Zylinder zusätzlich die Mitten der oberen und unteren Kante).
 */
function setPerspEdit(on) {
  on = !!on && !!state.source && !!state.settings.perspective;
  if (!!state.perspEdit !== on) {
    state.perspEdit = on;
    document.body.classList.toggle('persp-edit', on);
    const img = $('#img-original');
    if (on) {
      setLightPaint(false);
      setScaleTool(false);
      armEyedrop(null, true);
      hideLoupe();
      img.src = state.source.raw.url;
      $('#pane-original').classList.remove('checker');
      setErasePaint(false);
      setCheckTool(false);
      setRelief3d(false);
      // am Handy nur das Original (in „Geteilt“ zu niedrig für Ecken und Kasten)
      toolView(true, 'original');
    } else if (state.source) {
      hideLoupe();
      state.originalViewKey = null;
      const v = state.lastView;
      if (v) updateOriginalView(v.s, v.mask, v.base).catch((err) => console.error(err));
      else img.src = state.source.url;
    }
    if (!on) toolView(false);
    updatePickUi();
    renderMarkers();
  }
  syncPerspUi();
}

function syncPerspUi() {
  const btn = $('#btn-persp-edit');
  if (!btn) return;
  btn.textContent = state.perspEdit ? 'Fertig' : 'Ecken anpassen';
  btn.setAttribute('aria-pressed', String(!!state.perspEdit));
  btn.classList.toggle('btn-primary', !!state.perspEdit);
  btn.disabled = !state.source;
  $('#btn-persp-detect').disabled = !state.source;
  const s = state.settings, on = !!state.perspEdit;
  const quick = $('#btn-persp-quick');
  quick.hidden = !state.source;
  quick.classList.toggle('active', on);
  quick.setAttribute('aria-pressed', String(on));
  quick.textContent = on ? 'Fertig' : 'Entzerren';
  $('#persp-quick-box').hidden = !on;
  for (const b of $$('#persp-shape-quick button')) {
    const act = b.dataset.value === s.perspShape;
    b.classList.toggle('active', act);
    b.setAttribute('aria-pressed', String(act));
  }
  $('#persp-quick-hint').textContent = (state.perspSnapNote ? `${state.perspSnapNote} · ` : '') + (s.perspShape === 'cylinder'
    ? 'Ecken auf die Ecken der Fläche, die Punkte oben und unten in der Mitte auf die gebogene Kante ziehen.'
    : 'Die runden Punkte auf die Ecken der Fläche ziehen.');
  fitPanesUnderBoxes();
}

/** Ecken anpassen über den Knopf im Original: schaltet „Verzerrung korrigieren“ bei Bedarf ein. */
function togglePerspQuick() {
  if (state.perspEdit) { setPerspEdit(false); return; }
  if (!state.source) return;
  if (!state.settings.perspective) setSetting('perspective', true); // sucht die Ecken (syncPerspective)
  setPerspEdit(true);
}

/** Ziehpunkte und Umriss der Fläche über dem Original (Ecken anpassen). geo: Lage des Bildinhalts. */
function renderPerspHandles(layer, geo) {
  const s = state.settings;
  if (!Perspective.valid(s.perspPoints)) return;
  const cyl = s.perspShape === 'cylinder';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'persp-outline');
  const outline = document.createElementNS(NS, 'path');
  outline.setAttribute('class', 'edge');
  const grid = document.createElementNS(NS, 'path');
  grid.setAttribute('class', 'grid');
  svg.append(grid, outline);
  layer.append(svg);
  const toPx = (p) => ({ x: geo.ox + p.x * geo.dw, y: geo.oy + p.y * geo.dh });
  let pts = s.perspPoints.map((p) => ({ ...p }));
  const handles = [];

  const draw = () => {
    const map = Perspective.mapper(pts.map(toPx), { shape: s.perspShape, arc: s.perspArc });
    if (map) {
      // überkreuzte Ecken: hinter dem Horizont gibt es keinen Punkt (null) – dort Linie unterbrechen
      const line = (f, n = 32) => {
        let d = '', gap = true;
        for (let i = 0; i <= n; i++) {
          const p = f(i / n);
          if (!p) { gap = true; continue; }
          d += `${gap ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          gap = false;
        }
        return d;
      };
      // Umriss als ein Pfad rundherum (oben, rechts, unten, links)
      const ring = (t) => {
        const k = Math.min(3, Math.floor(t * 4)), f = t * 4 - k;
        return k === 0 ? map(f, 0) : k === 1 ? map(1, f) : k === 2 ? map(1 - f, 1) : map(0, 1 - f);
      };
      outline.setAttribute('d', `${line(ring, 128)}Z`);
      // Hilfslinien: so liegen Viertel der Breite und die halbe Höhe nach dem Entzerren
      grid.setAttribute('d', [0.25, 0.5, 0.75].map((u) => line((t) => map(u, t), 8)).join('') + line((t) => map(t, 0.5)));
    }
    handles.forEach((h, i) => {
      const p = toPx(pts[i]);
      h.style.left = `${p.x}px`;
      h.style.top = `${p.y}px`;
    });
  };

  const names = ['oben links', 'oben rechts', 'unten rechts', 'unten links', 'Mitte oben', 'Mitte unten'];
  const count = cyl ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const h = document.createElement('div');
    h.className = `persp-handle${i >= 4 ? ' mid' : ''}`;
    h.title = `Ecke ${names[i]} – ziehen`;
    if (i >= 4) h.title = `${names[i]} – auf die gebogene Kante ziehen`;
    h.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation(); // kein Verschieben der Ansicht
      h.setPointerCapture(e.pointerId);
      h.classList.add('drag');
      const img = $('#img-original');
      const start = { ...pts[i] };
      const label = i < 4 ? `Ecke ${names[i]}` : names[i];
      perspLoupe(img, e, label);
      const move = (ev) => {
        const r = img.getBoundingClientRect();
        const sc = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
        const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
        const x = Math.max(-0.05, Math.min(1.05, (ev.clientX - (r.left + (r.width - dw) / 2)) / dw));
        const y = Math.max(-0.05, Math.min(1.05, (ev.clientY - (r.top + (r.height - dh) / 2)) / dh));
        pts[i] = { x, y };
        if (i < 4) {
          // Zylinder: die Wölbung der Kante bleibt (Mitte wandert halb mit); flach: Mitten = Kantenmitten
          const m = i < 2 ? Perspective.MT : Perspective.MB;
          if (cyl) pts[m] = { x: pts[m].x + (x - start.x) / 2, y: pts[m].y + (y - start.y) / 2 };
          else pts = Perspective.withMids(pts);
          start.x = x;
          start.y = y;
        }
        draw();
        perspLoupe(img, ev, label);
      };
      const up = (ev) => {
        if (ev.pointerType !== 'mouse') hideLoupe(); // Maus: Lupe folgt weiter dem Zeiger
        // an die Kanten anpassen (wie beim Maßstab; Alt: frei). Suchweite ~ 12 bzw. 20 Bildschirmpunkte.
        // Abgebrochene Geste (pointercancel: Systemgeste, zweiter Finger): nicht einrasten
        state.perspSnapNote = '';
        if (ev.type === 'pointerup' && state.snapEdges && !ev.altKey && state.source) {
          const r0 = img.getBoundingClientRect();
          const scr = Math.min(r0.width / img.naturalWidth, r0.height / img.naturalHeight) || 1;
          const rf = refinePerspPoints(pts, i, (ev.pointerType === 'mouse' ? 12 : 20) / scr);
          if (rf) {
            pts = rf.pts;
            state.perspSnapNote = i < 4 ? 'Ecke an die Kanten angepasst ✓' : 'Punkt an die Kante angepasst ✓';
          }
        }
        h.removeEventListener('pointermove', move);
        h.removeEventListener('pointerup', up);
        h.removeEventListener('pointercancel', up);
        h.classList.remove('drag');
        setSetting('perspPoints', pts.map((p) => ({ x: round4(p.x), y: round4(p.y) })));
        // Maus: Lupe zeigt wieder die Stelle unter dem Zeiger (nicht mehr den gezogenen Punkt)
        if (ev.pointerType === 'mouse') perspLoupe(img, ev, 'Ecken anpassen');
      };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up);
      h.addEventListener('pointercancel', up);
    });
    handles.push(h);
    layer.append(h);
  }
  draw();
}

/** Lupe beim Ecken anpassen: zeigt das unveränderte Foto (state.source.raw) unter dem Zeiger bzw. Finger. */
function perspLoupe(img, e, title) {
  if (!state.perspEdit || !state.source || document.body.classList.contains('panning')) { hideLoupe(); return; }
  // Ecken brauchen etwas Umgebung: größerer Ausschnitt als bei der Pipette
  const span = e.pointerType === 'mouse' ? 32 : LOUPE_TOUCH_SPAN;
  showLoupe(img, e, eyedropSample(img, e, state.source.raw.bitmap, span), title);
}

function bindPerspective() {
  $('#btn-persp-edit').addEventListener('click', () => setPerspEdit(!state.perspEdit));
  $('#btn-persp-quick').addEventListener('click', togglePerspQuick);
  const detect = () => {
    if (!state.source) return;
    state.perspFound = null;
    setSetting('perspPoints', null); // syncPerspective sucht neu
  };
  $('#btn-persp-detect').addEventListener('click', detect);
  $('#btn-persp-detect-quick').addEventListener('click', detect);
  $('#btn-persp-off-quick').addEventListener('click', () => setSetting('perspective', false)); // beendet auch das Anpassen
  for (const b of $$('#persp-shape-quick button')) b.addEventListener('click', () => setSetting('perspShape', b.dataset.value));
  // Maus: Lupe folgt dem Zeiger über dem Original (auch über den Ziehpunkten)
  const scroll = $('#pane-original .pane-scroll'), img = $('#img-original');
  scroll.addEventListener('pointermove', (e) => {
    if (!state.perspEdit || e.pointerType !== 'mouse' || e.buttons) return; // beim Ziehen zeigt der Punkt selbst die Lupe
    perspLoupe(img, e, 'Ecken anpassen');
  });
  scroll.addEventListener('pointerleave', () => { if (state.perspEdit) hideLoupe(); });
  // Esc beendet „Ecken anpassen“ (vor dem Abbrechen laufender Berechnungen)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !state.perspEdit || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setPerspEdit(false);
  }, true);
  syncPerspUi();
}

/* ------------------------------------------------------------------ */
/* Bereiche aufhellen: Pinsel im Original                             */
/* ------------------------------------------------------------------ */

/**
 * Malen ein/aus. Solange es an ist, malt die linke Maustaste (bzw. ein Finger) im Original Striche,
 * statt die Ansicht zu verschieben; Klickpunkte und Pipette ruhen.
 */
function setLightPaint(on) {
  on = !!on && !!state.source && !!state.settings.lightOn && state.settings.mode !== 'relief';
  if (!!state.lightPaint !== on) {
    state.lightPaint = on;
    state.lightLive = null;
    document.body.classList.toggle('light-paint', on);
    if (on) {
      setPerspEdit(false);
      setErasePaint(false);
      setScaleTool(false);
      armEyedrop(null, true);
      hideLoupe();
      if (!shows('original')) setViewMode('split');
    }
    updatePickUi();
    renderMarkers();
  }
  syncLightUi();
}

function syncLightUi() {
  const btn = $('#btn-light-paint');
  if (!btn) return;
  const s = state.settings;
  const n = s.lightStrokes.length;
  const nDark = s.lightStrokes.filter((st) => st.m < 0).length, nLight = n - nDark;
  btn.textContent = state.lightPaint ? 'Fertig' : 'Malen';
  btn.setAttribute('aria-pressed', String(!!state.lightPaint));
  btn.classList.toggle('btn-primary', !!state.lightPaint);
  btn.disabled = !state.source;
  $('#btn-light-undo').disabled = !n;
  $('#btn-light-clear').disabled = !n;
  $('#btn-light-clear').textContent = n ? `Alle löschen (${n})` : 'Alle löschen';
  const count = (k, what, strength) => (k ? `${k} × ${what}${strength > 0 ? '' : ' (Stärke 0: ohne Wirkung)'}` : '');
  $('#light-info').textContent = n
    ? [count(nLight, 'aufhellen', s.lightStrength), count(nDark, 'abdunkeln', s.darkStrength)].filter(Boolean).join(' · ')
    : state.lightPaint ? 'Im Original über die Stellen malen, die heller oder dunkler werden sollen.' : '';
}

/** Lage des Mauszeigers im Bild als Anteil – auch knapp außerhalb (auf den Rand begrenzt). */
/** Lage des Zeigers als Anteil am angezeigten Bild, ohne Begrenzung (auch außerhalb): { x, y } oder null. */
function imageFractionRaw(img, e) {
  const f = imageFractionClamped(img, e);
  if (!f) return null;
  const rect = img.getBoundingClientRect();
  return { x: (e.clientX - (rect.left + (rect.width - f.dw) / 2)) / f.dw, y: (e.clientY - (rect.top + (rect.height - f.dh) / 2)) / f.dh };
}

function imageFractionClamped(img, e) {
  const rect = img.getBoundingClientRect();
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (!nw || !nh) return null;
  const sc = Math.min(rect.width / nw, rect.height / nh);
  const dw = nw * sc, dh = nh * sc;
  const x = (e.clientX - (rect.left + (rect.width - dw) / 2)) / dw;
  const y = (e.clientY - (rect.top + (rect.height - dh) / 2)) / dh;
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)), dw, dh };
}

/** Pinselstriche über dem Original (nur beim Malen): gelb = aufhellen, blau = abdunkeln. */
function renderLightStrokes(layer, geo) {
  const NS = 'http://www.w3.org/2000/svg';
  const side = Math.max(geo.dw, geo.dh);
  const strokes = [...state.settings.lightStrokes, ...(state.lightLive ? [state.lightLive] : [])];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'light-strokes');
  for (const mode of [1, -1]) {
    // eine Gruppe je Art mit gemeinsamer Deckkraft: überlappende Striche wirken wie eine Fläche
    // (so wie im Ergebnis, wo sie sich auch nicht verstärken)
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', mode > 0 ? 'light' : 'dark');
    for (const st of strokes) {
      if ((st.m < 0 ? -1 : 1) !== mode || !st.p.length) continue;
      const path = document.createElementNS(NS, 'path');
      if (st === state.lightLive) path.classList.add('live'); // wird beim Malen direkt verlängert
      path.setAttribute('d', strokePathD(st, geo));
      path.setAttribute('stroke-width', (2 * st.r * side).toFixed(1));
      const blurPx = st.r * side * brushVal(state.settings, st.m, 'Feather') * 0.35;
      if (blurPx >= 0.5) path.style.filter = `blur(${blurPx.toFixed(1)}px)`; // weicher Rand angedeutet
      g.append(path);
    }
    svg.append(g);
  }
  layer.append(svg);
  state.lightGeo = geo;
  if (state.lightCursor) layer.append(state.lightCursor);
}

/** SVG-Pfad eines Pinselstrichs in Bildschirmkoordinaten der Marker-Ebene. */
function strokePathD(st, geo) {
  const d = st.p.map(([x, y], i) => `${i ? 'L' : 'M'}${(geo.ox + x * geo.dw).toFixed(1)} ${(geo.oy + y * geo.dh).toFixed(1)}`).join('');
  return st.p.length === 1 ? `${d}l0.01 0` : d; // einzelner Klick: runder Punkt
}

function bindLight() {
  $('#btn-light-paint').addEventListener('click', () => setLightPaint(!state.lightPaint));
  const undo = () => setSetting('lightStrokes', state.settings.lightStrokes.slice(0, -1));
  $('#btn-light-undo').addEventListener('click', undo);
  $('#btn-light-clear').addEventListener('click', () => setSetting('lightStrokes', []));
  // Esc beendet das Malen (vor dem Abbrechen laufender Berechnungen), Strg/Cmd+Z nimmt den letzten Strich zurück
  window.addEventListener('keydown', (e) => {
    if (!state.lightPaint || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      setLightPaint(false);
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z'
      && !(e.target && e.target.closest && e.target.closest('input, textarea, select'))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (state.settings.lightStrokes.length) undo();
    }
  }, true);

  const img = $('#img-original');
  // Pinselspitze: Kreis in der Größe des Pinsels unter dem Mauszeiger
  const cursor = document.createElement('div');
  cursor.className = 'brush-cursor';
  const moveCursor = (e) => {
    const f = imageFractionClamped(img, e);
    if (!f) return;
    const side = Math.max(f.dw, f.dh);
    const m = state.settings.lightBrushMode === 'dark' ? -1 : 1;
    const d = 2 * (brushVal(state.settings, m, 'BrushSize') / 100) * side;
    const box = img.getBoundingClientRect();
    const ox = img.offsetLeft + (box.width - f.dw) / 2, oy = img.offsetTop + (box.height - f.dh) / 2;
    cursor.style.width = cursor.style.height = `${d}px`;
    // innerer Ring: bis hierher volle Wirkung, dazwischen läuft der weiche Rand aus
    cursor.style.setProperty('--core', `${Math.max(0, 1 - brushVal(state.settings, m, 'Feather')) * 100}%`);
    cursor.style.left = `${ox + f.x * f.dw}px`;
    cursor.style.top = `${oy + f.y * f.dh}px`;
    cursor.classList.toggle('dark', state.settings.lightBrushMode === 'dark');
    state.lightCursor = cursor;
    if (!cursor.isConnected) $('#marker-layer').append(cursor);
  };
  const hideCursor = () => {
    state.lightCursor = null;
    cursor.remove();
  };

  let live = null; // { id } des malenden Zeigers
  const down = new Set(); // gedrückte Zeiger im Original (zweiter Finger = Zoomen statt Malen)
  const dropLive = () => {
    live = null;
    state.lightLive = null;
    renderMarkers();
  };
  img.addEventListener('pointerdown', (e) => {
    if (!state.lightPaint || e.button !== 0 || e.ctrlKey || e.metaKey) return;
    down.add(e.pointerId);
    // Kein stopPropagation: Die Ansicht bekommt die Finger weiterhin (Zwei-Finger-Zoom); das Verschieben
    // mit einem Finger bzw. der Maus übergeht der Mal-Modus selbst (bindZoom)
    if (down.size > 1) {
      if (live) dropLive(); // zweiter Finger: angefangenen Strich verwerfen, es wird gezoomt
      return;
    }
    const f = imageFractionFromEvent(img, e);
    if (!f) return;
    e.preventDefault();
    try { img.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
    const s = state.settings;
    live = { id: e.pointerId };
    const m = s.lightBrushMode === 'dark' ? -1 : 1;
    state.lightLive = { m, r: round4(brushVal(s, m, 'BrushSize') / 100), p: [[round4(f.x), round4(f.y)]] };
    renderMarkers();
  });
  img.addEventListener('pointermove', (e) => {
    if (!state.lightPaint) return;
    if (e.pointerType !== 'touch') moveCursor(e);
    const st = state.lightLive;
    if (!live || e.pointerId !== live.id || !st) return;
    const f = imageFractionClamped(img, e);
    if (!f) return;
    // ein Punkt je Viertel des Radius genügt (glatter Strich, kleine Einstellungen)
    const last = st.p[st.p.length - 1];
    const side = Math.max(f.dw, f.dh);
    if (Math.hypot((f.x - last[0]) * f.dw, (f.y - last[1]) * f.dh) / side < st.r * 0.25) return;
    st.p.push([round4(f.x), round4(f.y)]);
    // nur den laufenden Strich verlängern – nicht alle (unscharfen) Striche neu aufbauen
    const path = $('#marker-layer path.live');
    if (path && state.lightGeo) path.setAttribute('d', strokePathD(st, state.lightGeo));
    else renderMarkers();
  });
  const end = (e) => {
    down.delete(e.pointerId);
    if (!live || e.pointerId !== live.id) return;
    live = null;
    const st = state.lightLive;
    state.lightLive = null;
    if (st && state.lightPaint) setSetting('lightStrokes', [...state.settings.lightStrokes, st]);
    else renderMarkers();
  };
  img.addEventListener('pointerup', end);
  img.addEventListener('pointercancel', end);
  // Finger, die außerhalb des Bildes losgelassen werden, ebenfalls austragen
  const forget = (e) => down.delete(e.pointerId);
  window.addEventListener('pointerup', forget);
  window.addEventListener('pointercancel', forget);
  img.addEventListener('pointerleave', (e) => { if (!live) hideCursor(); else if (e.pointerType === 'touch') hideCursor(); });
  syncLightUi();
}

/* ------------------------------------------------------------------ */
/* Ergebnis radieren: Pinsel in der Ergebnis-Vorschau                 */
/* ------------------------------------------------------------------ */

/**
 * Radieren ein/aus. Solange es an ist, radiert die linke Maustaste (bzw. ein Finger) im Ergebnis,
 * statt die Ansicht zu verschieben. Nicht beim Vereinigen (das Ergebnis hat dann andere Maße).
 */
function setErasePaint(on) {
  on = !!on && !!state.source && !state.merge;
  if (!!state.erasePaint !== on) {
    state.erasePaint = on;
    state.eraseLive = null;
    document.body.classList.toggle('erase-paint', on);
    if (on) {
      setPerspEdit(false);
      setLightPaint(false);
      setScaleTool(false);
      setCheckTool(false);
      setRelief3d(false);
      // am Handy nur das Ergebnis (in „Geteilt“ verdeckt der Kasten zu viel)
      toolView(true, 'result');
    } else toolView(false);
    if (state.result) showPreview(state.result); // Stichvorschau ↔ Flächen
    renderEraseLayer();
  }
  syncEraseUi();
}

function syncEraseUi() {
  const btn = $('#btn-erase-paint');
  if (!btn) return;
  const n = state.settings.eraseStrokes.length;
  btn.textContent = state.erasePaint ? 'Fertig' : 'Radieren';
  btn.setAttribute('aria-pressed', String(!!state.erasePaint));
  btn.classList.toggle('btn-primary', !!state.erasePaint);
  btn.disabled = !state.source || !!state.merge;
  $('#btn-erase-undo').disabled = !n;
  $('#btn-erase-clear').disabled = !n;
  $('#btn-erase-clear').textContent = n ? `Alle löschen (${n})` : 'Alle löschen';
  $('#erase-info').textContent = state.merge
    ? 'Beim Vereinigen mit einem Historie-Eintrag nicht möglich.'
    : n ? `${n} Radierstrich${n === 1 ? '' : 'e'}` : state.erasePaint ? 'Im Ergebnis über die Stellen fahren, die wegsollen.' : '';
  const quick = $('#btn-erase-quick');
  if (quick) {
    quick.hidden = !state.source || !!state.merge;
    quick.classList.toggle('active', !!state.erasePaint);
    quick.setAttribute('aria-pressed', String(!!state.erasePaint));
    quick.textContent = state.erasePaint ? 'Fertig' : 'Radieren';
  }
  // Kasten im Ergebnis: Radiergröße, Rückgängig, Alle löschen
  $('#erase-box').hidden = !state.erasePaint;
  fitPanesUnderBoxes();
  $('#btn-erase-undo-quick').disabled = !n;
  $('#btn-erase-clear-quick').disabled = !n;
  $('#erase-now').textContent = n ? `${n} Strich${n === 1 ? '' : 'e'}` : 'Über die Stellen fahren, die wegsollen.';
}

/**
 * Rahmen des angezeigten Ergebnisses: Die Striche gelten für das Bild ohne den Rand der Umrisslinie
 * (pad), die Vorschau zeigt ihn mit.
 */
function eraseFrame() {
  const r = state.baseResult;
  if (!r || !r.w || !r.h) return null;
  const pad = r.outline ? r.outline.pad : 0;
  return { pad, w: r.w, h: r.h, tw: r.w + 2 * pad, th: r.h + 2 * pad };
}

/** Lage des Mauszeigers als Anteil am Ergebnis ohne Rand (auf den sichtbaren Bereich begrenzt). */
function eraseFraction(img, e) {
  const f = imageFractionClamped(img, e);
  const fr = eraseFrame();
  if (!f || !fr) return null;
  return { x: (f.x * fr.tw - fr.pad) / fr.w, y: (f.y * fr.th - fr.pad) / fr.h, dw: f.dw, dh: f.dh, fr };
}

/** Radierstriche als rote Fläche über dem Ergebnis (nur beim Radieren). */
function renderEraseLayer() {
  const layer = $('#erase-layer');
  const img = $('#img-result');
  if (!layer) return;
  layer.textContent = '';
  state.eraseGeo = null;
  const fr = eraseFrame();
  if (!state.erasePaint || !state.source || !fr || !img.naturalWidth) return;
  const iw = img.clientWidth, ih = img.clientHeight;
  const sc = Math.min(iw / img.naturalWidth, ih / img.naturalHeight);
  const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
  // Bildschirmlage des Ergebnisses ohne Rand: x/y als Anteil → Pixel in der Ebene
  const geo = {
    ox: img.offsetLeft + (iw - dw) / 2 + (fr.pad / fr.tw) * dw,
    oy: img.offsetTop + (ih - dh) / 2 + (fr.pad / fr.th) * dh,
    dw: (fr.w / fr.tw) * dw,
    dh: (fr.h / fr.th) * dh,
  };
  const NS = 'http://www.w3.org/2000/svg';
  const side = Math.max(geo.dw, geo.dh);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'erase-strokes');
  const g = document.createElementNS(NS, 'g'); // gemeinsame Deckkraft: Überlappungen bleiben eine Fläche
  const strokes = [...state.settings.eraseStrokes, ...(state.eraseLive ? [state.eraseLive] : [])];
  for (const st of strokes) {
    if (!st.p.length) continue;
    const path = document.createElementNS(NS, 'path');
    if (st === state.eraseLive) path.classList.add('live');
    path.setAttribute('d', strokePathD(st, geo));
    path.setAttribute('stroke-width', (2 * st.r * side).toFixed(1));
    g.append(path);
  }
  svg.append(g);
  layer.append(svg);
  state.eraseGeo = geo;
  if (state.eraseCursor) layer.append(state.eraseCursor);
}

function bindErase() {
  const toggle = () => setErasePaint(!state.erasePaint);
  $('#btn-erase-paint').addEventListener('click', toggle);
  $('#btn-erase-quick').addEventListener('click', toggle);
  const undo = () => setSetting('eraseStrokes', state.settings.eraseStrokes.slice(0, -1));
  $('#btn-erase-undo').addEventListener('click', undo);
  $('#btn-erase-undo-quick').addEventListener('click', undo);
  const clear = () => setSetting('eraseStrokes', []);
  $('#btn-erase-clear').addEventListener('click', clear);
  $('#btn-erase-clear-quick').addEventListener('click', clear);
  // Esc beendet das Radieren (vor dem Abbrechen laufender Berechnungen), Strg/Cmd+Z nimmt den letzten Strich zurück
  window.addEventListener('keydown', (e) => {
    if (!state.erasePaint || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      setErasePaint(false);
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z'
      && !(e.target && e.target.closest && e.target.closest('input, textarea, select'))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (state.settings.eraseStrokes.length) undo();
    }
  }, true);

  const img = $('#img-result');
  // Pinselspitze: Kreis in der Größe des Radierers unter dem Mauszeiger
  const cursor = document.createElement('div');
  cursor.className = 'brush-cursor erase';
  const moveCursor = (e) => {
    const f = eraseFraction(img, e);
    if (!f) return;
    const fx = f.fr.w / f.fr.tw, fy = f.fr.h / f.fr.th;
    const side = Math.max(f.dw * fx, f.dh * fy);
    const d = 2 * (Number(state.settings.eraseBrushSize) / 100) * side;
    const box = img.getBoundingClientRect();
    const cf = imageFractionClamped(img, e);
    cursor.style.width = cursor.style.height = `${d}px`;
    cursor.style.left = `${img.offsetLeft + (box.width - f.dw) / 2 + cf.x * f.dw}px`;
    cursor.style.top = `${img.offsetTop + (box.height - f.dh) / 2 + cf.y * f.dh}px`;
    state.eraseCursor = cursor;
    if (!cursor.isConnected) $('#erase-layer').append(cursor);
  };
  const hideCursor = () => {
    state.eraseCursor = null;
    cursor.remove();
  };

  let live = null; // { id } des radierenden Zeigers
  const down = new Set(); // gedrückte Zeiger im Ergebnis (zweiter Finger = Zoomen statt Radieren)
  img.addEventListener('pointerdown', (e) => {
    if (!state.erasePaint || e.button !== 0 || e.ctrlKey || e.metaKey) return;
    down.add(e.pointerId);
    if (down.size > 1) {
      if (live) { // zweiter Finger: angefangenen Strich verwerfen, es wird gezoomt
        live = null;
        state.eraseLive = null;
        renderEraseLayer();
      }
      return;
    }
    if (!imageFractionFromEvent(img, e)) return; // außerhalb des Bildes
    const f = eraseFraction(img, e);
    if (!f) return;
    e.preventDefault();
    try { img.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
    live = { id: e.pointerId };
    state.eraseLive = { r: round4(Number(state.settings.eraseBrushSize) / 100), p: [[round4(f.x), round4(f.y)]] };
    renderEraseLayer();
  });
  img.addEventListener('pointermove', (e) => {
    if (!state.erasePaint) return;
    if (e.pointerType !== 'touch') moveCursor(e);
    const st = state.eraseLive;
    if (!live || e.pointerId !== live.id || !st) return;
    const f = eraseFraction(img, e);
    if (!f) return;
    const gw = f.dw * (f.fr.w / f.fr.tw), gh = f.dh * (f.fr.h / f.fr.th);
    const last = st.p[st.p.length - 1];
    // ein Punkt je Viertel des Radius genügt (glatter Strich, kleine Einstellungen)
    if (Math.hypot((f.x - last[0]) * gw, (f.y - last[1]) * gh) / Math.max(gw, gh) < st.r * 0.25) return;
    st.p.push([round4(f.x), round4(f.y)]);
    const path = $('#erase-layer path.live');
    if (path && state.eraseGeo) path.setAttribute('d', strokePathD(st, state.eraseGeo));
    else renderEraseLayer();
  });
  const end = (e) => {
    down.delete(e.pointerId);
    if (!live || e.pointerId !== live.id) return;
    live = null;
    const st = state.eraseLive;
    state.eraseLive = null;
    if (st && state.erasePaint) setSetting('eraseStrokes', [...state.settings.eraseStrokes, st]);
    else renderEraseLayer();
  };
  img.addEventListener('pointerup', end);
  img.addEventListener('pointercancel', end);
  const forget = (e) => down.delete(e.pointerId);
  window.addEventListener('pointerup', forget);
  window.addEventListener('pointercancel', forget);
  img.addEventListener('pointerleave', (e) => { if (!live || e.pointerType === 'touch') hideCursor(); });
  syncEraseUi();
}

/* ------------------------------------------------------------------ */
/* Maßstab: Strecke oder Kreis im Original bemaßen, Ausgabe skalieren  */
/* ------------------------------------------------------------------ */

/**
 * Maßstab ein/aus. Solange es an ist, setzt die linke Maustaste (bzw. ein Finger) im Original die Strecke
 * bzw. die drei Kreispunkte oder verschiebt sie, statt die Ansicht zu verschieben; Klickpunkte und Pipette
 * ruhen. Nicht beim Vereinigen (das Ergebnis hat dann andere Maße).
 */
function setScaleTool(on) {
  on = !!on && !!state.source && !state.merge;
  if (!!state.scaleTool !== on) {
    state.scaleTool = on;
    state.scaleLive = null;
    state.scaleHover = null;
    document.body.classList.toggle('scale-tool', on);
    if (on) {
      setPerspEdit(false);
      setLightPaint(false);
      setErasePaint(false);
      armEyedrop(null, true);
      // am Handy ist das Original in „Geteilt“ zu niedrig für Strecke und Eingabe: nur das Original zeigen
      toolView(true, 'original');
    } else toolView(false);
    hideLoupe();
    updatePickUi();
    renderMarkers();
  }
  syncScaleUi();
}

const fmtMmDe = (v) => {
  const d = v >= 100 ? 1 : 2;
  return String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ',');
};

/** Stickdatei bestimmt die Größe: „Breite (mm)“ gilt dann für das gestickte Motiv, nicht für das Bild. */
const scaleUsesEmb = (s = state.settings) => embFormats(s) && !state.merge;

const isScaleCircle = (line) => !!line && line.kind === 'circle';

/**
 * Umkreis durch drei Punkte [[x, y], …] (beliebige, aber gleich skalierte Einheiten): { cx, cy, r } oder null,
 * wenn die Punkte (fast) auf einer Linie liegen.
 */
function circleThrough(p) {
  if (!p || p.length < 3) return null;
  const [[ax, ay], [bx, by], [cx, cy]] = p;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  const side = Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(cx - bx, cy - by), Math.hypot(ax - cx, ay - cy));
  // |d| = 4 × Dreiecksfläche: sehr flache Dreiecke ergeben riesige, unsichere Kreise
  if (!side || Math.abs(d) < side * side * 0.02) return null;
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
  const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  return { cx: ux, cy: uy, r: Math.hypot(ax - ux, ay - uy) };
}

/** Gemessene Größe in Pixeln eines Bildes w × h: Streckenlänge bzw. Kreisdurchmesser (null: kein Kreis). */
function scalePx(line, w, h) {
  if (isScaleCircle(line)) {
    const c = circleThrough(line.p.map(([x, y]) => [x * w, y * h]));
    return c ? 2 * c.r : null;
  }
  return Math.hypot((line.b[0] - line.a[0]) * w, (line.b[1] - line.a[1]) * h);
}

/**
 * Länge der Strecke bzw. Durchmesser des Kreises in der Ausgabe: { mm, emb } – emb: gemessen an der
 * Stickdatei. { pending, emb } solange die Stiche noch geplant werden, { flat } bei drei Punkten auf einer
 * Linie, null ohne Bild oder Maß (auch: Kreis mit weniger als drei Punkten).
 * Lasern: „Breite (mm)“ ist die Bildbreite, umgerechnet wird über die Pixel des (entzerrten) Bildes.
 * Sticken: die Stiche werden auf die Motivbreite gebracht (Faktor f im Stich-Worker) – gemessen wird deshalb
 * mit den gestickten mm je Ergebnis-Pixel.
 */
function scaleLineLength(line = state.scaleLive || state.settings.scaleLine, { plan = false } = {}) {
  const src = state.source;
  const s = state.settings;
  if (!src || !line || (isScaleCircle(line) && line.p.length < 3)) return null;
  // Entzerrung noch nicht angewendet (z. B. Historie-Eintrag geladen): Anteile gehören zum entzerrten Bild
  if (src.perspSig !== perspSig(s)) return { pending: true };
  if (scaleUsesEmb(s)) {
    const r = state.baseResult;
    if (!r || !resultIsCurrent(r)) return { pending: true, emb: true }; // neues Ergebnis folgt
    if (r.emb) {
      const key = embKey(s);
      const c = r.embCache;
      if (!c || c.key !== key) {
        if (r.embScaleFail === key) return { failed: true, emb: true };
        if (stitchPlanner.userCancelled) return { cancelled: true, emb: true };
        if (plan) requestScalePlan(r);
        return { pending: true, emb: true };
      }
      const px = scalePx(line, r.w, r.h);
      return px == null ? { flat: true } : { mm: px * r.emb.mmPerPx * c.f, emb: true };
    }
    // keine Stickdatei (leeres Ergebnis): wie beim Lasern über die Bildbreite messen
  }
  const W = src.bitmap.width, H = src.bitmap.height;
  const px = scalePx(line, W, H);
  return px == null ? { flat: true } : { mm: (px * Math.max(0.1, Number(s.widthMm) || 0)) / W, emb: false };
}

/**
 * Stiche für die Messung planen lassen – verzögert (Regler erzeugen viele Änderungen hintereinander) und nur
 * einmal je Stand: Scheitert die Planung, wird es für diesen Stand nicht erneut versucht.
 */
let scalePlanTimer = null;
function requestScalePlan(r) {
  clearTimeout(scalePlanTimer);
  scalePlanTimer = setTimeout(() => {
    const s = state.settings;
    if (state.baseResult !== r || !r.emb || !(state.scaleTool || state.checkTool) || stitchPlanner.userCancelled) return;
    const key = embKey(s);
    planStitches(r, s).then(() => {}, (err) => { if (!isCancelled(err)) r.embScaleFail = key; })
      .finally(() => { if (state.baseResult === r) { syncScaleUi(); syncCheckUi(); renderMarkers(); } });
  }, 300);
}

/** Beschriftung des Maßes: „25,4 mm“ bzw. „Ø 25,4 mm“. */
function scaleLabelText(line, len) {
  if (!len) return '';
  if (len.flat) return 'auf einer Linie';
  if (len.failed) return 'Stichplanung fehlgeschlagen';
  if (len.cancelled) return 'Stiche nicht geplant';
  if (len.pending) return '… mm';
  return `${isScaleCircle(line) ? 'Ø ' : ''}${fmtMmDe(len.mm)} mm`;
}

function syncScaleUi() {
  const btn = $('#btn-scale-tool');
  if (!btn) return;
  const s = state.settings;
  const line = state.scaleLive || s.scaleLine;
  const circle = state.scaleKind === 'circle';
  const on = !!state.scaleTool;
  document.body.classList.toggle('scale-circle', circle);
  btn.textContent = on ? 'Fertig' : 'Maßstab';
  btn.setAttribute('aria-pressed', String(on));
  btn.classList.toggle('btn-primary', on);
  btn.disabled = !state.source || !!state.merge;
  const quick = $('#btn-scale-quick');
  quick.hidden = !state.source || !!state.merge;
  quick.classList.toggle('active', on);
  quick.setAttribute('aria-pressed', String(on));
  quick.textContent = on ? 'Fertig' : 'Maßstab';
  for (const b of $$('#scale-kind button')) {
    const act = b.dataset.value === (circle ? 'circle' : 'line');
    b.classList.toggle('active', act);
    b.setAttribute('aria-pressed', String(act));
  }
  const len = line ? scaleLineLength(line, { plan: on }) : null;
  const what = isScaleCircle(line) ? 'Durchmesser' : 'Strecke';
  const pts = isScaleCircle(line) ? line.p.length : 0;
  const now = !line
    ? (on ? (circle ? 'Im Original drei Punkte auf den Rand eines Kreises setzen, dessen Durchmesser du kennst.' : 'Im Original eine Strecke ziehen, deren Maß du kennst.') : '')
    : isScaleCircle(line) && pts < 3 ? `Noch ${3 - pts} Punkt${pts === 2 ? '' : 'e'} auf den Kreisrand setzen.`
      : len && len.flat ? 'Die drei Punkte liegen fast auf einer Linie – weiter auseinander setzen.'
        : len && len.failed ? 'Die Stichplanung ist fehlgeschlagen – Maß der Stickdatei unbekannt.'
          : len && len.cancelled ? 'Stichplanung abgebrochen – „Skalieren“ plant neu.'
            : !len || len.pending ? `${what} wird berechnet …`
              : `${what} jetzt ${fmtMmDe(len.mm)} mm${len.emb ? ' (Stickdatei)' : ''}${line.fit ? ' · an Kante angepasst' : ''}`;
  $('#scale-info').textContent = state.merge ? 'Beim Vereinigen mit einem Historie-Eintrag nicht möglich.' : now;
  $('#scale-box').hidden = !on;
  fitPanesUnderBoxes();
  const done = !!s.scaleLine && !(len && (len.flat || len.failed));
  $('#scale-now').textContent = !line ? (circle ? '3 Punkte setzen' : 'Strecke ziehen')
    : done && len && !len.pending && !state.scaleLive ? now.replace(/^(Strecke|Durchmesser) jetzt /, (m, w) => (w === 'Durchmesser' ? 'Ø jetzt ' : 'jetzt '))
      : isScaleCircle(line) && pts < 3 ? `${pts}/3 Punkte` : now.replace(/^(Strecke|Durchmesser) jetzt /, 'jetzt ');
  $('#scale-now').textContent = $('#scale-now').textContent.replace(' · an Kante angepasst', ' · Kante ✓');
  const input = $('#scale-mm');
  if (document.activeElement !== input) input.value = s.scaleLine && s.scaleLine.mm ? String(s.scaleLine.mm) : '';
  input.disabled = !done;
  $('#scale-field-label').textContent = circle ? 'Soll Ø' : 'Soll';
  $('#btn-scale-apply').disabled = !done || !(Number(String(input.value).replace(',', '.')) > 0);
  $('#btn-scale-clear').disabled = !s.scaleLine;
  $('#btn-scale-clear').textContent = isScaleCircle(s.scaleLine) ? 'Kreis löschen' : 'Strecke löschen';
  // Beschriftung am Maß mitziehen
  const label = $('#marker-layer .scale-label');
  if (label && line) label.textContent = scaleLabelText(line, len);
}

/** Breite so setzen, dass Strecke bzw. Durchmesser das eingegebene Maß bekommt. */
async function applyScale() {
  const s = state.settings;
  const line = s.scaleLine;
  const target = Number(String($('#scale-mm').value).replace(',', '.'));
  if (!line || !(target > 0)) return;
  let len = scaleLineLength(line);
  const r = state.baseResult;
  if (len && (len.pending || len.cancelled) && len.emb && r && r.emb && resultIsCurrent(r)) {
    // „Skalieren“ ist ein neuer Auftrag: Stiche jetzt planen, auch nach einem Abbruch
    try {
      await planStitches(r, s);
    } catch (err) {
      if (!isCancelled(err)) r.embScaleFail = embKey(s);
    }
    if (state.settings !== s || s.scaleLine !== line) return; // inzwischen geändert
    len = scaleLineLength(line);
  }
  if (len && len.failed) {
    toast('Die Stichplanung ist fehlgeschlagen – das Maß der Stickdatei ist unbekannt.', true);
    return;
  }
  if (len && len.flat) {
    toast('Die drei Punkte liegen fast auf einer Linie – bitte weiter auseinander auf den Kreisrand setzen.', true);
    return;
  }
  if (!len || len.pending || len.cancelled) {
    toast(len && len.emb ? 'Die Stickdatei ist noch nicht berechnet – bitte kurz warten und noch einmal „Skalieren“ drücken.'
      : 'Das Bild wird noch vorbereitet – bitte kurz warten und noch einmal „Skalieren“ drücken.', true);
    return;
  }
  const circle = isScaleCircle(line);
  if (!(len.mm > 1e-6)) {
    toast(circle ? 'Der Kreis ist zu klein.' : 'Die Strecke ist zu kurz – bitte länger ziehen.', true);
    return;
  }
  const want = (Number(s.widthMm) * target) / len.mm;
  // Grenzen wie im Feld „Breite (mm)“
  const width = Math.min(2000, Math.max(1, Math.round(want * 100) / 100));
  setSetting('scaleLine', { ...line, mm: target });
  setSetting('widthMm', width);
  updateHeightField();
  const what = circle ? 'der Kreis hat jetzt' : 'die Strecke ist jetzt';
  if (width !== Math.round(want * 100) / 100) {
    toast(`Breite auf ${fmtMmDe(width)} mm begrenzt – für ${fmtMmDe(target)} mm wären ${fmtMmDe(want)} mm nötig.`, true);
  } else {
    toast(`Breite auf ${fmtMmDe(width)} mm gesetzt – ${what} ${circle ? `${fmtMmDe(target)} mm Durchmesser` : `${fmtMmDe(target)} mm lang`}${len.emb ? ' (gestickt)' : ''}.`);
  }
}

/* ---- Einrasten an Kanten (Maßstab und Maß prüfen) ---- */

/**
 * Graustufen eines Ausschnitts (sx, sy, sw, sh in Pixeln von drawable), verkleinert um k (≤ 1), auf Weiß
 * gelegt (durchsichtig = weiß): { g: Float32Array 0..1, w, h }.
 */
function readGrayFrom(drawable, sx, sy, sw, sh, k) {
  const w = Math.max(3, Math.ceil(sw * k)), h = Math.max(3, Math.ceil(sh * k));
  const cv = new OffscreenCanvas(w, h);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(drawable, sx, sy, w / k, h / k, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) / 255;
  return { g, w, h };
}

/** Bilinear gelesener Wert von a (w × h) an (u, v) – Pixelmitten liegen bei ganzen Zahlen. */
function bilinear(a, w, h, u, v) {
  u = Math.max(0, Math.min(w - 1.001, u));
  v = Math.max(0, Math.min(h - 1.001, v));
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, o = j * w + i;
  return (a[o] * (1 - fu) + a[o + 1] * fu) * (1 - fv) + (a[o + w] * (1 - fu) + a[o + w + 1] * fu) * fv;
}

/** Scheitel der Parabel durch (−1, a), (0, b), (1, c): Versatz in −0,5 … 0,5. */
const parabolaPeak = (a, b, c) => {
  const den = a - 2 * b + c;
  return den < 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * den))) : 0;
};

/** Kreis durch Punkte nach kleinsten Quadraten (Kåsa): [[x, y], …] → { cx, cy, r } oder null. */
function fitCircleLsq(pts) {
  const n = pts.length;
  if (n < 3) return null;
  let mx = 0, my = 0;
  for (const [x, y] of pts) { mx += x; my += y; }
  mx /= n; my /= n;
  let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, sz = 0, sxz = 0, syz = 0;
  for (const [X, Y] of pts) {
    const x = X - mx, y = Y - my, z = x * x + y * y;
    sxx += x * x; sxy += x * y; syy += y * y; sx += x; sy += y; sz += z; sxz += x * z; syz += y * z;
  }
  // [sxx sxy sx; sxy syy sy; sx sy n] · [D E F] = −[sxz syz sz]
  const m = [[sxx, sxy, sx, -sxz], [sxy, syy, sy, -syz], [sx, sy, n, -sz]];
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const q = m[r][c] / m[c][c];
      for (let k = c; k < 4; k++) m[r][k] -= q * m[c][k];
    }
  }
  const D = m[0][3] / m[0][0], E = m[1][3] / m[1][1], F = m[2][3] / m[2][2];
  const r2 = (D * D + E * E) / 4 - F;
  return r2 > 0 ? { cx: mx - D / 2, cy: my - E / 2, r: Math.sqrt(r2) } : null;
}

/**
 * Einrasten auf einer Bildquelle src = { W, H, read(x0, y0, w, h, k) → { g, w, h } } (Pixel der Quelle,
 * die den Anteilen 0..1 entsprechen), optional lineMaxPx (schmale Linien bis zu dieser Breite auf ihre Mitte).
 * reach: Suchradius in Quell-Pixeln. Alle Ein- und Ausgaben in Anteilen.
 */
function makeSnapper(src, reach) {
  const { W, H } = src;
  // Fenster um (X, Y) mit halber Breite half (Quell-Pixel), höchstens maxPx Pixel breit
  const windowAt = (X, Y, half, maxPx) => {
    const x0 = Math.max(0, Math.floor(X - half)), y0 = Math.max(0, Math.floor(Y - half));
    const x1 = Math.min(W, Math.ceil(X + half)), y1 = Math.min(H, Math.ceil(Y + half));
    if (x1 - x0 < 3 || y1 - y0 < 3) return null;
    const k = Math.min(1, maxPx / Math.max(x1 - x0, y1 - y0));
    const win = src.read(x0, y0, x1 - x0, y1 - y0, k);
    // Quell-Pixel ↔ Fenster-Koordinaten (Pixelmitten bei ganzen Zahlen)
    return { ...win, k, toU: (x) => (x - x0) * k - 0.5, toV: (y) => (y - y0) * k - 0.5, toX: (u) => x0 + (u + 0.5) / k, toY: (v) => y0 + (v + 0.5) / k };
  };
  // Profil entlang einer Richtung: stärkste Kante (größte Ableitung) nahe t = 0 bzw. tMid
  const edgeOnRay = (win, u0, v0, dx, dy, tFrom, tTo, tMid, sign = 0) => {
    const step = 0.5;
    const n = Math.floor((tTo - tFrom) / step) + 1;
    if (n < 5) return null;
    const g = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = tFrom + i * step; g[i] = bilinear(win.g, win.w, win.h, u0 + t * dx, v0 + t * dy); }
    let best = -1, bestScore = 0, sum = 0;
    const D = new Float32Array(n);
    const span = Math.max(1, (tTo - tFrom) / 2);
    for (let i = 1; i < n - 1; i++) {
      D[i] = g[i + 1] - g[i - 1]; // Änderung je Fenster-Pixel (Abstand 2 × 0,5)
      sum += Math.abs(D[i]);
      if (sign && Math.sign(D[i]) !== sign) continue;
      const t = tFrom + i * step;
      const score = Math.abs(D[i]) * (1 - 0.3 * Math.abs(t - tMid) / span);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 1) return null;
    const mag = Math.abs(D[best]);
    if (mag < 0.04 || mag < 3 * (sum / (n - 2))) return null; // keine deutliche Kante
    const a = best > 1 ? Math.abs(D[best - 1]) : mag, c = best < n - 2 ? Math.abs(D[best + 1]) : mag;
    return { t: tFrom + (best + parabolaPeak(a, mag, c)) * step, mag, sign: Math.sign(D[best]) };
  };
  // Schmale Linie (Umrisslinie, Strich im Ergebnis): Kante bei t mit Richtung sign (+: heller mit t) gehört zu
  // einer Linie, wenn die dunkle Seite nach höchstens src.lineMaxPx wieder hell wird – dann gilt ihre Mitte
  // (die Bahn des Lasers), sonst die Kante. Mitte = halbe Strecke zwischen den Durchgängen durch die halbe Helligkeit.
  const lineMid = (win, u0, v0, dx, dy, t, sign) => {
    if (!src.lineMaxPx || !sign) return t;
    const at = (q) => bilinear(win.g, win.w, win.h, u0 + q * dx, v0 + q * dy);
    const dir = -sign, maxW = src.lineMaxPx * win.k, step = 0.25;
    const bright = at(t - dir * 2);
    const prof = [];
    let dark = Infinity, darkI = 0, end = -1;
    for (let i = 0, q = -2; q <= maxW + 3; i++, q += step) {
      const v = at(t + dir * q);
      prof.push(v);
      if (v < dark) { dark = v; darkI = i; } else if (bright - dark >= 0.15 && v >= dark + 0.6 * (bright - dark)) { end = i; break; }
    }
    if (end < 0) return t; // breite Fläche, keine Linie
    const L = (bright + dark) / 2;
    const cross = (from, to, by) => { // erster Durchgang durch L zwischen den Indizes
      for (let i = from; by > 0 ? i < to : i > to; i += by) {
        const a = prof[i], b = prof[i + by];
        if ((a - L) * (b - L) <= 0 && a !== b) return i + by * ((a - L) / (a - b));
      }
      return null;
    };
    const c1 = cross(darkI, 0, -1), c2 = cross(darkI, end, 1);
    if (c1 == null || c2 == null || (c2 - c1) * step > maxW) return t;
    return t + dir * (-2 + ((c1 + c2) / 2) * step);
  };
  return {
    /** Punkt an die stärkste Kante im Umkreis setzen: [x, y] oder null. */
    point([fx, fy]) {
      const X = fx * W, Y = fy * H;
      const win = windowAt(X, Y, reach + 3, 256);
      if (!win) return null;
      const { g, w, h } = win;
      const mag = new Float32Array(w * h), gxA = new Float32Array(w * h), gyA = new Float32Array(w * h);
      const u0 = win.toU(X), v0 = win.toV(Y), R = reach * win.k;
      let best = -1, bestScore = 0, sum = 0, cnt = 0;
      for (let j = 1; j < h - 1; j++) {
        for (let i = 1; i < w - 1; i++) {
          const o = j * w + i;
          const gx = (g[o - w + 1] + 2 * g[o + 1] + g[o + w + 1] - g[o - w - 1] - 2 * g[o - 1] - g[o + w - 1]) / 8;
          const gy = (g[o + w - 1] + 2 * g[o + w] + g[o + w + 1] - g[o - w - 1] - 2 * g[o - w] - g[o - w + 1]) / 8;
          const m = Math.hypot(gx, gy);
          mag[o] = m; gxA[o] = gx; gyA[o] = gy;
          sum += m; cnt++;
          const d = Math.hypot(i - u0, j - v0);
          if (d > R) continue;
          const score = m * (1 - 0.35 * d / Math.max(1, R));
          if (score > bestScore) { bestScore = score; best = o; }
        }
      }
      if (best < 0 || mag[best] < 0.04 || mag[best] < 2.5 * (sum / cnt)) return null;
      const i = best % w, j = (best - i) / w, m = mag[best];
      const dx = gxA[best] / m, dy = gyA[best] / m;
      const off = parabolaPeak(bilinear(mag, w, h, i - dx, j - dy), m, bilinear(mag, w, h, i + dx, j + dy));
      const t = lineMid(win, i, j, dx, dy, off, 1); // (dx, dy) zeigt zur hellen Seite
      return [win.toX(i + t * dx) / W, win.toY(j + t * dy) / H];
    },
    /**
     * Kantenpunkte quer zu einer Linie: samples [{ x, y, nx, ny }] in Quell-Pixeln (n: Suchrichtung, Länge 1).
     * Ergebnis: [{ x, y, t (Versatz entlang n), sign }] für die Proben mit deutlicher Kante.
     */
    across(samples) {
      const out = [];
      for (const { x: X, y: Y, nx, ny } of samples) {
        const win = windowAt(X, Y, reach + 3, 256);
        if (!win) continue;
        const R = reach * win.k;
        const e = edgeOnRay(win, win.toU(X), win.toV(Y), nx, ny, -R, R, 0);
        if (e) out.push({ x: X + (e.t / win.k) * nx, y: Y + (e.t / win.k) * ny, t: e.t / win.k, sign: e.sign });
      }
      return out;
    },
    /** Punkt nur entlang einer Richtung (Anteile) an die nächste Kante schieben: [x, y] oder null. */
    along([fx, fy], [ddx, ddy]) {
      let dx = ddx * W, dy = ddy * H;
      const len = Math.hypot(dx, dy);
      if (!len) return null;
      dx /= len; dy /= len;
      const X = fx * W, Y = fy * H;
      const win = windowAt(X, Y, reach + 3, 256);
      if (!win) return null;
      const R = reach * win.k;
      const u0 = win.toU(X), v0 = win.toV(Y);
      const e = edgeOnRay(win, u0, v0, dx, dy, -R, R, 0);
      if (!e) return null;
      const t = lineMid(win, u0, v0, dx, dy, e.t, e.sign);
      return [(X + (t / win.k) * dx) / W, (Y + (t / win.k) * dy) / H];
    },
    /**
     * Kreis durch drei Punkte (Anteile) an die Kante anpassen: tastet den Rand ringsum ab und legt einen
     * Kreis durch die Kantenpunkte. Ergebnis: die drei Punkte auf dem angepassten Kreis (gleiche Winkel)
     * und die Zahl der Kantenpunkte, oder null.
     */
    fit(points) {
      const P = points.map(([x, y]) => [x * W, y * H]);
      const c0 = circleThrough(P);
      if (!c0) return null;
      const margin = Math.max(0.25 * c0.r, reach, 4);
      const win = windowAt(c0.cx, c0.cy, c0.r + margin + 2, 1200);
      if (!win) return null;
      const N = 96;
      const sample = (c, m, sign) => {
        const cu = win.toU(c.cx), cv = win.toV(c.cy), r = c.r * win.k, mw = m * win.k;
        const out = [];
        for (let a = 0; a < N; a++) {
          const th = (a / N) * 2 * Math.PI, dx = Math.cos(th), dy = Math.sin(th);
          const e = edgeOnRay(win, cu, cv, dx, dy, Math.max(0.5, r - mw), r + mw, r, sign);
          if (!e) continue;
          const t = lineMid(win, cu, cv, dx, dy, e.t, e.sign);
          // Linie: Innen- und Außenkante führen zur selben Mitte – Richtung zählt dann nicht
          out.push({ u: cu + t * dx, v: cv + t * dy, sign: t !== e.t ? 0 : e.sign });
        }
        return out;
      };
      const solve = (pts) => {
        let use = pts.map((p) => [p.u, p.v]);
        let c = fitCircleLsq(use);
        for (let it = 0; c && it < 2; it++) { // Ausreißer (Kerben, Schrift am Rand) entfernen
          const res = use.map(([u, v]) => Math.abs(Math.hypot(u - c.cx, v - c.cy) - c.r));
          const med = [...res].sort((a, b) => a - b)[res.length >> 1];
          const keep = use.filter((_, i) => res[i] <= Math.max(2.5 * med, 0.75));
          if (keep.length === use.length || keep.length < 12) break;
          use = keep;
          c = fitCircleLsq(use);
        }
        return c && { cx: win.toX(c.cx), cy: win.toY(c.cy), r: c.r / win.k, n: use.length };
      };
      const minPts = Math.max(12, N / 4);
      // je Richtung: Kreis durch die Kanten, dann zweiter Durchgang eng um den gefundenen Kreis
      const fitSign = (sign) => {
        let pts = sample(c0, margin, sign);
        if (!sign) pts = pts.filter((p) => !p.sign);
        if (pts.length < minPts) return null;
        let c = solve(pts);
        if (!c) return null;
        let pts2 = sample(c, Math.max(3, 0.06 * c.r), sign);
        if (!sign) pts2 = pts2.filter((p) => !p.sign);
        if (pts2.length >= minPts) c = solve(pts2) || c;
        return c;
      };
      // Dunkler (s = −1) bzw. heller (s = +1) Rand vor der Außenkante: je Strahl vom Mittelpunkt von c die Außenkante
      // (Richtung −s) und davor die stärkste Kante in Richtung s. Ist das Band dazwischen deutlich dunkler bzw. heller
      // als die Fläche innen, ist es ein Rand (Seitenkante, Brandkante, Schatten) und seine Innenkante gilt, sonst die
      // Außenkante. Helle Streifen in Maserung oder Schrift bestehen die Prüfung nicht: dort ist das Band wie die Fläche.
      const rimCircle = (c, s) => {
        const cu = win.toU(c.cx), cv = win.toV(c.cy), r = c.r * win.k;
        const at = (q, dx, dy) => bilinear(win.g, win.w, win.h, cu + q * dx, cv + q * dy);
        const sorted = (q0, q1, dx, dy) => {
          const out = [];
          for (let q = q0; q <= q1; q += 0.5) out.push(at(q, dx, dy));
          return out.sort((x, y) => x - y);
        };
        const pts = [];
        let rims = 0;
        for (let a = 0; a < N; a++) {
          const th = (a / N) * 2 * Math.PI, dx = Math.cos(th), dy = Math.sin(th);
          const eo = edgeOnRay(win, cu, cv, dx, dy, r - Math.max(3, 0.03 * r), r + Math.max(3, 0.03 * r), r, -s);
          if (!eo) continue;
          let t = eo.t;
          const ei = edgeOnRay(win, cu, cv, dx, dy, Math.max(0.5, eo.t - 0.085 * r), eo.t - 1, eo.t, s);
          if (ei && eo.t - ei.t >= 1.5) {
            const face = sorted(Math.max(0, ei.t - 0.15 * r), ei.t - 2, dx, dy), band = sorted(ei.t + 0.5, eo.t - 0.5, dx, dy);
            if (face.length && band.length && s * (band[Math.floor(band.length * (s < 0 ? 0.75 : 0.25))] - face[face.length >> 1]) >= 0.04) {
              t = ei.t;
              rims++;
            }
          }
          pts.push({ u: cu + t * dx, v: cv + t * dy });
        }
        if (rims < 4 || pts.length < minPts) return null;
        return solve(pts);
      };
      const all = sample(c0, margin, 0);
      const onLine = all.filter((p) => !p.sign).length;
      let c;
      if (onLine * 2 > all.length) c = fitSign(0); // schmale Linie: ihre Mitte
      else {
        // Nur Kanten derselben Richtung (hell → dunkel bzw. umgekehrt) – andere sind Schrift oder Struktur:
        // die häufigere Richtung.
        const major = Math.sign(all.reduce((s, p) => s + p.sign, 0)) || 1;
        c = fitSign(major);
        if (!c) c = fitSign(-major);
        else {
          // Bei Fotos liegt um die Oberseite oft ein schmaler dunkler Rand (Seitenkante, Brandkante, Schatten),
          // je nach Blickwinkel unterschiedlich breit. Die häufigere Richtung ist dann oft Rand → Hintergrund,
          // und dieser äußere Umriss ist nicht rund. Wo knapp innerhalb (bis 8,5 %) ein solcher Rand liegt, gilt
          // seine Innenkante (Oberseite → Rand), sonst die Außenkante; durch diese Punkte geht der neue Kreis.
          const rc = rimCircle(c, -major);
          if (rc && rc.r < c.r && Math.hypot(c.cx - rc.cx, c.cy - rc.cy) < 0.05 * c.r && c.r - rc.r < 0.085 * c.r) c = rc;
        }
      }
      if (!c) return null;
      if (Math.abs(c.r - c0.r) > 0.35 * c0.r || Math.hypot(c.cx - c0.cx, c.cy - c0.cy) > 0.35 * c0.r) return null;
      const p = P.map(([x, y]) => {
        const th = Math.atan2(y - c.cy, x - c.cx);
        return [(c.cx + c.r * Math.cos(th)) / W, (c.cy + c.r * Math.sin(th)) / H];
      });
      return { p, n: c.n };
    },
  };
}

/** Bildquelle fürs Einrasten im Original: das Arbeitsbild (so wie es umgewandelt wird). */
function originalSnapSource() {
  const bmp = state.lastLitBase || state.lastViewBase || (state.source && state.source.bitmap);
  if (!bmp || !bmp.width) return null;
  return { W: bmp.width, H: bmp.height, read: (x0, y0, w, h, k) => readGrayFrom(bmp, x0, y0, w, h, k) };
}

/** Bildquelle fürs Einrasten beim Ecken anpassen: das unveränderte Foto in voller Auflösung. */
function rawSnapSource() {
  const bmp = state.source && state.source.raw && state.source.raw.bitmap;
  if (!bmp || !bmp.width) return null;
  return { W: bmp.width, H: bmp.height, read: (x0, y0, w, h, k) => readGrayFrom(bmp, x0, y0, w, h, k) };
}

/**
 * Ecken (Verzerrung korrigieren) an die Kanten der Fläche anpassen. Je Seite werden Proben entlang der
 * Kante senkrecht nach der stärksten Kante abgesucht (wie beim Maßstab, volle Auflösung), durch die Treffer
 * der vorherrschenden Richtung geht eine Gerade (Ausreißer wie Schrift am Rand fallen heraus), die Ecken
 * sind die Schnittpunkte. Beim Zylinder: Seiten links/rechts als Gerade, die Ecken rücken darauf entlang der
 * Seite an die gebogene Kante; die Mitten oben/unten rücken senkrecht auf die gebogene Kante.
 * pts: sechs Punkte (Anteile). only: Index des gezogenen Punkts (nur der wird angepasst) oder null (alle).
 * reach: Suchweite in Foto-Pixeln. Ergebnis: { pts, n (angepasste Punkte) } oder null.
 * Läuft bewusst im UI-Thread (Ausnahme zu „Rechenintensives nie im UI-Thread“): es liest nur ~80 kleine
 * Fenster (je höchstens 256 × 256 px) statt des ganzen Fotos – gemessen ~25 ms bei 10 MP, unabhängig
 * von der Fotogröße, und nur nach der Erkennung bzw. beim Loslassen einer Ecke.
 */
function refinePerspPoints(pts, only = null, reach = 0) {
  const src = rawSnapSource();
  if (!src || !Perspective.valid(pts)) return null;
  const { W, H } = src, s = state.settings, cyl = s.perspShape === 'cylinder';
  const P = pts.map((p) => ({ x: p.x * W, y: p.y * H }));
  const map = Perspective.mapper(P, { shape: s.perspShape, arc: s.perspArc });
  if (!map) return null;
  reach = reach || Math.max(6, Math.hypot(W, H) * 0.006);
  const sn = makeSnapper(src, reach);
  // Seiten als Kurven: oben, rechts, unten, links (Laufrichtung wie die Ecken)
  const sides = [(t) => map(t, 0), (t) => map(1, t), (t) => map(1 - t, 1), (t) => map(0, 1 - t)];
  const edgesOn = (k, t0, t1, n) => {
    const f = sides[k], samples = [];
    for (let i = 0; i < n; i++) {
      const t = t0 + ((t1 - t0) * (i + 0.5)) / n;
      const a = f(t - 0.01), b = f(t + 0.01), c = f(t);
      if (!a || !b || !c) continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!len) continue;
      samples.push({ x: c.x, y: c.y, nx: -(b.y - a.y) / len, ny: (b.x - a.x) / len });
    }
    const hits = sn.across(samples);
    // nur Kanten der vorherrschenden Richtung (Fläche ↔ Hintergrund), nicht Schrift oder Struktur
    const sign = Math.sign(hits.reduce((acc, h) => acc + h.sign, 0)) || 1;
    return hits.filter((h) => h.sign === sign);
  };
  const lineOf = (hits, min) => {
    let use = hits;
    if (use.length < min) return null;
    let L = Perspective.fitLine(use);
    for (let it = 0; it < 2; it++) {
      const res = use.map((p) => Math.abs((p.x - L.p.x) * L.d.y - (p.y - L.p.y) * L.d.x));
      const med = [...res].sort((a, b) => a - b)[res.length >> 1];
      const keep = use.filter((_, i) => res[i] <= Math.max(2.5 * med, 0.75));
      if (keep.length === use.length || keep.length < min) break;
      use = keep;
      L = Perspective.fitLine(use);
    }
    return L;
  };
  const out = P.map((p) => ({ ...p }));
  const moved = new Set();
  let n = 0;
  const accept = (i, q) => {
    if (!q || Math.hypot(q.x - P[i].x, q.y - P[i].y) > 2.5 * reach) return;
    out[i] = q;
    moved.add(i);
    n++;
  };
  const want = (i) => only == null || only === i;
  if (!cyl) {
    const lines = [0, 1, 2, 3].map((k) => (want(k) || want((k + 1) % 4) ? lineOf(edgesOn(k, 0.12, 0.88, 20), 6) : null));
    // Ecke i = Schnittpunkt der Seite davor und der Seite danach
    for (let i = 0; i < 4; i++) {
      const a = lines[(i + 3) % 4], b = lines[i];
      if (want(i) && a && b) accept(i, Perspective.intersect(a, b));
    }
  } else {
    const left = want(0) || want(3) ? lineOf(edgesOn(3, 0.12, 0.88, 16), 6) : null;
    const right = want(1) || want(2) ? lineOf(edgesOn(1, 0.12, 0.88, 16), 6) : null;
    // Ecke: auf die Seitengerade legen und entlang der Seite an die gebogene Kante schieben
    // (dort endet die Seite – unabhängig davon, wie stark die Kante gebogen ist)
    const onSide = (i, L) => {
      if (!want(i) || !L) return;
      const t = (P[i].x - L.p.x) * L.d.x + (P[i].y - L.p.y) * L.d.y;
      const q = { x: L.p.x + L.d.x * t, y: L.p.y + L.d.y * t };
      const [hit] = sn.across([{ x: q.x, y: q.y, nx: L.d.x, ny: L.d.y }]);
      if (hit) accept(i, { x: hit.x, y: hit.y });
    };
    onSide(0, left); onSide(3, left); onSide(1, right); onSide(2, right);
    // Mitten: senkrecht auf die Kante (Mittel dreier Proben um die Mitte)
    for (const [i, k] of [[Perspective.MT, 0], [Perspective.MB, 2]]) {
      if (!want(i)) continue;
      const hits = edgesOn(k, 0.44, 0.56, 3);
      if (hits.length < 2) continue;
      const f = sides[k], a = f(0.49), b = f(0.51);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const off = hits.reduce((acc, h) => acc + h.t, 0) / hits.length;
      accept(i, { x: P[i].x - ((b.y - a.y) / len) * off, y: P[i].y + ((b.x - a.x) / len) * off });
    }
    // nicht selbst angepasste Mitten wandern halb mit den Ecken ihrer Kante (wie beim Ziehen),
    // sonst änderte das Einrasten die Biegung der Kante
    for (const [m, a, b] of [[Perspective.MT, 0, 1], [Perspective.MB, 3, 2]]) {
      if (moved.has(m)) continue;
      out[m] = {
        x: P[m].x + ((out[a].x - P[a].x) + (out[b].x - P[b].x)) / 2,
        y: P[m].y + ((out[a].y - P[a].y) + (out[b].y - P[b].y)) / 2,
      };
    }
  }
  if (!n) return null;
  let res = out.map((p) => ({ x: round4(p.x / W), y: round4(p.y / H) }));
  if (!cyl) res = Perspective.withMids(res).map((p) => ({ x: round4(p.x), y: round4(p.y) }));
  return { pts: res, n };
}

/** Ergebnis in voller Größe gerendert (SVG scharf statt der kleinen Vorschau) – je Vorschau-Adresse einmal. */
const resultSnap = { url: null, canvas: null, c: 1 };
function resultSnapSource() {
  const img = $('#img-result');
  const fr = eraseFrame();
  if (!fr || !img.src || !img.naturalWidth) return null;
  if (resultSnap.url !== img.src) {
    const url = img.src;
    resultSnap.url = url;
    resultSnap.canvas = null;
    const im = new Image();
    im.src = url;
    im.decode().then(() => {
      if (resultSnap.url !== url) return;
      const c = Math.min(1, 4096 / Math.max(fr.tw, fr.th));
      const cw = Math.max(1, Math.round(fr.tw * c)), ch = Math.max(1, Math.round(fr.th * c));
      const cv = new OffscreenCanvas(cw, ch);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(im, 0, 0, cw, ch);
      resultSnap.canvas = cv;
      resultSnap.c = cw / fr.tw;
    }).catch(() => {});
    return null;
  }
  if (!resultSnap.canvas) return null;
  const cv = resultSnap.canvas, c = resultSnap.c;
  // Anteile gelten ohne Rand der Umrisslinie: Quell-Pixel x ↔ Leinwand (pad + x) · c
  // lineMaxPx: Striche bis 12 Leinwand-Pixel (Umrisslinie 2 px, Konturstriche) werden auf ihre Mitte eingerastet
  return { W: fr.w, H: fr.h, lineMaxPx: 12 / c, read: (x0, y0, w, h, k) => readGrayFrom(cv, (fr.pad + x0) * c, (fr.pad + y0) * c, w * c, h * c, k / c) };
}

/**
 * Strecke bzw. Kreis mit Griffen und Maß zeichnen. geo: Lage des Bildes in der Ebene (ox, oy, dw, dh),
 * line: das Maß (Anteile), hover: Mauszeiger als Vorschau des dritten Kreispunkts.
 */
function renderScaleLine(layer, geo, line = state.scaleLive || state.settings.scaleLine, hover = state.scaleHover) {
  if (!line) return;
  const NS = 'http://www.w3.org/2000/svg';
  const scr = ([x, y]) => [geo.ox + x * geo.dw, geo.oy + y * geo.dh];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'scale-line');
  const addPath = (d, cls = '') => {
    for (const part of ['halo', 'main']) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('class', `${part} ${cls}`.trim());
      path.setAttribute('d', d);
      svg.append(path);
    }
  };
  const f1 = (v) => v.toFixed(1);
  let handles, labelAt;
  if (isScaleCircle(line)) {
    handles = line.p.map(scr);
    // unfertig: Vorschau mit dem Mauszeiger als drittem Punkt
    const pts = handles.length === 2 && hover ? [...handles, scr(hover)] : handles;
    const c = circleThrough(pts);
    if (c) {
      const { cx, cy, r } = c;
      addPath(`M${f1(cx - r)} ${f1(cy)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0`, handles.length < 3 ? 'preview' : line.fit ? 'fit' : '');
      addPath(`M${f1(cx - r)} ${f1(cy)}L${f1(cx + r)} ${f1(cy)}`, 'dia'); // Durchmesser
      addPath(`M${f1(cx - 6)} ${f1(cy)}h12M${f1(cx)} ${f1(cy - 6)}v12`); // Mittelpunkt
      labelAt = [cx, cy - Math.min(r * 0.5, 22) - 2];
    } else if (handles.length === 2) {
      addPath(`M${f1(handles[0][0])} ${f1(handles[0][1])}L${f1(handles[1][0])} ${f1(handles[1][1])}`, 'preview');
    }
  } else {
    const [ax, ay] = scr(line.a), [bx, by] = scr(line.b);
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / len, ny = (bx - ax) / len; // Senkrechte für die Endstriche
    addPath(`M${f1(ax)} ${f1(ay)}L${f1(bx)} ${f1(by)}`
      + [[ax, ay], [bx, by]].map(([x, y]) => `M${f1(x - nx * 9)} ${f1(y - ny * 9)}l${f1(nx * 18)} ${f1(ny * 18)}`).join(''));
    handles = [[ax, ay], [bx, by]];
    // neben die Mitte, auf der Seite der Senkrechten, die nach oben zeigt
    const side = ny <= 0 ? 1 : -1;
    labelAt = [(ax + bx) / 2 + nx * 16 * side, (ay + by) / 2 + ny * 16 * side];
  }
  layer.append(svg);
  const keys = isScaleCircle(line) ? line.p.map((_, i) => i) : ['a', 'b'];
  const snapped = new Set(line.fit ? keys : line.snapped || []);
  handles.forEach(([x, y], i) => {
    const h = document.createElement('div');
    h.className = `scale-end${snapped.has(keys[i]) ? ' snapped' : ''}`;
    h.style.left = `${x}px`;
    h.style.top = `${y}px`;
    layer.append(h);
  });
  const len = scaleLineLength(line);
  if (labelAt && len) {
    const label = document.createElement('div');
    label.className = 'scale-label';
    label.style.left = `${labelAt[0]}px`;
    label.style.top = `${labelAt[1]}px`;
    label.textContent = scaleLabelText(line, len);
    layer.append(label);
  }
}

/**
 * Bedienung eines Messwerkzeugs (Strecke ziehen bzw. drei Kreispunkte setzen, Griffe verschieben) auf
 * einem Vorschaubild. Gemeinsam für den Maßstab im Original und „Maß prüfen“ im Ergebnis; o:
 *  img, active(), kind() → 'line' | 'circle', frac(e) → { x, y, dw, dh } (Anteile, auf das Bild begrenzt;
 *  dw/dh: Bildschirmgröße des Bildes), inside(e), committed(), commit(line, { fresh }), live/setLive,
 *  hover/setHover, redraw(), loupe(e, dragging) (optional; Maus immer, Finger/Stift nur beim Ziehen), snapSource() → Bildquelle fürs Einrasten oder null.
 * Einrasten (state.snapEdges, Alt hält es an): Kreispunkte an die nächste Kante, Strecken-Enden entlang der
 * Strecke (Kante zu Kante wie ein Messschieber); ein fertiger Kreis wird an die Kante ringsum angepasst.
 */
/**
 * Esc gehört zuerst offenen Popups und Eingabefeldern (Farbwähler, Preset-Name …) – erst danach beendet es
 * ein Messwerkzeug. Ausnahme: das Sollmaß-Feld des Maßstabs.
 */
function escOwnedElsewhere(e) {
  if (ColorPop.input) return true;
  const t = e.target;
  return !!(t && t.closest && t.id !== 'scale-mm' && t.closest('input, textarea, select, [contenteditable="true"]'));
}

function bindMeasureTool(o) {
  const { img } = o;
  const r4 = (v) => Math.round(v * 10000) / 10000;
  const pt = (f) => [r4(f.x), r4(f.y)];
  const building = () => { const l = o.live(); return l && isScaleCircle(l) && l.p.length < 3 ? l : null; };
  // Griff unter dem Zeiger: 'a'/'b' (Strecke), 0–2 (Kreispunkt) oder null – in Bildschirm-Pixeln gemessen
  const handleAt = (line, f, touch) => {
    if (!line) return null;
    const reach = touch ? 22 : 12;
    const list = isScaleCircle(line) ? line.p.map((p, i) => [i, p]) : [['a', line.a], ['b', line.b]];
    let best = null, bestD = reach;
    for (const [k, p] of list) {
      const dd = Math.hypot((f.x - p[0]) * f.dw, (f.y - p[1]) * f.dh);
      if (dd <= bestD) { best = k; bestD = dd; }
    }
    return best;
  };
  const getP = (line, k) => (typeof k === 'number' ? line.p[k] : line[k]);
  const setP = (line, k, p) => { if (typeof k === 'number') line.p[k] = p; else line[k] = p; };
  const copy = (line) => (isScaleCircle(line) ? { ...line, p: line.p.map((p) => [...p]) } : { ...line, a: [...line.a], b: [...line.b], snapped: [...(line.snapped || [])] });
  // Einrasten: Snapper für diesen Zeiger (Suchradius 10 bzw. 16 Bildschirm-Pixel) oder null
  const snapper = (e, f) => {
    if (!state.snapEdges || e.altKey || !f) return null;
    const src = o.snapSource && o.snapSource();
    return src ? makeSnapper(src, ((e.pointerType === 'touch' ? 16 : 10) * src.W) / Math.max(1, f.dw)) : null;
  };
  const markSnap = (line, k, on) => {
    if (isScaleCircle(line)) return;
    const set = new Set(line.snapped || []);
    if (on) set.add(k); else set.delete(k);
    line.snapped = [...set];
  };
  const snapPoint = (sn, p) => (sn && sn.point(p)) || null;
  const r4p = (p) => [r4(p[0]), r4(p[1])];
  // Kreis an die Kante anpassen (sonst bleiben die drei Punkte, wie sie sind)
  const fitCircle = (sn, line) => {
    delete line.fit;
    const res = sn && sn.fit(line.p);
    if (res) { line.p = res.p.map(r4p); line.fit = res.n; }
  };
  // Shift (nur Strecke): auf waagerecht, senkrecht oder 45° einrasten (Länge bleibt)
  const snap = (p, q, f) => {
    const vx = (p[0] - q[0]) * f.dw, vy = (p[1] - q[1]) * f.dh;
    const len = Math.hypot(vx, vy);
    if (!len) return p;
    const ang = Math.round(Math.atan2(vy, vx) / (Math.PI / 4)) * (Math.PI / 4);
    const x = q[0] + (Math.cos(ang) * len) / f.dw, y = q[1] + (Math.sin(ang) * len) / f.dh;
    return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
  };

  // { id, key: Griff, fresh: neue Strecke, adding: neuer Kreispunkt }
  let drag = null;
  const down = new Set(); // gedrückte Zeiger (zweiter Finger = Zoomen statt Ziehen)
  img.addEventListener('pointerdown', (e) => {
    if (!o.active() || e.button !== 0 || e.ctrlKey || e.metaKey) return;
    down.add(e.pointerId);
    if (down.size > 1) {
      if (drag) { // zweiter Finger: Ziehen verwerfen, es wird gezoomt
        drag = null;
        if (o.loupe) hideLoupe();
        if (!building()) o.setLive(null);
        o.redraw();
      }
      return;
    }
    const f = o.frac(e);
    if (!f) return;
    const b = building();
    const committed = o.committed();
    const key = handleAt(b || committed, f, e.pointerType === 'touch');
    if (key == null && !o.inside(e)) return; // außerhalb des Bildes
    e.preventDefault();
    try { img.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
    const prevMm = committed ? committed.mm : null;
    const sn = snapper(e, f);
    if (key != null) { // vorhandenen Punkt verschieben
      drag = { id: e.pointerId, key };
      if (!b) o.setLive(copy(committed));
      delete o.live().fit;
    } else if (o.kind() === 'circle') { // Kreispunkt setzen (mit dem dritten fertig)
      const live = b || { kind: 'circle', p: [], mm: prevMm };
      live.p.push(r4p(snapPoint(sn, [f.x, f.y]) || pt(f)));
      o.setLive(live);
      drag = { id: e.pointerId, key: live.p.length - 1, adding: true };
    } else { // neue Strecke: Anfang wird beim Loslassen entlang der Strecke eingerastet
      drag = { id: e.pointerId, key: 'b', fresh: true, rawA: pt(f) };
      o.setLive({ a: pt(f), b: pt(f), mm: prevMm, snapped: [] });
    }
    o.redraw();
    if (o.loupe && e.pointerType !== 'mouse') o.loupe(e, true); // Finger verdeckt den Punkt
  });
  img.addEventListener('pointermove', (e) => {
    if (!o.active()) return;
    if (o.loupe) o.loupe(e, !!drag && e.pointerId === drag.id);
    const f = o.frac(e);
    const live = o.live();
    if (!drag || e.pointerId !== drag.id) {
      if (!f) return;
      const b = building();
      img.style.cursor = handleAt(b || o.committed(), f, e.pointerType === 'touch') != null ? 'move' : '';
      if (b && b.p.length === 2) { // Vorschau des Kreises mit dem Zeiger als drittem Punkt
        o.setHover([f.x, f.y]);
        o.redraw();
      }
      return;
    }
    if (!f || !live) return;
    let p = [f.x, f.y];
    const sn = snapper(e, f);
    if (isScaleCircle(live)) {
      p = snapPoint(sn, p) || p;
    } else {
      const other = drag.rawA || getP(live, drag.key === 'a' ? 'b' : 'a');
      if (e.shiftKey) p = snap(p, other, f);
      const q = sn && sn.along(p, [p[0] - other[0], p[1] - other[1]]);
      markSnap(live, drag.key, !!q);
      if (q) p = q;
    }
    setP(live, drag.key, r4p(p));
    o.redraw();
  });
  const end = (e) => {
    down.delete(e.pointerId);
    if (!drag || e.pointerId !== drag.id) return;
    if (o.loupe && e.pointerType !== 'mouse') hideLoupe();
    const { fresh, adding, rawA } = drag;
    drag = null;
    const live = o.live();
    if (!live || !o.active()) { o.setLive(null); o.redraw(); return; }
    const f0 = o.frac(e);
    const sn = snapper(e, f0);
    if (isScaleCircle(live)) {
      if (live.p.length < 3) { o.redraw(); return; } // weitere Punkte folgen
      fitCircle(sn, live);
      o.setLive(null);
      o.setHover(null);
      o.commit(live, { fresh: !!adding });
      return;
    }
    // Anfang einer neuen Strecke jetzt, wo die Richtung feststeht, entlang der Strecke einrasten
    if (rawA && sn) {
      const q = sn.along(rawA, [live.b[0] - rawA[0], live.b[1] - rawA[1]]);
      markSnap(live, 'a', !!q);
      if (q) live.a = r4p(q);
    }
    o.setLive(null);
    const f = o.frac(e);
    // nur geklickt (kaum gezogen): keine neue Strecke
    const tiny = !f || Math.hypot((live.b[0] - live.a[0]) * f.dw, (live.b[1] - live.a[1]) * f.dh) < 4;
    if (!tiny) o.commit(live, { fresh: !!fresh });
    else o.redraw();
  };
  img.addEventListener('pointerup', end);
  img.addEventListener('pointercancel', end);
  const forget = (e) => down.delete(e.pointerId);
  window.addEventListener('pointerup', forget);
  window.addEventListener('pointercancel', forget);
  img.addEventListener('pointerleave', () => {
    if (!o.active()) return;
    if (o.loupe) hideLoupe();
    if (o.hover()) { o.setHover(null); o.redraw(); }
  });
}

function bindScale() {
  const toggle = () => {
    setScaleTool(!state.scaleTool);
    if (state.scaleTool && state.settings.scaleLine) $('#scale-mm').focus();
  };
  $('#btn-scale-tool').addEventListener('click', toggle);
  $('#btn-scale-quick').addEventListener('click', toggle);
  $('#btn-scale-apply').addEventListener('click', () => { applyScale(); });
  $('#btn-scale-clear').addEventListener('click', () => setSetting('scaleLine', null));
  // Art wechseln: ein Maß der anderen Art passt nicht mehr dazu
  for (const b of $$('#scale-kind button')) {
    b.addEventListener('click', () => {
      const kind = b.dataset.value;
      if (state.scaleKind === kind) return;
      state.scaleKind = kind;
      state.scaleLive = null;
      state.scaleHover = null;
      const cur = state.settings.scaleLine;
      if (cur && (isScaleCircle(cur) !== (kind === 'circle'))) setSetting('scaleLine', null);
      renderMarkers();
      syncScaleUi();
    });
  }
  const input = $('#scale-mm');
  input.addEventListener('input', () => {
    const len = state.settings.scaleLine && scaleLineLength(state.settings.scaleLine);
    $('#btn-scale-apply').disabled = !len || !!len.flat || !(Number(String(input.value).replace(',', '.')) > 0);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyScale();
    }
  });
  // Esc: angefangenen Kreis verwerfen, sonst den Maßstab beenden (vor dem Abbrechen laufender Berechnungen)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !state.scaleTool || document.querySelector('dialog[open]') || escOwnedElsewhere(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.target && e.target.id === 'scale-mm') { e.target.blur(); return; } // Feld verlassen, Werkzeug bleibt
    if (state.scaleLive && isScaleCircle(state.scaleLive)) {
      state.scaleLive = null;
      state.scaleHover = null;
      renderMarkers();
      syncScaleUi();
    } else setScaleTool(false);
  }, true);

  const img = $('#img-original');
  bindMeasureTool({
    img,
    active: () => !!state.scaleTool,
    kind: () => state.scaleKind,
    frac: (e) => imageFractionClamped(img, e),
    inside: (e) => !!imageFractionFromEvent(img, e),
    committed: () => state.settings.scaleLine,
    commit: (line, { fresh }) => {
      setSetting('scaleLine', line);
      if (fresh) { input.focus(); input.select(); } // neues Maß: Sollwert eingeben
    },
    live: () => state.scaleLive,
    setLive: (l) => { state.scaleLive = l; },
    hover: () => state.scaleHover,
    setHover: (h) => { state.scaleHover = h; },
    redraw: () => { renderMarkers(); syncScaleUi(); },
    snapSource: originalSnapSource,
    loupe: (e, dragging) => {
      if ((e.pointerType !== 'mouse' && !dragging) || document.body.classList.contains('panning')) { hideLoupe(); return; }
      showLoupe(img, e, undefined, 'Maßstab');
    },
  });
  syncScaleUi();
  bindCheck();
}

/* ------------------------------------------------------------------ */
/* Maß prüfen: im Ergebnis nachmessen (ändert nichts)                  */
/* ------------------------------------------------------------------ */

/**
 * Messen im Ergebnis ein/aus. Gemessen wird in Anteilen am Ergebnis ohne Rand der Umrisslinie – dieselben
 * Anteile wie im Arbeitsbild, deshalb rechnet scaleLineLength (Lasern: Breite, Sticken: gestickte Länge).
 * Während des Messens zeigt die Vorschau die Flächen statt der Stiche (andere Maße). Nicht beim Vereinigen.
 */
function setCheckTool(on) {
  on = !!on && !!state.source && !state.merge;
  if (!!state.checkTool !== on) {
    state.checkTool = on;
    state.checkLive = null;
    state.checkHover = null;
    document.body.classList.toggle('check-tool', on);
    if (on) {
      setErasePaint(false);
      setRelief3d(false);
      setPerspEdit(false); // sonst bliebe es im (am Handy verborgenen) Original aktiv und Esc träfe es zuerst
      // am Handy nur das Ergebnis zeigen (in „Geteilt“ verdeckt der Kasten zu viel)
      toolView(true, 'result');
    } else toolView(false);
    hideLoupe();
    // scharfe Kopie (bis 4096 × 4096 px) und SVG der Lupe nur solange gemessen wird im Speicher halten
    if (!on) { resultSnap.url = null; resultSnap.canvas = null; freeResultVec(); }
    if (state.result) showPreview(state.result); // Stichvorschau ↔ Flächen
    renderCheckLayer();
  }
  syncCheckUi();
}

function syncCheckUi() {
  const quick = $('#btn-check-quick');
  if (!quick) return;
  const on = !!state.checkTool;
  quick.hidden = !state.source || !!state.merge;
  quick.classList.toggle('active', on);
  quick.setAttribute('aria-pressed', String(on));
  quick.textContent = on ? 'Fertig' : 'Maß prüfen';
  $('#check-box').hidden = !on;
  fitPanesUnderBoxes();
  if (on && state.snapEdges) resultSnapSource(); // scharfe Kopie des Ergebnisses fürs Einrasten vorbereiten
  const circle = state.checkKind === 'circle';
  for (const b of $$('#check-kind button')) {
    const act = b.dataset.value === (circle ? 'circle' : 'line');
    b.classList.toggle('active', act);
    b.setAttribute('aria-pressed', String(act));
  }
  const line = state.checkLive || state.checkLine;
  const len = line ? scaleLineLength(line, { plan: on }) : null;
  const pts = isScaleCircle(line) ? line.p.length : 0;
  $('#check-now').textContent = !line ? (circle ? 'Drei Punkte auf den Kreisrand setzen' : 'Strecke ziehen')
    : isScaleCircle(line) && pts < 3 ? `${pts}/3 Punkte`
      : len && (len.flat || len.failed || len.cancelled) ? scaleLabelText(line, len)
        : !len || len.pending ? 'wird berechnet …'
          : `${isScaleCircle(line) ? 'Ø ' : ''}${fmtMmDe(len.mm)} mm${len.emb ? ' gestickt' : ''}`;
  $('#check-now').title = line && line.fit ? `Kreis an ${line.fit} Kantenpunkte angepasst` : '';
  $('#btn-check-clear').disabled = !state.checkLine && !state.checkLive;
  // Umrisslinie liegt um den Abstand außerhalb des Motivs – ein Kreis darauf ist um 2 × Abstand größer
  const r = state.baseResult;
  const hint = $('#check-hint');
  hint.hidden = !(r && r.outline);
  if (r && r.outline) {
    const off = fmtMmDe(Number(r.settings && r.settings.outlineOffsetMm) || 0);
    hint.textContent = `Rote Umrisslinie liegt ${off} mm außerhalb des Motivs (Kreis darauf: Ø + 2 × ${off} mm).`;
  }
  const label = $('#check-layer .scale-label');
  if (label && line) label.textContent = scaleLabelText(line, len);
}

/** Lage des Ergebnisses ohne Rand in der Ebene über dem Ergebnis: { ox, oy, dw, dh } oder null. */
function checkGeo() {
  const img = $('#img-result');
  const fr = eraseFrame();
  if (!fr || !img.naturalWidth) return null;
  const iw = img.clientWidth, ih = img.clientHeight;
  const sc = Math.min(iw / img.naturalWidth, ih / img.naturalHeight);
  const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
  return {
    ox: img.offsetLeft + (iw - dw) / 2 + (fr.pad / fr.tw) * dw,
    oy: img.offsetTop + (ih - dh) / 2 + (fr.pad / fr.th) * dh,
    dw: (fr.w / fr.tw) * dw,
    dh: (fr.h / fr.th) * dh,
  };
}

function renderCheckLayer() {
  const layer = $('#check-layer');
  if (!layer) return;
  layer.textContent = '';
  if (!state.checkTool || !state.source) return;
  const geo = checkGeo();
  if (geo) renderScaleLine(layer, geo, state.checkLive || state.checkLine, state.checkHover);
}

function bindCheck() {
  state.checkKind = 'line';
  // Einrasten an Kanten: ein Schalter für beide Werkzeuge
  for (const id of ['#scale-snap', '#check-snap', '#persp-snap']) {
    $(id).checked = state.snapEdges;
    $(id).addEventListener('change', (e) => {
      state.snapEdges = e.target.checked;
      $('#scale-snap').checked = $('#check-snap').checked = $('#persp-snap').checked = state.snapEdges;
      if (!state.snapEdges && state.perspSnapNote) { state.perspSnapNote = ''; syncPerspUi(); }
    });
  }
  $('#btn-check-quick').addEventListener('click', () => setCheckTool(!state.checkTool));
  $('#btn-check-clear').addEventListener('click', () => {
    state.checkLine = null;
    state.checkLive = null;
    renderCheckLayer();
    syncCheckUi();
  });
  for (const b of $$('#check-kind button')) {
    b.addEventListener('click', () => {
      if (state.checkKind === b.dataset.value) return;
      state.checkKind = b.dataset.value;
      state.checkLine = null;
      state.checkLive = null;
      state.checkHover = null;
      renderCheckLayer();
      syncCheckUi();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !state.checkTool || document.querySelector('dialog[open]') || escOwnedElsewhere(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (state.checkLive && isScaleCircle(state.checkLive)) {
      state.checkLive = null;
      state.checkHover = null;
      renderCheckLayer();
      syncCheckUi();
    } else setCheckTool(false);
  }, true);
  const img = $('#img-result');
  const frac = (e) => {
    const f = eraseFraction(img, e);
    if (!f) return null;
    return {
      x: Math.max(0, Math.min(1, f.x)),
      y: Math.max(0, Math.min(1, f.y)),
      dw: f.dw * (f.fr.w / f.fr.tw),
      dh: f.dh * (f.fr.h / f.fr.th),
    };
  };
  bindMeasureTool({
    img,
    active: () => !!state.checkTool,
    kind: () => state.checkKind,
    frac,
    inside: (e) => {
      const f = eraseFraction(img, e);
      return !!f && !!imageFractionFromEvent(img, e) && f.x >= 0 && f.x <= 1 && f.y >= 0 && f.y <= 1;
    },
    committed: () => state.checkLine,
    commit: (line) => { state.checkLine = line; renderCheckLayer(); syncCheckUi(); },
    live: () => state.checkLive,
    setLive: (l) => { state.checkLive = l; },
    hover: () => state.checkHover,
    setHover: (h) => { state.checkHover = h; },
    redraw: () => { renderCheckLayer(); syncCheckUi(); },
    snapSource: resultSnapSource,
    loupe: (e, dragging) => {
      if ((e.pointerType !== 'mouse' && !dragging) || document.body.classList.contains('panning')) { hideLoupe(); return; }
      showLoupe(img, e, resultLoupeSample(img, e), 'Maß prüfen');
    },
  });
  syncCheckUi();
}

/* ------------------------------------------------------------------ */
/* KI-Modelle: Download, Status, Fortschritt                          */
/* ------------------------------------------------------------------ */

const fmtMB = (b) => `${Math.round(b / 1e6)} MB`;

async function refreshModels() {
  try {
    state.models = await window.api.models.status();
  } catch {
    state.models = [];
  }
  renderModels();
}

/* ------------------------------------------------------------------ */
/* Leistung: GPU & Festplatten-Cache                                  */
/* ------------------------------------------------------------------ */

function renderPerf(p) {
  if (!p) return;
  const gpu = $('#perf-gpu');
  gpu.checked = !!p.gpu && !!p.gpuAvailable;
  gpu.disabled = !p.gpuAvailable;
  $('#perf-cache').checked = !!p.diskCache;
  $('#perf-cache-info').textContent = p.cache.count
    ? `Cache: ${fmtMB(p.cache.bytes)} (${p.cache.count} Ergebnisse)`
    : 'Cache: leer';
  $('#btn-perf-cache-clear').disabled = !p.cache.count;
  const used = Object.entries(p.devices);
  const name = (id) => MODEL_NAMES[id] || id;
  let info;
  if (!p.gpuAvailable) info = 'Für dieses System gibt es keine GPU-Beschleunigung – die KI rechnet auf dem Prozessor.';
  else if (!p.gpu) info = `GPU-Beschleunigung ist ausgeschaltet – verfügbar: ${p.gpuAvailable}.`;
  else {
    const onGpu = used.filter(([, d]) => d === 'gpu').map(([id]) => name(id));
    info = `GPU: ${p.gpuAvailable}.` + (onGpu.length ? ` Auf der GPU: ${onGpu.join(', ')}.` : ' Noch kein Modell gelaufen.');
    if (p.cpuOnly.length) info += ` Auf dem Prozessor (GPU nicht unterstützt): ${p.cpuOnly.map(name).join(', ')}.`;
  }
  $('#perf-info').textContent = info;
  const gpuShort = !p.gpuAvailable ? 'Prozessor' : p.gpu ? 'GPU an' : 'GPU aus';
  const cacheShort = !p.diskCache ? 'Cache aus' : p.cache.count ? `Cache ${fmtMB(p.cache.bytes)}` : 'Cache leer';
  $('#perf-summary').textContent = `${gpuShort} · ${cacheShort}`;
}

async function refreshPerf() {
  try { renderPerf(await window.api.perf.status()); } catch { /* ignorieren */ }
}

function bindPerf() {
  $('#btn-perf').addEventListener('click', () => {
    refreshPerf(); // aktuelle Cache-Größe und genutzte Geräte
    $('#perf-dialog').showModal();
  });
  $('#perf-gpu').addEventListener('change', async (e) => {
    // KI-Prozess startet neu (laufende Berechnung wird abgebrochen) → danach neu umwandeln
    renderPerf(await window.api.perf.set({ gpu: e.target.checked }));
    toast(e.target.checked ? 'GPU-Beschleunigung eingeschaltet' : 'GPU-Beschleunigung ausgeschaltet');
    if (state.source) scheduleProcess(0);
  });
  $('#perf-cache').addEventListener('change', async (e) => {
    renderPerf(await window.api.perf.set({ diskCache: e.target.checked }));
  });
  $('#btn-perf-cache-clear').addEventListener('click', async () => {
    renderPerf(await window.api.perf.clearCache());
    toast('Cache geleert');
  });
}

/* ------------------------------------------------------------------ */
/* Vollbild im Browser (Handy-Zugriff)                                */
/* ------------------------------------------------------------------ */

/**
 * Blendet Adressleiste und Navigationsleiste des Browsers aus (Android: auch die Systemleiste).
 * Die Fullscreen-API braucht kein HTTPS, aber einen Tipp des Nutzers. Wer Vollbild eingeschaltet hat,
 * kommt nach dem Neuladen mit dem ersten Tipp wieder hinein. Verlassen (Zurück-Geste, Menü) schaltet
 * das ab. iPhone-Safari kennt die API für Seiten nicht – dort bleibt der Menüpunkt verborgen.
 */
function bindFullscreen() {
  const btn = $('#btn-fullscreen');
  if (!WEB || !document.fullscreenEnabled) return;
  const KEY = 'pic2laser-fullscreen';
  const want = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* egal */ } };
  const wanted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
  const enter = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    .catch((err) => toast(`Vollbild nicht möglich: ${err.message}`, true));
  const render = () => {
    $('#fullscreen-title').textContent = document.fullscreenElement ? 'Vollbild beenden' : 'Vollbild';
  };
  btn.hidden = false;
  render();
  btn.addEventListener('click', () => {
    if (document.fullscreenElement) {
      want(false);
      document.exitFullscreen().catch(() => {});
    } else {
      want(true);
      enter();
    }
  });
  let entering = false;
  document.addEventListener('fullscreenchange', () => {
    render();
    if (document.fullscreenElement) entering = false;
    else if (!entering) want(false); // vom Nutzer verlassen (Zurück-Geste)
  });
  // nach dem Neuladen: erster Tipp geht wieder ins Vollbild (ohne Tipp lässt der Browser es nicht zu)
  if (wanted()) {
    const again = (e) => {
      if (e.target.closest?.('#btn-fullscreen')) return; // den Menüpunkt selbst schaltet sein eigener Klick
      window.removeEventListener('click', again, true);
      if (document.fullscreenElement || !wanted()) return;
      entering = true;
      enter().finally(() => { entering = false; });
    };
    window.addEventListener('click', again, true);
  }
}

/* ------------------------------------------------------------------ */
/* Handy: Leiste unten (Bearbeiten · Vorschau · Historie)             */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* 3D-Ansicht des Reliefs                                             */
/* ------------------------------------------------------------------ */

const RELIEF3D_DEPTH = { relief: 8, photo: 35 }; // Starttiefe in % der längeren Seite
let relief3dViewer; // undefined = noch nicht angelegt, null = kein WebGL 2
let relief3dJob = null; // läuft gerade „Hintergrund ergänzen“? { src }

/** Relief vorhanden und nicht vereinigt (das Ergebnis ist dann ein anderes Bild)? */
const relief3dReady = () => !!state.source && !state.merge && state.settings.mode === 'relief';

/** 3D-Ansicht über dem Ergebnis ein/aus. Ändert selbst nichts (erst applyRelief3d), aktualisiert sich nach jeder Berechnung. */
function setRelief3d(on) {
  on = !!on && relief3dReady();
  if (on && relief3dViewer === undefined) {
    try {
      relief3dViewer = Relief3D.create($('#relief3d-canvas'));
    } catch (err) {
      console.error(err);
      relief3dViewer = null;
    }
  }
  if (on && !relief3dViewer) {
    toast('Die 3D-Ansicht braucht WebGL 2 – das stellt dieses Gerät nicht bereit.', true);
    on = false;
  }
  if (!!state.relief3d !== on) {
    state.relief3d = on;
    document.body.classList.toggle('relief3d-on', on);
    $('#relief3d').hidden = !on;
    if (on) {
      setErasePaint(false);
      setCheckTool(false);
      setPerspEdit(false);
      if (state.viewMode === 'overlay') setViewMode('result'); // „Überlagert“ wäre verdeckt
      toolView(true, 'result');
      relief3dViewer.reset();
    } else {
      toolView(false);
      // Grafikspeicher freigeben; beim nächsten Öffnen wird neu aufgebaut
      relief3dViewer.setRelief(null);
      relief3dViewer.setPhoto(null);
      relief3dViewer.shown = {};
    }
  }
  syncRelief3dUi();
  if (on) updateRelief3d();
}

const relief3dView = () => (ui.relief3dView === 'photo' ? 'photo' : 'relief');
const relief3dDepth = () => Math.min(60, Math.max(1, Number(ui.relief3dDepth?.[relief3dView()]) || RELIEF3D_DEPTH[relief3dView()]));
const relief3dLight = () => (Number.isFinite(ui.relief3dLight) ? ui.relief3dLight : 135);

function syncRelief3dUi() {
  const on = !!state.relief3d, ready = relief3dReady(), view = relief3dView();
  const quick = $('#btn-relief3d-quick'), btn = $('#btn-relief3d');
  quick.hidden = !ready;
  btn.disabled = !ready;
  for (const b of [quick, btn]) {
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? 'Fertig' : '3D-Ansicht';
  }
  quick.classList.toggle('active', on);
  btn.classList.toggle('btn-primary', on);
  $('#btn-relief3d-undo').hidden = !state.source?.before;
  $('#relief3d-box').hidden = !on;
  if (on) {
    for (const b of $$('#relief3d-view button')) {
      b.classList.toggle('active', b.dataset.value === view);
      b.setAttribute('aria-pressed', String(b.dataset.value === view));
    }
    const r = state.reliefSrc;
    const pct = relief3dDepth();
    $('#relief3d-depth').value = pct;
    $('#relief3d-depth-out').textContent = r ? `${fmtMmDe(Math.round((Math.max(r.widthMm, (r.widthMm * r.h) / r.w) * pct) / 10) / 10)} mm` : `${pct} %`;
    $('#relief3d-light').value = relief3dLight();
    $('#relief3d-light-row').hidden = view !== 'relief';
    $('#relief3d-fill-row').hidden = view !== 'photo';
    $('#relief3d-fill').checked = !!state.relief3dFill;
    $('#btn-relief3d-apply').hidden = view !== 'photo';
    $('#btn-relief3d-apply').disabled = !r || !!relief3dJob;
    $('#relief3d-hint').textContent = relief3dJob && view === 'photo' ? 'Hintergrund wird ergänzt …'
      : view === 'relief' ? 'Ziehen dreht, Mausrad zoomt. Unter „Foto“ lässt sich die Ansicht als Original übernehmen.'
        : state.relief3dFill ? (r && r.mask ? 'Motiv wie unter „Freistellen“.' : 'Motiv automatisch erkannt. Genauer geht es mit „Freistellen“.')
          : 'Gefällt die Ansicht, als Original übernehmen und in jedem Modus weiterbearbeiten.';
    relief3dViewer.set({ mode: view, depth: pct / 100, light: relief3dLight() });
  }
  fitPanesUnderBoxes();
}

/** Daten des letzten Durchlaufs in die 3D-Ansicht übernehmen (nur, was sich geändert hat und sichtbar ist). */
function updateRelief3d() {
  const src = state.reliefSrc, v = relief3dViewer;
  if (!src) relief3dJob = null; // rechnet noch mit dem alten, schon freigegebenen Foto – Ergebnis und Fehler verwerfen
  if (!state.relief3d || !v) return;
  const shown = v.shown || (v.shown = {});
  if (!src || src.source !== state.source) { // neues Bild, Ergebnis noch nicht fertig
    v.setRelief(null);
    v.setPhoto(null);
    v.shown = {};
    return;
  }
  const side = MOBILE.matches ? 384 : 640;
  if (shown.relief !== src) {
    const { gw, gh } = Relief3D.gridSize(src.w, src.h, side);
    // leicht geglättet: sonst Rippeln, wo abwechselnd ein und zwei Pixel auf einen Gitterpunkt fallen
    v.setRelief({ z: Relief3D.blur(Relief3D.sampleGrid(src.gray8, src.w, src.h, gw, gh), gw, gh, 1), gw, gh, w: src.w, h: src.h });
    shown.relief = src;
    syncRelief3dUi(); // mm-Angabe der Tiefe
  }
  if (relief3dView() !== 'photo') return;
  const fill = !!state.relief3dFill;
  if (shown.photo === src && shown.fill === fill) return;
  try {
    if (!fill || shown.photo !== src) { // ohne Ergänzung (auch als Zwischenstand, bis sie fertig ist)
      const { gw, gh } = Relief3D.gridSize(src.photo.width, src.photo.height, side);
      const z = reliefGrid(src.depth, gw, gh);
      let layer = { z, image: reliefTexture(src.photo), keep: null };
      if (src.mask) { // freigestellt: nur das Motiv, mit sauberem Rand
        const alpha = Float32Array.from(maskAlpha(src.mask, gw, gh), (a) => a / 255);
        const { subject, hole } = Relief3D.splitMask(alpha, gw, gh);
        layer = { z: Relief3D.layers(z, null, alpha, hole, gw, gh).front, image: reliefTexture(src.photo, src.mask, gridMaskCanvas(subject, gw, gh)), keep: subject };
      }
      v.setPhoto({ gw, gh, w: src.photo.width, h: src.photo.height, layers: [layer] });
      shown.photo = src;
      shown.fill = false;
    }
    if (fill) fillRelief3d(src, side);
  } catch (err) {
    console.error(err); // z. B. Bild gerade freigegeben – der nächste Durchlauf bringt neue Daten
  }
}

/** Graustufen einer Quelle (Tiefenkarte) auf dem Höhengitter. */
function reliefGrid(image, gw, gh) {
  const sc = Math.min(1, (3 * Math.max(gw, gh)) / Math.max(image.width, image.height));
  const w = Math.max(gw, Math.round(image.width * sc)), h = Math.max(gh, Math.round(image.height * sc));
  return Relief3D.blur(Relief3D.sampleGrid(AI.pixels(image, w, h), w, h, gw, gh, 4), gw, gh, 1);
}

/** Foto als Textur (höchstens 2048 px), außerhalb der Masken durchsichtig. */
function reliefTexture(photo, ...masks) {
  const sc = Math.min(1, 2048 / Math.max(photo.width, photo.height));
  const c = new OffscreenCanvas(Math.max(1, Math.round(photo.width * sc)), Math.max(1, Math.round(photo.height * sc)));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'destination-in';
  for (const m of masks) if (m) ctx.drawImage(m, 0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-over'; // relief3dBackground zeichnet darauf weiter
  return c;
}

/** Maske (0/1) auf dem Gitter als Canvas mit Deckkraft. */
function gridMaskCanvas(mask, gw, gh) {
  const c = new OffscreenCanvas(gw, gh), ctx = c.getContext('2d'), img = ctx.createImageData(gw, gh);
  for (let i = 0; i < mask.length; i++) img.data[i * 4 + 3] = mask[i] ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Motivmaske für „Hintergrund ergänzen“: die Freistellmaske des Durchlaufs, sonst automatisch mit dem besten
 * schon geladenen Modell (MODNet bei Gesichtern, IS-Net, sonst das mitgelieferte U²-Net) – ohne weiteren Download.
 */
async function relief3dMask(src) {
  if (src.mask) return src.mask;
  const has = (id) => !!state.models.find((m) => m.id === id)?.available;
  const { s, photo } = src, up = upTag(s);
  let method = has('isnet') ? 'isnet' : 'ai';
  if (has('modnet') && (await cached(KEYS.faces(up), () => AI.detectFaces(photo), s)).length) method = 'modnet';
  return Segmentation.aiMask(await segmentWithFallback(method, photo, up, s), photo, 0.5);
}

/** Lücke hinter dem Motiv füllen (LaMa am ganzen Bild) und die Tiefe des ergänzten Bildes schätzen. */
async function relief3dBackground(src, hole, gw, gh) {
  const { photo } = src;
  const full = reliefTexture(photo); // vor dem Warten kopieren: bei einem Bildwechsel wird das Foto freigegeben
  // ganzes Bild auf 512 px: Das Motiv ist meist groß, die KI braucht die Umgebung ringsum
  const sc = Math.min(1, 512 / Math.max(photo.width, photo.height));
  const small = new OffscreenCanvas(Math.max(1, Math.round(photo.width * sc)), Math.max(1, Math.round(photo.height * sc)));
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, small.width, small.height);
  const holeCanvas = gridMaskCanvas(hole, gw, gh);
  await Restore.inpaint(small, maskAlpha(holeCanvas, small.width, small.height).map((v) => (v > 2 ? 1 : 0)));
  // volle Auflösung: nur in der Lücke das gefüllte (kleinere) Bild
  full.getContext('2d').drawImage(clippedImage(small, holeCanvas, full.width, full.height), 0, 0);
  return { image: full, depth: await AI.depthMap(full, 518, 'depth') };
}

/** Bild auf w × h vergrößert und auf die Maske beschnitten. */
function clippedImage(image, mask, w, h) {
  const c = new OffscreenCanvas(w, h), ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0, w, h);
  return c;
}

/** „Hintergrund ergänzen“ rechnen und als zwei Ebenen zeigen. Abbrechen schaltet die Option aus. */
async function fillRelief3d(src, side) {
  if (relief3dJob && relief3dJob.src === src) return;
  const job = relief3dJob = { src };
  const current = () => relief3dJob === job && state.reliefSrc === src && state.relief3d && state.relief3dFill;
  const own = () => !Run.cur && !Run.downloading; // Fortschrittsleiste gehört keinem Durchlauf oder Download
  const step = (label) => { if (own()) showProgress(label, null); };
  syncRelief3dUi();
  if (!state.processing) AI.beginRun(); // ein früherer Abbruch gilt hierfür nicht mehr
  try {
    await ensureModelReady('lama');
    await ensureModelReady('depth');
    if (!current()) return;
    step('Motiv erkennen …');
    const mask = await relief3dMask(src);
    if (!current()) return;
    const { photo } = src;
    const { gw, gh } = Relief3D.gridSize(photo.width, photo.height, side);
    const alpha = Float32Array.from(maskAlpha(mask, gw, gh), (v) => v / 255);
    const { subject, hole } = Relief3D.splitMask(alpha, gw, gh);
    if (!subject.some((v) => v)) throw new Error('Kein Motiv gefunden – bitte unter „Freistellen“ auswählen.');
    step('Hintergrund ergänzen …');
    const key = `relief3d:${upTag(src.s)}:${src.mask ? src.s.maskKey : 'auto'}:${side}`;
    const bg = await cached(key, () => relief3dBackground(src, hole, gw, gh), src.s);
    if (!current()) return;
    for (let i = 0; i < alpha.length; i++) if (!subject[i]) alpha[i] = 0;
    const { front, back } = Relief3D.layers(reliefGrid(src.depth, gw, gh), reliefGrid(bg.depth, gw, gh), alpha, hole, gw, gh);
    relief3dViewer.setPhoto({
      gw, gh, w: photo.width, h: photo.height,
      layers: [
        { z: back, image: bg.image, keep: null },
        { z: front, image: reliefTexture(photo, mask, gridMaskCanvas(subject, gw, gh)), keep: subject },
      ],
    });
    relief3dViewer.shown.fill = true;
  } catch (err) {
    if (relief3dJob !== job) return; // neuerer Auftrag läuft
    state.relief3dFill = false;
    if (!isCancelled(err)) {
      console.error(err);
      toast(`Hintergrund ergänzen fehlgeschlagen: ${cleanError(err)}`, true);
    }
  } finally {
    if (relief3dJob === job) {
      relief3dJob = null;
      if (own()) hideProgress();
      syncRelief3dUi();
    }
  }
}

// Schon im Bild der 3D-Ansicht enthalten – auf das neue Original nicht noch einmal anwenden
const RELIEF3D_BAKED = { perspective: false, restoreOn: false, upscale: false, faceShadow: false };
// Gelten nur für ein Bild (loadImage leert sie) – „3D zurück“ stellt sie mit dem vorigen Bild wieder her
const RELIEF3D_PER_IMAGE = ['bgSeeds', 'samPoints', 'colorEdits', 'embLayers', 'gcLayers', 'artMap', 'perspPoints', 'lightStrokes', 'eraseStrokes', 'scaleLine'];

/** Das gedrehte Foto als neues Original verwenden. Das vorige Bild bleibt für „3D zurück“ erhalten. */
async function applyRelief3d() {
  const src = state.source;
  if (!state.relief3d || !src || relief3dView() !== 'photo' || relief3dJob) return;
  const shot = relief3dViewer.snapshot();
  if (!shot) {
    toast('In der 3D-Ansicht ist gerade nichts zu sehen.', true);
    return;
  }
  $('#btn-relief3d-apply').disabled = true;
  try {
    const bytes = await Encoders.canvasBytes(shot.image, 'image/png');
    if (state.source !== src) return; // inzwischen anderes Bild geöffnet
    const old = state.settings;
    const before = {
      name: src.name, bytes: src.bytes, savedId: src.savedId, before: src.before, historyId: state.historyId, historyName: state.historyName,
      settings: Object.fromEntries(['widthMm', ...Object.keys(RELIEF3D_BAKED), ...RELIEF3D_PER_IMAGE].map((k) => [k, old[k]])),
    };
    setRelief3d(false);
    // Maßstab behalten: das Bild ist schmaler oder zugeschnitten, das Motiv soll gleich groß bleiben
    state.settings = { ...old, ...RELIEF3D_BAKED, widthMm: Math.max(1, round1(old.widthMm * shot.share)) };
    await loadImage(`${src.name.replace(/\.[^.]+$/, '').replace(/ 3D$/, '') || 'bild'} 3D.png`, bytes, { before });
    toast('3D-Ansicht als Original übernommen – jetzt in jedem Modus weiterbearbeiten. „3D zurück“ holt das vorige Bild.');
  } catch (err) {
    console.error(err);
    toast(`Übernehmen fehlgeschlagen: ${cleanError(err)}`, true);
  } finally {
    syncRelief3dUi();
  }
}

/** Wieder das Bild vor der Übernahme; seither geänderte Einstellungen (Modus, Kontrast …) bleiben. */
async function undoRelief3d() {
  const b = state.source?.before;
  if (!b) return;
  setRelief3d(false);
  await loadImage(b.name, b.bytes, { historyId: b.historyId, settings: { ...state.settings, ...b.settings }, before: b.before });
  if (state.source?.bytes !== b.bytes) return;
  state.source.savedId = b.savedId;
  state.historyName = b.historyName;
}

function bindRelief3d() {
  $('#btn-relief3d-apply').addEventListener('click', applyRelief3d);
  $('#btn-relief3d-undo').addEventListener('click', undoRelief3d);
  for (const id of ['#btn-relief3d', '#btn-relief3d-quick']) $(id).addEventListener('click', () => setRelief3d(!state.relief3d));
  for (const b of $$('#relief3d-view button')) {
    b.addEventListener('click', () => {
      ui.relief3dView = b.dataset.value;
      saveUi();
      syncRelief3dUi();
      updateRelief3d();
    });
  }
  $('#relief3d-depth').addEventListener('input', (e) => {
    ui.relief3dDepth = { ...ui.relief3dDepth, [relief3dView()]: Number(e.target.value) };
    saveUi();
    syncRelief3dUi();
  });
  $('#relief3d-light').addEventListener('input', (e) => {
    ui.relief3dLight = Number(e.target.value);
    saveUi();
    syncRelief3dUi();
  });
  $('#relief3d-fill').addEventListener('change', (e) => {
    state.relief3dFill = e.target.checked;
    if (!e.target.checked && relief3dViewer?.shown) relief3dViewer.shown.photo = null; // wieder eine Ebene
    syncRelief3dUi();
    updateRelief3d();
  });
  $('#btn-relief3d-reset').addEventListener('click', () => relief3dViewer.reset());
  // Esc beendet die Ansicht; läuft gerade eine Berechnung, bricht es zuerst diese ab (bindCancel)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !state.relief3d || document.querySelector('dialog[open]') || escOwnedElsewhere(e)) return;
    if ($('#busy').classList.contains('on') || !$('#progress').hidden) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setRelief3d(false);
  }, true);
  syncRelief3dUi();
}

/**
 * Ansicht der Vorschau: 'split' (geteilt), 'original', 'filtered' (Bild nach Freistellen und Bildanpassung),
 * 'result' oder 'overlay' (Ergebnis über dem Original).
 */
function setViewMode(mode) {
  const stitches = (state.viewMode === 'overlay') !== (mode === 'overlay') && state.settings.embPreview && !!state.result;
  state.viewMode = mode;
  for (const b of $$('#view-mode button')) b.classList.toggle('active', b.dataset.value === mode);
  $('#panes').dataset.view = mode;
  fitPanesUnderBoxes(); // Lage der Werkzeug-Kästen hängt von der Ansicht ab
  if (stitches) showPreview(state.result); // über dem Original liegen die Flächen, nicht die Stiche
  renderUnderLayer();
  refreshLook();
}

/** Zeigt die aktuelle Ansicht dieses Bild ('original' bzw. 'result')? */
const shows = (pane) => state.viewMode === 'split' || state.viewMode === pane || (pane === 'result' && state.viewMode === 'overlay');

/**
 * Ansicht für ein Werkzeug (Entzerren, Maßstab: Original; Maß prüfen, Radieren: Ergebnis). Am Handy zeigt
 * es nur dieses Bild und stellt beim Beenden die vorige Ansicht wieder her (außer der Nutzer hat inzwischen
 * selbst umgeschaltet); am Desktop wird nur aus der Ansicht ohne dieses Bild auf „Geteilt“ gewechselt.
 */
function toolView(on, mode) {
  if (on) {
    if (MOBILE.matches) {
      if (state.viewMode !== mode) {
        if (state.toolPrevView == null) state.toolPrevView = state.viewMode;
        setViewMode(mode);
      }
    } else if (!shows(mode)) setViewMode('split');
    return;
  }
  if (state.perspEdit || state.scaleTool || state.checkTool || state.erasePaint || state.relief3d) return; // nächstes Werkzeug aktiv
  const prev = state.toolPrevView;
  state.toolPrevView = null;
  if (prev && MOBILE.matches && prev !== state.viewMode) setViewMode(prev);
}

// Handy: Ansicht je Seite – beim Bearbeiten Original und Ergebnis zum Vergleichen, in der großen Vorschau
// nur das Ergebnis. Wer umschaltet, behält seine Wahl für diese Seite (bis zum Neuladen).
const mobileViewModes = { edit: 'split', view: 'result' };

function setMobileTab(tab) {
  if (MOBILE.matches && mobileViewModes[tab] && state.viewMode !== mobileViewModes[tab]) setViewMode(mobileViewModes[tab]);
  document.body.dataset.mtab = tab;
  for (const b of $$('#mobile-tabs button')) b.classList.toggle('active', b.dataset.mtab === tab);
  requestAnimationFrame(renderMarkers); // Vorschau hat jetzt eine andere Größe
}

function bindMobileTabs() {
  setMobileTab('edit');
  for (const b of $$('#mobile-tabs button')) b.addEventListener('click', () => setMobileTab(b.dataset.mtab));

  // Statuszeile (Größe, DPI, Zeit): am Handy als Schild unten in der Vorschau. Die Werkzeugleiste
  // schwebt dort oben über dem Bild, deshalb muss das Schild aus ihr heraus in die Vorschau selbst.
  const status = $('#status');
  const placeStatus = () => {
    if (MOBILE.matches) $('#preview').append(status);
    else $('.preview-toolbar').append(status);
  };
  placeStatus();
  MOBILE.addEventListener('change', placeStatus);

  // Presets: „⋯“ öffnet Speichern, Löschen, Zurücksetzen und Alle auf/zu als kleines Menü
  const group = $('.presets-group');
  const more = $('#btn-preset-more');
  const setMore = (on) => {
    group.classList.toggle('tools-open', on);
    more.setAttribute('aria-expanded', String(on));
  };
  more.addEventListener('click', (e) => { e.stopPropagation(); setMore(!group.classList.contains('tools-open')); });
  $('#preset-actions').addEventListener('click', (e) => { if (e.target.closest('.tool-btn')) setMore(false); });
  document.addEventListener('pointerdown', (e) => {
    if (group.classList.contains('tools-open') && !e.target.closest('#preset-actions, #btn-preset-more')) setMore(false);
  });
}

/* ------------------------------------------------------------------ */
/* Handy-Zugriff: Freigabe im Heimnetz mit QR-Code                    */
/* ------------------------------------------------------------------ */

/** QR-Code als SVG (dunkle Module als ein Pfad). */
function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const q = 4; // Ruhezone
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${n + 2 * q} ${n + 2 * q}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const bg = document.createElementNS(svg.namespaceURI, 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#fff');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', '#000');
  svg.append(bg, path);
  return svg;
}

function bindWebShare() {
  const api = window.api.web;
  if (!api) return; // im Browser selbst gibt es die Freigabe nicht
  let st = null;
  let chosen = null; // gewählte Adresse (bei mehreren Netzwerken)

  function render(s) {
    if (!s) return;
    st = s;
    const on = !!s.enabled;
    $('#web-on').checked = on;
    const addrs = s.addresses || [];
    let info = '';
    if (s.error) info = `Die Freigabe ließ sich nicht starten: ${s.error}`;
    else if (on && s.running && !addrs.length) info = 'Kein Heimnetz gefunden – ist der PC mit dem WLAN oder per Kabel mit dem Router verbunden?';
    else if (on && s.running) info = `Freigegeben auf Port ${s.port}.`;
    $('#web-info').textContent = info;
    $('#web-connect').hidden = !(on && s.running && addrs.length);
    if (!addrs.includes(chosen)) chosen = addrs[0] || null;
    const sel = $('#web-address');
    sel.replaceChildren(...addrs.map((a) => new Option(`http://${a}:${s.port}`, a, false, a === chosen)));
    sel.hidden = addrs.length < 2;
    if (chosen && s.token) {
      const url = `http://${chosen}:${s.port}/#t=${s.token}`;
      $('#web-qr').replaceChildren(qrSvg(url));
      if (addrs.length < 2) $('#web-qr').title = `http://${chosen}:${s.port}`;
      $('#web-url').textContent = `http://${chosen}:${s.port}`;
      $('#web-code').textContent = s.token.match(/.{1,4}/g).join('-'); // in Vierergruppen zum Abtippen
    }
    $('#web-client').textContent = s.client ? `Verbunden: ${s.client.address}` : 'Noch kein Gerät verbunden.';
    $('#web-summary').textContent = !on ? 'Aus' : s.client ? `Verbunden (${s.client.address})` : s.running ? 'Freigegeben' : 'Fehler';
  }

  api.onState((s) => render({ ...st, ...s }));
  api.status().then(render).catch(() => {});
  $('#btn-web').addEventListener('click', async () => {
    render(await api.status().catch(() => st));
    $('#web-dialog').showModal();
  });
  $('#web-on').addEventListener('change', async (e) => {
    e.target.disabled = true;
    try { render(await api.set(e.target.checked)); } finally { e.target.disabled = false; }
  });
  $('#web-address').addEventListener('change', (e) => { chosen = e.target.value; render(st); });
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} kopiert`);
    } catch {
      toast(`${what} ließ sich nicht kopieren`, true);
    }
  };
  $('#btn-web-copy-url').addEventListener('click', () => copy($('#web-url').textContent, 'Adresse'));
  $('#btn-web-copy-code').addEventListener('click', () => copy($('#web-code').textContent, 'Zugangscode'));
  $('#btn-web-rotate').addEventListener('click', async () => {
    render(await api.rotate());
    toast('Neuer Zugangscode – verbundene Geräte müssen den QR-Code neu scannen');
  });
}

/** Stellt sicher, dass ein Modell vorhanden ist (lädt es bei Bedarf mit Fortschrittsanzeige). */
async function ensureModel(id) {
  state.cancelledAt = 0; // neu angestoßener Download: Fortschritt wieder anzeigen
  const info = state.models.find((m) => m.id === id);
  if (info && !info.available && info.downloadable) {
    showProgress(`Lade Modell „${MODEL_NAMES[id] || id}“ (${fmtMB(info.size)}) …`, 0);
  }
  try {
    await window.api.models.ensure(id);
  } finally {
    // abgebrochene/fehlgeschlagene Downloads senden kein „done“ – Eintrag hier aufräumen
    downloadStarts.delete(id);
    Run.downloading = downloadStarts.size > 0;
  }
  if (info && !info.available) await refreshModels();
}

/** Gruppen im Modell-Dialog (Reihenfolge = Anzeige); nicht aufgeführte Modelle landen unter „Weitere“. */
const MODEL_GROUPS = [
  ['Freistellen', ['u2netp', 'isnet', 'birefnet', 'ben2', 'modnet', 'sam_encoder', 'sam2_encoder']],
  ['Strichzeichnung', ['lineart', 'lineart_contour', 'lineart_sketch', 'lineart_portrait', 'lineart_teed']],
  ['Restaurieren & Verbessern', ['scunet', 'lama', 'restoreformer', 'codeformer', 'yunet', 'esrgan']],
  ['Erkennung & Relief', ['faces', 'faceparse', 'text', 'text_v5', 'text_v5_server', 'depth', 'depth_base', 'depth_large']],
];
// Teilmodelle, die mit ihrem Hauptmodell geladen und entfernt werden
const MODEL_HIDDEN = new Set(['sam_decoder', 'sam2_decoder']);
const modelsLoading = new Set(); // ids, deren Download aus dem Dialog läuft

function renderModels() {
  const models = state.models.filter((m) => !MODEL_HIDDEN.has(m.id));
  const extra = models.filter((m) => !m.bundled);
  const installed = extra.filter((m) => m.available);
  const usedMB = installed.reduce((sum, m) => sum + (m.size || 0), 0);
  const summary = extra.length
    ? `${installed.length} von ${extra.length} Zusatzmodellen installiert${installed.length ? ` (${fmtMB(usedMB)})` : ''}`
    : '';
  $('#models-summary').textContent = summary;
  $('#models-dialog-summary').textContent = summary ? `${summary} · ${models.length - extra.length} mitgeliefert` : '';

  const root = $('#model-list');
  root.replaceChildren();
  const byId = new Map(models.map((m) => [m.id, m]));
  const grouped = new Set();
  const groups = MODEL_GROUPS.map(([title, ids]) => {
    const list = ids.map((id) => byId.get(id)).filter(Boolean);
    list.forEach((m) => grouped.add(m.id));
    return [title, list];
  });
  groups.push(['Weitere', models.filter((m) => !grouped.has(m.id))]);

  for (const [title, list] of groups) {
    if (!list.length) continue;
    const sec = document.createElement('section');
    sec.className = 'model-group';
    const h = document.createElement('h3');
    h.textContent = title;
    const ul = document.createElement('ul');
    ul.className = 'model-list';
    for (const m of list) ul.append(modelRow(m, title));
    sec.append(h, ul);
    root.append(sec);
  }
}

/** Anzeigename im Dialog: Gruppenname und technische Zusätze weglassen („Freistellen – schnell“ → „schnell“). */
function modelDisplayName(m, group) {
  let name = m.label.replace(' – Encoder', '');
  const prefix = `${group} – `;
  if (name.startsWith(prefix)) name = name.slice(prefix.length);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function modelRow(m, group = '') {
  const li = document.createElement('li');
  li.className = 'model-row' + (m.available ? ' is-installed' : '');

  const info = document.createElement('div');
  info.className = 'model-info';
  const name = document.createElement('div');
  name.className = 'model-name';
  name.textContent = modelDisplayName(m, group);
  const meta = document.createElement('div');
  meta.className = 'model-meta';
  const lic = document.createElement('span');
  lic.className = 'model-license' + (m.nc ? ' nc' : '');
  lic.textContent = `Lizenz ${m.license}`;
  if (m.nc) lic.title = 'Nicht-kommerzielle Lizenz: nur für private bzw. nicht-kommerzielle Zwecke. Wird nicht mitgeliefert, sondern bei Bedarf direkt von der Quelle geladen.';
  meta.append(lic);
  if (m.size) meta.append(` · ${fmtMB(m.size)}`);
  const peak = state.sys?.modelPeakMB?.[m.id];
  if (peak && peak >= 1000) {
    const req = document.createElement('span');
    req.className = 'model-req' + (state.sys && peak > state.sys.totalMB * 0.6 ? ' warn' : '');
    req.textContent = ` · braucht ca. ${fmtGB(peak)} RAM`;
    meta.append(req);
  }
  info.append(name, meta);

  const actions = document.createElement('div');
  actions.className = 'model-actions';
  const badge = document.createElement('span');
  badge.className = 'model-badge';
  if (m.bundled) {
    badge.textContent = 'mitgeliefert';
    actions.append(badge);
  } else if (m.available) {
    badge.textContent = 'installiert';
    badge.classList.add('ok');
    const del = document.createElement('button');
    del.className = 'btn btn-small btn-ghost';
    del.textContent = 'Entfernen';
    del.addEventListener('click', async () => {
      if (!confirm(`„${m.label}“ entfernen? Es wird bei Bedarf erneut geladen (${fmtMB(m.size)}).`)) return;
      del.disabled = true;
      state.models = await window.api.models.remove(m.id);
      state.cache = new Map();
      state.mask = null;
      state.maskRaw = null;
      renderModels();
    });
    actions.append(badge, del);
  } else {
    const loading = modelsLoading.has(m.id);
    const dl = document.createElement('button');
    dl.className = 'btn btn-small';
    dl.textContent = loading ? 'Lädt …' : 'Laden';
    dl.disabled = loading;
    dl.addEventListener('click', async () => {
      modelsLoading.add(m.id);
      renderModels();
      try {
        await ensureModel(m.id);
        toast(`Modell „${m.label}“ installiert`);
      } catch (err) {
        if (!isCancelled(err)) toast(`Download fehlgeschlagen: ${cleanError(err)}`, true);
      } finally {
        modelsLoading.delete(m.id);
        hideProgress();
        refreshModels();
      }
    });
    actions.append(dl);
  }
  li.append(info, actions);
  return li;
}

function bindModelsDialog() {
  const dlg = $('#models-dialog');
  $('#btn-models').addEventListener('click', () => {
    renderModels();
    $('#models-dialog-system').textContent = $('#system-info').textContent;
    dlg.showModal();
  });
}

/* ------------------------------------------------------------------ */
/* Zusätzliche Schriften                                              */
/* ------------------------------------------------------------------ */

const fontsAvailable = new Set(); // ids der heruntergeladenen Schriften
const fontsLoading = new Set(); // ids, die der Dialog gerade lädt
const fontCache = new Map(); // id -> Promise<Map> (Fonts.parse)
const fontErrors = new Map(); // id -> { at }: für die Zeichnung fehlgeschlagen
const fmtKB = (b) => `${Math.round(b / 1000)} KB`;

/** Gelesene Schrift; fehlt die Datei, lädt der Hauptprozess sie zuerst herunter. */
function loadFont(id) {
  if (!fontCache.has(id)) {
    const p = window.api.fonts.load(id).then((svg) => Fonts.parse(svg));
    fontCache.set(id, p);
    p.then(() => {
      if (fontCache.get(id) !== p) return; // inzwischen entfernt
      fontErrors.delete(id);
      if (!fontsAvailable.has(id)) { fontsAvailable.add(id); renderFonts(); }
      useNewFonts();
    }, () => { if (fontCache.get(id) === p) fontCache.delete(id); });
  }
  return fontCache.get(id);
}

/** Wurde eine Schrift, die der letzten Zeichnung gefehlt hat, inzwischen geladen? Dann neu zeichnen. */
function redrawForFonts() {
  if (!state.source || state.processing || state.settings.mode !== 'art') return; // runProcess fragt nach einem neuen Ergebnis selbst
  if (state.baseResult?.fontsMissing?.some((id) => fontsAvailable.has(id) && !fontErrors.has(id))) scheduleProcess(0);
}

/** Nach dem Laden einer Schrift: Zeichnung und offene Testvorlage, denen sie gefehlt hat, neu zeichnen. */
function useNewFonts() {
  redrawForFonts();
  if (testFontTry?.failed && fontsAvailable.has(testSheet.font) && $('#test-dialog').open) { testFontTry = null; renderTestSheet(); }
}

/** Zusätzliche Schriften, die die Zeichnung braucht. */
const artFontIds = (s) => Art.fontsOf(Art.usedStyles(s), s.artParams, s.artUse);

/** Schriften für die Zeichnung: { [id]: gelesene Schrift }. Was nicht geladen werden kann, fehlt (Hinweis unter dem Stil). */
async function artFonts(s) {
  const out = {}, seq = cancelSeq;
  await Promise.all(artFontIds(s).map(async (id) => {
    const last = fontErrors.get(id);
    if (last && performance.now() - last.at < 30000) { Run.skip('font'); return; } // ohne Netz nicht bei jeder Reglerbewegung neu versuchen
    try {
      out[id] = await loadFont(id);
    } catch (err) {
      if (isCancelled(err)) {
        // hier von Hand abgebrochen: nicht bei der nächsten Einstellung gleich wieder warten.
        // Sonst (z. B. vom Handy aus) startet runProcess neu
        if (cancelSeq !== seq) fontErrors.set(id, { at: performance.now() });
        throw err;
      }
      Run.skip('font');
      fontErrors.set(id, { at: performance.now() });
      toast(`Schrift „${Fonts.get(id).name}“ konnte nicht geladen werden: ${cleanError(err)}`, true);
    }
  }));
  return out;
}

async function refreshFonts() {
  try { setFontStatus(await window.api.fonts.status()); } catch { renderFonts(); /* z. B. Handy ohne Verbindung: letzter Stand */ }
}
/** Status übernehmen – auch, wenn die Schrift an einem anderen Gerät geladen oder entfernt wurde. */
function setFontStatus(list) {
  const before = new Set(fontsAvailable);
  fontsAvailable.clear();
  for (const f of list) if (f.available) fontsAvailable.add(f.id);
  for (const id of before) if (!fontsAvailable.has(id)) fontCache.delete(id);
  for (const id of fontsAvailable) if (!before.has(id)) fontErrors.delete(id);
  renderFonts();
  useNewFonts();
}

/** In den Auswahllisten zeigen, welche Schriften noch geladen werden müssen. */
function markFontOptions() {
  for (const o of $$('select[data-fonts] option')) {
    const f = Fonts.get(o.value);
    if (f) o.textContent = fontsAvailable.has(f.id) ? f.name : `${f.name} (Download ${fmtKB(f.size)})`;
  }
}

function renderFonts() {
  markFontOptions();
  const used = Fonts.LIST.filter((f) => fontsAvailable.has(f.id));
  const summary = `${used.length} von ${Fonts.LIST.length} zusätzlichen Schriften installiert${used.length ? ` (${fmtKB(used.reduce((n, f) => n + f.size, 0))})` : ''}`;
  $('#fonts-summary').textContent = summary;
  $('#fonts-dialog-summary').textContent = summary;
  if (!$('#fonts-dialog').open) return;
  const root = $('#font-list');
  root.replaceChildren();
  for (const title of new Set(Fonts.LIST.map((f) => f.group))) {
    const sec = document.createElement('section');
    sec.className = 'model-group';
    const h = document.createElement('h3');
    h.textContent = title;
    const ul = document.createElement('ul');
    ul.className = 'model-list';
    ul.append(...Fonts.LIST.filter((f) => f.group === title).map(fontRow));
    sec.append(h, ul);
    root.append(sec);
  }
}

function fontRow(f) {
  const li = document.createElement('li'), have = fontsAvailable.has(f.id), loading = fontsLoading.has(f.id);
  li.className = 'model-row' + (have ? ' is-installed' : '');
  const info = document.createElement('div'), name = document.createElement('div'), meta = document.createElement('div');
  info.className = 'model-info';
  name.className = 'model-name';
  name.textContent = f.name;
  meta.className = 'model-meta';
  meta.textContent = `Lizenz ${f.license === 'Hershey' ? 'Hershey (frei)' : f.license} · nach ${f.from} · ${fmtKB(f.size)}`;
  const [w, hgt, d] = FontPreviews[f.id];
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('class', 'font-sample');
  svg.setAttribute('viewBox', `-2 -2 ${w + 4} ${hgt + 4}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Schriftprobe ${f.name}`);
  path.setAttribute('d', d);
  svg.append(path);
  info.append(name, svg, meta);

  const actions = document.createElement('div'), btn = document.createElement('button');
  actions.className = 'model-actions';
  btn.type = 'button';
  btn.className = 'btn btn-small';
  if (have) {
    const badge = document.createElement('span');
    badge.className = 'model-badge ok';
    badge.textContent = 'installiert';
    actions.append(badge);
    btn.classList.add('btn-ghost');
    btn.textContent = 'Entfernen';
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        setFontStatus(await window.api.fonts.remove(f.id));
      } catch (err) {
        btn.disabled = false;
        toast(`Schrift konnte nicht entfernt werden: ${cleanError(err)}`, true);
      }
    });
  } else {
    btn.textContent = loading ? 'Lädt …' : 'Laden';
    btn.disabled = loading;
    btn.addEventListener('click', async () => {
      fontsLoading.add(f.id);
      renderFonts();
      try {
        await loadFont(f.id);
        toast(`Schrift „${f.name}“ installiert`);
      } catch (err) {
        if (!isCancelled(err)) toast(`Download fehlgeschlagen: ${cleanError(err)}`, true);
      } finally {
        fontsLoading.delete(f.id);
        renderFonts();
      }
    });
  }
  actions.append(btn);
  li.append(info, actions);
  return li;
}

function openFontsDialog() {
  $('#fonts-dialog').showModal();
  refreshFonts();
}

function bindFontsDialog() {
  $('#btn-fonts').addEventListener('click', openFontsDialog);
  $('#test-dialog .btn-fonts-open').addEventListener('click', openFontsDialog);
}

/* ------------------------------------------------------------------ */
/* Webcam-Aufnahme                                                    */
/* ------------------------------------------------------------------ */

const CAMERA_PREF_KEY = 'pic2laser.cameraDevice';

function cameraErrorText(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Kein Zugriff auf die Kamera. Bitte in den Datenschutz-Einstellungen des Systems für Pic2Laser erlauben.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Keine Kamera gefunden.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Die Kamera lässt sich nicht starten – vielleicht benutzt sie gerade ein anderes Programm.';
    default:
      return `Kamera konnte nicht gestartet werden${err?.message ? ` (${err.message})` : ''}.`;
  }
}

function bindCameraDialog() {
  const dlg = $('#camera-dialog');
  const video = $('#camera-video');
  const msg = $('#camera-msg');
  const select = $('#camera-device');
  const info = $('#camera-info');
  const captureBtn = $('#camera-capture');
  const view = dlg.querySelector('.camera-view');
  let stream = null;
  let token = 0; // verwirft Streams, die erst nach dem Schließen/Umschalten fertig werden

  const savedDevice = () => { try { return localStorage.getItem(CAMERA_PREF_KEY) || ''; } catch { return ''; } };
  const saveDevice = (id) => { try { localStorage.setItem(CAMERA_PREF_KEY, id); } catch { /* egal */ } };

  function stop() {
    token++;
    if (stream) for (const t of stream.getTracks()) t.stop();
    stream = null;
    video.srcObject = null;
    captureBtn.disabled = true;
    info.textContent = '';
  }

  async function listDevices() {
    let cams = [];
    try {
      cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    } catch { /* ohne Liste geht es mit der Standardkamera weiter */ }
    const current = stream?.getVideoTracks()[0]?.getSettings().deviceId || savedDevice();
    select.replaceChildren(...cams.map((d, i) => {
      const o = document.createElement('option');
      o.value = d.deviceId;
      o.textContent = d.label || `Kamera ${i + 1}`;
      return o;
    }));
    if (cams.some((d) => d.deviceId === current)) select.value = current;
    select.hidden = cams.length < 2;
  }

  async function start(deviceId) {
    stop();
    const my = token;
    msg.textContent = 'Kamera wird gestartet …';
    try {
      // Möglichst hohe Auflösung anfordern – die Kamera liefert das Beste, was sie kann
      const constraints = { width: { ideal: 3840 }, height: { ideal: 2160 } };
      if (deviceId) constraints.deviceId = { exact: deviceId };
      let s;
      try {
        s = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
      } catch (err) {
        // Gespeicherte Kamera nicht mehr da → Standardkamera
        if (!deviceId || (err.name !== 'NotFoundError' && err.name !== 'OverconstrainedError')) throw err;
        delete constraints.deviceId;
        s = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
      }
      if (my !== token || !dlg.open) { for (const t of s.getTracks()) t.stop(); return; }
      stream = s;
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (stream === s) { stop(); msg.textContent = 'Die Kamera wurde getrennt.'; }
      });
      video.srcObject = stream;
      await listDevices();
    } catch (err) {
      if (my !== token) return;
      msg.textContent = cameraErrorText(err);
    }
  }

  video.addEventListener('loadedmetadata', () => {
    if (!stream || !video.videoWidth) return;
    msg.textContent = '';
    view.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
    info.textContent = `${video.videoWidth} × ${video.videoHeight} px`;
    captureBtn.disabled = false;
  });

  async function capture() {
    if (captureBtn.disabled || !video.videoWidth) return;
    captureBtn.disabled = true;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    const flash = $('#camera-flash');
    flash.classList.remove('on');
    void flash.offsetWidth; // Animation neu starten
    flash.classList.add('on');
    // PNG: verlustfrei, das Originalbild soll keine zusätzlichen JPEG-Artefakte bekommen
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      toast('Die Aufnahme konnte nicht gespeichert werden.', true);
      captureBtn.disabled = false;
      return;
    }
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const name = `kamera-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      + `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    dlg.close();
    await loadImage(name, bytes);
  }

  async function open(e) {
    e?.preventDefault();
    if (dlg.open) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Kamerazugriff wird hier nicht unterstützt.', true);
      return;
    }
    view.style.aspectRatio = '';
    select.hidden = true;
    dlg.showModal();
    msg.textContent = 'Kamera wird gestartet …';
    const allowed = await window.api.cameraAccess().catch(() => true);
    if (!dlg.open) return;
    if (!allowed) {
      msg.textContent = cameraErrorText({ name: 'NotAllowedError' });
      return;
    }
    await start(savedDevice());
  }

  select.addEventListener('change', () => {
    saveDevice(select.value);
    start(select.value);
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => {
    if (!dlg.open) return;
    if (stream) listDevices();
    else start(savedDevice()); // z. B. Kamera erst nach dem Öffnen eingesteckt
  });
  captureBtn.addEventListener('click', capture);
  dlg.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && e.target.tagName !== 'SELECT' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      capture();
    }
  });
  dlg.addEventListener('close', stop);
  // Im Browser: Kamera-App des Handys über die Dateiauswahl (getUserMedia ginge ohne HTTPS ohnehin nicht)
  const openWeb = async (e) => {
    e?.preventDefault();
    const res = await window.api.openImage({ capture: true });
    if (res) await loadImage(res.name, new Uint8Array(res.data));
  };
  $('#btn-camera').addEventListener('click', WEB ? openWeb : open);
  $('#drop-camera').addEventListener('click', WEB ? openWeb : open);
  $('#drop-btn-camera').addEventListener('click', WEB ? openWeb : open); // große Knöpfe der Handy-Ansicht
  $('#drop-btn-open').addEventListener('click', () => $('#drop-open').click());
}

/** Gemeinsames Verhalten aller Dialoge: [data-close] und Klick auf den abgedunkelten Hintergrund schließen. */
function bindDialogs() {
  for (const dlg of $$('dialog.dialog')) {
    for (const btn of dlg.querySelectorAll('[data-close]')) btn.addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }
}

function showProgress(label, fraction) {
  $('#progress').hidden = false;
  $('#progress-label').textContent = label;
  const fill = $('#progress-fill');
  fill.classList.toggle('indeterminate', fraction == null);
  fill.style.width = fraction == null ? '' : `${Math.round(fraction * 100)}%`;
}

function hideProgress() {
  $('#progress').hidden = true;
}

// Download-Fortschritt mit Restzeit aus der bisherigen Datenrate
const downloadStarts = new Map();
window.api.models.onProgress((p) => {
  if (p.done) {
    downloadStarts.delete(p.id);
    Run.downloading = downloadStarts.size > 0;
    if (!Run.downloading) {
      if (Run.cur) Run.render();
      else hideProgress();
    }
    return;
  }
  // Nachzügler eines abgebrochenen Downloads (Main hat sie vor dem Abbruch abgeschickt) ignorieren
  if (state.cancelledAt && performance.now() - state.cancelledAt < 1500) return;
  Run.downloading = true;
  if (!downloadStarts.has(p.id)) downloadStarts.set(p.id, { t: performance.now(), bytes: p.received });
  const start = downloadStarts.get(p.id);
  const el = performance.now() - start.t;
  const rate = el > 500 ? (p.received - start.bytes) / el : 0; // Bytes pro ms
  const eta = rate > 0 && p.total ? ` · ${fmtDuration((p.total - p.received) / rate)}` : '';
  const name = MODEL_NAMES[p.id] || p.id;
  const frac = p.total ? p.received / p.total : null;
  showProgress(`Lade Modell „${name}“: ${fmtMB(p.received)} / ${fmtMB(p.total)}${eta}`, frac);
});

/** Rechnet einen Klick auf ein <img> mit object-fit: contain in relative Bildkoordinaten um. */
/**
 * Index des Klickpunkts unter dem Mauszeiger (oder −1). Die Trefferfläche entspricht
 * der Größe des gezeichneten Markers (Segmentation.drawMarkers), mindestens 10 px.
 */
function markerAt(img, e, points) {
  if (!points || !points.length) return -1;
  const rect = img.getBoundingClientRect();
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (!nw || !nh) return -1;
  const scale = Math.min(rect.width / nw, rect.height / nh);
  const dw = nw * scale, dh = nh * scale;
  const ox = rect.left + (rect.width - dw) / 2;
  const oy = rect.top + (rect.height - dh) / 2;
  const radius = 13; // Marker sind 18 px groß (Marker-Ebene), etwas großzügiger treffen
  let best = -1, bestDist = Infinity;
  points.forEach((p, i) => {
    const d = Math.hypot(ox + p.x * dw - e.clientX, oy + p.y * dh - e.clientY);
    if (d <= radius && d < bestDist) { best = i; bestDist = d; }
  });
  return best;
}

function imagePointFromEvent(img, e) {
  const f = imageFractionFromEvent(img, e);
  return f && { x: Math.round(f.x * 10000) / 10000, y: Math.round(f.y * 10000) / 10000 };
}

/** Lage des Mauszeigers im Bild (object-fit: contain) als Anteil 0..1, außerhalb des Bildes null. */
function imageFractionFromEvent(img, e) {
  const rect = img.getBoundingClientRect();
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (!nw || !nh) return null;
  const scale = Math.min(rect.width / nw, rect.height / nh);
  const dw = nw * scale, dh = nh * scale;
  const ox = rect.left + (rect.width - dw) / 2;
  const oy = rect.top + (rect.height - dh) / 2;
  const x = (e.clientX - ox) / dw;
  const y = (e.clientY - oy) / dh;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

function setBusy(on) {
  $('#busy').classList.toggle('on', on);
}

/* ------------------------------------------------------------------ */
/* Export & Historie                                                  */
/* ------------------------------------------------------------------ */

/** Dateiname (ohne Endung) für Export, Herausziehen, LightBurn und Stickdateien: Name des geöffneten
 * Historie-Eintrags (auch nach dem Umbenennen), sonst der Name der Bilddatei. */
function baseName() {
  if (!state.source) return 'bild';
  if (state.historyId && state.historyName) return state.historyName;
  return state.source.name.replace(/\.[^.]+$/, '') || 'bild';
}

/**
 * Rasterbild des Ergebnisses – mit Umrisslinie, falls aktiv. Das Bild wird dann um den
 * Rand der Umrisslinie erweitert (gleiche Größe und Lage wie das SVG). In Bildern ist die
 * Linie schwarz (1-Bit-Formate kennen keine Farbe), mind. 0,2 mm breit.
 */
function rasterCanvas(r, transparent) {
  const o = r.outline;
  if (!o || !o.d) return { canvas: Processing.resultCanvas(r, transparent), w: r.w, h: r.h, composed: false };
  const W = r.w + 2 * o.pad, H = r.h + 2 * o.pad;
  const c = new OffscreenCanvas(W, H);
  const ctx = c.getContext('2d');
  if (!transparent) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
  }
  if (!r.outlineOnly) ctx.drawImage(Processing.resultCanvas(r, transparent), o.pad, o.pad);
  // Pfad liegt im Koordinatensystem des erweiterten Bildes (Bild bei pad/pad)
  ctx.strokeStyle = '#000';
  ctx.lineWidth = Math.max(1, 0.2 / r.mmPerPx);
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(o.d));
  return { canvas: c, w: W, h: H, composed: true };
}

async function buildRasterFiles(r, formats) {
  const files = [];
  if (formats.png) {
    const { canvas } = rasterCanvas(r, r.transparent);
    const png = await Encoders.canvasBytes(canvas, 'image/png');
    files.push({ ext: 'png', data: Encoders.pngWithDpi(png, r.dpi) });
  }
  if (formats.jpg) {
    const { canvas } = rasterCanvas(r, false);
    const jpg = await Encoders.canvasBytes(canvas, 'image/jpeg', 0.95);
    files.push({ ext: 'jpg', data: Encoders.jpgWithDpi(jpg, r.dpi) });
  }
  if (formats.bmp) {
    let bmp;
    const { canvas, w, h, composed } = rasterCanvas(r, false);
    if (r.rgba8) {
      bmp = Encoders.bmp24(canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, w, h, r.dpi);
    } else if (!composed) {
      bmp = r.gray8 ? Encoders.bmp8gray(r.gray8, r.w, r.h, r.dpi) : Encoders.bmp1bit(r.bits, r.w, r.h, r.dpi);
    } else {
      // zusammengesetztes Bild (mit Umrisslinie) wieder in Bits bzw. Graustufen umwandeln
      const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
      if (r.gray8) {
        const g = new Uint8ClampedArray(w * h);
        for (let p = 0; p < w * h; p++) g[p] = d[p * 4];
        bmp = Encoders.bmp8gray(g, w, h, r.dpi);
      } else {
        const bits = new Uint8Array(w * h);
        for (let p = 0; p < w * h; p++) bits[p] = d[p * 4] < 128 ? 1 : 0;
        bmp = Encoders.bmp1bit(bits, w, h, r.dpi);
      }
    }
    files.push({ ext: 'bmp', data: bmp });
  }
  return files;
}

/* ------------------------------------------------------------------ */
/* Drag & Drop des Ergebnisses                                        */
/* ------------------------------------------------------------------ */

let dragReady = false;
let dragTimer = null;

/** Bereitet die Dateien zum Herausziehen vor (gewählte Exportformate), im Hintergrund. */
function scheduleDragPrepare(delay = 250) {
  dragReady = false;
  clearTimeout(dragTimer);
  // Info sofort mit den gewählten Formaten aktualisieren (Dateien folgen im Hintergrund)
  const fs0 = state.settings;
  const exts = [];
  const embOnly = !laserFormats(fs0) && embFormats(fs0) && state.result && state.result.emb;
  if (fs0.fmtSvg || (!laserFormats(fs0) && !embOnly)) exts.push('svg');
  if (fs0.fmtPng) exts.push('png');
  if (fs0.fmtJpg) exts.push('jpg');
  if (fs0.fmtBmp) exts.push('bmp');
  if (fs0.fmtGcode) exts.push('gcode');
  if (state.result && state.result.emb) {
    if (fs0.fmtPes) exts.push('pes');
    if (fs0.fmtDst) exts.push('dst');
    if (fs0.fmtExp) exts.push('exp', 'inf');
    if (fs0.fmtJef) exts.push('jef');
    if (fs0.fmtVp3) exts.push('vp3');
  }
  renderResultInfo(exts);
  dragTimer = setTimeout(async () => {
    const r = state.result;
    if (!r) return;
    const s = state.settings;
    try {
      // Browser: kein Herausziehen – Rasterbilder und Drag-Symbol nicht umsonst erzeugen (Akku am Handy);
      // die Stickdateien schon, ihre Planung liefert die Stich-Infos
      const files = await handoverFiles(r, WEB ? { ...s, fmtPng: false, fmtJpg: false, fmtBmp: false } : s, true);
      if (r === state.result) renderEmbInfo(r); // Stiche sind jetzt geplant
      if (WEB) {
        dragReady = r === state.result;
        return;
      }
      const icon = await dragIcon(r);
      if (r !== state.result) return; // inzwischen neu berechnet
      await window.api.dragPrepare({ baseName: baseName(), files, icon });
      dragReady = r === state.result;
      if (r === state.result) renderResultInfo(files.map((f) => f.ext));
    } catch (err) {
      if (!err.cancelled) console.error(err); // abgebrochen: die neuere Planung bereitet erneut vor
    }
  }, delay);
}

/**
 * Dateien zum Herausziehen bzw. Senden an LightBurn: gewählte Exportformate, ohne Auswahl das SVG.
 * embroidery: auch PES/DST/EXP (nur beim Herausziehen – LightBurn kann damit nichts anfangen).
 * lightburn: SVG in LightBurn-Farben, ohne G-Code.
 */
async function handoverFiles(r, s, embroidery = false, lightburn = false) {
  const files = [];
  const emb = embroidery ? await embroideryFiles(r, s) : [];
  // LightBurn: jede Ebene in eigener LightBurn-Farbe (sonst landen gleiche/ähnliche Farben in einer Ebene)
  const other = lightburn ? s.fmtPng || s.fmtJpg || s.fmtBmp : laserFormats(s); // LightBurn bekommt keinen G-Code
  if (s.fmtSvg || (!other && !emb.length)) files.push({ ext: 'svg', data: lightburn ? lightBurnSvg(r) : r.svg });
  files.push(...(await buildRasterFiles(r, { png: s.fmtPng, jpg: s.fmtJpg, bmp: s.fmtBmp })));
  files.push(...emb);
  if (s.fmtGcode && !lightburn) files.push({ ext: 'gcode', data: (await gcodeOf(r, s)).text });
  return files;
}

/** Kleine Info im Ergebnisfeld: herausziehbar, welche Dateien, welche Größe. */
function renderResultInfo(exts) {
  const el = $('#result-info');
  const r = state.result;
  if (!r || !exts || !exts.length) { el.hidden = true; return; }
  const mm = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');
  const size = `${mm(r.totalWmm ?? r.widthMm)} × ${mm(r.totalHmm ?? r.heightMm)} mm`;
  const raster = exts.some((e) => e === 'png' || e === 'jpg' || e === 'bmp') ? ` · ${Math.round(r.dpi)} DPI` : '';
  if (WEB) {
    el.textContent = `${exts.map((e) => e.toUpperCase()).join(' + ')} · ${size}${raster}`;
    el.title = 'Formate, die „Exportieren“ herunterlädt (mehrere als ZIP). Auswahl unter „Exportformate“.';
  } else {
    el.textContent = `⤴ ${MOD_KEY} + Ziehen: ${exts.map((e) => e.toUpperCase()).join(' + ')} · ${size}${raster}`;
    el.title = `Mit gedrückter ${MOD_KEY}-Taste das Ergebnis herausziehen, z. B. direkt in LightBurn, den Finder oder Explorer. Formate unter „Exportformate“.`;
  }
  el.hidden = false;
}

/* ---- Optimiertes Original herausziehen (Strg + Ziehen im Originalfeld) ---- */

// Bild, das in die Umwandlung geht: restauriert, KI-vergrößert, freigestellt (Hintergrund transparent)
const origDrag = { ready: false, key: null, timer: null, info: null };
const MOD_KEY = /Mac/.test(navigator.platform) ? '⌘' : 'Strg';

function resetOriginalDrag() {
  clearTimeout(origDrag.timer);
  Object.assign(origDrag, { ready: false, key: null, info: null });
  renderOriginalInfo();
}

/** Bereitet das optimierte Original als PNG zum Herausziehen vor (im Hintergrund, nur bei Änderungen). */
function scheduleOriginalDrag(s, work, mask) {
  if (WEB) return; // im Browser kein Herausziehen – PNG nicht umsonst erzeugen
  const key = `${upTag(s)}|${mask ? s.maskKey : 'none'}|${work.width}x${work.height}`;
  if (key === origDrag.key) return;
  clearTimeout(origDrag.timer);
  origDrag.key = key;
  origDrag.ready = false;
  const steps = [];
  if (restoreSig(s)) steps.push('restauriert');
  if (work.width > state.source.bitmap.width) steps.push('KI-vergrößert');
  if (mask) steps.push('freigestellt');
  origDrag.info = { w: work.width, h: work.height, steps };
  renderOriginalInfo();
  const source = state.source;
  origDrag.timer = setTimeout(async () => {
    try {
      const c = new OffscreenCanvas(work.width, work.height);
      const ctx = c.getContext('2d');
      ctx.drawImage(work, 0, 0);
      if (mask) {
        ctx.globalCompositeOperation = 'destination-in';
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(mask, 0, 0, c.width, c.height);
      }
      const png = await Encoders.canvasBytes(c, 'image/png');
      const sc = Math.min(1, 96 / Math.max(c.width, c.height));
      const ic = new OffscreenCanvas(Math.max(1, Math.round(c.width * sc)), Math.max(1, Math.round(c.height * sc)));
      const ictx = ic.getContext('2d');
      ictx.imageSmoothingQuality = 'high';
      ictx.drawImage(c, 0, 0, ic.width, ic.height);
      const icon = await Encoders.canvasBytes(ic, 'image/png');
      if (origDrag.key !== key || state.source !== source) return; // inzwischen geändert
      const suffix = origDrag.info.steps.length ? '-optimiert' : '-original';
      await window.api.dragPrepare({ kind: 'original', baseName: baseName() + suffix, files: [{ ext: 'png', data: png }], icon });
      origDrag.ready = origDrag.key === key;
      renderOriginalInfo();
    } catch (err) {
      console.error(err);
    }
  }, 400);
}

/** Kleine Info im Originalfeld: mit Strg herausziehbar, Größe, was optimiert wurde. */
function renderOriginalInfo() {
  const el = $('#original-info');
  const i = origDrag.info;
  if (!i || !state.source) { el.hidden = true; return; }
  const what = i.steps.length ? `optimiert (${i.steps.join(', ')})` : 'Original';
  el.textContent = `⤴ ${MOD_KEY} + Ziehen: ${what} · PNG · ${i.w} × ${i.h} px${origDrag.ready ? '' : ' · wird vorbereitet …'}`;
  el.title = `Mit gedrückter ${MOD_KEY}-Taste das Bild herausziehen`
    + ' – so, wie es in die Umwandlung geht: restauriert, KI-vergrößert und freigestellt (Hintergrund transparent), ohne Markierungen.';
  el.hidden = false;
}

/** Kleines Vorschaubild für den Mauszeiger beim Ziehen. */
async function dragIcon(r) {
  const { canvas: full, w: fw, h: fh } = rasterCanvas(r, false); // inkl. Umrisslinie
  const sc = Math.min(1, 96 / Math.max(fw, fh));
  const c = new OffscreenCanvas(Math.max(1, Math.round(fw * sc)), Math.max(1, Math.round(fh * sc)));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(full, 0, 0, c.width, c.height);
  return Encoders.canvasBytes(c, 'image/png');
}

/**
 * Alles abbrechen: laufende Berechnung (Worker), KI-Prozess, Vektorisierung und
 * Modell-Downloads. Das letzte fertige Ergebnis bleibt stehen.
 */
let cancelSeq = 0; // zählt die Abbrüche von Hand

async function cancelAll() {
  cancelSeq++;
  const gen = ++state.generation; // laufende Durchläufe gelten als veraltet
  state.cancelledAt = performance.now();
  clearTimeout(processTimer);
  Pipeline.cancel();
  AI.abort(); // Kachel-Schleifen (Vergrößern, Restaurieren) steigen vor der nächsten Kachel aus
  // Oberfläche sofort zurücksetzen (vor dem Warten auf den Main-Prozess)
  Run.stop();
  cancelStitchPlan(true); // Stichplanung im Worker abbrechen (Balken verschwindet mit)
  downloadStarts.clear();
  Run.downloading = false;
  hideProgress();
  setBusy(false);
  state.processing = false;
  clearTimeout(mergeTimer); // offene Vereinigung erst beim nächsten Durchlauf/Export
  toast('Berechnung abgebrochen.');
  try { await window.api.cancelAll(); } catch { /* ignorieren */ }
  if (state.generation === gen) {
    // Fortschritt, der während des Wartens noch ankam, wieder ausblenden
    downloadStarts.clear();
    Run.downloading = false;
    hideProgress();
  }
  // Hat inzwischen eine neue Berechnung begonnen (z. B. durch eine geänderte Einstellung),
  // kann der Abbruch im Main-Prozess sie mit erwischt haben – dann neu starten.
  if (state.generation !== gen) scheduleProcess(0);
}

function bindCancel() {
  $('#btn-cancel').addEventListener('click', cancelAll);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return; // Esc schließt nur den Dialog, Berechnungen/Downloads laufen weiter
    const busy = $('#busy').classList.contains('on') || !$('#progress').hidden;
    if (busy) { e.preventDefault(); cancelAll(); }
  });
}

function bindOriginalDrag() {
  const img = $('#img-original');
  const result = $('#img-result');
  // Strg (Mac: auch Cmd) gedrückt → Original und Ergebnis werden zur Drag-Quelle statt zum Verschieben/Punkte setzen
  const setCtrl = (on) => {
    document.body.classList.toggle('ctrl-drag', on);
    img.draggable = on && !!state.source;
    result.draggable = on && !!state.result;
  };
  window.addEventListener('keydown', (e) => { if (e.key === 'Control' || e.key === 'Meta') setCtrl(true); });
  window.addEventListener('keyup', (e) => { if (e.key === 'Control' || e.key === 'Meta') setCtrl(false); });
  window.addEventListener('blur', () => setCtrl(false));
  img.addEventListener('pointerdown', (e) => setCtrl(e.ctrlKey || e.metaKey), true);
  result.addEventListener('pointerdown', (e) => setCtrl(e.ctrlKey || e.metaKey), true);
  img.addEventListener('dragstart', (e) => {
    e.preventDefault(); // eigenes System-Drag mit echter Datei statt Bild-URL
    if (!(e.ctrlKey || e.metaKey) || !state.source) return;
    if (!origDrag.ready) {
      toast('Das Bild wird noch vorbereitet – bitte gleich noch einmal ziehen.');
      return;
    }
    window.api.dragStart('original');
  });
  // Strg + Klick setzt keinen Punkt (sonst entstünde beim Ziehen-Versuch ohne Bewegung ein Klickpunkt)
  img.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey) e.stopImmediatePropagation();
  }, true);
}

function bindResultDrag() {
  $('#img-result').addEventListener('dragstart', (e) => {
    e.preventDefault(); // eigenes System-Drag mit echten Dateien statt Bild-URL
    if (!(e.ctrlKey || e.metaKey) || !state.result) return; // nur Strg/Cmd + Ziehen, sonst wird verschoben
    if (!dragReady || !resultIsCurrent(state.result)) {
      if (!resultIsCurrent(state.result) && !$('#busy').classList.contains('on')) scheduleProcess(0);
      else if (!dragReady && state.settings.fmtGcode && !state.result.gcodeCache) scheduleDragPrepare(0); // G-Code war abgebrochen
      toast('Die Dateien werden noch vorbereitet – bitte gleich noch einmal ziehen.');
      return;
    }
    window.api.dragStart();
    saveToHistory(true); // wie beim Export in der Historie festhalten
  });
}

async function exportCurrent() {
  const r = state.result;
  if (!r) return toast('Noch kein Ergebnis vorhanden.', true);
  const s = state.settings;
  if (!laserFormats(s) && !embFormats(s)) {
    return toast('Bitte mindestens ein Exportformat auswählen.', true);
  }
  // Einstellungen geändert, Ergebnis noch nicht neu berechnet → nicht das alte Ergebnis exportieren
  if (!resultIsCurrent(r)) {
    // läuft gerade keine Berechnung (z. B. nach Abbrechen oder Fehler), jetzt eine anstoßen
    if (!$('#busy').classList.contains('on')) scheduleProcess(0);
    return toast('Das Ergebnis wird an die geänderten Einstellungen angepasst – bitte danach noch einmal exportieren.');
  }
  // PES/DST/EXP nicht möglich (falscher Modus, leer, zu groß): melden, die übrigen Formate trotzdem speichern
  let pat = null;
  if (embFormats(s) && r.emb) {
    try {
      pat = await planStitches(r, s);
    } catch (err) {
      if (err.user) return; // abgebrochen – „Berechnung abgebrochen“ steht schon da
      if (err.cancelled) return toast('Die Stickeinstellungen wurden geändert – bitte noch einmal exportieren.');
      return toast(`Export fehlgeschlagen: ${cleanError(err)}`, true);
    }
  }
  const embProblem = embroideryProblem(r, s, pat);
  if (embProblem && !laserFormats(s)) return toast(embProblem, true);

  let written;
  try {
    const files = [];
    if (s.fmtSvg) files.push({ ext: 'svg', data: r.svg });
    files.push(...(await buildRasterFiles(r, { png: s.fmtPng, jpg: s.fmtJpg, bmp: s.fmtBmp })));
    files.push(...(await embroideryFiles(r, s)));
    if (s.fmtGcode) files.push({ ext: 'gcode', data: (await gcodeOf(r, s)).text });
    written = await window.api.exportFiles({ baseName: baseName(), files });
  } catch (err) {
    if (err.user) return; // abgebrochen – „Berechnung abgebrochen“ steht schon da
    if (err.cancelled) return toast('Die G-Code-Einstellungen wurden geändert – bitte noch einmal exportieren.');
    return toast(`Export fehlgeschlagen: ${cleanError(err)}`, true);
  }
  if (!written) return;

  if (WEB) {
    toast(`${written.length > 1 ? `${written.length} Dateien als ZIP` : written[0]} heruntergeladen${embProblem ? ` · ${embProblem}` : ''}`, !!embProblem);
  } else {
    toast(`${written.length} Datei(en) gespeichert${embProblem ? ` · ${embProblem}` : ''}`, !!embProblem, {
      label: 'Im Ordner zeigen',
      action: () => window.api.showInFolder(written[0]),
    });
  }
  await saveToHistory(true);
}

/* ---- An LightBurn senden (Strg/Cmd+L) ---- */

/**
 * SVG für LightBurn: Vereinigungen mit eigener Farbe je Ebene; im Modus Farben ebenso (ähnliche
 * Bildfarben würden in LightBurn sonst zu einer Ebene). Sonst das normale SVG.
 */
function lightBurnSvg(r) {
  if (r.svgLightBurn) return r.svgLightBurn;
  if (r.mode !== 'color') return r.svg;
  const layers = svgLayersOf(r.svg, r.w, r.h, { label: 'Ergebnis', id: 'farbe', widthMm: r.widthMm, isColor: true });
  if (layers.filter((l) => l.fromColor).length < 2) return r.svg;
  r.svgLightBurn = Encoders.svgDocument({ w: r.w, h: r.h, widthMm: r.widthMm, layers: lightBurnLayers(layers), outline: r.outline });
  return r.svgLightBurn;
}

let lightburnBusy = false;

async function sendToLightBurn() {
  const r = state.result;
  if (!r) return toast('Noch kein Ergebnis vorhanden.', true);
  if (lightburnBusy) return;
  if (!resultIsCurrent(r)) {
    if (!$('#busy').classList.contains('on')) scheduleProcess(0);
    return toast('Das Ergebnis wird an die geänderten Einstellungen angepasst – bitte danach noch einmal senden.');
  }
  const btn = $('#btn-lightburn');
  lightburnBusy = true;
  btn.disabled = true;
  try {
    const files = await handoverFiles(r, state.settings, false, true);
    const res = await window.api.lightburnSend({ baseName: baseName(), files });
    if (!res.ok) return toast(res.message, true);
    const what = files.map((f) => f.ext.toUpperCase()).join(' + ');
    toast(res.confirmed
      ? `In LightBurn eingefügt (${what})`
      : `An LightBurn gesendet (${what}) – ohne Bestätigung, da ein anderes Programm den Antwort-Port 19841 belegt.`);
    await saveToHistory(true); // wie beim Export in der Historie festhalten
  } catch (err) {
    toast(`Senden an LightBurn fehlgeschlagen: ${cleanError(err)}`, true);
  } finally {
    lightburnBusy = false;
    btn.disabled = !state.source;
  }
}

async function makeThumb(r) {
  const { canvas: full, w: fw, h: fh } = rasterCanvas(r, false); // inkl. Umrisslinie
  const scale = Math.min(1, 240 / Math.max(fw, fh));
  const tw = Math.max(1, Math.round(fw * scale));
  const th = Math.max(1, Math.round(fh * scale));
  const c = new OffscreenCanvas(tw, th);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(full, 0, 0, tw, th);
  return Encoders.canvasBytes(c, 'image/png');
}

async function saveToHistory(silent = false) {
  const r = state.result;
  if (!r || !state.source) return;
  const src = state.source;
  try {
    const [thumb, rasterFiles] = await Promise.all([makeThumb(r), buildRasterFiles(r, { png: true })]);
    const needsOriginal = !state.historyId || src.savedId !== state.historyId;
    const meta = await window.api.history.save({
      id: state.historyId,
      name: baseName(),
      originalName: src.name,
      original: needsOriginal ? { ext: src.ext, data: src.bytes } : null,
      // Einstellungen, mit denen dieses Ergebnis berechnet wurde (nicht die eventuell schon geänderten)
      settings: { ...(r.settings || state.settings), ...outputPrefs(state.settings) },
      merge: r.merge || null, // mit welchem Eintrag dieses Ergebnis vereinigt wurde
      svg: r.svg,
      raster: rasterFiles[0],
      thumb,
      width: r.w,
      height: r.h,
    });
    state.historyId = meta.id;
    state.historyName = meta.name || null;
    src.savedId = meta.id;
    await refreshHistory();
    if (!silent) toast('In der Historie gespeichert');
  } catch (err) {
    console.error(err);
    toast(`Historie konnte nicht gespeichert werden: ${err.message || err}`, true);
  }
}

async function refreshHistory() {
  try {
    state.history = await window.api.history.list();
  } catch (err) {
    console.error(err);
    state.history = [];
  }
  renderHistory();
}

/**
 * Historie wurde anderswo geändert (Handy-Zugriff ↔ PC, oder hier selbst): Liste neu laden, kurz
 * gesammelt. Wurde der gerade geöffnete Eintrag gelöscht, gilt das Bild wieder als ungespeichert –
 * sonst würde das nächste Speichern einen Eintrag aktualisieren, den es nicht mehr gibt.
 */
let historySyncTimer = null;
function onHistoryChanged() {
  clearTimeout(historySyncTimer);
  historySyncTimer = setTimeout(async () => {
    const id = state.historyId;
    await refreshHistory();
    if (id && state.historyId === id && !state.history.some((e) => e.id === id)) state.historyId = null;
  }, 150);
}

const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const nameCollator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
const HISTORY_SORTS = ['date-desc', 'date-asc', 'name-asc', 'name-desc'];

/** Historie nach der gewählten Reihenfolge sortieren (Datum = zuletzt gespeichert, wie angezeigt). */
function sortHistory(items) {
  const sort = HISTORY_SORTS.includes(ui.historySort) ? ui.historySort : 'date-desc';
  const date = (e) => e.updated || e.created || 0;
  const byName = (a, b) => nameCollator.compare(a.name || '', b.name || '');
  const cmp = {
    'date-desc': (a, b) => date(b) - date(a),
    'date-asc': (a, b) => date(a) - date(b),
    'name-asc': (a, b) => byName(a, b) || date(b) - date(a),
    'name-desc': (a, b) => byName(b, a) || date(b) - date(a),
  }[sort];
  return [...items].sort(cmp);
}

// Eintrag, dessen Name gerade bearbeitet wird – übersteht ein Neuzeichnen der Liste
let historyRename = null; // { id, value, fresh }

function startRename(e) {
  historyRename = { id: e.id, value: e.name || '', fresh: true };
  renderHistory();
}

/** Eingabefeld für den Namen (Enter oder Klick daneben übernimmt, Esc bricht ab). */
function renameInput(e) {
  const r = historyRename;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'name-edit';
  input.value = r.value;
  input.maxLength = 200;
  const finish = async (save) => {
    if (historyRename !== r) return; // schon erledigt
    historyRename = null;
    const name = input.value.trim();
    if (!save || !name || name === e.name) { renderHistory(); return; }
    try {
      await window.api.history.rename(e.id, name);
      if (state.merge?.id === e.id) { state.merge.name = name; renderMergePanel(); }
      if (state.historyId === e.id) {
        // geöffneter Eintrag: exportierte Dateien heißen ab jetzt so (auch die schon vorbereiteten zum Herausziehen)
        state.historyName = name;
        if (state.result) scheduleDragPrepare();
      }
      await refreshHistory();
    } catch (err) {
      toast(`Umbenennen fehlgeschlagen: ${cleanError(err)}`, true);
      renderHistory();
    }
  };
  input.addEventListener('input', () => { r.value = input.value; });
  input.addEventListener('keydown', (ev) => {
    ev.stopPropagation(); // keine Tastenkürzel der App beim Tippen
    if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
    if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => { if (input.isConnected) finish(true); });
  for (const type of ['click', 'dblclick', 'pointerdown']) input.addEventListener(type, (ev) => ev.stopPropagation());
  requestAnimationFrame(() => {
    if (!input.isConnected) return;
    input.focus();
    if (r.fresh) input.select();
    r.fresh = false;
  });
  return input;
}

/*
 * Historie-Spalte: solange sie leer ist, eingeklappt (mehr Platz für die Vorschau); der erste Eintrag blendet
 * sie ein. Der Knopf „Historie“ übersteuert das, bis die Historie das nächste Mal von leer auf den ersten
 * Eintrag wechselt – dann gilt wieder die Automatik (der neue Eintrag soll sichtbar werden).
 */
let historyShown = null; // null = automatisch, sonst Wahl über den Knopf
let historyHadItems = null;

function syncHistoryVisibility() {
  const has = state.history.length > 0;
  if (historyHadItems === false && has) historyShown = null; // erster Eintrag: wieder automatisch → einblenden
  historyHadItems = has;
  const show = historyShown ?? has;
  if (document.body.classList.contains('history-hidden') === show) {
    document.body.classList.toggle('history-hidden', !show);
    requestAnimationFrame(renderMarkers);
  }
}

function renderHistory() {
  const list = $('#history-list');
  const q = $('#history-search').value.trim().toLowerCase();
  const items = sortHistory(state.history).filter((e) => !q || (e.name || '').toLowerCase().includes(q) || (e.originalName || '').toLowerCase().includes(q));
  list.replaceChildren();
  $('#history-empty').hidden = state.history.length > 0;
  syncHistoryVisibility();

  for (const e of items) {
    const li = document.createElement('li');
    li.className = 'history-item' + (e.id === state.historyId ? ' active' : '') + (e.id === state.merge?.id ? ' merged' : '');
    li.title = 'Klicken, um diese Umwandlung wieder zu öffnen';

    const thumb = document.createElement('div');
    thumb.className = 'thumb';
    if (e.thumb) {
      const img = document.createElement('img');
      img.src = e.thumb;
      img.alt = '';
      thumb.append(img);
    }

    const info = document.createElement('div');
    info.className = 'info';
    const name = document.createElement('div');
    name.className = 'name';
    if (historyRename?.id === e.id) {
      name.append(renameInput(e));
    } else {
      name.textContent = e.name || 'Bild';
      name.title = 'Doppelklick zum Umbenennen';
      name.addEventListener('dblclick', (ev) => { ev.stopPropagation(); startRename(e); });
    }
    const meta = document.createElement('div');
    meta.className = 'meta';
    const mode = { dither: 'Foto', edges: 'Linien', relief: 'Relief', sine: 'Zeichnung', art: 'Zeichnung', color: 'Farben' }[e.settings?.mode] || 'Fläche';
    const size = e.settings?.widthMm && e.width ? ` · ${round1(e.settings.widthMm)}×${round1((e.settings.widthMm * e.height) / e.width)} mm` : '';
    meta.textContent = `${mode}${size}`;
    const date = document.createElement('div');
    date.className = 'meta';
    date.textContent = dateFmt.format(new Date(e.updated || e.created));
    info.append(name, meta, date);

    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(...[
      iconButton('⤓', 'SVG speichern', async () => {
        const p = await window.api.history.exportSvg(e.id);
        if (p && WEB) toast(`${p} heruntergeladen`);
        else if (p) toast('SVG gespeichert', false, { label: 'Im Ordner zeigen', action: () => window.api.showInFolder(p) });
      }),
      iconButton('✎', 'Umbenennen', () => startRename(e)),
      iconButton('⧉', 'Duplizieren', async () => {
        try {
          await window.api.history.duplicate(e.id);
          await refreshHistory();
          toast(`„${e.name}“ dupliziert`);
        } catch (err) {
          toast(`Duplizieren fehlgeschlagen: ${cleanError(err)}`, true);
        }
      }),
      mergeButton(e),
      !WEB && iconButton('📁', 'Speicherordner öffnen', async () => {
        try {
          const r = await window.api.history.openFolder(e.id);
          if (r?.error) toast(`Ordner ließ sich nicht direkt öffnen (${r.error}) – versuche Dateimanager: ${r.dir}`, true);
        } catch (err) {
          toast(`Speicherordner öffnen fehlgeschlagen: ${cleanError(err)}`, true);
        }
      }),
      iconButton('✕', 'Aus Historie löschen', async () => {
        if (!confirm(`„${e.name}“ aus der Historie löschen?`)) return;
        await window.api.history.remove(e.id);
        if (state.historyId === e.id) state.historyId = null;
        await refreshHistory();
      }),
    ].filter(Boolean)); // Ordner öffnen gibt es im Browser nicht

    li.append(thumb, info, actions);
    li.addEventListener('click', (ev) => {
      if (ev.detail > 1 || historyRename) return; // Doppelklick (Umbenennen) öffnet nicht ein zweites Mal
      if (MOBILE.matches) setMobileTab('edit'); // Handy: Historie ist eine eigene Seite – zurück zum Bild
      openHistoryEntry(e.id);
    });
    list.append(li);
  }
}

function iconButton(text, title, onClick) {
  const b = document.createElement('button');
  b.className = 'icon-btn';
  b.textContent = text;
  b.title = title;
  b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    onClick();
  });
  return b;
}

async function openHistoryEntry(id) {
  try {
    // gespeichertes Ergebnisbild parallel laden und sofort zeigen – die Neuberechnung läuft dahinter
    const preview = window.api.history.loadPreview(id).catch(() => null);
    const { meta, original } = await window.api.history.load(id);
    await loadImage(meta.originalName || `${meta.name}.png`, new Uint8Array(original), {
      historyId: id,
      settings: meta.settings,
    });
    if (state.historyId === id) state.historyName = meta.name || null;
    const source = state.source;
    preview.then((p) => {
      // nur, solange dieser Eintrag offen ist und noch kein frisches Ergebnis vorliegt
      if (!p || state.source !== source || state.historyId !== id || state.result) return;
      showResult(new Blob([p.data], { type: p.type }), p.type === 'image/png' && meta.settings?.mode === 'dither');
    });
    // war das Ergebnis mit einem anderen Eintrag vereinigt: wiederherstellen
    if (meta.merge && state.historyId === id) {
      try {
        const layer = await loadMergeLayer(meta.merge.id);
        if (state.source !== source) return; // inzwischen anderes Bild geöffnet
        setMerge({ ...layer, top: meta.merge.top, opacity: meta.merge.opacity });
      } catch {
        if (state.source === source) toast(`Der damit vereinigte Eintrag „${meta.merge.name || '?'}“ ist nicht mehr in der Historie.`, true);
      }
    }
  } catch (err) {
    console.error(err);
    toast('Eintrag konnte nicht geladen werden.', true);
  }
}

/* ------------------------------------------------------------------ */
/* Mit einem Historie-Eintrag vereinigen                              */
/* ------------------------------------------------------------------ */

/*
 * Das aktuelle Ergebnis (state.baseResult) und das gespeicherte Ergebnis eines Historie-Eintrags
 * werden übereinandergelegt: Weiß ist durchsichtig, die obere Ebene wird mit der Deckkraft
 * („Überblenden“) abgeschwächt. Ändert sich eine Einstellung, rechnet runProcess das aktuelle
 * Ergebnis neu und vereinigt am Ende wieder (composeMerged); Reihenfolge und Deckkraft ändern nur
 * die Vereinigung, ohne neue Umwandlung.
 */

let mergeSeq = 0; // jede Vereinigung bekommt eine Nummer; nur die neueste darf ihr Ergebnis zeigen
let mergeRev = 0; // Stand der Vereinigen-Einstellungen (Reihenfolge, Deckkraft, Eintrag)
let mergeTimer = null;

const isRasterMode = (mode) => mode === 'dither' || mode === 'relief';

/** Ergebnis anzeigen und für Export, Herausziehen und Historie bereitstellen. */
function publishResult(r, rev = mergeRev) {
  state.result = r;
  if (rev === mergeRev) state.mergePending = false;
  scheduleDragPrepare();
  showPreview(r);
}

/** Vorschau des Ergebnisses: Flächen bzw. mit „Stiche in der Vorschau zeigen“ die geplanten Stiche. */
async function showPreview(r) {
  const s = state.settings;
  if (state.scaleTool) syncScaleUi(); // neues Ergebnis: gestickte Länge neu bestimmen
  if (state.checkTool) syncCheckUi();
  syncArtUi();
  // Radieren, Überlagert: die Flächen zeigen (die Stichvorschau hat andere Maße)
  if (s.embPreview && embFormats(s) && r.emb && !state.erasePaint && !state.checkTool && state.viewMode !== 'overlay') {
    try {
      const blob = await stitchPreviewBlob(r, s);
      if (r !== state.result) return;
      if (blob) {
        showResult(blob, false);
        renderEmbInfo(r);
        return;
      }
    } catch (err) {
      if (err.cancelled) return; // neuere Planung läuft – deren Vorschau folgt
      console.error(err);
    }
  }
  if (r !== state.result) return;
  showResult(r.preview.blob, r.preview.pixelated);
  renderEmbInfo(r);
}

/**
 * state.baseResult (ggf. mit dem gewählten Historie-Eintrag vereinigt) als Ergebnis zeigen.
 * inRun: Aufruf aus runProcess (Fortschritt und Abbruch regelt dann der Durchlauf).
 */
async function composeMerged(inRun = false) {
  const base = state.baseResult;
  const m = state.merge;
  if (!base) return;
  const seq = ++mergeSeq;
  const rev = mergeRev;
  if (!m) {
    publishResult(base, rev);
    if (!inRun && !state.processing) setBusy(false); // evtl. noch laufende Vereinigung ist damit hinfällig
    return;
  }
  const gen = state.generation;
  // geänderte Reihenfolge/Deckkraft machen diese Vereinigung nicht ungültig: Sie wird gezeigt und
  // danach mit den neuen Werten wiederholt (mergeRev / scheduleMerge)
  const stale = () => seq !== mergeSeq || gen !== state.generation || base !== state.baseResult;
  const { top, opacity } = m; // Werte dieses Durchgangs (Regler können sich währenddessen ändern)
  if (!inRun) setBusy(true);
  try {
    if (base.mode === 'color' || m.mode === 'color') {
      await composeColorMerge(base, m, top, opacity, stale, rev);
      return;
    }
    const gray = base.mode === 'relief' || m.mode === 'relief';
    const vector = !isRasterMode(base.mode) && !isRasterMode(m.mode);
    const ditherAlgo = base.mode === 'dither' ? base.settings.ditherAlgo : m.mode === 'dither' ? m.ditherAlgo : 'floyd';
    const res = await Pipeline.merge({
      w: base.w,
      h: base.h,
      bits: !base.gray8 && base.bits ? base.bits.slice() : null, // Kopien: das Basisergebnis bleibt erhalten
      gray8: base.gray8 ? base.gray8.slice() : null,
      alpha8: base.alpha8 ? base.alpha8.slice() : null, // Relief mit transparentem Hintergrund
      baseEmpty: base.outlineOnly || (!base.bits && !base.gray8),
      layer: { svg: m.svg, mode: m.mode, widthMm: m.widthMm },
      top,
      opacity,
      gray,
      vector,
      transparent: base.transparent,
      ditherAlgo,
    });
    if (stale()) return;
    let fillPath = null;
    if (res.trace) {
      const st = base.settings;
      fillPath = await window.api.trace({ bits: res.bits, w: res.w, h: res.h }, traceParams(st, base.mmPerPx, res.w, res.h, base.textBlocks), 'fill');
      if (stale()) return;
      if (st.shapeFit && fillPath) res.bits = rasterizePath(fillPath, res.w, res.h);
    }
    // SVG: je Bild eine eigene Ebene (wie im Modus Farben) – Rasterexporte und Stickdatei zeigen das
    // zusammengerechnete Ergebnis
    const layers = mergeLayers(base, m, top, opacity, res.topImageB64);
    const doc = { w: base.w, h: base.h, widthMm: base.widthMm, layers, outline: base.outline };
    const preview = { blob: new Blob([Encoders.svgDocument({ ...doc, preview: true })], { type: 'image/svg+xml' }), pixelated: false };
    if (res.aspectOff && !m.aspectWarned) {
      m.aspectWarned = true;
      toast('Der Historie-Eintrag hat ein anderes Seitenverhältnis – er wird mittig eingepasst.');
    }
    publishResult({
      ...base,
      bits: res.bits,
      gray8: res.gray8,
      alpha8: res.alpha8 || null,
      svg: Encoders.svgDocument(doc),
      svgLightBurn: Encoders.svgDocument({ ...doc, layers: lightBurnLayers(layers) }),
      preview,
      mode: gray ? 'relief' : res.trace ? 'vector' : 'dither',
      // Stickdatei: je Bild ein eigener (schwarzer) Farbblock wie die Ebenen im SVG
      emb: res.trace
        ? embSource({ mode: 'color', colors: mergeEmbColors(layers), outline: base.outline, outlineOnly: false, mmPerPx: base.mmPerPx })
        : null,
      embCache: null,
      outlineOnly: false, // die vereinigte Ebene ist Inhalt, nicht nur die Umrisslinie
      merge: { id: m.id, name: m.name, top, opacity },
    }, rev);
    renderMergePanel();
  } catch (err) {
    if (isCancelled(err)) {
      if (inRun) throw err;
      return;
    }
    if (stale()) return;
    console.error(err);
    // nicht immer wieder scheitern: Vereinigung aufheben und das eigene Ergebnis zeigen
    toast(`Vereinigen fehlgeschlagen: ${cleanError(err)}`, true);
    state.merge = null;
    mergeRev++;
    publishResult(base);
    renderMergePanel();
    renderHistory();
  } finally {
    if (!inRun && seq === mergeSeq && !state.processing) setBusy(false);
  }
}

/**
 * Vereinigen mit einem Farb-Ergebnis: Die Farbebenen bleiben, das andere Ergebnis kommt als eigene
 * Ebene(n) dazu (in einer Farbe, die im Bild nicht vorkommt). Rasterexporte zeigen die Ebenen
 * übereinander, die Stickdatei bekommt die zusätzliche Ebene als weiteren Farbblock.
 */
async function composeColorMerge(base, m, top, opacity, stale, rev) {
  const upperColor = top === 'current' ? base.mode === 'color' : m.mode === 'color';
  let topImageB64 = null;
  if (!upperColor && opacity > 0.001 && opacity < 0.999) {
    // obere Schwarz-Weiß-Ebene abgeschwächt: als Punktmuster rastern (wie beim Vereinigen ohne Farben)
    const res = await Pipeline.merge({
      w: base.w, h: base.h,
      bits: base.bits ? base.bits.slice() : null,
      gray8: base.gray8 ? base.gray8.slice() : null,
      alpha8: null,
      baseEmpty: base.outlineOnly || (!base.bits && !base.gray8),
      layer: { svg: m.svg, mode: m.mode, widthMm: m.widthMm },
      top, opacity, gray: false, vector: false, transparent: true,
      ditherAlgo: base.mode === 'dither' ? base.settings.ditherAlgo : m.mode === 'dither' ? m.ditherAlgo : 'floyd',
    });
    if (stale()) return;
    topImageB64 = res.topImageB64;
  }
  const layers = mergeLayers(base, m, top, opacity, topImageB64);
  const rgba8 = await rasterizeLayers(layers, base.w, base.h);
  if (stale()) return;
  const bits = new Uint8Array(base.w * base.h);
  for (let p = 0, i = 0; p < bits.length; p++, i += 4) bits[p] = rgba8[i + 3] > 127 && Math.min(rgba8[i], rgba8[i + 1], rgba8[i + 2]) < 250 ? 1 : 0;
  const doc = { w: base.w, h: base.h, widthMm: base.widthMm, layers, outline: base.outline };
  publishResult({
    ...base,
    bits, gray8: null, alpha8: null, rgba8,
    svg: Encoders.svgDocument(doc),
    svgLightBurn: Encoders.svgDocument({ ...doc, layers: lightBurnLayers(layers) }),
    preview: { blob: new Blob([Encoders.svgDocument({ ...doc, preview: true })], { type: 'image/svg+xml' }), pixelated: false },
    mode: 'color',
    transparent: base.mode === 'color' ? base.transparent : true,
    emb: embSource({ mode: 'color', colors: mergeEmbColors(layers), outline: base.outline, outlineOnly: false, mmPerPx: base.mmPerPx }),
    embSkipped: layers.filter((l) => l.items.some((it) => it.kind === 'image')).map((l) => l.label),
    embCache: null,
    outlineOnly: false,
    merge: { id: m.id, name: m.name, top, opacity },
  }, rev);
  renderMergePanel();
}

/**
 * Ebenenfarben von LightBurn (00–29). LightBurn ordnet importierte Farben der nächstliegenden Ebenenfarbe
 * zu – zwei ähnliche Farben landeten sonst in einer Ebene.
 */
const LIGHTBURN_COLORS = [
  '#000000', '#0000ff', '#ff0000', '#00e000', '#d0d000', '#ff8000', '#00e0e0', '#ff00ff', '#b4b4b4', '#0000a0',
  '#a00000', '#00a000', '#a0a000', '#c08000', '#00a0ff', '#a000a0', '#808080', '#7d87b9', '#bb7784', '#4a6fe3',
  '#d33f6a', '#8cd78c', '#f0b98d', '#f6c4e1', '#fa9ed4', '#500a78', '#b45a00', '#004754', '#86fa88', '#ffdb66',
];

const hexRgb = (hex) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  const s = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex || '');
  return s ? [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16)] : [0, 0, 0];
};

/**
 * Ebenen für „An LightBurn senden“: jede Ebene eine eigene LightBurn-Farbe, damit dort jede Ebene
 * (jede Bildfarbe beider Ergebnisse) als eigene Ebene ankommt. Schwarz-Weiß-Ebenen: ohne Farb-Ergebnis
 * die erste schwarz, die weiteren blau usw.; neben Farben blau. Farbebenen: die nächstliegende freie Farbe.
 */
function lightBurnLayers(layers) {
  const free = LIGHTBURN_COLORS.slice();
  const take = (c) => { free.splice(free.indexOf(c), 1); return c; };
  const hasColor = layers.some((l) => l.fromColor);
  const out = layers.map((l) => ({ ...l }));
  for (const l of out) {
    if (l.fromColor || !free.length) continue;
    l.color = take(hasColor && free.includes('#0000ff') ? '#0000ff' : free[0]);
  }
  const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  for (const l of out) {
    if (!l.fromColor || !free.length) continue;
    const rgb = hexRgb(l.color);
    let best = free[0];
    for (const c of free) if (dist(hexRgb(c), rgb) < dist(hexRgb(best), rgb)) best = c;
    l.color = take(best);
  }
  return out;
}

/**
 * Ebenen eines Ergebnisses (SVG) im Pixelraum des aktuellen Ergebnisses: Farb-Ergebnisse behalten
 * ihre Farbebenen (je Farbe eine), alle anderen werden eine Ebene. Pfade werden umgerechnet
 * (mittig eingepasst wie beim Zusammenrechnen), Bilder behalten ihre Transformation.
 */
function svgLayersOf(svg, w, h, { label, prefix = '', id, widthMm, isColor = false, color = null }) {
  const doc = Encoders.parseSvg(svg);
  if (!doc) return [];
  const sc = Math.min(w / doc.w0, h / doc.h0);
  const fit = [sc, 0, 0, sc, (w - doc.w0 * sc) / 2, (h - doc.h0 * sc) / 2];
  const place = (it) => {
    const m = Encoders.mulMatrix(fit, it.m);
    if (it.kind === 'image') return { ...it, m };
    const d = Encoders.transformPath(it.d, m);
    // gleichmäßige Skalierung: Pfad umgerechnet, Linienbreite mit
    return d != null ? { ...it, d, width: (it.width || 0) * m[0], m: [1, 0, 0, 1, 0, 0] } : { ...it, m };
  };
  let items = doc.items.map(place);
  // nur eine Umrisslinie: dann ist sie der Inhalt des Eintrags
  if (!items.length && doc.outline) {
    items = [place({
      kind: 'stroke', d: doc.outline.d, width: Math.max(1, 0.2 / ((widthMm || 100) / doc.w0)),
      m: [1, 0, 0, 1, doc.outline.x, doc.outline.y], color: '#000000',
    })];
  }
  // Farb-Ergebnis (auch ein gespeichertes „Farben + …“): Ebenen behalten; sonst alles eine Ebene
  const grouped = items.some((it) => it.group && (isColor || /^farbe-/.test(it.group.id)));
  if (!grouped) return [{ id, label, color, items }];
  // Farb-Ergebnis: je Farbebene eine eigene Ebene in ihrer Farbe
  const byGroup = new Map();
  for (const it of items) {
    const key = it.group ? it.group.id : '';
    if (!byGroup.has(key)) byGroup.set(key, { id: `${id}-${byGroup.size + 1}`, label: prefix + (it.group ? it.group.label : label), color: it.color || '#000000', items: [], fromColor: true });
    byGroup.get(key).items.push(it);
  }
  return [...byGroup.values()];
}

/**
 * Ebenen des vereinigten SVG, von unten nach oben: aktuelles Ergebnis und Historie-Eintrag je als
 * eigene Ebene(n) mit ihren Vektoren bzw. Rasterbildern – ein Farb-Ergebnis mit allen Farbebenen.
 * Die obere Seite entfällt bei 0 % Deckkraft; bei Zwischenwerten wird sie durch ihr abgeschwächtes
 * Rasterbild (topImageB64) ersetzt – außer bei Farbebenen, die bleiben voll.
 */
function mergeLayers(base, m, top, opacity, topImageB64) {
  const { w, h } = base;
  let current = svgLayersOf(base.svg, w, h, { label: 'Aktuelles Ergebnis', id: 'ebene-aktuell', widthMm: base.widthMm, isColor: base.mode === 'color' });
  let history = svgLayersOf(m.svg, w, h, { label: m.name || 'Historie-Eintrag', prefix: `${m.name || 'Historie'}: `, id: 'ebene-historie', widthMm: m.widthMm, isColor: m.mode === 'color' });
  // Anzeige, SVG, Raster und Stickdatei: Originalfarben – Schwarz-Weiß-Ebenen schwarz (in der Stickdatei
  // ein eigener schwarzer Faden). Eigene Farben je Ebene bekommt nur das SVG für LightBurn (lightBurnLayers)
  for (const l of [...current, ...history]) if (!l.fromColor) l.color = '#000000';
  const upperIsColor = (top === 'current' ? current : history).some((l) => l.fromColor);
  if (opacity <= 0.001) {
    if (top === 'current') current = []; else history = [];
  } else if (topImageB64 && !upperIsColor) {
    const list = top === 'current' ? current : history;
    const first = list[0] || { id: top === 'current' ? 'ebene-aktuell' : 'ebene-historie', label: top === 'current' ? 'Aktuelles Ergebnis' : m.name || 'Historie-Eintrag' };
    const weak = [{ ...first, items: [{ kind: 'image', b64: topImageB64, x: 0, y: 0, w, h, m: [1, 0, 0, 1, 0, 0] }] }];
    if (top === 'current') current = weak; else history = weak;
  }
  return top === 'current' ? [...history, ...current] : [...current, ...history];
}

/** Ebenen als Farbbild (RGBA, w × h; leer = durchsichtig) – für PNG/JPG/BMP und Vorschau-Details. */
async function rasterizeLayers(layers, w, h) {
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (const l of layers) {
    for (const it of l.items) {
      ctx.setTransform(...it.m);
      if (it.kind === 'image') {
        const bin = atob(it.b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        ctx.imageSmoothingEnabled = !!it.smooth;
        ctx.globalCompositeOperation = 'multiply'; // Weiß ist durchsichtig
        ctx.drawImage(bmp, it.x, it.y, it.w, it.h);
        ctx.globalCompositeOperation = 'source-over';
        bmp.close();
      } else if (it.kind === 'fill') {
        ctx.fillStyle = l.color;
        ctx.fill(new Path2D(it.d), 'evenodd');
      } else {
        ctx.strokeStyle = l.color;
        ctx.lineWidth = Math.max(1, it.width);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke(new Path2D(it.d));
      }
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return ctx.getImageData(0, 0, w, h).data;
}

/** Stickebenen aus den Ebenen der Vereinigung: Flächen als Füllstich, Linien als Steppstich (Bilder entfallen). */
function mergeEmbColors(layers) {
  const out = [];
  for (const l of layers) {
    const fills = l.items.filter((it) => it.kind === 'fill' && it.m.every((v, i) => v === [1, 0, 0, 1, 0, 0][i]));
    const strokes = l.items.filter((it) => it.kind === 'stroke' && it.m.every((v, i) => v === [1, 0, 0, 1, 0, 0][i]));
    // own: eigener Farbblock, auch wenn die Ebene davor dieselbe Garnfarbe hat (je Bild/Farbe ein Faden)
    if (fills.length) out.push({ d: fills.map((it) => it.d).join(' '), hex: l.color, name: l.label, key: `${l.id}:fill`, kind: 'fill', own: true });
    if (strokes.length) out.push({ d: strokes.map((it) => it.d).join(' '), hex: l.color, name: l.label, key: `${l.id}:line`, kind: 'line', own: !fills.length });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Modus Farben: Farbliste                                            */
/* ------------------------------------------------------------------ */

/**
 * Bearbeitung einer Farbe ändern (Schlüssel: from = ursprüngliche Bildfarbe). patch-Werte
 * undefined entfernen den Eintrag; leere Bearbeitungen fallen weg.
 */
function editColor(from, patch) {
  const edits = (state.settings.colorEdits || []).map((e) => ({ ...e }));
  let e = edits.find((x) => x.from === from);
  if (!e) edits.push((e = { from }));
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || v === '') delete e[k];
    else e[k] = v;
  }
  setSetting('colorEdits', edits.filter((x) => Object.keys(x).length > 1));
}

/** Liste der Farbebenen (Reihenfolge = Ebenen im SVG bzw. Stickreihenfolge, von unten nach oben). */
function renderColorList() {
  const box = $('#color-list');
  const r = state.baseResult;
  const layers = r && r.mode === 'color' ? r.colorLayers || [] : [];
  box.textContent = '';
  $('#btn-color-reset').disabled = !(state.settings.colorEdits || []).length;
  if (!layers.length) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = r && r.mode === 'color' ? 'Keine Farben gefunden.' : 'Die Farben erscheinen nach der Umwandlung.';
    box.append(p);
    updatePickUi();
    return;
  }
  let n = 0;
  for (const l of layers) {
    const row = document.createElement('div');
    row.className = 'color-row' + (l.off ? ' off' : '');
    row.dataset.from = l.from;

    const on = document.createElement('input');
    on.type = 'checkbox';
    on.checked = !l.off;
    on.title = l.off ? 'Farbe ausgeben' : 'Farbe weglassen (z. B. Stofffarbe)';
    on.addEventListener('change', () => editColor(l.from, { off: on.checked ? undefined : true }));

    const pick = document.createElement('input');
    pick.type = 'color';
    pick.value = l.hex;
    pick.title = { image: 'Farbe ändern', gray: 'Graustufe ändern (wird in Grau umgerechnet)' }[state.settings.colorPalette] || 'Farbe ändern (rastet auf das nächste Garn ein)';
    pick.addEventListener('change', () => editColor(l.from, { to: pick.value }));

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = `${l.off ? '–' : ++n} · ${l.name}`;
    name.title = `${l.name} ${l.hex}${l.merged.length ? ` – zusammengeführt mit ${l.merged.length} weiteren Farbe(n)` : ''}`;

    const pct = document.createElement('span');
    pct.className = 'pct';
    const share = l.share * 100;
    pct.textContent = share < 0.1 ? '< 0,1 %' : `${share.toFixed(share < 10 ? 1 : 0).replace('.', ',')} %`;

    const into = document.createElement('select');
    into.title = 'Mit einer anderen Farbe zusammenführen';
    const opt0 = document.createElement('option');
    opt0.value = '';
    opt0.textContent = '⇢';
    into.append(opt0);
    for (const o of layers) {
      if (o === l) continue;
      const opt = document.createElement('option');
      opt.value = o.from;
      opt.textContent = `→ ${o.name}`;
      into.append(opt);
    }
    into.addEventListener('change', () => into.value && editColor(l.from, { into: into.value }));

    const tools = [on, pick, name, pct, into];
    const edited = l.edited || l.merged.length;
    if (edited) {
      const undo = document.createElement('button');
      undo.className = 'btn btn-small icon';
      undo.textContent = '↺';
      undo.title = 'Änderungen an dieser Farbe zurücknehmen (auch Zusammenführen)';
      undo.addEventListener('click', () => {
        const all = [l.from, ...l.merged];
        setSetting('colorEdits', (state.settings.colorEdits || []).filter((e) => !all.includes(e.from)));
      });
      tools.push(undo);
    }
    row.append(...tools);
    box.append(row);
  }
  updatePickUi();
}

/* ------------------------------------------------------------------ */
/* Pipette (Modus Farbflächen)                                        */
/* ------------------------------------------------------------------ */

/*
 * Klick ins Original zeigt die angeklickte Farbe in der Farbliste (Zeile wird markiert).
 * Die Pipette im Farbwähler (ColorPop) schaltet Eyedrop scharf: Der nächste Klick ins Original übernimmt
 * die Farbe für dieses Farbfeld. Eine Lupe zeigt dabei die Pixel unter dem Mauszeiger. Gelesen wird das
 * echte Bild (ggf. restauriert), nicht die Vorschau mit Schraffur und Rahmen.
 */
const EYEDROP_ICON = '<svg class="btn-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5l4 4"/><path d="M16 4l4 4-2 2-4-4z"/><path d="M14 8l-8.5 8.5L4 20l3.5-1.5L16 10"/></svg>';
const LOUPE_PX = 11; // Bildpunkte je Seite in der Lupe
const LOUPE_ZOOM = 12; // Bildschirmpunkte je Bildpunkt
const LOUPE_TOUCH_SPAN = 40; // Finger/Stift: so viele Bildschirmpunkte zeigt die Lupe (Finger trifft nicht pixelgenau)

/**
 * Bildpunkte je Seite der Lupe: Maus LOUPE_PX; Finger/Stift LOUPE_TOUCH_SPAN Bildschirmpunkte
 * (srcPerScreen: Quellpunkte je Bildschirmpunkt). span: feste Breite in Bildschirmpunkten (z. B. Ecken anpassen).
 */
function loupeSize(e, srcPerScreen, span = 0) {
  if (!span && (!e.pointerType || e.pointerType === 'mouse')) return LOUPE_PX;
  return Math.max(LOUPE_PX, Math.min(81, Math.round((span || LOUPE_TOUCH_SPAN) * srcPerScreen) | 1));
}
const Eyedrop = { target: null }; // { apply(hex), cancel(), base (Bild zum Ablesen, sonst das Arbeitsbild), loading (base wird noch berechnet) } solange die Pipette scharf ist

/** Klick ins Original zeigt die Farbe in der Liste: Modus Farbflächen, Farben vorhanden, keine Klickpunkte fürs Freistellen. */
function colorPickActive() {
  const r = state.baseResult;
  return !!state.source && !state.perspEdit && !state.lightPaint && !state.scaleTool && state.settings.mode === 'color' && !!(r && r.mode === 'color' && r.colorLayers && r.colorLayers.length);
}

/** Zustand der Original-Ansicht: Klickpunkte fürs Freistellen, Pipette oder Farbe in der Liste zeigen. */
function updatePickUi() {
  const s = state.settings;
  if (Eyedrop.target && !state.source) armEyedrop(null, true);
  const bgPick = (usesSeeds(s.bgRemove) || isSam(s.bgRemove)) && !!state.source && !state.perspEdit && !state.lightPaint && !state.scaleTool;
  const pane = $('#pane-original');
  pane.classList.toggle('pickable', bgPick || colorPickActive() || !!Eyedrop.target);
  pane.dataset.pick = Eyedrop.target ? 'eyedrop' : bgPick ? (isSam(s.bgRemove) ? 'sam' : s.bgRemove) : 'colorlist';
  if (!Eyedrop.target && !(colorPickActive() && !bgPick)) hideLoupe();
}

/** Pipette scharf schalten (target: { apply(hex), cancel() }) oder ausschalten (null; cancelled: abgebrochen). */
function armEyedrop(target, cancelled = false) {
  if (target && state.perspEdit) setPerspEdit(false); // Pipette braucht das Arbeitsbild, nicht das unveränderte
  if (target && state.lightPaint) setLightPaint(false); // Klicks gehören dann der Pipette
  if (target && state.scaleTool) setScaleTool(false);
  const old = Eyedrop.target;
  Eyedrop.target = target || null;
  if (old && old !== target && cancelled && old.cancel) old.cancel();
  if (!Eyedrop.target) hideLoupe();
  if (old !== Eyedrop.target) updatePickUi();
}

/** Bildpunkte um den Mauszeiger aus dem echten Bild: { d (RGBA, size×size), size, rgb (Mittel 3×3) } oder null. */
const eyedropCanvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(LOUPE_PX, LOUPE_PX) : document.createElement('canvas');
eyedropCanvas.width = eyedropCanvas.height = LOUPE_PX;
function eyedropSample(img, e, from = null, span = 0) {
  if (!from && Eyedrop.target?.loading) return null;
  // aufgehellt/abgedunkelt, sonst restauriert, sonst das Original – so wie es umgewandelt wurde
  // (from: andere Quelle, z. B. das unveränderte Foto beim Ecken anpassen)
  const bmp = from || Eyedrop.target?.base || state.lastLitBase || state.lastViewBase || (state.source && state.source.bitmap);
  const fc = imageFractionClamped(img, e);
  // Ecken anpassen (from): Punkte dürfen etwas außerhalb des Fotos liegen – dann zeigt die Lupe den Rand
  // (außerhalb durchsichtig); Pipette und Farbklick nur im Bild
  const f = from && fc ? imageFractionRaw(img, e) : imageFractionFromEvent(img, e);
  if (!bmp || !f || !fc) return null;
  const px = Math.floor(from ? f.x * bmp.width : Math.min(bmp.width - 1, f.x * bmp.width));
  const py = Math.floor(from ? f.y * bmp.height : Math.min(bmp.height - 1, f.y * bmp.height));
  const size = loupeSize(e, bmp.width / fc.dw, span), r = size >> 1;
  if (eyedropCanvas.width !== size) eyedropCanvas.width = eyedropCanvas.height = size;
  const ctx = eyedropCanvas.getContext('2d', { willReadFrequently: true });
  let d;
  try {
    ctx.clearRect(0, 0, size, size);
    // Teile außerhalb des Bildes bleiben durchsichtig
    ctx.drawImage(bmp, px - r, py - r, size, size, 0, 0, size, size);
    d = ctx.getImageData(0, 0, size, size).data;
  } catch {
    return null; // Bild inzwischen freigegeben
  }
  // Farbe: Mittel der deckenden Pixel im 3×3-Feld – einzelne Rauschpixel (JPEG) verfälschen sie nicht
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let y = r - 1; y <= r + 1; y++) {
    for (let x = r - 1; x <= r + 1; x++) {
      const i = (y * size + x) * 4;
      if (d[i + 3] < 128) continue;
      sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++;
    }
  }
  return { d, size, rgb: n ? [sr / n, sg / n, sb / n] : null };
}

/** SVG-Ergebnis als Vektor für die Lupe: { url, svg (Element), vb [x, y, w, h] } – je Vorschau-Adresse einmal geladen. */
const resultVec = { url: null, svg: null, vb: null };
function resultVecSource(img) {
  if (resultVec.url === img.src) return resultVec.svg ? resultVec : null;
  const url = img.src;
  resultVec.url = url;
  resultVec.svg = null;
  const blob = url === state.resultUrl ? state.resultBlob : null;
  if (!blob) return null;
  blob.text().then((text) => {
    if (resultVec.url !== url) return;
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const svg = doc.documentElement;
    if (!svg || svg.nodeName !== 'svg' || doc.querySelector('parsererror')) return;
    svg.querySelectorAll('script, foreignObject').forEach((el) => el.remove());
    let vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some((v) => !Number.isFinite(v)) || vb[2] <= 0 || vb[3] <= 0) {
      const w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
      if (!(w > 0 && h > 0)) return;
      vb = [0, 0, w, h];
    }
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    resultVec.svg = document.importNode(svg, true);
    resultVec.vb = vb;
  }).catch(() => {});
  return null;
}

/** Vektor-Lupe freigeben (Messen beendet). */
function freeResultVec() {
  resultVec.url = null;
  resultVec.svg = null;
  const holder = document.querySelector('#loupe .loupe-vec');
  if (holder) holder.replaceChildren();
}

/**
 * Bildpunkte um den Mauszeiger im Ergebnis (für die Lupe bei „Maß prüfen“), wie eyedropSample.
 * Rasterergebnis (PNG-Vorschau, z. B. Foto/Punkte): das angezeigte Bild selbst – es hat die volle Auflösung,
 * gelesen wird Pixel für Pixel ohne Glättung. SVG: das SVG selbst als Ausschnitt (viewBox) – scharf bei
 * jeder Vergrößerung, ohne neu zu rastern; bis es geladen ist, bleibt die Lupe aus. Gezeigt wird dabei
 * derselbe Ausschnitt wie bei einem Raster von bis zu 4096 px. Durchsichtiges erscheint weiß.
 */
function resultLoupeSample(img, e) {
  const fr = eraseFrame();
  const f = imageFractionClamped(img, e);
  if (!fr || !f || !imageFractionFromEvent(img, e)) return null;
  if (!state.resultRaster) {
    const v = resultVecSource(img);
    if (!v) return null;
    const holder = document.querySelector('#loupe .loupe-vec');
    if (holder.firstChild !== v.svg) holder.replaceChildren(v.svg);
    const [x, y, w, h] = v.vb;
    const c = Math.min(1, 4096 / Math.max(fr.tw, fr.th));
    // Seitenlänge in SVG-Einheiten; am Finger LOUPE_TOUCH_SPAN Bildschirmpunkte
    const side = Math.max(LOUPE_PX * w / Math.max(1, fr.tw * c), e.pointerType && e.pointerType !== 'mouse' ? LOUPE_TOUCH_SPAN * w / f.dw : 0);
    const cx = x + f.x * w, cy = y + f.y * h;
    v.svg.setAttribute('viewBox', `${cx - side / 2} ${cy - side / 2} ${side} ${side}`);
    return { vec: true, rgb: null };
  }
  const W = img.naturalWidth, H = img.naturalHeight;
  if (!W || !H) return null;
  const px = Math.min(W - 1, Math.floor(f.x * W)), py = Math.min(H - 1, Math.floor(f.y * H));
  const size = loupeSize(e, W / f.dw), r = size >> 1;
  if (eyedropCanvas.width !== size) eyedropCanvas.width = eyedropCanvas.height = size;
  const ctx = eyedropCanvas.getContext('2d', { willReadFrequently: true });
  let d;
  try {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false; // 1:1 – echte Pixel, keine Mischwerte
    ctx.drawImage(img, px - r, py - r, size, size, 0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    d = ctx.getImageData(0, 0, size, size).data;
  } catch {
    return null;
  }
  const i = (r * size + r) * 4;
  return { d, size, rgb: d[i + 3] >= 128 ? [d[i], d[i + 1], d[i + 2]] : null };
}

/** Ebene, deren (ursprüngliche) Farbe der Pixelfarbe am nächsten liegt – auch zusammengeführte Farben zählen. */
function nearestColorLayer(rgb) {
  const layers = (state.baseResult && state.baseResult.colorLayers) || [];
  const gray = state.settings.colorPalette === 'gray';
  const lab = Colors.labOf(...rgb);
  let best = null, bestD = Infinity;
  for (const l of layers) {
    for (const hex of [l.from, ...l.merged]) {
      const c = Colors.fromHex(hex);
      if (!c) continue;
      const o = Colors.labOf(...c);
      // Graustufen: nur die Helligkeit vergleichen (die Ebenen sind nach Helligkeit getrennt)
      const dd = gray ? (lab[0] - o[0]) ** 2 : (lab[0] - o[0]) ** 2 + (lab[1] - o[1]) ** 2 + (lab[2] - o[2]) ** 2;
      if (dd < bestD) { bestD = dd; best = l; }
    }
  }
  return best;
}

function eyedropClick(e) {
  if (Eyedrop.target?.loading) { toast('Einen Moment – das Bild für die Pipette wird noch berechnet.'); return; }
  const smp = eyedropSample(e.currentTarget, e);
  if (!smp) return;
  if (!smp.rgb) { toast('Dort ist kein Bild (freigestellter Hintergrund).'); return; }
  const hex = Colors.toHex(smp.rgb);
  if (Eyedrop.target) {
    const t = Eyedrop.target;
    armEyedrop(null);
    t.apply(hex);
    return;
  }
  const l = nearestColorLayer(smp.rgb);
  if (l) showColorRow(l.from);
}

/** Zeile der Farbliste zeigen und kurz hervorheben. */
function showColorRow(from) {
  const row = $$('#color-list .color-row').find((el) => el.dataset.from === from);
  if (!row) return;
  revealInStage(row);
  row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  row.classList.remove('picked');
  void row.offsetWidth; // Animation neu starten
  row.classList.add('picked');
  row.addEventListener('animationend', () => row.classList.remove('picked'), { once: true });
}

/** Lupe: vergrößerte Pixel unter dem Mauszeiger, Fadenkreuz in der Mitte, darunter die Farbe. */
/**
 * Lupe neben dem Mauszeiger. smp: Bildpunkte (Standard: Arbeitsbild unter dem Zeiger). title: feste
 * Beschriftung (Messwerkzeuge) – dann ohne Farbwert und ohne Suche nach der nächsten Farbebene.
 */
function showLoupe(img, e, smp = eyedropSample(img, e), title = null) {
  if (!smp) { hideLoupe(); return; }
  const box = $('#loupe');
  const cv = box.querySelector('canvas');
  // Vektor (SVG-Ergebnis): Ausschnitt liegt schon in .loupe-vec, sonst Pixel aufs Canvas
  cv.hidden = !!smp.vec;
  box.querySelector('.loupe-vec').hidden = !smp.vec;
  if (!smp.vec) {
    const size = smp.size, z = Math.max(1, Math.round((LOUPE_PX * LOUPE_ZOOM) / size)), W = size * z;
    if (cv.width !== W) cv.width = cv.height = W;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#16181d';
    ctx.fillRect(0, 0, W, W);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        if (smp.d[i + 3] < 8) continue;
        ctx.fillStyle = `rgba(${smp.d[i]},${smp.d[i + 1]},${smp.d[i + 2]},${smp.d[i + 3] / 255})`;
        ctx.fillRect(x * z, y * z, z, z);
      }
    }
    // Mittelpixel markieren, bei großem Ausschnitt (Finger) mindestens so groß wie bei der Maus
    const m = Math.max(z, Math.round((LOUPE_ZOOM * W) / (LOUPE_PX * LOUPE_ZOOM)));
    const c = (size >> 1) * z + z / 2 - m / 2;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.strokeRect(c - 1, c - 1, m + 2, m + 2);
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(c + 1, c + 1, m - 2, m - 2);
  }
  const label = box.querySelector('.loupe-label');
  box.classList.toggle('titled', !!title); // ohne Farbkästchen
  if (title) {
    label.textContent = title;
    box.style.setProperty('--loupe-color', 'transparent');
  } else if (!smp.rgb) label.textContent = 'kein Bild';
  else {
    const hex = Colors.toHex(smp.rgb);
    const l = Eyedrop.target ? null : nearestColorLayer(smp.rgb);
    label.textContent = l ? `${hex} → ${l.name}` : hex;
    box.style.setProperty('--loupe-color', hex);
  }
  box.hidden = false;
  // neben den Mauszeiger, am Fensterrand auf die andere Seite; Finger/Stift: darüber (sonst verdeckt), oben kein Platz: darunter
  const bw = box.offsetWidth, bh = box.offsetHeight, gap = 18;
  let x = e.clientX + gap, y = e.clientY + gap;
  if (e.pointerType && e.pointerType !== 'mouse') {
    const lift = 56;
    x = Math.min(window.innerWidth - 4 - bw, e.clientX - bw / 2);
    y = e.clientY - lift - bh;
    if (y < 4) y = e.clientY + lift;
  } else {
    if (x + bw > window.innerWidth - 4) x = e.clientX - gap - bw;
    if (y + bh > window.innerHeight - 4) y = e.clientY - gap - bh;
  }
  box.style.left = `${Math.max(4, x)}px`;
  box.style.top = `${Math.max(4, y)}px`;
}

function hideLoupe() {
  const box = $('#loupe');
  if (box) box.hidden = true;
}

function bindEyedrop() {
  const img = $('#img-original');
  const loupeWanted = () => Eyedrop.target || (colorPickActive() && $('#pane-original').dataset.pick === 'colorlist');
  img.addEventListener('pointermove', (e) => {
    if (state.scaleTool || state.perspEdit) return; // Lupe gehört dem Maßstab (bindScale) bzw. den Ecken (bindPerspective)
    if (e.pointerType !== 'mouse' || !loupeWanted() || document.body.classList.contains('panning')) { hideLoupe(); return; }
    showLoupe(img, e);
  });
  img.addEventListener('pointerleave', hideLoupe);
  window.addEventListener('blur', hideLoupe);
  // Esc schaltet die Pipette ab (vor dem Abbrechen laufender Berechnungen)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !Eyedrop.target || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    armEyedrop(null, true);
  }, true);
}

/* ------------------------------------------------------------------ */
/* Farbwähler (ersetzt den eingebauten von Chromium)                  */
/* ------------------------------------------------------------------ */

/*
 * Electron zeigt für <input type="color"> den Farbwähler von Chromium. Dessen Pipette braucht
 * WebContentsDelegate::OpenEyeDropper, das Electron nicht umsetzt – der Knopf tut nichts. Deshalb
 * öffnet in der App jeder Klick auf ein Farbfeld diesen eigenen Farbwähler: Farbfläche, Farbton,
 * R/G/B und Hex, dazu eine Pipette, die die Farbe per Klick aus dem Original übernimmt (mit Lupe).
 * Übernommen wird beim Schließen (Klick daneben, Enter) über input + change am Farbfeld – die
 * bestehenden Handler bleiben damit unverändert. Esc verwirft. Im Browser (Handy-Zugriff) bleibt der
 * eingebaute Farbwähler – dort funktioniert seine Pipette (sogar außerhalb des Fensters).
 */
const ColorPop = { el: null, input: null, hsv: [0, 0, 0], start: '' };

function hsvToRgb([h, s, v]) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

function rgbToHsv([r, g, b], hue = 0) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = hue; // Grautöne behalten den bisherigen Farbton
  if (d) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  return [h, max ? d / max : 0, max];
}

function colorPopHex() {
  return Colors.toHex(hsvToRgb(ColorPop.hsv));
}

function buildColorPop() {
  const el = document.createElement('div');
  el.className = 'cpop';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Farbe wählen');
  el.innerHTML = `
    <div class="cpop-sv"><div class="cpop-thumb"></div></div>
    <div class="cpop-row">
      <button type="button" class="cpop-drop" title="Pipette: Farbe per Klick aus dem Original übernehmen (Esc bricht ab)" aria-label="Pipette">${EYEDROP_ICON}</button>
      <div class="cpop-swatch"></div>
      <div class="cpop-hue"><div class="cpop-thumb"></div></div>
    </div>
    <div class="cpop-fields">
      <label><input data-c="0" type="number" min="0" max="255" step="1" /><span>R</span></label>
      <label><input data-c="1" type="number" min="0" max="255" step="1" /><span>G</span></label>
      <label><input data-c="2" type="number" min="0" max="255" step="1" /><span>B</span></label>
      <label class="cpop-hex"><input data-c="hex" type="text" maxlength="7" spellcheck="false" /><span>Hex</span></label>
    </div>`;
  document.body.append(el);
  ColorPop.el = el;

  // Ziehen in Farbfläche und Farbtonleiste
  const drag = (area, onMove) => {
    area.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      area.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const r = area.getBoundingClientRect();
        onMove(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)));
        renderColorPop();
      };
      move(e);
      const up = () => { area.removeEventListener('pointermove', move); area.removeEventListener('pointerup', up); area.removeEventListener('pointercancel', up); };
      area.addEventListener('pointermove', move);
      area.addEventListener('pointerup', up);
      area.addEventListener('pointercancel', up);
    });
  };
  drag(el.querySelector('.cpop-sv'), (x, y) => { ColorPop.hsv = [ColorPop.hsv[0], x, 1 - y]; });
  drag(el.querySelector('.cpop-hue'), (x) => { ColorPop.hsv = [Math.min(359.9, x * 360), ColorPop.hsv[1], ColorPop.hsv[2]]; });

  for (const inp of el.querySelectorAll('.cpop-fields input')) {
    inp.addEventListener('input', () => {
      if (inp.dataset.c === 'hex') {
        const rgb = Colors.fromHex(inp.value.trim());
        if (!rgb) return;
        ColorPop.hsv = rgbToHsv(rgb, ColorPop.hsv[0]);
      } else {
        const rgb = hsvToRgb(ColorPop.hsv);
        const v = Number(inp.value);
        if (inp.value === '' || !Number.isFinite(v) || v < 0 || v > 255) return;
        rgb[Number(inp.dataset.c)] = Math.round(v);
        ColorPop.hsv = rgbToHsv(rgb, ColorPop.hsv[0]);
      }
      renderColorPop(inp);
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); closeColorPop(true); } });
  }

  el.querySelector('.cpop-drop').addEventListener('click', () => {
    const input = ColorPop.input;
    if (!input || !state.source) return;
    const before = ColorPop.start;
    closeColorPop(false);
    input.classList.add('picking');
    const base = input.pickBase?.(), target = {
      base,
      apply: (hex) => { input.classList.remove('picking'); setColorInput(input, hex); },
      cancel: () => { input.classList.remove('picking'); if (input.isConnected) openColorPop(input, before); },
    };
    if (base instanceof Promise) {
      target.base = null;
      target.loading = true;
      base.then((img) => { target.base = img; target.loading = false; }, (err) => {
        if (Eyedrop.target !== target) return;
        armEyedrop(null, true);
        if (!isCancelled(err)) toast(`Pipette nicht möglich: ${cleanError(err)}`, true);
      });
    }
    armEyedrop(target);
  });

  // Klick daneben übernimmt, Esc verwirft
  document.addEventListener('pointerdown', (e) => {
    if (!ColorPop.input || el.contains(e.target) || e.target === ColorPop.input) return;
    closeColorPop(true);
  }, true);
  window.addEventListener('keydown', (e) => {
    if (!ColorPop.input || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closeColorPop(false);
  }, true);
  window.addEventListener('resize', () => ColorPop.input && closeColorPop(true));
  // Seitenleiste gescrollt (auch beim Fokussieren eines halb sichtbaren Farbfelds): dem Farbfeld folgen,
  // erst schließen, wenn es nicht mehr zu sehen ist
  document.addEventListener('scroll', (e) => {
    if (!ColorPop.input || el.contains(e.target)) return;
    const r = ColorPop.input.getBoundingClientRect();
    if (!ColorPop.input.isConnected || r.bottom < 0 || r.top > window.innerHeight) closeColorPop(true);
    else placeColorPop();
  }, true);
  window.addEventListener('blur', () => ColorPop.input && closeColorPop(true));
}

/** Anzeige des Farbwählers; skip = Eingabefeld, in dem gerade getippt wird (nicht überschreiben). */
function renderColorPop(skip = null) {
  const el = ColorPop.el;
  const [h, s, v] = ColorPop.hsv;
  const hex = colorPopHex();
  const rgb = hsvToRgb(ColorPop.hsv);
  const sv = el.querySelector('.cpop-sv');
  sv.style.background = `linear-gradient(to top, #000, rgba(0, 0, 0, 0)), linear-gradient(to right, #fff, hsl(${h}, 100%, 50%))`;
  const st = sv.querySelector('.cpop-thumb');
  st.style.left = `${s * 100}%`;
  st.style.top = `${(1 - v) * 100}%`;
  st.style.background = hex;
  const ht = el.querySelector('.cpop-hue .cpop-thumb');
  ht.style.left = `${(h / 360) * 100}%`;
  ht.style.background = `hsl(${h}, 100%, 50%)`;
  el.querySelector('.cpop-swatch').style.background = hex;
  for (const inp of el.querySelectorAll('.cpop-fields input')) {
    if (inp === skip) continue;
    inp.value = inp.dataset.c === 'hex' ? hex : String(rgb[Number(inp.dataset.c)]);
  }
  const drop = el.querySelector('.cpop-drop');
  drop.disabled = !state.source;
  drop.title = state.source ? 'Pipette: Farbe per Klick aus dem Original übernehmen (Esc bricht ab)' : 'Pipette: erst ein Bild öffnen';
}

function openColorPop(input, startHex = null) {
  if (!ColorPop.el) buildColorPop();
  if (ColorPop.input) closeColorPop(true);
  const el = ColorPop.el;
  ColorPop.input = input;
  ColorPop.start = (input.value || '#000000').toLowerCase();
  ColorPop.hsv = rgbToHsv(Colors.fromHex(startHex || ColorPop.start) || [0, 0, 0]);
  renderColorPop();
  el.hidden = false;
  input.classList.add('cpop-open');
  placeColorPop();
}

/** Unter dem Farbfeld, sonst darüber; nie aus dem Fenster. */
function placeColorPop() {
  const el = ColorPop.el;
  const r = ColorPop.input.getBoundingClientRect();
  const w = el.offsetWidth, hh = el.offsetHeight, gap = 6;
  let x = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
  let y = r.bottom + gap;
  if (y + hh > window.innerHeight - 8) y = Math.max(8, r.top - gap - hh);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}

/** Schließen; commit = Farbe ans Farbfeld übergeben (nur wenn geändert). */
function closeColorPop(commit) {
  const input = ColorPop.input;
  if (!input) return;
  ColorPop.input = null;
  ColorPop.el.hidden = true;
  input.classList.remove('cpop-open');
  const hex = colorPopHex();
  if (commit && hex !== ColorPop.start) setColorInput(input, hex);
}

/** Farbe setzen wie der eingebaute Farbwähler: input- und change-Ereignis. */
function setColorInput(input, hex) {
  input.value = hex;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function bindColorPop() {
  if (WEB) return;
  // Klick (auch Enter/Leertaste) auf ein Farbfeld: eigenen Farbwähler statt des eingebauten öffnen
  document.addEventListener('click', (e) => {
    const input = e.target instanceof Element && e.target.closest('input[type=color]');
    if (!input || input.disabled) return;
    e.preventDefault();
    if (ColorPop.input === input) closeColorPop(true);
    else openColorPop(input);
  }, true);
}

/** Vereinigen-Einstellung geändert: neu vereinigen (nach einer laufenden Umwandlung). */
function scheduleMerge(delay = 60) {
  mergeRev++;
  state.mergePending = true;
  dragReady = false; // bis zum neuen Ergebnis nicht das veraltete herausziehen
  clearTimeout(mergeTimer);
  const tick = () => {
    if (!state.mergePending) return; // schon von runProcess erledigt
    if (state.processing) { mergeTimer = setTimeout(tick, 150); return; }
    composeMerged();
  };
  mergeTimer = setTimeout(tick, delay);
}

/** Gespeichertes Ergebnis eines Historie-Eintrags als Ebene laden. */
async function loadMergeLayer(id) {
  const { meta, svg } = await window.api.history.loadResult(id);
  const st = meta.settings || {};
  return { id, name: meta.name || 'Bild', svg, mode: st.mode || 'vector', widthMm: st.widthMm || 100, ditherAlgo: st.ditherAlgo || 'floyd' };
}

function setMerge(merge) {
  state.merge = merge;
  renderMergePanel();
  renderHistory();
  scheduleMerge(0);
}

async function startMerge(e) {
  if (!state.source || !state.baseResult) {
    return toast('Erst ein Bild öffnen und umwandeln – dann lässt sich ein Historie-Eintrag darüberlegen.', true);
  }
  if (e.id === state.historyId) return toast('Ein Eintrag lässt sich nicht mit sich selbst vereinigen.', true);
  const source = state.source;
  try {
    const layer = await loadMergeLayer(e.id);
    if (state.source !== source) return;
    const prev = state.merge;
    setMerge({ ...layer, top: prev?.top ?? 'history', opacity: prev?.opacity ?? 1 });
    $('#settings-scroll').scrollTop = 0; // Regler fürs Vereinigen stehen ganz oben
    toast(`Vereinigt mit „${layer.name}“`);
  } catch (err) {
    toast(`Eintrag konnte nicht geladen werden: ${cleanError(err)}`, true);
  }
}

function clearMerge() {
  if (!state.merge) return;
  state.merge = null;
  mergeRev++;
  clearTimeout(mergeTimer);
  renderMergePanel();
  renderHistory();
  composeMerged(); // zeigt wieder das eigene Ergebnis
}

function mergeButton(e) {
  const b = iconButton('⊕', 'Mit dem aktuellen Ergebnis vereinigen (übereinanderlegen)', () => startMerge(e));
  if (e.id === state.historyId) {
    b.disabled = true;
    b.title = 'Das ist das geöffnete Bild – zum Vereinigen einen anderen Eintrag wählen';
  }
  return b;
}

function renderMergePanel() {
  const m = state.merge;
  // Radieren: beim Vereinigen aus (andere Maße), danach wieder möglich – alle Wege rufen diese Funktion
  setErasePaint(state.erasePaint);
  setScaleTool(state.scaleTool);
  setCheckTool(state.checkTool);
  setRelief3d(state.relief3d);
  $('#merge-group').hidden = !m;
  syncEmbFormats(); // eine Vereinigung kann eine Stickdatei liefern
  $('#pane-result .pane-label').textContent = m ? `Ergebnis + ${m.name}` : 'Ergebnis';
  if (!m) return;
  $('#merge-name').textContent = m.name;
  $('#merge-name').title = m.name;
  for (const b of $$('#merge-order button')) b.classList.toggle('active', b.dataset.value === m.top);
  const pct = Math.round(m.opacity * 100);
  $('#merge-opacity').value = pct;
  $('#merge-opacity-out').textContent = `${pct} %`;
  const base = state.baseResult;
  let kind;
  if ((base && base.mode === 'color') || m.mode === 'color') {
    kind = 'Mit „Farben“: Die Farbebenen bleiben voll, nur eine Schwarz-Weiß-Ebene oben wird abgeschwächt (als Punktmuster).';
  } else if ((base && base.mode === 'relief') || m.mode === 'relief') kind = 'Ergebnis: Graustufenbild (Relief).';
  else if (base && !isRasterMode(base.mode) && !isRasterMode(m.mode) && (pct === 0 || pct === 100)) kind = 'Ergebnis: Vektor.';
  else kind = 'Ergebnis: Punktmuster als Bild im SVG – in LightBurn als Bild gravieren.';
  $('#merge-hint').textContent = `0 % = nur die untere Ebene, 100 % = beide voll. ${kind}`;
}

function bindMerge() {
  for (const b of $$('#merge-order button')) {
    b.addEventListener('click', () => {
      if (!state.merge || state.merge.top === b.dataset.value) return;
      state.merge.top = b.dataset.value;
      renderMergePanel();
      scheduleMerge(0);
    });
  }
  const slider = $('#merge-opacity');
  const setOpacity = (pct) => {
    if (!state.merge) return;
    state.merge.opacity = Math.min(100, Math.max(0, pct)) / 100;
    renderMergePanel();
    scheduleMerge();
  };
  slider.addEventListener('input', () => setOpacity(Number(slider.value)));
  slider.addEventListener('dblclick', () => setOpacity(100));
  $('#btn-merge-off').addEventListener('click', clearMerge);
}

/* ------------------------------------------------------------------ */
/* Filter: Liste, Auswahl mit Vorschaubildern, kleine Vorschau         */
/* ------------------------------------------------------------------ */

/**
 * Kleine Vorschau: base = Bild vor den Filtern (höchstens 1000 px), shown = Bild nach den Filtern. Gerechnet wird im
 * Worker und nur, wenn der Abschnitt zu sehen ist; beim Ziehen eines Reglers immer nur der neueste Stand.
 */
const filterView = { base: null, from: null, mask: null, shown: null, sig: null, busy: false, again: false, visible: false, compare: false, thumbsSig: null, seq: 0 };

/** Ausgangsbild der Filter-Vorschau setzen (null = kein Bild). Freigestellter Hintergrund ist durchsichtig. */
function setFilterBase(bitmap, mask = null) {
  const v = filterView;
  if (bitmap && v.from === bitmap && v.mask === mask) return;
  v.seq++;
  v.from = bitmap;
  v.mask = mask;
  v.sig = v.thumbsSig = null;
  if (!bitmap) {
    v.base = v.shown = null;
    drawFilterPreview();
    return;
  }
  const f = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const c = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * f)), Math.max(1, Math.round(bitmap.height * f)));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  if (mask) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, 0, 0, c.width, c.height);
  }
  v.base = c;
  refreshFilterPreview();
}

function drawFilterPreview() {
  const v = filterView, canvas = $('#filter-preview');
  // ohne Filter und mit geschlossener Auswahl bleibt der Abschnitt kurz
  $('#filter-view').hidden = !v.base || (!Filters.clean(state.settings.filters).length && $('#filter-gallery').hidden);
  if (!v.base) return;
  const any = Filters.active(state.settings.filters).length > 0;
  const img = v.compare || !any ? v.base : v.shown || v.base;
  if (canvas.width !== img.width || canvas.height !== img.height) { canvas.width = img.width; canvas.height = img.height; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  $('#filter-badge').textContent = v.compare || !any ? 'Ohne Filter' : 'Mit Filtern';
  $('#filter-note').textContent = any ? 'Halten = ohne Filter' : 'Noch kein Filter aktiv';
}

/** Vorschau und (falls offen) Auswahl neu rechnen, wenn sich etwas geändert hat. */
async function refreshFilterPreview() {
  const v = filterView;
  drawFilterPreview();
  if (!v.base || !v.visible) return;
  if (v.busy) { v.again = true; return; }
  v.busy = true;
  try {
    do {
      v.again = false;
      const seq = v.seq, list = Filters.active(state.settings.filters), sig = Filters.sig(list);
      if (v.sig !== sig) {
        const img = list.length ? await Pipeline.filterMini(v.base, { filters: list }) : null;
        if (seq !== v.seq) { v.again = !!v.base; continue; }
        v.shown = img;
        v.sig = sig;
        drawFilterPreview();
      }
      if (!v.again && !$('#filter-gallery').hidden && v.thumbsSig !== sig) {
        const imgs = await Pipeline.filterMini(v.base, { lists: Filters.FILTERS.map((f) => [...list, { t: f.id, on: true, p: Filters.defaults(f.id) }]) });
        if (seq !== v.seq) { v.again = !!v.base; continue; }
        v.thumbsSig = sig;
        $$('#filter-gallery canvas').forEach((c, i) => {
          c.width = imgs[i].width;
          c.height = imgs[i].height;
          c.getContext('2d').drawImage(imgs[i], 0, 0);
        });
      }
    } while (v.again);
  } catch (err) {
    // „Abbrechen“ beendet auch diesen Worker. Die Vorschau ist klein und gehört nicht zur Berechnung: kurz danach neu holen
    if (isCancelled(err)) setTimeout(refreshFilterPreview, 300);
    else console.error(err);
  } finally {
    v.busy = false;
  }
}

let filterUiKey = null; // für welche Liste die Karten gerade gebaut sind
let filterUiSig = null; // Liste samt Werten beim letzten Abgleich

/** Liste der Filter an die Einstellungen anpassen. */
function syncFilterUi() {
  const list = Filters.clean(state.settings.filters), host = $('#filter-list');
  const key = list.map((f) => f.t).join(), sig = JSON.stringify(list);
  // Liste geändert, während eine Pipette für einen Filter scharf ist: Karte und Bild der Pipette gelten nicht mehr
  if (filterUiSig !== sig && host.querySelector('.picking')) {
    for (const el of host.querySelectorAll('.picking')) el.classList.remove('picking');
    armEyedrop(null);
  }
  filterUiSig = sig;
  if (filterUiKey !== key) {
    filterUiKey = key;
    host.replaceChildren(...list.map((f, i) => filterCard(f, i, list.length)));
  }
  list.forEach((f, i) => {
    const card = host.children[i];
    card.classList.toggle('off', !f.on);
    card.querySelector('.filter-on').checked = f.on;
    for (const c of card.querySelectorAll('[data-param]')) c.set(f.p[c.dataset.param]);
  });
  $('#btn-filter-clear').hidden = !list.length;
  refreshFilterPreview();
}

/** Liste ändern: fn bekommt eine eigene Kopie. */
function editFilters(fn) {
  const list = Filters.clean(state.settings.filters);
  fn(list);
  setSetting('filters', list);
}

function filterCard(f, i, count) {
  const def = Filters.get(f.t), card = document.createElement('div');
  card.className = 'filter-card';
  const head = document.createElement('div');
  head.className = 'filter-head';
  const label = document.createElement('label'), on = document.createElement('input');
  label.className = 'check';
  label.title = `${def.desc} Häkchen aus = Filter überspringen.`;
  on.type = 'checkbox';
  on.className = 'filter-on';
  on.addEventListener('change', () => editFilters((l) => { l[i].on = on.checked; }));
  label.append(on, ` ${def.name}`);
  head.append(label);
  const swap = (d) => (l) => { [l[i], l[i + d]] = [l[i + d], l[i]]; };
  for (const [sign, title, off, fn] of [
    ['↑', 'Nach oben: früher anwenden', i === 0, swap(-1)],
    ['↓', 'Nach unten: später anwenden', i === count - 1, swap(1)],
    ['⧉', 'Verdoppeln', false, (l) => l.splice(i + 1, 0, structuredClone(l[i]))],
    ['✕', 'Entfernen', false, (l) => l.splice(i, 1)],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn';
    b.textContent = sign;
    b.title = title;
    b.setAttribute('aria-label', `${def.name}: ${title}`);
    b.disabled = off;
    b.addEventListener('click', () => editFilters(fn));
    head.append(b);
  }
  card.append(head);
  for (const q of def.params) {
    const c = paramControl(q, (v) => editFilters((l) => { l[i].p[q.key] = v; }));
    c.dataset.param = q.key;
    if (q.type === 'col') c.querySelector('input').pickBase = () => filterInput(i);
    card.append(c);
  }
  return card;
}

/**
 * Bild, das beim Filter an Stelle i ankommt – daraus liest die Pipette seiner Farbfelder. In voller Größe, sonst wären
 * dünne Linien schon mit dem Papier gemischt. Mit vorgeschalteten Filtern ein Promise (Worker).
 */
function filterInput(i) {
  const { from, mask } = filterView, before = Filters.active(Filters.clean(state.settings.filters).slice(0, i));
  if (!from || !before.length) return from;
  return Pipeline.filterProbe(from, before, Filters.usesMask(before) ? mask : null);
}

function showFilterGallery(on) {
  $('#filter-gallery').hidden = !on;
  $('#btn-filter-add').setAttribute('aria-expanded', String(on));
  $('#btn-filter-add').textContent = on ? 'Auswahl schließen' : '+ Filter hinzufügen';
  refreshFilterPreview();
}

function bindFilters() {
  const gallery = $('#filter-gallery');
  for (const f of Filters.FILTERS) {
    const b = document.createElement('button'), name = document.createElement('span');
    b.type = 'button';
    b.className = 'filter-thumb';
    b.title = f.desc;
    name.textContent = f.name.replace('korrektur', '\u00adkorrektur'); // Trennstelle für die schmale Kachel
    b.append(document.createElement('canvas'), name);
    b.addEventListener('click', () => {
      editFilters((l) => l.push({ t: f.id, on: true, p: Filters.defaults(f.id) }));
      showFilterGallery(false);
      $('#filter-list').lastElementChild?.scrollIntoView({ block: 'nearest' });
    });
    gallery.append(b);
  }
  $('#btn-filter-add').addEventListener('click', () => showFilterGallery(gallery.hidden));
  $('#btn-filter-clear').addEventListener('click', () => setSetting('filters', []));
  $('#btn-filter-large').addEventListener('click', () => {
    if (MOBILE.matches) setMobileTab('view');
    setViewMode('filtered');
  });
  // Vorher/Nachher: solange gedrückt (Maus, Finger, Leertaste)
  const compare = $('#btn-filter-compare');
  const hold = (on) => { if (filterView.compare !== on) { filterView.compare = on; drawFilterPreview(); } };
  compare.addEventListener('pointerdown', (e) => { if (e.button === 0) hold(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur', 'keyup']) compare.addEventListener(ev, () => hold(false));
  compare.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') hold(true); });
  compare.addEventListener('contextmenu', (e) => e.preventDefault()); // langes Drücken am Handy
  new IntersectionObserver((entries) => {
    filterView.visible = entries[entries.length - 1].isIntersecting;
    if (filterView.visible) refreshFilterPreview();
  }).observe($('#filter-group'));
}

/* ------------------------------------------------------------------ */
/* Modus Zeichnung: Stil, Regler, Kombination                         */
/* ------------------------------------------------------------------ */

/** Verwendete Stile in der Reihenfolge ihrer Plätze (Platz 1 = artStyle); '' = leer. */
function artSlots(s) {
  const n = { stack: 2, tones: 2, map: 5 }[s.artCombine] || 0;
  return [s.artStyle, ...Array.from({ length: n }, (_, i) => (s.artExtra && s.artExtra[i]) || '')];
}

/** Auswahlliste mit allen Stilen, nach Gruppen. */
function artOptions(select, empty = null) {
  select.replaceChildren();
  if (empty !== null) select.append(new Option(empty, ''));
  for (const name of [...new Set(Art.STYLES.map((st) => st.group))]) {
    const g = document.createElement('optgroup');
    g.label = name;
    for (const st of Art.STYLES) if (st.group === name) g.append(new Option(st.name, st.id));
    select.append(g);
  }
}

/** „Wellen (klassisch)“ in der Stilauswahl: rechnet im eigenen Modus 'sine' – alte Presets und Ergebnisse bleiben gleich. */
const ART_SINE = { id: 'sine', name: 'Wellen (klassisch)', desc: 'Waagrechte oder senkrechte Sinuswellen, deren Dichte der Helligkeit folgt (früher der Modus „Wellen“). Lässt sich nicht mit anderen Stilen kombinieren – dafür gibt es „Wellenzeilen“.' };
let lastDraw = 'art'; // zuletzt benutzter der beiden Zeichenmodi

function fillArtStyles() {
  const sel = $('#art-style');
  artOptions(sel);
  [...sel.querySelectorAll('optgroup')].find((g) => g.label === 'Schraffur').append(new Option(ART_SINE.name, ART_SINE.id));
  sel.addEventListener('change', () => {
    if (sel.value === ART_SINE.id) return setSetting('mode', 'sine');
    state.settings.artStyle = sel.value;
    if (state.settings.mode === 'art') setSetting('artStyle', sel.value);
    else enterArtMode('art');
  });
}

/** Modus Zeichnung (zuletzt benutzte Art), mit den Grundwerten für Laser bzw. Garn je nach Preset-Liste. */
function enterArtMode(mode = lastDraw) {
  const s = state.settings;
  if (s.mode === mode) return;
  if (mode === 'art' && s.artUse !== presetTab()) {
    if (s.artStrokeMm === ART_STROKE[s.artUse]) s.artStrokeMm = ART_STROKE[presetTab()];
    s.artUse = presetTab();
  }
  setSetting('mode', mode);
}

const artFmt = (q, v) => {
  const digits = (String(q.step).split('.')[1] || '').length;
  return `${Number(v).toFixed(digits).replace('.', ',')}${q.unit ? ` ${q.unit}` : ''}`;
};

/** Wert eines Reglers setzen; die Vorgabe wird nicht gespeichert (undefined löscht ebenso). */
function setArtParam(id, q, v) {
  const own = { ...(state.settings.artParams[id] || {}) }; // id: Art.paramKey
  if (v === undefined || v === q.def) delete own[q.key];
  else own[q.key] = v;
  const all = { ...state.settings.artParams };
  if (Object.keys(own).length) all[id] = own;
  else delete all[id];
  setSetting('artParams', all);
}

/** Einträge [Wert, Name, Gruppe?] in eine Auswahlliste schreiben. */
function fillOptions(select, options) {
  let group = null;
  for (const [v, name, label] of options) {
    if (label && group?.label !== label) { group = document.createElement('optgroup'); group.label = label; select.append(group); }
    (label ? group : select).append(new Option(name, v));
  }
}

/** Bedienelement eines Reglers (Aufbau wie in index.html, damit Aussehen und −/+-Knöpfe gleich sind); change(Wert). */
function paramControl(q, change) {
  const label = document.createElement('label');
  label.title = q.title || '';
  const text = document.createElement('span');
  let input;
  if (q.type === 'chk') {
    label.className = 'check';
    input = document.createElement('input');
    input.type = 'checkbox';
    label.append(input, ` ${q.label}`);
    input.addEventListener('change', () => change(input.checked));
  } else if (q.type === 'num') {
    label.className = 'slider';
    const out = document.createElement('output');
    text.append(`${q.label} `, out);
    input = document.createElement('input');
    input.type = 'range';
    Object.assign(input, { min: q.min, max: q.max, step: q.step });
    label.append(text, input);
    input.addEventListener('input', () => change(Number(input.value)));
    input.addEventListener('dblclick', () => change(q.def)); // wie bei den übrigen Reglern
    label.update = (v) => { out.textContent = artFmt(q, v); };
  } else if (q.type === 'col') {
    label.className = 'field color-field';
    text.textContent = q.label;
    input = document.createElement('input');
    input.type = 'color';
    label.append(text, input);
    input.addEventListener('change', () => change(input.value));
  } else {
    label.className = 'field';
    text.textContent = q.label;
    input = document.createElement(q.type === 'sel' ? 'select' : 'input');
    if (q.type === 'sel') fillOptions(input, q.options);
    else { input.type = 'text'; input.maxLength = 200; }
    label.append(text, input);
    input.addEventListener('change', () => change(input.value));
  }
  label.set = (v) => {
    if (q.type === 'chk') input.checked = v;
    else if (document.activeElement !== input || String(input.value) !== String(v)) input.value = v;
    label.update?.(v);
  };
  return label;
}

let artUiKey = ''; // welche Stile gerade Regler haben

/** Bedienelemente des Modus Zeichnung an die Einstellungen anpassen. */
function syncArtUi() {
  const s = state.settings;
  if (s.mode !== 'art' && s.mode !== 'sine') return;
  lastDraw = s.mode;
  const stitching = embFormats(s) || presetTab() === 'emb'; // Hinweise fürs Sticken
  const showNotes = (notes) => {
    $('#art-note').textContent = notes.join(' ');
    $('#art-note').hidden = !notes.length;
  };
  $('#art-style').value = s.mode === 'sine' ? ART_SINE.id : Art.style(s.artStyle).id;
  if (s.mode === 'sine') {
    $('#art-style-label').textContent = 'Stil';
    $('#art-desc').textContent = ART_SINE.desc;
    showNotes(stitching && (s.sineDensity > 1.2 || s.sineSpacingMm < 1.2)
      ? ['Zum Sticken sind die Wellen recht dicht: besser ab etwa 1,4 mm Linienabstand und höchstens etwa eine Welle je mm.'] : []);
    return;
  }
  const style = Art.style(s.artStyle), use = s.artUse;
  $('#art-desc').textContent = style.desc || '';
  const slots = artSlots(s), box = $('#art-slots');
  // weitere Stile
  const want = `${s.artCombine}|${(s.artMap && s.artMap.colors || []).join()}`;
  if (box.dataset.for !== want) {
    box.dataset.for = want;
    box.replaceChildren();
    const names = { stack: ['Zweiter Stil', 'Dritter Stil'], tones: ['Mittlere Stellen', 'Helle Stellen'], map: [2, 3, 4, 5, 6].map((i) => `Bereich ${i}`) }[s.artCombine] || [];
    names.forEach((name, i) => {
      if (s.artCombine === 'map' && s.artMap && i + 1 >= s.artMap.colors.length) return;
      const label = document.createElement('label');
      label.className = 'field';
      const text = document.createElement('span'), sel = document.createElement('select');
      text.append(...artSwatch(i + 1), name);
      artOptions(sel, '– leer –');
      sel.addEventListener('change', () => {
        const list = Array.from({ length: 5 }, (_, k) => state.settings.artExtra[k] || '');
        list[i] = sel.value;
        setSetting('artExtra', list);
      });
      label.dataset.slot = String(i);
      label.append(text, sel);
      box.append(label);
    });
  }
  for (const label of box.children) label.querySelector('select').value = slots[Number(label.dataset.slot) + 1] || '';
  $('#art-style-label').replaceChildren(...artSwatch(0), { one: 'Stil', stack: 'Erster Stil', tones: 'Dunkle Stellen', map: 'Bereich 1' }[s.artCombine] || 'Stil');
  $('#art-map-info').textContent = s.artMap
    ? `Farbkarte mit ${s.artMap.colors.length} Farbe${s.artMap.colors.length === 1 ? '' : 'n'} geladen.`
    : 'Noch keine Farbkarte geladen.';
  $('#btn-art-map-clear').disabled = !s.artMap;

  // Regler: je verwendetem Stil ein Abschnitt, bei mehreren einklappbar
  const used = [...new Set(slots)].filter((id) => Art.has(id)), host = $('#art-params');
  if (artUiKey !== `${use}|${used.join()}`) {
    artUiKey = `${use}|${used.join()}`;
    host.replaceChildren();
    for (const id of used) {
      const st = Art.style(id);
      const part = document.createElement(used.length > 1 ? 'details' : 'div');
      part.className = 'art-part';
      part.dataset.style = id;
      if (used.length > 1) {
        const sum = document.createElement('summary');
        sum.textContent = `Regler: ${st.name}`;
        part.append(sum);
      }
      for (const p of st.params) {
        const q = { ...p, def: Art.defOf(id, p, use) };
        const c = paramControl(q, (v) => setArtParam(Art.paramKey(id, use), q, v));
        c.dataset.param = q.key;
        part.append(c);
        if (q.key === 'font') {
          const more = document.createElement('button');
          more.type = 'button';
          more.className = 'btn btn-small btn-fonts-open';
          more.textContent = 'Schriften ansehen…';
          more.addEventListener('click', openFontsDialog);
          c.querySelector('select').dataset.fonts = '';
          part.append(more);
        }
      }
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'btn btn-small art-reset';
      reset.textContent = 'Regler zurücksetzen';
      reset.title = `Regler von „${st.name}“ auf die Vorgaben setzen`;
      reset.addEventListener('click', () => {
        const all = { ...state.settings.artParams };
        delete all[Art.paramKey(id, use)];
        setSetting('artParams', all);
      });
      part.append(reset);
      host.append(part);
    }
    markFontOptions(); // findet nur Auswahllisten, die schon im Dokument stehen
  }
  for (const part of host.children) {
    const st = Art.style(part.dataset.style), p = Art.paramsOf(st.id, s.artParams, use);
    for (const q of st.params) {
      const c = part.querySelector(`[data-param="${q.key}"]`);
      c.set(p[q.key]);
      c.hidden = !!q.if && !q.if[1].includes(p[q.if[0]]);
    }
    part.querySelector('.art-reset').disabled = !s.artParams[Art.paramKey(st.id, use)];
  }

  // KI: Form nur bei Stilen mit Strichrichtung, Regler der Umrisse nur, wenn es welche gibt
  $('#art-form').hidden = !Art.usedStyles(s).some((id) => Art.followsForm(id));
  $('#art-lines-opts').hidden = !artLinesOn(s);
  // SVG-Zeichnung allein: die Umrisse sind immer eine eigene Ebene
  const onlyLayer = Art.onlySvg(s);
  $('#art-lines-use').hidden = onlyLayer;
  $('#art-lines-min').hidden = !onlyLayer && s.artLinesUse !== 'layer';

  // „Je Farbe eine Ebene“ der SVG-Zeichnung ersetzt die Ebenen nach Helligkeit
  if (style.svgOnly && Art.paramsOf(style.id, s.artParams, use).colors) $('#art-layers').hidden = true;

  // Hinweise: Stil braucht ein SVG, Ergebnis der letzten Berechnung
  const notes = [];
  if (state.source && used.some((id) => Art.style(id).svgOnly)) {
    if (state.source.ext !== 'svg') notes.push('„SVG-Zeichnung“ braucht eine SVG-Datei als Bild – für Fotos einen anderen Stil wählen.');
    else if (s.perspective) notes.push('„SVG-Zeichnung“ und „Verzerrung korrigieren“ gehen nicht zusammen.');
    else if (state.source.svgGeo) {
      if (!state.source.svgGeo.shapes.length) notes.push('In der SVG-Datei wurden keine Flächen oder Linien gefunden.');
      if (state.source.svgGeo.hasText) notes.push('Text im SVG wird nicht gezeichnet – vorher in Pfade umwandeln.');
    }
  }
  if (used.some((id) => Art.style(id).svgOnly) && Filters.active(s.filters).length) notes.push('Filter wirken nicht auf „SVG-Zeichnung“ – sie zeichnet die Pfade selbst.');
  if (state.baseResult?.artNote && state.baseResult.mode === 'art') notes.push(state.baseResult.artNote);
  if (stitching) {
    const bad = used.filter((id) => Art.garnBad(id)).map((id) => `„${Art.style(id).name}“`);
    if (use === 'laser') notes.push('Zum Sticken liegen die Linien zu eng – „Grundwerte für“ auf „Garn (Sticken)“ stellen.');
    if (bad.length) notes.push(`${bad.join(', ')} ${bad.length > 1 ? 'bestehen' : 'besteht'} aus vielen einzelnen Teilen: die Maschine setzt hunderte Male ab, vernäht und schneidet. Gut zum Sticken sind durchgehende Linien wie „Eine Linie“, „Wellenzeilen“ und die Spiralen.`);
  }
  showNotes(notes);
}

/** Farbfeld der Farbkarte vor dem Namen eines Bereichs. */
function artSwatch(i) {
  const s = state.settings, c = s.artCombine === 'map' && s.artMap && s.artMap.colors[i];
  if (!c) return [];
  const el = document.createElement('i');
  el.className = 'swatch-dot';
  el.style.background = c;
  return [el];
}

/** Farbkarte: Bild mit bis zu sechs Farben in gleicher Form wie das Original. */
async function loadArtMap() {
  const res = await window.api.openImage();
  if (!res) return;
  const bytes = new Uint8Array(res.data);
  let bitmap;
  try {
    bitmap = isSvgFile(res.name, bytes) ? (await rasterizeSvg(bytes)).bitmap : await createImageBitmap(new Blob([bytes]));
  } catch {
    toast('Diese Farbkarte kann nicht gelesen werden.', true);
    return;
  }
  const src = state.source?.bitmap;
  if (src && Math.abs(bitmap.width / bitmap.height / (src.width / src.height) - 1) > 0.03) {
    toast('Die Farbkarte hat ein anderes Seitenverhältnis als das Bild – sie wird darauf gestreckt.');
  }
  let map;
  try {
    map = artMapOf(bitmap);
  } catch (err) {
    console.error(err);
    toast(`Farbkarte konnte nicht ausgewertet werden: ${cleanError(err)}`, true);
    return;
  } finally {
    bitmap.close();
  }
  setSetting('artMap', map);
}

/** Farbkarte aus einem Bild, höchstens 500 px lang. */
function artMapOf(bitmap) {
  const f = Math.min(1, 500 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * f)), h = Math.max(1, Math.round(bitmap.height * f));
  const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false; // keine Mischfarben an den Rändern
  ctx.drawImage(bitmap, 0, 0, w, h);
  return Art.encodeMap(ctx.getImageData(0, 0, w, h).data, w, h);
}

function bindArt() {
  $('#btn-art-seed').addEventListener('click', () => setSetting('artSeed', 1 + Math.floor(Math.random() * 99999)));
  $('#btn-art-map').addEventListener('click', loadArtMap);
  $('#btn-art-map-clear').addEventListener('click', () => setSetting('artMap', null));
}

/* ------------------------------------------------------------------ */
/* G-Code                                                             */
/* ------------------------------------------------------------------ */

/** G-Code eines Ergebnisses: { text, stats }. Gleiche Einstellungen werden nur einmal gerechnet. */
function gcodeOf(r, s) {
  const gc = Object.fromEntries(Object.keys(s).filter((k) => k.startsWith('gc')).map((k) => [k, s[k]]));
  const sig = JSON.stringify(gc);
  if (r.gcodeCache && r.gcodeCache.sig === sig) return r.gcodeCache.job;
  const entry = { sig, done: null, job: null };
  r.gcodeCache = entry;
  const at = cancelSeq;
  entry.job = Pipeline.gcode({ svg: r.svg, mmPerPx: r.widthMm / r.w, s: gc, name: baseName() }).then((res) => {
    entry.done = res;
    if (r === state.result) syncGcodeUi();
    return res;
  }, (err) => {
    if (r.gcodeCache === entry) r.gcodeCache = null;
    if (isCancelled(err)) { err.cancelled = true; if (at !== cancelSeq) err.user = true; }
    if (r === state.result) syncGcodeUi();
    throw err;
  });
  return entry.job;
}

const fmtMinutes = (sec) => {
  const m = Math.round(sec / 60);
  if (sec < 90) return `${Math.max(1, Math.round(sec))} s`;
  return m < 90 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
};

/** Ebenen des Ergebnisses mit eigener Leistung (ohne Umrisslinie, die eigene Felder hat). */
function gcodeLayers(r) {
  if (!r) return [];
  if (!r.gcodeLayers) r.gcodeLayers = Gcode.layersOf(r.svg);
  return r.gcodeLayers;
}

function syncGcodeUi() {
  const s = state.settings;
  if (!s.fmtGcode) return;
  const r = state.result, all = gcodeLayers(r), layers = all.filter((l) => l.key !== 'umriss'), box = $('#gc-layers');
  $('#gc-cut').hidden = !(s.outline || all.length > layers.length);
  // eine einzelne Ebene nur zeigen, wenn sie eigene Werte hat – sonst gelten einfach die Felder darüber
  const own = layers.some((l) => s.gcLayers[l.slot]), many = layers.length > 1 || own;
  box.hidden = !many;
  const key = many ? JSON.stringify(layers) : '';
  if (box.dataset.for !== key) {
    box.dataset.for = key;
    box.replaceChildren();
    if (many) {
      const head = document.createElement('div');
      head.className = 'gc-row gc-head';
      for (const t of ['Ebene', '%', 'mm/min', '×']) { const e = document.createElement('span'); e.textContent = t; head.append(e); }
      box.append(head);
      for (const l of layers) {
        const row = document.createElement('div');
        row.className = 'gc-row';
        row.dataset.key = l.key;
        const name = document.createElement('span'), dot = document.createElement('i');
        dot.className = 'swatch-dot';
        dot.style.background = l.color;
        name.title = l.label;
        name.append(dot, l.label);
        row.append(name);
        for (const [k, min, max, title] of [['power', 0, 100, 'Leistung in %'], ['speed', 1, 100000, 'Tempo in mm/min'], ['passes', 0, 50, 'Durchgänge (0 = Ebene auslassen)']]) {
          const input = document.createElement('input');
          input.type = 'number';
          Object.assign(input, { min, max, step: 1, title: `${l.label}: ${title}`, ariaLabel: `${l.label}: ${title}` });
          input.dataset.gc = k;
          input.addEventListener('change', () => {
            const v = Number(input.value), cur = { ...(state.settings.gcLayers[l.slot] || {}) };
            // leeres Feld: wieder die Vorgabe
            if (input.value.trim() === '' || !Number.isFinite(v)) delete cur[k];
            else cur[k] = Math.min(max, Math.max(min, k === 'passes' ? Math.round(v) : v));
            const next = { ...state.settings.gcLayers };
            if (Object.keys(cur).length) next[l.slot] = cur; else delete next[l.slot];
            setSetting('gcLayers', next);
          });
          row.append(input);
        }
        box.append(row);
      }
    }
  }
  for (const row of box.querySelectorAll('[data-key]')) {
    const l = layers.find((x) => x.key === row.dataset.key), v = Gcode.layerSettings(l, s), own = s.gcLayers[l.slot] || {};
    for (const input of row.querySelectorAll('input')) {
      const k = input.dataset.gc;
      if (document.activeElement !== input) input.value = v[k];
      input.classList.toggle('manual', k in own);
    }
  }
  $('#btn-gc-layers-reset').hidden = !own;
  const done = r && r.gcodeCache && r.gcodeCache.done, info = $('#gc-info');
  if (!done) { info.textContent = !r ? '' : r.gcodeCache ? 'G-Code wird berechnet …' : 'Laserzeit und Fahrbereich stehen hier, sobald der G-Code berechnet ist.'; return; }
  const { seconds, burnMm, lines, bounds } = done.stats;
  const mm = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
  info.textContent = !bounds ? 'Der G-Code ist leer – alle Ebenen haben 0 Durchgänge oder das Ergebnis ist leer.'
    : `Laserzeit grob ${fmtMinutes(seconds)} (ohne Beschleunigen) · ${burnMm >= 1000 ? `${mm(burnMm / 1000)} m` : `${mm(burnMm)} mm`} gebrannt · ${lines.toLocaleString('de-DE')} Zeilen · Fahrbereich X ${mm(bounds[0])} … ${mm(bounds[2])}, Y ${mm(bounds[1])} … ${mm(bounds[3])} mm.`
      + (s.gcOrigin !== 'center' && bounds[0] < -0.05 ? ` Der Überlauf fährt links über den Nullpunkt hinaus – Werkstück mindestens ${mm(-bounds[0])} mm vom Rand des Arbeitsbereichs entfernt auflegen.` : '');
}

function bindGcode() {
  $('#btn-gc-layers-reset').addEventListener('click', () => setSetting('gcLayers', {}));
}

/* ------------------------------------------------------------------ */
/* Testvorlagen                                                       */
/* ------------------------------------------------------------------ */

const TEST_KEY = 'pic2laser.testsheet';
const TEST_DEFAULTS = {
  font: '', kind: 'align', title: 'Ausrichtung', w: 100, h: 60, text: 4.5, mark: 9, border: true,
  title2: 'Linienabstand', from: 0.05, to: 0.25, count: 7, cols: 7, size: 10, gapX: 3, gapY: 4, label: 2.2,
  power: 30, speed: 1500, stroke: 0.1,
};
const testSheet = (() => { try { return { ...TEST_DEFAULTS, ...JSON.parse(localStorage.getItem(TEST_KEY) || '{}') }; } catch { return { ...TEST_DEFAULTS }; } })();

if (testSheet.font && !Fonts.has(testSheet.font)) testSheet.font = ''; // z. B. aus einer neueren Version

let testFont = null; // { id, glyphs } – geladene Schrift der Testvorlagen
let testFontTry = null; // { id, failed } – letzter Ladeversuch für die Vorschau
const testFontReady = () => !testSheet.font || testFont?.id === testSheet.font;

/** Gewählte Schrift bereitstellen. Geht das nicht: Fehler – ausgegeben wird nie in einer anderen Schrift. */
async function ensureTestFont() {
  while (!testFontReady()) {
    const id = testSheet.font;
    try {
      testFont = { id, glyphs: await loadFont(id) };
    } catch (err) {
      if (testSheet.font === id) throw new Error(`Schrift „${Fonts.get(id).name}“ konnte nicht geladen werden${isCancelled(err) ? ' (abgebrochen)' : `: ${cleanError(err)}`}`);
    }
  }
}

/** Schrift für die Vorschau laden – je Auswahl und Öffnen des Dialogs ein Versuch, die Auswahl bleibt erhalten. */
function loadTestFont() {
  if (testFontReady()) { testFontTry = null; return; } // wird die gescheiterte danach wieder gewählt: neuer Versuch
  if (testFontTry?.id === testSheet.font) return;
  const mine = testFontTry = { id: testSheet.font, failed: false };
  ensureTestFont().catch((err) => {
    mine.failed = true;
    if (testFontTry === mine) toast(err.message, true);
  }).then(renderTestSheet);
}

function testSheetLines() {
  const t = testSheet, font = t.font && testFontReady() ? testFont.glyphs : null;
  return t.kind === 'align'
    ? TestSheet.alignment({ w: t.w, h: t.h, title: t.title, text: t.text, mark: t.mark, border: t.border, font })
    : TestSheet.spacing({ from: t.from, to: t.to, count: t.count, cols: t.cols, size: t.size, gapX: t.gapX, gapY: t.gapY, title: t.title2, label: t.label, font });
}

function testSheetSvg(r, margin = 0) {
  const u = 20; // Einheiten je mm
  const d = Linework.toPath(r.polys.map((q) => q.map((v) => v * u)));
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${round3(r.w + 2 * margin)}mm" height="${round3(r.h + 2 * margin)}mm" viewBox="${-margin * u} ${-margin * u} ${round3((r.w + 2 * margin) * u)} ${round3((r.h + 2 * margin) * u)}">
  <path d="${d}" fill="none" stroke="#000000" stroke-width="${testSheet.stroke * u}" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;
}
const round3 = (v) => Math.round(v * 1000) / 1000;

let testSheetUrl = null;
function renderTestSheet() {
  const t = testSheet, dlg = $('#test-dialog');
  for (const b of $$('#test-kind button')) b.classList.toggle('active', b.dataset.value === t.kind);
  for (const el of dlg.querySelectorAll('[data-test-kind]')) el.hidden = el.dataset.testKind !== t.kind;
  for (const el of dlg.querySelectorAll('[data-test]')) {
    if (document.activeElement === el && el.type !== 'checkbox') continue;
    if (el.type === 'checkbox') el.checked = !!t[el.dataset.test]; else el.value = t[el.dataset.test];
  }
  loadTestFont(); // bis dahin zeigt die Vorschau die mitgelieferte
  const r = testSheetLines();
  if (testSheetUrl) URL.revokeObjectURL(testSheetUrl);
  testSheetUrl = URL.createObjectURL(new Blob([testSheetSvg(r, Math.max(r.w, r.h) * 0.03)], { type: 'image/svg+xml' }));
  $('#test-preview').src = testSheetUrl;
  const mm = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  const { stats } = testSheetGcode(r);
  $('#test-info').textContent = `${mm(r.w)} × ${mm(r.h)} mm · Laserzeit grob ${fmtMinutes(stats.seconds)}${r.steps ? ` · Abstände ${r.steps.map((v) => String(round3(v)).replace('.', ',')).join(' / ')} mm` : ''}${testFontReady() ? '' : ` · Schrift „${Fonts.get(t.font).name}“ ${testFontTry?.failed ? 'nicht geladen, Vorschau in der mitgelieferten' : 'wird geladen …'}`}`;
}

function testSheetGcode(r) {
  const t = testSheet, name = t.kind === 'align' ? 'Ausrichtungstest' : 'Linienabstandstest';
  return Gcode.build({ w: r.w, h: r.h, name, layers: [{ key: 'test', label: name, power: t.power, speed: t.speed, passes: 1, lines: r.polys }] },
    { ...Gcode.optionsOf(state.settings), overscan: 0 });
}

function bindTestSheets() {
  const dlg = $('#test-dialog');
  fillOptions($('#test-font'), Fonts.OPTIONS);
  $('#test-font').dataset.fonts = '';
  const save = () => { try { localStorage.setItem(TEST_KEY, JSON.stringify(testSheet)); } catch { /* nur Komfort */ } renderTestSheet(); };
  $('#btn-test').addEventListener('click', () => { testFontTry = null; renderTestSheet(); dlg.showModal(); });
  for (const b of $$('#test-kind button')) b.addEventListener('click', () => { testSheet.kind = b.dataset.value; save(); });
  for (const el of dlg.querySelectorAll('[data-test]')) {
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => {
      if (el.type === 'checkbox') testSheet[el.dataset.test] = el.checked;
      else if (el.type === 'number') {
        const v = Number(el.value);
        if (el.value.trim() === '' || !Number.isFinite(v) || v < Number(el.min) || v > Number(el.max)) return; // während der Eingabe
        testSheet[el.dataset.test] = v;
      } else testSheet[el.dataset.test] = el.value.slice(0, 80);
      save();
    });
    el.addEventListener('blur', renderTestSheet); // ungültige Eingabe zurücknehmen
  }
  $('#btn-test-reset').addEventListener('click', () => { Object.assign(testSheet, TEST_DEFAULTS, { kind: testSheet.kind }); save(); });
  const fileName = () => (testSheet.kind === 'align' ? 'Ausrichtungstest' : 'Linienabstandstest');
  const run = async (fn) => { try { await fn(); } catch (err) { toast(`Testvorlage fehlgeschlagen: ${cleanError(err)}`, true); } };
  const exportAs = (ext) => run(async () => {
    await ensureTestFont();
    const r = testSheetLines();
    const written = await window.api.exportFiles({ baseName: fileName(), files: [{ ext, data: ext === 'svg' ? testSheetSvg(r) : testSheetGcode(r).text }] });
    if (written) toast(WEB ? `${written[0]} heruntergeladen` : 'Testvorlage gespeichert', false, WEB ? null : { label: 'Im Ordner zeigen', action: () => window.api.showInFolder(written[0]) });
  });
  $('#btn-test-svg').addEventListener('click', () => exportAs('svg'));
  $('#btn-test-gcode').addEventListener('click', () => exportAs('gcode'));
  $('#btn-test-lightburn').addEventListener('click', () => run(async () => {
    await ensureTestFont();
    const res = await window.api.lightburnSend({ baseName: fileName(), files: [{ ext: 'svg', data: testSheetSvg(testSheetLines()) }] });
    toast(res.ok ? 'Testvorlage an LightBurn gesendet' : res.message, !res.ok);
  }));
}

/* ------------------------------------------------------------------ */
/* Ansichten „Überlagert“ und „Angepasst“                             */
/* ------------------------------------------------------------------ */

/** Ansicht „Überlagert“: Original deckungsgleich unter das Ergebnis legen (ohne den Rand der Umrisslinie). */
function renderUnderLayer() {
  const layer = $('#under-layer'), img = $('#img-result'), fr = eraseFrame();
  const on = state.viewMode === 'overlay' && !!state.source && !!fr && !!img.naturalWidth && !!state.result;
  layer.hidden = !on;
  if (!on) return;
  let under = layer.firstElementChild;
  if (!under) { under = new Image(); under.alt = ''; under.draggable = false; layer.append(under); }
  if (under.src !== state.source.url) under.src = state.source.url;
  const iw = img.clientWidth, ih = img.clientHeight, sc = Math.min(iw / img.naturalWidth, ih / img.naturalHeight);
  const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
  Object.assign(under.style, {
    left: `${img.offsetLeft + (iw - dw) / 2 + (fr.pad / fr.tw) * dw}px`,
    top: `${img.offsetTop + (ih - dh) / 2 + (fr.pad / fr.th) * dh}px`,
    width: `${(fr.w / fr.tw) * dw}px`,
    height: `${(fr.h / fr.th) * dh}px`,
  });
}

/** Bild, Maske und Einstellungen des letzten Durchlaufs für die Ansicht „Angepasst“ merken. */
function setLook(source, mask, s) {
  state.look = { source, mask, s: { ...s }, for: state.source };
  refreshLook();
}

/** Ansicht „Angepasst“ neu rechnen – nur, wenn sie gerade zu sehen ist. */
async function refreshLook() {
  const look = state.look, img = $('#img-look');
  if (state.viewMode !== 'filtered') return;
  if (!look || look.for !== state.source) { img.removeAttribute('src'); return; }
  if (look.shown) return;
  look.shown = true;
  try {
    const bytes = await Pipeline.filtered(look.source, look.mask, look.s);
    if (look !== state.look) return;
    if (state.lookUrl) URL.revokeObjectURL(state.lookUrl);
    state.lookUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
    img.src = state.lookUrl;
  } catch (err) {
    look.shown = false;
    // „Abbrechen“ beendet auch diesen Worker – wie die Filter-Vorschau kurz danach neu rechnen
    if (isCancelled(err)) setTimeout(() => { if (look === state.look) refreshLook(); }, 300);
    else console.error(err);
  }
}

/* ------------------------------------------------------------------ */
/* Ansicht                                                            */
/* ------------------------------------------------------------------ */

function bindView() {
  for (const btn of $$('#view-mode button')) {
    btn.addEventListener('click', () => {
      state.toolPrevView = null; // selbst umgeschaltet: beim Beenden eines Werkzeugs so lassen
      setViewMode(btn.dataset.value);
      // Handy: jede Seite der Leiste unten merkt sich ihre Ansicht
      if (MOBILE.matches && mobileViewModes[document.body.dataset.mtab]) mobileViewModes[document.body.dataset.mtab] = btn.dataset.value;
    });
  }
  setViewMode(state.viewMode);

  // Knöpfe: zur nächsten Zoomstufe, Mittelpunkt der Ansicht bleibt stehen
  $('#zoom-in').addEventListener('click', () => setZoomValue(ZOOM_STEPS.find((z) => z > state.zoom + 0.01) ?? ZOOM_MAX));
  $('#zoom-out').addEventListener('click', () => setZoomValue([...ZOOM_STEPS].reverse().find((z) => z < state.zoom - 0.01) ?? ZOOM_MIN));
  $('#zoom-fit').addEventListener('click', () => setZoomValue(1));

  // Mausrad zoomt auf die Mausposition (Trackpad: Pinch zoomt, zwei Finger verschieben)
  $('#panes').addEventListener('wheel', (e) => {
    if (!state.source) return;
    // Mausrad: deltaY in festen Schritten (meist 100/120 bzw. Zeilen), kein seitlicher Anteil.
    // Trackpad-Wischen liefert kleine, fließende Werte – das bleibt normales Scrollen.
    const mouseWheel = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
    if (!e.ctrlKey && !mouseWheel) return;
    e.preventDefault();
    const scroller = e.target.closest('.pane-scroll');
    if (!scroller) return;
    const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    const factor = Math.exp(-delta * (e.ctrlKey && !mouseWheel ? 0.01 : 0.0015));
    setZoomValue(state.zoom * factor, { scroller, x: e.clientX, y: e.clientY });
  }, { passive: false });

  // Verschieben mit gedrückter Maustaste (erst ab einigen Pixeln – ein Klick setzt weiterhin Punkte)
  let drag = null;
  let suppressClick = false;
  for (const scroller of $$('.pane-scroll')) {
    scroller.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      // Strg/Cmd + Ziehen = Datei herausziehen statt verschieben (Original und Ergebnis)
      if (e.button === 0 && (e.ctrlKey || e.metaKey)) return;
      // Malen (Bereiche aufhellen): linke Taste bzw. ein Finger im Original malt statt zu verschieben
      if (e.button === 0 && state.lightPaint && e.target.id === 'img-original') return;
      // Maßstab: linke Taste bzw. ein Finger im Original zieht die Strecke
      if (e.button === 0 && state.scaleTool && e.target.id === 'img-original') return;
      // Radieren: linke Taste bzw. ein Finger im Ergebnis radiert
      if (e.button === 0 && state.erasePaint && e.target.id === 'img-result') return;
      // Maß prüfen: linke Taste bzw. ein Finger im Ergebnis misst
      if (e.button === 0 && state.checkTool && e.target.id === 'img-result') return;
      if (e.button === 1) e.preventDefault(); // kein Auto-Scroll-Modus
      drag = { scroller, x: e.clientX, y: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop, moved: false, id: e.pointerId };
    });
  }
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      document.body.classList.add('panning');
    }
    drag.scroller.scrollLeft = drag.left - dx;
    drag.scroller.scrollTop = drag.top - dy;
  });
  window.addEventListener('pointerup', () => {
    if (drag && drag.moved) suppressClick = true;
    drag = null;
    document.body.classList.remove('panning');
  });
  // Zwei Finger (Handy, Tablet): zoomen um die Mitte zwischen den Fingern, dabei verschieben.
  // Ein Finger verschiebt wie die Maus oben; touch-action: none in styles.css hält den Browser heraus.
  const touches = new Map(); // pointerId → { x, y }
  let pinch = null;
  const pinchInfo = () => {
    const [a, b] = [...touches.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  for (const scroller of $$('.pane-scroll')) {
    scroller.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2 && state.source) {
        drag = null; // kein Verschieben mit einem Finger mehr
        suppressClick = true; // zweiter Finger setzt keinen Klickpunkt
        // Bildpunkt unter der Fingermitte (Anteil an der Bildgröße) – bleibt während der Geste unter den Fingern
        const info = pinchInfo();
        const r = scroller.querySelector('img').getBoundingClientRect();
        pinch = {
          scroller, zoom: state.zoom, dist: info.dist,
          fx: r.width ? (info.x - r.left) / r.width : 0.5,
          fy: r.height ? (info.y - r.top) / r.height : 0.5,
        };
      }
    });
  }
  window.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || touches.size !== 2) return;
    const now = pinchInfo();
    if (!pinch.dist) return;
    setZoomValue(pinch.zoom * (now.dist / pinch.dist), { scroller: pinch.scroller, x: now.x, y: now.y });
    // Absolut statt schrittweise: den Bildpunkt vom Gestenbeginn wieder genau unter die Fingermitte legen.
    // Schrittweises Verschieben läuft weg – Scrollpositionen werden je Schritt auf ganze Pixel gerundet.
    const r = pinch.scroller.querySelector('img').getBoundingClientRect();
    pinch.scroller.scrollLeft += r.left + pinch.fx * r.width - now.x;
    pinch.scroller.scrollTop += r.top + pinch.fy * r.height - now.y;
  });
  const touchEnd = (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
  };
  window.addEventListener('pointerup', touchEnd);
  window.addEventListener('pointercancel', touchEnd);

  // Klick nach dem Verschieben nicht als Punkt werten
  $('#img-original').addEventListener('click', (e) => {
    if (!suppressClick) return;
    suppressClick = false;
    e.stopImmediatePropagation();
  }, true);
  window.addEventListener('pointerdown', () => { suppressClick = false; }, true);

  // Scrollpositionen beider Ansichten synchron halten
  const scrolls = $$('.pane-scroll');
  let syncing = false;
  for (const el of scrolls) {
    el.addEventListener('scroll', () => {
      if (syncing) return;
      syncing = true;
      const fx = el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth);
      const fy = el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
      for (const other of scrolls) {
        if (other === el) continue;
        other.scrollLeft = fx * (other.scrollWidth - other.clientWidth);
        other.scrollTop = fy * (other.scrollHeight - other.clientHeight);
      }
      requestAnimationFrame(() => { syncing = false; });
    });
  }

  $('#btn-toggle-history').addEventListener('click', () => {
    historyShown = document.body.classList.contains('history-hidden');
    document.body.classList.toggle('history-hidden', !historyShown);
    requestAnimationFrame(renderMarkers);
  });
  $('#history-search').addEventListener('input', renderHistory);
  const sortSel = $('#history-sort');
  sortSel.value = HISTORY_SORTS.includes(ui.historySort) ? ui.historySort : 'date-desc';
  sortSel.addEventListener('change', () => { ui.historySort = sortSel.value; saveUi(); renderHistory(); });
  $('#btn-clear-history').addEventListener('click', async () => {
    if (await window.api.history.clear()) {
      state.historyId = null;
      if (state.source) state.source.savedId = null;
      await refreshHistory();
    }
  });

  $('#btn-export').addEventListener('click', exportCurrent);
  $('#btn-lightburn').addEventListener('click', sendToLightBurn);
  $('#btn-save-history').addEventListener('click', () => saveToHistory(false));

  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    if (e.key === 'o') { e.preventDefault(); $('#btn-open').click(); }
    if (e.key === 'k') { e.preventDefault(); $('#btn-camera').click(); }
    if (e.key === 'e') { e.preventDefault(); if (state.result) exportCurrent(); }
    if (e.key === 's') { e.preventDefault(); if (state.result) saveToHistory(false); } // nur sichern, keine Datei
    if (e.key === 'l') { e.preventDefault(); if (state.result) sendToLightBurn(); }
  });
}

/**
 * Stufenloser Zoom. anchor = { scroller, x, y }: Der Bildpunkt unter (x, y) bleibt stehen.
 * Ohne anchor bleibt die Mitte der Ansicht stehen.
 */
function setZoomValue(value, anchor = null) {
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, value));
  const scroller = anchor?.scroller || $$('.pane-scroll').find((el) => el.offsetParent) || $('.pane-scroll');
  const img = scroller.querySelector('img');
  const rect = scroller.getBoundingClientRect();
  const ax = anchor ? anchor.x : rect.left + rect.width / 2;
  const ay = anchor ? anchor.y : rect.top + rect.height / 2;
  // relative Lage des Ankerpunkts im Bild vor dem Zoom
  const before = img.getBoundingClientRect();
  const fx = before.width ? (ax - before.left) / before.width : 0.5;
  const fy = before.height ? (ay - before.top) / before.height : 0.5;

  state.zoom = z;
  document.documentElement.style.setProperty('--zoom', z);
  $('#zoom-label').textContent = `${Math.round(z * 100)} %`;

  // nach dem Umbruch so scrollen, dass derselbe Bildpunkt wieder unter dem Anker liegt
  const after = img.getBoundingClientRect();
  scroller.scrollLeft += after.left + fx * after.width - ax;
  scroller.scrollTop += after.top + fy * after.height - ay;
  renderMarkers();
}

/**
 * Bild unter einen offenen Werkzeug-Kasten (Maßstab, Entzerren, Maß prüfen, Radieren) rücken,
 * sonst verdeckt er obere Ecken und Punkte. Der Abstand oben verkleinert den Bildbereich; das Bild
 * passt sich per CSS (object-fit) an. Bei Zoom über 100 % ändert sich damit auch die Bildgröße,
 * deshalb bleibt der Bildpunkt in der Mitte der Ansicht stehen.
 * Am PC bekommen alle sichtbaren Bilder denselben Abstand, damit Original und Ergebnis in „Geteilt“
 * gleich groß bleiben (der Kasten liegt nur in einem davon). Am Handy liegen sie übereinander,
 * dort rückt nur das Bild mit dem Kasten.
 */
function fitPanesUnderBoxes() {
  const panes = $$('#pane-original, #pane-look, #pane-result');
  const pads = panes.map((pane) => {
    const box = [...pane.querySelectorAll(':scope > .scale-box')].find((b) => !b.hidden);
    return box && pane.offsetParent ? Math.round(box.offsetTop + box.offsetHeight + 6) : 0;
  });
  const common = Math.max(0, ...pads);
  $('#relief3d').style.setProperty('--box', `${pads[2]}px`); // 3D-Ansicht beginnt unter ihrem Kasten
  const changes = [];
  panes.forEach((pane, i) => {
    const scroll = pane.querySelector('.pane-scroll');
    const px = MOBILE.matches ? pads[i] : (pane.offsetParent ? common : 0);
    const pad = px ? `${px}px` : '';
    if (scroll.style.paddingTop === pad) return;
    // Bildpunkt in der Mitte der Ansicht vor der Änderung merken
    const img = scroll.querySelector('img');
    const view = scroll.getBoundingClientRect();
    const before = img.getBoundingClientRect();
    const cx = view.left + view.width / 2, cy = view.top + view.height / 2;
    changes.push({
      scroll, img, cx, cy,
      fx: before.width ? (cx - before.left) / before.width : 0.5,
      fy: before.height ? (cy - before.top) / before.height : 0.5,
    });
    scroll.style.paddingTop = pad;
  });
  if (!changes.length) return;
  for (const { scroll, img, cx, cy, fx, fy } of changes) {
    const after = img.getBoundingClientRect();
    scroll.scrollLeft += after.left + fx * after.width - cx;
    scroll.scrollTop += after.top + fy * after.height - cy;
  }
  renderMarkers();
}

/**
 * Klickpunkte (Plus/Minus) als eigene Ebene über dem Original – unabhängig von
 * Bildgröße und Zoom immer gleich groß und sofort sichtbar.
 */
function renderMarkers() {
  renderEraseLayer();
  renderUnderLayer();
  renderCheckLayer();
  const layer = $('#marker-layer');
  const img = $('#img-original');
  const mode = state.settings.bgRemove;
  const points = !state.source ? [] : usesSeeds(mode)
    ? state.settings.bgSeeds.map((p) => ({ ...p, positive: false }))
    : isSam(mode) ? state.settings.samPoints : [];
  layer.textContent = '';
  const paint = !!state.lightPaint && !!state.source;
  const scale = !!state.scaleTool && !!state.source;
  if (!img.naturalWidth || (!points.length && !state.perspEdit && !paint && !scale)) return;
  // Lage des Bildinhalts (object-fit: contain) innerhalb des <img>
  const iw = img.clientWidth, ih = img.clientHeight;
  const sc = Math.min(iw / img.naturalWidth, ih / img.naturalHeight);
  const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
  const ox = img.offsetLeft + (iw - dw) / 2, oy = img.offsetTop + (ih - dh) / 2;
  if (state.perspEdit) {
    renderPerspHandles(layer, { ox, oy, dw, dh });
    return;
  }
  if (paint) renderLightStrokes(layer, { ox, oy, dw, dh });
  if (scale) {
    renderScaleLine(layer, { ox, oy, dw, dh });
    return; // Klickpunkte fürs Freistellen ruhen
  }
  for (const p of points) {
    const m = document.createElement('div');
    m.className = `marker ${p.positive ? 'plus' : 'minus'}`;
    m.style.left = `${ox + p.x * dw}px`;
    m.style.top = `${oy + p.y * dh}px`;
    layer.append(m);
  }
}

/* ------------------------------------------------------------------ */
/* Toast                                                              */
/* ------------------------------------------------------------------ */

let toastTimer = null;
function toast(msg, isError = false, action = null) {
  const el = $('#toast');
  el.replaceChildren(document.createTextNode(msg));
  if (action) {
    const b = document.createElement('button');
    b.className = 'btn btn-small';
    b.textContent = action.label;
    b.addEventListener('click', action.action);
    el.append(b);
  }
  el.classList.toggle('error', isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  // 8 s, mit Knopf 11 s – genug Zeit, auch längere Meldungen zu lesen
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 11000 : 8000);
}

/* ------------------------------------------------------------------ */
/* Updates                                                            */
/* ------------------------------------------------------------------ */

/** Release-Notizen (einfaches Markdown: ###, Listen, **fett**, `code`) sicher als DOM aufbauen. */
function renderReleaseNotes(md, box) {
  box.replaceChildren();
  let list = null;
  let lastItem = null;
  const inline = (parent, text) => {
    for (const part of text.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
      if (!part) continue;
      if (part.startsWith('**') && part.endsWith('**')) {
        const b = document.createElement('strong');
        b.textContent = part.slice(2, -2);
        parent.append(b);
      } else if (part.startsWith('`') && part.endsWith('`')) {
        const c = document.createElement('code');
        c.textContent = part.slice(1, -1);
        parent.append(c);
      } else {
        parent.append(document.createTextNode(part.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')));
      }
    }
  };
  for (const raw of String(md).replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim() || /^\s*([-*_])\1{2,}\s*$/.test(line)) { list = null; lastItem = null; continue; } // Leerzeile, Trennlinie
    const head = /^#{1,6}\s+(.*)$/.exec(line);
    const item = /^\s*[-*]\s+(.*)$/.exec(line);
    if (head) {
      list = null; lastItem = null;
      const h = document.createElement('h4');
      inline(h, head[1]);
      box.append(h);
    } else if (item) {
      if (!list) { list = document.createElement('ul'); box.append(list); }
      lastItem = document.createElement('li');
      inline(lastItem, item[1]);
      list.append(lastItem);
    } else if (lastItem && /^\s/.test(line)) {
      inline(lastItem, ` ${line.trim()}`); // eingerückte Fortsetzung eines Listenpunkts
    } else {
      list = null; lastItem = null;
      const para = document.createElement('p');
      inline(para, line.trim());
      box.append(para);
    }
  }
  if (!box.childNodes.length) {
    const para = document.createElement('p');
    para.textContent = 'Keine Beschreibung vorhanden.';
    box.append(para);
  }
}

function bindUpdates() {
  const dlg = $('#update-dialog');
  const btn = $('#btn-update');
  const action = $('#update-action');
  let upd = { phase: 'idle' };
  let notesFor = null; // Notizen nur bei neuer Version neu aufbauen (nicht bei jedem Fortschritt)

  const FILE_HINT = {
    win32: 'Die neue portable Version liegt im Download-Ordner. Pic2Laser schließen, die neue Datei starten und die alte löschen.',
    darwin: 'Die neue Version liegt im Download-Ordner. Pic2Laser beenden, die ZIP-Datei entpacken und die App in den Programme-Ordner ziehen (alte ersetzen).',
    linux: 'Die neue AppImage liegt im Download-Ordner. Pic2Laser beenden, die Datei ausführbar machen und starten.',
  };

  function render() {
    const s = upd;
    const l = s.latest;
    btn.hidden = !s.newer;
    if (s.phase === 'downloading' && s.progress?.total) {
      btn.textContent = `Update ${Math.round((s.progress.received / s.progress.total) * 100)} %`;
    } else if (s.phase === 'ready') {
      btn.textContent = 'Update bereit';
    } else if (l) {
      btn.textContent = `Update ${l.version}`;
    }
    if (!l) return;

    const auto = l.installKind === 'auto';
    $('#update-title').textContent = s.phase === 'ready' ? (auto ? 'Update bereit' : 'Neue Version geladen')
      : s.phase === 'downloading' && auto ? 'Update wird geladen' : 'Neue Version verfügbar';
    $('#update-sub').textContent = `Pic2Laser ${l.version} · installiert: ${s.current}${l.asset ? ` · ${fmtMB(l.asset.size)}` : ''}`;
    if (notesFor !== l.version) {
      notesFor = l.version;
      renderReleaseNotes(l.notes, $('#update-notes'));
    }

    const prog = $('#update-progress');
    prog.hidden = s.phase !== 'downloading';
    if (s.phase === 'downloading' && s.progress) {
      const f = s.progress.total ? s.progress.received / s.progress.total : 0;
      $('#update-progress-fill').style.width = `${Math.round(f * 100)}%`;
      $('#update-progress-label').textContent = `${fmtMB(s.progress.received)} / ${fmtMB(s.progress.total || 0)}`;
    }

    const msg = $('#update-msg');
    msg.style.color = '';
    if (s.phase === 'error' && s.error) {
      msg.textContent = s.error;
      msg.style.color = 'var(--danger)';
    } else if (s.phase === 'ready' && WEB && s.remoteInstall) {
      msg.textContent = '„Jetzt neu starten“ installiert das Update am PC und startet Pic2Laser dort neu. Die Verbindung ist '
        + 'kurz unterbrochen, danach lädt diese Seite von selbst neu – nicht gespeicherte Ergebnisse hier und am PC vorher sichern.';
    } else if (s.phase === 'ready' && WEB) {
      // UAC-Abfrage, Installer-Fenster oder Datei von Hand: braucht jemanden am PC
      msg.textContent = l.installKind === 'file'
        ? `Am PC: ${FILE_HINT[s.platform] || FILE_HINT.linux}`
        : 'Das Update ist geladen. Zum Installieren muss am PC bestätigt werden – bitte dort „Update bereit“ wählen.';
    } else if (s.phase === 'ready' && auto) {
      msg.textContent = 'Wird beim Beenden von Pic2Laser automatisch installiert. „Jetzt neu starten“ installiert sofort – '
        + 'nicht gespeicherte Ergebnisse vorher exportieren oder in der Historie speichern.';
    } else if (s.phase === 'downloading' && auto) {
      msg.textContent = 'Die neue Version wird im Hintergrund geladen – du kannst normal weiterarbeiten.';
    } else if (s.phase === 'ready') {
      msg.textContent = l.installKind === 'installer'
        ? 'Pic2Laser wird zum Installieren beendet – nicht gespeicherte Ergebnisse vorher exportieren oder in der Historie speichern.'
        : (FILE_HINT[s.platform] || FILE_HINT.linux);
    } else if (s.phase === 'available' && auto) {
      msg.textContent = '„Aktualisieren“ lädt die neue Version und installiert sie – beim nächsten Beenden oder sofort per Neustart.';
    } else if (!l.asset) {
      msg.textContent = 'Für dieses System liegt keine Datei bei – die neue Version gibt es auf der Download-Seite.';
    } else {
      msg.textContent = '';
    }

    // leerer Bereich ohne Rand (per hidden statt :has() – ältere Handy-Browser kennen :has() nicht)
    $('#update-status').hidden = prog.hidden && !msg.textContent;
    $('#update-page').hidden = !l.asset; // ohne Datei ist der Hauptknopf schon die Download-Seite
    $('#update-cancel').hidden = s.phase !== 'downloading';
    $('#update-later').hidden = s.phase === 'downloading' && !auto;
    $('#update-later').textContent = s.phase === 'downloading' ? 'Schließen' : 'Später';
    // im Browser nur installieren, was ohne Klick am PC durchläuft (kein UAC, kein Installer-Fenster, keine Datei)
    action.hidden = s.phase === 'downloading' || (WEB && s.phase === 'ready' && !s.remoteInstall);
    action.disabled = false;
    if (s.phase === 'ready') {
      action.textContent = auto ? 'Jetzt neu starten' : l.installKind === 'installer' ? 'Installieren & beenden' : 'Im Ordner zeigen';
    } else if (!l.asset) {
      action.textContent = 'Download-Seite öffnen';
    } else {
      action.textContent = s.phase === 'error' ? 'Erneut versuchen' : auto ? 'Aktualisieren' : 'Herunterladen';
    }
  }

  function apply(next) {
    const prev = upd;
    upd = next;
    render();
    if (prev.phase === next.phase) return;
    const auto = next.latest?.installKind === 'auto';
    if (next.phase === 'ready' && WEB) {
      // Handy: „beim Beenden“ gilt für den PC, nicht für den Browser
      if (!dlg.open) toast(`Update ${next.latest.version} ist geladen.`, false, { label: next.remoteInstall ? 'Jetzt neu starten' : 'Details', action: () => (next.remoteInstall ? restartForUpdate() : dlg.showModal()) });
    } else if (next.phase === 'ready' && auto) {
      // fertig geladen: Hinweis mit Sofort-Neustart (sonst beim Beenden)
      if (!dlg.open) toast(`Update ${next.latest.version} ist bereit – wird beim Beenden installiert.`, false, { label: 'Jetzt neu starten', action: () => restartForUpdate() });
    } else if (next.phase === 'available' && !prev.newer && !dlg.open) {
      toast(`Neue Version ${next.latest.version} verfügbar`, false, { label: 'Details', action: () => dlg.showModal() });
    } else if (next.phase === 'ready' && !dlg.open) {
      toast(`Version ${next.latest.version} ist geladen.`, false, { label: 'Installieren', action: () => dlg.showModal() });
    } else if (next.phase === 'error' && prev.phase === 'downloading' && !dlg.open) {
      toast(`Update-Download fehlgeschlagen: ${next.error}`, true);
    }
  }

  async function restartForUpdate() {
    try {
      await window.api.update.install();
    } catch (err) {
      toast(`Update fehlgeschlagen: ${cleanError(err)}`, true);
    }
  }

  window.api.update.onState(apply);
  window.api.update.state().then(apply).catch(() => {});
  // PC: Das Handy hat die Installation angestoßen – kurz vor dem Neustart Bescheid geben
  window.api.update.onRemoteInstall?.((ms) => {
    toast(`Das Update wird vom Handy aus installiert – Pic2Laser startet in ${Math.round(ms / 1000)} Sekunden neu.`, true);
  });

  btn.addEventListener('click', () => { render(); dlg.showModal(); });
  $('#appVersion').addEventListener('click', () => {
    if (upd.newer && upd.latest) { render(); dlg.showModal(); return; }
    toast('Suche nach Updates …');
    window.api.update.check().then((s) => {
      if (s.newer) { render(); dlg.showModal(); }
      else if (s.phase === 'error') toast(`Update-Prüfung fehlgeschlagen: ${s.error}`, true);
      else toast(`Pic2Laser ist auf dem neuesten Stand (v${s.current}).`);
    }).catch((err) => toast(`Update-Prüfung fehlgeschlagen: ${cleanError(err)}`, true));
  });
  $('#update-page').addEventListener('click', () => window.api.update.openPage());
  $('#update-cancel').addEventListener('click', () => window.api.update.cancel());
  action.addEventListener('click', async () => {
    const l = upd.latest;
    if (!l) return;
    try {
      if (upd.phase === 'ready') {
        action.disabled = true;
        const r = await window.api.update.install();
        if (!r?.quitting) dlg.close();
      } else if (!l.asset) {
        window.api.update.openPage();
      } else {
        await window.api.update.download();
      }
    } catch (err) {
      toast(`Update fehlgeschlagen: ${cleanError(err)}`, true);
      action.disabled = false;
    }
  });
}

/* ------------------------------------------------------------------ */

/** Ein Schritt nach oben (+1) oder unten (-1) für einen Regler – wie ein Ziehen von Hand. */
function stepSlider(input, dir) {
  if (input.disabled) return false;
  const before = input.value;
  if (dir > 0) input.stepUp(); else input.stepDown();
  if (input.value === before) return false;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

/** Vor und hinter jeden Regler einen kleinen −/+-Knopf setzen (gedrückt halten wiederholt). */
function addSliderSteppers(root = document) {
  const inputs = root.matches?.('input[type=range]') ? [root] : root.querySelectorAll('input[type=range]');
  for (const input of inputs) {
    if (input.parentElement?.classList.contains('slider-row')) continue;
    const row = document.createElement('span');
    row.className = 'slider-row';
    input.before(row);
    const mk = (dir) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'step-btn';
      b.textContent = dir > 0 ? '+' : '−';
      b.title = dir > 0 ? 'Einen Schritt erhöhen' : 'Einen Schritt verringern';
      b.tabIndex = -1;
      let delay = null, repeat = null;
      const stop = () => { clearTimeout(delay); clearInterval(repeat); delay = repeat = null; };
      let touchTap = false; // Finger: Schritt erst beim Loslassen – Scrollen (pointercancel) verstellt nichts
      b.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        stop();
        if (e.pointerType === 'touch') {
          touchTap = true;
          delay = setTimeout(() => {
            touchTap = false; // gedrückt gehalten: wiederholen wie mit der Maus
            if (stepSlider(input, dir)) repeat = setInterval(() => { if (!stepSlider(input, dir)) stop(); }, 60);
          }, 400);
          return;
        }
        e.preventDefault();
        if (!stepSlider(input, dir)) return;
        delay = setTimeout(() => { repeat = setInterval(() => { if (!stepSlider(input, dir)) stop(); }, 60); }, 400);
      });
      b.addEventListener('pointerup', (e) => {
        if (e.pointerType === 'touch' && touchTap) stepSlider(input, dir);
        touchTap = false;
        stop();
      });
      for (const ev of ['pointerleave', 'pointercancel']) b.addEventListener(ev, () => { touchTap = false; stop(); });
      // Klicks nicht an das Label weiterreichen, Doppelklick setzt den Regler nicht zurück
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
      b.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); });
      return b;
    };
    // Regler steht im DOM zuerst, damit das Label weiterhin ihn meint; die Reihenfolge macht CSS
    row.append(input, mk(-1), mk(1));
    const sync = () => { for (const b of row.querySelectorAll('.step-btn')) b.disabled = input.disabled; };
    sync();
    new MutationObserver(sync).observe(input, { attributes: true, attributeFilter: ['disabled'] });
  }
}

/**
 * Regler mit dem Finger: Der Browser verstellt einen Regler schon beim Antippen – beim Scrollen durch die
 * Einstellungen also ständig aus Versehen. Auf Touch-Geräten nimmt der Regler deshalb selbst keine Berührung
 * an (styles.css: pointer-events: none, Zeile mit touch-action: pan-y). Hier wird nur ein waagrechtes Ziehen
 * zum Verstellen: relativ zur Startposition (kein Springen an die Fingerposition). Senkrecht scrollt,
 * bloßes Antippen tut nichts.
 */
function bindTouchSliders() {
  const COARSE = window.matchMedia('(pointer: coarse)');
  const SLOP = 8; // px, bis entschieden ist: verstellen oder scrollen
  let t = null; // { id, input, row, x, y, start, active }
  document.addEventListener('pointerdown', (e) => {
    if (!COARSE.matches || t) return;
    const row = e.target.closest?.('.slider-row');
    if (!row || e.target.closest('.step-btn')) return;
    const input = row.querySelector('input[type=range]');
    if (!input || input.disabled) return;
    t = { id: e.pointerId, input, row, x: e.clientX, y: e.clientY, start: Number(input.value), active: false };
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!t || e.pointerId !== t.id) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (!t.active) {
      if (Math.abs(dy) > SLOP && Math.abs(dy) >= Math.abs(dx)) { t = null; return; } // scrollen
      if (Math.abs(dx) <= SLOP) return;
      t.active = true;
      t.row.classList.add('touch-drag');
      t.x = e.clientX; // ab hier zählen – kein Sprung um die Schwelle
    }
    // Standardwerte eines Reglers ohne Angabe: 0 und 100 (0 als echter Wert bleibt erhalten)
    const min = t.input.min === '' ? 0 : Number(t.input.min);
    const max = t.input.max === '' ? 100 : Number(t.input.max);
    const width = t.input.getBoundingClientRect().width || 1;
    const before = t.input.value;
    t.input.value = String(t.start + ((e.clientX - t.x) / width) * (max - min)); // der Browser rastet auf step ein
    if (t.input.value !== before) t.input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const end = (e) => {
    if (!t || e.pointerId !== t.id) return;
    if (t.active) {
      t.row.classList.remove('touch-drag');
      if (Number(t.input.value) !== t.start) t.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    t = null;
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

addSliderSteppers();
bindTouchSliders();
new MutationObserver((muts) => {
  for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) addSliderSteppers(n);
}).observe(document.body, { childList: true, subtree: true });

/* ------------------------------------------------------------------ */

bindInfoToggles();
bindStages();
bindAppMenu();
fillArtStyles(); // vor bindControls: die Auswahl braucht ihre Einträge
bindModelsDialog();
bindFontsDialog();
bindDialogs();
bindEmbDialog();
bindCameraDialog();
bindControls();
bindPresets();
bindResultDrag();
bindOriginalDrag();
bindCancel();
bindEyedrop();
bindPerspective();
bindLight();
bindErase();
bindScale();
bindRelief3d();
bindColorPop();
bindMerge();
bindPerf();
refreshPerf();
bindWebShare();
bindFullscreen();
window.api.history.onChanged?.(onHistoryChanged);
window.api.fonts.onChanged?.(setFontStatus);
bindMobileTabs();
bindUpdates();
$('#img-original').addEventListener('load', renderMarkers);
$('#img-result').addEventListener('load', () => { renderEraseLayer(); renderCheckLayer(); renderUnderLayer(); });
window.addEventListener('resize', () => { fitPanesUnderBoxes(); renderMarkers(); });
// Kästen ändern ihre Höhe auch durch Text (z. B. Messwert, der umbricht): Abstand darunter nachziehen
if (typeof ResizeObserver !== 'undefined') {
  const boxObserver = new ResizeObserver(() => fitPanesUnderBoxes());
  for (const box of $$('.pane > .scale-box')) boxObserver.observe(box);
}
for (const b of $$('#view-mode button')) b.addEventListener('click', () => requestAnimationFrame(renderMarkers));
bindDragDrop();
bindView();
bindArt();
bindFilters();
bindGcode();
bindTestSheets();
syncControls();
setZoomValue(1);
refreshHistory();
refreshSystem().then(renderModels);
refreshFonts();
refreshModels();
refreshPresets();
bindTour();

/** Hilfe: „?“ und F1 öffnen das Handbuch, darin „Tour starten“. Die Einführungstour läuft automatisch beim ersten Start. */
function bindTour() {
  $('#btn-help').addEventListener('click', () => Manual.open());
  $('#manual-tour').addEventListener('click', () => { $('#manual-dialog').close(); Tour.start(); });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F1') return;
    e.preventDefault();
    if (Tour.isOpen()) return;
    const open = document.querySelector('dialog[open]');
    if (open && open.id !== 'manual-dialog') return; // nicht über einen anderen Dialog legen
    Manual.toggle();
  });
  // Am Handy mit eigenen Schritten (tour.js, MOBILE_STEPS)
  // Im Browser erst, wenn die Verbindung steht – sonst läge die Tour über der Eingabe des Zugangscodes
  const initTour = () => Tour.init({ loadDemo: (bytes) => loadImage('beispiel-plakette.svg', bytes) });
  if (WEB && window.api.whenConnected) window.api.whenConnected().then(initTour);
  else initTour();
}
