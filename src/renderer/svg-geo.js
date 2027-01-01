'use strict';

/* global Linework */

/**
 * Formen einer SVG-Datei als Linienzüge auslesen (Stil „SVG-Zeichnung“). Der Browser löst dabei
 * Transformationen, Stile und <use> auf; die Zeichnung hängt dafür kurz unsichtbar und ohne Skripte in
 * einem Shadow-DOM. Nicht übernommen: Text (vorher in Pfade umwandeln), eingebettete Bilder, Masken.
 */
const SvgGeo = (() => {
  const SIZE = 2000; // Kantenlänge beim Auslesen: bestimmt nur die Feinheit der Kurven
  const MAX_SHAPES = 30000;
  const SKIP = 'script, foreignObject, iframe, image, animate, animateTransform, animateMotion, set, a[href^="javascript"]';

  const attr = (el, n) => { const v = el[n]; return v && v.baseVal ? v.baseVal.value : Number(el.getAttribute(n)) || 0; };

  function pathOf(el) {
    const t = el.tagName.toLowerCase(), a = (n) => attr(el, n);
    if (t === 'path') return el.getAttribute('d') || '';
    if (t === 'rect') {
      const x = a('x'), y = a('y'), w = a('width'), h = a('height');
      if (!(w > 0 && h > 0)) return '';
      let rx = el.hasAttribute('rx') ? a('rx') : a('ry'), ry = el.hasAttribute('ry') ? a('ry') : a('rx');
      rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
      if (!(rx > 0 && ry > 0)) return `M${x} ${y}h${w}v${h}h${-w}z`;
      const arc = (dx, dy) => `a${rx} ${ry} 0 0 1 ${dx} ${dy}`;
      return `M${x + rx} ${y}h${w - 2 * rx}${arc(rx, ry)}v${h - 2 * ry}${arc(-rx, ry)}h${2 * rx - w}${arc(-rx, -ry)}v${2 * ry - h}${arc(rx, -ry)}z`;
    }
    if (t === 'circle' || t === 'ellipse') {
      const cx = a('cx'), cy = a('cy'), rx = t === 'circle' ? a('r') : a('rx'), ry = t === 'circle' ? a('r') : a('ry');
      return rx > 0 && ry > 0 ? `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z` : '';
    }
    if (t === 'line') return `M${a('x1')} ${a('y1')}L${a('x2')} ${a('y2')}`;
    const pts = (el.getAttribute('points') || '').trim();
    return pts ? `M${pts}${t === 'polygon' ? 'z' : ''}` : '';
  }

  const WHITE = 'weiß'; // wird nicht gelasert, verdeckt aber, was darunter liegt

  /** Farbe als #rrggbb, WHITE oder null (keine). */
  function colorOf(v, opacity) {
    if (!v || v === 'none' || opacity <= 0.01) return null;
    const m = /rgba?\(([^)]*)\)/.exec(v);
    if (!m) return '#000000'; // Verlauf oder Muster
    const c = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (c.length > 3 && c[3] <= 0.01) return null;
    if (Math.min(c[0], c[1], c[2]) >= 250) return WHITE;
    return `#${c.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
  }

  /** <use> durch Kopien ersetzen (Kopien haben eine eigene Transformation, Verweise nicht). */
  function expandUses(svg) {
    const NS = 'http://www.w3.org/2000/svg';
    for (let round = 0, n = 0; round < 6; round++) {
      const uses = [...svg.querySelectorAll('use')].filter((u) => !u.closest('defs, symbol, clipPath, mask, pattern, marker'));
      if (!uses.length) return;
      for (const u of uses) {
        const href = u.getAttribute('href') || u.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
        const ref = href.startsWith('#') ? svg.querySelector(`[id="${CSS.escape(href.slice(1))}"]`) : null;
        if (!ref || ref.contains(u) || ++n > 5000) { u.remove(); continue; }
        const g = document.createElementNS(NS, 'g');
        for (const at of u.attributes) if (!/^(x|y|width|height|href|xlink:href|transform)$/.test(at.name)) g.setAttribute(at.name, at.value);
        g.setAttribute('transform', `${u.getAttribute('transform') || ''} translate(${attr(u, 'x')} ${attr(u, 'y')})`);
        let c = ref.cloneNode(true);
        if (ref.tagName.toLowerCase() === 'symbol') {
          const s = document.createElementNS(NS, 'svg');
          for (const at of ref.attributes) if (at.name !== 'id') s.setAttribute(at.name, at.value);
          for (const k of ['width', 'height']) if (u.hasAttribute(k)) s.setAttribute(k, u.getAttribute(k));
          s.append(...c.childNodes);
          c = s;
        } else c.removeAttribute('id');
        g.append(c);
        u.replaceWith(g);
      }
    }
  }

  /**
   * bytes: SVG-Datei, aspect: Breite/Höhe des gerasterten Bildes (gleiche Lage wie dort).
   * Ergebnis: { shapes: [{ polys (Anteile 0…1 an Breite/Höhe), fill, stroke, cover: deckende Füllung, auch weiß,
   * nonzero: Füllregel }], hasText }
   */
  function extract(bytes, aspect) {
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'image/svg+xml');
    const src = doc.documentElement;
    if (!src || src.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('Kein gültiges SVG');
    for (const el of src.querySelectorAll(SKIP)) el.remove();
    for (const el of [src, ...src.querySelectorAll('*')]) for (const at of [...el.attributes]) if (/^on/i.test(at.name)) el.removeAttribute(at.name);
    const W = aspect >= 1 ? SIZE : SIZE * aspect, H = aspect >= 1 ? SIZE / aspect : SIZE;
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;color:#000';
    const root = host.attachShadow({ mode: 'closed' });
    document.body.append(host);
    try {
      if (!src.getAttribute('viewBox')) { // wie beim Rastern: Koordinaten sind CSS-Pixel
        const len = (v) => { const m = /^\s*([\d.]+)\s*(mm|cm|in|pt|pc|px)?\s*$/i.exec(v || ''); return m ? Number(m[1]) * { mm: 96 / 25.4, cm: 96 / 2.54, in: 96, pt: 96 / 72, pc: 16, px: 1 }[(m[2] || 'px').toLowerCase()] : 0; };
        const w = len(src.getAttribute('width')), h = len(src.getAttribute('height'));
        if (w && h) src.setAttribute('viewBox', `0 0 ${w} ${h}`);
      }
      src.setAttribute('width', W);
      src.setAttribute('height', H);
      src.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      const svg = document.importNode(src, true);
      // Nur die Lage festlegen; Füllung, Linie usw. aus dem style der Datei gelten weiter (sie vererben sich)
      const layout = { display: 'block', position: 'absolute', left: '0', top: '0', right: 'auto', bottom: 'auto', width: `${W}px`, height: `${H}px`, 'min-width': '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none', margin: '0', padding: '0', border: '0', 'box-sizing': 'content-box', transform: 'none', translate: 'none', rotate: 'none', scale: 'none', zoom: '1' };
      for (const [k, v] of Object.entries(layout)) svg.style.setProperty(k, v, 'important');
      root.append(svg);
      expandUses(svg);
      const o = svg.getBoundingClientRect(), shapes = [];
      const sx = 1 / (o.width || W), sy = 1 / (o.height || H);
      // Deckkraft samt aller Gruppen darum; 0, sobald eine davon ausgeblendet ist (beides vererbt sich nicht)
      const shown = new Map();
      const opacityOf = (el) => {
        if (!shown.has(el)) {
          const c = getComputedStyle(el), own = c.display === 'none' ? 0 : Number(c.opacity);
          shown.set(el, own > 0 && el !== svg ? own * opacityOf(el.parentElement) : own);
        }
        return shown.get(el);
      };
      for (const el of svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon')) {
        if (shapes.length >= MAX_SHAPES) break;
        if (el.closest('defs, symbol, clipPath, mask, pattern, marker')) continue;
        const cs = getComputedStyle(el), opacity = opacityOf(el);
        if (opacity <= 0.01 || cs.visibility !== 'visible') continue;
        const fill = el.tagName.toLowerCase() === 'line' ? null : colorOf(cs.fill, Number(cs.fillOpacity));
        let stroke = parseFloat(cs.strokeWidth) > 0 ? colorOf(cs.stroke, Number(cs.strokeOpacity)) : null;
        if (stroke === WHITE) stroke = null;
        if (!fill && !stroke) continue;
        const cover = !!fill && Number(cs.fillOpacity) * opacity > 0.95;
        const m = el.getScreenCTM();
        if (!m) continue;
        const polys = Linework.flatten(pathOf(el), [m.a * sx, m.b * sy, m.c * sx, m.d * sy, (m.e - o.left) * sx, (m.f - o.top) * sy], 0.15 / SIZE);
        if (polys.length) shapes.push({ polys, fill: fill === WHITE ? null : fill, stroke, cover, nonzero: cs.fillRule !== 'evenodd' });
      }
      return { shapes, hasText: !!svg.querySelector('text') };
    } finally {
      host.remove();
    }
  }

  return { extract };
})();
