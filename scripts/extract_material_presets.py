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
ROUGH_SIZE = 384
AUX_SIZE = 256
COLOR_QUALITY = 76
NORMAL_QUALITY = 78
ROUGH_QUALITY = 70
AUX_QUALITY = 70

# Physically plausible [min, max] roughness (0..255) per preset so matte surfaces
# like grass, snow, dirt, and concrete never sparkle like wet plastic while
# polished stone, glazed tile, and bare metal keep crisp specular contrast.
ROUGHNESS_RANGES: dict[str, tuple[int, int]] = {
    "grass_field": (212, 250),
    "moss_forest": (208, 248),
    "dirt_ground": (202, 248),
    "snow_fresh": (198, 244),
    "gravel_pebble": (182, 242),
    "brick_red": (180, 242),
    "stone_paving": (168, 238),
    "slate_rock": (162, 234),
    "granite_rock": (148, 224),
    "concrete_plain": (186, 236),
    "plaster_wall": (188, 236),
    "asphalt_road": (182, 240),
    "fabric_weave": (206, 246),
    "carpet_soft": (214, 248),
    "wood_planks": (156, 236),
    "wood_grain": (132, 214),
    "wood_floor": (96, 186),
    "leather_brown": (108, 192),
    "ceramic_tiles": (58, 198),
    "marble_white": (32, 92),
    "lava_flow": (138, 235),
    "metal_plate": (68, 218),
    "diamond_plate": (58, 198),
    "painted_metal": (72, 224),
}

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

MAP_SPECS: dict[str, tuple[str, int, int, bool]] = {
    "color": ("_Color.jpg", TARGET_SIZE, COLOR_QUALITY, False),
    "normal": ("_NormalGL.jpg", TARGET_SIZE, NORMAL_QUALITY, False),
    "roughness": ("_Roughness.jpg", ROUGH_SIZE, ROUGH_QUALITY, True),
    "height": ("_Displacement.jpg", AUX_SIZE, AUX_QUALITY, True),
    "ao": ("_AmbientOcclusion.jpg", AUX_SIZE, AUX_QUALITY, True),
    "metalness": ("_Metalness.jpg", AUX_SIZE, AUX_QUALITY, True),
}


def remap_grayscale_range(image: Image.Image, lo_target: int, hi_target: int) -> Image.Image:
    """Linearly remaps grayscale percentiles [2%, 98%] into [lo_target, hi_target]."""
    hist = image.histogram()
    total = sum(hist)
    if total == 0:
        return image
    p_lo, p_hi = 0, 255
    acc = 0
    for idx, count in enumerate(hist):
        acc += count
        if acc >= total * 0.02:
            p_lo = idx
            break
    acc = 0
    for idx, count in enumerate(hist):
        acc += count
        if acc >= total * 0.98:
            p_hi = idx
            break
    span = max(1, p_hi - p_lo)
    out_span = hi_target - lo_target
    lut = [
        max(0, min(255, int(round(lo_target + max(0.0, min(1.0, (v - p_lo) / span)) * out_span))))
        for v in range(256)
    ]
    return image.point(lut)


def derive_ao_from_height(height_img: Image.Image) -> Image.Image:
    """Synthesizes subtle crevice ambient occlusion when a pack omits _AmbientOcclusion."""
    # Deep valleys (low height) darken down to ~0.48; peaks stay bright (1.0).
    lut = [int(round(122 + (v / 255.0) ** 0.72 * 133)) for v in range(256)]
    return height_img.point(lut)


def resize_and_save(
    raw: bytes,
    target: Path,
    size: int,
    quality: int,
    grayscale: bool,
    remap: tuple[int, int] | None = None,
) -> tuple[int, Image.Image]:
    with Image.open(io.BytesIO(raw)) as image:
        converted = image.convert("L" if grayscale else "RGB")
        converted = converted.resize((size, size), Image.LANCZOS)
        if grayscale and remap is not None:
            converted = remap_grayscale_range(converted, remap[0], remap[1])
        converted.save(target, format="JPEG", quality=quality, optimize=True)
        out_img = converted.copy()
    return target.stat().st_size, out_img


def extract_one(preset_id: str, rel_archive: str, label: str, category: str) -> dict | None:
    archive = TEXTURE_ROOT / rel_archive
    if not archive.exists():
        print(f"skip {preset_id}: missing {rel_archive}")
        return None

    target_dir = OUTPUT_DIR / preset_id
    target_dir.mkdir(parents=True, exist_ok=True)

    maps: dict[str, str] = {}
    total_bytes = 0
    height_image: Image.Image | None = None

    with zipfile.ZipFile(archive) as zf:
        names = zf.namelist()
        for map_name, (suffix, size, quality, grayscale) in MAP_SPECS.items():
            entry = next((n for n in names if n.endswith(suffix)), None)
            if not entry:
                continue
            output_name = f"{map_name}.jpg"
            remap: tuple[int, int] | None = None
            if map_name == "roughness":
                remap = ROUGHNESS_RANGES.get(preset_id)
            elif map_name == "height":
                remap = (10, 248)
            size_bytes, saved_img = resize_and_save(
                zf.read(entry),
                target_dir / output_name,
                size,
                quality,
                grayscale=grayscale,
                remap=remap,
            )
            if map_name == "height":
                height_image = saved_img
            maps[map_name] = f"/materials/{preset_id}/{output_name}"
            total_bytes += size_bytes

    if "ao" not in maps and height_image is not None:
        ao_path = target_dir / "ao.jpg"
        derive_ao_from_height(height_image).save(ao_path, format="JPEG", quality=AUX_QUALITY, optimize=True)
        maps["ao"] = f"/materials/{preset_id}/ao.jpg"
        total_bytes += ao_path.stat().st_size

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
