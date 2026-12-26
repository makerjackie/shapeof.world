"""python maps.py out/ size : the bumps as a normal map, in the same frame the page's shader works out for itself, and pictures of the other maps."""
import sys, numpy as np; from PIL import Image; from scipy import ndimage as nd
out, size = sys.argv[1], int(sys.argv[2]); U = np.load(f'{out}/uv.npz'); V, T, uv = U['V'], U['T'], U['uv']; hit = np.unpackbits(np.load(f'{out}/hit.npy')).astype(bool).reshape(size, size); h = np.load(f'{out}/height.npy')
# millimetres per texel, piece by piece
e1, e2 = V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]; a, b = (uv[T[:, 1]] - uv[T[:, 0]]) * size, (uv[T[:, 2]] - uv[T[:, 0]]) * size; det = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; ok = np.abs(det) > 1e-6; det = np.where(ok, det, 1)
s = np.sqrt(np.linalg.norm(np.cross(e1, e2), axis=1) / np.abs(det)); S = np.zeros((size // 8, size // 8), np.float32); K = S.copy(); c = np.clip((uv[T].mean(1) * size / 8).astype(int), 0, size // 8 - 1); np.add.at(S, (c[:, 1], c[:, 0]), s * ok); np.add.at(K, (c[:, 1], c[:, 0]), ok * 1.); m = K > 0; i = nd.distance_transform_edt(~m, return_indices=True)[1]; S = np.where(m, S / np.maximum(K, 1), 0)[i[0], i[1]]; S = nd.zoom(nd.gaussian_filter(S, 1), 8, order=1); print('mm per texel', S[hit].mean(), np.quantile(S[hit], [.02, .98]))
gy, gx = np.gradient(h); N = np.stack([-gx / S, -gy / S, np.ones_like(h)], 2); N /= np.linalg.norm(N, axis=2, keepdims=True); np.save(f'{out}/slope.npy', N[..., :2].astype(np.float16))
Image.fromarray((np.clip(N * .5 + .5, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/normal.png', compress_level=1)
C = np.load(f'{out}/colour.npy').astype(np.float32); enc = np.where(C <= .0031308, C * 12.92, 1.055 * np.power(np.maximum(C, 1e-6), 1 / 2.4) - .055); Image.fromarray((np.clip(enc, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/colour.png', compress_level=1)
R = np.load(f'{out}/rough.npy').astype(np.float32); Image.fromarray((np.clip(R[..., :3], 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/rough.png', compress_level=1)
