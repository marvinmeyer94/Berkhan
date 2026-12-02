// Logo-Downloader: Use Cases als Voreinstellung, Logo-Wahl, Auswahlleisten, Vorschau, Export.
// Reihenfolge der Abhängigkeiten: Use Case → Logo → Farbe → Format → Hintergrund → Größe.

import { h, icon, info, download, announce, modal } from './ui.js';
import { segmented, dot, numberField } from './controls.js';
import { logo } from './logo.js';
import { overlay, boxes } from './clearspace.js';
import { svgText, rasterize, fileName, printFile, pixelSize, markPx, exportBox, canWebP, isCanvas, placement } from './export.js';
import { buildZip, plan } from './packages.js';
import { paletteText } from './palette.js';

const STORE = 'berkhan.logos.v2';
let brand, manifest, state, ui;

// ---------------------------------------------------------------- Regeln der Auswahl

const fmt = id => brand.formats.find(f => f.id === id);
const isPrint = id => fmt(id).source === 'logopaket';
const colorName = id => brand.colors.find(c => c.id === id).name.split(' ').pop();
const bgs = () => brand.backgrounds.filter(b => b.id !== 'foto');
const useCase = (s = state) => brand.useCases.find(u => u.id === s.useCase);
const ucFormats = (s = state) => useCase(s)?.formats ?? brand.formats.map(f => f.id);

/** Was tatsächlich exportiert wird. */
function effective(s = state) {
  return { ...s, clearspace: isPrint(s.format) ? false : s.clearspace };
}

function formatReason(id, s = state) {
  const f = fmt(id);
  if (f.source === 'logopaket' && !printFile(brand, manifest, s, id)) {
    const colors = [...new Set(manifest.files.filter(m => !m.unklar && m.system === f.system && m.element === s.logo).map(m => colorName(m.color)))];
    return colors.length && !colors.includes(colorName(s.color))
      ? `${f.system} gibt es nur für ${colors.join(' und ')}.` : 'Diese Datei fehlt im Logopaket.';
  }
  if (id === 'webp' && !canWebP) return 'Dieser Browser kann kein WebP erzeugen.';
  return null;
}

function bgReason(b, s = state) {
  if (b === 'transparent') return fmt(s.format).needsBackground ? 'JPG kann nicht transparent sein.' : null;
  if (!brand.rules[s.color].allowed.includes(b)) return brand.rules.reasons[s.color];
  return null;
}

/** Bringt eine Auswahl in einen gültigen Zustand (vorne gewählt schlägt hinten). */
function normalize(s) {
  const n = { ...s };
  if (!brand.logos.some(l => l.id === n.logo)) n.logo = 'lockup-agrarservice';
  if (!brand.colors.some(c => c.id === n.color)) n.color = 'tanne';
  if (n.useCase && !useCase(n)) n.useCase = null;
  const allowed = ucFormats(n);
  if (!allowed.includes(n.format)) n.format = allowed[0];
  if (formatReason(n.format, n)) {
    const f = fmt(n.format);
    const pick = [
      ...allowed.filter(id => fmt(id).ext && fmt(id).ext === f.ext),
      ...allowed,
    ].find(id => !formatReason(id, n));
    n.format = pick ?? 'svg';
  }
  if (isPrint(n.format)) n.bg = 'transparent';
  if (bgReason(n.bg, n)) n.bg = fmt(n.format).needsBackground ? brand.rules[n.color].intended : 'transparent';
  if (bgReason(n.bg, n)) n.bg = brand.rules[n.color].allowed.find(b => b !== 'transparent' && b !== 'foto') ?? 'transparent';

  const max = brand.rasterSizes.maxPixels;
  n.size = { dim: n.size?.dim === 'h' ? 'h' : 'w', value: Math.min(20000, Math.max(16, Math.round(+n.size?.value || brand.rasterSizes.default))) };
  if (!isCanvas(n)) {
    const px = pixelSize(brand, effective(n));
    if (px.w * px.h > max) n.size.value = Math.floor(n.size.value * Math.sqrt(max / (px.w * px.h)));
  }
  const cw = Math.max(16, Math.round(+n.canvas?.w || brand.canvas.default.w));
  const ch = Math.max(16, Math.round(+n.canvas?.h || brand.canvas.default.h));
  const f = cw * ch > max ? Math.sqrt(max / (cw * ch)) : 1;
  n.canvas = { w: Math.floor(cw * f), h: Math.floor(ch * f) };
  const lp = brand.canvas.logoPct;
  n.place = {
    pct: Math.min(lp.max, Math.max(lp.min, Math.round(+n.place?.pct || lp.default))),
    x: Math.min(100, Math.max(0, +(n.place?.x ?? 50))),
    y: Math.min(100, Math.max(0, +(n.place?.y ?? 50))),
  };
  return n;
}

