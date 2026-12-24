/** Runs the picture: which act is on, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { clamp, mix, stopsAt } from './air'
import { Beach } from './beach'
import { climb, fromMagnetic, toMagnetic, type Weather } from './curtain'
import { Land, openHeights, spot } from './land'
import { Outdoors, type Night } from './outdoors'
import { edgeAt, FOOT, frameOf, heightInSky, lean, midnight, ringWidth, sunAt, upAt } from './place'
import { places, towns, type PlaceId } from './places'
import { Space } from './space'
import { Stage } from './stage'
import { burstAt, burstSeconds, climbAt, climbSeconds, storm, stormKpAt, stormTime } from './story'

export type ModeId = 'look' | 'rise' | 'wind' | 'where' | 'tune'
export type WindView = 'side' | 'pole' | 'storm'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Seen with the naked eye instead of a camera. */
  eye: boolean
  /** Seconds since the last sudden brightening began; negative when there is none. */
  burst: number
  rise: number
  windView: WindView
  kp: number
  storm: number
  place: PlaceId
  /** Energy of the electrons in keV. */
  energy: number
  hand: Hand
  playing: boolean
  still: boolean
}
export type Files = { land: string; slopes: string; north: string; field: string }
export const PICTURES = { day: '/assets/solar-system/earth-day.webp', night: '/assets/solar-system/earth-night.webp', stars: '/assets/solar-system/v2/stars.bin' }

const RAD = Math.PI / 180
/** A clear, moonless winter evening; the arcs lie across the fjord. */
const EVENING = Date.UTC(2027, 0, 8, 21, 0)
export const tuneHeights = [100, 200, 300, 400] as const

const angle = (v: T.Vector2) => Math.atan2(v.y, v.x)
/** Magnetic longitude of midnight. */
function midnightAt(time: number) { const m = midnight(time); return angle(toMagnetic(Math.cos(m) * 0.39, Math.sin(m) * 0.39)) }
const nights = new Map<number, number>()
/** A January night when it is magnetic midnight at this longitude. */
function nightFor(here: number) {
  const key = Math.round(here * 50); let best = nights.get(key)
  if (best === undefined) { let gap = 9; best = EVENING; for (let i = 0; i < 144; i++) { const t = Date.UTC(2027, 0, 8) + i * 600000, d = here - midnightAt(t), g = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); if (g < gap) { gap = g; best = t } } nights.set(key, best) }
  return best
}

