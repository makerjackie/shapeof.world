/** What every scene shares: the ships, the light, the pictures and the eye. */
import * as T from 'three'
import { cabin } from './eagle'
import { billows, Flame, grain } from './fire'
import { advanceGround, openTile, smallCraters, type CraterMap } from './ground'
import { foldLegs, openEagle, shipMaterial } from './kit'
import { clamp, RAD, vec } from './math'
import type { Bodies, Planets } from './planets'
import { buildRocket, type Rocket } from './rocket'
import type { Stage } from './stage'

export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Files = { eagle: string; site: string; near: string; plain: string }
/** Large files live beside the site, not in the repository. */
const far = (name: string) => `/assets/moon-voyage/v1/${name}`

export type Moment = {
  /** Seconds into the scene, and the mission clock. */
  at: number; get: number
  /** Seconds since the last picture, and a clock that keeps running while the timeline stands still. */
  delta: number; alive: number
  /** Follow the spacecraft instead of cutting between cameras. */
  tracking?: boolean
  /** Low landscape screens have a fixed header and two rows of controls. */
  short?: boolean
  hand: Hand; narrow: boolean; aspect: number; calm: boolean
  /** Called once the eye is placed and before anything is drawn, so a film can move it. */
  placed?: (near: Near) => void
}
export interface Act {
  /** Everything needed for the first picture has arrived. */
  readonly ready: boolean
  /** Build expensive terrain in small steps while another scene is on screen. */
  prepare?(budgetMs: number): boolean
  /** Optional background work between frames. A direct seek can skip it. */
  prime?(): boolean
  frame(m: Moment): void
  leave?(): void
  dispose(): void
}

