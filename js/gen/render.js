// Generator-Kern: setzt eine Vorlage als SVG zusammen (Vorschau und Export).
// Alle Formen kommen zur Laufzeit aus der Bildmarke (Lastenheft 7.1), alle Maße relativ zur kurzen Seite S.

import { markup, metrics, partD } from '../logo.js';

const f = v => +v.toFixed(3);
let centroid = null;   // Flächenschwerpunkt der Bildmarke in Logo-Einheiten
let uid = 0;           // eindeutige IDs (Filter, Masken) je SVG

// Fixpunkte im B-Körper (Logo-Einheiten): linke Schaftkante, Spitze des Schwungs unten links
const SHAFT_X = 227.58, TIP_X = 170.88;

/** Einmalig: Schwerpunkt der Bildmarke messen (für optisches Zentrieren). */
export async function initShapes() {
  const [, , w, h] = metrics('bildmarke').viewBox;
  const W = 250, H = Math.round(W * h / w);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${W}" height="${H}">${markup('bildmarke')}</svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, W, H).data;
  let sx = 0, sy = 0, sa = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = d[(y * W + x) * 4 + 3];
    sx += a * x; sy += a * y; sa += a;
  }
  centroid = { x: (sx / sa + 0.5) * w / W, y: (sy / sa + 0.5) * h / H };
}

const hex = (brand, id) => brand.colors.find(c => c.id === id).hex;
const variantOf = (brand, variant) => brand.generator.variants[variant] ?? brand.generator.variants.tanne;

/** Farbe einer Ebene: Rolle (a/b) über die Farbvariante oder feste Farbe. */
function colorOf(brand, layer, variant) {
  const v = variantOf(brand, variant);
  return hex(brand, v[layer.color] ?? layer.color);
}

/** Ebenen bzw. Textregeln der Vorlage, je nach Schalter „Bogen oben“. */
export const layersOf = (tpl, opts) => (opts.bogenTop && tpl.layersTop) ? tpl.layersTop : tpl.layers;
export const textCfgOf = (tpl, opts) => (opts.bogenTop && tpl.textTop) ? tpl.textTop : tpl.text;

// ---------------------------------------------------------------- Geometrie

/** Geometrie des Logos (Lockup). markHeight = Höhe der Bildmarke × S. */
export function lockupBox(brand, logoId, W, H, markHeight) {
  const S = Math.min(W, H);
  const m = brand.generator.marginRatio * S;
  const mt = metrics(logoId);
  const k = (markHeight ?? brand.generator.shapes.lockup.markHeight) * S / mt.bildmarkeHoehe;
  const [vx, vy, vw, vh] = mt.viewBox;
  const bottom = (brand.generator.shapes.lockup.abbinderBottom ?? brand.generator.marginRatio) * S;
  return { k, m, bottom, vx, vy, vw, vh, w: vw * k, h: vh * k, cs: brand.clearspace.ratio * mt.bildmarkeHoehe * k };
}

/** Bogen: Skalierung, Abbinder-Höhe, Schaftkante (Oberkante des Abbinders) und höchster Punkt des Schwungs. */
export function bogenGeom(brand, W, H, abbinder, mode = 'bottom') {
  const k = brand.generator.shapes.bogen.scale * Math.min(W, H);
  const hb = (mode === 'top' ? 1 - abbinder : abbinder) * H;
  const shaftY = H - hb;
  return { k, hb, shaftY, peakY: shaftY - (SHAFT_X - TIP_X) * k };
}

/** Kleinste Abbinder-Höhe (Anteil von H), damit das Logo mit Schutzzone hineinpasst. */
export function minAbbinder(brand, tpl, logoId, W, H, bandAlign) {
  const cfg = brand.generator.shapes.bogen;
  if (!tpl.layers.some(l => l.shape === 'lockup' && l.anchor === 'bottom-right')) return cfg.minHeight;
  const b = lockupBox(brand, logoId, W, H);
  if (bandAlign === 'center') return Math.max(cfg.minHeight, (b.h + 2 * b.cs) / H);
  return Math.max(cfg.minHeight, (b.bottom + b.h + b.cs) / H);
}

