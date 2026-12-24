/** Light in the cabin. It was worked out beforehand, one picture for each kind; here the kinds are mixed by how fast the ship is. */
import * as T from 'three'
import ranges from './art/ranges.json'

export type Pictures = Record<'knotFront' | 'knotRest' | 'skyFront' | 'skyRest' | 'lampsFront' | 'lampsRest' | 'glassFront' | 'glassRest', string>
export const cabinLight = () => {
  const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true; const picture = () => ({ value: blank as T.Texture })
  return {
    uKnotFront: picture(), uKnotRest: picture(), uSkyFront: picture(), uSkyRest: picture(), uLampsFront: picture(), uLampsRest: picture(), uGlassFront: picture(), uGlassRest: picture(),
    /** Colour and strength: light from straight ahead, from the whole sky, from the lamps. */
    uKnot: { value: new T.Vector3() }, uAll: { value: new T.Vector3() }, uLamps: { value: new T.Vector3(1, 1, 1) },
  }
}
export type CabinLight = ReturnType<typeof cabinLight>
const f = (v: number) => v.toFixed(4)
/** Half-angles of the two pictures, in radians. */
const FRONT = 62 * Math.PI / 180, REST = 110 * Math.PI / 180
export const cabinGlsl = /* glsl */`
uniform sampler2D uKnotFront, uKnotRest, uSkyFront, uSkyRest, uLampsFront, uLampsRest, uGlassFront, uGlassRest; uniform vec3 uKnot, uAll, uLamps;
void places(vec3 d, out vec2 near, out vec2 far, out float edge) { float t = acos(clamp(-d.z, -1., 1.)); vec2 o = d.xy / max(length(d.xy), 1e-5); near = .5 + .5 * o * t / ${f(FRONT)}; far = .5 + .5 * o * t / ${f(REST)}; edge = smoothstep(.93, .985, t / ${f(FRONT)}); }
vec3 two(sampler2D a, sampler2D b, vec2 near, vec2 far, float edge) { vec3 c = edge < 1. ? texture2D(a, near).rgb : vec3(0.); if (edge > 0.) c = mix(c, texture2D(b, far).rgb, edge); return c * c; }
/** What the eye sees of a painted thing in direction d. */
vec3 cabinAt(vec3 d) {
  vec2 near, far; float edge; places(d, near, far, edge);
  return two(uKnotFront, uKnotRest, near, far, edge) * uKnot * ${f(ranges.knot)} + two(uSkyFront, uSkyRest, near, far, edge) * uAll * ${f(ranges.sky)} + two(uLampsFront, uLampsRest, near, far, edge) * uLamps * ${f(ranges.lamps)};
}
/** Lamps mirrored in the window panes. */
vec3 glassAt(vec3 d) { vec2 near, far; float edge; places(d, near, far, edge); return two(uGlassFront, uGlassRest, near, far, edge) * uLamps * ${f(ranges.glass)}; }
`
/** For the few things that move or grow and so could not be worked out beforehand. */
export const looseGlsl = /* glsl */`
uniform vec3 uKnot, uAll, uLamps;
vec3 loose(vec3 at, vec3 n, vec3 v, vec3 paint, float thin, float shine) {
  vec3 lamp = vec3(.63, .0, -.95) - at; float far = length(lamp); lamp /= far; vec3 c = paint * uAll * (.30 + .25 * n.y);
  float front = -n.z, warm = dot(n, lamp); c += paint * uKnot * .9 * max(front, 0.) + paint * vec3(1.15, 1.25, .5) * uKnot * .55 * thin * max(-front, 0.);
  c += paint * uLamps * vec3(1., .66, .36) * (.075 / (far * far + .05)) * (max(warm, 0.) + thin * .4 * max(-warm, 0.)) + paint * uLamps * vec3(1., .75, .5) * .022;
  vec3 h = normalize(lamp - v), k = normalize(vec3(0., 0., -1.) - v); c += shine * (uLamps * vec3(1., .66, .36) * .25 * pow(max(dot(n, h), 0.), 60.) + uKnot * .8 * pow(clamp(1. - abs(dot(n, v)), 0., 1.), 4.));
  return c;
}
`
