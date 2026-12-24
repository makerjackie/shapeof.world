"""Asks what each detector of the trained network answers to: straight strokes, bends, corners, ends, crossings.

  python look_inside.py --run runs/run-1.pt [--picture out.png]
"""
import argparse, json, math, numpy as np, torch, torch.nn.functional as F
p = argparse.ArgumentParser(); p.add_argument('--run', required=True); p.add_argument('--picture'); a = p.parse_args()
run = torch.load(a.run, weights_only=False); parts = run['keep'][-1][1]; c, k3 = run['c'], run['k3']
W = [torch.tensor(q.astype(np.float32) * s[:, None]) for q, s, _ in parts]; B = [torch.tensor(b) for _, _, b in parts]
W1, W2, W3 = W[0].reshape(c[0], 1, 5, 5), W[1].reshape(c[1], c[0], 5, 5), W[2].reshape(c[2], c[1], k3, k3)
def run_all(x):
    one = F.relu(F.conv2d(x, W1, B[0], padding=2)); two = F.relu(F.conv2d(F.max_pool2d(one, 2), W2, B[1], padding=2)); three = F.relu(F.conv2d(F.max_pool2d(two, 2), W3, B[2], padding=k3 // 2)); return one, two, three
ys, xs = np.mgrid[0:28, 0:28] + 0.5
def draw(lines, pen):
    d = np.full((28, 28), 99.0)
    for x0, y0, x1, y1 in lines:
        dx, dy = x1 - x0, y1 - y0; t = np.clip(((xs - x0) * dx + (ys - y0) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1); d = np.minimum(d, np.hypot(xs - x0 - t * dx, ys - y0 - t * dy))
    return np.clip((pen + 0.55 - d) / 1.1, 0, 1)
kinds = {k: [] for k in ('straight', 'bend', 'corner', 'end', 'junction')}
for pen in (1.1, 1.5, 1.9):
    for ang in np.arange(0, 360, 15):
        r = math.radians(ang); ux, uy = math.cos(r), math.sin(r)
        for off in (-0.5, 0, 0.5, 1):
            cx, cy = 14 - uy * off, 14 + ux * off; ray = lambda t, long=30: (cx, cy, cx + long * math.cos(t), cy + long * math.sin(t))
            if ang < 180: kinds['straight'].append(draw([(cx - 30 * ux, cy - 30 * uy, cx + 30 * ux, cy + 30 * uy)], pen))
            kinds['end'].append(draw([ray(r)], pen))
            for open_ in (45, 70, 90, 120): kinds['corner'].append(draw([ray(r), ray(r + math.radians(open_))], pen))
            kinds['junction'].append(draw([ray(r), ray(r + math.pi), ray(r + math.pi / 2)], pen))
            for R in (3, 4.5, 6.5):
                mx, my = cx - R * ux, cy - R * uy; ts = np.linspace(r - 1.5, r + 1.5, 14); pts = [(mx + R * math.cos(t), my + R * math.sin(t)) for t in ts]; kinds['bend'].append(draw([(*p0, *p1) for p0, p1 in zip(pts, pts[1:])], pen))
best = []
for name, pics in kinds.items():
    acts = run_all(torch.tensor(np.array(pics), dtype=torch.float32)[:, None]); m = 7 # away from the rim
    best.append([acts[0][:, :, m:-m, m:-m].amax((0, 2, 3)), acts[1][:, :, 4:-4, 4:-4].amax((0, 2, 3)), acts[2][:, :, 2:-2, 2:-2].amax((0, 2, 3))])
names = list(kinds); summary = {}
for layer in range(3):
    t = torch.stack([b[layer] for b in best]); alive = t.amax(0) > 1e-3; winners = t.argmax(0); more = t[1:].amax(0) / t[0].clamp(min=1e-3)
    summary[f'layer {layer + 1}'] = {'detectors': int(len(winners)), 'silent on all stimuli': int((~alive).sum()), 'strongest for': {n: int(((winners == i) & alive).sum()) for i, n in enumerate(names)}, 'a bend, corner, end or junction beats every straight stroke by a fifth': int(((more > 1.2) & alive).sum()), 'by half': int(((more > 1.5) & alive).sum())}
k = W1[:, 0].numpy(); g = np.arange(5) - 2.0
for i, w in enumerate(k):
    gx, gy = float((w * g[None]).sum()), float((w * g[:, None]).sum()); even = (w + w[::-1, ::-1]) / 2; odd = (w - w[::-1, ::-1]) / 2
    # Turn test: how much the answer to a long straight step depends on its direction.
    out = [];
    for ang in range(0, 360, 15):
        r = math.radians(ang); gg = np.array([[1.0 if x * math.cos(r) + y * math.sin(r) > 0 else 0.5 if abs(x * math.cos(r) + y * math.sin(r)) < 1e-9 else 0.0 for x in g] for y in g]); out.append(max(0, float((w * gg).sum() + B[0][i])))
    out = np.array(out); print(f'first {i}: step towards {math.degrees(math.atan2(gy, gx)):6.0f} deg, one-sided {np.linalg.norm(odd) / np.linalg.norm(w):.2f}, bias {float(B[0][i]):.2f}, best {out.max():.2f} at {out.argmax() * 15}, worst {out.min():.2f}, mean {out.mean():.2f}')
print(json.dumps(summary, indent=1))
if a.picture:
    from PIL import Image
    rows = []; m = np.abs(k).max(); tile = lambda w: np.kron(np.clip(w / m * 127 + 128, 0, 255).astype(np.uint8), np.ones((16, 16), np.uint8))
    Image.fromarray(np.concatenate([np.pad(tile(w), 4) for w in k], 1)).save(a.picture)
