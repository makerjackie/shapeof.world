/**
 * 让这块地按时间往前走，再把结果整理成画面要的两张表。
 * 平时在后台线程里跑（valley.worker.ts），画面不会因为计算卡住；测试里直接用。
 */
import {
  GRID,
  PALM_M,
  RIVER_AREA_M2,
  createLandscape,
  jitter,
  paintHardRock,
  pressUplift,
  step,
  summitIndex,
  type Landscape,
} from './landscape-model'

/** flat：一块平地。range：开场那条山脉，自己长起来。 */
export type Ground = 'flat' | 'range'

export type Drive = {
  /** 手按着的格点，没按是 null。 */
  push: readonly [number, number] | null
  /** 正在画硬岩的格点。 */
  rock: readonly [number, number] | null
  rain: number
  /** 真实的 1 秒里过去多少年，0 是停住。 */
  speed: number
  /** 走到这个年份就停。 */
  until: number
}

export type Frame = {
  /** 第几块地：换一块新地就加一。 */
  ground: number
  /** 每个格子四个数：海拔（米，海里是负数）、log10 汇水面积、泥沙厚度（米）、是不是硬岩。 */
  land: Float32Array
  /** 每个格子的那一小段河：起点 x、y，终点 x、y，从格子中心算起，单位是格。 */
  river: Float32Array
  years: number
  summit: number
  peak: readonly [number, number]
  erodedM3: number
  /** 山顶高度的记录，每 SAMPLE_YEARS 一个。 */
  history: ReadonlyArray<number>
}

export const STILL: Drive = { push: null, rock: null, rain: 1, speed: 0, until: Infinity }
export const SAMPLE_YEARS = 20_000
/** 一步最多跨多少年：再大，河网就来不及跟着变。 */
const LONGEST_STEP = 20_000
/** 开场那条山脉抬升多久。 */
export const RANGE_YEARS = 2_200_000
const ROCK_BRUSH_M = 1050
/** 海里的格子在画面上低一点，海岸线才能落在两个格子之间。 */
const SEABED_M = -24

export class Simulation {
  landscape: Landscape = createLandscape()
  history: number[] = []
  private kind: Ground = 'flat'
  private count = 0
  private owed = 0
  private flow = new Float32Array(GRID * GRID)
  private nodes = new Float32Array(GRID * GRID * 2)
  private smooth = new Float32Array(GRID * GRID * 2)
  private main = new Int32Array(GRID * GRID)
  private plain = new Float32Array(GRID * GRID)
  private blurred = new Float32Array(GRID * GRID)

  start(kind: Ground) {
    this.kind = kind
    this.landscape = createLandscape()
    this.history = [this.landscape.height[summitIndex(this.landscape)]]
    this.owed = 0
    this.count += 1
    this.flow.set(this.landscape.area.map(Math.log10))
  }

  /** 还有没有要算的。 */
  busy(drive: Drive): boolean {
    const { years } = this.landscape
    return drive.rock !== null || (drive.speed > 0 && years < drive.until) || (this.kind === 'range' && years < RANGE_YEARS)
  }

  /** 往前走一会儿。budgetMs 是这一次最多算多久。返回地形变了没有。 */
  advance(drive: Drive, seconds: number, budgetMs = 24): boolean {
    const { landscape } = this
    const rising = this.kind === 'range' && landscape.years < RANGE_YEARS
    const speed = rising ? RANGE_YEARS / 1.6 : drive.speed
    const until = rising ? RANGE_YEARS : drive.until
    let changed = false
    if (drive.rock && !rising) {
      paintHardRock(landscape, drive.rock[0], drive.rock[1], ROCK_BRUSH_M)
      changed = true
    }
    // 来不及算的时间就不要了：慢的设备上时间走得慢一点，但不会越欠越多。
    this.owed = Math.min(this.owed + speed * seconds, speed * 0.25)
    const begun = performance.now()
    while (this.owed > 200 && landscape.years < until && performance.now() - begun < budgetMs) {
      const years = Math.min(this.owed, LONGEST_STEP, until - landscape.years)
      if (rising) this.pushRange()
      else if (drive.push) pressUplift(landscape, drive.push[0], drive.push[1], PALM_M)
      step(landscape, years, rising ? 1 : drive.rain)
      this.owed -= years
      changed = true
      if (landscape.years >= this.history.length * SAMPLE_YEARS) this.history.push(landscape.height[summitIndex(landscape)])
    }
    if (landscape.years >= until) this.owed = 0
    return changed
  }

  /** 开场的山脉：沿一条弯的线抬，中间高两头低。 */
  private pushRange() {
    for (let k = 0; k <= 12; k += 1) {
      const t = k / 12
      const x = 0.24 + 0.56 * t
      const y = 0.6 - 0.24 * t + 0.07 * Math.sin(t * 6.6)
      pressUplift(this.landscape, GRID * x, GRID * y, PALM_M * (0.62 + 0.16 * Math.sin(t * 9 + 1)), 0.62 + 0.3 * Math.sin(t * Math.PI) + 0.1 * Math.sin(t * 13))
    }
  }

