"""Writes the weights the browser loads, and a sheet of numbers that the test compares the browser's answers with.

  python pack.py --run <runs/run-1.pt> --out <world folder>/art
"""
import argparse, os, struct, numpy as np, torch
p = argparse.ArgumentParser(); p.add_argument('--run', required=True); p.add_argument('--out', required=True); a = p.parse_args()
run = torch.load(a.run, weights_only=False); os.makedirs(a.out, exist_ok=True)
def net(parts):
    head = b''.join(struct.pack('<ff', s, b) for _, scale, bias in parts for s, b in zip(scale, bias)); body = b''.join(q.astype(np.int8).tobytes() for q, _, _ in parts); raw = head + body
    return raw + b'\0' * (-len(raw) % 4)
keep = run['keep']
open(os.path.join(a.out, 'net.bin'), 'wb').write(net(keep[-1][1]))
open(os.path.join(a.out, 'school.bin'), 'wb').write(struct.pack('<I', len(keep)) + struct.pack(f'<{len(keep)}I', *[k[0] for k in keep]) + struct.pack(f'<{len(keep)}f', *[k[2] for k in keep]) + b''.join(net(k[1]) for k in keep))
for f in ('net.bin', 'school.bin'): print(f, os.path.getsize(os.path.join(a.out, f)))
