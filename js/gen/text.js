// Text für Generatoren (Lastenheft 7.3): Autofit, Silbentrennung, typografische Anführungszeichen.
//
// Zeilenumbruch und Silbentrennung macht der Browser selbst (hyphens: auto, lang="de"):
// Der Text wird unsichtbar gesetzt, die Zeilen werden zeichengenau ausgelesen.

/** Typografische Anführungszeichen und Apostrophe (G-14): „…“ ‚…‘ ’ */
export function smartQuotes(s) {
  let out = '', singleOpen = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], prev = s[i - 1] ?? '', next = s[i + 1] ?? '';
    const startish = !prev || /[\s([{–—/-]/.test(prev);
    if (c === '"') out += startish ? '„' : '“';
    else if (c === "'") {
      if (/\p{L}|\d/u.test(prev) && /\p{L}/u.test(next)) out += '’';           // geht’s
      else if (startish && /\S/.test(next)) { out += '‚'; singleOpen = true; }
      else if (singleOpen) { out += '‘'; singleOpen = false; }
      else out += '’';                                                         // Hans’
    } else out += c;
  }
  return out;
}

let probe = null;
function getProbe() {
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('lang', 'de');
    probe.setAttribute('aria-hidden', 'true');
    Object.assign(probe.style, {
      position: 'absolute', left: '-100000px', top: '0', visibility: 'hidden', whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word', wordBreak: 'normal', letterSpacing: '0', lineHeight: '1.5',
      fontKerning: 'normal', webkitHyphens: 'auto',
    });
    document.body.append(probe);
  }
  return probe;
}

const cache = new Map();
/** Bricht einen Absatz in Zeilen um, wie der Browser es mit diesen Einstellungen täte. */
function breakLines(text, family, size, width, hyphenate) {
  const key = [text, family, size.toFixed(2), width.toFixed(1), hyphenate].join('|');
  if (cache.has(key)) return cache.get(key);
  const p = getProbe();
  p.style.font = `400 ${size}px "${family}"`;
  p.style.width = `${width}px`;
  p.style.hyphens = hyphenate ? 'auto' : 'manual';
  p.style.webkitHyphens = hyphenate ? 'auto' : 'manual';
  const lines = [];
  for (const para of text.split('\n')) {
    if (!para.trim()) { lines.push(''); continue; }
    p.textContent = para;
    const node = p.firstChild;
    const range = document.createRange();
    let start = 0, lastTop = null;
    for (let i = 0; i < para.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      // An Trennstellen liefert der Browser für ein Zeichen zwei Rechtecke (mit Trennstrich); maßgeblich ist das letzte.
      const rects = range.getClientRects();
      const r = rects[rects.length - 1];
      if (!r || /\s/.test(para[i])) continue;
      if (lastTop !== null && r.top > lastTop + size * 0.5) {
        let seg = para.slice(start, i).replace(/\s+$/, '');
        // Umbruch mitten im Wort = Silbentrennung → Trennstrich ergänzen
        if (/\S/.test(para[i - 1]) && !/[-‐–—/]$/.test(seg)) seg += '-';
        lines.push(seg);
        start = i;
      }
      lastTop = r.top;
    }
    lines.push(para.slice(start).replace(/\s+$/, ''));
  }
  if (cache.size > 400) cache.clear();
  cache.set(key, lines);
  return lines;
}

let metricsCache = null;
/** Ober- und Unterlänge der Schriften (Anteil der Schriftgröße). */
function fontMetrics(brand) {
  if (!metricsCache) {
    const ctx = document.createElement('canvas').getContext('2d');
    const m = (family, s) => { ctx.font = `400 100px "${family}"`; const t = ctx.measureText(s); return { asc: t.actualBoundingBoxAscent / 100, desc: t.actualBoundingBoxDescent / 100 }; };
    metricsCache = {
      antiqua: m(brand.typography.antiqua.family, 'H'),
      grotesk: { asc: m(brand.typography.grotesk.family, 'H').asc, desc: m(brand.typography.grotesk.family, 'gpq').desc },
    };
  }
  return metricsCache;
}

/** Grenzen des gemeinsamen Skalierungsfaktors (Headline und Fließtext im festen Verhältnis). */
export function fRange(brand) {
  const { headline: h, body: b } = brand.generator.text;
  return { min: Math.max(h.min / h.default, b.min / b.default), max: Math.min(h.max / h.default, b.max / b.default) };
}

