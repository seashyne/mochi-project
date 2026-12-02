#!/usr/bin/env python3
"""Build and upload the full CC0 PBR material catalog from access/Texture to R2 CDN.

Generates 1K Color / Normal / Roughness + 128px Thumbnails into
mochi-cloud/.cdn-stage/catalog/v1/materials/ and optionally uploads to R2 bucket
`mochi-assets` (served live at https://assets-game.lenout.com/catalog/v1/materials/).

Usage:
    python3 scripts/publish_material_cdn.py            # Build staged catalog locally
    python3 scripts/publish_material_cdn.py --upload   # Build & sync to Cloudflare R2
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import subprocess
import sys
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    print("Pillow is required: pip install Pillow", file=sys.stderr)
    raise SystemExit(1)

ROOT = Path(__file__).resolve().parents[1]
TEXTURE_ROOT = ROOT / "access" / "Texture"
STAGE_ROOT = ROOT / "mochi-cloud" / ".cdn-stage"
CATALOG_PREFIX = "catalog/v1/materials"
CATALOG_DIR = STAGE_ROOT / CATALOG_PREFIX
STATE_FILE = STAGE_ROOT / ".uploaded-sha.json"
R2_BUCKET = "mochi-assets"

MAP_SIZE = 1024
THUMB_SIZE = 128
COLOR_Q = 82
DATA_Q = 85
THUMB_Q = 75

# Archives already shipped inside mochi/public/materials (avoid duplicate swatches)
LOCAL_BUNDLED_FILES = {
    "Bricks097_1K-JPG.zip", "Concrete034_1K-JPG.zip", "Planks019_1K-JPG.zip",
    "Metal020_1K-JPG.zip", "DiamondPlate008A_1K-JPG.zip", "Grass003_1K-JPG.zip",
    "PavingStones057_1K-JPG.zip", "Marble016_1K-JPG.zip", "Lava001_1K-JPG.zip",
    "Fabric070_1K-JPG.zip", "Wood049_1K-JPG.zip", "WoodFloor061_1K-JPG.zip",
    "Granite003B_1K-JPG.zip", "Rocks002_1K-JPG.zip", "Gravel035_1K-JPG.zip",
    "Snow015_1K-JPG.zip", "Ground013_1K-JPG.zip", "Moss002_1K-JPG.zip",
    "Asphalt006_4K-JPG.zip", "Tiles070_1K-JPG.zip", "PaintedPlaster017_1K-JPG.zip",
    "PaintedMetal009_1K-JPG.zip", "Carpet003_1K-JPG.zip", "Leather036D_1K-JPG.zip",
}

SKIP_DIRS = {"moon sun"}


def make_slug(archive: Path) -> str:
    stem = archive.name
    for suffix in (".blend.zip", "_1K-JPG.zip", "_4K-JPG.zip", "_1k.zip", "_2k.zip", "_4k.zip", ".zip"):
        if stem.endswith(suffix):
            stem = stem[: -len(suffix)]
            break
    # Insert underscore before camel-case numbers or transitions: Bricks104 -> bricks_104
    stem = re.sub(r"([a-z])([A-Z])", r"\1_\2", stem)
    stem = re.sub(r"([a-zA-Z])(\d)", r"\1_\2", stem)
    slug = re.sub(r"[^a-z0-9]+", "_", stem.lower()).strip("_")
    return slug[:60]


def make_label(slug: str) -> str:
    return " ".join(part.capitalize() for part in slug.split("_") if part)


def infer_category(slug: str, parent_dir: str) -> str:
    p = parent_dir.lower()
    if "metal" in p or any(k in slug for k in ("metal", "iron", "rust", "diamond_plate", "fence", "shutter")):
        return "metal"
    if "textiles" in p or any(k in slug for k in ("fabric", "leather", "carpet", "cotton", "denim", "wool", "velvet", "linen", "fleece", "teddy", "satin", "poplin", "jacquard", "gingham", "hessian", "terry", "tatami", "rope", "fur", "crepe", "stretch")):
        return "fabric"
    if "ceramic" in p or any(k in slug for k in ("brick", "tile", "roof", "plaster", "terracotta", "mosaic")):
        return "masonry"
    if any(k in slug for k in ("wood", "plank", "siding")):
        return "wood"
    if any(k in slug for k in ("concrete", "asphalt", "road", "pavement")):
        return "concrete"
    if "ground" in p or any(k in slug for k in ("grass", "moss", "snow", "sand", "dirt", "mud", "ground", "forest", "soil", "leaf", "lava", "farm", "moon")):
        return "nature"
    if any(k in slug for k in ("rock", "stone", "paving", "marble", "granite", "gravel", "onyx", "pebble")):
        return "stone"
    return "stone"


def save_resized(raw: bytes, dest: Path, size: int, quality: int, mode: str = "RGB", channel: int | None = None) -> int:
    with Image.open(io.BytesIO(raw)) as img:
        if channel is not None:
            rgb = img.convert("RGB")
            img_out = rgb.split()[channel]
        else:
            img_out = img.convert(mode)
        if img_out.width > size or img_out.height > size:
            img_out = img_out.resize((size, size), Image.LANCZOS)
        elif img_out.width != size or img_out.height != size:
            img_out = img_out.resize((size, size), Image.LANCZOS)
        img_out.save(dest, format="JPEG", quality=quality, optimize=True)
    return dest.stat().st_size


def find_entry(names: list[str], patterns: tuple[str, ...]) -> str | None:
    lower_map = [(n, n.lower()) for n in names if n.lower().endswith((".jpg", ".jpeg", ".png"))]
    for pat in patterns:
        for orig, low in lower_map:
            if pat in low:
                return orig
    return None


def process_archive(archive: Path, slug: str) -> dict | None:
    out_dir = CATALOG_DIR / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    try:
        with zipfile.ZipFile(archive) as zf:
            names = zf.namelist()
            color_entry = find_entry(names, ("_color.jpg", "_diff_", "_albedo_", "_basecolor"))
            if not color_entry:
                return None

            maps: dict[str, str] = {}
            total_bytes = 0

            color_raw = zf.read(color_entry)
            total_bytes += save_resized(color_raw, out_dir / "color.jpg", MAP_SIZE, COLOR_Q, "RGB")
            total_bytes += save_resized(color_raw, out_dir / "thumb.jpg", THUMB_SIZE, THUMB_Q, "RGB")
            maps["color"] = f"/{CATALOG_PREFIX}/{slug}/color.jpg"

            normal_entry = find_entry(names, ("_normalgl.jpg", "_normalgl.png", "_nor_gl_", "_normal.jpg"))
            if normal_entry:
                total_bytes += save_resized(zf.read(normal_entry), out_dir / "normal.jpg", MAP_SIZE, DATA_Q, "RGB")
                maps["normal"] = f"/{CATALOG_PREFIX}/{slug}/normal.jpg"

            rough_entry = find_entry(names, ("_roughness.jpg", "_roughness.png", "_rough_"))
            if rough_entry:
                total_bytes += save_resized(zf.read(rough_entry), out_dir / "roughness.jpg", MAP_SIZE, DATA_Q, "L")
                maps["roughness"] = f"/{CATALOG_PREFIX}/{slug}/roughness.jpg"
            else:
                arm_entry = find_entry(names, ("_arm_",))
                if arm_entry:
                    # Poly Haven ARM packing: R=AO, G=Roughness, B=Metalness
                    total_bytes += save_resized(zf.read(arm_entry), out_dir / "roughness.jpg", MAP_SIZE, DATA_Q, channel=1)
                    maps["roughness"] = f"/{CATALOG_PREFIX}/{slug}/roughness.jpg"

            return {
                "id": f"cdn:{slug}",
                "name": make_label(slug),
                "category": infer_category(slug, archive.parent.name),
                "thumb": f"/{CATALOG_PREFIX}/{slug}/thumb.jpg",
                "maps": maps,
                "bytes": total_bytes,
            }
    except Exception as exc:
        print(f"skip {archive.name}: {exc}", file=sys.stderr)
        return None


def collect_archives() -> list[tuple[Path, str]]:
    seen_slugs: set[str] = set()
    jobs: list[tuple[Path, str]] = []
    for archive in sorted(TEXTURE_ROOT.rglob("*.zip")):
        if any(part in SKIP_DIRS for part in archive.relative_to(TEXTURE_ROOT).parts):
            continue
        if "(1)" in archive.name or archive.name in LOCAL_BUNDLED_FILES:
            continue
        slug = make_slug(archive)
        if not slug or slug in seen_slugs:
            continue
        seen_slugs.add(slug)
        jobs.append((archive, slug))
    return jobs


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def upload_to_r2(files: list[tuple[Path, str, str, str]], dry_run: bool) -> int:
    prev_state: dict[str, str] = {}
    if STATE_FILE.exists():
        try:
            prev_state = json.loads(STATE_FILE.read_text(encoding="utf-8"))
        except Exception:
            prev_state = {}

    to_upload: list[tuple[Path, str, str, str, str]] = []
    for path, key, ctype, cc in files:
        digest = sha256_file(path)
        if prev_state.get(key) == digest:
            continue
        to_upload.append((path, key, ctype, cc, digest))

    print(f"R2 sync: {len(to_upload)}/{len(files)} files changed (bucket={R2_BUCKET})")
    if dry_run or not to_upload:
        return 0

    cloud_dir = ROOT / "mochi-cloud"
    def put_one(item: tuple[Path, str, str, str, str]) -> tuple[str, str, bool, str]:
        path, key, ctype, cc, digest = item
        cmd = [
            "npx", "wrangler", "r2", "object", "put", f"{R2_BUCKET}/{key}",
            "--file", str(path), "--content-type", ctype, "--cache-control", cc, "--remote",
        ]
        last_err = ""
        for attempt in range(3):
            res = subprocess.run(cmd, cwd=cloud_dir, capture_output=True, text=True)
            if res.returncode == 0:
                return key, digest, True, ""
            last_err = res.stderr.strip()
            time.sleep(1.5 * (attempt + 1))
        return key, digest, False, last_err

    failures = 0
    with ThreadPoolExecutor(max_workers=3) as pool:
        futs = [pool.submit(put_one, item) for item in to_upload]
        for idx, fut in enumerate(as_completed(futs), 1):
            key, digest, ok, err = fut.result()
            if ok:
                prev_state[key] = digest
                if idx % 20 == 0 or idx == len(to_upload):
                    STATE_FILE.write_text(json.dumps(prev_state, separators=(",", ":")) + "\n", encoding="utf-8")
                    print(f"  uploaded {idx}/{len(to_upload)} ({key})")
            else:
                failures += 1
                print(f"  FAILED {key}: {err}", file=sys.stderr)

    STATE_FILE.write_text(json.dumps(prev_state, separators=(",", ":")) + "\n", encoding="utf-8")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--upload", action="store_true", help="Upload staged catalog to Cloudflare R2")
    parser.add_argument("--dry-run", action="store_true", help="Show upload count without calling wrangler")
    args = parser.parse_args()

    if not TEXTURE_ROOT.exists():
        print(f"Missing texture source dir: {TEXTURE_ROOT}", file=sys.stderr)
        return 1

    CATALOG_DIR.mkdir(parents=True, exist_ok=True)
    jobs = collect_archives()
    items: list[dict] = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(process_archive, arc, slug): slug for arc, slug in jobs}
        for fut in as_completed(futs):
            entry = fut.result()
            if entry:
                items.append(entry)

    items.sort(key=lambda x: (x["category"], x["name"]))
    total_bytes = sum(x["bytes"] for x in items)
    manifest = {
        "version": 1,
        "count": len(items),
        "items": [
            {k: v for k, v in item.items() if k != "bytes"}
            for item in items
        ],
    }
    index_path = CATALOG_DIR / "index.json"
    index_path.write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Staged {len(items)} CDN 1K PBR materials ({total_bytes / (1024 * 1024):.2f} MB) -> {index_path}")

    if args.upload or args.dry_run:
        upload_list: list[tuple[Path, str, str, str]] = []
        for p in sorted(CATALOG_DIR.rglob("*.jpg")):
            rel = p.relative_to(STAGE_ROOT).as_posix()
            upload_list.append((p, rel, "image/jpeg", "public, max-age=31536000, immutable"))
        upload_list.append((
            index_path,
            f"{CATALOG_PREFIX}/index.json",
            "application/json",
            "public, max-age=300, stale-while-revalidate=3600",
        ))
        return upload_to_r2(upload_list, dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
