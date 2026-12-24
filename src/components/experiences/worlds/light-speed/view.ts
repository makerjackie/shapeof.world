/** Where the eye looks, and the shader words that turn a direction into a place on the screen. */
import * as T from 'three'

/** Directions are the ship's own: x right, y up, -z forward. */
export class View {
  readonly eye = new T.Vector3()
  readonly right = new T.Vector3(1, 0, 0)
  readonly over = new T.Vector3(0, 1, 0)
  readonly ahead = new T.Vector3(0, 0, -1)
  /** Tangent of half the height of the picture. */
  slope = 0.5
  aspect = 1.6
  /** Moves the picture on the screen, in half-widths and half-heights. */
  readonly shift = new T.Vector2()
  readonly camera = new T.Camera()
  look(ahead: T.Vector3, up: T.Vector3) {
    this.ahead.copy(ahead).normalize(); this.right.crossVectors(this.ahead, up).normalize(); this.over.crossVectors(this.right, this.ahead)
  }
  /** Fills three's camera for solid things. */
  settle(near = 0.05, far = 40) {
    const { camera: c, right: r, over: o, ahead: a, eye: e } = this, k = 1 / this.slope
    c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false
    c.matrixWorld.set(r.x, o.x, -a.x, e.x, r.y, o.y, -a.y, e.y, r.z, o.z, -a.z, e.z, 0, 0, 0, 1); c.matrix.copy(c.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert()
    c.projectionMatrix.set(k / this.aspect, 0, -this.shift.x, 0, 0, k, -this.shift.y, 0, 0, 0, -(far + near) / (far - near), -2 * far * near / (far - near), 0, 0, -1, 0); c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    return c
  }
}
export const eyeUniforms = () => ({ uRight: { value: new T.Vector3(1, 0, 0) }, uOver: { value: new T.Vector3(0, 1, 0) }, uAhead: { value: new T.Vector3(0, 0, -1) }, uLens: { value: new T.Vector4(0.5, 1.6, 0, 0) } })
export type EyeUniforms = ReturnType<typeof eyeUniforms>
export function aim(u: EyeUniforms, v: View) { u.uRight.value.copy(v.right); u.uOver.value.copy(v.over); u.uAhead.value.copy(v.ahead); u.uLens.value.set(v.slope, v.aspect, v.shift.x, v.shift.y) }
export const eyeGlsl = /* glsl */`
uniform vec3 uRight, uOver, uAhead; uniform vec4 uLens;
vec3 rayAt(vec2 uv) { vec2 p = (uv * 2. - 1. - uLens.zw) * uLens.x; return normalize(uAhead + uRight * p.x * uLens.y + uOver * p.y); }
vec4 onScreen(vec3 d) { float z = dot(d, uAhead); return vec4(dot(d, uRight) / (uLens.x * uLens.y) + uLens.z * z, dot(d, uOver) / uLens.x + uLens.w * z, 0., z); }
`
