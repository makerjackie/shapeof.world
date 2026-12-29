import * as THREE from 'three'
import { Batch, plain, white, type Swatch } from './geometry'
import { LANES, randomStream } from './model'
import { Print } from './print'

/* The dairy case, in metres. The milk shelf is y = 0, its front edge z = 0.08. */

export const PITCH = 0.112
export const ROW = 0.104
export const LEVEL = 0.43
/** The shelf slopes to the front on rollers, so the next carton slides up by itself. */
export const FLOOR = 0.012
export const laneX = (lane: number) => (lane - (LANES - 1) / 2) * PITCH
const EDGE = 0.08
const REAR = -0.5
const HALF = (LANES * PITCH) / 2 + 0.03
const WIDE = 3.3

const ink = '#3b3a34'
const LABELS: [zh: string, en: string, ground: string, mark: string][] = [
  ['酸奶', 'YOGURT', '#fbf8f1', '#e2a9a0'],
  ['燕麦奶', 'OAT', '#f3ead9', '#c2a477'],
  ['淡奶油', 'CREAM', '#fdfbf5', '#cfc4a8'],
  ['黄油', 'BUTTER', '#f8edca', '#dcb95a'],
  ['豆奶', 'SOY', '#f4f3e9', '#9fb18a'],
  ['布丁', 'PUDDING', '#f6e8d6', '#c98f5f'],
]

function prints(en: boolean) {
  const p = new Print(1024)
  const labels = LABELS.map(([zh, name, ground, mark], i) =>
    p.tile((i % 3) * 210, Math.floor(i / 3) * 210, 204, 204, () => {
      p.rect(0, 0, 204, 204, ground)
      if (i % 2) {
        p.oval(102, 74, 30, 30, mark)
        p.oval(102, 74, 21, 21, ground)
      } else p.rect(0, 52, 204, 44, mark)
      p.type(en ? name : zh, 102, 134, en ? 24 : 29, ink, 150, 680)
      p.rect(0, 176, 204, 6, mark)
    }))
  const lid = p.tile(640, 0, 120, 120, () => {
    p.rect(0, 0, 120, 120, '#f3efe4')
    p.oval(60, 60, 38, 38, '#d9cfb8')
    p.oval(60, 60, 34, 34, '#f8f4ea')
  })
  const tags = LABELS.map(([zh, name], i) =>
    p.tile((i % 3) * 210, 430 + Math.floor(i / 3) * 84, 204, 78, () => {
      p.rect(0, 0, 204, 78, '#fffdf6')
      p.type(en ? name : zh, 14, 24, 22, ink, 110, 640, 'left')
      p.rect(14, 44, 74, 18, p.gradient(['#4a4842', '#4a4842'], 74, 0))
      for (let x = 17; x < 88; x += 7) p.rect(x, 44, 3, 18, '#fffdf6')
      p.type(['12.9', '14.5', '18.9', '24.0', '6.9', '5.5'][i], 192, 50, 34, ink, 88, 780, 'right')
    }))
  const hero = p.tile(0, 610, 420, 126, () => {
    p.rect(0, 0, 420, 126, '#ffd23f')
    p.type(en ? 'Meadow milk 1 L' : '牧野鲜牛奶 1 L', 20, 36, 32, '#1d2433', 196, 820, 'left')
    p.rect(20, 66, 180, 42, '#fff8dd')
    for (let x = 26; x < 194; x += 5 + ((x * 7) % 4)) p.rect(x, 70, 2 + (x % 3), 34, '#1d2433')
    p.type('¥', 246, 82, 40, '#c62f17', 40, 850)
    p.type('9.80', 402, 66, 92, '#c62f17', 146, 900, 'right')
  })
  const list = p.tile(440, 600, 200, 284, () => {
    p.rect(0, 0, 200, 284, '#fffefa')
    for (let y = 60; y < 280; y += 40) p.rect(12, y, 176, 2, '#c9d6e6')
    p.rect(26, 74, 30, 30, '#3b3a34')
    p.rect(30, 78, 22, 22, '#fffefa')
    p.type(en ? 'milk' : '牛奶', 74, 90, 46, '#2b4a86', 112, 600, 'left')
  })
  const trip = p.tile(650, 600, 200, 284, () => {
    p.rect(0, 0, 200, 284, '#8fb4ea')
    p.type(en ? 'REFILL' : '补货', 100, 60, 44, '#173e7d', 170, 820)
    for (let y = 110; y < 260; y += 34) p.rect(20, y, 160, 3, '#5e8bcf')
  })
  return { labels, lid, tags, hero, list, trip, map: p.texture() }
}

