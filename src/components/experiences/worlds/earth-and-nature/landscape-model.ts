/**
 * 雨刻出山谷：一块被抬升、被雨水侵蚀的地。
 *
 * 地貌学的标准“河流功率”模型（stream power law），加上泥沙在缓处落下来的一项：
 *   ∂h/∂t = U − K · A^m · S^n + G · Qs / A + D · ∇²h
 * U 抬升速率，A 上游汇水面积（按降雨加权），S 河道坡度，K 岩石的可蚀性，Qs 上游冲下来的泥沙，
 * G 泥沙落下来的快慢，D 坡面蠕移的扩散系数。取 m = 0.5、n = 1（Whipple & Tucker 1999；
 * 沉积项照 Yuan 等 2019）。山坡陡过临界坡度就塌下来（Burbank 等 1996）。
 *
 * 求解按 Braun & Willett (2013) 的隐式 O(n) 方法：先给每个格点找下游，
 * 再从出海口往上游逐点解，时间步再大也不会发散。洼地用 priority-flood
 * （Barnes et al. 2014）加一个极小坡度填平，水总能流到海里。
 *
 * 这里没有任何真实地形数据，地块和参数是为“看清楚”挑的，数值落在文献给出的
 * 合理范围里：见 SOURCES.md。
 */

export const GRID = 256
/** 一个格子的边长（米）。256 × 176 m ≈ 45 km，大约一座小山脉的宽度。 */
export const CELL_M = 176
/** 普通岩石的可蚀性 K（1/年，配合 m = 0.5、A 以平方米计）。 */
export const ERODIBILITY = 7e-6
/** 硬岩的可蚀性是普通岩石的几分之一。 */
export const HARD_ROCK_FACTOR = 0.12
/** 泥沙沉积系数 G（无量纲）：1 左右时，山脚会堆出冲积扇。 */
export const DEPOSITION = 1
/** 山坡能站住的最陡坡度（高差 ÷ 水平距离），约 37°；软硬不同的岩石在它上下浮动三成。 */
export const CRITICAL_SLOPE = 0.75
/** 坡面扩散系数 D（平方米/年）。 */
export const DIFFUSIVITY = 0.02
/** 按住时手下最大的抬升速率（米/年），即 4 毫米/年，和台湾中央山脉同一个量级。 */
export const MAX_UPLIFT_M_PER_YR = 0.004
/** 整块地缓慢的区域抬升（米/年），0.02 毫米/年，和安静的大陆内部差不多。 */
export const BACKGROUND_UPLIFT_M_PER_YR = 0.00002
/** 手掌的半径（米）：约 9 公里。 */
export const PALM_M = 8800
/** 降雨倍数的范围：0.25 像干旱区，1 是基准，3 像季风区。 */
export const RAIN_MIN = 0.25
export const RAIN_MAX = 3
/** 沉积项要用到这一步自己的结果，反复算几遍就收敛。 */
const SWEEPS = 3
/** 临时水位每米分几格。 */
const LEVELS_PER_M = 20
const HIGHEST_M = 9000

export type Landscape = {
  size: number
  /** 格子边长（米）。 */
  cell: number
  /** 海拔（米），海是 0。 */
  height: Float32Array
  /** 上游汇水面积（平方米，乘过降雨倍数）。 */
  area: Float32Array
  /** 每个格点的下游格点；海里的格点指向自己。 */
  receiver: Int32Array
  /** 从出海口到上游的处理顺序。 */
  order: Int32Array
  /** 可蚀性倍数：1 是普通岩石，HARD_ROCK_FACTOR 是硬岩。 */
  rock: Float32Array
  /** 岩石天生的软硬，0 软 1 硬：几公里一片，再碎成小块。 */
  grain: Float32Array
  /** 本步的抬升速率（米/年），由手的位置决定，每步之后清零。 */
  uplift: Float32Array
  /** 固定在海平面的格子：地块边缘和海湾。 */
  sea: Uint8Array
  /** 松散泥沙的厚度（米），用来画冲积扇和河滩。 */
  silt: Float32Array
  /** 上一步里每个格子净失去的厚度（米），负数是堆高的。 */
  lost: Float32Array
  /** 到八个邻居的距离（格）。格点各自偏一点，河就不会只沿着格子的八个方向走。 */
  run: Float32Array
  /** 已过去的模拟时间（年）。 */
  years: number
  /** 被冲进海里的岩石总体积（立方米）。 */
  erodedM3: number
}

const NEIGHBOURS = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
] as const

