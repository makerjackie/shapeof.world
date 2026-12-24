"""Packs the figure and the rocks: positions in 14 bits, directions in 8, triangles as differences. pack.py work out"""
import gzip, json, os, sys, numpy as np
work, out = sys.argv[1], sys.argv[2]; head, body = [], b''
def order(tri):
    # Neighbours next to each other pack better.
    seen, new = {}, []
    for t in tri: new.append([seen.setdefault(int(i), len(seen)) for i in t])
    return np.array(new), np.array(sorted(seen, key=seen.get))
for short, name in (('figure', 'figure'), ('spire', 'moon_rock_05'), ('block', 'namaqualand_boulder_04'), ('slab', 'namaqualand_boulder_05'), ('crag', 'boulder_01'), ('lump', 'moon_rock_03')):
    a = np.load(f'{work}/{name}.npz'); tri, keep = order(a['tri'][np.lexsort((a['pos'][a['tri'][:, 0]][:, 0], a['pos'][a['tri'][:, 0]][:, 1].round(1)))]); pos, nor, mat = a['pos'][keep], a['nor'][keep], a['mat'][keep]
    low, size = pos.min(0), np.ptp(pos, 0).max(); q = np.round((pos - low) / size * 16383).astype('<u2'); d = np.round(nor * 127).astype('i1')
    raw = np.diff(tri.ravel(), prepend=0); zig = ((raw << 1) ^ (raw >> 31)).astype('<u2'); pd = np.diff(q.astype('i4'), axis=0, prepend=0); pz = ((pd << 1) ^ (pd >> 31)); pz = (pz & 65535).astype('<u2') if pz.max() < 65536 else None; assert pz is not None, short
    split = lambda x: (x & 255).astype('u1').tobytes() + (x >> 8).astype('u1').tobytes()
    head.append({'id': short, 'points': len(pos), 'corners': tri.size, 'low': [round(float(x), 5) for x in low], 'size': round(float(size), 5)}); body += split(pz.T.ravel()) + d.T.tobytes() + mat.astype('u1').tobytes() + split(zig)
h = json.dumps(head, separators=(',', ':')).encode(); raw = len(h).to_bytes(4, 'little') + h + body
open(f'{out}/things.bin', 'wb').write(gzip.compress(raw, 9, mtime=0)); print('things', os.path.getsize(f'{out}/things.bin'), h.decode())
