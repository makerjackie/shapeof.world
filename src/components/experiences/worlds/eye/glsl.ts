/** Pieces of shader that several of the pictures share. */
export const noise = /* glsl */ `
  float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float cloud(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float clouds(vec3 p) { return cloud(p) * .5 + cloud(p * 2.03 + 7.1) * .27 + cloud(p * 4.1 + 3.7) * .15 + cloud(p * 8.3 + 1.9) * .08; }
  vec3 bumps(vec3 p) { float e = .12, c = cloud(p); return vec3(cloud(p + vec3(e, 0, 0)) - c, cloud(p + vec3(0, e, 0)) - c, cloud(p + vec3(0, 0, e)) - c) / e; }
  float fifth(float x) { x = clamp(1. - x, 0., 1.); float y = x * x; return y * y * x; }
`
/**
 * The street outside, the same everywhere: mirrored in the cornea, upside down on the retina, and in the round window.
 * `wide` spans 96 degrees and `far` 30 degrees across, both drawn as a flat picture (straight lines stay straight).
 * Give the tangent of the direction: x to the right, y up.
 */
export const street = /* glsl */ `
  vec2 onWide(vec2 at) { return vec2(at.x / 1.1106, (at.y - .0699) / .7404) * .5 + .5; }
  vec2 onFar(vec2 at) { return vec2(at.x, at.y - .0559) / .26795 * .5 + .5; }
  float inside(vec2 uv, float soft) { vec2 d = min(uv, 1. - uv); return smoothstep(0., soft, d.x) * smoothstep(0., soft, d.y); }
`
export const film = /* glsl */ `
  vec3 develop(vec3 c) { c = max(c, 0.); vec3 a = c * (2.51 * c + .03), b = c * (2.43 * c + .59) + .14; return clamp(a / b, 0., 1.); }
  vec3 screen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
`
