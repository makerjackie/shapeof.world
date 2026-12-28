#!/usr/bin/env python3
"""Compress the VERIFIED index's names into shard boundaries, never weights.

Usage mirrors inventory.py. Only keys from the exhaustive shape ledger can be
looked up in the viewer. ASCII lexical order is the same in Python and JS.
"""
import argparse
from collections import Counter
from hashlib import sha256
from itertools import groupby
import json
from pathlib import Path
import re

from generate import verified


def run(root, write=False):
    index = json.loads(verified(root, 'model.safetensors.index.json'))
    items = index['weight_map']
    assert len(items) == 96085 and all(key.isascii() for key in items)
    ids = {}
    for key, file in items.items():
        number = re.fullmatch(r'model-(\d{5})-of-00048\.safetensors', file)
        assert number, file
        ids[key] = int(number[1])
    assert set(ids.values()) == set(range(1, 49))
    keys = sorted(items)
    spans = []
    for file, group in groupby(keys, ids.__getitem__):
        seq = list(group)
        spans.append([seq[0], file, len(seq)])
    raw = ''.join(key + '\t' + items[key] + '\n' for key in keys)
    sizes = Counter(ids.values())
    obj = {'sha256': sha256(raw.encode('ascii')).hexdigest(),
           'files': len(set(ids.values())), 'names': len(keys),
           'counts': [sizes[n] for n in range(1, 49)],
           'starts': spans}
    target = Path(__file__).with_name('shards.json')
    body = json.dumps(obj, ensure_ascii=True, separators=(',', ':')) + '\n'
    if write:
        target.write_text(body)
    else:
        assert target.read_text() == body, 'index boundaries need regeneration'
    print(len(keys), 'names in', obj['files'], 'shards,', len(spans), 'spans,',
          len(body), 'bytes, mapping digest', obj['sha256'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('snapshot', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    run(args.snapshot, args.write)
