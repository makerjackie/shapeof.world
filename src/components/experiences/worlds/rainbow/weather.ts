/**
 * The weather around the observer, drawn on the graphics chip: a storm moving off, rain still falling from it far
 * away, a wet meadow lit by the low sun behind you, and the bow. Where the bow stands and what colour it has come
 * from `rainbow-optics.ts` alone — the profile is handed over as a strip of colours by angle, and every pixel, every
 * puddle and every drop looks up its own angle from the antisolar direction.
 */
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'

import type { Painted } from './drop/probe'
import type { RainbowProfile } from './rainbow-optics'
import { CURTAIN_HALF_WIDTH_M, CURTAIN_TOP_M, CURTAIN_X_M, sunlightDirection, type Camera, type RainDrops, type Vec3 } from './rainbow-scene'

const NOISE = 256
const BLADE_POINTS = 7

const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes, uView;
uniform float uFocal, uShiftX, uBow, uSecond, uTime, uStep, uTile, uReveal;
uniform vec3 uPos, uRight, uUp, uFwd, uEye, uSun;
uniform sampler2D uProfile, uNoise, uMask;
const float TAU = 6.2831853, CX = ${CURTAIN_X_M.toFixed(1)}, TOP = ${CURTAIN_TOP_M.toFixed(1)}, HALF = ${CURTAIN_HALF_WIDTH_M.toFixed(1)};

