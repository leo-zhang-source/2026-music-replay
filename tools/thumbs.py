"""Smaller copies of the covers and portraits, beside the full-size files in public/art (which stay as they are):

- public/art/thumb/  160 px, for the places that show a cover as a thumbnail (the genre song rows, the top artist and
  album beside the record player). A phone decodes every picture at full size however small it is drawn.
- public/art/640/    640 px on the long side, what the 3D scene loads on a phone (LEAN in src/record.js). Safari on a
  phone closes a page that holds as much picture memory as a desktop can; no cover is drawn larger than this there.

Run after adding or replacing a cover or portrait:

    python3 tools/thumbs.py
"""
from pathlib import Path
from PIL import Image

ART = Path(__file__).resolve().parent.parent / 'public' / 'art'
SIZES = {'thumb': (160, 86), '640': (640, 88)}      # folder: (long side, WebP quality)

for folder, (size, quality) in SIZES.items():
    out = ART / folder
    out.mkdir(exist_ok=True)
    for src in sorted(ART.glob('*.webp')):
        with Image.open(src) as im:
            im = im.convert('RGB')
            im.thumbnail((size, size), Image.LANCZOS)
            im.save(out / src.name, 'WEBP', quality=quality, method=6)
    print(len(list(out.glob('*.webp'))), 'copies in', out)
