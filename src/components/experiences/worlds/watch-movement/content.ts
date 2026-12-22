import type { Stage } from './stages'

export type PieceId = 'crystal' | 'hands' | 'dial' | 'motion' | 'plate' | 'barrel' | 'mainspring' | 'train' | 'escape' | 'stone' | 'fork' | 'pin' | 'balance' | 'hairspring' | 'regulator' | 'bridges' | 'winding' | 'crown' | 'case' | 'back' | 'strap'

export const PIECE_TEXT: Record<PieceId, { name: string; text: string }> = {
  crystal: { name: '表镜', text: '盖在最上面的透明罩子，挡灰挡水。好一点的表用人造蓝宝石做，很难刮花。' },
  hands: { name: '指针', text: '三根针各套在一根轴上：短的一圈 12 小时，长的一圈 1 小时，左上角的小针一圈 1 分钟。' },
  dial: { name: '表盘', text: '右上角开了一扇窗，能看见摆轮在底下来回荡。窗口一直在动，表就在走。' },
  motion: { name: '走针轮', text: '藏在表盘底下的三个小齿轮。分针转 12 圈，它们只让时针转 1 圈。' },
  plate: { name: '主夹板', text: '整枚机芯的地基。所有齿轮的轴都插在它的宝石孔里，满板的小圆斑是一下一下磨出来的。' },
  barrel: { name: '发条盒', text: '装发条的扁圆盒子，边上一圈是齿。发条在里面弹开，就推着盒子转，8 小时转一圈。' },
  mainspring: { name: '发条', text: '一条卷起来的薄钢片，整块表的力气都从这里来。卷得越紧，存得越多。为了看得清，这里画得比真的厚、圈数少。' },
  train: { name: '传动轮', text: '一个大轮推下一个小齿轴，一级比一级转得快，也一级比一级力气小。' },
  escape: { name: '擒纵轮', text: '力气传到最后就是它。它有 15 枚齿，每响一声只准走半个齿，30 声转完一圈。' },
  stone: { name: '宝石瓦', text: '两块人造红宝石，轮流挡住擒纵轮的齿。红宝石又硬又滑，两块加起来每天被撞 69 万次。' },
  fork: { name: '擒纵叉', text: '守门的小叉子：一头挡齿，一头连着摆轮。它左右只摆 12 度，摆轮经过时才动一下。' },
  pin: { name: '红宝石钉', text: '固定在摆轮轴上的一小截红宝石。摆轮每次经过中点，它进叉口一次：先推叉子，再被叉子推。' },
  balance: { name: '摆轮', text: '整块表的节拍器，一秒来回荡 4 次，响 8 声。边上那圈小金钉用来配重，让它转得匀。' },
  hairspring: { name: '游丝', text: '比头发丝还细的弹簧，一圈圈盘着。摆轮荡出去，它就把摆轮拉回来，一来一回的时间几乎不变。' },
  regulator: { name: '快慢针', text: '拨动它，游丝能活动的那一段就变长或变短。变短，表走快；变长，表走慢。' },
  bridges: { name: '夹板', text: '几块钢板像桥一样架在上面，压住齿轮的另一头。蓝色的螺丝是烧出来的颜色，红色的是宝石轴承。' },
  winding: { name: '上弦轮', text: '表冠转，它们就跟着转，把发条卷紧。旁边的小钩子只让它往一个方向走，发条才不会倒着弹回来。' },
  crown: { name: '表冠', text: '表侧面的小旋钮。拧它，就是给表上弦；拧一圈，大约够走两小时。' },
  case: { name: '表壳', text: '把所有东西装在一起的钢圈。侧面是拉丝，边角抛光，所以转动时会一亮一暗。' },
  back: { name: '底盖', text: '中间是透明的，翻过来就能看到机芯在走。' },
  strap: { name: '表带', text: '两条皮子，各用一根带弹簧的细杆卡在表耳上。' },
}

