/**
 * The lamps of the picture, in the heart's own millimetres. They stand where they stood when the light inside the flesh
 * was worked out (scripts/heartbeat/skin/scene.py), so the wet shine drawn here belongs to the baked light underneath.
 */
import * as T from 'three'

type Lamp = { at: T.Vector3Tuple; to: T.Vector3Tuple; wide: number; tall: number; round?: boolean; power: number; /** Share of its light that the water mirrors; the strip behind the heart would draw a hard white line. */ shine?: number; color: T.Vector3Tuple }
const KEY: Lamp[] = [0, 1, 2].flatMap(i => [0, 1].map((j): Lamp => ({ at: [-190 + i * 62 - 40, 270 + j * 55 - 20, 300 - i * 14 + j * 10], to: [0, 5, 0], wide: 24, tall: 24, round: true, power: 4.6e5, color: [1, .93, .84] })))
export const LAMPS: Lamp[] = [...KEY,
  { at: [270, 110, -250], to: [0, 0, 0], wide: 14, tall: 130, power: 3.6e5, color: [1, .92, .84], shine: .62 },
  { at: [-270, -40, -190], to: [0, 0, 0], wide: 24, tall: 160, power: 1.7e5, color: [1, .78, .62] },
  { at: [30, -200, 300], to: [0, 0, 0], wide: 220, tall: 220, power: 2.8e5, color: [1, .7, .56] },
]
/** Lit only when the heart is open: a broad soft lamp that reaches down into the rooms. */
const DOWN: Lamp = { at: [70, 300, 250], to: [0, 0, 0], wide: 190, tall: 190, power: 1.5e6, color: [1, .93, .86] }
const f = (v: number) => { const s = v.toFixed(4); return s.includes('.') ? s : `${s}.` }, v3 = (a: T.Vector3) => `vec3(${f(a.x)}, ${f(a.y)}, ${f(a.z)})`
function call(l: Lamp): string {
  const at = new T.Vector3(...l.at), z = at.clone().sub(new T.Vector3(...l.to)).normalize(), x = new T.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), k = l.round ? Math.PI / 4 : 1
  const glow = new T.Vector3(...l.color).multiplyScalar((l.shine ?? 1) * l.power / (4 * l.wide * l.tall * k)), half = Math.sqrt(k) / 2
  return `shine(P, R, ${v3(at)}, ${v3(x)}, ${v3(y)}, ${v3(z)}, vec2(${f(l.wide * half)}, ${f(l.tall * half)}), s) * ${v3(glow)}`
}
/**
 * `wetness(P, R, blur)`: what a wet surface at P mirrors along R. Each lamp is a real rectangle in space, softened by how rough the
 * surface is. The softening follows the GGX curve, whose integral along one axis is x / √(1 + x²).
 */
export const LAMP_GLSL = `
float band(float x, float a, float s) { float p = (x + a) / s, q = (x - a) / s; return .5 * (p / sqrt(1. + p * p) - q / sqrt(1. + q * q)); }
float shine(vec3 P, vec3 R, vec3 at, vec3 X, vec3 Y, vec3 Z, vec2 h, float s) {
  float d = dot(R, Z); if (d < .03) return 0.;
  float t = dot(at - P, Z) / d; vec3 q = P + R * t - at; float w = max(s * t, .5); return band(dot(q, X), h.x, w) * band(dot(q, Y), h.y, w);
}
uniform float uOpen;
// The small bright lamps only: on flat liquid the large soft ones would lie as a pale sheet.
vec3 keys(vec3 P, vec3 R, float s) { return ${LAMPS.slice(0, -1).map(call).join('\n  + ')}; }
vec3 wetness(vec3 P, vec3 R, float s) { return keys(P, R, s) + ${call(LAMPS[LAMPS.length - 1])} + uOpen * ${call(DOWN)}; }
/** The same lamps on a dull surface that nothing shades: each is taken as a point as strong as it is large. */
vec3 daylight(vec3 P, vec3 n) { vec3 sum = vec3(0.), d; float r;
${[...LAMPS, DOWN].map((l, i) => glow(l, i === LAMPS.length)).join('\n')}
  return sum * .31831; }`
function glow(l: Lamp, open: boolean): string {
  const at = new T.Vector3(...l.at), z = at.clone().sub(new T.Vector3(...l.to)).normalize(), c = new T.Vector3(...l.color).multiplyScalar(l.power / 4)
  return `  d = ${v3(at)} - P; r = dot(d, d); d *= inversesqrt(r); sum += ${open ? 'uOpen * ' : ''}${v3(c)} * max(0., dot(n, d)) * max(0., dot(d, ${v3(z)})) / r;`
}
/** 1 once the heart is cut open. */
export const opened = { value: 0 }
