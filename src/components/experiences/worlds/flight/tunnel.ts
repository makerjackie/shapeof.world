/**
 * The wind tunnel: the whole screen is air in coloured layers, blue above the wing and warm below. Layers and time marks are
 * painted from the labels that each bit of air carries (see air.ts), so they bend, split and whirl exactly as the air does.
 */
import * as T from 'three'
import { Air } from './air'
import { BANDS } from './plane'
import { distances, KNOTS, lineOf, MAP, type Own, type ShapeId } from './shapes'
import { Fill, over } from './stage'

/** Two puffs are let go together, this far above and below the parting line, every so many wing lengths. */
const PUFF = { off: 0.085, size: 0.05, every: 4.2 } as const
export type Spot = { x: number; y: number; seen: boolean }
export type Frame = { /** Wing lengths across the screen. */ wide: number; /** Where the wing is on the screen, 0 to 1 from the lower left. */ at: [number, number] }

const colours = /* glsl */`
vec3 tone(int k) { vec3 c[9] = vec3[9](${BANDS.map(c => { const k = new T.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})` }).join(', ')}); return c[clamp(k, 0, 8)]; }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }`

/** What every picture of the air reads. `born`: height above the parting line and the moment of release, both in wing lengths. */
const shared = /* glsl */`uniform sampler2D uLabel, uFlow; uniform vec4 uView; uniform vec3 uSheet; uniform vec2 uAt, uTurn; uniform float uClock, uPart;
vec2 born(vec2 p) { vec2 uv = (p * uSheet.z + uAt) / uSheet.xy, l = texture(uLabel, uv).xy; return vec2(l.x + p.y - uPart, uClock - l.y - p.x); }
float puffs(vec2 b, float side) { float t = (fract(b.y / ${PUFF.every.toFixed(2)}) - .5) * ${PUFF.every.toFixed(2)}; return length(vec2(t, b.x - side * ${PUFF.off})) - ${PUFF.size}; }`
const views = () => ({ uLabel: { value: null }, uFlow: { value: null }, uView: { value: new T.Vector4() }, uSheet: { value: new T.Vector3() }, uAt: { value: new T.Vector2() }, uTurn: { value: new T.Vector2(1, 0) }, uClock: { value: 0 }, uPart: { value: 0 } })

export class Tunnel {
  air: Air | null = null
  shape: ShapeId = 'wing'
  /** Where the visitor wants the wing, in radians; it follows without jerks. */
  want = (4 * Math.PI) / 180
  /** The parting line: how high the air came in that meets the nose. */
  parting = 0
  readonly over: Spot = { x: 0, y: 0, seen: false }
  readonly under: Spot = { x: 0, y: 0, seen: false }
  /** Length of the lift arrow, in wing lengths. */
  arrow = 0
  /** Top and bottom of the shape where the arrow stands. */
  private base: [number, number] = [0.085, -0.085]
  knots: Own | null = null
  private frame: Frame = { wide: 3, at: [0.55, 0.5] }
  /** Where the shape is really shown, when it moves about on the screen (the hand). */
  shown: { at: [number, number]; wide: number } | null = null
  private map = new Float32Array(MAP.w * MAP.h)
  private paint: Fill
  private find: Fill
  /** Air drawn as threads of light, to lay over another picture. */
  private threads: Fill
  private found = new T.WebGLRenderTarget(3, 1, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false })
  private waiting = false
  private owed = 0
  private looked = 0
  private key = ''

  constructor(private gl: T.WebGLRenderer, public cells: number, private fine: number, readonly scenery = true) {
    this.paint = new Fill(/* glsl */`uniform sampler2D uMap; uniform vec2 uPixel; uniform float uArrow, uCut, uKnotted, uPuffs; uniform vec2 uBase; uniform vec3 uKnots[6]; out vec4 o; ${shared} ${colours}
