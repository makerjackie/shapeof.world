"""Turns the public recording into the small files the page uses. usage: RECORDING=<folder> python -I letters.py <out folder>"""
import sys, os, json, zlib, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recording import *
OUT = sys.argv[1]; os.makedirs(OUT + '/r2/letters', exist_ok=True); az = names[:26]
def inv(n, k):
    x = (raw[n][k] - mean(n, k)) / std; t = Wp[n + '_T'][:, k]; s = np.clip(np.interp(np.arange(201), t, np.arange(201)), 0, 200); a = np.floor(s).astype(int); f = (s - a)[:, None]; return x[a] * (1 - f) + x[np.minimum(a + 1, 200)] * f
C = {n: np.stack([inv(n, k) for k in range(27)]) for n in names}; avg = {n: gaussian_filter1d(C[n].mean(0), 3, axis=0) for n in names}; one = 3.0
full = {n: np.c_[avg[n], np.full(201, one)] for n in names}; al = align(full, 100, {n: (68, 1.0) for n in names}, 6)
def rows(n): y, a, b = tem(n, *al[n]); s = slice(max(0, a - 12), min(201, b + 8)); return y, a, b, s
mu = np.mean([avg[n][rows(n)[3]].mean(0) for n in names], 0); U, S, Vt = np.linalg.svd(np.concatenate([avg[n][rows(n)[3]] - mu for n in names]), full_matrices=False)
K = 48; V = Vt[:K]; print('kept', (S[:K] ** 2).sum() / (S ** 2).sum()); ZZ, ZY = {}, {}
for n in names: y, a, b, s = rows(n); Z = np.c_[(avg[n][s] - mu) @ V.T, np.full(s.stop - s.start, one)]; ZZ[n] = Z.T @ Z; ZY[n] = Z.T @ y[s]
def solve(n, mask, lam):
    A = sum(ZZ[m] for m in names if m != n); B = sum(ZY[m] for m in names if m != n); G = np.zeros((K + 1, K + 1)); G[:K, :K] = V[:, mask] @ V[:, mask].T; G[K, K] = 1; Cc = np.linalg.solve(A @ G + lam * np.eye(K + 1), B); W = np.zeros((192, 2)); W[mask] = V[:, mask].T @ Cc[:K]; return W, Cc[K] * one
def decode(n, reps, mask, lam): W, c = solve(n, mask, lam); x = C[n][reps].mean(0); k = len(range(27)[reps]) if isinstance(reps, slice) else len(reps); return gaussian_filter1d(x, 3 + .8 * ((27 / k) ** .5 - 1), axis=0) @ W - mu @ W + c
def r_(reps, mask, lam):
    r = []
    for n in names: y, a, b, s = rows(n); d = decode(n, reps, mask, lam); r += [np.corrcoef(d[a:b, j], y[a:b, j])[0, 1] for j in (0, 1)]
    return round(float(np.mean(r)), 3)
