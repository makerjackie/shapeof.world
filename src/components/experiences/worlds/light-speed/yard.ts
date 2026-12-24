/** Two views from outside: the headlight, measured by two people at once, and the light clocks. */
import * as T from 'three'
import { betaOf, gammaOf } from './physics'
import { CLOCK, LAMP, MIRRORS, NOSE, Scene, type Lane, type SidePictures } from './outside'
import { heading, Sky, skyUniforms, type SkyUniforms } from './sky'
import { aim, eyeUniforms, View } from './view'

export type Reading = { /** Metres. */ light: number; ship: number; mark: number; ticks: { ship: number; mark: number } }
/** Half-width of the headlight's beam on board, in radians. */
const BEAM = 0.085
const damp = T.MathUtils.damp, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export class Yard {
  readonly scene = new T.Scene()
  readonly view = new View()
  /** How far light has gone since the flash, or since the clocks were set to zero, in metres. */
  run = 0
  push = 0
  readonly reading: Reading = { light: 0, ship: 0, mark: 0, ticks: { ship: 0, mark: 0 } }
  lanes: { ship: Lane; mark: Lane; split: number; long: number } = { ship: { scale: 1, x: 0, y: 0 }, mark: { scale: 1, x: 0, y: 0 }, split: 0, long: 300 }
  private skies: { sky: Sky; u: SkyUniforms; eye: ReturnType<typeof eyeUniforms> }[]
  private scenes: Scene[]
  private textures: T.Texture[] = []
  here = false
  constructor(warm: SkyUniforms, stars: T.BufferGeometry) {
    this.skies = [0, 1].map(() => { const u = skyUniforms(warm) as SkyUniforms, eye = eyeUniforms(); return { u, eye, sky: new Sky(u, eye, stars) } })
    const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true; this.textures.push(blank)
    this.pictures = Object.fromEntries(['shipFront', 'shipSky', 'shipOwn', 'markFront', 'markSky', 'markOwn'].map(k => [k, { value: blank as T.Texture }])) as Record<keyof SidePictures, { value: T.Texture }>
    this.scenes = [new Scene(this.pictures, 0), new Scene(this.pictures, 10)]; for (const s of this.skies) this.scene.add(s.sky.group); for (const s of this.scenes) this.scene.add(s.group)
  }
  private pictures: Record<keyof SidePictures, { value: T.Texture }>
  async open(files: SidePictures) {
    if (this.here) return
    const loader = new T.TextureLoader(); await Promise.all((Object.keys(files) as (keyof SidePictures)[]).map(async k => { const t = await loader.loadAsync(files[k]); t.colorSpace = T.NoColorSpace; t.anisotropy = 4; this.textures.push(t); this.pictures[k].value = t })); this.here = true
  }
  private side(i: number, push: number, tilt: number, rows: [number, number]) {
    // Looking sideways out of the flight: forward is to the right.
    const { u, eye } = this.skies[i], turn = new T.Matrix3().set(0, 0, -1, 0, 1, 0, 1, 0, 0); heading(161.3, -59.7, 62, u.uSky.value); u.uSky.value.premultiply(turn); u.uFly.value.set(1, 0, 0); u.uGrow.value = Math.exp(push); u.uRows.value.set(...rows); u.uGain.value = 0.8; u.uCrowd.value = 9
    const v = this.view; v.look(new T.Vector3(Math.sin(tilt), 0, -Math.cos(tilt)), new T.Vector3(0, 1, 0)); aim(eye, v)
  }
  /** Draws one moment. `kind` lamp: two strips; clock: one picture, measured by the marks. */
  frame(kind: 'lamp' | 'clock', wide: number, tall: number, ratio: number, narrow: boolean, target: number, still: boolean, delta: number) {
    this.push = still ? target : damp(this.push, target, 5, delta); if (Math.abs(this.push - target) < 0.002) this.push = target
    const push = this.push, b = betaOf(push), g = gammaOf(push), v = this.view, [top, low] = this.scenes, height = tall * ratio, short = tall < 510 && wide > tall; v.slope = narrow ? 0.75 : 0.5; v.aspect = wide / tall; v.shift.set(0, 0)
    for (const s of this.scenes) s.size(wide, tall); for (const s of this.skies) s.u.uPixel.value = ratio
    low.group.visible = this.skies[1].sky.group.visible = kind === 'lamp'
    const calm = new T.Vector3(0.62, 0.66, 0.72), none = new T.Vector3(0.10, 0.12, 0.16), l = this.lanes, r = this.reading
    if (kind === 'lamp') {
      // Where things go: a wide screen, a tall phone, a phone on its side.
      const at = short ? { split: 0.515, nose: 0.52, end: 0.95, top: 0.36, low: 0.655 } : narrow ? { split: 0.625, nose: 0.44, end: 0.91, top: 0.545, low: 0.725 } : { split: 0.60, nose: 0.33, end: 0.92, top: 0.475, low: 0.725 }
      const split = l.split = Math.round(tall * at.split), long = l.long = narrow ? 150 : 300, x = wide * at.nose, scale = (wide * at.end - x) / long
      l.ship = { scale, x, y: tall * at.top }; l.mark = { scale, x, y: tall * at.low }
      this.side(0, push, 0.12, [height - split * ratio, 1e5]); this.side(1, 0, 0.12, [0, height - split * ratio])
      const t = this.run, far = Math.max(0, t), lit = (spot: number, front: number) => spot > 0 && spot < front ? 2.2 * Math.exp(-(front - spot) / 28) : 0, ends = [-x / scale, (wide - x) / scale] as const, blue = new T.Vector3(0.55, 0.78, 1.3)
      // On board: the ship is at rest, the marks stream past, closer together.
      top.light(blue.clone().multiplyScalar(0.12 + 0.5 * clamp(push / 2.6)), calm.clone().multiplyScalar(0.55 * Math.exp(-push * 0.35) + 0.12)); top.putShip(l.ship, 0, 1); const gap = 100 / g; top.putMarks(l.ship, -((b * t) % gap), gap, g, ends[0], ends[1], at => lit(at, far)); top.putFlash(l.ship, LAMP - NOSE, t > 0 ? far + 3 : -1, BEAM, 1); top.putClocks(l.ship, 0, 0, 0, 1, 0, 0)
      // By the road: the marks are at rest, the ship comes by, shortened, right behind its own light.
      low.light(none, calm); low.putShip(l.mark, b * t, g); low.putMarks(l.mark, 0, 100, 1, ends[0], ends[1], at => lit(at, far)); low.putFlash(l.mark, 0, t > 0 ? far : -1, BEAM * Math.exp(-push), 1); low.putClocks(l.mark, 0, 0, 0, 1, 0, 0)
      r.light = far; r.ship = far; r.mark = far * (1 - b)
    } else {
      const x = wide * (narrow ? 0.66 : 0.64), scale = narrow ? 5 : Math.min(8.4, tall * 0.0088); l.ship = { scale, x, y: tall * (narrow ? 0.612 : short ? 0.40 : 0.505) }; l.mark = { scale, x, y: tall * (narrow ? 0.768 : short ? 0.645 : 0.735) }; l.split = 0
      this.side(0, 0, 0.12, [0, 1e5]); const t = this.run, gap = narrow ? 34 : 38, ends = [-x / scale, (wide - x) / scale] as const, size = 0.72
      top.light(none, calm); top.putShip(l.ship, 0, g, CLOCK); top.putFlash(l.ship, 0, -1, 0, 0); top.putMarks(l.ship, -((b * t) % gap), gap, 1, ends[0] - 4, ends[1] + 4, () => 0, (l.ship.y - l.mark.y) / scale, size); top.putClocks(l.ship, 0, t, b, g, (narrow ? x : x - (short ? 270 : 330)) / scale, 1)
      r.light = t; r.ticks.mark = Math.floor(t / (2 * MIRRORS)); r.ticks.ship = Math.floor(t / (2 * MIRRORS * g))
    }
  }
  dispose() { for (const s of this.skies) { s.sky.stars.geometry = new T.BufferGeometry(); s.sky.dispose() } for (const s of this.scenes) s.dispose(); this.textures.forEach(t => t.dispose()) }
}
