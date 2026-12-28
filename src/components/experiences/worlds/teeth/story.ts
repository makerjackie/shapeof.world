import type { Chapter, Part, Shot } from './model'

export const chapters: Record<Chapter, string> = {
  look: '走近',
  inside: '剖开',
  decay: '看龋坏',
  repair: '做修复',
  bite: '咬合',
}

export const scenes: Record<Shot, { chapter: Chapter; title: string; body: string }> = {
  whole: { chapter: 'look', title: '拆开一口牙', body: '先猜牙面的小洞里有多宽，再剖开这颗磨牙核对。' },
  fissure: {
    chapter: 'look',
    title: '牙尖之间，藏着一条沟',
    body: '这是下颌第一恒磨牙。五个牙尖负责磨碎食物，交会的窝沟也容易留下牙菌斑。',
  },
  predict: {
    chapter: 'look',
    title: '小洞里面有多宽？',
    body: '横拖牙面，用虚线估计下方 1.5 mm 处的洞宽。',
  },
  slice: {
    chapter: 'inside',
    title: '从窝沟剖进去',
    body: '换回完好的磨牙。穿过白色牙釉质和淡黄牙本质，从中央窝到髓室顶约 4.8 毫米。',
  },
  pulp: { chapter: 'inside', title: '牙里有一团软组织', body: '红色的是牙髓。血管带来养分，金色的神经纤维能传递痛觉信号。' },
  canals: { chapter: 'inside', title: '两条牙根，几条根管？', body: '从正面看，狭长的通道似乎只有两条。试着让牙体变透明。' },
  socket: {
    chapter: 'inside',
    title: '牙根靠什么站稳？',
    body: '根和骨之间有一层牙周膜。它的纤维牵住牙根，也把咬合的力传给牙槽骨。',
  },
  mineral: {
    chapter: 'decay',
    title: '一块白斑的来路',
    body: '细菌利用糖产酸，金色小点表示流失的矿物质。常吃甜食，釉质可能来不及补回，出现白斑。',
  },
  cavity: { chapter: 'decay', title: '小洞下面有多深？', body: '拖动进程，看看同一条沟下面发生了什么。' },
  filling: {
    chapter: 'repair',
    title: '补牙，补在哪里？',
    body: '牙医处理局部龋坏后，用材料补回缺损。向下拖蓝色填料，看看它能填到哪一层。',
  },
  endo: {
    chapter: 'repair',
    title: '根管治疗，留下牙根',
    body: '牙髓严重发炎或感染时，牙医可能要清除病变牙髓，清洁并消毒根管。',
  },
  cap: {
    chapter: 'repair',
    title: '修复冠像一顶帽子',
    body: '剩下的牙体比较脆弱时，牙医可先修整外形，再套上修复冠。转到下方看看它的内腔。',
  },
  implant: {
    chapter: 'repair',
    title: '缺牙后，谁来当牙根？',
    body: '这里已经没有天然牙根。向下拖人工冠，看基台怎样把它连到骨里的种植体上。',
  },
  arches: {
    chapter: 'bite',
    title: '一口牙，分工合作',
    body: '回到这颗天然磨牙。门牙切，尖牙撕，后牙把食物压碎、磨细。这里没有画智齿。',
  },
  contact: {
    chapter: 'bite',
    title: '牙尖落进沟里',
    body: '顺着开头的小沟，向脸颊一侧看。合上时，上磨牙的一枚牙尖正对下磨牙的颊沟。',
  },
}

