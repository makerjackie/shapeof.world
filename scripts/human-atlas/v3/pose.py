# Stands her scanned skeleton (lying down in the scanner) up into the pose of her reference skin.
from pairs import *
B = bones('female'); A = np.load(D + '/cache/align-female.npz'); FIT = np.load(D + '/cache/fit-female.npz'); T = np.array([-.2475, -.864, .163]); F = np.diag([-1., 1, 1])
for b in ('HUMERUS', 'RADIUS', 'ULNA'): m = B[b + '_LEFT']; B[b + '_RIGHT'] = {**m, 'name': b + '_RIGHT', 'path': 'UPPER_EXTREMITY_RIGHT', 'pos': m['pos'] @ F, 'idx': m['idx'][:, ::-1], 'mirrored': True}
skin = [m for m in load('hra-female') if m['name'] == 'VH_F_skin'][0]
def fit(k): f = FIT[k][:12].reshape(3, 4); s = FIT[k][12]; return f[:, :3] / s, s, f[:, 3]
def toF(k, x): R, s, t = fit(k); return (x - t) @ R / s          # a point on the male bone, on hers (scanner frame)
def contact(P, Q, gap=.003):
    P, Q = np.asarray(P), np.asarray(Q); d, j = KD(Q).query(P); e, i = KD(P).query(Q); return P[d < d.min() + gap].mean(0), Q[e < e.min() + gap].mean(0)
mp = lambda k: male(PAIRS[k])['pos']
pose = {}                                                               # name -> (R, t) from the scanner frame
def put(k, R, at_own, at): pose[k] = (R, np.asarray(at) - R @ at_own)
def go(k, x): R, t = pose[k]; return np.asarray(x) @ R.T + t
for k, m in B.items():
    if k.startswith(('FEMUR', 'TIBIA', 'FIBULA', 'PATELLA')): pose[k] = (A[k][:, :3], A[k][:, 3])
    elif not m['path'].startswith(('UPPER', 'HAND', 'FOOT')): pose[k] = (np.eye(3), T)
CARP = ['CAPITATE', 'HAMATE', 'LUNATE', 'PISIFORM', 'SCAPHOID', 'TRAPEZIUM', 'TRAPEZOID', 'TRIQUETRUM']; TARS = ['CALCANEUS', 'CUBOID', 'NAVICULAR', 'MEDIAL_CUNEIFORM', 'INTERMEDIATE_CUNEIFORM', 'LATERAL_CUNEIFORM']
mean = lambda R: (lambda u: u[0] @ np.diag([1, 1, np.linalg.det(u[0] @ u[2])]) @ u[2])(np.linalg.svd(sum(R)))
JOINT = {}
for S, sg in (('LEFT', 1), ('RIGHT', -1)):
    n = lambda b: f'{b}_{S}'
    p, q = contact(B['STERNUM']['pos'], B[n('CLAVICLE')]['pos']); put(n('CLAVICLE'), fit(n('CLAVICLE'))[0], q, go('STERNUM', p + (q - p)))
    p, q = contact(B[n('CLAVICLE')]['pos'], B[n('SCAPULA')]['pos']); put(n('SCAPULA'), fit(n('SCAPULA'))[0], q, go(n('CLAVICLE'), p + (q - p)))
    # the arm hangs as in the male figure first, each bone in its own true size
    def follow(a, b, ma=None, mb=None):
        p, q = contact(ma if ma is not None else mp(a), mb if mb is not None else mp(b)); g = q - p; put(b, fit(b)[0], toF(b, q), go(a, toF(a, p)) + g); return go(a, toF(a, p))
    head = follow(n('SCAPULA'), n('HUMERUS')); h = go(n('HUMERUS'), B[n('HUMERUS')]['pos']); top = h[h[:, 1] > h[:, 1].max() - .05]
    for _ in range(3): ball = top[np.abs(np.linalg.norm(top - head, axis=1) - .02) < .012]; X = np.c_[2 * ball, np.ones(len(ball))]; c = np.linalg.lstsq(X, (ball ** 2).sum(1), rcond=None)[0][:3]; break
    elbow = follow(n('HUMERUS'), n('ULNA')); follow(n('HUMERUS'), n('RADIUS'))
    wrist = follow(n('RADIUS'), n('LUNATE')); RH = mean([fit(n(b))[0] for b in CARP] + [fit(f'METACARPAL_{i}_{S}')[0] for i in range(1, 6)]); pl = go(n('LUNATE'), B[n('LUNATE')]['pos']).mean(0)
    for b in CARP + [f'METACARPAL_{i}' for i in range(1, 6)]: put(n(b), RH, B[n('LUNATE')]['pos'].mean(0), pl)
    JOINT[S] = [c, elbow, wrist]; print(S, 'shoulder', np.round(c, 3), 'elbow', np.round(elbow, 3), 'wrist', np.round(wrist, 3), 'upper', round(np.linalg.norm(elbow - c), 3), 'fore', round(np.linalg.norm(wrist - elbow), 3))
    # foot: her own bones, the ankle bent from lying (toes stretched) to standing
    p, q = contact(B[n('TIBIA')]['pos'], B[n('TALUS')]['pos']); RF = mean([fit(n(b))[0] for b in TARS + ['TALUS']] + [fit(f'METATARSAL_{i}_{S}')[0] for i in range(1, 6)])
    for b in TARS + ['TALUS'] + [f'METATARSAL_{i}' for i in range(1, 6)]: put(n(b), RF, q, go(n('TIBIA'), q))
