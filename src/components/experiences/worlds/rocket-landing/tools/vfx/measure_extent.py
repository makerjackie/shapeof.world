"""
How far the simulated flame and smoke reach, over a range of frames (to frame the flipbook
renders and to set the sheet's `reach`). Reads the OpenVDB cache directly.

Usage: Blender --background --factory-startup --python measure_extent.py -- <cache> <start:end> <domain width m>
Prints, over the frames: radius of flame > 0.1 within 1.5 m of the deck (p50, p90, max), the
height below which 95 % / 99 % of the flame lies, and the same for smoke density > 0.02.
"""

import sys

import numpy as np
import openvdb as vdb

argv = sys.argv[sys.argv.index('--') + 1:]
cache, frames, width = argv[0], argv[1], float(argv[2])
start, end = (int(v) for v in frames.split(':'))
r50, r90, rmax, fz95, fz99, sz95, sr90, srmax = [], [], [], [], [], [], [], []
for f in range(start, end):
    grids, _ = vdb.readAll(f'{cache}/data/fluid_data_{f:04d}.vdb')
    g = {x.name: x for x in grids}
    (i0, j0, k0), (i1, j1, k1) = g['shadow'].evalActiveVoxelBoundingBox()
    shape = (i1 + 1, j1 + 1, k1 + 1)

    def dense(name):
        a = np.zeros(shape, dtype=np.float32)
        g[name].copyToArray(a, ijk=(0, 0, 0))
        return a

    F, D = dense('flame'), dense('density')
    cell = width / max(shape[0], shape[1])
    ii, jj, kk = np.indices(shape)
    r = np.hypot(ii - shape[0] / 2, jj - shape[1] / 2) * cell
    z = kk * cell
    low = (F > 0.1) & (z < 1.5)
    if low.any():
        rr = r[low]
        r50.append(np.percentile(rr, 50))
        r90.append(np.percentile(rr, 90))
        rmax.append(rr.max())
    # Flame weighted by its value, outside the incoming jet column (r > 1.3 m or z < 1.6 m).
    keep = (r > 1.3) | (z < 1.6)
    w = np.where(keep, F, 0.0).ravel()
    if w.sum() > 0:
        order = np.argsort(z.ravel())
        cw = np.cumsum(w[order]) / w.sum()
        zs = z.ravel()[order]
        fz95.append(zs[np.searchsorted(cw, 0.95)])
        fz99.append(zs[np.searchsorted(cw, 0.99)])
    s = (D > 0.02) & keep
    if s.any():
        sz95.append(np.percentile(z[s], 95))
        sr90.append(np.percentile(r[s], 90))
        srmax.append(r[s].max())


def show(name, values):
    if values:
        v = np.array(values)
        print(f'{name:28s} mean {v.mean():5.2f}  min {v.min():5.2f}  max {v.max():5.2f}')


show('flame radius p50 (deck)', r50)
show('flame radius p90 (deck)', r90)
show('flame radius max (deck)', rmax)
show('flame height 95% below', fz95)
show('flame height 99% below', fz99)
show('smoke height p95', sz95)
show('smoke radius p90', sr90)
show('smoke radius max', srmax)
