import type {LlmLocale, LlmStageTab} from "./types"

export interface TourStepCopy {
  id: string
  tab: LlmStageTab | "gpu"
  kicker: string
  title: string
  body: string
  mobileNote?: string
}

export interface ShellCopy {
  eyebrow: string
  title: string
  traceBadge: string
  traceMeta: string
  view2D: string
  view3D: string
  shareLabel: string
  shareCopied: string
  shareUrlOnly: string
  resetLabel: string
  tourLabel: string
  tourHideLabel: string
  tourPrev: string
  tourNext: string
  tourDone: string
  tourStepLabel: (current: number, total: number) => string
  factsLabel: string
  closeLabel: string
  loading3D: string
  pausedBadge: string
  mobile2DNote: string
  stageErrorTitle: string
  stageErrorBody: string
  sceneErrorTitle: string
  sceneErrorBody: string
  retryLabel: string
  footerSource: string
  factsEyebrow: string
  factsTitle: string
  factsIntro: string
  factsVerify: string
  factsCaveat: string
  factsSpecHeading: string
  factsLabels: {
    model: string
    license: string
    params: string
    layers: string
    shape: string
    tied: string
    bf16: string
    dotCheck: string
    env: string
  }
  factsLinks: Array<{label: string; href: string}>
  tourSteps: TourStepCopy[]
}

const COPY_ZH: ShellCopy = {
  eyebrow: "真实计算记录 · 拆解大语言模型",
  title: "大模型与显卡带宽",
  traceBadge: "预先算好的真实计算记录 · Qwen2.5-0.5B",
  traceMeta: "4.94 亿参数 · bf16 988 MB · CPU fp32 运行",
  view2D: "2D 概率台",
  view3D: "3D 显卡带宽",
  shareLabel: "复制分享链接",
  shareCopied: "分享链接已复制，地址栏已更新",
  shareUrlOnly: "地址栏已更新，请手动复制",
  resetLabel: "重置",
  tourLabel: "导览",
  tourHideLabel: "收起导览",
  tourPrev: "上一步",
  tourNext: "下一步",
  tourDone: "完成导览",
  tourStepLabel: (current, total) => `导览 ${current} / ${total}`,
  factsLabel: "模型档案与来源",
  closeLabel: "关闭",
  loading3D: "正在加载 3D 显存带宽视图…",
  pausedBadge: "已暂停",
  mobile2DNote: "手机端默认 2D 概率台（零 WebGL 负担），桌面端可切换 3D 显卡带宽。",
  stageErrorTitle: "概率台渲染异常",
  stageErrorBody: "当前模块遇到渲染问题，可尝试重试或切换其他标签页。",
  sceneErrorTitle: "3D 显存带宽视图未能加载",
  sceneErrorBody: "当前设备可能不支持 WebGL 或模块加载失败，可切回 2D 概率台继续查看全部计算记录。",
  retryLabel: "重试",
  footerSource: "Qwen2.5-0.5B (Apache-2.0) · ModelScope 镜像 · 离线实算轨迹 · 不含实时推理",
  factsEyebrow: "公开权重 · 离线实算",
  factsTitle: "这套数据是怎么算出来的？",
  factsIntro:
    "本作品展示的是通义千问开源基础模型 Qwen2.5-0.5B 的真实前向计算记录，并非浏览器里跑着实时聊天模型，也不是手绘演示数字。",
  factsVerify:
    "嵌入矩阵与输出头共享同一块 [151936, 896] 权重（占全部参数 27.6%）。对隐藏向量与词表行重新做点乘验算，全词表最大绝对 logit 误差约 2.38×10⁻⁵；仅保留 top-50 fp16 存储的误差约 1.47×10⁻³。",
  factsCaveat:
    "分布平通常表示训练语料中出现少，分布尖也不保证答案正确。注意力权重最集中的头与关断后改变输出的头并不等同；实验结论仅对应所列句例与模型规模，不推广为全部大模型的通则。",
  factsSpecHeading: "模型与计算环境核对",
  factsLabels: {
    model: "模型名称",
    license: "开源协议",
    params: "参数规模",
    layers: "结构层数",
    shape: "关键维度",
    tied: "词表共享",
    bf16: "bf16 权重体积",
    dotCheck: "点乘验算误差",
    env: "计算环境",
  },
  factsLinks: [
    {label: "ModelScope · Qwen/Qwen2.5-0.5B (Apache-2.0)", href: "https://modelscope.cn/models/Qwen/Qwen2.5-0.5B"},
    {label: "Hugging Face · Qwen2.5-0.5B 配置与权重", href: "https://huggingface.co/Qwen/Qwen2.5-0.5B"},
    {label: "Attention Is All You Need (Transformer 原论文)", href: "https://arxiv.org/abs/1706.03762"},
  ],
  tourSteps: [
    {
      id: "poem",
      tab: "poem",
      kicker: "第 1 步 · 逐词续写",
      title: "半句续写",
      body: "从半句「床前明月光，疑是地上」出发，模型给下一个字「霜」算出 99.8% 的概率。每个候选词元都来自最后一层隐藏向量与词表行的点乘。",
    },
    {
      id: "temp",
      tab: "temp",
      kicker: "第 2 步 · 采样锐度",
      title: "温度骰子",
      body: "固定同一枚随机种子，拖动温度滑杆从 0.00 到 2.00。温度只重塑输出概率的尖平程度，不修改任何模型权重。",
    },
    {
      id: "coref",
      tab: "coref",
      kicker: "第 3 步 · 因果干预",
      title: "因果关头",
      body: "把「最亮的注意力头」和「关掉后答案改变的头」分开看：在「王叔叔谢谢」前单关 L22H2，「李」从 0.631 掉到 0.123，第一名转为「她」。",
    },
    {
      id: "gpu",
      tab: "gpu",
      kicker: "第 4 步 · 硬件瓶颈",
      title: "显存带宽",
      body: "逐字生成（decode）时，每吐出一个词元就要把 988 MB 权重从显存搬一遍。总线拉满、核心大半闲置，速度主要被带宽卡住。",
      mobileNote: "桌面端可切换到 3D 显卡带宽视角，直观对比 decode 与 prefill 的总线与核心占用。",
    },
  ],
}