float ramp(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
vec4 tex(vec2 p, float lod) { return textureLod(uNoise, p, lod); }

/** Low sun is golden, a high one white. */
vec3 sunTint() {
  float e = asin(clamp(-uSun.y, 0., 1.)) * 57.3;
  return mix(mix(vec3(1., .47, .2), vec3(1., .76, .46), ramp(0., 13., e)), vec3(1., .94, .84), ramp(12., 45., e));
}

/** Light returned by the rain at an angle from the antisolar direction: the traced profile, its broad glow turned down. */
vec3 bow(vec3 dir) {
  float deg = degrees(acos(clamp(dot(dir, uSun), -1., 1.)));
  float at = clamp(deg / (uStep * float(textureSize(uProfile, 0).x)), 0., 1.);
  vec3 all = texture(uProfile, vec2(at, .25)).rgb, broad = texture(uProfile, vec2(at, .75)).rgb;
  return step(deg, 90.) * max(all - broad * .55, 0.) * (1. + uSecond * 1.5 * ramp(47., 50., deg));
}

/** Where a cart track runs through the meadow, off to the right of where you start. */
float bend(float x) { return 8.5 + sin(x * .05) * .8 - sin(x * .021) * 2.2; }

/** x: standing water, y: bare track, z: how lush the grass is. */
vec3 land(vec2 p, float lod) {
  float z = p.y - bend(p.x), rough = tex(p * .09, lod - 3.).g - .5;
  float side = abs(z), edge = side + rough * .8;
  float track = 1. - ramp(1.15, 1.6, edge);
  float rut = exp(-pow((side - .78) / .36, 2.)), dip = tex(p * vec2(.031, .05) + .13, lod - 4.).r;
  float inRut = ramp(.455, .5, dip * .5 + rut * .36 + rough * .2) * track;
  float pool = ramp(.588, .606, tex((p + vec2(25., 30.)) * vec2(.011, .0155) + vec2(.61, .27), lod - 5.).r + rough * .035);
  /* you stand on a tuft at its edge */
  pool *= ramp(1.75, 2.05, length(p) + rough * .9);
  float water = max(inRut, pool * ramp(1.2, 3., side));
  return vec3(water, track, tex(p * .017 + .5, lod - 5.).r);
}

float limb(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, s = b - a; return length(q - s * clamp(dot(q, s) / dot(s, s), 0., 1.)) - r; }

/** 0 in the shadow the observer throws: sunlight has to pass the plane they stand in. The edge softens with distance, because the sun is half a degree wide. */
float lit(vec3 p) {
  float far = p.x - uEye.x;
  if (far < -.3) return 1.;
  vec2 q = vec2(abs(p.z - uEye.z), p.y + max(far, 0.) * -uSun.y / uSun.x);
  float body = min(limb(q, vec2(.0, .95), vec2(.0, 1.36), .17), limb(q, vec2(.1, .03), vec2(.09, .85), .075));
  body = min(body, min(limb(q, vec2(.16, 1.4), vec2(.25, .84), .048), limb(q, vec2(0., 1.42), vec2(0., 1.52), .055)));
  body = min(body, length((q - vec2(0., 1.64)) * vec2(1.12, .95)) - .115);
  float soft = .012 + max(far, 0.) * .0047;
  return ramp(-soft, soft, body);
}

vec3 grade(vec3 c, vec2 at) {
  c = 1. - exp(-c * 1.75);
  c = mix(c, c * c * (3. - 2. * c), .22);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  return c + (fract(sin(dot(at, vec2(12.99, 78.23))) * 43758.5) - .5) / 255.;
}
`

const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`

const SCENE = `${COMMON}
out vec4 frag;

/** How far a cloud base hangs down, seen on a ceiling that curves away to the horizon. */
float hang(vec2 p, vec2 fold, vec2 drift) {
  return tex(p * .052 + fold * .16 + drift, 0.).r * .5 + tex(p * .15 + fold * .3 + drift * 1.7 + .31, 0.).b * .28
    + tex(p * .34 - fold * .1 + drift * 2.2 + .7, 0.).r * .22;
}

vec3 storm(vec3 d, vec3 sun) {
  float y = max(d.y, 0.), away = d.x;
  vec2 drift = vec2(.0011, .0006) * uTime, p = d.xz / (y + .17);
  vec2 fold = vec2(tex(p * .03 + drift, 0.).r, tex(p * .03 + .43 - drift, 0.).r) - .5;
  float h = hang(p, fold, drift), step1 = hang(p - vec2(.3, .05), fold, drift);
  float rake = clamp((h - step1) * 6., -1., 1.);
  float high = ramp(.0, .95, y);
  vec3 deep = mix(vec3(.04, .057, .09), vec3(.018, .027, .048), ramp(.05, .55, y));
  vec3 pale = mix(vec3(.105, .132, .172), vec3(.1, .122, .16), high);
  vec3 c = mix(deep, pale, ramp(.4, .68, h));
  /* the sun looks in under the deck from behind you and catches every fold that faces it */
  c += sun * (.04 + .1 * high) * max(rake, 0.) * ramp(.03, .4, y);
  c *= 1. + .55 * min(rake, 0.) * ramp(.03, .3, y);
  /* overhead the edge of the storm has already passed: torn, brighter */
  float torn = ramp(.5, .72, tex(p * .06 + fold * .3 + drift * 1.4 + .17, 0.).r + high * .16 - .12) * ramp(.5, .95, y);
  c = mix(c, vec3(.15, .2, .28) + sun * .15 * (1. + rake), torn * .7);
  /* towards the sun it is clearing */
  float clear = ramp(.25, -.75, away);
  vec3 open = mix(vec3(.62, .5, .36) * (.45 + .55 * sun), vec3(.13, .2, .31), ramp(0., .6, y));
  float glow = max(dot(d, -uSun), 0.);
  open += sun * (pow(glow, 6.) * .5 + pow(glow, 60.) * 1.6 + pow(glow, 1800.) * 14.);
  c = mix(c, mix(open, c * 1.6 + sun * .06, ramp(.4, .72, h) * .75), clear);
  return c;
}

/** Shafts of rain hanging from the storm, kilometres off. x: how thick, y: how bright. */
vec2 shafts(float a, float el) {
  float slant = a + el * .13 + .012 * sin(el * 7. + a * 5.);
  float broad = tex(vec2(slant * 5. / TAU + uTime * .00012, .21 + el * .05), 0.).r;
  float fine = tex(vec2(slant * 17. / TAU - uTime * .0004, .63 + el * .16 + uTime * .006), 0.).g;
  float thread = tex(vec2(slant * 46. / TAU, .37 + el * .12 + uTime * .016), 0.).g;
  float body = ramp(.36, .68, broad + (fine - .5) * .22 + (thread - .5) * .05);
  float base = .3 + .16 * tex(vec2(slant * 4. / TAU, .8), 0.).r;
  return vec2(body * ramp(base, base * .3, el), .75 + .5 * fine);
}

float outline(float a, float away, float turns, float row, float lod) {
  a += dot(uPos.xz, vec2(-sin(a), cos(a))) / away;
  return tex(vec2(a * turns / TAU, row), lod).r;
}

/** Everything above the horizon, from the storm down to the trees at the end of the meadow. */
vec3 above(vec3 d, vec3 sun) {
  float a = atan(d.z, d.x), el = asin(clamp(d.y, -1., 1.)), ahead = ramp(-.5, .35, d.x);
  vec3 c = storm(d, sun);
  vec2 rain = el < .5 && ahead > 0. ? shafts(a, el) * vec2(ahead, 1.) : vec2(0., 1.);
  vec3 veil = mix(vec3(.1, .125, .16), vec3(.2, .205, .21) * (.55 + .6 * sun), .55) * rain.y;
  c = mix(c, veil, rain.x * .55);
  c = mix(c, vec3(.17, .195, .225) * (.75 + .35 * sun), exp(-max(el, 0.) / .075) * .6 * ahead);
  if (el > .11) return c;

  float px = 1. / uFocal;
  float h3 = .012 + .062 * pow(outline(a, 9000., 3., .11, 1.), 1.5) + .002 * outline(a, 9000., 14., .4, 0.);
  float h2 = .004 + .05 * pow(outline(a, 3200., 5., .52, 1.), 1.7) + .004 * outline(a, 3200., 31., .9, 0.);
  float patches = tex(vec2(a * 9. / TAU, el * 5. + .3), 0.).r;
  vec3 far = mix(vec3(.105, .125, .15), vec3(.2, .19, .15) * sun, .35 + .4 * patches);
  c = mix(c, mix(far, veil, .3 + rain.x * .5), ramp(-px, px, h3 - el));
  vec3 near = mix(vec3(.05, .07, .05), vec3(.27, .25, .1) * sun, ramp(.38, .62, patches));
  c = mix(c, mix(near, veil, .24 + rain.x * .4), ramp(-px, px, h2 - el));

  /* a line of trees, their sunny side towards you */
  float b = a + dot(uPos.xz, vec2(-sin(a), cos(a))) / 420.;
  float grove = ramp(.36, .62, tex(vec2(b * 7. / TAU, .3), 1.).r);
  float crown = tex(vec2(b * 38. / TAU, .72), 0.).b, leaf = tex(vec2(b * 110. / TAU, el * 14.), 0.).g;
  float h1 = .006 + (.011 + .024 * grove) * (.35 + .75 * crown) + .006 * leaf * grove;
  vec4 dapple = tex(vec2(b * 72. / TAU, el * 11.6 + crown * .1), 0.);
  float sunny = ramp(.34, .7, dapple.g * .55 + dapple.b * .45 + (el / h1 - .55) * .3);
  vec3 tree = mix(vec3(.022, .036, .02), mix(vec3(.1, .16, .035), vec3(.2, .185, .045), ramp(.4, .6, tex(vec2(b * 13. / TAU, .55), 0.).r)) * sun * 1.25, sunny);
  c = mix(c, mix(tree, veil, .13 + rain.x * .16), ramp(-px, px, h1 - el));
  return c;
}

/** The sheet of rain the bow is seen in: grey, and carrying the light the drops send back. */
vec3 curtain(vec3 c, vec3 from, vec3 d, vec3 seen, float gain, vec3 sun) {
  if (d.x < 1e-4 || from.x > CX) return c;
  float t = (CX - from.x) / d.x, y = from.y + d.y * t, z = from.z + d.z * t;
  if (y < -.6 || y > TOP + 6. || abs(z) > HALF + 8.) return c;
  float soft = ramp(0., 22., TOP + 6. - y) * ramp(0., 18., HALF + 8. - abs(z)) * ramp(-.6, 1.2, y);
  float a = atan(d.z, d.x), el = asin(clamp(d.y, -1., 1.));
  float thick = .72 + .56 * tex(vec2(z * .0052 + y * .0016, .15 + y * .0007 + uTime * .0016), 0.).r;
  c = mix(c, vec3(.15, .165, .185) * (.7 + .4 * sun), .16 * soft * thick);
  return c + bow(seen) * gain * soft * thick * mix(vec3(1.), sun / max(sun.g, .01), .2);
}

vec3 ground(vec3 d, float t, vec3 sun, float strength) {
  vec3 p = uPos + d * t;
  p.y = 0.;
  float lod = log2(max(256. * t / uFocal / sqrt(max(-d.y, .02)), 1e-3));
  vec3 how = land(p.xz, lod);
  float light = lit(p), high = -uSun.y;
  vec4 a = tex(p.xz * .23, lod - 2.1), b = tex(p.xz * .9, lod - .15), c = tex(p.xz * 3.1, lod + 1.6), wide = tex(p.xz * .006, lod - 7.4);

  /* meadow: upright blades face the sun behind you, so they glow even when it is low */
  float tall = ramp(.36, .66, how.z), tone = a.r * .5 + b.g * .3 + c.g * .2;
  tone = mix(tone, tex(p.xz * vec2(7., 15.), lod + 3.3).g * .6 + tex(p.xz * vec2(19., 11.), lod + 3.9).g * .4, .6 * (1. - ramp(1., 6., t)));
  vec3 green = mix(vec3(.05, .085, .016), vec3(.12, .125, .022), tall);
  green = mix(green, vec3(.2, .16, .055), ramp(.44, .74, wide.r + (a.g - .5) * .3) * .7);
  /* close by, real blades stand on dark ground; further off the ground colour is the grass */
  float close = 1. - ramp(uTile * .3, uTile * .72, t);
  vec3 grass = green * mix(.35 + 1.05 * ramp(.3, .72, tone), .86, .7 * ramp(5., 16., uPos.y)) * mix(1., .34, close) * (vec3(.42, .5, .6) + sun * strength * light * (1.5 + high));

  /* the track: wet earth, trodden grass between the ruts */
  float grit = b.a * .4 + c.a * .35 + a.g * .25;
  vec3 mud = mix(vec3(.045, .033, .023), vec3(.115, .087, .06), ramp(.32, .72, grit));
  mud *= vec3(.5, .55, .62) + sun * strength * light * (.55 + 1.7 * high);
  float middle = how.y * (1. - ramp(.1, .42, abs(p.z - bend(p.x)) + (a.g - .5) * .5));
  vec3 base = mix(grass, mud, how.y * (1. - middle * .75));

  /* water lies still in the dips; damp earth around it keeps a dull shine */
  float puddle = how.x, damp = how.y * .5 * ramp(.35, .75, grit);
  if (max(puddle, damp) > .01) {
    vec2 gust = (tex(p.xz * vec2(.2, .12) + vec2(uTime * .012, 0.), max(lod - 2., 3.)).rg - .5) * .022 + (tex(p.xz * vec2(.9, .5) - vec2(0., uTime * .03), max(lod, 3.)).rg - .5) * .006;
    vec3 n = normalize(vec3(gust.x + (a.r - .5) * .3 * (1. - puddle), 1., gust.y + (a.g - .5) * .3 * (1. - puddle)));
    vec3 r = reflect(d, n);
    r.y = abs(r.y) + .004;
    r = normalize(r);
    float face = clamp(-d.y, 0., 1.), mirror = .06 + .94 * pow(1. - face, 5.);
    vec3 up = curtain(above(r, sun), p, r, r, .6 * uBow * uReveal, sun);
    vec3 bed = mix(mud * .42, grass * .3, .4 * (1. - how.y));
    base = mix(base, mix(bed, up * 1.12, clamp(mirror * 1.8 + .13, 0., .93)), puddle);
    base += up * damp * mirror * (1. - puddle) * .8;
  }
  float haze = 1. - exp(-t / 420.);
  return mix(base, vec3(.15, .165, .17) * (.65 + .5 * sun), haze * .7 * ramp(-.6, .5, d.x) + haze * .25);
}

void main() {
  vec2 at = (gl_FragCoord.xy - uRes * .5 - vec2(uShiftX, 0.)) / uFocal;
  vec3 d = normalize(uFwd + uRight * at.x + uUp * at.y), sun = sunTint();
  float strength = 1.35;
  float t = d.y < -1e-5 ? -uPos.y / d.y : 1e9;
  vec3 c = d.y < -1e-5 ? ground(d, t, sun, strength) : above(d, sun);
  /* the bow belongs to the observer's eye, wherever this camera is */
  if (d.x > 1e-4 && uPos.x < CX && t > (CX - uPos.x) / d.x) {
    vec3 hit = uPos + d * ((CX - uPos.x) / d.x);
    /* while it is being painted by hand, the bow shows only where the drop has been */
    float painted = mix(textureLod(uMask, vec2(gl_FragCoord.x / uRes.x, 1. - gl_FragCoord.y / uRes.y), 0.).r, 1., uReveal);
    c = curtain(c, uPos, d, normalize(hit - uEye), .6 * uBow * painted, sun);
  }
  frag = vec4(grade(c, gl_FragCoord.xy), 1.);
}`

const PLACE = `
vec4 place(vec3 p) {
  vec3 r = p - uPos;
  float z = dot(r, uFwd);
  return vec4((dot(r, uRight) * uFocal + uShiftX * z) * 2. / uRes.x, dot(r, uUp) * uFocal * 2. / uRes.y, z - .25, z);
}`

const BLADE_VERTEX = `${COMMON}${PLACE}
in vec4 aBlade;
uniform vec2 uCentre;
out vec3 vColour;
void main() {
  vec2 p = uCentre + mod(aBlade.xy * uTile - uCentre + uTile * .5, uTile) - uTile * .5;
  vec3 how = land(p, 0.), root = vec3(p.x, 0., p.y);
  float away = distance(p, uPos.xz), r = fract(aBlade.z * 7.3), s = aBlade.w;
  float grow = (1. - ramp(.12, .5, how.x)) * mix(1., .16, ramp(.15, .8, how.y)) * (1. - ramp(uTile * .34, uTile * .5, distance(p, uCentre)));
  float tall = grow * (.12 + .2 * ramp(.36, .66, how.z) + .16 * r * r) * (s > .93 ? 1.6 : 1.);
  if (tall < .03 || away < .55) { gl_Position = vec4(0., 0., -2., 1.); return; }
  float v = float(gl_VertexID >> 1) / 3., turn = aBlade.z * TAU;
  float side = gl_VertexID == 6 ? 0. : float(gl_VertexID & 1) * 2. - 1.;
  float wind = sin(uTime * 1.3 + p.x * .7 + p.y * .4) * .5 + sin(uTime * 2.9 + turn * 3.) * .2 + (tex(p * .02 - uTime * .01, 0.).r - .5) * 1.6;
  vec2 lean = vec2(cos(turn), sin(turn)) * (.35 + .65 * r) + vec2(.18, .1) * (wind + .6);
  vec3 at = root + vec3(lean.x * v * v * tall, tall * v * (1. - .18 * dot(lean, lean) * v), lean.y * v * v * tall);
  float wide = max(.0034 + .004 * s, away / uFocal * .7) * (1. - v * .75);
  at += uRight * side * wide;
  gl_Position = place(at);
  vec3 sun = sunTint();
  float light = lit(at), face = .55 + .45 * abs(cos(turn));
  vec3 leaf = mix(vec3(.07, .115, .018), vec3(.21, .175, .034), clamp(how.z * .9 + (s - .5) * .8, 0., 1.));
  if (s > .93) leaf = mix(leaf, vec3(.36, .28, .13), v);
  vec3 c = leaf * (vec3(.4, .48, .58) * (.3 + .7 * v) + sun * 1.35 * light * face * (.2 + 2.1 * v));
  /* wet tips */
  c += sun * light * step(.8, fract(aBlade.z * 91.7)) * v * v * v * .22 * (.6 + .4 * sin(uTime * 2. + turn * 9.));
  float haze = 1. - exp(-away / 420.);
  vColour = grade(mix(c, vec3(.15, .165, .17), haze * .7), vec2(0.));
}`

const BLADE_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vColour;
out vec4 frag;
void main() { frag = vec4(vColour, 1.); }`

const RAIN_VERTEX = `${COMMON}${PLACE}
in vec3 aDrop;
in vec2 aFall;
uniform float uQuiet;
out vec4 vColour;
void main() {
  vec3 p = vec3(aDrop.x, mod(aDrop.y - aFall.x * uTime, TOP), aDrop.z);
  vec3 back = max(bow(normalize(p - uEye)), 0.) * uReveal;
  float luma = max(back.r, max(back.g, back.b)), depth = dot(p - uPos, uFwd);
  /* drops on the bow glint a little larger, but stay streaks: big blocks read as pixels */
  float size = clamp(96. / max(depth, .5) * aFall.y, .6, 2.4) * (1. + .35 * min(luma, 1.));
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  bool onBow = luma > .035;
  gl_Position = depth < .5 ? vec4(0., 0., -2., 1.) : place(p);
  /* from the eye the falling streaks draw out and thin */
  gl_Position.xy += corner * mix(vec2(onBow ? .3 : .4, onBow ? 1.2 : 1.1), vec2(.26, 3.4), uBow) * size * 2. / uView * gl_Position.w;
  float near = .05 + .04 * aFall.y;
  vColour = onBow ? vec4(min(near + back, 1.), uQuiet * min(.22 + luma * .4, .7) * mix(1., .5, uBow)) : vec4(.59, .62, .67, uQuiet * mix(.5, .19, uBow));
  vColour.rgb *= vColour.a;
}`

const RAIN_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 vColour;
out vec4 frag;
void main() { frag = vec4(vColour.rgb, 0.); }`

/** Tiling noise. r: slow swells, g: finer grain, b: rounded lumps, a: grit. */
function makeNoise() {
  const n = NOISE, out = new Uint8Array(n * n * 4)
  let state = 7
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 0x100000000 }
  const layer = (cells: number) => {
    const grid = Float32Array.from({ length: cells * cells * 2 }, (_, i) => i)
    for (let i = 0; i < cells * cells; i++) { const a = random() * Math.PI * 2; grid[i * 2] = Math.cos(a); grid[i * 2 + 1] = Math.sin(a) }
    const field = new Float32Array(n * n), ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
      const at = (a: number, b: number) => { const k = (((j + b) % cells) * cells + ((i + a) % cells)) * 2; return grid[k] * (f - a) + grid[k + 1] * (g - b) }
      const s = ease(f), t = ease(g), low = at(0, 0) + (at(1, 0) - at(0, 0)) * s, top = at(0, 1) + (at(1, 1) - at(0, 1)) * s
      field[y * n + x] = low + (top - low) * t
    }
    return field
  }
  const lumps = (cells: number) => {
    const spots = Float32Array.from({ length: cells * cells * 2 }, () => random()), field = new Float32Array(n * n)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v)
      let best = 9
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
        const k = (((j + b + cells) % cells) * cells + ((i + a + cells) % cells)) * 2
        best = Math.min(best, Math.hypot(i + a + spots[k] - u, j + b + spots[k + 1] - v))
      }
      field[y * n + x] = 1 - Math.min(best, 1)
    }
    return field
  }
  const octaves = [4, 8, 16, 32, 64].map(layer), fine = [16, 32, 64, 128].map(layer), big = lumps(8), small = lumps(20)
  for (let i = 0; i < n * n; i++) {
    const r = octaves.reduce((sum, o, k) => sum + o[i] * 0.58 ** k, 0), g = fine.reduce((sum, o, k) => sum + o[i] * 0.66 ** k, 0)
    out[i * 4] = Math.max(0, Math.min(255, (0.5 + r * 0.62) * 255))
    out[i * 4 + 1] = Math.max(0, Math.min(255, (0.5 + g * 0.6) * 255))
    out[i * 4 + 2] = Math.max(0, Math.min(255, (big[i] * 0.72 + small[i] * 0.28) * 255))
    out[i * 4 + 3] = random() * 255
  }
  return out
}

