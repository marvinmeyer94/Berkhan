// Regeln: Schutzzone, Mindestgrößen, Farbkombinationen, Don'ts.

import { h, icon } from './ui.js';
import { logo, metrics } from './logo.js';
import { boxes, overlay } from './clearspace.js';

const de = n => String(n).replace('.', ',');

/** Bounding Boxes von Teilen eines Inline-SVG (muss kurz im DOM hängen). */
function measure(svg, selectors) {
  const host = h('div', { style: { position: 'absolute', visibility: 'hidden', width: '0', height: '0', overflow: 'hidden' } }, svg);
  document.body.append(host);
  const boxes = selectors.map(sel => svg.querySelector(sel).getBBox());
  host.remove();
  return boxes;
}

function clearspaceFigure(brand) {
  const id = 'lockup-agrarservice';
  const { cs, logo: [x, y, w, hgt] } = boxes(brand, id);
  const pad = cs * 0.4;
  const src = logo(id);
  const svg = h('svg', {
    viewBox: `${x - cs - pad} ${y - cs - pad} ${w + 2 * (cs + pad)} ${hgt + 2 * (cs + pad)}`,
    role: 'img', 'aria-label': 'Logo mit Schutzzone: rundum eine Kornbreite Abstand',
  }, ...overlay(brand, id), h('g', { fill: 'currentColor' }, ...src.childNodes));

  return h('div', { class: 'block' },
    h('div', { class: 'block-head' }, h('h3', {}, 'Schutzzone')),
    h('div', { class: 'figure' }, svg),
    h('p', { class: 'caption' },
      h('strong', {}, 'Rundum eine Kornbreite frei lassen.'),
      ` Das sind ${de(brand.clearspace.ratio)} × die Höhe der Bildmarke.`),
  );
}