export class Theatre {
  readonly stage: Stage
  readonly outdoors: Outdoors
  space: Space | null = null
  onTick: (delta: number) => void = () => {}
  /** Kp drawn right now. */
  kp = 2.4
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  /** Clock of the curtains; runs faster in a burst. */
  private flow = 118
  private seconds = 0
  private key = ''
  private landShown = 0
  private eye = 0
  private pole = 0
  private energy = 0
  private aimed = { fov: 0, tilt: 0 }
  private closed = false
  private light: boolean
  private field: ArrayBuffer | null = null
  private watch: ResizeObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, private files: Files, readonly live: Live, private marks: ReadonlyMap<string, HTMLElement>) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas); this.stage.fade = 0
    this.outdoors = new Outdoors(this.stage, this.light ? 1000 : 1800)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    void this.fetch()
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }

  get narrow() { return this.wide < 720 || this.wide / this.tall < 0.9 }
  /** True once the first picture can be shown. */
  get ready() { return !!this.outdoors.land || this.live.mode === 'wind' }

  private async fetch() {
    const bytes = (url: string) => fetch(url).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error(url))), picture = (url: string) => new T.TextureLoader().loadAsync(url)
    void bytes(PICTURES.stars).then(data => { if (!this.closed) this.outdoors.backdrop.plant(new Uint8Array(data)) }).catch(() => {})
    const land = Promise.all([bytes(this.files.land).then(openHeights), picture(this.files.slopes)]).then(([heights, slopes]) => {
      if (this.closed) return
      const o = this.outdoors; o.land = new Land(heights, slopes, o.disc.texture, o.mirror.texture, o.curtains.grain, this.light); o.near = new Beach(o.land, this.light)
    }).catch(() => {})
    if (this.live.mode !== 'wind') await land
    if (this.closed) return
    void picture(this.files.north).then(map => { if (this.closed) return; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter; map.anisotropy = 8; map.colorSpace = T.NoColorSpace; this.outdoors.backdrop.uniforms.uNorthMap.value = map }).catch(() => {})
    this.field = await bytes(this.files.field).catch(() => null)
  }
  /** The view from space is built the first time it is needed. */
  private far() {
    if (this.space || !this.field) return this.space
    const s = this.space = new Space(this.field, this.outdoors.curtains.grain, this.outdoors.backdrop.starShape, this.light), loader = new T.TextureLoader()
    loader.load(PICTURES.day, map => { if (this.closed) return; map.colorSpace = T.NoColorSpace; s.picture('uDay', map) }); loader.load(PICTURES.night, map => { if (this.closed) return; map.colorSpace = T.NoColorSpace; s.picture('uNight', map) })
    return s
  }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.35e6 : 3e6) * this.quality, ratio = Math.min(clamp(window.devicePixelRatio || 1, 1.5, 2), Math.sqrt(budget / (box.width * box.height)))
    this.stage.resize(box.width, box.height, ratio); this.outdoors.resize(this.light ? 0.45 : 0.4, this.light ? 0.7 : 0.68)
  }

  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || delta, delta, 0.05); this.counted++
    if (this.counted > 80 && this.stage.fade > 0.99 && this.slow > 0.0215 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta)
  }

  /** Places the eye: latitude and longitude as a direction, moved `back` kilometres toward the equator. */
  private stand(up: T.Vector3, height: number, back: number, azimuth: number, tilt: number, fov: number) {
    const o = this.outdoors, v = o.view, f = frameOf(up)
    if (back > 0) { const south = new T.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize().negate(), a = back / 6371; up = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(south, Math.sin(a)).normalize(); Object.assign(f, frameOf(up)) }
    v.up.copy(f.up); o.east.copy(f.east); o.north.copy(f.north); v.height = height; v.aspect = this.wide / this.tall
    v.slope = Math.tan((clamp(fov, 12, 100) * RAD) / 2)
    const az = azimuth * RAD, el = clamp(tilt, -70, 89.5) * RAD
    v.look(f.east.clone().multiplyScalar(Math.sin(az) * Math.cos(el)).addScaledVector(f.north, Math.cos(az) * Math.cos(el)).addScaledVector(f.up, Math.sin(el)), f.up)
    // Looking straight up, the horizon no longer says which way is upright.
    if (tilt > 80) v.look(v.ahead.clone(), f.up.clone().multiplyScalar(0.2).addScaledVector(f.north, -Math.cos(az)).addScaledVector(f.east, -Math.sin(az)))
    o.curtains.here = angle(toMagnetic(v.up.x, v.up.y))
  }

  private paint(delta: number) {
    const l = this.live, { stage, outdoors: o } = this, u = o.curtains.uniforms, hand = l.hand, key = l.mode + (l.mode === 'where' ? l.place : l.mode === 'wind' ? 'w' : '')
    const cut = this.key !== '' && this.key !== key && !(this.key === 'look' && key === 'rise')
    if (cut || this.key === '') { stage.fade = 0; this.pole = l.windView === 'side' ? 0 : 1; this.energy = Math.log(l.energy); this.aimed.fov = 0 }
    this.key = key
    if (this.ready) stage.fade = Math.min(1, stage.fade + delta / 0.7)
    const burst = l.burst >= 0 && l.mode === 'look' ? burstAt(l.burst) : burstAt(-1)
    this.flow += (l.still ? 0.12 : 1.35 * burst.pace) * delta; if (!l.still) this.seconds += delta
    this.eye = T.MathUtils.damp(this.eye, l.eye && (l.mode === 'look' || l.mode === 'where') ? 1 : 0, 4, delta)
    stage.eye = this.eye; stage.gain = 1; stage.glowing = 1; u.uOne.value = 0; u.uRed.value = 1; u.uEnergy.value = 4
    if (l.mode === 'wind') return this.wind(delta)

    const night: Night = { weather: null as unknown as Weather, turn: 0, power: 0.95, soft: 0.006, land: 0, globe: 0, cloud: 1, back: 0, city: 0, skyline: null, rain: null, seconds: this.seconds }
    let time = EVENING, kp = 2.4, wild = 0.68, spread = 0.25, groups: [number, number, number] = [0.35, 1, 0.5], shift = 0
    const narrow = this.narrow
    if (l.mode === 'look' || l.mode === 'rise') {
      const c = climbAt(l.mode === 'rise' ? l.rise : 0); this.stand(upAt(spot.lat, spot.lon), c.height, c.back, c.azimuth + hand.yaw + (narrow ? 5 : 0), c.tilt + hand.pitch + (narrow ? 2 : 0), (c.fov + (narrow ? 2 : 0)) / hand.zoom)
      o.curtains.span = 130 + c.height * 0.7 + c.back * 0.5
      if (o.land) this.landShown = Math.min(1, this.landShown + delta / 0.5)
      night.land = this.landShown * (1 - clamp((c.height - 25) / 30)); night.globe = clamp((c.height - 0.3) * 2); night.back = c.back
      wild += 0.5 * burst.wild; spread += 0.22 * burst.wild; groups = [0.35 + 0.5 * burst.wild, 1, 0.5 + 0.4 * burst.wild]; night.power *= 1 + 0.18 * burst.power
    } else if (l.mode === 'where') {
      const p = places.find(x => x.id === l.place)!, up = upAt(p.lat, p.lon); kp = this.kp = l.still ? l.kp : T.MathUtils.damp(this.kp, l.kp, 5, delta)
      const away = edgeAt(kp) - p.magnetic, top = heightInSky(away, 400), near = clamp((top - 4) / 60), fov = mix(narrow ? 45 : 30, 74, near), tilt = mix(narrow ? 7.8 : 5, 26, near)
      if (!this.aimed.fov || l.still) this.aimed = { fov, tilt }
      this.aimed.fov = T.MathUtils.damp(this.aimed.fov, fov, 2.4, delta); this.aimed.tilt = T.MathUtils.damp(this.aimed.tilt, tilt, 2.4, delta)
      this.stand(up, 0.06, 0, hand.yaw + (p.id === 'tromso' ? 330 : p.id === 'altay' ? 6 : -4), this.aimed.tilt + hand.pitch, this.aimed.fov / hand.zoom)
      time = nightFor(o.curtains.here); o.curtains.span = 320; night.skyline = p.look; night.city = p.city
      const force = kp / 9; wild = 0.35 + 0.6 * force; spread = 0.2 + 0.2 * force; night.power = 0.55 + 0.65 * force; groups = [0.45 + 0.55 * force, 1, 0.5 + 0.3 * force]
      // Far away only the faint red top is left, so the camera's shutter stays open longer.
      u.uRed.value = mix(mix(3.4, 1.1, near) * (0.5 + 0.5 * force), 1, this.eye); shift = narrow ? 0 : 0.12
    } else {
      this.stand(upAt(spot.lat, spot.lon), 205, 760, 357 + hand.yaw, -1.2 + hand.pitch, (narrow ? 60 : 46) / hand.zoom)
      this.energy = l.still ? Math.log(l.energy) : T.MathUtils.damp(this.energy, Math.log(l.energy), 6, delta); const energy = Math.exp(this.energy)
      time = nightFor(o.curtains.here); o.curtains.span = 520; night.globe = 1; night.cloud = 0.7; night.soft = 0; wild = 0.6; spread = 0.12; groups = [0, 1, 0]; night.power = 0.9
      u.uOne.value = 1; u.uEnergy.value = energy; u.uRed.value = 0.72; night.rain = { stop: stopsAt(energy).peak, much: 1 }; shift = narrow ? 0 : 0.12
    }
    o.view.shift.set(shift, narrow && l.mode !== 'look' && l.mode !== 'rise' ? -0.04 : 0)
    const mid = midnightAt(time), hour = Math.atan2(Math.sin(o.curtains.here - mid), Math.cos(o.curtains.here - mid))
    night.turn = sunAt(time).turn
    night.weather = { time: this.flow, edge: edgeAt(kp), wide: ringWidth(kp), wild, spread, midnight: mid, groups, burst: { at: hour * 2600 + 380 - 42 * Math.max(0, l.burst), width: 340, power: burst.power } }
    film({ view: o.view, live: l, night, weather: night.weather, stage, delta })
    o.frame(night); stage.show()
    if (l.mode === 'tune') this.heights(night.weather, hour)
    if (l.mode === 'where') this.glows(edgeAt(kp) - places.find(x => x.id === l.place)!.magnetic)
  }

  /** Marks at the top of the red light and at the green, whether the green clears the horizon or not. */
  private glows(away: number) {
    const v = this.outdoors.view, level = v.ahead.clone().addScaledVector(v.up, -v.ahead.dot(v.up)).normalize(), top = heightInSky(away, 400), green = heightInSky(away, FOOT)
    for (const [id, up] of [['red', top], ['green', green > 0 ? green : Math.min(green, -1.3)]] as const) {
      const mark = this.marks.get(id); if (!mark) continue
      const p = level.clone().multiplyScalar(Math.cos(up * RAD)).addScaledVector(v.up, Math.sin(up * RAD)), z = p.dot(v.ahead), at = (0.5 - (p.dot(v.over) / z / v.slope + v.shift.y) / 2) * this.tall
      mark.style.transform = `translateY(${at.toFixed(1)}px)`; mark.style.visibility = top > 1 && up < 70 && z > 0 && at > this.tall * (this.narrow ? 0.575 : 0.12) && at < this.tall * 0.79 ? 'visible' : 'hidden'
    }
  }

  /** Height marks beside the curtain. */
  private heights(w: Weather, hour: number) {
    const v = this.outdoors.view, eye = v.up.clone().multiplyScalar(6371 + v.height), lon = this.outdoors.curtains.here + 0.12, foot = fromMagnetic(w.edge + lean * (1 - Math.cos(hour)) + w.wide * 0.5, lon / RAD), p = new T.Vector3()
    for (const h of tuneHeights) {
      const mark = this.marks.get(`h${h}`); if (!mark) continue
      climb(foot, h, p).sub(eye); const z = p.dot(v.ahead), y = p.dot(v.over) / z / v.slope + v.shift.y, at = (0.5 - y / 2) * this.tall
      mark.style.transform = `translateY(${at.toFixed(1)}px)`; mark.style.visibility = z > 0 && at > this.tall * (this.narrow ? 0.33 : 0.12) && at < this.tall * 0.8 ? 'visible' : 'hidden'
    }
  }

  private wind(delta: number) {
    const l = this.live, s = this.far(), { stage } = this, { gl, light } = stage, replay = l.windView === 'storm', time = replay ? stormTime(l.storm) : Date.UTC(2024, 4, 11, 14)
    const wanted = replay ? stormKpAt(time) : l.kp; this.kp = l.still ? wanted : T.MathUtils.damp(this.kp, wanted, replay ? 9 : 5, delta)
    this.pole = l.still ? (l.windView === 'side' ? 0 : 1) : clamp(this.pole + (l.windView === 'side' ? -1 : 1) * delta / 2.2)
    gl.setRenderTarget(light); gl.setClearColor(0, 1); gl.clear()
    if (s) {
      const e = this.pole, at = this.narrow ? { x: 0, y: mix(0, -0.13, e) } : { x: mix(0.2, 0.24, e), y: mix(0.02, 0.02, e) }
      s.aim({ time, kp: this.kp, pole: e, seconds: this.seconds, hand: { yaw: l.hand.yaw * RAD, pitch: l.hand.pitch * RAD, zoom: l.hand.zoom }, at, narrow: this.narrow }, light.width, light.height)
      film({ camera: s.camera, live: l, kp: this.kp, stage, delta }); s.draw(gl)
      const p = new T.Vector3()
      for (const t of towns) { const mark = this.marks.get(t.id); if (!mark) continue; const seen = s.town(t.lat, t.lon, p) && this.pole > 0.9; mark.style.visibility = seen ? 'visible' : 'hidden'; if (seen) mark.style.transform = `translate(${((p.x + 1) / 2 * this.wide).toFixed(1)}px, ${((1 - p.y) / 2 * this.tall).toFixed(1)}px)` }
    }
    stage.show()
  }

  get climbSeconds() { return climbSeconds }
  get stormSeconds() { return storm.seconds }
  get burstSeconds() { return burstSeconds }

  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0
    const swing = (dx: number, dy: number) => {
      const l = this.live, h = l.hand
      if (l.mode === 'wind') { const k = this.pole > 0.5; h.yaw = clamp(h.yaw - dx * 0.32, k ? -180 : -130, k ? 180 : 130); h.pitch = clamp(h.pitch + dy * 0.3, k ? -70 : -75, k ? 22 : 75); return }
      const v = this.outdoors.view, per = (2 * Math.atan(v.slope)) / RAD / this.tall, limit = l.mode === 'look' ? 180 : l.mode === 'where' ? 75 : l.mode === 'tune' ? 26 : 120
      h.yaw = l.mode === 'look' ? ((((h.yaw - dx * per * 1.15) + 540) % 360) + 360) % 360 - 180 : clamp(h.yaw - dx * per * 1.15, -limit, limit); h.pitch = clamp(h.pitch + dy * per * 1.15, l.mode === 'tune' ? -8 : l.mode === 'where' ? -14 : -30, l.mode === 'tune' ? 8 : 70)
    }
    const scale = (k: number) => { const h = this.live.hand; h.zoom = clamp(h.zoom * k, this.live.mode === 'wind' ? 0.6 : 0.8, this.live.mode === 'wind' ? 3 : 2.6) }
    const press = (e: PointerEvent) => { down.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); gap = 0 }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) return
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) scale(d / gap); gap = d; return }
      swing(e.clientX - before.x, e.clientY - before.y)
    }
    const lift = (e: PointerEvent) => { down.delete(e.pointerId); gap = 0 }, wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0012)) }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }

  snapshot(): string | null { try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.space?.dispose(); this.outdoors.dispose(); this.stage.dispose() }
}
