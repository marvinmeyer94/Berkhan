// Exporte aus den Master-SVGs: SVG-Text, Rasterbilder (PNG/JPG/WebP), Dateinamen.
//
// Zwei Arten:
//  - ohne Hintergrund: Bild = Logo (+ optional Schutzzone), Größe über Breite oder Höhe
//  - mit Hintergrund (nur RGB): freie Fläche W × H px, Logo frei platziert;
//    die Schutzzone ist Mindestabstand zum Rand.

import { markup, metrics } from './logo.js';
import { boxes } from './clearspace.js';

const r = v => Math.round(v * 100) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const hex = (brand, id) => brand.colors.find(c => c.id === id).hex;

/** Mit Hintergrund → freie Fläche. */
export const isCanvas = sel => sel.bg !== 'transparent';

/** Exportfläche [x, y, w, h] in Logo-Einheiten (nur ohne Hintergrund). */
export function exportBox(brand, sel) {
  const b = boxes(brand, sel.logo);
  return sel.clearspace ? b.outer : b.logo;
}

/** Lage des Logos auf der Fläche: Skalierung k und Verschiebung, Mittelpunkt in px. */
export function placement(brand, sel) {
  const { cs, logo: [lx, ly, lw, lh] } = boxes(brand, sel.logo);
  const { w: W, h: H } = sel.canvas;
  const kMax = Math.min(W / (lw + 2 * cs), H / (lh + 2 * cs));
  const k = kMax * clamp(sel.place.pct, 1, 100) / 100;
  const halfW = (lw / 2 + cs) * k, halfH = (lh / 2 + cs) * k;
  const cx = clamp(sel.place.x / 100 * W, halfW, W - halfW);
  const cy = clamp(sel.place.y / 100 * H, halfH, H - halfH);
  return { k, cx, cy, tx: cx - (lx + lw / 2) * k, ty: cy - (ly + lh / 2) * k, halfW, halfH, W, H };
}

/** Sauberes SVG; mit size = { w, h } bekommt es Pixelmaße (für das Rastern). */
export function svgText(brand, sel, size) {
  const fill = hex(brand, sel.color);
  if (isCanvas(sel)) {
    const { W, H, k, tx, ty } = placement(brand, sel);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
      + `<rect width="${W}" height="${H}" fill="${hex(brand, sel.bg)}"/>`
      + `<g fill="${fill}" transform="translate(${r(tx)} ${r(ty)}) scale(${+k.toFixed(6)})">${markup(sel.logo)}</g></svg>`;
  }
  const [x, y, w, hgt] = exportBox(brand, sel).map(r);
  const dims = size ? ` width="${size.w}" height="${size.h}"` : ` width="${r(w)}" height="${r(hgt)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${hgt}"${dims}><g fill="${fill}">${markup(sel.logo)}</g></svg>`;
}

/** Pixelmaße. Ohne Hintergrund: aus Breite oder Höhe, Seitenverhältnis gekoppelt. */
export function pixelSize(brand, sel) {
  if (isCanvas(sel)) return { w: sel.canvas.w, h: sel.canvas.h };
  const [, , w, hgt] = exportBox(brand, sel);
  const v = Math.max(1, Math.round(sel.size.value));
  return sel.size.dim === 'h'
    ? { w: Math.max(1, Math.round(v * w / hgt)), h: v }
    : { w: v, h: Math.max(1, Math.round(v * hgt / w)) };
}

/** Höhe der Bildmarke im Bild, in px. */
export function markPx(brand, sel) {
  const mh = metrics(sel.logo).bildmarkeHoehe;
  if (isCanvas(sel)) return placement(brand, sel).k * mh;
  return pixelSize(brand, sel).h * mh / exportBox(brand, sel)[3];
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

export async function rasterize(brand, sel, format = sel.format) {
  const size = pixelSize(brand, sel);
  const url = URL.createObjectURL(new Blob([svgText(brand, sel, size)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    canvas.getContext('2d').drawImage(img, 0, 0, size.w, size.h);
    const blob = await new Promise(res => canvas.toBlob(res, MIME[format], format === 'png' ? undefined : 0.92));
    if (!blob) throw new Error('Bild konnte nicht erzeugt werden (zu groß?)');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Kann dieser Browser WebP erzeugen? (Ältere Safari-Versionen nicht.) */
export const canWebP = (() => {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch { return false; }
})();

/** berkhan_<element>_<farbe>[_auf-<hintergrund>][_<größe>].<format>  (L-08) */
export function fileName(brand, sel, format = sel.format) {
  const slug = brand.logos.find(l => l.id === sel.logo).slug;
  const parts = ['berkhan', slug, sel.color];
  if (isCanvas(sel)) parts.push(`auf-${sel.bg}`, `${sel.canvas.w}x${sel.canvas.h}px`);
  else if (format !== 'svg') parts.push(`${pixelSize(brand, sel).w}px`);
  return `${parts.join('_')}.${format}`;
}

/** Druckdatei aus dem Logopaket (oder undefined). */
export function printFile(brand, manifest, sel, formatId = sel.format) {
  const f = brand.formats.find(x => x.id === formatId);
  if (!f || f.source !== 'logopaket') return undefined;
  return manifest.files.find(m => !m.unklar && m.element === sel.logo && m.system === f.system
    && m.format === f.ext && m.color === sel.color);
}
