/** One early morning, shared by every view: where the sun stands and what colour the sky is in each direction. */
import * as T from 'three'
import { Fill, lightTarget } from './stage'

/** Out in front and to the right of the plane, nine degrees up. The plane flies towards -z. */
export const SUN = new T.Vector3(0.8, 0.135, -0.58).normalize()
/** Sunlight that has come a long way through the air. */
export const SUNLIGHT = new T.Color(1, 0.63, 0.36)

export const skyGlsl = /* glsl */`
const vec3 SUNLIGHT = vec3(${SUNLIGHT.r}, ${SUNLIGHT.g}, ${SUNLIGHT.b});
float skyHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float skyNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(skyHash(i), skyHash(i + vec2(1., 0.)), f.x), mix(skyHash(i + vec2(0., 1.)), skyHash(i + 1.), f.x), f.y); }
/** The clear sky. */
vec3 skyClear(vec3 d, vec3 sun) {
  float up = max(d.y, 0.), near = clamp(dot(normalize(d.xz + 1e-5), normalize(sun.xz)) * .5 + .5, 0., 1.), m = clamp(dot(d, sun), 0., 1.);
  vec3 low = mix(vec3(.52, .43, .55), vec3(1.02, .62, .36), smoothstep(.25, 1., near)), mid = mix(vec3(.27, .37, .60), vec3(.60, .54, .56), near * near), high = vec3(.06, .15, .36);
  vec3 c = mix(low, mid, smoothstep(0., .17, up)); c = mix(c, high, smoothstep(.06, .72, up));
  return c + SUNLIGHT * (pow(m, 6.) * .22 + pow(m, 40.) * .5 + pow(m, 420.) * 1.6);
}
/** With thin high clouds that catch the light first. */
vec3 skyFull(vec3 d, vec3 sun, float time) {
  vec3 c = skyClear(d, sun); if (d.y < .015) return c;
  vec2 p = d.xz / (d.y + .1) * 1.15 + vec2(time * .002, 0.); p = mat2(.8, -.6, .6, .8) * p; p.x *= .33;
  float warp = skyNoise(p * 1.3 + 7.), n = skyNoise(p * 2.1 + warp * 1.7) * .5 + skyNoise(p * vec2(4.7, 6.3) + warp * 2.4) * .28 + skyNoise(p * vec2(9., 17.) + warp * 3.) * .15 + skyNoise(p * vec2(19., 41.)) * .07;
  float thin = smoothstep(.5, .86, n) * smoothstep(.015, .16, d.y) * .62, m = max(dot(d, sun), 0.);
  return mix(c, mix(vec3(.80, .56, .56), vec3(1.4, .92, .6), pow(m, 5.)), thin) + SUNLIGHT * smoothstep(.99989, .99995, m) * 60.;
}`

/** Light from all around, for the paint of the plane. `ground` is the colour of whatever lies below. */
export function skyLight(gl: T.WebGLRenderer, ground: [T.Color, T.Color]) {
  const target = lightTarget(256, 128), fill = new Fill(/* glsl */`uniform vec3 uSun, uGroundSun, uGround; out vec4 o; ${skyGlsl}
void main() { float a = (vUv.x - .5) * 6.2831853, b = (vUv.y - .5) * 3.1415927; vec3 d = vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a));
  vec3 floor_ = mix(uGround, uGroundSun, smoothstep(-.6, 1., dot(normalize(d.xz + 1e-5), normalize(uSun.xz)))), c = d.y > 0. ? min(skyClear(d, uSun), vec3(3.)) : mix(skyClear(vec3(d.x, .01, d.z), uSun), floor_, smoothstep(0., .22, -d.y));
  o = vec4(c, 1.); }`, { uSun: { value: SUN }, uGroundSun: { value: ground[0] }, uGround: { value: ground[1] } })
  fill.draw(gl, target); target.texture.mapping = T.EquirectangularReflectionMapping
  const make = new T.PMREMGenerator(gl), light = make.fromEquirectangular(target.texture); make.dispose(); fill.dispose(); target.dispose(); gl.setRenderTarget(null)
  return light
}
