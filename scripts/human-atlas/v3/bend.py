# A smooth bending of space fixed by pairs of matching points (biharmonic spline), and ways to find such pairs.
from geo import *
def spread(p, n, seed=1):
    r = np.random.default_rng(seed); q = p[r.permutation(len(p))[:4000]]; at = [0]; d = np.linalg.norm(q - q[0], axis=1)
    while len(at) < min(n, len(q)): i = int(d.argmax()); at.append(i); d = np.minimum(d, np.linalg.norm(q - q[i], axis=1))
    return q[at]
def ribline(p, side, n=12):
    """centres along a rib from the spine to its front end"""
    q = p - p.mean(0); start = p[np.argsort(p[:, 0] * side)[:max(5, len(p) // 200)]]; back = start[start[:, 2].argmin()]; tree = KD(p); left = np.ones(len(p), bool); path = []
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra
    s = p[::max(1, len(p) // 900)]; d, j = KD(s).query(s, 12); G = coo_matrix((d.ravel(), (np.repeat(np.arange(len(s)), 12), j.ravel())), (len(s),) * 2); G = G.maximum(G.T); a = int(np.linalg.norm(s - back, axis=1).argmin()); g = dijkstra(G, indices=a); a = int(np.where(np.isfinite(g), g, -1).argmax()); g = dijkstra(G, indices=a)
    if s[a][2] < s[int(np.where(np.isfinite(g), g, -1).argmax())][2]: pass
    else: g = np.where(np.isfinite(g), g[np.isfinite(g)].max() - g, np.inf)
    ok = np.isfinite(g); L = g[ok].max(); return np.array([s[ok][np.abs(g[ok] - L * t) < L * .06].mean(0) for t in np.linspace(.02, .98, n)])
def axis(front, spine):
    f = lambda y: np.array([0, 0, 0.]); ys = np.linspace(spine[:, 1].min(), spine[:, 1].max(), 30); zs = np.array([spine[np.abs(spine[:, 1] - y) < .02][:, 2].max() for y in ys]); xs = np.array([spine[np.abs(spine[:, 1] - y) < .02][:, 0].mean() for y in ys]); return lambda q: np.c_[np.interp(q[:, 1], ys, xs), q[:, 1], np.interp(q[:, 1], ys, zs) + .035]
class Bend:
    def __init__(s, C, keys, lam=2e-4):
        a = np.vstack([C[k][0] for k in keys]); b = np.vstack([C[k][1] for k in keys]); s.c = a; n = len(a); K = -np.linalg.norm(a[:, None] - a[None], axis=2) + np.eye(n) * -lam; Q = np.c_[np.ones(n), a]; M = np.block([[K, Q], [Q.T, np.zeros((4, 4))]]); s.w = np.linalg.solve(M, np.vstack([b - a, np.zeros((4, 3))])); e = s(a) - b; print('bend', n, 'points, left over', round(np.sqrt((e ** 2).sum(1).mean()) * 1000, 2), 'mm rms,', round(np.linalg.norm(e, axis=1).max() * 1000, 1), 'at most')
    def __call__(s, x):
        out = np.empty_like(x)
        for i in range(0, len(x), 4000): q = x[i:i + 4000]; out[i:i + 4000] = q + np.c_[-np.linalg.norm(q[:, None] - s.c[None], axis=2), np.ones(len(q)), q] @ s.w
        return out
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def tube(p, n=9, lo=None, hi=None): y = p[:, 1]; lo, hi = lo or np.quantile(y, .02), hi or np.quantile(y, .98); return np.array([p[np.abs(y - q) < (hi - lo) / n * .5].mean(0) for q in np.linspace(lo, hi, n)])
def organ(C, key, m, f, n=16):
    a, b = spread(m, 2500), spread(f, 2500); s0 = np.sqrt(np.trace(np.cov(b.T)) / np.trace(np.cov(a.T))); R, s, t, e, g = icp(a, b, np.eye(3), s0, b.mean(0) - s0 * a.mean(0), it=40, scale=True); q = spread(m, n); y = s * q @ R.T + t; d, j = KD(b).query(y); C[key] = (q, y + (b[j] - y) * .7); print('organ', key, 'scale', round(s, 2), 'rest', round(e * 1000, 1), 'mm')
