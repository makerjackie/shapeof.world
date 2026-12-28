/** Everything that shines by itself: the star, its two rivers, and the ring and disc round the hole. */
import { pathsGlsl } from './lens'
import { eyeGlsl, fireGlsl } from './looks'
import { BLOCKS, SPAN } from './stream-index'

/** Side of the plan of the rivers, in texels. */
export const PLAN = 384
const mapGlsl = /* glsl */`
uniform sampler2D uStream; uniform float uWide;
/** Places near the star are stored finer than those far away. */
vec4 stream(vec2 p) { return texture(uStream, asinh(p * .5) / asinh(uWide * .5) * .5 + .5); }
`
/** The rivers seen from above: for every place the distance to the nearer one, its width there, how far along it is (below zero on the outer one), and the distance once more with a sign for left and right. */
export const STREAM = /* glsl */`
in vec2 vP; out vec4 o; uniform sampler2D uLines; uniform float uWide;
void main() {
  vec2 p = sinh(vP * asinh(uWide * .5)) * 2.; float best = 1e9; o = vec4(99., .001, 0., 99.);
  for (int k = 0; k < 2; k++) {
    for (int group = 0; group < ${BLOCKS}; group++) {
      // The enlarged box contains all of its tapered segments. The distance
      // along either axis is a lower bound even when the sample is inside.
      vec4 box = texelFetch(uLines, ivec2(group + k * ${BLOCKS}, 2), 0);
      vec2 bound = max(box.xy - p, p - box.zw);
      if (max(bound.x, bound.y) >= best) continue;
      int first = group * ${SPAN};
      vec4 a = texelFetch(uLines, ivec2(first, k), 0);
      for (int i = 1; i <= ${SPAN}; i++) {
        vec4 b = texelFetch(uLines, ivec2(first + i, k), 0);
        vec2 e = b.xy - a.xy, q = p - a.xy;
        float l = max(length(e), 1e-4), t = clamp(dot(q, e) / (l * l), 0., 1.);
        float wide = mix(a.z, b.z, t), d = length(q - e * t), far = d - wide;
        if (far < best) {
          best = far;
          o = vec4(d, wide, (a.w + l * t) * (k == 0 ? 1. : -1.), e.x * q.y - e.y * q.x < 0. ? -d : d);
        }
        a = b;
      }
    }
  }
}`

/** Size of the map of the disc: once round, and outwards from 2.2 to 16 radii of the hole in equal steps of size. */
export const DISC: [number, number] = [1024, 384]
const polarGlsl = /* glsl */`const float L0 = .7884573603642703, L1 = 2.772588722239781;`
/** The gas of the disc on that map. r: broad swells, g: banks of cloud, b: grooves, all round one half. It is wound up by its own turning; before it is wound too tight a fresh one takes over. Made the same way as the disc of black-hole-flyby. */
export const DISC_MAP = /* glsl */`
in vec2 vP; out vec4 o; uniform sampler3D uNoise; uniform float uTime; ${polarGlsl}
const float TAU = 6.2831853, CYCLE = 70.;
vec4 layer(float phi, float l, float r, float seed) {
  vec3 q = vec3(phi, l, seed * 5.1), sd = vec3(.37, .61, .23) * seed;
  float wx = sin(2. * q.x + 4.7 * q.y + q.z) * .40 + sin(5. * q.x - 7.9 * q.y + q.z * 1.7) * .32 + sin(11. * q.x + 13. * q.y + q.z * 2.3) * .17, wy = sin(3. * q.x - 5.3 * q.y + q.z * 1.3) * .45 + sin(7. * q.x + 11. * q.y + q.z * .7) * .33, l2 = l + wx * .045, f = phi / TAU + wy * .012;
  vec4 A = textureLod(uNoise, vec3(f * 2., l2 * 1.5, .37) + sd, 0.), B = textureLod(uNoise, vec3(f * 3., l2 * 4.9, .71) + sd, 0.), C = textureLod(uNoise, vec3(f * 3., l2 * 13., .53) + sd, 1.), D = textureLod(uNoise, vec3(f * 2., l2 * 19., .19) + sd, 1.6);
  // Continuous in azimuth, so neither a meridian nor an arbitrary seam
  // appears as the pattern winds at the local angular velocity.
  float wave = 2. * phi + 6.2 * l2 + 1.7 * (B.x - .5) + q.z;
  float ridges = pow(max(0., .5 + .5 * cos(wave)), 7.);
  float wake = .55 * (ridges - .21) + .38 * (C.z - .5) + .31 * (A.y - .5);
  return vec4(A.x * .55 + A.w * .45, B.x * .5 + B.w * .5, mix((D.y * .6 + D.w * .4 - .5) * 1.2 + .5, C.y * .5 + C.w * .5, smoothstep(5., 10., r)), .5 + wake);
}
void main() {
  vec2 uv = vP * .5 + .5; float phi = uv.x * TAU, l = mix(L0, L1, uv.y), r = exp(l), om = sqrt(.5 / (r * r * r)); vec4 sum = vec4(0.); float ww = 0.;
  for (int i = 0; i < 2; i++) { float c = uTime / CYCLE + float(i) * .5, k = floor(c), t = (c - k) * CYCLE, w = 1. - abs(2. * (c - k) - 1.); w = w * w * (3. - 2. * w); sum += (layer(phi - om * (t + CYCLE * .35), l, r, mod(k, 64.) * 1.7 + float(i) * .5 + 3.) - .5) * w; ww += w * w; }
  o = clamp(sum / sqrt(ww) + .5, 0., 1.);
}`

