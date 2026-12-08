"""Small copies of the covers for the places that show them as thumbnails (the genre song rows, the top artist and
album beside the record player). A phone decodes every picture at its full size however small it is drawn, and two
dozen full 1200-pixel covers for 36-pixel rows were enough to make Safari close the page. The full-size files in
public/art stay as they are; these sit beside them in public/art/thumb. Run after adding or replacing a cover:

    python3 tools/thumbs.py
"""
from pathlib import Path
from PIL import Image

ART = Path(__file__).resolve().parent.parent / 'public' / 'art'
OUT = ART / 'thumb'
SIZE = 160          # 52 CSS pixels at three device pixels each, with a little to spare

OUT.mkdir(exist_ok=True)
for src in sorted(ART.glob('*.webp')):
    with Image.open(src) as im:
        im = im.convert('RGB')
        im.thumbnail((SIZE, SIZE), Image.LANCZOS)
        im.save(OUT / src.name, 'WEBP', quality=86, method=6)
print(len(list(OUT.glob('*.webp'))), 'thumbnails in', OUT)
