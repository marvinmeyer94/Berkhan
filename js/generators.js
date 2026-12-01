// Bereich Generatoren: Reiter für Desktop, Virtual Background und (per Schalter) Instagram.

import { h } from './ui.js';
import { segmented } from './controls.js';
import { initShapes } from './gen/render.js';
import { createDesktop } from './gen/desktop.js';
import { createVB } from './gen/vb.js';
import { createInstagram } from './gen/instagram.js';

export async function renderGenerators(host, brand) {
  await initShapes();
  const tabs = [
    { id: 'desktop', label: 'Desktop' },
    { id: 'vb', label: 'Virtual Background' },
    ...(brand.modules.instagram ? [{ id: 'instagram', label: 'Instagram' }] : []),
  ];
  const panels = {};
  let current = 'desktop';

  const desktop = createDesktop(brand);
  panels.desktop = desktop.el;
  const vb = createVB(brand);
  panels.vb = vb.el;
  const insta = brand.modules.instagram ? createInstagram(brand) : null;
  if (insta) panels.instagram = insta.el;

  const bar = segmented('Generator', tabs.map(t => ({ value: t.id, label: t.label })), id => show(id), { className: 'gen-tabs' });
  const body = h('div', { class: 'gen-body' });

  function show(id) {
    if (current === 'vb' && id !== 'vb') vb.leave();   // Kamera sofort aus
    current = id;
    bar.update(current);
    const panel = panels[id];
    if (body.firstChild === panel) return;
    panel.classList.add('fade-in');
    body.replaceChildren(panel);
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.remove('fade-in')));
  }

  host.replaceChildren(bar.el, body);
  show('desktop');
  await Promise.all([desktop.init(), vb.init(), insta?.init()]);
}
