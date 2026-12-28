/** On the grass: the ball, the beads on their pins, small flags to find them by, and light creeping from one to the next. Metres. */
import * as T from 'three'
import { AU_KM, BALL, BODIES, LIGHT_CRAWL, MOON, shrunk, type PlanetId } from './model'
import { Globe } from './globe'
import type { Pictures } from './stage'
import { HAZE } from './city'
import { Stands } from './coin'
import { BEAD, restOf } from './stand'

export const SPOTS = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter'] as const
export type Spot = (typeof SPOTS)[number]
export const awayOf = (id: Spot) => id === 'sun' ? 0 : shrunk(BODIES[id].au * AU_KM)
export const radiusOf = (id: Spot | 'moon') => id === 'sun' ? BALL / 2 : shrunk(BODIES[id].wide)
const FLAG = ['#e8502a', '#e8502a']

function flagPicture(text: string) {
  const c = document.createElement('canvas'), W = c.width = 320, H = c.height = 220, x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#c43d1b'); g.addColorStop(.3, FLAG[0]); g.addColorStop(1, '#d84722'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  x.fillStyle = '#fff6e6'; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 112; do { x.font = `700 ${s}px "PingFang SC","Noto Sans SC","Microsoft YaHei",Arial,sans-serif`; s -= 6 } while (x.measureText(text).width > W - 50); x.fillText(text, W / 2, H / 2 + 4)
  return new T.CanvasTexture(c)
}