type Good = { geometry: THREE.BufferGeometry; pitch: number; deep: number; tint: string; stack: number; rise: number }

/** Pale neighbours: cream, oat and glass, so the blue carton is the only strong colour in the case. */
function goods(art: ReturnType<typeof prints>): Good[] {
  const make = (draw: (b: Batch) => void) => {
    const b = new Batch()
    draw(b)
    return b.geometry()
  }
  const sides = 18
  const bottle = (label: Swatch, cap: string, tall: number) =>
    make(b => {
      b.turned(sides, [[0, 0.034, 0.034, 0, 0, 0.7], [0.012, 0.039, 0.039, 0, 0, 0.82], [tall * 0.62, 0.039, 0.039], [tall * 0.8, 0.029, 0.029], [tall * 0.88, 0.0155, 0.0155], [tall * 0.9, 0.0155, 0.0155]],
        '#fbf6ea', label, 1, false)
      b.turned(sides, [[tall * 0.89, 0.02, 0.02], [tall, 0.0195, 0.0195]], cap)
    })
  const cup = (label: Swatch) =>
    make(b => b.turned(sides, [[0, 0.031, 0.031, 0, 0, 0.72], [0.066, 0.041, 0.041], [0.069, 0.045, 0.045], [0.074, 0.045, 0.045]], '#fbf6ea', label, 0, true, true, art.lid))
  const tub = (label: Swatch) =>
    make(b => b.turned(sides, [[0, 0.05, 0.05, 0, 0, 0.72], [0.074, 0.056, 0.056], [0.077, 0.06, 0.06], [0.092, 0.06, 0.06]], '#fbf6ea', label, 0, true, true, art.lid))
  const block = (label: Swatch) =>
    make(b => b.box(0, 0.0375, 0, 0.108, 0.075, 0.075, '#f4ead0', label, 0.86, 1))
  const [yogurt, oat, cream, butter, soy, pudding] = art.labels
  return [
    { geometry: bottle(oat, '#c8b088', 0.255), pitch: 0.09, deep: 0.094, tint: '#ffffff', stack: 1, rise: 0 },
    { geometry: cup(yogurt), pitch: 0.098, deep: 0.1, tint: '#ffffff', stack: 3, rise: 0.0745 },
    { geometry: tub(cream), pitch: 0.128, deep: 0.13, tint: '#ffffff', stack: 3, rise: 0.0925 },
    { geometry: block(butter), pitch: 0.114, deep: 0.09, tint: '#ffffff', stack: 3, rise: 0.0755 },
    { geometry: bottle(soy, '#8f9b74', 0.215), pitch: 0.088, deep: 0.094, tint: '#ffffff', stack: 1, rise: 0 },
    { geometry: cup(pudding), pitch: 0.098, deep: 0.1, tint: '#ffffff', stack: 3, rise: 0.0745 },
  ]
}

type Span = [from: number, to: number]
/** What stands where, one list per shelf, from the left. */
const PLAN: Record<number, number[]> = {
  3: [2, 1, 4, 3, 5, 0], 2: [1, 0, 5, 2, 4, 3], 1: [3, 2, 1, 5, 3, 2], 0: [4, 0, 4, 0, 4, 0], [-1]: [5, 2, 1, 3, 2, 1], [-2]: [0, 4, 2, 0, 5, 4], [-3]: [2, 3, 5, 1, 2, 3],
}
const LEVELS = [-3, -2, -1, 0, 1, 2, 3]
/** The paper stacks need a clear spot: right of the milk, or on the shelf below on a tall screen. */
const ASIDE: Span = [HALF + 0.02, HALF + 0.52]
const BELOW: Span = [-0.42, 0.42]

