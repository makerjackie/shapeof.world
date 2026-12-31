/** Flies along the one line from the nucleus to the edge, and draws what is there. */
import { DECADES, hill, HIGH, keep, LOW, pace, raised, smooth } from './axis'
import { Atom } from './atom'
import { nucleus } from './carbon'
import { Plates, type Kind } from './plates'
import { farAt, moonAt, planetAt, Space, sunAt, voyagerAt } from './space'
import { AU, CENTRE_OF_GALAXY, GALAXIES, PARSEC, STARS, type Vec } from './sky'
import { Stage } from './stage'
import { Far, surface, swell } from './far'
import { film } from '~/components/experiences/world-kit/film'
import { strain } from '~/lib/frame-pace'

export type Mark = { id: string; text: string; at: Vec; from: number; to: number; side?: 'middle' }
const R = 6.371e6, HOME = [30.24065, 120.13987].map(v => (v * Math.PI) / 180)
const place = (lat: number, lon: number): Vec => { const a = (lat * Math.PI) / 180, d = (lon * Math.PI) / 180 - HOME[1]; return [R * Math.cos(a) * Math.sin(d), R * (Math.cos(HOME[0]) * Math.sin(a) - Math.sin(HOME[0]) * Math.cos(a) * Math.cos(d)), 0] }
const times = (v: Vec, k: number): Vec => [v[0] * k, v[1] * k, v[2] * k], bits = nucleus(), first = (proton: boolean) => times([...bits].filter(b => b.proton === proton).sort((a, b) => b.p[2] - a.p[2])[0].p, 1e-15)
/** Names, with the stretch of the line where each is worth reading. Earlier ones win when two would touch. */
export const MARKS: readonly Mark[] = [
  { id: 'proton', text: '质子', at: first(true), from: -14.2, to: -13.62, side: 'middle' }, { id: 'neutron', text: '中子', at: first(false), from: -14.2, to: -13.62, side: 'middle' },
  { id: 'core', text: '原子核', at: [0, 0, 0], from: -13.0, to: -10.35 }, { id: 'carbon', text: '碳原子', at: [0, 0, 0], from: -9.98, to: -9.35 },
  { id: 'dna', text: 'DNA', at: [3.6e-9, 5.4e-9, 0], from: -8.45, to: -7.45 }, { id: 'protein', text: '蛋白质', at: [3.7e-9, 0, 0], from: -8.3, to: -7.7, side: 'middle' },
  { id: 'nucleus', text: '细胞核', at: [0.6e-6, 3.2e-6, 0], from: -5.35, to: -4.45 }, { id: 'leafgreen', text: '叶绿体', at: [8.9e-6, 3.8e-6, 0], from: -4.95, to: -4.4, side: 'middle' }, { id: 'wall', text: '细胞壁', at: [-7e-6, -5.2e-6, 0], from: -4.95, to: -4.5 },
  { id: 'lake', text: '西湖', at: place(30.2475, 120.144), from: 3.35, to: 4.25, side: 'middle' }, { id: 'hangzhou', text: '杭州', at: place(30.28, 120.19), from: 4.4, to: 6.0, side: 'middle' }, { id: 'river', text: '钱塘江', at: place(30.205, 120.215), from: 4.2, to: 4.95 }, { id: 'taihu', text: '太湖', at: place(31.2, 120.15), from: 5.0, to: 6.0, side: 'middle' }, { id: 'shanghai', text: '上海', at: place(31.23, 121.47), from: 5.15, to: 6.6 }, { id: 'taiwan', text: '台湾岛', at: place(23.8, 121), from: 6.05, to: 7.0 }, { id: 'beijing', text: '北京', at: place(39.9, 116.4), from: 6.1, to: 7.15 }, { id: 'tokyo', text: '东京', at: place(35.68, 139.69), from: 6.3, to: 7.2 },
  { id: 'earth', text: '地球', at: [0, 0, 0], from: 8.1, to: 12.15 }, { id: 'moon', text: '月球', at: moonAt, from: 8.35, to: 9.85 }, { id: 'sun', text: '太阳', at: sunAt, from: 11.0, to: 18.6 },
  { id: 'jupiter', text: '木星', at: planetAt('jupiter'), from: 11.95, to: 13.05 }, { id: 'saturn', text: '土星', at: planetAt('saturn'), from: 12.15, to: 13.3 }, { id: 'neptune', text: '海王星', at: planetAt('neptune'), from: 12.65, to: 13.75 }, { id: 'uranus', text: '天王星', at: planetAt('uranus'), from: 12.5, to: 13.5 }, { id: 'mars', text: '火星', at: planetAt('mars'), from: 11.35, to: 12.2 }, { id: 'venus', text: '金星', at: planetAt('venus'), from: 11.35, to: 12.0 },
  { id: 'voyager', text: '旅行者 1 号', at: voyagerAt, from: 13.45, to: 14.95 }, { id: 'bubble', text: '太阳风吹到这里', at: [-40 * AU, 114 * AU, 0], from: 13.5, to: 14.5 }, { id: 'sedna', text: '塞德娜', at: farAt('sedna'), from: 13.8, to: 14.9 }, { id: 'cloud', text: '奥尔特云（示意）', at: [-26000 * AU, 42000 * AU, 0], from: 15.55, to: 16.75, side: 'middle' },
  ...STARS.map(([text, at], i): Mark => ({ id: `star${i}`, text, at: times(at, PARSEC), from: [16.35, 16.75, 16.55, 17.25, 17.15, 17.45, 17.85, 18.5, 18.45, 18.6][i], to: [17.5, 17.9, 17.5, 18.35, 18.3, 18.5, 18.9, 19.6, 19.5, 19.7][i] })),
  { id: 'here', text: '太阳在这里', at: [0, 0, 0], from: 20.1, to: 21.55 }, { id: 'centre', text: '银河系中心', at: times(CENTRE_OF_GALAXY, 8178 * PARSEC), from: 20.25, to: 21.4 }, { id: 'milky', text: '银河系', at: [0, 0, 0], from: 21.75, to: 23.6 },
  ...GALAXIES.map(([text, at], i): Mark => ({ id: `galaxy${i}`, text, at: times(at, PARSEC * 1e6), from: [22.0, 22.1, 21.0, 21.2, 22.95, 23.4][i], to: [23.3, 23.1, 22.0, 21.9, 24.0, 24.35][i] })),
  { id: 'web', text: '每一粒光，是一个星系', at: [0, 0, 0], from: 24.35, to: 25.3 }, { id: 'edge', text: '最早的光', at: [2.55e26, 3.6e26, 0], from: 26.6, to: 27.2 },
]
export type Placed = { x: number; y: number } | null
export type Now = { x: number; speed: number; moving: boolean }

