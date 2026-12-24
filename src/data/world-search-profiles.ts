/**
 * Search-facing copy for the worlds that carry an extended search profile.
 * The shell uses it for the page title, meta description and the short answer
 * block; the route uses it for keywords and LearningResource structured data.
 */

export const searchPilotWorldIds = [
  'solar-system',
  'moon-voyage',
  'mandelbrot-zoom',
  'fluid-sim',
  'black-hole-flyby',
] as const

export type SearchPilotWorldId = (typeof searchPilotWorldIds)[number]

export type WorldSearchCopy = {
  title: string
  description: string
  answer: string
  queries: Array<string>
  teaches: Array<string>
}

export type WorldSearchProfile = {
  zh: WorldSearchCopy
  en: WorldSearchCopy
}

const solarSystem: WorldSearchProfile = {
  zh: {
    title: '太阳系互动模型：真实比例、卫星与旅行者号航迹',
    description:
      '在三维太阳系里切换真实比例与示意视图，查看八大行星、20 颗主要卫星和小天体，并沿 NASA 存档轨道跟随旅行者 1 号、2 号的飞掠与历史照片。',
    answer:
      '太阳系的尺寸和间距悬殊。真实比例视图让天体大小与轨道距离共用同一把线性尺子；示意视图保留天体之间的直径比例，只把轨道距离压缩，方便同屏查看。行星位置由冻结的 J2000 开普勒根数计算，卫星的初始相位与轨道朝向只是示意，不是实时星历。',
    queries: ['太阳系 3D 模型', '太阳系真实比例', '旅行者号航迹', '各行星公转周期'],
    teaches: ['天体直径与轨道距离相差多大', '行星公转周期与开普勒轨道', '主要卫星与母行星的关系', '旅行者号的飞掠路线'],
  },
  en: {
    title: 'Interactive Solar System Model: True Scale, Moons and Voyager Paths',
    description:
      'Switch a 3D Solar System between true-scale and illustrated views, inspect the eight planets, 20 selected moons and small bodies, and follow Voyager 1 and 2 along archived NASA trajectories with historical photographs.',
    answer:
      'Sizes and distances in the Solar System differ enormously. The true-scale view measures body sizes and orbital distances with one linear ruler; the illustrated view keeps the ratios between body diameters but compresses the orbital distances so everything fits on screen. Planet positions come from frozen J2000 Keplerian elements, while moon phases and orbit orientations are illustrative rather than live ephemerides.',
    queries: ['3D solar system model', 'solar system to scale', 'Voyager trajectory', 'orbital period of each planet'],
    teaches: [
      'how far apart planets are compared with their size',
      'orbital periods and Keplerian orbits',
      'which moons belong to which planet',
      'the route of the Voyager flybys',
    ],
  },
}

const moonVoyage: WorldSearchProfile = {
  zh: {
    title: '去月球要几天？坐阿波罗 11 号从点火飞到落月',
    description:
      '三分钟跟着阿波罗 11 号走完全程：点火、分级、绕地球、奔月、绕到月亮背后刹车，再听着当年的录音落月。最后几百米可以自己开，还能把土星五号按真实大小拆开。',
    answer:
      '阿波罗 11 号从起飞到进入绕月轨道用了将近 76 小时，三天多一点，起飞后 102 小时 45 分 40 秒落在静海。火箭起飞前重 2,938 吨，其中约 93% 是燃料，烧完一级扔一级，最后落回太平洋的返回舱只有 4.9 吨。',
    queries: ['地球到月球要多久', '飞到月球需要几天', '阿波罗 11 号登月过程', '土星五号有多重', '登月舱怎么着陆'],
    teaches: ['去月球的几天都在做什么', '火箭为什么要分级、一路扔', '登月舱怎样靠推力落在没有空气的月面'],
  },
  en: {
    title: 'How Long Does It Take to Get to the Moon? Ride Apollo 11 to the Surface',
    description:
      'Follow Apollo 11 in about three minutes: ignition, staging, Earth orbit, the burn for the Moon, braking behind it, and the landing with the original voices. Then fly the last few hundred metres yourself and take the Saturn V apart at true scale.',
    answer:
      'Apollo 11 reached lunar orbit almost 76 hours after launch, a little over three days, and landed 102 hours, 45 minutes and 40 seconds after lift-off. The rocket weighed 2,938 tonnes on the pad, about 93% of it fuel. Each stage was dropped once it was empty, and the capsule that came back to the Pacific weighed 4.9 tonnes.',
    queries: ['how many days to fly to the moon', 'time to travel from Earth to the Moon', 'Apollo 11 landing step by step', 'how much did the Saturn V weigh', 'lunar lander simulator'],
    teaches: [
      'what happens during the days it takes to reach the Moon',
      'why a rocket is built in stages and drops them on the way',
      'how a lander comes down on thrust alone where there is no air',
    ],
  },
}

