// Generator Desktop-Hintergrund (Lastenheft 8): Vorlagen D1–D5, Formate, Overlay Menüleiste/Dock/Taskleiste, Export.

import { h, icon, download, announce } from '../ui.js';
import { segmented, numberField } from '../controls.js';
import { composeSVG, renderImage, photoRect, minAbbinder } from './render.js';
import { createImageControl } from './image.js';

// Andeutung einer Person (mittig unten) und der Steuerleiste von Teams/Zoom (V-02), nur Vorschau
const MEETING = `<svg viewBox="0 0 1920 1080" preserveAspectRatio="none" aria-hidden="true">
  <g fill="rgb(255 255 255 / 0.28)" stroke="rgb(255 255 255 / 0.75)" stroke-width="3" stroke-dasharray="10 10">
    <ellipse cx="960" cy="520" rx="150" ry="185"/>
    <path d="M560 1080 C 560 860 700 760 960 760 S 1360 860 1360 1080 Z"/>
  </g>
  <rect x="690" y="968" width="540" height="76" rx="38" fill="rgb(20 20 20 / 0.72)"/>
  <g fill="rgb(255 255 255 / 0.85)"><circle cx="770" cy="1006" r="14"/><circle cx="850" cy="1006" r="14"/><circle cx="930" cy="1006" r="14"/><circle cx="1010" cy="1006" r="14"/><circle cx="1090" cy="1006" r="14"/></g>
  <rect x="1122" y="988" width="76" height="36" rx="18" fill="#d64541"/>
</svg>`;

