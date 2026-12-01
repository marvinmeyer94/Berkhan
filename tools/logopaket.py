#!/usr/bin/env python3
"""Logopaket aufbereiten.

Liest assets/logopaket/ und erzeugt daraus:
  - data/manifest.json        Dateiliste für den Downloader
  - assets/logopaket.zip      komplettes Logopaket als ein ZIP
  - assets/master/*.svg       bereinigte Master-SVGs (Farbe = currentColor)

Aufruf (im Projektordner):  python3 tools/logopaket.py
Nur Standardbibliothek, keine Installation nötig.
"""

import json
import math
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAKET = ROOT / "assets" / "logopaket"
BRAND = ROOT / "data" / "brand.json"
MANIFEST = ROOT / "data" / "manifest.json"
ZIP = ROOT / "assets" / "logopaket.zip"
MASTER = ROOT / "assets" / "master"
ZIP_ROOT = "Berkhan_Logopaket"
SVG_NS = "http://www.w3.org/2000/svg"

warnings = []


def warn(msg):
    warnings.append(msg)


def nfc(s):
    return unicodedata.normalize("NFC", s)


# ---------------------------------------------------------------- Manifest

def color_from_name(name, colors):
    tokens = {t.casefold() for t in re.split(r"[_\-. ]+", nfc(Path(name).stem))}
    hits = [c["id"] for c in colors if any(nfc(t).casefold() in tokens for t in c["fileTokens"])]
    return hits[0] if len(hits) == 1 else None


def element_from_name(name, logos):
    tokens = {t.casefold() for t in re.split(r"[_\-. ]+", nfc(Path(name).stem))}
    hits = [l["id"] for l in logos if any(t.casefold() in tokens for t in l.get("fileTokens", []))]
    return hits[0] if len(hits) == 1 else None


def build_manifest(brand):
    folders = {l["folder"]: l["id"] for l in brand["logos"]}
    files, unklar = [], []
    for p in sorted(PAKET.rglob("*")):
        if not p.is_file() or p.name.startswith("."):
            continue
        rel = p.relative_to(PAKET)
        parts = rel.parts
        if len(parts) != 4:
            unklar.append({"path": str(rel), "grund": "unerwartete Ordnertiefe"})
            continue
        system, folder, variant, name = parts
        element = folders.get(folder)
        color = color_from_name(name, brand["colors"])
        entry = {
            "element": element,
            "system": system,
            "format": p.suffix.lstrip(".").lower(),
            "variant": variant,
            "color": color,
            "path": "assets/logopaket/" + nfc(rel.as_posix()),
            "name": nfc(name),
            "size": p.stat().st_size,
        }
        named = element_from_name(name, brand["logos"])
        if element is None or color is None or (named and named != element):
            grund = ("Element unbekannt" if element is None else
                     "Farbe nicht eindeutig" if color is None else
                     f"falscher Ordner: Dateiname sagt '{named}', Ordner '{folder}'")
            unklar.append({"path": str(rel), "grund": grund})
            entry["unklar"] = grund
        files.append(entry)
    return {"generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "zip": {"path": "assets/logopaket.zip"},
            "files": files, "unklar": unklar}


def build_zip():
    tmp = ZIP.with_suffix(".zip.tmp")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(PAKET.rglob("*")):
            if p.is_file() and not p.name.startswith("."):
                arc = f"{ZIP_ROOT}/{nfc(p.relative_to(PAKET).as_posix())}"
                z.write(p, arc)
    tmp.replace(ZIP)
    return ZIP.stat().st_size


# ---------------------------------------------------------------- SVG-Geometrie

NUM = r"-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?"


