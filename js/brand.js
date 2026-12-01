// Lädt data/brand.json und data/manifest.json und setzt die Markenwerte als CSS-Variablen.

export async function loadData() {
  const [brand, manifest] = await Promise.all(
    ['data/brand.json', 'data/manifest.json'].map(async url => {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return res.json();
    }),
  );
  return { brand, manifest };
}

export function applyTheme(brand) {
  const root = document.documentElement.style;
  for (const c of brand.colors) root.setProperty(`--c-${c.id}`, c.hex);
  root.setProperty('--font-antiqua', `"${brand.typography.antiqua.family}"`);
  root.setProperty('--font-grotesk', `"${brand.typography.grotesk.family}"`);
  document.documentElement.toggleAttribute('data-dark', Boolean(brand.theme?.darkMode));
}

export const colorById = (brand, id) => brand.colors.find(c => c.id === id);
export const logoById = (brand, id) => brand.logos.find(l => l.id === id);

// Zahlenformate: deutsches Minus, Schrägstrich-Trenner wie im Lastenheft
const minus = n => String(n).replace('-', '−');
export const fmt = {
  hex: c => c.hex.toUpperCase(),
  rgb: c => c.rgb.join(' / '),
  cmyk: c => c.cmyk && c.cmyk.join(' / '),
  lab: c => c.lab && c.lab.map(minus).join(' / '),
};
// Beim Kopieren: ASCII-Minus, damit Programme den Wert verstehen
export const plain = s => s.replaceAll('−', '-');
