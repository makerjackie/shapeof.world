/** Draws a six-sided column of clear ice. The faces are flat, so every ray is followed exactly, bounce by bounce, until it leaves. */
import * as T from 'three'
import type { Pose } from './ice'
import { SKY } from './light'
import { Fill, over } from './stage'

export type Column = { wide: number; long: number; /** How deep the ends are hollow, 0 to 1. */ hollow: number; x?: number; y?: number; z?: number }

export class Prism {
  readonly uniforms: Record<string, T.IUniform> = {
    uTurn: { value: new T.Matrix3() }, uEye: { value: new T.Vector3() }, uLens: { value: new T.Vector2() }, uMiddle: { value: new T.Vector2() }, uSun: { value: new T.Vector3(0.12, -0.06, -1).normalize() }, uDusk: { value: 1 },
    uWide: { value: 0.1 }, uLong: { value: 0.5 }, uHollow: { value: 0.6 }, uPlace: { value: new T.Vector3() }, uShow: { value: 1 }, uFrame: { value: new T.Vector4() },
  }
  private fill: Fill
  constructor(bounces: number) {
    this.fill = new Fill(/* glsl */`#define BOUNCES ${bounces}
${SKY}
uniform mat3 uTurn; uniform vec3 uEye, uPlace; uniform vec2 uLens, uMiddle; uniform float uWide, uLong, uHollow, uShow; varying vec2 vUv;
const vec2 S0 = vec2(.8660254, .5), S1 = vec2(0., 1.), S2 = vec2(-.8660254, .5);
float mirror(float c) { return .0181 + .9819 * pow(clamp(1. - c, 0., 1.), 5.); }
void slab(float pn, float dn, float a, vec3 n, inout float t0, inout float t1, inout vec3 n0, inout vec3 n1) {
  float s = dn < 0. ? -1. : 1.; dn = abs(dn) < 1e-5 ? s * 1e-5 : dn; float a0 = (-s * a - pn) / dn, a1 = (s * a - pn) / dn;
  if (a0 > t0) { t0 = a0; n0 = -s * n; } if (a1 < t1) { t1 = a1; n1 = s * n; }
}
void prism(vec3 o, vec3 d, out float t0, out float t1, out vec3 n0, out vec3 n1) {
  float a = uWide * .8660254; t0 = -1e6; t1 = 1e6; n0 = n1 = vec3(0., 0., 1.);
  slab(dot(o.xy, S0), dot(d.xy, S0), a, vec3(S0, 0.), t0, t1, n0, n1); slab(dot(o.xy, S1), dot(d.xy, S1), a, vec3(S1, 0.), t0, t1, n0, n1); slab(dot(o.xy, S2), dot(d.xy, S2), a, vec3(S2, 0.), t0, t1, n0, n1); slab(o.z, d.z, uLong, vec3(0., 0., 1.), t0, t1, n0, n1);
}
/** The hollow in one end: a six-sided funnel with its point inside the column. */
void funnel(vec3 o, vec3 d, float end, out float t0, out float t1, out vec3 n0, out vec3 n1) {
  o.z *= end; d.z *= end; float deep = uLong * uHollow, tip = uLong - deep, k = uWide * .8660254 * .8 / max(deep, 1e-4); t0 = -1e6; t1 = 1e6; n0 = n1 = vec3(0., 0., 1.);
  for (int i = 0; i < 6; i++) {
    float a = 1.0471976 * float(i) + .5235988; vec3 n = vec3(cos(a), sin(a), -k); float dn = dot(d, n), pn = dot(o, n) + k * tip, t = -pn / (abs(dn) < 1e-6 ? 1e-6 : dn);
    if (dn < 0.) { if (t > t0) { t0 = t; n0 = n; } } else if (t < t1) { t1 = t; n1 = n; }
  }
  float t = (uLong - o.z) / (abs(d.z) < 1e-6 ? 1e-6 : d.z); if (d.z < 0.) { if (t > t0) { t0 = t; n0 = vec3(0., 0., 1.); } } else if (t < t1) { t1 = t; n1 = vec3(0., 0., 1.); }
  n0 = normalize(n0) * vec3(1., 1., end); n1 = normalize(n1) * vec3(1., 1., end);
}
vec3 around(vec3 d) { vec3 w = uTurn * d; return sky(w) + sun(w, .05); }
void main() {
  vec2 s = (vUv * 2. - 1. - uMiddle) * uLens; vec3 rd = normalize(vec3(s, -1.)) * uTurn, ro = uEye * uTurn - uPlace, n, m; float t0, t1, c0, c1; vec3 k0, k1;
  prism(ro, rd, t0, t1, n, m); float path = t1 - t0, cover = clamp(path / max(fwidth(path), 1e-5), 0., 1.); if (cover <= 0.) discard;
  vec3 p = ro + rd * t0, light = vec3(0.), d; float keep = 1.;
  if (uHollow > .02 && abs(n.z) > .5) { float e = n.z; funnel(p - rd * 1e-4, rd, e, c0, c1, k0, k1); if (c0 < 2e-3 && c1 > max(c0, 0.)) { p += rd * c1; n = -k1; if (dot(n, rd) > 0.) n = -n; } }
  float f = mirror(clamp(-dot(rd, n), 0., 1.)); light += f * around(reflect(rd, n)); keep = 1. - f; d = refract(rd, n, 1. / 1.31);
  for (int k = 0; k < BOUNCES; k++) {
    vec3 q = p + d * 1e-4; prism(q, d, t0, t1, n, m); float t = max(t1, 0.); vec3 wall = -m; bool out_ = true;
    if (uHollow > .02) for (int e = 0; e < 2; e++) { funnel(q, d, e == 0 ? 1. : -1., c0, c1, k0, k1); if (c0 > 1e-4 && c0 < c1 && c0 < t) { t = c0; wall = k0; out_ = false; } }
    p = q + d * t; if (dot(wall, d) > 0.) wall = -wall;
    vec3 o = refract(d, wall, 1.31);
    if (dot(o, o) > .01) { f = mirror(clamp(-dot(o, wall), 0., 1.)); vec3 o2 = refract(d, wall, 1.325); if (dot(o2, o2) < .01) o2 = o; vec3 a = around(o), b = around(o2); light += keep * (1. - f) * vec3(a.r, mix(a.g, b.g, .5), b.b) * (out_ ? 1. : .86); keep *= f; if (keep < .03) break; }
    d = reflect(d, wall);
  }
  light += keep * sky(uTurn * d) * .4;
  gl_FragColor = vec4(min(light, vec3(40.)), 1.) * cover * uShow;
}`, this.uniforms, { ...over, vertexShader: 'uniform vec4 uFrame; varying vec2 vUv; void main() { vec2 p = mix(uFrame.xy, uFrame.zw, clamp(position.xy, 0., 1.)); vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }' })
    // Two triangles over just the part of the picture it covers.
    this.fill.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3))
  }
  draw(gl: T.WebGLRenderer, c: Column, pose: Pose, lens: T.Vector2, show = 1) {
    const u = this.uniforms, m = pose.turn.elements, x = c.x ?? 0, y = c.y ?? 0, z = c.z ?? 0; let [x0, y0, x1, y1] = [9, 9, -9, -9]
    for (let k = 0; k < 12; k++) {
      const a = ((k % 6) * Math.PI) / 3, p = [x + Math.cos(a) * c.wide, y + Math.sin(a) * c.wide, z + (k < 6 ? -1 : 1) * c.long], vx = m[0] * p[0] + m[3] * p[1] + m[6] * p[2], vy = m[1] * p[0] + m[4] * p[1] + m[7] * p[2], vz = pose.away - (m[2] * p[0] + m[5] * p[1] + m[8] * p[2]); if (vz < 0.05) continue
      const sx = vx / vz / lens.x + pose.x, sy = vy / vz / lens.y + pose.y; x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy)
    }
    if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return
    u.uFrame.value.set(Math.max(-1, x0 - 0.01), Math.max(-1, y0 - 0.01), Math.min(1, x1 + 0.01), Math.min(1, y1 + 0.01))
    u.uTurn.value.copy(pose.turn); u.uEye.value.set(0, 0, pose.away); u.uLens.value.copy(lens); u.uMiddle.value.set(pose.x, pose.y); u.uWide.value = c.wide; u.uLong.value = c.long; u.uHollow.value = c.hollow; u.uPlace.value.set(x, y, z); u.uShow.value = show; this.fill.draw(gl)
  }
  warm(gl: T.WebGLRenderer) { this.fill.warm(gl) }
  dispose() { this.fill.dispose() }
}
