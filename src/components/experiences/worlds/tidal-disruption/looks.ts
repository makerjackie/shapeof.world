/** Shader pieces that several pictures share: the eye, noise and the colours of hot gas. */
export const NOISE = 96

/**
 * The picture is a stereographic one: a ball stays round wherever it stands in the picture. uTan is the tangent of a
 * quarter of the field of view. The frame turns with the star: hole at the origin, star on +x, the way it flies is +y.
 */
export const eyeGlsl = /* glsl */`
uniform vec3 uEye; uniform mat3 uCam; uniform vec2 uTan;
vec3 rayAt(vec2 at) { vec2 s = at * uTan; float k = dot(s, s); return uCam * vec3(2. * s, 1. - k) / (1. + k); }
`

/** Repeating noise, made slice by slice once. r: soft lumps, g: finer lumps, b: cells, a: ridges. */
export const NOISE_MAKE = /* glsl */`
uniform float uZ; out vec4 o; const float S = ${NOISE}.;
uvec3 h3(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(ivec3 c, int per, int seed) { c = ((c % per) + per) % per; return vec3(h3(uvec3(c + seed * 131))) / 4294967295.; }
float gn(vec3 p, int per, int seed) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float s = 0.;
  for (int k = 0; k < 8; k++) { ivec3 c = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 g = rnd(i + c, per, seed) * 2. - 1., d = f - vec3(c), w = mix(1. - u, u, vec3(c)); s += dot(normalize(g + 1e-4), d) * w.x * w.y * w.z; }
  return s;
}
float cells(vec3 p, int per, int seed) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float m = 9.; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec3 c = ivec3(x, y, z); vec3 d = vec3(c) + rnd(i + c, per, seed) - f; m = min(m, dot(d, d)); } return sqrt(m); }
float fbm(vec3 p, int per, int oct, int seed) { float a = .5, s = 0.; for (int k = 0; k < oct; k++) { s += a * gn(p * float(per), per, seed + k); per *= 2; a *= .52; } return s; }
void main() {
  vec3 p = vec3(gl_FragCoord.xy / S, uZ); float a = fbm(p, 4, 4, 1) * 1.25 + .5, b = fbm(p, 8, 4, 11) * 1.25 + .5, w = 1. - cells(p * 6., 6, 21) * .95; w = mix(w, 1. - cells(p * 12., 12, 22) * .95, .35);
  float r = 0., am = .55; int per = 5; for (int k = 0; k < 4; k++) { r += am * (1. - abs(gn(p * float(per), per, 31 + k)) * 2.6); per *= 2; am *= .5; }
  o = clamp(vec4(a, b, w, r * .95), 0., 1.);
}`

/** Glow of hot gas, from dull red to white. Chosen to be read easily: most of the real light is ultraviolet and X-rays. */
export const fireGlsl = /* glsl */`
vec3 fire(float t) { t = clamp(t, 0., 2.2); return vec3(1.90 * pow(t, 1.35), .80 * pow(t, 2.3), .17 * pow(t, 4.)); }
`
