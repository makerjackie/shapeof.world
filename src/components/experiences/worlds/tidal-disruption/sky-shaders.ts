/** The Milky Way behind the hole. The way of drawing it, with every star as its own bent image, is the one of the world black-hole-flyby; here the picture is a stereographic one. */
import { CLOSEST } from './lens'

/** Choices of taste, not physics. */
export const LOOK = { exposure: 1.15, stars: 1.15, starSize: .019, grain: .55, wobble: .5, point: .62 }
const LUT = /* glsl */`
#define LMIN ${CLOSEST}
uniform highp sampler2D uForward, uBack; uniform float uShadow, uLmax;
vec2 lut(highp sampler2D t, float x) { float n = float(textureSize(t, 0).x - 1); x = clamp(x, 0., n); int i = int(min(floor(x), n - 1.)); return mix(texelFetch(t, ivec2(i, 0), 0).xy, texelFetch(t, ivec2(i + 1, 0), 0).xy, x - float(i)); }
vec2 bend(float a) { return lut(uForward, (log(max(a - uShadow, 2e-6)) - LMIN) / (uLmax - LMIN) * float(textureSize(uForward, 0).x - 1)); }
vec2 unbend(float th) { return lut(uBack, (th + 3.14159265) / 6.2831853 * float(textureSize(uBack, 0).x - 1)); }
`
export const skyFS = /* glsl */`
in vec2 vP; out vec4 o; uniform sampler2D uSky, uCore, uFine; uniform mat3 uCam; uniform vec2 uTan; uniform vec3 uHole; uniform float uPx, uExposure, uWob, uGrain; uniform vec3 uPc, uPr, uPu; uniform vec2 uPh;
${LUT}
vec3 sky(vec3 d, vec3 gr, vec3 gt) {
  float c2 = max(d.x * d.x + d.y * d.y, 1e-7), cb = sqrt(c2); const float K = 2.2, AK = 1.5284440;
  float b = atan(d.z, cb) * 0.63661977 * K; vec2 uv = vec2(.5 - atan(d.y, d.x) * 0.15915494, .5 - .5 * log(b + sqrt(b * b + 1.)) / AK); float dv = -.5 / AK * 0.63661977 * K / sqrt(b * b + 1.) / cb;
  vec2 gx = vec2(-(d.x * gr.y - d.y * gr.x) / c2 * 0.15915494, gr.z * dv), gy = vec2(-(d.x * gt.y - d.y * gt.x) / c2 * 0.15915494, gt.z * dv); float z = dot(d, uPc), w = 0.; vec2 q = vec2(0.);
  if (z > .8) { q = vec2(dot(d, uPr), dot(d, uPu)) / z; vec2 e = (uPh - abs(q)) * 57.29578; w = smoothstep(.15, 2., min(e.x, e.y)); }
  vec3 col = vec3(0.);
  if (w < 1.) { const vec2 FS = vec2(21., 10.5); vec4 n = textureGrad(uFine, vec2(uv.x * FS.x, b / K * .5 * FS.y), vec2(gx.x * FS.x, gr.z / cb * .31830989 * FS.y), vec2(gy.x * FS.x, gt.z / cb * .31830989 * FS.y)); vec2 wob = (n.gb - .5) * vec2(1., -dv * cb * 6.2831853) * uWob; col = textureGrad(uSky, uv + wob, gx, gy).rgb; col *= mix(1., n.r * 4., uGrain); }
  if (w > 0.) { vec2 s = vec2(.5, -.5) / uPh, hx = (vec2(dot(gr, uPr), dot(gr, uPu)) - q * dot(gr, uPc)) / z * s, hy = (vec2(dot(gt, uPr), dot(gt, uPu)) - q * dot(gt, uPc)) / z * s; col = mix(col, textureGrad(uCore, q * s + .5, hx, hy).rgb, w); }
  return col;
}
void main() {
  vec2 s0 = vP * uTan; float k0 = dot(s0, s0); vec3 d = uCam * vec3(2. * s0, 1. - k0) / (1. + k0); float ca = dot(d, uHole); vec3 pr = d - ca * uHole; float sa = length(pr); vec3 e = pr / max(sa, 1e-7); float a = atan(sa, ca), px = uPx * 2. / (1. + k0); vec3 col = vec3(0.); float over = a - uShadow;
  if (over > -1.2 * px) {
    bool rim = over < 5. * px; int n = over < 3. * px ? 28 : rim ? 12 : over < 16. * px ? 4 : 1; float fn = float(n), wd = rim ? 2.4 : 1.;
    for (int i = 0; i < n; i++) { float x = (float(i) + .5) / fn - .5, ai = a + x * wd * px; if (ai <= uShadow) continue; vec2 t = bend(ai); float s = sin(t.x), c = cos(t.x); vec3 dir = c * uHole + s * e, gr = (c * e - s * uHole) * (t.y * px * wd / fn), gt = cross(uHole, e) * (s / max(sa, 1e-6) * px); col += sky(dir, gr, gt) * ((rim ? 2. - 4. * abs(x) : 1.) / fn); }
  }
  o = vec4(col * uExposure, 1.);
}`

