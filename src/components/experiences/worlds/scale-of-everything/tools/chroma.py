"""Chromatin, one nucleosome and its DNA, atom by atom. One unit is 10 nanometres.
   blender -b -P chroma.py -- far|near|atoms OUT RES SAMPLES SIZE_NM[,...]"""
import bpy, sys, math, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
part, out, res, samples, sizes = sys.argv[sys.argv.index('--') + 1:][:5]; res, samples = int(res), int(samples); sizes = [float(s) for s in sizes.split(',')]
os.makedirs(out, exist_ok=True); clean(); setup(samples, exposure=.45); D = np.load('chroma.npz'); U = .1; g = np.random.default_rng(3)
sun(277.3, 44, 3.4, (1.0, .84, .66), 6); sky((.50, .42, .80), (.62, .40, .62), (.05, .03, .09), strength=.55)
COL = np.array([(.92, .40, .085), (.96, .78, .46), (.215, .105, .47), (.40, .20, .60), (.15, .15, .50), (.27, .27, .64)]); FOG = (.020, .010, .040)
def deep(name, lam, col=None, tint=None, rough=.42, sss=.12):
    """The deeper it lies, the more it sinks into the violet dark."""
    m = Mat(name); z = m.n('SeparateXYZ', [m.n('NewGeometry').outputs['Position']]).outputs[2]; f = m.math('SUBTRACT', 1., m.math('EXPONENT', m.math('DIVIDE', m.math('MINIMUM', z, 0.), lam))); c = col if col is not None else m.attr('col').outputs['Color']
    r = m.n('ObjectInfo').outputs['Random']; c = m.mix(1., c, m.ramp(r, (0, .78), (1, 1.18)), 'MULTIPLY'); p = m.principled(Base_Color=c, Roughness=rough, Specular_IOR_Level=.4, Subsurface_Weight=sss, Subsurface_Radius=(.05, .03, .04), Subsurface_Scale=1.); return m.done(m.n('MixShader', [f, p, m.n('Emission', [FOG, 1.])]))
def back(z): m = Mat('dark'); w = 1000; mesh('dark', [(-w, -w, z), (w, -w, z), (w, w, z), (-w, w, z)], [(0, 1, 2, 3)], m.done(m.n('Emission', [FOG, 1.])))
beads = hidden('beads'); bpy.context.scene.collection.children.link(beads); P, E, ctr = D['pts'] * U, D['eul'], D['ctr'] * U
if part == 'far':
    cen = D['ctr']; o = mesh('one', (D['lv'] - cen) * U, D['lf'], deep('surface', 8.), attrs={'col': COL[D['lc']]}, coll=beads); o.location = (0, 0, -900); v, f = D['lv'], D['lf']
    if np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() < 0: o.data.flip_normals()
    keep = np.abs(P[:, :2]).max(1) < max(sizes) * U * .5 + 3; P, E = np.r_[[ctr], P[keep]], np.r_[[[0, 0, 0]], E[keep]]; scatter('crowd', beads, P, E, np.ones(len(P)), np.zeros(len(P), int)); print('beads', len(P)); back(-22.5); lo, hi = -22., 1.
else:
    solid = deep('surface', 5.); v, f, c = D['sv'] if part == 'near' else D['sv'], D['sf'], D['sc']; atoms = part == 'atoms'
    cen = D['ctr']; o = mesh('one', (v - cen) * U, f[:, ::-1] if False else f, solid, attrs={'col': COL[c]}, coll=beads); o.location = (0, 0, -900)
    vol = np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum()
    if vol < 0: o.data.flip_normals()
    keep = np.abs(P[:, :2]).max(1) < max(sizes) * U * .5 + 1.5; P, E = P[keep], E[keep]
    if not atoms: P, E = np.r_[[ctr], P], np.r_[[[0, 0, 0]], E]
    scatter('crowd', beads, P, E, np.ones(len(P)), np.zeros(len(P), int)); print('nucleosomes', len(P))
    if atoms:
        balls = hidden('balls'); bpy.context.scene.collection.children.link(balls); b, bf = ball(40, 26) ; k = 0; tint = np.array([(1., 1., 1.), (.60, .80, 1.5), (1.18, .72, .72), (1.10, 1.25, .60), (1.2, 1.2, .5)]); R = [.170, .155, .152, .180, .18]; A, cl, el = D['atoms'], D['cls'], D['el']; idx = np.zeros(len(A), int)
        for q in range(6):
            for e in range(5): c = COL[q] * tint[e]; c = c * (.92 if e else 1); o = mesh(f'b{k:02d}', b * R[e] * U * .97, bf, deep(f'a{k}', 1.6, tuple(np.clip(c, 0, 1)), rough=.36, sss=.2), coll=balls); o.location = (0, 0, -900); idx[(cl == q) & (el == e)] = k; k += 1
        scatter('atoms', balls, A * U, np.zeros((len(A), 3)), np.ones(len(A)), idx)
    back(-14); lo, hi = (-6., .6) if not atoms else (-1.2, .12)
for s in sizes: f = f'{out}/chroma-{s:g}'; shot(f + '.png', res, s * U, z=60, clip=(.01, 900)); height(f + '-z.png', res // 2, s * U, lo, hi, z=60, clip=(.01, 900))