export const anatomy: Record<Part, { name: string; text: string }> = {
  enamel: { name: '牙釉质', text: '它覆盖牙冠。牙尖处较厚，中央窝附近较薄。这里的颜色和纹理帮助你辨认边界。' },
  fissure: { name: '窝沟', text: '牙尖之间的凹地。深窄处容易积存牙菌斑，沟纹颜色深浅本身不能判断龋坏深度。' },
  dentin: { name: '牙本质', text: '牙本质构成牙齿的大部分，里面有细小的管道。外层磨损、牙本质暴露时，冷热可能引起敏感。' },
  pulp: { name: '牙髓', text: '髓室里的软组织含有血管、神经和结缔组织，沿根管延伸。上方几个小突起叫髓角，朝向牙尖。' },
  nerve: {
    name: '神经和血管',
    text: '金色表示神经，红色和紫色表示血管。它们经根尖附近的小孔与牙外相连。分支和粗细为示意。',
  },
  cementum: { name: '牙骨质', text: '牙根外面有一层薄薄的硬组织，牙周膜纤维在这里附着。根表的覆盖层和牙冠上的釉质不同。' },
  canal: {
    name: '根管',
    text: '牙髓向牙根内延伸的通道。这颗牙近中根里有前后两管，远中根里有一管。不同人的数量和走向会变。',
  },
  mb: { name: '近颊根管', text: '这条靠脸颊。把牙转一点，能看到它和靠舌头的那条并排走在同一根牙根里。' },
  ml: { name: '近舌根管', text: '靠门牙的这根叫近中根。沿亮起的通道往上看，它在舌头这一侧，从正面看容易被另一条挡住。' },
  d: { name: '远中根管', text: '离门牙较远的那根叫远中根。这个模型里它有一条比较宽的根管。不同人的根管数目和走向会变。' },
  ligament: { name: '牙周膜', text: '这条窄带把牙骨质连到牙槽骨。咬东西时，纤维的细微形变帮助分散压力。亮纹示意传力方向。' },
  bone: { name: '牙槽骨', text: '颌骨中围绕牙槽的部分。内部有许多骨小梁，这里的孔隙和纹理用于说明结构。' },
  gum: { name: '牙龈', text: '牙龈围绕牙颈，覆盖下面的骨。它贴着牙面，帮助保护深处的支持组织。' },
  spot: { name: '早期脱矿', text: '有些早期病变呈白垩色，表面仍然完整。唾液和氟化物能帮助再矿化。白斑也可能有其他原因。' },
  lesion: {
    name: '窝沟龋',
    text: '龋坏可以在釉质下面向两侧扩展。这里用褐色标记病变范围，一旦成洞，缺掉的外形不能靠再矿化长回来。',
  },
  resin: { name: '充填材料', text: '蓝色是为了看清边界。实际材料可以接近牙色。这里把填料整体移开，展示它占据的空间。' },
  seal: { name: '根管充填', text: '清洁、消毒后，牙医用材料充填并封闭根管，再修复牙冠部分。橙色和蓝色区分两处材料。' },
  stump: { name: '保留的牙体', text: '修复冠下面，天然牙根还在。修整后的牙体为冠留出空间，也给它提供支撑。' },
  porcelain: {
    name: '人工牙冠',
    text: '恢复外形与咬合面的外壳。它既可以覆盖修整后的天然牙，也可以由种植体上方的基台支撑。',
  },
  fixture: { name: '种植体', text: '种植体在颌骨中提供支撑。模型省略了愈合过程。种植体周围没有天然牙根那样的牙周膜。' },
  abutment: { name: '基台', text: '介于种植体和人工冠之间的连接件。金属色用于区分部件，连接螺丝等细节已简化。' },
  incisor: { name: '切牙', text: '也叫门牙。薄而宽的切缘能先把食物切成小块。' },
  canine: { name: '尖牙', text: '牙弓转角处有一枚突出的牙尖，帮助撕开食物。' },
  premolar: { name: '前磨牙', text: '位于尖牙和磨牙之间，比前牙有更宽的咬合面，可以压碎食物。' },
  molar: { name: '磨牙', text: '磨牙有宽大的咬合面，多个牙尖与对面的牙齿交错。下颌第一恒磨牙就是刚才剖开的那一颗。' },
}