// ---------------------------------------------------------------- Direktlink + Speicher

function toHash(s) {
  const slug = brand.logos.find(l => l.id === s.logo).slug;
  const parts = ['logos', slug, s.bg === 'transparent' ? s.color : `${s.color}-auf-${s.bg}`, s.format];
  if (isCanvas(s)) {
    parts.push(`${s.canvas.w}x${s.canvas.h}`, `logo-${s.place.pct}-${Math.round(s.place.x)}-${Math.round(s.place.y)}`);
  } else if (!isPrint(s.format)) {
    if (fmt(s.format).raster) parts.push(`${s.size.value}px${s.size.dim === 'h' ? '-hoch' : ''}`);
    parts.push(s.clearspace ? 'mit-schutzzone' : 'ohne-schutzzone');
  }
  return `#${parts.join('/')}`;
}

function fromHash(hash) {
  const seg = decodeURIComponent(hash).replace(/^#/, '').split('/');
  if (seg[0] !== 'logos' || seg.length < 2) return null;
  const s = { ...state, useCase: null };
  const l = brand.logos.find(x => x.slug === seg[1]);
  if (l) s.logo = l.id;
  if (seg[2]) {
    const [color, bg] = seg[2].split('-auf-');
    s.color = color;
    s.bg = bg ?? 'transparent';
  }
  if (seg[3]) s.format = seg[3];
  for (const extra of seg.slice(4)) {
    let m;
    if ((m = extra.match(/^(\d+)px(-hoch)?$/))) s.size = { value: +m[1], dim: m[2] ? 'h' : 'w' };
    if ((m = extra.match(/^(\d+)x(\d+)$/))) s.canvas = { w: +m[1], h: +m[2] };
    if ((m = extra.match(/^logo-(\d+)-(\d+)-(\d+)$/))) s.place = { pct: +m[1], x: +m[2], y: +m[3] };
    if (extra === 'mit-schutzzone') s.clearspace = true;
    if (extra === 'ohne-schutzzone') s.clearspace = false;
  }
  return s;
}

function persist() {
  history.replaceState(null, '', toHash(state));
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* privat */ }
}

function restore() {
  const fromLink = fromHash(location.hash);
  if (fromLink) return fromLink;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved) return { ...state, ...saved };
  } catch { /* nichts */ }
  return state;
}

// ---------------------------------------------------------------- Bausteine

// ---------------------------------------------------------------- Vorschau

let layerKey = '';
function renderPreview() {
  const s = effective();
  const stage = ui.stage;
  const canvas = isCanvas(s);
  const transparent = !canvas;
  const { outer } = boxes(brand, s.logo);
  const view = canvas ? [0, 0, s.canvas.w, s.canvas.h] : (state.overlay ? outer : exportBox(brand, s));
  const key = [s.logo, canvas ? `c${s.canvas.w}x${s.canvas.h}` : view.join(','), state.overlay].join('|');
  const intended = brand.rules[s.color].intended;
  const bgColor = canvas ? s.bg : (state.intended ? intended : null);

  let layer = stage.querySelector('.layer:not(.leaving)');
  if (key !== layerKey || !layer) {
    layerKey = key;
    const src = logo(s.logo);
    const placed = h('g', { class: 'placed' },
      state.overlay ? h('g', { class: 'ov' }, overlay(brand, s.logo)) : null,
      h('g', { fill: 'currentColor', class: 'mark' }, ...src.childNodes));
    const svg = h('svg', { viewBox: view.join(' '), class: 'art', 'aria-hidden': 'true' }, placed);
    const board = h('div', { class: `artboard${canvas ? ' movable' : ''}` }, svg);
    const next = h('div', { class: 'layer entering' }, board);
    stage.append(next);
    if (layer) {
      const old = layer;
      old.classList.add('leaving');
      setTimeout(() => old.remove(), 260);
    }
    board.style.aspectRatio = `${view[2]} / ${view[3]}`;
    board.dataset.ar = view[2] / view[3];
    sizeBoard(board);
    if (canvas) enableDrag(board);
    requestAnimationFrame(() => requestAnimationFrame(() => next.classList.remove('entering')));
    layer = next;
  }
  const board = layer.querySelector('.artboard');
  const placed = board.querySelector('.placed');
  if (canvas) {
    const p = placement(brand, s);
    placed.setAttribute('transform', `translate(${p.tx} ${p.ty}) scale(${p.k})`);
  } else {
    placed.removeAttribute('transform');
  }
  board.style.color = `var(--c-${s.color})`;
  board.style.backgroundColor = bgColor ? `var(--c-${bgColor})` : '';
  board.classList.toggle('checker', !bgColor);

  // Werkzeuge
  ui.intendedBtn.hidden = !transparent;
  ui.intendedBtn.setAttribute('aria-pressed', String(state.intended));
  ui.intendedBtn.textContent = `Auf ${colorName(intended)} zeigen`;
  ui.overlayBtn.setAttribute('aria-pressed', String(state.overlay));
  ui.centerBtn.hidden = !canvas;

  // Infozeile
  if (isPrint(s.format)) {
    const f = printFile(brand, manifest, s);
    ui.meta.textContent = f ? `Originaldatei · ${(f.size / 1e3).toLocaleString('de-DE', { maximumFractionDigits: 0 })} KB` : '';
  } else if (canvas || fmt(s.format).raster) {
    const px = pixelSize(brand, s);
    ui.meta.textContent = `${px.w.toLocaleString('de-DE')} × ${px.h.toLocaleString('de-DE')} px${transparent ? ' · transparent' : ''}`;
  } else {
    ui.meta.textContent = 'Vektor · transparent';
  }
}

