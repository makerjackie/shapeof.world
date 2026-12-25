"""The nucleosome and its DNA as clouds of electrons: every atom sits where the crystal shows it (1KX5, 1BNA), its electrons thin out around it, and what is drawn
is the light such a cloud lets through and throws back. There is no hard edge anywhere: the skin is where the cloud gets thick.
What lies far behind comes from the pictures made by chroma.py (BEHIND).
   python density.py CHROMA.npz OUT BEHIND RES SIZE_NM ..."""
import numpy as np, os, sys, time
from PIL import Image
from scipy.ndimage import gaussian_filter as G, shift
D = np.load(sys.argv[1]); OUT, BEHIND, RES = sys.argv[2], sys.argv[3], int(sys.argv[4]); A, CL, EL, PTS, EUL, CTR = (D[k] for k in ('atoms', 'cls', 'el', 'pts', 'eul', 'ctr')); f4 = np.float32
RAD = np.array([.170, .155, .152, .180, .180]); FALL = 30.      # nm; electrons fall off about this fast, per nm, at the skin
# DNA is amber, protein slate and violet; atoms of different kinds differ only a little.
COL = np.array([(.86, .32, .06), (.80, .60, .40), (.135, .135, .46), (.26, .10, .43), (.10, .16, .48), (.19, .23, .58)]); TINT = np.array([(1., 1., 1.), (.86, .98, 1.22), (1.10, .86, .84), (1.16, 1.10, .78), (1.15, 1.10, .75)])
FOG = np.array([.0130, .0016, .0420]); SUN = np.array([-.713, .091, .695])
def crowd(size):
    """The nucleosomes around ours, atom by atom, as far as they come into the picture."""
    from scipy.spatial.transform import Rotation as Ro
    # Blender turns by x, then y, then z.
    P, C, E = [A], [CL], [EL]; near = np.where((np.abs(PTS[:, :2]).max(1) < size * .5 + 8) & (PTS[:, 2] > -26))[0]
    for k in near: P.append((A - CTR) @ Ro.from_euler('xyz', EUL[k]).as_matrix().T + PTS[k]); C.append(CL); E.append(EL)
    print('nucleosomes', len(near) + 1); return np.concatenate(P).astype(f4), np.concatenate(C), np.concatenate(E)
def march(size):
    cache = f'{OUT}/march-{size:g}-{RES}.npz'
    if os.path.exists(cache): d = np.load(cache); return d['alb'], d['n'], d['Z'], d['cover']
    N, px = RES, size / RES; P, C, E = crowd(size) if size > 30 else (A.astype(f4), CL, EL); reach = .17; m = (np.abs(P[:, :2]).max(1) < size / 2 + .4) & (P[:, 2] > -17); P, C, E = P[m], C[m], E[m]; o = np.argsort(-P[:, 2]); P, C, E = P[o], C[o], E[o]; col = np.clip(COL[C] * TINT[E], 0, 1).astype(f4); R = RAD[E].astype(f4)
    dz = float(np.clip(px * 2.2, .006, .024)); zs = np.arange(P[:, 2].max() + .36, max(P[:, 2].min() - .3, -16.), -dz); T = np.ones((N, N), f4); K = np.zeros((N, N, 3), f4); NV = np.zeros((N, N, 3), f4); Z = np.zeros((N, N), f4); prev = np.zeros((N, N), f4); X = (np.arange(N, dtype=f4) + .5 - N / 2) * px; top = 0; t0 = time.time(); print(size, 'nm', len(P), 'atoms', len(zs), 'slices', flush=True)
    for k, z in enumerate(zs):
        F = np.zeros((N, N), f4); W = np.zeros((N, N, 3), f4); h = P[:, 2] - z; hit = np.where(np.abs(h) < R + reach)[0]
        for i in hit:
            w = np.sqrt((R[i] + reach) ** 2 - h[i] ** 2); a, b = np.searchsorted(X, P[i, 0] - w), np.searchsorted(X, P[i, 0] + w); c, d = np.searchsorted(-X[::-1], -0.), 0
            c, d = np.searchsorted(X, -P[i, 1] - w), np.searchsorted(X, -P[i, 1] + w)
            if a >= b or c >= d: continue
            r = np.sqrt((X[a:b][None] - P[i, 0]) ** 2 + (X[c:d][:, None] + P[i, 1]) ** 2 + h[i] ** 2); e = np.exp(np.minimum(-FALL * (r - R[i]), 4.6)); F[c:d, a:b] += e; W[c:d, a:b] += e[..., None] * col[i]
        # How much of the light is stopped in this slice: nothing in the thin outskirts, nearly all a little further in.
        al = 1 - np.exp(-np.minimum(F ** 1.25 * 15., 400.) * dz); w = T * al
        if w.max() > 0:
            L = np.log(F + 1e-3); gy, gx = np.gradient(L, px); gz = (L - np.log(prev + 1e-3)) / -dz; g = np.stack([-gx, gy, -gz], -1); g /= np.linalg.norm(g, axis=-1, keepdims=True) + 1e-6
            K += w[..., None] * W / (F[..., None] + 1e-9); NV += w[..., None] * g; Z += w * z; T *= 1 - al
        prev = F
        if k % 60 == 0:
            if T.max() < .004: break
    print('marched', round(time.time() - t0), 's'); cover = 1 - T; Z = (Z + T * -16.) ; alb = K / np.maximum(cover, 1e-3)[..., None]; n = NV / (np.linalg.norm(NV, axis=-1, keepdims=True) + 1e-6)
    np.savez(cache, alb=alb.astype(np.float16), n=n.astype(np.float16), Z=Z.astype(f4), cover=cover.astype(np.float16)); return alb, n, Z, cover
