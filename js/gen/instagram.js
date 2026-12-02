// Zusatzmodul Instagram-Kacheln (Lastenheft 10): Vorlagen I1–I10, Textblöcke mit Autofit,
// Profilraster, Export 1080 × 1350 und Karussell als ZIP.

import { h, icon, download, announce, info } from '../ui.js';
import { segmented } from '../controls.js';
import { composeSVG, renderImage, photoArea, textBox, textCfgOf } from './render.js';
import { layoutText, naturalHeight } from './text.js';
import { createImageControl } from './image.js';
import { loadJSZip } from '../packages.js';

export function createInstagram(brand) {
  const cfg = brand.generator.instagram;
  const templates = cfg.templates;
  const F = cfg.format;
  const m = brand.generator.marginRatio * Math.min(F.w, F.h);
  const sample = cfg.sampleText;

  const st = {
    tpl: templates[0].id,
    variants: Object.fromEntries(templates.map(t => [t.id, t.variant ?? 'tanne'])),
    logo: 'lockup-agrarservice',
    abbinder: Object.fromEntries(templates.filter(t => t.abbinder).map(t => [t.id, t.abbinder[0]])),
    auto: Object.fromEntries(templates.filter(t => t.autoAbbinder).map(t => [t.id, true])),
    bogenTop: false,
    texts: Object.fromEntries(templates.filter(t => t.text).map(t => [t.id, sample.slice(0, Math.max(t.text.blocks[0], Math.min(2, t.text.blocks[1]))).map(b => ({ ...b }))])),
    overlay: 'none',
    out: 'png',
  };
  const tpl = () => templates.find(t => t.id === st.tpl);
  let layout = null;     // letzter Textsatz

  const image = createImageControl(brand, {
    onChange: e => update(e),
    getFormat: () => F,
    getArea: () => photoArea(brand, tpl(), baseOpts()),
  });

  // ---------------------------------------------------------------- Optionen und Text

  function baseOpts(t = tpl()) {
    return {
      W: F.w, H: F.h, variant: st.variants[t.id], logoId: st.logo,
      abbinder: st.abbinder[t.id] ?? 0, bogenTop: Boolean(t.bogenToggle && st.bogenTop),
      lockupMarkHeight: cfg.lockupMarkHeight,
      photo: t.photo ? image.photo : null,
    };
  }

  /** Optionen inkl. Textsatz; bei „automatisch“ passt sich der Abbinder an den Text an. */
  function fullOpts(t = tpl(), blocks = st.texts[t.id]) {
    const o = baseOpts(t);
    const tc = textCfgOf(t, o);
    if (!tc || !blocks) return { opts: o, text: null };
    if (t.autoAbbinder && st.auto[t.id]) {
      const need = naturalHeight(brand, blocks, F.w, F.w - 2 * m) + 2 * m;
      const [, min, max] = t.abbinder;
      o.abbinder = Math.min(max, Math.max(min, need / F.h));
    }
    const box = textBox(brand, t, o);
    const text = layoutText(brand, blocks, F.w, box);
    return { opts: { ...o, text }, text };
  }

  // ---------------------------------------------------------------- Bedienelemente

  const thumbs = templates.map(t => h('button', { type: 'button', class: 'thumb', 'data-id': t.id, 'aria-pressed': 'false', onclick: () => { st.tpl = t.id; update({ structural: true }); } },
    h('span', { class: 'thumb-art tall' }), h('span', { class: 'thumb-label' }, t.label)));
  const variantBar = segmented('Farbe', Object.entries(brand.generator.variants).filter(([k]) => !k.startsWith('_')).map(([id, v]) => ({ value: id, label: v.label, swatch: h('span', { class: 'dot', style: { background: `var(--c-${v.a})` }, 'aria-hidden': 'true' }) })),
    v => { st.variants[st.tpl] = v; update({ structural: true }); });
  const logoBar = segmented('Logo', brand.logos.filter(l => l.type === 'lockup').map(l => ({ value: l.id, label: l.label })), v => { st.logo = v; update({ structural: true }); });
  const bogenBar = segmented('Bogen', [{ value: 'bottom', label: 'Unten' }, { value: 'top', label: 'Oben' }], v => { st.bogenTop = v === 'top'; update({ structural: true }); });

  const abb = h('input', { type: 'range', class: 'range', step: 0.005, 'aria-label': 'Abbinder-Höhe' });
  abb.addEventListener('input', () => { st.abbinder[st.tpl] = +abb.value; st.auto[st.tpl] = false; update({}); });
  const abbOut = h('output', { class: 'range-out' });
  const autoInput = h('input', { type: 'checkbox', class: 'switch-input', id: 'ig-auto' });
  autoInput.addEventListener('change', () => { st.auto[st.tpl] = autoInput.checked; update({}); });
  const autoBox = h('label', { class: 'switch', for: 'ig-auto' }, autoInput, h('span', { class: 'switch-ui', 'aria-hidden': 'true' }), 'An Text anpassen');
  const abbBox = h('div', { class: 'bar' }, h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Abbinder-Höhe')), h('div', { class: 'range-row' }, abb, abbOut), autoBox);

  const imgBox = h('div', { class: 'bar' }, h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Bild')), image.controls);

  // Textblöcke
  const textList = h('div', { class: 'text-blocks' });
  const addBtn = h('button', { type: 'button', class: 'chip', onclick: () => { const b = st.texts[st.tpl]; b.push({ ...(sample[b.length] ?? { headline: '', body: '' }) }); renderTextEditor(); update({}); } }, '+ Textblock');
  const fillEl = h('div', { class: 'fill', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'fill-bar' }, h('i')), h('span', { class: 'fill-label' }));
  const textBoxEl = h('div', { class: 'bar' }, h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Text')), textList, h('div', { class: 'img-row' }, addBtn), fillEl);

  let typing = 0;
  let sideFields = [];
  function renderTextEditor() {
    const t = tpl();
    const blocks = st.texts[t.id];
    sideFields = [];
    if (!t.text || !blocks) { textList.replaceChildren(); return; }
    const [min, max] = textCfgOf(t, baseOpts()).blocks;
    textList.replaceChildren(...blocks.map((b, i) => {
      const head = h('textarea', { rows: 1, class: 'ta head', 'aria-label': `Überschrift ${i + 1}`, placeholder: 'Überschrift' });
      const body = h('textarea', { rows: 3, class: 'ta', 'aria-label': `Text ${i + 1}`, placeholder: 'Text' });
      head.value = b.headline; body.value = b.body;
      sideFields[i] = { head, body };
      const onInput = () => { b.headline = head.value; b.body = body.value; clearTimeout(typing); typing = setTimeout(() => update({}), 40); };
      head.addEventListener('input', onInput);
      body.addEventListener('input', onInput);
      const remove = blocks.length > min
        ? h('button', { type: 'button', class: 'remove', 'aria-label': `Textblock ${i + 1} entfernen`, onclick: () => { closeInline(); blocks.splice(i, 1); renderTextEditor(); update({}); } }, icon('cross'))
        : null;
      return h('div', { class: 'text-block' }, blocks.length > 1 ? h('span', { class: 'block-no' }, String(i + 1)) : null, remove, head, body);
    }));
    addBtn.hidden = blocks.length >= max;
  }

  const outBar = segmented('Dateiformat', [{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }], v => { st.out = v; update({}); });
  const warn = h('p', { class: 'warn', role: 'alert', hidden: true });
  const fileName = h('span', { class: 'file-name' });
  const dlBtn = h('button', { type: 'button', class: 'btn primary big', onclick: () => exportTile('download') }, icon('download'), 'Herunterladen');
  const addTileBtn = h('button', { type: 'button', class: 'btn', onclick: () => exportTile('carousel') }, '+ Zum Karussell');

  // Karussell: fertige Kacheln (PNG) samt Zustand, damit sie sich speichern, öffnen und bearbeiten lassen
  const carousel = [];
  let editing = -1;   // Index der Kachel, die gerade im Editor liegt
  const canShareFiles = (() => { try { return Boolean(navigator.canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] })); } catch { return false; } })();
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const toPhotos = touch && canShareFiles;
  const strip = h('div', { class: 'carousel-strip' });
  const countEl = h('span', { class: 'carousel-count' });
  const saveImgBtn = h('button', { type: 'button', class: 'btn primary', onclick: saveImages }, icon('download'), toPhotos ? 'In Fotos sichern' : 'Alle als PNG');
  const zipBtn = h('button', { type: 'button', class: 'btn', onclick: downloadCarousel }, 'ZIP');
  const saveJsonBtn = h('button', { type: 'button', class: 'btn', onclick: saveJSON }, 'Speichern');
  const jsonInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  const openJsonBtn = h('button', { type: 'button', class: 'btn', onclick: () => jsonInput.click() }, 'Öffnen …');
  jsonInput.addEventListener('change', () => { const f = jsonInput.files[0]; jsonInput.value = ''; if (f) openJSON(f); });
  const carouselMsg = h('p', { class: 'bar-hint', 'aria-live': 'polite' });
  const carouselBox = h('div', { class: 'carousel' },
    h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Karussell'), countEl,
      info('„Speichern“ legt alle Kacheln mit Texten und Fotos als Datei (.json) ab. Mit „Öffnen …“ lässt sich das Karussell später weiterbearbeiten. Eine Kachel antippen holt sie zum Bearbeiten zurück.', { label: 'Speichern und Öffnen', align: 'right' })),
    strip,
    h('div', { class: 'carousel-actions' }, saveImgBtn, zipBtn, saveJsonBtn, openJsonBtn, jsonInput),
    carouselMsg);

  // ---------------------------------------------------------------- Vorschau

  const stage = h('div', { class: 'stage tall' });
  const overlayBtns = cfg.overlays.map(o => h('button', { type: 'button', class: 'chip', 'data-id': o.id, 'aria-pressed': 'false', onclick: () => { st.overlay = o.id; update({}); } }, o.label));
  const meta = h('span', { class: 'preview-meta' }, `${F.w} × ${F.h} px`);
  let layerKey = '';

  function gridOverlay() {
    const [rw, rh] = cfg.profileGrid.ratio;
    const vis = Math.min(F.w, F.h * rw / rh);
    const side = (F.w - vis) / 2;
    return `<svg viewBox="0 0 ${F.w} ${F.h}" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="${side}" height="${F.h}" fill="rgb(0 0 0 / 0.45)"/><rect x="${F.w - side}" y="0" width="${side}" height="${F.h}" fill="rgb(0 0 0 / 0.45)"/>
      <rect x="${side}" y="1.5" width="${vis}" height="${F.h - 3}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="14 10"/></svg>`;
  }

  function renderPreview(structural, o) {
    const t = tpl();
    const key = [t.id, st.variants[t.id], st.logo, st.bogenTop, image.photo.href].join('|');
    let layer = stage.querySelector('.layer:not(.leaving)');
    const board = h('div', { class: 'gen-board' });
    board.innerHTML = composeSVG(brand, t, o);
    const ov = h('div', { class: 'os-overlay', 'aria-hidden': 'true' });
    if (st.overlay === 'grid') ov.innerHTML = gridOverlay();
    board.append(ov);
    board.style.aspectRatio = `${F.w} / ${F.h}`;
    board.dataset.ar = F.w / F.h;
    board.classList.toggle('movable', Boolean(t.photo));
    if (key !== layerKey || !layer) {
      layerKey = key;
      const next = h('div', { class: 'layer entering' }, board);
      stage.append(next);
      if (layer) { const old = layer; old.classList.add('leaving'); setTimeout(() => old.remove(), 260); }
      requestAnimationFrame(() => requestAnimationFrame(() => next.classList.remove('entering')));
    } else {
      layer.replaceChildren(board);
    }
    sizeBoard(board);
  }

  function sizeBoard(board) {
    const pad = 0.05;
    const w = stage.clientWidth * (1 - 2 * pad), hh = stage.clientHeight * (1 - 2 * pad);
    board.style.width = `${Math.min(w, hh * +board.dataset.ar)}px`;
  }
  new ResizeObserver(() => stage.querySelectorAll('.gen-board').forEach(sizeBoard)).observe(stage);

  const currentBoard = () => stage.querySelector('.layer:not(.leaving) .gen-board');

  // ---------------------------------------------------------------- Text direkt in der Vorschau bearbeiten

  let inline = { el: null, block: -1 };
  const previewEl = () => stage.parentElement;

  function openInline(i, role) {
    closeInline();
    const b = st.texts[st.tpl]?.[i];
    if (!b) return;
    const head = h('textarea', { rows: 1, class: 'ta head', 'aria-label': 'Überschrift', placeholder: 'Überschrift' });
    const body = h('textarea', { rows: 3, class: 'ta', 'aria-label': 'Text', placeholder: 'Text' });
    head.value = b.headline; body.value = b.body;
    const onInput = () => {
      b.headline = head.value; b.body = body.value;
      const sf = sideFields[i];
      if (sf) { sf.head.value = b.headline; sf.body.value = b.body; }
      clearTimeout(typing);
      typing = setTimeout(() => update({}), 40);
    };
    head.addEventListener('input', onInput);
    body.addEventListener('input', onInput);
    const el = h('div', { class: 'inline-editor', role: 'dialog', 'aria-label': `Textblock ${i + 1} bearbeiten` },
      head, body, h('button', { type: 'button', class: 'chip', onclick: closeInline }, 'Fertig'));
    previewEl().append(el);
    inline = { el, block: i };
    positionInline();
    const target = role === 'headline' ? head : body;
    target.focus();
    target.setSelectionRange(target.value.length, target.value.length);
  }

  function closeInline() {
    inline.el?.remove();
    inline = { el: null, block: -1 };
  }

  /** Feld unter (oder, wenn kein Platz, über) den Textblock legen. */
  function positionInline() {
    const { el, block } = inline;
    if (!el) return;
    const box = previewEl().getBoundingClientRect();
    const lines = [...stage.querySelectorAll(`.layer:not(.leaving) text[data-block="${block}"]`)].map(t => t.getBoundingClientRect());
    const r = lines.length
      ? { top: Math.min(...lines.map(l => l.top)), bottom: Math.max(...lines.map(l => l.bottom)), left: Math.min(...lines.map(l => l.left)) }
      : { top: box.top + box.height / 3, bottom: box.top + box.height / 3, left: box.left };
    const w = Math.min(box.width - 16, 440);
    el.style.width = `${w}px`;
    el.style.left = `${Math.min(Math.max(8, r.left - box.left - 12), box.width - w - 8)}px`;
    const below = r.bottom - box.top + 10;
    const above = r.top - box.top - el.offsetHeight - 10;
    el.style.top = `${below + el.offsetHeight <= stage.offsetHeight ? below : Math.max(8, above)}px`;
  }

  stage.addEventListener('dblclick', e => {
    // Bei Fotovorlagen hält das Verschieben den Zeiger fest; das Ziel daher über die Position suchen
    const t = e.target.closest?.('text[data-block]')
      ?? document.elementsFromPoint(e.clientX, e.clientY).find(n => n.matches?.('text[data-block]'));
    if (!t) return;
    e.preventDefault();
    openInline(+t.dataset.block, t.dataset.role);
  });
  document.addEventListener('pointerdown', e => {
    if (inline.el && !inline.el.contains(e.target) && !e.target.closest?.('text[data-block]')) closeInline();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && inline.el) closeInline(); });
  image.attach(stage, {
    enabled: () => Boolean(tpl().photo),
    scale: () => F.w / (currentBoard()?.clientWidth || 1),
    toFormat: (x, y) => {
      const r = currentBoard().getBoundingClientRect();
      const k = F.w / r.width;
      return { x: (x - r.left) * k, y: (y - r.top) * k };
    },
  });

  async function renderThumbs() {
    for (const b of thumbs) {
      const t = templates.find(x => x.id === b.dataset.id);
      const saved = image.photo;
      const o = fullOpts(t).opts;
      if (t.photo) o.photo = { ...saved, zoom: 1, ux: 0.5, uy: 0.5 };
      o.showOverflow = false;
      b.querySelector('.thumb-art').innerHTML = composeSVG(brand, t, o);
    }
  }

  // ---------------------------------------------------------------- Zustand → Oberfläche

  let lastThumbKey = '', lastTpl = '';
  function update({ structural = false } = {}) {
    const t = tpl();
    if (t.id !== lastTpl) { lastTpl = t.id; closeInline(); renderTextEditor(); }
    thumbs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === t.id)));
    variantBar.el.hidden = !t.variantSwitch;
    variantBar.update(st.variants[t.id]);
    logoBar.el.hidden = !t.logoSwitch;
    logoBar.update(st.logo);
    bogenBar.el.hidden = !t.bogenToggle;
    bogenBar.update(st.bogenTop ? 'top' : 'bottom');
    imgBox.hidden = !t.photo;
    textBoxEl.hidden = !t.text;

    const { opts: o, text } = fullOpts(t);
    layout = text;
    abbBox.hidden = !t.abbinder;
    if (t.abbinder) {
      const [, min, max] = t.abbinder;
      abb.min = min; abb.max = max; abb.value = o.abbinder;
      abbOut.textContent = `${Math.round(o.abbinder * 100)} %`;
      autoBox.hidden = !t.autoAbbinder;
      autoInput.checked = Boolean(st.auto[t.id]);
    }

    // Füllstand (G-12) und Sperre bei zu viel Text (G-11)
    let blocked = false;
    if (text) {
      const label = fillEl.querySelector('.fill-label');
      fillEl.dataset.status = text.status;
      fillEl.querySelector('i').style.width = `${Math.min(100, Math.round(text.fill * 100))}%`;
      label.textContent = text.status === 'ok' ? 'Text passt'
        : text.status === 'knapp' ? 'Text passt knapp – Schrift wurde verkleinert'
        : `Text zu lang – bitte um ca. ${text.cut} Zeichen kürzen`;
      blocked = text.overflow;
    }
    const upscale = t.photo ? image.upscaleWarning() : '';
    warn.textContent = upscale;
    warn.hidden = !upscale;
    dlBtn.disabled = blocked;
    addTileBtn.disabled = blocked;
    dlBtn.title = blocked ? 'Erst den Text kürzen' : '';

    overlayBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === st.overlay)));
    outBar.update(st.out);
    fileName.textContent = name();

    renderPreview(structural, o);
    if (inline.el) positionInline();
    const thumbKey = [st.logo, image.photo.href, JSON.stringify(st.variants), st.bogenTop].join('|');
    if (thumbKey !== lastThumbKey) { lastThumbKey = thumbKey; renderThumbs(); }
  }

  const name = () => {
    const t = tpl();
    const v = t.variantSwitch ? `-${st.variants[t.id]}` : '';
    return `berkhan_instagram_${t.id.toLowerCase()}${v}.${st.out}`;
  };
  const tileName = (c, i) => `berkhan_instagram_${String(i + 1).padStart(2, '0')}_${c.snap.tpl.toLowerCase()}.png`;

  async function render(format = st.out) {
    const { opts: o } = fullOpts();
    return renderImage(brand, tpl(), o, { format, photoImg: tpl().photo ? image.photo.img : null });
  }

  // Zustand einer Kachel (für Karussell, Speichern, Öffnen)
  function snapshot() {
    const t = tpl();
    const p = image.photo;
    return {
      tpl: t.id, variant: st.variants[t.id], logo: st.logo, bogenTop: st.bogenTop,
      abbinder: st.abbinder[t.id] ?? null, auto: st.auto[t.id] ?? null,
      texts: st.texts[t.id] ? structuredClone(st.texts[t.id]) : null,
      photo: t.photo ? { sample: p.sample, file: p.file ?? null, name: p.name, zoom: p.zoom, ux: p.ux, uy: p.uy } : null,
    };
  }

  async function applySnapshot(snap) {
    if (!templates.some(t => t.id === snap.tpl)) throw new Error(`Unbekannte Vorlage ${snap.tpl}`);
    closeInline();
    st.tpl = snap.tpl;
    if (snap.variant) st.variants[snap.tpl] = snap.variant;
    if (snap.logo) st.logo = snap.logo;
    st.bogenTop = Boolean(snap.bogenTop);
    if (snap.abbinder != null) st.abbinder[snap.tpl] = snap.abbinder;
    if (snap.auto != null) st.auto[snap.tpl] = snap.auto;
    if (snap.texts) st.texts[snap.tpl] = structuredClone(snap.texts);
    if (snap.photo) await image.setPhoto(snap.photo);
    lastTpl = '';
    update({ structural: true });
  }

  async function exportTile(mode) {
    if (layout?.overflow) return;
    if (tpl().photo && !image.requireOwnPhoto()) return;
    const btn = mode === 'download' ? dlBtn : addTileBtn;
    btn.disabled = true;
    try {
      if (mode === 'download') {
        const blob = await render();
        download(blob, name());
        announce(`${name()} wird heruntergeladen`);
      } else {
        const blob = await render('png');   // Karussell immer als PNG
        const tile = { blob, url: URL.createObjectURL(blob), snap: snapshot() };
        if (editing >= 0) {
          URL.revokeObjectURL(carousel[editing].url);
          carousel[editing] = tile;
          announce(`Kachel ${editing + 1} aktualisiert`);
          editing = -1;
        } else {
          carousel.push(tile);
          announce(`Kachel ${carousel.length} zum Karussell hinzugefügt`);
        }
        renderCarousel();
      }
    } catch (e) {
      warn.hidden = false;
      warn.textContent = `Export fehlgeschlagen: ${e.message}`;
    } finally {
      btn.disabled = Boolean(layout?.overflow);
    }
  }

  function renderCarousel() {
    countEl.textContent = carousel.length ? `${carousel.length} ${carousel.length === 1 ? 'Kachel' : 'Kacheln'}` : '';
    strip.replaceChildren(...carousel.map((c, i) => h('figure', { class: `tile${i === editing ? ' editing' : ''}` },
      h('button', { type: 'button', class: 'tile-open', 'aria-label': `Kachel ${i + 1} bearbeiten`, onclick: async () => { editing = i; await applySnapshot(c.snap); renderCarousel(); } },
        h('img', { src: c.url, alt: '' })),
      h('figcaption', {}, String(i + 1)),
      h('button', { type: 'button', class: 'remove', 'aria-label': `Kachel ${i + 1} entfernen`, onclick: () => {
        URL.revokeObjectURL(c.url); carousel.splice(i, 1);
        if (editing === i) editing = -1; else if (editing > i) editing--;
        renderCarousel();
      } }, icon('cross')))));
    if (!carousel.length) strip.append(h('p', { class: 'carousel-empty' }, 'Noch keine Kacheln.'));
    [saveImgBtn, zipBtn, saveJsonBtn].forEach(b => { b.disabled = !carousel.length; });
    addTileBtn.textContent = editing >= 0 ? `Kachel ${editing + 1} ersetzen` : '+ Zum Karussell';
  }

  /** Alle Kacheln als PNG: auf dem Handy über das Teilen-Menü („Bilder sichern“ → Fotos), sonst als Downloads. */
  async function saveImages() {
    if (!carousel.length) return;
    const files = carousel.map((c, i) => new File([c.blob], tileName(c, i), { type: 'image/png' }));
    if (toPhotos && navigator.canShare?.({ files })) {
      try { await navigator.share({ files }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    for (const f of files) { download(f, f.name); await new Promise(r => setTimeout(r, 300)); }
    announce(`${files.length} Bilder werden heruntergeladen`);
  }

  async function downloadCarousel() {
    if (!carousel.length || zipBtn.disabled) return;
    zipBtn.disabled = true;
    try {
      const JSZip = await loadJSZip();
      const zip = new JSZip();
      carousel.forEach((c, i) => zip.file(tileName(c, i), c.blob));
      download(await zip.generateAsync({ type: 'blob' }), 'berkhan_instagram_karussell.zip');
      announce('Karussell wird heruntergeladen');
    } finally {
      zipBtn.disabled = !carousel.length;
    }
  }

  const FORMAT_ID = 'berkhan-instagram-karussell';
  const readData = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });

  /** Karussell als JSON (inkl. eigener Fotos), um es später weiterzubearbeiten. */
  async function saveJSON() {
    if (!carousel.length) return;
    const images = {}, ids = new Map();
    const tiles = [];
    for (const c of carousel) {
      const snap = { ...c.snap, photo: c.snap.photo ? { ...c.snap.photo } : null };
      if (snap.photo?.file) {
        if (!ids.has(snap.photo.file)) {
          const id = `foto${ids.size + 1}`;
          ids.set(snap.photo.file, id);
          images[id] = { name: snap.photo.name, data: await readData(snap.photo.file) };
        }
        snap.photo.image = ids.get(snap.photo.file);
      }
      if (snap.photo) delete snap.photo.file;
      tiles.push(snap);
    }
    const json = { format: FORMAT_ID, version: 1, saved: new Date().toISOString(), tiles, images };
    const day = new Date().toISOString().slice(0, 10);
    download(new Blob([JSON.stringify(json)], { type: 'application/json' }), `berkhan_instagram_karussell_${day}.json`);
    announce('Karussell gespeichert');
  }

  async function openJSON(file) {
    carouselMsg.classList.remove('is-reason');
    try {
      const data = JSON.parse(await file.text());
      if (data.format !== FORMAT_ID || !Array.isArray(data.tiles)) throw new Error('Das ist keine gespeicherte Karussell-Datei.');
      if (carousel.length && !confirm('Das aktuelle Karussell durch die geöffnete Datei ersetzen?')) return;
      const blobs = {};
      for (const [id, im] of Object.entries(data.images ?? {})) blobs[id] = new File([await (await fetch(im.data)).blob()], im.name ?? id);
      carousel.splice(0).forEach(c => URL.revokeObjectURL(c.url));
      editing = -1;
      for (let i = 0; i < data.tiles.length; i++) {
        carouselMsg.textContent = `Öffne Kachel ${i + 1} von ${data.tiles.length} …`;
        const snap = data.tiles[i];
        if (snap.photo?.image) snap.photo = { ...snap.photo, file: blobs[snap.photo.image] ?? null, sample: !blobs[snap.photo.image] };
        await applySnapshot(snap);
        const blob = await render('png');
        carousel.push({ blob, url: URL.createObjectURL(blob), snap: snapshot() });
      }
      carouselMsg.textContent = '';
      renderCarousel();
      announce(`${carousel.length} Kacheln geöffnet`);
    } catch (e) {
      carouselMsg.classList.add('is-reason');
      carouselMsg.textContent = e.message.startsWith('Das ist') ? e.message : 'Die Datei lässt sich nicht öffnen.';
    }
  }

  const previewCol = h('div', { class: 'dl-preview' }, stage, h('div', { class: 'preview-tools' }, h('span', { class: 'tools-label' }, 'Vorschau:'), overlayBtns, meta));
  const controlsCol = h('div', { class: 'dl-controls' },
    h('div', { class: 'bar' }, h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Vorlage')), h('div', { class: 'thumbs four' }, thumbs)),
    variantBar.el, logoBar.el, bogenBar.el, textBoxEl, abbBox, imgBox, outBar.el, warn,
    h('div', { class: 'dl-bar' }, h('div', { class: 'dl-actions' }, dlBtn, addTileBtn), fileName));
  const el = h('div', { class: 'dl gen insta' }, previewCol, controlsCol);

  // Karussell am Desktop unter der Vorschau, mobil unter den Einstellungen
  const narrow = matchMedia('(max-width: 900px)');
  const placeCarousel = () => (narrow.matches ? controlsCol : previewCol).append(carouselBox);
  narrow.addEventListener('change', placeCarousel);
  placeCarousel();
  renderCarousel();

  return {
    el,
    async init() { await image.loadSample(); update({ structural: true }); },
  };
}