function sizeBoard(board) {
  const stage = ui.stage;
  const pad = 0.1;
  const W = stage.clientWidth * (1 - 2 * pad), H = stage.clientHeight * (1 - 2 * pad);
  board.style.width = `${Math.min(W, H * +board.dataset.ar)}px`;
}

/** Logo auf der Fläche mit Maus oder einem Finger verschieben. */
function enableDrag(board) {
  let start = null;
  board.addEventListener('pointerdown', e => {
    if (!isCanvas(state)) return;
    const p = placement(brand, effective());
    start = { x: e.clientX, y: e.clientY, cx: p.cx, cy: p.cy, scale: state.canvas.w / board.clientWidth };
    board.setPointerCapture(e.pointerId);
    board.classList.add('dragging');
  });
  board.addEventListener('pointermove', e => {
    if (!start) return;
    const { w: W, h: H } = state.canvas;
    const cx = start.cx + (e.clientX - start.x) * start.scale;
    const cy = start.cy + (e.clientY - start.y) * start.scale;
    set({ place: { ...state.place, x: cx / W * 100, y: cy / H * 100 } }, { save: false });
  });
  const end = () => {
    if (!start) return;
    start = null;
    board.classList.remove('dragging');
    // auf die tatsächlich erreichbare Lage zurückschreiben (Rand + Schutzzone)
    const p = placement(brand, effective());
    set({ place: { ...state.place, x: +(p.cx / p.W * 100).toFixed(1), y: +(p.cy / p.H * 100).toFixed(1) } });
  };
  board.addEventListener('pointerup', end);
  board.addEventListener('pointercancel', end);
  board.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const step = e.shiftKey ? 5 : 1;
    set({ place: { ...state.place, x: state.place.x + d[0] * step, y: state.place.y + d[1] * step } });
  });
  board.tabIndex = 0;
  board.setAttribute('role', 'application');
  board.setAttribute('aria-label', 'Logo-Position: mit Pfeiltasten verschieben');
}

// ---------------------------------------------------------------- Steuerung rendern

