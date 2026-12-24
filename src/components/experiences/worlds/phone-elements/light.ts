/** The evening over the quarry: one low sun, a warm horizon, a cool sky. The same words colour the sky and light the phone. */
import * as T from 'three'

/** Points to the sun. */
export const SUN = new T.Vector3(0.80, 0.30, -0.52).normalize()
export const skyGlsl = /* glsl */`
const vec3 SUN = vec3(${SUN.toArray().map(v => v.toFixed(5)).join(', ')});
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash21(vec2(i, 3.)), hash21(vec2(i + 1., 3.)), f); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), f.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), f.x), f.y); }
vec3 airAt(vec3 d) {
  float h = max(d.y, 0.), near = .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(SUN.xz)), s = max(dot(d, SUN), 0.); near *= near;
  vec3 low = mix(vec3(.62, .40, .40), vec3(3.1, 1.22, .34), near), mid = mix(vec3(.26, .36, .56), vec3(1.15, .66, .52), near), top = vec3(.10, .22, .50);
  vec3 c = mix(low, mid, smoothstep(0., .16, h)); c = mix(c, top, smoothstep(.08, .55, h));
  return c + vec3(1.3, .62, .26) * pow(s, 7.) * .55 + vec3(2.4, 1.5, .8) * pow(s, 60.) + vec3(14., 9., 5.) * smoothstep(.9994, .9998, s);
}
/** The same sky with thin high clouds, lit from below; only the sky itself needs them. */
vec3 skyAt(vec3 d) {
  vec3 c = airAt(d); float h = max(d.y, .015); vec2 p = d.xz / (h + .10); mat2 m = mat2(.86, .5, -.5, .86); vec2 w = m * p * vec2(.34, 1.5); float n = noise2(w * 1.1 + noise2(w * .6) * 1.6) * .55 + noise2(m * w * 2.7) * .27 + noise2(w * 6.1) * .12 + noise2(m * w * 14.) * .06;
  float veil = smoothstep(.40, .72, n) * smoothstep(.0, .07, d.y) * (1. - smoothstep(.45, .8, d.y)), s = max(dot(d, SUN), 0.); vec3 glow = mix(vec3(.95, .46, .40), vec3(3.4, 1.45, .55), pow(s, 2.)); return mix(c, glow, veil * mix(.45, .80, s));
}
`
/** What metal sees: the evening, the ground, and two large soft lamps a photographer would bring. */
export function surroundings(gl: T.WebGLRenderer) {
  const scene = new T.Scene(), ball = new T.Mesh(new T.SphereGeometry(10, 48, 32), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`varying vec3 vD;${skyGlsl}
float lamp(vec3 d, vec3 at, vec2 size, float soft) { at = normalize(at); vec3 r = normalize(cross(vec3(0., 1., 0.), at)), u = cross(at, r); float f = dot(d, at); vec2 p = vec2(dot(d, r), dot(d, u)) / max(f, 1e-3); vec2 q = smoothstep(size + soft, size - soft, abs(p)); return f > 0. ? q.x * q.y : 0.; }
void main() { vec3 d = normalize(vD); vec3 c = d.y > 0. ? airAt(d) : mix(airAt(vec3(d.x, 0., d.z)) * .55, vec3(.075, .052, .040), smoothstep(0., -.12, d.y));
  c = mix(c, vec3(1.04, 1., .95) * dot(c, vec3(.3, .55, .15)), .62 * smoothstep(.12, .6, d.y)); // straight up the sky is so blue that bare aluminium would look purple
  c += vec3(3.6, 3.3, 3.) * lamp(d, vec3(-.75, .62, .60), vec2(.36, .30), .10);
  c += vec3(1.5, 1.7, 2.1) * lamp(d, vec3(-.95, .10, .22), vec2(.07, .55), .05);
  c += vec3(3.4, 2.1, 1.2) * lamp(d, vec3(.98, .25, .12), vec2(.09, .50), .05);
  c += vec3(.55, .60, .72) * lamp(d, vec3(.25, .30, 1.), vec2(.50, .20), .25);
  gl_FragColor = vec4(c, 1.); }` }))
  scene.add(ball); const maker = new T.PMREMGenerator(gl), target = maker.fromScene(scene, 0, 0.1, 100); maker.dispose(); ball.geometry.dispose(); ball.material.dispose(); return target
}