/** The pins on each picture. `at` is where the dot sits, in the movement's own millimetres, before the part travels. */
export type Mark = { piece: PieceId; part: string; at: [number, number, number]; label?: string; always?: boolean; /** Replaces the piece's name. */ name?: string; /** Goes round with its part. */ turns?: boolean }
export const MARKS: Partial<Record<Stage, Mark[]>> = {
  apart: [
    { piece: 'crystal', part: 'crystal', at: [0, -15.5, -5.4], always: true },
    { piece: 'hands', part: 'minuteHand', at: [0, 0, -3.8], always: true },
    { piece: 'dial', part: 'dial', at: [0, 13, -2.6], always: true },
    { piece: 'motion', part: 'hourWheel', at: [0, 1.9, -1.8] },
    { piece: 'plate', part: 'plate', at: [0, 14.6, -.6], always: true },
    { piece: 'barrel', part: 'barrel', at: [2.8, 10.2, .6], always: true },
    { piece: 'train', part: 'fourth', at: [-8.4, -2.6, 1.3] },
    { piece: 'fork', part: 'fork', at: [-1.7, -6.6, 2] },
    { piece: 'bridges', part: 'barrelBridge', at: [3, 13.6, 3] },
    { piece: 'balance', part: 'balance', at: [3.5, -12.7, 2.8], always: true },
    { piece: 'hairspring', part: 'hairspring', at: [3.5, -5.3, 3.3] },
    { piece: 'winding', part: 'ratchet', at: [2.8, 5.2, 3.5] },
    { piece: 'crown', part: 'crown', at: [21, 0, 1.5], always: true },
    { piece: 'case', part: 'caseBody', at: [0, 18.5, 1], always: true },
    { piece: 'back', part: 'caseBack', at: [0, 15.4, 6], always: true },
  ],
  spring: [
    { piece: 'crown', part: 'crown', at: [19.4, 0, 3.4], always: true },
    { piece: 'winding', part: 'ratchet', at: [2.8, 5.2, 3.6], always: true },
    { piece: 'mainspring', part: 'mainspring', at: [-.6, 6.6, 1.2], always: true },
  ],
  train: [
    { piece: 'barrel', part: 'barrel', at: [8.1, 6.0, 1.3], label: '8 小时一圈', always: true },
    { piece: 'train', part: 'center', at: [2.9, -1.2, 1.8], name: '1 小时一圈', always: true },
    { piece: 'train', part: 'third', at: [-6.6, 2.1, 1], name: '7 分半一圈', always: true },
    { piece: 'train', part: 'fourth', at: [-8.1, -3.7, 1.4], name: '1 分钟一圈', always: true },
    { piece: 'escape', part: 'escape', at: [-4.7, -7.9, 2], label: '不到 4 秒一圈', always: true },
  ],
  balance: [
    { piece: 'balance', part: 'balance', at: [7.5, -6.6, 3], always: true },
    { piece: 'hairspring', part: 'hairspring', at: [3, -5.8, 3.4], always: true },
    { piece: 'regulator', part: 'regulator', at: [2.9, -11, 4.7], always: true },
  ],
  seconds: [
    { piece: 'hands', part: 'secondHand', at: [0, -5.1, -2.8], name: '秒针', label: '1 分钟一圈', always: true, turns: true },
    { piece: 'train', part: 'fourth', at: [-7.9, -1.4, 1], name: '和秒针同一根轴', always: true },
    { piece: 'fork', part: 'fork', at: [-1.2, -6.8, 1.6], name: '1 秒放行 8 次', always: true },
  ],
  minutes: [
    { piece: 'hands', part: 'minuteHand', at: [0, -10.6, -3.6], name: '分针', label: '1 小时一圈', always: true, turns: true },
    { piece: 'hands', part: 'secondHand', at: [0, -3.2, -2.8], name: '秒针', label: '1 分钟一圈', always: true, turns: true },
    { piece: 'train', part: 'center', at: [2.6, 2.2, 1], name: '和分针同一根轴', always: true },
  ],
  hours: [
    { piece: 'hands', part: 'minuteHand', at: [0, -9.2, -3.6], name: '分针', label: '1 小时一圈', always: true, turns: true },
    { piece: 'hands', part: 'hourHand', at: [0, -7.1, -3.2], name: '时针', label: '12 小时一圈', always: true, turns: true },
    { piece: 'motion', part: 'minuteWheel', at: [2.4, 4.4, -1.8], name: '在这里放慢 12 倍', always: true },
  ],
  hands: [
    { piece: 'hands', part: 'secondHand', at: [0, -3.2, -2.8], name: '秒针', always: true, turns: true },
    { piece: 'hands', part: 'minuteHand', at: [0, -10.6, -3.6], name: '分针', always: true, turns: true },
    { piece: 'hands', part: 'hourHand', at: [0, -7.1, -3.2], name: '时针', always: true, turns: true },
  ],
}

