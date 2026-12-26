"""python pack_inner.py out/ raw/ heart.pkl : the inside of the heart and the valves with their poses, for pack2.mjs"""
import sys, os, json, pickle, numpy as np, trimesh
import pose as M
out, raw, pkl = sys.argv[1:4]; os.makedirs(raw, exist_ok=True); U = np.load(f'{out}/in/uv.npz'); V, T, uv = U['V'].astype(np.float64), U['T'], U['uv']; s, k = M.squeeze(V), M.kick(V)
def normals(P, T, m): fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); a = np.zeros((m.max() + 1, 3)); [np.add.at(a, m[T[:, i]], fn) for i in range(3)]; a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-12; return a[m]
ao = np.load(f'{out}/in/ao.npy')[..., 0].astype(np.float32); z = ao.shape[0]; c = np.clip((uv * z).astype(int), 0, z - 1)
def put(name, **a): [np.asarray(v, 'u4' if q == 'f' else 'f4').tofile(f'{raw}/{name}.{q}') for q, v in a.items()]; return dict(name=name, n=len(a['v']), f=len(a['f']), uv='u' in a, moves='m' in a)
from scipy import ndimage as nd; from scipy.spatial import cKDTree
Z = np.load(f'{out}/in/fields.npz'); fd = lambda k, p: nd.map_coordinates(Z[k].astype(np.float32) / 100, ((p - np.array([-78., -72., -76.])) / .5 - .5).T, order=1, mode='nearest')
ao_ = fd('aorta', V); left = np.minimum.reduce([fd('lv', V), fd('la', V), ao_]); right = np.minimum.reduce([fd('rv', V), fd('ra', V), np.where(ao_ > 1.5, fd('art', V), 99)]); sure = np.minimum(left, right) < 1.5; fresh = (right > left).astype(float); fresh[~sure] = fresh[sure][cKDTree(V[sure]).query(V[~sure])[1]]; print('left side', fresh.mean())   # which walls hold blood with oxygen
parts = [put('inner', v=V, n=normals(V, T, U['src']), q=normals(V + s, T, U['src']), s=s, k=k, u=uv, a=ao[c[:, 1], c[:, 0]], w=fresh, f=T)]
P = pickle.load(open(pkl, 'rb'))['parts']
for name in ('mitral', 'tricuspid', 'aortic', 'pulmonary'):
    p = P[name]; v, f, m = np.asarray(p['v'], float), np.asarray(p['f']), np.asarray(p['m'], float); me = trimesh.Trimesh(v, f, process=False); v, f, m = map(np.asarray, (v, f, m)); i = np.arange(len(v)); parts.append(put(name, v=v, n=normals(v, f, i), q=normals(v + m, f, i), s=M.squeeze(v), k=M.kick(v), m=m, a=np.ones(len(v)), w=np.full(len(v), float(name in ('mitral', 'aortic'))), f=f)); print(name, len(v), len(f))
json.dump(parts, open(f'{raw}/skins.json', 'w'))
