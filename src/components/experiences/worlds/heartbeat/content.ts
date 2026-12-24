import type { Place } from './circuit'
import type { Times } from './model'

/** `at` in the heart's own millimetres; `from` is the way to the camera; `wide` is the width needed, as a share of the radius. */
export type Shot = { at: [number, number, number]; from: [number, number, number]; radius: number; wide?: number }
export type PinId = 'ra' | 'rv' | 'la' | 'lv' | 'tricuspid' | 'mitral' | 'aortic' | 'pulmonary' | 'sinus' | 'node' | 'his' | 'purkinje'
export const PINS: Record<PinId, { at: [number, number, number]; down: number; always?: boolean; name: string; text: string }> = {
  ra: { at: [-41, 4, 0], down: .1, always: true, name: '右心房', text: '全身用过的血先回到这里歇一脚。墙很薄，只需要把血轻轻推进楼下的心室。' },
  rv: { at: [-3, -24, 24], down: .5, always: true, name: '右心室', text: '它只负责把血送去旁边的肺，路很近，所以墙不厚。' },
  la: { at: [-4, 8, -30], down: .2, always: true, name: '左心房', text: '从肺里回来的、装满氧气的血，先进这里。它在最靠后背的一侧。' },
  lv: { at: [22, -20, 2], down: .5, always: true, name: '左心室', text: '它要把血送到全身，从头顶到脚趾，所以墙最厚，力气最大。这颗心脏的左心室装满时约 98 毫升，每次送出约 60 毫升，比教科书常写的 70 毫升少一点，因为它个头偏小。' },
  tricuspid: { at: [-24, -12, 3], down: .9, name: '三尖瓣', text: '右边房间之间的单向门。血往下流时推开它，血想倒流时又把它推上。' },
  mitral: { at: [8, -10, -26], down: .9, name: '二尖瓣', text: '左边房间之间的单向门。它关上的那一下，就是「咚」的第一声的一部分。' },
  aortic: { at: [-2, 14, -4], down: .9, always: true, name: '主动脉瓣', text: '左心室的出口。三片小瓣，被血顶开，又被想倒流的血兜住关上。' },
  pulmonary: { at: [4, 24, 17], down: .9, name: '肺动脉瓣', text: '右心室的出口，通往肺。' },
  sinus: { at: [-50, 36, -6], down: 0, always: true, name: '起跳点', text: '学名窦房结。一小块会自己放电的肌肉，不用大脑下令，每秒左右发一次信号。' },
  node: { at: [-24, -7, -12], down: .4, always: true, name: '减速站', text: '学名房室结。信号在这里走得特别慢，每秒约 5 厘米，正好让心房先把血送完。' },
  his: { at: [6, -14, 4], down: .7, name: '主干线', text: '学名希氏束和左右束支。心房和心室之间，信号只有这一条路可走。' },
  purkinje: { at: [32, -32, 24], down: .6, name: '高速网', text: '学名浦肯野纤维。信号在这里每秒约跑 4 米，几乎同时叫醒整个心室。' },
}

export const FRONT: Shot = { at: [-2, 12, -8], from: [.16, .1, 1], radius: 88, wide: .8 }
export const OPEN: Shot = { at: [2, -10, 0], from: [.08, .95, .75], radius: 65, wide: .95 }