def path_bbox(d):
    """Exakte Bounding Box eines Pfads (M L H V C S Z, absolut und relativ)."""
    toks = re.findall(r"[a-zA-Z]|" + NUM, d)
    i, cmd = 0, None
    x = y = sx = sy = 0.0
    last_c = None
    xs, ys = [], []
    subpaths = 0

    def num():
        nonlocal i
        v = float(toks[i]); i += 1
        return v

    def cubic(p0, p1, p2, p3):
        xs.append(p3[0]); ys.append(p3[1])
        for k in (0, 1):
            a = -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]
            b = 2 * (p0[k] - 2 * p1[k] + p2[k])
            c = p1[k] - p0[k]
            roots = []
            if abs(a) < 1e-12:
                if abs(b) > 1e-12:
                    roots = [-c / b]
            else:
                disc = b * b - 4 * a * c
                if disc >= 0:
                    s = math.sqrt(disc)
                    roots = [(-b + s) / (2 * a), (-b - s) / (2 * a)]
            for t in roots:
                if 0 < t < 1:
                    u = 1 - t
                    v = u**3 * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t**3 * p3[k]
                    (xs if k == 0 else ys).append(v)

    while i < len(toks):
        if re.fullmatch(r"[a-zA-Z]", toks[i]):
            cmd = toks[i]; i += 1
        rel = cmd.islower()
        C = cmd.upper()
        ox, oy = (x, y) if rel else (0.0, 0.0)
        if C == "M":
            x, y = ox + num(), oy + num(); sx, sy = x, y
            xs.append(x); ys.append(y); subpaths += 1
            cmd = "l" if rel else "L"; last_c = None
        elif C == "L":
            x, y = ox + num(), oy + num(); xs.append(x); ys.append(y); last_c = None
        elif C == "H":
            x = (x if rel else 0.0) + num(); xs.append(x); last_c = None
        elif C == "V":
            y = (y if rel else 0.0) + num(); ys.append(y); last_c = None
        elif C == "C":
            p1 = (ox + num(), oy + num()); p2 = (ox + num(), oy + num()); p3 = (ox + num(), oy + num())
            cubic((x, y), p1, p2, p3); last_c = p2; x, y = p3
        elif C == "S":
            p1 = (2 * x - last_c[0], 2 * y - last_c[1]) if last_c else (x, y)
            p2 = (ox + num(), oy + num()); p3 = (ox + num(), oy + num())
            cubic((x, y), p1, p2, p3); last_c = p2; x, y = p3
        elif C == "Z":
            x, y = sx, sy; last_c = None
        else:
            raise ValueError(f"Pfadbefehl '{cmd}' wird nicht unterstützt")
    return [min(xs), min(ys), max(xs), max(ys)], subpaths


def union(boxes):
    return [min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes)]


def r2(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def read_svg(path):
    tree = ET.parse(path)
    root = tree.getroot()
    for el in root.iter():
        if "transform" in el.attrib:
            raise ValueError(f"{path.name}: enthält transform – bitte in Illustrator umwandeln")
        tag = el.tag.split("}")[-1]
        if tag in ("rect", "circle", "ellipse", "polygon", "polyline", "line", "image", "use", "text", "mask", "clipPath"):
            warn(f"{path.name}: enthält <{tag}> – wird im Master ignoriert")
    groups, loose = [], []
    for child in root:
        tag = child.tag.split("}")[-1]
        if tag == "g":
            ds = [p.attrib["d"] for p in child.iter(f"{{{SVG_NS}}}path")]
            if ds:  # leere Gruppen fallen weg
                groups.append(ds)
        elif tag == "path":
            loose.append(child.attrib["d"])
    if loose:  # Pfade ohne Gruppe zählen als eine Gruppe
        groups.insert(0, loose)
    return root.attrib.get("viewBox"), groups


def geometry(groups):
    return [[path_bbox(d) for d in g] for g in groups]


def name_bildmarke(ds):
    """5 Pfade: größter = B-Körper, übrige 4 von oben nach unten = Körner."""
    if len(ds) != 5:
        raise ValueError(f"Bildmarke hat {len(ds)} statt 5 Pfade")
    boxes = [path_bbox(d)[0] for d in ds]
    areas = [(b[2] - b[0]) * (b[3] - b[1]) for b in boxes]
    body = max(range(5), key=lambda k: areas[k])
    grains = sorted((k for k in range(5) if k != body), key=lambda k: boxes[k][1])
    named = [(f"korn-{n + 1}", ds[k]) for n, k in enumerate(grains)] + [("b-koerper", ds[body])]
    return named, boxes[body], [boxes[k] for k in grains]


def svg_out(view, body):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="'
            + " ".join(r2(v) for v in view) + '" fill="currentColor">\n' + body + "</svg>\n")


