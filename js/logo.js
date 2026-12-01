// Master-SVGs laden und als Inline-SVG einsetzen.
// IDs werden zu data-part, damit mehrere Logos auf einer Seite nicht kollidieren.

const masters = new Map();
const cleanMarkup = new Map();
let brandRef, manifestRef;
export let grain = null;   // vollständiges Korn (Korn 4): { d, x, y, width, height }

export async function loadLogos(brand, manifest) {
  brandRef = brand;
  manifestRef = manifest;
  await Promise.all(brand.logos.map(async l => {
    const text = await (await fetch(l.master)).text();
    const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    // Export-Fassung: ohne IDs, ohne Füllung (die setzt der Export)
    const clean = svg.cloneNode(true);
    clean.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    cleanMarkup.set(l.id, [...clean.children].map(n => new XMLSerializer().serializeToString(n))
      .join('').replace(/ xmlns="[^"]+"/g, ''));
    svg.querySelectorAll('[id]').forEach(el => {
      el.setAttribute('data-part', el.id);
      el.removeAttribute('id');
    });
    masters.set(l.id, svg);
  }));
  grain = measureGrain();
}

function measureGrain() {
  const svg = logo('bildmarke');
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;visibility:hidden;width:0;height:0;overflow:hidden';
  host.append(svg);
  document.body.append(host);
  const path = svg.querySelector('[data-part="korn-4"]');
  const b = path.getBBox();
  host.remove();
  return { d: path.getAttribute('d'), x: b.x, y: b.y, width: b.width, height: b.height };
}

/** Frische Kopie eines Logos. Mit label: role=img, sonst dekorativ. */
export function logo(id, { label, className } = {}) {
  const node = document.importNode(masters.get(id), true);
  node.setAttribute('class', ['logo', className].filter(Boolean).join(' '));
  node.setAttribute('focusable', 'false');
  if (label) {
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', label);
  } else {
    node.setAttribute('aria-hidden', 'true');
  }
  return node;
}

/** Pfade eines Logos als SVG-Markup ohne IDs (für Exporte). */
export const markup = id => cleanMarkup.get(id);

/** Maße aus dem Manifest: viewBox, Lage und Höhe der Bildmarke, Kornbreite. */
export const metrics = id => manifestRef.masters[id];

/** Füllt alle Platzhalter <… data-logo="id"> im Dokument. */
export function fillPlaceholders(root = document) {
  root.querySelectorAll('[data-logo]').forEach(host => {
    const l = brandRef.logos.find(x => x.id === host.dataset.logo);
    const decorative = host.closest('a, [aria-hidden="true"]');
    host.replaceChildren(logo(l.id, { label: decorative ? undefined : `Berkhan ${l.label}` }));
  });
}

/** Pfaddaten eines benannten Teils, z. B. partD('bildmarke', 'b-koerper'). */
export const partD = (id, part) => masters.get(id).querySelector(`[data-part="${part}"]`).getAttribute('d');