/** 确定性的小起伏，让河网从“噪声”里长出来，而不是从格子方向里长出来。 */
function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function valueNoise(x: number, y: number, scale: number, seed: number): number {
  const fx = x / scale
  const fy = y / scale
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = fx - ix
  const ty = fy - iy
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const a = hash(ix, iy, seed)
  const b = hash(ix + 1, iy, seed)
  const c = hash(ix, iy + 1, seed)
  const d = hash(ix + 1, iy + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

/** 格点偏离方格的位置（格）。画河的时候也用它。 */
export function jitter(x: number, y: number, seed = 7): readonly [number, number] {
  return [(hash(x, y, seed + 21) - 0.5) * 0.7, (hash(x, y, seed + 22) - 0.5) * 0.7]
}

function neighbourRuns(size: number, seed: number): Float32Array {
  const runs = new Float32Array(size * size * 8)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const [ox, oy] = jitter(x, y, seed)
      for (let k = 0; k < 8; k += 1) {
        const [dx, dy] = NEIGHBOURS[k]
        const [px, py] = jitter(x + dx, y + dy, seed)
        runs[(y * size + x) * 8 + k] = Math.hypot(dx + px - ox, dy + py - oy)
      }
    }
  }
  return runs
}

/** 岩石的软硬，X、Y 是公里。 */
function rockGrain(X: number, Y: number, seed: number): number {
  const bend = valueNoise(X, Y, 4.2, seed + 3) * 5
  return valueNoise(X * 0.8 + bend, Y * 0.8 - bend, 2.6, seed + 5) * 0.45
    + valueNoise(X, Y, 1.1, seed + 6) * 0.33
    + valueNoise(X, Y, 0.42, seed + 7) * 0.22
}

export function isBoundary(size: number, index: number): boolean {
  const x = index % size
  const y = (index / size) | 0
  return x === 0 || y === 0 || x === size - 1 || y === size - 1
}

/** 一块刚露出海面、几十米高的低地，带一点随机起伏，海岸弯弯曲曲。 */
export function createLandscape(size = GRID, seed = 7, cell = CELL_M): Landscape {
  const count = size * size
  const height = new Float32Array(count)
  const grain = new Float32Array(count)
  const sea = new Uint8Array(count)
  const km = cell / 1000
  const bays = Math.min(1, (size * km) / 45)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x
      const X = x * km
      const Y = y * km
      grain[i] = rockGrain(X, Y, seed)
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y) * km
      const shore = edge - bays * (3.4 * valueNoise(X, Y, 6, seed + 9) + 1.1 * valueNoise(X, Y, 1.7, seed + 10))
      if (isBoundary(size, i) || shore <= 0) {
        sea[i] = 1
        continue
      }
      const u = x / (size - 1) - 0.5
      const v = y / (size - 1) - 0.5
      const dome = Math.max(0, 1 - (u * u + v * v) * 2.4)
      const noise = valueNoise(X, Y, 3.6, seed) * 0.55 + valueNoise(X, Y, 1.4, seed + 1) * 0.3 + valueNoise(X, Y, 0.5, seed + 2) * 0.15
      height[i] = Math.min(1, shore / 1.6) * (35 + 70 * dome + 25 * noise)
    }
  }
  const landscape: Landscape = {
    size,
    cell,
    height,
    grain,
    sea,
    area: new Float32Array(count),
    receiver: new Int32Array(count),
    order: new Int32Array(count),
    rock: new Float32Array(count).fill(1),
    uplift: new Float32Array(count),
    silt: new Float32Array(count),
    lost: new Float32Array(count),
    run: neighbourRuns(size, seed),
    years: 0,
    erodedM3: 0,
  }
  route(landscape, 1)
  return landscape
}

type Scratch = {
  visited: Uint8Array
  heads: Int32Array
  next: Int32Array
  first: Int32Array
  donors: Int32Array
  stack: Int32Array
  start: Float32Array
  load: Float32Array
  cut: Float32Array
  stand: Float32Array
}

const scratches = new Map<number, Scratch>()
function scratchFor(count: number): Scratch {
  let scratch = scratches.get(count)
  if (!scratch) {
    scratch = {
      visited: new Uint8Array(count),
      heads: new Int32Array(HIGHEST_M * LEVELS_PER_M).fill(-1),
      next: new Int32Array(count),
      first: new Int32Array(count + 1),
      donors: new Int32Array(count),
      stack: new Int32Array(count),
      start: new Float32Array(count),
      load: new Float32Array(count),
      cut: new Float32Array(count),
      stand: new Float32Array(count),
    }
    scratches.set(count, scratch)
  }
  return scratch
}

/**
 * 找下游、排顺序、算汇水面积。
 *
 * priority-flood 从海岸往里“涨水”：每次取水位最低的格点，把还没访问的邻居
 * 抬到至少比它高一点点（填平洼地）。水位按 5 厘米一格分桶，不用排序。
 * 然后每个格点取坡度最陡的邻居当下游，再从出海口顺着支流往上排出处理顺序。
 */
