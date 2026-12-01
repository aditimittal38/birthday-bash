"""Make small, fast-loading thumbnails for the gallery.

Run this again whenever you add new photos:  python make_thumbs.py
Needs Pillow:  pip install pillow
Thumbnails are written to photos/thumbs/<name>.jpg. The site falls back to
the original photo if a thumbnail is missing, so this step is optional.
"""
from pathlib import Path

from PIL import Image, ImageOps

SRC = Path(__file__).parent / "photos"
OUT = SRC / "thumbs"
MAX_SIDE = 700
EXTS = {".jpg", ".jpeg", ".png", ".webp"}

OUT.mkdir(exist_ok=True)
for f in sorted(SRC.iterdir()):
    if f.suffix.lower() not in EXTS:
        continue
    with Image.open(f) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((MAX_SIDE, MAX_SIDE))
        dest = OUT / (f.stem + ".jpg")
        im.save(dest, "JPEG", quality=80, optimize=True, progressive=True)
        print(f"{f.name:40} -> thumbs/{dest.name} ({dest.stat().st_size // 1024} KB)")
