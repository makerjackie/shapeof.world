# Packs the crystals grown by chart.ts into one small sheet for the weather map: python chart.py <folder> <out.webp>
import sys, numpy as np; from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1:3]; S, Q = 76, 4; R = 200
rows = [l.split() for l in open(f'{src}/facts.txt')]; cols = 13
sheet = Image.new('RGBA', (cols * S, len(rows) // cols * S)); N = S * Q
rs = lambda r: np.where(r & 1, (r // 2 + 1) ** 2, (r // 2) * (r // 2 + 1))
for n, (name, tip, long, stout) in enumerate(rows):
    tip, long, stout = int(tip), float(long), float(stout)
    if long > 14:
        # A column, seen from the side and a little from above.
        im = Image.new('L', (N, N)); d = ImageDraw.Draw(im); L = N * .43 * min(1, .3 + long / 190); w = N * (.035 + stout / 200 * .55); c = N / 2; e = w * .34
        d.polygon([(c - w, c - L), (c - w / 2, c - L + e), (c + w / 2, c - L + e), (c + w, c - L), (c + w, c + L), (c + w / 2, c + L + e), (c - w / 2, c + L + e), (c - w, c + L)], fill=150)
        d.polygon([(c - w / 2, c - L + e), (c + w / 2, c - L + e), (c + w / 2, c + L + e), (c - w / 2, c + L + e)], fill=225); d.polygon([(c - w, c - L), (c - w / 2, c - L - e), (c + w / 2, c - L - e), (c + w, c - L), (c + w / 2, c - L + e), (c - w / 2, c - L + e)], fill=255)
        im = im.rotate(24, Image.BICUBIC); a = im
    else:
        f = np.fromfile(f'{src}/{name}.bin', np.float32); ice, born = np.split(f, 2); scale = R / (.42 + .58 * tip / R) * (tip / R) * 1.04
        y, x = np.mgrid[0:N, 0:N]; X = (x - N / 2 + .5) / (N / 2) * scale; Y = (y - N / 2 + .5) / (N / 2) * scale; t = np.pi / 6; X, Y = X * np.cos(t) - Y * np.sin(t), X * np.sin(t) + Y * np.cos(t)
        j = np.rint(Y / .8660254).astype(int); i = np.rint(X - Y / .8660254 / 2).astype(int); h = np.stack([abs(i), abs(j), abs(i + j)]); r, m = h.max(0), h.min(0); ok = r <= R; k = np.where(ok, rs(r) + m, 0)
        h = np.where(ok & (born[k] >= 0), ice[k], 0); on = h > 0; g = np.asarray(Image.fromarray(np.minimum(h, 3).astype(np.float32)).filter(ImageFilter.BoxBlur(1))) if False else np.minimum(h, 3); gy, gx = np.gradient(g)
        a = Image.fromarray((np.clip(np.where(on, .55 + .5 * (gx - gy) + .2 * (g - 1), 0), 0, 1) * 255).astype(np.uint8))
    a = a.resize((S, S), Image.LANCZOS); sheet.paste(Image.merge('RGBA', [Image.new('L', (S, S), 240), Image.new('L', (S, S), 247), Image.new('L', (S, S), 255), a]), (n % cols * S, n // cols * S))
sheet.save(out, quality=72, method=6, alpha_quality=70); print(sheet.size, __import__('os').path.getsize(out))
