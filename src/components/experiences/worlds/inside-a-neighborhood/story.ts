/** Ten moments of one day, in order. The hour decides the light. */
export const steps = [
  {
    id: 'home', chapter: 'dawn', hour: 6.1,
    title: '走进一个小区', description: '204 户人家的一天，从第一扇亮灯的窗户开始。',
    note: '',
  },
  {
    id: 'water', chapter: 'dawn', hour: 6.75,
    title: '水怎么爬上二十四楼',
    description: '城市水管的压力只够到九楼。再往上，要靠楼下的泵。',
    action: '关掉加压泵', after: '泵一停，十楼往上的龙头就没水了。', undo: '打开加压泵',
    note: '城市水管的压力按 0.28 兆帕算，大约能把水顶到 28 米高，正好够到九楼。真要洗个痛快澡，水到了花洒还得剩下 10 米左右的劲，那就只到六楼。真实的小区会把高楼分成几段加压，免得低楼层的水太冲。画面里只画了一根管子。',
  },
  {
    id: 'lift', chapter: 'dawn', hour: 7.7,
    title: '一头上去，一头下来',
    description: '轿厢的另一头挂着一块对重，两边互相拉着。',
    action: '送他上 24 楼', after: '轿厢到了楼顶，对重落到楼底。两边走的路一样长。', undo: '回到一楼',
    note: '两边差得不多，电机只要搬动相差的那点重量。对重通常比空轿厢重一些，多出来的大约是满载重量的四到五成。这样空着和坐满时，电机都不用出太大的力。画面里的速度加快了。',
  },
  {
    id: 'garden', chapter: 'day', hour: 10,
    title: '花园下面停着车',
    description: '草地、树和小路，全都长在车库的屋顶上。',
    action: '把花园掀起来', after: '一层顶板，上面托着土和树，下面停着车。', undo: '盖回去',
    note: '车库在地下 5.2 米，一共画了 186 个车位。顶板上要先做防水和排水，再铺土。大树的根需要更厚的土，所以常常种在柱子上方或者土堆高的地方。',
  },
  {
    id: 'parcel', chapter: 'day', hour: 14.8,
    title: '快递只跑一趟',
    description: '包裹放进柜子就行，不用敲 204 扇门。',
    action: '取一个快递', after: '柜门弹开。什么时候来拿，你说了算。', undo: '再取一个', again: true,
    note: '取件码对应一只柜门。柜子记住哪一格空着、哪一格满着，快递员来的时候就知道还能放几件。',
  },
  {
    id: 'waste', chapter: 'day', hour: 16.3,
    title: '四只桶，四条路',
    description: '扔进哪只桶，就去哪个地方。',
    action: '扔一袋垃圾', after: '纸箱回工厂，菜叶去发酵，灯管单独处理，脏纸巾拿去烧了发电。', undo: '再扔一袋', again: true,
    note: '国家标准把生活垃圾分成四类：可回收物、有害垃圾、厨余垃圾、其他垃圾。图形全国统一。具体怎么处理，每座城市有自己的安排。',
  },
  {
    id: 'storm', chapter: 'dusk', hour: 17,
    title: '同一场雨，换一种土',
    description: '土踩得太实，存不住水。雨都跑到路上，再漫进车库。',
    action: '换成松软的土', after: '松软的土先把雨喝掉一大半，坡顶就不漫水了。', undo: '换回踩实的土',
    note: '小区按 18,480 平方米演算，15 分钟下了 28.2 毫米雨。踩实的园地只留住一成雨水，松软的留住八成。两次用的是同一场雨。坡顶高出路面 42 毫米，水没过它才会流进车库。',
  },
  {
    id: 'evening', chapter: 'dusk', hour: 18.4,
    title: '跟着一个人回家', description: '开下坡道，坐上电梯，推开十二楼的门。',
    note: '这是剪短的一段路。从车库到家里，灯、充电桩、电梯、门锁、空调和热水一样接一样开始用电。',
  },
  {
    id: 'windows', chapter: 'night', hour: 18.5,
    title: '窗户一扇扇亮起来',
    description: '下班的，放学的，做饭的，一家家都回来了。',
    action: '停一次电', after: '家里的灯全灭了，楼道的应急灯还亮着。几秒后备用发电机接手，只管消防和排水。', undo: '恢复供电',
    note: '哪一户几点亮灯是编出来的，每次都一样。停电时，应急灯靠电池先亮着。备用发电机要先转起来，国家标准要求 30 秒内供上电，画面里等 8 秒。它带不动每家每户。',
  },
  {
    id: 'night', chapter: 'night', hour: 21,
    title: '把这一天再过一遍',
    description: '拖动时间，太阳绕过去，灯亮起来，又一盏盏灭掉。',
    note: '太阳从东边升起，中午在南边，傍晚落到西边。南北向的楼，朝南的一面整天都晒得到。',
  },
] as const
export type StepId = (typeof steps)[number]['id']
export type Chapter = (typeof steps)[number]['chapter']
export type Stop = {
  id: StepId; chapter: Chapter; hour: number; title: string; description: string; note: string
  action?: string; after?: string; undo?: string; again?: boolean
}
export const ids = steps.map(s => s.id)
export const story = Object.fromEntries(steps.map(s => [s.id, s])) as Record<StepId, Stop>

/** One line for each part of the way home. */
export const homeward = [
  '开下坡道，地库的灯一路亮着。', '先把充电枪插上。', '穿过车库，走到电梯口。', '电梯带他上十二楼。',
  '走廊的灯亮了。', '到家，推门。', '放下书包，屋里的灯亮了。', '天热，先开空调。',
  '有人在洗澡，热水器开着。', '厨房里还在做饭。', '坐下来，看一会儿电视。',
] as const
