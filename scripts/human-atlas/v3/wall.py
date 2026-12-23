# Her belly wall is adapted from the male figure. Where her own bowel would stick through it, the wall is moved forward into the fat in front of it.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import *; import re
from scipy.ndimage import maximum_filter, gaussian_filter
WALL = re.compile(r'external oblique|linea alba|(inferior|superior|superficial) epigastric', re.I); GUT = re.compile(r'colon|jejunum|ileum|stomach|cecum|liver|bladder|duoden|segment', re.I); ST, X0, Y0, NX, NY = .004, -.13, .84, 66, 96
def dense(m): p, t = m['pos'], m['idx'].reshape(-1, 3); a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; return np.vstack([p, (a + b) / 2, (b + c) / 2, (c + a) / 2, (a + b + c) / 3])
def grid(P, f, fill): g = np.full((NX, NY), fill); i = np.floor((P[:, 0] - X0) / ST).astype(int); j = np.floor((P[:, 1] - Y0) / ST).astype(int); ok = (i >= 0) & (j >= 0) & (i < NX) & (j < NY); f.at(g, (i[ok], j[ok]), P[ok, 2]); return g
def push(her):
    gut = np.vstack([dense(m) for m in her if m['origin'] == 'own' and m['system'] in ('digestive', 'urinary') and GUT.search(m['name']) or m['name'].lower() == 'stomach']); wall = [m for m in her if m['origin'] == 'bent' and WALL.search(m['name'])]
    sheet = [m for m in wall if re.search('oblique|linea', m['name'], re.I)]; skin = grid(dense([m for m in her if m['name'] == 'Skin'][0]), np.maximum, -9.); g = grid(gut, np.maximum, -9.); x = X0 + (np.arange(NX) + .5) * ST; inner = (np.abs(x - .006) < .1)[:, None]
    for turn in range(4):
        W = np.vstack([dense(m) for m in sheet]); W = W[W[:, 2] > .005]; b, f = grid(W, np.minimum, 9.), grid(W, np.maximum, -9.); on = (b < 8) & (g > -8) & (f - b < .03) & inner; need = np.where(on, g + .004 - b, 0); print('belly wall: bowel in front of it by at most', round((need.max() - .004) * 1000, 1), 'mm in', int((need > .004).sum()), 'cells; least fat', round((skin - f)[on].min() * 1000, 1), 'mm')
        if need.max() < .004: break
        lift = gaussian_filter(maximum_filter(np.maximum(need, 0), 7 if turn == 0 else 5), 3. if turn == 0 else 2.)
        for m in wall:
            p = m['pos']; i = np.clip((p[:, 0] - X0) / ST - .5, 0, NX - 1.001); j = np.clip((p[:, 1] - Y0) / ST - .5, 0, NY - 1.001); a, c = i.astype(int), j.astype(int); u, v = i - a, j - c
            d = lift[a, c] * (1 - u) * (1 - v) + lift[a + 1, c] * u * (1 - v) + lift[a, c + 1] * (1 - u) * v + lift[a + 1, c + 1] * u * v; m['pos'] = p + np.c_[np.zeros((len(p), 2)), d * np.clip((p[:, 2] + .01) / .03, 0, 1)]
if __name__ == '__main__': push(load('body-her'))
