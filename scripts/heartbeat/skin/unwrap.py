"""python unwrap.py out/ size : texture coordinates for the skin, and where each texel lies on it."""
import sys, pickle, numpy as np, xatlas, time
out, size = sys.argv[1], int(sys.argv[2]); t0 = time.time()
v, f, n = pickle.load(open(f'{out}/skin.pkl', 'rb'))['low']
a = xatlas.Atlas(); a.add_mesh(v, f.astype(np.uint32), n); co = xatlas.ChartOptions(); co.max_cost = 6.; co.normal_deviation_weight = .9; co.roundness_weight = .02; co.straightness_weight = 3.; co.normal_seam_weight = 0.; co.max_iterations = 4
po = xatlas.PackOptions(); po.padding = 10; po.resolution = size; po.bilinear = True; po.blockAlign = True; a.generate(co, po)
m, i, uv = a[0]; print('charts', a.chart_count, 'atlas', a.width, a.height, 'fill', round(a.utilization, 3), 'atlases', a.atlas_count, round(time.time() - t0), 's', flush=True)
V, N, T = v[m], n[m], i.astype(np.int64); uv = np.asarray(uv, np.float64)
P = np.zeros((size, size, 3), np.float32); Q = np.zeros((size, size, 3), np.float32); hit = np.zeros((size, size), bool); W = uv * size - .5
for t in T:
    a_, b_, c_ = W[t]; x0, y0 = np.floor(np.minimum(np.minimum(a_, b_), c_)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a_, b_), c_)).astype(int)
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1); d = (b_[0] - a_[0]) * (c_[1] - a_[1]) - (c_[0] - a_[0]) * (b_[1] - a_[1])
    if abs(d) < 1e-12: continue
    X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); u = ((X - a_[0]) * (c_[1] - a_[1]) - (c_[0] - a_[0]) * (Y - a_[1])) / d; w = ((b_[0] - a_[0]) * (Y - a_[1]) - (X - a_[0]) * (b_[1] - a_[1])) / d
    e = -1e-3; ok = (u >= e) & (w >= e) & (u + w <= 1 - e); y, x = Y[ok], X[ok]; u, w = u[ok][:, None], w[ok][:, None]
    P[y, x] = V[t[0]] * (1 - u - w) + V[t[1]] * u + V[t[2]] * w; Q[y, x] = N[t[0]] * (1 - u - w) + N[t[1]] * u + N[t[2]] * w; hit[y, x] = True
print('texels', hit.mean().round(3), round(time.time() - t0), 's'); Q /= np.linalg.norm(Q, axis=2, keepdims=True) + 1e-9
np.savez(f'{out}/uv.npz', V=V, N=N, T=T.astype(np.int32), uv=uv.astype(np.float32), src=m); np.save(f'{out}/P.npy', P[hit]); np.save(f'{out}/Q.npy', Q[hit].astype(np.float16)); np.save(f'{out}/hit.npy', np.packbits(hit))