export function route(landscape: Landscape, rain: number) {
  const { size, height, receiver, order, area, sea, cell, run } = landscape
  const count = size * size
  const { visited, heads, next, first, donors, stack } = scratchFor(count)
  const near = NEIGHBOURS.map(([dx, dy]) => dy * size + dx)
  const last = heads.length - 1
  const epsilon = 1e-3
  let level = last
  let waiting = 0
  const push = (i: number, h: number) => {
    const at = Math.min(last, (h * LEVELS_PER_M) | 0)
    next[i] = heads[at]
    heads[at] = i
    waiting += 1
    if (at < level) level = at
  }
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size

  visited.fill(0)
  for (let i = 0; i < count; i += 1) {
    if (!sea[i]) continue
    height[i] = 0
    receiver[i] = i
    visited[i] = 1
    const x = i % size
    const y = (i / size) | 0
    if (NEIGHBOURS.some(([dx, dy]) => inside(x + dx, y + dy) && !sea[(y + dy) * size + x + dx])) push(i, 0)
  }
  while (waiting > 0) {
    while (heads[level] < 0) level += 1
    const i = heads[level]
    heads[level] = next[i]
    waiting -= 1
    const floor = height[i]
    const wet = sea[i] === 1
    const x = i % size
    const y = (i / size) | 0
    for (let k = 0; k < 8; k += 1) {
      if (wet && !inside(x + NEIGHBOURS[k][0], y + NEIGHBOURS[k][1])) continue
      const j = i + near[k]
      if (visited[j]) continue
      visited[j] = 1
      if (height[j] <= floor) height[j] = floor + epsilon
      push(j, height[j])
    }
  }

  // 下游：在比自己低的邻居里取最陡的（涨水保证至少有一个）。
  first.fill(0)
  for (let i = 0; i < count; i += 1) {
    if (sea[i]) continue
    const h = height[i]
    let best = i
    let steepest = 0
    for (let k = 0; k < 8; k += 1) {
      const j = i + near[k]
      const slope = (h - height[j]) / run[i * 8 + k]
      if (slope > steepest) {
        steepest = slope
        best = j
      }
    }
    receiver[i] = best
    first[best + 1] += 1
  }

  // 顺序：先登记每个格点的支流，再从每个出海口往上游走一遍。
  for (let i = 0; i < count; i += 1) first[i + 1] += first[i]
  visited.fill(0)
  for (let i = 0; i < count; i += 1) {
    if (sea[i]) continue
    const r = receiver[i]
    donors[first[r] + visited[r]] = i
    visited[r] += 1
  }
  let cursor = 0
  for (let i = 0; i < count; i += 1) {
    if (!sea[i]) continue
    let depth = 0
    stack[depth++] = i
    while (depth > 0) {
      const at = stack[--depth]
      order[cursor++] = at
      for (let k = first[at]; k < first[at + 1]; k += 1) stack[depth++] = donors[k]
    }
  }

  // 汇水面积：从上游往下游累加，每个格子贡献自己的面积乘以降雨倍数。
  area.fill(cell * cell * rain)
  for (let k = count - 1; k >= 0; k -= 1) {
    const i = order[k]
    const r = receiver[i]
    if (r !== i) area[r] += area[i]
  }
}

/** 在格点 (cx, cy) 附近按下手：一个高斯形的抬升区，半径按米算。 */
export function pressUplift(landscape: Landscape, cx: number, cy: number, radiusM = PALM_M, strength = 1) {
  const { size, uplift, sea, cell } = landscape
  const radius = radiusM / cell
  const reach = Math.ceil(radius * 2.2)
  const rate = MAX_UPLIFT_M_PER_YR * Math.max(0, Math.min(1, strength))
  for (let y = Math.max(1, Math.floor(cy - reach)); y <= Math.min(size - 2, Math.ceil(cy + reach)); y += 1) {
    for (let x = Math.max(1, Math.floor(cx - reach)); x <= Math.min(size - 2, Math.ceil(cx + reach)); x += 1) {
      const i = y * size + x
      const u = rate * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (radius * radius))
      if (!sea[i] && u > uplift[i]) uplift[i] = u
    }
  }
}

/** 在格点附近画一块硬岩（例如石英岩、花岗岩），半径按米算。 */
export function paintHardRock(landscape: Landscape, cx: number, cy: number, radiusM: number) {
  const { size, rock, cell } = landscape
  const radius = radiusM / cell
  const reach = Math.ceil(radius)
  for (let y = Math.max(1, Math.floor(cy - reach)); y <= Math.min(size - 2, Math.ceil(cy + reach)); y += 1) {
    for (let x = Math.max(1, Math.floor(cx - reach)); x <= Math.min(size - 2, Math.ceil(cx + reach)); x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) rock[y * size + x] = HARD_ROCK_FACTOR
    }
  }
}