/** The Milky Way's own light: bright from afar, faint once we are inside. */
const LIGHT: [number, number][] = [[17.6, 0], [18, 0.03], [19, 0.13], [19.5, 0.25], [20, 0.55], [21, 1]]
const inside = (x: number) => { if (x <= LIGHT[0][0]) return 0; for (let i = 1; i < LIGHT.length; i++) if (x < LIGHT[i][0]) { const [a, p] = LIGHT[i - 1], [b, q] = LIGHT[i]; return p + ((q - p) * (x - a)) / (b - a) } return 1 }

export class Theatre {
  readonly stage: Stage; readonly plates: Plates; private space: Space; private far: Far; private atom: Atom
  x: number; goal: number
  /** -1 closer, 1 wider, 0 let go. */
  hold = 0
  /** Where the long flight is heading, if there is one. */
  auto: number | null = null
  calm = false
  /** Only the picture, without the frames, for the picture-only view and for posters. */
  plain = false
  onNow: (now: Now) => void = () => {}
  onStep: (power: number, up: boolean, speed: number) => void = () => {}
  onMarks: (at: Record<string, Placed>, frames: { x: number; y: number; text: string; on: number }[]) => void = () => {}
  onReady: () => void = () => {}
  onArrive: () => void = () => {}
  /** Boxes on the page that names must keep clear of, in pixels. */
  avoid: DOMRect[] = []
  private width = 1; private height = 1; private ratio = 1; private best: number; private frame = 0; private last = 0; private time = 0; private slow = 0; private count = 0; private speed = 0; private push = 0; private asked = false; private open = false; private dip = 0; private jumpTo: number | null = null
  private tilt: [number, number] = [0, 0]; private lean: [number, number] = [0, 0]; private hovered = 0; private gone = false; private watch: ResizeObserver; private canvas = document.createElement('canvas'); private phone: boolean

