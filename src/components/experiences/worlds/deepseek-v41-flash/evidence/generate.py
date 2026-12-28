#!/usr/bin/env python3
"""Offline provenance check for the checked-in snapshot extracts. See ../SOURCE.md."""
import argparse
import ast
import hashlib
import json
import math
import re
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent
HASHES = {
    "config.json": "8be45ce0476004a3f529fd896115a4a2e800a129ad2d3ec05b16050f52e21879",
    "inference/config.json": "2e84f45cf1dac8c7fcbb200e96667d4b913275690668ed496f24c7747207a809",
    "inference/image_processor.py": "482759e3bcc4e9bb5ee582b244cc563f5d0e163d8b48dda91ebb7106e62f9272",
    "inference/engram.py": "11f35ecbead8150c35aa002b3d180ef290b05a25afe883a11884f94d476d3897",
    "tokenizer.json": "c90dfa01249db1be4245780a052ede752e1361c612ac6d08e2bdada7d599476b",
    "model.safetensors.index.json": "74b0686a3d2891980d5e303251b075a3bccae2c2ff650747db2620a649b98fa8",
}
PROMPTS = {
    "zh": ("果篮里还剩一个苹果", "这款手机的制造商是苹果"),
    "en": ("We paddled over to the river bank", "We deposited cash at the bank"),
}
SUFFIXES = {
    "zh": ("派", "皮", "公司", "品牌", "，", "。"),
    "en": (" downstream", " upstream", " branch", " before", " where", "."),
}


