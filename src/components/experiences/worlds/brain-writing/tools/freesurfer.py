"""Reads FreeSurfer files (surfaces, annotations, volumes) as plain untrusted bytes."""
import numpy as np, gzip, struct
def surf(path):
    b = open(path, 'rb').read(); assert b[:3] == b'\xff\xff\xfe'
    k = b.index(b'\n\n', 3) + 2; nv, nf = struct.unpack('>ii', b[k:k + 8]); k += 8; assert 0 < nv < 400000 and 0 < nf < 800000
    v = np.frombuffer(b, '>f4', nv * 3, k).reshape(-1, 3).astype(np.float64); f = np.frombuffer(b, '>i4', nf * 3, k + nv * 12).reshape(-1, 3).astype(np.int64); assert f.max() < nv
    return v, f
def annot(path):
    b = open(path, 'rb').read(); n, = struct.unpack('>i', b[:4]); d = np.frombuffer(b, '>i4', n * 2, 4).reshape(-1, 2); lab = np.zeros(n, np.int64); lab[d[:, 0]] = d[:, 1]
    k = 4 + n * 8; tag, ver = struct.unpack('>ii', b[k:k + 8]); k += 8; assert ver == -2
    mx, ln = struct.unpack('>ii', b[k:k + 8]); k += 8 + ln; num, = struct.unpack('>i', b[k:k + 4]); k += 4; names = {}
    for _ in range(num):
        i, ln = struct.unpack('>ii', b[k:k + 8]); k += 8; nm = b[k:k + ln].split(b'\0')[0].decode('ascii', 'replace'); k += ln; r, g, bl, a = struct.unpack('>iiii', b[k:k + 16]); k += 16; names[r + (g << 8) + (bl << 16)] = nm
    return lab, names
def mgz(path):
    b = gzip.open(path).read(); _, w, h, d, fr, ty, dof, good = struct.unpack('>iiiiiiih', b[:30]); assert 0 < w * h * d < 1 << 25
    if good: z = np.frombuffer(b, '>f4', 15, 30); size, m, c = z[:3], z[3:12].reshape(3, 3).T, z[12:15]
    dt = {0: '>u1', 1: '>i4', 3: '>f4', 4: '>i2'}[ty]; vol = np.frombuffer(b, dt, w * h * d, 284).reshape(d, h, w).transpose(2, 1, 0)
    return vol, size, m, c
def normals(v, f):
    a = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, f[:, k], a)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