float away(vec2 q) { vec2 m = (q - vec2(${MAP.left}, ${MAP.bottom.toFixed(2)})) / vec2(${MAP.width}, ${MAP.height}), k = max(max(-m, m - 1.), 0.) * vec2(${MAP.width}, ${MAP.height}); return texture(uMap, clamp(m, .003, .997)).r + length(k); }
vec2 inWing(vec2 p) { return vec2(.35 + p.x * uTurn.x - p.y * uTurn.y, p.x * uTurn.y + p.y * uTurn.x); }
vec3 layer(float v, float soft) { float q = v * 2.5, a = clamp(soft * 2.5, .03, .5); v = (floor(q) + smoothstep(.5 - a, .5 + a, fract(q))) / 2.5; return mix(tone(int(v)), tone(int(v) + 1), fract(v)); }
void main() {
  vec2 p = mix(uView.xy, uView.zw, vUv), px = (uView.zw - uView.xy) * uPixel, b = born(p); float w = px.y;
  // Layers, thinner near the wing. Each side of the parting line has its own colours.
  vec2 g = vec2(dFdx(b.x), dFdy(b.x)); float edge = max(length(g), 1e-6), steep = clamp(edge / max(px.y, 1e-6), 0., 40.);
  vec3 c = mix(layer(8. - 3.9 * exp(min(b.x, 0.) / .62), edge * 6.3), layer(3.45 * exp(-max(b.x, 0.) / .62), edge * 5.6), smoothstep(-edge, edge, b.x));
  // Streaks like brush marks in thick paint, carried along by the air.
  float grain = noise(vec2(b.y * 2.6, b.x * 46.)) * .6 + noise(vec2(b.y * 7., b.x * 120.)) * .4; c *= 1. + (grain - .5) * .2 * smoothstep(5., .6, steep);
  // Light from above on the folds.
  vec2 n = g / max(length(g), 1e-6); c *= 1. + .10 * smoothstep(1.2, 5., steep) * n.y;
  // A pale mark every half length: air let go at the same moment.
  float beat = abs(fract(b.y * 2. + .5) - .5) * .5, late = length(vec2(dFdx(b.y), dFdy(b.y))); c = mix(c, vec3(1., .985, .95), (1. - smoothstep(.0035, .011 + min(late, .02), beat)) * .46 * smoothstep(.09, .02, late));
  vec2 q = inWing(p); float d = away(q);
  // The two puffs of one moment.
  if (uPuffs > 0.) for (float s = -1.; s < 2.; s += 2.) { float r = puffs(b, s), f = clamp(length(vec2(dFdx(r), dFdy(r))), 1e-4, .02); vec3 body = mix(vec3(1.), s > 0. ? vec3(.86, .94, 1.) : vec3(1., .93, .85), smoothstep(-.05, 0., r)); c = mix(c, c * .62, (1. - smoothstep(0., .03, r)) * .8 * uPuffs); c = mix(c, body * 1.12, (1. - smoothstep(-f, f, r)) * uPuffs); }
  if (uCut > 0.) {
    float shade = away(inWing(p + vec2(-.02, .045))); c *= 1. - .34 * (1. - smoothstep(-.03, .07, shade));
    // The wing, sawn through: skin, two spars and a rib with holes.
    float cover = clamp(.5 - d / w, 0., 1.);
    if (cover > 0.) {
      vec2 e = vec2(.006, 0.), s = vec2(away(q + e) - away(q - e), away(q + e.yx) - away(q - e.yx)); s /= max(length(s), 1e-4); vec2 l = vec2(s.x * uTurn.x + s.y * uTurn.y, -s.x * uTurn.y + s.y * uTurn.x);
      float lamp = dot(l, normalize(vec2(-.35, 1.))), deep = -d; vec3 m = vec3(.30, .335, .38) * (1. + .10 * noise(q * vec2(9., 260.)) - .05);
      m *= 1. - .3 * smoothstep(.05, .0, deep - .012);
      // Holes sit where the wing is deep enough.
      for (float a = 0.; a < 6.; a++) { float x = .14 + a * .115 + step(1.5, a) * .035 + step(4.5, a) * .02, m0 = 0., t0 = 0.; for (float v = -12.; v < 13.; v++) { float z = away(vec2(x, v * .012)); if (z < t0) { t0 = z; m0 = v * .012; } } float r = -t0 - .024; if (r > .008) { float hole = length(q - vec2(x, m0)) - min(r, .042); float in_ = clamp(.5 - hole / w, 0., 1.); vec3 dark = vec3(.055, .075, .115) + vec3(.10, .10, .11) * smoothstep(.02, -.03, (q.y - m0) * uTurn.x); m = mix(m, dark, in_); m += vec3(.5, .46, .40) * (1. - smoothstep(0., 1.6 * w, abs(hole) - w * .5)) * (q.y < m0 ? .55 : .12); } }
      for (float a = 0.; a < 2.; a++) { float x = a < 1. ? .315 : .665, bar = abs(q.x - x) - .0065; if (deep > .012) m = mix(m, vec3(.66, .69, .73), clamp(.5 - bar / w, 0., 1.)); }
      vec3 skin = mix(vec3(.50, .53, .58), vec3(1.05, 1.02, .96), smoothstep(-.6, .8, lamp)); m = mix(m, skin, 1. - smoothstep(.0095, .0095 + w * 1.5, deep));
      c = mix(c, m, cover);
    }
    if (uKnotted > 0.) for (int a = 0; a < 6; a++) for (int s = 0; s < 2; s++) { vec2 at = vec2(uKnots[a].x, s == 0 ? uKnots[a].y : uKnots[a].z); float r = length(q - at) - .017; c = mix(c, vec3(.10, .15, .23), (1. - smoothstep(0., .012, r - .004)) * .7); c = mix(c, vec3(1., .70, .38), clamp(.5 - r / w, 0., 1.)); }
    float len = abs(uArrow);
    if (len > .02) { float s = sign(uArrow), k = min(1., len / .17); vec2 r = vec2(p.x, p.y * s) - vec2(.0, (s > 0. ? uBase.x : -uBase.y) + .035); float stem = max(abs(r.x) - .021 * k, max(-r.y, r.y - len + .06 * k)) , head = max(abs(r.x) * .86 + (r.y - len) * .52, -(r.y - len + .1 * k)); float a = min(stem, head) - .006; c = mix(c, c * .55, (1. - smoothstep(-.01, .05, min(stem, head) - .006)) * .55); c = mix(c, vec3(1.1, 1.06, .98), clamp(.5 - a / w, 0., 1.)); }
  }
  // Morning light falls in from the upper right.
  c *= mix(.80, 1.10, smoothstep(-.1, 1.15, vUv.x * .45 + vUv.y * .65)); o = vec4(c * .93, 1.);
}`, { ...views(), uMap: { value: null }, uPixel: { value: new T.Vector2() }, uArrow: { value: 0 }, uBase: { value: new T.Vector2() }, uCut: { value: scenery ? 1 : 0 }, uKnotted: { value: 0 }, uPuffs: { value: 1 }, uKnots: { value: Array.from({ length: 6 }, () => new T.Vector3()) } })
    this.threads = new Fill(/* glsl */`uniform float uShow; out vec4 o; ${shared}