function stockUp(items: Good[], material: THREE.Material, places: [level: number, span: Span][]) {
  const random = randomStream(88)
  const lists: THREE.Matrix4[][] = items.map(() => [])
  const shades: number[][] = items.map(() => [])
  for (const [level, [from, to]] of places) {
    const kinds = PLAN[level]
    for (let x = from, block = 0; x < to - 0.05; block++) {
      const kind = kinds[(block + Math.floor((from + 9) * 3)) % kinds.length]
      const { pitch, deep, stack, rise } = items[kind]
      const across = Math.min(Math.max(1, Math.floor((to - x) / pitch)), 5 + (block % 3))
      const used = across * pitch
      const pad = to - x - used < pitch ? (to - x - used) / 2 : 0
      for (let i = 0; i < across; i++)
        for (let row = 0; row < 3; row++)
          for (let up = 0; up < stack; up++) {
            lists[kind].push(new THREE.Matrix4().makeRotationY((random() - 0.5) * 0.24).setPosition(
              x + pad + (i + 0.5) * pitch + (random() - 0.5) * 0.004, level * LEVEL + 0.001 + up * rise, 0.02 - row * deep + (random() - 0.5) * 0.008))
            shades[kind].push((1 - row * 0.17) * (0.96 + random() * 0.04))
          }
      x += used + pad * 2 + 0.012
    }
  }
  const group = new THREE.Group()
  const tone = new THREE.Color()
  lists.forEach((list, kind) => {
    if (!list.length) return
    const mesh = new THREE.InstancedMesh(items[kind].geometry, material, list.length)
    list.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, tone.set(items[kind].tint).multiplyScalar(shades[kind][i]))
    })
    mesh.receiveShadow = true
    group.add(mesh)
  })
  return group
}

/** Thickness of one sheet, about ten times real paper so that a single person shows. */
const SHEET = 0.0011
const MOST = 236