const COPY_EN: ShellCopy = {
  eyebrow: "REAL COMPUTE TRACES · INSIDE A LANGUAGE MODEL",
  title: "LLMs & GPU Bandwidth",
  traceBadge: "Precomputed real model traces · Qwen2.5-0.5B",
  traceMeta: "494M params · 988 MB bf16 · CPU fp32 run",
  view2D: "2D Probability Stage",
  view3D: "3D GPU Bandwidth",
  shareLabel: "Copy share link",
  shareCopied: "Share link copied and URL updated",
  shareUrlOnly: "URL updated — please copy manually",
  resetLabel: "Reset",
  tourLabel: "Tour",
  tourHideLabel: "Hide tour",
  tourPrev: "Back",
  tourNext: "Next",
  tourDone: "Finish",
  tourStepLabel: (current, total) => `Tour ${current} / ${total}`,
  factsLabel: "Model facts & sources",
  closeLabel: "Close",
  loading3D: "Loading 3D GPU bandwidth view…",
  pausedBadge: "Paused",
  mobile2DNote: "Mobile defaults to the 2D stage (zero WebGL overhead). Desktop unlocks the 3D GPU bandwidth view.",
  stageErrorTitle: "Probability stage hit a render error",
  stageErrorBody: "This panel failed to render. Retry or switch to another tab.",
  sceneErrorTitle: "3D GPU bandwidth view unavailable",
  sceneErrorBody: "WebGL may be unavailable or the 3D module failed to load. Switch back to the 2D stage to explore every trace.",
  retryLabel: "Retry",
  footerSource: "Qwen2.5-0.5B (Apache-2.0) · ModelScope mirror · Offline real traces · No live browser inference",
  factsEyebrow: "PUBLIC WEIGHTS · OFFLINE REAL RUN",
  factsTitle: "How were these numbers computed?",
  factsIntro:
    "Every view here reads precomputed forward-pass traces from the open base model Qwen2.5-0.5B. No live chat model runs in your browser, and no probabilities are hand-drawn.",
  factsVerify:
    "Input embeddings and the output head share one [151936, 896] matrix (27.6% of all parameters). Recomputing hidden-state dot products against vocabulary rows matches logits within ~2.38e-5 full vocab (~1.47e-3 for stored top-50 fp16 values).",
  factsCaveat:
    "Flat distributions usually reflect rare phrasing, while sharp peaks do not guarantee factual accuracy. Heads with high attention weight are distinct from heads whose ablation flips the output. Results apply to the listed prompts and model scale.",
  factsSpecHeading: "Model & run verification",
  factsLabels: {
    model: "Model",
    license: "License",
    params: "Parameters",
    layers: "Layers",
    shape: "Dimensions",
    tied: "Tied weights",
    bf16: "bf16 footprint",
    dotCheck: "Dot-product error",
    env: "Compute setup",
  },
  factsLinks: [
    {label: "ModelScope · Qwen/Qwen2.5-0.5B (Apache-2.0)", href: "https://modelscope.cn/models/Qwen/Qwen2.5-0.5B"},
    {label: "Hugging Face · Qwen2.5-0.5B weights & config", href: "https://huggingface.co/Qwen/Qwen2.5-0.5B"},
    {label: "Attention Is All You Need (Transformer paper)", href: "https://arxiv.org/abs/1706.03762"},
  ],
  tourSteps: [
    {
      id: "poem",
      tab: "poem",
      kicker: "Step 1 · Next-token pass",
      title: "Half-line continuation",
      body: "Starting from the half-line prompt, the model assigns 99.8% to the next character. Each candidate score comes from a dot product between the final hidden vector and a vocabulary row.",
    },
    {
      id: "temp",
      tab: "temp",
      kicker: "Step 2 · Sampling sharpness",
      title: "Temperature & dice",
      body: "Lock one random seed and sweep temperature from 0.00 to 2.00. Temperature reshapes sampling sharpness without touching any model weight.",
    },
    {
      id: "coref",
      tab: "coref",
      kicker: "Step 3 · Causal intervention",
      title: "Causal head ablation",
      body: "Keep high-attention heads separate from causally decisive heads. On the dinner-table prompt, zeroing L22H2 drops the top token from 0.631 to 0.123 and flips the prediction.",
    },
    {
      id: "gpu",
      tab: "gpu",
      kicker: "Step 4 · Hardware bottleneck",
      title: "Memory bandwidth",
      body: "During single-token decode, every output token streams 988 MB of weights from memory. The bus saturates while compute cores mostly wait.",
      mobileNote: "Switch to a desktop screen to open the 3D GPU bandwidth scene comparing decode vs prefill.",
    },
  ],
}

export function getShellCopy(locale: LlmLocale): ShellCopy {
  return locale === "en" ? COPY_EN : COPY_ZH
}
