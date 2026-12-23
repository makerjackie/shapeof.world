/** Shader pieces shared by the acts. */

/** Share of a Sun of radius 1 left visible by a Moon of radius r whose centre is d away, with the Sun's darker edge. */
export const SUNLIGHT = /* glsl */`
float hiddenShare(float d, float r) {
  if (d >= 1. + r) return 0.;
  if (d <= abs(1. - r)) return min(1., r * r);
  float a = acos(clamp((d * d + 1. - r * r) / (2. * d), -1., 1.)), b = acos(clamp((d * d + r * r - 1.) / (2. * d * r), -1., 1.));
  return (a - sin(a) * cos(a) + r * r * (b - sin(b) * cos(b))) / 3.14159265;
}
float sunShare(float d, float r) { float f = 1. - hiddenShare(d, r); return f * mix(.62, 1., smoothstep(0., .6, f)); }
`

export const NOISE = /* glsl */`
float hash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
`
