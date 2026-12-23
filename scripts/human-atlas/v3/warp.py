# Carries the male soft tissue over to her: a smooth bending fixed by matching points on every bone.
from pairs import *
from bend import *
P = {m['name']: m for m in load('pose2')}; FIT = np.load(D + '/cache/fit-female.npz'); POSE = np.load(D + '/cache/pose2.npz')
def hers(k, x): f = FIT[k][:12].reshape(3, 4); s = FIT[k][12]; y = (x - f[:, 3]) @ (f[:, :3] / s) / s; M = POSE[k]; return y @ M[:, :3].T + M[:, 3]
VT = [f'VERTEBRA_T{i}' for i in range(1, 13)] + ['VERTEBRA_L1', 'VERTEBRA_L2', 'VERTEBRA_L3']; AXIS_M = axis(None, np.vstack([male(PAIRS[k])['pos'] for k in VT])); AXIS_F = axis(None, np.vstack([P[k]['pos'] for k in VT]))
C = {}                                                                  # bone -> (male points, her points)
for k, v in PAIRS.items():
    if k.startswith('PHALANGE'):
        a = [spread(MALE[n.lower()]['pos'], 9) for n in v]; b = []
        for n, q in zip(v, a): i = KD(MALE[n.lower()]['pos']).query(q)[1]; b.append(P[n]['pos'][i])
        C[k] = (np.vstack(a), np.vstack(b)); continue
    m = male(v)['pos']
    if k.startswith('RIB'):
        # ribs by their centre line, and a second line 1 cm further out, so that what lies on the ribs stays on them
        sd = 1 if k.endswith('LEFT') else -1; a, b = ribline(m, sd), ribline(P[k]['pos'], sd); o = lambda q, c: (lambda v: v / np.linalg.norm(v, axis=1, keepdims=True))((q - c) * [1, 0, 1]); ca, cb = AXIS_M(a), AXIS_F(b); C[k] = (np.vstack([a, a + o(a, ca) * .01]), np.vstack([b, b + o(b, cb) * .01])); continue
    n = 70 if k in ('SKULL_CRANIAL_MAXILLA', 'HIP_LEFT', 'HIP_RIGHT') else 45 if k.startswith(('FEMUR', 'TIBIA', 'HUMERUS', 'SCAPULA', 'RADIUS', 'ULNA', 'FIBULA', 'SACRUM', 'SKULL', 'CLAV', 'STERNUM')) else 14 if k.startswith('VERT') else 10
    a = spread(m, n); y = hers(k, a); b = P[k]['pos']; d, j = KD(b).query(y); C[k] = (a, y + (b[j] - y) * .8)
# her own organs hold the vessels in place: heart, kidneys, spleen, bladder and the great vessels
HF = {m['name'][5:]: m for m in load('hra-female') if m['name'].startswith('VH_F_')}; own = lambda *n: np.vstack([HF[x]['pos'] for x in n])
organ(C, 'ORG_heart', male(['wall of ventricle'])['pos'], own('left_ventricle', 'right_ventricle'), 24)
for S, l in (('left', 'L'), ('right', 'R')): organ(C, 'ORG_kidney_' + l, male([f'{S} kidney'])['pos'], own('kidney_capsule_' + l), 12)
organ(C, 'ORG_spleen', male(['spleen'])['pos'], own('diaphragmatic_surface_of_spleen', 'gastric_surface_of_spleen', 'renal_surface_of_spleen'), 8)
organ(C, 'ORG_bladder', male(['urinary bladder'])['pos'], own('fundus_of_urinary_bladder_dome', 'fundus_of_urinary_bladder_base'), 8)
dia, fork = male(['abdominal aorta'])['pos'], HF['descending_aorta_b']['pos']; C['ORG_aorta'] = (tube(dia, 7), tube(fork, 7)); C['ORG_aorta_t'] = (tube(male(['descending thoracic aorta'])['pos'], 6), tube(HF['descending_aorta_a']['pos'], 6)); C['ORG_cava'] = (tube(male(['superior vena cava'])['pos'], 4), tube(HF['superior_vena_cava']['pos'], 4))
print('points', sum(len(a) for a, _ in C.values()))
isarm = lambda k: k.startswith(('RADIUS', 'ULNA', 'PHALANGE_HAND', 'METACARPAL', 'CAPITATE', 'HAMATE', 'LUNATE', 'PISIFORM', 'SCAPHOID', 'TRAPEZ', 'TRIQ'))
def near(k):                                                            # the trunk only feels the top of the arm
    a, b = C[k]; t = a[:, 1].max() - a[:, 1] < .11; C['TOP_' + k] = (a[t], b[t]); return 'TOP_' + k
trunk = Bend(C, [k for k in list(C) if not isarm(k) and not k.startswith('HUMERUS')] + [near('HUMERUS_LEFT'), near('HUMERUS_RIGHT')])
arm = {S: Bend(C, [k for k in C if k.endswith(S) and not k.startswith('TOP') and (isarm(k) or k.startswith(('HUMERUS', 'SCAPULA', 'CLAVICLE')))]) for S in ('LEFT', 'RIGHT')}
tr = KD(np.vstack([sample(male(v), 700) for k, v in PAIRS.items() if k.startswith(('RIB', 'HIP', 'FEMUR', 'VERT', 'STERN', 'SACRUM', 'TIBIA', 'FIBULA'))]))
def side(S):
    h = male([f'{S} humerus'])['pos']; top, low = h[h[:, 1] > h[:, 1].max() - .03].mean(0), h[h[:, 1] < h[:, 1].min() + .02].mean(0); ax = (low - top) / ((low - top) @ (low - top)); own = KD(np.vstack([sample(male(v), 900) for k, v in PAIRS.items() if k.endswith(S) and (isarm(k) or k.startswith('HUMERUS'))])); sg = 1 if S == 'LEFT' else -1
    return lambda x: np.where(x[:, 0] * sg > .1, smooth(.12, .6, (x - top) @ ax) * smooth(-.012, .012, tr.query(x)[0] - own.query(x)[0]), 0)
