#!/usr/bin/env python3
"""Extract CC0 PBR material presets from access/Texture into the web client.

ambientCG / Poly Haven 1K/4K-JPG packs ship Color / NormalGL / Roughness maps.
We downscale them to 512px JPEGs so a rich 24-material starter library stays
comfortably under the 4 MB web budget, then write a manifest for Studio.

Usage:
    python3 scripts/extract_material_presets.py
"""

from __future__ import annotations

import io
import json
import sys
import zipfile
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - documented prerequisite
    print("Pillow is required: pip install Pillow", file=sys.stderr)
    raise SystemExit(1)

ROOT = Path(__file__).resolve().parents[1]
TEXTURE_ROOT = ROOT / "access" / "Texture"
OUTPUT_DIR = ROOT / "mochi" / "public" / "materials"

TARGET_SIZE = 512
COLOR_QUALITY = 78
DATA_QUALITY = 82

# id -> (relative archive path under access/Texture, display name, category)
PRESETS: dict[str, tuple[str, str, str]] = {
    "brick_red": ("01/Bricks097_1K-JPG.zip", "Red Brick", "masonry"),
    "concrete_plain": ("01/Concrete034_1K-JPG.zip", "Plain Concrete", "concrete"),
    "wood_planks": ("01/Planks019_1K-JPG.zip", "Wood Planks", "wood"),
    "metal_plate": ("01/Metal020_1K-JPG.zip", "Metal Plate", "metal"),
    "diamond_plate": ("01/DiamondPlate008A_1K-JPG.zip", "Diamond Plate", "metal"),
    "grass_field": ("01/Grass003_1K-JPG.zip", "Grass Field", "nature"),
    "stone_paving": ("01/PavingStones057_1K-JPG.zip", "Stone Paving", "stone"),
    "marble_white": ("01/Marble016_1K-JPG.zip", "White Marble", "stone"),
    "lava_flow": ("01/Lava001_1K-JPG.zip", "Lava Flow", "nature"),
    "fabric_weave": ("01/Fabric070_1K-JPG.zip", "Woven Fabric", "fabric"),
    "wood_grain": ("01/Wood049_1K-JPG.zip", "Natural Wood", "wood"),
    "wood_floor": ("01/WoodFloor061_1K-JPG.zip", "Wood Floor", "wood"),
    "granite_rock": ("01/Granite003B_1K-JPG.zip", "Granite", "stone"),
    "slate_rock": ("01/Rocks002_1K-JPG.zip", "Slate Rock", "stone"),
    "gravel_pebble": ("01/Gravel035_1K-JPG.zip", "Gravel", "stone"),
    "snow_fresh": ("01/Snow015_1K-JPG.zip", "Fresh Snow", "nature"),
    "dirt_ground": ("01/Ground013_1K-JPG.zip", "Dirt Ground", "nature"),
    "moss_forest": ("01/Moss002_1K-JPG.zip", "Forest Moss", "nature"),
    "asphalt_road": ("02/Asphalt006_4K-JPG.zip", "Asphalt Road", "concrete"),
    "ceramic_tiles": ("01/Tiles070_1K-JPG.zip", "Ceramic Tiles", "masonry"),
    "plaster_wall": ("01/PaintedPlaster017_1K-JPG.zip", "Plaster Wall", "masonry"),
    "painted_metal": ("01/PaintedMetal009_1K-JPG.zip", "Painted Metal", "metal"),
    "carpet_soft": ("01/Carpet003_1K-JPG.zip", "Soft Carpet", "fabric"),
    "leather_brown": ("01/Leather036D_1K-JPG.zip", "Brown Leather", "fabric"),
}

MAP_SUFFIXES = {
    "color": ("_Color.jpg", COLOR_QUALITY),
    "normal": ("_NormalGL.jpg", DATA_QUALITY),
    "roughness": ("_Roughness.jpg", DATA_QUALITY),
}


def resize_and_save(raw: bytes, target: Path, quality: int, grayscale: bool) -> int:
    with Image.open(io.BytesIO(raw)) as image:
        converted = image.convert("L" if grayscale else "RGB")
        converted = converted.resize((TARGET_SIZE, TARGET_SIZE), Image.LANCZOS)
        converted.save(target, format="JPEG", quality=quality, optimize=True)
    return target.stat().st_size


def extract_one(preset_id: str, rel_archive: str, label: str, category: str) -> dict | None:
    archive = TEXTURE_ROOT / rel_archive
    if not archive.exists():
        print(f"skip {preset_id}: missing {rel_archive}")
        return None

    target_dir = OUTPUT_DIR / preset_id
    target_dir.mkdir(parents=True, exist_ok=True)

    maps: dict[str, str] = {}
    total_bytes = 0

    with zipfile.ZipFile(archive) as zf:
        names = zf.namelist()
        for map_name, (suffix, quality) in MAP_SUFFIXES.items():
            entry = next((n for n in names if n.endswith(suffix)), None)
            if not entry:
                continue
            output_name = f"{map_name}.jpg"
            size = resize_and_save(
                zf.read(entry),
                target_dir / output_name,
                quality,
                grayscale=(map_name == "roughness"),
            )
            maps[map_name] = f"/materials/{preset_id}/{output_name}"
            total_bytes += size

    if "color" not in maps:
        print(f"skip {preset_id}: no color map inside {archive.name}")
        return None

    return {
        "id": preset_id,
        "name": label,
        "category": category,
        "source": f"access/Texture/{rel_archive}",
        "license": "CC0",
        "maps": maps,
        "bytes": total_bytes,
    }


def main() -> int:
    if not TEXTURE_ROOT.exists():
        print(f"source directory not found: {TEXTURE_ROOT}", file=sys.stderr)
        return 1

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    for preset_id, (rel_archive, label, category) in PRESETS.items():
        entry = extract_one(preset_id, rel_archive, label, category)
        if entry:
            manifest.append(entry)
            print(f"extracted {preset_id} <- {rel_archive} ({entry['bytes'] // 1024} KB)")

    manifest_path = OUTPUT_DIR / "manifest.json"
    lines = ["["] + [
        f"  {json.dumps(entry, separators=(', ', ': '))}{',' if i < len(manifest) - 1 else ''}"
        for i, entry in enumerate(manifest)
    ] + ["]"]
    manifest_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    total = sum(entry["bytes"] for entry in manifest)
    print(f"wrote {manifest_path} ({len(manifest)} presets, {total // 1024} KB / {total / (1024 * 1024):.2f} MB total)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
