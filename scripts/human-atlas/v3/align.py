from geo import *
B = bones('female'); H = {m['name'].replace('VH_F_', ''): m for m in load('hra-female')}
def h(*names): ms = [H[n] for n in names]; at = np.cumsum([0] + [len(m['pos']) for m in ms]); return {'pos': np.vstack([m['pos'] for m in ms]), 'idx': np.vstack([m['idx'] + a for m, a in zip(ms, at)])}
PAIR = {'SACRUM': ('sacrum', 'coccyx'), 'HIP_LEFT': ('ilium_compact_bone_L',), 'HIP_RIGHT': ('ilium_compact_bone_R',), 'STERNUM': ('sternum', 'manubrium')}
for r, w, n in (('C', 'cervical', 7), ('T', 'thoracic', 12), ('L', 'lumbar', 6)):
    for i in range(1, n + 1): PAIR[f'VERTEBRA_{r}{i}'] = (f'{w}_vertebra_{i}',)
for s, l in (('LEFT', 'L'), ('RIGHT', 'R')):
    for b in ('FEMUR', 'TIBIA', 'FIBULA', 'PATELLA'): PAIR[f'{b}_{s}'] = (f'{b.lower()}_{l}',)
S = {k: (sample(B[k], 1500), sample(h(*v), 1500)) for k, v in PAIR.items()}
print('scale test')
out = {}
for k, (a, b) in S.items():
    R0, _, t0 = rigid(np.array([a.mean(0) + d for d in np.eye(3) * .01] + [a.mean(0)]), np.array([b.mean(0) + d for d in np.eye(3) * .01] + [b.mean(0)]))
    best = None
    for tilt in (0, -.35, .35):
        R1 = turn([1, 0, 0], tilt); r = icp(a, b, R1, 1., b.mean(0) - R1 @ a.mean(0)); best = r if best is None or r[3] + r[4] < best[3] + best[4] else best
    R, s, t, e, f = best; sc = icp(a, b, R, s, t, scale=True, it=20)[1]; an = np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))); ax = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / max(1e-9, 2 * np.sin(np.radians(an)))
    out[k] = (R, t); print(f'{k:16s} fit {e*1000:5.2f} {f*1000:5.2f} mm  scale {sc:.3f}  turn {an:5.1f} about {np.round(ax,2)}  moved {np.round((R @ a.mean(0) + t - a.mean(0)) * 1000).astype(int)}')
np.savez(D + '/cache/align-female.npz', **{k: np.hstack([R, t[:, None]]) for k, (R, t) in out.items()})
