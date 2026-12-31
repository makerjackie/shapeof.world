/** Runs the desk: what the machine draws, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { battlements, height, penAt, putTogether, wave, type Chain, type Point, type Turner } from './circles'
import { CRANE, CRANE_AT, CRANE_EYE, CRANE_PAINT } from './crane'
import { CAT, doodle, type Doodle } from './doodle'
import { FILLS, Ground, look, type Look } from './ground'
import { forget, Ink, POINTS } from './ink'
import { lamp } from './light'
import { Machine } from './machine'
import { metal } from './metal'
import { Stage } from './stage'
import { ANCHORAGE, tide } from './tide'
import { circlesOf, TONES, type ToneId } from './tones'
import { clamp, ease, frame, mix, place, RAD, still, type Hand, type Room, type View } from './view'

export { still }
export const MODES = ['crane', 'draw', 'sound', 'tide', 'wall'] as const
export type ModeId = (typeof MODES)[number]
/** The most circles each mode can use. */
export const MOST = { crane: 200, sound: TONES.flute.length, tide: ANCHORAGE.length, wall: 60 } as const
export type Live = {
  mode: ModeId
  /** In `crane`: false while the title stands beside the picture. */
  opened: boolean
  playing: boolean
  /** How many circles are in use. */
  n: number
  tone: ToneId
  /** In `draw`: the visitor's own line, once there is one. */
  mine: Doodle | null
  hand: Hand
  still: boolean
}
export type Told = { clock: number; height: number; drawing: boolean; held: boolean }

const TAU = Math.PI * 2
const CRANE_CHAIN: Chain = { x: CRANE_AT[0], y: CRANE_AT[1], circles: Array.from({ length: MOST.crane }, (_, i) => { const [k, x, y] = [CRANE[i * 3], CRANE[i * 3 + 1] / 1e4, CRANE[i * 3 + 2] / 1e4]; return { k, r: Math.hypot(x, y), a: Math.atan2(y, x) } }) }
/** Waves: sheet units per turn (or per day), turns (or days) per second, height of the sheet's half, thickness of the line. */
const ROLL = { sound: { step: 0.44, pace: 1 / 3.4, tall: 0.42 }, tide: { step: 0.22, pace: 0.3, tall: 0.5 }, wall: { step: 0.66, pace: 1 / 7.5, tall: 0.46 } } as const
export const METRE = 0.083, MERLON = 0.15
const SHEETS: Record<ModeId, Look> = {
  crane: { size: [1.3, 0.97, 0, 0], azure: 1, fill: 'white' },
  draw: { size: [1.24, 1.04, 0, 0], azure: 0, fill: 'white' },
  sound: { size: [4, 0.6, 0, 0], azure: 0, fill: 'wash', tint: [0.62, 0.86, 0.72], rule: [0.44, 0.35] },
  tide: { size: [4, 0.62, 0, 0], azure: 0, fill: 'water', rule: [0.22, 0.5] },
  wall: { size: [4, 0.56, 0, 0], azure: 1, fill: 'wall' },
}
const LENS = 0.235, ZOOM = 7
/** How far a hand may turn and tilt the table, in radians: a loose sheet, and a strip that runs off the page. */
const LOOSE = { yaw: 0.2, tilt: 0.2 }, STRIP = { yaw: 0.07, tilt: 0.14 }
/** Pulls harder the closer it comes to the limit. */
const soft = (v: number, most: number) => most * Math.tanh(v / most)

