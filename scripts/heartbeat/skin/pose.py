"""How the wall moves, as functions of a place in the resting heart: from build.py, plus the wringing that twists the tip against the base."""
import sys, os, pickle, numpy as np
from scipy import ndimage as nd
B0 = os.environ.get('HEART_B0', '../b0'); sys.path.insert(0, B0); import importlib.util
sp = importlib.util.spec_from_file_location('field6', B0 + '/field.py'); fld = importlib.util.module_from_spec(sp); sp.loader.exec_module(fld); globals().update({k: getattr(fld, k) for k in ('C', 'H', 'LO', 'N', 'at', 'signed', 'near') if hasattr(fld, k)})
src = open(B0 + '/build.py').read(); S1 = pickle.load(open(B0 + '/stage1.pkl', 'rb')); vz = np.load(B0 + '/voxels.npz'); shape = tuple(vz['shape']); bits = lambda k: np.unpackbits(vz[k])[:np.prod(shape)].reshape(shape).astype(bool)
cav = {k: bits(k) for k in ('lv', 'rv', 'ra', 'la')}
globals().update({k: S1[k] for k in ('mc', 'tc', 'apex', 'up', 'e1', 'e2', 'L', 'kl', 'kr', 'Re', 'Ro', 'gap', 'free', 'AC')}); nh, na = Re.shape
exec(src[src.index('short = 13.5'):src.index('def moved(')]); squeeze0 = squeeze
AT = {k: signed(nd.binary_closing(cav[k], iterations=1)) - 2 for k in ('ra', 'la')}
exec(src[src.index('def kick('):src.index("for k, n in dict(ra='right atrium', la")])
TWIST = np.radians([-11., 3.])   # tip and base, about the line from tip to base; seen from the tip the tip turns anticlockwise
def twist(h):
    u = np.clip(h / L, 0, 1); u = u * u * (3 - 2 * u); f = np.clip((h - L) / 55, 0, 1); return (TWIST[0] * (1 - u) + TWIST[1] * u) * (1 - f * f * (3 - 2 * f))
def squeeze(p, a=None, b=None):
    q = p - apex; d = squeeze0(p, kl, kr); t = twist(q @ up)[:, None]; g = q + d; k = up[None]; par = (g @ up)[:, None] * k
    return par + (g - par) * np.cos(t) + np.cross(k, g) * np.sin(t) - q
