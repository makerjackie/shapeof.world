import {
  AIR_ROWS,
  AIR_STEP,
  NEAR,
  ROOF,
  TOWER,
  TREE,
  clamp,
  gap,
  random,
  tips,
  type Air,
  type Edge,
  type Flash,
  type Layout,
  type Mark,
  type Reach,
  type Tip,
} from './model'

/**
 * Directed dielectric breakdown in a vertical slice. Air solves ∇²φ = 0.
 * The negative channel is held at zero, the conducting ground at one.
 * After each advance, relax from the previous solution (successive over-relaxation).
 * At a tip pick a bond in the forward half-plane with weight proportional
 * to |Δφ / Δs|^η times a small directional persistence factor.
 */
class Field {
  readonly w: number
  private fixed: Uint8Array
  private v: Float32Array
  constructor(
    readonly half: number,
    readonly height: number,
  ) {
    this.w = 2 * half + 1
    this.v = new Float32Array(this.w * (height + 1))
    this.fixed = new Uint8Array(this.v.length)
    for (let y = 0; y <= height; y++) this.v.fill(1 - y / height, y * this.w, (y + 1) * this.w)
  }
  index(x: number, y: number) {
    return x + this.half + y * this.w
  }
  set(x: number, y: number, value: number) {
    const j = this.index(x, y)
    this.v[j] = value
    this.fixed[j] = 1
  }
  relax(iterations: number) {
    const { w, v, fixed, height } = this
    for (let n = 0; n < iterations; n++) {
      for (let i = w; i < w * height; i += w) {
        for (let j = i + 1; j < i + w - 1; j++) {
          if (!fixed[j]) v[j] += 0.419 * (v[j - w] + v[j + w] + v[j + 1] + v[j - 1] - 4 * v[j])
        }
        v[i] = v[i + 1]
        v[i + w - 1] = v[i + w - 2]
      }
    }
  }
  weights(x: number, y: number, dx: number, up: boolean) {
    const j = this.index(x, y + (up ? 1 : -1))
    const weight = (d: number) => {
      if (Math.abs(x + d) >= this.half || this.fixed[j + d]) return 0
      const field = (up ? 1 - this.v[j + d] : this.v[j + d]) * (d ? Math.SQRT1_2 : 1)
      return Math.max(0, field) ** 2 * (d ? 1.38 + d * dx * 0.45 : 1)
    }
    const a = weight(-1),
      b = weight(0),
      c = weight(1)
    return { a, b, c, total: a + b + c }
  }
}

type Weights = ReturnType<Field['weights']>
function draw(w: Weights, r: number) {
  const p = r * w.total
  return p < w.a ? -1 : p < w.a + w.b ? 0 : 1
}

/** The wide solve ends just above the village. Different fingers of the
 * discharge screen one another. Only the first one into the last 104 m
 * is followed by the local solve. */
export function growAir(seed: number): Air {
  const rand = random(seed)
  const floor = Math.round(NEAR / AIR_STEP),
    top = AIR_ROWS + floor
  const field = new Field(48, top)
  const nodes = [{ x: 0, y: top, us: 0, from: -1, dx: 0 }]
  let active = [0],
    elapsed = 0,
    first = 0
  while (nodes[first].y > floor) {
    field.relax(5)
    elapsed += 32 + 18 * rand()
    const choices = active
      .map((id) => {
        const p = nodes[id]
        return { id, p, w: field.weights(p.x, p.y, p.dx, false) }
      })
      .filter((it) => it.w.total > 0)
      .sort((a, b) => b.w.total - a.w.total)
    active = []
    for (const { id, p, w } of choices) {
      const strength = w.total / choices[0].w.total
      if (id !== first && (strength < 0.032 || rand() > 0.71 + 0.39 * strength)) continue
      // A weaker branch can miss a step even while it still has enough field
      // to survive. Only the leading tip sets the clock of the next advance.
      if (id !== first && rand() > 0.52 + 0.29 * strength) {
        active.push(id)
        continue
      }
      const extend = (dx: number) => {
        const x = p.x + dx,
          y = p.y - 1,
          next = nodes.length
        if (active.some((i) => nodes[i].x === x && nodes[i].y === y)) return
        field.set(x, y, 0)
        nodes.push({ x, y, dx, us: elapsed, from: id })
        if (y < nodes[first].y) first = next
        active.push(next)
      }
      const dir = draw(w, rand())
      extend(dir)
      if (active.length < 14 && rand() < 0.23 * Math.sqrt(strength)) {
        const other = dir === 0 ? (rand() < 0.5 ? -1 : 1) : -dir
        if (other < 0 ? w.a : w.c) extend(other)
      }
    }
  }
  // This scene is conditional on a leader approaching this village, not on
  // any particular strike point. Move the whole upper solution together.
  const offset = (rand() - 0.5) * 32 - nodes[first].x * AIR_STEP
  const marks = nodes.map((p) => ({ x: p.x * AIR_STEP + offset, y: NEAR + (p.y - floor) * AIR_STEP, us: p.us }))
  const main = new Set<number>()
  for (let i = first; i > 0; i = nodes[i].from) main.add(i)
  const edges: Edge[] = nodes.slice(1).map((n, i) => ({ a: marks[n.from], b: marks[i + 1], main: main.has(i + 1) }))
  return { edges, end: marks[first], duration: elapsed }
}

