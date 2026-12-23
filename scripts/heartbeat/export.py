"""python export.py heart.pkl raw/ : numbers for pack.mjs"""
import sys, pickle, json, os, numpy as np
d = pickle.load(open(sys.argv[1], 'rb')); o = sys.argv[2]; os.makedirs(o, exist_ok=True); r = lambda a, n=1: np.round(np.asarray(a, float), n).tolist(); parts = []
for k, p in d['parts'].items():
    n = len(p['v']); v, f = np.asarray(p['v'], float), np.asarray(p['f']); q = v[f]; fn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); print(k, 'volume', round(float((q[:, 0] * fn).sum() / 6000), 1), 'normals agree', round(float((np.einsum('ij,ij->i', fn, np.asarray(p['n'])[f[:, 0]]) > 0).mean()), 2))
    if (q[:, 0] * fn).sum() < 0: p['f'] = f[:, ::-1]; # outside faces out
    if np.einsum('ij,ij->i', fn, np.asarray(p['n'])[f[:, 0]]).sum() * (q[:, 0] * fn).sum() < 0: p['n'] = -np.asarray(p['n'])
    for a, dt in (('v', 'f4'), ('n', 'f4'), ('s', 'f4'), ('k', 'f4'), ('m', 'f4'), ('t', 'f4'), ('f', 'u4')): np.asarray(p[a], dt).tofile(f'{o}/{k}.{a}')
    parts.append(dict(name=k, n=n, f=len(p['f']), moves=bool(np.abs(p['m']).max() > 0)))
line = lambda l: dict(p=r(l['p']), s=r(l['s']), k=r(l['k']))
json.dump(dict(parts=parts, wires=[dict(kind=k, from_=round(float(a), 1), to=round(float(b), 1), **line(l)) for k, l, a, b in d['wires']],
    routes={k: dict(r=r(rr), marks=m, **line(l)) for k, (l, rr, m) in d['routes'].items()}, rings={k: dict(at=r(c), axis=r(a, 3), radius=round(float(R), 1)) for k, (c, a, R) in d['rings'].items()},
    apex=r(d['apex']), up=r(d['up'], 3), sinus=r(d['SA']), node=r(d['AV']), centres={k: r(v) for k, v in d['centres'].items()}, volumes=d['volumes']), open(f'{o}/meta.json', 'w'))
