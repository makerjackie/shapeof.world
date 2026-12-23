import * as T from 'three'
import { EARTH } from './place'

/** Where the eye is and where it looks, in the magnetic frame of place.ts. */
export class View {
  /** Straight up at the eye. */
  readonly up = new T.Vector3(0, 0, 1)
  /** Kilometres above the sea. */
  height = 0.003
  readonly ahead = new T.Vector3(1, 0, 0)
  readonly right = new T.Vector3(0, 1, 0)
  readonly over = new T.Vector3(0, 0, 1)
  /** Half the height of the picture, as a slope. */
  slope = 0.7
  aspect = 1.6
  /** Moves the middle of the picture to make room for the words, in half pictures. */
  readonly shift = new T.Vector2()
  look(ahead: T.Vector3, skyward: T.Vector3) {
    this.ahead.copy(ahead).normalize(); this.right.crossVectors(this.ahead, skyward).normalize(); this.over.crossVectors(this.right, this.ahead)
  }
}
const vec = () => ({ value: new T.Vector3() })
export const eyeUniforms = () => ({ uUp: vec(), uAhead: vec(), uRight: vec(), uOver: vec(), uHeight: { value: 0 }, uLens: { value: new T.Vector4() } })
export type EyeUniforms = ReturnType<typeof eyeUniforms>
export function setEye(u: EyeUniforms, v: View) {
  u.uUp.value.copy(v.up); u.uAhead.value.copy(v.ahead); u.uRight.value.copy(v.right); u.uOver.value.copy(v.over)
  u.uHeight.value = v.height; u.uLens.value.set(v.slope * v.aspect, v.slope, v.shift.x, v.shift.y)
}
export const eyeGlsl = /* glsl */`
uniform vec3 uUp, uAhead, uRight, uOver; uniform float uHeight; uniform vec4 uLens;
const float EARTH = ${EARTH.toFixed(1)};
vec3 rayAt(vec2 at) { vec2 q = at * 2. - 1.; return normalize(uAhead + uRight * (q.x - uLens.z) * uLens.x + uOver * (q.y - uLens.w) * uLens.y); }
vec4 onScreen(vec3 d) { float z = dot(d, uAhead); return vec4(dot(d, uRight) / uLens.x + uLens.z * z, dot(d, uOver) / uLens.y + uLens.w * z, 0., z); }
/** Light lost in the air between the eye and space: blue first, most of all near the horizon. */
vec3 throughAir(float up) {
  float lift = max(degrees(asin(clamp(up, -1., 1.))), 0.), thick = exp(-uHeight / 8.) / (sin(radians(lift)) + .15 * pow(lift + 3.885, -1.253));
  return exp(-vec3(.022, .036, .07) * thick);
}`
