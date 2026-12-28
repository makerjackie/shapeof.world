"""python pack_building.py <building out> <asset dir>   geometry -> building.bin, light maps -> raw files for sharp"""
import sys, os, json, struct, zlib, numpy as np
O, D = sys.argv[1], sys.argv[2]; z = np.load(O + '/model.npz'); keep = z['F'] != 11
P, U, V = [np.round(np.where((z['F'] == 10)[:, None] & (k == 'P'), z[k] - [300, 0, 0], z[k]) * 256).astype(np.int16)[keep] for k in 'PUV']
W, H = z['size']; at, w, h, f = z['at'][keep], z['w'][keep], z['h'][keep], z['flip'][keep]
box = np.concatenate([at, np.where(f, h, w)[:, None], np.where(f, w, h)[:, None]], 1).astype(np.uint16)
def fix(a):  # stretch every patch one texel over its own border, so filtering never picks up a neighbour
    a = np.nan_to_num(a.astype(np.float32)); X, Y = z['at'][:, 0], z['at'][:, 1]; ww, hh = np.where(z['flip'], z['h'], z['w']), np.where(z['flip'], z['w'], z['h'])
    for x, y, q, r in zip(X, Y, ww, hh):
        s = a[y:y + r, x:x + q]
        if q > 6 and r > 6:  # small patches get a light smoothing against bake noise
            s = s.copy(); s[1:-1, 1:-1] = (s[1:-1, 1:-1] * 4 + s[:-2, 1:-1] + s[2:, 1:-1] + s[1:-1, :-2] + s[1:-1, 2:]) / 8; a[y:y + r, x:x + q] = s
        a[y - 1, x:x + q] = s[0]; a[y + r, x:x + q] = s[-1]; a[y:y + r, x - 1] = s[:, 0]; a[y:y + r, x + q] = s[:, -1]
        a[y - 1, x - 1], a[y - 1, x + q], a[y + r, x - 1], a[y + r, x + q] = s[0, 0], s[0, -1], s[-1, 0], s[-1, -1]
    return a
sky, sun, lamp = [fix(np.load(f'{O}/{n}.npy')) for n in ('sky', 'sun', 'lamps')]
day = sky + sun; G = np.array([.3, .5, .2]); grey = day @ G; lamps = lamp @ G
print('day max', day.max(), 'p99', np.percentile(day, 99), 'lamp p99', np.percentile(lamp, 99))
tint = np.zeros((len(z['F']), 3)); ww, hh = np.where(z['flip'], z['h'], z['w']), np.where(z['flip'], z['w'], z['h'])
for i, ((x, y), q, r) in enumerate(zip(z['at'], ww, hh)): p = day[y:y + r, x:x + q].reshape(-1, 3).mean(0); tint[i] = p / max(p @ G, 1e-4)
meta = np.concatenate([z['C'][keep], z['M'][keep, None], z['F'][keep, None], f[:, None], np.clip(tint[keep] * 127.5, 0, 255)], 1).astype(np.uint8)
# planar layout packs far better than interleaved
wide = np.nonzero((np.abs(z['U'][keep]) * 256 > 32000).any(1))[0]  # too long for 16 bits: cut in two
UU, PP = z['U'][keep], z['P'][keep]
U[wide] = np.round(UU[wide] * 128); more = P[wide] + U[wide]; P, U, V, box, meta = [np.concatenate([b, a]) for a, b in ((P, more), (U, U[wide]), (V, V[wide]), (box, box[wide]), (meta, meta[wide]))]; keep = np.ones(len(P), bool)
head = json.dumps(dict(quads=int(keep.sum()), size=[int(W), int(H)], seats=json.load(open(O + '/seats.json'))), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
body = b''.join([a.T.astype('<i2').tobytes() for a in (P, U, V)] + [box.T.astype('<u2').tobytes(), meta.T.tobytes()])
raw = struct.pack('<II', 0x31424C45, len(head)) + head + body; c = zlib.compress(raw, 9); open(D + '/building.bin', 'wb').write(c); print('quads', int(keep.sum()), 'raw', len(raw), 'zlib', len(c))

enc = lambda a, top: (np.clip(a / top, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)
both = np.concatenate([enc(lamps, 3.), enc(grey, 2.)])[::-1]  # daylight in the upper half of the picture, rows from the top
open(O + '/light.raw', 'wb').write(both.tobytes()); json.dump([int(W), int(both.shape[0])], open(O + '/size.json', 'w'))
