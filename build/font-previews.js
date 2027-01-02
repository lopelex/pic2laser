'use strict';

/**
 * Schriftproben für den Dialog „Schriften“: lädt alle Schriften aus dem Katalog (renderer/fonts.js), prüft Größe und
 * Prüfsumme und schreibt src/renderer/font-previews.js. Nur nötig, wenn sich der Katalog ändert.
 * Aufruf: npm run build:fonts
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Linework = require('../src/renderer/linework.js');
const Fonts = require('../src/renderer/fonts.js');

const SAMPLE = 'Schöne Grüße 123', CAP = 40; // Versalhöhe in Einheiten

(async () => {
  const out = [];
  for (const f of Fonts.LIST) {
    const res = await fetch(f.urls[0]);
    if (!res.ok) throw new Error(`${f.id}: HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    if (bytes.length !== f.size || sha !== f.sha256) throw new Error(`${f.id}: Größe oder Prüfsumme weicht ab (${bytes.length}, ${sha})`);
    const polys = Linework.text(SAMPLE, 0, 0, CAP, Fonts.parse(bytes.toString('utf8')));
    const [x0, y0, x1, y1] = Linework.bounds(polys);
    const d = Linework.toPath(polys.map((p) => Linework.simplify(p.map((v, i) => v - (i & 1 ? y0 : x0)), 0.5)), 0);
    out.push(`  '${f.id}': [${Math.ceil(x1 - x0)}, ${Math.ceil(y1 - y0)}, '${d}'],`);
    console.log(f.id, d.length);
  }
  fs.writeFileSync(path.join(__dirname, '../src/renderer/font-previews.js'), `'use strict';

/* Erzeugt von build/font-previews.js – nicht von Hand ändern. „${SAMPLE}“ je Schrift: [Breite, Höhe, Pfad], Versalhöhe ${CAP}. */
const FontPreviews = {
${out.join('\n')}
};
`);
})().catch((err) => { console.error(err.message); process.exit(1); });
