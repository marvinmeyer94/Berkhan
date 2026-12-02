// Farbpalette als Datei: ASE (Adobe Swatch Exchange), Text, JSON.
// Die Textdatei wird auch in die ZIP-Pakete des Downloaders gelegt.

import { fmt, plain } from './brand.js';

const CRLF = '\r\n';

export function paletteText(brand) {
  const sys = brand.colorSystems;
  const shown = new Set(brand.colorDisplay.map(k => sys[k].label));
  const rows = c => [
    [sys.hex.label, fmt.hex(c)],
    [sys.rgb.label, fmt.rgb(c)],
    [sys.cmyk.label, fmt.cmyk(c)],
    [sys.pantone.label, c.pantone && `${c.pantone.c} / ${c.pantone.u}`],
    [sys.ral.label, c.ral && [
      c.ral,
      c.ralFinal === false ? `(${brand.notes.nichtFinal.toLowerCase()})` : '',
      c.ralAlternative ? `(${brand.notes.alternative}: ${c.ralAlternative})` : '',
    ].filter(Boolean).join(' ')],
    [sys.lab.label, fmt.lab(c)],
    [sys.swatch.label, c.swatch],
  ].filter(([k, v]) => v && shown.has(k));
  const width = Math.max(...[...shown].map(l => l.length)) + 3;
  const lines = [`BERKHAN – FARBWERTE`, ''];
  for (const c of brand.colors) {
    lines.push(c.name);
    for (const [k, v] of rows(c)) lines.push(`  ${k.padEnd(width)}${plain(v)}`);
    lines.push('');
  }
  lines.push('Wofür welcher Wert?');
  for (const s of brand.colorDisplay) lines.push(`  ${sys[s].label.padEnd(width)}${sys[s].short}`);
  lines.push('', 'Hinweise');
  lines.push(`  Schwarz: ${brand.notes.schwarz}`);
  lines.push(`  Pantone: ${sys.pantone.info}`);
  lines.push(`  RAL: ${sys.ral.info}`);
  lines.push('');
  return new Blob([lines.join(CRLF)], { type: 'text/plain;charset=utf-8' });
}

export function paletteJSON(brand) {
  const colors = brand.colors.map(({ fileTokens, ...c }) => c);
  return new Blob([JSON.stringify({ name: 'Berkhan', colors }, null, 2) + '\n'], { type: 'application/json' });
}

/** Adobe Swatch Exchange: Gruppe „Berkhan“ mit den Markenfarben als globale CMYK-Farbfelder. */
export function paletteASE(brand) {
  const swatches = brand.colors.filter(c => c.swatch && c.cmyk);
  const chunks = [];
  const u16 = v => { const b = new DataView(new ArrayBuffer(2)); b.setUint16(0, v); chunks.push(b.buffer); };
  const u32 = v => { const b = new DataView(new ArrayBuffer(4)); b.setUint32(0, v); chunks.push(b.buffer); };
  const f32 = v => { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, v); chunks.push(b.buffer); };
  const name = s => { u16(s.length + 1); for (const ch of s) u16(ch.charCodeAt(0)); u16(0); };
  const nameBytes = s => 2 + (s.length + 1) * 2;

  chunks.push(new TextEncoder().encode('ASEF').buffer);
  u16(1); u16(0);                       // Version 1.0
  u32(swatches.length + 2);             // Gruppe auf, Farben, Gruppe zu

  const group = 'Berkhan';
  u16(0xC001); u32(nameBytes(group)); name(group);
  for (const c of swatches) {
    u16(0x0001); u32(nameBytes(c.swatch) + 4 + 16 + 2);
    name(c.swatch);
    chunks.push(new TextEncoder().encode('CMYK').buffer);
    c.cmyk.forEach(v => f32(v / 100));
    u16(0);                             // 0 = global
  }
  u16(0xC002); u32(0);
  return new Blob(chunks, { type: 'application/octet-stream' });
}