/** One paper stack on a steel spike. `tell` sets how many sheets, `drop` lets the newest one fall. */
function spike(uv: Swatch, base: string, material: THREE.Material, seed: number) {
  const group = new THREE.Group()
  const b = new Batch()
  b.turned(28, [[0, 0.06, 0.06, 0, 0, 0.8], [0.01, 0.062, 0.062], [0.016, 0.059, 0.059]], base)
  b.add(group, material)
  // The spike only stands a little above its pile, so the number over it stays clear.
  const rod = new Batch()
  rod.turned(10, [[0, 0.0022, 0.0022], [0.96, 0.0022, 0.0022], [1, 0.0003, 0.0003]], '#8f9498')
  const needle = rod.add(group, material)
  needle.position.y = 0.012
  const sheet = new Batch()
  sheet.box(0, 0, 0, 0.1, SHEET, 0.142, '#ffffff', plain, 0.8, 0.98)
  sheet.quad([-0.05, SHEET / 2 + 0.0001, 0.071], [0.05, SHEET / 2 + 0.0001, 0.071], [0.05, SHEET / 2 + 0.0001, -0.071], [-0.05, SHEET / 2 + 0.0001, -0.071], white, uv)
  const pile = new THREE.InstancedMesh(sheet.geometry(), material, MOST)
  const random = randomStream(seed), matrix = new THREE.Matrix4(), tone = new THREE.Color()
  const turns: number[] = []
  const tint = new THREE.Color(base === '#2456a6' ? '#8fb4ea' : '#fffdf4')
  for (let i = 0; i < MOST; i++) {
    turns.push((random() - 0.5) * 0.5)
    pile.setMatrixAt(i, matrix.makeRotationY(turns[i]).setPosition((random() - 0.5) * 0.008, 0.017 + (i + 0.5) * SHEET, (random() - 0.5) * 0.008))
    pile.setColorAt(i, tone.copy(tint).multiplyScalar(0.84 + random() * 0.16))
  }
  pile.castShadow = pile.receiveShadow = true
  pile.frustumCulled = false
  group.add(pile)
  let have = 0, fall = 1, tip = 0.07
  return {
    group,
    height: () => tip + 0.028,
    update(want: number, dt: number, still: boolean) {
      const gap = want - have
      if (still || Math.abs(gap) < 0.02) have = want
      else have += Math.sign(gap) * Math.min(Math.abs(gap), Math.max(Math.abs(gap) * 7, 6) * dt)
      if (Math.abs(want - have) >= 0.02) fall = 0
      fall = still ? 1 : Math.min(1, fall + dt / 0.28)
      tip = Math.max(0.07, 0.017 + have * SHEET + 0.024)
      needle.scale.y = tip - 0.012
      const n = Math.min(MOST, Math.ceil(have - 0.001))
      pile.count = n
      if (n) {
        // The newest sheet comes down the spike onto the others.
        const lift = (1 - fall) ** 2 * 0.09
        pile.setMatrixAt(n - 1, matrix.makeRotationY(turns[n - 1] + lift * 3).setPosition(0, 0.017 + (n - 0.5) * SHEET + lift, 0))
        if (n > 1) pile.setMatrixAt(n - 2, matrix.makeRotationY(turns[n - 2]).setPosition(0, 0.017 + (n - 1.5) * SHEET, 0))
        pile.instanceMatrix.needsUpdate = true
      }
      return have !== want || fall < 1
    },
  }
}
export function createShelf(en: boolean) {
  const art = prints(en)
  const material = new THREE.MeshStandardMaterial({ map: art.map, vertexColors: true, roughness: 0.46, metalness: 0 })
  const glow = new THREE.MeshBasicMaterial({ color: '#fffaf0', toneMapped: false })
  const group = new THREE.Group()
  const items = goods(art)

  const shell = new Batch(), lamps = new Batch()
  const enamel = '#ffffff'
  for (const level of LEVELS) {
    const y = level * LEVEL
    // Board, the turned-down lip that carries the tags, and the light under it.
    shell.quad([-WIDE, y, EDGE], [WIDE, y, EDGE], [WIDE, y, REAR], [-WIDE, y, REAR], enamel, plain, 0.98, 0.6)
    shell.quad([-WIDE, y - 0.024, REAR], [WIDE, y - 0.024, REAR], [WIDE, y - 0.024, EDGE], [-WIDE, y - 0.024, EDGE], enamel, plain, 0.7, 1)
    shell.quad([-WIDE, y - 0.05, EDGE + 0.012], [WIDE, y - 0.05, EDGE + 0.012], [WIDE, y + 0.004, EDGE + 0.004], [-WIDE, y + 0.004, EDGE + 0.004], '#ffffff', plain, 0.88, 1)
    // A dark gap under the lip, so every shelf has an edge.
    shell.quad([-WIDE, y - 0.056, EDGE + 0.009], [WIDE, y - 0.056, EDGE + 0.009], [WIDE, y - 0.049, EDGE + 0.0115], [-WIDE, y - 0.049, EDGE + 0.0115], '#8d8474')
    lamps.box(0, y - 0.03, EDGE - 0.022, WIDE * 2, 0.009, 0.022, white)
    const back = (l: number, r: number) =>
      shell.quad([l, y, REAR], [r, y, REAR], [r, y + LEVEL - 0.024, REAR], [l, y + LEVEL - 0.024, REAR], '#d3cabb', plain, 0.62, 0.95)
    if (level) back(-WIDE, WIDE)
    else {
      back(-WIDE, -HALF)
      back(HALF, WIDE)
      // The opening to the cold room, framed in white.
      for (const side of [-1, 1]) shell.box(side * (HALF + 0.006), LEVEL / 2 - 0.012, (EDGE + REAR) / 2, 0.012, LEVEL - 0.024, EDGE - REAR, enamel, plain, 0.78, 0.98)
      shell.box(0, LEVEL - 0.05, REAR, HALF * 2, 0.05, 0.02, enamel, plain, 0.8, 0.9)
    }
    // Tags, a hand's width apart.
    for (let i = 0, x = -WIDE + 0.25; x < WIDE; i++, x += 0.37 + (i % 3) * 0.06) {
      if (!level && Math.abs(x) < HALF + 0.06) continue
      shell.place(x, y - 0.0225, EDGE + 0.0105, 0, () => shell.face(0, 0, 0, 0.098, 0.038, art.tags[(i + level + 6) % 6]), -0.15)
    }
  }
  shell.place(0, -0.03, EDGE + 0.0165, 0, () => {
    shell.box(0, 0, -0.002, 0.226, 0.07, 0.003, '#c9951d')
    shell.face(0, 0, 0, 0.22, 0.066, art.hero)
  }, -0.12)
  // Clear fins between the lanes.
  for (let i = 0; i <= LANES; i++) shell.box((i - LANES / 2) * PITCH, 0.022, -0.17, 0.0024, 0.044, 0.46, '#dfe6ea', plain, 0.8, 1)
  shell.add(group, material, true, true)
  const lamp = lamps.add(group, glow, false, false)
  lamp.name = 'shelf lights'

  // Rollers. They only show once a lane is empty.
  const rod = new THREE.CylinderGeometry(0.0058, 0.0058, PITCH - 0.012, 10).rotateZ(Math.PI / 2)
  const rollers = new THREE.InstancedMesh(rod, new THREE.MeshStandardMaterial({ color: '#eef1f0', roughness: 0.28, metalness: 0.1 }), LANES * 21)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < rollers.count; i++) rollers.setMatrixAt(i, matrix.makeTranslation(laneX(i % LANES), 0.006, 0.062 - Math.floor(i / LANES) * 0.0215))
  rollers.receiveShadow = true
  group.add(rollers)

  // Watching the shelf: an empty lane lights up and asks for a cart.
  const call = new THREE.MeshBasicMaterial({ color: '#2f7bff', transparent: true, opacity: 0.82, toneMapped: false })
  const calls = new THREE.InstancedMesh(new THREE.PlaneGeometry(PITCH - 0.016, 0.4).rotateX(-Math.PI / 2), call, LANES)
  calls.frustumCulled = false
  group.add(calls)
  const lit = new Float32Array(LANES)

  const everywhere: [number, Span][] = LEVELS.flatMap<[number, Span]>(level =>
    level === 0 ? [[0, [-WIDE, -HALF - 0.02]], [0, [ASIDE[1] + 0.02, WIDE]]]
      : level === -1 ? [[-1, [-WIDE, BELOW[0] - 0.01]], [-1, [BELOW[1] + 0.01, WIDE]]]
        : [[level, [-WIDE, WIDE]]])
  const aside = stockUp(items, material, [[0, ASIDE]]), below = stockUp(items, material, [[-1, BELOW]])
  below.position.y = -LEVEL
  below.children.forEach(o => (o.position.y = LEVEL))
  group.add(stockUp(items, material, everywhere), aside, below)

  const trips = spike(art.trip, '#2456a6', material, 5), missed = spike(art.list, '#6d5538', material, 9)
  const stacks = new THREE.Group()
  stacks.add(trips.group, missed.group)
  group.add(stacks)
  let open = 0

  return {
    group, trips, missed, stacks,
    update(show: boolean, tall: boolean, calling: readonly number[] | null, dt: number, still: boolean) {
      open = still ? Number(show) : THREE.MathUtils.clamp(open + (show ? dt : -dt) / 0.45, 0, 1)
      const k = open * open * (3 - 2 * open)
      aside.visible = tall || k < 0.999
      aside.scale.set(1, tall ? 1 : Math.max(0.001, 1 - k), 1)
      below.visible = !tall || k < 0.999
      below.scale.set(1, !tall ? 1 : Math.max(0.001, 1 - k), 1)
      stacks.visible = k > 0.001
      stacks.scale.setScalar(Math.max(0.001, k))
      if (tall) {
        stacks.position.set(0, -LEVEL, -0.02)
        trips.group.position.set(-0.21, 0, 0)
        missed.group.position.set(0.21, 0, 0)
      } else {
        stacks.position.set((ASIDE[0] + ASIDE[1]) / 2, 0, -0.02)
        trips.group.position.set(-0.14, 0, 0)
        missed.group.position.set(0.14, 0, 0)
      }
      let busy = open !== Number(show)
      for (let lane = 0; lane < LANES; lane++) {
        const want = calling && calling[lane] === 0 ? 1 : 0
        lit[lane] = still ? want : lit[lane] + (want - lit[lane]) * Math.min(1, dt * 9)
        if (Math.abs(want - lit[lane]) > 0.01) busy = true
        calls.setMatrixAt(lane, matrix.makeScale(1, 1, Math.max(0.0001, lit[lane])).setPosition(laneX(lane), 0.0135, -0.12))
      }
      calls.instanceMatrix.needsUpdate = true
      return busy
    },
  }
}