SIDE = {S: side(S) for S in ('LEFT', 'RIGHT')}
def carry(x):
    y = trunk(x)
    for S in ('LEFT', 'RIGHT'):
        w = SIDE[S](x); i = w > 0
        if i.any(): y[i] = y[i] * (1 - w[i, None]) + arm[S](x[i]) * w[i, None]
    return y
if __name__ == '__main__':
    l = load('male'); sizes = [len(m['pos']) for m in l]; x = np.vstack([m['pos'] for m in l])
    # nothing may stick out of her skin: whatever would, is pulled 3 mm under it, and the bending worked out again
    skin = [m for m in load('hra-female') if m['name'] == 'VH_F_skin'][0]; sp, sn = skin['pos'], normals(skin['pos'], skin['idx']); tree = KD(sp); import re
    SOFT = re.compile('fibularis|tibialis|subscapularis|levator scapulae', re.I); mus = np.vstack([m['pos'][::5] for m in l if m['system'] in ('muscular', 'arterial', 'venous') and not re.search('hepatovenous', m['name'], re.I) or SOFT.search(m['name'])]); legs = [k for k in C if not isarm(k) and not k.startswith('HUMERUS')]
    RK = [k for k in PAIRS if k.startswith('RIB')]; rm, rf = np.vstack([sample(male(PAIRS[k]), 900) for k in RK]), np.vstack([sample(P[k], 900) for k in RK]); tm, tf = KD(rm), KD(rf)
    over = np.vstack([m['pos'][::3] for m in l if re.search('latissimus|serratus|trapezius|external oblique|rhomboid|iliocostalis|longissimus', m['name'], re.I)])
    def above(q, tree, r, ax): d, j = tree.query(q); c = r[j]; o = (c - ax(c)) * [1, 0, 1]; o /= np.linalg.norm(o, axis=1, keepdims=True); return d, ((q - c) * o).sum(1), o
    d0, h0, _ = above(over, tm, rm, AXIS_M); over = over[(d0 < .03) & (h0 > .001)]
    for turn_ in range(5):
        z = carry(over); d1, h1, o1 = above(z, tf, rf, AXIS_F); low = np.where((h1 < .002) & (d1 < .02))[0]; print('sunk below a rib', len(low), 'of', len(over))
        if len(low) > 5:
            r = np.random.default_rng(turn_); q = low[r.permutation(len(low))[:3000]]; keep = [q[0]]; dd = np.linalg.norm(over[q] - over[q[0]], axis=1)
            while len(keep) < 200 and dd.max() > .008: i = int(dd.argmax()); keep.append(q[i]); dd = np.minimum(dd, np.linalg.norm(over[q] - over[q[i]], axis=1))
            keep = np.array(keep); C[f'X{turn_}_R_trunk'] = (over[keep], z[keep] + o1[keep] * (.0035 - h1[keep])[:, None])
        y = carry(mus); d, j = tree.query(y); depth = ((sp[j] - y) * sn[j]).sum(1); bad = np.where(depth < .0025)[0]; bad = bad[d[bad] < .06]; print('round', turn_, 'too close', len(bad), 'of', len(mus), 'worst', round(-depth.min() * 1000, 1), 'mm')
        if len(bad) < 40: break
        w = {S: SIDE[S](mus[bad]) for S in SIDE}
        for name, sel in (('trunk', (w['LEFT'] < .5) & (w['RIGHT'] < .5)), ('LEFT', w['LEFT'] >= .5), ('RIGHT', w['RIGHT'] >= .5)):
            b = bad[sel]
            if len(b) < 5: continue
            r = np.random.default_rng(turn_); q = b[r.permutation(len(b))[:3000]]; keep = [q[int(depth[q].argmin())]]; dd = np.linalg.norm(mus[q] - mus[keep[0]], axis=1)
            while len(keep) < 160 and dd.max() > .012: i = int(dd.argmax()); keep.append(q[i]); dd = np.minimum(dd, np.linalg.norm(mus[q] - mus[q[i]], axis=1))
            keep = np.array(keep); C[f'X{turn_}_{name}'] = (mus[keep], y[keep] - sn[j[keep]] * (.0035 - depth[keep])[:, None])
        trunk = Bend(C, [k for k in C if (k in legs or k.startswith('TOP_')) or k.startswith('X') and k.endswith('trunk')])
        arm = {S: Bend(C, [k for k in C if k.endswith(S) and not k.startswith('TOP') and (isarm(k) or k.startswith(('HUMERUS', 'SCAPULA', 'CLAVICLE', 'X')))]) for S in ('LEFT', 'RIGHT')}
    y = carry(x); ok = np.concatenate([np.full(len(m['pos']), m['system'] in ('muscular', 'arterial', 'venous', 'connective', 'nervous') or bool(SOFT.search(m['name']))) for m in l]); d, j = tree.query(y); depth = ((sp[j] - y) * sn[j]).sum(1); late = ok & (depth < .002) & (d < .04); y[late] -= sn[j[late]] * (.002 - depth[late])[:, None]; print('moved singly', late.sum(), 'of', len(y)); at = np.cumsum([0] + sizes); out = [{**m, 'pos': y[a:b]} for m, a, b in zip(l, at, at[1:])]; save('warped', out); print(len(out), 'pieces')