export type StepId = 'rooms' | 'fill' | 'top' | 'push' | 'rest'
export const STEPS: readonly StepId[] = ['rooms', 'fill', 'top', 'push', 'rest']
type Told = { tab: string; title: string; text: string; next: string; shot: Shot; slow: number; span?: (t: Times) => [number, number]; pins: readonly PinId[] }
export const BEAT: Record<StepId, Told> = {
  rooms: { tab: '四个房间', title: '楼上两间，楼下两间', text: '中间一堵墙，把左右隔开。右边是用过的血，左边是带氧的血，左右按主人的方向算。点圆点，看每个房间。', next: '看它跳一下', shot: OPEN, slow: 3, pins: ['ra', 'rv', 'la', 'lv', 'tricuspid', 'mitral'] },
  fill: { tab: '1 灌', title: '先松开，血自己流进来', text: '门开着，心室是放松的。血不用推，自己就灌进来将近八成。', next: '还差两成', shot: { at: [3, -12, -2], from: [.08, .95, .75], radius: 55, wide: 1 }, slow: 9, span: t => [t.fill - 25, t.beat + t.kick - 6], pins: ['mitral', 'tricuspid'] },
  top: { tab: '2 补', title: '楼上挤一下，补满', text: '心房收缩，把剩下的血推下去。心室这时还没动，它在等。', next: '轮到心室', shot: { at: [-3, -8, -8], from: [.08, 1, .7], radius: 50, wide: 1 }, slow: 16, span: t => [t.kick - 14, t.shut - 4], pins: ['ra', 'la'] },
  push: { tab: '3 挤', title: '进口关上，出口喷开', text: '心室一用力，进口的门被血自己顶上，这是「咚」。压力够了，出口被冲开，约 60 毫升血喷出去。', next: '然后呢', shot: { at: [4, 4, -2], from: [.05, .3, 1], radius: 66, wide: 1 }, slow: 14, span: t => [t.shut - 26, t.stop - 45], pins: ['aortic', 'lv'] },
  rest: { tab: '4 松', title: '出口关门，肌肉休息', text: '血想往回流，反而把出口的门关上，这是「哒」。心室松开，进口再打开，下一跳开始。', next: '跟着血走一圈', shot: { at: [4, 4, -2], from: [.05, .3, 1], radius: 66, wide: 1 }, slow: 12, span: t => [t.stop - 50, t.fill + 70], pins: ['aortic', 'lv'] },
}

export type WaveId = 'start' | 'wait' | 'rush' | 'after'
export const WAVES: readonly WaveId[] = ['start', 'wait', 'rush', 'after']
const SIGNAL: Shot = { at: [0, 5, 0], from: [-.12, .16, 1], radius: 80, wide: .9 }
export const WAVE: Record<WaveId, Told> = {
  start: { tab: '1 起跳', title: '一个小点，先放一下电', text: '没有谁下命令。左上角这一小块肌肉自己放电，信号像水波一样铺满心房。', next: '它停住了', shot: SIGNAL, slow: 26, span: () => [-8, 118], pins: ['sinus'] },
  wait: { tab: '2 等一等', title: '到了中间，故意慢下来', text: '信号要去心室，只有一条窄路。它在这里磨蹭约 0.1 秒，正好够心房把血送完。', next: '冲过去', shot: { at: [-8, -4, 0], from: [-.12, .2, 1], radius: 58, wide: 1 }, slow: 30, span: () => [40, 138], pins: ['node'] },
  rush: { tab: '3 冲', title: '过了站，一口气跑到底', text: '信号上了高速网，百分之几秒就传遍心室。心电图上那个尖峰，就是这一刻。', next: '肌肉呢', shot: SIGNAL, slow: 40, span: t => [122, t.shut - 6], pins: ['node', 'purkinje'] },
  after: { tab: '4 肌肉跟上', title: '电先到，肌肉再收紧', text: '光已经铺满了，心室这才开始用力。先有信号，后有心跳，每一次都是这个顺序。', next: '调调心率', shot: SIGNAL, slow: 14, span: t => [t.qrs + 20, t.beat - 6], pins: [] },
}

export const TRIP: Record<Place, { title: string; text: string }> = {
  ra: { title: '回到心脏', text: '跟着发光的这个红细胞。它刚把氧气交给身体，颜色发暗，先进右心房。' },
  rv: { title: '右心室，等一下', text: '门在身后关上，前面的门还没开。要等这一跳用力，它才会冲出去。' },
  pulm: { title: '往肺里去', text: '这条管子叫动脉，里面流的却是缺氧的血。「动脉」说的是离开心脏，不是颜色。' },
  lungs: { title: '在肺里换气', text: '血管细到红细胞只能排队走。二氧化碳出去，氧气进来，颜色变鲜红。' },
  la: { title: '再进心脏，走左边', text: '装满氧气，进左心房。所以转一整圈，要经过心脏两次。' },
  lv: { title: '最有力的一间', text: '左心室的墙最厚。它一用力，就把血送上全身的路。' },
  aorta: { title: '冲进主动脉', text: '全身最粗的动脉，先往上拐个弯，再往下走。' },
  body: { title: '去全身送氧', text: '到了细小的血管，氧气交给肌肉和大脑，颜色又暗下来。然后回家，再来一圈。' },
}
export const RATES = [{ id: 'sleep', rate: 52, name: '睡着' }, { id: 'calm', rate: 70, name: '坐着' }, { id: 'walk', rate: 110, name: '快走' }, { id: 'sprint', rate: 170, name: '冲刺' }] as const
export const FOLLOW: Shot = { at: [-4, 4, -4], from: [.02, .34, 1], radius: 72, wide: .95 }
