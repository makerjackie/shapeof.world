"""python rooms.py parts/ out/ : the space the blood fills, room by room, from build.py's own steps (0.6 mm grid)"""
import sys, os, re, numpy as np
B0 = os.environ.get('HEART_B0', '../b0'); sys.path.insert(0, B0); src = open(B0 + '/build.py').read(); parts, out = sys.argv[1:3]; cwd = os.getcwd(); parts, out = os.path.abspath(parts), os.path.abspath(out)
head = src[:src.index('# Cut ends, so that')].replace('d, out = sys.argv[1:3]', f'd = {parts!r}'); exec(head)
sp = soft(pap, .8); q = lambda a: np.clip(np.round(np.clip(a, -30, 30) * 1000), -32000, 32000).astype(np.int16)
np.savez_compressed(out + '/rooms.npz', pap=q(sp), **{k: q(v) for k, v in rooms.items()}, **{'p_' + k: q(v) for k, v in pipes.items()}); print('saved')
