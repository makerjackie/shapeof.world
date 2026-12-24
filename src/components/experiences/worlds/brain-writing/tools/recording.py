"""Reads the recording of Willett et al. 2021 (Dryad wh70rxwmv, CC0) and lines it up with the pen movements the researchers traced.
The folder with handwritingBCIData in it is given as the environment variable RECORDING."""
import os, numpy as np, scipy.io as io
from scipy.ndimage import gaussian_filter1d
H = os.path.join(os.environ['RECORDING'], 'handwritingBCIData'); D = io.loadmat(f'{H}/Datasets/t5.2019.05.08/singleLetters.mat'); M = io.loadmat(f'{H}/Datasets/computerMouseTemplates.mat'); Wp = io.loadmat(f'{H}/RNNTrainingSteps/Step1_TimeWarping/t5.2019.05.08_warpedCubes.mat')
names = list('abcdefghijklmnopqrstuvwxyz') + ['greaterThan', 'comma', 'apostrophe', 'tilde', 'questionMark']
raw = {n: D['neuralActivityCube_' + n].astype('f4') for n in names}
# block means: which block each repeat came from
cues = [c[0][0] if c[0].size else '' for c in D['characterCues']]; blk = D['blockNumsTimeSeries'][:, 0]; go = D['goPeriodOnsetTimeBin'][:, 0]; bl = list(D['blockList'][:, 0]); mb = D['meansPerBlock']; seen = {}
for c, t in zip(cues, go): seen.setdefault(c, []).append(bl.index(blk[t]))
mean = lambda n, k: mb[seen[n][k]] if n in seen else mb.mean(0)
def warp(n, k):  # repeat k put on the common clock
    x = raw[n][k] - mean(n, k); t = Wp[n + '_T'][:, k]; x = gaussian_filter1d(x, 1.5, axis=0); i = np.clip(t, 0, 200); a = np.floor(i).astype(int); f = (i - a)[:, None]; return x[a] * (1 - f) + x[np.minimum(a + 1, 200)] * f
cube = {n: np.stack([warp(n, k) for k in range(27)]) for n in names}; print('repeats per block', seen['a'])
T = {n: M[n] for n in names}; sc = np.sqrt(np.mean(np.concatenate(list(T.values())) ** 2)); T = {n: T[n] / sc for n in names}
std = D['stdAcrossAllData'][0]
def tem(n, off, st):
    v = T[n]; L = int(round(len(v) * st)); s = np.linspace(0, len(v) - 1, L); y = np.stack([np.interp(s, np.arange(len(v)), v[:, k]) for k in (0, 1)], 1); out = np.zeros((201, 2)); b = min(201, off + L); out[off:b] = y[:b - off]; return out, off, b
def gram(X, al):
    g = {}
    for n in names: y, a, b = tem(n, *al[n]); s = slice(max(0, a - 12), min(201, b + 8)); A = X[n][s]; g[n] = (A.T @ A, A.T @ y[s])
    return g
def fit(g, n, lam): G = sum(g[m][0] for m in names if m != n); B = sum(g[m][1] for m in names if m != n); return np.linalg.solve(G + lam * np.eye(len(G)), B)
def align(X, lam, al, rounds=5):
    for _ in range(rounds):
        g = gram(X, al); new = {}
        for n in names:
            d = X[n] @ fit(g, n, lam); best = (-9,)
            for off in range(50, 100, 2):
                for st in np.arange(.7, 1.75, .07):
                    if off + len(T[n]) * st > 192: continue
                    y, a, b = tem(n, off, st); s = slice(max(0, a - 12), min(201, b + 8)); c = (d[s] * y[s]).sum() / np.sqrt((d[s] ** 2).sum() * (y[s] ** 2).sum())
                    if c > best[0]: best = (c, off, st)
            new[n] = best[1:]
        al = new
    return al
