// Modul Farben: Flächen, alle Werte zum Kopieren, Paletten-Download.

import { fmt } from './brand.js';
import { h, copyButton, info, icon, download } from './ui.js';
import { paletteASE, paletteText, paletteJSON } from './palette.js';

const MAJOR = ['pistazie', 'tanne'];

export function renderColors(host, brand) {
  const sys = brand.colorSystems;

  const shown = new Set(brand.colorDisplay);
  const legend = h('dl', { class: 'legend' },
    brand.colorDisplay.map(k =>
      h('div', {}, h('dt', {}, sys[k].label), h('dd', {}, sys[k].short), info(sys[k].info, { label: `Was ist ${sys[k].label}?` }))));

  const card = c => {
    const onArea = brand.textColors[c.id]?.headline ?? (c.id === 'weiss' ? 'tanne' : 'weiss');
    const row = (key, content, extra) => shown.has(key) && content && h('div', { class: 'value-row' },
      h('dt', {}, sys[key].label, extra), h('dd', {}, content));
    const cp = (key, text, copy) => copyButton(text, { copy, label: `${c.name} ${sys[key].label}` });

    return h('article', { class: 'swatch', 'aria-label': c.name },
      h('div', { class: `swatch-area${c.id === 'weiss' ? ' bordered' : ''}`, 'data-color': c.id, style: { background: `var(--c-${c.id})`, color: `var(--c-${onArea})` } },
        h('h3', {}, c.name)),
      h('dl', { class: 'values' },
        row('hex', cp('hex', fmt.hex(c))),
        row('rgb', cp('rgb', fmt.rgb(c))),
        row('cmyk', c.cmyk && cp('cmyk', fmt.cmyk(c)), c.id === 'schwarz' && info(brand.notes.schwarz, { label: 'Hinweis zu Schwarz' })),
        row('pantone', c.pantone && [
          cp('pantone', c.pantone.c, `PANTONE ${c.pantone.c}`),
          cp('pantone', c.pantone.u, `PANTONE ${c.pantone.u}`),
        ]),
        row('ral', c.ral && [
          cp('ral', c.ral),
          c.ralFinal === false && h('span', { class: 'flag' }, brand.notes.nichtFinal),
          c.ralAlternative && h('span', { class: 'alt-value' }, h('span', { class: 'alt-label' }, brand.notes.alternative), cp('ral', c.ralAlternative)),
        ]),
        row('lab', c.lab && cp('lab', fmt.lab(c), fmt.lab(c).replaceAll('−', '-'))),
        row('swatch', c.swatch && cp('swatch', c.swatch)),
      ),
    );
  };

  const major = h('div', { class: 'swatches' }, brand.colors.filter(c => MAJOR.includes(c.id)).map(card));
  const minor = h('div', { class: 'swatches minor' }, brand.colors.filter(c => !MAJOR.includes(c.id)).map(card));

  const dl = (label, sub, make, name) => h('button', { type: 'button', class: 'btn', onclick: () => download(make(brand), name) },
    icon('download'), label, h('small', {}, sub));

  const downloads = h('div', { class: 'downloads' },
    h('span', {}, 'Farbpalette'),
    dl('ASE', 'Adobe', paletteASE, 'berkhan_farben.ase'),
    info('In Illustrator, InDesign oder Photoshop über das Farbfelder-Bedienfeld → „Farbfelder laden“.', { label: 'Wie lade ich die ASE-Datei?' }),
    dl('TXT', 'Text', paletteText, 'berkhan_farben.txt'),
    dl('JSON', 'Entwickler', paletteJSON, 'berkhan_farben.json'),
  );

  host.replaceChildren(legend, major, minor, downloads);
}
