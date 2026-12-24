/** The two electrode arrays at their true size, 4 mm across, on the hand area of the motor cortex. Every gold dot is one electrode and lights up when it hears a spike. */
import * as T from 'three'
import { ELECTRODES } from './mind'
import { room } from './studio'

/** Middle of each array on this brain, in millimetres, and which way is up. Placed after the map in the data set's own guide, on the matching bend of this volunteer's motor strip. */
export const PLACES = [
  { at: new T.Vector3(-36.9, 44.4, 12.2), up: new T.Vector3(-0.68, 0.6, 0.36) },
  { at: new T.Vector3(-31.6, 48.3, 14.4), up: new T.Vector3(-0.42, 0.78, 0.44) },
]
export const MIDDLE = PLACES[0].at.clone().add(PLACES[1].at).multiplyScalar(0.5)
export const WIDE = 4.1

export class Chips {
  readonly group = new T.Group()
  /** How brightly each electrode is lit, 0 to 1. */
  readonly level = new Float32Array(ELECTRODES)
  readonly on = new Uint8Array(ELECTRODES).fill(1)
  readonly uniforms: Record<string, T.IUniform>
  private data = new Uint8Array(20 * 10 * 4)
  private map: T.DataTexture
  /** Electrode at each place of the 20 by 10 picture, or -1 in the corners. */
  private cell = new Int16Array(200).fill(-1)
  private spots: { chip: number; x: number; y: number }[] = []
  readonly frames: T.Matrix4[] = []

