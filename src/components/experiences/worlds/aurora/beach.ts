/** The made-up part of the shore, a few steps around the eye: snow, stones, birches and someone looking up. Metres, x east, y up, z south. */
import * as T from 'three'
import { lightGlsl, noiseGlsl, type Land } from './land'

/** The shoreline is this far west of where the shapes below put it. */
const AWAY = -7
/** Tiny repeatable random numbers. */
function dice(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** Height of the made-up beach. The water lies to the west. */
function beach(x: number, z: number, n: (x: number, z: number) => number) {
  const line = -8.5 + 2.6 * Math.sin(z * 0.11 + 0.7) + 1.3 * Math.sin(z * 0.27) + (z < -18 ? (z + 18) * 0.55 : 0) - Math.max(0, z - 14) * 0.5
  const inland = x - line
  const rise = inland < 0 ? inland * 0.16 : 0.95 * (1 - Math.exp(-inland / 3.4)) + inland * 0.006
  return rise + (inland > -1 ? 1 : 0.3) * (0.34 * n(x / 4.6, z / 4.6) + 0.12 * n(x / 1.3 + 9, z / 1.3)) * Math.min(1, Math.max(0, (inland + 2) / 5))
}

type Make = (vertex: string, fragment: string, extra?: T.ShaderMaterialParameters) => T.ShaderMaterial
type Add = (geometry: T.BufferGeometry, material: T.Material, order: number) => void
type Ground = (x: number, z: number) => number

export class Beach {
  private scene = new T.Scene()
  private camera = new T.Camera()
  private things: Array<{ dispose(): void }> = []

  constructor(land: Land, light: boolean) {
    const head = `precision highp float; precision highp sampler2D;\n${noiseGlsl}\n${lightGlsl}\n`, eye = 'uniform mat4 uClip; uniform float uEyeUp; vec4 place(vec3 p) { return uClip * vec4(p + vec3(' + AWAY.toFixed(1) + ', -uEyeUp, 0.), 1.); }\n'
    const make: Make = (vertexShader, fragmentShader, extra = {}) => { const m = new T.ShaderMaterial({ uniforms: land.uniforms, vertexShader: `precision highp float; ${eye}${vertexShader}`, fragmentShader: head + fragmentShader, ...extra }); this.things.push(m); return m }
    const add: Add = (geometry, material, order) => { const m = new T.Mesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; this.things.push(geometry); this.scene.add(m) }
    this.shore(make, add, light)
  }

  draw(gl: T.WebGLRenderer) { gl.clearDepth(); gl.render(this.scene, this.camera) }

  private shore(make: Make, add: Add, light: boolean) {
    const roll = dice(7), grid = new Float32Array(64 * 64).map(() => roll() * 2 - 1)
    const bump = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), at = (a: number, b: number) => grid[(((b % 64) + 64) % 64) * 64 + (((a % 64) + 64) % 64)]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w }
    const height = (x: number, z: number) => beach(x, z, bump)
    const solid = /* glsl */`varying vec3 vAt, vNormal_, vTint; attribute vec3 tint; void main() { vAt = position; vNormal_ = normal; vTint = tint; gl_Position = place(position); }`
    const paint = (g: T.BufferGeometry, r: number, gr: number, b: number) => g.setAttribute('tint', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [r, gr, b][i % 3]), 3))

    // The beach itself, finer near the eye.
    const n = light ? 120 : 190, spread = (t: number) => Math.sign(t) * (Math.abs(t) * 14 + Math.abs(t) ** 3 * 76), points: number[] = [], faces: number[] = []
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = spread((i / n) * 2 - 1), z = spread((j / n) * 2 - 1); points.push(x, height(x, z), z) }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; faces.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1) }
    const sand = new T.BufferGeometry(); sand.setAttribute('position', new T.Float32BufferAttribute(points, 3)); sand.setIndex(faces); sand.computeVertexNormals(); paint(sand, 0, 0, 0)
    add(sand, make(solid, /* glsl */`
varying vec3 vAt, vNormal_, vTint; uniform float uTime;
void main() {
  // Under water only the water shows; its edge moves a little.
  float lap = vAt.y - .012 - .014 * sin(uTime * .7 + vAt.z * .35) + (noise(vAt * 3.) - .5) * .03; if (lap < 0.) discard;
  float d = length(vAt.xz), near = smoothstep(26., 5., d), c = noise(vAt * 5.), e = noise(vAt * 1.6 + 3.), wind = noise(vec3(vAt.x * .9 + vAt.z * .35, 0., vAt.z * 3.1 - vAt.x * .8));
  vec3 n = normalize(normalize(vNormal_) + vec3(c - noise(vAt * 5. + vec3(1., 0., 0.)), 0., c - noise(vAt * 5. + vec3(0., 0., 1.))) * .22 * near + vec3(wind - .5, 0., (e - .5)) * .42);
  float snow = smoothstep(.16, .30, vAt.y + (e - .5) * .16 + (c - .5) * .06);
  // Wet sand below the snow holds a dull picture of the sky.
  vec3 view = normalize(vAt - vec3(0., 3., 0.)), up = normalize(vec3((c - .5) * .16, 1., (e - .5) * .16)), r = reflect(view, up); r.y = abs(r.y);
  float gloss = .05 + .75 * pow(1. - clamp(-view.y, 0., 1.), 4.);
  vec3 wet = vec3(.05, .052, .058) * (.5 + c) * fallOn(up) + (skyFrom(r, 1.5) + paleAir(r.y)) * gloss * smoothstep(.2, .02, vAt.y);
  // Footprints from where you stand to the water.
  float walk = vAt.z - 2.2 - .35 * sin(vAt.x * .6), step_ = fract(vAt.x / 1.3), foot = smoothstep(.17, .09, length(vec2((step_ - .5) * 1.3 * .55, abs(walk) - .16 + .32 * step(.5, fract(vAt.x / 2.6)) * sign(walk) * .5)));
  vec3 lit = fallOn(n) * vec3(.62, .66, .72) * (.72 + .5 * (n.x * -.5 + n.z * .4)) * (1. - .55 * foot * step(vAt.x, 5.));
  float spark = pow(noise(vAt * 60.), 22.) * smoothstep(12., 3., d) * 5.;
  gl_FragColor = vec4(mix(wet, lit * mix(.62, 1., smoothstep(3., 16., d)) + spark * fallOn(vec3(0., 1., 0.)), snow), 1.);
}`, { side: T.DoubleSide }), 3)

    // Stones with snow on top.
    const stones: number[] = [], bends: number[] = [], one = new T.IcosahedronGeometry(1, light ? 2 : 3), p = one.attributes.position
    const total = light ? 46 : 80
    for (let k = 0; k < total; k++) {
      const z = (roll() - 0.5) * 60, size = k < 6 ? 0.4 + roll() * 0.45 : 0.1 + roll() ** 2 * 0.42, x = -9.5 + 2.6 * Math.sin(z * 0.11 + 0.7) + (roll() - 0.35) * 5 + (z < -18 ? (z + 18) * 0.55 : 0) - Math.max(0, z - 14) * 0.5
      const seed = roll() * 50, y = height(x, z), flat = 0.5 + roll() * 0.25, wide = 0.8 + roll() * 0.7
      const g: T.Vector3[] = []
      for (let i = 0; i < p.count; i++) { const v = new T.Vector3().fromBufferAttribute(p, i), r = size * (1 + 0.4 * bump(v.x * 1.4 + seed, v.z * 1.4 + v.y * 1.7 + seed)); g.push(new T.Vector3(x + v.x * r * wide, y + v.y * r * flat - size * 0.05, z + v.z * r)) }
      for (let i = 0; i < p.count; i += 3) { const nn = new T.Vector3().crossVectors(g[i + 1].clone().sub(g[i]), g[i + 2].clone().sub(g[i])).normalize(); for (let j = 0; j < 3; j++) { stones.push(...g[i + j]); bends.push(...nn) } }
    }
    one.dispose()
    const rocks = new T.BufferGeometry(); rocks.setAttribute('position', new T.Float32BufferAttribute(stones, 3)); rocks.setAttribute('normal', new T.Float32BufferAttribute(bends, 3)); paint(rocks, 0.03, 0.032, 0.036)
    const plain = make(solid, /* glsl */`
varying vec3 vAt, vNormal_, vTint;
void main() {
  vec3 n = normalize(vNormal_ + (noise(vAt * 9.) - .5) * .5); if (!gl_FrontFacing) n = -n;
  float snow = smoothstep(.5, .8, n.y + (noise(vAt * 6.) - .5) * .4) * smoothstep(.12, .4, vAt.y);
  vec3 skin = mix(vTint * (.6 + .8 * noise(vAt * 12.)), vec3(.62, .66, .72), snow);
  gl_FragColor = vec4((skin * (fallOn(n) * 1.3 + uTint * .8)), 1.);
}`, { side: T.DoubleSide })
    add(rocks, plain, 3)
    this.birches(make, add, height, light)
    this.person(make, add, height)
  }

  /** Bare mountain birches: each branch splits into thinner ones. */
  private birches(make: Make, add: Add, height: Ground, light: boolean) {
    const from: number[] = [], to: number[] = [], wide: number[] = [], corner: number[] = [], index: number[] = []
    const stick = (a: T.Vector3, b: T.Vector3, r0: number, r1: number) => { const k = from.length / 3; for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { from.push(a.x, a.y, a.z); to.push(b.x, b.y, b.z); wide.push(end ? r1 : r0); corner.push(end, side) } index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    const grow = (at: T.Vector3, way: T.Vector3, long: number, thick: number, level: number, roll: () => number) => {
      const parts = level === 0 ? 7 : level === 1 ? 5 : 3, spot = at.clone(), dir = way.clone()
      for (let i = 0; i < parts; i++) {
        const t = (i + 1) / parts, next = spot.clone().addScaledVector(dir, long / parts), r0 = thick * (1 - (i / parts) * 0.62), r1 = thick * (1 - t * 0.62)
        stick(spot, next, r0, r1)
        if (level < 4 && (level > 0 || i > 0)) {
          const many = level === 0 ? 2 : level < 3 ? 1 + (roll() < 0.45 ? 1 : 0) : roll() < 0.75 ? 1 : 0
          for (let k = 0; k < many; k++) {
            const turn = roll() * Math.PI * 2, open = 0.45 + roll() * 0.45, side = new T.Vector3(Math.cos(turn), 0.1, Math.sin(turn)), out = dir.clone().multiplyScalar(Math.cos(open)).addScaledVector(side, Math.sin(open)).normalize()
            grow(next, out, long * (level === 0 ? 0.55 - t * 0.2 : 0.62 - t * 0.12) * (0.75 + roll() * 0.45), r1 * 0.55, level + 1, roll)
          }
        }
        spot.copy(next); dir.add(new T.Vector3((roll() - 0.5) * 0.34, level < 2 ? 0.1 : -0.07, (roll() - 0.5) * 0.34)).normalize()
      }
    }
    const places: Array<[number, number, number, number]> = light ? [[-13.5, 13.5, 6.4, 3], [-9.5, 17, 5, 8], [-15, -17, 5.6, 5]] : [[-14, 14.5, 6.6, 3], [-9.5, 18, 5.2, 8], [-19, 21, 5.6, 21], [-16, -18.5, 6, 5], [-13, -23, 4.7, 12]]
    for (const [x0, z, tall, seed] of places) { const roll = dice(seed * 977); let x = x0; while (height(x, z) < 0.5 && x < 6) x += 0.25; const base = new T.Vector3(x, Math.max(0.3, height(x, z)) - 0.15, z); grow(base, new T.Vector3((roll() - 0.5) * 0.3, 1, (roll() - 0.5) * 0.3).normalize(), tall, 0.085, 0, roll); if (roll() < 0.8) grow(base, new T.Vector3((roll() - 0.5) * 0.7, 1, (roll() - 0.5) * 0.7).normalize(), tall * 0.8, 0.06, 0, roll) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(from, 3)); g.setAttribute('to', new T.Float32BufferAttribute(to, 3)); g.setAttribute('wide', new T.Float32BufferAttribute(wide, 1)); g.setAttribute('corner', new T.Float32BufferAttribute(corner, 2)); g.setIndex(index)
    add(g, make(/* glsl */`
attribute vec3 to; attribute float wide; attribute vec2 corner; varying vec3 vAt, vSide; varying float vEdge, vThin; uniform float uTime;
void main() {
  vec3 eye_ = vec3(${(-AWAY).toFixed(1)}, uEyeUp, 0.), at = mix(position, to, corner.x), eye = eye_ - at, across = normalize(cross(to - position, eye));
  float bend = smoothstep(.03, .002, wide) * .03; at += vec3(sin(uTime * 1.1 + position.x * 3. + position.y), 0., cos(uTime * .9 + position.z * 2.)) * bend;
  // Never thinner than about a pixel; the shortfall becomes transparency.
  float pixel = length(eye) * .0009, w = max(wide, pixel); vThin = wide / w; vEdge = corner.y; vSide = across;
  vAt = at + across * corner.y * w; gl_Position = place(vAt);
}`, /* glsl */`
varying vec3 vAt, vSide; varying float vEdge, vThin;
void main() {
  vec3 n = normalize(vSide * vEdge + vec3(0., .75, 0.)); vec3 c = mix(vec3(.05, .05, .052), vec3(.3, .32, .35), smoothstep(.6, .95, n.y) * .5) * (fallOn(n) + uTint * .7);
  gl_FragColor = vec4((c), min(1., vThin * 1.15));
}`, { side: T.DoubleSide, transparent: true, depthWrite: false }), 5)
  }

  /** Someone standing on the beach, head back. */
  private person(make: Make, add: Add, height: Ground) {
    const x = -8.9, z = 4.6, g = new T.PlaneGeometry(1.5, 2)
    const m = make(/* glsl */`
varying vec2 vAt; varying vec3 vRight;
void main() { vec3 eye_ = vec3(${(-AWAY).toFixed(1)}, uEyeUp, 0.), base = vec3(${x.toFixed(2)}, ${(height(x, z) - 0.06).toFixed(3)}, ${z.toFixed(2)}), eye = normalize(vec3(eye_.x, 0., eye_.z) - vec3(base.x, 0., base.z) + 1e-4); vRight = normalize(cross(vec3(0., 1., 0.), eye)); vAt = position.xy + vec2(0., 1.); gl_Position = place(base + vRight * position.x + vec3(0., position.y + 1., 0.)); }`, /* glsl */`
varying vec2 vAt; varying vec3 vRight;
float limb(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(r0, r1, h); }
float join(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float shape(vec2 p) {
  float legs = min(limb(p, vec2(-.085, .85), vec2(-.12, .1), .098, .062), limb(p, vec2(.09, .85), vec2(.125, .1), .098, .062));
  float boots = min(limb(p, vec2(-.12, .06), vec2(-.165, .05), .062, .05), limb(p, vec2(.125, .06), vec2(.17, .05), .062, .05));
  float coat = join(limb(p, vec2(0., 1.32), vec2(0., .86), .175, .215), limb(p, vec2(-.1, 1.4), vec2(.1, 1.4), .085, .085), .08);
  float arms = min(limb(p, vec2(-.2, 1.38), vec2(-.275, 1.1), .078, .066), limb(p, vec2(.2, 1.38), vec2(.275, 1.1), .078, .066));
  arms = min(arms, min(limb(p, vec2(-.275, 1.1), vec2(-.19, .93), .066, .055), limb(p, vec2(.275, 1.1), vec2(.19, .93), .066, .055)));
  float head = join(limb(p, vec2(0., 1.6), vec2(.0, 1.655), .108, .1), limb(p, vec2(0., 1.5), vec2(0., 1.47), .1, .13), .05);
  return min(join(join(coat, arms, .04), head, .045), min(join(legs, coat, .02), boots));
}
void main() {
  float d = shape(vAt), soft = fwidth(d); if (d > soft) discard;
  vec2 g = vec2(shape(vAt + vec2(.01, 0.)) - shape(vAt - vec2(.01, 0.)), shape(vAt + vec2(0., .01)) - shape(vAt - vec2(0., .01))) / .02;
  float rim = smoothstep(-.09, 0., d); vec3 n = normalize(vRight * g.x * rim + vec3(0., g.y * rim + .15, 0.) + normalize(cross(vRight, vec3(0., 1., 0.))) * .5);
  vec3 skin = vAt.y < .84 ? vec3(.02, .022, .028) : vec3(.34, .07, .045);
  gl_FragColor = vec4((skin * (fallOn(n) * 1.2 * (.35 + rim) + uTint)), 1. - smoothstep(-soft, soft, d));
}`, { transparent: true, side: T.DoubleSide })
    add(g, m, 6)
  }

  dispose() { this.things.forEach(t => t.dispose()) }
}
