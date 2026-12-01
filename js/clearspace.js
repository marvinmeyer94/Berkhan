// Schutzzone: Maße und Visualisierung (Band + Korn-Silhouetten). Genutzt von Regeln und Downloader.

import { h } from './ui.js';
import { metrics, grain } from './logo.js';

/** Breite der Schutzzone in Logo-Einheiten. */
export const clearspace = (brand, id) => brand.clearspace.ratio * metrics(id).bildmarkeHoehe;

/** Logo-Box und Box mit Schutzzone, je [x, y, w, h]. */
export function boxes(brand, id) {
  const [x, y, w, hgt] = metrics(id).viewBox;
  const cs = clearspace(brand, id);
  return { cs, logo: [x, y, w, hgt], outer: [x - cs, y - cs, w + 2 * cs, hgt + 2 * cs] };
}

/** SVG-Elemente: getöntes Band, Hilfslinien, vier Körner in Schutzzonenbreite. */
export function overlay(brand, id) {
  const { cs, logo: [x, y, w, hgt] } = boxes(brand, id);
  const m = metrics(id);
  const s = cs / grain.width;
  const markCx = (m.bildmarke[0] + m.bildmarke[2]) / 2;
  const g = transform => h('path', { class: 'grain', d: grain.d, transform });
  const vertical = (tx, cy) => `translate(${tx - grain.x * s} ${cy - (grain.y + grain.height / 2) * s}) scale(${s})`;
  const horizontal = (cx, ty) => `translate(${cx + (grain.y + grain.height / 2) * s} ${ty - grain.x * s}) rotate(90) scale(${s})`;
  return [
    h('path', { class: 'band', 'fill-rule': 'evenodd',
      d: `M${x - cs} ${y - cs}h${w + 2 * cs}v${hgt + 2 * cs}h${-(w + 2 * cs)}Z M${x} ${y}h${w}v${hgt}h${-w}Z` }),
    h('rect', { class: 'guide', x: x - cs, y: y - cs, width: w + 2 * cs, height: hgt + 2 * cs, 'vector-effect': 'non-scaling-stroke' }),
    h('rect', { class: 'guide', x, y, width: w, height: hgt, 'vector-effect': 'non-scaling-stroke' }),
    g(vertical(x - cs, y + hgt / 2)),
    g(vertical(x + w, y + hgt / 2)),
    g(horizontal(markCx, y - cs)),
    g(horizontal(markCx, y + hgt)),
  ];
}
