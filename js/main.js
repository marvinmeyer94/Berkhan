import { loadData, applyTheme } from './brand.js';
import { loadLogos, logo, fillPlaceholders } from './logo.js';
import { h, icon } from './ui.js';
import { renderColors } from './colors.js';
import { renderRules } from './rules.js';
import { renderDownloader } from './downloader.js';
import { renderGenerators } from './generators.js';

const { brand, manifest } = await loadData();
applyTheme(brand);
await loadLogos(brand, manifest);

fillPlaceholders();
intro();
logoTiles();
renderColors(document.getElementById('farben-body'), brand);
renderRules(document.getElementById('regeln-body'), brand);
renderDownloader(document.getElementById('logos-body'), brand, manifest);
const generatorsReady = renderGenerators(document.getElementById('generatoren-body'), brand);
document.getElementById('font-credit').textContent =
  `Schriften: ${brand.typography.antiqua.family}, ${brand.typography.grotesk.family} (SIL Open Font License)`;

await document.fonts.ready;
document.body.classList.add('ready');
navIndicator();
followHash();
addEventListener('hashchange', followHash);
// Generatoren laden im Hintergrund nach; Direktsprung danach erneut ausrichten
generatorsReady.then(() => { if (location.hash.startsWith('#generatoren')) followHash(); });

/** Markenmoment: die vier Körner erscheinen nacheinander. Einmal pro Sitzung. */
function intro() {
  const svg = document.querySelector('[data-intro] svg');
  let seen = false;
  try { seen = sessionStorage.getItem('intro') === '1'; sessionStorage.setItem('intro', '1'); } catch { /* privat */ }
  if (!svg || seen) return;
  svg.querySelectorAll('[data-part^="korn"]').forEach(k => k.style.setProperty('--i', k.dataset.part.split('-')[1] - 1));
  svg.classList.add('intro');
}

function logoTiles() {
  document.getElementById('logo-tiles').replaceChildren(...brand.logos.map(l =>
    h('a', { class: 'logo-tile', href: `#logos/${l.slug}` },
      h('span', { class: 'art' }, logo(l.id)),
      h('span', { class: 'meta' }, h('span', {}, l.label), h('span', {}, 'Herunterladen ', icon('arrow')))),
  ));
  document.querySelectorAll('.logo-tile .meta svg').forEach(s => Object.assign(s.style, { display: 'inline', width: '14px', verticalAlign: '-2px' }));
}

/** Unterstrich gleitet zum aktiven Bereich. */
function navIndicator() {
  const links = [...document.querySelectorAll('.nav-links a')];
  const bar = document.querySelector('.nav-indicator');
  const sections = links.map(a => document.querySelector(a.getAttribute('href')));
  let current = null;
  const update = () => {
    const probe = innerHeight * 0.35;
    let idx = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= probe) idx = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) idx = sections.length - 1;
    if (idx === current) return;
    current = idx;
    links.forEach((a, i) => a.setAttribute('aria-current', String(i === idx)));
    if (idx < 0) { bar.style.opacity = '0'; return; }
    const a = links[idx];
    bar.style.opacity = '1';
    bar.style.width = `${a.offsetWidth}px`;
    bar.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => { current = null; update(); });
  update();
}

/** Direktlinks wie #logos/agrarservice/tanne springen zum Bereich. */
function followHash() {
  const id = location.hash.slice(1).split('/')[0];
  if (!id) return;
  document.getElementById(id)?.scrollIntoView();
}
