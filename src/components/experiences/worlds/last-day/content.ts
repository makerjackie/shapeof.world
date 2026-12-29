import type { EventId, PlaceId } from './model'
import type { LayerId } from './timeline'

export type Line = { title: string; text: string }
/** Captions with the moment they begin, in seconds or years. */
export type Script = readonly (Line & { from: number })[]
export const at = (script: Script, value: number) => { let i = 0; while (i < script.length - 1 && script[i + 1].from <= value) i++; return i }

export const FALL_SCRIPT: Script = [
  { from: -999, title: '每秒 20 公里', text: '比步枪子弹还快二十来倍。这么大的石头，大气拦不住它。' },
  { from: -7, title: '穿过大气，只要 6 秒', text: '前头碰到海面的时候，后头还在客机飞的高度以上。' },
  { from: 0, title: '撞上了', text: '海水、石灰岩和石头自己，一瞬间变成火球和蒸气。' },
  { from: 12, title: '岩石被掀成一堵墙', text: '碎石向外、向上飞。快的冲出大气层，再落回全世界。' },
  { from: 60, title: '一分钟，坑挖到了底', text: '大约 30 公里深，100 公里宽。接下来，坑底要弹回来。' },
]
export const HOLE_SCRIPT: Script = [
  { from: -1, title: '一分钟之内，30 公里深', text: '把珠穆朗玛峰放进去，还差 21 公里才到坑口。' },
  { from: 66, title: '坑底弹了回来', text: '压力太大，坚硬的岩石一时像水一样流动，坑底往上冲。' },
  { from: 150, title: '几分钟，立起一座比珠峰高的山', text: '它冲过了原来的地面，却太高、太软，撑不住自己。' },
  { from: 268, title: '山塌了，摊成一圈', text: '十分钟左右，只剩一个又宽又浅的坑，中间留下一圈石头山。2016 年，人们在海底钻到了这圈石头。' },
]
export const LAYER_TEXT: Record<LayerId, Line & { tab: string }> = {
  rock: { tab: '地震波', title: '最先到的，是地震波', text: '蓝色最快，穿过地球内部，约 20 分钟到对面。橙色最强，贴着地面走，估计一个半小时左右到对面。' },
  stones: { tab: '石雨', title: '石头从天上落回来', text: '冲出大气层的碎石，一两个小时里落回全世界，把高空烧得发亮。地面到底有多热，还在争论。' },
  sea: { tab: '海啸', title: '海啸走了两天', text: '它一小时左右冲出墨西哥湾，两天后到了世界上大多数海岸。' },
}
export const PLACE_TEXT: Record<PlaceId, { tab: string; name: string; now: string; before: Line }> = {
  gulf: { tab: '墨西哥湾', name: '墨西哥湾北岸', now: '今天的美国得克萨斯', before: { title: '离得最近的海滩', text: '傍晚，长脖子的蜥脚类沿着海边走。撞击就在海的那一头。' } },
  tanis: { tab: '塔尼斯', name: '塔尼斯', now: '今天的美国北达科他', before: { title: '河边的三角龙', text: '北半球的春天或夏天，它在河边吃蕨叶。没有任何预兆。' } },
  europe: { tab: '欧洲', name: '比利牛斯海岸', now: '今天的西班牙东北部', before: { title: '当时的欧洲是一群岛', text: '夜里，鸭嘴龙类在岸边吃草木。隔着大西洋，什么也听不见。' } },
  india: { tab: '印度', name: '德干高原', now: '今天的印度中部', before: { title: '火山早就在喷了', text: '印度那时还是大洋里的一块陆地。熔岩断断续续喷了几十万年，但多数研究认为，灭绝的主因是撞击。' } },
}
export const EVENT_TEXT: Record<EventId, Line & { row: string }> = {
  flash: { row: '火光', title: '海的那头亮了', text: '火球在地平线下面。等火光和碎石升到近 90 公里高，才从海面后头冒出来。' },
  p: { row: '第一下震动', title: '地面轻轻一抖', text: '最快的地震波到了。' },
  s: { row: '第二下震动', title: '晃得更厉害了', text: '第二种地震波到了，走得慢一些，摇得大一些。' },
  surface: { row: '最强的震动', title: '最强的一下', text: '这一波贴着地面走。整次震动估计有 10 级以上，比有记录的任何地震都大。' },
  surge: { row: '河水倒涌', title: '河水倒着涌上来', text: '震动把附近的水晃了起来，至少 10 米高，往内陆冲。被埋住的鱼，鳃里还夹着天上落下的玻璃珠。' },
  stones: { row: '石雨', title: '石雨到了', text: '满天都是发光的细线。真正落到地上的，大多是 1 毫米上下的玻璃珠。' },
  boom: { row: '巨响', title: '迟到的巨响', text: '空气里的压力波每秒走 300 多米，现在才到。速度借用 2022 年汤加火山爆发时测到的。' },
  tsunami: { row: '海啸', title: '海啸到了', text: '外海的浪超过 100 米。画面会自己升高，让你从上面看。' },
  dark: { row: '天亮了', title: '天亮了，太阳却没露面', text: '细灰和烟尘铺满高空，白天只剩一点昏光。之后两周越来越暗，直到植物没法生长。' },
}
/** Where the same event reads differently. */
export const LOCAL_TEXT: Partial<Record<PlaceId, Partial<Record<EventId, Line & { row?: string }>>>> = {
  tanis: {
    p: { title: '地面轻轻一抖', text: '最快的地震波到了。它停下嘴，抬起了头。' },
    s: { title: '晃得更厉害了', text: '第二种地震波走得慢，摇得更猛。它往后一缩。' },
    stones: { row: '玻璃雨', title: '天红了，下起玻璃雨', text: '最早的碎石 13 分钟就到了高空，把天烧红。这时成片落下来的，大多是 1 毫米上下的玻璃珠。' },
  },
  europe: { tsunami: { title: '海水退下去，又涌上来', text: '北大西洋很多海岸，离岸的浪就有 10 米以上。' }, stones: { title: '夜空亮成了红色', text: '满天都是发光的细线，从西边的海上铺过来。' } },
  india: { boom: { row: '气压波', title: '气压忽然一变', text: '离得太远，不一定听得见。空气里的压力波这时传到，气压会突然变化。' }, stones: { title: '隔着大半个地球，石头也飞来了', text: '它们在太空里飞了一个多小时，在印度的夜空里烧亮。' } },
}
export const AFTER_SCRIPT: Script = [
  { from: -1, title: '头两周，光没了', text: '细灰、硫和烟尘停在高空，挡住了太阳。' },
  { from: .05, title: '将近两年，光都不够植物生长', text: '植物先死，吃植物的跟着饿死，再轮到吃肉的。真正要命的，主要是这段日子，不是撞的那一下。' },
  { from: 1.75, title: '光回来了，冷还没走', text: '全球平均气温降了 15 到 26 °C。有的模拟里，连着三年都在零度以下。' },
  { from: 5, title: '蕨类先长回来', text: '北美的地层里，紧挨着撞击层的上面，突然几乎全是蕨类的孢子。' },
  { from: 15, title: '三十年，才大致暖回来', text: '四分之三的物种没了。恐龙只剩一支活到今天：鸟。' },
]
export const CLEAR_LINE: Line = { title: '假如天没黑', text: '撞击点附近照样被毁，可是别处的植物还能长，动物还有得吃。这是一个设想的对照，不是研究结果。' }
/** The few words written on the time slider. */
export const MARK_TEXT: Record<EventId, string> = { flash: '火光', p: '轻抖', s: '猛晃', surface: '最强', stones: '碎石', surge: '倒涌', boom: '巨响', tsunami: '海啸', dark: '天亮' }
export const LOCAL_MARK: Partial<Record<PlaceId, Partial<Record<EventId, string>>>> = { tanis: { stones: '玻璃雨' }, india: { boom: '气压' } }
/** What is still argued about, in the notes card. */
export const OPEN_QUESTIONS: readonly Line[] = [
  { title: '石头多大', text: '常见的估计是 10 到 15 公里，看假设的速度。这里用 14 公里、每秒 20 公里。' },
  { title: '什么季节', text: '塔尼斯的鱼骨说是北半球的春天，另一项研究说春天或夏天。几点钟没人知道，这里假设撞击点是傍晚。' },
  { title: '恐龙当时什么反应', text: '没有人知道。三角龙抬头、后缩、低头闭眼，都是想象的。' },
  { title: '时间怎么算的', text: '都从撞击算起，带「约」的是估算。滑杆在没事的时候走得快，出事的时候慢下来。' },
  { title: '地面有多热', text: '有的计算能点燃大片森林，有的认为落下的碎石自己挡住了热，只有局部起火。画面里的红光是示意。' },
  { title: '火山的作用', text: '德干火山在撞击前后都在喷。多数研究认为主因是撞击，火山起了多大作用还在研究。' },
  { title: '天黑冷了多久', text: '细灰、硫、烟尘各占多少，各个模型不一样：降温从 15 °C 到 26 °C 以上都有。' },
]
