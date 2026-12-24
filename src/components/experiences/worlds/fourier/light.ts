/** The desk lamp, the room around it and the shadows, shared by the sheet, the desk and the metal. */
import * as T from 'three'

/** Middle of the bulb above the sheet. */
export const lamp = { value: new T.Vector3(-1.75, 1.7, 2.9) }
/** Shadows as the lamp throws them on the sheet: far, middle and near parts of the machine in three colours, already soft. */
export const shade = { value: null as T.Texture | null }
export const FLOOR = { x: 3.2, y: 2.4 }
export const light = { uLamp: lamp, uShade: shade }

export const NOISE = /* glsl */`
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float cloud(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return v; }
vec3 paintbox(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }`

export const LIGHT = /* glsl */`
uniform vec3 uLamp; uniform sampler2D uShade;
const vec3 WARM = vec3(1., .8, .56), COOL = vec3(.52, .7, 1.);
/** How much lamplight reaches a level surface at P, 1 in the middle of the sheet. */
float pool(vec3 P) { vec3 L = uLamp - P; float d = length(L); vec2 q = (P.xy - vec2(.02, -.02)) / vec2(2.7, 2.05); return 15.5 / (d * d) * (L.z / d) * mix(.045, 1., exp(-pow(dot(q, q), 1.25) * 1.1)); }
/** Shadow at P from the parts of the machine that hang above it. */
float shadow(vec3 P) {
  vec2 g = uLamp.xy + (P.xy - uLamp.xy) * uLamp.z / max(uLamp.z - P.z, .1); vec3 s = texture2D(uShade, g / vec2(${(FLOOR.x * 2).toFixed(1)}, ${(FLOOR.y * 2).toFixed(1)}) + .5).rgb;
  s *= vec3(smoothstep(.36, .30, P.z), smoothstep(.2, .14, P.z), smoothstep(.06, .03, P.z)); return 1. - (1. - s.r) * (1. - s.g) * (1. - s.b);
}
float box(vec3 d, vec3 n, vec3 u, vec2 half_, float soft) { float c = dot(d, n); if (c <= .02) return 0.; vec3 v = cross(n, u); vec2 p = abs(vec2(dot(d, u), dot(d, v)) / c); vec2 e = smoothstep(half_ + soft, half_ - soft * .6, p); return e.x * e.y; }
/** The lamp as a mirror sees it from P. */
vec3 bulb(vec3 d, vec3 P, float rough) {
  vec3 L = normalize(uLamp - P); float x = acos(clamp(dot(d, L), -1., 1.)), a = .2 + rough * .95, k = .2 / a;
  return WARM * (15. * k * k * smoothstep(a, a * mix(.86, .1, min(1., rough * 4.)), x) + .5 * exp(-x * x * 3.4));
}
/** Everything else in the room: a dim warm wall, a tall window with evening light, the bright sheet below. */
vec3 room(vec3 d, float rough) {
  vec3 c = mix(vec3(.030, .021, .015), vec3(.075, .058, .044), smoothstep(-.1, 1., d.z));
  vec3 n = normalize(vec3(.78, .18, .62)); float soft = .06 + rough * .8;
  vec3 u = normalize(cross(vec3(0., 0., 1.), n)); float win = box(d, n, u, vec2(.2, .52), soft), bar = 1. - .8 * (1. - smoothstep(0., .02 + rough * .5, abs(dot(d, u) / max(dot(d, n), .02)))); c += COOL * win * bar * 1.15 / (1. + rough * 4.);
  c += vec3(1., .86, .66) * .34 * box(d, normalize(vec3(-.35, -.8, .5)), vec3(1., 0., 0.), vec2(.9, .16), soft);
  c += vec3(.5, .46, .36) * .55 * smoothstep(.12, -.6, d.z);
  return c;
}`
