"""Writes the people out: one packed file of meshes and two sheets of paintings."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hats import *; from lod import lod, KINDS, bpy; import json, gzip, struct
from PIL import Image
OUT = os.path.join(os.environ.get('QINGMING_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/qingming-scroll/v1-models')), ''); os.makedirs(OUT, exist_ok=True); SCALE = 13000
class Pack:
    def __init__(s): s.parts = {}; s.nv = s.ni = 0; s.buf = {k: [] for k in ('pos', 'nrm', 'jnt', 'wgt', 'uv', 'col', 'idx')}
    def add(s, name, levels):
        """levels: per size a list of (v, n, W, uv, T, slot, kind, part, shade)"""
        out = []
        for L in levels:
            v0, i0, base = s.nv, s.ni, 0
            for v, n, W, uv, T, slot, kind, part, shade in L:
                m = len(v); j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w = w / np.maximum(1e-9, w.sum(1, keepdims=True)); q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); j[q == 0] = 0
                s.buf['pos'].append(np.concatenate([np.round(v * SCALE), (np.broadcast_to(np.asarray(part, float), (m,)) % 1 * 32000).astype(int)[:, None]], 1).astype(np.int16)); s.buf['nrm'].append(np.concatenate([np.round(np.clip(n, -1, 1) * 127), np.full((m, 1), kind)], 1).astype(np.int8)); s.buf['jnt'].append(j.astype(np.uint8)); s.buf['wgt'].append(q.astype(np.uint8)); u = np.asarray(uv, float); u = u if kind in (15, 16) else u - u.min(0); s.buf['uv'].append(np.round(np.clip(u, -7.9, 7.9) * (65535 if kind in (15, 16) else 4096)).astype(np.int64).astype(np.uint16)); sh = np.broadcast_to(np.atleast_2d(np.asarray(shade, float) * (np.ones(3) if np.ndim(shade) == 0 else 1)), (m, 3)); s.buf['col'].append(np.concatenate([np.round(np.sqrt(np.clip(sh, 0, 1)) * 255), np.full((m, 1), slot)], 1).astype(np.uint8)); s.buf['idx'].append((T.reshape(-1) + base).astype(np.uint16)); base += m; s.nv += m; s.ni += T.size
            assert base < 65536; out += [v0, s.nv - v0, i0, s.ni - i0]
        s.parts[name] = out
    def write(s, path, extra):
        B = b''; streams = {}
        def put(k, a, wide):
            nonlocal B
            a = a.reshape(len(a), -1); d = np.diff(a.astype(np.int64), axis=0, prepend=0).T.ravel(); raw = (d.astype(np.uint16).astype('<u2').view(np.uint8).reshape(-1, 2).T.tobytes()) if wide else d.astype(np.uint8).tobytes(); streams[k] = [len(B), a.shape[0], a.shape[1], int(wide)]; B += raw
        for k in ('pos', 'nrm', 'jnt', 'wgt', 'uv', 'col'): put(k, np.concatenate(s.buf[k]), k in ('pos', 'uv'))
        put('idx', np.concatenate(s.buf['idx'])[:, None], True); h = json.dumps(dict(scale=SCALE, streams=streams, parts=s.parts, **extra), separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<I', len(h)) + h + B; z = gzip.compress(raw, 9, mtime=0); open(path, 'wb').write(z); print(path.split('/')[-1], 'raw', len(raw) // 1024, 'KB, packed', len(z) // 1024, 'KB', s.nv, 'verts', s.ni // 3, 'tris', len(s.parts), 'parts')
def drift(p, v):
    if 'drift' not in p: return p['part']
    l, r, a, b = p['drift']; return p['part'] + np.where(v[:, 0] > 0, l, r) * ss(a, b, np.abs(v[:, 0]))
def pieces(P, levels=(0, 1, 2)):
    out = []
    for l in levels:
        L = []
        for p in P:
            r = lod(p, l)
            if r is None or not len(r[4]): continue
            v, n, W, uv, T = r; k = 'drawn' if p.get('rect') else p['kind']; L.append((v, n, W, uv, T, p['tint'], KINDS.get(k, 18), p['_part'].copy() if 'on' in p else drift(p, v), p.get('shade', 1.)))
        out.append(L)
    return out
def plain_head(g, l, c):
    """A thinned head takes its place on the sheet from where each point is, not from the thinning, which smears features. The seam runs down the back."""
    v, n, W, _, t = lod(dict(g, uv=None), l); uv = heads.project(v, c); u = uv[t][:, :, 0]; wide = (u.max(1) - u.min(1) > .5)[:, None] & (u < .5); old = t[wide]; new = len(v) + np.arange(len(old)); t = t.copy(); t[wide] = new; far = uv[old].copy(); far[:, 0] = .999
    return np.r_[v, v[old]], np.r_[n, n[old]], np.r_[W, W[old]], np.r_[uv, far], t
def shift(L, uv0, cells): return [[(v, n, W, (uv + uv0) / cells if kind in (15, 16) else uv, T, s, kind, p, sh) for v, n, W, uv, T, s, kind, p, sh in l] for l in L]
def heads_parts(P, ids):
    meta = {}; cols, rows = 4, 4; sheet = np.zeros((rows * 512, cols * 512, 3), np.float32); m1 = head('m1')
    for i, h in enumerate(ids):
        H = head(h); cx, cy = i % cols, i // cols; sheet[cy * 512:cy * 512 + 512, cx * 512:cx * 512 + 512] = H['img']; T = np.asarray(H['t']); L = []
        g = dict(type='mesh', v=H['v'], n=H['n'], T=T, W=H['w'], uv=H['uv'], tint=SKIN, part=.08, lod=(2600, 640, 90), flip=False, kind='face')
        for l in range(3):
            v, n, W, uv, t = lod(g, l) if not l else plain_head(g, l, dict(zc=H['P'][4][2] - .004, y0=H['P'][3][1] - .024, y1=H['v'][:, 1].max() + .003)); q = [(v, n, W, uv, t, SKIN, 16, .08, 1.)]
            if l < 2:
                for v, f, uv in H['eyes']: t = np.array([a for b in f for a in ([b[0], b[1], b[2]], [b[0], b[2], b[3]])] if len(f[0]) == 4 else f); c = v.mean(0); q.append((v, norm(v - c + [0, 0, .004]), np.tile(one(head=1), (len(v), 1)), uv, t, SKIN, 16, .16, 1.))
            L.append(q)
        P.add('head-' + h, shift(L, np.array([cx, cy]), np.array([cols, rows]))); ref = m1 if RIG[h] == 'man' else None; meta[h] = dict(rig=RIG[h], skin=[round(float(x), 3) for x in H['skin']], gray=H['gray'], chin=[round(float(x), 4) for x in (H['chin'] - m1['chin'] if ref else [0, 0, 0])], eye=round(float(H['eye'][1]), 4))
    return meta, sheet
if __name__ == '__main__':
    P = Pack(); meta, sheet = heads_parts(P, MEN + LADIES + KIDS); names = list(OUTFITS); cloth_sheet = np.zeros((3 * 512, 4 * 512, 3), np.float32); rig_of = {}
    for i, n in enumerate(names):
        rig, L, img = pickle.load(open(ROOT + f'cache/out-{n}.pkl', 'rb')); cx, cy = i % 4, i // 4; cloth_sheet[cy * 512:cy * 512 + 512, cx * 512:cx * 512 + 512] = img; P.add('out-' + n, shift(pieces(L), np.array([cx, cy]), np.array([4, 3]))); rig_of[n] = rig
    H = pickle.load(open(ROOT + 'cache/hats.pkl', 'rb'))
    for g in 'mwk':
        for n, L in H[g].items(): P.add(f'hat-{g}-{n}', pieces(L))
    for n, L in H['b'].items(): P.add('beard-' + n, pieces(L, (0, 1)) + [[]])
    rigs_ = {n: dict(p=np.round(body(n).P, 4).ravel().tolist(), tips={k: np.round(v, 4).tolist() for k, v in body(n).tips.items()}, floor=round(body(n).floor, 4), k=round(body(n).k, 4)) for n in ('man', 'woman', 'child')}
    P.write(OUT + 'people.bin', dict(bones=rigs.NAMES, rigs=rigs_, heads=meta, outfits=rig_of))
    to = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); to(sheet).save(OUT + 'faces.webp', quality=86, method=6); to(cloth_sheet).save(OUT + 'cloth.webp', quality=84, method=6); print({f: os.path.getsize(OUT + f) // 1024 for f in os.listdir(OUT)})
