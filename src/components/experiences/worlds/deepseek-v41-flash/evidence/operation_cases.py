#!/usr/bin/env python3
"""Small independent numerical oracles for the public formulas, using synthetic inputs.

Standard library only. No checkpoint, accelerator or third-party inference code.
"""
import argparse
import cmath
import json
import math
from pathlib import Path


def rotate(layer, t, j, x, y):
    # model.py 369–406: express the same 15…25 YaRN transition as a convex blend.
    theta = 10000 if layer < 2 else 160000
    weight = 1 if layer < 2 else min(1, max(0, (25 - j) / 10))
    frequency = theta ** (-j / 32) * (weight + (1 - weight) / 16)
    z = complex(x, y) * cmath.rect(1, t * frequency)
    return [layer, t, j, x, y, frequency, z.real, z.imag]


def curve(x, v):
    # vision.py 119, model.py 813–829 and 843–853.
    sigmoid = 1 / (1 + math.exp(-x))
    softplus = math.log1p(math.exp(x)) if x <= 20 else x
    gelu = x * math.erfc(-x / math.sqrt(2)) / 2
    gate, up = min(10, x), max(-10, min(v, 10))
    swiglu = up * gate / (1 + math.exp(-gate))
    return [x, v, x * sigmoid, sigmoid, max(x, 0), softplus, gelu, swiglu, math.sqrt(softplus)]


def balance(scores, rounds):
    # kernel.py 430–460: transpose after each row sweep to treat columns as rows.
    def normalized(row):
        return [x / (math.fsum(row) + 1e-6) for x in row]

    rows = []
    for i in range(0, len(scores), 4):
        exps = [math.exp(x) for x in scores[i:i + 4]]
        rows.append([x / math.fsum(exps) + 1e-6 for x in exps])
    for _ in range(2 * rounds - 1):
        rows = [normalized(col) for col in zip(*rows, strict=True)]
    return [x for row in zip(*rows, strict=True) for x in row]


def cases():
    scores = [3, -2, -1, 1, 2, -1, 0, 2, 3, 1, 1, -1, 2, 0, -1, -2]
    return {
        "rotation": [
            rotate(0, 0, 0, 1, 0), rotate(1, 127, 31, 0.6, -0.8),
            rotate(2, 128, 0, 1, 0), rotate(3, 129, 15, 0, 1),
            rotate(14, 2049, 16, -0.6, 0.8), rotate(20, 65535, 20, 1, 0),
            rotate(24, 65536, 24, -1, 0), rotate(28, 102399, 25, 0, -1),
            rotate(39, 1048575, 31, 0.8, 0.6), rotate(39, 1048575, 1, 1, 0),
        ],
        "curves": [
            curve(-30, 1), curve(-12, 11), curve(-10, -12), curve(-8, 1),
            curve(-3, 0), curve(-2.99999, 1), curve(-2, -3), curve(-1, 2), curve(0, 1),
            curve(0.1, -1), curve(1, 2), curve(2.99999, -2), curve(3, 1), curve(10, 10),
            curve(12, -15), curve(20, 15), curve(21, -1),
        ],
        "scores": scores, "round1": balance(scores, 1), "round20": balance(scores, 20),
    }


def render():
    def compact(x):
        return json.dumps(x, allow_nan=False, separators=(", ", ": "))

    lines = []
    for name, row in cases().items():
        value = "[\n    " + ",\n    ".join(map(compact, row)) + "\n  ]" if name in ("rotation", "curves") else compact(row)
        lines.append(f'  "{name}": {value}')
    return "{\n" + ",\n".join(lines) + "\n}\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify the checked-in numerical references (default)")
    mode.add_argument("--write", action="store_true", help="Regenerate operation-cases.json")
    args = parser.parse_args()
    path = Path(__file__).with_name("operation-cases.json")
    if args.write:
        path.write_text(render(), encoding="utf-8")
    else:
        # Different libm implementations can vary by a few ulps.
        actual = json.loads(path.read_text(encoding="utf-8"))

        def compare(a, b, tolerance):
            if isinstance(b, list):
                for x, y in zip(a, b, strict=True):
                    compare(x, y, tolerance)
            elif not math.isclose(a, b, rel_tol=1e-14, abs_tol=tolerance):
                raise ValueError(f"Fixture differs: {a} vs {b}")

        for key, expected in cases().items():
            compare(actual[key], expected, 5e-10 if key == "rotation" else 1e-12)
        print("Verified 10 rotations, 17 activation inputs and two 4 × 4 Sinkhorn matrices")