export const MATTER = /* glsl */`
in vec2 vP; out vec4 o;
uniform sampler3D uNoise; uniform sampler2D uSun; uniform float uTime, uHole, uPixel, uSeed;
uniform vec3 uAxes; uniform float uTide, uShear, uStar, uSpill;                 // the star: size of its room, how full it is, whether it is there
uniform vec2 uEnds; uniform float uGap;   // how much of the ring behind the star is still empty, as an angle
uniform float uRing, uRingWide, uRingLight, uDisc, uDiscIn, uDiscOut, uTurn; uniform sampler2D uMap; ${polarGlsl}
uniform vec3 uFrom; uniform float uRiver;                 // the eye as seen from the star; how much of the rivers is drawn, the rest is the ring's
${eyeGlsl}${fireGlsl}${pathsGlsl}${mapGlsl}
const float PI = 3.14159265, TAU = 6.2831853;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

/* ---------- the star ---------- */
// The inner root of the Hill surface along a direction, in units of the
// side radius. At the Roche limit the two saddles are 1.5 radii out.
float surfaceRadius(vec3 e) {
  float f = (.5 * e.x * e.x - e.z * e.z / 6.) * ((8. / 27.) * uTide);
  float s = 1.;
  for (int i = 0; i < 5; i++) s += (1. + f * s * s * s - s) / max(1. - 3. * f * s * s, .035);
  return s;
}
// The inner tip leads the core, the outer tip trails it. Match this displacement
// to the first parcels so the gas is continuous through the necks of the star.
vec3 local(vec3 p) {
  float x = clamp(p.x / (1.35 * uAxes.x), -1.15, 1.15);
  p.y += uShear * x * x * x;
  return p / uAxes;
}
float star(vec3 p, out vec3 n) {
  vec3 q = local(p);
  float r = max(length(q), .0001);
  vec3 e = q / r;
  // Most samples never get near the photosphere.
  if (length(p) > uAxes.x * 1.65 + uShear * 1.6) { n = e; return length(p) - uAxes.x * 1.55 - uShear * 1.6; }
  float x = clamp(q.x / 1.35, -1.15, 1.15);
  float slope = uShear * 3. * x * x / (1.35 * uAxes.x);
  if (r > 1.7) { n = e; return (r - 1.5) * uAxes.y / (1. + .8 * slope); }
  float s = surfaceRadius(e);
  n = normalize((e - vec3(e.x, 0., -e.z / 3.) * ((8. / 27.) * uTide * s * s * s)) / uAxes);
  n = normalize(vec3(n.x + n.y * slope, n.yz));
  return (r - s) * uAxes.y / (1. + .8 * slope);
}
// Only the ends feed the streams. Widen their feet just inside the photosphere.
float river(vec3 p, out vec4 s) {
  s = stream(p.xy);
  float x = abs(s.z) / uAxes.x, tip = mix(1., smoothstep(.5, 1.13, x), uStar);
  s.y *= mix(.32, 1., tip) * (1. + .32 * (1. - smoothstep(1.2, 1.9, x)));
  return length(vec2(s.x, p.z)) - s.y + uAxes.y * .40 * (1. - tip);
}
/** The real face of the Sun, carried about slowly so that it boils. n: place on the ball. */
float sun(vec3 n, float lod) {
  vec4 a = textureLod(uNoise, n * .42 + vec3(0., 0., uTime * .010), 0.), b = textureLod(uNoise, n * .42 + 31.7 - vec3(0., uTime * .010, 0.), 0.); vec3 way = (vec3(a.r, a.g, b.r) - .5) * 1.6; float heat = 0.;
  for (int i = 0; i < 2; i++) { float c = uTime * .11 + float(i) * .5, f = fract(c); vec3 m = normalize(n + way * (f - .5) * .17); vec2 uv = vec2(atan(m.y, m.x) / TAU + .37, .5 - asin(clamp(m.z, -1., 1.)) / PI); heat += textureLod(uSun, uv, lod).r * (1. - abs(2. * f - 1.)); }
  return heat;
}
vec3 surface(vec3 p, vec3 N, vec3 d, float lod) {
  vec3 q = local(p), n = normalize(q);
  float mu = clamp(dot(N, -d), 0., 1.), side = abs(q.x), pulled = smoothstep(.55, 1.28, side) * uSpill;
  float map = sun(n, lod), fine = textureLod(uNoise, n * 2.1 + vec3(0., 0., uTime * .03), 0.).a, grain = textureLod(uNoise, n * 5.3 - vec3(uTime * .045, 0., 0.), 0.).g;
  // Towards the two tips the skin is already sliding away.
  vec2 k = q.yz + (vec2(fine, grain) - .5) * .16; float lane = textureLod(uNoise, vec3(k * .8, side * .20 - uTime * .035), 0.).a, thread = textureLod(uNoise, vec3(k * 2.4, side * .46 - uTime * .08), 0.).a;
  float heat = .52 + (map - .335) * 3. + (fine - .55) * .30 + (grain - .5) * .26; heat = mix(heat, .66 + (lane - .55) * 1.1 + (thread - .55) * .7, pulled * .55) + pulled * .22; heat = clamp(heat, .12, 1.9);
  return fire(heat * (.66 + .40 * mu)) * (.45 + .84 * pow(mu, .6)) + vec3(1.05, .16, .02) * pow(clamp(1. - mu, 0., 1.), 3.) * .75;
}

/* ---------- the rivers ---------- */
/** Gas that runs in twisted ropes of threads. x: place across the river as a share of its width. Returns how dense it is; heat comes along. */
float strands(vec3 p, vec4 s, float lod, out float heat) {
  float w = max(s.y, .012), flow = uTime * .22 * sign(s.z), along = s.z * 1.45; vec2 x = vec2(s.w, p.z) / w; float edge = length(x);
  vec4 A = textureLod(uNoise, vec3(x * .16, along * .050 - flow * .22), lod); x += (A.rg - .5) * vec2(1.25, .85); float d = 0.;
  for (int k = 0; k < 3; k++) { float a = 2.094 * float(k) + along * .34 - flow * .5 + (A.b - .5) * 3.; vec2 c = x - (.40 + .22 * sin(along * .23 + float(k) * 1.9)) * vec2(cos(a), sin(a)); d += exp(-dot(c, c) * 7.) * (.75 + .5 * sin(along * .41 + float(k) * 2.4 - flow)); }
  d = d * .95 + .34 * exp(-dot(x, x) * 1.5);
  vec4 B = textureLod(uNoise, vec3(x * .36 + (A.gb - .5) * .3, along * .085 - flow * .55) + .37, lod), C = textureLod(uNoise, vec3(x * .95 + (B.rg - .5) * .42, along * .21 - flow * 1.2) + .71, lod);
  float rope = smoothstep(.34, .92, B.a), hair = smoothstep(.30, .95, C.a), thick = d * (.05 + 1.75 * rope * rope + .75 * hair * rope + .22 * hair) - .16 * (1. - rope); thick *= (1. - smoothstep(.95, 1.55, length(x)));
  // Loose tufts at the rim, a few white-hot threads in the middle, dull red outside.
  thick -= smoothstep(.45, 1.25, edge) * (.34 - .30 * C.a) * (1.2 - rope); heat = .20 + .22 * d + .62 * rope * rope * d + .62 * hair * rope * mix(1., .3, smoothstep(.2, .9, edge)); heat *= mix(1.08, .62, smoothstep(.20, 1.15, edge)); return max(thick, 0.);
}

/* ---------- ring and disc ---------- */
vec3 black(float T) { vec3 c = vec3(36.7, 54.9, 115.8) / (exp(min(vec3(23587., 26160., 30942.) / max(T, 300.), 60.)) - 1.); return c / dot(c, vec3(.2126, .7152, .0722)); }
/** Light of the gas that goes round the hole, with its bending. back: what still comes through. */
vec3 round_(vec3 d, float bn, out float back) {
  back = 1.; if (uDisc <= 0. && uRingLight <= .001) return vec3(0.);
  float R0 = length(uEye) / uHole; vec3 er = uEye / (R0 * uHole); float ca = -dot(d, er); vec3 et = d + er * ca; float sa = length(et); if (sa < 1e-5) return vec3(0.); et /= sa;
  float a = atan(sa, ca), row = rowOf(a), lean = length(vec2(er.z, et.z)); if (lean < 1e-5) return vec3(0.); float cross0 = atan(-er.z, et.z); if (cross0 < 0.) cross0 += PI; if (cross0 > PI) cross0 -= PI;
  vec3 L = cross(uEye / uHole, -d) / sqrt(1. - 1. / R0), light = vec3(0.); float out_ = (uRing + max(uEnds.x, uEnds.y) + uRingWide * 2.5) / uHole;
  for (int k = 0; k < 3; k++) {
    float at = cross0 + float(k) * PI; if (at > SWEEP - .1) break; float u = pathAt(row, at); if (u >= .999) break; if (u <= 0.) { u = pathAt(row, max(at - .35, 0.)); if (u <= 0.) break; u *= .3; }
    float r = 1. / u;
    // The disc is so thin that light just goes through it at one place.
    if (uDisc > 0. && r > 2.3 && r < uDiscOut * 1.06 && pathAt(row, at) > 0.) {
      vec3 e = cos(at) * er + sin(at) * et; float slope = (pathAt(row, at + .012) - u) / .012 / u, phi = atan(e.y, e.x), om = sqrt(.5 / (r * r * r)); vec3 way = -slope * e - sin(at) * er + cos(at) * et; float cz = max(abs(way.z) / length(way), .02);
      float g = sqrt(max(1. - 1.5 / r, .02)) / (1. - om * L.z) / sqrt(1. - 1. / R0), lod = max(log2(length(r * e - uEye / uHole) * uPixel / (.0052 * r) / sqrt(cz)), 0.);
      vec4 m = textureLod(uMap, vec2(phi / TAU, (log(r) - L0) / (L1 - L0)), lod); float heat = pow(max(1. - sqrt(2.6 / max(r, 2.61)), 0.) / (r * r * r), .25) / .2052, st = m.b - .5;
      float rough = (st * .9 + (m.r - .5) * .35), inner = smoothstep(uDiscIn * .97, uDiscIn * 1.12, r + rough * .5), outer = 1. - smoothstep(uDiscOut * .70, uDiscOut, r + (st * 5. + (m.r - .5) * 2.) * smoothstep(.55, 1., r / uDiscOut));
      float wake = m.a - .5;
      float T = 4400. * heat * (1. + st * .22 + (m.r - .48) * .18 + wake * .16);
      float a = (1. - exp(-(.3 + 2.2 * m.g + .35 * wake) * 1.46 / max(cz, .12))) * inner * outer;
      float density = clamp(.74 * exp(st * 4. + (m.g - .55) * .76 + (m.r - .45) * 1.3 + 1.55 * wake), .04, 4.);
      vec3 emission = black(T * g) * pow(T * g / 4400., 4.) * 1.94 * density;
      light += back * a * uDisc * emission * mix(1., .46, smoothstep(7., 13.6, r));
      back *= 1. - a * min(1., .48 + uDisc);
    }
    if (uRingLight <= .001) continue;
    float high = max(.30 / uHole, .55 * uPixel * length(r * (cos(at) * er + sin(at) * et) - uEye / uHole)); if (r > out_ * 3.) continue;
    float half_ = min(3. * high / (r * lean), .95), still = mix(.5, bn, .4); const int N = 16;
    // Most rays pass well inside or outside the ring.
    { float ua = pathAt(row, max(at - half_, 0.)), ub = pathAt(row, at + half_), lo = (uRing + min(min(uEnds.x, uEnds.y), 0.) - uRingWide * 2.6) / uHole, r1 = ua > 0. ? 1. / ua : 1e6, r2 = ub > 0. ? 1. / ub : 1e6; if (max(max(r1, r2), r) < lo || min(min(r1, r2), r) > out_) continue; }
    for (int i = 0; i < N; i++) {
      float f = at + half_ * (2. * (float(i) + still) / float(N) - 1.); if (f < 0.) continue; float v = pathAt(row, f); if (v <= 0. || v >= .999) continue; float q = 1. / v; if (q > out_ || q < 1.6) continue;
      vec3 e = cos(f) * er + sin(f) * et; float z = q * e.z, h0 = .30 / uHole, h = max(h0, .55 * uPixel * length(q * e - uEye / uHole)), body_ = exp(-.5 * z * z / (h * h)) * h0 / h; if (body_ < .002) continue;
      float slope = (pathAt(row, f + .012) - v) / .012 / v, step_ = q * sqrt(1. + slope * slope) * 2. * half_ / float(N), phi = atan(e.y, e.x), om = sqrt(.5 / (q * q * q)), rr = q * uHole, g = sqrt(max(1. - 1.5 / q, .05)) / (1. - om * L.z) / sqrt(1. - 1. / R0);
      // Where the star's own rivers are drawn, the ring leaves room for them, and it runs into them.
      float apart = length(q * uHole * e - vec3(uRing, 0., 0.));
      float clear_ = mix(1., smoothstep(uWide * .55, uWide, apart), uRiver);
      // Once the last gas has left the star, erase the gap and circularise
      // the streams together. Do not leave a notch at the zero meridian.
      if (phi < 0.) clear_ *= mix(1., smoothstep(uGap, uGap + .5, -phi), uRiver);
      float way = abs(phi);
      float join_ = mix(uEnds.y, uEnds.x, smoothstep(-.18, .18, phi));
      float R = uRing + join_ * uRiver * (1. - smoothstep(.25, 2.4, way));
      float width = mix(.22, 1., smoothstep(.25, 1.6, way));
      float x = (rr - R) / (mix(.64, width, uRiver) * uRingWide);
      vec4 n = textureLod(uNoise, vec3(phi / TAU * 3. - uTurn * om * 6., log(q) * 2.6, .3), 1.), m = textureLod(uNoise, vec3(phi / TAU * 7. - uTurn * om * 14., log(q) * 9., .7), 1.); float streak = .35 + 1.3 * n.a * (.4 + m.a);
      float amount = uRingLight * exp(-x * x) * clear_ * .16 * body_ * streak, k2 = 1. - exp(-amount * step_ / h0 * .5);
      light += back * k2 * fire(.52 + .36 * streak) * pow(g, 3.); back *= 1. - k2;
    }
    if (back < .02) break;
  }
  return light;
}

void main() {
  vec3 d = rayAt(vP), from = uFrom; float bn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uSeed), clear_ = 1.; vec3 light = vec3(0.);
  // The river and the star lie in a slab round the plane of the orbit.
  float top = max(uAxes.z * 1.15, 1.15), t0 = 0., t1 = uWide * 1.2 + length(from); if (abs(d.z) > 1e-4) { float a = (top - from.z) / d.z, b = (-top - from.z) / d.z; t0 = max(0., min(a, b)); t1 = min(t1, max(a, b)); } else if (abs(from.z) > top) t1 = -1.; if (uRiver <= .001 && uStar <= 0.) t1 = -1.;
  float t = t0; vec4 s; vec3 n; bool in_ = false, met = false;
  for (int i = 0; i < 140 && t < t1 && clear_ > .01; i++) {
    vec3 p = from + d * t; float ball = uStar > 0. && !met ? star(p, n) : 99.;
    // A star that is fading away lets the gas inside it show through.
    if (ball < .002 * uAxes.y) { light += clear_ * uStar * surface(p, n, d, max(0., log2(t * uPixel * 430. / uAxes.y))); clear_ *= 1. - uStar; if (uStar > .995) break; met = true; continue; }
    if (uRiver <= .001) { t += .70 * ball + .001; continue; }
    float gap = river(p, s), w = max(s.y, .02), soft = w * .55; ball *= .7;
    if (gap > soft) { t += max(min(gap - soft, ball), .012 * w) + .001 + t * .0004; in_ = false; continue; }
    if (!in_) { in_ = true; t += min(w * .07 * hash(gl_FragCoord.xy + uSeed * 97.), max(ball, 0.)); continue; }
    float heat, thick = strands(p, s, max(0., log2(t * uPixel * 18. / w)), heat) * smoothstep(.009, .092, s.y) * uRiver * (1. - smoothstep(uWide * .60, uWide * .98, length(p)));
    float ahead = min(w * .062, max(ball, .004 * uAxes.y)), k = 1. - exp(-thick * 4.0 * ahead / w);
    float edge = clamp(length(vec2(s.w,p.z)) / w, 0., 1.);
    light += clear_ * k * fire(heat * (1.09 - .37 * edge) + .12 * (1. - smoothstep(1., 4., abs(s.z)))); clear_ *= 1. - k; t += ahead;
  }
  // Thin hot gas round the star: a bright skin, a few tongues, and a wide faint glow.
  if (uStar > 0.) {
    vec3 q = from / uAxes, v = d / uAxes;
    float b = max(-dot(q, v) / dot(v, v), 0.);
    vec3 p = local(from + d * b);
    for (int i = 0; i < 2; i++) {
      float x = clamp(p.x / 1.35, -1.15, 1.15);
      vec3 tangent = v + vec3(0., v.x * uShear * 3. * x * x / (1.35 * uAxes.y), 0.);
      b -= dot(p, tangent) / dot(tangent, tangent);
      p = local(from + d * b);
    }
    vec3 e = p / max(length(p), .0001);
    float gap = max(length(p) - surfaceRadius(e), 0.);
    vec3 swirl = e * 1.15 + vec3(0., 0., uTime * .010);
    vec4 a = textureLod(uNoise, swirl, 0.);
    vec3 outward = e * (2.9 + .38 * gap) + a.grb * .13;
    float f = textureLod(uNoise, outward + vec3(gap * .45, uTime * .014, gap * .27), .4).a;
    float tongue = smoothstep(.51, .84, a.r) * smoothstep(.39, .89, f);
    float rim = (.87 + .66 * f) * exp(-gap * 39.) + 2.6 * tongue * exp(-gap * 9.);
    light += clear_ * uStar * (vec3(1.34, .26, .04) * rim + vec3(1., .32, .078) * (.093 * exp(-gap * 2.9) + .012 * exp(-gap * .97)));
  }
  float back; vec3 far = round_(d, bn, back); light += clear_ * far; clear_ *= back;
  o = vec4(min(light, 60.), clear_);
}`