/** Setzt Textblöcke bei Faktor f (ohne Lage). */
function build(brand, blocks, W, width, f) {
  const cfg = brand.generator.text;
  const sp = brand.generator.instagram.textSpacing;
  const scale = W / 1080;
  const hs = cfg.headline.default * scale * f, bs = cfg.body.default * scale * f;
  const fam = { antiqua: brand.typography.antiqua.family, grotesk: brand.typography.grotesk.family };
  const lines = [];
  let y = null, prev = null, bodyChars = 0, bodyLines = 0;
  let blockNo = 0;
  const put = (text, role, gap) => {
    y = y === null ? 0 : y + gap;
    lines.push({ text, role, block: blockNo, font: role === 'headline' ? 'antiqua' : 'grotesk', size: role === 'headline' ? hs : bs, dy: y });
    prev = role;
  };
  blocks.forEach((block, bi) => {
    blockNo = bi;
    const hl = block.headline.trim() ? breakLines(smartQuotes(block.headline.trim()), fam.antiqua, hs, width, false) : [];
    const bl = block.body.trim() ? breakLines(smartQuotes(block.body.trim()), fam.grotesk, bs, width, true) : [];
    if (!hl.length && !bl.length) return;
    let first = true;
    hl.forEach(t => { put(t, 'headline', first ? sp.betweenBlocks * hs : cfg.headline.lineHeight * hs); first = false; });
    bl.forEach(t => {
      put(t, 'body', first ? sp.betweenBlocks * hs : prev === 'headline' ? sp.headToBody * hs : cfg.body.lineHeight * bs);
      first = false;
      bodyChars += t.length; bodyLines++;
    });
  });
  if (!lines.length) return { lines, height: 0, asc: 0, desc: 0, hs, bs, bodyChars, bodyLines };
  const fm = fontMetrics(brand);
  const firstL = lines[0], lastL = lines.at(-1);
  const asc = fm[firstL.font].asc * firstL.size;
  const desc = fm[lastL.font].desc * lastL.size;
  return { lines, height: lastL.dy + asc + desc, asc, desc, hs, bs, bodyChars, bodyLines };
}

/**
 * Text in einen Bereich setzen (G-10 bis G-12).
 * box = { x, y, w, h, align: 'top' | 'bottom' | 'center' }. fixedF erzwingt einen Faktor.
 */
export function layoutText(brand, blocks, W, box, { fixedF = null } = {}) {
  const { min, max } = fRange(brand);
  const fits = f => build(brand, blocks, W, box.w, f).height <= box.h + 0.5;
  let f;
  if (fixedF) f = fixedF;
  else if (fits(max)) f = max;
  else if (!fits(min)) f = min;
  else {
    let lo = min, hi = max;
    for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    f = lo;
  }
  const r = build(brand, blocks, W, box.w, f);
  const ok = r.height <= box.h + 0.5;
  // Lage: bei Überlauf oben anfangen, damit der überstehende Teil unten sichtbar wird
  const align = ok ? box.align : 'top';
  const firstBase = align === 'bottom' ? box.y + box.h - r.desc - r.lines.at(-1)?.dy
    : align === 'center' ? box.y + (box.h - r.height) / 2 + r.asc
    : box.y + r.asc;
  const bottom = box.y + box.h;
  const fm = fontMetrics(brand);
  const lines = r.lines.map(l => ({ ...l, x: box.x, y: firstBase + l.dy, overflow: !ok && firstBase + l.dy + fm[l.font].desc * l.size > bottom + 0.5 }));

  // Wie viele Zeichen müssen raus? (G-11)
  let cut = 0;
  if (!ok && r.bodyLines) {
    const over = Math.ceil((r.height - box.h) / (brand.generator.text.body.lineHeight * r.bs));
    cut = Math.max(5, Math.ceil(over * (r.bodyChars / r.bodyLines) / 5) * 5);
  } else if (!ok) {
    cut = 5;
  }
  const status = !ok ? 'zu-viel' : f >= brand.generator.instagram.fillStatus.ok ? 'ok' : 'knapp';
  const natural = build(brand, blocks, W, box.w, 1).height;
  return { f, lines, box, overflow: !ok, cut, status, fill: box.h ? natural / box.h : 1, height: r.height };
}

/** Höhe, die der Text bei Standardgröße braucht (für „Abbinder automatisch an Text anpassen“). */
export function naturalHeight(brand, blocks, W, width) {
  return build(brand, blocks, W, width, 1).height;
}
