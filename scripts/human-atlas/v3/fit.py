# Lays each of her bones on the matching male one: turn + one scale. Gives the shape match, the size ratio and landmarks.
from pairs import *
B = bones('female'); F = np.diag([-1., 1, 1]); out = {}
def axes(p): c = p.mean(0); w, v = np.linalg.eigh(np.cov((p - c).T)); v = v[:, ::-1]; v[:, 2] = np.cross(v[:, 0], v[:, 1]); return c, v, np.sqrt(w[::-1])
def best(a, b):
    ca, va, la = axes(a); cb, vb, lb = axes(b); s0 = np.sqrt((lb ** 2).sum() / (la ** 2).sum()); tries = []
    for f in (np.diag([1, 1, 1]), np.diag([-1, -1, 1]), np.diag([1, -1, -1]), np.diag([-1, 1, -1])): tries.append(vb @ f @ va.T)
    for ax in np.eye(3):
        for g in (-.7, .7): tries.append(turn(ax, g))
    tries.append(np.eye(3)); r = []
    for R in tries: q = icp(a[::4], b[::4], R, s0, cb - s0 * R @ ca, it=25, scale=True); r.append((q[3] + q[4], q))
    r.sort(key=lambda x: x[0]); return icp(a, b, *r[0][1][:3], it=60, scale=True)
for k, v in PAIRS.items():
    src = k
    if k in ('HUMERUS_RIGHT', 'RADIUS_RIGHT', 'ULNA_RIGHT'): a = sample(B[k.replace('RIGHT', 'LEFT')], 2400) @ F  # the scan stops short of her right elbow
    else: a = sample(B[k], 2400)
    b = sample(male(v), 2400); R, s, t, e, f = best(a, b); out[k] = np.r_[np.hstack([s * R, t[:, None]]).ravel(), s, e, f]
    size = np.linalg.norm(b.max(0) - b.min(0)); flag = ' <<<' if (e + f) / 2 > .035 * size and (e + f) / 2 > .0012 else ''; print(f'{k:24s} scale {s:.3f} rest {e*1000:.2f} {f*1000:.2f} mm turned {np.degrees(np.arccos(np.clip((np.trace(R)-1)/2,-1,1))):.0f}{flag}')
# Small symmetrical bones can fit end for end: redo each from the turn of its neighbours.
for S in ('LEFT', 'RIGHT'):
    for group in ([f'{b}_{S}' for b in ('CAPITATE', 'HAMATE', 'LUNATE', 'SCAPHOID', 'TRAPEZIUM', 'TRIQUETRUM')] + [f'METACARPAL_{i}_{S}' for i in range(1, 6)], [f'{b}_{S}' for b in ('TALUS', 'CALCANEUS', 'NAVICULAR', 'CUBOID', 'MEDIAL_CUNEIFORM')] + [f'METATARSAL_{i}_{S}' for i in range(1, 6)], [f'RIB_{i}_{S}' for i in range(9, 13)]):
        Rs = [out[k][:12].reshape(3, 4)[:, :3] / out[k][12] for k in group]; mid = min(Rs, key=lambda R: sum(np.arccos(np.clip((np.trace(R @ Q.T) - 1) / 2, -1, 1)) for Q in Rs))
        for k, R in zip(group, Rs):
            off = np.degrees(np.arccos(np.clip((np.trace(R @ mid.T) - 1) / 2, -1, 1)))
            if off < 60: continue
            a, b = sample(B[k], 2400), sample(male(PAIRS[k]), 2400); s0 = np.linalg.norm(b.max(0) - b.min(0)) / np.linalg.norm(a.max(0) - a.min(0)); R, s, t, e, f = icp(a, b, mid, s0, b.mean(0) - s0 * mid @ a.mean(0), it=80, scale=True); out[k] = np.r_[np.hstack([s * R, t[:, None]]).ravel(), s, e, f]; print(f'again {k} was off by {off:.0f}, scale {s:.3f} rest {e*1000:.2f} {f*1000:.2f}')
np.savez(D + '/cache/fit-female.npz', **out)
