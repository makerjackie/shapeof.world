#!/usr/bin/env python3
"""Contact sheet of still frames with their s labels (Pillow).

  python3 contact-sheet.py OUT.jpg COLS TILE_W file1.png [file2.png ...]

The label is taken from the file name (at_m4.600.png -> s = -4.6). Frames keep their order.
"""
import re
import sys
from PIL import Image, ImageDraw, ImageFont


def label(path: str) -> str:
    m = re.search(r'(m?)(\d+\.\d+)\.(png|jpg)$', path)
    if not m:
        return path.rsplit('/', 1)[-1]
    v = float(m.group(2)) * (-1 if m.group(1) else 1)
    return f's = {v:g}'


def main() -> None:
    out, cols, tw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    files = sys.argv[4:]
    first = Image.open(files[0])
    th = round(tw * first.height / first.width)
    rows = (len(files) + cols - 1) // cols
    pad = 4
    sheet = Image.new('RGB', (cols * (tw + pad) + pad, rows * (th + pad) + pad), (12, 12, 14))
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', max(14, tw // 22))
    except OSError:
        font = ImageFont.load_default()
    d = ImageDraw.Draw(sheet)
    for i, f in enumerate(files):
        im = Image.open(f).convert('RGB').resize((tw, th), Image.LANCZOS)
        x = pad + (i % cols) * (tw + pad)
        y = pad + (i // cols) * (th + pad)
        sheet.paste(im, (x, y))
        t = label(f)
        d.rectangle((x + 4, y + 4, x + 12 + d.textlength(t, font=font), y + 10 + font.size), fill=(0, 0, 0))
        d.text((x + 8, y + 6), t, fill=(255, 255, 255), font=font)
    sheet.save(out, quality=88)


if __name__ == '__main__':
    main()
