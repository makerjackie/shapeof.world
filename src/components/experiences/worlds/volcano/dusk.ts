/** One blue hour, shared by every view. The sun is just gone for the ground, but still shines high up. Kilometres; y is up. */
import * as T from 'three'

/** Where the last light comes from: behind the mountain, to the right. */
export const SUN = new T.Vector3(0.86, 0.045, -0.5).normalize()
export const skyGlsl = /* glsl */`
const vec3 SUN = vec3(${SUN.x.toFixed(5)}, ${SUN.y.toFixed(5)}, ${SUN.z.toFixed(5)});
float skyHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float skyNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(skyHash(i), skyHash(i + vec2(1., 0.)), f.x), mix(skyHash(i + vec2(0., 1.)), skyHash(i + 1.), f.x), f.y); }
vec3 skyClear(vec3 d) {
  float up = max(d.y, 0.), near = clamp(dot(normalize(d.xz + 1e-5), normalize(SUN.xz)) * .5 + .5, 0., 1.), n3 = near * near * near;
  vec3 low = mix(vec3(.075, .092, .190), vec3(1.15, .36, .10), n3), band = mix(vec3(.112, .098, .205), vec3(.60, .20, .13), n3), mid = mix(vec3(.026, .052, .142), vec3(.098, .088, .190), near * near), high = vec3(.006, .015, .052);
  vec3 c = mix(low, band, smoothstep(0., .07, up)); c = mix(c, mid, smoothstep(.04, .26, up)); return mix(c, high, smoothstep(.16, .85, up));
}
/** With far hills, thin cloud and the first stars. */
vec3 skyFull(vec3 d, float time) {
  vec3 c = skyClear(d); float a = atan(d.x, -d.z), near = clamp(dot(normalize(d.xz + 1e-5), normalize(SUN.xz)) * .5 + .5, 0., 1.);
  if (d.y > .012) { vec2 p = d.xz / (d.y + .07); p = mat2(.8, -.6, .6, .8) * p * vec2(.5, 1.6); float n = skyNoise(p * 1.3 + 3.) * .5 + skyNoise(p * vec2(3.1, 5.)) * .3 + skyNoise(p * vec2(7., 13.)) * .2; float thin = smoothstep(.52, .88, n) * smoothstep(.01, .08, d.y) * smoothstep(.62, .2, d.y);
    c = mix(c, mix(vec3(.075, .080, .165), vec3(1.25, .36, .16), near * near * near), thin * .62);
    vec2 s = vec2(a * 210., d.y * 230.), g = floor(s); float h = skyHash(g); vec2 at = fract(s) - .5 - (vec2(skyHash(g + 7.), skyHash(g + 19.)) - .5) * .7; c += vec3(.75, .85, 1.) * smoothstep(.985, 1., h) * smoothstep(.16, .02, length(at)) * smoothstep(.16, .6, d.y) * (.55 + .45 * sin(time * (2. + h * 300.) + h * 900.)) * .9; }
  for (int k = 0; k < 3; k++) { float f = float(k), ridge = (.036 - f * .010) * (.45 + .9 * skyNoise(vec2(a * (3.1 + f * 1.7) + f * 9., 1.))) + .007 * skyNoise(vec2(a * (17. + f * 9.), 4. + f)) + .0025 * skyNoise(vec2(a * 71., 8.)) - f * .001;
    vec3 far = mix(skyClear(vec3(d.x, .02, d.z)), vec3(.016, .026, .058), .55 + f * .17); c = mix(c, far, smoothstep(.0009, -.0009, d.y - ridge)); }
  return c;
}
/** How much of the last sunlight reaches this height: the shadow of the Earth is climbing. */
float sunHeight(float y) { return smoothstep(3.6, 8.6, y); }
const vec3 SUNLIGHT = vec3(2.7, .86, .34);`
