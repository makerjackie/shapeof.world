/** Shader pieces shared by the Earth and the sky seen from the ground. */
export const NOISE = /* glsl */`
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`
/**
 * How much air lies towards the Sun, in scale heights: Schüler's approximation to
 * the Chapman function (GPU Pro 3, 2012). `X` is the planet's radius and `h` the
 * height, both in scale heights; `c` is the cosine of the Sun's angle from overhead.
 */
export const CHAPMAN = /* glsl */`
float chapman(float X, float h, float c) {
  float k = sqrt(X + h);
  if (c >= 0.) return k / (k * c + 1.) * exp(-h);
  float x0 = sqrt(1. - c * c) * (X + h), k0 = sqrt(x0);
  return 2. * k0 * exp(min(X - x0, 30.)) - k / (1. - k * c) * exp(-h);
}
`
export const FINISH = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`
