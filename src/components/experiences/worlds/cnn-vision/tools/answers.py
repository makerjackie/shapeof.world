"""Asks PyTorch what the shipped weights say about a few of our own drawings. model.test.ts compares the browser's answers with these.

  python answers.py --run <run.pt> --sheets <sheets.json> --out <world folder>/answers.json
"""
import argparse, base64, json, numpy as np, torch, torch.nn.functional as F
p = argparse.ArgumentParser(); p.add_argument('--run', required=True); p.add_argument('--sheets', required=True); p.add_argument('--out', required=True); a = p.parse_args()
run = torch.load(a.run, weights_only=False); parts = run['keep'][-1][1]; c, k3 = run['c'], run['k3']; sheets = json.load(open(a.sheets))
W = [torch.tensor(q.astype(np.float32) * s[:, None]) for q, s, _ in parts]; B = [torch.tensor(b) for _, _, b in parts]
x = torch.tensor(np.array([np.frombuffer(base64.b64decode(s), np.uint8) for s in sheets]).astype(np.float32) / 255).reshape(-1, 1, 28, 28)
one = F.relu(F.conv2d(x, W[0].reshape(c[0], 1, 5, 5), B[0], padding=2)); two = F.relu(F.conv2d(F.max_pool2d(one, 2), W[1].reshape(c[1], c[0], 5, 5), B[1], padding=2)); three = F.relu(F.conv2d(F.max_pool2d(two, 2), W[2].reshape(c[2], c[1], k3, k3), B[2], padding=k3 // 2)); sums = three.amax((2, 3)) @ W[3].T + B[3]
r = lambda t: [[round(float(v), 4) for v in row] for row in t]
json.dump({'torch': torch.__version__, 'right10k': run['keep'][-1][2], 'sheets': sheets, 'one': r(one.sum((2, 3))), 'two': r(two.sum((2, 3))), 'three': r(three.sum((2, 3))), 'sums': r(sums), 'shares': r(F.softmax(sums, 1))}, open(a.out, 'w'), separators=(',', ':'))
