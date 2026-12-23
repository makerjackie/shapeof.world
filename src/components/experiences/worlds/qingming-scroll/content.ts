import { BANK, GATE_X } from './land'
import type { Shot } from './world'

export type StopId = 'country' | 'wharf' | 'haul' | 'under' | 'bridge' | 'shop' | 'gate' | 'inn' | 'end'
export type NoteId = 'season' | 'canal' | 'rope' | 'mast' | 'noname' | 'quarrel' | 'rail' | 'pole' | 'silk' | 'box' | 'guard' | 'camel' | 'inn' | 'incense' | 'story' | 'doctor' | 'cut' | 'fortune' | 'umbrella' | 'moat' | 'grain' | 'stilt'
export type Note = { title: string; text: string; from?: string }
/** Every caption says what the painting shows, what a text of the time says, or that scholars disagree. */
export const NOTES: Record<NoteId, Note> = {
  season: { title: '画的真是清明节吗？', text: '说法不一。多数人看作清明时节的春天。也有人从木炭、扇子和瓜这些细节，认为画的是秋天，或者认为“清明”是太平的意思。树在这里画成刚抽芽。', from: '有争议' },
  canal: { title: '一条河养活一座城', text: '“运东南之粮，凡东南方物，自此入京城，公私仰给焉。”汴河从这里连到淮河，东南的米都走这条水路。', from: '《东京梦华录》卷一' },
  grain: { title: '扛一袋，领一根签', text: '画里的脚夫从船上扛下粮袋，岸边坐着一个人在发小签子。常见的解释是计数用的，扛一趟领一根。', from: '原画可见，用途为推测' },
  stilt: { title: '伸到水边的酒店', text: '画里河北岸有几间店，屋后用木柱撑在河坡上，客人临水坐着。', from: '原画可见' },
  rope: { title: '绳子为什么系在桅顶', text: '绳子系得高，才不会刮到岸边的树和别的船。画里几个纤夫弯着腰走在前面，船在很远的后面。', from: '原画可见，理由为推测' },
  mast: { title: '桅杆是能放倒的', text: '两根木杆在顶上绑成人字形，根部能转。过桥前把它放平，过了桥再立起来。画里这条船的桅杆正在往下放，桥上桥下的人都在喊。', from: '原画可见' },
  noname: { title: '画上没写这座桥的名字', text: '后人叫它“虹桥”，因为《东京梦华录》写过东水门外七里有一座虹桥，“其桥无柱，皆以巨木虚架，饰以丹雘，宛如飞虹”。同一种桥，汴河上还有上、下土桥。', from: '桥名为后人推定' },
  quarrel: { title: '桥上堵住了', text: '两边摆满了摊子，中间一顶轿子和一匹马迎面碰上，前面的人都在挥手让路。', from: '原画可见' },
  rail: { title: '大家在看什么', text: '看桥下那条船。有人把绳子抛下去，有人翻过栏杆站在外面喊。', from: '原画可见' },
  pole: { title: '桥头的四根高杆', text: '杆顶停着一只木鸟，下面有交叉的木条。常被认作看风向用的，也有人说是标记桥的位置。', from: '用途有争议' },
  silk: { title: '彩楼欢门', text: '“凡京师酒店，门首皆缚彩楼欢门。”用木杆扎起高高的架子，再挂上彩帛，老远就能看见这里卖酒。', from: '《东京梦华录》卷二' },
  box: { title: '会发光的招牌？', text: '门口立着写“十千”“腳店”的方箱子。有人认为里面能点灯，算得上很早的灯箱广告。画的是白天，看不出它亮不亮。', from: '有争议' },
  guard: { title: '没有人守城', text: '城门口看不到守军，城楼上也没有架起防守的器具。有学者认为画家在提醒皇帝，也有学者认为只是如实画下了当时的松懈。', from: '有争议' },
  camel: { title: '骆驼往哪儿走', text: '一队骆驼驮着货正穿过城门往外走，前面有人牵着。它们常被用来说明，汴京的生意连着很远的地方。', from: '原画可见' },
  moat: { title: '护城河上的平桥', text: '这座桥有柱子，桥面是平的，下面不走大船。同一幅画里两种桥都有，正好对照。', from: '原画可见' },
  inn: { title: '正店和脚店', text: '“在京正店七十二户，此外不能遍数，其余皆谓之脚店。”正店能自己酿酒，脚店从正店买酒来卖。这家的招牌写着“孫羊店”和“正店”。', from: '《东京梦华录》卷二' },
  incense: { title: '一家香铺', text: '立着的长招牌写“劉家上色沉檀楝香”。卖的是沉香、檀香一类的好香料。', from: '原画可辨' },
  story: { title: '围着听的人', text: '街角的人围成一圈，中间那人留着大胡子。常被认作说书的，画里没有字说明。', from: '身份为推测' },
  fortune: { title: '算命摊', text: '草棚下挂着三条字：“神課”“看命”“決疑”。', from: '原画可辨' },
  umbrella: { title: '伞下卖什么', text: '大伞下挂着小牌子，写着“飲子”。饮子是煮好的汤水，凉的热的都有，走累了就在路边喝一碗。', from: '原画可辨' },
  doctor: { title: '一家诊所，也是药铺', text: '门上写着“趙太丞家”。“太丞”是太医局的官名。两旁的招牌说能治喝酒伤身。', from: '原画可辨' },
  cut: { title: '画到这里就停了', text: '卷尾停在一口井和几棵树旁边。有人认为后面还有，后来丢了；也有人认为画家就画到这里。', from: '有争议' },
}
/** `px` is where the scene sits in the 38,414-pixel scan the crops come from; `crop` is what the card shows. */
export type Stop = { id: StopId; px: number; crop: readonly [number, number, number, number]; name: string; title: string; text: string; shot: Shot; tall?: Partial<Shot>; pins: readonly { note: NoteId; label: string; at: readonly [number, number, number] }[] }
const y = BANK, S: readonly [number, number] = [0.15, -0.01]
export const STOPS: readonly Stop[] = [
  { id: 'country', px: 36700, crop: [34300, 60, 3000, 1680], name: '郊外', title: '五头驴，驮着货进城', text: '画从右边开始看。清早的村子刚醒，一队驴子走在田边的小路上。跟着它们，就到汴京。', shot: { at: [198, y + 2, -26], yaw: 0.32, pitch: 0.24, dist: 74, fov: 27, shift: S }, pins: [{ note: 'season', label: '是春天还是秋天', at: [186, y + 8, -47] }] },
  { id: 'wharf', px: 24500, crop: [22900, 60, 3000, 1680], name: '码头', title: '米从船上，一袋一袋扛下来', text: '靠岸的大船肚子圆，装得多。脚夫扛着粮袋上岸，再送进城里的粮仓。', shot: { at: [92, y + 1, 6], yaw: 0.5, pitch: 0.27, dist: 62, fov: 28, shift: S }, pins: [{ note: 'canal', label: '这些米从哪来', at: [84, 6.4, 18] }, { note: 'grain', label: '发签子的人', at: [92, y + 2.7, 1] }, { note: 'stilt', label: '水边的店', at: [58, y + 6, -9] }] },
  { id: 'haul', px: 22300, crop: [21700, 40, 2900, 1624], name: '纤夫', title: '逆着水走，要靠人拉', text: '河水往东流，进城的船往西走。五个人弯着腰在岸上拉，绳子一直连到桅杆顶。', shot: { at: [-50, 5, -36], yaw: 0.62, pitch: 0.2, dist: 74, fov: 30, shift: S }, pins: [{ note: 'rope', label: '绳子系在桅顶', at: [-30, 15, -14] }] },
  { id: 'under', px: 19990, crop: [18500, 100, 3000, 1680], name: '船要过桥', title: '船头快碰到桥了', text: '桅杆还没放完，水已经把船推横了。船上的人用长竿顶住桥，桥上的人扔下绳子。全画最紧张的一刻就在这里。', shot: { at: [12, 4, 4], yaw: 0.98, pitch: 0.2, dist: 42, fov: 34, shift: S }, pins: [{ note: 'mast', label: '正在放下的桅杆', at: [22, 8.6, 8] }, { note: 'rail', label: '看热闹的人', at: [5, 9.4, 1] }] },
  { id: 'bridge', px: 18700, crop: [17300, 100, 3000, 1680], name: '桥上', title: '桥面，就是一条街', text: '摊子从桥头摆到桥顶，中间只剩一条窄路。轿子、马和挑担的人全挤在一起。', shot: { at: [-3, 5.6, 8], yaw: -0.42, pitch: 0.5, dist: 46, fov: 30, shift: S }, pins: [{ note: 'quarrel', label: '谁给谁让路', at: [-3, 8.4, 6] }, { note: 'noname', label: '这座桥叫什么', at: [3, 9.4, -7] }, { note: 'pole', label: '杆顶的鸟', at: [-11.4, 13.4, 14.6] }] },
  { id: 'shop', px: 17050, crop: [15300, 90, 3000, 1680], name: '脚店', title: '老远就知道，这家卖酒', text: '门口的木架比楼还高，这叫彩楼欢门。小店叫脚店，招牌上写着“十千腳店”。', shot: { at: [-40, 6.5, 43], yaw: 0.72, pitch: 0.24, dist: 40, fov: 34, shift: S }, pins: [{ note: 'silk', label: '彩楼欢门', at: [-38.4, 13.2, 46] }, { note: 'box', label: '方箱子招牌', at: [-37, 4.8, 48.6] }, { note: 'umbrella', label: '伞下卖什么', at: [-22, 5.8, 38.5] }] },
  { id: 'gate', px: 7076, crop: [6100, 60, 3000, 1680], name: '城门', title: '骆驼从城门里走出来', text: '城墙是夯土的，门洞用木头架成斜角。城楼上一个守兵也看不见，大家随便进出。', shot: { at: [-172, 6.6, 25], yaw: 0.72, pitch: 0.19, dist: 62, fov: 34, shift: S }, tall: { at: [-180, 8, 26], dist: 56 }, pins: [{ note: 'guard', label: '守军在哪里', at: [GATE_X, 18, 26] }, { note: 'camel', label: '骆驼队', at: [-166, 5.4, 25.4] }, { note: 'moat', label: '有柱子的桥', at: [-150, 4.4, 30] }] },
  { id: 'inn', px: 4900, crop: [3500, 40, 3000, 1680], name: '孙羊正店', title: '城里最气派的酒楼', text: '两层楼，门前扎着更高的彩楼。门口挂着红色的长灯，旁边的街角围了一圈人在听故事。', shot: { at: [-224, 7, 18], yaw: 0.22, pitch: 0.29, dist: 50, fov: 35, shift: S }, pins: [{ note: 'inn', label: '正店', at: [-222, 14.6, 16] }, { note: 'story', label: '围着听的人', at: [-239, 5.3, 22.6] }, { note: 'incense', label: '香铺', at: [-255, 7, 17] }] },
  { id: 'end', px: 1650, crop: [820, 40, 2700, 1512], name: '卷尾', title: '最后一家，是看病的', text: '赵太丞家的门开着，画里有人抱着孩子来看病。五米多长的画，到这里停下。', shot: { at: [-290, 5, 18], yaw: 0.36, pitch: 0.33, dist: 44, fov: 32, shift: S }, pins: [{ note: 'doctor', label: '赵太丞家', at: [-296, 7.6, 15] }, { note: 'cut', label: '画到这里就停了', at: [-309, 5, 24] }] },
]
/** The first view: the bridge from the water downstream, with the town and its gate behind. */
export const COVER: Shot = { at: [1, 3.6, 0], yaw: 1.24, pitch: 0.1, dist: 69, fov: 30, shift: [0.19, 0.03], sway: 0.035 }
export const LAB_SHOT: Shot = { at: [0, 3.6, 0], yaw: 1.02, pitch: 0.11, dist: 45, fov: 30, shift: [0.14, -0.01], sway: 0.03 }
export const DAY_SHOT: Shot = { at: [-6, 4, 6], yaw: 1.15, pitch: 0.125, dist: 82, fov: 31, shift: [0.13, 0.03], sway: 0.07 }

