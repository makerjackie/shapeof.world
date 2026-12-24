/** Runs the picture: what is on the sheet, how far the machine has got, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Classroom } from './classroom'
import { HIGH, Machine, STEPS } from './machine'
import { openNet, openSchool, order, think, THREE, ONE, TWO } from './model'
import { Stage } from './stage'
import { cat, closing, digits, ink, letterA, SIDE, three, trace, type Drawing } from './strokes'

export type ModeId = 'look' | 'write' | 'layers' | 'learn'
export type Preset = 'three' | 'eight' | 'letter' | 'cat' | 'blank'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** What was put on the sheet for the visitor; null once they write themselves. */
  preset: Preset | null
  /** 1 to 4: which slab is looked at in `layers`. */
  layer: number
  /** The map picked on that slab, or -1. */
  pick: number
  /** 0 to 1 through the training run. */
  lesson: number
  playing: boolean
  hand: Hand
  still: boolean
}
type Room = readonly [left: number, right: number, top: number, bottom: number]
type View = { points: readonly T.Vector3[]; yaw: number; pitch: number; fov: number; room: Room }
type Pen = { x: number; y: number; draw: boolean; wait: number; slow: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), RAD = Math.PI / 180

/** Slab `i` counted from the one in front: back, up and to the right. Slabs already passed slide out of the way. */
function stand(i: number, narrow: boolean) { return i >= 0 ? narrow ? new T.Vector3(4.6 * i, 5.4 * i, -8 * i) : new T.Vector3(9.6 * i, 2.5 * i, -8.2 * i) : new T.Vector3(narrow ? -15 : -13, narrow ? -2 : -6, 12).multiplyScalar(-i) }
/** Slabs further back are darker where words lie over them. */
const light = (i: number, narrow: boolean, mode: ModeId) => i <= 0 ? 1 : narrow ? (mode === 'look' ? [0.42, 0.26, 0.22, 0.4] : [0.2, 0.13, 0.1, 0.1])[i - 1] : mode === 'look' ? 1 : [0.8, 0.6, 0.5, 0.6][i - 1]
const corners = (x: number, y: number, at = new T.Vector3()) => [-1, 1].flatMap(a => [-1, 1].map(b => new T.Vector3(a * x, b * y, 0.4).add(at)))
const HALF = HIGH / 2 + 0.3

/** The looped show: seconds for writing, for one small look, for the answer. */
const show = { write: 1.3, look: 1 / 95, answer: 5.5 }
export const LOOP = show.write + STEPS * show.look + show.answer
export const sceneSeconds = 26