np.save(D + '/cache/joints.npy', np.array([JOINT['LEFT'], JOINT['RIGHT']]))
def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); c = np.cross(a, b); return turn(c, np.arctan2(np.linalg.norm(c), a @ b)) if np.linalg.norm(c) > 1e-9 else np.eye(3)
def swing(names, R, about):
    for k in names: r, t = pose[k]; pose[k] = (R @ r, R @ (t - about) + about)
sk = skin['pos']; EXTRA = []
# measured on the skin: wrist, then the tips and bases of thumb, index, middle, ring, little finger
HAND = {'LEFT': ([.355, .108, -.043], [[.454, .065, .020], [.470, -.014, .008], [.446, -.050, .003], [.417, -.062, -.004], [.382, -.042, -.008]], [.448, .013, -.012], [.382, -.007, -.024]),
        'RIGHT': ([-.353, .116, -.047], [[-.469, .063, .021], [-.483, -.015, .007], [-.459, -.051, .004], [-.429, -.061, -.003], [-.398, -.043, -.008]], [-.461, .013, -.012], [-.396, -.008, -.025])}
for S, sg in (('LEFT', 1), ('RIGHT', -1)):
    n = lambda b: f'{b}_{S}'; W, tips, i0, l0 = [np.array(x) for x in HAND[S]]; sh, el, wr = JOINT[S]; arm = [n(b) for b in ('HUMERUS', 'RADIUS', 'ULNA')] + [n(b) for b in CARP] + [f'METACARPAL_{i}_{S}' for i in range(1, 6)]
    swing(arm, between(wr - sh, W - sh), sh); ax = (W - sh) / np.linalg.norm(W - sh); headof = lambda i: (lambda q: q[np.argsort(-((q - go(n('LUNATE'), B[n('LUNATE')]['pos']).mean(0)) @ ax))[:40]].mean(0))(go(f'METACARPAL_{i}_{S}', B[f'METACARPAL_{i}_{S}']['pos']))
    u, v = headof(5) - headof(2), l0 - i0; u -= ax * (u @ ax); v -= ax * (v @ ax); tw = np.arctan2(np.cross(u, v) @ ax, u @ v); print(S, 'arm swung', round(np.degrees(np.arccos(((wr - sh) @ (W - sh)) / np.linalg.norm(wr - sh) / np.linalg.norm(W - sh)))), 'twisted', round(np.degrees(tw)))
    swing(arm, turn(ax, tw), sh); e1 = sh + turn(ax, tw) @ between(wr - sh, W - sh) @ (el - sh); w1 = sh + between(wr - sh, W - sh) @ (wr - sh)
    # shoulder and elbow give a little until the arm bones lie well inside the skin
    from scipy.optimize import minimize
    sn = normals(sk, skin['idx']); tree = KD(sk); deep = lambda x: (lambda d, j: ((sk[j] - x) * sn[j]).sum(1))(*tree.query(x)); low = arm[1:]; hu = go(arm[0], B[arm[0]]['pos'])[::7]; fo = np.vstack([go(k, B[k]['pos'])[::7] for k in arm[1:3]])
    hinge = lambda: np.cross(e1 - sh, w1 - e1) / np.linalg.norm(np.cross(e1 - sh, w1 - e1)); hx = hinge(); X = np.eye(3)
    def act(v): R = turn(X[0], v[0]) @ turn(X[1], v[1]) @ turn(ax, v[2]); H = turn(hx, v[3]); return R, H, (lambda x: (x - sh) @ R.T + sh), (lambda x: (((x - e1) @ H.T + e1) - sh) @ R.T + sh)
    def cost(v): R, H, f, g = act(v); a, b = deep(f(hu)), deep(g(fo)); return (np.maximum(0, .012 - a) ** 2).mean() * 1e6 + (np.maximum(0, .007 - b) ** 2).mean() * 1e6 + ((g(w1[None])[0] - W) ** 2).sum() / .008 ** 2 + (v[2] / .22) ** 2 + (v[3] / .5) ** 2
    r = min((minimize(cost, [a0, b0, .03, c0], method='Nelder-Mead', options={'maxiter': 900, 'xatol': 1e-4, 'initial_simplex': np.array([[a0, b0, .03, c0]] + [np.array([a0, b0, .03, c0]) + d for d in np.eye(4) * .12])}) for a0, b0, c0 in ((0, 0, 0), (.15, .15, .2), (-.15, .15, -.2), (.15, -.15, -.2), (-.15, -.15, .2))), key=lambda q: q.fun); R, H, f, g = act(r.x); print('  arm', np.round(np.degrees(r.x)), round(cost([0] * 4), 1), '->', round(r.fun, 1)); e0 = e1.copy(); swing(low, H, e0); swing(arm, R, sh); e1, w1 = f(e1[None])[0], g(w1[None])[0]
    print('  elbow', np.round(e1, 3), 'wrist', np.round(w1, 3), 'skin wrist', W)
    # the hand turns in the wrist so that the middle finger points along the skin's
    hand = [n(b) for b in CARP] + [f'METACARPAL_{i}_{S}' for i in range(1, 6)]; swing(hand, between(headof(3) - w1, tips[2] - w1), w1)
    a3 = (tips[2] - w1) / np.linalg.norm(tips[2] - w1); u, v = headof(5) - headof(2), l0 - i0; u -= a3 * (u @ a3); v -= a3 * (v @ a3); tw = np.arctan2(np.cross(u, v) @ a3, u @ v); print('  palm turned', round(np.degrees(tw))); 
    # palm up or down is the spoke turning about the elbow bone, and the hand goes with it
    ru, uu = go(n('RADIUS'), B[n('RADIUS')]['pos']), go(n('ULNA'), B[n('ULNA')]['pos']); fa = (w1 - e1) / np.linalg.norm(w1 - e1); p0, p1 = ru[(ru @ fa) < (ru @ fa).min() + .012].mean(0), uu[(uu @ fa) > (uu @ fa).max() - .012].mean(0); ro = (p1 - p0) / np.linalg.norm(p1 - p0); swing([n('RADIUS')] + hand, turn(ro, tw), p1); w2 = turn(ro, tw) @ (w1 - p1) + p1
    G = between(w2 - e1, W - e1); swing(low, G, e1); w1 = e1 + G @ (w2 - e1); swing(hand, between(headof(3) - w1, tips[2] - w1), w1)
    RH = pose[f'METACARPAL_3_{S}'][0]
    for i in range(1, 6):
        names = PAIRS[f'PHALANGE_HAND_{i}_{S}']; mc = f'METACARPAL_{i}_{S}'; p, q = contact(mp(mc), MALE[names[0].lower()]['pos']); s = 1 / FIT[f'PHALANGE_HAND_{i}_{S}'][12]; base = go(mc, toF(mc, p)); block = [MALE[x.lower()]['pos'] for x in names]
        # the metacarpals keep her own scan's spread; thumb and little finger then turn towards the skin's
        R = RH @ mean([fit(b)[0].T for b in hand]) if False else None
        Rm = pose[mc][0] @ fit(mc)[0].T; tip = block[-1][np.argmax(np.linalg.norm(block[-1] - q, axis=1))]; way = Rm @ (tip - q) * s; goal = tips[i - 1] - base; L = np.linalg.norm(goal) - .006; R = between(way, goal) @ Rm; k = L / np.linalg.norm(way); print('   finger', i, 'length wanted / own', round(k, 2), 'bent', round(np.degrees(np.arccos(way @ goal / np.linalg.norm(way) / np.linalg.norm(goal)))))
        k = np.clip(k, .88, 1.12)
        for x, b in zip(names, block): EXTRA.append({'name': x, 'path': 'PHALANX', 'pos': (b - q) @ R.T * s * k + base + R @ (q - p) * s, 'idx': MALE[x.lower()]['idx'], 'from': 'male'})
    # foot
    foot = [n(b) for b in TARS + ['TALUS']] + [f'METATARSAL_{i}_{S}' for i in range(1, 6)]; f = sk[(sk[:, 1] < -.735) & (sk[:, 0] * sg > 0)]; g = f[:, [0, 2]] - f[:, [0, 2]].mean(0); d = np.linalg.eigh(g.T @ g)[1][:, 1]; d = d * np.sign(d[1]); ank = go(n('TALUS'), B[n('TALUS')]['pos']).mean(0)
    far = lambda k: go(k, B[k]['pos']).mean(0); h = (far(f'METATARSAL_2_{S}') + far(f'METATARSAL_3_{S}')) / 2 - far(n('CALCANEUS')); h = h[[0, 2]]; yaw = np.arctan2(d[0], d[1]) - np.arctan2(h[0], h[1]); swing(foot, turn([0, 1, 0], yaw), ank); print('  foot yaw', round(np.degrees(yaw)), 'skin heel..toe', np.round(f.min(0), 3), np.round(f.max(0), 3))
    low = min(go(k, B[k]['pos'])[:, 1].min() for k in foot); print('  lowest foot bone', round(low, 3), 'sole', round(f[:, 1].min(), 3))
    for i in range(1, 6):
        names = PAIRS[f'PHALANGE_FOOT_{i}_{S}']; mt = f'METATARSAL_{i}_{S}'; p, q = contact(mp(mt), MALE[names[0].lower()]['pos']); s = 1 / FIT[f'PHALANGE_FOOT_{i}_{S}'][12]; R = pose[mt][0] @ fit(mt)[0].T; base = go(mt, toF(mt, p))
        for x in names: EXTRA.append({'name': x, 'path': 'PHALANX', 'pos': (MALE[x.lower()]['pos'] - q) @ R.T * s + base + R @ (q - p) * s, 'idx': MALE[x.lower()]['idx'], 'from': 'male'})
