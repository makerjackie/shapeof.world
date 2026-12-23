# The male figure (BodyParts3D) has airways but no lung tissue. The lungs of the Visible Human Male are laid into his chest: same bending, driven by ribs, spine, sternum, heart and windpipe.
from pairs import *
from bend import *
B = bones('male'); H = {m['name'][5:]: m for m in load('hra-male') if m['name'].startswith('VH_M_')}
names = {**{f'VERTEBRA_T{i}': f'thoracic_vertebra_{i}' for i in range(1, 13)}, **{f'VERTEBRA_L{i}': f'lumbar_vertebra_{i}' for i in (1, 2)}, 'VERTEBRA_C7': 'cervical_vertebra_7'}
a, b = [], []
for k, n in names.items(): p, q = sample(B[k], 1200), sample(H[n], 1200); R, s, t, *_ = icp(p, q, np.eye(3), 1., q.mean(0) - p.mean(0)); x = spread(p, 12); a.append(x); b.append(x @ R.T + t)
R, _, t = rigid(np.vstack(a), np.vstack(b)); print('scan to reference body: left over', round(np.linalg.norm(np.vstack(a) @ R.T + t - np.vstack(b), axis=1).max() * 1000, 1), 'mm')
P = {k: m['pos'] @ R.T + t for k, m in B.items()}
VT = list(names); AX_H, AX_M = axis(None, np.vstack([P[k] for k in VT])), axis(None, np.vstack([male(PAIRS[k])['pos'] for k in VT if k != 'VERTEBRA_L6'])); C = {}
for S, sd in (('LEFT', 1), ('RIGHT', -1)):
    for i in range(1, 13):
        k = f'RIB_{i}_{S}'; p, q = ribline(P[k], sd), ribline(male(PAIRS[k])['pos'], sd); o = lambda x, c: (lambda v: v / np.linalg.norm(v, axis=1, keepdims=True))((x - c) * [1, 0, 1]); u, v = o(p, AX_H(p)), o(q, AX_M(q)); C[k] = (np.vstack([p, p - u * .012]), np.vstack([q, q - v * .012]))
for k in VT: organ(C, k, P[k], male(PAIRS[k])['pos'], 10)
organ(C, 'STERNUM', P['STERNUM'], male(PAIRS['STERNUM'])['pos'], 20); organ(C, 'HEART', np.vstack([H['heart_left_ventricle']['pos'], H['heart_right_ventricle']['pos']]), male(['wall of ventricle'])['pos'], 20)
C['TRACHEA'] = (tube(H['trachea']['pos'], 6), tube(MALE['trachea']['pos'], 6))
bend = Bend(C, list(C), 1e-3); out = [{**m, 'pos': bend(m['pos'])} for m in load('hra-male') if '/VH_M_lungs' in m['path'] and 'hilum' not in m['name']]; print(len(out), [round(float(x), 3) for x in np.vstack([m['pos'] for m in out]).min(0)], np.vstack([m['pos'] for m in out]).max(0).round(3)); save('male-lungs', out)