export class Theatre {
  readonly stage: Stage
  machine: Machine | null = null
  classroom: Classroom | null = null
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(30, 1, 0.5, 300)
  onTick: (delta: number) => void = () => {}
  onTouch: () => void = () => {}
  /** What lies on the sheet: one number for each cell. */
  readonly ink = new Float32Array(STEPS)
  /** True once there is something of the visitor's, or a chosen picture, on the sheet. */
  written = false
  /** Seconds since the show of the first picture began. It opens with the machine already part of the way through. */
  clock = show.write + 190 * show.look
  /** How many small looks have been taken in the show. */
  looked = 0
  private turn = -1
  private queue: Pen[] = []
  /** Pen travel owed from the last picture; slow strokes cost more than one picture's worth. */
  private spare = 0
  private pen: { x: number; y: number } | null = null
  private dirty = true
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private light: boolean
  private closed = false
  private eye = { at: new T.Vector3(), yaw: 0, pitch: 0, far: 30, fov: 30, x: 0, y: 0 }
  private placed = false
  private room = false
  private fading = 0
  private watch: ResizeObserver
  private seconds = 0
  private dims = [1, 1, 1, 1, 1]
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, private files: { net: string; school: string }, readonly live: Live) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas); this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    void this.bytes(files.net).then(data => { if (this.closed) return; const m = this.machine = new Machine(openNet(data)); this.scene.add(m.root); this.fit() }).catch(() => {})
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  private bytes(url: string) { return fetch(url).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error(url))) }
  /** The snapshots are fetched the first time the lesson is opened. */
  private asked = false
  private open() {
    if (this.asked) return; this.asked = true
    void this.bytes(this.files.school).then(data => { if (this.closed) return; const c = this.classroom = new Classroom(openSchool(data)); c.lay(this.narrow); this.scene.add(c.root); this.placed = false }).catch(() => { this.asked = false })
  }
  get narrow() { return this.wide < 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.3e6 : 3.4e6) * this.quality, ratio = Math.min(clamp(window.devicePixelRatio || 1, 1.5, 2), Math.sqrt(budget / (box.width * box.height)))
    this.stage.resize(box.width, box.height, ratio); this.machine?.threads.material.uniforms.uView.value.set(box.width, box.height); this.classroom?.lay(this.narrow); this.placed = false
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    this.slow = mix(this.slow || delta, delta, 0.05); this.counted++
    if (this.counted > 80 && this.stage.fade > 0.99 && this.slow > 0.0215 && this.quality > 0.3) { this.quality *= 0.75; this.counted = 0; this.slow = 0; const { placed } = this; this.fit(); this.placed = placed }
    this.onTick(delta); this.paint(delta)
  }

  // ---- what is on the sheet

  /** Wipes the sheet and writes a prepared picture on it, stroke by stroke. */
  put(preset: Preset) {
    this.clear(); this.written = true
    const write = (d: Drawing, wait = 0, slow = 1) => { d.forEach((s, k) => trace(s, 0.4).forEach(([x, y], i) => this.queue.push({ x, y, draw: i > 0, wait: i === 0 && k === 0 ? wait : 0, slow }))) }
    if (preset === 'three' || preset === 'eight') write(three); if (preset === 'eight') write(closing, 1.4, 6); if (preset === 'letter') write(letterA); if (preset === 'cat') write(cat)
    if (this.live.still) this.flow(99)
  }
  clear() { this.queue = []; this.pen = null; this.ink.fill(0); this.written = false; this.dirty = true }
  /** True while a prepared picture is still being written. */
  get writing() { return this.queue.length > 0 }
  private flow(delta: number) {
    let left = this.spare + delta * 95
    while (this.queue.length && left > 0) {
      const p = this.queue[0]; if (p.wait > 0) { p.wait -= left / 95; if (p.wait > 0) return; left = -p.wait * 95; p.wait = 0 }
      this.queue.shift(); if (p.draw && this.pen) ink(this.ink, this.pen.x, this.pen.y, p.x, p.y); this.pen = p; left -= p.slow; this.dirty = true
    }
    this.spare = this.queue.length ? Math.min(0, left) : 0; if (!this.queue.length && this.pen && !this.drawing) this.pen = null
  }
  /** Thirty-six cells in each number, enough of them for the whole sheet: how a drawing travels in a link. */
  pack() { return Array.from({ length: 22 }, (_, k) => { let n = 0; for (let i = 35; i >= 0; i--) n = n * 2 + (this.ink[k * 36 + i] > 0.45 ? 1 : 0); return n }) }
  unpack(numbers: readonly number[]) {
    const on = new Float32Array(STEPS); numbers.forEach((n, k) => { let v = n; for (let i = 0; i < 36; i++) { if (k * 36 + i < STEPS) on[k * 36 + i] = v % 2; v = Math.floor(v / 2) } })
    // The link only knows black and white; a little grey at the rim makes it look written again.
    for (let i = 0; i < STEPS; i++) { const x = i % SIDE, y = Math.floor(i / SIDE), near = (x > 0 ? on[i - 1] : 0) + (x < SIDE - 1 ? on[i + 1] : 0) + (y > 0 ? on[i - SIDE] : 0) + (y < SIDE - 1 ? on[i + SIDE] : 0); this.ink[i] = on[i] ? 1 : near * 0.12 }
    this.written = on.some(v => v > 0); this.dirty = true
  }

  /** One round of the show: a three is written, looked at piece by piece, then named. Every round is a three in another hand. */
  private perform(m: Machine, delta: number) {
    if (!this.live.still) this.clock += delta
    const turn = Math.floor(this.clock / LOOP), t = this.clock - turn * LOOP, form = digits[3][turn % digits[3].length], path = form.flatMap(s => trace(s).map((p, i) => ({ x: p[0], y: p[1], draw: i > 0 }))), done = this.live.still ? 1 : clamp(t / show.write)
    if (this.turn !== turn || done < 1) {
      this.ink.fill(0); const n = Math.ceil(path.length * done); for (let i = 1; i < n; i++) if (path[i].draw) ink(this.ink, path[i - 1].x, path[i - 1].y, path[i].x, path[i].y)
      if (done >= 1) this.turn = turn; think(m.net, this.ink, m.thought)
    }
    const step = this.live.still ? STEPS : clamp((t - show.write) / show.look, 0, STEPS), end = this.live.still ? 1 : clamp((LOOP - t) / 0.5); this.looked = step
    if (end < 1) { this.ink.forEach((_, i) => { if (order[i] > end * STEPS) this.ink[i] = 0 }); this.turn = -1 }
    m.reveal(this.ink, end < 1 ? 0 : step); m.look(step, step > 0 && step < STEPS ? 1 : 0)
  }

  private view(): View {
    const n = this.narrow, l = this.live, slab = (i: number) => corners(HALF, HALF, stand(i, n))
    if (l.mode === 'learn') { const s = this.classroom?.size; if (!s) return { points: corners(5, 4), yaw: 0, pitch: 0, fov: 26, room: [0.33, 0.95, 0.1, 0.75] }; const c = this.classroom!.root, beside = n ? [new T.Vector3(0, -s.wall[1] - 0.6 - 2 * s.patterns[1], 0)] : [new T.Vector3(s.wall[0] + 0.9 + 2 * s.patterns[0], 0, 0)]; c.position.set(0, 0, 0); return { points: [...corners(s.wall[0], s.wall[1]), ...beside], yaw: n ? -5 : -9, pitch: n ? 4 : 5, fov: 26, room: n ? [0.04, 0.96, 0.31, 0.765] : [0.335, 0.965, 0.115, 0.75] } }
    if (l.mode === 'write') return { points: slab(0), yaw: n ? -4 : -12, pitch: n ? 3 : 4, fov: n ? 30 : 36, room: n ? [0.05, 0.95, 0.375, 0.83] : [0.36, 0.73, 0.15, 0.85] }
    if (l.mode === 'layers') return { points: slab(0), yaw: n ? -10 : -17, pitch: 5, fov: n ? 34 : 40, room: n ? (l.pick < 0 || l.layer > 3 ? [0.05, 0.93, 0.43, 0.84] : [0.05, 0.95, 0.2, 0.555]) : [0.33, 0.69, 0.16, 0.85] }
    return n ? { points: slab(0), yaw: -15, pitch: 8, fov: 44, room: [0.04, 0.84, 0.5, 0.86] } : { points: slab(0), yaw: -20, pitch: 5, fov: 42, room: [0.355, 0.72, 0.15, 0.86] }
  }
  /** Finds the distance and the shift that put the subject exactly into the free part of the picture. */
  private frame(v: View) {
    const c = new T.PerspectiveCamera(v.fov, this.wide / this.tall, 0.5, 300), at = v.points.reduce((s, p) => s.add(p), new T.Vector3()).divideScalar(v.points.length), [l, r, t, b] = v.room, p = new T.Vector3(); let far = 40, x = 0, y = 0
    for (let k = 0; k < 14; k++) {
      c.position.copy(this.around(at, v.yaw * RAD, v.pitch * RAD, far)); c.lookAt(at); c.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9
      for (const q of v.points) { p.copy(q).project(c); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y) }
      far *= mix(1, Math.max((x1 - x0) / (2 * (r - l)), (y1 - y0) / (2 * (b - t))), 0.8); x = (l + r - 1) - (x0 + x1) / 2; y = 1 - t - b - (y0 + y1) / 2
    }
    return { at, far, x, y }
  }
  private around(at: T.Vector3, yaw: number, pitch: number, far: number) { return new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(at) }

  paint(delta: number, now = false) {
    const m = this.machine, l = this.live, { camera, eye } = this, lesson = l.mode === 'learn'; if (lesson) this.open()
    if (!m || (lesson && !this.classroom)) { this.stage.show(new T.Scene(), camera, { x: 0.6, y: 0.5 }); return }
    // The lesson happens in another room: the picture goes dark for a moment in between.
    if (lesson !== this.room) { this.stage.fade -= delta / 0.25; if (this.stage.fade <= 0 || l.still) { this.room = lesson; this.placed = false; this.stage.fade = 0 } }
    else this.stage.fade = Math.min(1, this.stage.fade + delta / 0.5)
    if (!l.still) this.seconds += delta
    const cut = now || !this.placed || l.still
    m.root.visible = !this.room; if (this.classroom) this.classroom.root.visible = this.room
    if (this.room) this.classroom!.attend(l.lesson * (this.classroom!.school.nets.length - 1), delta, cut)
    else {
      if (l.mode === 'look' || (l.mode === 'layers' && !this.written)) { if (l.mode === 'layers') { this.clock = show.write + STEPS * show.look + 1; this.turn = this.turn === 0 ? 0 : -1 } this.perform(m, l.mode === 'look' ? delta : 0) }
      else { this.flow(delta); if (this.dirty) { think(m.net, this.ink, m.thought); this.dirty = false } m.look(0, 0) }
      if (l.mode !== 'look') m.reveal(this.ink, STEPS, l.layer, l.mode === 'layers' ? l.pick : -1)
      const front = l.mode === 'layers' ? l.layer : 0, k = cut ? 1 : 1 - Math.exp(-3.4 * delta); m.slabs.forEach((g, i) => { g.position.lerp(stand(i - front, this.narrow), k); g.visible = g.position.z < 11; m.dim(i, this.dims[i] = mix(this.dims[i], light(i - front, this.narrow, l.mode), k)) })
      m.step(delta, cut)
    }
    const v = this.view(), f = this.frame(v), k = cut ? 1 : 1 - Math.exp(-3 * delta), h = l.hand; this.placed = true
    eye.at.lerp(f.at, k); eye.yaw = mix(eye.yaw, v.yaw * RAD, k); eye.pitch = mix(eye.pitch, v.pitch * RAD, k); eye.far = mix(eye.far, f.far, k); eye.fov = mix(eye.fov, v.fov, k); eye.x = mix(eye.x, f.x, k); eye.y = mix(eye.y, f.y, k)
    const sway = l.mode === 'look' ? 0.035 * Math.sin(this.seconds * 0.23) : 0
    camera.fov = eye.fov; camera.aspect = this.wide / this.tall; camera.position.copy(this.around(eye.at, eye.yaw + h.yaw + sway, clamp(eye.pitch + h.pitch, -0.6, 1.1), eye.far / h.zoom)); camera.lookAt(eye.at)
    camera.setViewOffset(this.wide, this.tall, (-eye.x * this.wide) / 2, (eye.y * this.tall) / 2, this.wide, this.tall); camera.updateMatrixWorld()
    film({ camera, live: l, theatre: this, machine: m, stage: this.stage, delta })
    this.stage.show(this.scene, camera, { x: 0.62, y: 0.52 })
  }

  // ---- the visitor's hand

  private ray = new T.Raycaster()
  private drawing = false
  private cast(e: { clientX: number; clientY: number }) { const box = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera); return this.ray.ray }
  /** The cell of the sheet under the pointer, or null beside it. */
  private onSheet(e: { clientX: number; clientY: number }, spare = 0) {
    const m = this.machine; if (!m) return null
    const g = m.sheet.group, b = m.sheet.blocks[0], p = this.cast(e).intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -(g.position.z + 0.35)), new T.Vector3()); if (!p) return null
    const x = (p.x - g.position.x) / b.pitch + SIDE / 2, y = SIDE / 2 - (p.y - g.position.y) / b.pitch
    return x > -spare && x < SIDE + spare && y > -spare && y < SIDE + spare ? { x, y } : null
  }
  /** Which map of the slab in front is under the pointer. */
  private onMap(e: { clientX: number; clientY: number }) {
    const m = this.machine, l = this.live; if (!m || l.layer > 3) return -1
    const board = m.maps[l.layer - 1], g = board.group, p = this.cast(e).intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -(g.position.z + 0.15)), new T.Vector3()); if (!p) return -1
    const per = Math.sqrt([ONE, TWO, THREE][l.layer - 1]), x = Math.floor(((p.x - g.position.x) / HIGH + 0.5) * per), y = Math.floor((0.5 - (p.y - g.position.y) / HIGH) * per)
    return x >= 0 && x < per && y >= 0 && y < per ? y * per + x : -1
  }
  onPick: (map: number) => void = () => {}
  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0, moved = 0
    const swing = (dx: number, dy: number) => { const h = this.live.hand; h.yaw = clamp(h.yaw - dx * 0.0042, -0.85, 0.95); h.pitch = clamp(h.pitch + dy * 0.0036, -0.45, 0.75) }
    const scale = (k: number) => { const h = this.live.hand; h.zoom = clamp(h.zoom * k, 0.7, 2.6) }
    const press = (e: PointerEvent) => {
      const at = this.live.mode === 'write' && down.size === 0 ? this.onSheet(e, 0.6) : null; canvas.setPointerCapture(e.pointerId)
      if (at) { if (this.live.preset || this.queue.length) this.clear(); this.drawing = true; this.pen = at; this.written = true; ink(this.ink, at.x, at.y, at.x, at.y); this.dirty = true; this.onTouch() }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0; moved = 0
    }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId)
      if (!before) { canvas.style.cursor = this.live.mode === 'write' && this.onSheet(e, 0.6) ? 'crosshair' : this.live.mode === 'layers' && this.onMap(e) >= 0 ? 'pointer' : 'grab'; return }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.drawing) { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const at = this.onSheet(q, 4); if (at && this.pen) { ink(this.ink, this.pen.x, this.pen.y, at.x, at.y); this.dirty = true } this.pen = at ?? this.pen } return }
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) scale(d / gap); gap = d; return }
      moved += Math.abs(e.clientX - before.x) + Math.abs(e.clientY - before.y); swing(e.clientX - before.x, e.clientY - before.y)
    }
    const lift = (e: PointerEvent) => { if (!down.delete(e.pointerId)) return; gap = 0; if (this.drawing) { this.drawing = false; this.pen = null; this.onTouch(); return } if (moved < 6 && this.live.mode === 'layers' && e.type === 'pointerup') this.onPick(this.onMap(e)) }
    const wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0012)) }
    // Writing with a finger must not scroll or refresh the page.
    const hold = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('touchmove', hold, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('touchmove', hold) }
  }

  snapshot(): string | null { try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.machine?.dispose(); this.classroom?.dispose(); this.stage.dispose() }
}
