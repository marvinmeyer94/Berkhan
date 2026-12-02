// Kleine DOM-Helfer: Elemente bauen, kopieren, herunterladen, Info-Symbol, Icons.

export function h(tag, attrs = {}, ...children) {
  const svgTags = /^(svg|path|g|rect|use|line|polyline|circle|text)$/;
  const el = svgTags.test(tag)
    ? document.createElementNS('http://www.w3.org/2000/svg', tag)
    : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter(c => c != null && c !== false));
  return el;
}

const ICONS = {
  check: 'M3 8.5l3.2 3.2L13 5',
  cross: 'M4 4l8 8M12 4l-8 8',
  download: 'M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10',
  arrow: 'M3 8h10M9 4l4 4-4 4',
};
export function icon(name) {
  return h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    h('path', { d: ICONS[name] }));
}

export function announce(text) {
  const live = document.getElementById('announce');
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = text; });
}

async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* nichts */ }
    ta.remove();
    return ok;
  }
}

/** Knopf, der einen Wert zeigt und beim Antippen kopiert. Bestätigung direkt am Wert. */
export function copyButton(display, { copy = display, label = '' } = {}) {
  let timer;
  const btn = h('button', { type: 'button', class: 'copy', title: 'Kopieren', 'aria-label': `${label} ${display} kopieren`.trim() },
    h('span', { class: 'v' }, display),
    h('span', { class: 'done', 'aria-hidden': 'true' }, icon('check'), 'kopiert'),
  );
  btn.addEventListener('click', async () => {
    const ok = await writeClipboard(copy);
    if (!ok) return;
    clearTimeout(timer);
    btn.classList.add('copied');
    announce(`${label} ${copy} kopiert`.trim());
    timer = setTimeout(() => btn.classList.remove('copied'), 1400);
  });
  return btn;
}

/** Info-Symbol mit kurzem Hintergrundtext, öffnet per Klick/Tipp, schließt bei Klick daneben oder Esc. */
let openInfo = null;
export function info(text, { align = 'left', label = 'Mehr dazu' } = {}) {
  const id = `info-${Math.random().toString(36).slice(2, 8)}`;
  const pop = h('span', { class: `info-pop ${align === 'right' ? 'right' : ''}`, id, role: 'note' }, text);
  const btn = h('button', { type: 'button', class: 'info-btn', 'aria-expanded': 'false', 'aria-controls': id, 'aria-label': label }, 'i');
  const wrap = h('span', { class: 'info' }, btn, pop);
  const close = () => { wrap.removeAttribute('data-open'); btn.setAttribute('aria-expanded', 'false'); if (openInfo === close) openInfo = null; };
  btn.addEventListener('click', e => {
    e.stopPropagation();
    const isOpen = wrap.hasAttribute('data-open');
    if (openInfo) openInfo();
    if (!isOpen) {
      wrap.setAttribute('data-open', ''); btn.setAttribute('aria-expanded', 'true'); openInfo = close;
      // im sichtbaren Bereich halten
      pop.style.marginLeft = '0px';
      const r = pop.getBoundingClientRect(), edge = 12;
      const shift = r.right > innerWidth - edge ? innerWidth - edge - r.right : r.left < edge ? edge - r.left : 0;
      pop.style.marginLeft = `${shift}px`;
    }
  });
  return wrap;
}
document.addEventListener('click', e => { if (openInfo && !e.target.closest('.info')) openInfo(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openInfo) openInfo(); });

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Kleines Fenster (natives <dialog>: Fokus bleibt drin, Esc schließt).
 * actions: [{ label, primary, onClick }] – onClick läuft im Klick (z. B. Dateiauswahl öffnen), danach schließt das Fenster.
 */
export function modal({ title, text, actions }) {
  const dlg = h('dialog', { class: 'modal', 'aria-labelledby': 'modal-title' },
    h('h3', { id: 'modal-title' }, title),
    h('p', {}, text),
    h('div', { class: 'modal-actions' }, actions.map(a => h('button', {
      type: 'button', class: `btn${a.primary ? ' primary' : ''}`,
      onclick: () => { a.onClick?.(); dlg.close(); },
    }, a.label))));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // Klick auf den Hintergrund
  document.body.append(dlg);
  dlg.showModal();
  dlg.querySelector('.btn.primary')?.focus();
  return dlg;
}
