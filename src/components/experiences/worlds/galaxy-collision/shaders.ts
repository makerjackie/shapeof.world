/** How the two galaxies are drawn: dust first, then smooth starlight behind and in front of it, then single clusters. */
import { KMS } from './orbit'

const noise = /* glsl */`
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float loop(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, n), b = mod(i.x + 1., n); return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x), mix(hash(vec2(a, i.y + 1.)), hash(vec2(b, i.y + 1.)), f.x), f.y); }`

/** One disc from above: young stars, glowing gas and clusters, dust, and how crowded the old stars are. `uKind` 0 is ours, 1 is Andromeda. */
export const planFragment = /* glsl */`in vec2 vUv; out vec4 o; uniform float uKind, uEdge;
${noise}
const float TAU = 6.2831853;
float cloud(float a, float r, float n, float k) { float s = 0., w = .5; for (int i = 0; i < 5; i++) { s += w * loop(vec2(a / TAU * n + 3.7, r * k + 11. * float(i)), n); n *= 2.; k *= 2.; w *= .55; } return s; }
float gap(float x) { return abs(mod(x + 3.14159, TAU) - 3.14159); }
void main() {
  vec2 p = (vUv * 2. - 1.) * uEdge * 1.1; float R = length(p) + 1e-3, a = atan(p.y, p.x) + 3.14159, l = log(R);
  bool ours = uKind < .5; float lean = tan(radians(ours ? 12.5 : 8.5)), wind = l / lean;
  // Everything trails: further out means further back.
  float bend = (cloud(a, l, 5., 1.7) - .5) * (ours ? .9 : 1.1), turn = a + wind + bend;
  float young = 0., dust = 0., many = ours ? 4. : 3.;
  for (float i = 0.; i < many; i++) {
    float far = gap(turn - i * TAU / many) * R * sin(atan(lean)), side = (mod(turn - i * TAU / many + 3.14159, TAU) - 3.14159) * R * sin(atan(lean));
    float strong = ours ? (mod(i, 2.) < .5 ? 1. : .62) : 1., wide = .24 + .02 * R;
    young += strong * exp(-pow(side / wide, 2.)); dust += strong * exp(-pow((side + wide * 1.15) / (wide * .62), 2.));
  }
  // Feathers: short side branches at a steeper angle, and patches everywhere.
  float feather = cloud(a + wind * .42, l, 40., 7.), patches = cloud(a + wind * .8, l, 22., 9.), fine = cloud(a + wind * .55, l, 96., 26.);
  float ring = ours ? exp(-pow((R - 4.6) / 1.1, 2.)) * .5 : exp(-pow((R - 10.4) / 1.25, 2.)) * 1.25 + exp(-pow((R - 15.) / 1.1, 2.)) * .45 + exp(-pow((R - 6.) / .7, 2.)) * .3;
  float inner = ours ? smoothstep(2.6, 5., R) : smoothstep(3., 9., R), outer = 1. - smoothstep(uEdge * .72, uEdge, R);
  float ridge = 1. - abs(2. * feather - 1.) * 2.2, web = 1. - abs(2. * fine - 1.) * 2.4;
  young = (young * .85 + ring * .8) * inner * outer * smoothstep(.22, .7, patches + .12) + .20 * inner * outer * patches;
  dust = (dust * 1.05 + ring * .9 + .30) * smoothstep(ours ? .8 : 1.4, ours ? 4. : 5., R) * outer * (.35 + 1.1 * max(ridge, 0.) + .65 * max(web, 0.)) * smoothstep(.12, .62, patches + .2);
  if (ours) { // The bar, with a dust lane along each leading edge.
    float c = .45, x = p.x * cos(c) + p.y * sin(c), y = -p.x * sin(c) + p.y * cos(c), on = 1. - smoothstep(3.6, 4.6, abs(x));
    dust += on * smoothstep(.5, 1.2, abs(x)) * exp(-pow((y + sign(x) * (.55 + .04 * x * x)) / .22, 2.)) * 1.3;
  }
  // Smaller than that, the disc looks the same in all directions: filaments, holes blown by dying stars, and round clusters.
  vec2 s = p * .62; float f = 0., w = .5, thread = 0.; for (int i = 0; i < 6; i++) { vec2 q = s + .35 * vec2(value(s * 1.3 + 9.), value(s * 1.3 + 27.)); float v = value(q); f += w * v; thread += w * (1. - abs(2. * v - 1.)); s = mat2(1.62, 1.21, -1.21, 1.62) * s + 5.7; w *= .56; }
  f /= 1.05; thread /= 1.05; dust *= .12 + 2.6 * smoothstep(.42, .95, thread) * smoothstep(.2, .62, f + .1); fine = mix(fine, smoothstep(.22, .72, f), .55);
  float spots = 0.; for (int k = 0; k < 2; k++) { vec2 g = p * (k == 0 ? 2.6 : 4.7) + float(k) * 31., c = floor(g), h = g - c - .5; float die = hash(c + 5.), size = .06 + .15 * pow(hash(c + 17.), 2.); h -= (vec2(hash(c + 1.), hash(c + 2.)) - .5) * .5; spots += step(1. - .5 * young * young, die) * exp(-dot(h, h) / (size * size)) * (.22 + .78 * pow(hash(c + 3.), 2.2)); }
   float lit = clamp(young * (.5 + 1.1 * fine), 0., 1.), knots = clamp(spots, 0., 1.);
  o = vec4(lit, knots, clamp(dust * .5, 0., 1.), clamp(.55 + .45 * young, 0., 1.));
}`

