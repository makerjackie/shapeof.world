/**
 * Shared GLSL snippets: hashes, value noise and fBm. Plain functions, no uniforms, so they can
 * be pasted into any shader (three.js materials, raw shaders and texture bakes).
 */

export const NOISE_GLSL = /* glsl */ `
float rlHash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float rlHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float rlHash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 rlHash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float rlNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = rlHash12(i);
  float b = rlHash12(i + vec2(1.0, 0.0));
  float c = rlHash12(i + vec2(0.0, 1.0));
  float d = rlHash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float rlNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = rlHash13(i);
  float n100 = rlHash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = rlHash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = rlHash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = rlHash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = rlHash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = rlHash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = rlHash13(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z);
}
float rlFbm2(vec2 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= octaves) break;
    sum += amp * rlNoise2(p);
    norm += amp;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.13;
    amp *= 0.5;
  }
  return sum / norm;
}
float rlFbm3(vec3 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    sum += amp * rlNoise3(p);
    norm += amp;
    p = p * 2.03 + vec3(11.7, 3.1, 7.9);
    amp *= 0.5;
  }
  return sum / norm;
}
`