/** Things made once and used by several scenes. */
export class Store {
  readonly noise = grain()
  readonly ship = shipMaterial(this.noise)
  private kept = new Map<string, unknown>()
  private pending = new Set<string>()
  private retryAfter = new Map<string, number>()
  private requests = new Set<AbortController>()
  revision = 0
  closed = false
  constructor(readonly stage: Stage, readonly planets: Planets, readonly files: Files, readonly light: boolean) {}
  private once<V>(key: string, make: () => V): V { if (!this.kept.has(key)) this.kept.set(key, make()); return this.kept.get(key) as V }
  /** Keep one decoded result per asset. A truncated tile must be fetched again,
   * so decoding is part of the request, not a separate, one-shot scene flag. */
  private fetched<V>(key: string, get: (retry: boolean) => Promise<V>): V | undefined {
    if (this.kept.has(key)) return this.kept.get(key) as V
    const after = this.retryAfter.get(key)
    if (this.closed || this.pending.has(key) || (after && performance.now() < after)) return
    this.pending.add(key)
    void get(after !== undefined).then(v => {
      if (this.closed) {
        if (v instanceof T.Texture || v instanceof T.BufferGeometry) v.dispose()
        return
      }
      this.kept.set(key, v)
      this.retryAfter.delete(key)
      this.revision++
    }).catch(() => {
      if (!this.closed) this.retryAfter.set(key, performance.now() + 4000)
    }).finally(() => this.pending.delete(key))
  }
  private async download(url: string, retry: boolean) {
    const controller = new AbortController()
    this.requests.add(controller)
    const timeout = setTimeout(() => controller.abort(), 22000)
    try {
      const response = await fetch(url, { signal: controller.signal, cache: retry ? 'reload' : 'default' })
      if (!response.ok) throw new Error(url)
      return await response.arrayBuffer()
    } finally {
      clearTimeout(timeout)
      this.requests.delete(controller)
    }
  }
  tile(name: string, url = far(name)) { return this.fetched(`tile:${name}`, retry => this.download(url, retry).then(openTile)) }
  picture(url: string) {
    return this.fetched<T.Texture>(`p:${url}`, async retry => {
      // Decode the compressed bytes off the render thread. WebGL ignores
      // UNPACK_FLIP_Y for bitmaps, so request TextureLoader's orientation here.
      if (typeof createImageBitmap === 'function') {
        const bytes = await this.download(url, retry)
        const bitmap = await createImageBitmap(new Blob([bytes]), {
          imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none',
        }).catch(() => null)
        if (bitmap) {
          const map = new T.Texture(bitmap)
          map.flipY = false
          map.needsUpdate = true
          map.addEventListener('dispose', () => bitmap.close())
          return map
        }
      }
      return new T.TextureLoader().loadAsync(url)
    })
  }
  cloudMap() { return this.picture(this.light ? '/assets/earth-spin-orbit/clouds-nasa-2k.webp' : far('clouds.webp')) }
  landMap(name: 'rise' | 'back') { return this.picture(far(`${name}-land.webp`)) }
  patchMap(name: 'florida' | 'canary') { return this.picture(far(`${name}.webp`)) }
  get eagle() { return this.fetched('eagle', retry => this.download(this.files.eagle, retry).then(openEagle).then(cabin)) }
  /** Ready to be flown: legs folded. */
  get folded() { const e = this.eagle; return e && this.once('folded', () => foldLegs(e)) }
  get rocket(): Rocket | undefined { const e = this.eagle; return e && this.once('rocket', () => buildRocket(this.ship, e, this.folded!, false)) }
  get openRocket(): Rocket | undefined { const e = this.eagle; return e && this.once('open', () => buildRocket(this.ship, e, this.folded!, true)) }
  get puffs() { return this.once('puffs', () => billows(this.stage.gl, this.noise, this.light)) }
  // Orbit, historical landing and manual flight share one seeded height field.
  // A seek can resume it even if the scene that started it is no longer active.
  private cratering?: ReturnType<typeof smallCraters>
  craters(budgetMs: number) {
    const made = this.kept.get('craters') as CraterMap | undefined
    if (made) return made
    this.cratering ??= smallCraters(this.light ? 512 : 1024)
    const map = advanceGround(this.cratering, budgetMs)
    if (map) { this.kept.set('craters', map); this.cratering = undefined }
    return map
  }
  get flame() { return this.once('flame', () => new Flame(this.noise, this.light)) }
  /** Reflections for shiny parts: what is above, at the horizon and below. */
  surroundings(key: string, sky: [number, number, number], edge: [number, number, number], ground: [number, number, number], sun?: T.Vector3) {
    return this.once(`env:${key}`, () => {
      const scene = new T.Scene(), m = new T.ShaderMaterial({ side: T.BackSide, uniforms: { uA: { value: vec(...sky) }, uB: { value: vec(...edge) }, uC: { value: vec(...ground) }, uS: { value: sun ?? vec(0, 1, 0) }, uOn: { value: sun ? 1 : 0 } }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uA, uB, uC, uS; uniform float uOn; varying vec3 vD; void main() { vec3 d = normalize(vD); vec3 c = d.y > 0. ? mix(uB, uA, smoothstep(0., .35, d.y)) : mix(uB, uC, smoothstep(0., .12, -d.y)); c += vec3(9.) * uOn * smoothstep(.93, .99, dot(d, uS)); gl_FragColor = vec4(c, 1.); }' })
      const ball = new T.Mesh(new T.SphereGeometry(5, 32, 24), m); scene.add(ball); const make = new T.PMREMGenerator(this.stage.gl), target = make.fromScene(scene, 0.03); make.dispose(); ball.geometry.dispose(); m.dispose(); return target
    }).texture
  }
  dispose() { this.closed = true; this.requests.forEach(r => r.abort()); this.noise.dispose(); this.ship.dispose(); for (const v of this.kept.values()) if (v && typeof v === 'object' && 'dispose' in v) (v as { dispose: () => void }).dispose() }
}

/** A scene close to the eye, lit by the Sun, in metres. */
export class Near {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(40, 1, 0.3, 4000)
  readonly sun = new T.DirectionalLight(0xfff6ea, 4)
  readonly fill = new T.HemisphereLight(0xffffff, 0xffffff, 0.2)
  readonly shift = new T.Vector2()
  constructor(reach: number, sharp: number) {
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(sharp, sharp); const c = this.sun.shadow.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = reach * 6; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06; this.sun.shadow.radius = 2
    this.scene.add(this.sun, this.sun.target, this.fill); this.reach = reach
  }
  private reach: number
  /** The Sun's direction, and the point its shadows are sharp around. */
  light(way: T.Vector3, around: T.Vector3) { this.sun.target.position.copy(around); this.sun.position.copy(around).addScaledVector(way, this.reach * 3) }
  /** The camera at `from` looking at `to`; the visitor's hand turns it around `to`. */
  aim(from: T.Vector3, to: T.Vector3, up: T.Vector3, fov: number, m: Moment, free = 1) {
    const c = this.camera, out = from.clone().sub(to), y = up.clone().normalize(), yaw = m.hand.yaw * RAD * free, side = out.clone().cross(y).normalize(), now = Math.asin(clamp(out.clone().normalize().dot(y), -1, 1)), pitch = clamp(now + m.hand.pitch * RAD * free, Math.min(now, -1.35), Math.max(now, 1.35)) - now
    out.applyAxisAngle(side, pitch).applyAxisAngle(y, yaw).divideScalar(m.hand.zoom); c.position.copy(to).add(out); c.up.copy(y); c.lookAt(to); c.fov = m.narrow ? upright(fov, m.aspect) : fov
    if (m.short && m.get >= -9) {
      this.shift.x = Math.max(this.shift.x, 0.33)
      this.shift.y = -0.024
      c.fov = 2 * Math.atan(1.28 * Math.tan(fov * RAD / 2)) / RAD
    }
    c.aspect = m.aspect; this.lens(); m.placed?.(this)
  }
  /** Moves the middle of the picture, to leave room for the words. */
  lens() { const c = this.camera; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -this.shift.x; c.projectionMatrix.elements[9] = -this.shift.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld() }
  draw(stage: Stage) { const { gl } = stage; gl.clearDepth(); gl.render(this.scene, this.camera) }
}
/** On an upright screen the picture is narrower, so it takes in more from top to bottom. */
export const upright = (fov: number, aspect: number) => 2 * Math.atan(Math.tan((fov * RAD) / 2) * clamp(1.28 / Math.sqrt(aspect + 0.15), 1, 1.9)) / RAD

/** Points a body's own +y one way and turns its +z toward another. */
export function pose(o: T.Object3D, ahead: T.Vector3, side: T.Vector3) { const y = ahead.clone().normalize(), z = side.clone().addScaledVector(y, -side.dot(y)).normalize(), x = y.clone().cross(z); o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)) }
export type Tools = { store: Store; stage: Stage; planets: Planets; bodies: Bodies }
