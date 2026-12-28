/** Paper and ink. Ink only ever darkens what is under it (the colours multiply), so lines may cross in any order and still look drawn. */

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`

/* ---------------------------------------------------------------- the picture of the desk */
export const PLATE_VERTEX = /* glsl */ `
in vec3 position; out vec2 vAt;
void main() { vAt = position.xy * .5 + .5; gl_Position = vec4(position.xy, .999, 1.); }`
export const PLATE_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uPlate; uniform vec4 uBox; uniform float uReady;
in vec2 vAt; out vec4 colour;
${NOISE}
void main() {
  vec3 c = texture(uPlate, (vAt - uBox.xy) * uBox.zw).rgb;
  // A little tooth, so the picture stays crisp where a large screen stretches it.
  c *= 1. + (hash(floor(gl_FragCoord.xy)) - .5) * .035;
  colour = vec4(mix(vec3(.13, .075, .045), c, uReady), 1.);
}`

/* ---------------------------------------------------------------- the holes that pull the paper along */
/** Two strips along the edges of the paper. The holes belong to the paper, so they travel with the ink. */
export const HOLES_VERTEX = /* glsl */ `
in vec3 position; uniform mat4 uCamera; uniform vec2 uLift; out vec2 vAt;
void main() {
  float s = clamp((position.x + uLift.x) / uLift.x, 0., 1.);
  vAt = position.xy; gl_Position = uCamera * vec4(position.xy, .032 + (uLift.y - .02) * s * s * (3. - 2. * s), 1.);
}`
export const HOLES_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uRight, uPer, uShow; uniform vec2 uClip; in vec2 vAt; out vec4 colour;
void main() {
  // Past the end of the roll, or under the bail.
  if (vAt.x < uClip.x || abs(vAt.x + .13) < .085) discard;
  vec2 p = vec2((fract((vAt.x + uRight * uPer) / .127) - .5) * .127, abs(vAt.y) - 1.372);
  float pixel = max(fwidth(vAt.y), 1e-4), hole = clamp((.0205 - length(p)) / pixel + .5, 0., 1.);
  float lip = clamp((.0205 - length(p + vec2(0., vAt.y > 0. ? .006 : -.006))) / pixel + .5, 0., 1.);
  colour = vec4(mix(vec3(1.), mix(vec3(.46, .33, .23), vec3(.30, .19, .12), lip), hole * uShow), 1.);
}`

/* ---------------------------------------------------------------- the sheet the butterfly stands on */
export const SHEET_VERTEX = /* glsl */ `
in vec3 position; uniform mat4 uCamera; uniform vec3 uCentre; out vec2 vAt;
void main() { vec3 p = vec3(position.xy * 200. + uCentre.xy, 0.); vAt = p.xy; gl_Position = uCamera * vec4(p, 1.); }`
export const SHEET_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uShow; uniform vec3 uCentre; uniform vec2 uSize;
in vec2 vAt; out vec4 colour;
${NOISE}
void main() {
  vec2 p = vAt - uCentre.xy, q = gl_FragCoord.xy / uSize - vec2(.62, .56);
  float cloud = noise(vAt * .8) * .6 + noise(vAt * 2.3 + 7.) * .4;
  float fibre = noise(vec2(vAt.x * 9. + noise(vAt * 3.) * 4., vAt.y * 70.)) * noise(vec2(vAt.x * 60., vAt.y * 8.) + 31.);
  // The grain fades where a pixel covers more paper than one fibre.
  float close = smoothstep(.02, .004, max(fwidth(vAt.x), fwidth(vAt.y)));
  float tooth = mix(.5, noise(vAt * 150.) * .6 + noise(vAt * 330.) * .4, close); fibre *= smoothstep(.05, .01, max(fwidth(vAt.x), fwidth(vAt.y)));
  vec3 c = mix(vec3(.905, .828, .690), vec3(.942, .880, .762), cloud);
  // The pool of lamplight, and the room falling away around it.
  float lamp = exp(-dot(p - vec2(-1.4, .6), p - vec2(-1.4, .6)) * .021);
  float edge = smoothstep(.36, 1.02, length(q * vec2(1.05, 1.1)));
  c *= mix(vec3(.80, .735, .655), vec3(1.035, 1.015, .97), lamp);
  c *= mix(vec3(1.), vec3(.76, .67, .56), edge);
  c *= 1. - .022 * smoothstep(.36, .75, fibre) + (tooth - .5) * .045;
  // A few flecks of darker pulp.
  vec2 cell = floor(vAt * 7.); float fleck = hash(cell);
  c *= 1. - .16 * step(.985, fleck) * smoothstep(.11, .03, length(fract(vAt * 7.) - .5 - (vec2(hash(cell + 3.), hash(cell + 9.)) - .5) * .6));
  colour = vec4(c, uShow);
}`

/* ---------------------------------------------------------------- a line of ink */
/**
 * Each point of a run is x, y, z and the time. On the desk it is a graph: time along the paper, x across it. `uFold`
 * folds the time away and lets y take its place; `uRise` lifts the line off the sheet by z. Then it is the attractor.
 */
