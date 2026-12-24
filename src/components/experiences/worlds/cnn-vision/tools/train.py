"""Trains the small network of the world cnn-vision on QMNIST and keeps snapshots along the way.

  python train.py --data <folder with the four qmnist .gz files> --out <folder> [--seed 1]

The pictures stay on this computer; only the weights go into the repository (see SOURCE.md).
"""
import argparse, gzip, json, math, os, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F

p = argparse.ArgumentParser(); p.add_argument('--data', required=True); p.add_argument('--out', required=True); p.add_argument('--seed', type=int, default=1)
p.add_argument('--epochs', type=int, default=24); p.add_argument('--c', type=int, nargs=3, default=[9, 16, 36]); p.add_argument('--k3', type=int, default=3); p.add_argument('--wd', type=float, default=5e-3); p.add_argument('--lr', type=float, default=4e-3); p.add_argument('--batch', type=int, default=64)
a = p.parse_args(); os.makedirs(a.out, exist_ok=True)
dev = 'mps' if torch.backends.mps.is_available() else 'cpu'

def idx(name):
    raw = gzip.open(os.path.join(a.data, name)).read(); kind, dims = raw[2], raw[3]; shape = [int.from_bytes(raw[4 + 4 * i:8 + 4 * i], 'big') for i in range(dims)]
    return np.frombuffer(raw, dtype={8: '>u1', 12: '>i4'}[kind], offset=4 + 4 * dims).reshape(shape)
def pair(part):
    x = idx(f'qmnist-{part}-images-idx3-ubyte.gz'); y = idx(f'qmnist-{part}-labels-idx2-int.gz')[:, 0]
    return torch.tensor(x.astype(np.float32) / 255)[:, None].to(dev), torch.tensor(y.astype(np.int64)).to(dev)
train_x, train_y = pair('train'); test_x, test_y = pair('test')

class Net(nn.Module):
    """Three rounds of looking at small patches, then one vote. A blank picture sets nothing off: every threshold is at or below zero."""
    def __init__(s, c, k3):
        super().__init__(); s.one = nn.Conv2d(1, c[0], 5, padding=2); s.two = nn.Conv2d(c[0], c[1], 5, padding=2); s.three = nn.Conv2d(c[1], c[2], k3, padding=k3 // 2); s.vote = nn.Linear(c[2], 10)
        for l in (s.one, s.two, s.three): nn.init.zeros_(l.bias)
    def forward(s, x):
        x = F.max_pool2d(F.relu(s.one(x)), 2); x = F.max_pool2d(F.relu(s.two(x)), 2); x = F.relu(s.three(x)); return s.vote(x.amax((2, 3)))
    def tidy(s):
        with torch.no_grad():
            for l in (s.one, s.two, s.three): l.bias.clamp_(max=0)

def bend(x):
    """The same digit, written a little differently: turned, slanted, bigger or smaller, off centre, thicker or thinner."""
    n = len(x); r = lambda lo, hi: torch.rand(n, device=dev) * (hi - lo) + lo
    t, k, sx = r(-0.22, 0.22), r(-0.25, 0.25), r(0.8, 1.42); sy = sx * r(0.88, 1.14); far = (sx - 0.75).clamp(0, 0.5)
    cos, sin = torch.cos(t), torch.sin(t)
    m = torch.stack([torch.stack([cos * sx, (k * cos - sin) * sy, r(-1, 1) * far], 1), torch.stack([sin * sx, (k * sin + cos) * sy, r(-1, 1) * far], 1)], 1)
    x = F.grid_sample(x, F.affine_grid(m, x.shape, align_corners=False), align_corners=False)
    fat = F.max_pool2d(x, 3, 1, 1); thin = -F.max_pool2d(-x, 3, 1, 1); w = r(-0.55, 0.8)[:, None, None, None]
    return torch.where(w > 0, x + (fat - x) * w, x + (thin - x) * -w).clamp(0, 1)

def squeeze(net):
    """Eight bits for each weight with one scale per detector, sixteen bits for nothing: what the browser downloads is what is tested."""
    out = []
    for l in (net.one, net.two, net.three, net.vote):
        w = l.weight.detach().float().cpu(); flat = w.reshape(len(w), -1); scale = flat.abs().amax(1).clamp(min=1e-8) / 127
        q = torch.round(flat / scale[:, None]).clamp(-127, 127); out.append((q.to(torch.int8).numpy(), scale.numpy().astype('<f4'), l.bias.detach().float().cpu().numpy().astype('<f4')))
    return out
def loaded(parts):
    net = Net(a.c, a.k3)
    with torch.no_grad():
        for l, (q, s, b) in zip((net.one, net.two, net.three, net.vote), parts): l.weight.copy_(torch.tensor(q.astype(np.float32) * s[:, None]).reshape(l.weight.shape)); l.bias.copy_(torch.tensor(b))
    return net.to(dev).eval()
def right(net, x, y):
    with torch.no_grad(): return sum((net(x[i:i + 2000]).argmax(1) == y[i:i + 2000]).sum().item() for i in range(0, len(x), 2000)) / len(x)

torch.manual_seed(a.seed); np.random.seed(a.seed)
net = Net(a.c, a.k3).to(dev); size = sum(v.numel() for v in net.parameters())
per = len(train_x) // a.batch; total = per * a.epochs
opt = torch.optim.AdamW(net.parameters(), lr=a.lr, weight_decay=a.wd)
rate = lambda i: min(1, (i + 1) / 60) * (0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * i / total)))
stops = sorted({0, 1, 3, 6, 12, 20, 27, 34, 42, 50, 60, 72, 86, 104, 125, 150, 190, 250, 350, 500, 800, 1400, 2600, 5000, 10000, total}); keep = []
def snap(seen):
    parts = squeeze(net); q = loaded(parts); keep.append((seen, parts, right(q, test_x[:10000], test_y[:10000])))
    print(f'{seen:>9} seen  {keep[-1][2]:.4f}', flush=True)
began = time.time(); snap(0); step = 0
for epoch in range(a.epochs):
    order = torch.randperm(len(train_x), device=dev)
    for i in range(per):
        for g in opt.param_groups: g['lr'] = a.lr * rate(step)
        pick = order[i * a.batch:(i + 1) * a.batch]; loss = F.cross_entropy(net(bend(train_x[pick])), train_y[pick])
        opt.zero_grad(); loss.backward(); opt.step(); net.tidy(); step += 1
        if step in stops: snap(step * a.batch)
last = loaded(keep[-1][1]); moved = bend(test_x)
print(json.dumps({'seed': a.seed, 'weights': size, 'seconds': round(time.time() - began), 'float10k': right(net, test_x[:10000], test_y[:10000]), 'test10k': right(last, test_x[:10000], test_y[:10000]), 'test60k': right(last, test_x, test_y), 'bent60k': right(last, moved, test_y)}))
torch.save({'c': a.c, 'k3': a.k3, 'keep': keep, 'size': size}, os.path.join(a.out, f'run-{a.seed}.pt'))
