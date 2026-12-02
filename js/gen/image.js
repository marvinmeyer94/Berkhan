// Bild für Generatoren: Upload/Drag & Drop, Zoom und Verschieben (Maus, Trackpad, Touch).
// Bilder bleiben im Browser (Object-URL), nichts wird hochgeladen.

import { h, modal } from '../ui.js';
import { photoRect } from './render.js';

export function createImageControl(brand, { onChange, getFormat, getArea = null }) {
  const area = () => getArea?.() ?? { x: 0, y: 0, w: getFormat().w, h: getFormat().h };
  const maxZoom = brand.generator.maxZoom;
  const photo = { href: '', iw: 1, ih: 1, zoom: 1, ux: 0.5, uy: 0.5, name: '', img: null, sample: true };
  let objectUrl = null;

  const fileInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,.heic,.heif', hidden: true });
  const nameEl = h('span', { class: 'img-name' });
  const msg = h('p', { class: 'warn', role: 'alert', hidden: true });
  const zoom = h('input', { type: 'range', class: 'range', min: 1, max: maxZoom, step: 0.01, value: 1, 'aria-label': 'Zoom' });
  const sampleBtn = h('button', { type: 'button', class: 'chip', onclick: () => loadSample() }, brand.generator.sampleImage.label);
  const pickBtn = h('button', { type: 'button', class: 'btn', onclick: () => fileInput.click() }, 'Foto wählen');

  zoom.addEventListener('input', () => setZoom(+zoom.value));
  fileInput.addEventListener('change', () => fileInput.files[0] && loadFile(fileInput.files[0]));

  async function use(href, name, sample, file = null, view = null) {
    const img = new Image();
    img.src = href;
    await img.decode();
    Object.assign(photo, { href, iw: img.naturalWidth || 2400, ih: img.naturalHeight || 1600, zoom: 1, ux: 0.5, uy: 0.5, name, img, sample, file }, view ?? {});
    zoom.value = photo.zoom;
    nameEl.textContent = sample ? '' : name;
    sampleBtn.hidden = sample;
    onChange({ structural: true });
  }

  async function loadFile(file, view = null) {
    msg.hidden = true;
    const isHeic = /\.(heic|heif)$/i.test(file.name ?? '') || /heic|heif/.test(file.type);
    const url = URL.createObjectURL(file);
    try {
      await use(url, file.name ?? 'Foto', false, file, view);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = url;
    } catch {
      URL.revokeObjectURL(url);
      msg.textContent = isHeic ? 'HEIC-Fotos kann der Browser nicht lesen – bitte als JPG exportieren.' : 'Dieses Bild lässt sich nicht öffnen. Bitte JPG, PNG oder WebP verwenden.';
      msg.hidden = false;
    }
  }

  function loadSample(view = null) {
    msg.hidden = true;
    return use(brand.generator.sampleImage.src, brand.generator.sampleImage.label, true, null, view);
  }

  /** Foto samt Ausschnitt setzen (für gespeicherte Kacheln): { sample } oder { file, name }, dazu zoom/ux/uy. */
  function setPhoto(desc) {
    const view = desc ? { zoom: desc.zoom ?? 1, ux: desc.ux ?? 0.5, uy: desc.uy ?? 0.5 } : null;
    if (!desc || desc.sample || !desc.file) return loadSample(view);
    const file = desc.file instanceof File ? desc.file : new File([desc.file], desc.name ?? 'Foto', { type: desc.file.type });
    return loadFile(file, view);
  }

  /** Zoom um einen Punkt (Format-Pixel); ohne Punkt um die Mitte des Bildausschnitts. */
  function setZoom(z, focus) {
    const { w: W, h: H } = getFormat();
    const a = area();
    const z1 = Math.min(maxZoom, Math.max(1, z));
    const r = photoRect(photo, W, H, a);
    const fx = focus?.x ?? a.x + a.w / 2, fy = focus?.y ?? a.y + a.h / 2;
    const ratio = z1 / photo.zoom;
    photo.zoom = z1;
    photo.ux = (fx + (r.cx - fx) * ratio - a.x) / a.w;
    photo.uy = (fy + (r.cy - fy) * ratio - a.y) / a.h;
    clamp();
    zoom.value = z1;
    onChange({});
  }

  function pan(dx, dy) {
    const { w: W, h: H } = getFormat();
    const a = area();
    const r = photoRect(photo, W, H, a);
    photo.ux = (r.cx + dx - a.x) / a.w;
    photo.uy = (r.cy + dy - a.y) / a.h;
    clamp();
    onChange({});
  }

  /** Mitte so begrenzen, dass nie Leerraum entsteht (G-03). */
  function clamp() {
    const { w: W, h: H } = getFormat();
    const a = area();
    const r = photoRect(photo, W, H, a);
    photo.ux = (r.cx - a.x) / a.w;
    photo.uy = (r.cy - a.y) / a.h;
  }

  /** Vorschau-Element bedienbar machen; toFormat(clientX, clientY) rechnet in Format-Pixel um. */
  function attach(el, { enabled, toFormat, scale }) {
    const pointers = new Map();
    let last = null;
    el.addEventListener('pointerdown', e => {
      if (!enabled()) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.classList.add('grabbing');
      last = null;
    });
    el.addEventListener('pointermove', e => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        const k = scale();
        pan((e.clientX - prev.x) * k, (e.clientY - prev.y) * k);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = toFormat((a.x + b.x) / 2, (a.y + b.y) / 2);
        if (last) setZoom(photo.zoom * dist / last, mid);
        last = dist;
      }
    });
    const up = e => {
      pointers.delete(e.pointerId);
      last = null;
      if (!pointers.size) el.classList.remove('grabbing');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    // Trackpad-Pinch (macOS) kommt als Scrollen mit Strg
    el.addEventListener('wheel', e => {
      if (!enabled() || !e.ctrlKey) return;
      e.preventDefault();
      setZoom(photo.zoom * Math.exp(-e.deltaY * 0.01), toFormat(e.clientX, e.clientY));
    }, { passive: false });
    // Drag & Drop
    el.addEventListener('dragover', e => { if (enabled()) { e.preventDefault(); el.classList.add('drop'); } });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', e => {
      el.classList.remove('drop');
      const file = e.dataTransfer?.files?.[0];
      if (!enabled() || !file) return;
      e.preventDefault();
      loadFile(file);
    });
  }

  /** Warnung, wenn das Foto für das Format hochskaliert werden muss (G-04). */
  function upscaleWarning() {
    const { w: W, h: H } = getFormat();
    const a = area();
    const r = photoRect(photo, W, H, a);
    if (photo.sample || r.s <= 1.001) return '';
    const needW = Math.ceil(a.w * photo.zoom), needH = Math.ceil(a.h * photo.zoom);
    return `Das Foto (${photo.iw} × ${photo.ih} px) wird vergrößert und kann unscharf wirken. Für dieses Format und diesen Zoom besser mindestens ${needW} × ${needH} px.`;
  }

  const controls = h('div', { class: 'img-controls' },
    h('div', { class: 'img-row' }, pickBtn, sampleBtn, nameEl, fileInput),
    h('div', { class: 'range-row' }, h('span', { class: 'range-label' }, 'Zoom'), zoom),
    msg);

  /** Platzhalterbild darf nicht exportiert werden: Hinweis mit direktem Weg zur Fotoauswahl. Gibt true zurück, wenn exportiert werden darf. */
  function requireOwnPhoto() {
    if (!photo.sample) return true;
    modal({
      title: 'Eigenes Foto wählen',
      text: 'Das Beispielbild ist nur ein Platzhalter. Lade ein eigenes Foto hoch, dann kannst du herunterladen.',
      actions: [
        { label: 'Foto wählen', primary: true, onClick: () => fileInput.click() },
        { label: 'Abbrechen' },
      ],
    });
    return false;
  }

  return { photo, controls, attach, loadSample, setPhoto, upscaleWarning, clamp, pick: () => fileInput.click(), requireOwnPhoto };
}