type Slots = Record<string, WebGLUniformLocation | null>
export type WeatherFrame = { camera: Camera; eye: Vec3; sunElevation: number; bow: number; second: boolean; time: number; still: boolean; drops: number; profile: RainbowProfile; reveal?: number; painted?: Painted }

export function openWeather(canvas: HTMLCanvasElement, drops: RainDrops) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: false, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' })
  if (!gl) return null
  const phone = matchMedia('(pointer: coarse)').matches
  const blades = phone ? 16000 : 44000, tile = phone ? 13 : 21
  const buffers: WebGLBuffer[] = []
  let programs: Array<{ program: WebGLProgram; slots: Slots }> = []
  let maskTexture: WebGLTexture | null = null, shownMask = ''
  let profileTexture: WebGLTexture | null = null, noiseTexture: WebGLTexture | null = null, shownProfile: RainbowProfile | null = null
  let bladeShape: WebGLVertexArrayObject | null = null, rainShape: WebGLVertexArrayObject | null = null, plain: WebGLVertexArrayObject | null = null
  let budget = phone ? 1_000_000 : 2_300_000, slow = 0, seen = 0, last = 0, retries = 0, gaveUp = 0
  const fine = new Fine(0.5)
  let stillKey = ''
  let verySlowFrames = 0
  let useDiagram = false

  const build = (vertex: string, fragment: string, names: string[] = []) => {
    const program = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`rainbow weather: ${gl.getShaderInfoLog(shader)}`)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    names.forEach((name, i) => gl.bindAttribLocation(program, i, name))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('rainbow weather: shader link failed')
    gl.useProgram(program)
    const slots: Slots = {}
    for (const name of ['uRes', 'uView', 'uFocal', 'uShiftX', 'uBow', 'uSecond', 'uTime', 'uStep', 'uPos', 'uRight', 'uUp', 'uFwd', 'uEye', 'uSun', 'uProfile', 'uNoise', 'uCentre', 'uTile', 'uQuiet', 'uReveal', 'uMask']) slots[name] = gl.getUniformLocation(program, name)
    gl.uniform1i(slots.uProfile, 0)
    gl.uniform1i(slots.uNoise, 1)
    gl.uniform1i(slots.uMask, 2)
    return { program, slots }
  }

  const instanced = (data: Float32Array, sizes: number[]) => {
    const shape = gl.createVertexArray()!
    gl.bindVertexArray(shape)
    const buffer = gl.createBuffer()!
    buffers.push(buffer)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    const stride = sizes.reduce((a, b) => a + b, 0) * 4
    let offset = 0
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset)
      gl.vertexAttribDivisor(i, 1)
      offset += size * 4
    })
    return shape
  }

  const start = () => {
    programs = [build(FULL, SCENE), build(RAIN_VERTEX, RAIN_FRAGMENT, ['aDrop', 'aFall']), build(BLADE_VERTEX, BLADE_FRAGMENT, ['aBlade'])]
    plain = gl.createVertexArray()
    const rain = new Float32Array(drops.count * 5)
    for (let i = 0; i < drops.count; i++) rain.set([drops.x[i], drops.y[i], drops.z[i], drops.speed[i], drops.size[i]], i * 5)
    rainShape = instanced(rain, [3, 2])
    bladeShape = instanced(Float32Array.from({ length: blades * 4 }, () => Math.random()), [4])
    noiseTexture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, noiseTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE, NOISE, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeNoise())
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    shownProfile = null
    maskTexture = null
    shownMask = ''
  }

  const showMask = (painted?: Painted) => {
    const key = painted ? `${painted.height}/${painted.version}` : 'none'
    if (key === shownMask) return
    maskTexture ??= gl.createTexture()
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, maskTexture)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, painted?.width ?? 1, painted?.height ?? 1, 0, gl.RED, gl.UNSIGNED_BYTE, painted?.data ?? new Uint8Array(1))
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
    shownMask = key
  }

  const showProfile = (profile: RainbowProfile) => {
    const bins = profile.red.length, data = new Float32Array(bins * 8)
    for (let i = 0; i < bins; i++) {
      data.set([profile.red[i], profile.green[i], profile.blue[i], 1], i * 4)
      data.set([profile.baseRed[i], profile.baseGreen[i], profile.baseBlue[i], 1], (bins + i) * 4)
    }
    profileTexture ??= gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, profileTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, bins, 2, 0, gl.RGBA, gl.FLOAT, data)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
    shownProfile = profile
  }

  const lost = (event: Event) => event.preventDefault()
  const restored = () => {
    profileTexture = null
    buffers.length = 0
    try { start() } catch { programs = [] }
  }
  try { start() } catch { return null }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)

  return {
    draw({ camera, eye, sunElevation, bow, second, time, still, drops: rainAlpha, profile, reveal = 1, painted }: WeatherFrame) {
      /* a machine that cannot keep up gets fewer pixels, not fewer frames */
      const now = performance.now(), gap = now - last
      // A short hiccup must not cost the visitor the whole sky: try again, twice at most.
      if (useDiagram && retries < 2 && now - gaveUp > 6000) {
        retries++
        useDiagram = false
        verySlowFrames = last = 0
      }
      if (useDiagram || gl.isContextLost() || !programs.length) return false
      // The normal budget loop discards gaps above 200 ms. If the driver
      // cannot even draw ten frames a second, use the cached CPU sky.
      // Skip first paints, still frames and pauses in a background tab.
      if (last && !still && !fine.on && !document.hidden && gap > 100 && gap < 2000) {
        verySlowFrames++
        if (verySlowFrames >= 5) {
          useDiagram = true
          gaveUp = now
          return false
        }
      } else verySlowFrames = 0
      last = now
      if (fine.tick(gap / 1000) || fine.on) slow = seen = 0
      else if (gap < 200) { slow += strain(gap); seen++ }
      if (seen === 45) {
        if (slow / seen > 21 && budget > 420_000) budget *= 0.72
        slow = seen = 0
      }
      const ratio = fine.ratio(camera.width, camera.height, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (camera.width * camera.height))))
      const w = Math.round(camera.width * ratio), h = Math.round(camera.height * ratio)
      // With motion reduced, no rain, cloud or grass field should be
      // resubmitted to the GPU until the visitor changes something.
      const key = still && !fine.on ? [w, h, camera.focal, camera.shiftX, ...camera.position, ...camera.forward, ...eye, sunElevation, bow, second, rainAlpha, time, reveal, reveal < 1 && painted?.version].join('/') : ''
      if (key && key === stillKey && shownProfile === profile) return true
      stillKey = key
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
      gl.viewport(0, 0, w, h)
      if (shownProfile !== profile) showProfile(profile)
      showMask(reveal < 1 ? painted : undefined)
      const near = camera.position[1] < 7
      const common = ({ program, slots }: { program: WebGLProgram; slots: Slots }) => {
        gl.useProgram(program)
        gl.uniform2f(slots.uRes, w, h)
        gl.uniform2f(slots.uView, camera.width, camera.height)
        gl.uniform1f(slots.uFocal, camera.focal * (w / camera.width))
        gl.uniform1f(slots.uShiftX, camera.shiftX * (w / camera.width))
        gl.uniform1f(slots.uBow, bow)
        gl.uniform1f(slots.uSecond, second ? 1 : 0)
        gl.uniform1f(slots.uReveal, reveal)
        gl.uniform1f(slots.uTime, time)
        gl.uniform1f(slots.uStep, profile.stepDeg)
        gl.uniform1f(slots.uTile, tile)
        gl.uniform3fv(slots.uPos, camera.position)
        gl.uniform3fv(slots.uRight, camera.right)
        gl.uniform3fv(slots.uUp, camera.up)
        gl.uniform3fv(slots.uFwd, camera.forward)
        gl.uniform3fv(slots.uEye, eye)
        gl.uniform3fv(slots.uSun, sunlightDirection(sunElevation))
        return slots
      }
      gl.disable(gl.BLEND)
      gl.disable(gl.DEPTH_TEST)
      gl.bindVertexArray(plain)
      common(programs[0])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (rainAlpha > 0.01) {
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE)
        gl.bindVertexArray(rainShape)
        gl.uniform1f(common(programs[1]).uQuiet, rainAlpha)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drops.count)
        gl.disable(gl.BLEND)
      }
      if (near) {
        gl.enable(gl.DEPTH_TEST)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.bindVertexArray(bladeShape)
        const slots = common(programs[2]), level = Math.hypot(camera.forward[0], camera.forward[2]) || 1
        gl.uniform2f(slots.uCentre, camera.position[0] + (camera.forward[0] / level) * tile * 0.42, camera.position[2] + (camera.forward[2] / level) * tile * 0.42)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, BLADE_POINTS, blades)
      }
      gl.bindVertexArray(null)
      fine.show(gl)
      return true
    },
    close() {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      for (const buffer of buffers) gl.deleteBuffer(buffer)
      for (const { program } of programs) gl.deleteProgram(program)
      for (const texture of [profileTexture, noiseTexture, maskTexture]) gl.deleteTexture(texture)
      for (const shape of [plain, rainShape, bladeShape]) gl.deleteVertexArray(shape)
    },
  }
}