  constructor(grid: number[][]) {
    grid.forEach((row, r) => row.forEach((n, c) => { if (n) for (let chip = 0; chip < 2; chip++) { this.cell[r * 20 + chip * 10 + c] = n - 1 + chip * 96; this.spots[n - 1 + chip * 96] = { chip, x: ((c + 0.5) / 10 - 0.5) * WIDE, y: ((r + 0.5) / 10 - 0.5) * WIDE } } }))
    this.map = new T.DataTexture(this.data, 20, 10); this.map.needsUpdate = true
    this.uniforms = { uMap: { value: this.map }, uAmber: { value: 0 }, uShow: { value: 1 } }
    const box = rounded(WIDE, 0.62, 0.34), face = new T.PlaneGeometry(WIDE * 0.93, WIDE * 0.93)
    const varying = 'varying vec3 vN, vP; varying vec2 vUv; void main() { vUv = uv; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }'
    const body = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: varying, fragmentShader: `${room} varying vec3 vN, vP; uniform float uShow; void main() { vec3 n = normalize(vN), v = normalize(-vP); float f = clamp(1. - dot(n, v), 0., 1.); vec3 c = vec3(.034, .032, .036) * (.4 + 1.6 * clamp(dot(n, KEY), 0., 1.)) + around(reflect(-v, n), .25) * (.05 + .9 * f * f * f * f * f) * .9; gl_FragColor = vec4(c * uShow, 1.); }` })
    const dots = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: varying, defines: {}, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fragmentShader: `${room} varying vec3 vN, vP; varying vec2 vUv; uniform sampler2D uMap; uniform float uShow;
void main() {
  vec3 n = normalize(vN), v = normalize(-vP); vec2 q = vUv * 10., i = floor(q), f = fract(q) - .5; vec4 m = texture2D(uMap, (i + .5) / vec2(20., 10.) + vec2(CHIP * .5, 0.)); float w = fwidth(q.x), d = length(f), cover = (1. - smoothstep(.33 - w, .33 + w, d)) * m.b; if (cover < .003) discard;
  // Each contact is a little gold dome.
  vec3 dome = normalize(n + (dFdx(vP) / max(length(dFdx(vP)), 1e-6) * f.x + dFdy(vP) / max(length(dFdy(vP)), 1e-6) * -f.y) * 1.1 * step(w, .3));
  vec3 gold = vec3(1., .66, .27) * (around(reflect(-v, dome), .3) * .95 + .10); vec3 c = mix(vec3(.05, .045, .045), gold, .25 + .75 * m.g);
  c += vec3(1., .78, .42) * m.r * m.g * (2.6 + 4. * (1. - smoothstep(.0, .3, d))); gl_FragColor = vec4(c * uShow, cover);
}` })
    PLACES.forEach(({ at, up }, chip) => {
      // Columns run towards the top of the head along the strip, rows towards the groove behind it.
      const n = up.clone().normalize(), along = PLACES[1].at.clone().sub(PLACES[0].at); along.addScaledVector(n, -along.dot(n)).normalize(); const back = new T.Vector3().crossVectors(n, along); if (back.z < 0) back.negate()
      const g = new T.Group(); g.matrix.makeBasis(along, back, n); if (g.matrix.determinant() < 0) g.matrix.makeBasis(along, back, n); g.matrix.setPosition(at); g.matrixAutoUpdate = false; this.frames.push(g.matrix.clone())
      const b = new T.Mesh(box, body), m = dots.clone(); body.side = T.DoubleSide; m.side = T.DoubleSide; m.uniforms = this.uniforms; m.defines = { CHIP: chip.toFixed(1) }; const f = new T.Mesh(face, m); f.position.z = 0.36; g.add(b, f); this.group.add(g)
    })
    this.refresh()
  }
  /** Where one electrode sits, in the brain's millimetres. */
  spot(e: number, lift = 0.4) { const s = this.spots[e]; return new T.Vector3(s.x * 0.93, s.y * 0.93, lift).applyMatrix4(this.frames[s.chip]) }
  /** The electrode under a line of sight, or -1. */
  hit(ray: T.Ray) {
    let best = -1, near = 1e9; const back = new T.Matrix4(), r = new T.Ray()
    this.frames.forEach((m, chip) => { back.copy(m).invert(); r.copy(ray).applyMatrix4(back); const t = (0.36 - r.origin.z) / r.direction.z; if (t <= 0 || t > near) return; const x = Math.floor(((r.origin.x + r.direction.x * t) / (WIDE * 0.93) + 0.5) * 10), y = Math.floor(((r.origin.y + r.direction.y * t) / (WIDE * 0.93) + 0.5) * 10); if (x < 0 || x > 9 || y < 0 || y > 9) return; near = t; best = this.cell[y * 20 + chip * 10 + x] })
    return best
  }
  hear(e: number, spikes: number) { this.level[e] = Math.min(1, this.level[e] * 0.35 + 0.55 * spikes) }
  fade(delta: number) { const k = Math.exp(-delta / 0.075); for (let e = 0; e < ELECTRODES; e++) this.level[e] *= k; this.refresh() }
  refresh() { for (let i = 0; i < 200; i++) { const e = this.cell[i]; this.data[i * 4] = e < 0 ? 0 : this.level[e] * 255; this.data[i * 4 + 1] = e >= 0 && this.on[e] ? 255 : 0; this.data[i * 4 + 2] = e < 0 ? 0 : 255; this.data[i * 4 + 3] = 255 } this.map.needsUpdate = true }
  dispose() { this.map.dispose(); this.group.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }) }
}
/** A flat square block with rounded corners, standing on z = 0. */
function rounded(wide: number, corner: number, tall: number) {
  const h = wide / 2, s = new T.Shape(); s.moveTo(-h + corner, -h); s.lineTo(h - corner, -h); s.quadraticCurveTo(h, -h, h, -h + corner); s.lineTo(h, h - corner); s.quadraticCurveTo(h, h, h - corner, h); s.lineTo(-h + corner, h); s.quadraticCurveTo(-h, h, -h, h - corner); s.lineTo(-h, -h + corner); s.quadraticCurveTo(-h, -h, -h + corner, -h)
  const g = new T.ExtrudeGeometry(s, { depth: tall + 0.7, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -0.78); return g
}
