"""Build the four self-hosted OFL writing styles from recorded upstream files.

Usage: python scripts/build-writing-fonts.py output/fonts/four-style-sources
Requires fonttools[woff] and brotli. Downloads are deliberately separate.
"""
import hashlib
import io
import json
import logging
from pathlib import Path
import shutil
import sys
from zipfile import ZipFile
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib import woff2

# FontTools defaults to Brotli 11, which can take many minutes for 40k glyphs.
# Quality 8 keeps the offline generation practical with no change to outlines.
original_compress = woff2.brotli.compress
woff2.brotli.compress = lambda data, **kwargs: original_compress(data, quality=8, **kwargs)
logging.getLogger("fontTools.subset").setLevel(logging.ERROR)

ROOT = Path(__file__).resolve().parents[1]
SOURCES = Path(sys.argv[1]).resolve()
DEST = ROOT / "public/assets/fonts/kaishu"
DEST.mkdir(parents=True, exist_ok=True)

# Keep a small starter face for the editor, samples and built-in blessings.
# Remaining supported characters are statically sliced into 256-codepoint pages,
# so choosing a complex brush face never fetches the entire ~7 MB webfont.
common = set(range(0x20, 0x100)) | set(range(0x2000, 0x2070)) | set(range(0x3000, 0x3100)) | set(range(0xFF00, 0xFFF0))
for relative in ("src/app/editor/page.tsx", "src/lib/catalog.ts", "src/components/WritingFontPicker.tsx"):
    common.update(ord(char) for char in (ROOT / relative).read_text(encoding="utf-8") if "\u4e00" <= char <= "\u9fff")
common.update(map(ord, "亲爱的朋友愿每一份心意都被温柔珍藏愿你岁岁平安眼里总有星光圣诞快乐新年快乐生日快乐幸福健康万事如意在这里写下你的祝福"))

manifest = {}

def unicode_ranges(chars):
    ranges = []
    for cp in sorted(chars):
        if ranges and cp == ranges[-1][1] + 1:
            ranges[-1][1] = cp
        else:
            ranges.append([cp, cp])
    return ranges

for key in ("art", "kai", "running", "xingkai"):
    source = SOURCES / key
    metadata = json.loads((source / "source.json").read_text(encoding="utf-8"))
    original = next(source.glob("*.ttf"), None)
    if original:
        raw = original.read_bytes()
    else:
        with ZipFile(next(source.glob("*.zip"))) as archive:
            name = next(n for n in archive.namelist() if "/ttf/" in n and n.endswith(".ttf"))
            raw = archive.read(name)
    original_font = TTFont(io.BytesIO(raw))
    cmap = original_font.getBestCmap()
    available = set(cmap)
    # A mapped but empty Han glyph prevents browser fallback and silently drops
    # a character. Remove such mappings from derived webfonts, never from text.
    blank_han = {cp for cp in available if 0x3400 <= cp <= 0x9FFF and original_font["glyf"][cmap[cp]].numberOfContours == 0}
    available -= blank_han
    metadata["empty_han_mappings_removed"] = [chr(cp) for cp in sorted(blank_han)]
    parts = {"extended": []}
    extended = available - common
    blocks = sorted({cp // 256 for cp in extended})
    groups = [("common", available & common, None)] + [
        (f"extended-{block}", {cp for cp in extended if cp // 256 == block}, block)
        for block in blocks
    ]
    for part, chars, block in groups:
        font = TTFont(io.BytesIO(raw))
        options = subset.Options()
        options.name_IDs = ["*"]  # Keep upstream attribution and license records.
        options.name_legacy = True
        options.name_languages = ["*"]
        sub = subset.Subsetter(options=options)
        sub.populate(unicodes=chars)
        sub.subset(font)
        # Subsets are modified font software. Use new internal family names
        # while retaining the upstream attribution and original license records.
        alias = {"art": "Art", "kai": "Kai", "running": "Running", "xingkai": "HandKai"}[key]
        family = f"Starlight Letter {alias} {part.title()}"
        for record in font["name"].names:
            values = {1: family, 2: "Regular", 3: family + "-v1", 4: family,
                      6: family.replace(" ", ""), 16: family, 17: "Regular"}
            if record.nameID in values:
                record.string = values[record.nameID].encode(record.getEncoding(), errors="replace")
        # Keep an explicit modification notice with upstream attribution.
        notice = "Web subset and WOFF2 conversion, 2026-12-04; original outlines unchanged; empty Han mappings omitted for fallback. " + metadata["repository"]
        font["name"].setName(notice, 10, 3, 1, 0x409)
        font.flavor = "woff2"
        buffer = io.BytesIO()
        font.save(buffer)
        data = buffer.getvalue()
        filename = f"{alias.lower()}-{part}-{hashlib.sha256(data).hexdigest()[:12]}.woff2"
        (DEST / filename).write_bytes(data)
        entry = {"family": family, "url": f"/assets/fonts/kaishu/{filename}", "bytes": len(data)}
        if block is None:
            parts["common"] = entry
        else:
            parts["extended"].append({**entry, "start": block * 256, "end": block * 256 + 255, "ranges": unicode_ranges(chars)})
    shutil.copyfile(source / "LICENSE.txt", DEST / f"LICENSE-{key}.txt")
    for notice_name in ("OFL_ZHS.txt", "AUTHORS.txt", "CONTRIBUTORS.txt"):
        if (source / notice_name).exists():
            shutil.copyfile(source / notice_name, DEST / f"{key}-{notice_name}")
    manifest[key] = {**parts, "source": metadata}
    print(key, {"common": parts["common"]["bytes"], "extended_shards": len(parts["extended"]),
                "largest_shard": max((p["bytes"] for p in parts["extended"]), default=0)}, flush=True)

(DEST / "sources.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
generated = {key: {part: value[part] for part in ("common", "extended")} for key, value in manifest.items()}
generated["commonCharacters"] = "".join(chr(cp) for cp in sorted(common))
(ROOT / "src/lib/writingFonts.generated.json").write_text(json.dumps(generated, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
keep = {Path(value["common"]["url"]).name for value in manifest.values()} | {
    Path(part["url"]).name for value in manifest.values() for part in value["extended"]
}
for file in DEST.glob("*.woff2"):
    assert file.resolve().parent == DEST.resolve()
    if file.name not in keep:
        file.unlink()
