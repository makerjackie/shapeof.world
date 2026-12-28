/** Between the Earth and the Moon, to scale: seven planets are laid into the space, pole to pole. */
import * as T from 'three'
import { BODIES, FILLERS, gapFor, lengthOf, LIGHT_KM, mix, rowLength, type Filler, clamp, MOON } from './model'
import { Globe } from './globe'
import type { Frame } from './road'
import type { Sky } from './sky'
import type { Pictures } from './stage'
import type { Live } from './theatre'

type Ball = { id: Filler; globe: Globe; /** Along the row from the Earth's ground, km. */ x: number; v: number; /** Off the row, km. */ off: number; show: number; in: boolean }
const light = new T.Vector3()
export class Gap {
  readonly scene = new T.Scene()
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, -900, 900)
  private view = new T.PerspectiveCamera(48, 1, .1, 500)
  private back = new T.Scene()
  private earth = new Globe('earth', 0)
  private moon = new Globe('moon', 0)
  private balls: Ball[]
  private frame: Frame = { width: 1, height: 1, tall: false }
  private pulse: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  private apart = 384400
  /** Kilometres to a pixel. */
  km = 300
  private beam = 0
  /** Put a planet in, or take it out. */
  onPick: (id: Filler) => void = () => {}
  /** The Moon, dragged nearer or farther. */
  onApart: (km: number) => void = () => {}
  private held: { x: number; y: number } | null = null
  private grab: { x: number; y: number; apart: number } | null = null
  constructor(private sky: Sky, private pictures: Pictures) {
    this.scene.add(this.earth.group, this.moon.group)
    this.balls = FILLERS.map(id => { const globe = new Globe(id, 0); globe.near = true; this.scene.add(globe.group); return { id, globe, x: 0, v: 0, off: 0, show: 0, in: false } })
    this.earth.near = false
    this.pulse = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uSize: { value: new T.Vector2(1, 1) }, uAt: { value: 0 }, uWay: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`uniform vec2 uSize; uniform float uAt, uWay; varying vec2 vUv;
void main() { vec2 p = (vUv - .5) * uSize; float x = vUv.x * uSize.x, d = (uAt * uSize.x - x) * uWay, tail = d > 0. ? exp(-d / 60.) : exp(-d * d / 9.);
  float line = exp(-p.y * p.y / 1.1); gl_FragColor = vec4(vec3(1., .82, .5) * (line * (tail * 1.9 + .085) + exp(-(d * d + p.y * p.y) / 60.) * 1.3), 1.); }` }))
    this.pulse.renderOrder = -2; this.scene.add(this.pulse)
  }
  /** The row stands upright only where the picture does: the smallest phones on their side have the width for it lying down. */
  resize(frame: Frame) { this.frame = { ...frame, tall: frame.tall && frame.height > frame.width }; this.view.aspect = frame.width / frame.height; this.view.fov = 60; this.view.updateProjectionMatrix() }
  private long() { const { width, height, tall } = this.frame; return tall ? Math.min(Math.max(height - 452, 300), 700) : Math.min(width * .86, 1900) }
  update(live: Live, dt: number, time: number, ratio: number) {
    const { width, height, tall } = this.frame, { camera } = this
    camera.left = -width / 2; camera.right = width / 2; camera.top = height / 2; camera.bottom = -height / 2; camera.updateProjectionMatrix()
    this.apart = live.still ? live.apart : mix(this.apart, live.apart, 1 - Math.exp(-dt * 9))
    const full = 406700 + BODIES.earth.wide + BODIES.moon.mean, km = this.km = full / this.long()
    // The row starts at the Earth's ground. On a phone it stands upright, the Earth at the bottom.
    const start = -this.long() / 2 + 2 * BODIES.earth.wide / km, across = tall ? 0 : height * .5 - height * (height < 520 ? .49 : .55), put = (g: T.Group, along: number, off: number, z = 0) => tall ? g.position.set(off / km + width * .06, along / km + start - 44, z) : g.position.set(along / km + start, across + off / km, z)
    const lay = tall ? 0 : Math.PI / 2, sun = tall ? light.set(-.72, .22, .66).normalize() : light.set(-.30, .62, .72).normalize()
    this.sky.update(this.view.position, ratio, .62); this.view.rotation.set(-.05, .1 + time * .001, tall ? .35 : 1.15)
    put(this.earth.group, -BODIES.earth.wide, 0); this.earth.group.scale.setScalar(BODIES.earth.wide / km); this.earth.update(camera, this.pictures, sun, dt, 1.1)
    put(this.moon.group, this.apart - BODIES.earth.wide, 0, 40); this.moon.group.scale.setScalar(BODIES.moon.mean / km); this.moon.update(camera, this.pictures, sun, dt, 1.15)
    // When the Moon comes too close, the last planet is squeezed out of the row.
    const fits = gapFor(this.apart) >= rowLength(live.filled), last = live.filled[live.filled.length - 1]
    let at = 0; const spare = Math.max(0, gapFor(this.apart) - rowLength(live.filled)), step = live.filled.length ? spare / (live.filled.length + 1) : 0
    for (const b of this.balls) {
      const inside = live.filled.includes(b.id), i = live.filled.indexOf(b.id), len = lengthOf(b.id); let goal = b.x
      if (inside) { at = rowLength(live.filled.slice(0, i)) + step * (i + 1); goal = at + len / 2 }
      const out = inside && !fits && b.id === last ? (BODIES[b.id].wide + BODIES[live.filled[i - 1] ?? 'moon'].wide) * (tall ? -1 : 1) : 0; if (out) goal = gapFor(this.apart) - len * .5
      if (inside && !b.in) { b.x = goal; b.off = (tall ? 1 : -1) * (tall ? width * .8 : height * .75) * km; b.v = 0 }
      b.in = inside
      const k = live.still ? 1 : 1 - Math.exp(-dt * 6.5)
      b.x = mix(b.x, goal, k); b.off = mix(b.off, inside ? out : (tall ? 1 : -1) * (tall ? width * .9 : height * .85) * km, live.still ? 1 : 1 - Math.exp(-dt * (inside ? 5.2 : 3)))
      const g = b.globe.group; g.visible = inside || Math.abs(b.off) < (tall ? width * .86 : height * .82) * km
      if (!g.visible) continue
      put(g, b.x, b.off, 0); g.scale.setScalar(BODIES[b.id].wide / km); b.globe.body.rotation.z = lay; b.globe.body.rotation.x = b.id === 'saturn' ? (tall ? .16 : 0) : 0; b.globe.body.rotation.y = 0
      g.rotation.y = b.id === 'saturn' && !tall ? .14 : 0
      b.globe.update(camera, this.pictures, sun, dt, 1.05)
    }
    // A beam of light going to the Moon and back, in real time.
    this.beam = (this.beam + dt * LIGHT_KM / Math.max(gapFor(this.apart), 1)) % 2
    const forth = this.beam < 1, from = 0, to = gapFor(this.apart), p = this.pulse; p.scale.set((to - from) / km, 60, 1); p.rotation.z = tall ? Math.PI / 2 : 0
    put(p as unknown as T.Group, (from + to) / 2, 0, -300); p.material.uniforms.uSize.value.set((to - from) / km, 60); p.material.uniforms.uAt.value = forth ? this.beam : 2 - this.beam; p.material.uniforms.uWay.value = forth ? 1 : -1
    this.view.updateMatrixWorld()
  }
  draw(gl: T.WebGLRenderer, target: T.WebGLRenderTarget) {
    this.back.add(this.sky.group); gl.setRenderTarget(target); gl.clear(); gl.render(this.back, this.view); gl.clearDepth(); gl.render(this.scene, this.camera)
  }
  /** Which planet is under the finger. */
  private hit(x: number, y: number): Ball | null {
    const px = x - this.frame.width / 2, py = this.frame.height / 2 - y; let best: Ball | null = null, near = 1e9
    for (const b of this.balls) if (b.in) { const p = b.globe.group.position, d = Math.hypot(px - p.x, py - p.y), r = Math.max(BODIES[b.id].wide / this.km, 18); if (d < r && d / r < near) { near = d / r; best = b } }
    return best
  }
  down(x: number, y: number) {
    const p = this.moon.group.position
    if (Math.hypot(x - this.frame.width / 2 - p.x, this.frame.height / 2 - y - p.y) < 30) { this.grab = { x, y, apart: this.apart }; return }
    this.held = { x, y }
  }
  move(x: number, y: number) {
    const g = this.grab; if (g) return this.onApart(clamp(g.apart + (this.frame.tall ? g.y - y : x - g.x) * this.km, MOON.near, MOON.far))
    if (this.held && Math.hypot(x - this.held.x, y - this.held.y) > 14) this.held = { x: -1e6, y: 0 }
  }
  up() { const h = this.held; this.held = this.grab = null; if (h && h.x > -1e5) { const b = this.hit(h.x, h.y); if (b) this.onPick(b.id) } }
  marks() {
    const { width, height, tall } = this.frame, out: { id: string; x: number; y: number; show: boolean }[] = []
    const add = (id: string, g: T.Group, r: number, show = true) => {
      const x = width / 2 + g.position.x + (tall ? r + 10 : 0), y = height / 2 - g.position.y + (tall ? 0 : r + 14)
      // Names that would run into one another stay away.
      out.push({ id, x, y, show: show && !out.some(o => o.show && Math.abs(o.x - x) < (tall ? 60 : 40) && Math.abs(o.y - y) < 17) })
    }
    add('g-earth', this.earth.group, BODIES.earth.wide / this.km); add('g-moon', this.moon.group, BODIES.earth.wide / this.km)
    for (const b of [...this.balls].reverse()) add(`g-${b.id}`, b.globe.group, BODIES[b.id].wide / this.km, b.in && Math.abs(b.off) / this.km < 90)
    return out
  }
  dispose() { this.earth.dispose(); this.moon.dispose(); this.balls.forEach(b => b.globe.dispose()); this.pulse.geometry.dispose(); this.pulse.material.dispose() }
}