const eye = (s: Shot) => ({ at: s.at, /** How far the view drifts to either side by itself. */ drift: (s.sway ?? 0.045) * s.dist, eye: [s.at[0] + Math.sin(s.yaw) * Math.cos(s.pitch) * s.dist, s.at[1] + Math.sin(s.pitch) * s.dist, s.at[2] + Math.cos(s.yaw) * Math.cos(s.pitch) * s.dist] as const })
/** Lines of sight that trees and extra houses must leave open. */
export const SIGHTS = [COVER, LAB_SHOT, DAY_SHOT, ...STOPS.map(s => s.shot)].map(eye)
/** The same views on an upright phone, which stands about twice as far back and sees a narrower slice. */
export const TALL_SIGHTS = [COVER, LAB_SHOT, DAY_SHOT, ...STOPS.map(s => ({ ...s.shot, ...s.tall }))].map(s => eye({ ...s, dist: s.dist * 2.1 }))

export type PlaceId = 'top' | 'boat' | 'wharf' | 'market' | 'cross'
export const PLACES: Record<PlaceId, { name: string; at?: readonly [number, number, number] }> = {
  top: { name: '桥头', at: [-13, 33.5, -0.42] }, boat: { name: '船上' }, wharf: { name: '码头', at: [104, -6, 2.57] }, market: { name: '城外的街', at: [-50, 33, 1.62] }, cross: { name: '城里', at: [-206, 27, 1.52] },
}
/** What passers-by say about themselves when touched. Kinds follow figures in the painting. */
export const FOLK_NOTES: Record<string, Note> = {
  worker: { title: '做工的人', text: '短上衣，裤脚扎起来，方便走路和干活。画里大多数人都这样穿。', from: '原画可见' },
  scholar: { title: '穿长衫的人', text: '长衫到脚面，头上戴硬挺的黑头巾，叫幞头。读书人和做官的多是这样。', from: '原画可见' },
  woman: { title: '街上的女人', text: '画里几百个人，女人只有二十个上下。有人坐轿子，有人在门口买花。这里放得比原画多。', from: '人数为约数，各家数法不同' },
  porter: { title: '挑担的小贩', text: '一根扁担，两头挂筐，走到哪儿卖到哪儿。', from: '原画可见' },
  sack: { title: '扛粮的脚夫', text: '粮仓下货时，“有袋家，每人肩两石布袋”。两石米有一百多公斤，比一个大人还重。', from: '《东京梦华录》卷一' },
  hat: { title: '戴斗笠的行人', text: '斗笠挡太阳也挡雨，手里的长杆走远路时能撑一把。', from: '原画可见' },
  child: { title: '小孩', text: '头顶扎两个小髻。画里有的孩子被大人牵着，有的自己跑来跑去。', from: '原画可见' },
  sit: { title: '坐着的人', text: '他在歇脚，也可能在等生意。高桌子配长凳，在宋代已经很平常。', from: '原画可见' },
  lean: { title: '看热闹的人', text: '他靠着栏杆往外看。画里桥上、船头、护城河边，到处都有这样的人。', from: '原画可见' },
  haul: { title: '出力的人', text: '身子往前倾，把全身的重量压上去。拉纤、摇橹都靠这一下。', from: '原画可见' },
  wave: { title: '正在喊的人', text: '他举着手提醒船上的人。画里至少有好几个人都在做这个动作。', from: '原画可见' },
  rider: { title: '骑马的人', text: '前面有人开路，后面有人跟着，看来是个有身份的人。', from: '身份为推测' },
  donkey: { title: '驴', text: '画里拉车、驮货、骑人的，多半是驴和骡子。马很少见，那时候马缺得厉害。', from: '原画可见，原因为常见解释' }, horse: { title: '马', text: '北宋买不到足够的好马，城里骑马的人不多。', from: '原画可见' },
  ox: { title: '拉车的牛', text: '两头牛拉一辆大车，车棚用席子盖着。', from: '原画可见' }, camel: { title: '骆驼', text: '背上驮着货，正往城外走。', from: '原画可见' }, pig: { title: '猪', text: '猪也走大街进城。书里说每天傍晚赶进城的猪，“每群万数”，只要十几个人赶。', from: '《东京梦华录》卷二' },
}
/** Things to find while walking. */
export const SPOTS: readonly { note: NoteId; label: string; at: readonly [number, number, number] }[] = [
  ...STOPS.flatMap(s => s.pins), { note: 'fortune', label: '算命摊', at: [-134, 5.6, 14] }, { note: 'umbrella', label: '饮子摊', at: [-231, 5.4, 20.5] }, { note: 'silk', label: '城里的彩楼', at: [-261, 9, 16.5] },
]
