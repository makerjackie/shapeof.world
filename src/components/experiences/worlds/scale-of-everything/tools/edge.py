# Part of cosmos.py: from the web to the edge. Farther is longer ago: the web is thinner there, then there are no galaxies yet, then the first light.
import scipy.fft as F
from scipy.integrate import cumulative_trapezoid
OM = .3111; H0 = 67.66; C = 299792.458; zz = np.r_[0, np.geomspace(1e-3, 1089.8, 6000)]; dc = cumulative_trapezoid(C / H0 / np.sqrt(OM * (1 + zz) ** 3 + 9.2e-5 * (1 + zz) ** 4 + 1 - OM), zz, initial=0); print('light from', dc[-1], 'Mpc; edge', dc[-1] * MPC * 2 / 1e26, 'e26 m across')
RE = 14260.   # Mpc, to the horizon itself (Planck 2018)
def growth(z): a = 1 / (1 + z); om = OM / (OM + (1 - OM) * a ** 3); ol = 1 - om; return a * 2.5 * om / (om ** (4 / 7) - ol + (1 + om / 2) * (1 + ol / 70)) / .7789
def power(k): q = k / (.21 * .68); t = np.log(1 + 2.34 * q) / (2.34 * q + 1e-30) * (1 + 3.89 * q + (16.1 * q) ** 2 + (5.46 * q) ** 3 + (6.71 * q) ** 4) ** -.25; return k ** .97 * t ** 2
def sheet(size, seed, push, M=4096):
    """Which way each place in a sheet of matter is pulled (Zel'dovich), with the real mix of ripple sizes; push makes the web easier to see."""
    s = size / MPC; r = np.random.default_rng(seed); k1 = np.fft.fftfreq(M, 1 / M) * 2 * np.pi / s; k2 = np.fft.rfftfreq(M, 1 / M) * 2 * np.pi / s; KX, KY = k1[:, None], k2[None]; K = np.hypot(KX, KY); K[0, 0] = 1; cut = max(.55, s / N * .9); d = F.rfft2(r.standard_normal((M, M)), workers=4) * np.sqrt(power(K) * K) * np.exp(-(K * cut) ** 2 * .5); d[0, 0] = 0; u = np.stack([F.irfft2(1j * q * d / K ** 2, s=(M, M), workers=4) for q in (KX, KY)]).astype(np.float32); return u * push / np.sqrt((u ** 2).sum(0).mean())
def fall(u, whole, size, fade=True, most=6200):
    """Let it fall together and look at the middle part, size wide. x runs down the picture, y to the right."""
    M = u.shape[1]; W, s = whole / MPC, size / MPC; q = (np.arange(M) + .5) / M * W - W / 2; g = 1.
    if s < W * .9:
        X0, Y0 = np.meshgrid(q[::8], q[::8], indexing='ij'); hit = (np.abs(X0 + u[0, ::8, ::8]) < s * .52) & (np.abs(Y0 + u[1, ::8, ::8]) < s * .52); lo, hi = [f(np.where(hit.any(1))[0][0] if f is min else np.where(hit.any(1))[0][-1], 0) if False else None for f in (min, max)]; ii, jj = np.where(hit.any(1))[0], np.where(hit.any(0))[0]; bx = (q[::8][ii[0]] - .5, q[::8][ii[-1]] + .5 + W / M * 8); by = (q[::8][jj[0]] - .5, q[::8][jj[-1]] + .5 + W / M * 8)
    else: bx = by = (-W / 2, W / 2)
    nx = ny = most if s < W * .9 else M; h = np.zeros(N * N); xs = bx[0] + (np.arange(nx) + .5) / nx * (bx[1] - bx[0]); ys = by[0] + (np.arange(ny) + .5) / ny * (by[1] - by[0])
    for c in range(0, nx, 512):
        x0 = xs[c:c + 512]; A, B = np.meshgrid((x0 + W / 2) / W * M - .5, (ys + W / 2) / W * M - .5, indexing='ij'); X0, Y0 = np.meshgrid(x0, ys, indexing='ij'); ux, uy = [map_coordinates(v, [A, B], order=1, mode='grid-wrap') for v in u]
        if fade: g = growth(np.interp(np.hypot(X0, Y0), dc, zz))
        i, j = ((X0 + ux * g) / s + .5) * N, ((Y0 + uy * g) / s + .5) * N
        if s > W * .9: i, j = i % N, j % N
        i0, j0 = np.floor(i).astype(int), np.floor(j).astype(int); fi, fj = i - i0, j - j0
        for di in (0, 1):
            for dj in (0, 1):
                a, b = i0 + di, j0 + dj
                if s > W * .9: a, b = a % N, b % N
                ok = (a >= 0) & (b >= 0) & (a < N) & (b < N); h += np.bincount((a * N + b)[ok], ((fi if di else 1 - fi) * (fj if dj else 1 - fj))[ok], N * N)
    dens = (nx / (bx[1] - bx[0])) * (ny / (by[1] - by[0])) * (s / N) ** 2; return h.reshape(N, N) / dens