def build_masters(brand, manifest):
    MASTER.mkdir(parents=True, exist_ok=True)
    pref = brand["masterSource"]["preference"]
    info = {}
    for logo in brand["logos"]:
        svgs = [f for f in manifest["files"]
                if f["element"] == logo["id"] and f["system"] == "RGB" and f["format"] == "svg"]
        src = next((f for c in pref for f in svgs if f["color"] == c), None)
        if not src:
            raise ValueError(f"Keine Quell-SVG für {logo['id']} (gesucht: {pref})")
        src_path = ROOT / src["path"]
        vb, groups = read_svg(src_path)
        geo = geometry(groups)

        # Stichprobe: alle Farbvarianten geometrisch gleich?
        for other in svgs:
            if other is src:
                continue
            ovb, og = read_svg(ROOT / other["path"])
            if [len(g) for g in og] != [len(g) for g in groups] or ovb != vb:
                warn(f"{other['name']}: viewBox oder Pfadanzahl weicht von {src['name']} ab")
                continue
            dev = max(abs(a - b)
                      for g1, g2 in zip(geometry(og), geo)
                      for (b1, _), (b2, _) in zip(g1, g2)
                      for a, b in zip(b1, b2))
            if dev > 0.05:
                warn(f"{other['name']}: Geometrie weicht um {dev:.2f} Einheiten ab")

        allb = union([b for g in geo for b, _ in g])
        view = [math.floor(allb[0] * 100) / 100, math.floor(allb[1] * 100) / 100]
        view += [math.ceil(allb[2] * 100) / 100 - view[0], math.ceil(allb[3] * 100) / 100 - view[1]]

        if logo["type"] == "bildmarke":
            if len(groups) != 1:
                raise ValueError("Bildmarke: erwartet 5 Pfade ohne Gruppen")
            named, body_box, grain_boxes = name_bildmarke(groups[0])
            mark_box = union([path_bbox(d)[0] for d in groups[0]])
            parts = "".join(f'  <path id="{i}" d="{d}"/>\n' for i, d in named)
        else:
            if len(groups) != 3:
                raise ValueError(f"{logo['id']}: erwartet 3 Gruppen, gefunden {len(groups)}")
            mark_idx = min(range(3), key=lambda k: union([b for b, _ in geo[k]])[0])
            rest = [k for k in range(3) if k != mark_idx]
            word = [k for k in rest if len(groups[k]) == len("BERKHAN")]
            if len(word) != 1:
                raise ValueError(f"{logo['id']}: Wortmarke BERKHAN nicht eindeutig erkennbar")
            word_idx = word[0]
            extra_idx = next(k for k in rest if k != word_idx)
            named, body_box, grain_boxes = name_bildmarke(groups[mark_idx])
            mark_box = union([b for b, _ in geo[mark_idx]])
            parts = '  <g id="bildmarke">\n' + "".join(f'    <path id="{i}" d="{d}"/>\n' for i, d in named) + "  </g>\n"
            for gid, k in (("wortmarke", word_idx), ("zusatz", extra_idx)):
                parts += f'  <g id="{gid}">\n' + "".join(f'    <path d="{d}"/>\n' for d in groups[k]) + "  </g>\n"

        out = MASTER / Path(logo["master"]).name
        out.write_text(svg_out(view, parts), encoding="utf-8")
        mark_h = mark_box[3] - mark_box[1]
        # Referenz: Korn 4, das einzige vollständige Korn (die oberen sind vom nächsten angeschnitten)
        grain_w = grain_boxes[-1][2] - grain_boxes[-1][0]
        info[logo["id"]] = {
            "file": logo["master"],
            "source": src["path"],
            "viewBox": [round(v, 2) for v in view],
            "bildmarke": [round(v, 2) for v in mark_box],
            "bildmarkeHoehe": round(mark_h, 2),
            "kornBreite": round(grain_w, 2),
            "schutzzoneGemessen": round(grain_w / mark_h, 4),
        }
    return info


def build_favicon(brand):
    """Favicon = Bildmarke in Tanne (Farbe aus brand.json), quadratisch zentriert."""
    tanne = next(c["hex"] for c in brand["colors"] if c["id"] == "tanne")
    svg = (MASTER / "bildmarke.svg").read_text(encoding="utf-8")
    view = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]
    body = re.sub(r"^<svg[^>]*>|</svg>\s*$", "", svg.strip()).strip()
    side = max(view[2], view[3]) * 1.08
    x = view[0] - (side - view[2]) / 2
    y = view[1] - (side - view[3]) / 2
    out = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{r2(x)} {r2(y)} {r2(side)} {r2(side)}" fill="{tanne}">'
           + re.sub(r' id="[^"]+"', "", body) + "</svg>\n")
    (ROOT / "assets" / "favicon.svg").write_text(out, encoding="utf-8")


def main():
    brand = json.loads(BRAND.read_text(encoding="utf-8"))
    if not PAKET.is_dir():
        sys.exit(f"Ordner fehlt: {PAKET}")
    manifest = build_manifest(brand)
    zsize = build_zip()
    manifest["zip"]["size"] = zsize
    manifest["masters"] = build_masters(brand, manifest)
    build_favicon(brand)
    manifest["warnings"] = warnings
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"Manifest: {len(manifest['files'])} Dateien → {MANIFEST.relative_to(ROOT)}")
    print(f"ZIP:      {zsize / 1e6:.1f} MB → {ZIP.relative_to(ROOT)}")
    for k, v in manifest["masters"].items():
        print(f"Master:   {v['file']}  (Schutzzone gemessen {v['schutzzoneGemessen']})")
    if manifest["unklar"]:
        print("\nUNKLAR – bitte prüfen:")
        for u in manifest["unklar"]:
            print(f"  {u['path']}: {u['grund']}")
    if warnings:
        print("\nHinweise:")
        for w in warnings:
            print("  " + w)
    soll = brand["clearspace"]["ratio"]
    ist = manifest["masters"]["bildmarke"]["schutzzoneGemessen"]
    if abs(soll - ist) > 0.002:
        print(f"\nSchutzzone: brand.json {soll}, gemessen {ist}")


if __name__ == "__main__":
    main()