function render() {
  const s = state;
  const eff = effective();
  const print = isPrint(s.format);
  const canvas = isCanvas(s);
  const raster = Boolean(fmt(s.format).raster);

  ui.bars.logo.update(s.logo);
  ui.bars.color.update(s.color);
  const allowed = ucFormats();
  ui.bars.format.update(s.format, { reasonOf: id => formatReason(id), hide: id => !allowed.includes(id) });

  // Hintergrund nur für RGB-Formate
  ui.bars.bg.el.hidden = print;
  const th = brand.rules[s.color].transparentHint;
  ui.bars.bg.update(s.bg, { reasonOf: b => bgReason(b), hint: s.bg === 'transparent' && th ? `${th[0].toUpperCase()}${th.slice(1)}.` : '' });

  // Fläche (mit Hintergrund)
  ui.canvasBox.hidden = !canvas || print;
  if (canvas) {
    if (document.activeElement !== ui.cw) ui.cw.value = s.canvas.w;
    if (document.activeElement !== ui.ch) ui.ch.value = s.canvas.h;
    ui.presets.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.w === s.canvas.w && +b.dataset.h === s.canvas.h)));
    ui.pct.value = s.place.pct;
    ui.pctOut.textContent = `${s.place.pct} %`;
  }

  // Größe (ohne Hintergrund, Rasterformate)
  ui.sizeBox.hidden = canvas || !raster;
  if (!canvas && raster) {
    ui.sizeDim.update(s.size.dim);
    if (document.activeElement !== ui.sizeInput) ui.sizeInput.value = s.size.value;
    const px = pixelSize(brand, eff);
    ui.sizeResult.textContent = `${px.w.toLocaleString('de-DE')} × ${px.h.toLocaleString('de-DE')} px`;
    ui.quick.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === s.size.value)));
  }

  // Schutzzone als Rand: nur ohne Hintergrund, nicht bei Druckdateien
  ui.csBox.hidden = print || canvas;
  ui.csInput.checked = s.clearspace;

  // Mindestgröße
  let warn = '';
  if (raster || (canvas && !print)) {
    const type = brand.logos.find(l => l.id === s.logo).type;
    const min = brand.minSizes.screen[type];
    const got = markPx(brand, eff);
    if (got < min) warn = `Bildmarke nur ${Math.round(got)} px hoch – Mindestgröße am Bildschirm: ${min} px.`;
  }
  ui.warn.textContent = warn;
  ui.warn.hidden = !warn;

  const pf = print && printFile(brand, manifest, eff);
  ui.fileName.textContent = print ? (pf?.name ?? '') : fileName(brand, eff);

  renderPreview();
  renderUseCases();
}

function set(patch, { save = true } = {}) {
  state = normalize({ ...state, ...patch });
  if (save) persist();
  render();
}

// ---------------------------------------------------------------- Use Cases

function renderUseCases() {
  ui.ucButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === state.useCase)));
  const uc = useCase();
  ui.ucPanel.classList.toggle('open', Boolean(uc));
  if (!uc) { ui.ucPanel.replaceChildren(); delete ui.ucPanel.dataset.for; return; }
  const forKey = `${uc.id}|${state.logo}|${state.color}`;
  if (ui.ucPanel.dataset.for === forKey) return;
  ui.ucPanel.dataset.for = forKey;

  const ms = brand.minSizes[uc.package.minSize];
  const text = uc.text.replace('{min}', ms ? `${ms.bildmarke} ${ms.unit}` : '');
  const actions = [];
  if (uc.package.complete) {
    actions.push(h('a', { class: 'btn primary', href: manifest.zip.path, download: 'Berkhan_Logopaket.zip' },
      icon('download'), 'Logopaket', h('small', {}, `ZIP · ${(manifest.zip.size / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`)));
    actions.push(h('button', { type: 'button', class: 'btn', onclick: () => download(paletteText(brand), 'berkhan_farben.txt') },
      icon('download'), 'Farbwerte', h('small', {}, 'TXT')));
  } else {
    const n = plan(brand, manifest, uc, state).files.length + 1 + (uc.package.palette ? 1 : 0);
    const idle = `ZIP · ${n} Dateien`;
    const label = h('small', {}, idle);
    const btn = h('button', { type: 'button', class: 'btn primary' }, icon('download'), 'Paket laden', label);
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const { blob, name } = await buildZip(brand, manifest, uc, state, (i, total) => { label.textContent = `${i} / ${total}`; });
        download(blob, name);
        announce(`${name} wird heruntergeladen`);
      } catch (e) {
        label.textContent = 'Fehler';
        console.error(e);
      } finally {
        setTimeout(() => { btn.disabled = false; label.textContent = idle; }, 1200);
      }
    });
    actions.push(btn);
  }
  ui.ucPanel.replaceChildren(h('p', {}, text), h('div', { class: 'uc-actions' }, actions));
}

/** Pantone nur nach Rückfrage (einmal pro Sitzung), sonst direkt wählen. */
let pantoneOk = false;
function pickFormat(id) {
  const f = fmt(id);
  if (f.system !== 'Pantone' || pantoneOk || fmt(state.format).system === 'Pantone') { set({ format: id }); return; }
  const t = brand.pantoneConfirm;
  const cmyk = brand.formats.find(x => x.system === 'CMYK' && x.ext === f.ext);
  modal({
    title: t.title, text: t.text,
    actions: [
      { label: t.yes, primary: true, onClick: () => { pantoneOk = true; set({ format: id }); } },
      { label: t.no, onClick: () => cmyk && set({ format: cmyk.id }) },
    ],
  });
}