void main() { vec2 p = mix(uView.xy, uView.zw, vUv), b = born(p); float px = (uView.w - uView.y) / float(textureSize(uLabel, 0).y);
  float grad = max(length(vec2(dFdx(b.x), dFdy(b.x))) / max(length(dFdx(p)), 1e-6), .3), n = floor(b.x / .17 + .5), off = abs(b.x - n * .17) / grad, seed = fract(sin(n * 91.7) * 437.5);
  // Each thread is a row of long brush strokes that travel with the air.
  float run = fract((b.y + seed * 3.) / 2.6), stroke = smoothstep(0., .22, run) * smoothstep(1., .55, run), wide = .013 + .012 * stroke, line = smoothstep(wide, wide * .35, off), halo = exp(-off * off * 420.) * .22;
  float near = smoothstep(2.1, .35, length(p * vec2(.72, 1.25))), calm = smoothstep(14., 3.5, grad);
  float a = (line * (.25 + .75 * stroke) + halo * stroke) * near * calm * uShow; vec3 c = b.x > 0. ? vec3(1.12, 1.1, 1.06) : vec3(1.35, .95, .62); o = vec4(c * a, a * .85); }`, { ...views(), uShow: { value: 1 } }, over)
    // Looks where the newest pair of puffs is, and at the parting line on the wing's belly.
    this.find = new Fill(/* glsl */`uniform vec4 uProbe; uniform float uRound; out vec4 o; ${shared}
