/**
 * The desk at dusk. The room was lit once in Blender and kept as three pictures: the evening outside, the left lamp alone,
 * the right lamp alone. Light adds up, so the lamps can be turned up by the voltage worked out here, sixty times a second.
 * Lengths are centimetres on the plane through the coil.
 */
import * as T from 'three'
import facts from './desk.json'
import { BRIGHT, ease, FINISH, picture, SCREEN, screen, type Place, type Size } from './load'
import { DESK, lampCurrent, linkedFlux, Rhythm } from './model'

const BASE = '/assets/power-grid/v1/'
type Frame = 'wide' | 'tall'
const TRAVEL = (DESK.high - DESK.low) * 100
/** Full light in the pictures stands for this current. */
const FULL = 0.011

const paint = `
varying vec2 vAt; uniform sampler2D uBase, uA, uB, uNear, uBar, uBarA, uBarB;
uniform vec4 uRect, uBarRect; uniform vec2 uCentre, uHalf, uPivot, uTip, uLampA, uLampB, uEye, uHole; uniform vec3 uRim; uniform float uLift, uOn, uOff, uDay;
${BRIGHT}${FINISH}
vec2 into(vec2 p, vec4 r) { return (p - r.xz) / (r.yw - r.xz); }
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
void main() {
  vec2 p = uCentre + vAt * uHalf; float px = fwidth(p.y);
  float near = texture2D(uNear, into(p, uRect)).r * 1.4; vec2 q = p + uEye * (1. - near);
  vec2 uv = clamp(into(q, uRect), .001, .999);
  // Shrinking averages the stored numbers, which would dull a thin bright filament; the bias keeps it.
  vec3 c = bright(texture2D(uBase, uv, -.5).rgb) * uDay + bright(texture2D(uA, uv, -1.2).rgb) * uOn + bright(texture2D(uB, uv, -1.2).rgb) * uOff;
  // The needle and its shadow on the dial.
  float shade = smoothstep(.09, .02, line(p, uPivot + vec2(.05, -.05), uTip + vec2(.05, -.05))); c *= 1. - .3 * shade;
  float needle = smoothstep(.035 + px, .035 - px * .2, line(p, uPivot, uTip)); c = mix(c, c * .06 + vec3(.012, .001, .001), needle);
  // The magnet slides; below the front edge of the hole it is out of sight.
  vec2 b = p - vec2(0., uLift), k = into(b, uBarRect);
  vec4 m = texture2D(uBar, k); vec3 light = bright(m.rgb) * uDay + bright(texture2D(uBarA, k).rgb) * uOn + bright(texture2D(uBarB, k).rgb) * uOff;
  if (k.x > .006 && k.x < .994 && k.y > .003 && k.y < .997) {
    float x = (p.x - uHole.x) / uRim.x, rim = uHole.y - uRim.y * sqrt(max(0., 1. - x * x));
    c = mix(c, light, m.a * smoothstep(rim - px, rim + px, p.y));
  }
  // Glare in the eye around a lit filament.
  vec2 g = p - uLampA, h = p - uLampB; vec3 warm = vec3(1., .50, .17);
  c += warm * uOn * (.80 * exp(-dot(g, g) / 1.8) + .10 * exp(-length(g) / 3.8)) + warm * uOff * (.80 * exp(-dot(h, h) / 1.8) + .10 * exp(-length(h) / 3.8));
  gl_FragColor = vec4(finish(c, gl_FragCoord.xy), 1.);
}`

export type DeskNow = { volts: number; left: number; right: number; hertz: number; /** Times a lamp has been lit by hand. */ lit: number; held: boolean; knob: readonly [number, number] }