def linear(a): return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def behind(size, cover):
    """The older picture of the same place, with our own nucleosome taken out: only what is left far below shows."""
    N, S = len(cover), 512; im = Image.open(f'{BEHIND}/chroma-{size:g}.png').convert('RGB'); read = lambda n: linear(np.asarray(im.resize((n, n), Image.LANCZOS), f4) / 255)
    mask = lambda c, w: np.clip(1 - G((c > .02).astype(f4), w * .7) * 14, 0, 1); cover = cover.copy()
    if size == 21: yy, xx = np.mgrid[0:N, 0:N] / N; cover[np.hypot(xx - .2153, yy - .5850) < .019] = 1      # a blotch left by the denoiser
    full = read(N); k = mask(cover, .10 * N / size); q = N // S; b = read(S); w = .10 * S / size; ks = mask(cover.reshape(S, q, S, q).max((1, 3)), w); fill = np.zeros_like(b); left = np.ones((S, S), f4)
    for s in (w * .5, w * 1.5, w * 5, min(w * 20, 160)): m = G(ks, s, mode='nearest'); g = np.stack([G(b[..., i] * ks, s, mode='nearest') for i in range(3)], -1) / (m[..., None] + 1e-6); t = left * np.clip(m * 12, 0, 1); fill += g * t[..., None]; left -= t
    fill += FOG * left[..., None]; fill = np.stack([np.asarray(Image.fromarray(fill[..., i].astype(f4)).resize((N, N), Image.BICUBIC)) for i in range(3)], -1); return full * k[..., None] + fill * (1 - k)[..., None]
def render(size):
    t0 = time.time(); alb, n, Z, cover = (v.astype(f4) for v in march(size)); N, px = RES, size / RES
    # Light from the same side as over the pond, soft all round; hollows are darker, and far down everything sinks into the violet dark.
    occ = np.ones((N, N), f4)
    for s, g_ in ((.10, .9), (.30, .7), (.9, .5), (2.4, .35)):
        if s / px > 1 and s < size * .3: occ *= np.clip(1 - g_ * np.clip((G(Z, s / px, mode='nearest') - Z) / (s * 1.5), 0, 1), 0, 1)
    sh = np.zeros((N, N), f4)
    for s in np.geomspace(.05, 3.2, 16):
        if s / px > N * .4: break
        d = np.array([-SUN[1], SUN[0]]) / np.hypot(*SUN[:2]) * s / px; q = shift(Z, (-d[0], -d[1]), order=1, mode='nearest'); rise = s * SUN[2] / np.hypot(*SUN[:2]); sh = np.maximum(sh, np.clip((q - Z - rise) / (.05 + s * .30), 0, 1))
    sh = G(sh, max(.6, .02 / px)); lam = np.clip((n @ SUN) * .78 + .22, 0, 1) ** 1.5 * (1 - .85 * sh); sky = .5 + .5 * n[..., 2]; back = np.clip(1 - n[..., 2], 0, 1) ** 2
    I = alb * (lam[..., None] * np.array([1.0, .87, .72]) * 1.30 + (occ * (.30 + .70 * sky))[..., None] * np.array([.40, .38, .62]) * .42) + alb * (back * occ)[..., None] * np.array([.50, .40, .62]) * .10
    # The nearer, the quieter: at the end only a breath of colour is left.
    grey = I @ np.array([.30, .59, .11]); quiet = float(np.interp(np.log10(size), [-.2, .55, 1.3], [.94, .92, 1.])); I = grey[..., None] + (I - grey[..., None]) * quiet
    dark = float(np.interp(np.log10(size), [-.2, .18, .55, .93, 1.3], [.40, .52, .70, .88, 1.])); shade = 1 - np.clip(grey / .16, 0, 1)[..., None]; I = I * dark; I = I * (1 - .45 * shade * (1 - dark)) + shade * (1 - dark) * np.array([.010, .008, .040])
    f = np.exp(np.minimum(Z - .1, 0) / 5.5)[..., None]; I = FOG + (I - FOG) * f; I = I * cover[..., None] + behind(size, cover) * (1 - cover[..., None])
    s = I.max(-1, keepdims=True); I = I / np.maximum(s, 1e-6) * np.where(s < .35, s, .35 + .55 * (1 - np.exp(-(s - .35) / .55))); a = np.where(I < .0031308, I * 12.92, 1.055 * np.maximum(I, 1e-6) ** (1 / 2.4) - .055)
    lo, hi = float(np.percentile(Z, 1) - .02), float(Z.max() + .02); hh = np.clip((Z - lo) / (hi - lo), 0, 1); q = RES // 512; hh = hh.reshape(512, q, 512, q).mean((1, 3)); np.save(f'{OUT}/dens-{size:g}{"" if RES == 2048 else "-t"}.npy', dict(a=a.astype(np.float16), h=hh.astype(f4), z=[lo * 1e-9, hi * 1e-9])); print('done', size, round(time.time() - t0), 's', a.mean((0, 1)).round(3), 'depth', lo, hi, flush=True)
for s in sys.argv[5:]: render(float(s))