/** Bildmarke groß und optisch zentriert (Vollbild, Fenster): Skalierung und Verschiebung. */
function centredMark(brand, W, H, size) {
  const cfg = brand.generator.shapes.vollbild;
  const mt = metrics('bildmarke');
  const [vx, vy, vw, vh] = mt.viewBox;
  const k = (size ?? cfg.markHeight) * Math.min(W, H) / mt.bildmarkeHoehe;
  const bx = vx + vw / 2, by = vy + vh / 2;
  const ox = bx + (centroid ? (centroid.x - bx) * cfg.optical : 0);
  const oy = by + (centroid ? (centroid.y - by) * cfg.optical : 0);
  const tx = W / 2 - ox * k, ty = H / 2 - oy * k;
  return { k, tx, ty, box: { x: tx + vx * k, y: ty + vy * k, w: vw * k, h: vh * k } };
}

/** Bildbereich des Fotos: ganze Fläche oder (B-Fenster) die Bildmarke. */
export function photoArea(brand, tpl, opts) {
  const layer = layersOf(tpl, opts).find(l => l.shape === 'photo');
  if (layer?.window) {
    const m = centredMark(brand, opts.W, opts.H, layer.size);
    return { ...m.box, window: m };
  }
  return { x: 0, y: 0, w: opts.W, h: opts.H };
}

/** Lage des Fotos: „cover“ auf den Bildbereich, Zoom ≥ 1, Mitte als Anteil des Bildbereichs (G-03). */
export function photoRect(photo, W, H, area = { x: 0, y: 0, w: W, h: H }) {
  const s = Math.max(area.w / photo.iw, area.h / photo.ih) * photo.zoom;
  const dw = photo.iw * s, dh = photo.ih * s;
  const cx = Math.min(area.x + dw / 2, Math.max(area.x + area.w - dw / 2, area.x + photo.ux * area.w));
  const cy = Math.min(area.y + dh / 2, Math.max(area.y + area.h - dh / 2, area.y + photo.uy * area.h));
  return { x: cx - dw / 2, y: cy - dh / 2, w: dw, h: dh, s, cx, cy };
}

/** Textbereich der Vorlage (Lastenheft 7.4: Rand = 1/12 der kurzen Seite). */
export function textBox(brand, tpl, opts) {
  const t = textCfgOf(tpl, opts);
  if (!t) return null;
  const { W, H } = opts;
  const m = brand.generator.marginRatio * Math.min(W, H);
  const g = bogenGeom(brand, W, H, opts.abbinder, opts.bogenTop ? 'top' : 'bottom');
  const top = t.box === 'above-bogen' ? m : g.shaftY + m;
  const bottom = t.box === 'above-bogen' ? g.peakY - m : H - m;
  return { x: m, y: top, w: W - 2 * m, h: Math.max(0, bottom - top), align: t.align };
}

// ---------------------------------------------------------------- Formen

