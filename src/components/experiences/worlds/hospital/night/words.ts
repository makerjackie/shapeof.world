import type { Change } from './model'
import type { NightStop } from './story'

type Words = { title: string; text: string; after?: string }
/** One line of thought: he waits, why he waits, what frees him, what you would change. Text in {braces} is worked out by the model. */
export const words: Record<NightStop, Words> = {
  hospital: { title: '把一座医院变透明', text: '急诊不看谁先来，先看谁更危险。跟着老周过一夜，看他都在等什么。' },
  triage: { title: '先看轻重，不看先后', text: '老周发烧、气喘，护士定为三级。胸痛的二级病人后到，先进去。', after: '二级只等了 {quick}，老周等了 {chair}。比老周早来的四级，还坐着。' },
  exam: { title: '抽血，拍 CT，等结果', text: '进了诊室，一步接一步。{care}后医生定了：肺炎，要住院。' },
  board: { title: '楼上没有空床', text: '12 张病床都有人。病看完了，老周还得躺在急诊的诊床上。', after: '天亮了，6 张诊床有 5 张躺着等床的人。新来的只能坐着。' },
  morning: { title: '楼上走一个，楼下动一串', text: '有人出院，床位消毒铺好，老周才上楼。他腾出的诊床，马上接进下一位。', after: '别人出院，腾出床，他才动得了。急诊堵着，根子在楼上。' },
  change: { title: '多一张床，放哪儿？', text: '把这一夜重过一遍。每次只改一样，其余照旧。' },
  rooms: { title: '推门进去看看', text: '老周验过血，拍过 CT。点一个房间，看里面怎么运转。' },
}
export const results: Record<Exclude<Change, 'none'>, Words & { tab: string }> = {
  bay: { tab: '放急诊', title: '放急诊：候诊松了，等床照旧', text: '候诊的人少坐了一半多的时间。可老周还是 {up} 才上楼，一分钟没早。' },
  bed: { tab: '放楼上', title: '放楼上：上下都动了', text: '老周 {up} 就上楼，少等 {saved}。他空出的诊床，整夜接着看别人。' },
  early: { tab: '先抽血', title: '先抽血：早知道，没早上楼', text: '一分诊就抽血送检。医生早 {sooner}定下住院，可楼上还是没床。' },
  fifo: { tab: '先来先看', title: '先来先看：最急的人在等', text: '同一批人，换成谁先来谁先进。胸痛的二级病人来得晚，只能坐着等。', after: '胸痛的二级病人坐了 {sat}，还没轮到。先看轻重，他等 {quick}就进去了。' },
}
export const order = ['bay', 'bed', 'early'] as const
/** On the chairs: how urgent, and how long so far. */
export const ranks = { 1: '1级', 2: '2级', 3: '3级', 4: '4级' } as const

export const levels = {
  1: { name: '一级 · 濒危', rule: '一级要马上抢救。' },
  2: { name: '二级 · 危重', rule: '二级要在 10 分钟内得到救治。' },
  3: { name: '三级 · 急症', rule: '三级排在四级前面。等过 30 分钟，要再评估一次。' },
  4: { name: '四级 · 非急症', rule: '四级按到达顺序看。' },
} as const
export const states = {
  before: '还没到医院', desk: '正在分诊', chair: '候诊 {n}', care: '正在看病', scan: '正在拍 CT', bed: '看完了，等床 {n}', ward: '住进病房', home: '看完病，回家了',
} as const
/** What someone's place in the night means for the others. Until the doctor has decided, the level says it. */
export const meaning = {
  bed: '医生已经看完。楼上没有空床，这张诊床就一直占着。', ward: '诊床空出来，楼下才能接着看下一位。', home: '不用住院的人不等床，诊床很快就空出来。',
} as const

/** Rooms with something of their own to show. */
export const doors = [
  { id: 'lab', floor: 2, x: -9.4, y: 1.55, title: '检验科', text: '老周那管血在这里：核对条码、上机、核验，结果才回到诊室。' },
  { id: 'ct', floor: 0, x: -2.2, y: 1.55, title: 'CT 室', text: '球管绕着人转，电脑把许多角度拼成一张断层。' },
  { id: 'theatre', floor: 3, x: -3.4, y: 1.55, title: '手术室', text: '手伸到灯下，影子却很淡。' },
  { id: 'pharmacy', floor: 2, x: 4.2, y: 1.55, title: '药房', text: '夜里也有人配药。机械臂拣药，药师核对。' },
  { id: 'ward', floor: 5, x: 2.6, y: 1.55, title: '病房', text: '床边三条线，各管一件事。' },
] as const
export type Door = typeof doors[number]['id']
