"""MakeHuman base mesh and targets (CC0), read straight from their text files."""
import numpy as np, os, json, re
D = os.path.join(os.environ.get('QINGMING_WORK', 'work'), 'mhd', '')
_cache = {}
class Base: pass
def base():
    if 'b' in _cache: return _cache['b']
    V, UV, F, FT, G = [], [], [], [], []; groups = {}; g = None
    for l in open(D + '3dobjs/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): UV.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g = l.split()[1]; groups.setdefault(g, [])
        elif l.startswith('f '):
            p = [q.split('/') for q in l.split()[1:]]; F.append([int(q[0]) - 1 for q in p]); FT.append([int(q[1]) - 1 for q in p]); groups[g].append(len(F) - 1)
    b = Base(); b.v = np.array(V) * 0.1; b.uv = np.array(UV); b.f = F; b.ft = FT; b.g = groups; _cache['b'] = b; return b
def target(name):
    if name in _cache: return _cache[name]
    I, d = [], []
    for l in open(D + 'targets/' + name + '.target'):
        if l[0] == '#' or not l.strip(): continue
        p = l.split(); I.append(int(p[0])); d.append([float(x) for x in p[1:4]])
    r = (np.array(I, int), np.array(d).reshape(-1, 3) * 0.1); _cache[name] = r; return r
def morph(mix):
    v = base().v.copy()
    for k, w in mix.items():
        if not w: continue
        i, d = target(k); v[i] += d * w
    return v
def verts_of(group):
    b = base(); return sorted({i for f in b.g[group] for i in b.f[f]})
def person(sex='male', age='young', race='asian', muscle='averagemuscle', weight='averageweight', blend=None, extra=None):
    """age may be a dict of weights, e.g. {'young': .5, 'old': .5}"""
    ages = age if isinstance(age, dict) else {age: 1}; races = race if isinstance(race, dict) else {race: 1}; w8 = weight if isinstance(weight, dict) else {weight: 1}; mus = muscle if isinstance(muscle, dict) else {muscle: 1}
    m = {}
    for a, x in ages.items():
        for r, y in races.items(): m[f'macrodetails/{r}-{sex}-{a}'] = m.get(f'macrodetails/{r}-{sex}-{a}', 0) + x * y
        for w, z in w8.items():
            for u, q in mus.items(): k = f'macrodetails/universal-{sex}-{a}-{u}-{w}'; m[k] = m.get(k, 0) + x * z * q
    m.update(extra or {}); return m
def rig():
    s = json.load(open(D + 'rigs/default.mhskel')); w = json.load(open(D + 'rigs/default_weights.mhw')); return s, w['weights']