/** Sixteen wisps to build clouds of dust from. */
export const wispFragment = /* glsl */`in vec2 vUv; out vec4 o;
${noise}
float fbm(vec2 p) { float s = 0., w = .5; for (int i = 0; i < 5; i++) { s += w * value(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; w *= .53; } return s; }
void main() { vec2 g = vUv * 4., c = floor(g), p = fract(g) * 2. - 1.; float seed = c.x * 17. + c.y * 71.; vec2 q = p * 1.7 + seed; q += .9 * vec2(fbm(q + 3.1), fbm(q + 8.7)) - .45;
  float n = fbm(q * 1.35), r = 1. - abs(2. * fbm(q * 1.9 + 20.) - 1.), round = exp(-dot(p, p) * 3.2) * smoothstep(1., .72, length(p));
  o = vec4(round * clamp(.16 + 2.4 * (n * .55 + r * .6 - .62), 0., 2.) * .6); }`

/** Fine threads of dust, single bright stars and loose haze, for looking at a disc from nearby. The picture repeats. */
export const threadFragment = /* glsl */`in vec2 vUv; out vec4 o;
${noise}
float tile(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 a = mod(i, n), b = mod(i + 1., n); return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y); }
void main() { vec2 p = vUv; float n = 5., w = .5, s = 0., h = 0.; vec2 bend = vec2(tile(p * 6. + 3., 6.), tile(p * 6. + 47., 6.)) - .5; p += bend * .11;
  for (int i = 0; i < 7; i++) { float v = tile(p * n + float(i) * 13., n), r = 1. - abs(2. * v - 1.); s += w * r * r; h += w * v; n *= 2.; w *= .56; }
  float stars = 0.; for (int k = 0; k < 2; k++) { float m = k == 0 ? 90. : 210.; vec2 g = vUv * m, c = floor(g), q = g - c - .5; q -= (vec2(hash(c + 3.), hash(c + 9.)) - .5) * .6; stars += step(.82, hash(c + 31.)) * exp(-dot(q, q) * 26.) * (.3 + .7 * pow(hash(c + 77.), 3.)); }
  o = vec4(clamp(s / 1.12, 0., 1.), clamp(h / 1.12, 0., 1.), clamp(stars, 0., 1.), 1.); }`

const seeing = /* glsl */`
uniform vec3 uEye, uRight, uOver, uAhead; uniform vec4 uLens; uniform float uTall;
uniform vec3 uHome, uMove; uniform float uRest, uNear;
vec4 onScreen(vec3 d) { float z = dot(d, uAhead); return vec4(dot(d, uRight) / uLens.x + uLens.z * z, dot(d, uOver) / uLens.y + uLens.w * z, 0., z); }`
/**
 * Large soft patches are drawn into small pictures that lie beside the full one in the same texture, and put together
 * afterwards. That is much faster and looks the same. `uRooms` holds the corner and size of each picture in pixels.
 */