  constructor(private host: HTMLElement, start: number, base: string, calm: boolean) {
    this.x = this.goal = keep(start); this.calm = calm; host.appendChild(this.canvas)
    const small = Math.min(window.screen.width, window.screen.height); this.phone = small < 700; this.best = Math.min(window.devicePixelRatio || 1, this.phone ? 2 : 1.75); this.ratio = this.best
    try { this.stage = new Stage(this.canvas) } catch (error) { this.canvas.remove(); throw error }
    this.plates = new Plates(this.stage.gl, base, this.phone, this.phone ? 9 : 11); this.space = new Space(this.stage.gl, base, this.phone); this.far = new Far(this.stage.gl, base, this.phone); this.atom = new Atom(this.stage.gl)
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize()
    host.addEventListener('pointermove', this.move); document.addEventListener('visibilitychange', this.wake); this.canvas.addEventListener('webglcontextlost', this.lost)
    this.last = performance.now(); this.frame = requestAnimationFrame(this.loop)
  }
  private lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(this.frame) }
  private move = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const b = this.host.getBoundingClientRect(); this.lean = [(e.clientX - b.left) / b.width - 0.5, 0.5 - (e.clientY - b.top) / b.height]; this.hovered = this.time }
  private wake = () => { cancelAnimationFrame(this.frame); if (!document.hidden && !this.gone) { this.last = performance.now(); this.frame = requestAnimationFrame(this.loop) } }
  private resize() { const b = this.host.getBoundingClientRect(); this.width = Math.max(b.width, 2); this.height = Math.max(b.height, 2); this.stage.resize(this.width, this.height, this.ratio) }

  /** Moves the aim; the picture follows. */
  nudge(by: number) { this.auto = null; this.goal = keep(this.goal + by) }
  aim(x: number) { this.auto = null; this.goal = keep(x) }
  /** The long flight. With less movement asked for, it is a cut through darkness. */
  fly(to: number) { if (this.calm) { this.jumpTo = keep(to); this.auto = null } else { this.goal = this.x; this.auto = keep(to) } }
  stop() { if (this.auto !== null) { this.auto = null; this.goal = this.x } }

  private loop = (at: number) => {
    if (this.gone) return; this.frame = requestAnimationFrame(this.loop)
    const real = (at - this.last) / 1000; this.last = at; const dt = Math.min(Math.max(real, 0.001), 0.06); this.time += dt
    // Fewer pixels if the machine cannot keep up, more again when it can.
    this.slow += (strain(real) - this.slow) * 0.04; if (++this.count > 90 && this.open) { if (this.slow > 0.0235 && this.ratio > 0.8) { this.ratio = Math.max(0.8, this.ratio * 0.85); this.resize(); this.count = 0 } else if (this.slow < 0.0125 && this.ratio < this.best) { this.ratio = Math.min(this.best, this.ratio * 1.12); this.resize(); this.count = 0 } }
    this.step(dt); this.draw(dt)
  }
  private step(dt: number) {
    const was = this.x
    if (this.jumpTo !== null) { this.dip = Math.min(1, this.dip + dt * 4); if (this.dip >= 1) { this.x = this.goal = this.jumpTo; this.jumpTo = null; this.onArrive() } } else this.dip = Math.max(0, this.dip - dt * 3)
    const want = this.auto !== null ? Math.sign(this.auto - this.goal) * pace(this.x) * smooth(-0.02, 0.9, Math.abs(this.auto - this.goal)) : this.hold * 1.05
    this.push += (want - this.push) * (1 - Math.exp(-dt * (want ? 3.2 : 9))); if (Math.abs(this.push) > 1e-4) this.goal = keep(this.goal + this.push * dt)
    if (this.auto !== null && Math.abs(this.auto - this.goal) < 0.012) { this.goal = this.auto; this.auto = null; this.onArrive() }
    const d = (this.goal - this.x) * (1 - Math.exp(-dt * (this.calm ? 30 : 8))), most = 15 * dt; this.x = Math.abs(this.goal - this.x) < 1e-5 ? this.goal : this.x + Math.min(Math.max(d, -most), most)
    this.speed += ((this.x - was) / dt - this.speed) * (1 - Math.exp(-dt * 10))
    if (Math.floor(this.x + 1e-6) !== Math.floor(was + 1e-6)) { const up = this.x > was; const quick = Math.max(Math.abs(this.speed), Math.abs(this.x - was) / dt); /* One light for each step of ten. Going fast they would run together into two bright bars that stay. */ this.stage.flash = this.calm ? 0 : Math.max(this.stage.flash, 1 - smooth(1.4, 3.2, quick)); this.onStep(up ? Math.floor(this.x + 1e-6) : Math.floor(was + 1e-6), up, Math.abs(this.speed)) }
    this.stage.flash *= Math.exp(-dt * 5)
    // When all is still, the eye moves a little, so that near things slide over far ones.
    const idle = this.calm ? 0 : smooth(2.5, 6, this.time - this.hovered), t = this.time, aim: [number, number] = this.calm ? [0, 0] : [this.lean[0] * 0.035 * (1 - idle) + Math.sin(t * 0.31) * 0.026 * idle, this.lean[1] * 0.035 * (1 - idle) + Math.sin(t * 0.23 + 1) * 0.022 * idle]
    for (const k of [0, 1]) this.tilt[k] += (aim[k] - this.tilt[k]) * (1 - Math.exp(-dt * 2.6))
    this.onNow({ x: this.x, speed: this.speed, moving: Math.abs(this.speed) > 0.02 })
  }
  private draw(dt: number) {
    const { stage, plates, space, width, height } = this, now = { x: this.x, tilt: this.tilt, plain: this.plain }; film(now); const x = now.x, side = Math.min(width, height), f = 10 ** x, ax = width / side, ay = height / side, px = this.ratio
    plates.settle(dt)
    // First the picture in view, then the small ones, then whatever comes next.
    if (!this.asked || plates.sheeted) plates.plan(f, Math.sign(this.auto !== null ? this.auto - x : this.speed)); if (!this.asked) this.asked = true
    if (!this.open && (plates.all.some(p => p.map) || plates.sheeted)) { this.open = true; this.onReady() }
    if (!plates.sheeted && !this.sent && (this.open || this.time > 2.5)) { this.sent = true; const get = () => plates.small().catch(() => { if (!this.gone) window.setTimeout(get, 3000) }); void get() }
    stage.fade = Math.min(stage.fade + (this.open ? dt * 1.6 : 0), 1); const fade = stage.fade; stage.fade = fade * (1 - this.dip)
    // On a phone the words reach further down, so the nucleus settles a little lower.
    const sink = ay > 1.3 ? 0.085 * (1 - smooth(-13.95, -13.35, x)) : 0
    const look = { x, f, ax, ay, px, tilt: this.tilt as readonly [number, number], time: this.time, calm: this.calm }, one = () => 1, draw = (k: Kind[], alpha = 1, gain: (p: { size: number }) => number = one, cut = -1, slice?: [number, number, number], edge?: [number, number, number]) => plates.draw(k, f, ax, ay, this.tilt, alpha, gain, cut, slice, edge)
    stage.glow = 0.05 + 0.05 * hill(10, 11.5, 17, 19, x) + 0.05 * (1 - smooth(-11, -9.5, x)) 
    stage.begin()
    if (x > 22.4) { const g = surface(x); draw(['web'], 1, () => g) }
    if (x > 17.5 && x < 24.2) { const g = inside(x); plates.draw(['galaxy'], f / swell(x), ax, ay, this.tilt, 1, () => g) }
    if (x > 15.9) this.far.draw(look)
    if (x > 6.5) { space.sky(look); space.system(look) }
    if (x > 5.9) space.earth(look, dt, false)
    if (x > -3.2 && x < 7.7) draw(['ground', 'lake'])
    if (x > 5.9) space.earth(look, dt, true)
    if (x > -4.75 && x < -0.9) { const cut = 1 - smooth(-4.62, -4.10, x); if (cut > 0) draw(['cells']); if (cut < 1) draw(['skin'], 1, one, cut > 0 ? cut : -1, [17e-6, -1.6e-6, 0.55e-6], [0.30, 0.52, 0.16]) } else if (x < -4.6 && x > -7) draw(['cells'])
    if (x < -4.6 && x > -9.95) { const dim = 0.10 + 0.90 * smooth(-9.86, -9.20, x); draw(['chroma'], 1, () => dim) }
    // The skin of an atom is only where its cloud gets thick. Closer, one sees into it.
    if (x < -9.2) this.atom.draw({ ...look, side, sink }, 1 - smooth(-9.93, -9.22, x))
    // The frames, each ten times the one inside it.
    const n0 = Math.floor(x), frames: { x: number; y: number; text: string; on: number }[] = []
    for (let i = 0; i < 4; i++) { const n = n0 - 1 + i, s = 10 ** (n - x), on = n < LOW || n > HIGH || now.plain ? 0 : smooth(0.05, 0.22, s) * (1 - smooth(1.02, 1.9, s)); stage.frames[i].set((s * side * px) / 2, on * 0.24); if (on > 0.05 && s > 0.09 && s < 0.985) frames.push({ x: width / 2 + (s * side) / 2, y: height / 2 + (s * side) / 2, text: raised(n), on: on * smooth(0.09, 0.2, s) * (1 - smooth(0.93, 0.985, s)) }) }
    stage.show(); stage.fade = fade
    this.label(f, side, frames, sink * side)
  }
  private sent = false
  private label(f: number, side: number, frames: { x: number; y: number; text: string; on: number }[], sunk = 0) {
    const out: Record<string, Placed> = {}, taken: [number, number, number, number][] = this.avoid.map(b => [b.left - 6, b.top - 6, b.right + 6, b.bottom + 6]), { x, width, height } = this; let shown = 0
    for (const m of MARKS) {
      out[m.id] = null; if (x < m.from || x > m.to || shown >= 6) continue
      const px = width / 2 + ((m.at[0] + this.tilt[0] * m.at[2]) / f) * side, py = height / 2 + sunk - ((m.at[1] + this.tilt[1] * m.at[2]) / f) * side, w = m.text.length * 15 + 14, middle = m.side === 'middle', box: [number, number, number, number] = middle ? [px - w / 2, py - 12, px + w / 2, py + 12] : [px + 6, py - 26, px + w + 12, py + 2]
      if (box[0] < 8 || box[2] > width - 8 || box[1] < 60 || box[3] > height - 60 || taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue
      taken.push(box); out[m.id] = { x: px, y: py }; shown++
    }
    this.onMarks(out, frames)
  }
  snapshot() { this.draw(0.001); try { return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  get size() { return { width: this.width, height: this.height, ratio: this.ratio, pace: this.slow, share: (this.x - LOW) / DECADES } }
  dispose() { this.gone = true; cancelAnimationFrame(this.frame); this.watch.disconnect(); this.host.removeEventListener('pointermove', this.move); document.removeEventListener('visibilitychange', this.wake); this.plates.dispose(); this.space.dispose(); this.far.dispose(); this.atom.dispose(); this.stage.dispose(); this.canvas.remove() }
}