export function createDesktop(brand, { kind = 'desktop', fixedFormat = null, overlays = null, abbinderSlider = true, bandAlign = 'bottom', onUpdate = () => {} } = {}) {
  const cfg = brand.generator.desktop;
  const overlayList = overlays ?? cfg.overlays;
  const templates = cfg.templates;
  const st = {
    tpl: templates[1].id,
    variants: Object.fromEntries(templates.map(t => [t.id, t.variant ?? 'tanne'])),
    logo: 'lockup-agrarservice',
    abbinder: brand.generator.shapes.bogen.defaultHeight,
    format: { ...(fixedFormat ?? cfg.formats[0]) },
    overlay: 'none',
    out: 'png',
  };
  const tpl = () => templates.find(t => t.id === st.tpl);
  const W = () => st.format.w, H = () => st.format.h;

  const image = createImageControl(brand, { onChange: e => update(e), getFormat: () => st.format });

  // ---------------------------------------------------------------- Bedienelemente

  const thumbs = templates.map(t => h('button', { type: 'button', class: 'thumb', 'data-id': t.id, 'aria-pressed': 'false', onclick: () => { st.tpl = t.id; update({ structural: true }); } },
    h('span', { class: 'thumb-art' }), h('span', { class: 'thumb-label' }, t.label)));
  const variantBar = segmented('Farbe', Object.entries(brand.generator.variants).filter(([k]) => !k.startsWith('_')).map(([id, v]) => ({ value: id, label: v.label, swatch: h('span', { class: 'dot', style: { background: `var(--c-${v.a})` }, 'aria-hidden': 'true' }) })),
    v => { st.variants[st.tpl] = v; update({ structural: true }); });
  const logoBar = segmented('Logo', brand.logos.filter(l => l.type === 'lockup').map(l => ({ value: l.id, label: l.label })), v => { st.logo = v; update({ structural: true }); });

  const abb = h('input', { type: 'range', class: 'range', step: 0.005, 'aria-label': 'Abbinder-Höhe' });
  abb.addEventListener('input', () => { st.abbinder = +abb.value; update({}); });
  const abbOut = h('output', { class: 'range-out' });
  const abbBox = h('div', { class: 'bar' }, h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Abbinder-Höhe')), h('div', { class: 'range-row' }, abb, abbOut));

  const imgBox = h('div', { class: 'bar' }, h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Bild')), image.controls);

  const presets = cfg.formats.map(p => h('button', { type: 'button', class: 'chip', 'data-w': p.w, 'data-h': p.h, onclick: () => setFormat(p.w, p.h) }, `${p.w} × ${p.h} `, h('small', {}, p.label)));
  const fw = numberField('Breite in Pixel', (v, done) => done && setFormat(v, st.format.h));
  const fh = numberField('Höhe in Pixel', (v, done) => done && setFormat(st.format.w, v));
  const formatBox = h('div', { class: 'bar', hidden: Boolean(fixedFormat) },
    h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Format')),
    h('div', { class: 'chips' }, presets),
    h('div', { class: 'size-row', style: { marginTop: '10px' } }, h('label', { class: 'num-wrap' }, fw), h('span', { class: 'arrow' }, '×'), h('label', { class: 'num-wrap' }, fh, h('span', {}, 'px'))));

  const outBar = segmented('Dateiformat', [{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }], v => { st.out = v; update({}); });
  const warn = h('p', { class: 'warn', role: 'alert', hidden: true });
  const fileName = h('span', { class: 'file-name' });
  const dlBtn = h('button', { type: 'button', class: 'btn primary big', onclick: doExport }, icon('download'), 'Herunterladen');

  // ---------------------------------------------------------------- Vorschau

  const stage = h('div', { class: 'stage wide' });
  const overlayBtns = overlayList.map(o => h('button', { type: 'button', class: 'chip', 'data-id': o.id, 'aria-pressed': 'false', onclick: () => { st.overlay = o.id; update({}); } }, o.label));
  const meta = h('span', { class: 'preview-meta' });
  let layerKey = '';

  function opts() {
    const photo = tpl().photo ? image.photo : null;
    return { W: W(), H: H(), variant: st.variants[st.tpl], logoId: st.logo, abbinder: st.abbinder, photo, bandAlign };
  }

  function renderPreview(structural) {
    const t = tpl();
    const key = [t.id, st.variants[t.id], st.logo, W(), H(), image.photo.href].join('|');
    let layer = stage.querySelector('.layer:not(.leaving)');
    if (key !== layerKey || !layer || structural) {
      const fresh = key !== layerKey || !layer;
      layerKey = key;
      const board = h('div', { class: 'gen-board' });
      board.innerHTML = composeSVG(brand, t, opts());
      board.append(h('div', { class: 'os-overlay', 'aria-hidden': 'true' }));
      board.style.aspectRatio = `${W()} / ${H()}`;
      board.dataset.ar = W() / H();
      if (fresh || !layer) {
        const next = h('div', { class: 'layer entering' }, board);
        stage.append(next);
        if (layer) { const old = layer; old.classList.add('leaving'); setTimeout(() => old.remove(), 260); }
        requestAnimationFrame(() => requestAnimationFrame(() => next.classList.remove('entering')));
        layer = next;
      } else {
        layer.replaceChildren(board);
      }
      sizeBoard(board);
    } else {
      // nur Bildlage / Abbinder geändert: ohne Überblenden aktualisieren
      const board = layer.querySelector('.gen-board');
      const img = board.querySelector('image');
      if (img && t.photo) {
        const r = photoRect(image.photo, W(), H());
        img.setAttribute('x', r.x); img.setAttribute('y', r.y); img.setAttribute('width', r.w); img.setAttribute('height', r.h);
      }
      if (t.abbinder) {
        const overlayEl = board.querySelector('.os-overlay');
        board.innerHTML = composeSVG(brand, t, opts());
        board.append(overlayEl);
      }
    }
    const board = layer.querySelector('.gen-board');
    board.classList.toggle('movable', Boolean(t.photo));
    const ov = board.querySelector('.os-overlay');
    if (ov.dataset.os !== st.overlay) { ov.dataset.os = st.overlay; ov.innerHTML = st.overlay === 'meeting' ? MEETING : ''; }
  }

  function sizeBoard(board) {
    const pad = 0.06;
    const w = stage.clientWidth * (1 - 2 * pad), hh = stage.clientHeight * (1 - 2 * pad);
    board.style.width = `${Math.min(w, hh * +board.dataset.ar)}px`;
  }
  new ResizeObserver(() => stage.querySelectorAll('.gen-board').forEach(sizeBoard)).observe(stage);

  const currentBoard = () => stage.querySelector('.layer:not(.leaving) .gen-board');
  image.attach(stage, {
    enabled: () => Boolean(tpl().photo),
    scale: () => W() / (currentBoard()?.clientWidth || 1),
    toFormat: (x, y) => {
      const r = currentBoard().getBoundingClientRect();
      const k = W() / r.width;
      return { x: (x - r.left) * k, y: (y - r.top) * k };
    },
  });

  async function renderThumbs() {
    for (const b of thumbs) {
      const t = templates.find(x => x.id === b.dataset.id);
      const o = { W: 1920, H: 1080, bandAlign, variant: st.variants[t.id], logoId: st.logo, abbinder: brand.generator.shapes.bogen.defaultHeight, photo: t.photo ? { ...image.photo, zoom: 1, ux: 0.5, uy: 0.5 } : null };
      b.querySelector('.thumb-art').innerHTML = composeSVG(brand, t, o).replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ');
    }
  }

  // ---------------------------------------------------------------- Zustand → Oberfläche

  function setFormat(w, hh) {
    const max = brand.rasterSizes.maxPixels;
    let fw2 = Math.max(320, Math.round(w)), fh2 = Math.max(320, Math.round(hh));
    if (fw2 * fh2 > max) { const k = Math.sqrt(max / (fw2 * fh2)); fw2 = Math.floor(fw2 * k); fh2 = Math.floor(fh2 * k); }
    st.format = { w: fw2, h: fh2 };
    image.clamp();
    update({ structural: true });
  }

  let lastThumbKey = '';
  function update({ structural = false } = {}) {
    const t = tpl();
    thumbs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === t.id)));
    variantBar.el.hidden = !t.variantSwitch;
    variantBar.update(st.variants[t.id]);
    logoBar.el.hidden = !t.logoSwitch;
    logoBar.update(st.logo);

    abbBox.hidden = !t.abbinder || !abbinderSlider;
    if (t.abbinder) {
      const min = minAbbinder(brand, t, st.logo, W(), H(), bandAlign);
      const max = brand.generator.shapes.bogen.maxHeight;
      st.abbinder = Math.min(max, Math.max(min, st.abbinder));
      abb.min = min; abb.max = max; abb.value = st.abbinder;
      abbOut.textContent = `${Math.round(st.abbinder * 100)} %`;
    }
    imgBox.hidden = !t.photo;

    presets.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.w === W() && +b.dataset.h === H())));
    if (document.activeElement !== fw) fw.value = W();
    if (document.activeElement !== fh) fh.value = H();
    overlayBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === st.overlay)));
    outBar.update(st.out);

    const w = t.photo ? image.upscaleWarning() : '';
    warn.textContent = w;
    warn.hidden = !w;
    meta.textContent = `${W().toLocaleString('de-DE')} × ${H().toLocaleString('de-DE')} px`;
    fileName.textContent = name();

    renderPreview(structural);
    onUpdate({ structural });
    const thumbKey = [st.logo, image.photo.href, JSON.stringify(st.variants)].join('|');
    if (thumbKey !== lastThumbKey) { lastThumbKey = thumbKey; renderThumbs(); }
  }

  const name = () => {
    const t = tpl();
    const v = t.variantSwitch ? `-${st.variants[t.id]}` : '';
    return `berkhan_${kind}_${t.id.toLowerCase()}${v}_${W()}x${H()}.${st.out}`;
  };

  async function doExport() {
    if (dlBtn.disabled) return;
    if (tpl().photo && !image.requireOwnPhoto()) return;
    dlBtn.disabled = true;
    try {
      const blob = await renderImage(brand, tpl(), opts(), { format: st.out, photoImg: tpl().photo ? image.photo.img : null });
      download(blob, name());
      announce(`${name()} wird heruntergeladen`);
    } catch (e) {
      warn.hidden = false;
      warn.textContent = `Export fehlgeschlagen: ${e.message}`;
    } finally {
      dlBtn.disabled = false;
    }
  }

  const el = h('div', { class: 'dl gen' },
    h('div', { class: 'dl-preview' }, stage, h('div', { class: 'preview-tools' }, h('span', { class: 'tools-label' }, 'Vorschau:'), overlayBtns, meta)),
    h('div', { class: 'dl-controls' },
      h('div', { class: 'bar' }, h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Vorlage')), h('div', { class: 'thumbs' }, thumbs)),
      variantBar.el, logoBar.el, abbBox, imgBox, formatBox, outBar.el, warn,
      h('div', { class: 'dl-bar' }, dlBtn, fileName)));

  return {
    el,
    async init() { await image.loadSample(); update({ structural: true }); },
    state: st, image, opts, tpl, stage, controls: el.querySelector('.dl-controls'), downloadBar: el.querySelector('.dl-bar'), tools: el.querySelector('.preview-tools'),
  };
}