  /** 平地上的水总沿着格子一条一条地走，留下整齐的细沟。画之前把平缓的地方抹匀，山不动。 */
  private smoothPlains(): Float32Array {
    const { size, cell, height, sea } = this.landscape
    const { plain, blurred } = this
    const count = size * size
    plain.set(height)
    for (let round = 0; round < 3; round += 1) {
      blurred.set(plain)
      for (let i = 0; i < count; i += 1) {
        if (sea[i]) continue
        plain[i] = blurred[i] * 0.25
          + (blurred[i - 1] + blurred[i + 1] + blurred[i - size] + blurred[i + size]) * 0.125
          + (blurred[i - size - 1] + blurred[i - size + 1] + blurred[i + size - 1] + blurred[i + size + 1]) * 0.0625
      }
    }
    for (let i = 0; i < count; i += 1) {
      if (sea[i]) continue
      const steep = Math.hypot(blurred[i + 1] - blurred[i - 1], blurred[i + size] - blurred[i - size]) / (2 * cell)
      const keep = Math.min(1, Math.max(0, (steep - 0.05) / 0.16))
      plain[i] += (height[i] - plain[i]) * keep
    }
    return plain
  }

  /** 整理成画面要的样子，写进给定的两张表。 */
  frame(land: Float32Array, river: Float32Array): Frame {
    const { landscape, flow, nodes, smooth, main, blurred } = this
    const { size, height, area, silt, rock, sea, receiver, order } = landscape
    const count = size * size
    const flats = this.smoothPlains()
    const thin = Math.log10(RIVER_AREA_M2) - 0.3
    main.fill(-1)
    for (let i = 0; i < count; i += 1) {
      // 河改道的时候，旧的慢慢干，新的慢慢满。
      flow[i] += (Math.log10(area[i]) - flow[i]) * 0.4
      land[i * 4] = sea[i] ? SEABED_M : flats[i]
      land[i * 4 + 1] = sea[i] ? 0 : flow[i]
      land[i * 4 + 2] = silt[i]
      land[i * 4 + 3] = rock[i] < 1 ? 1 : 0
      const [ox, oy] = jitter(i % size, (i / size) | 0)
      nodes[i * 2] = ox
      nodes[i * 2 + 1] = oy
    }
    // 每个格点的主要来水，用来把一格一格的折线拉顺。
    for (let k = count - 1; k >= 0; k -= 1) {
      const i = order[k]
      const r = receiver[i]
      if (r !== i && area[i] >= RIVER_AREA_M2 * 0.4 && (main[r] < 0 || area[i] > area[main[r]])) main[r] = i
    }
    for (let round = 0; round < 3; round += 1) {
      smooth.set(nodes)
      for (let i = 0; i < count; i += 1) {
        const up = main[i]
        const down = receiver[i]
        if (up < 0 || down === i) continue
        const ux = (up % size) - (i % size) + smooth[up * 2]
        const uy = ((up / size) | 0) - ((i / size) | 0) + smooth[up * 2 + 1]
        const dx = (down % size) - (i % size) + smooth[down * 2]
        const dy = ((down / size) | 0) - ((i / size) | 0) + smooth[down * 2 + 1]
        nodes[i * 2] = clampCell(smooth[i * 2] * 0.5 + (ux + dx) * 0.25)
        nodes[i * 2 + 1] = clampCell(smooth[i * 2 + 1] * 0.5 + (uy + dy) * 0.25)
      }
    }
    for (let i = 0; i < count; i += 1) {
      const r = receiver[i]
      const dry = sea[i] || flow[i] < thin
      river[i * 4] = nodes[i * 2]
      river[i * 4 + 1] = nodes[i * 2 + 1]
      river[i * 4 + 2] = dry ? nodes[i * 2] : (r % size) - (i % size) + nodes[r * 2]
      river[i * 4 + 3] = dry ? nodes[i * 2 + 1] : ((r / size) | 0) - ((i / size) | 0) + nodes[r * 2 + 1]
    }
    // 标高度的那根线立在整座山最高的地方，不追着一两块孤零零的石头跑。
    let top = 0
    for (let i = 1; i < count; i += 1) if (blurred[i] > blurred[top]) top = i
    return {
      ground: this.count,
      land,
      river,
      years: landscape.years,
      summit: height[summitIndex(landscape)],
      peak: [top % size, (top / size) | 0],
      erodedM3: landscape.erodedM3,
      history: this.history.slice(-400),
    }
  }
}

const clampCell = (v: number) => Math.max(-0.95, Math.min(0.95, v))