const mandelbrotZoom: WorldSearchProfile = {
  zh: {
    title: '曼德勃罗集放大镜：沿分形边界逐层深入的在线互动',
    description:
      '在浏览器里用 GPU 实时放大曼德勃罗集，沿边界找到海马谷与螺旋；每个像素对应一个复数 c，颜色记录迭代 z²+c 多少步后逃逸，还可切换到 Julia 集。',
    answer:
      '从 z=0 出发反复计算 z²+c，若数值始终保持有界，c 就属于曼德勃罗集。画面中黑色表示在迭代上限内没有看到逃逸，彩色按逃逸所需的步数着色，色带循环使用，并不代表越亮越快。真正的边界有无限细节，本页只能用有限精度和有限迭代次数近似。',
    queries: ['曼德勃罗集放大', '曼德博集合是什么', '分形在线放大', 'z²+c 迭代'],
    teaches: ['曼德勃罗集如何由 z²+c 定义', '逃逸时间着色的读法', '分形边界的自相似与精度极限'],
  },
  en: {
    title: 'Mandelbrot Set Magnifier: Dive Along a Fractal Boundary in Your Browser',
    description:
      'Zoom into the Mandelbrot set in real time on your GPU and follow its boundary to the seahorse valley and spirals. Each pixel is a complex number c, colored by how many steps of z²+c it takes to escape; a Julia mode is included.',
    answer:
      'Start at z = 0 and keep applying z²+c: if the values stay bounded, c belongs to the Mandelbrot set. Black pixels here are ones that had not escaped within the iteration limit; the colors count the steps before escape and cycle through a palette, so a brighter shade does not mean a faster escape. The true boundary has endless detail, which this page can only approximate with finite precision and finite iterations.',
    queries: ['zoom into the Mandelbrot set', 'what is the Mandelbrot set', 'fractal zoom in browser', 'z squared plus c iteration'],
    teaches: [
      'how z²+c defines the Mandelbrot set',
      'how to read escape-time colors',
      'self-similarity and the precision limit of fractal boundaries',
    ],
  },
}

