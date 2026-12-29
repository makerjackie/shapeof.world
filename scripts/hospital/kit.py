# Small modelling kit: x right, y up, z towards the reader, metres. The cut runs along z = 0 and the rooms go back to z = -6.4.
import math, numpy as np

def lin(h):
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

class Props:
    """Furniture. Light is baked on its corners."""
    def __init__(s): s.P, s.N, s.C, s.E, s.T, s.n, s.M = [], [], [], [], [], 0, [np.eye(4)]
    def at(s, x=0, y=0, z=0, yaw=0, flip=1, k=1, tilt=0):
        c, q = math.cos(yaw), math.sin(yaw); a, b = math.cos(tilt), math.sin(tilt)
        R = np.array([[c, 0, q, 0], [0, 1, 0, 0], [-q, 0, c, 0], [0, 0, 0, 1.]]) @ np.array([[a, -b, 0, 0], [b, a, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1.]])
        m = np.eye(4); m[:3, 3] = x, y, z; s.M.append(s.M[-1] @ m @ R @ np.diag([flip * k, k, k, 1.])); return s
    def up(s): s.M.pop()
    def add(s, P, N, T, c, emit=0):
        P, N, T = np.asarray(P, float).reshape(-1, 3), np.asarray(N, float).reshape(-1, 3), np.asarray(T, int).reshape(-1, 3)
        m = s.M[-1]; P = P @ m[:3, :3].T + m[:3, 3]; N = N @ np.linalg.inv(m[:3, :3]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); keep = np.linalg.norm(g, axis=1) > 1e-10
        T, g = T[keep], g[keep]; bad = (g * N[T].sum(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]
        s.P.append(P); s.N.append(N); s.C.append(np.tile(lin(c), (len(P), 1))); s.E.append(np.full(len(P), emit)); s.T.append(T + s.n); s.n += len(P)
    def box(s, c, x, y, z, w, h, d, r=0, seg=.7, emit=0, tilt=0):
        H = np.array([w, h, d]) / 2; r = min(r, *(H * .95)); n = [max(1, math.ceil(2 * a / seg)) for a in H]
        P, N, T, F = [], [], [], {}
        for a in range(3):
            u, v = (a + 1) % 3, (a + 2) % 3
            for sg in (-1, 1):
                base = len(P); F[a, sg] = (base, u, v)
                for i in range(n[u] + 1):
                    for j in range(n[v] + 1):
                        p = np.zeros(3); p[a] = sg * H[a]; p[u] = (H[u] - r) * (2 * i / n[u] - 1); p[v] = (H[v] - r) * (2 * j / n[v] - 1)
                        q = np.zeros(3); q[a] = sg; P.append(p); N.append(q)
                for i in range(n[u]):
                    for j in range(n[v]):
                        k = base + i * (n[v] + 1) + j; T += [(k, k + 1, k + n[v] + 1), (k + 1, k + n[v] + 2, k + n[v] + 1)]
        if r > 0:
            def at(a, sg, idx):
                b, u, v = F[a, sg]; return b + idx[u] * (n[v] + 1) + idx[v]
            for e in range(3):
                a, b = (e + 1) % 3, (e + 2) % 3
                for sa in (-1, 1):
                    for sb in (-1, 1):
                        ia, ib = (n[a] if sa > 0 else 0), (n[b] if sb > 0 else 0)
                        for i in range(n[e]):
                            q = [at(a, sa, {e: i, b: ib}), at(a, sa, {e: i + 1, b: ib}), at(b, sb, {e: i, a: ia}), at(b, sb, {e: i + 1, a: ia})]
                            T += [(q[0], q[1], q[2]), (q[1], q[3], q[2])]
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1):
                        i = [(n[k] if sg > 0 else 0) for k, sg in enumerate((sx, sy, sz))]
                        T.append((at(0, sx, {1: i[1], 2: i[2]}), at(1, sy, {2: i[2], 0: i[0]}), at(2, sz, {0: i[0], 1: i[1]})))
        s.at(x, y, z, tilt=tilt); s.add(P, N, T, c, emit); s.up(); return s
    def tube(s, c, pts, r, n=7, emit=0, r1=None, caps=True):
        pts = np.asarray(pts, float); P, N, T = [], [], []; prev = None
        for i, p in enumerate(pts):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; d /= np.linalg.norm(d) + 1e-9
            a = prev if prev is not None else (np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0]))
            a = a - d * a.dot(d); a /= np.linalg.norm(a); b = np.cross(d, a); prev = a
            rr = r if r1 is None else r + (r1 - r) * i / (len(pts) - 1)
            for k in range(n):
                t = 2 * math.pi * k / n; q = a * math.cos(t) + b * math.sin(t); P.append(p + q * rr); N.append(q)
        for i in range(len(pts) - 1):
            for k in range(n):
                a, b = i * n + k, i * n + (k + 1) % n; T += [(a, b, a + n), (b, b + n, a + n)]
        if caps:
            for i, sg in ((0, -1), (len(pts) - 1, 1)):
                j = min(i, len(pts) - 2); d = pts[j + 1] - pts[j]; d = sg * d / np.linalg.norm(d); base = len(P)
                P += [P[i * n + k] for k in range(n)]; N += [d] * n; T += [(base, base + k, base + k + 1) for k in range(1, n - 1)]
        s.add(P, N, T, c, emit); return s
    def cyl(s, c, x, y, z, r, h, n=16, emit=0, axis='y', r1=None):
        d = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]; o = np.array([x, y, z], float); d = np.array(d) * h / 2
        return s.tube(c, [o - d, o + d], r, n, emit, r1)
    def ball(s, c, x, y, z, w, h, d, n=12, m=8, emit=0):
        P, N, T = [], [], []
        for i in range(m + 1):
            f = math.pi * i / m
            for k in range(n):
                t = 2 * math.pi * k / n; q = np.array([math.sin(f) * math.cos(t), math.cos(f), math.sin(f) * math.sin(t)])
                P.append(np.array([x, y, z]) + q * (w / 2, h / 2, d / 2)); N.append(q / (w, h, d))
        for i in range(m):
            for k in range(n):
                a, b = i * n + k, i * n + (k + 1) % n; T += [(a, b, a + n), (b, b + n, a + n)]
        s.add(P, N, T, c, emit); return s
    def sheet(s, c, P, thick=.012):
        """A grid of points (rows, columns, 3) as thin cloth with two sides."""
        P = np.asarray(P, float); du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
        h, w = P.shape[:2]; T = [t for i in range(h - 1) for j in range(w - 1) for k in [i * w + j] for t in ((k, k + 1, k + w), (k + 1, k + w + 1, k + w))]
        for sg in (1, -1): s.add(P + N * thick * sg / 2, N * sg, T, c)
        return s
    def arrays(s): return [np.concatenate(a) for a in (s.P, s.N, s.C, s.E, s.T)]