export const LINE_VERTEX = /* glsl */ `
in vec4 prev, cur, next;
uniform mat4 uCamera; uniform vec3 uCentre; uniform vec2 uSize;
uniform float uRight, uPer, uHead, uScale, uFold, uRise, uWidth, uShadow, uCross;
uniform vec2 uLift, uLamp;
out float vTime, vAlong, vSide, vHalf, vSpeed, vDepth, vSoft;
float lift(float x) { float s = clamp((x + uLift.x) / uLift.x, 0., 1.); return .02 + (uLift.y - .02) * s * s * (3. - 2. * s); }
vec3 place(vec4 p) {
  float a = uHead - (uRight - p.w) * uPer;
  vec3 at = vec3(mix(a, uCentre.x + p.y * uScale, uFold), (p.x + uCross) * uScale, mix(lift(min(a, uHead)) + .012, .1 + p.z * uScale, uRise));
  at.z = mix(at.z, .1 + p.z * uScale * uRise, uFold);
  if (uShadow > 0.) { at.xy += uLamp * at.z; at.z = 0.; }
  return at;
}
void main() {
  vec3 here = place(cur);
  vec4 a = uCamera * vec4(place(prev), 1.), b = uCamera * vec4(here, 1.), c = uCamera * vec4(place(next), 1.);
  vec2 way = (c.xy / c.w - a.xy / a.w) * uSize; float far = length(way);
  way = far > 1e-5 ? way / far : vec2(1, 0);
  float side = float(gl_VertexID & 1) * 2. - 1.;
  // A wide soft shadow would pile up on itself where the line turns on the spot, so it gives way there.
  vec2 in2 = (b.xy / b.w - a.xy / a.w) * uSize, out2 = (c.xy / c.w - b.xy / b.w) * uSize;
  float turned = length(normalize(out2 + 1e-5) - normalize(in2 + 1e-5)) / max(far * .25, 1e-3) * uWidth * .5;
  vSoft = 1. / (1. + 2.2 * turned * turned);
  vSpeed = length(next.xyz - prev.xyz);
  // A pen that moves fast leaves less ink.
  float width = uWidth * mix(1.26, .8, smoothstep(.25, 2.1, vSpeed));
  vHalf = width * .5; float reach = vHalf + 1.2 + uShadow * width;
  b.xy += vec2(-way.y, way.x) * side * reach / uSize * 2. * b.w;
  vSide = side * reach; vTime = cur.w; vAlong = uHead - (uRight - cur.w) * uPer; vDepth = here.x - uCentre.x;
  gl_Position = b;
}`
export const LINE_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uInk; uniform float uAlpha, uShadow, uFold, uHead, uAge; uniform vec2 uTime, uClip;
in float vTime, vAlong, vSide, vHalf, vSpeed, vDepth, vSoft; out vec4 colour;
${NOISE}
void main() {
  if (vTime < uTime.x || vTime > uTime.y) discard;
  if (uFold < .02 && (vAlong > uHead || vAlong < uClip.x)) discard;
  float a;
  if (uShadow > 0.) a = exp(-vSide * vSide / (vHalf * vHalf) * .8) * vSoft;
  else {
    // The edge of the line is a little uneven, and a dry stroke skips on the tooth of the paper.
    float grain = noise(vec2(vTime * 210., vSide * .9 + 40.)), wobble = (noise(vec2(vTime * 90., sign(vSide) * 9.)) - .5) * .5;
    a = clamp(vHalf + .5 + wobble - abs(vSide), 0., 1.);
    a *= mix(1., smoothstep(.12, .5, grain), .22 + .3 * smoothstep(.8, 2.4, vSpeed));
    a *= mix(1., .62 + .38 * smoothstep(-1.2, 1.2, vDepth), uFold);
  }
  a *= uAlpha * mix(1., mix(.36, 1., smoothstep(uTime.y - 5., uTime.y - .2, vTime)), uAge);
  a *= smoothstep(uTime.x, uTime.x + .05, vTime);
  colour = vec4(mix(vec3(1.), uInk, a), 1.);
}`

/** The two wet drops where the lines are being drawn now. */
export const DROP_VERTEX = /* glsl */ `
in vec3 position; in vec3 ink; uniform mat4 uCamera; uniform float uSizePx; out vec3 vInk;
void main() { vInk = ink; gl_Position = uCamera * vec4(position, 1.); gl_PointSize = uSizePx; }`
export const DROP_FRAGMENT = /* glsl */ `
precision highp float; uniform float uAlpha, uSizePx; in vec3 vInk; out vec4 colour;
void main() {
  vec2 p = gl_PointCoord - .5; float r = length(p) * uSizePx, edge = uSizePx * .5 - 1.;
  float a = clamp(edge - r + .5, 0., 1.) * uAlpha;
  float shine = smoothstep(.13, .05, length(p - vec2(-.13, -.15)));
  colour = vec4(mix(vec3(1.), mix(vInk, vec3(.62), shine * .7), a), 1.);
}`
