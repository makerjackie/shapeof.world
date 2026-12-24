/** The light of the room, shared by everything drawn in it: low sun through two arched windows, a candle, and what the walls send back. */
import * as T from 'three'

export const ROOM = { low: [-3.4, 0, -2.3], high: [3.7, 2.95, 3.6] } as const
export const SHEET = { x: 2.72, y: 1.13, z: -1.93, w: 0.96, h: 0.64 } as const
export const SAFE = { x: 0.62, y: 0.41, z: -1.93, outer: 0.32, inner: 0.27, front: -1.67, hole: 0.215 } as const
export const CANDLE = new T.Vector3(2.72, 1.13, -1.47)
/** The way sunlight travels. */
export const SUN = new T.Vector3(0.5, -0.135, -1).normalize()
const WINDOWS = [-1.95, 0], HALF = 0.84, LOW = 0.55, SPRING = 1.95

const v3 = (a: readonly number[]) => new T.Vector3(a[0], a[1], a[2])
export class Light {
  readonly uniforms = {
    uDay: { value: 1 }, uCandle: { value: 0 }, uCandleAt: { value: CANDLE.clone() }, uSunWay: { value: SUN.clone() }, uSunColour: { value: new T.Color(11, 6.6, 3.3) }, uCandleColour: { value: new T.Color(1.9, 1.02, 0.42) },
    uEnv: { value: null as T.CubeTexture | null }, uEnvAt: { value: new T.Vector3(0.5, 1.3, -0.55) }, uLow: { value: v3(ROOM.low) }, uHigh: { value: v3(ROOM.high) },
    uCast: { value: null as T.Texture | null }, uCastFrom: { value: new T.Matrix4() }, uCastAt: { value: new T.Vector3() }, uCastWide: { value: 1 }, uCastPixels: { value: 1024 }, uCastOn: { value: 0 },
    uDark: { value: null as T.Texture | null }, uDarkOn: { value: 0 },
  }
}
const f = (n: number) => n.toFixed(4)
/** Paste into a fragment shader after the uniforms of Light. */
export const lightGlsl = /* glsl */`
uniform float uDay, uCandle, uCastWide, uCastPixels, uCastOn, uDarkOn; uniform vec3 uCandleAt, uSunWay, uSunColour, uCandleColour, uEnvAt, uLow, uHigh, uCastAt; uniform samplerCube uEnv; uniform sampler2D uCast, uDark; uniform mat4 uCastFrom;
/** What is seen from p in direction d, taking the walls to be where they are. */
vec3 around(vec3 p, vec3 d, float soft) { vec3 k = max((uHigh - p) / d, (uLow - p) / d); return min(textureLod(uEnv, p + d * max(min(k.x, min(k.y, k.z)), .01) - uEnvAt, soft).rgb, vec3(4.)); }
vec3 ambient(vec3 n) { return textureLod(uEnv, n, 6.5).rgb; }
/** How much of the sun reaches p through the windows. */
float windowLight(vec3 p) {
  vec3 s = -uSunWay; float t = (${f(3.68)} - p.z) / s.z; vec2 q = p.xy + s.xy * t; float soft = t * .0056 + .004, lit = 0.;
  for (int i = 0; i < 2; i++) {
    float x = abs(q.x - (i == 0 ? ${f(WINDOWS[0])} : ${f(WINDOWS[1])})), y = q.y - ${f(SPRING)};
    float inside = y < 0. ? min(${f(HALF)} - x, q.y - ${f(LOW)}) : (1. - length(vec2(x, y / .93)) / ${f(HALF)}) * ${f(HALF)};
    float bars = min(abs(x - ${f(HALF / 3)}), min(abs(q.y - 1.036), min(abs(q.y - 1.506), abs(q.y - 1.976)))) - .016;
    lit += smoothstep(-soft, soft, inside) * smoothstep(-soft, soft, bars);
  }
  return lit * step(p.z, 3.6);
}
/** Sunlight left after the thing in the middle of the room, coloured where it went through glass. */
vec3 throughGlass(vec3 p) {
  if (uCastOn < .01) return vec3(1.);
  float far = dot(p - uCastAt, uSunWay); if (far < .0) return vec3(1.);
  vec4 q = uCastFrom * vec4(p, 1.); vec2 uv = q.xy * .5 + .5; if (abs(q.x) > .99 || abs(q.y) > .99) return vec3(1.);
  float wide = .0095 * far + .0015, lod = max(0., log2(wide / uCastWide * uCastPixels * .5)); vec2 o = vec2(wide / uCastWide * .32, 0.);
  vec3 c = (textureLod(uCast, uv + o.xx, lod).rgb + textureLod(uCast, uv - o.xx, lod).rgb + textureLod(uCast, uv + o.xy * 1.4, lod).rgb + textureLod(uCast, uv - o.xy * 1.4, lod).rgb + textureLod(uCast, uv + o.yx * 1.4, lod).rgb + textureLod(uCast, uv - o.yx * 1.4, lod).rgb) / 6.;
  return mix(vec3(1.), c, uCastOn);
}
float shiny(vec3 n, vec3 v, vec3 l, float rough) { vec3 h = normalize(l - v); float a = rough * rough, d = max(dot(n, h), 0.); d = d * d * (a * a - 1.) + 1.; return a * a / (3.14159 * d * d) * .25; }
float grazing(vec3 n, vec3 v) { float k = 1. - clamp(-dot(n, v), 0., 1.); return k * k * k * k * k; }
`
