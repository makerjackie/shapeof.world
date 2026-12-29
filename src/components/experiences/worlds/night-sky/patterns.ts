// Hand-drawn paths using HIP identifiers. An asterism and a western
// constellation may share a star without sharing any of their lines.
export type Pattern = { zh: string; en: string; anchor: number; paths: number[][] }
const outline = (zh: string, en: string, anchor: number, ...paths: number[][]): Pattern =>
  ({ zh, en, anchor, paths })

// In the order of the lunar mansions. Inside each mansion follow the
// apparent shape, e.g. pass through the bend of the tail from north to south.
export const dragon = [
  outline('角宿', 'Horn', 65474, [66249, 65474]),
  outline('亢宿', 'Neck', 69427, [70755, 69701, 69427, 69974]),
  outline('氐宿', 'Root', 74785, [72622, 74785, 76333, 74392, 72622]),
  outline('房宿', 'Room', 78401, [78820, 78401, 78265, 78104]),
  outline('心宿', 'Heart', 80763, [80112, 80763, 81266]),
  outline('尾宿', 'Tail', 86228, [82396, 82514, 82729, 84143, 86228, 87073, 86670, 85927, 85696]),
  outline('箕宿', 'Winnowing Basket', 89931, [88635, 89931, 90185, 89642]),
]
// The softer strokes between mansions are an illustration. These are
// deliberately separate from the historical membership of each figure.
export const bridges = [[65474, 69427], [69974, 72622], [76333, 78820], [78265, 80112], [81266, 82396], [85927, 88635]]
export const summerStars = [
  outline('牛郎', 'Altair', 97649, [97649]),
  outline('织女', 'Vega', 91262, [91262]),
  outline('天津四', 'Deneb', 102098, [102098]),
]
export const winter = [
  outline('参宿', 'Three Stars', 26311, [27989, 26727, 27366], [26727, 26311, 25930], [25336, 25930, 24436]),
  outline('觜宿', 'Turtle Beak', 26207, [26176, 26207, 26366, 26176]),
  outline('毕宿', 'Net', 21421, [20889, 20648, 20455, 20205, 20713, 20885, 21421], [20205, 18724]),
  outline('昴宿', 'Hairy Head', 17702, [17499, 17531, 17579, 17573, 17608, 17702, 17847]),
  outline('井宿', 'Well', 31681, [30343, 30883, 31681, 32362], [32246, 32921, 34088, 35350], [30883, 32921], [31681, 34088]),
]
const spring = [
  outline('轩辕', 'Xuanyuan', 49669, [46146, 46750, 47908, 48455, 46771, 50583, 49669, 47508]),
  outline('太微右垣', 'Western Wall', 57757, [57757, 54879, 54872]),
  outline('太微左垣', 'Eastern Wall', 61941, [60129, 61941, 63090, 63608, 64241]),
  outline('轸宿', 'Chariot', 60965, [59803, 59316, 61359, 60965, 59803]),
]
const autumn = [
  outline('牛宿', 'Ox', 100345, [100345, 100064]),
  outline('虚宿', 'Emptiness', 106278, [106278, 104987]),
  outline('危宿', 'Rooftop', 109074, [109074, 109427, 107315]),
  outline('室宿', 'Encampment', 113963, [113963, 113881]),
  outline('壁宿', 'Wall', 1067, [1067, 677]),
  outline('娄宿', 'Bond', 8903, [8832, 8903, 9884]),
  outline('天仓', 'Celestial Granary', 5364, [1562, 5364]),
]
const dipper = [[54061, 53910, 58001, 59774, 54061], [59774, 62956, 65378, 67301]]
export const chinese = [
  ...winter, ...spring, ...dragon, ...autumn,
  outline('南河', 'South River', 37279, [36188, 37279]),
  outline('北斗', 'Northern Dipper', 59774, ...dipper),
  outline('五车', 'Five Chariots', 24608, [23015, 24608, 28360, 28380, 25428, 23015]),
  outline('河鼓', 'Drum at the River', 97649, [98036, 97649, 97278]),
  outline('织女', 'Weaving Girl', 91262, [91262, 91919, 91971, 91262]),
  outline('天津', 'Celestial Ford', 100453, [100453, 97165, 99639, 102098, 103413, 104887, 105138, 104732, 102488, 100453]),
  outline('天市右垣', 'Market Wall', 79593, [77070, 79593, 79882, 81377]),
  outline('十字架', 'Cross', 61084, [61084, 60718], [62434, 59747]),
]