/** Standing upright, the names go to the left and the right in turn so they stay apart. */
export const TALL_MARKS: Mark[] = [
  { piece: 'crystal', part: 'crystal', at: [14, 7, -5.2], always: true },
  { piece: 'hands', part: 'minuteHand', at: [0, 0, -3.8], always: true },
  { piece: 'dial', part: 'dial', at: [-13, 6, -2.6], always: true },
  { piece: 'plate', part: 'plate', at: [13.4, 6, -.6], always: true },
  { piece: 'barrel', part: 'barrel', at: [2.8, 10.2, .6] },
  { piece: 'train', part: 'fourth', at: [-9, -1.6, 1.3], always: true },
  { piece: 'fork', part: 'fork', at: [-1.7, -6.6, 2] },
  { piece: 'bridges', part: 'barrelBridge', at: [10, 9, 3], always: true },
  { piece: 'balance', part: 'balance', at: [-.6, -6.6, 2.8], always: true },
  { piece: 'winding', part: 'ratchet', at: [2.8, 8.6, 3.5] },
  { piece: 'case', part: 'caseBody', at: [15, 10, 0], always: true },
  { piece: 'back', part: 'caseBack', at: [-13, 8, 6], always: true },
]

export const CHAPTERS = ['spring', 'train', 'escape', 'balance', 'hands'] as const
export type Chapter = (typeof CHAPTERS)[number]
export const CHAPTER_NAMES: Record<Chapter, string> = { spring: '动力', train: '传力', escape: '守门', balance: '节拍', hands: '报时' }

