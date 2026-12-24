/** What the page says. Keys are Chinese; the English is in src/i18n/experience-en-overrides/light-speed.json. */
import type { PlaceId } from './physics'
type Words = { title: string; text: string }

export const flyWords = {
  rest: { title: '停着，两只钟一样快', text: '星星各在各的位置。把油门往前推。' },
  half: { title: '星星开始往前挤', text: '像在雨里跑，雨点都迎面打来。两只钟才差一点点。' },
  fast: { title: '前面变蓝，后面变暗', text: '迎面来的星光被压短，偏蓝。背后追来的被拉长，偏红，再红就看不见了。' },
  near: { title: '半边天挤进一小圈', text: '平时抬头能看到的整片星空，现在都在窗子正中那一小圈里。左边的屏幕看的是船尾，已经黑了。' },
  edge: { title: '还是没追上', text: '只差万分之一。再推，也只是在小数点后面多添几个 9。前灯打出去的光，照样以光速离开你。' },
} as const satisfies Record<string, Words>

export const lampWords = {
  going: { title: '同一束光，两个人量', text: '上面的人坐在船上，下面的人站在路边。等光跑一会儿，看各自量到什么。' },
  rest: { title: '船没动，两边一样', text: '推一下油门，盯住下面那条。' },
  done: { title: '两边量到的光速一样', text: '船上的人说，光甩开了我一大截。路边的人说，光只领先一点点。可他们用自己的钟和尺一算，光速一模一样。' },
} as const satisfies Record<string, Words>

export const clockWords = {
  rest: { title: '光弹一个来回，算一下', text: '船上和路边，装的是同样的钟。推一下油门。' },
  going: { title: '光速不让步，让步的是时间', text: '船在飞，从路边看，船上的光走的是斜线，路更长。光又不能走得更快，这一下只好更久。' },
} as const satisfies Record<string, Words>

export const farWords = {
  start: { title: '一直用 1 g 推着走', text: '推力和你在地球上的体重一样，坐着很自在。前一半路加速，后一半掉头刹车。' },
  gap: { title: '两只钟拉开了', text: '速度过了光速的八成。地球上过一年，船上只要半年，差距还在变大。' },
  dot: { title: '整片天缩成一团', text: '船上才过几年。所有的星星，都挤在正前方那一小团里。' },
  ember: { title: '前面升起一颗新太阳', text: '那是宇宙大爆炸的余晖。平时冷得看不见，船迎着它冲，把它压成了可见光。星星反而看不见了。' },
  turn: { title: '走到一半，掉头刹车', text: '发动机转到前面去顶着。光都落在船尾，窗外一片黑。' },
  brake: { title: '窗外全黑，船在减速', text: '看左边的小屏幕，光在身后。每刹一点，它就暗一点。' },
  back: { title: '慢下来了', text: '左边的屏幕里，那一小团光又散开成满天的星星。快到了。' },
  face: { title: '停稳了，转个身', text: '看看到了哪里。' },
} as const satisfies Record<string, Words>

export const placeWords: Record<PlaceId, { name: string; there: Words; home: Words }> = {
  proxima: { name: '比邻星', there: { title: '到了，离太阳最近的恒星', text: '比邻星只有太阳的七分之一大。看左边的屏幕：太阳成了仙后座旁边多出来的一颗星。' }, home: { title: '到家，钟对不上了', text: '你老了 7 岁，留在地球上的双胞胎老了将近 12 岁。' } },
  centre: { name: '银河系中心', there: { title: '到了，你老了 20 岁', text: '天上挤满了星，没有黑夜。地球上已经过了两万七千年，是人类有文字以来的五倍。' }, home: { title: '到家，钟对不上了', text: '你离家 40 年。地球上过了五万三千年，没有人记得你出发过。' } },
  andromeda: { name: '仙女座星系', there: { title: '到了另一个星系', text: '满天没有一颗认识的星。路远了快一百倍，你只多老了 9 岁，地球上却过了 250 万年。' }, home: { title: '到家，钟对不上了', text: '你离家 57 年。地球上过了 500 万年。' } },
}

export const leftOut: readonly Words[] = [
  { title: '燃料', text: '没有哪种火箭做得到。就算把燃料全部变成光往后喷，去比邻星停下来，每 1 吨船出发时要有 39 吨；去银河系中心，要 7.6 亿吨。' },
  { title: '路上的灰', text: '太空不是空的。0.99 倍光速时，哪怕每立方厘米只有一个氢原子，船头每平方米也要挨大约 190 万瓦，像一千四百个太阳同时晒着。一粒 1 毫克的沙撞上来，等于 130 吨炸药。' },
  { title: '量到的，不是看到的', text: '船外的两幕，画的是量出来的样子：飞得越快，船越短。用眼睛看不是这样。光从船的各处走到眼睛有先后，一个球看上去还是圆的，只像转了个角度。' },
  { title: '到底谁的钟慢', text: '匀速飞的时候，双方都量到对方的钟慢。画面里的「地球」，指沿路一串和地球对好的钟，船一路经过它们。掉头回来的那个人真的更年轻，因为只有他换过方向。' },
  { title: '不是因为船变重了', text: '船上的人一直觉得推力一样大，船也没有变重。只是在地球看来，每推一次，速度只往光速挪近一点点，永远差一截。' },
  { title: '画出来的部分', text: '船和窗台上的东西是画的。匀速飞的时候人会飘起来，这里没画。星星的亮度压缩过，好让暗的也看得见。路上用的一直是地球看到的星空；银河系中心和仙女座那边没有星表，是示意。' },
]