export class Theatre {
  readonly stage: Stage
  readonly machine = new Machine()
  readonly ink = new Ink()
  readonly ground = new Ground()
  readonly camera = new T.PerspectiveCamera(26, 1, 0.05, 60)
  readonly scene = new T.Scene()
  readonly page = { wide: 1, tall: 1, narrow: false, low: false, bare: false, light: false, free: { left: 0, right: 1, top: 0.12, bottom: 0.85 } }
  onTick: (delta: number) => void = () => {}
  /** The visitor finished a stroke. */
  onDoodle: (d: Doodle | null) => void = () => {}
  /** Where the days of the tide and the wheels of the Moon and the Sun stand on the page, in pixels. */
  onDays: (at: { day: number; x: number; y: number }[] | null, wheels: { x: number; y: number }[]) => void = () => {}
  /** Pen time: rounds in `crane` and `draw`, turns or days in the waves. */
  clock = 0
  /** The tide starts at this moment. */
  readonly now = Date.now()
  told: Told = { clock: 0, height: 0, drawing: false, held: false }
  private mode: ModeId
  private chain: Chain = CRANE_CHAIN
  private turners: Turner[] = []
  private amount = new Float32Array(400)
  private settled = false
  private first = 0
  private filled = 0
  private away = 0
  private speed = 1
  private stroke: Point[] = []
  /** A finger is on the sheet. */
  private inking = false
  /** A finger is turning the table, and for how long none has. */
  private turning = false
  private rest = 0
  /** A stroke has only just begun. */
  get busy() { return this.inking }
  private main: ReturnType<Ink['sheet']>
  private close: ReturnType<Ink['sheet']>
  private work = { re: new Float64Array(POINTS), im: new Float64Array(POINTS) }
  private lens = { group: new T.Group(), jump: -1, x: 0, y: 0, held: false, free: false, dx: 0, dy: 0 }
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1; private fine = new Fine()
  private climbs = 0
  private placed = false
  private measured = 0
  private seconds = 0
  private eye = { at: new T.Vector3(), yaw: 0, tilt: 0, far: 6, x: 0, y: 0 }
  private watch: ResizeObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.page.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas); const fine = this.page.light ? 1408 : 2048; this.main = this.ink.sheet(fine, Math.round(fine * 0.75)); this.close = this.ink.sheet(384, 384); look.uDetail.value = 1
    this.scene.add(this.ground.mesh, this.machine.group, this.lens.group); this.mode = live.mode; this.buildLens(); this.enter(live.mode, true)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.fit(); this.stopHands = this.hands()
  }
  start() { this.last = performance.now(); const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.beat(now) }; this.raf = requestAnimationFrame(loop) }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    Object.assign(this.page, { wide: box.width, tall: box.height, narrow: box.width / box.height < 0.9 || (box.width < 720 && box.height > 520), low: box.height < 520 && box.width / box.height > 1.2 })
    const budget = (this.page.light ? 1.45e6 : 3.6e6) * this.quality, ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))); this.stage.resize(box.width, box.height, ratio); this.placed = false
  }
  private beat(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); this.counted++
    const step = (by: number) => { this.quality = clamp(this.quality * by, 0.3, 1); this.counted = 0; this.slow = 0; this.fit() }
    if (this.counted > 90 && this.stage.fade > 0.99 && this.slow > 0.0225 && this.quality > 0.31) step(0.75); else if (this.counted > 400 && this.slow < 0.0178 && this.quality < 1 && this.climbs < 2) { this.climbs++; step(1 / 0.75) }
    this.onTick(delta); this.paint(delta); this.fine.show(this.stage.gl)
  }

  // ———————————————————————————————— what is on the desk
  private get rolling() { return this.mode === 'sound' || this.mode === 'tide' || this.mode === 'wall' }
  private get roll() { return ROLL[this.mode as keyof typeof ROLL] }
  /** A drawing whose ends meet: it gets the sky and the white of the crane. */
  private get whole() { return this.mode === 'draw' && !!this.live.mine && !this.live.mine.back && this.chain.circles.length > 0 && !this.inking }
  /** Wheels the machine carries in this mode. */
  private get wheels(): readonly { r: number }[] { return this.rolling ? this.turners : this.chain.circles }
  get wanted() { const n = this.wheels.length; return this.mode === 'crane' && !this.live.opened ? n : Math.min(n, this.live.n) }
  private enter(mode: ModeId, now = false) {
    this.mode = mode; const s = SHEETS[mode], l = this.live; look.uSize.value.set(...s.size); look.uAzure.value = s.azure; look.uFillKind.value = FILLS[s.fill]; look.uRule.value.set(s.rule?.[0] ?? 1, s.rule?.[1] ?? 0, 0); look.uScroll.value = 0; this.speed = 1; this.first = 1; this.filled = 1; this.away = 0; this.ink.pencil.changed(0); this.stroke = []; this.inking = false
    if (mode === 'crane') { this.chain = CRANE_CHAIN; this.clock = 0.31; if (!l.opened && !l.still && now) { this.first = 0; this.filled = 0; this.clock = 0.52 } }
    else if (mode === 'draw') { this.chain = { x: 0, y: 0, circles: [] }; this.away = 1; if (l.mine) this.play(l.mine, false) }
    else { this.turners = mode === 'sound' ? circlesOf(l.tone, 0.36) : mode === 'tide' ? tide(this.now).map(t => ({ ...t, r: t.r * METRE })) : battlements(MOST.wall, MERLON); this.clock = mode === 'tide' ? 1.5 : mode === 'wall' ? 0.62 : 0 }
    this.tint(); this.amount.fill(0); for (let i = 0; i < this.wanted; i++) this.amount[i] = 1; this.settled = false; this.lens.jump = -1; this.lens.free = false; this.lens.group.visible = mode === 'wall'
  }
  private tint() { if (this.mode === 'sound') look.uTint.value.set(...(this.live.tone === 'flute' ? [0.6, 0.86, 0.74] : [0.96, 0.66, 0.42]) as [number, number, number]) }
  /** Another instrument, without leaving the room. */
  retune() { if (this.mode === 'sound') { this.turners = circlesOf(this.live.tone, 0.36); this.tint(); this.settled = false } }
  /** Hangs the circles of a drawing on the machine and lets it draw. */
  play(d: Doodle, pencil = true) {
    this.chain = d.chain; this.clock = 0; this.first = this.live.still ? 1 : 0; this.filled = this.first; this.amount.fill(0); for (let i = 0; i < Math.min(this.live.n, d.chain.circles.length); i++) this.amount[i] = 1; this.settled = false
    if (pencil || !this.live.still) { putTogether(d.chain, () => 1, this.ink.pencil.data, POINTS, this.work); this.ink.pencil.changed(POINTS) }
  }
  /** Takes the sheet away and puts a clean one down. */
  clean() { this.chain = { x: 0, y: 0, circles: [] }; this.stroke = []; this.ink.pencil.changed(0); this.settled = false; this.inking = false; this.filled = 0 }
  sampleCat() { this.stroke = [...CAT]; this.finish() }
  private finish() { this.inking = false; const d = doodle(this.stroke); this.stroke = []; if (d) this.play(d); else this.settled = false; this.onDoodle(d) }

  /** Turns of the first wheel per unit of pen time. */
  private get gear() { const c = this.rolling ? this.turners[0]?.w : this.chain.circles[0]?.k; return c || 1 }
  private run(delta: number) {
    const l = this.live, going = l.playing && !this.told.held; this.speed = this.told.held ? this.speed : mix(this.speed, going ? 1 : 0, 1 - Math.exp(-delta * (Math.abs(this.speed) > 1.2 ? 1.6 : 6)))
    const pace = this.rolling ? this.roll.pace : this.first < 1 ? (this.mode === 'draw' ? 1 / 9 : 1 / 13) : this.mode === 'draw' ? 1 / 16 : 1 / 34
    if (!this.told.held && !this.inking) { const step = delta * pace * this.speed; this.clock += step; if (this.first < 1 && this.away < 0.02) { this.first = Math.min(1, Math.max(this.first, this.clock)); if (this.first >= 1) this.settled = false } }
    if (this.mode === 'draw' && this.away > 0.02 && this.chain.circles.length) this.clock = 0
    this.filled = this.first >= 1 ? Math.min(1, this.filled + delta / (this.mode === 'draw' ? 2.6 : 1.1)) : this.filled
    const swing = this.mode === 'draw' && !this.chain.circles.length ? 1 : 0; this.away = l.still ? swing : clamp(this.away + Math.sign(swing - this.away) * delta / 0.9, Math.min(this.away, swing), Math.max(this.away, swing))
    // Wheels come and go one after another.
    const want = this.wanted; let moving = false; const k = l.still ? 1 : 1 - Math.exp(-delta * 9)
    for (let i = 0; i < this.wheels.length; i++) { const to = i < want ? 1 : 0, a = this.amount[i]; if (a === to) continue; moving = true; const n = mix(a, to, k); this.amount[i] = Math.abs(n - to) < 0.004 ? to : n }
    if (moving) this.settled = false
  }
  private penX() { const n = this.page.narrow; return this.mode === 'tide' ? (n ? 0.02 : 0.42) : this.mode === 'sound' ? (n ? 0.05 : 0.55) : n ? 0.12 : 0.62 }
  /** Writes the line that belongs to this moment. */
  private write() {
    const { ink } = this, u = ink.uniforms, amount = (i: number) => this.amount[i]
    if (this.inking || (this.mode === 'draw' && !this.chain.circles.length)) {
      const p = this.stroke, n = Math.min(POINTS, Math.max(0, p.length - 1)); for (let i = 0; i <= n && p.length; i++) { ink.line.data[i * 2] = p[i][0]; ink.line.data[i * 2 + 1] = p[i][1] } ink.line.changed(n); u.uRound.value = 0; u.uDry.value = 2.2; u.uEven.value = 1; u.uDrawn.value = 2; ink.paint([]); return
    }
    if (this.rolling) {
      const { step } = this.roll, count = this.mode === 'tide' ? 2600 : POINTS, long = this.page.narrow ? 1.9 : 4.4, x = this.penX()
      wave(this.turners, amount, this.clock - long / step, this.clock, count, ink.line.data); for (let i = 0; i <= count; i++) ink.line.data[i * 2] = x - long + (long * i) / count
      ink.line.changed(count); u.uRound.value = 0; u.uDry.value = 5; u.uEven.value = 1; u.uDrawn.value = 2; u.uBase.value = this.mode === 'sound' ? 0 : -0.75; look.uScroll.value = this.clock * step - x; look.uRule.value.z = this.mode === 'tide' ? this.midnight() * step : 0; ink.paint([]); return
    }
    u.uRound.value = 1; u.uDry.value = 5; u.uEven.value = 0; u.uPen.value = this.clock; u.uDrawn.value = this.first < 1 ? this.first : 2; if (this.settled) return; this.settled = true
    putTogether(this.chain, amount, ink.line.data, POINTS, this.work); ink.line.changed(POINTS); u.uMiddle.value.set(this.chain.x, this.chain.y); this.patches()
  }
  /** Paint follows the line, whatever shape the line has with this many circles. */
  private patches() {
    if (this.mode !== 'crane') { this.ink.paint([]); return }
    const d = this.ink.line.data, at = (t: number): Point => { const i = Math.round((((t % 1) + 1) % 1) * POINTS); return [d[i * 2], d[i * 2 + 1]] }, between = ([a, b, u, v]: number[]): Point => { const p = at(a), q = at(b), x = q[0] - p[0], y = q[1] - p[1]; return [p[0] + x * u - y * v, p[1] + x * v + y * u] }
    const shapes = CRANE_PAINT.map(({ ink, run, edge }) => ({ kind: ink === 'red' ? 1 : 0, points: [...run.flatMap(([a, b]) => { const n = Math.ceil((b - a) * 2600); return Array.from({ length: n + 1 }, (_, i) => at(a + ((b - a) * i) / n)) }), ...edge.map(between)] }))
    const e = between(CRANE_EYE.at), p = at(CRANE_EYE.at[0]), q = at(CRANE_EYE.at[1]), r = Math.min(0.014, Math.hypot(p[0] - q[0], p[1] - q[1]) * CRANE_EYE.size); this.ink.paint([...shapes, { kind: 2, points: Array.from({ length: 12 }, (_, i) => [e[0] + r * Math.cos((i / 12) * TAU), e[1] + r * Math.sin((i / 12) * TAU)] as Point) }])
  }
  /** Days from the start of the tide to the next midnight at Anchorage. */
  private midnight() { const local = new Date(new Date(this.now).toLocaleString('en-US', { timeZone: 'America/Anchorage' })); return (local.getHours() * 60 + local.getMinutes()) / 1440 }

  // ———————————————————————————————— the magnifier
  private buildLens() {
    const ring = new T.LatheGeometry([[1.0, 0], [1.075, 0.02], [1.09, 0.07], [1.05, 0.13], [0.985, 0.14], [0.965, 0.1], [0.965, 0.04], [1.0, 0]].map(([x, y]) => new T.Vector2(x, y)), 72); ring.rotateX(Math.PI / 2)
    const grip = new T.LatheGeometry([[0, 0], [0.05, 0], [0.062, 0.08], [0.062, 0.3], [0.095, 0.42], [0.115, 0.75], [0.1, 1.35], [0.075, 1.6], [0, 1.66]].map(([x, y]) => new T.Vector2(x, y)), 28), brass = metal('polished'); const g = this.lens.group, r = new T.Mesh(ring, brass), h = new T.Mesh(grip, metal('wood')); h.rotation.z = -2.35; h.position.set(0.76, -0.77, 0.07); g.add(r, h); g.scale.setScalar(LENS)
    this.ground.glass.scale.setScalar(LENS); this.scene.add(this.ground.glass); this.ground.lens.uRadius.value = LENS; this.ground.lens.uZoom.value = ZOOM
  }
  private moveLens(delta: number) {
    const L = this.lens, { step } = ROLL.wall, x = this.penX(), glass = this.ground.glass, on = this.mode === 'wall'; glass.visible = on; if (!on) return
    const where = (jump: number) => x - (this.clock - jump) * step, close = this.page.narrow || this.page.low, left = x - (close ? 0.62 : 1.1), right = x - (close ? 0.27 : 0.42)
    // It rides along with one edge and goes back for a fresh one before that leaves the page.
    if (!L.held && !L.free && (L.jump < 0 || where(L.jump) < left)) L.jump = Math.floor((this.clock - (x - right) / step) * 2) / 2
    const tx = L.free || L.held ? L.dx : where(L.jump) + (L.jump % 1 ? -0.012 : 0.012), ty = L.free || L.held ? L.dy : MERLON + 0.013
    if (L.free && !L.held) { L.dx -= delta * this.speed * ROLL.wall.pace * step; if (L.dx < left - 0.2) L.free = false }
    const k = !this.placed || this.live.still ? 1 : 1 - Math.exp(-delta * 7); if (L.held) { L.x = tx; L.y = ty } else { const drift = this.told.held ? 0 : delta * this.speed * ROLL.wall.pace * step; L.x = mix(L.x - drift, tx, k); L.y = mix(L.y, ty, k) }
    // The glass hangs between the eye and the place it shows.
    const z = 0.3, c = this.camera.position, gx = L.x + ((c.x - L.x) * z) / c.z, gy = L.y + ((c.y - L.y) * z) / c.z; L.group.position.set(gx, gy, z); glass.position.set(gx, gy, z + 0.012); this.ground.lens.uAt.value.copy(glass.position); this.ground.lens.uLook.value.set(L.x, L.y)
  }

  // ———————————————————————————————— the eye
  private measure(delta: number) {
    this.measured -= delta; if (this.measured > 0 && this.placed) return; this.measured = 0.15; const root = this.host.parentElement, box = this.host.getBoundingClientRect(); if (!root || !box.height) return
    const find = (name: string) => { const r = root.querySelector(name)?.getBoundingClientRect(); return r?.height ? r : undefined }, y = (v: number) => (v - box.top) / box.height, x = (v: number) => (v - box.left) / box.width
    this.page.bare = !!root.closest('[data-overlays-hidden=true]'); if (this.page.bare) { this.page.free = { left: 0, right: 1, top: 0.05, bottom: 0.95 }; this.under = 0.12; return }
    const words = find('.wk-title'), bar = find('.wk-transport') ?? find('.wk-steps'), strip = find('.wk-tabs'), gap = 10 / box.height, p = this.page
    const top = strip ? y(strip.bottom) + gap : 0.08, bottom = bar ? y(bar.top) - gap : 1; p.free = p.narrow ? { left: 0, right: 1, top: words ? Math.min(0.6, y(words.bottom) + gap) : 0.1, bottom } : { left: words ? Math.min(0.44, x(words.right) + 0.012) : 0, right: 1, top, bottom }
    this.under = words && !p.narrow ? Math.min(0.5, y(words.bottom) + gap) : p.free.top
  }
  private under = 0.1
  view(): View {
    const { narrow: n, low, free: f } = this.page, m = this.mode
    // On a phone lying on its side the strip starts beside the words, not under them.
    if (this.rolling && low) { const x = this.penX(), r = this.turners[0]?.r ?? 0.2, tall = SHEETS[m].size[1]; return { box: [x - 1.05, x + this.reach() + r * 1.12, -tall - 0.02, tall + 0.06], yaw: 0, tilt: 22, fov: 26, room: [f.left + 0.01, 1, 0.2, f.bottom] } }
    if (this.rolling) { const x = this.penX(), reach = this.reach(), r = this.turners[0]?.r ?? 0.2, tall = SHEETS[m].size[1]; return n ? { box: [x - (m === 'wall' ? 0.82 : 0.7), x + reach + r * 1.1, -tall, tall + 0.05], yaw: 0, tilt: 24, fov: 26, room: [0, 1, f.top, f.bottom] } : { box: [-1.5, x + reach + r * 1.12, -tall - 0.02, tall + 0.1], yaw: 0, tilt: 30, fov: 26, room: [0.02, 0.985, this.under, f.bottom] } }
    // With the words hidden, for a cover or a quiet look, the eye goes closer; on a tall page the crane climbs.
    if (this.page.bare && m === 'crane') return n ? { box: [-0.7, 0.62, -0.5, 0.56], yaw: 52, tilt: 24, fov: 26, room: [0.0, 1, 0.06, 0.94] } : { box: [-1.16, 1.1, -0.66, 0.97], yaw: -13, tilt: 35, fov: 26, room: [0.03, 0.97, 0.03, 0.97] }
    const room: Room = [f.left, f.right, f.top, f.bottom], opening = m === 'crane' && !this.live.opened
    if (n) return { box: opening ? [-1.12, 1.12, -0.95, 0.95] : m === 'draw' ? [-1.15, 1.15, -1.04, 1.04] : [-1.2, 1.2, -0.97, 0.97], yaw: opening ? -10 : 0, tilt: opening ? 30 : m === 'draw' ? 6 : 16, fov: 26, room }
    return opening ? { box: [-1.3, 1.3, -0.97, 0.97], yaw: -15, tilt: 36, fov: 26, room: [f.left - 0.05, 0.985, 0.13, 0.9] } : { box: m === 'draw' ? [-1.24, 1.24, -1.04, 1.04] : [-1.3, 1.3, -0.97, 0.97], yaw: m === 'draw' ? 0 : -7, tilt: m === 'draw' ? 12 : 25, fov: 26, room: [f.left, 0.985, f.top, f.bottom] }
  }
  /** From the pen to the first wheel's middle in the waves. */
  private reach() { return this.turners.reduce((s, t) => s + t.r, 0) + 0.075 }
  private aimed: ReturnType<typeof frame> | null = null
  private rail = 1
  private railTo = 1
  /** The rail stands clear of the words: above them on a wide page, close to the sheet on a narrow one. */
  private railFor(v: View) {
    const top = SHEETS[this.mode].size[1], f = this.aimed!; if (this.page.narrow) return top + (this.rolling ? 0.1 : 0.12); if (!this.rolling) return top + 0.34
    const c = new T.PerspectiveCamera(v.fov, this.page.wide / this.page.tall, 0.05, 60); place(c, f.at, v.yaw * RAD, v.tilt * RAD, f.far); let low = top + 0.1, high = top + 2.4
    for (let i = 0; i < 24; i++) { const y = (low + high) / 2, at = (1 - this.spot.set(f.at.x, y, 0.3).project(c).y - f.y) / 2; if (at > 0.086) low = y; else high = y }
    return low
  }
  private key = ''
  paint(delta: number, now = false) {
    const { live: l, camera, eye, stage, page } = this
    if (l.mode !== this.mode) { stage.fade -= delta / 0.24; if (stage.fade <= 0 || l.still) { stage.fade = 0; this.enter(l.mode); this.placed = false } } else stage.fade = Math.min(1, stage.fade + delta / 0.55)
    if (!l.still) this.seconds += delta; this.run(delta); this.measure(delta)
    const v = this.view(), key = JSON.stringify([v.box.map(q => q.toFixed(2)), v.yaw, v.tilt, v.room.map(r => r.toFixed(3)), page.wide, page.tall]); if (key !== this.key || !this.aimed) { this.key = key; this.aimed = frame(v, page.wide / page.tall); this.railTo = this.railFor(v) }
    const f = this.aimed, cut = now || !this.placed || l.still, k = cut ? 1 : 1 - Math.exp(-2.6 * delta), h = l.hand; this.rail = mix(this.rail, this.railTo, k); const limit = this.rolling ? STRIP : LOOSE; h.yaw = clamp(h.yaw, -1.6 * limit.yaw, 1.6 * limit.yaw); h.tilt = clamp(h.tilt, -1.6 * limit.tilt, 1.6 * limit.tilt)
    // Let go, and the table comes back to rest by itself.
    this.rest = this.turning ? 0 : this.rest + delta; if (this.rest > 0.35 || (l.still && this.rest)) { const back = l.still ? 0 : Math.exp(-1.5 * delta); h.yaw *= back; h.tilt *= back }
    // The rail over a strip would swing down across the title on one side, so that side gives way less.
    const yaw = soft(h.yaw, this.rolling && h.yaw < 0 ? 0.012 : limit.yaw), tilt = Math.max(-v.tilt * RAD, soft(h.tilt, limit.tilt))
    // Turned or not, the sheet stays inside the free part of the page, clear of the words and the bar.
    const turned = Math.abs(yaw) + Math.abs(tilt) > 0.0005 ? frame({ ...v, yaw: v.yaw + yaw / RAD, tilt: v.tilt + tilt / RAD }, page.wide / page.tall) : f
    eye.at.lerp(f.at, k); eye.yaw = mix(eye.yaw, v.yaw * RAD, k); eye.tilt = mix(eye.tilt, v.tilt * RAD, k); eye.far = mix(eye.far, f.far, k); eye.x = mix(eye.x, f.x, k); eye.y = mix(eye.y, f.y, k)
    camera.fov = v.fov; camera.aspect = page.wide / page.tall; place(camera, eye.at, eye.yaw + yaw + (l.still ? 0 : Math.sin(this.seconds * 0.21) * 0.012), eye.tilt + tilt, (eye.far * turned.far) / f.far / h.zoom); camera.setViewOffset(page.wide, page.tall, (-(eye.x + turned.x - f.x) * page.wide) / 2, ((eye.y + turned.y - f.y) * page.tall) / 2, page.wide, page.tall); camera.updateMatrixWorld()
    const edge = page.low && this.rolling ? v.box[0] : -4; if (this.rolling) { look.uSize.value.x = (4 - edge) / 2; look.uSize.value.z = (4 + edge) / 2 } this.edge = edge
    this.write(); this.moveLens(delta); this.placed = true; const flood = this.mode !== 'draw' ? 1 : this.whole ? this.filled : 0; look.uFill.value = this.mode === 'draw' ? ease((flood - 0.45) / 0.55) : ease(this.filled); look.uAzure.value = this.mode === 'draw' ? (flood > 0 ? 1 : 0) : SHEETS[this.mode].azure; look.uFlood.value = flood; look.uMarks.value = ease((this.amount.slice(0, 40).reduce((s, a) => s + a, 0) - 5) / 12)
    // Close-ups get a finer picture of a smaller piece of the sheet.
    const { gl } = stage, s = SHEETS[this.mode], wide = this.rolling ? (page.narrow ? 2.8 : 6) : 2.72, tall = this.rolling ? 1.32 : this.mode === 'draw' ? 2.12 : 2.04, middle = this.rolling ? (v.box[0] + v.box[1]) / 2 : 0
    this.ink.wide.value = this.mode === 'crane' ? 0.0054 : this.mode === 'draw' ? (page.narrow ? 0.012 : 0.0095) : page.narrow ? 0.0082 : 0.0068
    this.ink.draw(gl, this.main, [middle - wide / 2, -tall / 2, wide, tall], this.rolling ? 'below' : this.mode === 'crane' || this.whole ? 'inside' : 'none')
    if (this.mode === 'wall') { const r = (LENS / ZOOM) * 1.3, w = this.ink.wide.value; this.ink.wide.value = w * 0.24; this.ink.draw(gl, this.close, [this.lens.x - r, this.lens.y - r, r * 2, r * 2], 'below'); this.ink.wide.value = w }
    this.ground.use(this.main, this.mode === 'wall' ? this.close : null)
    const angle = this.rolling ? (i: number) => TAU * this.turners[i].w * this.clock + this.turners[i].a : (i: number) => TAU * this.chain.circles[i].k * this.clock + this.chain.circles[i].a
    this.machine.update({ hub: this.rolling ? [this.penX() + this.reach(), 0] : [this.chain.x, this.chain.y], wheels: this.wheels, angle, amount: i => this.amount[i], rail: this.rail, slide: this.rolling ? { x: this.penX(), low: -s.size[1] + 0.06 } : undefined, away: ease(this.away) })
    this.machine.shadows(gl, camera, this.mode === 'wall' ? [this.lens.group] : [])
    this.told.clock = this.clock; this.told.height = this.rolling ? height(this.turners, this.clock, i => this.amount[i]) : 0; this.told.drawing = this.inking
    this.days(); film({ camera, live: l, theatre: this, stage, delta, seconds: this.seconds, lamp: lamp.value }); stage.show(this.scene, camera)
  }
  private spot = new T.Vector3()
  private edge = -4
  private days() {
    if (this.mode !== 'tide' || this.stage.fade < 0.5) { this.onDays(null, []); return }
    const { step } = ROLL.tide, x = this.penX(), base = -this.midnight(), out: { day: number; x: number; y: number }[] = []
    for (let d = Math.floor(this.clock - base) - 14; d <= this.clock - base; d++) { const px = x - (this.clock - base - d) * step + step / 2; this.spot.set(px, -SHEETS.tide.size[1] + 0.13, 0).project(this.camera); if (px < x - 0.05 && px > this.edge + 0.1) out.push({ day: d, x: ((this.spot.x + 1) / 2) * this.page.wide, y: ((1 - this.spot.y) / 2) * this.page.tall }) }
    const page = (px: number, py: number, z: number) => { this.spot.set(px, py, z).project(this.camera); return { x: ((this.spot.x + 1) / 2) * this.page.wide, y: ((1 - this.spot.y) / 2) * this.page.tall } }, f = this.machine.first, a = TAU * this.turners[0].w * this.clock + this.turners[0].a, r = this.turners[0].r
    this.onDays(out, [page(f.x - r * 0.55 * Math.cos(a), f.y - r * 0.55 * Math.sin(a), f.z), ...(this.amount[1] > 0.5 ? [page(f.x + r * Math.cos(a), f.y + r * Math.sin(a) + this.turners[1].r * 1.45, 0.2)] : [])])
  }

  // ———————————————————————————————— hands
  private ray = new T.Raycaster()
  private flat = new T.Plane(new T.Vector3(0, 0, 1), 0)
  private hit = new T.Vector3()
  /** The place on the sheet (or at height z) under the pointer. */
  private below(e: { clientX: number; clientY: number }, z = 0) { const box = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera); this.flat.constant = -z; return this.ray.ray.intersectPlane(this.flat, this.hit) ? { x: this.hit.x, y: this.hit.y } : { x: 99, y: 99 } }
  private grip(e: PointerEvent): 'pen' | 'wheel' | 'lens' | 'eye' {
    if (this.mode === 'wall') { const p = this.below(e, 0.3), g = this.lens.group.position; if (Math.hypot(p.x - g.x, p.y - g.y) < LENS * 1.1) return 'lens' }
    const f = this.machine.first, w = this.below(e, f.z); if (this.away < 0.5 && f.r > 0.05 && Math.hypot(w.x - f.x, w.y - f.y) < f.r * 1.12) return 'wheel'
    if (this.mode === 'draw') { const p = this.below(e), [w_, h_] = SHEETS.draw.size; if (Math.abs(p.x) < w_ && Math.abs(p.y) < h_) return 'pen' }
    return 'eye'
  }
  private hands() {
    const { canvas, live } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0, held: ReturnType<Theatre['grip']> = 'eye', angle = 0, when = 0
    const around = (e: PointerEvent) => { const f = this.machine.first, p = this.below(e, f.z); return Math.atan2(p.y - f.y, p.x - f.x) }
    const press = (e: PointerEvent) => {
      if (e.button > 0) return; canvas.setPointerCapture(e.pointerId); down.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0; if (down.size > 1) { if (held === 'pen' && this.stroke.length < 12) { this.inking = false; this.stroke = [] } if (held !== 'pen') held = 'eye'; this.told.held = false; return }
      held = this.grip(e)
      // A finger that starts at the very edge of a phone is going back a page, not drawing.
      if (held === 'pen' && this.page.light && (e.clientX < 14 || e.clientX > this.page.wide - 14)) { held = 'eye'; return }
      if (held === 'wheel') { angle = around(e); when = performance.now(); this.told.held = true; this.speed = 0 }
      if (held === 'pen') { const p = this.below(e); this.clean(); this.inking = true; this.onDoodle(null); this.stroke = [[p.x, p.y]] }
      if (held === 'lens') { const p = this.below(e, 0.3); this.lens.held = true; this.lens.dx = this.lens.x; this.lens.dy = this.lens.y; angle = p.x; gap = p.y }
    }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) { if (e.pointerType === 'mouse') { const g = this.grip(e); canvas.style.cursor = g === 'pen' ? 'crosshair' : 'grab' } return }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (held === 'pen') { if (!this.inking) return; const [w, h] = SHEETS.draw.size; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = this.below(q), x = clamp(p.x, -w + 0.02, w - 0.02), y = clamp(p.y, -h + 0.02, h - 0.02), last = this.stroke.at(-1); if (this.stroke.length < 3500 && (!last || Math.hypot(last[0] - x, last[1] - y) > 0.004)) this.stroke.push([x, y]) } return }
      if (held === 'wheel') { const a = around(e), d = ((a - angle + 3 * Math.PI) % TAU) - Math.PI, t = performance.now(), step = d / TAU / this.gear, dt = Math.max(4, t - when) / 1000, pace = this.rolling ? this.roll.pace : 1 / 34; angle = a; when = t; this.clock += step; if (this.first < 1) this.first = clamp(Math.max(this.first, this.clock)); this.speed = clamp(mix(this.speed, step / dt / pace, 0.4), -24, 24); return }
      if (held === 'lens') { const p = this.below(e, 0.3); this.lens.dx += p.x - angle; this.lens.dy = clamp(this.lens.dy + p.y - gap, -0.4, 0.4); this.lens.free = true; angle = p.x; gap = p.y; return }
      const h = live.hand; if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) h.zoom = clamp((h.zoom * d) / gap, 0.8, 3.2); gap = d; return }
      this.turning = true; h.yaw -= (e.clientX - before.x) * 0.0042; h.tilt -= (e.clientY - before.y) * 0.0036
    }
    const lift = (e: PointerEvent) => { if (!down.delete(e.pointerId)) return; gap = 0; this.turning = false; if (down.size) return; if (held === 'pen' && this.inking) this.finish(); this.told.held = false; this.lens.held = false; held = 'eye' }
    const wheel = (e: WheelEvent) => { e.preventDefault(); live.hand.zoom = clamp(live.hand.zoom * Math.exp(-e.deltaY * 0.0012), 0.8, 3.2) }
    const hold = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('touchstart', hold, { passive: false }); canvas.addEventListener('touchmove', hold, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('touchstart', hold); canvas.removeEventListener('touchmove', hold) }
  }
  /** The pen's place now, for tests and films. */
  get tip() { return this.rolling ? [this.penX(), this.told.height] as const : penAt(this.chain, this.clock, i => this.amount[i]) }
  /** The picture for a share card. A drawing that is still being drawn is shown finished. */
  snapshot(): string | null {
    const { first, filled, clock } = this, half = !this.rolling && !this.inking && first < 1
    try { if (half) { this.first = 1; this.filled = 1; this.settled = false } this.paint(1 / 60, true); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } finally { if (half) { this.first = first; this.filled = filled; this.clock = clock; this.settled = false } }
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.machine.dispose(); this.ink.dispose(); this.ground.dispose(); forget(this.main); forget(this.close); this.lens.group.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.stage.dispose()
  }
}
