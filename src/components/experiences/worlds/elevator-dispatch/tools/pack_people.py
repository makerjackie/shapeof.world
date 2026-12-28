"""python pack_people.py <people out> <file.bin>   meshes + clips in one small file"""
import sys, os, json, struct, zlib, gzip, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
keep = sys.argv; sys.argv = ['sheet', keep[1]]
import sheet as S
from extract import quat
O, OUT = keep[1], keep[2]
def oct8(n):
    n = n / (np.abs(n).sum(1, keepdims=True) + 1e-9); xy = n[:, :2].copy(); f = n[:, 2] < 0
    xy[f] = (1 - np.abs(n[f][:, [1, 0]])) * np.where(n[f][:, :2] >= 0, 1, -1); return np.round(np.clip(xy, -1, 1) * 127).astype(np.int8)
blob, chars, clips = [], [], []; at = 0
def put(a):
    global at
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); blob.append(b); r = at; at += len(b); return r
for c in S.ch:
    hi = np.array(json.load(open(f"{O}/{c['name']}.idx"))).reshape(-1, 3); lo = np.array(json.load(open(f"{O}/{c['name']}.low.idx"))).reshape(-1, 3)
    u, inv = np.unique(np.concatenate([hi, lo]), return_inverse=True); inv = inv.reshape(-1, 3); nh = len(hi)
    p = np.round(c['pos'][u] * 8192).astype(np.int16); n = oct8(c['nor'][u]); col = np.round(np.clip(c['col'][u], 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    w = c['weight'][u][:, :2]; w = w[:, :1] / (w.sum(1, keepdims=True) + 1e-9); j = c['joint'][u][:, :2].astype(np.uint8)
    chars.append(dict(sex=c['sex'], verts=len(u), hi=nh * 3, lo=len(lo) * 3, pos=put(p), nor=put(n), col=put(np.concatenate([col, (c['cloth'][u][:, None] * 255).astype(np.uint8)], 1)),
        skin=put(np.concatenate([j, np.round(w * 255).astype(np.uint8), np.zeros_like(j[:, :1])], 1)), tri=put(inv.astype(np.uint16)), joints=c['J'].round(4).ravel().tolist()))
    print(c['name'], len(u), nh, len(lo))
# name, file, from, to (frames at 30 fps), samples per second, crossfade seconds at the end
WANT = [('walk', 'walk_neutral_01', 0, 36, 15, 0), ('stand', ('idle_neutral_01', 'idle_neutral_02'), 0, None, 3, .8), ('phone', 'cell_phone_textmessage', (150, 90), (870, 540), 3, 1.0), ('fidget', 'idle_waiting_01', 0, None, 3, .8),
        ('hips', ('idle_angry_02', 'idle_angry_01'), 0, None, 3, .8), ('look', 'idle_look_around_02', 0, None, 5, .4), ('sit', ('sit_table_idle_neutral_01', 'sit_table_idle_neutral_02'), 0, (600, None), 3, 1.0), ('weary', ('idle_yawn_01', 'idle_touch_hair_01'), 0, None, 5, .4)]
for name, f, a, b, fps, fade in WANT:
    for i, sex in enumerate('mf'):
        pick = lambda v: v[i] if isinstance(v, tuple) else v
        q = S.cl[sex + '_' + pick(f)]; R, T = q['R'], q['T']; a0, b0 = pick(a), pick(b) or len(R) - 1
        D = R @ np.linalg.inv(S.REST[sex]); n = max(2, round((b0 - a0) / 30 * fps)); t = a0 + (b0 - a0) * np.arange(n) / n
        def at_(x):
            k = np.clip(np.floor(x).astype(int), 0, len(R) - 2); m = (x - k)[:, None, None]; Q0, Q1 = quat(D[k]), quat(D[k + 1]); Q1 = np.where((Q0 * Q1).sum(-1, keepdims=True) < 0, -Q1, Q1); Q = Q0 * (1 - m) + Q1 * m
            root = T[k, 0] * (1 - m[..., 0]) + T[k + 1, 0] * m[..., 0]; return Q / np.linalg.norm(Q, axis=-1, keepdims=True), root - S.REF[sex][0]
        Q, root = at_(t)
        if name == 'walk': z = T[36, 0, 2] - T[0, 0, 2]; root[:, 2] -= z * np.arange(n) / n + T[0, 0, 2]; stride = float(z)
        else:
            stride = 0; root[:, [0, 2]] -= root[:, [0, 2]].mean(0) * np.array([1, 1])
            m = max(1, round(fade * fps)); back = np.clip(a0 - (b0 - t), 0, None) if a0 >= m * 30 / fps else None
            # ease the last samples into the first one
            for k in range(m):
                w = (k + 1) / (m + 1); d = n - m + k; q1 = np.where((Q[d] * Q[0]).sum(-1, keepdims=True) < 0, -Q[0], Q[0]); q2 = Q[d] * (1 - w) + q1 * w; Q[d] = q2 / np.linalg.norm(q2, axis=-1, keepdims=True); root[d] = root[d] * (1 - w) + root[0] * w
        Q = np.where(Q[..., 3:] < 0, -Q, Q)
        clips.append(dict(name=name, sex=sex, frames=n, fps=round(n / ((b0 - a0) / 30), 4), stride=round(stride, 3), q=put(np.round(Q[..., :3] * 32767).astype(np.int16)), root=put(np.round(root * 8192).astype(np.int16))))
        print(name, sex, n, 'stride', round(stride, 2))
head = json.dumps(dict(parents=S.PA, bones=S.K, chars=chars, clips=clips), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
raw = struct.pack('<II', 0x31504C45, len(head)) + head + b''.join(blob); z = zlib.compress(raw, 9); open(OUT, 'wb').write(z); print('raw', len(raw), 'zlib', len(z))
