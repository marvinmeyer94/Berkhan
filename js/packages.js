// ZIP-Pakete der Use Cases (JSZip, selbst gehostet, wird erst bei Bedarf geladen).

import { svgText, rasterize, fileName, printFile } from './export.js';
import { paletteText } from './palette.js';

let jszip;
export function loadJSZip() {
  jszip ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/jszip-3.10.1.min.js';
    s.onload = () => resolve(window.JSZip);
    s.onerror = () => reject(new Error('JSZip konnte nicht geladen werden'));
    document.head.append(s);
  });
  return jszip;
}

const fmtOf = (brand, id) => brand.formats.find(f => f.id === id);

/** Plant die Dateien eines Pakets (ohne sie schon zu erzeugen). */
export function plan(brand, manifest, uc, sel) {
  const pkg = uc.package;
  const logoId = pkg.logo ?? sel.logo;
  const out = [];
  for (const item of pkg.items) {
    const colors = item.colors === 'all' ? brand.colors.map(c => c.id)
      : item.colors === 'current' ? [sel.color] : item.colors;
    for (const color of colors) {
      for (const fid of item.formats) {
        const f = fmtOf(brand, fid);
        const s = { logo: logoId, color, bg: 'transparent', clearspace: Boolean(item.clearspace), format: fid };
        if (f.source === 'logopaket') {
          const file = printFile(brand, manifest, s, fid);
          if (file) out.push({ format: fid, name: `${f.system}/${file.name}`, make: () => fetch(file.path).then(r => r.blob()) });
        } else if (fid === 'svg') {
          out.push({ format: fid, name: fileName(brand, s, 'svg'), make: async () => new Blob([svgText(brand, s)], { type: 'image/svg+xml' }) });
        } else {
          for (const w of item.sizes) {
            const rs = { ...s, size: { dim: 'w', value: w } };
            out.push({ format: fid, name: fileName(brand, rs, fid), make: () => rasterize(brand, rs, fid) });
          }
        }
      }
    }
  }
  return { logoId, files: out };
}

function readme(brand, uc, files) {
  const used = [...new Set(files.map(f => f.format))];
  const de = n => String(n).replace('.', ',');
  const lines = [
    'BERKHAN – LOGODATEIEN', `Paket: ${uc.label}`, '',
    'Welche Datei wofür?',
    ...used.map(id => { const f = fmtOf(brand, id); return `  ${`${f.label} ${f.group === 'print' ? `(${f.sub})` : ''}`.trim().padEnd(15)}${f.readme}`; }),
  ];
  if (uc.package.palette) lines.push(`  ${'berkhan_farben.txt'.padEnd(15)}Alle Farbwerte, auch RAL.`);
  lines.push('', 'Bitte beachten',
    `  Schutzzone: rundum eine Kornbreite frei lassen (${de(brand.clearspace.ratio)} × Höhe der Bildmarke).`);
  const ms = brand.minSizes[uc.package.minSize];
  if (ms) lines.push(`  Mindestgröße ${ms.label}: Bildmarke ${ms.bildmarke} ${ms.unit} hoch, mit Schriftzug ${ms.lockup} ${ms.unit}.`);
  else lines.push(`  Mindestgröße: Bildmarke ${brand.minSizes.print.bildmarke} mm (Druck) bzw. ${brand.minSizes.screen.bildmarke} px (Bildschirm) hoch.`);
  lines.push('  Logo nicht verzerren, umfärben oder nachbauen.', '');
  return lines.join('\r\n');
}

/** Erzeugt das ZIP. onProgress(fertig, gesamt). */
export async function buildZip(brand, manifest, uc, sel, onProgress = () => {}) {
  const JSZip = await loadJSZip();
  const { logoId, files } = plan(brand, manifest, uc, sel);
  const slug = brand.logos.find(l => l.id === logoId).slug;
  const base = ['berkhan', slug, uc.package.items.some(i => i.colors === 'current') ? sel.color : null, uc.package.name].filter(Boolean).join('_');
  const zip = new JSZip();
  const dir = zip.folder(base);
  let done = 0;
  for (const f of files) {
    dir.file(f.name, await f.make());
    onProgress(++done, files.length);
  }
  if (uc.package.palette) dir.file('berkhan_farben.txt', paletteText(brand));
  dir.file('LIESMICH.txt', readme(brand, uc, files));
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { blob, name: `${base}.zip` };
}
