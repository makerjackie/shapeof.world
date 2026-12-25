/** The star that still holds together, the sky, and the hole that bends the light of both. */
import { bendGlsl } from './bend'
import { eyeGlsl, fireGlsl, noiseGlsl } from './looks'
import { outlineGlsl } from './tide'

export const SPACE = /* glsl */`
in vec2 vUv; out vec4 o; uniform vec3 uHole; uniform float uRs, uTime, uTop, uSpill, uStar, uBorn, uBare, uPixel, uWhirl, uSky; uniform vec2 uSize;
${eyeGlsl}${bendGlsl}${outlineGlsl}${noiseGlsl}${fireGlsl}
/** Points of light, a fixed size on the sky, so that the hole can stretch them into arcs. */
vec3 points(vec3 d, float cells, float least, float size, float seed) {
  vec3 a = abs(d); vec2 uv; float face; if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; face = d.x > 0. ? 1. : 2.; } else if (a.y > a.z) { uv = d.zx / a.y; face = d.y > 0. ? 3. : 4.; } else { uv = d.xy / a.z; face = d.z > 0. ? 5. : 6.; }
  vec2 g = uv * cells, cell = floor(g); vec2 id = cell + face * 71.3 + seed; float k = hash(id); if (k < least) return vec3(0.);
  k = (k - least) / (1. - least); vec2 q = g - cell - .5 - (vec2(hash(id + 53.), hash(id + 71.)) - .5) * .7; float w = size * (.7 + .4 * k), s = dot(q, q) / (w * w * cells * cells);
  return mix(vec3(.50, .70, 1.), vec3(1., .82, .58), hash(id + 1.3)) * (exp(-s) + .07 * exp(-s * .09)) * (.25 + 2.7 * k * k * k);
}
vec3 sky(vec3 d) {
  float px = max(uPixel, .00055); vec3 s = points(d, 26., .955, px * 1.5, 3.) * 2.6 + points(d, 74., .93, px * 1.05, 17.) * 1.1 + points(d, 190., .90, px * .85, 31.) * .55;
  float cloud = fb3(d * 5.1), f = fb3(d * 9. + cloud * 2.24 + vec3(11., 12., 1.)), g = fb(d * 22. + f * 3.), away = dot(d, normalize(vec3(.42, .86, .28))) + .36 * (cloud - .5), band = exp(-away * away * 9.);
  float lanes = smoothstep(.40, .72, fb3(d * 13. + g * 1.4)) * exp(-away * away * 46.);
  vec3 dust = mix(vec3(.030, .060, .125), vec3(.20, .115, .085), smoothstep(.40, .70, cloud));
  vec3 c = s * (.42 + .75 * band) + vec3(.0016, .0028, .0062) + dust * (.16 + 1.5 * band) * pow(smoothstep(.28, .86, f), 2.) * smoothstep(.22, .70, g) * (1. - .72 * lanes);
  return (c + vec3(.035, .030, .030) * band * smoothstep(.45, .8, g) * (1. - lanes)) * uSky;
}
/** The boiling surface. n: place on the star; z: 1 where we look straight at it, 0 at its edge. */
vec3 surface(vec3 n, float z, float r) {
  float t = uTime, a = t * .05; vec3 m = n; m.xz = vec2(n.x * cos(a) - n.z * sin(a), n.x * sin(a) + n.z * cos(a)); vec3 p = m * 6.2, drift = vec3(.085, -.14, .075) * t;
  vec3 w = vec3(fb3(p + drift), fb3(p.zxy + 31. - drift), fb3(p.yzx + 79. + drift.yzx)) - .5; float c = fb3(p * 1.8 + w * 3.1 + drift), f = fb(p * 7.2 + 8. * w + 3. * c + drift * 1.84), cell = fb(m * 118. + w * 24. + t * .07);
  // Towards the hole the gas already streams.
  float mu = dot(n, uLean), pulled = smoothstep(.30, .97, mu) * uSpill; if (pulled > 0.) { vec3 e = normalize(n - uLean * mu + 1e-4); float x = acos(clamp(mu, -1., 1.)); vec3 k = e * 7. + uLean * (x * 2.2 + t * .9) + w * 1.1; f = mix(f, fb(k) * .55 + fb(k * vec3(3.1) + 9.) * .45, pulled * .8); cell = mix(cell, fb(e * 34. + uLean * (x * 5. + t * 1.9)), pulled); }
  float spots = smoothstep(.63, .80, c) * smoothstep(.47, .70, f), heat = .50 + 1.28 * (f - .5) + .62 * (cell - .5) + .78 * (c - .5) - .62 * spots; heat += .24 * z - .19 + pulled * .10 + (r - 1.) * .05 + uBare;
  return fire(clamp(heat, .02, 1.)) * vec3(.92, .80, .70) * (.46 + .44 * z) + vec3(1., .30, .05) * pow(1. - z, 4.) * .9;
}
/** How far above the star's edge a ray passes, as a share of its radius there: the least along its way. */
float above(vec3 from, vec3 d, float b, float most, out vec3 where_) {
  float t = clamp(b, 0., most); where_ = from + d * t; float l = length(where_), low = l / rim(where_ / max(l, 1e-4)).x; if (l > uTop * 3.7) return 9.;
  float gap = uTop * .24, k = 0., before = 0., after = 0.; float list[9];
  for (int i = 0; i < 9; i++) { vec3 q = from + d * clamp(b + (float(i) - 4.) * gap, 0., most); float r = length(q); list[i] = r / rim(q / max(r, 1e-4)).x; }
  int at = 4; low = list[4]; for (int i = 0; i < 9; i++) if (list[i] < low) { low = list[i]; at = i; }
  if (at > 0 && at < 8) { before = list[at - 1]; after = list[at + 1]; float bend = before + after - 2. * low; if (bend > 1e-4) { k = .5 * (before - after) / bend; low -= .25 * (before - after) * k; } }
  where_ = from + d * clamp(b + (float(at) - 4. + k) * gap, 0., most); return low - 1.;
}
/** Looks for the star along a ray. Returns the distance, or −1; over_ is how far above its edge the ray passes, as a share of its radius. */
float star(vec3 from, vec3 d, float most, out vec3 at, out float over_, out vec3 where_) {
  float b = -dot(from, d); over_ = above(from, d, b, most, where_); at = where_;
  float disc = b * b - dot(from, from) + uTop * uTop; if (disc < 0.) return -1.; disc = sqrt(disc); float end = min(b + disc, most), t = max(b - disc, 0.);
  for (int i = 0; i < 44 && t < end; i++) { at = from + d * t; float l = length(at), gap = l - rim(at / l).x; if (gap < .0012) return t; t += max(gap * .5, .0025); }
  return -1.;
}
vec3 lit(vec3 at, vec3 d) { float r = length(at); vec3 n = at / r; vec2 e = rim(n); float mu = clamp(dot(n, uLean), -1., 1.), s = sqrt(max(1e-4, 1. - mu * mu)); vec3 turn = (n * mu - uLean) / s, N = normalize(n - turn * e.y / max(r, .05)); return surface(n, clamp(-dot(N, d), 0., 1.), r); }
/** Thin hot gas around the star: a bright skin, flames and long rays. */
vec3 corona(float h, vec3 q) {
  if (h > 2.6) return vec3(0.); vec3 d = normalize(q); h = max(h, 0.); float t = uTime, a = fb3(d * 7.9 + vec3(.23, -.12, .097) * t + h * 2.4), f = fb(d * 30. + a * 4.1 + vec3(.17, .29, .48) * t + h * 8.), thread = fb(d * 128. + f * 4.6 + h * 4.2 + t * .37), jet = pow(max(0., a * .62 + f * .79 + thread * .37 - .57), 3.);
  float flames = smoothstep(.35, .78, f) * exp(-h * (9.5 - 7.5 * a)), glow = (1.1 + 4. * jet) * exp(-h * 32.) + 1.15 * flames + (.03 + 1.9 * jet) * exp(-h * 3.6);
  return vec3(1., .241, .033) * glow * smoothstep(2.6, 1.4, h);
}
void main() {
  vec3 d = rayAt(vUv * 2. - 1.), ray = d, at, q, c = vec3(0.), veil = vec3(0.); float over_, hit = -1., gate = 1., dark = 0.;
  // Straight up to the point nearest the hole, bent there, straight again.
  vec3 to = uHole - uEye; float near = dot(to, d), b = length(to - d * near) / uRs; bool past = near > 0.;
  if (uStar > 0.) { hit = star(uEye, d, past ? near : 1e4, at, over_, q); veil = corona(over_, q) * uStar; }
  float solid = 1.;
  // A star that is coming apart burns through in holes.
  if (hit >= 0. && uStar < 1.) { float n = fb(at / length(at) * 4.3 + 7.); solid = smoothstep(n * .9 - .02, n * .9 + .16, uStar * 1.1); }
  solid *= uBorn;
  if (hit >= 0.) c = lit(at, d) * (1. + .8 * (1. - uStar)) * solid;
  if (hit < 0. || solid < .99) {
    vec3 front = c; c = vec3(0.); hit = -1.;
    if (past) {
      gate = smoothstep(EDGE, EDGE * 1.012, b); dark = (1. - gate) * (1. - solid * step(1e-5, front.r));
      if (gate > 0.) { vec3 inward = normalize(to - d * near); float turn = bending(b); ray = d * cos(turn) + inward * sin(turn); if (uStar > 0.) { turn *= smoothstep(15., 7., b); vec3 way = d * cos(turn) + inward * sin(turn); hit = star(uEye + d * near, way, 1e4, at, over_, q); if (hit >= 0.) c = lit(at, way) * uStar * uBorn; else c = corona(over_, q) * uStar * (1. - step(corona(over_, q).r, veil.r)); } }
    }
    if (hit < 0. && gate > 0.) c += sky(ray);
    c = front + (c * gate + veil * mix(1., .10, dark)) * (1. - solid * step(1e-5, front.r));
  }
  // The last channel marks the shadow of the hole.
  o = vec4(min(c, 30.), dark);
}`
