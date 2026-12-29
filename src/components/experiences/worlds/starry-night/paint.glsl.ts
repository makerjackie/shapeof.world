import { AWAY, SKY, TALL } from './model'

const n = (value: number) => value.toFixed(6)

/** Paint starts a little inside the photograph, where the bare edge of the canvas ends. Past that the sky is mirrored. */
const INSIDE = `
vec2 inside(vec2 p) {
  p.x = .023 + abs(p.x - .023); p.x = .979 - abs(.979 - p.x); p.y = .01 + abs(p.y - .01);
  return vec2(p.x, min(p.y / ${n(SKY)}, .998));
}
`

/** Puts a spot of the painting at its depth, and that on the screen. Shared by everything that is drawn. */
const VIEW = `
uniform vec3 uEye; uniform mat3 uTurn; uniform vec2 uLens, uShift;
vec4 seen(vec2 p, float z) {
  float k = (${n(AWAY)} - z) / ${n(AWAY)};
  vec3 at = uTurn * (vec3((p.x - .5) * k, (${n(TALL / 2)} - p.y) * k, z) - uEye);
  float w = -at.z;
  return vec4(at.xy * uLens - uShift * w, w - .016, w);
}
`

/**
 * One stroke of paint: a ribbon laid along the direction field from its seed. The colour comes from the spot of the
 * painting where it began. The field is Van Gogh's; the hand and the button that lays everything flat only turn it.
 */
export const strokeVertex = `
layout(location = 0) in vec2 aCorner;            // along 0..1, across -1..1
layout(location = 1) in vec4 aSeed;              // x, y, depth, a random number
layout(location = 2) in vec4 aBrush;             // length, width, phase, how far it may drift
uniform sampler2D uSky, uFlow, uHand;
uniform float uClock, uFlat, uGrow, uSpill;
out vec2 vAt; out vec3 vColour; flat out float vRandom; flat out float vRatio; out vec2 vAlong; out float vFade; flat out float vTouch;
${VIEW}${INSIDE}
vec2 turnBy(vec2 d, float a) { float c = cos(a), s = sin(a); return vec2(d.x * c - d.y * s, d.x * s + d.y * c); }
float between(vec2 a, vec2 b) { return atan(a.x * b.y - a.y * b.x, dot(a, b)); }
vec4 handAt(vec2 p) { return texture(uHand, vec2(p.x, p.y / ${n(SKY)})); }
vec2 along;   // the way this stroke has been going, before anyone turns it
vec2 level;   // where it ends up when everything is laid flat; one answer for the whole stroke, or it would fold
vec2 way(vec2 p, vec4 hand) {
  // The field knows the line of the paint. Which way along it is settled once, at the seed, and then kept.
  vec2 at = inside(p), twice = texture(uFlow, vec2(at.x, min(at.y, .996) * .5)).rg * 2. - 1.;
  float angle = .5 * atan(twice.y, twice.x);
  vec2 d = vec2(cos(angle), sin(angle));
  if (dot(d, along) < 0.) d = -d;
  along = d;
  if (uFlat > 0.) d = turnBy(d, between(d, level) * uFlat);
  float share = hand.b * hand.b * (3. - 2. * hand.b);
  if (share > .002) d = turnBy(d, between(d, normalize(hand.rg * 2. - 1. + 1e-4)) * share);
  return d;
}
void main() {
  float age = fract(uClock + aBrush.z);
  vec4 first = handAt(aSeed.xy);
  // In the still sky only what the hand has touched drifts.
  float drift = aBrush.w * mix(1. + first.b * .9, first.b * 1.7, uFlat);
  float run = (age - .5) * drift + (aCorner.x - .5) * aBrush.x;
  vec2 p = aSeed.xy, d = vec2(1., 0.);
  float part = run / 5.;
  vec2 seat = inside(p);
  along = texture(uFlow, vec2(seat.x, .5 + max(seat.y, .004) * .5)).rg * 2. - 1.;
  level = vec2(along.x < 0. ? -1. : 1., 0.);
  for (int i = 0; i < 5; i++) { d = way(p, handAt(p)); p += d * part; }
  d = way(p, handAt(p));
  p += vec2(-d.y, d.x) * aCorner.y * aBrush.y * .5;
  vColour = textureLod(uSky, inside(aSeed.xy), 1.).rgb;
  vAt = aCorner; vRandom = aSeed.w; vRatio = aBrush.x / aBrush.y; vAlong = vec2(d.x, -d.y); vTouch = first.b;
  vFade = smoothstep(0., .16, age) * smoothstep(1., .82, age);
  bool past = aSeed.x < 0. || aSeed.x > 1. || aSeed.y < 0.;
  gl_Position = aSeed.w > uGrow * (past ? uSpill : 1.) ? vec4(2., 2., 2., 1.) : seen(p, aSeed.z);
}`

