# <Blender's own python> export.py <bake dir> <figures dir> <out dir> : from the bake to plain arrays for pack.mjs
import sys, json, os, numpy as np
src, fig, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); R = np.load(src + '/raw.npz'); LV = [-3.9, 0, 4, 7.7, 11.4, 15.1]
ED, WARD, DESK, THEATRE, SERVICE, SKY = range(6)
def group(P):
    x, y = P[:, 0], P[:, 1] + .004; g = np.select([y >= 18.8, y >= 11.4, y >= 7.7, y >= 4.0, y >= -.3], [ED, WARD, THEATRE, SERVICE, ED], SERVICE); return np.where(np.abs(x) > 12.05, ED, g)
maps, dots = R['maps'].astype(np.float32), R['dots'].astype(np.float32); size = maps.shape[1]
top = []
for g in range(6):
    m = maps[g][maps[g] > 1e-4]; top.append(float(max(np.quantile(m, .9985), 1e-3)))
print('scale', [round(t, 3) for t in top])
enc = lambda v, g: np.clip(np.round((np.clip(v / top[g], 0, 1) ** (1 / 2.2)) * 255), 0, 255).astype(np.uint8)
V, UV, F, C, TAG = R['V'], R['UV'], R['F'], R['C'], R['TAG']; mid = V[F].mean(1); fg = group(mid)
E8 = [enc(maps[g], g) for g in range(6)]; img = np.zeros((size, size, 3), np.uint8); img[..., 1] = E8[DESK]; img[..., 2] = E8[SKY]
for f, uv in enumerate(UV[F]):
    x0, x1 = int(uv[:, 0].min() * size) - 1, int(np.ceil(uv[:, 0].max() * size)) + 1; y0, y1 = int((1 - uv[:, 1].max()) * size) - 1, int(np.ceil((1 - uv[:, 1].min()) * size)) + 1
    x0, y0 = max(x0, 0), max(y0, 0); img[y0:y1, x0:x1, 0] = E8[fg[f]][y0:y1, x0:x1]
img.tofile(out + '/map.rgb')
srgb = lambda c: np.clip(np.round(np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055) * 255), 0, 255)
def tris(P, N, T):
    g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); b = (g * N).sum(1) < 0; T = T.copy(); T[b] = T[b][:, ::-1]; return T
q = F; T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
S = np.c_[V, UV, srgb(C), np.repeat(TAG, 4), np.repeat(fg, 4)].astype(np.float32); S.tofile(out + '/shell.f32'); T.astype(np.uint32).tofile(out + '/shell.u32')
P, E, PC, PT = R['P'], R['E'], R['PC'], R['T']; pg = group(P); L = np.stack([np.choose(pg, [enc(dots[g], g) for g in range(6)]), enc(dots[DESK], DESK), enc(dots[SKY], SKY)], 1)
np.c_[P, L, pg, srgb(PC), E].astype(np.float32).tofile(out + '/props.f32'); PT.astype(np.uint32).tofile(out + '/props.u32')
G = np.load(fig + '/figures.npz')
for k in ('man', 'woman', 'staff', 'elder', 'lying', 'trolley'):
    w = G[k + '_w'] if k + '_w' in G else np.zeros((len(G[k + '_p']), 5)); c = srgb(G[k + '_c']) if k + '_c' in G else np.zeros((len(w), 3))
    np.c_[G[k + '_p'], G[k + '_n'], w[:, 0], w[:, 1:4] * 255, w[:, 4], c].astype(np.float32).tofile(f'{out}/{k}.f32'); G[k + '_t'].astype(np.uint32).tofile(f'{out}/{k}.u32')
# light on the floor, for the people who walk through it
xs = np.arange(-12, 12.01, .75); zs = [-1.25, -3.1, -4.7]; probe = np.zeros((6, 3, len(xs), 3), np.uint8)
for l, y in enumerate(LV):
    for f in range(len(F)):
        p = V[F[f]]
        if np.ptp(p[:, 1]) > .01 or abs(p[0, 1] - y) > .01 or p[1, 0] <= p[0, 0]: continue
        for i, x in enumerate(xs):
            xx = np.clip(x, -11.9, 11.9)
            if not p[0, 0] <= xx <= p[1, 0]: continue
            for j, z in enumerate(zs):
                s, t = (xx - p[0, 0]) / (p[1, 0] - p[0, 0]), -z / 6.4; a = UV[F[f]]; uv = a[0] + (a[1] - a[0]) * s + (a[3] - a[0]) * t; cx, cy = int(uv[0] * size), int((1 - uv[1]) * size); w = img[max(cy - 14, 0):cy + 15, max(cx - 14, 0):cx + 15]
                probe[l, j, i] = np.quantile(w.reshape(-1, 3), .7, axis=0)
probe.tofile(out + '/probe.u8'); layout = json.load(open(src + '/layout.json')); json.dump(dict(layout, scale=top, size=size, probe=[len(xs), 3, 6]), open(out + '/meta.json', 'w')); print('OK', S.shape, P.shape, PT.shape)
