# shared by paint_in.py: smooth noise, strands along a direction, colour in linear light
VOL = {}
def vol(seed, sigma, m=96):
    if (seed, sigma, m) not in VOL: a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((m, m, m)).astype(np.float32), sigma, mode='wrap'); VOL[(seed, sigma, m)] = a / a.std()
    return VOL[(seed, sigma, m)]
def noise(p, mm, seed):
    """Smooth 3D noise with blobs about mm across, zero mean, unit spread."""
    a = vol(seed, 1.25); m = a.shape[0]; return chunks(lambda q: nd.map_coordinates(a, (q * (3.2 / mm) % m).T, order=1, mode='grid-wrap'), p).astype(np.float32)
def fbm(p, mm, seed, o=3): return sum(noise(p, mm / 2 ** i, seed + i) * .55 ** i for i in range(o)) / 1.3
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda a: a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-9)
def flat(d): return unit(d - (d * Q).sum(1, keepdims=True) * Q)
def lic(d, mm, length, seed, steps=14):
    """Noise smeared along the direction d: long fine strands."""
    a = vol(seed, 1., 160); m = a.shape[0]; ds = length / steps
    def one(p, v): return sum(nd.map_coordinates(a, ((p + v * (ds * k)) * (2.6 / mm) % m).T, order=1, mode='grid-wrap') * (1 - (abs(k) / (steps / 2 + 1)) ** 2) for k in range(-steps // 2, steps // 2 + 1))
    r = chunks(one, P, d); return (r / r.std()).astype(np.float32)
lin = lambda *c: np.power(np.array(c, np.float32) / 255, 2.2)
col = lambda a: np.broadcast_to(a, (n, 3)).copy()
mix = lambda a, b, k: a + (b - a) * np.clip(k, 0, 1)[:, None]