# feet: a small turn and shift so that everything lies under the skin; the toes may lift a little more
from scipy.optimize import minimize
sn = normals(sk, skin['idx']); tree = KD(sk)
def deep(x): d, j = tree.query(x); return ((sk[j] - x) * sn[j]).sum(1)      # metres under the skin
print('skin turned outwards', np.mean(((sk - sk.mean(0)) * sn).sum(1) > 0))
for S in ('LEFT', 'RIGHT'):
    foot = [f'{b}_{S}' for b in TARS + ['TALUS']] + [f'METATARSAL_{i}_{S}' for i in range(1, 6)]; toes = [e for e in EXTRA if f' {S.lower()} ' in e['name'] and 'toe' in e['name']]; ank = go(f'TALUS_{S}', B[f'TALUS_{S}']['pos']).mean(0)
    A0 = np.vstack([go(k, B[k]['pos'])[::9] for k in foot]); T0 = np.vstack([e['pos'][::9] for e in toes]); ball = np.vstack([go(f'METATARSAL_{i}_{S}', B[f'METATARSAL_{i}_{S}']['pos']) for i in range(1, 6)]); ball = ball[np.argsort(-ball[:, 2])[:300]].mean(0)
    fwd = ball - ank; fwd[1] = 0; fwd /= np.linalg.norm(fwd); side = np.cross([0, 1, 0], fwd)
    def move(v): R = turn([0, 1, 0], v[0]) @ turn(side, -v[1]); sh = np.array([0, v[2], 0]) + fwd * v[3]; Q = turn(side, -v[4]); return (lambda x: (x - ank) @ R.T + ank + sh), (lambda x: (((x - ball) * v[5]) @ Q.T + ball - ank) @ R.T + ank + sh)
    def cost(v): f, g = move(v); a, b = deep(f(A0)), deep(g(T0)); need = lambda d, w: np.maximum(0, w - d) ** 2; return (need(a, .004).mean() + need(b, .0035).mean()) * 1e6 + (v[0] / .3) ** 2 + (v[1] / .2) ** 2 + ((v[2] / .006) ** 2 + (v[3] / .008) ** 2) + (v[4] / .5) ** 2 + ((1 - v[5]) / .12) ** 2
    r = minimize(cost, [0, .05, 0, -.002, .1, .97], method='Nelder-Mead', options={'maxiter': 500, 'xatol': 1e-4}); f, g = move(r.x); print(S, 'foot', np.round(r.x, 3), 'cost', round(cost([0, 0, 0, 0, 0, 1.]), 1), '->', round(r.fun, 1), 'out by', round(-deep(np.vstack([f(A0), g(T0)])).min() * 1000, 1), 'mm')
    R = turn([0, 1, 0], r.x[0]) @ turn(side, -r.x[1]); sh = np.array([0, r.x[2], 0]) + fwd * r.x[3]
    for k in foot: a, t = pose[k]; pose[k] = (R @ a, R @ (t - ank) + ank + sh)
    for e in toes: e['pos'] = g(e['pos'])
