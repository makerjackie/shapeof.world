import sys, numpy as np, openvdb as vdb
argv = sys.argv[sys.argv.index('--') + 1:]
base, frames, size = argv[0], [int(v) for v in argv[1].split(',')], float(argv[2]) if len(argv) > 2 else 30.0
for f in frames:
    grids, _ = vdb.readAll(f'{base}/data/fluid_data_{f:04d}.vdb')
    g = {x.name: x for x in grids}
    (i0, j0, k0), (i1, j1, k1) = g['shadow'].evalActiveVoxelBoundingBox()
    shape = (i1 + 1, j1 + 1, k1 + 1)
    def dense(name):
        a = np.zeros(shape, dtype=np.float32)
        g[name].copyToArray(a, ijk=(0, 0, 0))
        return a
    D, F, T = dense('density'), dense('flame'), dense('temperature')
    cell = size / max(shape[0], shape[1])
    print(f'frame {f} shape {shape} cell {cell:.3f} m')
    for name, A in (('density', D), ('flame', F), ('temp', T)):
        print(f'  {name:8s} max {A.max():.3f} mean {A.mean():.4f} p50(active) {np.percentile(A[A>1e-4], 50) if (A>1e-4).any() else 0:.4f} p95 {np.percentile(A[A>1e-4], 95) if (A>1e-4).any() else 0:.4f} frac>0.05 {(A>0.05).mean():.3f}')
    # Optical depth along a horizontal ray through the centre at a few heights (side view, along j)
    for zm in (0.3, 1.0, 2.0, 4.0, 7.0):
        k = min(shape[2] - 1, int(zm / cell))
        tau = D[:, :, k].sum(axis=1) * cell
        print(f'  z {zm:.1f} m: optical depth along view, centre {tau[shape[0]//2]:.2f}, edge {tau[int(shape[0]*0.1)]:.2f}; flame row max {F[:, :, k].max():.2f}')
    ks = max(1, int(1.5 / cell))
    bottom = F[:, :, :ks].max(axis=2)
    xs, ys = np.nonzero(bottom > 0.1)
    if xs.size:
        r = np.hypot(xs - shape[0] / 2, ys - shape[1] / 2) * cell
        print(f'  bottom-1.5m flame>0.1 radius p50 {np.percentile(r,50):.1f} p90 {np.percentile(r,90):.1f} max {r.max():.1f} m')