// Last metres. A 2 m cell resolves the competing objects. Obstacles are
// equivalent grounded electrodes, not literal profiles or protection radii.
const GRID = 2
const unit = (x: number) => Math.round(x / GRID)
function ground(field: Field, tips: Tip[]) {
  const column = (x: number, h: number) => {
    for (let y = 1; y <= unit(h); y++) field.set(unit(x), y, 1)
  }
  for (let x = -16; x <= -5; x += GRID) column(x, ROOF)
  for (const p of tips) {
    column(p.x, p.y)
    if (p.site === 'tower') for (const d of [-2, 2]) column(TOWER + d, p.y - 3)
    if (p.site === 'tree') for (const d of [-4, -2, 2, 4]) column(TREE + d, p.y - Math.abs(d))
  }
}

export function growReach(seed: number, head: Mark, layout: Layout, includeWalker = true): Reach {
  const rand = random(seed ^ 0x5b28d029)
  const field = new Field(39, 60)
  let x = unit(head.x),
    y = unit(NEAR),
    dx = 0,
    us = 0
  const down: Mark[] = [{ x: head.x, y: head.y, us }]
  for (let h = y; h < field.height; h++) field.set(x, h, 0)
  const groundTips = tips(layout).filter((tip) => includeWalker || tip.site !== 'person')
  ground(field, groundTips)
  field.relax(23)
  const fingers = groundTips.map((tip) => ({
    site: tip.site,
    x: unit(tip.x),
    y: unit(tip.y),
    dx: 0,
    path: [{ x: tip.x, y: tip.y, us: 0 }],
    credit: rand() * 0.7,
    onset: (tip.site === 'person' ? 0.048 : 0.017) + rand() * 0.018,
  }))
  for (;;) {
    const last = down[down.length - 1]
    const nearest = fingers
      .map((f) => ({ f, distance: gap(last, f.path[f.path.length - 1]) }))
      .sort((a, b) => a.distance - b.distance)[0]
    // Last common gap. Start the fast closing motion on *both* sides.
    if (nearest.distance < 20 || y <= 8) {
      const up: Reach['up'] = fingers.map(({ site, path }) => ({ site, path }))
      if (nearest.distance > last.y && last.y <= 16) up.push({ site: 'soil', path: [{ x: last.x, y: 0, us }] })
      const winner = up.length > fingers.length ? up[up.length - 1] : nearest.f
      const foot = winner.path[winner.path.length - 1]
      const duration = us + gap(foot, last) / (2 * 3)
      const junction = { x: (foot.x + last.x) / 2, y: (foot.y + last.y) / 2, us: duration }
      down.push(junction)
      winner.path.push(junction)
      return { down, up, joined: winner.site, junction, duration }
    }
    // Several numerical substeps give one optical step near the ground.
    const w = field.weights(x, y, dx, false)
    dx = draw(w, rand())
    x += dx
    y--
    field.set(x, y, 0)
    us += 5.2 + rand() * 2.5
    down.push({ x: x * GRID, y: y * GRID, us })
    field.relax(4)
    const entries = fingers.map((f) => {
      const weight = field.weights(f.x, f.y, f.dx, true)
      return { f, weight, strength: Math.sqrt(weight.total) }
    })
    const peak = Math.max(...entries.map((e) => e.strength), 0.001)
    for (const { f, weight, strength } of entries) {
      if (strength < f.onset || !weight.total) continue
      f.credit += (0.29 + rand() * 0.27) * Math.sqrt(clamp(strength / peak, 0.09, 1))
      if (f.credit < 1) continue
      f.credit--
      f.dx = draw(weight, rand())
      f.x += f.dx
      f.y++
      field.set(f.x, f.y, 1)
      if (f.path.length === 1) f.path[0].us = Math.max(0, us - 12)
      f.path.push({ x: f.x * GRID, y: f.y * GRID, us })
    }
  }
}

export function simulate(seed: number, layout: Layout, air = growAir(seed)): Flash {
  return { seed, air, reach: growReach(seed, air.end, layout) }
}
