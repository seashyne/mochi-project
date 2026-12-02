#!/usr/bin/env python3
"""Extract compact web-ready Sun, Moon, and 8-phase Lunar cycle textures
from access/Texture/moon sun/ into mochi/public/skyboxes/celestial/.

Usage:
    python3 scripts/extract_celestial_assets.py
"""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    print("Pillow is required: pip install Pillow", file=sys.stderr)
    raise SystemExit(1)

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "access" / "Texture" / "moon sun"
OUT_DIR = ROOT / "mochi" / "public" / "skyboxes" / "celestial"

# 8 canonical lunar phases sampled evenly from the 30-frame 2K sequence:
# 0: New, 1: Waxing Crescent, 2: First Quarter, 3: Waxing Gibbous,
# 4: Full, 5: Waning Gibbous, 6: Last Quarter, 7: Waning Crescent
PHASE_FRAMES = [1, 6, 9, 12, 15, 19, 22, 25]
PHASE_TILE = 128


def brighten_rgba(img: Image.Image, gain: float) -> Image.Image:
    rgba = img.convert("RGBA")
    r, g, b, a = rgba.split()
    lut = [min(255, int(round(i * gain))) for i in range(256)]
    return Image.merge("RGBA", (r.point(lut), g.point(lut), b.point(lut), a))


def main() -> int:
    if not SOURCE_DIR.exists():
        print(f"Missing source dir: {SOURCE_DIR}", file=sys.stderr)
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    sun_src = SOURCE_DIR / "sun pink 128px.png"
    if not sun_src.exists():
        print(f"Missing {sun_src}", file=sys.stderr)
        return 1
    shutil.copyfile(sun_src, OUT_DIR / "sun.png")

    moon_src = SOURCE_DIR / "moon.png"
    if moon_src.exists():
        with Image.open(moon_src) as img:
            moon = brighten_rgba(img.resize((256, 256), Image.LANCZOS), 1.18)
            moon.save(OUT_DIR / "moon.png", format="PNG", optimize=True)

    frames_dir = SOURCE_DIR / "moon - 2k"
    if frames_dir.exists():
        strip = Image.new("RGBA", (PHASE_TILE * len(PHASE_FRAMES), PHASE_TILE), (0, 0, 0, 0))
        for idx, frame_num in enumerate(PHASE_FRAMES):
            frame_path = frames_dir / f"{frame_num:04d}.png"
            if not frame_path.exists():
                continue
            with Image.open(frame_path) as frame:
                tile = brighten_rgba(frame.resize((PHASE_TILE, PHASE_TILE), Image.LANCZOS), 1.85)
                strip.paste(tile, (idx * PHASE_TILE, 0))
        strip.save(OUT_DIR / "moon_phases.png", format="PNG", optimize=True)

    total = sum(p.stat().st_size for p in OUT_DIR.glob("*.png"))
    for p in sorted(OUT_DIR.glob("*.png")):
        print(f"wrote {p.name} ({p.stat().st_size // 1024} KB)")
    print(f"total celestial assets: {total // 1024} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