/**
 * 前进一步：抬升、河流下切和沉积（隐式）、山坡崩塌、坡面扩散。
 * 返回这一步里被冲进海的体积（立方米）。
 */
export function step(landscape: Landscape, dtYears: number, rain = 1): number {
  const { size, cell, height, uplift, receiver, order, area, rock, grain, sea, silt, lost, run } = landscape
  const count = size * size
  const { start, load, cut, stand } = scratchFor(count)

  let before = 0
  for (let i = 0; i < count; i += 1) {
    if (sea[i]) continue
    height[i] += (uplift[i] + BACKGROUND_UPLIFT_M_PER_YR) * dtYears
    before += height[i]
  }
  uplift.fill(0)
  route(landscape, rain)
  start.set(height)

  // Braun & Willett (2013)，n = 1：h_i ← (h_i + F·h_r) / (1 + F)，F = K·dt·A^m / L。
  // 软硬不同的岩石，K 相差几倍，山谷才会有宽有窄。
  const kdt = (ERODIBILITY * dtYears) / cell
  for (let i = 0; i < count; i += 1) {
    const r = receiver[i]
    if (r === i) continue
    const k = (((r / size) | 0) - ((i / size) | 0) + 1) * 3 + (r % size) - (i % size) + 1
    const length = run[i * 8 + (k > 4 ? k - 1 : k)]
    cut[i] = (kdt * rock[i] * Math.exp((0.5 - grain[i]) * 3.2) * Math.sqrt(area[i])) / length
    stand[i] = CRITICAL_SLOPE * (0.7 + 0.6 * grain[i]) * (rock[i] < 1 ? 1.7 : 1) * cell * length
  }

  // Yuan 等 (2019)：河水带着上游冲下来的泥沙，水越大带得越远。上游失去多少要用这一步
  // 自己的结果，所以先拿上一步的顶替，来回算几遍。
  const unit = cell * cell * rain
  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    load.set(lost)
    for (let k = count - 1; k >= 0; k -= 1) {
      const i = order[k]
      const r = receiver[i]
      if (r !== i && load[i] > 0) load[r] += load[i]
    }
    for (let k = 0; k < count; k += 1) {
      const i = order[k]
      const r = receiver[i]
      if (r === i) continue
      const settled = (DEPOSITION * Math.max(0, load[i] - lost[i]) * unit) / area[i]
      const h = (start[i] + settled + cut[i] * height[r]) / (1 + cut[i])
      // 太陡就塌：山坡不会比临界坡度更陡。
      height[i] = Math.min(h, height[r] + stand[i])
    }
    for (let i = 0; i < count; i += 1) lost[i] = sea[i] ? 0 : start[i] - height[i]
  }

  // 坡面蠕移：显式扩散，系数很小，只是把尖锐的格子棱角磨圆一点。
  const kappa = Math.min(0.2, (DIFFUSIVITY * dtYears) / (cell * cell))
  load.set(height)
  let after = 0
  for (let i = 0; i < count; i += 1) {
    if (sea[i]) {
      height[i] = 0
      continue
    }
    const h = load[i] + kappa * (load[i - 1] + load[i + 1] + load[i - size] + load[i + size] - 4 * load[i])
    height[i] = Math.max(0, h)
    after += height[i]
    silt[i] = Math.max(0, Math.min(60, silt[i] - lost[i]))
  }

  // 抬升量已经算进 before，所以差值就是被冲走的部分。
  const eroded = Math.max(0, (before - after) * cell * cell)
  landscape.years += dtYears
  landscape.erodedM3 += eroded
  return eroded
}

/** 最高的那个格点。 */
export function summitIndex(landscape: Landscape): number {
  let top = 0
  for (let i = 1; i < landscape.height.length; i += 1) if (landscape.height[i] > landscape.height[top]) top = i
  return top
}

export function maxHeight(landscape: Landscape): number {
  return landscape.height[summitIndex(landscape)]
}

/** 汇水面积超过这个值（平方米）就画成河。 */
export const RIVER_AREA_M2 = 4e6

/** 有多少个格点已经是河道：用来判断“河网长出来了”。 */
export function riverCellCount(landscape: Landscape): number {
  let rivers = 0
  for (let i = 0; i < landscape.area.length; i += 1) {
    if (!landscape.sea[i] && landscape.area[i] >= RIVER_AREA_M2 && landscape.height[i] > 1) rivers += 1
  }
  return rivers
}
