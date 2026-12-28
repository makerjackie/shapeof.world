import type { SceneProps, Stage } from '../contract'

type Pair=readonly [string,string]
const scenes:Record<Stage,Pair>={
  tokens:['文字片段与四十层模型剖面，旁边是微型读出。','A token and a 40-layer cutaway beside a miniature readout.'],
  context:['微型模型中的词元嵌入与上下文计算结果。','Token embedding and contextual state in the miniature model.'],
  vision:['图像切成小块，再按三乘三的格子合并，排入序列。','Image patches joined in groups of three by three and placed in sequence.'],
  ced:['提示先过编码器，末尾一段再由解码器重放。','The encoder reads the prompt. The decoder replays the end.'],
  sparse:['局部窗口和全局记忆中选中的位置。','The local window and selected positions in global memory.'],
  moe:['从三百八十四位专家中选六位，另有一位共享专家。','Six of 384 experts are selected alongside a shared expert.'],
  engram:['用相邻编号查询三张微型词组表。','Neighbouring token IDs address three miniature lookup tables.'],
  sample:['六个候选的分布和下一词元的选择。','Distribution over six candidates and the next token choice.'],
  machine:['模型剖面，含文字和图像入口、四十层主干、输出和草稿支路。','Model cutaway with text and image inputs, 40 layers, output and draft branch.'],
  board:['算子板。连线表示各步骤之间的依赖。','Operator board. The connections show which steps depend on each other.'],
  flow:['微型网络全景，十三个节点从输入通向下一词元。','Thirteen stages in the miniature network from input to the next token.'],
  neurons:['微型网络的运算。球表示数值，连线表示计算关系。','Miniature network operation. Spheres show values and wires show dependencies.'],
}
const entrance:Pair=[
  '十二维微型网络，包含注意力、三条专家支路和六个候选分数。',
  'A 12-dimensional miniature network with attention, three expert branches and six candidate scores.',
]
const depth:Record<1|2|3,Pair>={
  1:['四十层微型网络。每层显示十二个输出值或它们的变化。','A 40-layer miniature network. Each layer shows 12 outputs or their changes.'],
  2:['微型网络单层。注意力之后，七个专家分支合并并写回四路状态。','One miniature layer. After attention, seven expert branches combine and update four streams.'],
  3:['微型网络读出。每个候选的分数是十二个乘积之和。','Miniature readout. Each candidate score sums twelve products.'],
}

const gap:Pair=[
  '读出分差。十二组向量变化和固定权重差分别相乘，再把乘积相加。点任意一组看算式。',
  'Score gap. Twelve changes in the final vector multiply fixed weight differences, then add up. Select a row to inspect it.',
]

/** Only the type of view changes this label. No layer, channel, live value,
 * filenames or local content is announced while the user scrubs or rotates. */
export function sceneLabel(p:SceneProps) {
  const description=p.explore?.depth?.comparison ? gap : p.explore?.signal ? scenes.neurons : p.stage==='machine' && p.explore?.depth ? depth[p.explore.depth.view]
    : p.stage==='tokens' && p.explore?.entrance ? entrance
    : scenes[p.stage]
  return p.lang==='zh'
    ? description[0]+'拖动或用 WASD 旋转，双指或加减键缩放，Home 复位。'
    : description[1]+' Drag or use WASD to rotate. Pinch or use plus and minus to zoom. Home resets the view.'
}
