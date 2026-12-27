import type { Place } from './circuit'
import type { Times } from './model'

/** The camera looks at a point in model millimetres from the given direction. */
export type Shot = { at: [number, number, number]; from: [number, number, number]; radius: number; wide?: number }
export type PinId = 'coronary' | 'ra' | 'rv' | 'la' | 'lv' | 'tricuspid' | 'mitral' | 'aortic' | 'pulmonary' | 'sinus' | 'node' | 'his' | 'purkinje'
type Pin = {
  at: [number, number, number]
  /** Movement at full squeeze, measured at the landmark or its valve ring. */
  shift: [number, number, number]
  kick?: [number, number, number]
  always?: boolean
  name: string
  text: string
}
export const PINS: Record<PinId, Pin> = {
  coronary: { at: [31.02, -11.39, 40.30], shift: [-3.77, -1.45, 2.84], always: true, name: '冠状动脉', text: '这条分支沿心脏前面的沟往下走。沿途更细的血管钻进心肌，把氧送到里面。' },
  ra: { at: [-41, 4, 0], shift: [2, -1, 1], always: true, name: '右心房', text: '暗红色的血从全身回来，先流进这里。心房的壁很薄，只需送血去相邻的心室。' },
  rv: { at: [-3, -24, 24], shift: [4, -4, 2], always: true, name: '右心室', text: '它把血送到附近的肺。对比另一侧的左心室，这里的肌肉薄得多。' },
  la: { at: [-4, 8, -30], shift: [1, -2, 1], always: true, name: '左心房', text: '鲜红色的血刚从肺里带回了氧。这个心房最靠近后背，平时从正面看不见。' },
  lv: { at: [22, -20, 2], shift: [4, -4, 3], always: true, name: '左心室', text: '这一圈肌肉最厚，得把血送到全身。模型里的左心室装满约 98 毫升，一次送出约 60 毫升。' },
  tricuspid: { at: [-28.8, -9.9, -.9], shift: [10, -3, 7.5], always: true, name: '三尖瓣', text: '右心房和右心室之间有三片薄瓣。心室收紧时，细细的腱索拉住瓣叶，帮助它们挡住回流的血。' },
  mitral: { at: [6.4, -8.6, -30.8], shift: [6, -4.5, 10.6], always: true, name: '二尖瓣', text: '左心室的入口只有两片瓣叶。心室放松时，心房里的血推开它们，流进心室。' },
  aortic: { at: [-.6, 12.7, -4.7], shift: [11.1, -11.9, 4.2], always: true, name: '主动脉瓣', text: '左心室的出口有三片口袋形的瓣叶。血刚想往回流，就把这三个小口袋兜满，合在一起。' },
  pulmonary: { at: [4.5, 21.8, 18.7], shift: [3.8, -10.2, 3.7], name: '肺动脉瓣', text: '右心室的出口，通往肺。' },
  sinus: { at: [-49.5, 36, -7.4], shift: [7.5, -.6, 11], kick: [1.7, -5.2, .5], always: true, name: '窦房结', text: '右心房上方有一小群细胞，能自己发出有节律的电信号。每次心跳通常都从这里开始。' },
  node: { at: [-23.4, -8.6, -14.7], shift: [5.9, -1.9, 11.2], always: true, name: '房室结', text: '这段路传得慢，每秒只有几厘米。心房和心室因此能错开时间收缩。' },
  his: { at: [-14.4, -12.1, -6.6], shift: [8.1, -2.9, 8.1], name: '希氏束', text: '信号从房室结出来，沿这条主干分到左右两侧。' },
  purkinje: { at: [26.4, -30, 15.3], shift: [3.5, -.5, 3.1], always: true, name: '浦肯野纤维', text: '心室内壁铺着一张细密的网，信号每秒能跑几米。两侧心室几乎同时收到信号。' },
}

export const FRONT: Shot = { at: [4, -1, 6], from: [-.02, .1, 1], radius: 72, wide: .86 }
export const SURFACE: Shot = { at: [17, -4, 15], from: [.48, .06, 1], radius: 63, wide: .94 }
const OPEN: Shot = { at: [2, -10, 0], from: [.08, .95, .75], radius: 65, wide: .95 }
const OUTLET: Shot = { at: [4, 4, -2], from: [.05, .3, 1], radius: 68, wide: 1 }

type Told = {
  title: string
  text: string
  shot: Shot
  slow: number
  span?: (t: Times) => [number, number]
  pins: readonly PinId[]
}