function minSizes(brand) {
  const rows = Object.entries(brand.minSizes).filter(([k]) => !k.startsWith('_'));
  const table = h('table', { class: 'table' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Anwendung'), h('th', { scope: 'col' }, 'Bildmarke'), h('th', { scope: 'col' }, 'Mit Schriftzug'))),
    h('tbody', {}, rows.map(([, r]) => h('tr', {},
      h('th', { scope: 'row', style: { font: 'inherit', textTransform: 'none', letterSpacing: '0', color: 'inherit' } }, r.label),
      h('td', {}, `${r.bildmarke} ${r.unit}`), h('td', {}, `${r.lockup} ${r.unit}`)))),
  );
  const screen = brand.minSizes.screen;
  const lm = metrics('lockup-agrarservice');
  const lockupPx = screen.lockup * lm.viewBox[3] / lm.bildmarkeHoehe;
  const bm = logo('bildmarke', { label: `Bildmarke, ${screen.bildmarke} px hoch` });
  bm.style.height = `${screen.bildmarke}px`; bm.style.width = 'auto';
  const lk = logo('lockup-agrarservice', { label: `Logo mit Schriftzug, Bildmarke ${screen.lockup} px hoch` });
  lk.style.height = `${lockupPx}px`; lk.style.width = 'auto';

  return h('div', { class: 'block' },
    h('div', { class: 'block-head' }, h('h3', {}, 'Mindestgrößen')),
    h('div', { class: 'two-col' },
      h('div', {}, h('p', { class: 'lead', style: { marginBottom: '8px' } }, 'Gemessen wird die Höhe der Bildmarke.'), table),
      h('div', {},
        h('div', { class: 'actual' },
          h('figure', {}, bm, h('figcaption', {}, `${screen.bildmarke} px`)),
          h('figure', {}, lk, h('figcaption', {}, `${screen.lockup} px`))),
        h('p', { class: 'caption' }, 'Bildschirm-Minimum in Originalgröße.')),
    ),
  );
}

function combinations(brand) {
  const logoColors = ['tanne', 'pistazie', 'weiss', 'schwarz'];
  const bgs = brand.backgrounds.filter(b => b.id !== 'transparent');
  const name = id => brand.colors.find(c => c.id === id)?.name.split(' ').pop() ?? id;
  const cells = [h('div', { class: 'col-head', 'aria-hidden': 'true' })];
  bgs.forEach(b => cells.push(h('div', { class: 'col-head' }, b.label)));
  for (const lc of logoColors) {
    const rule = brand.rules[lc];
    cells.push(h('div', { class: 'row-head' }, `Logo ${name(lc)}`));
    for (const b of bgs) {
      const ok = rule.allowed.includes(b.id);
      const mark = logo('bildmarke', { className: 'mark' });
      mark.style.color = `var(--c-${lc})`;
      const bgStyle = b.id === 'foto' ? {} : { background: `var(--c-${b.id})` };
      const label = `Logo ${name(lc)} auf ${b.label}: ${ok ? 'erlaubt' : `nicht erlaubt. ${brand.rules.reasons[lc]}`}`;
      cells.push(h('div', {
        class: `cell ${ok ? 'yes' : 'no'} ${b.id === 'foto' ? 'photo' : ''} ${b.id === 'weiss' ? 'bordered' : ''}`,
        'data-bg': b.id, style: bgStyle, role: 'img', 'aria-label': label, tabindex: ok ? null : '0',
      },
        mark,
        h('span', { class: 'state', 'aria-hidden': 'true' }, icon(ok ? 'check' : 'cross')),
        !ok && h('span', { class: 'tip', 'aria-hidden': 'true' }, brand.rules.reasons[lc]),
      ));
    }
  }
  return h('div', { class: 'block' },
    h('div', { class: 'block-head' }, h('h3', {}, 'Farbkombinationen')),
    h('div', { class: 'matrix' }, cells),
  );
}

function donts(brand) {
  const id = 'lockup-agrarservice';
  const make = {
    verzerren: () => Object.assign(logo(id), { style: 'transform: scale(1.28, 0.72)' }),
    drehen: () => Object.assign(logo(id), { style: 'transform: rotate(-14deg)' }),
    effekte: () => Object.assign(logo(id), { style: 'filter: drop-shadow(6px 9px 4px rgb(0 0 0 / 0.45))' }),
    farben: () => Object.assign(logo(id), { style: 'color: #3d6fb6' }),
    umstellen: () => {
      const src = logo(id);
      const [mark, word, extra] = measure(src, ['[data-part="bildmarke"]', '[data-part="wortmarke"]', '[data-part="zusatz"]']);
      const tx0 = Math.min(word.x, extra.x), tx1 = Math.max(word.x + word.width, extra.x + extra.width);
      const ty1 = Math.max(word.y + word.height, extra.y + extra.height);
      const gap = mark.height * 0.2;
      const dx = (tx0 + tx1) / 2 - (mark.x + mark.width / 2), dy = -(mark.height + gap);
      src.querySelector('[data-part="bildmarke"]').setAttribute('transform', `translate(${dx} ${dy})`);
      src.setAttribute('viewBox', `${tx0} ${dy} ${tx1 - tx0} ${ty1 - dy}`);
      src.style.width = '44%';
      return src;
    },
    nachsetzen: () => {
      const src = logo(id);
      const m = metrics(id);
      const [word, extra] = measure(src, ['[data-part="wortmarke"]', '[data-part="zusatz"]']);
      src.querySelector('[data-part="wortmarke"]').replaceWith(h('text', { x: word.x, y: word.y + word.height, 'font-size': word.height * 1.38, 'font-weight': 700, style: 'font-family: Arial, Helvetica, sans-serif', fill: 'currentColor' }, 'BERKHAN'));
      src.querySelector('[data-part="zusatz"]').replaceWith(h('text', { x: extra.x, y: m.bildmarke[3], 'font-size': word.height * 1.3, style: 'font-family: "Times New Roman", Times, serif', fill: 'currentColor' }, 'Agrarservice'));
      return src;
    },
  };
  return h('div', { class: 'block' },
    h('div', { class: 'block-head' }, h('h3', {}, 'Bitte nicht')),
    h('div', { class: 'donts' }, brand.donts.map(d => h('figure', { class: 'dont' },
      h('div', { class: 'art', role: 'img', 'aria-label': `Falsch: ${d.label}` },
        make[d.id](), h('span', { class: 'badge', 'aria-hidden': 'true' }, icon('cross'))),
      h('figcaption', {}, d.label)))),
  );
}

export function renderRules(host, brand) {
  host.replaceChildren(clearspaceFigure(brand), minSizes(brand), combinations(brand), donts(brand));
}