function pickUseCase(id) {
  if (state.useCase === id) { set({ useCase: null }); return; }   // zweiter Klick hebt auf
  const uc = brand.useCases.find(u => u.id === id);
  const patch = { useCase: id };
  if (uc.preset) {
    Object.assign(patch, uc.preset);
    if (uc.preset.size) patch.size = { dim: 'w', value: uc.preset.size };
  }
  set(patch);
}

// ---------------------------------------------------------------- Download

async function doDownload() {
  const s = effective();
  const btn = ui.dlBtn;
  if (btn.disabled) return;
  if (isPrint(s.format)) {
    const f = printFile(brand, manifest, s);
    const a = h('a', { href: f.path, download: f.name });
    document.body.append(a); a.click(); a.remove();
    announce(`${f.name} wird heruntergeladen`);
    return;
  }
  btn.disabled = true;
  try {
    const name = fileName(brand, s);
    const blob = s.format === 'svg'
      ? new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${svgText(brand, s)}\n`], { type: 'image/svg+xml' })
      : await rasterize(brand, s);
    download(blob, name);
    announce(`${name} wird heruntergeladen`);
  } catch (e) {
    ui.warn.hidden = false;
    ui.warn.textContent = `Export fehlgeschlagen: ${e.message}`;
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------- Aufbau

export function renderDownloader(host, brandData, manifestData) {
  brand = brandData;
  manifest = manifestData;
  state = {
    useCase: null, logo: 'lockup-agrarservice', color: 'tanne', format: 'svg', bg: 'transparent',
    size: { dim: 'w', value: brand.rasterSizes.default }, clearspace: true,
    canvas: { ...brand.canvas.default }, place: { pct: brand.canvas.logoPct.default, x: 50, y: 50 },
    overlay: false, intended: false,
  };

  const bars = {
    logo: segmented('Logo', brand.logos.map(l => ({ value: l.id, label: l.label, swatch: h('span', { class: 'logo-art' }, logo(l.id)) })), v => set({ logo: v }), { className: 'bar-logo' }),
    color: segmented('Farbe', brand.colors.map(c => ({ value: c.id, label: colorName(c.id), swatch: dot(c.id) })), v => set({ color: v }), { cols: 4 }),
    format: segmented('Format', brand.formats.map(f => ({ value: f.id, label: f.label, sub: f.sub, group: f.group, aria: `${f.label} ${f.sub}` })), pickFormat, { cols: 4, groups: brand.formatGroups }),
    bg: segmented('Hintergrund', bgs().map(b => ({ value: b.id, label: b.id === 'transparent' ? 'ohne' : b.label, swatch: dot(b.id) })), v => set({ bg: v }), { cols: 4 }),
  };
  bars.format.head.append(info('SVG und PNG für Bildschirm, Website und Office entstehen hier im Browser. PDF und EPS sind die Originaldateien für Druck und Werbetechnik: CMYK für Druckereien, Pantone für Sonderfarben und Folien.', { label: 'Welches Format?', align: 'right' }));

  // Fläche (mit Hintergrund)
  const cw = numberField('Breite in Pixel', (v, done) => set({ canvas: { ...state.canvas, w: v } }, { save: done }));
  const ch = numberField('Höhe in Pixel', (v, done) => set({ canvas: { ...state.canvas, h: v } }, { save: done }));
  const presets = brand.canvas.presets.map(p => h('button', { type: 'button', class: 'chip', 'data-w': p.w, 'data-h': p.h, onclick: () => set({ canvas: { w: p.w, h: p.h } }) },
    `${p.w} × ${p.h} `, h('small', {}, p.label)));
  const lp = brand.canvas.logoPct;
  const pct = h('input', { type: 'range', min: lp.min, max: lp.max, step: 1, class: 'range', 'aria-label': 'Logo-Größe' });
  pct.addEventListener('input', () => set({ place: { ...state.place, pct: +pct.value } }, { save: false }));
  pct.addEventListener('change', () => set({ place: { ...state.place, pct: +pct.value } }));
  const pctOut = h('output', { class: 'range-out' });
  const canvasBox = h('div', { class: 'bar canvas-box' },
    h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Fläche')),
    h('div', { class: 'size-row' },
      h('label', { class: 'num-wrap' }, cw), h('span', { class: 'arrow' }, '×'), h('label', { class: 'num-wrap' }, ch, h('span', {}, 'px'))),
    h('div', { class: 'chips' }, presets),
    h('div', { class: 'bar-head', style: { marginTop: '18px' } }, h('span', { class: 'bar-label' }, 'Logo-Größe')),
    h('div', { class: 'range-row' }, pct, pctOut),
    h('p', { class: 'bar-hint' }, 'Logo in der Vorschau verschieben. Die Schutzzone zum Rand bleibt immer frei.'));

  // Größe (ohne Hintergrund)
  const sizeDim = segmented('Größe', [{ value: 'w', label: 'Breite' }, { value: 'h', label: 'Höhe' }], v => {
    const px = pixelSize(brand, effective());
    set({ size: { dim: v, value: v === 'h' ? px.h : px.w } });
  });
  const sizeInput = numberField('Pixel', (v, done) => set({ size: { ...state.size, value: v } }, { save: done }));
  const quick = brand.rasterSizes.quick.map(v => h('button', { type: 'button', class: 'chip', 'data-v': v, onclick: () => set({ size: { ...state.size, value: v } }) }, String(v)));
  const sizeResult = h('span', { class: 'size-result' });
  const sizeBox = h('div', { class: 'size-box' },
    sizeDim.el,
    h('div', { class: 'size-row' }, h('label', { class: 'num-wrap' }, sizeInput, h('span', {}, 'px')), h('span', { class: 'arrow' }, '='), sizeResult),
    h('div', { class: 'chips' }, quick));

  // Schutzzone als Rand
  const csInput = h('input', { type: 'checkbox', class: 'switch-input', id: 'cs-switch' });
  csInput.addEventListener('change', () => set({ clearspace: csInput.checked }));
  const csBox = h('div', { class: 'bar cs-box' },
    h('label', { class: 'switch', for: 'cs-switch' }, csInput, h('span', { class: 'switch-ui', 'aria-hidden': 'true' }), 'Schutzzone als Rand'));

  const warn = h('p', { class: 'warn', role: 'alert', hidden: true });
  const fileNameEl = h('span', { class: 'file-name' });
  const dlBtn = h('button', { type: 'button', class: 'btn primary big', onclick: doDownload }, icon('download'), 'Herunterladen');

  // Vorschau
  const stage = h('div', { class: 'stage' });
  const overlayBtn = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => { state.overlay = !state.overlay; render(); } }, 'Schutzzone zeigen');
  const intendedBtn = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => { state.intended = !state.intended; render(); } });
  const centerBtn = h('button', { type: 'button', class: 'chip', onclick: () => set({ place: { ...state.place, x: 50, y: 50 } }) }, 'Zentrieren');
  const meta = h('span', { class: 'preview-meta' });

  // Use Cases
  const ucButtons = brand.useCases.map(u => h('button', { type: 'button', class: 'uc', 'data-id': u.id, 'aria-pressed': 'false', onclick: () => pickUseCase(u.id) }, u.label));
  const ucPanel = h('div', { class: 'uc-panel', 'aria-live': 'polite' });

  ui = { bars, cw, ch, presets, pct, pctOut, canvasBox, sizeDim, sizeInput, sizeResult, sizeBox, quick, csInput, csBox, warn, fileName: fileNameEl, dlBtn, stage, overlayBtn, intendedBtn, centerBtn, meta, ucButtons, ucPanel };

  host.replaceChildren(
    h('div', { class: 'uc-wrap' },
      h('p', { class: 'eyebrow' }, 'Wofür brauchst du das Logo?'),
      h('div', { class: 'uc-grid' }, ucButtons),
      ucPanel),
    bars.logo.el,
    h('div', { class: 'dl' },
      h('div', { class: 'dl-preview' }, stage, h('div', { class: 'preview-tools' }, overlayBtn, intendedBtn, centerBtn, meta)),
      h('div', { class: 'dl-controls' },
        bars.color.el, bars.format.el, bars.bg.el, canvasBox, sizeBox, csBox, warn,
        h('div', { class: 'dl-bar' }, dlBtn, fileNameEl))),
  );

  new ResizeObserver(() => stage.querySelectorAll('.artboard').forEach(sizeBoard)).observe(stage);
  state = normalize(restore());
  render();

  addEventListener('hashchange', () => {
    const s = fromHash(location.hash);
    if (s) set(s);
  });
}