export const STEPS = ['rooms', 'fill', 'top', 'push', 'rest', 'sounds'] as const
export type StepId = typeof STEPS[number]
export const BEAT: Record<StepId, Told> = {
  rooms: {
    title: '四个房间，两条路', text: '看暗红和鲜红的血各走哪一边。点一下圆点，找找哪一间的墙最厚。',
    shot: OPEN, slow: 3, pins: ['ra', 'rv', 'la', 'lv'],
  },
  fill: {
    title: '心室放松，血流进来', text: '看两组瓣膜向心室敞开。心房还没用力，这一跳要补的血就进来了近八成。',
    shot: { at: [3, -12, -2], from: [.08, .95, .75], radius: 60, wide: 1 },
    slow: 9, span: t => [t.fill - 25, t.beat + t.kick - 6], pins: ['mitral', 'tricuspid'],
  },
  top: {
    title: '心房再推一把', text: '上面两个心房一起收紧，把剩下的血挤进心室。看左心室的读数怎样升到 98 毫升。',
    shot: { at: [-5, -7, -10], from: [.08, 1, .7], radius: 57, wide: 1 },
    slow: 18, span: t => [t.kick - 14, t.shut - 4], pins: ['ra', 'la'],
  },
  push: {
    title: '咚，心室开始收紧', text: '入口的瓣膜合上，听到第一声心音。压力升高，出口打开，左心室把血送进主动脉。',
    shot: OUTLET, slow: 14, span: t => [t.shut - 48, t.stop - 45], pins: ['aortic', 'lv'],
  },
  rest: {
    title: '哒，出口合上了', text: '血刚要往回流，就把出口的瓣膜推上。这是第二声心音。心室又松开了。',
    shot: { ...OUTLET, at: [3, 8, -2], radius: 69 }, slow: 15,
    span: t => [t.stop - 60, t.fill + 70], pins: ['aortic'],
  },
  sounds: {
    title: '哪道瓣膜刚合上？', text: '按住「咚」或「哒」慢放，松手定格。再看另一声，两次关门隔多久？',
    shot: OUTLET, slow: 7, pins: ['mitral', 'aortic'],
  },
}

export const WAVES = ['start', 'wait', 'rush', 'after'] as const
export type WaveId = typeof WAVES[number]
const SIGNAL: Shot = { at: [0, 5, 0], from: [-.12, .16, 1], radius: 75, wide: .9 }
export const WAVE: Record<WaveId, Told> = {
  start: {
    title: '第一点光从哪里亮起？', text: '窦房结先亮起来，信号传遍两个心房。心电图开头的小鼓包叫 P 波。',
    shot: SIGNAL, slow: 26, span: () => [0, 110], pins: ['sinus'],
  },
  wait: {
    title: '在房室结慢下来', text: '房室结亮起橙光，信号在这里慢下来。多出的约 0.1 秒，让心房先把血送进心室。',
    shot: { at: [-8, -4, 0], from: [-.12, .2, 1], radius: 60, wide: 1 },
    slow: 30, span: () => [40, 138], pins: ['node'],
  },
  rush: {
    title: '转眼传遍心室', text: '信号沿着发亮的细线传遍心室。拖动心电图，把白点停在 QRS 波群的尖峰。',
    shot: SIGNAL, slow: 40, span: t => [122, t.shut - 6], pins: ['his', 'purkinje'],
  },
  after: {
    title: '先有电，肌肉才动', text: '尖峰刚过，心室才开始收紧。拖到后面那道 T 波，心室的电活动开始恢复。',
    shot: SIGNAL, slow: 11, span: t => [t.qrs + 20, t.beat - 6], pins: [],
  },
}

export const TRIP: Record<Place, { title: string; text: string }> = {
  ra: { title: '回到右心房', text: '跟着光圈里的红细胞走。它把氧交给了身体，颜色暗了下来。' },
  rv: { title: '进入右心室', text: '三尖瓣在身后合上。等心室用力，红细胞就会冲向肺动脉。' },
  pulm: { title: '沿肺动脉去肺里', text: '右心室把含氧少的暗红色血送去肺。动脉指从心脏向外送血的血管。' },
  lungs: { title: '在肺里换气', text: '红细胞经过肺泡旁的细血管，带上氧，颜色变得鲜红。' },
  la: { title: '带着氧回到左心房', text: '刚去过肺，现在又回到心脏。红细胞每走一圈，都要经过心脏两次。' },
  lv: { title: '进入左心室', text: '这里的肌肉最厚。下一次收缩，红细胞就要启程去全身。' },
  aorta: { title: '冲进主动脉', text: '左心室把含氧多的鲜红色血送进主动脉。血拐过一道弯，沿分支流向全身。' },
  body: { title: '把氧交出去', text: '到了细小的血管，氧离开红细胞，进入周围组织。血又变成了暗红色。' },
}
export const FOLLOW: Shot = { at: [-4, 4, -4], from: [.02, .34, 1], radius: 85, wide: .95 }