export class Desk implements Place {
  readonly now: DeskNow = { volts: 0, left: 0, right: 0, hertz: 0, lit: 0, held: false, knob: [0, 0] }
  /** Middle of the magnet above the middle of the coil, metres. */
  height: number = DESK.high
  private want: number = DESK.high; private grip = 0; private time = 0; private idle = 0; private showing: Frame | null = null; private loaded = 0; private needle = 0; private swing = 0; private touched = false; private wasLit = false
  private rhythm = new Rhythm(); private scene = new T.Scene(); private eye = new T.Vector2(); private look = new T.Vector2(); readonly camera = new T.Camera()
  private textures = new Map<string, T.Texture>()
  private material = new T.ShaderMaterial({
    vertexShader: SCREEN, fragmentShader: paint, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: Object.fromEntries([
      ...['uBase', 'uA', 'uB', 'uNear', 'uBar', 'uBarA', 'uBarB'].map(n => [n, { value: null as T.Texture | null }]), ...['uCentre', 'uHalf', 'uPivot', 'uTip', 'uLampA', 'uLampB', 'uEye', 'uHole'].map(n => [n, { value: new T.Vector2() }]),
      ['uRect', { value: new T.Vector4() }], ['uBarRect', { value: new T.Vector4(...facts.bar) }], ['uRim', { value: new T.Vector3() }], ...['uLift', 'uOn', 'uOff', 'uDay'].map(n => [n, { value: 0 }]),
    ]),
  })
  constructor() {
    this.scene.add(screen(this.material)); const u = this.material.uniforms
    u.uPivot.value.set(...facts.pivot); u.uLampA.value.set(...facts.lamps[0]); u.uLampB.value.set(...facts.lamps[1]); u.uHole.value.set(...facts.hole[0])
    u.uRim.value.set(facts.hole[1][0] - facts.hole[0][0], facts.hole[0][1] - facts.hole[2][1], 0)
    for (const [slot, name] of [['uBar', 'bar-base'], ['uBarA', 'bar-a'], ['uBarB', 'bar-b']]) u[slot].value = this.get(name)
  }
  private get(name: string) { let t = this.textures.get(name); if (!t) { t = picture(`${BASE}desk-${name}.webp`, () => { this.loaded++ }); this.textures.set(name, t) } return t }
  private show(frame: Frame) {
    if (this.showing === frame) return
    this.showing = frame; const u = this.material.uniforms
    u.uBase.value = this.get(frame); u.uA.value = this.get(`${frame}-a`); u.uB.value = this.get(`${frame}-b`); u.uNear.value = this.get(`${frame}-near`); u.uRect.value.set(...facts[frame])
  }
  ready() { if (!this.showing) this.show(window.innerWidth / window.innerHeight < 0.9 ? 'tall' : 'wide'); return this.loaded >= 6 }
  dispose() { for (const t of this.textures.values()) t.dispose(); this.material.dispose() }

  /** Metres of magnet for one pixel of finger. */
  private perPixel = 0
  grab(y: number) { this.touched = true; this.now.held = true; this.grip = this.height + y * this.perPixel; this.want = this.height }
  drag(y: number) { if (this.now.held) this.want = Math.max(DESK.low, Math.min(DESK.high, this.grip - y * this.perPixel)) }
  release() { this.now.held = false; this.idle = 0 }
  /** From the keyboard, or the button that does it for you. */
  push(to: 'in' | 'out') { this.touched = true; this.idle = 0; this.want = to === 'in' ? DESK.low : DESK.high; this.auto = 0.13 }
  private auto = 0
  get inside() { return this.want < (DESK.low + DESK.high) / 2 }
  point(x: number, y: number) { this.look.set(x, y) }
  /** One moment of a stroke, held for a poster: this lamp stays lit until somebody takes the magnet. */
  hold: 'left' | 'right' | null = null
  /** Puts the magnet anywhere, for films and shared pictures. */
  place(height: number) { this.touched = true; this.want = this.height = height }