# hands: the same, first the palm as one, then each finger about its knuckle and with a bend in its middle joint
for S in ('LEFT', 'RIGHT'):
    hand = [f'{b}_{S}' for b in CARP] + [f'METACARPAL_{i}_{S}' for i in range(1, 6)]; w = go(f'LUNATE_{S}', B[f'LUNATE_{S}']['pos']).mean(0); m3 = go(f'METACARPAL_3_{S}', B[f'METACARPAL_3_{S}']['pos']).mean(0); ax = (m3 - w) / np.linalg.norm(m3 - w)
    fingers = [[e for e in EXTRA if e['name'] in PAIRS[f'PHALANGE_HAND_{i}_{S}']] for i in range(1, 6)]; X0 = np.vstack([go(k, B[k]['pos'])[::9] for k in hand if '_1_' not in k and 'TRAPEZIUM' not in k]); F0 = np.vstack([e['pos'][::12] for f in fingers[1:] for e in f])
    e1 = np.cross(ax, [0, 1, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    def move(v): R = turn(ax, v[0]) @ turn(e1, v[1]) @ turn(e2, v[2]); sh = ax * v[3] + e1 * v[4] + e2 * v[5]; return R, w + sh - R @ w
    def cost(v): R, t = move(v); a, b = deep(X0 @ R.T + t), deep(F0 @ R.T + t); return (np.maximum(0, .0045 - a) ** 2).mean() * 1e6 + (np.maximum(0, .003 - b) ** 2).mean() * 4e5 + (v[0] / .5) ** 2 + (v[1] / .35) ** 2 + (v[2] / .35) ** 2 + (np.array(v[3:]) ** 2).sum() / .005 ** 2
    r = minimize(cost, [.05, .05, .05, .001, .001, .001], method='Nelder-Mead', options={'maxiter': 900, 'xatol': 1e-4}); R, t = move(r.x); print(S, 'palm', np.round(r.x, 3), round(cost([0] * 6), 1), '->', round(r.fun, 1))
    for k in hand: a, b = pose[k]; pose[k] = (R @ a, R @ b + t)
    for f in fingers:
        for e in f: e['pos'] = e['pos'] @ R.T + t
    tips = [R @ x + t if False else np.array(x) for x in HAND[S][1]]
    for i, f in enumerate(fingers):
        mc = f'METACARPAL_{i + 1}_{S}'; k0, q0 = contact(go(mc, B[mc]['pos']), f[0]['pos']); j1 = contact(f[0]['pos'], f[1]['pos'])[0]; P = [e['pos'][::6] for e in f]; tip = f[-1]['pos'][np.argmax(np.linalg.norm(f[-1]['pos'] - q0, axis=1))]; d = (tip - q0) / np.linalg.norm(tip - q0); a1 = np.cross(d, e2); a1 /= np.linalg.norm(a1); a2 = np.cross(d, a1)
        # the thumb also turns in its own root joint, together with its metacarpal
        root = i == 0; mcp = go(mc, B[mc]['pos'])[::6]; c0 = contact(go(f'TRAPEZIUM_{S}', B[f'TRAPEZIUM_{S}']['pos']), go(mc, B[mc]['pos']))[1]
        def act(v):
            A = turn(a1, v[0]) @ turn(a2, v[1]); Q = turn(a1, v[2]); Z = turn(a1, v[4]) @ turn(a2, v[5]) @ turn(d, v[6]) if root else np.eye(3)
            base = lambda x: (x - c0) @ Z.T + c0; first = lambda x: base(((x - q0) * v[3]) @ A.T + q0); return base, first, lambda x: first((x - j1) @ Q.T + j1)
        def cost(v):
            b, g, h = act(v); x = np.vstack([g(P[0])] + [h(p) for p in P[1:]]); c = (np.maximum(0, .003 - deep(x)) ** 2).mean() * 1e6 + ((h(tip[None])[0] - tips[i]) ** 2).sum() / .006 ** 2 * .6 + (v[0] / .6) ** 2 + (v[1] / .5) ** 2 + (v[2] / .5) ** 2 + ((v[3] - 1) / .1) ** 2
            return c + ((np.maximum(0, .0035 - deep(b(mcp))) ** 2).mean() * 1e6 + (v[4] / .5) ** 2 + (v[5] / .5) ** 2 + (v[6] / .8) ** 2 if root else 0)
        r = minimize(cost, [.05, .05, .05, 1.] + ([.05, .05, .05] if root else []), method='Nelder-Mead', options={'maxiter': 1500, 'xatol': 1e-4, 'adaptive': True}); b, g, h = act(r.x); f[0]['pos'] = g(f[0]['pos'])
        for e in f[1:]: e['pos'] = h(e['pos'])
        if root: Z = turn(a1, r.x[4]) @ turn(a2, r.x[5]) @ turn(d, r.x[6]); a, t0 = pose[mc]; pose[mc] = (Z @ a, Z @ (t0 - c0) + c0)
        print('   finger', i + 1, np.round(r.x, 2), 'rest', round(r.fun, 1))
out = [{**m, 'pos': go(k, m['pos'])} for k, m in B.items() if k in pose] + EXTRA
for m in out:
    d = deep(m['pos'])
    if d.min() < .0015: print(f"  {m['name']}: {(d < 0).mean() * 100:.0f}% outside, up to {-d.min() * 1000:.1f} mm")
save('pose2', out); np.savez(D + '/cache/pose2.npz', **{k: np.hstack([R, t[:, None]]) for k, (R, t) in pose.items()})