class Arch:
    """Floors, walls, slabs. Each face owns a rectangle of the light map."""
    def __init__(s): s.Q = []
    def quad(s, o, u, v, c, k=1, tag=0): s.Q.append((np.array(o, float), np.array(u, float), np.array(v, float), lin(c), k, tag))
    def box(s, x0, y0, z0, x1, y1, z1, c, faces='udlrfb', k=1, cut=None, tag=0):
        X, Y, Z = x1 - x0, y1 - y0, z1 - z0
        for f in faces:
            col, kk, t = c, k, tag
            if f == 'f' and cut: col, t = cut, 9
            if f == 'u': s.quad((x0, y1, z1), (X, 0, 0), (0, 0, -Z), col, kk, t)
            if f == 'd': s.quad((x0, y0, z0), (X, 0, 0), (0, 0, Z), col, kk, t)
            if f == 'f': s.quad((x0, y0, z1), (X, 0, 0), (0, Y, 0), col, kk, t)
            if f == 'b': s.quad((x1, y0, z0), (-X, 0, 0), (0, Y, 0), col, kk, t)
            if f == 'l': s.quad((x0, y0, z0), (0, 0, Z), (0, Y, 0), col, kk, t)
            if f == 'r': s.quad((x1, y0, z1), (0, 0, -Z), (0, Y, 0), col, kk, t)
    def pack(s, size, density, pad=2):
        rects = []
        for i, q in enumerate(s.Q):
            w = max(2, round(np.linalg.norm(q[1]) * density * q[4])); h = max(2, round(np.linalg.norm(q[2]) * density * q[4])); rects.append([h > size or h > w, i, w, h])
        items = [(r[1], (r[3], r[2]) if r[0] else (r[2], r[3]), r[0]) for r in rects]; items.sort(key=lambda t: (-t[1][1], -t[1][0]))
        x = y = row = 0; out = [None] * len(items); shelves = []
        for i, (w, h), turned in items:
            W, H = w + pad * 2, h + pad * 2
            for sh in shelves:
                if sh[2] >= H and sh[0] + W <= size: out[i] = (sh[0] + pad, sh[1] + pad, w, h, turned); sh[0] += W; break
            else:
                if y + H > size: return None
                shelves.append([W, y, H]); out[i] = (pad, y + pad, w, h, turned); y += H
        return out
