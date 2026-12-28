/** The morning everything in the picture shares. The building's own light is baked (see SOURCE.md); this is the live part. */
import * as T from 'three'
import { FLOORS } from '../model'

/** Which way the sunlight travels: from behind the building on the left, low. Same as in bake.py. */
export const SUN = new T.Vector3(.80, -.36, .42).normalize()
export const SHADOW = 2048
/** The colour of everything the saw went through, as it appears on the screen. */
export const INK = [.110, .157, .145] as const

export type Shared = Record<string, { value: unknown }>
export function sharedUniforms() {
  return {
    uSunAt: { value: SUN.clone().negate() }, uSunLight: { value: new T.Color(1, .77, .50).multiplyScalar(1.9) },
    uSunView: { value: new T.Matrix4() }, uSolid: { value: null as T.Texture | null }, uFolk: { value: null as T.Texture | null },
    /** lamps of each floor: left room, right room, hall */
    uLamps: { value: Array.from({ length: FLOORS }, () => new T.Vector3()) },
    /** each lift: height, how far the doors are open, brightness */
    uCars: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] },
    uTime: { value: 0 }, uTexel: { value: 1 / SHADOW },
  }
}
export type Uniforms = ReturnType<typeof sharedUniforms>

export const toneGLSL = /* glsl */`
vec3 develop(vec3 c) {
  c = max(c, 0.) * 1.12;
  float peak = max(c.r, max(c.g, c.b));
  vec3 soft = 1. - exp(-c * 1.35); vec3 keep = c / max(peak, 1e-4) * (1. - exp(-peak * 1.35));
  c = mix(soft, keep, .45) * 1.06;
  c = mix(c * c * 2.3, c, smoothstep(0., .16, c));
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}`

export const lightGLSL = /* glsl */`
uniform vec3 uSunAt, uSunLight; uniform mat4 uSunView; uniform highp sampler2DShadow uSolid, uFolk; uniform float uTexel, uTime;
uniform vec3 uLamps[${FLOORS}]; uniform vec3 uCars[3];
const vec3 LAMP = vec3(1., .70, .40), CAR = vec3(1., .62, .30);
float sunlit(vec3 p, vec3 n) {
  vec4 q = uSunView * vec4(p + n * .035, 1.); vec3 s = q.xyz * .5 + .5; s.z -= .0009;
  if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) return 1.;
  float a = 0., r = uTexel * 1.1;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -r : r, i == 0 || i == 2 ? -r : r); a += texture(uSolid, s + vec3(o, 0.)) * texture(uFolk, s + vec3(o, 0.)); }
  return a * .25;
}
float lampsAt(float x, int f) { vec3 l = uLamps[clamp(f, 0, ${FLOORS - 1})]; float a = smoothstep(-4.4, -5.6, x), b = smoothstep(4.4, 5.6, x); return l.x * a + l.y * b + l.z * (1. - a - b); }
/** Warm light falling out of an open lift. */
vec3 spill(vec3 p, vec3 n) {
  float s = 0.;
  for (int i = 0; i < 3; i++) {
    vec3 d = vec3(float(i - 1) * 2.9, uCars[i].x + 1.35, -4.0) - p; float r2 = dot(d, d);
    s += uCars[i].y * uCars[i].z * max(0., dot(n, normalize(d)) * .8 + .2) * smoothstep(-4.1, -3.4, p.z) * step(abs(d.y), 2.6) / (1.4 + r2 * .8);
  }
  return CAR * s * 2.6;
}`
