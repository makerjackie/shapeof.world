import json, os, numpy as np
from scipy.spatial import cKDTree as KD
D = os.environ['HUMAN_ATLAS_DATA']
def load(name):
    b = open(f'{D}/cache/{name}.bin', 'rb').read(); n = int.from_bytes(b[:4], 'little'); at = 4 + n; out = []
    for h in json.loads(b[4:4 + n]):
        p = np.frombuffer(b, np.float32, h['v'], at).reshape(-1, 3).astype(float); at += h['v'] * 4; i = np.frombuffer(b, np.uint32, h['i'], at).reshape(-1, 3).astype(np.int64); at += h['i'] * 4; extra = {}
        if h.get('w'): extra['w'] = np.frombuffer(b, np.float32, h['w'], at).copy(); at += h['w'] * 4
        out.append({**{k: v for k, v in h.items() if k not in ('v', 'i', 'w')}, 'pos': p, 'idx': i, **extra})
    return out
def save(name, list):
    head, data = [], []
    for m in list:
        p = np.asarray(m['pos'], np.float32); i = np.asarray(m['idx'], np.uint32); w = m.get('w'); head.append({**{k: v for k, v in m.items() if k not in ('pos', 'idx', 'w')}, 'v': p.size, 'i': i.size, **({'w': len(w)} if w is not None else {})}); data += [p.tobytes(), i.tobytes()] + ([np.asarray(w, np.float32).tobytes()] if w is not None else [])
    j = json.dumps(head).encode(); j += b' ' * (-(len(j) + 4) % 4); open(f'{D}/cache/{name}.bin', 'wb').write(len(j).to_bytes(4, 'little') + j + b''.join(data))
def bones(sex):
    l = load('bones-' + sex)
    for m in l: p = m['pos'] / 1000; m['pos'] = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
    return {m['name']: m for m in l}
def rigid(a, b, w=None, scale=False):
    """R, s, t with b ~ s R a + t"""
    w = np.ones(len(a)) if w is None else w; w = w / w.sum(); ca, cb = w @ a, w @ b; H = (a - ca).T @ ((b - cb) * w[:, None]); U, S, V = np.linalg.svd(H); d = np.sign(np.linalg.det(V.T @ U.T)); E = np.diag([1, 1, d]); R = V.T @ E @ U.T
    s = (S * np.diag(E)).sum() / (w @ ((a - ca) ** 2).sum(1)) if scale else 1.; return R, s, cb - s * R @ ca
def normals(p, i):
    n = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]]); out = np.zeros_like(p)
    for k in range(3): np.add.at(out, i[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-20)
def sample(m, n, seed=0):
    r = np.random.default_rng(seed); p, i = m['pos'], m['idx']; a, b, c = p[i[:, 0]], p[i[:, 1]], p[i[:, 2]]; w = np.linalg.norm(np.cross(b - a, c - a), axis=1); t = r.choice(len(i), n, p=w / w.sum()); u, v = r.random(n), r.random(n); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]
    return a[t] + (b[t] - a[t]) * u[:, None] + (c[t] - a[t]) * v[:, None]
def turn(axis, angle): a = np.asarray(axis, float); a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(angle) * K + (1 - np.cos(angle)) * K @ K
def icp(a, b, R=np.eye(3), s=1., t=np.zeros(3), it=60, trim=.85, scale=False):
    """a -> b, both point sets; matches in both directions, the worst ones left out."""
    B = KD(b)
    for _ in range(it):
        q = s * a @ R.T + t; d, j = B.query(q); e, k = KD(q).query(b); ka, kb = d <= np.quantile(d, trim), e <= np.quantile(e, trim)
        R, s, t = rigid(np.vstack([a[ka], a[k[kb]]]), np.vstack([b[j[ka]], b[kb]]), scale=scale)
    q = s * a @ R.T + t; return R, s, t, float(np.median(B.query(q)[0])), float(np.median(KD(q).query(b)[0]))