const SHAPES = {
  fill: ({ W, H, color }) => `<rect width="${W}" height="${H}" fill="${color}"/>`,

  photo: ({ brand, tpl, W, H, photo, layer, ...opts }) => {
    if (!photo) return '';
    const area = photoArea(brand, tpl, { W, H, ...opts });
    const r = photoRect(photo, W, H, area);
    const image = `<image href="${photo.href}" x="${f(r.x)}" y="${f(r.y)}" width="${f(r.w)}" height="${f(r.h)}" preserveAspectRatio="none"`;
    if (!layer.window) return `${image}/>`;
    const id = `win${++uid}`;
    const { k, tx, ty } = area.window;
    // clipPath darf keine Gruppen enthalten → Transformation an jeden Pfad
    const paths = markup('bildmarke').replaceAll('<path ', `<path transform="translate(${f(tx)} ${f(ty)}) scale(${f(k)})" `);
    return `<defs><clipPath id="${id}">${paths}</clipPath></defs>${image} clip-path="url(#${id})"/>`;
  },

  // B-Vollbild: ganze Bildmarke, optisch zentriert
  vollbild: ({ brand, W, H, color, layer }) => {
    const { k, tx, ty } = centredMark(brand, W, H, layer.size);
    return `<g fill="${color}" transform="translate(${f(tx)} ${f(ty)}) scale(${f(k)})">${markup('bildmarke')}</g>`;
  },

  // B-Bogen („Abbinder“): B-Körper um 90° gedreht; der Schwung bildet links die Kante.
  // mode 'top': derselbe Bogen sehr hoch gesetzt, oben bleibt ein Streifen der Gegenfarbe (I10).
  bogen: ({ brand, W, H, color, abbinder, layer }) => {
    const { k, hb, shaftY } = bogenGeom(brand, W, H, abbinder, layer.mode);
    const tx = k * metrics('bildmarke').bildmarkeHoehe, ty = shaftY - k * SHAFT_X;
    const body = `<path d="${partD('bildmarke', 'b-koerper')}" transform="matrix(0 ${f(k)} ${f(-k)} 0 ${f(tx)} ${f(ty)})"/>`;
    return `<g fill="${color}">${body}<rect x="0" y="${f(shaftY)}" width="${W}" height="${f(hb)}"/></g>`;
  },

  // B-Anschnitt: Körner + Schaft, volle Höhe, rechts angeschnitten.
  // Fläche vom Schaft bis zur rechten Kante deckt die beginnende Rundung des B-Bauchs oben und unten ab (wie in den Entwürfen).
  anschnitt: ({ brand, W, H, color }) => {
    const mt = metrics('bildmarke');
    const k = H / mt.bildmarkeHoehe;
    const cut = brand.generator.shapes.anschnitt.cut;
    const tx = W - cut * k;
    const x0 = SHAFT_X + 1;                       // 1 Einheit rechts der Schaftkante: die Kante bildet weiter der B-Körper
    const fillW = (W - tx) / k - x0 + 2;          // bis über die rechte Formatkante
    const top = mt.bildmarke[1] - 2, height = mt.bildmarkeHoehe + 4;
    return `<g fill="${color}" transform="translate(${f(tx)} ${f(-mt.bildmarke[1] * k)}) scale(${f(k)})">${markup('bildmarke')}`
      + `<rect x="${f(x0)}" y="${f(top)}" width="${f(fillW)}" height="${f(height)}"/></g>`;
  },

  // Lockup: oben links am Rand, unten rechts im Abbinder, oder mittig über dem Bogen (I1)
  lockup: ({ brand, W, H, color, logoId, layer, abbinder, bandAlign, lockupMarkHeight }) => {
    const b = lockupBox(brand, logoId, W, H, layer.size ?? lockupMarkHeight);
    const mk = metrics(logoId).bildmarke;
    let x = b.m, y = b.m;
    if (layer.anchor === 'bottom-right') {
      x = W - b.m - b.w;
      y = H - b.bottom - b.h;
      if (bandAlign === 'center') y = H - abbinder * H / 2 - ((mk[1] + mk[3]) / 2 - b.vy) * b.k;
    } else if (layer.anchor === 'center-above-bogen') {
      const g = bogenGeom(brand, W, H, abbinder);
      x = (W - b.w) / 2;
      y = g.peakY / 2 - ((mk[1] + mk[3]) / 2 - b.vy) * b.k;   // Bildmarke mittig zwischen Oberkante und Bogen
    }
    const t = `translate(${f(x - b.vx * b.k)} ${f(y - b.vy * b.k)}) scale(${f(b.k)})`;
    if (!layer.glow) return `<g fill="${color}" transform="${t}">${markup(logoId)}</g>`;
    // sehr weicher dunkler Schein nach außen (helles Logo auf Foto)
    const g = brand.generator.shapes.lockup.glow;
    const sigma = g.blur * metrics(logoId).bildmarkeHoehe;
    const id = `glow${++uid}`;
    return `<defs><filter id="${id}" x="-0.3" y="-0.9" width="1.6" height="2.8" color-interpolation-filters="sRGB">`
      + `<feGaussianBlur in="SourceAlpha" stdDeviation="${f(sigma)}" result="b"/>`
      + `<feFlood flood-color="${hex(brand, g.color)}" flood-opacity="${g.opacity}"/>`
      + `<feComposite in2="b" operator="in"/>`
      + `<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
      + `<g transform="${t}"><g fill="${color}" filter="url(#${id})">${markup(logoId)}</g></g>`;
  },

  // Text: fertig umbrochene Zeilen aus text.js; Überlauf rot markiert (G-11)
  text: ({ brand, text, variant, showOverflow = true }) => {
    if (!text) return '';
    const bg = variantOf(brand, variant).a;
    const tc = brand.textColors[bg] ?? brand.textColors.tanne;
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const fam = { antiqua: brand.typography.antiqua.family, grotesk: brand.typography.grotesk.family };
    const lines = text.lines.map(l => {
      const fill = l.overflow && showOverflow ? '#e5484d' : hex(brand, tc[l.role]);
      return `<text x="${f(l.x)}" y="${f(l.y)}" font-family="${fam[l.font]}" font-size="${f(l.size)}" fill="${fill}" data-block="${l.block}" data-role="${l.role}" xml:space="preserve">${esc(l.text)}</text>`;
    }).join('');
    const box = text.overflow && showOverflow
      ? `<rect x="${f(text.box.x)}" y="${f(text.box.y)}" width="${f(text.box.w)}" height="${f(text.box.h)}" fill="none" stroke="#e5484d" stroke-width="3" stroke-dasharray="12 10"/>`
      : '';
    return box + lines;
  },
};

// ---------------------------------------------------------------- Zusammensetzen

/** Eingebettete Webfonts für Text im exportierten SVG (SVG als Bild lädt keine externen Schriften, T-03). */
let fontCSS = null;
async function embeddedFonts(brand) {
  fontCSS ??= (async () => {
    const css = await (await fetch('css/fonts.css')).text();
    const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => m[1]);
    const wanted = [brand.typography.antiqua.family, brand.typography.grotesk.family];
    const out = [];
    for (const face of faces) {
      const fam = face.match(/font-family:\s*"([^"]+)"/)?.[1];
      const weight = face.match(/font-weight:\s*([^;]+);/)?.[1] ?? '400';
      const url = face.match(/url\("\.\.\/([^"]+)"\)/)?.[1];
      if (!wanted.includes(fam) || !url || !/(^|\s)400(\s|$)/.test(weight) && !/\d+\s+\d+/.test(weight)) continue;
      const blob = await (await fetch(url)).blob();
      const data = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
      out.push(`@font-face{font-family:"${fam}";src:url(${data}) format("woff2");font-weight:${weight};}`);
    }
    return out.join('');
  })();
  return fontCSS;
}

/**
 * SVG einer Vorlage.
 * part: 'all' | 'below' (Ebenen unter dem Foto) | 'above' (Ebenen über dem Foto, ohne Foto)
 */
export function composeSVG(brand, tpl, opts, part = 'all', { fontStyle = '' } = {}) {
  const { W, H } = opts;
  const layers = layersOf(tpl, opts);
  const photoIdx = layers.findIndex(l => l.shape === 'photo');
  const body = layers.map((layer, i) => {
    if (part === 'below' && (photoIdx < 0 || i >= photoIdx)) return '';
    if (part === 'above' && (photoIdx < 0 || i <= photoIdx)) return '';
    const color = layer.color ? colorOf(brand, layer, opts.variant) : null;
    return SHAPES[layer.shape]({ brand, tpl, W, H, color, layer, ...opts });
  }).join('');
  const style = fontStyle ? `<style>${fontStyle}</style>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${style}${body}</svg>`;
}

/** Rasterbild: Ebenen unter dem Foto, Foto direkt auf Canvas (ggf. im B-Fenster), Ebenen darüber. */
export async function renderImage(brand, tpl, opts, { format = 'png', photoImg = null } = {}) {
  const { W, H } = opts;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const layers = layersOf(tpl, opts);
  const fontStyle = layers.some(l => l.shape === 'text') && opts.text ? await embeddedFonts(brand) : '';
  const o = { ...opts, showOverflow: false };
  const drawSVG = async svg => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      ctx.drawImage(img, 0, 0, W, H);
    } finally { URL.revokeObjectURL(url); }
  };
  const photoLayer = layers.find(l => l.shape === 'photo');
  if (!photoLayer) {
    await drawSVG(composeSVG(brand, tpl, o, 'all', { fontStyle }));
  } else {
    await drawSVG(composeSVG(brand, tpl, o, 'below'));
    if (photoImg && opts.photo) {
      const area = photoArea(brand, tpl, opts);
      const r = photoRect(opts.photo, W, H, area);
      ctx.save();
      if (area.window) {
        // B-Fenster: Foto nur innerhalb der Bildmarke
        const { k, tx, ty } = area.window;
        const clip = new Path2D();
        const m = new DOMMatrix([k, 0, 0, k, tx, ty]);
        for (const part of ['korn-1', 'korn-2', 'korn-3', 'korn-4', 'b-koerper']) clip.addPath(new Path2D(partD('bildmarke', part)), m);
        ctx.clip(clip);
      }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(photoImg, r.x, r.y, r.w, r.h);
      ctx.restore();
    }
    await drawSVG(composeSVG(brand, tpl, o, 'above', { fontStyle }));
  }
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise(res => canvas.toBlob(res, mime, format === 'jpg' ? brand.generator.jpgQuality : undefined));
  if (!blob) throw new Error('Bild konnte nicht erzeugt werden (zu groß?)');
  return blob;
}
