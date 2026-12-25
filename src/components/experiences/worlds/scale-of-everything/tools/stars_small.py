"""stars.bin in 8 bytes a star, coded like disc.bin."""
import numpy as np, sys
a = np.fromfile(sys.argv[1], dtype=[('p', '<f4', 3), ('m', '<i2'), ('c', '<i2')]); p = a['p'].astype(float); l = np.abs(p).sum(1); d = np.linalg.norm(p, axis=1); u, v = p[:, 0] / l, p[:, 1] / l; s = lambda q: np.where(q >= 0, 1., -1.); n = p[:, 2] < 0; u, v = np.where(n, (1 - np.abs(v)) * s(u), u), np.where(n, (1 - np.abs(u)) * s(v), v)
b = np.zeros(len(a), dtype=[('u', '<i2', 2), ('d', '<u2'), ('m', 'u1'), ('c', 'u1')]); b['u'] = np.round(np.stack([u, v], 1) * 32767); b['d'] = np.round(np.clip(np.log(d / .5) / np.log(4e5), 0, 1) * 65535); b['m'] = np.round(np.clip((a['m'] / 100 + 12) / 27, 0, 1) * 255); b['c'] = np.round(np.clip((a['c'] / 1000 + .5) / 2.5, 0, 1) * 255)
open(sys.argv[2], 'wb').write(b.tobytes()); print(len(b), b.nbytes // 1024, 'KB', 'nearest', d.min(), 'farthest', d.max(), 'm', a['m'].min() / 100, a['m'].max() / 100)