const fluidSim: WorldSearchProfile = {
  zh: {
    title: '流体涡旋模拟器：用鼠标搅动染料，看漩涡生成与消散',
    description:
      '在画布上拖动鼠标或手指，实时搅动 GPU 求解的流体；染料随水流拉长、卷起，调高黏度后细小的旋转会更快消失。',
    answer:
      '流动会带着已有的速度向前走，快慢不同的相邻水层在交界处互相卷绕，形成涡旋；黏性再把速度差一点点抹平，小涡先消失。纳维－斯托克斯方程把输运、压力与黏性写进同一个式子，这个模拟让你能亲手观察它们的效果。',
    queries: ['流体模拟器在线', '漩涡是怎么形成的', '搅咖啡为什么有旋涡', '纳维－斯托克斯方程 可视化'],
    teaches: ['涡旋怎样在速度差处出现', '黏性怎样让小尺度旋转消失', '纳维－斯托克斯方程的直观含义'],
  },
  en: {
    title: 'Fluid Vortex Simulator: Stir Dye and Watch Eddies Form and Fade',
    description:
      'Drag a mouse or finger across the canvas to stir a fluid solved on your GPU in real time. Dye stretches and rolls up with the flow, and raising the viscosity makes the smallest swirls die out sooner.',
    answer:
      'A flow carries its own velocity forward, so neighboring layers moving at different speeds wrap around each other where they meet and form vortices; viscosity then smooths the speed differences out, and the smallest eddies vanish first. The Navier–Stokes equations combine transport, pressure and viscosity, and this simulation lets you see each effect by hand.',
    queries: ['fluid simulation online', 'how do whirlpools form', 'why does stirred coffee spin', 'Navier–Stokes equations visualized'],
    teaches: [
      'how vortices appear where velocities differ',
      'how viscosity removes small-scale swirls',
      'what the Navier–Stokes equations say, intuitively',
    ],
  },
}

const blackHoleFlyby: WorldSearchProfile = {
  zh: {
    title: '黑洞长什么样？头顶那道光环，其实是一张平盘',
    description:
      '从一圈和 2019 年黑洞照片一样模糊的光开始，看清一个不自转的黑洞：让光走直线，光环当场倒成平盘；拖着黑洞划过银河，看星光被弯成圈；或者坐飞船悬停、熄火、飞越。',
    answer:
      '黑洞周围的气体像一张平放的盘。盘的远端躺在黑洞后面，光从黑洞上方绕过来，看着就像竖在头顶；盘的底面也有光从下方绕过来，成了脚下那道弧。中间那片黑是黑洞的影子，比黑洞本身（事件视界）大约 2.6 倍：靠得太近的光都被它收走了，所以黑影比黑洞大。这里的光线按广义相对论逐条计算，黑洞不自转，盘画得理想化地薄。',
    queries: ['黑洞长什么样', '黑洞为什么有光环', '引力透镜模拟', '黑洞吸积盘', '黑洞照片为什么是模糊的'],
    teaches: ['引力如何弯曲光线', '头顶和脚下的光弧从哪里来', '黑影为什么比黑洞大'],
  },
  en: {
    title: 'What Does a Black Hole Look Like? The Halo Is a Flat Disc',
    description:
      'Start from a ring as blurred as the 2019 black hole photo and bring a non-spinning black hole into focus. Make light go straight and the halo falls into a flat disc. Drag the hole across the Milky Way to bend starlight into a ring, or fly a spaceship past it.',
    answer:
      'The gas around a black hole lies in a flat disc. Its far side is behind the hole, but the light comes round over the top, so it seems to stand up above. Light from the underside comes round below and makes the second arc. The dark middle is the shadow of the black hole, about 2.6 times as wide as the hole itself (the event horizon): light that comes too close is swallowed, so the shadow is larger than the hole. Every ray is computed with general relativity, for a hole that does not spin and a disc drawn ideally thin.',
    queries: ['what does a black hole look like', 'why does a black hole have a ring of light', 'gravitational lensing simulation', 'black hole accretion disc', 'why is the black hole photo blurry'],
    teaches: [
      'how gravity bends light',
      'where the arcs above and below come from',
      'why the shadow is larger than the black hole',
    ],
  },
}

const profiles: Record<SearchPilotWorldId, WorldSearchProfile> = {
  'solar-system': solarSystem,
  'moon-voyage': moonVoyage,
  'mandelbrot-zoom': mandelbrotZoom,
  'fluid-sim': fluidSim,
  'black-hole-flyby': blackHoleFlyby,
}

export function getWorldSearchProfile(worldId: string): WorldSearchProfile | undefined {
  return Object.hasOwn(profiles, worldId) ? profiles[worldId as SearchPilotWorldId] : undefined
}
