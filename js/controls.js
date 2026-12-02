// Gemeinsame Bedienelemente: Segmentleiste mit gleitender Markierung, Farbpunkt, Zahlenfeld.

import { h } from './ui.js';

/** Segmentleiste mit gleitender Markierung. Gesperrte Optionen nennen beim Antippen den Grund. */
export function segmented(label, options, onPick, { cols, className, groups = null } = {}) {
  const thumb = h('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  const buttons = options.map(o => h('button', {
    type: 'button', role: 'radio', class: 'seg-opt', 'data-value': o.value, 'data-group': o.group ?? '', 'aria-checked': 'false', 'aria-label': o.aria,
  }, o.swatch ?? null, h('span', { class: 'seg-label' }, o.label, o.sub ? h('small', {}, o.sub) : null)));
  // Gruppen: Zwischenüberschrift über der jeweiligen Reihe (z. B. Digital / Print)
  const groupHeads = {};
  const items = groups
    ? Object.keys(groups).flatMap(g => [groupHeads[g] = h('span', { class: 'seg-group', 'aria-hidden': 'true' }, groups[g]), ...buttons.filter(b => b.dataset.group === g)])
    : buttons;
  const hint = h('p', { class: 'bar-hint', 'aria-live': 'polite' });
  const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label, style: cols ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : null }, thumb, items);
  let baseHint = '';
  const showReason = b => { hint.textContent = b.dataset.reason || baseHint; hint.classList.toggle('is-reason', Boolean(b.dataset.reason)); };
  const resetHint = () => { hint.textContent = baseHint; hint.classList.remove('is-reason'); };
  const usable = b => !b.hidden && b.getAttribute('aria-disabled') !== 'true';
  buttons.forEach(b => {
    b.addEventListener('click', () => (usable(b) ? onPick(b.dataset.value) : showReason(b)));
    b.addEventListener('pointerenter', () => b.dataset.reason && showReason(b));
    b.addEventListener('pointerleave', resetHint);
    b.addEventListener('focus', () => b.dataset.reason && showReason(b));
    b.addEventListener('blur', resetHint);
    b.addEventListener('keydown', e => {
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const i = buttons.indexOf(b);
      for (let k = 1; k < buttons.length; k++) {
        const nb = buttons[(i + dir * k + buttons.length) % buttons.length];
        if (usable(nb)) { nb.focus(); onPick(nb.dataset.value); break; }
      }
    });
  });
  const moveThumb = () => {
    const sel = buttons.find(b => b.getAttribute('aria-checked') === 'true' && !b.hidden);
    if (!sel) { thumb.style.opacity = '0'; return; }
    thumb.style.opacity = '1';
    thumb.style.width = `${sel.offsetWidth}px`;
    thumb.style.height = `${sel.offsetHeight}px`;
    thumb.style.transform = `translate(${sel.offsetLeft}px, ${sel.offsetTop}px)`;
  };
  new ResizeObserver(() => { thumb.classList.add('no-anim'); moveThumb(); requestAnimationFrame(() => thumb.classList.remove('no-anim')); }).observe(group);
  const head = h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, label));
  return {
    el: h('div', { class: ['bar', className].filter(Boolean).join(' ') }, head, group, hint),
    head,
    update(value, { reasonOf = () => null, hide = () => false, hint: extra = '' } = {}) {
      buttons.forEach(b => {
        const reason = reasonOf(b.dataset.value);
        const on = b.dataset.value === value;
        b.hidden = hide(b.dataset.value);
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
        if (reason) { b.setAttribute('aria-disabled', 'true'); b.dataset.reason = reason; }
        else { b.removeAttribute('aria-disabled'); delete b.dataset.reason; }
      });
      if (groups && cols) {
        // jede Reihe füllt die ganze Breite, leere Gruppen verschwinden
        for (const g of Object.keys(groups)) {
          const visible = buttons.filter(b => b.dataset.group === g && !b.hidden);
          groupHeads[g].hidden = !visible.length;
          const span = visible.length && cols % visible.length === 0 ? cols / visible.length : 1;
          visible.forEach(b => { b.style.gridColumn = `span ${span}`; });
        }
      }
      baseHint = extra;
      resetHint();
      moveThumb();
    },
  };
}

export const dot = id => h('span', { class: `dot dot-${id}`, style: id === 'transparent' ? null : { background: `var(--c-${id})` }, 'aria-hidden': 'true' });

export function numberField(label, onValue) {
  const input = h('input', { type: 'number', inputmode: 'numeric', min: '16', max: '20000', step: '1', class: 'num', 'aria-label': label });
  input.addEventListener('input', () => { if (+input.value >= 16) onValue(+input.value, false); });
  input.addEventListener('change', () => onValue(+input.value, true));
  return input;
}