export const orion = outline('猎户座', 'Orion', 26311,
  [26207, 27989, 26727, 27366], [24436, 25930, 25336, 26207], [26727, 26311, 25930], [26311, 26237, 26241],
  [27989, 28614, 29038, 28716, 27913], [25336, 22449], [22845, 22509, 22449, 22549, 22797, 23123])
export const westWinter = [
  orion,
  outline('金牛座', 'Taurus', 21421, [25428, 20889, 20648, 20455, 20205, 20894, 21421, 26451], [20205, 18724, 16083]),
  outline('双子座', 'Gemini', 37826, [36850, 34693, 32246, 30343, 29655], [32246, 30883, 31681],
    [37826, 36962, 35550, 34088, 32362], [35550, 35350], [33018, 34693, 36046, 36962, 37740]),
  outline('大犬座', 'Canis Major', 32349, [32349, 33160, 34045, 32349, 30324], [32349, 33152, 33579, 32759],
    [33152, 34444, 35904], [33579, 34444, 33977, 32349]),
]
const westSpring = [
  outline('狮子座', 'Leo', 49669, [47908, 50335, 50583, 49583, 49669, 54879, 57632, 54872, 50583], [54879, 54872]),
  outline('室女座', 'Virgo', 65474, [57757, 60129, 61941, 65474, 66249], [61941, 63090, 63608]),
  outline('乌鸦座', 'Corvus', 60965, [59803, 59316, 61359, 60965, 59803]),
  outline('长蛇座', 'Hydra', 46390, [42313, 42402, 42799, 43813, 43109, 42313], [43813, 45336, 46390, 47431, 48356, 49841, 51069, 52943]),
]
export const westSummer = [
  outline('天蝎座', 'Scorpius', 80763, [78820, 78401, 78265, 78104], [78401, 80112, 80763, 81266, 82396, 82514, 82729, 84143, 86228, 87073, 86670, 85927, 85696]),
  outline('人马座', 'Sagittarius', 89931, [88635, 89931, 90496, 92041, 92855, 93506, 90185, 89931, 92041],
    [88635, 90185], [92855, 93864, 93506], [92855, 93683, 95168]),
  outline('天琴座', 'Lyra', 91262, [91262, 91919, 91971, 91262], [91971, 92791, 93194, 92420, 91971]),
  outline('天鹰座', 'Aquila', 97649, [98036, 97649, 97278], [93244, 93747, 95501, 99473, 98036],
    [95501, 97649], [95501, 93805]),
  outline('天鹅座', 'Cygnus', 100453, [102098, 100453, 98110, 95947], [94779, 95853, 97165, 100453, 102488, 104732]),
]
const westAutumn = [
  outline('摩羯座', 'Capricornus', 104139, [100064, 100345, 102978, 105881, 107556, 106985, 104139, 100064]),
  outline('宝瓶座', 'Aquarius', 109074, [102618, 106278, 109074, 110395, 110960, 111497], [110960, 112961, 113136]),
  outline('飞马座', 'Pegasus', 113963, [677, 1067, 113963, 113881, 677], [113963, 112029, 109427, 107315]),
  outline('白羊座', 'Aries', 8903, [8832, 8903, 9884]),
  outline('鲸鱼座', 'Cetus', 5364, [1562, 3419, 8102, 8645, 6537, 5364, 1562], [6537, 12387, 12706, 14135]),
]
export const western = [
  ...westWinter, ...westSpring, ...westSummer, ...westAutumn,
  outline('小犬座', 'Canis Minor', 37279, [36188, 37279]),
  outline('天秤座', 'Libra', 74785, [72622, 74785, 76333, 72622, 73714]),
  outline('大熊座', 'Ursa Major', 59774, ...dipper),
  outline('南十字座', 'Crux', 61084, [61084, 60718], [62434, 59747]),
  outline('仙后座', 'Cassiopeia', 4427, [746, 3179, 4427, 6686, 8886]),
]

// These are editorial windows, not astronomical season boundaries.
const summer = [...dragon, ...summerStars]
export function group(day: number, west: boolean) {
  if (day < 66 || day >= 340) return west ? westWinter : winter
  if (day < 158) return west ? westSpring : spring
  if (day < 248) return west ? westSummer : summer
  return west ? westAutumn : autumn
}