  step(dt: number) {
    this.time += dt; this.idle += dt
    if (dt <= 0) return
    if (this.hold && !this.touched) { this.want = this.height = 0.034; this.now.left = this.hold === 'left' ? 1 : 0; this.now.right = this.hold === 'right' ? 1 : 0; this.needle = this.hold === 'left' ? 26 : -26; return }
    if (!this.touched || (!this.now.held && this.idle > 9)) {
      // Nobody has touched it yet: quick strokes with a rest between, so both lamps take turns.
      const t = this.time % 2.6, down = ease(t / 0.24), up = ease((t - 1.3) / 0.24); this.want = DESK.high - (DESK.high - DESK.low) * (down - up); this.auto = 0
    }
    const before = this.height, rate = this.auto > 0 ? 17 : 46
    this.height += (this.want - this.height) * (1 - Math.exp(-rate * dt)); if (Math.abs(this.want - this.height) < 2e-5) this.height = this.want
    const volts = (linkedFlux(this.height) - linkedFlux(before)) / dt, now = this.now
    // Two frames of smoothing: the screen cannot show less.
    now.volts += (volts - now.volts) * (1 - Math.exp(-dt / 0.022)); if (Math.abs(now.volts) < 0.004) now.volts = 0
    const amps = lampCurrent(now.volts), fade = Math.exp(-dt / 0.05)
    now.left = Math.max(Math.max(0, amps) / FULL, now.left * fade); now.right = Math.max(Math.max(0, -amps) / FULL, now.right * fade)
    if (this.touched) { this.rhythm.push(this.time, this.height); now.hertz = this.rhythm.hertz(this.time) }
    const lit = Math.abs(amps) > 0.0008; if (lit && !this.wasLit && this.touched) now.lit++; this.wasLit = lit
    // The needle has weight: it follows the voltage like a damped spring.
    for (let i = 0, h = dt / 4; i < 4; i++) { const pull = (Math.max(-10.6, Math.min(10.6, now.volts)) * 5 - this.needle) * 900 - this.swing * 38; this.swing += pull * h; this.needle += this.swing * h }
  }
  frame(gl: T.WebGLRenderer, size: Size, dt: number) {
    this.step(dt)
    const wide = size.width / size.height, u = this.material.uniforms, frame: Frame = size.tall ? 'tall' : 'wide', [x0, x1, y0, y1] = facts[frame]; this.show(frame)
    let halfY = (y1 - y0) / 2 - 0.25, halfX = halfY * wide; const most = (x1 - x0) / 2 - 0.3; if (halfX > most) { halfX = most; halfY = halfX / wide }
    let cx: number, cy: number
    if (size.tall) { cx = 0; cy = (y0 + y1) / 2 - Math.max(0, (y1 - y0) / 2 - halfY) * 0.5 }
    else { const at = size.height <= 510 ? 0.7 : 0.655; cx = Math.max(x0 + halfX + 0.3, Math.min(x1 - halfX - 0.3, -(at - 0.5) * 2 * halfX)); cy = y0 + 0.25 + halfY }
    this.perPixel = halfY * 2 / size.height / 100
    this.eye.lerp(this.look, 1 - Math.exp(-3 * dt)); u.uEye.value.set(-this.eye.x * 0.5, -this.eye.y * 0.25)
    u.uCentre.value.set(cx, cy); u.uHalf.value.set(halfX, halfY); u.uDay.value = 0.86
    const down = (DESK.high - this.height) / (DESK.high - DESK.low), lift = (facts.bar_low[1] - facts.bar_high[1]) * down; u.uLift.value = lift; u.uOn.value = Math.min(1.5, this.now.left); u.uOff.value = Math.min(1.5, this.now.right)
    const at = Math.max(0, Math.min(19.999, (this.needle + 50) / 5)), i = Math.floor(at), a = facts.needle[i], b = facts.needle[i + 1]; u.uTip.value.set(a[0] + (b[0] - a[0]) * (at - i), a[1] + (b[1] - a[1]) * (at - i))
    const knob = facts.knob; this.now.knob = [((knob[0] - cx) / halfX + 1) / 2 * size.width, (1 - (knob[1] + lift - cy) / halfY) / 2 * size.height]
    gl.render(this.scene, this.camera)
  }
}
export const COIL_TRAVEL = TRAVEL
