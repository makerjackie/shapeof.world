/** Everything the pieces of the model have in common: how the land moves, how the rock looks and how light falls. One unit is one kilometre. */
import * as T from 'three'
import { BEATS, DEEP, FAINT, LASTS, PHASE, SCALE, VP, VS } from './waves'

export const X0 = -42, X1 = 98, Z0 = -35, Z1 = 35, FLOOR = -39
/** Where the rock starts to break: on the front cut, so that both waves can be watched from the side. */
export const HYPO = new T.Vector3(0, -DEEP, Z1)
/** Where the town stands across the block, and the railway in front of it. */
export const TOWN_Z = 20, RAIL_Z = 31.2, TOWN_R = 8.4, TOWN_Y = 0.42
/** Distance between the streets of the town. */
export const PLOT = 1.22
/** Direction to the lamp over the table, the same as in tools/land.mjs. */
export const LAMP = new T.Vector3(-0.62, 0.62, -0.34).normalize()
/** Ground displacement is drawn this many kilometres per centimetre: 35,000 times larger. */
export const LARGER = 0.35

export const world = {
  uPush: { value: 0 }, uSlip: { value: 0 }, uOpen: { value: 0 },
  /** Seconds since the rock broke, or -1. */
  uT: { value: -1 }, uPower: { value: 0 }, uFar: { value: 1 },
  uTown: { value: 60 }, uTime: { value: 0 }, uDim: { value: 0 }, uFocus: { value: new T.Vector2(300, 0.004) }, uEye: { value: new T.Vector3() },
  uColor: { value: null as T.Texture | null }, uLight: { value: null as T.Texture | null }, uShade: { value: null as T.Texture | null }, uShadeAt: { value: new T.Matrix4() },
  /** Where the last break started; the race always uses HYPO. */
  uHypo: { value: HYPO.clone() },
  uScar: { value: 0 }, uHot: { value: 0 }, uLines: { value: 0 }, uAlarm: { value: -1 }, uBlind: { value: 0 },
}
const f = (v: number) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.' }
export const NOISE = /* glsl */`
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float value2(vec2 p) { vec2 i = floor(p), w = fract(p); w = w * w * (3. - 2. * w); return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), w.x), mix(hash1(i + vec2(0., 1.)), hash1(i + 1.), w.x), w.y); }
float cloud(vec2 p) { return value2(p) * .5 + value2(p * 2.03 + 7.1) * .27 + value2(p * 4.1 + 3.3) * .15 + value2(p * 8.3 + 1.7) * .08; }
`
/** What the ground does. `side` is -1 on the left of the fault and 1 on the right. */
export const MOVE = /* glsl */`
uniform float uPush, uSlip, uOpen, uT, uPower, uFar, uTown;
uniform vec3 uHypo;
// Bending of a stuck fault: an arctangent, sharper with depth, where the rock creeps on (Savage and Burford 1973).
float lean(vec3 p) { return atan(p.x / (10. * clamp(1. + min(p.y, 0.) / 19., .03, 1.))) / 3.14159265; }
float swell(float t) { float a = max(t, 0.) / ${f(0.4 * LASTS)}; return pow(max(a, 1e-4), 1.253) * exp(1.253 * (1. - a)); }
vec2 train(float t, float seed) { vec2 s = vec2(0.); ${BEATS.slice(1, 5).map((b, i) => { const w = 6.2832 * b, a = (b ** -0.5 * SCALE) / w; return `{ float p = ${f(w)} * t + ${f(PHASE[i + 1])} * (1. + seed); s += ${f(a)} * vec2(sin(p), cos(p * .93 + ${i}.)); }` }).join(' ')} return s * swell(t) * smoothstep(0., .5, t); }
// Next to the fault the drawn movement is held back, or the larger picture would tear itself apart.
float strong(vec3 p) { float r = length(vec2(p.x, 5.3)), a = uPower * exp(-.8708 * log(r) - .00344 * (r - 1.)); return a / pow(1. + pow(max(a, 0.) / 6., 3.), .3333); }
vec3 quake(vec3 p) {
  if (uT < 0.) return vec3(0.);
  vec3 away = p - uHypo; float r = length(away); if (r > uT * ${f(VP)}) return vec3(0.);
  vec2 fast = train(uT - r / ${f(VP)}, .7) * ${f(FAINT)}, slow = train(uT - r / ${f(VS)}, 0.); float a = strong(p); away /= max(r, 1.);
  return a * (away * fast.x * 1.4 + vec3(slow.y * .35, slow.x, slow.y * .55));
}
vec3 move(vec3 p, float side) {
  float a = lean(p); vec3 q = p;
  q.z += uPush * (.5 - a) + uSlip * (a - .5 * side); q.x += uOpen * step(0., side);
  return q + quake(p) * uFar;
}
`
/** Rings of the two waves, as added light. */
export const RINGS = /* glsl */`
uniform vec3 uHypo;
vec3 rings(vec3 p) {
  if (uT < 0.) return vec3(0.);
  float r = distance(p, uHypo), fast = uT * ${f(VP)} - r, slow = uT * ${f(VS)} - r, near = 1. / (1. + r * .012);
  vec3 c = vec3(1., .86, .5) * (exp(-fast * fast / .32) * 2.6 + step(0., fast) * exp(-fast * .3) * .34) * near;
  float beat = .55 + .45 * sin(slow * 1.9);
  c += vec3(1., .13, .035) * (exp(-slow * slow / .7) * 4.6 + step(0., slow) * exp(-slow * .1) * beat * .85) * near;
  return c * smoothstep(0., .4, uT);
}
`
export const LIT = /* glsl */`
uniform float uTime, uDim, uScar, uHot, uLines, uAlarm, uBlind; uniform vec2 uFocus; uniform vec3 uEye;
const vec3 LAMP = vec3(${f(LAMP.x)}, ${f(LAMP.y)}, ${f(LAMP.z)});
// The lamp goes down when the waves are to be seen.
vec3 lamp() { return mix(vec3(2.75, 2.35, 1.85), vec3(.5, .52, .62), uDim); }
vec3 room() { return mix(vec3(.46, .5, .56), vec3(.13, .17, .25), uDim); }
float blur(vec3 p) { return clamp(abs(distance(p, uEye) - uFocus.x) * uFocus.y - .05, 0., 1.); }
`
export const SHADOW = /* glsl */`
uniform sampler2D uShade; uniform mat4 uShadeAt;
float shade(vec3 p) {
  vec4 q = uShadeAt * vec4(p, 1.); vec3 s = q.xyz * .5 + .5; if (s.x < .01 || s.y < .01 || s.x > .99 || s.y > .99) return 1.;
  float lit = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * 2.4 + 1., r = sqrt(float(i) + .5) * .00075; lit += step(s.z - .0025, texture2D(uShade, s.xy + vec2(cos(a), sin(a)) * r).r); }
  return lit / 8.;
}
`
/** The cut through the rock. Beds of rock are held between gold wires, like enamel. Depths follow iasp91: the crust is 35 km thick. */
export const ROCK = /* glsl */`
uniform sampler2D uColor, uLight;
vec2 mapAt(vec2 q) { return vec2((q.x - ${f(X0)}) / ${f(X1 - X0)}, (q.y - ${f(Z0)}) / ${f(Z1 - Z0)}); }
vec3 bed(float i) {
  if (i < .5) return vec3(.36, .21, .1); if (i < 1.5) return vec3(.7, .5, .26); if (i < 2.5) return vec3(.16, .36, .29); if (i < 3.5) return vec3(.62, .22, .11);
  if (i < 4.5) return vec3(.78, .66, .44); if (i < 5.5) return vec3(.09, .24, .38); if (i < 6.5) return vec3(.55, .36, .17); if (i < 7.5) return vec3(.3, .46, .38);
  return vec3(.2, .27, .36);
}
/** rgb: colour, a: gold. s runs along the wall, top is the height of the land there. */
vec4 rock(vec3 p, float s, float top, float side, float fine) {
  float deep = top - p.y, west = smoothstep(14., -26., p.x), y = -p.y, gold = 0.;
  float fold = (cloud(vec2(s * .034 + side * 3.1, 1.7)) - .5) * mix(3.2, 9., west) + sin(s * .13 + side) * mix(.35, 1.5, west);
  float d = max(mix(deep, y + fold + side * .9 + 1.2, smoothstep(.2, 3.2, deep)), 0.); vec3 c;
  float edge[8]; edge[0] = .42; edge[1] = 1.7; edge[2] = 2.7; edge[3] = 4.; edge[4] = 5.; edge[5] = 6.5; edge[6] = 7.5; edge[7] = 9.4;
  float i = 0., near = 1e3, top0 = 0., low = 100.; for (int k = 0; k < 8; k++) { near = min(near, abs(d - edge[k])); if (d > edge[k]) { i = float(k + 1); top0 = edge[k]; } else low = min(low, edge[k]); }
  float grain = cloud(vec2(s * .9, y * 2.2) + i * 9.), speck = hash1(floor(vec2(s, y) * 9.) + i), lines = sin((d - top0) * 15. + cloud(vec2(s * .22, d * .7)) * 7.);
  c = bed(i) * (.7 + .55 * grain) * (i < 7.5 ? .93 + .07 * lines : 1.);
  if (i > 7.5) {
    // Granite, then the darker, streaky lower crust.
    float vein = abs(cloud(vec2(s * .16, y * .2) + 3.) - .5), l = smoothstep(17.5, 20.5, y + fold * .25); c *= .75 + .5 * smoothstep(.35, .75, cloud(vec2(s, y) * 1.7)); c += vec3(.1, .085, .08) * step(.86, speck) * fine; c = mix(c, vec3(.5, .44, .42), smoothstep(.02, .0, vein) * .28);
    float streak = cloud(vec2(s * .1, (y + fold * .3) * 1.5)); vec3 dark = mix(vec3(.09, .085, .16), vec3(.24, .16, .17), smoothstep(.35, .7, streak)) * (.8 + .4 * cloud(vec2(s * .35, y * 5.))); c = mix(c, dark, l); gold = smoothstep(.1, .0, abs(y + fold * .25 - 19.)) * .75;
    // The mantle is mostly olivine, the green gem peridot.
    float m = y + fold * .12 - 35.; if (m > 0.) { vec2 g = vec2(s, y) * 1.6; float cell = value2(g) + .5 * value2(g * 2.7); c = mix(vec3(.13, .2, .05), vec3(.36, .46, .12), cell * .72) * (.85 + .5 * step(.9, hash1(floor(g * 5.))) * fine); } gold = max(gold, smoothstep(.24, .06, abs(m)));
  }
  float wire = max(fwidth(d) * 1.1, .055); gold = max(gold, smoothstep(wire, wire * .35, near) * .85);
  return vec4(c, gold);
}
`
export const smoothed = (texture: T.Texture) => { texture.colorSpace = T.NoColorSpace; texture.anisotropy = 8; texture.generateMipmaps = true; texture.minFilter = T.LinearMipmapLinearFilter; return texture }
