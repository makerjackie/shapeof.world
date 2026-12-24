/** A folded paper boat with a small lamp in it. */
import * as T from 'three'
import { skyGlsl, type Light } from './light'

const P = { bow: [0, .84, -1.62], stern: [0, .84, 1.62], keel0: [0, -.42, -1.02], keel1: [0, -.42, 1.02], left: [-.56, .56, 0], right: [.56, .56, 0], peak: [0, 1.46, 0], fold0: [0, .42, -1.02], fold1: [0, .42, 1.02], in0: [-.20, .36, 0], in1: [.20, .36, 0] } as const
const FACES: (keyof typeof P)[][] = [['bow', 'keel0', 'left'], ['keel0', 'keel1', 'left'], ['keel1', 'stern', 'left'], ['bow', 'right', 'keel0'], ['keel0', 'right', 'keel1'], ['keel1', 'right', 'stern'], ['bow', 'left', 'fold0'], ['left', 'stern', 'fold1'], ['left', 'fold1', 'in0'], ['left', 'in0', 'fold0'], ['bow', 'fold0', 'right'], ['right', 'fold1', 'stern'], ['right', 'in1', 'fold1'], ['right', 'fold0', 'in1'], ['peak', 'fold0', 'in0'], ['peak', 'in0', 'fold1'], ['peak', 'in1', 'fold0'], ['peak', 'fold1', 'in1']]

export class Boat {
  readonly up: T.Mesh
  readonly down: T.Mesh
  private geometry = new T.BufferGeometry()
  private place = { uPlace: { value: new T.Vector4() }, uTilt: { value: new T.Vector2() }, uSize: { value: 1 } }
  constructor(light: Light, field: T.Texture, view: T.Vector2) {
    const at: number[] = [], inside: number[] = []; FACES.forEach((f, i) => f.forEach(k => { at.push(...P[k]); inside.push(i >= 6 ? 1 : 0) }))
    this.geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3)); this.geometry.setAttribute('aInside', new T.Float32BufferAttribute(inside, 1))
    const make = (upside: number) => { const m = new T.Mesh(this.geometry, new T.ShaderMaterial({ side: T.DoubleSide, ...(upside ? { transparent: true, depthTest: false, depthWrite: false } : {}), uniforms: { ...light.uniforms, ...this.place, uUpside: { value: upside }, uField: { value: field }, uView: { value: view } }, vertexShader: /* glsl */`
attribute float aInside; uniform vec4 uPlace; uniform vec2 uTilt; uniform float uSize, uUpside; varying vec3 vWorld; varying float vInside;
void main() { vec3 p = position * uSize; float a = uTilt.x, b = uTilt.y; p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz; p.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xy; float t = -uPlace.w; p.xz = mat2(cos(t), -sin(t), sin(t), cos(t)) * p.xz; p += uPlace.xyz; if (uUpside > .5) p.y = -p.y; vWorld = p; vInside = aInside; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: /* glsl */`
uniform vec3 uPaper, uPaperSide, uLampAt; uniform float uLamp, uUpside; uniform sampler2D uField; uniform vec2 uView; varying vec3 vWorld; varying float vInside;
${skyGlsl}
void main() {
  if (vWorld.y * (1. - 2. * uUpside) < 0.) discard;
  vec3 view = normalize(vWorld - uEye), n = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (dot(n, view) > 0.) n = -n;
  // Thin paper: light in front, and some of the sun straight through it.
  float over = .5 + .5 * n.y, sun = max(dot(n, uSun), 0.), through = max(-dot(n, uSun), 0.);
  vec3 c = uPaper * (.20 + .52 * over + .30 * abs(dot(n, view))) + uSunColour * (sun * .8 + through * .30);
  vec3 away = vWorld - uLampAt; c += vec3(1., .55, .20) * uLamp * (1.5 * vInside + .55) / (1. + 3.2 * dot(away, away));
  float alpha = 1.; if (uUpside > .5) { alpha = .5 * smoothstep(.03, -.1, texture2D(uField, gl_FragCoord.xy / uView).r); c *= .55; }
  gl_FragColor = vec4(far(c, vWorld), alpha);
}` })); m.frustumCulled = false; return m }
    this.up = make(0); this.down = make(1)
  }
  put(x: number, z: number, turn: number, time: number, size: number) { this.place.uPlace.value.set(x, .03 * Math.sin(time * 1.7), z, turn); this.place.uTilt.value.set(.035 * Math.sin(time * 1.3), .05 * Math.sin(time * 1.05 + 1)); this.place.uSize.value = size }
  dispose() { this.geometry.dispose(); (this.up.material as T.Material).dispose(); (this.down.material as T.Material).dispose() }
}
