/** What is said along the way. English is in the dictionary. */
export type Stop = { from: number; title: string; text: string; /** A world that starts here. Shown only once that world is public. */ door?: string; /** What is drawn from imagination, or in made-up colours. */ note?: string }

const COLOUR = '这么小的东西没有颜色，颜色是我们配的'
export const STOPS: readonly Stop[] = [
  { from: -14.3, title: '到底了：一个碳原子核', text: '六个质子，六个中子，挤成一小团，不停地动。你身体里的碳，几乎每一个里面都是这样。', door: 'standard-model', note: '样子和颜色是示意，大小是量出来的' },
  { from: -13.25, title: '几乎什么都没有', text: '把原子放大成一座体育场，原子核只有场地中央的一颗绿豆那么大。剩下的，几乎全空着。', note: '蓝色小点是偶尔会碰到电子的地方，是示意' },
  { from: -10.7, title: '原子没有壳', text: '只有一团电子云。越亮的地方，越容易碰到电子；越往外越淡，没有哪里算是边。', note: '浓淡是算出来的，颜色是我们配的' },
  { from: -9.45, title: '原子，一颗挨着一颗', text: '每个鼓包是一颗原子。橙色一侧是 DNA，蓝紫色一侧是蛋白质，位置都是实验量出来的。', door: 'periodic-table', note: COLOUR },
  { from: -8.45, title: 'DNA 绕在线轴上', text: '一团蛋白质当线轴，DNA 在上面绕了快两圈。所有动物、植物，都是这样收拾自己的 DNA。', door: 'cell-machines', note: COLOUR },
  { from: -7.45, title: '线轴有一千万个', text: '一个荷叶细胞里的 DNA，拉直了有六十多厘米，全塞在这颗小小的细胞核里。', note: '线轴是真的样子，怎么摆是示意' },
  { from: -5.6, title: '一个活着的细胞', text: '中间的紫色圆球是细胞核。四周的绿色，是把阳光变成糖的叶绿体。', door: 'cell-division', note: '细胞的排列是示意' },
  { from: -4.5, title: '叶子是一格一格的', text: '每一格都是一个活细胞。我们刚切开叶子最上面那层，往里看。', door: 'cell-division', note: '细胞的排列是示意' },
  { from: -4.0, title: '荷叶不湿的秘密', text: '一平方毫米上有三千多个小疙瘩，上面还长着蜡做的细毛。水站不住，只好缩成珠子滚走。' },
  { from: -2.12, title: '一滴水，站在荷叶上', text: '它碰到的只是疙瘩的尖。风一吹就滚，顺手把灰也带走了。', door: 'pond-drop' },
  { from: -1.45, title: '一片荷叶', text: '叶脉从中间那一点散开，把水和养料送到每个角落。' },
  { from: -0.22, title: '蜻蜓也在这里', text: '夏天下午四点四十分，西湖边的一片荷塘。太阳从左边照过来。' },
  { from: 0.42, title: '人，在这里', text: '从原子核数过来，人在第十四格。离宇宙的边，还有二十七格。你离原子核更近。' },
  { from: 1.5, title: '湖中有岛，岛中有湖', text: '这是杭州西湖里的小瀛洲。绿色的一片片，是荷叶。', note: '按地图和卫星照片重画的' },
  { from: 3.6, title: '一座城，和它的湖', text: '一千两百多万人住在杭州。人已经看不见了，看得见的是路、江和山。' },
  { from: 5.15, title: '长江从这里入海', text: '黄色的水，是长江一路带来的泥沙。', door: 'typhoon-eye' },
  { from: 6.55, title: '一半白天，一半黑夜', text: '西湖是下午，太平洋上已经天黑。中间那道界线，一刻不停地往西走。', door: 'earth-spin-orbit', note: '云是另一天拍的' },
  { from: 8.05, title: '月亮比你想的远', text: '地球和月亮之间，能排下三十个地球。人走过最远的路，就到这里。', door: 'moon-voyage' },
  { from: 9.7, title: '从这里开始，几乎全空', text: '阳光走过这一段，要八分多钟。你看见的太阳，是八分钟以前的。', door: 'moon-pixel' },
  { from: 11.35, title: '太阳和它的行星', text: '发亮的线，是行星刚走过的路。行星自己小得看不见，光点是放大的。', door: 'solar-system', note: '光尘和小行星加亮了' },
  { from: 13.2, title: '太阳风吹出的泡泡', text: '太阳一直往外吹风，吹到这里就停了。旅行者 1 号飞了快五十年，才刚飞出去一点。', door: 'solar-system', note: '泡泡的颜色和花纹是示意' },
  { from: 14.75, title: '太阳还拽着它们', text: '无数冰块，远远地绕着太阳。偶尔有一块掉进来，就成了彗星。', door: 'solar-system', note: '奥尔特云还没人直接看见过，这是示意' },
  { from: 16.35, title: '最近的星星', text: '比邻星离我们 4.2 光年。照旅行者 1 号的速度，要飞七万多年。', door: 'three-body', note: '每颗星的位置都是真的' },
  { from: 18.0, title: '你抬头看见的，都在这里', text: '夜里肉眼能看清的星星，几乎全在这一小块。出了这块，它们就连成一片光。', note: '每颗星的位置都是真的' },
  { from: 19.8, title: '几千亿颗太阳', text: '我们的太阳在靠外的地方，离中心两万六千多光年。绕一圈，要两亿多年。', door: 'black-hole-flyby', note: '没人从外面拍过银河系，这是按测量画的' },
  { from: 21.45, title: '银河系和它的邻居', text: '仙女座星系离我们两百五十万光年，正朝我们过来。几十亿年后，它们可能会撞在一起。', door: 'galaxy-collision', note: '星系画大了，位置是真的' },
  { from: 23.4, title: '每一个亮点，都是一座银河', text: '星系喜欢挤在一起。挤成的群，又连成更大的群。', door: 'galaxy-collision', note: '星系怎么聚成堆，是真的；单个光点放大了' },
  { from: 24.45, title: '宇宙是一张网', text: '星系排成细丝，细丝结成网。网眼里，几乎什么都没有。', note: '近处按测到的星系画，远处是算出来的' },
  { from: 25.7, title: '越远，越是从前', text: '远处的光，走了几十亿年才到。往外看一步，就是往回看一步。', note: '这么远的网是算出来的，不是照片' },
  { from: 26.55, title: '看得见的宇宙，到这里', text: '最外面那圈光，走了一百三十八亿年。最后这一格，比前面四十格加起来还长九倍。', note: '再往外还有，只是光还没到' },
]
export function stopAt(x: number) { let i = 0; while (i < STOPS.length - 1 && x >= STOPS[i + 1].from) i++; return i }
