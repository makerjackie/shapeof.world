# Inside an LLM (`llm-inside`) — Data Provenance & Limits

## Model & Runtime

- **Model**: `Qwen2.5-0.5B` (base checkpoint, not instruct/chat tuned)
- **License**: Apache-2.0
- **Download Source**: ModelScope official mirror (`Qwen/Qwen2.5-0.5B`)
- **Execution Mode**: All numerical records in `data/llmData.json` are **precomputed** real outputs run locally on **CPU `fp32`** (`PyTorch 2.8.0`, `macOS-27.2.1-arm64-arm-64bit`). No live language model weights are downloaded or executed in the browser.
- **Weight Totals** (`s4_weights.json`):
  - Unique parameters: `494,032,768` (`tiedEmbeddings: true`, `embed_tokens` and `lm_head` share the same `[151936, 896]` storage, `136,134,656` params, `27.56%`).
  - Transformer geometry: `24` layers, `hidden_size = 896`, `intermediate_size = 4864`, `14` query heads, `2` KV heads (`head_dim = 64`).
  - Storage footprints: `bf16 = 988.07 MB`, `fp32 = 1976.13 MB`, `int4 = 247.02 MB`.
  - Per-layer matrices: `q_proj [896, 896]`, `k_proj [128, 896]`, `v_proj [128, 896]`, `o_proj [896, 896]`, FFN `gate/up [4864, 896]` and `down [896, 4864]`.

## Source Artifacts (`~/sow-llm/out/`, read-only)

1. `s1_tokenize.json` — Qwen (`vocab 151,665`) vs GPT-2 (`vocab 50,257`) tokenization across poems (`11` vs `23`), Chinese daily sentences (`9` vs `32`), rare character byte fallbacks (`鲶` → `e9 b2 | b6` in Qwen vs 3 single bytes in GPT-2), and numeric splits (`100` → `1|0|0` in Qwen vs ` 100` in GPT-2).
2. `s2_phenomena_ab.json` — Poem completion from `"床前明月光，疑是地上"` (`霜` `0.99804`, entropy `0.0340 bits`), teacher-forced step probabilities (showing early misses from `"床"` and `"床前"`), and bare-prompt baseline (`"中国的首都是"` → `"____"` `0.46144`, `H = 3.848 bits`).
3. `s2_phenomena_cf.json` — Two-shot calibration pairs (`"日本的首都是东京。法国的首都是巴黎。"` → `"中国的首都是"` `北京 0.8316`, `H = 1.255 bits`; `"格拉维尼亚的首都是"` `格 0.14858`, `H = 7.337 bits`) and coreference attention weights (`c_coref`, `"有一天，李阿姨请王叔叔吃饭，她"` top-5 heads `L7H7`, `L5H5`, `L13H0`, `L11H2`, `L7H11`).
4. `s2_phenomena_d.json` — Real continuation samples for `"床前明月光，疑是地上"` across `T ∈ {0, 0.3, 0.7, 1.0, 1.3, 1.7, 2.0}` and `seed ∈ {0, 1, 2}`.
5. `s2_phenomena_e.json` & `s2b_ablation_story.json` — Single-head and cumulative multi-head ablation records. Main coreference case `"有一天，李阿姨请王叔叔吃饭，她做了一桌子菜。王叔叔谢谢"`: baseline `"李" 0.63135`; muting `L22H2` drops `"李"` to `0.12339` and flips top-1 to `"她" 0.19925`. Poem special case `L2H5` (`霜 0.99804 → 0.23383`, still rank 1; barely changes France capital `0.3156 → 0.3237`).
6. `s4_weights.json` — Full tensor shapes, tied-storage check (`same_storage = true`), and `recompute_check` dot-product residuals on `"床前明月光，疑是地上"` (`max_abs_dlogit_full_vocab = 2.38e-5`, `max_abs_dlogit_top50 = 1.34e-5`, `max_abs_dlogit_top50_fp16_storage = 1.47e-3`).
7. `s5_speed.json` — Measured local Apple Silicon throughput (`cpu fp32` prefill `178.2 tok/s` / decode `13.09 tok/s`, `cpu bf16` decode `26.05 tok/s`, `mps fp32` decode `5.1 tok/s`, peak RSS `3714.6 MB`).
8. `k1_recheck.txt` & `k2_recheck.txt` — Verification rechecks including:
   - `frame-mine` (`"德国的首都是柏林。埃及的首都是开罗。"`) calibration runs for `"哈萨克斯坦的首都是"` (`H = 3.916 bits`, top-3: `阿拉 0.38276`, `阿 0.12523`, `塔 0.10099`) and `"澳大利亚的首都是"` (`H = 1.546 bits`, top-3: `堪 0.51478`, `悉尼 0.4168`, `墨 0.02681`). Only top-3 are recorded in `k1_recheck.txt`; entries 4–10 are intentionally omitted rather than synthesized.
   - Section `3b` causal checks at the name step: muting high-attention heads `L13H0` (`0.64571`) and `L7H11` (`0.63869`) leaves `"李"` nearly unchanged, confirming that high attention weight differs from causal impact.

## Derived / Calculated Values

- **Temperature 32-point grid**: Computed directly with `softmax(logits / T)` from the recorded poem top-10 relative logits anchored at `top1_logit = 22.416454`, refined around `T <= 0.3` (`0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, ..., 2.0`). Worst midpoint linear-interpolation top-1 error across all 32 points is `0.00025` (`<= 0.04`).
- **GPU presets (`RTX 4090`, `A100 SXM 80GB`, `H100 SXM 80GB`)**: Marked `kind: "calculated"`. Decode and prefill ceilings are computed from published peak memory bandwidth and bf16 TFLOPs (`bandwidth / 0.988 GB`, `TFLOPs / (2 × 494M params)`), excluding kernel and runtime overhead. They are not local measurements.
- **Unrecorded multi-head ablation combinations**: `recomputeMultiHeadAblation()` never interpolates missing head combinations; it returns exact recorded single-head or cumulative outputs when matched, and otherwise falls back to the nearest recorded set with `matchedExact: false`.
