"""The 32 bones every figure shares, taken from the base mesh's own joints."""
import numpy as np, mh
NAMES = ['pelvis', 'belly', 'chest', 'neck', 'head', 'jaw', 'lids', 'clavL', 'clavR', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'fingL', 'fingR', 'tipL', 'tipR', 'thumbL', 'thumbR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'sleeveL', 'sleeveR', 'tail', 'propA', 'propB']
IX = {n: i for i, n in enumerate(NAMES)}
def bone_map():
    m = {}
    def put(to, *names):
        for n in names: m[n] = to
    put('pelvis', 'root', 'pelvis.L', 'pelvis.R', 'spine05'); put('belly', 'spine04', 'spine03'); put('chest', 'spine02', 'spine01', 'breast.L', 'breast.R'); put('neck', 'neck01', 'neck02', 'neck03')
    s, _ = mh.rig(); par = {k: b['parent'] for k, b in s['bones'].items()}
    for n in s['bones']:
        q, up = n, set()
        while q: up.add(q); q = par[q]
        if n in m: continue
        if n.startswith('orbicularis03'): m[n] = 'lids'
        elif 'jaw' in up: m[n] = 'jaw'
        elif 'head' in up: m[n] = 'head'
        else:
            S = n[-1]
            if n.startswith(('clavicle', 'shoulder')): m[n] = 'clav' + S
            elif n.startswith('upperarm'): m[n] = 'arm' + S
            elif n.startswith('lowerarm'): m[n] = 'fore' + S
            elif n.startswith(('wrist', 'metacarpal')): m[n] = 'hand' + S
            elif n.startswith('finger1'): m[n] = 'thumb' + S
            elif n.startswith('finger'): m[n] = ('fing' if n[7:9] == '-1' else 'tip') + S
            elif n.startswith('upperleg'): m[n] = 'thigh' + S
            elif n.startswith('lowerleg'): m[n] = 'shin' + S
            else: m[n] = 'foot' + S
    return m
def weights():
    """19158 x 32"""
    _, w = mh.rig(); m = bone_map(); W = np.zeros((len(mh.base().v), 32))
    for n, l in w.items():
        for i, x in l: W[i, IX[m[n]]] += x
    s = W.sum(1); W[s > 0] /= s[s > 0][:, None]; return W
def joints(v):
    s, _ = mh.rig(); J = {k: v[i].mean(0) for k, i in s['joints'].items()}; B = s['bones']; h = lambda n: J[B[n]['head']]; t = lambda n: J[B[n]['tail']]
    P = np.zeros((32, 3)); P[0] = t('root'); P[1] = h('spine04'); P[2] = h('spine02'); P[3] = h('neck01'); P[4] = h('head'); P[5] = h('jaw'); P[6] = (h('eye.L') + h('eye.R')) / 2
    for k, S in enumerate('LR'):
        f1 = np.mean([h(f'finger{i}-1.{S}') for i in (2, 3, 4, 5)], 0); f2 = np.mean([h(f'finger{i}-2.{S}') for i in (2, 3, 4, 5)], 0)
        for n, p in [('clav', h('clavicle.' + S)), ('arm', h('upperarm01.' + S)), ('fore', h('lowerarm01.' + S)), ('hand', h('wrist.' + S)), ('fing', f1), ('tip', f2), ('thumb', h('finger1-1.' + S)), ('thigh', h('upperleg01.' + S)), ('shin', h('lowerleg01.' + S)), ('foot', h('foot.' + S)), ('sleeve', h('lowerarm01.' + S))]: P[IX[n + S]] = p
    P[29] = P[4]; tips = {'fingerL': t('finger3-3.L'), 'fingerR': t('finger3-3.R'), 'toeL': t('toe2-3.L'), 'toeR': t('toe2-3.R'), 'thumbL': t('finger1-3.L'), 'thumbR': t('finger1-3.R')}
    return P, tips, J