export const strokeFragment = `
in vec2 vAt; in vec3 vColour; flat in float vRandom; flat in float vRatio; in vec2 vAlong; in float vFade; flat in float vTouch;
out vec4 colour;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Hairs finer than a pixel would only shimmer: they fade out as the stroke gets small on the screen.
float hairs(float v, float u, float fine) {
  float r = vRandom * 61.;
  return .5 + (noise(vec2(v * 4.5 + r, u * .22 + r * 3.)) - .5) * .62 * (1. - smoothstep(.1, .3, fine)) + (noise(vec2(v * 11. + r * 2., u * .4 + r)) - .5) * .5 * (1. - smoothstep(.04, .13, fine));
}
void main() {
  float v = vAt.y, u = vAt.x * vRatio, r = vRandom * 61.;
  float fine = 2. / max(1., 2. / fwidth(v)), hair = hairs(v, u, fine);
  // The brush sets down in one lump and leaves in separate hairs.
  float start = u - .28 * noise(vec2(v * 3. + r, 1.)) - .32 * v * v, end = (vRatio - u) - 1.5 * noise(vec2(v * 6. + r, 7.)) * noise(vec2(v * 2. + r, 3.)) - .3 * v * v;
  float side = 1. - abs(v) - .2 * noise(vec2(u * .9 + r, v > 0. ? 2. : 9.));
  float soft = fwidth(v) * 1.2 + .05;
  float cover = smoothstep(0., .22 + soft, start) * smoothstep(0., .22 + soft, end) * smoothstep(0., soft + .06, side);
  cover *= mix(1., smoothstep(.2, .46, hair), .75 * smoothstep(.5, 1., vAt.x));
  float a = cover * vFade;
  if (a < .012) discard;
  // Thick paint: ridges left by the hairs, a lip along each side, light from the upper left.
  float step_ = .07, lip = smoothstep(.45, .8, abs(v)) * sign(v);
  float slope = (hairs(v + step_, u, fine) - hair) / step_ * .32 - lip * .75 + (v * -.18);
  vec2 across = vec2(-vAlong.y, vAlong.x);
  float light = clamp(slope, -1.3, 1.3) * dot(across, vec2(.5, -.86));
  vec3 c = vColour * (1. + (hair - .5) * .34 + (fract(vRandom * 17.) - .5) * .1);
  c *= 1. + light * .36;
  c += max(0., light - .25) * vec3(.10, .105, .09);
  c *= 1. + vTouch * .1;
  colour = vec4(clamp(c, 0., 1.) * a, a);
}`

/** The sheets cut from the photograph. aSpot runs 0..1 over the box uBox of the painting; depths are given at top and bottom. */
export const sheetVertex = `
layout(location = 0) in vec2 aSpot; layout(location = 1) in float aDepth;
uniform vec2 uFrom, uTo, uDepth; uniform float uSway, uTime;
out vec2 vSpot; out vec2 vPlace;
${VIEW}
void main() {
  vSpot = aSpot;
  vec2 p = mix(uFrom, uTo, aSpot);
  vPlace = p;
  float up = 1. - aSpot.y;
  p.x += uSway * up * up * (sin(uTime * .55 + aSpot.y * 3.) + .45 * sin(uTime * 1.13 + aSpot.y * 9.));
  gl_Position = seen(p, aDepth + mix(uDepth.x, uDepth.y, aSpot.y));
}`

export const sheetFragment = `
in vec2 vSpot; in vec2 vPlace; uniform sampler2D uPicture; uniform float uBlur, uShow, uFoot, uMend; uniform vec3 uNight;
out vec4 colour;
${INSIDE}
void main() {
  vec4 c = uBlur > 0. ? textureLod(uPicture, inside(vPlace), uBlur) : texture(uPicture, vSpot);
  // The bare edge of the canvas is covered until the painting hangs on the wall.
  if (uMend > 0.) c = mix(c, texture(uPicture, vec2(inside(vPlace).x, vSpot.y)), uMend);
  c.rgb = mix(c.rgb, uNight * c.a, uFoot * smoothstep(.45, 1., vSpot.y));
  colour = c * uShow;
}`

/** What is around the canvas: night while we are close to it, a wall with a shadow once we step back. */
export const wallVertex = `
layout(location = 0) in vec2 aSpot; out vec2 vSpot; ${VIEW}
void main() { vSpot = mix(vec2(-.3), vec2(1.3), aSpot); gl_Position = seen(vec2(vSpot.x, vSpot.y * ${n(TALL)}), -.02); }`
export const wallFragment = `
in vec2 vSpot; uniform float uShow; out vec4 colour;
void main() {
  vec2 q = abs(vec2(vSpot.x - .5, (vSpot.y - .5) * ${n(TALL)} - .012)) - vec2(.5, ${n(TALL / 2)});
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
  float a = (.5 * exp(-max(d, 0.) / .012) + .22 * exp(-max(d, 0.) / .05)) * uShow;
  colour = vec4(vec3(.09, .07, .05) * a, a);
}`