export const starVS = (arc: 0 | 1) => /* glsl */`
#define ARC ${arc}
layout(location = 0) in vec2 aO; layout(location = 1) in vec4 aC; uniform mat3 uCam; uniform vec2 uTan, uRes; uniform vec3 uHole; uniform float uFocal, uImg, uGain, uSize, uPsf; flat out vec4 vA; flat out vec3 vB; flat out vec3 vC;
${LUT}
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vA = vec4(0.); vB = vec3(0.); vC = vec3(0.);
  vec3 s = vec3(aO, 1. - abs(aO.x) - abs(aO.y)); if (s.z < 0.) s.xy = (1. - abs(s.yx)) * vec2(s.x >= 0. ? 1. : -1., s.y >= 0. ? 1. : -1.); s = normalize(s);
  float ct = dot(s, uHole); vec3 pe = s - ct * uHole; float st = length(pe); vec3 e = pe / max(st, 1e-7); float th = atan(st, ct); vec2 A = unbend(uImg > 0. ? th : -th); float a = A.x, mr = A.y; if (uImg < 0.) e = -e;
  float sa = sin(a), ca = cos(a); vec3 p = ca * uHole + sa * e, q = p * uCam; float near = 1. + q.z; if (near < .3) return;
  float f = exp2(aC.a * 14. - 6.) * uGain, mt = sa / max(st, 1e-5), k = uFocal / 2005.; f *= k * k; vec2 sc = q.xy / near, lim = uTan * 1.12 + .02;
  vec3 R = (ca * e - sa * uHole) * uCam, T = cross(uHole, e) * uCam; vec2 jr = 2. * uFocal * (R.xy - sc * R.z) / near, jt = 2. * uFocal * (T.xy - sc * T.z) / near;
  float psf = uPsf * (1. + .16 * log2(1. + f * .25)), sr = length(vec2(uSize * mr, psf / uFocal)), sp = length(vec2(uSize / max(st, 1e-6), psf / uFocal / max(sa, 1e-3))), sp1 = min(sp, 2.5066), half_ = min(3.1 * sp, 3.14159265); bool arc = half_ > .05 && a < 1.2;
#if ARC
  if (!arc) return; vec2 u = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float pk = f * mr * mt / (6.2831853 * sr * sp1 * max(sa, 1e-4) * uFocal * uFocal); if (pk < .003) return;
  float ta = sa / ca, m = 3.2 * sr / (ca * ca), hw = (ta * sin(min(half_, 1.5707963)) + m) * 1.15; float x = u.x < 0. ? ta * cos(half_) - m * 1.6 : ta + m * 1.6; vec3 qq = normalize(uHole + e * x + cross(uHole, e) * (u.y * hw)) * uCam;
  vA = vec4(a, 1. / sr, 1. / sp, 1.); vB = e; vC = aC.rgb * pk; gl_Position = vec4(qq.xy / max(1. + qq.z, .05) / uTan, 0., 1.);
#else
  if (arc || any(greaterThan(abs(sc), lim))) return; vec2 r1 = jr * mr * uSize, t1 = jt * mt * uSize;
  float c00 = r1.x * r1.x + t1.x * t1.x + psf * psf, c11 = r1.y * r1.y + t1.y * t1.y + psf * psf, c01 = r1.x * r1.y + t1.x * t1.y, det = max(c00 * c11 - c01 * c01, 1e-4), tr = .5 * (c00 + c11), l1 = tr + sqrt(max(tr * tr - det, 0.)), pk = f * mr * mt / (6.2831853 * sqrt(det)); if (pk < .004) return;
  float h = min(3.2, sqrt(2. * log(pk / .0015))) * sqrt(l1) + .5; gl_PointSize = 2. * h; vA = vec4(vec3(c11, -c01, c00) / det, h); vC = aC.rgb * pk; gl_Position = vec4(sc / uTan, 0., 1.);
#endif
}`
export const starFS = (arc: 0 | 1) => /* glsl */`
#define ARC ${arc}
flat in vec4 vA; flat in vec3 vB; flat in vec3 vC; out vec4 o; uniform vec3 uHole; uniform mat3 uCam; uniform vec2 uTan, uRes;
void main() {
#if ARC
  vec2 s0 = (gl_FragCoord.xy / uRes * 2. - 1.) * uTan; float k = dot(s0, s0); vec3 d = uCam * vec3(2. * s0, 1. - k) / (1. + k); float c = dot(d, uHole); vec3 p = d - c * uHole; float s = length(p); p /= max(s, 1e-6); float x = (atan(s, c) - vA.x) * vA.y, y = length(p - vB) * vA.z, g = exp(-.5 * (x * x + y * y));
#else
  vec2 p = (gl_PointCoord * 2. - 1.) * vec2(vA.w, -vA.w); float g = exp(-.5 * (vA.x * p.x * p.x + 2. * vA.y * p.x * p.y + vA.z * p.y * p.y));
#endif
  o = vec4(vC * g, 1.);
}`