def verified(snapshot, name):
    data = (snapshot / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != HASHES[name]:
        raise ValueError(f"Expected revision {REVISION} for {name}")
    return data


def verify_index(snapshot, cfg):
    """Tensor names provide structural cross-checks only, never activation values."""
    keys = json.loads(verified(snapshot, "model.safetensors.index.json"))["weight_map"]
    text = cfg["text_config"]
    for prefix, tail, expected in [
        ("layers", "attn.compressor.wkv.weight", text["kv_source_layer_ids"]),
        ("layers", "attn.indexer.wq_b.weight", text["index_source_layer_ids"]),
        ("layers", "engram.embed.weight", text["engram_layer_ids"]),
        ("vision.blocks", "norm1.weight", range(cfg["vision_config"]["num_hidden_layers"])),
    ]:
        pattern = re.compile(re.escape(prefix) + r"\.(\d+)\." + re.escape(tail))
        assert sorted(int(m[1]) for k in keys if (m := pattern.fullmatch(k))) == list(expected)
    for kind, depth, experts in [
        ("layers", text["num_hidden_layers"], text["n_routed_experts"]),
        ("mtp", text["num_nextn_predict_layers"], text["dspark_n_routed_experts"]),
    ]:
        pattern = re.compile(kind + r"\.(\d+)\.ffn\.experts\.(\d+)\.w1\.weight")
        found = {(int(m[1]), int(m[2])) for k in keys if (m := pattern.fullmatch(k))}
        assert found == {(i, j) for i in range(depth) for j in range(experts)}
        assert all(f"{kind}.{i}.ffn.shared_experts.w1.weight" in keys for i in range(depth))
    print("Index:", len(keys), "names across", len(set(keys.values())), "shards")


def reference_grids(snapshot, runtime):
    """Isolate the reviewed arithmetic only. No module imports or image loaders are executed."""
    source = verified(snapshot, "inference/image_processor.py")
    allowed = {"num_image_tokens", "llm_grid", "solve_resize_ratio", "safe_resize",
               "plan_image_grid", "image_token_types"}
    definitions = [n for n in ast.parse(source).body if isinstance(n, ast.FunctionDef) and n.name in allowed]
    assert {n.name for n in definitions} == allowed
    # Return the int list before torch.tensor packaging. Constants match the audited source.
    types = next(n for n in definitions if n.name == "image_token_types")
    types.returns = None
    types.body[-1] = ast.Return(value=ast.Name(id="types", ctx=ast.Load()))
    tree = ast.fix_missing_locations(ast.Module(body=definitions, type_ignores=[]))
    scope = dict(__builtins__={"min": min, "int": int}, math=math,
                 IMAGE_START=0, IMAGE=1, IMAGE_NEW_LINE=2, IMAGE_END=3)
    exec(compile(tree, "image_processor.py", "exec"), scope)
    args = SimpleNamespace(**runtime)
    sizes = [(1, 1), (3, 2), (42, 42), (197, 359), (320, 240), (543, 544),
             (544, 544), (545, 543), (559, 561), (560, 560), (640, 420), (768, 512),
             (980, 315), (1080, 1920), (1299, 1301), (1302, 1302), (1303, 1303),
             (1344, 1344), (1920, 1080), (3840, 2160), (4032, 3024), (4096, 4096),
             (131, 8191), (8191, 131), (1, 32768), (32768, 1), (1, 65535), (65535, 1)]
    rows = []
    for width, height in sizes:
        h, w, rh, rw = scope["plan_image_grid"](width, height, args)
        slots = scope["image_token_types"](h, w)
        assert slots == [0] + ([1] * w + [2]) * h + [3]
        assert len(slots) == scope["num_image_tokens"](h, w) <= args.vision_max_n_token
        rows.append([width, height, rw, rh, h, w, len(slots)])
    return "[\n  " + ",\n  ".join(map(compact, rows)) + "\n]\n"


TEXT = {
    "num_hidden_layers": "n_layers", "hidden_size": "dim", "num_attention_heads": "n_heads",
    "head_dim": "head_dim", "vocab_size": "vocab_size", "max_position_embeddings": None,
    "num_key_value_heads": None, "q_lora_rank": "q_lora_rank", "qk_rope_head_dim": "rope_head_dim",
    "o_groups": "o_groups", "o_lora_rank": "o_lora_rank", "rms_norm_eps": "norm_eps",
    "rope_theta": "rope_theta", "compress_rope_theta": "compress_rope_theta", "rope_scaling": None,
    "moe_intermediate_size": "moe_inter_dim", "hidden_act": None, "swiglu_limit": "swiglu_limit",
    "tie_word_embeddings": None, "attention_bias": None,
    "sliding_window": "window_size", "kv_source_layer_ids": "kv_source_layers",
    "index_source_layer_ids": "index_source_layers", "index_n_heads": "index_n_heads",
    "index_head_dim": "index_head_dim", "index_topk": "index_topk",
    "candidate_source_layer_id": "candidate_source_layer", "candidate_topk_blocks": "candidate_topk_blocks",
    "candidate_block_size": "candidate_block_size", "compress_ratios": "compress_ratios",
    "n_routed_experts": "n_routed_experts", "num_experts_per_tok": "n_activated_experts",
    "n_shared_experts": "n_shared_experts", "scoring_func": "score_func", "norm_topk_prob": None,
    "routed_scaling_factor": "route_scale", "engram_layer_ids": "engram_layer_ids",
    "engram_max_ngram_size": "engram_max_ngram_size", "engram_n_heads": "engram_n_heads",
    "engram_num_embeddings": "engram_num_embeddings", "engram_head_dim": "engram_head_dim",
    "engram_vocab_size": "engram_vocab_size", "engram_pad_token_id": "engram_pad_id",
    "engram_compressed_vocab_size": "engram_compressed_vocab_size",
    "hc_mult": "hc_mult", "hc_sinkhorn_iters": "hc_sinkhorn_iters", "hc_eps": "hc_eps",
    "num_nextn_predict_layers": "n_mtp_layers",
    "dspark_markov_rank": "dspark_markov_rank", "dspark_noise_token_id": "dspark_noise_token_id",
    "dspark_block_size": "dspark_block_size", "dspark_target_layer_ids": "dspark_target_layer_ids",
    "dspark_n_routed_experts": "dspark_n_routed_experts",
    "dspark_num_experts_per_tok": "dspark_n_activated_experts",
}
VISION = {
    "num_hidden_layers": "vision_n_layers", "hidden_size": "vision_dim",
    "num_attention_heads": "vision_n_heads", "patch_size": "vision_patch_size",
    "downsample_ratio": "vision_downsample_ratio", "max_image_tokens": "vision_max_n_token",
    "min_pixels": "vision_min_pixels", "max_wh_ratio": "vision_max_wh_ratio",
    "intermediate_size": "vision_inter_dim", "rope_theta": "vision_rope_theta",
}
REVISION = "314113f8a7dadb388215396ba5fbee2c610a04d6"


def compact(x):
    return json.dumps(x, separators=(", ", ": "), ensure_ascii=False)


def manifest(cfg, runtime, samples):
    """Keep only fields used to identify and explain this one model."""
    lines = [
        "// Generated by generate.py from the pinned snapshot. No weights or model outputs.",
        "import type { Example, Lang } from '../contract'",
        "",
        f"export const revision = '{REVISION}'",
        f"export const imageTokenId = {cfg['image_token_id']}",
    ]
    assert cfg["image_token_id"] == runtime["image_token_id"]
    assert cfg["text_config"]["rope_scaling"] == {
        "rope_type": "yarn", "factor": runtime["rope_factor"], "beta_fast": runtime["beta_fast"],
        "beta_slow": runtime["beta_slow"], "original_max_position_embeddings": runtime["original_seq_len"],
    }
    for name, mapping in [("text", TEXT), ("vision", VISION)]:
        config = cfg[name + "_config"]
        lines.extend(["", "export const " + name + " = {"])
        for key, source in mapping.items():
            if source is not None:
                assert config[key] == runtime[source], (key, config[key], runtime[source])
            lines.append(f"  {key}: {compact(config[key])},")
        lines.append("} as const")
    lines.extend(["", "export const examples: Record<Lang, readonly [Example, Example]> = {"])
    for lang, inputs in samples.items():
        lines.append(f"  {lang}: [")
        for sample in inputs:
            text, ids, offsets = sample["text"], sample["ids"], sample["offsets"]
            pieces = [text[start:end] for start, end in offsets]
            assert "".join(pieces) == text and len(ids) == len(pieces)
            lines.extend(["    {", f"      text: {compact(text)},", f"      ids: {compact(ids)},",
                          f"      offsets: {compact(offsets)},", f"      pieces: {compact(pieces)},", "    },"])
        lines.append("  ],")
    return "\n".join(lines + ["}", ""])


def verify_tokens(snapshot, cfg):
    import tokenizers
    if tokenizers.__version__ != "0.23.3":
        raise RuntimeError(f"Expected tokenizers==0.23.3, got {tokenizers.__version__}")
    backend = tokenizers.Tokenizer.from_str(verified(snapshot, "tokenizer.json").decode("utf-8"))

    def encode(text):
        encoded = backend.encode(text, add_special_tokens=False)
        assert backend.decode(encoded.ids, skip_special_tokens=False) == text
        assert all(0 <= lo <= hi <= len(text) for lo, hi in encoded.offsets)
        return dict(text=text, ids=encoded.ids, offsets=[list(pair) for pair in encoded.offsets],
                    token_pieces=encoded.tokens)

    def ids(text):
        return encode(text)["ids"]

    samples = {lang: [encode(text) for text in texts] for lang, texts in PROMPTS.items()}
    illustrative_vocab = {}
    placeholder = "<｜deepseek_image｜>"
    for lang, pair in samples.items():
        suffixes = []
        for suffix in SUFFIXES[lang]:
            token, = ids(suffix)
            suffixes.append((token, suffix))
            for sample in pair:
                assert ids(sample["text"] + suffix) == sample["ids"] + [token]
        illustrative_vocab[lang] = suffixes
        for sample in pair:
            assert ids(placeholder + sample["text"]) == [cfg["image_token_id"], *sample["ids"]]
            for i, (token, (start, end)) in enumerate(zip(sample["ids"], sample["offsets"], strict=True)):
                assert backend.decode([token], skip_special_tokens=False) == sample["text"][start:end]
                # The UI cuts only at token boundaries, retaining original character positions.
                suffix = sample["text"][start:]
                retained = sample["ids"][i:]
                assert ids(suffix) == retained, suffix
                for next_id, piece in suffixes:
                    assert ids(suffix + piece) == [*retained, next_id], (suffix, piece)
        assert pair[0]["ids"][-1] == pair[1]["ids"][-1] == {"en": 6939, "zh": 19416}[lang]
        print(lang, [sample["ids"] for sample in pair])

    assert ids("") == []
    assert ids(placeholder) == [cfg["image_token_id"]]
    assert ids("bank") == [29762] and ids(" bank") == [6939]
    for text in ("\n\t ", "🍎", "ＡＢＣ①", "A\u0301 & É", "中\r\n文", "a\x00b", "🧑‍💻\n苹果"):
        encode(text)
    print("Verified 4 samples, 24 initial continuations, 4 image prefixes, empty and special text")
    print("Verified all 25 retained text spans and 150 single-token continuations")
    supplement = snapshot.parent / "token-examples.json"
    if supplement.is_file():
        source = json.loads(supplement.read_text(encoding="utf-8"))
        assert source["revision"] == REVISION and source["tokenizer_sha256"] == HASHES["tokenizer.json"]
        assert not source["add_special_tokens"] and not source["chat_template"]
        assert samples == {entry["lang"]: entry["inputs"] for entry in source["examples"]}
        print("Matched all supplied IDs, raw pieces and offsets")
    return samples, illustrative_vocab


def candidates(vocabulary):
    lines = [
        "import type { Lang } from '../contract'",
        "",
        "/** Verified one-token suffixes, preserving the two prefixes per language.",
        " * Vocabulary entries only. The mini model computes scores independently. */",
        "export const candidateTokens: Record<Lang, readonly { id: number; text: string }[]> = {",
    ]
    for lang, pairs in vocabulary.items():
        lines.append(f"  {lang}: [")
        entries = [f"{{ id: {token}, text: {piece!r} }}," for token, piece in pairs]
        for i in range(0, len(entries), 2):
            lines.append("    " + " ".join(entries[i:i+2]))
        lines.append("  ],")
    return "\n".join(lines + ["}", ""])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, help="Local directory containing the pinned config.json")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Check only (default)")
    mode.add_argument("--write", action="store_true", help="Regenerate the three extracts in this directory")
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError("Checks require Python without -O")
    cfg = json.loads(verified(args.snapshot, "config.json"))
    runtime = json.loads(verified(args.snapshot, "inference/config.json"))
    if (args.snapshot / "model.safetensors.index.json").is_file():
        verify_index(args.snapshot, cfg)
    samples, vocabulary = verify_tokens(args.snapshot, cfg)
    outputs = {
        "manifest.ts": manifest(cfg, runtime, samples),
        "candidates.ts": candidates(vocabulary),
        "grid-cases.json": reference_grids(args.snapshot, runtime),
    }
    for name, data in outputs.items():
        path = ROOT / name
        if args.write:
            path.write_bytes(data.encode("utf-8"))
        elif data != path.read_text(encoding="utf-8"):
            raise AssertionError(f"{name} differs from {REVISION}")
        print("Generated" if args.write else "Verified", name)


if __name__ == "__main__":
    main()
