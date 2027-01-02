'use strict';

/* global Linework */

/**
 * Zusätzliche Strichschriften (Einlinien-Schriften) zum Herunterladen: Katalog und Leser für SVG-Schriften.
 * Läuft im Fenster, im Bild-Worker, in den Tests und – nur der Katalog – im Hauptprozess (main/fonts.js).
 *
 * Ursprung: svg-fonts von Windell Oskay (Hershey Text, gitlab.com/oskay/svg-fonts). Die „EMS“-Schriften sind
 * Einlinien-Fassungen freier Schriften (SIL Open Font License), die Hershey-Schriften sind frei verwendbar,
 * solange A. V. Hershey als Urheber genannt wird. Lizenz und Urheber stehen auch in jeder Datei.
 */
const Fonts = (() => {
  // Der Reihe nach versucht, jeweils auf einen Commit festgelegt. Zuerst eine bitgleiche Kopie über jsDelivr: GitLab
  // sperrt eine IP-Adresse ohne Anmeldung nach wenigen Downloads für bis zu einer Stunde (HTTP 429).
  const COPY = 'https://cdn.jsdelivr.net/gh/golanlevin/p5-single-line-font-resources@a444c4a8c0855aeab344f7b1b45d5d8b39003ef6/p5_single_line_svg_fonts/single_line_svg_fonts';
  const ORIGINAL = 'https://gitlab.com/oskay/svg-fonts/-/raw/8c71f2d9e1a5292047bb88e5595a766241b82cc6/fonts';

  // id steht in Einstellungen, Presets und Historie – nicht umbenennen. from: Vorlage (Gestalter),
  // path: Pfad im Original, copy: abweichender Pfad in der Kopie
  const LIST = [
    // Schlicht
    { id: 'hershey-sans', group: 'Schlicht', name: 'Hershey Sans', path: 'Hershey/HersheySans1.svg', license: 'Hershey', from: 'A. V. Hershey', size: 47206, sha256: '998705d56cf5148e5b6ef8149801edda3e594ff778f65c84e97977e809db5ed3' },
    { id: 'twin-sans', group: 'Schlicht', name: 'Twin Sans', path: 'Hershey/TwinSans.svg', copy: 'EMS/TwinSans.svg', license: 'OFL-1.1', from: 'Hershey Sans (Keith Packard)', size: 29442, sha256: '38374ea44743db322e67e4afda8bc7d6417e567d5737b7d8260531f7d62609c5' },
    { id: 'readability', group: 'Schlicht', name: 'Readability', path: 'EMS/EMSReadability.svg', license: 'OFL-1.1', from: 'Source Sans (Paul D. Hunt, Adobe)', size: 50395, sha256: 'f922afa80fdab77ddc8f960d8ce32ebba907aa483c3d8c661676fe0bed942094' },
    { id: 'readability-italic', group: 'Schlicht', name: 'Readability kursiv', path: 'EMS/EMSReadabilityItalic.svg', license: 'OFL-1.1', from: 'Source Sans (Paul D. Hunt, Adobe)', size: 50185, sha256: '359ba4fbc35a6ea709b2e4b46f2060bd4a024227d9988dfc3dc180178d582028' },
    { id: 'herculean', group: 'Schlicht', name: 'Herculean', path: 'EMS/EMSHerculean.svg', license: 'OFL-1.1', from: 'Poiret One (Denis Masharov)', size: 48390, sha256: '61f138ab57323291e5414a92d8804ae5842b990563ff915253144cd35fd0bbbf' },
    { id: 'osmotron', group: 'Schlicht', name: 'Osmotron', path: 'EMS/EMSOsmotron.svg', license: 'OFL-1.1', from: 'Orbitron (Matt McInerney)', size: 36115, sha256: 'f123a79e1aeac310be89b511ab2f224d1f2866ca0074018494c7a0b188f346fd' },
    // Handschrift
    { id: 'tech', group: 'Handschrift', name: 'Tech', path: 'EMS/EMSTech.svg', license: 'OFL-1.1', from: 'Architects Daughter (Kimberly Geswein)', size: 48932, sha256: '6da30b0e44022a07043204f6936ba929a3cf756609921a48ce1a7309a5270775' },
    { id: 'delight', group: 'Handschrift', name: 'Delight', path: 'EMS/EMSDelight.svg', license: 'OFL-1.1', from: 'Delius (Natalia Raices)', size: 46630, sha256: 'c872917c15d9ac4a54a13eba4ce30cc134f50f4a11fbff1945a7de755b39b488' },
    { id: 'pancakes', group: 'Handschrift', name: 'Pancakes', path: 'EMS/EMSPancakes.svg', license: 'OFL-1.1', from: 'Short Stack (James Grieshaber)', size: 46469, sha256: '89801412f013128c27179bc1bc0eb686ab3bdb8825280e53ecda55a55ad46c02' },
    { id: 'casual-hand', group: 'Handschrift', name: 'Casual Hand', path: 'EMS/EMSCasualHand.svg', license: 'OFL-1.1', from: 'Covered By Your Grace (Kimberly Geswein)', size: 44217, sha256: 'e8c64afb9739ff78b3cd0ae1bfb95d21fb1077eda569e0eef5d262b64da38041' },
    { id: 'neato', group: 'Handschrift', name: 'Neato', path: 'EMS/EMSNeato.svg', license: 'OFL-1.1', from: 'Bad Script (Roman Shchyukin)', size: 53676, sha256: '5a92022a654b5795cc884b803d167dc30af18f2ec83a5cb4839fd93e30b268a9' },
    { id: 'felix', group: 'Handschrift', name: 'Felix', path: 'EMS/EMSFelix.svg', license: 'OFL-1.1', from: 'Felipa (Fontstage)', size: 57795, sha256: '6bfa39a9d89ebd015b4319cff0b2aedaba40a5271fb4734c8295555c460de005' },
    { id: 'elfin', group: 'Handschrift', name: 'Elfin', path: 'EMS/EMSElfin.svg', license: 'OFL-1.1', from: 'Mountains of Christmas (Crystal Kluge)', size: 57434, sha256: 'ba925a941a1f329fbb194b5bfd435fb1cf5aa342e44f06579ec04105b6a30a22' },
    // Schreibschrift
    { id: 'hershey-script', group: 'Schreibschrift', name: 'Hershey Script', path: 'Hershey/HersheyScript1.svg', copy: 'Hershey/HersheyScript1.txt', license: 'Hershey', from: 'A. V. Hershey', size: 69009, sha256: '26854b00c2147c2a0a27dba488d7a696db581603ff43f4b85f07b435246d473f' },
    { id: 'allure', group: 'Schreibschrift', name: 'Allure', path: 'EMS/EMSAllure.svg', license: 'OFL-1.1', from: 'Allura (Rob Leuschke)', size: 67847, sha256: 'd9ef1032a2059d3b90189b9cacc26124812962503d6e7bdfe8b09b09904ce379' },
    { id: 'brush', group: 'Schreibschrift', name: 'Brush', path: 'EMS/EMSBrush.svg', license: 'OFL-1.1', from: 'Alex Brush (Rob Leuschke)', size: 76584, sha256: '77738f622b5c448a47a4b61ccb4c7680a65cfc77667fa8bc360e389211a9fa59' },
    { id: 'capitol', group: 'Schreibschrift', name: 'Capitol', path: 'EMS/EMSCapitol.svg', license: 'OFL-1.1', from: 'Sacramento (Brian J. Bonislawsky)', size: 71165, sha256: '3ba810c9fe9263db03c9552269042a8e7ee265db3266432f1de23d02d51bcfc5' },
    { id: 'decorous-script', group: 'Schreibschrift', name: 'Decorous Script', path: 'EMS/EMSDecorousScript.svg', license: 'OFL-1.1', from: 'Petit Formal Script (Impallari Type)', size: 71010, sha256: '131fc9b7cead71f7a907aa793b7a862be2acef041209e7a2dedc233a2d53ebfc' },
    { id: 'invite', group: 'Schreibschrift', name: 'Invite', path: 'EMS/EMSInvite.svg', license: 'OFL-1.1', from: 'Tangerine (Toshi Omagari)', size: 61700, sha256: 'e99ca4e993eec003df11a67423b379376ef16372fb3fa2c74c8c737d5eba5f6d' },
    { id: 'league', group: 'Schreibschrift', name: 'League', path: 'EMS/EMSLeague.svg', license: 'OFL-1.1', from: 'League Script (Haley Fiege)', size: 82101, sha256: 'e7f473eeea1a6cea5b760d22ac87db49f4ebe13914c4214f7f0b23a57bcf2e01' },
    { id: 'little-princess', group: 'Schreibschrift', name: 'Little Princess', path: 'EMS/EMSLittlePrincess.svg', license: 'OFL-1.1', from: 'Princess Sofia (Crystal Kluge)', size: 67856, sha256: '9162c49dc6ff71c2c98c93e1a864c76744f6ed5ae993fce81c45b97773912310' },
    { id: 'society', group: 'Schreibschrift', name: 'Society', path: 'EMS/EMSSociety.svg', license: 'OFL-1.1', from: 'Mrs Saint Delafield (Alejandro Paul)', size: 83494, sha256: '191f6a4f7aedfd02d98e2dadcad1518bb2fefb2b91e658b596230c8bdf35568c' },
    // Serifen
    { id: 'nixish', group: 'Serifen', name: 'Nixish', path: 'EMS/EMSNixish.svg', license: 'OFL-1.1', from: 'Nixie One (Jovanny Lemonad)', size: 59728, sha256: '418b9986220ebce947396af4f918d20266cd42d22d4d141fdd52c8ea20980ec6' },
    { id: 'nixish-italic', group: 'Serifen', name: 'Nixish kursiv', path: 'EMS/EMSNixishItalic.svg', license: 'OFL-1.1', from: 'Nixie One (Jovanny Lemonad)', size: 59914, sha256: '52c7b1d7c8dbafa95ebf867f4973c8ffaa991b626adbcc9c3d31f4ca663c115a' },
    { id: 'hershey-serif', group: 'Serifen', name: 'Hershey Serif', path: 'Hershey/HersheySerifMed.svg', license: 'Hershey', from: 'A. V. Hershey', size: 72605, sha256: '5d1bbcfcac94806c6345737add65ed94fc16b40d4716c95c4502ab1c8474a01c' },
    { id: 'hershey-serif-italic', group: 'Serifen', name: 'Hershey Serif kursiv', path: 'Hershey/HersheySerifMedItalic.svg', license: 'Hershey', from: 'A. V. Hershey', size: 75845, sha256: '67b3597c7167e9bc7779b3788fba2c2f93b69807912fe44fef8b8dfe70542b26' },
    { id: 'hershey-serif-bold', group: 'Serifen', name: 'Hershey Serif fett', path: 'Hershey/HersheySerifBold.svg', license: 'Hershey', from: 'A. V. Hershey', size: 102830, sha256: '73020b1a4ebd922e9c66be9d4e83fb217db9a2b288d7d6eea921a2c579ce2989' },
    // Fraktur & Zier
    { id: 'fraktur', group: 'Fraktur & Zier', name: 'Hershey Fraktur', path: 'Hershey/HersheyGothGerman.svg', license: 'Hershey', from: 'A. V. Hershey', size: 118539, sha256: 'c88e34972d9bc0dce22cc6b70bc37cb2f057c6e2d6c8ed0fda7f649502ab29fc' },
    { id: 'gothic-english', group: 'Fraktur & Zier', name: 'Hershey Gotisch (englisch)', path: 'Hershey/HersheyGothEnglish.svg', license: 'Hershey', from: 'A. V. Hershey', size: 117204, sha256: 'd722e45a9c66b757a3e2c7ed8d92dc06b09ebf87718afbdd30b317b035e2ea28' },
    { id: 'gothic-italian', group: 'Fraktur & Zier', name: 'Hershey Gotisch (italienisch)', path: 'Hershey/HersheyGothItalian.svg', license: 'Hershey', from: 'A. V. Hershey', size: 100417, sha256: '8467b56da845cd3a618559622c160a07280955879233a4d31b6b827f29bb22fa' },
    { id: 'misty-night', group: 'Fraktur & Zier', name: 'Misty Night', path: 'EMS/EMSMistyNight.svg', license: 'OFL-1.1', from: 'Foglihten No03 (gluk)', size: 107261, sha256: '59165c5aca82fa93437ddfb05abc722b2818976cb71dd113bc8204b141d4a3c5' },
  ].map((f) => ({ ...f, file: `${f.id}.svg`, urls: [`${COPY}/${f.copy || f.path}`, `${ORIGINAL}/${f.path}`] }));
  const BY_ID = new Map(LIST.map((f) => [f.id, f]));

  /** Auswahlliste für Regler: [Wert, Name, Gruppe]; '' = mitgelieferte Strichschrift. */
  const OPTIONS = [['', 'Pic2Laser (Großbuchstaben)'], ...LIST.map((f) => [f.id, f.name, f.group])];

  const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const decode = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : NAMED[name] ?? all));
  const attr = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag); return m ? decode(m[1] ?? m[2]) : null; };

  /**
   * SVG-Schrift lesen. Ergebnis: Map Zeichen → { st: [[x, y, …], …], adv }, gemessen in Versalhöhen:
   * y nach unten, 0 = Oberkante der Großbuchstaben, 1 = Grundlinie (wie die mitgelieferte Strichschrift).
   */
  function parse(svg) {
    const LW = typeof Linework !== 'undefined' ? Linework : require('./linework.js');
    const text = String(svg), raw = new Map();
    const fallback = Number(attr((/<font\s[^>]*>/.exec(text) || [''])[0], 'horiz-adv-x')) || 0;
    for (const [tag] of text.matchAll(/<glyph\s(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
      const ch = attr(tag, 'unicode');
      if (!ch || [...ch].length !== 1 || raw.has(ch)) continue; // Ligaturen werden nicht gebraucht
      const adv = attr(tag, 'horiz-adv-x');
      raw.set(ch, { d: attr(tag, 'd') || '', adv: adv === null ? fallback : Number(adv) || 0 });
    }
    // Versalhöhe messen (die Angabe in den Dateien stimmt nicht): Mitte der Höhen von A–Z
    const tops = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => Math.max(...LW.flatten(raw.get(c)?.d).flatMap((q) => q.filter((_, i) => i & 1)), 0))
      .filter((v) => v > 0).sort((a, b) => a - b);
    const cap = tops[tops.length >> 1];
    if (!cap) throw new Error('Die Schriftdatei enthält keine lesbaren Zeichen.');
    const glyphs = new Map();
    for (const [ch, g] of raw) glyphs.set(ch, { st: LW.flatten(g.d, [1 / cap, 0, 0, -1 / cap, 0, 1], 0.003).filter((q) => q.length >= 4), adv: g.adv / cap });
    return glyphs;
  }

  return { LIST, OPTIONS, has: (id) => BY_ID.has(id), get: (id) => BY_ID.get(id) || null, parse };
})();

if (typeof module !== 'undefined') module.exports = Fonts;