const rooms = /* glsl */`
uniform vec4 uRooms[4]; uniform vec2 uSheet; flat out vec4 vRoom;
vec4 seat(vec4 at, float px, out float shrink) { float k = px / uTall; int i = k > .085 ? 3 : k > .03 ? 2 : k > .0075 ? 1 : 0; vRoom = uRooms[i]; shrink = vRoom.w / uTall; return vec4(((at.xy / at.w * .5 + .5) * vRoom.zw + vRoom.xy) / uSheet * 2. - 1., 0., 1.); }`
const room = /* glsl */`flat in vec4 vRoom; void stay() { vec2 q = gl_FragCoord.xy - vRoom.xy; if (min(q.x, q.y) < 0. || q.x > vRoom.z || q.y > vRoom.w) discard; }
`
export const joinRooms = /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D uSheetOf; uniform vec4 uRooms[4]; uniform vec2 uSheet; uniform float uGain;
vec4 pick(vec4 r, vec2 q) { return texture(uSheetOf, (r.xy + clamp(q, vec2(.5), r.zw - .5)) / uSheet); }
vec4 soft(vec4 r) { vec2 q = vUv * r.zw; vec4 s = pick(r, q) * .25; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; vec2 d = vec2(cos(a), sin(a)); s += pick(r, q + d) * .125 + pick(r, q + vec2(d.x - d.y, d.x + d.y)) * .0625; } return s; }
void main() { o = vec4((pick(uRooms[0], vUv * uRooms[0].zw) + soft(uRooms[1]) + soft(uRooms[2]) + soft(uRooms[3])).rgb * uGain, 1.); }`

const reading = /* glsl */`
layout(location=0) in vec3 aAt; layout(location=1) in vec3 aSpeed; layout(location=2) in vec4 aDice; layout(location=3) in vec4 aKind; layout(location=4) in vec4 aMark;
uniform sampler2D uPlan; uniform mat3 uDisc; uniform float uTurn, uWide, uHold, uAge;
/** What the disc looks like at this star: read from the plan while the disc is whole, carried along once it is torn. */
vec4 marks(vec3 d) {
  if (uHold >= 1.) return aMark;
  vec2 p = vec2(dot(d, uDisc[0]), dot(d, uDisc[1])); float c = cos(uTurn), s = sin(uTurn); p = vec2(p.x * c + p.y * s, p.y * c - p.x * s) / (uWide * 2.2) + .5;
  return mix(textureLod(uPlan, p, 0.), aMark, uHold);
}
float born() { return aDice.w * 42.5; }
/** Once the discs are torn, gas near the hearts no longer lies in tidy rings and lanes. */
float calm(float a, float b, float most) { return mix(1., smoothstep(a, b, born()), uHold * most); }
/** Torn-out stars are further apart, so each has to stand for more room. */
uniform float uFewer;
float room(vec3 d) { return uFewer * .02 * exp2(aKind.x * 9.107) * mix(1., clamp(length(d) / max(born(), 2.5), 1., 3.6) * (1. + .5 * uAge), uHold); }`

/** Remembers the marks of every star at the moment the discs begin to tear. */
export const markVertex = /* glsl */`${reading}
flat out uint oMark; uniform vec3 uHome;
void main() { uvec4 q = uvec4(round(clamp(marks(aAt - uHome), 0., 1.) * 255.)); oMark = q.x | q.y << 8 | q.z << 16 | q.w << 24; gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; }`

const layers = /* glsl */`
uniform vec4 uDeep;
/** Depth, counted from the centre of a galaxy, or in doublings when we sit inside the dust ourselves. */
float deep(float z, vec2 k) { return k.y > 0. ? clamp((z - k.x) / k.y, -5., 5.) : log2(max(z, .06)); }`

export const dustVertex = /* glsl */`${seeing}${reading}${layers}${rooms}
uniform float uDust, uLeft; out vec3 vWhere; flat out vec4 vTurn; flat out vec3 vTile;
void main() {
  vec3 d = aAt - uHome, x = aAt + uMove + aSpeed * uRest * ${KMS.toFixed(5)} - uEye; vec4 at = onScreen(x); vec4 m = marks(d);
  float s = room(d) * (1.5 + 1.3 * aDice.x) * mix(1., 1.35, uHold), far = length(x), px = s / (at.w * uLens.y) * uTall * .5, tau = uDust * mix(1., .52, uHold) * calm(.6, 4.6, .85) * m.b * (.7 + .6 * aKind.y) / (s * s) * smoothstep(uNear * .5, uNear * 1.6, far);
  tau *= step(aDice.y, uLeft); float show = clamp(px, 2.2, uTall * .3); tau *= (px * px) / (show * show);
  float big = max(show * 5., 2.); if (at.w < .02 || tau < 1e-4) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; return; }
  // Wisps lie along the way the gas is moving.
  vec2 run = vec2(dot(aSpeed, uRight), dot(aSpeed, uOver)); float a = atan(run.y, run.x) + (aDice.z - .5) * 1.1; float flat_ = mix(.42, .8, aKind.y);
  vTurn = vec4(cos(a), sin(a), 1., 1. / flat_); vTile = vec3(floor(fract(aDice.z * 7.3) * 4.), floor(fract(aDice.x * 5.1) * 4.), smoothstep(10., 40., big));
  float z = deep(at.w, uDeep.xy); vWhere = tau * vec3(1., z, z * z); float shrink; gl_Position = seat(at, px, shrink); gl_PointSize = max(big * shrink, 2.);
}`
export const dustFragment = /* glsl */`${room}in vec3 vWhere; flat in vec4 vTurn; flat in vec3 vTile; uniform sampler2D uWisps; out vec4 o;
void main() { stay(); vec2 p = gl_PointCoord * 2. - 1.; p.y = -p.y; vec2 q = vec2(p.x * vTurn.x + p.y * vTurn.y, p.y * vTurn.x - p.x * vTurn.y) * vTurn.zw; if (max(abs(q.x), abs(q.y)) > .98) discard;
  o = vec4(vWhere * mix(.34 * (exp(-3.4 * dot(q, q)) - .033) * step(dot(q, q), 1.), texture(uWisps, (vTile.xy + q * .5 + .5) / 4.).r, vTile.z), 0.); }`

const shade = /* glsl */`${layers}
uniform sampler2D uDustA, uDustB;
float before(vec4 m, float z) { if (m.x < 2e-3) return 0.; float mean = m.y / m.x, wide = sqrt(max(m.z / m.x - mean * mean, 6e-3)); return m.x / (1. + exp(clamp(-1.7 * (z - mean) / wide, -30., 30.))); }
vec3 through(vec2 uv, float z) { float t = before(texture(uDustA, uv), deep(z, uDeep.xy)) + before(texture(uDustB, uv), deep(z, uDeep.zw)); return exp(-t * vec3(.80, 1., 1.22)); }`

/** Colours of starlight from cool and old to hot and young, in linear light. */
export const lightVertex = /* glsl */`${seeing}${reading}${rooms}
uniform float uLight, uYoung, uFade; uniform int uWhat; flat out vec4 vGlow; flat out float vDepth, vShape;
void main() {
  vec3 d = aAt - uHome, x = aAt + uMove + aSpeed * uRest * ${KMS.toFixed(5)} - uEye; vec4 at = onScreen(x); vec4 m = marks(d); float s = room(d), far = length(x); vec3 tint; float light;
  if (uWhat == 0) { s *= mix(1., 1.35, uHold); light = .4 + 1.2 * aKind.y; light *= mix(m.a, 1., aKind.w); tint = mix(vec3(1., .90, .78), vec3(1., .79, .55), aKind.z); }
  else { bool wide = aDice.x < .62; float out_ = clamp(length(d) / uWide - .6, 0., 1.) * uHold; light = uYoung * m.r * mix(1., .62, uHold) * calm(1., 6.5, .8) * (.6 + .8 * aKind.y) * (wide ? 2.7 : mix(1.15, .45, out_)); tint = mix(mix(vec3(.42, .62, 1.), vec3(.68, .82, 1.), aDice.y), vec3(.80, .86, 1.), out_ * .6); s *= wide ? mix(2.1, 3.2, out_) : 1.9; }
  float px = s / (at.w * uLens.y) * uTall * .5, show = clamp(px, .7, uTall * .16), peak = uLight * light / (s * s) * min(1., (px * px) / (.49)) * smoothstep(uNear * .5, uNear * 2.2, far) * uFade;
  if (at.w < .02 || peak < 1e-6) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; return; }
  vGlow = vec4(tint * peak, 0.); vDepth = at.w; vShape = 1.; float shrink; gl_Position = seat(at, px, shrink); gl_PointSize = max(2., show * 5.4 * shrink);
}`
export const lightFragment = /* glsl */`flat in vec4 vGlow; flat in float vDepth, vShape; ${shade}${room} out vec4 o;
void main() { stay(); vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; o = vec4(vGlow.rgb * (exp(-3.6 * r) - .0273) * through((gl_FragCoord.xy - vRoom.xy) / vRoom.zw, vDepth), 1.); }`

/** Clusters of new stars and the pink gas around them, small and sharp. */
export const sparkVertex = /* glsl */`${seeing}${reading}${shade}
uniform float uLight, uYoung, uFade, uClock; flat out vec3 vGlow; flat out float vSoft;
float die(float n) { return fract(sin(n * 127.1 + aDice.x * 311.7 + aDice.y * 74.7) * 43758.5453); }
void main() {
  vec3 d = aAt - uHome, x = aAt + uMove + aSpeed * uRest * ${KMS.toFixed(5)} - uEye; vec4 at = onScreen(x); vec4 m = marks(d); float far = length(x);
  // Each patch of gas lights up for a while, then waits its turn.
  float beat = uClock * 9. + aDice.z * 7., on = floor(beat), age = fract(beat), lit = calm(2., 7., .75) * step(die(on), clamp((m.g * .8 + m.r * m.r * .30 * uHold) * uYoung, 0., 1.)) * smoothstep(0., .1, age) * (1. - smoothstep(.55, 1., age));
  bool gas = fract(aDice.x * 13.7) < .24; float power = gas ? .5 + aKind.y : pow(aKind.y, 5.) * 9. + .25;
  vec3 tint = gas ? vec3(1., .22, .36) : mix(vec3(.50, .68, 1.), vec3(.86, .92, 1.), age); float s = gas ? .10 + .12 * aKind.y : .022;
  float px = s / (at.w * uLens.y) * uTall * .5, show = clamp(px, .62, uTall * (gas ? .02 : .0026)), peak = uLight * lit * power * (gas ? .45 : .42) / (s * s) * min(1., px * px / (.62 * .62)) * smoothstep(uNear, uNear * 3., far) * uFade;
  if (at.w < .02 || peak < 2e-4) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; return; }
  vGlow = tint * peak * through(at.xy / at.w * .5 + .5, at.w); vSoft = gas ? 0. : 1.; gl_Position = at; gl_PointSize = max(2., show * 5.);
}`
export const sparkFragment = /* glsl */`flat in vec3 vGlow; flat in float vSoft; out vec4 o; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; o = vec4(vGlow * (exp(-(vSoft > .5 ? 5. : 2.6) * r) - .0067), 1.); }`

/** Other galaxies, very far behind. */
export const farVertex = /* glsl */`layout(location=0) in vec4 aPlace; layout(location=1) in vec4 aLook; ${seeing}
flat out vec4 vLook; flat out vec3 vTint;
void main() { vec4 at = onScreen(aPlace.xyz); float px = aPlace.w * uTall / 900. / uLens.y * .5; vLook = vec4(aLook.xyz, px); vTint = mix(vec3(1., .62, .38), vec3(.55, .72, 1.), aLook.w); gl_Position = at.w > 0. ? vec4(at.xy, 0., at.w) : vec4(2., 2., 0., 1.); gl_PointSize = max(2., px * 7.); }`
export const farFragment = /* glsl */`flat in vec4 vLook; flat in vec3 vTint; uniform float uGain; out vec4 o;
void main() { vec2 p = (gl_PointCoord * 2. - 1.) * max(3.5, 1. / vLook.w); float c = cos(vLook.x * 6.28), s = sin(vLook.x * 6.28); p = vec2(p.x * c + p.y * s, (p.y * c - p.x * s) / mix(.22, 1., vLook.y)); float r = length(p); if (r > 3.5) discard;
  float arms = 1. + step(.55, vLook.z) * .7 * sin(2. * atan(p.y, p.x) + 5. * log(r + .2)) * smoothstep(.3, 1., r); o = vec4((vTint * exp(-1.9 * r) * arms + vec3(1., .85, .7) * exp(-7. * r) * .7) * uGain * smoothstep(3.5, 2.4, r) * (.25 + .75 * vLook.z), 1.); }`

/** A galaxy that is still whole, worked out for every pixel: light and dust are added up along the line of sight. */
export const wholeFragment = /* glsl */`in vec2 vUv; out vec4 o; uniform vec3 uRight, uOver, uAhead, uFrom; uniform vec4 uLens; uniform mat3 uDisc; uniform sampler2D uPlan, uThread; uniform float uTurn, uWide, uLength, uThick, uHeart, uBulge, uLight, uYoung, uDust, uFade, uPixel, uSeed;
const int N = 34;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec2 n = (vUv * 2. - 1. - uLens.zw) * uLens.xy; vec3 way = normalize(uAhead + uRight * n.x + uOver * n.y), d = way * uDisc, p = uFrom; float reach = uWide * 1.5, top = uWide * .42;
  // The part of the ray inside a flat box around the disc.
  float a = dot(d.xy, d.xy), b = dot(p.xy, d.xy), c = dot(p.xy, p.xy) - reach * reach, q = b * b - a * c; if (q < 0.) discard; q = sqrt(q); float t0 = (-b - q) / a, t1 = (-b + q) / a, dz = abs(d.z) < 1e-4 ? 1e-4 : d.z, z0 = (-top - p.z) / dz, z1 = (top - p.z) / dz;
  t0 = max(max(t0, min(z0, z1)), 0.); t1 = min(t1, max(z0, z1)); if (t1 <= t0) discard;
  float mid = clamp(-p.z / dz, t0, t1), jump = grain(gl_FragCoord.xy + uSeed) , cs = cos(uTurn), sn = sin(uTurn), last = t0; vec3 light = vec3(0.), pass = vec3(1.); bool met = -p.z / dz > t0 && -p.z / dz < t1;
  for (int i = 0; i < N; i++) {
    // Steps crowd together where the ray crosses the plane, because dust and new stars lie in a thin sheet.
    float u = (float(i) + 1.) / float(N) * 2. - 1., k = u * u * u * .82 + u * .18, t = u < 0. ? mid + (mid - t0) * k : mid + (t1 - mid) * k, wide = t - last, at = last + wide * jump; last = t; if (wide <= 0.) continue;
    vec3 x = p + d * at; float R = length(x.xy), h = abs(x.z); vec2 uv = vec2(x.x * cs + x.y * sn, x.y * cs - x.x * sn) / (uWide * 2.2) + .5; vec4 m = R < uWide * 1.09 ? textureLod(uPlan, uv, max(0., log2(at * uPixel / max(abs(dz), .25) / (uWide * 2.2) * float(textureSize(uPlan, 0).x)))) : vec4(0., 0., 0., .55);
    // Seen from nearby, finer threads show inside each cloud. They turn along with the plan and lie along the arms.
    vec2 y = (uv - .5) * uWide * 2.2; float near = at * uPixel / max(abs(dz), .3), fine = 1. - smoothstep(.02, .16, near), lod = max(0., log2(near / 6.5 * 1024.)); vec4 w1 = textureLod(uThread, y / 6.5, lod), w2 = textureLod(uThread, y.yx / 2.3 + .37, lod + 1.5);
    float dark = mix(1., .22 + 2.1 * smoothstep(.30, .86, w1.r * .62 + w2.r * .38), fine); m.b = clamp(m.b * dark + .10 * fine * smoothstep(.55, .9, w1.r) * step(2., R), 0., 1.4); m.r *= mix(1., .45 + 1.1 * w1.g, fine); m.a *= mix(1., .82 + .36 * w2.g, fine);
    float sheet = .055 + .004 * R, thin = exp(-h / sheet) / (2. * sheet), r = sqrt(R * R + x.z * x.z * 1.9) + .04, disc = exp(-R / uLength), s = 1. / cosh(min(h / uThick, 12.)), dusty = exp(-pow(h / (sheet * 1.5), 2.)) / (sheet * 2.66);
    float old = disc * s * s / (2. * uThick) * m.a * smoothstep(reach, reach * .7, R), bulge = uHeart * uBulge / (r * pow(r + uBulge, 3.)) * smoothstep(top, top * .5, h);
    float edge = exp(-R / (uLength * 1.8)); vec3 glow = mix(vec3(1., .90, .78), vec3(1., .82, .60), exp(-R / uLength)) * old + vec3(1., .80, .56) * bulge;
    glow += uYoung * thin * edge * (mix(vec3(.40, .60, 1.), vec3(.66, .80, 1.), m.g) * m.r * .75 );
    vec3 stop = exp(-uDust * m.b * dusty * wide * vec3(.68, 1., 1.34)); light += pass * glow * wide * (1. + stop) * .5; pass *= stop;
    // Clusters and glowing gas sit in the plane itself, so they stay sharp.
    if (met && t >= mid) { met = false; vec3 y = p + d * mid; float S = length(y.xy); if (S < uWide * 1.05) { vec2 w = vec2(y.x * cs + y.y * sn, y.y * cs - y.x * sn) / (uWide * 2.2) + .5; float far = mid * uPixel / max(abs(dz), .4), single = textureLod(uThread, (w - .5) * uWide * 2.2 / 4.4, max(0., log2(far / 4.4 * 1024.))).b * (1. - smoothstep(.01, .09, far)); light += pass * exp(-S / (uLength * 1.7)) * single / max(abs(dz), .35) * mix(vec3(1., .84, .66), vec3(.72, .84, 1.), smoothstep(3., 10., S)) * .55; float g = textureLod(uPlan, w, max(0., log2(mid * uPixel / max(abs(dz), .4) / (uWide * 2.2) * float(textureSize(uPlan, 0).x)))).g; light += pass * uYoung * exp(-S / (uLength * 2.2)) / max(abs(dz), .35) * (vec3(.74, .86, 1.) * pow(g, 2.5) * 2.6 + vec3(1., .26, .40) * smoothstep(.05, .4, g) * smoothstep(.95, .4, g) * .34); } }
  }
  o = vec4(light * uLight * uFade, mix(1., dot(pass, vec3(.33)), uFade));
}`

export const downFragment = /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec2 uPixel;
vec3 at(vec2 k) { return min(texture(uFrom, vUv + k * uPixel).rgb, vec3(30.)); }
void main() { o = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`
export const upFragment = /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec2 uPixel; uniform float uGain;
vec3 at(vec2 k) { return texture(uFrom, vUv + k * uPixel).rgb; }
void main() { o = vec4((at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625) * uGain, 1.); }`
/** Like a long exposure: faint tails and bright cores both keep their colour. */
export const finishFragment = /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D uLight, uGlow; uniform float uGain, uBloom, uFade, uSeed, uEyes;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = max(texture(uLight, vUv).rgb + texture(uGlow, vUv).rgb * uBloom, 0.) * uGain; float l = dot(c, vec3(.27, .55, .18)) + 1e-6;
  float s = asinh(l * 26.) / asinh(26. * 11.); vec3 k = mix(vec3(1.), c / l, .86 - .3 * s * s) * s; float top = max(k.r, max(k.g, k.b)); if (top > 1.) k = mix(k / top, vec3(1.), clamp((top - 1.) * .55, 0., .8));
  // By eye, in the dark: grey, and only the brightest parts.
  float dim = dot(c, vec3(.1, .6, .3)); k = mix(k, vec3(.72, .84, 1.) * pow(clamp(asinh(dim * 2.2) / asinh(24.), 0., 1.), 1.15) * .62, uEyes);
  k = pow(max(k, 0.), vec3(1.42)) * 1.04 * uFade;
  o = vec4(k + (grain(gl_FragCoord.xy + uSeed) - .5) / 255., 1.);
}`