/** One stop of the tour: what to read, and the one thing to do. `after` replaces the text once it is done. */
export const STEPS = ['spring', 'train', 'gate', 'push', 'kick', 'lock', 'balance', 'seconds', 'minutes', 'hours', 'hands'] as const
export type StepId = (typeof STEPS)[number]
export const TOUR: Record<StepId, { chapter: Chapter; title: string; text: string; act?: string; after?: { title: string; text: string }; next: string }> = {
  spring: {
    chapter: 'spring', title: '力气从这里来', text: '表里没有电池，只有一条卷着的薄钢片，叫发条。拧表冠，就是把它越卷越紧。', act: '拧一拧表冠',
    after: { title: '它一直想弹开', text: '松开手，发条就慢慢弹开，推着外面的盒子转。拧满 20 圈，够走 40 小时。' }, next: '力气传到哪去',
  },
  train: {
    chapter: 'train', title: '齿轮把力气往后传', text: '发条盒推着一串齿轮转，越往后越快。头一个 8 小时才转一圈，最后一个不到 4 秒。', act: '拿掉刹车试试',
    after: { title: '一下就放光了', text: '没有东西拦着，40 小时的力气转眼就跑完。所以得有人守门，一次只放一点点。' }, next: '谁来守门',
  },
  gate: { chapter: 'escape', title: '守门的是这把小叉子', text: '擒纵轮一直想转，被叉子上的红宝石挡住了。你听到的滴答声，就在这里。放慢了一步步看。', next: '第一步：推开' },
  push: { chapter: 'escape', title: '摆轮把门推开', text: '摆轮荡回来，轴上的红宝石钉撞进叉口，把叉子拨向一边。挡着的那块红宝石往外抽，齿就要松开了。', next: '第二步：推一把' },
  kick: { chapter: 'escape', title: '齿回推摆轮一把', text: '齿一脱锁，就顺着红宝石的斜面滑过去，顶着叉子反过来推摆轮。摆轮靠这一把补上力气，才不会停。', next: '第三步：锁住' },
  lock: { chapter: 'escape', title: '啪，又锁住了', text: '轮子刚转半个齿，另一块红宝石就接住了下一枚齿。这一撞，就是一声“滴”。一秒钟 8 次。', next: '谁在打拍子' },
  balance: {
    chapter: 'balance', title: '打拍子的是摆轮', text: '摆轮连着一圈细弹簧，叫游丝。它停着，门就不开，整块表都停着。', act: '拨它一下',
    after: { title: '一来一回，四分之一秒', text: '荡得大一点小一点，用的时间都几乎一样，表就靠它数时间。拖动滑块，换个快慢试试。' }, next: '最后变成时间',
  },
  seconds: {
    chapter: 'hands', title: '秒针：把滴答攒起来', text: '小叉子每响 8 下，正好一秒。齿轮把这些小步一下下攒起来，带着小小的秒针走。', act: '快进一分钟',
    after: { title: '走满一圈，一分钟', text: '秒针就插在这个齿轮的轴上。齿轮转一圈，针也转一圈，中间什么都不用换算。' }, next: '分针怎么走',
  },
  minutes: {
    chapter: 'hands', title: '分针：慢 60 倍', text: '秒针的齿轮，是被正中间的大轮隔着一级推动的。大轮一小时才转一圈，分针就套在它的轴上。', act: '快进一小时',
    after: { title: '秒针 60 圈，分针 1 圈', text: '齿数早就配好了，两根针永远差 60 倍。金色的弧线，就是分针走过的时间。' }, next: '时针怎么走',
  },
  hours: {
    chapter: 'hands', title: '时针：再慢 12 倍', text: '分针轴上的小齿轮，先推旁边的轮子，再由它推回中间。这么绕一下，就慢了 12 倍，带着时针走。', act: '让分针走一圈',
    after: { title: '分针一圈，时针一格', text: '一格就是一小时。抓住分针拨一拨，时针会跟着慢慢挪。给手表对时间，拨的就是这里。' }, next: '合起来看时间',
  },
  hands: {
    chapter: 'hands', title: '合起来，就是时间', text: '短的时针走过了几，就是几点；长的分针指着多少分；小的秒针在数秒。拖动指针，拨到你想要的时间。', act: '让时间跑起来',
    after: { title: '整块表就这样走起来', text: '发条出力，齿轮传力，叉子一格一格放，摆轮打拍子，指针把数好的时间指给你看。' }, next: '合上，戴回手上',
  },
}

/** What a piece can do when it is picked up on its own. */
export const PIECE_ACT: Partial<Record<PieceId, { act: string; kind: 'run' | 'wind' | 'spend'; amount: number; seconds: number }>> = {
  hands: { act: '快进 12 小时', kind: 'run', amount: 12 * 3600, seconds: 12 },
  motion: { act: '快进 12 小时', kind: 'run', amount: 12 * 3600, seconds: 12 },
  barrel: { act: '快进 8 小时', kind: 'spend', amount: .2, seconds: 6 },
  mainspring: { act: '把它卷紧', kind: 'wind', amount: 1, seconds: 5 },
  train: { act: '快进 5 分钟', kind: 'run', amount: 300, seconds: 10 },
  winding: { act: '上弦', kind: 'wind', amount: 1, seconds: 6 },
  crown: { act: '拧一拧', kind: 'wind', amount: 1, seconds: 6 },
}
/** These swing by themselves, five times slower than life. */
export const BEATING = new Set<PieceId>(['escape', 'fork', 'balance', 'hairspring'])