void main() { int which = int(gl_FragCoord.x);
  if (which == 2) { o = vec4(born(uProbe.xy).x + uPart, born(uProbe.zw).x + uPart, 0., 1.); return; }
  float side = which == 0 ? 1. : -1.; vec3 sum = vec3(0.);
  for (int j = 0; j < 40; j++) for (int i = 0; i < 96; i++) { vec2 p = vec2(mix(uView.x, min(uView.z, 2.2), (float(i) + .5) / 96.), mix(max(uView.y, -.6), min(uView.w, .6), (float(j) + .5) / 40.)), b = born(p); if (floor(b.y / ${PUFF.every.toFixed(2)}) != uRound) continue; float w = smoothstep(.02, -.01, puffs(b, side)); sum += vec3(p, 1.) * w; }
  o = vec4(sum.xy / max(sum.z, 1e-4), sum.z, 1.); }`, { ...views(), uProbe: { value: new T.Vector4() }, uRound: { value: 0 } })
  }
  warm() { return Promise.all((this.scenery ? [this.paint, this.find] : [this.threads]).map(f => f.warm(this.gl))) }
  get pivot() { return this.frame.at }
  /** Lays out the sheet of air for this screen. Keeps the running air when nothing changed. */
  fit(width: number, height: number, frame: Frame) {
    const key = [this.cells, Math.round((width / height) * 40), frame.wide.toFixed(2), ...frame.at.map(v => v.toFixed(3))].join(); this.frame = frame; if (key === this.key && this.air) return
    this.key = key; const high = (frame.wide * height) / width, w = frame.wide * 1.12, h = Math.max(1.7, high * 1.04), c = this.cells, angle = this.air?.angle ?? this.want, was = this.air; was?.dispose()
    // Enough room to the left for the air to feel the wing coming, and to the right for the whirls to leave.
    this.air = new Air(this.gl, { width: Math.round(w * c), height: Math.round(h * c), chord: c, at: [(frame.at[0] * frame.wide + 0.02 * frame.wide) / w, 0.5 + ((frame.at[1] - 0.5) * high) / h], fine: this.fine, viscosity: 6e-4 * (c / 200) })
    this.air.tune({ stir: 0.0014 * (200 / c), skin: 0.03, eddy: 0.3 }); this.air.angle = angle; this.reshape(); this.air.reset(); this.parting = this.looked = 0; this.over.seen = this.under.seen = false
    this.air.run(Math.round((1.6 * c) / this.air.speed / 2) * 2)
  }
  reshape(own?: Own) { if (own) this.knots = own; distances(lineOf(this.shape, this.knots ?? undefined), MAP.w, MAP.h, this.map); this.air?.setShape(this.map)
    const i = Math.round(((0.35 - MAP.left) / MAP.width) * MAP.w), y = (j: number) => MAP.bottom + ((j + 0.5) / MAP.h) * MAP.height; let low: number = MAP.h, high = 0; for (let j = 0; j < MAP.h; j++) if (this.map[j * MAP.w + i] < 0) { low = Math.min(low, j); high = Math.max(high, j) } if (high >= low) this.base = [y(high), y(low)]
  }
  setShape(shape: ShapeId, own?: Own) { this.shape = shape; if (own) this.knots = own; this.reshape() }
  /** Screen point (0 to 1 from the lower left) to the wing's own frame. */
  toWing(u: number, v: number, aspect: number): [number, number] { const { wide, at } = this.frame, x = (u - at[0]) * wide, y = ((v - at[1]) * wide) / aspect, a = this.air?.angle ?? 0, c = Math.cos(a), s = Math.sin(a); return [0.35 + x * c - y * s, x * s + y * c] }
  /** `rate` wing lengths per second. Returns how many steps were taken. */
  tick(delta: number, rate: number, most: number) {
    const a = this.air; if (!a) return 0
    this.owed = Math.min(most, this.owed + (delta * rate * a.chord) / a.speed); const steps = Math.floor(this.owed / 2) * 2; this.owed -= steps; if (!steps) return 0
    const passed = (steps * a.speed) / a.chord, reach = passed * 0.55; a.angle += Math.max(-reach, Math.min(reach, (this.want - a.angle) * Math.min(1, passed * 7)))
    a.run(steps); a.weigh(); if (this.scenery) this.look(); return steps
  }
  private set(f: Fill, aspect: number) {
    const a = this.air!, { wide, at } = this.shown ?? this.frame, high = wide / aspect, u = f.u
    u.uLabel.value = a.labels; u.uFlow.value = a.flow; u.uView.value.set(-at[0] * wide, -at[1] * high, (1 - at[0]) * wide, (1 - at[1]) * high); u.uSheet.value.set(a.width, a.height, a.chord); u.uAt.value.copy(a.at); u.uTurn.value.set(Math.cos(a.angle), Math.sin(a.angle)); u.uClock.value = a.clock; u.uPart.value = this.parting
  }
  private aspect = 1.6
  private look() {
    if (this.waiting || !this.air) return
    const f = this.find, a = this.air, c = Math.cos(a.angle), s = Math.sin(a.angle), spot = (x: number, y: number): [number, number] => { const r = x - 0.35; return [r * c + y * s, -r * s + y * c] }
    // The pair that is nearest to the wing right now.
    const round = Math.floor((a.clock + 0.1) / PUFF.every); this.set(f, this.aspect); f.u.uRound.value = round
    const low = (x: number) => { const i = Math.round(((x - MAP.left) / MAP.width) * MAP.w); let j = 0; while (j < MAP.h - 1 && this.map[j * MAP.w + i] > 0.012) j++; return MAP.bottom + (j / MAP.h) * MAP.height }
    f.u.uProbe.value.set(...spot(0.3, low(0.3)), ...spot(0.6, low(0.6))); const old = this.gl.getRenderTarget(); f.draw(this.gl, this.found); this.gl.setRenderTarget(old); this.waiting = true; const gone = Math.max(0, a.clock - this.looked); this.looked = a.clock
    const out = new Float32Array(12); this.gl.readRenderTargetPixelsAsync(this.found, 0, 0, 3, 1, out).then(() => {
      const put = (p: Spot, k: number) => { p.seen = out[k + 2] > 2; if (p.seen) { p.x = out[k]; p.y = out[k + 1] } }; put(this.over, 0); put(this.under, 4)
      const part = (out[8] + out[9]) / 2; if (Number.isFinite(part) && Math.abs(part) < 0.6) this.parting += (part - this.parting) * (1 - Math.exp(-gone * 1.6))
    }, () => {}).finally(() => { this.waiting = false })
  }
  /** Where a spot of the tunnel is on the screen, 0 to 1 from the upper left. */
  place(p: Spot): [number, number] { const { wide, at } = this.frame; return [at[0] + p.x / wide, 1 - at[1] - (p.y * this.aspect) / wide] }
  draw(target: T.WebGLRenderTarget, aspect: number) {
    this.aspect = aspect; if (!this.air) return
    const u = this.paint.u; this.set(this.paint, aspect); u.uMap.value = this.air.map; u.uPixel.value.set(1 / target.width, 1 / target.height); u.uArrow.value = this.arrow; u.uBase.value.set(...this.base); u.uKnotted.value = this.shape === 'own' ? 1 : 0
    if (this.knots) KNOTS.forEach((x, k) => u.uKnots.value[k].set(x, this.knots!.top[k], this.knots!.bottom[k])); this.paint.draw(this.gl, target)
  }
  drawThreads(target: T.WebGLRenderTarget, aspect: number, show: number) { this.aspect = aspect; if (!this.air) return; this.set(this.threads, aspect); this.threads.u.uShow.value = show; this.threads.draw(this.gl, target) }
  dispose() { this.air?.dispose(); this.threads.dispose(); this.paint.dispose(); this.find.dispose(); this.found.dispose() }
}
