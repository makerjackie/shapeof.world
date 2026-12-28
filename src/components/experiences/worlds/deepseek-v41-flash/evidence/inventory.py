#!/usr/bin/env python3
"""Check every index name against a logical shape inferred from the pinned source.

No weights are read. The index itself contains neither shapes nor dtypes.
"""
import argparse
import hashlib
import json
import math
from collections import Counter
from pathlib import Path
from types import SimpleNamespace

from generate import verified

# Never import the inference code. Bind this independent account to the reviewed sources.
SOURCES = {
    "model.py": "e5decd76fe70fd56ef2f10124d245c6f64fb6a0003cc9068a1d3182a168b8d2d",
    "kernel.py": "1236c3507019ed176f5dba5e04bcea58867cf654818c6cf138ed4845398c2455",
    "vision.py": "5d49edc196a4ef22384abe76d35a40098cbe1e74b586c8f66a2edff4f076b26c",
    "generate.py": "8668d67f7d108e32b90d50cb0d8606889ceb2219bfe95741d84e22f70768e9f0",
    "convert.py": "035028340479145594a81d6084a8424e57363adf83c0d5983914783d95614d76",
    "README.md": "2834402823199ee24e9a42bdf36a0fc6daf94448f444cb062c042a057a798f1c",
}


def check(snapshot, inspect):
    for name, digest in SOURCES.items():
        assert hashlib.sha256((snapshot / "inference" / name).read_bytes()).hexdigest() == digest, name
    config = json.loads(verified(snapshot, "config.json"))
    index = json.loads(verified(snapshot, "model.safetensors.index.json"))
    shards = index["weight_map"]
    remaining = set(shards)
    totals, names = Counter(), Counter()
    dimensions = {}

    def claim(group, name, *shape):
        if name not in remaining:
            raise ValueError(f"Missing or repeated index key: {name}")
        remaining.remove(name)
        dimensions[name] = "x".join(map(str, shape)) if shape else "-"
        names[group] += 1
        if shape:
            totals[group] += math.prod(shape)
        if name == inspect:
            dims = " × ".join(map(str, shape)) if shape else "quantizer metadata (excluded)"
            print(f"{name} -> {shards[name]} | {group} | {dims}")

    def linear(group, prefix, out_width, in_width, *, bias=False, scale=False):
        claim(group, prefix + ".weight", out_width, in_width)
        if bias:
            claim(group, prefix + ".bias", out_width)
        if scale:
            claim("quantizers", prefix + ".scale")

    t = SimpleNamespace(**config["text_config"])
    v = SimpleNamespace(**config["vision_config"])
    d, h, c, k = t.hidden_size, t.num_attention_heads, t.hc_mult, t.head_dim
    rank, r, g = t.q_lora_rank, t.o_lora_rank, t.o_groups
    p = t.moe_intermediate_size
    assert not t.tie_word_embeddings and not t.attention_bias and t.n_shared_experts == 1
    assert h % g == 0 and t.num_key_value_heads == 1
    linear("language", "embed", t.vocab_size, d)
    linear("language", "head", t.vocab_size, d)
    claim("language", "norm.weight", d)

    # model.py 623–662, 794–906, 921–948 and 1103–1123.
    def block(group, prefix, experts):
        a = prefix + ".attn."
        claim(group, a + "attn_sink", h)
        linear(group, a + "wq_a", rank, d, scale=True)
        claim(group, a + "q_norm.weight", rank)
        linear(group, a + "wq_b", h * k, rank, scale=True)
        linear(group, a + "wkv", k, d, scale=True)
        claim(group, a + "kv_norm.weight", k)
        linear(group, a + "wo_a", g * r, h * k // g, scale=True)
        linear(group, a + "wo_b", d, g * r, scale=True)
        for sub in ("attn", "ffn"):
            hc = f"{prefix}.hc_{sub}"
            mixes = (c + 2) * c
            claim(group, hc + "_fn", mixes, c * d)
            claim(group, hc + "_base", mixes)
            claim(group, hc + "_scale", 3)
            claim(group, f"{prefix}.{sub}_norm.weight", d)
        f = prefix + ".ffn."
        linear(group, f + "gate", experts, d, bias=True)
        claim(group, f + "gate.bias_vl", experts)
        for n in range(experts + 1):
            expert = f + (f"experts.{n}" if n < experts else "shared_experts")
            linear(group, expert + ".w1", p, d, scale=True)
            linear(group, expert + ".w2", d, p, scale=True)
            linear(group, expert + ".w3", p, d, scale=True)

    for i in range(t.num_hidden_layers):
        block("language", f"layers.{i}", t.n_routed_experts)
        a = f"layers.{i}.attn."
        if i in t.kv_source_layer_ids:
            linear("language", a + "compressor.wkv", k, d)
            if t.compress_ratios[i] > 1:
                linear("language", a + "compressor.wgate", k, d)
            claim("language", a + "compressor.norm.weight", k)
            linear("language", a + "indexer.wk", t.index_head_dim, k)
            claim("language", a + "indexer.k_norm.weight", t.index_head_dim)
        if i in t.index_source_layer_ids:
            linear("language", a + "indexer.wq_b", t.index_n_heads * t.index_head_dim, rank, scale=True)
            linear("language", a + "indexer.weights_proj", t.index_n_heads, d)

    # model.py 328–348. Count logical rows once, regardless of per-rank padding.
    for i, rows in zip(t.engram_layer_ids, t.engram_num_embeddings, strict=True):
        prefix = f"layers.{i}.engram."
        width = (t.engram_max_ngram_size - 1) * t.engram_n_heads * t.engram_head_dim
        linear("tables", prefix + "embed", rows, t.engram_head_dim, scale=True)
        linear("memory", prefix + "wkv", (c + 1) * d, width, scale=True)
        claim("memory", prefix + "q_weight", c, d)
        claim("memory", prefix + "k_weight", c, d)

    # vision.py 37–119 and model.py 1219–1225.
    w = v.hidden_size
    linear("vision", "vision.patch_embed.proj", w, 3 * v.patch_size ** 2, bias=True)
    for i in range(v.num_hidden_layers):
        b = f"vision.blocks.{i}."
        for norm in ("norm1", "norm2"):
            claim("vision", b + norm + ".weight", w)
        linear("vision", b + "attn.wqkv", 3 * w, w, bias=True)
        linear("vision", b + "attn.wo", w, w, bias=True)
        linear("vision", b + "mlp.w1", 2 * v.intermediate_size, w)
        linear("vision", b + "mlp.w2", w, v.intermediate_size)
    claim("vision", "vision.norm.weight", w)
    linear("vision", "aligner.w1", d, w * v.downsample_ratio ** 2, bias=True)
    linear("vision", "aligner.w2", d, d, bias=True)
    for delimiter in ("image_start", "image_end", "image_newline"):
        claim("vision", delimiter, d)

    # model.py 1080–1123 and 1204–1216. Main embed/head have no mtp.* copies.
    for i in range(t.num_nextn_predict_layers):
        block("draft", f"mtp.{i}", t.dspark_n_routed_experts)
    linear("draft", "mtp.0.main_proj", d, d * len(t.dspark_target_layer_ids), scale=True)
    claim("draft", "mtp.0.main_norm.weight", d)
    last = f"mtp.{t.num_nextn_predict_layers - 1}."
    claim("draft", last + "norm.weight", d)
    for side in ("embed", "head"):
        linear("draft", last + "markov_head." + side, t.vocab_size, t.dspark_markov_rank)
    linear("draft", last + "confidence_head.proj", 1, d + t.dspark_markov_rank)

    assert not remaining, sorted(remaining)[:5]
    if inspect and inspect not in shards:
        raise ValueError(f"No such index key: {inspect}")
    assert len(shards) == 96_085 and len(set(shards.values())) == 48 and names["quantizers"] == 47_589
    assert totals == {
        "language": 551_566_180_464, "tables": 196_613_849_600, "memory": 314_654_720,
        "vision": 485_268_480, "draft": 14_225_362_530,
    }, totals
    assert totals.total() == 763_205_315_794
    print(f"{len(shards)} keys matched: {len(shards) - names['quantizers']} logical weights, "
          f"{names['quantizers']} quantizer scales in {len(set(shards.values()))} shards")
    print("Shape-based estimates only:", dict(totals), "sum:", totals.total())

    # Mirror this canonical encoding in matrices.test.ts. No index or shard data
    # are distributed. A dash stands for excluded quantization metadata.
    digest = hashlib.sha256()
    for name in sorted(dimensions):
        digest.update(f"{name}\t{dimensions[name]}\n".encode("ascii"))
    return {
        "tensors": len(dimensions) - names["quantizers"], "scales": names["quantizers"],
        "count": totals.total(), "sha256": digest.hexdigest(),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--tensor", help="Optional exact index name for a shape and shard lookup")
    parser.add_argument("--write-digest", action="store_true",
                        help="Rebuild the tiny test-only digest after a full index check")
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError("Checks require Python without -O")
    result = check(args.snapshot, args.tensor)
    path = Path(__file__).with_name("matrix-digest.json")
    if args.write_digest:
        path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    elif result != json.loads(path.read_text(encoding="utf-8")):
        raise ValueError("Inventory differs from matrix-digest.json")
    print("Names and logical shapes SHA-256:", result["sha256"])