def smooth(rho): a, b, c = G(rho, .7), G(rho, 1.8), G(rho, 4.5); t = np.clip((1.2 - b) / .9, 0, 1); return a * (1 - t) + (b * .5 + c * .5) * t
def silk(rho, size, n, gain): m = smooth(rho); hot = np.clip(np.log10(G(rho, 2.2) + .15) * .85 - .02, 0, 1); return paint(m * 1.4, hot) * gain + specks(rho ** 1.3, hot, size, n) * .55, hot
S1 = 1.4e25; U = sheet(S1, 321, 15.); rough = G(fall(U, S1, S1, False), 2.5); mid = rough[N // 4:3 * N // 4, N // 4:3 * N // 4]; busy = G(rough, 26)[N // 4:3 * N // 4, N // 4:3 * N // 4]; pick = np.argwhere((mid > 3.2) & (mid < 4.2) & (busy > 1.25) & (busy < 1.7)); hx, hy = pick[len(pick) // 2] + N // 4; print('home on the web', hx, hy, len(pick)); U = np.roll(U, ((N // 2 - hx) * 2, (N // 2 - hy) * 2), (1, 2))
RINGS = [(1.4e25, U)] + [(z, sheet(z, 70 + int(np.log10(z) * 10), p)) for z, p in ((4.6e25, 24.), (1.5e26, 46.), (4.2e26, 85.), (1.15e27, 150.))]
def weights(r):
    """Which sheet pulls at this distance from home. They take over from each other slowly, so there is no seam anywhere."""
    t = np.log10(np.maximum(r, 1e-3)); c = [np.log10(z / MPC * .5) for z, _ in RINGS]; out = []
    up = [np.clip((t - (c[i] - .12)) / (c[i + 1] - c[i]), 0, 1) for i in range(4)]; up = [q * q * (3 - 2 * q) for q in up]
    for i in range(5): w = np.ones_like(t); w = w * np.sin(up[i - 1] * np.pi / 2) if i else w; w = w * np.cos(up[i] * np.pi / 2) if i < 4 else w; out.append(w)
    return out
def drop(size, most=5600):
    """The same matter everywhere: every picture looks at one and the same field, only closer or farther."""
    s = size / MPC; edge = s * .5; push = np.interp(np.log10(edge), [np.log10(z / MPC * .5) for z, _ in RINGS], [15, 24, 46, 85, 150]); half = edge + 3.2 * push; q = (np.arange(most) + .5) / most * 2 * half - half; h = np.zeros(N * N)
    for c in range(0, most, 400):
        X0, Y0 = np.meshgrid(q[c:c + 400], q, indexing='ij'); r = np.hypot(X0, Y0); ux = np.zeros_like(X0, dtype=np.float32); uy = np.zeros_like(ux)
        for (z, u), w in zip(RINGS, weights(r)):
            if w.max() < 1e-3: continue
            M = u.shape[1]; W = z / MPC; at = [(X0 + W / 2) / W * M - .5, (Y0 + W / 2) / W * M - .5]; ux += map_coordinates(u[0], at, order=1, mode='grid-wrap') * w; uy += map_coordinates(u[1], at, order=1, mode='grid-wrap') * w
        g = growth(np.interp(r, dc, zz)); i, j = ((X0 + ux * g) / s + .5) * N, ((Y0 + uy * g) / s + .5) * N; i0, j0 = np.floor(i).astype(int), np.floor(j).astype(int); fi, fj = i - i0, j - j0
        for di in (0, 1):
            for dj in (0, 1): a, b = i0 + di, j0 + dj; ok = (a >= 0) & (b >= 0) & (a < N) & (b < N); h += np.bincount((a * N + b)[ok], ((fi if di else 1 - fi) * (fj if dj else 1 - fj))[ok], N * N)
    return h.reshape(N, N) / (most / (2 * half) * s / N) ** 2
from scipy.ndimage import spline_filter
FINE = None
def close(size, total=5.2e7):
    """The same field from close by: only the matter that ends up in view, in fine grains."""
    global FINE
    if FINE is None: FINE = [spline_filter(v, order=3, mode='grid-wrap').astype(np.float32) for v in U]
    s = size / MPC; W = S1 / MPC; M = U.shape[1]; half = s * .5 + 52; n = 1500; q = (np.arange(n) + .5) / n * 2 * half - half; d = 2 * half / n
    X0, Y0 = np.meshgrid(q, q, indexing='ij'); at = [(X0 + W / 2) / W * M - .5, (Y0 + W / 2) / W * M - .5]; ux, uy = [map_coordinates(v, at, order=1, mode='grid-wrap') for v in U]; lim = s * .5 + d * 6; hit = (np.abs(X0 + ux) < lim) & (np.abs(Y0 + uy) < lim); ix = np.argwhere(hit); k = int(np.clip(np.sqrt(total / len(ix)), 4, 200)); print('cells', len(ix), 'grains', k * k * len(ix), flush=True); h = np.zeros(N * N); r = np.random.default_rng(3); sub = (np.arange(k) + .5) / k - .5; step = max(1, int(2.5e6 / k / k))
    for c in range(0, len(ix), step):
        g = ix[c:c + step]; x0 = q[g[:, 0]][:, None, None] + sub[None, :, None] * d; y0 = q[g[:, 1]][:, None, None] + sub[None, None, :] * d; x0, y0 = np.broadcast_arrays(x0, y0); x0 = x0.ravel() + r.uniform(-.5, .5, x0.size) * d / k; y0 = y0.ravel() + r.uniform(-.5, .5, y0.size) * d / k
        at = [(x0 + W / 2) / W * M - .5, (y0 + W / 2) / W * M - .5]; vx, vy = [map_coordinates(v, at, order=3, mode='grid-wrap', prefilter=False) for v in FINE]; i, j = ((x0 + vx) / s + .5) * N, ((y0 + vy) / s + .5) * N; i0, j0 = np.floor(i).astype(int), np.floor(j).astype(int); fi, fj = i - i0, j - j0
        for di in (0, 1):
            for dj in (0, 1): a, b = i0 + di, j0 + dj; ok = (a >= 0) & (b >= 0) & (a < N) & (b < N); h += np.bincount((a * N + b)[ok], ((fi if di else 1 - fi) * (fj if dj else 1 - fj))[ok], N * N)
    return h.reshape(N, N) / ((k / d) ** 2 * (s / N) ** 2)
yy, xx = np.mgrid[0:N, 0:N]; cm = np.asarray(Image.open('cmb.webp').convert('RGB'), np.float32)[..., 0] / 255; only = [float(v) for v in what if v[0].isdigit()]
for size, n, gain in ((4.5e23, 2600, .20), (1.3e24, 6000, .36), (4e24, 24000, .66), (1.4e25, 90000, 1.0), (4.6e25, 90000, 1.05), (1.5e26, 80000, 1.05), (4.2e26, 60000, 1.1), (1.15e27, 40000, 1.2)):
    if only and size not in only: continue
    rho = G(close(size), {4.5e23: 3.2, 1.3e24: 1.6, 4e24: .8}[size]) if size < 5e24 else drop(size); I, hot = silk(rho, size, n, gain); px = size / MPC / N; rr = np.hypot(xx + .5 - N / 2, yy + .5 - N / 2) * px
    # Close to us the web is only a few galaxies, so its glow fades out towards home.
    veil = np.clip((np.log10(rr * MPC + 1) - 22.75) / 1.15, 0, 1); veil = (veil * veil * (3 - 2 * veil))[..., None]; I = I * veil + (1 - veil) * np.array([.0035, .003, .010]) * gain if size < 5e24 else I
    if size == 4.5e23: np.save('haze.npy', (paint(smooth(rho) * 1.4, hot) * gain * veil).astype(np.float32))
    if size > 1e26: L = I.mean(-1); k = {1.5e26: .5, 4.2e26: 1.25}.get(size, 1.1); I = I * (np.clip(L / (G(L, 7) + 1e-3), .12, 2.6)[..., None] ** k) * {1.5e26: .92, 4.2e26: .74}.get(size, .9)
    if size < 5e24: I = group(size, I + deep_field(size, 2400, 5) * (size < 2e24))
    if size > 1e26:
        # Long ago: galaxies are small, blue and few, then there are none, then the first light.
        t = np.clip(rr / 9500, 0, 1)[..., None]; I = I * (np.array([1., 1., 1.]) * (1 - t) + np.array([.55, .90, 1.45]) * t) * (1 - t * .25); old = np.clip((11800 - rr) / 4600, 0, 1)[..., None]; I = I * old ** 1.3 + np.array([.0022, .0024, .0075]) * old; q = rr / RE; ins = q < 1
        e = np.sqrt(np.clip(1 - q ** 2, 0, 1)); vx, vy = (xx + .5 - N / 2) * px / RE, -(yy + .5 - N / 2) * px / RE; gz = vx * frame.NGP[0] + vy * frame.NGP[1] - e * frame.NGP[2]; gx = vx * frame.GC[0] + vy * frame.GC[1] - e * frame.GC[2]; gy = vx * frame.GY[0] + vy * frame.GY[1] - e * frame.GY[2]; lon, lat = np.degrees(np.arctan2(gy, gx)), np.degrees(np.arcsin(np.clip(gz, -1, 1))); H, W = cm.shape; T = (cm - cm.mean()) / cm.std(); tt = map_coordinates(T, [(90 - lat) / 180 * H - .5, ((180 - lon) % 360) / 360 * W - .5], order=1, mode='grid-wrap'); tt = np.clip(.5 + tt * .24, 0, 1)[..., None]
        limb = np.minimum(1 / np.maximum(e, .02), 9.)[..., None]; near = np.clip((q - .42) / .5, 0, 1)[..., None]; near = near * near * (3 - 2 * near); glow = (np.array([.42, .10, .035]) * (1 - tt) + np.array([1., .55, .20]) * tt) * (.022 + .035 * tt) * limb ** 1.15 * ins[..., None] * near; edge = np.exp(-np.abs(q - .985) / .0075)[..., None] * np.array([1., .60, .26]) * .75 * (.75 + .5 * tt); halo = np.exp(-np.clip(q - 1, 0, 9) / .03)[..., None] * (q >= 1)[..., None] * np.array([.55, .24, .10]) * .20
        I = I * ins[..., None] + (glow + edge) * np.clip((1.004 - q) / .006, 0, 1)[..., None] + halo; I = np.where((q > 1.0)[..., None], halo + np.array([.0006, .0006, .0015]), I)
    save(I, f'web-{size:g}')
