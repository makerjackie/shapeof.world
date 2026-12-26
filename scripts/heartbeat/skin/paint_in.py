"""python paint_in.py out/ size : colour, bumps and shine of the inside. Red-brown ridges under a thin white film, pearly atria, cream-coloured great vessels."""
import sys, pickle, numpy as np, time
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage as nd; from scipy.spatial import cKDTree
root, size = sys.argv[1], int(sys.argv[2]); out = root + '/in'; t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
S1 = pickle.load(open('../b0/stage1.pkl', 'rb')); apex, up, L = S1['apex'], S1['up'], S1['L']
P = np.load(f'{out}/P.npy'); Q = np.load(f'{out}/Q.npy').astype(np.float32); hit = np.unpackbits(np.load(f'{out}/hit.npy')).astype(bool).reshape(size, size); n = len(P)
H = .5; LO = np.array([-78., -72., -76.], np.float32); pool = ThreadPoolExecutor(8); CH = 400000
def chunks(fn, *arrs): return np.concatenate(list(pool.map(lambda i: fn(*[a[i:i + CH] for a in arrs]), range(0, n, CH))))
Z = np.load(f'{out}/fields.npz'); F = {}
for k in ('lv', 'rv', 'ra', 'la', 'pipe', 'art', 'aorta', 'pap', 'ridge', 'rods'): a = Z[k].astype(np.float32) / 100; F[k] = chunks(lambda p: nd.map_coordinates(a, ((p - LO) / H - .5).T, order=1, mode='nearest'), P)
exec(open('noise.py').read()); log('fields')
q = P - apex; h = (q @ up / L).astype(np.float32); sw = np.stack([noise(P, 22, 70 + i) for i in range(3)], 1); run = flat(np.asarray(up, np.float32)[None] + sw * .42)
s1, s2, web = lic(run, .5, 9, 1), lic(run, 1.4, 16, 2), lic(flat(run + np.cross(Q, run) * noise(P, 7, 60)[:, None] * .9), .42, 8, 5); n1, n2, n3, n6, n12, n24 = [noise(P, m, 21 + i) for i, m in enumerate((.5, 1.1, 2.6, 6, 13, 26))]; log('strands')
vent = np.minimum(F['lv'], F['rv']); inV = sm(np.minimum(np.minimum(F['ra'], F['la']), F['pipe']) - vent, -1.5, 2.5); wall = np.minimum(np.minimum(vent, F['ra']), np.minimum(F['la'], F['pipe']))
pg = Z['pap'].astype(np.float32) / 100; lab, nl = nd.label(pg < -.3); ax_ = [LO[i] + (np.arange(pg.shape[i]) + .5) * H for i in range(3)]; ii = np.nonzero(lab); hh = ((ax_[0][ii[0]] - apex[0]) * up[0] + (ax_[1][ii[1]] - apex[1]) * up[1] + (ax_[2][ii[2]] - apex[2]) * up[2]).astype(np.float32); ll = lab[ii]; tops = np.full(nl + 1, -99, np.float32); np.maximum.at(tops, ll, hh); size_ = np.bincount(ll, minlength=nl + 1); print('papillary', [(round(float(tops[k])), int(size_[k])) for k in range(1, nl + 1) if size_[k] > 300])
near_ = nd.distance_transform_edt(lab == 0, return_distances=False, return_indices=True)[:, ::1, ::1, ::1]; cell = np.clip(((P - LO) / H - .5).round().astype(int), 0, np.array(pg.shape) - 1); lk = lab[tuple(near_[a][cell[:, 0], cell[:, 1], cell[:, 2]] for a in range(3))]; below = tops[lk] - (P - apex) @ up; del near_   # millimetres below the top of its own papillary muscle
crest = sm(F['ridge'], .7, 2.6); rod = sm(F['rods'], 1.1, .3) * inV; pap = sm(F['pap'], .9, .2) * inV
C = col(lin(118, 40, 42)); C = mix(C, lin(82, 24, 30), .5 + .3 * n12 + .2 * n24); C = mix(C, lin(156, 70, 62), sm(s2 + .5 * s1, .2, 2.4) * .5)
C = mix(C, lin(44, 10, 14), (1 - crest) * sm(F['ridge'], .02, .5) * .6); film = crest * .30 + sm(n12 + .7 * n6, -.3, 1.7) * .22 + rod * .3; C = mix(C, lin(196, 142, 134), film.clip(0, .62))
C = mix(C, lin(224, 192, 176), sm(web + .3 * n6, 1.15, 2.3) * .55 * (.4 + .6 * crest)); C = mix(C, mix(col(lin(122, 40, 40)), lin(158, 76, 66), sm(s2 + .6 * s1, -.2, 2.) * .7), pap * .75); tip = pap * sm(below + 1.2 * n6 + .9 * s2, 5.5, .5); C = mix(C, lin(222, 186, 168), tip * .62)
smooth_ = sm(h, .60, .86) * sm(F['art'], 26, 6); C = mix(C, lin(204, 148, 134), smooth_ * (.62 + .1 * n6))      # the pale smooth way out
LA = mix(col(lin(204, 142, 130)), lin(226, 184, 168), sm(n12 + .5 * n6, -.4, 1.5) * .7); LA = mix(LA, lin(160, 78, 74), sm(n24 * .6 + n12 * .6 - .3 * n3, .2, 1.8) * .5)
RA = mix(col(lin(166, 92, 88)), lin(204, 144, 132), sm(n12 + .5 * n6, 0, 1.6) * .7); RA = mix(RA, lin(122, 40, 42), crest * .7)
C = mix(C, RA, (1 - inV) * sm(np.minimum(F['la'], F['pipe']) - F['ra'], -1.5, 2.)); C = mix(C, LA, (1 - inV) * sm(np.minimum(F['ra'], F['pipe']) - F['la'], -1.5, 2.))
G = mix(col(lin(226, 180, 140)), lin(238, 208, 172), sm(n12 + .4 * n6, 0, 1.6) * .7); G = mix(G, lin(196, 116, 92), sm(n12 * .7 + n24 * .7 + .3 * s1, .4, 2.0) * .5); V = mix(col(lin(172, 104, 104)), lin(204, 148, 140), sm(n12, 0, 1.6) * .7)
onP = (1 - inV) * sm(np.minimum(F['ra'], F['la']) - F['pipe'], -1.5, 2.); C = mix(C, V, onP); C = mix(C, G, np.maximum(onP * sm(F['art'], 2.5, .5), sm(F['art'], .8, -.4)))
C *= np.exp(.05 * n2 + .06 * n3 + .05 * n6)[:, None]; C = mix(C, lin(120, 18, 18), sm(n6 + .8 * n12, 1.1, 2.6) * .35); C = np.clip(C, .003, .9)   # a trace of blood
Ht = inV * (.05 * s2 + .02 * s1 + .10 * n3 + .14 * n6 + .06 * sm(web, 1.1, 2.2)) + (1 - inV) * (.06 * n3 + .10 * n6 + .02 * s1) + .018 * n2 + .006 * n1 + .05 * (1 - np.abs(noise(P, 1.9, 161))) * sm(n12, -.6, 1)
dry = sm(.7 * noise(P, 4.5, 170) + .5 * n12 + .35 * n2, -.6, 1.5); R = np.clip(.17 + .26 * dry + .03 * n3, .1, .6); soak = np.clip(.35 + .4 * (1 - inV) + .2 * film, 0, 1)
def spread(a):
    ch = 1 if a.ndim == 1 else a.shape[1]; o = np.zeros((size, size, ch), np.float32); o[hit] = a.reshape(n, ch); _, i = nd.distance_transform_edt(~hit, return_indices=True); return o[i[0], i[1]].squeeze()
np.save(f'{out}/height.npy', spread(Ht).astype(np.float32)); np.save(f'{out}/colour.npy', spread(C).astype(np.float16)); np.save(f'{out}/rough.npy', spread(np.stack([R, soak, inV, onP], 1)).astype(np.float16)); log('maps')
