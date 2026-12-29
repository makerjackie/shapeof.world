/**
 * The picture, as programs for the graphics chip. Clouds are real volumes: light is followed through them, first on
 * its way to the eye and then from each point towards the sun, and their outline comes from a small block of noise.
 *
 * In the side view everything is measured in kilometres of height, from the place where the front meets the ground:
 * x to the right (into the warm air), y up, z away from us. Widths are squeezed 40 times (LIFT in model.ts), so one
 * step along x is 40 km of country. From the window distances are real.
 */
export const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`

/** One layer of the block of noise: r billows with finer ones on top, g billows, b small billows, a soft noise. Repeats on every side. */
export const NOISE = `#version 300 es
precision highp float; precision highp int;
uniform float uLayer, uSize; out vec4 o;
uvec3 hash(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(ivec3 c, int n, int s) { c = ((c % n) + n) % n; return vec3(hash(uvec3(c + s * 17 + 5)) >> 8u) / 16777216.; }
float cells(vec3 p, int n, int s) {
  p *= float(n); ivec3 c = ivec3(floor(p)); vec3 f = fract(p); float d = 1.;
  for (int i = 0; i < 27; i++) { ivec3 k = ivec3(i % 3, (i / 3) % 3, i / 9) - 1; vec3 q = vec3(k) + rnd(c + k, n, s) - f; d = min(d, dot(q, q)); }
  return 1. - sqrt(d);
}
float soft(vec3 p, int n, int s) {
  p *= float(n); ivec3 c = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.;
  for (int i = 0; i < 8; i++) { ivec3 k = ivec3(i & 1, (i >> 1) & 1, i >> 2); vec3 g = normalize(rnd(c + k, n, s) - .5), w = mix(1. - u, u, vec3(k)); r += dot(g, f - vec3(k)) * w.x * w.y * w.z; }
  return r;
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy / uSize, uLayer);
  float a = .5 + .62 * soft(p, 4, 1) + .34 * soft(p, 8, 2) + .18 * soft(p, 16, 3);
  float w0 = cells(p, 4, 4), w1 = cells(p, 8, 5), w2 = cells(p, 16, 6), w3 = cells(p, 30, 7);
  o = clamp(vec4(w0 * .56 + w1 * .3 + w2 * .14 + (a - .5) * .4, w0 * .6 + w1 * .28 + w2 * .12, w1 * .5 + w2 * .32 + w3 * .18, a), 0., 1.);
}`

const COMMON = `#version 300 es
precision highp float; precision highp sampler3D;
uniform vec2 uRes, uView;
uniform float uTime, uGround, uUp, uFoot, uTown, uKind, uAge, uGrow;
uniform sampler3D uNoise;
float ramp(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
float sat(float x) { return clamp(x, 0., 1.); }
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec4 cloudNoise(vec3 p) { return textureLod(uNoise, p, 0.); }
`

/** The shape of the air: the same formulas as model.ts, for every point of the picture. */
const AIR = `
float surface(float x) { float d = max(-x, 0.); return mix(.8 * d + .34 * (1. - exp(-d * 3.)), .2667 * d + .05 * (1. - exp(-d * 3.)), uKind); }
/* Everything in kilometres: s is the cold air over this place. */
float rainAt(float s) {
  float c = ramp(-10., 4., s) * mix(1., .4, ramp(35., 90., s)) * (1. - ramp(105., 160., s)) * ramp(.1, .75, uGrow);
  float w = ramp(320., 230., s) * mix(.62, .45, ramp(60., 300., s)) * ramp(0., 12., s);
  return mix(c, w, uKind);
}
float sunAt(float s) {
  float c = 1. - .22 * ramp(-150., -80., s) * (1. - ramp(-62., -14., s)) - .9 * ramp(-62., -14., s) * (1. - ramp(135., 245., s));
  float w = mix(1., mix(1., .12, ramp(720., 260., s)), ramp(-70., 0., s));
  return mix(mix(1., c, mix(.55, 1., uGrow)), w, uKind);
}
`

const FORMS = `
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float ball(vec3 p, vec3 c, vec3 r) { return (length((p - c) / r) - 1.) * min(r.x, min(r.y, r.z)); }
float bolster(vec2 p, vec2 size, float r) { p = abs(p) - size + r; return length(max(p, 0.)) + min(max(p.x, p.y), 0.) - r; }
`
/** The block that holds the cloud of the cold front: its corner and its size, in kilometres of height, and its cells. */
export const CELLS = [136, 88, 36] as const
const BOX = 'const vec3 CORNER = vec3(-10.4, .2, -.6), SPAN = vec3(18., 11., 9.);'

/** One layer of that block: r the heaped cloud, g the ice above it, as distances from the edge. */
export const SHAPE = `${COMMON}${AIR}${FORMS}${BOX}
uniform float uLayer; uniform vec3 uCells; out vec4 o;
void main() {
  vec3 p = CORNER + vec3(gl_FragCoord.xy, uLayer + .5) / uCells * SPAN; float d = -p.x;
  /* It grows while the front is pushed: a low bank first, a tower with an icy top in the end. */
  float k = mix(.30, 1., uGrow), wide = mix(.62, 1., uGrow), wob = .34 * sin(p.z * .9 + p.y * .37 + .6) + .20 * sin(p.z * 2.1 - p.y * .8), tall = .6 * sin(p.z * .8 + 1.1) + .4 * sin(p.z * 1.7 + p.x * .6);
  vec3 q = vec3((p.x - wob * uGrow) / wide, 1.4 + (p.y - 1.4) / k, p.z);
  float a = bolster(q.xy - vec2(-.75, 2.25), vec2(2., .85), .5);
  a = smin(a, ball(q, vec3(-.55, 4.9, 3.1), vec3(1.8, 3.5, 3.)), .8);
  a = smin(a, ball(q, vec3(.45, 7.5, 3.4), vec3(1.35, 1.8, 2.3)), .5);
  a = smin(a, ball(q, vec3(.95, 3.3, 1.8), vec3(1., 1.35, 1.6)), .4);
  a = smin(a, ball(q, vec3(1.75, 2.35, 3.6), vec3(.75, .75, 2.)), .4);
  a = smin(a, ball(q, vec3(1.25, 5.2, 4.6), vec3(1., 1.3, 1.6)), .4);
  a = smin(a, ball(q, vec3(-1.2, 7.8, 3.6), vec3(1.6, 1.75, 2.3)), .5);
  a = smin(a, ball(q, vec3(-2.6, 5.8, 2.7), vec3(1.7, 2.5, 2.3)), .5);
  a = smin(a, ball(q, vec3(-3.3, 7.2, 4.6), vec3(1.3, 1.25, 1.9)), .5);
  a = smin(a, ball(q, vec3(-4.6, 6.2, 3.), vec3(1.55, 1.5, 2.2)), .5);
  a = smin(a, ball(q, vec3(-6.5, 7., 3.6), vec3(1.3, 1., 2.2)), .5);
  /* Behind it the cloud lies on the slope, thinner and thinner. */
  float thick = mix(3.6, .8, ramp(1., 8.6, d)) * k + tall * .4 * k, deck = bolster(vec2(p.y - surface(p.x) - .1 - thick * .5, p.z - 4.3), vec2(thick * .5, 4.), min(.7, thick * .5)) * .8;
  a = smin(a * k, max(deck, max(-d + .3, d - 9.4 * wide + tall * .7)), .6);
  /* Ice spreads from the top, forward with the high wind. */
  float e = ramp(.66, 1., uGrow), x = p.x - .6, reach = mix(.8, 5.8, e), h = mix(.15, .74, e) * mix(1., .45, sat(abs(x) / reach));
  float ice = (length(vec3(x / reach, (p.y - 9.55 - .004 * x * x) / h, (p.z - 3.6) / 4.6)) - 1.) * h + (1. - e) * 2.;
  o = vec4(sat(a * .25 + .5), sat(ice * .25 + .5), 0., 1.);
}`

/** Clouds of the side view. Returns light in rgb and how much they cover in a, already multiplied. */
export const CLOUDS = `${COMMON}${AIR}${FORMS}${BOX}
uniform sampler3D uShape; uniform float uPuffs; uniform int uSteps; uniform vec2 uShift; uniform float uKeep; uniform sampler2D uBefore;
out vec4 o;
const vec3 SUN = normalize(vec3(.72, .56, -.41));

/** x: distance to the edge before the noise bites; y: 0 heaped, 1 in sheets; z: size of the heaps, or for a sheet how far below its top. */
vec3 body(vec3 p) {
  float d = -p.x; vec3 best = vec3(9., 0., 1.);
  if (uKind < .995) {
    vec3 u = (p - CORNER) / SPAN, out_ = max(abs(p - CORNER - SPAN * .5) - SPAN * .5, 0.); vec2 k = textureLod(uShape, u, 0.).rg * 4. - 2. + max(out_.x, max(out_.y, out_.z)) + uKind * 7.;
    best.x = k.x; if (k.y < k.x && k.x > .28) best = vec3(k.y, 1., -1.);
  }
  if (uKind > .005) {
    float lift = .5 * sin(p.x * .42 + p.z * .5) + .3 * sin(p.x * .95 - p.z * .8), low = .8 + .33 * max(d, 0.), high = mix(6.5, 9.4, ramp(1., 17., d)) + lift * .4, end = -(p.x - .55 + (p.y - 1.) * .62) * .85, deep = max(sat(min(high - p.y, end) / max(high - low, 2.2)), .96 * ramp(low + 1.5, low + .1, p.y));
    float w = max(bolster(vec2(p.y - (low + high) * .5, p.z - 4.3), vec2((high - low) * .5, 4.2), min(1.2, (high - low) * .5)), max((p.x - .55 + (p.y - 1.) * .62 + .5 * sin(p.z * .9 + p.y)) * .85, d - 24.)) + (1. - uKind) * 7.;
    if (w < best.x) best = vec3(w, 1., deep);
  }
  /* Small clouds of a fine day. They belong to the country below, not to the front. */
  if (p.y > 2.7 && p.y < 5.4) {
    float shift = (uFoot - uTown) / uUp - uTime * .012 + 300., g = p.x + shift, cell = floor(g / 3.9), h = fract(sin(cell * 12.9898) * 4375.85), h2 = fract(h * 57.31), h3 = fract(h * 191.7);
    vec3 c = vec3((cell + .5) * 3.9 + (h2 - .5) * 1.1, 3.55 + .75 * h3, 2.2 + 2.6 * h2); float x = c.x - shift, room = max(ramp(2.8, 4.6, x), ramp(7.4, 9.6, -x) * (1. - uKind)) * uPuffs, size = (.62 + .5 * h) * ramp(h3 * .8 - .05, h3 * .8 + .22, room);
    if (size > .06) {
      vec3 q = vec3(g, p.yz) - c; float f = smin(ball(q, vec3(0.), vec3(1.15, .5, .8) * size), smin(ball(q, vec3(.12, .40, .1) * size, vec3(.62, .55, .6) * size), ball(q, vec3(-.55, .20, -.1) * size, vec3(.5, .42, .5) * size), .15), .2);
      f = max(f, -(q.y + .17 * size)); if (f < best.x) best = vec3(f, 0., .42 * size);
    }
  }
  best.x = max(best.x, -p.z - .1);
  return best;
}

/** How dense the cloud is; fold tells a bulge (1) from the crease between two (0). */
float thickness(vec3 p, vec3 b, bool fine, out float fold) {
  vec3 q = p; q.x += uTime * .012;
  if (b.y > .5 && b.z < -.5) {
    float n = (cloudNoise(q * vec3(.045, .30, .13) + .4).a - .5) * 1.5 + (cloudNoise(q * vec3(.10, 1.1, .34) + .1).a - .5) * .9; fold = sat(.5 + n * .4);
    return ramp(0., 1., -b.x * 1.9 + n * .62) * mix(.62, .16, ramp(1.4, 5.6, abs(p.x - .3)));
  }
  if (b.y > .5) {
    float d = -p.x, near = uKind * ramp(5., .5, d), n = (cloudNoise(q * vec3(.05, .17, .10)).a - .5) * 1.7;
    if (fine) n += (cloudNoise(q * vec3(.13, .55, .26) + .3).a - .5) * .9 + near * ((cloudNoise(q / 8.).g - .5) * 2.3 + (cloudNoise(q / 3.3 + .2).g - .5) * .9);
    fold = sat(.5 + n * .5); return ramp(0., 1.25, -b.x * mix(1.5, 1., uKind) + n * mix(.55, 1., uKind)) * mix(.42, .75 * mix(1., .30, ramp(8., 19., d)), uKind);
  }
  q.y -= uTime * .022; float g = b.z, f = mix(.45, 1., g), v; bool main = g > .7; if (main) g *= mix(.42, 1., uGrow); v = -b.x + (cloudNoise(q / (9.4 * f)).g - .5) * 1.7 * g; fold = .5;
  if (fine) {
    float m = cloudNoise(q / (3.7 * f) + .37).g; fold = ramp(.28, .68, m); v += (m - .5) * .86 * g;
    if (v > -.22 && v < .6) v += (cloudNoise(q / (1.55 * f) + .11).g - .5) * .34 * g;
  }
  float low = 1.28 + .16 * sin(p.x * 2.3 + p.z * 1.4) + .10 * sin(p.x * 5.1 - p.z * 2.2);
  return ramp(0., .15, v) * (main ? ramp(low - .10, low + .22, p.y) * ramp(-.02, .30, p.y - surface(p.x)) : 1.);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes, px = vec2(uv.x, 1. - uv.y) * uView;
  vec2 at = vec2(px.x - uFoot, uGround - px.y) / uUp; vec4 c = vec4(0.);
  if (at.y > .2) {
    /* A long lens a little above the ground: we see the undersides, and one tower behind the other. */
    vec3 eye = vec3((uView.x * .5 - uFoot) / uUp * .45, 1.6, -30.), ray = (vec3(at, 0.) - eye) / 30.;
    float len = length(ray), T = 1., z = -.2, dz = 7.8 / float(uSteps), fold, spare; vec3 L = vec3(0.);
    z += dz * fract(dither(gl_FragCoord.xy) + uAge * .618034);
    for (int i = 0; i < uSteps; i++) {
      if (z > 7.6 || T < .02) break;
      vec3 p = vec3(at, 0.) + ray * z, b = body(p);
      if (b.x > 1.) { z += max(dz, (b.x - .8) * .8); continue; }
      float d = thickness(p, b, true, fold);
      if (d > .004) {
        float h = p.y, glow; vec3 shade, lit = mix(vec3(1., .895, .74), vec3(1., .972, .925), ramp(1.2, 7.5, h));
        if (b.y < .5) {
          float tau = 0., st = .13 * mix(.5, 1., b.z); vec3 q = p;
          for (int k = 0; k < 4; k++) { q += SUN * st; vec3 e = body(q); if (e.x < .9) tau += thickness(q, e, k < 2, spare) * st * (e.y > .5 ? .12 : 1.); st *= 2.1; }
          /* Straight sunlight, and what has bounced about inside. The underside of a rain cloud gets neither. */
          float direct = exp(-tau * 2.5), about = exp(-tau * .55), under = ramp(3.7, 1.1, h) * step(.7, b.z);
          glow = sat(direct * .84 + about * mix(.30, .17, step(.7, b.z))) * mix(1., .26, under);
          shade = mix(vec3(.225, .27, .33), vec3(.55, .625, .725), ramp(1., 7., h)) * mix(.74, 1.14, fold) + vec3(.075, .045, .02) * about * (1. - under) + vec3(.16, .115, .06) * (1. - step(.7, b.z));
        } else {
          bool ice = b.z < -.5; float deep = ice ? sat((9.9 - h) * .55) : sat(b.z + (fold - .5) * .5);
          glow = mix(mix(.86, .62, deep), mix(.93, .05, ramp(-.05, .72, deep)), uKind);
          shade = mix(vec3(.60, .675, .765), mix(vec3(.37, .43, .495), vec3(.60, .67, .75), ramp(1., 7.5, h)), uKind) * mix(.9, 1.08, fold);
        }
        float a = 1. - exp(-d * mix(8., 3.4, b.y) * dz * len); L += T * a * mix(shade, lit, glow); T *= 1. - a;
      }
      z += dz;
    }
    c = vec4(L, 1. - T);
  }
  vec4 old = texture(uBefore, uv + uShift); vec2 was = uv + uShift;
  o = (was.x < 0. || was.x > 1.) ? c : mix(c, old, uKeep);
}`

/** Puts the side view together: sky, valley, cold air, clouds, rain, and the line between the two airs. */
export const SIDE = `${COMMON}${AIR}
uniform sampler2D uClouds, uSunny, uDull, uExtra; uniform vec4 uStrip; uniform float uSlide, uPuffs, uFlash, uWind, uLine; out vec4 o;

void main() {
  vec2 uv = gl_FragCoord.xy / uRes, px = vec2(uv.x, 1. - uv.y) * uView;
  vec2 p = vec2(px.x - uFoot, uGround - px.y) / uUp; float s = -p.x * 40.;
  float front = surface(p.x), slope = mix(.8, .2667, uKind), gap = (p.y - front) / sqrt(1. + slope * slope);
  /* The nose rolls a little. */
  float roll = (.075 * sin(p.x * 1.15 + uTime * .22) + .040 * sin(p.x * 2.7 - uTime * .31 + 1.)) * mix(1., .6, uKind) * ramp(0., 1.6, -p.x);
  float cold = ramp(.07, -.07, gap + roll) * ramp(.02, -.10, p.x);
  /* On the fields in front of us its edge is a loose one. */
  float mid = uView.x * .5, far = sat((uGround - px.y) / (uStrip.w * .47)), deeper = px.y > uGround ? 1. + (px.y - uGround) / (uStrip.w * .62) : mix(1., .62, far);
  /* The front runs away from us as well, so on the ground its edge leans towards the middle of the picture. */
  float gx = ((px.x - mid) / deeper + mid - uFoot) / uUp, loose = ramp(.9, -1.1, gx + (cloudNoise(vec3(px * .0019, .2)).a - .5) * 2.6); cold = mix(cold, loose, ramp(.12, -.55, p.y));

  /* Sky: late gold on the warm side, washed steel on the cold one. */
  float high = sat(p.y / 12.), side = ramp(5., -9., p.x + (p.y - 4.) * .5);
  vec3 warm = mix(mix(vec3(.985, .865, .665), vec3(.86, .85, .76), ramp(0., .28, high)), vec3(.455, .640, .765), ramp(.16, 1.05, high));
  vec3 cool = mix(vec3(.74, .80, .82), vec3(.40, .54, .66), ramp(.05, 1., high));
  vec3 sky = mix(warm, cool, side);
  float wisps = ramp(.50, .78, cloudNoise(vec3(px.x / uUp * .045 + p.y * .03, p.y * .13, .6)).a + .2 * (cloudNoise(vec3(px / uUp * vec2(.05, .5), .2)).a - .5)) * ramp(.42, .8, high);
  sky = mix(sky, vec3(1., .985, .95), wisps * .38);
  { vec2 w = (px - vec2(uView.x * 1.04, uGround - uView.y * .42)) / uView.y; sky += vec3(.24, .145, .03) * exp(-dot(w, w) * 2.6) * (1. - .7 * side); }
  vec3 c = sky;

  /* The valley, painted twice: in the sun and under cloud. */
  vec2 g = (px - uStrip.xy) / uStrip.zw; g.x = 1. - abs(1. - mod(g.x, 2.)); float land = 0., deep = 1.; vec3 near = vec3(0.);
  float gs = -gx * 40., light = sunAt(gs), wet = rainAt(gs) * mix(1., ramp(0., 80., gs), uKind); vec3 air = mix(vec3(.965, .845, .665), vec3(.70, .775, .82), ramp(1.5, -2.5, p.x)); air = mix(air, vec3(.40, .47, .54), (1. - light) * .8);
  if (g.y > 0. && g.y < 1.) {
    vec4 a = texture(uSunny, g); vec3 b = texture(uDull, g).rgb, e = texture(uExtra, g).rgb; land = a.a * ramp(.006, .03, g.y); deep = e.r;
    float patchy = cloudNoise(vec3(g.x * 1.6, g.y * 1.1, .15)).a - .5, l = sunAt(gs + patchy * 60.);
    float dapple = ramp(.58, .66, cloudNoise(vec3((px.x - uTown) / uUp * .072 + .13 - uTime * .0009, g.y * 1.9, .37)).a) * uPuffs; l *= 1. - .55 * dapple * max(ramp(2.6, 6., p.x), ramp(6.6, 9.5, -p.x));
    vec3 sun = a.rgb * mix(vec3(1.10, 1.03, .92), vec3(.97, 1.02, 1.05), ramp(.5, -.5, gx)), dull = mix(vec3(dot(b, vec3(.3, .59, .11))), b, mix(.72, 1., light)) * mix(vec3(.80, .86, .92), vec3(.40, .475, .555), (1. - light) * mix(1., .72, uKind));
    float rained = ramp(-6., 30., gs) * ramp(.3, .8, uGrow) * (1. - uKind) + uKind * ramp(330., 250., gs); dull *= 1. - .10 * rained; sun = mix(sun, sun * sun * 1.18 + sun * .06, rained * .42);
    near = mix(dull, sun, l) + e.g * vec3(1., .60, .26) * (1.15 * ramp(.62, .2, light) + .05) + uFlash * vec3(.24, .27, .34) * b;
    /* Far things take on the colour of the air in front of them. */
    float haze = ramp(.42, 1.06, deep); near = mix(near, air, haze * mix(.62, .9, wet));
    c = mix(c, near, land);
  }

  /* The cold air itself: heavy, blue, closest to the ground. */
  float drift = cloudNoise(vec3(p.x * .075 - uTime * .010 - uSlide * .075, p.y * .30, .52)).a, behind = land > .5 ? ramp(.36, .62, deep) : 1.;
  float body = cold * (.66 + .16 * exp(-p.y * .34) + (drift - .5) * .55) * mix(1., .82, uKind) * mix(.20, 1., behind) * mix(1., .72, ramp(6., 14., -p.x)); body *= 1. + .32 * exp(gap * 1.7) * behind;
  vec3 steel = mix(vec3(.325, .455, .565), vec3(.535, .665, .745), sat(p.y / 7.5)); steel = mix(steel, vec3(.235, .30, .365), (1. - light) * mix(.62, .34, uKind));
  c = mix(c, steel, sat(body));

  vec4 cl = texture(uClouds, uv); float veiled = land > .5 ? ramp(.40, .45, deep) : 1.;
  cl.rgb += cl.a * uFlash * vec3(.55, .60, .74) * exp(-length(vec2(p.x + .4, (p.y - 3.4) * .6)) * .62);
  c = c * (1. - cl.a * veiled) + cl.rgb * veiled;

  /* Rain hangs from the cloud down to the fields and leans with the wind. */
  float lean = p.x - p.y * mix(.20, -.05, uKind) * (uWind + .2), fall = rainAt(-lean * 40.), base = mix(max(1.35, front + .1), .95 + .33 * max(-p.x, 0.), uKind);
  if (fall > .002 && p.y < base + .8 && p.y > -.75) {
    /* Broad curtains, folds in them, and the drops themselves. */
    float broad = cloudNoise(vec3(lean * .20, .5, uTime * .006)).a - .5, folds = cloudNoise(vec3(lean * .62, p.y * .035 + uTime * .02, .31)).a - .5, fine = cloudNoise(vec3(lean * 1.9, p.y * .07 + uTime * .16, .77)).a - .5;
    float dense = pow(fall, .55) * ramp(base + .7, base - .15, p.y) * ramp(-.75, -.1, p.y) * sat(mix(1.12, .80, uKind) + 1.1 * broad + 1.0 * folds + .5 * fine) * mix(1., .80 * ramp(0., 1.9, -lean), uKind);
    vec3 grey = mix(vec3(.095, .135, .185), vec3(.22, .285, .355), sat(p.y * .18) + uKind * .72); grey = mix(grey, vec3(.55, .63, .69), sat(.22 + 2.1 * folds + 1.3 * fine) * mix(.36, .42, uKind) + .16 * exp(-abs(p.y) * 3.2));
    c = mix(c, grey + uFlash * .16, sat(dense) * mix(.62, .97, behind));
    for (float i = 0.; i < 2.; i++) {
      vec2 q = vec2(px.x + px.y * mix(.20, -.05, uKind) * (uWind + .2) + i * 1.7, px.y) / vec2(3.4 + i * 1.3, 58. + i * 26.); float col = floor(q.x), r = fract(sin(col * 12.9898 + i * 4.1) * 43758.5453), f = fract(q.y - uTime * (5.2 + 2.2 * r) + r * 9.), n = fract(sin(col * 78.233 + floor(q.y - uTime * (5.2 + 2.2 * r) + r * 9.) * 3.7) * 9375.85);
      c += vec3(.62, .70, .76) * step(.60, n) * ramp(0., .5, f) * ramp(1., .8, f) * ramp(.5, .15, abs(fract(q.x) - .5)) * sat(dense) * .20;
    }
  }

  /* The air on the move: gold over the slope, pale blue under it. */
  float over = p.y - max(front, 0.) - .34 * exp(-abs(p.x) * 1.1) * step(0., p.x); vec3 breeze = vec3(0.); float how = 0.;
  if (p.y > .25) {
    float up = step(0., gap) , w = up > .5 ? over : p.y, wave = (cloudNoise(vec3(p.x * .05, w * .05, .9)).a - .5) * .55; w += wave; float pitch = up > .5 ? .62 : .72, lane = floor(w / pitch), r = fract(sin(lane * 91.7 + up * 17.) * 4375.5);
    float run = p.x * mix(.10, .13, r) + r * 9. + (up > .5 ? 1. : -1.) * (uTime * mix(.045, .075, r)) + (up > .5 ? uSlide * .10 : 0.), f = fract(run), n = fract(sin(floor(run) * 57.3 + lane * 7.7) * 943.3);
    float taper = up > .5 ? ramp(1., .72, f) * ramp(.42, .72, f) : ramp(.0, .28, f) * ramp(.58, .28, f), thick = 1.7 / uUp * (.4 + taper), off = abs(w - (lane + .5) * pitch) / sqrt(1. + slope * slope * step(p.x, 0.) * up);
    how = smoothstep(thick * 1.7, thick * .5, off) * taper * step(.42, n) * (up > .5 ? ramp(4.2, 1.4, over) * ramp(.1, .5, over) * mix(ramp(9., 4., p.x) * ramp(-8., -4., p.x), 1., uKind) : ramp(-.25, -.7, gap) * .42 * ramp(6., 3., p.y));
    breeze = up > .5 ? mix(vec3(.93, .60, .24), vec3(1., .90, .68), max(cl.a, ramp(2., -3., p.x))) : vec3(.80, .90, .97); c = mix(c, breeze, how * .8 * (1. - .62 * cl.a * up) * uLine);
  }

  /* Trees and houses this side of the section stand in front of everything. */
  if (land > 0.) { float nearer = ramp(.425, .385, deep) * land; c = mix(c, mix(near, mix(steel, vec3(.30, .365, .43), wet), cold * .10 + wet * .46), nearer * .93); }

  /* The front. */
  float edge = abs(gap + roll * .6) * uUp, on = ramp(.05, -.02, p.x) * ramp(-.05, .05, p.y) * uLine * (1. - ramp(9., 11.5, p.y));
  c = mix(c, vec3(.93, .985, 1.), on * (smoothstep(2.1, .8, edge) * .97 + exp(-edge * .13) * .30));

  vec2 v = uv - .5; c *= 1. - .16 * dot(v, v) * 2.; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.06);
  o = vec4(c + (dither(gl_FragCoord.xy) - .5) / 200., 1.);
}`

/** Smoke from the chimneys: it shows which way the wind blows. */
export const SMOKE_VERTEX = `#version 300 es
in vec4 aPuff; uniform vec2 uView; uniform float uDpr; out float vA; void main() { gl_Position = vec4(aPuff.xy / uView * 2. - 1., 0., 1.); gl_Position.y *= -1.; gl_PointSize = aPuff.z * uDpr; vA = aPuff.w; }`
export const SMOKE = `#version 300 es
precision highp float; in float vA; uniform vec3 uTint; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = exp(-dot(q, q) * 2.6) * vA * step(dot(q, q), 1.); o = vec4(uTint * a, a); }`

/** The wall of cloud before a cold front, seen from the window as a volume. Distances are real here, in kilometres. */
export const WALL = `${COMMON}
uniform vec4 uLens; uniform float uWall, uKeep; uniform int uSteps; uniform sampler2D uBefore; out vec4 o;
float body(vec3 p) {
  float d = p.z - uWall - (cloudNoise(vec3(p.x * .019, .3, p.y * .010)).a - .5) * 13. - (p.y - 1.) * .22, top = 8.4 + (cloudNoise(vec3(p.x * .023, .8, p.z * .02)).a - .5) * 7.;
  float wall = max(max(-d, d - 24.), max(.95 - p.y, p.y - top)), shelf = (length(vec2((d + 1.2) / 2.8, (p.y - 1.3) / .42)) - 1.) * .42; return min(wall, shelf);
}
float thickness(vec3 p, float b, bool fine, out float fold) {
  vec3 q = p + vec3(0., -uTime * .012, -uWall); float v = -b + (cloudNoise(q / 12.).g - .5) * 3.; fold = .5;
  if (fine) { float m = cloudNoise(q / 4.6 + .3).g; fold = ramp(.28, .68, m); v += (m - .5) * 1.25; if (v > -.4 && v < 1.) v += (cloudNoise(q / 1.75 + .1).g - .5) * .5; }
  return ramp(0., .3, v);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, px = vec2(uv.x, 1. - uv.y) * uView; vec3 ray = vec3((px.x - uLens.x) / uLens.z, (uLens.y - px.y) / uLens.z, 1.); vec4 c = vec4(0.);
  if (ray.y > 0.) {
    const vec3 S = normalize(vec3(.74, .52, -.36));
    float z0 = max(uWall - 9., .3), z1 = uWall + 24., dz = (z1 - z0) / float(uSteps), z = z0 + dz * fract(dither(gl_FragCoord.xy) + uAge * .618034), T = 1., fold, spare, clear = exp(-max(uWall, 0.) / 150.); vec3 L = vec3(0.);
    for (int i = 0; i < uSteps; i++) {
      vec3 p = ray * z; if (T < .02 || p.y > 13. || z > z1) break; float b = body(p); if (b > 2.4) { z += max(dz, (b - 2.) * .8); continue; }
      float d = thickness(p, b, true, fold);
      if (d > .01) {
        float tau = 0., st = .3; vec3 q = p; for (int k = 0; k < 4; k++) { q += S * st; float e = body(q); if (e < 2.) tau += thickness(q, e, k < 2, spare) * st; st *= 2.1; }
        float direct = exp(-tau * 1.1), about = exp(-tau * .24), under = ramp(4.2, 1.1, p.y), glow = sat(direct * .84 + about * .17) * mix(1., .2, under);
        vec3 shade = mix(vec3(.20, .245, .30), vec3(.50, .575, .675), ramp(1., 7.5, p.y)) * mix(.74, 1.14, fold) + vec3(.07, .045, .02) * about * (1. - under), lit = mix(vec3(1., .885, .72), vec3(1., .965, .90), ramp(1.5, 7.5, p.y));
        vec3 col = mix(shade, lit, glow) * mix(.66, 1., ramp(0., 45., uWall)); col = mix(vec3(.80, .815, .79), col, clear);
        float a = 1. - exp(-d * 2.4 * dz * length(ray)); L += T * a * col; T *= 1. - a;
      }
      z += dz;
    }
    c = vec4(L, 1. - T);
  }
  o = mix(c, texture(uBefore, uv), uKeep);
}`

/** The sky from the window. Distances are real here. */
export const SKY = `${COMMON}
uniform vec4 uLens; uniform float uWall, uPuffs, uCirrus, uVeil, uAlto, uNimbo, uRain, uSun, uFlash; uniform vec2 uSunAt; uniform sampler2D uSunny, uDull, uExtra, uClouds; uniform vec4 uPane; out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, px = vec2(uv.x, 1. - uv.y) * uView;
  vec3 ray = normalize(vec3((px.x - uLens.x) / uLens.z, (uLens.y - px.y) / uLens.z, 1.)); vec3 sunward = normalize(vec3(uSunAt.x, uSunAt.y, 1.)); float e = max(ray.y, 0.), near = dot(ray, sunward), deg = degrees(acos(clamp(near, -1., 1.)));
  vec3 c = mix(mix(vec3(.95, .865, .72), vec3(.70, .79, .83), ramp(0., .13, e)), vec3(.27, .47, .66), ramp(.06, .78, e)); c += vec3(1., .86, .60) * (exp(-deg * .11) * .42 + exp(-deg * .9) * .9);
  float disc = smoothstep(1.35, .95, deg);
  float lift = 1. / max(ray.y, .025); vec2 plane = ray.xz * lift;
  /* Ice, high up: hooked streaks. */
  if (uCirrus > .003 && e > .02) {
    vec2 q = plane * 9.; q.x += uTime * .05; vec2 w = vec2(cloudNoise(vec3(q * .011, .1)).a, cloudNoise(vec3(q * .011, .6)).a) - .5; q += w * 13.; q = mat2(.84, .54, -.54, .84) * q;
    float a = cloudNoise(vec3(q.x * .012, q.y * .105, .33)).a * .62 + cloudNoise(vec3(q.x * .03, q.y * .30, .71)).a * .38, m = cloudNoise(vec3(q * .0075, .5)).a; float t = ramp(.50, .74, a + (m - .5) * .75) * ramp(.03, .2, e);
    c = mix(c, vec3(1.02, .99, .94), t * uCirrus * .84);
  }
  /* A thin sheet of ice, and the ring it draws round the sun 22 degrees out. */
  if (uVeil > .003) {
    float m = cloudNoise(vec3(plane * vec2(.035, .10), .2)).a; c = mix(c, vec3(.86, .885, .895) + vec3(.16, .12, .06) * exp(-deg * .05), uVeil * (.50 + .34 * (m - .4)));
    float r = deg - 22.; vec3 ring = vec3(ramp(-.7, .1, r) * exp(-max(r, 0.) * .62), ramp(-.3, .6, r) * exp(-max(r - .4, 0.) * .56), ramp(.1, 1.1, r) * exp(-max(r - .8, 0.) * .5)); c += ring * vec3(.34, .29, .25) * uVeil * (1. - uAlto); c -= .055 * uVeil * (1. - uAlto) * ramp(22., 19., deg);
  }
  c = mix(c, vec3(1.35, 1.22, .98), disc * (1. - uAlto) * (1. - uNimbo)); c += vec3(1., .9, .68) * exp(-deg * .55) * .55 * (1. - uAlto);
  /* Small clouds of a fine day. */
  if (uPuffs > .01 && e > .012) {
    vec2 q = plane * 1.6; q.x += uTime * .012; float n = cloudNoise(vec3(q * .052, .37)).a * .6 + cloudNoise(vec3(q * .17, .1)).g * .4 , fade = ramp(.015, .06, e), up = cloudNoise(vec3((plane + sunward.xz * .22) * 1.6 * .052 + vec2(uTime * .000624, 0.), .37)).a;
    float t = ramp(.60, .66, n) * fade * uPuffs; vec3 k = mix(vec3(.62, .69, .77), vec3(1.05, .985, .89), sat(.5 + (n - up) * 2.2 + .35 * exp(-deg * .05))); c = mix(c, k, t * .94);
  }
  /* A grey sheet; the sun behind it as if through frosted glass. */
  if (uAlto > .003) { float m = cloudNoise(vec3(plane * vec2(.05, .19) + uTime * .001, .8)).a; vec3 k = mix(vec3(.60, .645, .68), vec3(.73, .76, .765), m) + vec3(.42, .36, .25) * exp(-deg * deg * .012) + vec3(.12, .10, .07) * exp(-deg * .06); c = mix(c, k, uAlto * .97); }

  /* The wall of a cold front, and the rain under it. */
  if (uWall < 420. && uWall > -34. && e > 0.) {
    float clear = exp(-max(uWall, 0.) / 150.), foot = 1. / max(uWall, .5), under = ramp(foot * 1.15, foot * .75, ray.y / ray.z) * ramp(-3., 6., uWall);
    float sheets = cloudNoise(vec3(ray.x * 1.9, .2, uTime * .006)).a - .5; vec3 curtain = mix(vec3(.66, .70, .70), vec3(.30, .355, .415), clear) + .16 * sheets; c = mix(c, curtain, under * sat(.90 + sheets * .9));
    vec4 w = texture(uClouds, uv); c = c * (1. - w.a) + w.rgb + w.a * uFlash * vec3(.34, .38, .48) * exp(-abs(ray.x - .12) * 3.);
  }
  /* Rain cloud over everything. */
  if (uNimbo > .003) { vec2 q = plane * 1.3; q += uTime * .03; float m = cloudNoise(vec3(q * .045, .15)).a * .65 + cloudNoise(vec3(q * .13, .55)).a * .35; vec3 k = mix(vec3(.325, .38, .43), vec3(.60, .65, .685), m) * mix(.72, 1.08, ramp(.55, 0., e)) * mix(1., .8, uRain); c = mix(c, k + uFlash * .28, uNimbo * .985); }

  /* The same town, from one of its upper floors. */
  vec2 g = (px - uPane.xy) / uPane.zw; vec4 a = texture(uSunny, g); vec3 b = texture(uDull, g).rgb, x = texture(uExtra, g).rgb; if (g.y < 0. || g.x < 0. || g.x > 1.) a = vec4(0.);
  vec3 haze = mix(vec3(.93, .855, .73), vec3(.52, .58, .625), 1. - uSun), land = mix(b * mix(vec3(.86, .90, .94), vec3(.62, .70, .78), 1. - uSun), a.rgb * vec3(1.06, 1.01, .94), ramp(0., .9, uSun)); land += x.g * vec3(1., .60, .26) * 1.1 * ramp(.55, .15, uSun) + uFlash * b * .2;
  land = mix(land, haze, ramp(.38, 1.04, x.r) * mix(.62, .97, uRain)); land = mix(land, vec3(.50, .56, .605), uRain * .30 * ramp(.1, .5, x.r)); c = mix(c, land, a.a);
  float fall = uRain; if (fall > .01) for (float i = 0.; i < 3.; i++) { float size = .8 + i * .6; vec2 q = px / size; q.x += q.y * .09; q.y -= uTime * (1000. + 120. * i); float k = floor(q.x / 11.); q.y += fract(sin(k * 12.98 + i) * 437.5) * 140.; vec2 cell = vec2(k, floor(q.y / 140.)), f = vec2(fract(q.x / 11.), fract(q.y / 140.)); float r = fract(sin(dot(cell, vec2(39.3, 11.1)) + i) * 43758.5); c += vec3(.62, .68, .72) * step(1. - fall * .5, r) * smoothstep(.10, .0, abs(f.x - .5)) * ramp(0., .2, f.y) * ramp(.4, .2, f.y) * .20; }
  o = vec4(c, 1.);
}`

/** The glass in front of it: drops that hang, run and turn the picture upside down. */
export const GLASS = `${COMMON}
uniform sampler2D uScene; uniform float uWet, uSun; out vec4 o;
vec3 hash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec3 drops(vec2 p, float size, float amount) {
  vec2 cell = floor(p / size), f = fract(p / size) - .5; vec3 h = hash3(cell); float life = fract(uTime * (.05 + h.z * .07) + h.x), r = (.12 + .24 * h.y) * ramp(0., .08, life) * ramp(1., .55, life) * step(h.z, amount); vec2 q = f - (h.xy - .5) * .5; q.y *= .86; float d = length(q); return vec3(q / max(r, .001), smoothstep(r, r * .72, d) * step(.01, r));
}
vec3 runs(vec2 p, float amount) {
  float w = 34., k = floor(p.x / w); vec3 h = hash3(vec2(k, 3.)); float y = p.y / 260. - uTime * (.10 + .12 * h.x) - h.y * 7., cell = floor(y), f = fract(y); vec3 g = hash3(vec2(k, cell)); float x = (fract(p.x / w) - .5) * w + sin(p.y * .045 + g.x * 6.) * 3.2 - (g.y - .5) * 14.; float on = step(g.z, amount * .75);
  vec2 q = vec2(x, (f - .78) * 260.) / vec2(5.2, 7.4); float head = smoothstep(1., .72, length(q)), tail = smoothstep(2.6, .6, abs(x)) * ramp(.1, .76, f) * step(f, .78); return vec3(mix(vec2(x / 4., 0.), q, head), max(head, tail * .5) * on);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, px = vec2(uv.x, 1. - uv.y) * uView; vec3 c = textureLod(uScene, uv, 0.).rgb;
  if (uWet > .01) {
    vec3 a = drops(px, 26., uWet * .5), b = drops(px + 71., 13., uWet * .62), r = runs(px, uWet); vec3 d = a.z > .01 ? a : r.z > .01 ? r : b; c = mix(c, textureLod(uScene, uv, 3.2).rgb, .42 * uWet);
    if (d.z > .001) { vec3 k = textureLod(uScene, uv + vec2(d.x, -d.y) * vec2(-.07, .20), 2.).rgb; k = k * (1.02 - .34 * ramp(.5, 1., length(d.xy))) + .10 * ramp(.5, .0, length(d.xy - vec2(-.35, -.4))); c = mix(c, k, d.z); }
  }
  c = mix(c, c * vec3(1.02, 1., .97), uSun); vec2 v = uv - .5; c *= 1. - .22 * dot(v, v) * 2.; o = vec4(c + (dither(gl_FragCoord.xy) - .5) / 220., 1.);
}`