export class Pitch {
  readonly group = new T.Group()
  readonly beads = new Map<PlanetId, Globe>()
  readonly moon = new Globe('moon', 0)
  private uniforms = { uTime: { value: 0 }, uEye: { value: new T.Vector3() }, uDusk: { value: 1 }, uBead: { value: new T.Vector3() }, uFocus: { value: 0 } }
  /** Lies out of focus beside a bead: grass and flags. */
  readonly rough = new T.Group()
  /** Always sharp: ball, beads, light. */
  readonly fine = new T.Group()
  private ball: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  private glare: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  private lights: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private stands: Stands
  private things: { dispose(): void }[] = []
  constructor(private pictures: Pictures, names: Record<string, string>, thin: boolean) {
    const keep = <X extends { dispose(): void }>(x: X) => { this.things.push(x); return x }
    // --- the ball: pebbled leather, black seams, lit from inside
    this.ball = new T.Mesh(keep(new T.SphereGeometry(BALL / 2, 96, 64)), keep(new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: 'varying vec3 vP, vN, vV; void main() { vP = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`varying vec3 vP, vN, vV;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 p = vP; float mu = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
  float bend = abs(p.x) - sqrt(max(.40 - .34 * p.z * p.z, 0.)), seam = min(min(abs(p.y), abs(p.z)), abs(bend) * .8), w = fwidth(seam);
  float black = 1. - smoothstep(.014 - w, .014 + w, seam), lip = exp(-pow((seam - .024) / .008, 2.));
  // Pebbles, while they are big enough to see.
  vec3 q = p * 95.; vec3 i = floor(q), f = fract(q) - .5; float grain = smoothstep(.55, .1, length(f + .3 * (hash(i) - .5))), far = clamp(fwidth(q.x) + fwidth(q.y), 0., 1.); grain = mix(grain, .55, far);
  vec3 skin = mix(vec3(.62, .135, .012), vec3(1.55, .52, .075), pow(mu, 1.4)) * (.60 + .62 * grain) * (1. - .30 * lip);
  gl_FragColor = vec4(mix(skin, vec3(.060, .014, .004) * (.3 + mu), black), 1.);
}` })))
    this.ball.position.y = BALL / 2; this.ball.rotation.set(.35, .5, .25)
    this.glare = new T.Mesh(keep(new T.PlaneGeometry(2, 2)), keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uEdge: { value: .1 }, uPower: { value: 1 } }, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uEdge, uPower; varying vec2 vAt; void main() { float r = length(vAt), h = max(r - uEdge, 0.) / (1. - uEdge); if (r > 1.) discard; gl_FragColor = vec4(mix(vec3(1., .62, .26), vec3(1., .36, .09), smoothstep(0., .5, h)) * (exp(-h * 16.) * .30 + exp(-h * 4.) * .085) * (1. - h) * uPower, 1.); }' })))
    this.glare.renderOrder = 6; this.group.add(this.rough, this.fine); this.fine.add(this.ball, this.glare)
    // --- beads, pins, flags
    const steel = keep(new T.ShaderMaterial({ vertexShader: 'varying vec3 vN; void main() { vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vN; void main() { vec3 n = normalize(vN); gl_FragColor = vec4(vec3(.10, .11, .13) + vec3(.55, .55, .6) * pow(clamp(dot(n, normalize(vec3(-.5, .5, .7))), 0., 1.), 8.) + vec3(.9, .45, .14) * pow(clamp(dot(n, normalize(vec3(-.9, 0., -.2))), 0., 1.), 3.) * .5, 1.); }' }))
    for (const id of SPOTS) {
      if (id === 'sun') continue
      const z = awayOf(id), r = radiusOf(id), globe = new Globe(id); globe.group.position.set(0, restOf(id).y, z); globe.group.scale.setScalar(r); globe.near = true; this.beads.set(id, globe); this.fine.add(globe.group)
      const wire = new T.Mesh(keep(new T.CylinderGeometry(.0015, .0015, .42, 8)), steel); wire.position.set(.16, .21, z); this.rough.add(wire)
      const cloth = keep(flagPicture(names[id])); cloth.colorSpace = T.SRGBColorSpace; cloth.anisotropy = 8
      const flag = new T.Mesh(keep(new T.PlaneGeometry(.15, .103, 14, 1).translate(.075, 0, 0)), keep(new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uMap: { value: cloth }, uTime: this.uniforms.uTime, uPhase: { value: z } }, vertexShader: 'uniform float uTime, uPhase; varying vec2 vUv; varying float vBend; void main() { vUv = uv; vec3 p = position; float k = uv.x; p.z += sin(k * 5. - uTime * 3.1 + uPhase) * .012 * k; p.y -= .012 * k * k; vBend = cos(k * 5. - uTime * 3.1 + uPhase) * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; varying float vBend; void main() { vec2 uv = gl_FrontFacing ? vUv : vec2(1. - vUv.x, vUv.y); gl_FragColor = vec4(texture2D(uMap, uv).rgb * (.42 + .10 * vBend), 1.); }' })))
      flag.position.set(.16, .365, z); this.rough.add(flag)
    }
    const stands = keep(new Stands(SPOTS.flatMap(id => id === 'sun' ? [] : [[id, awayOf(id)] as const]))); this.stands = stands; this.fine.add(stands.group)
    this.moon.near = true; this.moon.group.position.set(-shrunk(MOON.mean) * (thin ? .16 : .30), BEAD + shrunk(MOON.mean) * .06, awayOf('earth') - shrunk(MOON.mean) * (thin ? .985 : .95)); this.moon.group.scale.setScalar(radiusOf('moon')); this.fine.add(this.moon.group)
    const pin = new T.Mesh(keep(new T.CylinderGeometry(.00006, .0001, this.moon.group.position.y, 12)), steel); pin.position.copy(this.moon.group.position); pin.position.y /= 2; this.fine.add(pin)
    // --- grass: one patch at the feet and one further out, both walking along with the eye
    const blade = new Float32Array([-1, 0, 0, 1, 0, 0, -.8, .4, 0, .8, .4, 0, -.45, .75, 0, .45, .75, 0, 0, 1, 0]), face = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]
    for (const [size, count, wide, tall, hole] of [[1.3, thin ? 9000 : 15000, .0011, .030, 0], [4.2, thin ? 20000 : 44000, .0022, .034, .45], [14, thin ? 16000 : 34000, .0052, .038, 1.7]] as const) {
      const g = keep(new T.InstancedBufferGeometry()); g.setAttribute('position', new T.BufferAttribute(blade, 3)); g.setIndex(face); g.instanceCount = count
      const seed = new Float32Array(count * 4); for (let i = 0; i < count; i++) seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4)
      g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
      const mesh = new T.Mesh(g, keep(new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...this.uniforms, uSize: { value: new T.Vector4(size, wide, tall, hole) } }, vertexShader: /* glsl */`attribute vec4 seed; uniform vec3 uEye, uBead; uniform vec4 uSize; uniform float uTime; varying float vUp, vShade; varying vec3 vAt, vN;
void main() {
  vec2 p = (seed.xy - .5) * uSize.x; p = mod(p - uEye.xz + uSize.x * .5, uSize.x) - uSize.x * .5; float edge = length(p) / (uSize.x * .5); vec2 at = p + uEye.xz;
  float turn = seed.z * 6.2831853, h = uSize.z * (.55 + .75 * seed.w) * (1. - smoothstep(.8, 1., edge)) * smoothstep(uSize.w * .5, uSize.w, length(p) + 1e-4);
  // Trodden down beside the pin and in front of the lens.
  vec2 a = uEye.xz, b = uBead.xz - a; float k = clamp(dot(at - a, b) / max(dot(b, b), 1e-6), 0., 1.2), off = length(at - a - b * k); float open = smoothstep(.006, .035, off); h *= mix(.32, 1., open);
  h *= smoothstep(.10, .16, length(at));
  float y = position.y, lean = (.25 + .55 * fract(seed.w * 7.3)) * h * y * y; vec2 way = vec2(cos(turn * 2.7), sin(turn * 2.7)); float wind = sin(uTime * 1.7 + at.x * 3. + at.y * 2.) * .10 * h * y * y;
  vec3 w = vec3(at.x + cos(turn) * position.x * uSize.y + way.x * lean + wind, y * h, at.y + sin(turn) * position.x * uSize.y + way.y * lean);
  vUp = y; vShade = seed.w; vAt = w; vN = normalize(vec3(-sin(turn), .35, cos(turn))); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`, fragmentShader: /* glsl */`varying float vUp, vShade; varying vec3 vAt, vN; ${HAZE}
void main() {
  // Seen from above, blades must not be darker than the turf between them.
  float above = smoothstep(.12, .55, cameraPosition.y); vec3 leaf = mix(vec3(.030, .105, .030), vec3(.085, .17, .040), vShade) * mix(.18 + .95 * vUp * vUp, .85 + .30 * vUp, above);
  vec3 l = vec3(0., .12, 0.) - vAt; float d2 = dot(l, l); vec3 v = normalize(cameraPosition - vAt), n = normalize(vN); l = normalize(l);
  float lamps = mix(.26, .50, above) + .20 * abs(dot(n, normalize(vec3(-.5, .75, .3)))), warm = .075 / (d2 + .09), through = pow(clamp(dot(-v, l), 0., 1.), 5.);
  // Light from the ball shines through blades that stand between it and the eye.
  vec3 c = leaf * vec3(.80, .95, 1.) * lamps + leaf * vec3(1.5, .80, .28) * (abs(dot(n, l)) * 3.4 + through * 6.) * warm + leaf * vec3(1.5, .85, .35) * through * .55;
  gl_FragColor = vec4(hazed(c, vAt), 1.);
}` }))); mesh.frustumCulled = false; mesh.renderOrder = 1; this.rough.add(mesh)
    }
    // --- light on its way, one spark every 40 centimetres
    const sparks = keep(new T.BufferGeometry()); sparks.setAttribute('position', new T.BufferAttribute(new Float32Array(64 * 3), 3))
    this.lights = new T.Points(sparks, keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uScale: { value: 1 } }, vertexShader: 'uniform float uScale; varying float vK; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vK = smoothstep(.05, .30, -mv.z); gl_PointSize = clamp(uScale * .0036 / -mv.z, 2.4 * uScale / 900., 90.); gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying float vK; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .80, .48) * (exp(-d * d * 22.) * 2.6 + exp(-d * 4.) * .5) * (1. - smoothstep(.7, 1., d)) * vK, 1.); }' })))
    this.lights.frustumCulled = false; this.lights.renderOrder = 5; this.fine.add(this.lights)
  }
  update(camera: T.PerspectiveCamera, focus: T.Vector3, time: number, dt: number, height: number) {
    const u = this.uniforms; u.uTime.value = time; u.uEye.value.copy(camera.position); u.uBead.value.copy(focus)
    for (const [, globe] of this.beads) { const near = Math.abs(globe.group.position.z - camera.position.z); globe.group.visible = near < 5; if (globe.group.visible) globe.update(camera, this.pictures, sunward, dt * .2, 1.35, .30) }
    for (const o of this.stands.group.children) o.visible = Math.abs(o.position.z - camera.position.z) < 5
    this.moon.group.visible = Math.abs(this.moon.group.position.z - camera.position.z) < 5; if (this.moon.group.visible) this.moon.update(camera, this.pictures, moonward, dt, 1.5, .22)
    const d = camera.position.distanceTo(this.ball.position), half = Math.max(BALL * 2.4, d * .055); this.glare.position.copy(this.ball.position); this.glare.quaternion.copy(camera.quaternion); this.glare.scale.setScalar(half); this.glare.material.uniforms.uEdge.value = Math.min(.9, BALL / 2 / half); this.glare.material.uniforms.uPower.value = Math.min(1.6, .35 + d * .25)
    const p = this.lights.geometry.attributes.position as T.BufferAttribute, step = .4, start = Math.floor((camera.position.z - 9) / step) * step, crawl = time * LIGHT_CRAWL % step
    for (let i = 0; i < 64; i++) { const z = start + i * step + crawl; p.setXYZ(i, 0, z < .14 ? -9 : BEAD + .0028, z) } p.needsUpdate = true; this.lights.material.uniforms.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.0
  }
  dispose() { this.things.forEach(t => t.dispose()); this.beads.forEach(b => b.dispose()); this.moon.dispose() }
}
/** The ball stands behind the planet; a little of its light is let round to the side the eye is on. */
const sunward = new T.Vector3(-.42, .46, -.62).normalize(), moonward = new T.Vector3(-.5, .35, .8).normalize()
