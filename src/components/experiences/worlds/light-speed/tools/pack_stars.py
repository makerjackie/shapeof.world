"""Packs the star list. python3 pack_stars.py <folder with bsc5.dat.gz and sao.tdat.gz> <out.bin> [faintest]
Yale Bright Star Catalogue (5th edition) to where it ends, then the SAO catalogue. Six bytes a star, brightest first:
right ascension (2), declination (2), magnitude (-1.5 to 9), temperature (log scale, 2,000 to 50,000 K)."""
import gzip, math, sys
folder, out = sys.argv[1:3]; faint = float(sys.argv[3]) if len(sys.argv) > 3 else 8.0
stars = []
for l in gzip.open(folder + '/bsc5.dat.gz', 'rt', encoding='latin1'):
    if not l[75:77].strip() or not l[102:107].strip(): continue
    ra = (int(l[75:77]) + int(l[77:79]) / 60 + float(l[79:83]) / 3600) * 15; dec = (int(l[84:86]) + int(l[86:88]) / 60 + int(l[88:90]) / 3600) * (-1 if l[83] == '-' else 1)
    v = float(l[102:107]); bv = float(l[109:114]) if l[109:114].strip() else .4
    # Ballesteros (2012), EPL 97, 34008
    stars.append((v, ra, dec, 4600 * (1 / (.92 * bv + 1.7) + 1 / (.92 * bv + .62))))
print('Yale', len(stars), 'faintest', max(s[0] for s in stars))
grid = {}
def cells(ra, dec, spread=0):
    x, y = ra * math.cos(math.radians(dec)) * 10, dec * 10
    return [(round(x) + i, round(y) + j) for i in range(-spread, spread + 1) for j in range(-spread, spread + 1)]
for s in stars: grid.setdefault(cells(s[1], s[2])[0], []).append(s)
def near(ra, dec): return any(math.hypot((ra - s[1]) * math.cos(math.radians(dec)), dec - s[2]) < .02 for c in cells(ra, dec, 1) for s in grid.get(c, ()))
# Temperatures of giants, which is what most of these fainter red and yellow stars are (Pecaut & Mamajek 2013; van Belle et al. 1999).
SCALE = [(5, 38000), (10, 30000), (15, 15500), (19, 10700), (20, 9800), (25, 8100), (30, 7200), (35, 6550), (40, 5950), (45, 5100), (50, 4800), (52, 4450), (55, 3950), (60, 3820), (62, 3700), (65, 3420), (69, 3200)]
def heat(t):
    k = 'OBAFGKM'.find(t[:1]); 
    if k < 0: return None
    x = k * 10 + (int(t[1]) if len(t) > 1 and t[1].isdigit() else 5)
    for (a, p), (b, q) in zip(SCALE, SCALE[1:]):
        if x <= b: return p + (q - p) * max(0, x - a) / (b - a)
    return SCALE[-1][1]
more, on = 0, False
for l in gzip.open(folder + '/sao.tdat.gz', 'rt', encoding='latin1'):
    if l.startswith('<DATA>'): on = True; continue
    if not on or '|' not in l: continue
    f = l.split('|')
    if not f[13].strip(): continue
    v = float(f[13]); t = heat(f[14].strip())
    if v < 6.4 or v > faint or t is None: continue
    ra, dec = float(f[1]), float(f[5])
    if near(ra, dec): continue
    stars.append((v, ra, dec, t)); more += 1
print('SAO', more)
stars.sort(); data = bytearray()
for v, ra, dec, t in stars:
    a = min(65535, round(ra / 360 * 65535)); d = min(65535, max(0, round((dec / 180 + .5) * 65535))); m = min(255, max(0, round((v + 1.5) / 10.5 * 255))); k = min(255, max(0, round(math.log(t / 2000) / math.log(25) * 255)))
    data += bytes((a >> 8, a & 255, d >> 8, d & 255, m, k))
open(out, 'wb').write(data); print(len(stars), 'stars', len(data), 'bytes;', *(f'to {q}: {sum(s[0] <= q for s in stars)}' for q in (4, 5, 6, 6.5, 7, 7.5, 8)))