allm = np.arange(192); order = np.random.default_rng(3).permutation(192)
for k in (27, 9, 3, 1): print('reps', k, {l: r_(slice(9, 9 + k) if k < 27 else slice(None), allm, l) for l in (100, 200, 400, 1000)})
for e in (96, 48, 24, 12, 6): print('el', e, {l: r_(slice(None), np.sort(order[:e]), l) for l in (3, 10, 30, 100)})
# the way each electrode answers to a moving pen, from the same averages: rate = base + a vx + b vy + c speed (z units), one bin = 10 ms
A, B = [], []
for n in names: y, a, b, s = rows(n); A.append(np.c_[np.ones(len(y[s])), y[s], np.hypot(*y[s].T)]); B.append(avg[n][s])
A, B = np.concatenate(A), np.concatenate(B); T_, *_ = np.linalg.lstsq(A, B, rcond=None); fitr = 1 - ((B - A @ T_) ** 2).sum(0) / ((B - B.mean(0)) ** 2).sum(0); print('variance explained by pen velocity', np.percentile(fitr, [10, 50, 90]).round(2)); print('leading', np.percentile(np.hypot(T_[1], T_[2]), [10, 50, 90]).round(3))
rate = mb.mean(0) # spikes per bin
f16 = lambda x: np.asarray(x, '<f2').tobytes()
tri = np.triu_indices(K + 1); head = dict(K=K, names=names, window={n: [int(al[n][0]), int(rows(n)[2])] for n in names}, blocks=9); lift = dict(f=[44, 61], i=[25, 55], j=[32, 64], k=[24, 57], t=[30, 50], x=[21, 47], y=[24, 50]); head['lift'] = {n: [round(al[n][0] + v * al[n][1]) for v in l] for n, l in lift.items()}
geo = D['arrayGeometryMap']; head['grid'] = [[int(v) for v in r] for r in geo]
path = {n: decode(n, slice(None), allm, 100) for n in names}; lo, hi = 40, 196; head['span'] = [lo, hi]
parts = [f16(std), f16(mb), f16(mu), f16(V), b''.join(f16(ZZ[n][tri] / 64) for n in names), b''.join(f16(ZY[n]) for n in names), f16(T_), f16(rate), b''.join(f16(path[n][lo:hi]) for n in names)]; print([len(p) for p in parts], sum(map(len, parts)), 'max', max(np.abs(ZZ[n]).max() for n in names))
b = json.dumps(head, separators=(',', ':')).encode(); b += b' ' * (-len(b) % 4); blob = struct.pack('<I', len(b)) + b + b''.join(parts); z = zlib.compress(blob, 9); open(OUT + '/decoder.bin', 'wb').write(z); print('decoder.bin', len(z))
tot = 0; F, L = 30, 196
for n in names[:26]:
    x = D['neuralActivityCube_' + n][:, F:L]; w = Wp[n + '_T'].astype('f4'); q = np.stack([np.clip(np.interp(np.arange(201), w[:, k], np.arange(201)), 0, 200)[::5] for k in range(27)]); hd = np.array(seen[n], 'u1').tobytes() + b'\0' + (q * 256).round().astype('<u2').tobytes(); y = np.minimum(x, 15).transpose(2, 0, 1)
    best = min((zlib.compress(hd + o.tobytes(), 9) for o in (y,)), key=len); pk = y.reshape(192, 27, -1); two = (np.minimum(pk, 3).reshape(-1, 4) * np.array([1, 4, 16, 64], 'u1')).sum(1).astype('u1') if pk.size % 4 == 0 else None
    alt = len(zlib.compress(two.tobytes(), 9)) if two is not None else 0; tot += len(best); open(f'{OUT}/r2/letters/{n}.bin', 'wb').write(best)
    if n in 'ab': print(n, y.shape, len(best), '2-bit', alt, 'over 3:', (x > 3).mean())
print('letters total', tot)
S_ = io.loadmat(f'{H}/Datasets/t5.2020.01.13/sentences.mat', variable_names=['neuralActivityTimeSeries', 'rnn_decodedCharTimes', 'rnn_charMapASCII', 'rnn_newCharTimeSeries']); a, b = 349364 - 100, 352532; x = S_['neuralActivityTimeSeries'][a:b]; m = str(S_['rnn_charMapASCII'][0]); ch = [(int(t - a), m[c - 1]) for t, c in S_['rnn_decodedCharTimes'] if a < t < b]; h = json.dumps(dict(go=100, chars=ch, bins=len(x))).encode(); h += b' ' * (-len(h) % 4); z = zlib.compress(struct.pack('<I', len(h)) + h + np.minimum(x, 15).T.tobytes(), 9); open(OUT + '/r2/talk.bin', 'wb').write(z); print('talk.bin', len(z))
json.dump({n: path[n][al[n][0] - 4:rows(n)[2] + 4].round(4).tolist() for n in names}, open(OUT + '/check.json', 'w'))
