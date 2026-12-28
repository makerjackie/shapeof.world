/**
 * The Earth at any age, drawn from the terrain of the plates.
 * 1. A small map says which plate every spot belongs to right now (computed on the chip from today's plates, turned back).
 * 2. For each pixel, that plate's own turn finds the same piece of ground in the pictures before and after, so a coast
 *    moves instead of fading. Colour follows warmth and rain.
 * 3. Light from the side, shadows of the mountains, sea by its depth, a little air, the Moon.
 *    No clouds: the land is what there is to see. Only the first steam of the young Earth hides it.
 */
import * as T from 'three'
import type { Era } from './eras'
import { mix, SHEETS, type Look } from './model'
import { Plates, PLATES, RANK, type V3 } from './plates'
import { Fill, lightTarget } from './stage'

const flat = (w: number, h: number): T.WebGLRenderTarget => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthBuffer: false })

/** A block of noise that repeats: r large billows, g small billows, b distance to the nearest crack, a grains. */
function noiseBlock(gl: T.WebGLRenderer, size: number) {
  const target = new T.WebGL3DRenderTarget(size, size, size, { format: T.RGBAFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false }); const t = target.texture; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping
  const fill = new Fill(/* glsl */`uniform float uZ; out vec4 o;
vec3 h3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float gn(vec3 p, float n) { vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float s = 0.;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), g = h3(mod(i + c, n)) * 2. - 1., w = mix(1. - u, u, c); s += dot(g, f - c) * w.x * w.y * w.z; } return s; }
float fbm(vec3 p, float n, int oct) { float a = 1., s = 0.; for (int k = 0; k < oct; k++) { s += a * gn(p * n, n); n *= 2.; a *= .5; } return s; }
float crack(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i; float a = 9., b = 9.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 c = vec3(float(x), float(y), float(z)), d = c + h3(mod(i + c, n)) - f; float l = dot(d, d); if (l < a) { b = a; a = l; } else if (l < b) b = l; } return sqrt(b) - sqrt(a); }
void main() { vec3 p = vec3(vUv, uZ); o = vec4(fbm(p, 4., 5) * .62 + .5, fbm(p + .37, 9., 4) * .7 + .5, clamp(crack(p + vec3(fbm(p, 6., 3), fbm(p + .3, 6., 3), fbm(p + .6, 6., 3)) * .06, 6.) * 1.15, 0., 1.), fbm(p + .71, 24., 2) * .8 + .5); }`, { uZ: { value: 0 } })
  for (let z = 0; z < size; z++) { fill.u.uZ.value = (z + 0.5) / size; fill.draw(gl, target as unknown as T.WebGLRenderTarget, z) } fill.dispose(); return target
}

const common = /* glsl */`
const float PI = 3.14159265;
uniform vec3 uEye, uRight, uUp, uAhead; uniform vec4 uLens; // half width, half height of the view at distance one, and its shift
vec3 rayAt(vec2 uv) { vec2 k = (uv * 2. - 1. - uLens.zw) * uLens.xy; return normalize(uAhead + uRight * k.x + uUp * k.y); }
float ball(vec3 e, vec3 d, float r) { float b = dot(e, d), h = b * b - dot(e, e) + r * r; return h < 0. ? -1. : -b - sqrt(h); }
vec2 flatten(vec3 p) { return vec2(atan(p.y, p.x) / (2. * PI) + .5, .5 - asin(clamp(p.z, -1., 1.)) / PI); }
`
/** Which plate, and is any of its ground still there: the shared part of the first pass. */
const claim = /* glsl */`uniform sampler2D uTurns, uToday; uniform float uAge; uniform int uRank[${PLATES}]; out vec4 o;
const float PI = 3.14159265;
void main() {
  float lon = (vUv.x - .5) * 2. * PI, lat = (.5 - vUv.y) * PI; vec3 p = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)); o = vec4(-1.);
  for (int k = 0; k < ${PLATES}; k++) {
    int id = uRank[k]; vec3 q = vec3(dot(texelFetch(uTurns, ivec2(id, 0), 0).xyz, p), dot(texelFetch(uTurns, ivec2(id, 1), 0).xyz, p), dot(texelFetch(uTurns, ivec2(id, 2), 0).xyz, p));
    vec2 uv = vec2(atan(q.y, q.x) / (2. * PI) + .5, .5 - asin(clamp(q.z, -1., 1.)) / PI); vec2 t = texelFetch(uToday, ivec2(min(vec2(719., 359.), uv * vec2(720., 360.))), 0).rg * 255.;
    if (int(t.x + .5) == id && t.y * 4. >= min(uAge, 1000.) - 2.) { o = vec4(floor(gl_FragCoord.xy), float(id), 1.); break; }
  }
}`
const spread = /* glsl */`uniform sampler2D uFrom; uniform int uJump; out vec4 o;
const float PI = 3.14159265;
vec3 at(vec2 c, vec2 s) { float lon = ((c.x + .5) / s.x - .5) * 2. * PI, lat = (.5 - (c.y + .5) / s.y) * PI; return vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)); }
void main() {
  ivec2 size = textureSize(uFrom, 0), me = ivec2(gl_FragCoord.xy); vec2 s = vec2(size); vec3 p = at(vec2(me), s); o = texelFetch(uFrom, me, 0); if (o.w > .75) return;
  float best = o.w > 0. ? dot(p, at(o.xy, s)) : -2.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = me + ivec2(x, y) * uJump; c.x = (c.x + size.x * 2) % size.x; c.y = clamp(c.y, 0, size.y - 1); vec4 v = texelFetch(uFrom, c, 0); if (v.w > 0.) { float d = dot(p, at(v.xy, s)); if (d > best) { best = d; o = vec4(v.xyz, .5); } } }
}`

const ground = /* glsl */`${common}
layout(location = 0) out vec4 oHeight; layout(location = 1) out vec4 oColour;
uniform sampler2D uPlates, uTurns, uA, uB, uFine, uGround, uDay; uniform sampler3D uNoise;
uniform float uAt, uAge, uPix, uTime, uFineSize; uniform vec4 uLand, uCold, uFire; // plants, rust, sink, today's own colours | snowball, ice age, sea drop, - | lava, heat, vents, -
float high(float v) { float s = v * 2. - 1.; return 8. * s * abs(s); }
vec4 noise(vec3 p) { return texture(uNoise, p); }
/** Height, warmest month, yearly mean, rain, in the picture before or after. */
vec4 past(sampler2D m, vec3 p) {
  vec2 uv = flatten(p); float h = high(textureLod(m, vec2(uv.x, clamp(uv.y * .8, .5 / 900., 719.5 / 900.)), 0.).r);
  vec2 c = vec2(clamp(uv.x * 360., .5, 359.5), 720. + clamp(uv.y * 180., .5, 179.5)) / vec2(1440., 900.);
  return vec4(h, textureLod(m, c, 0.).r * 110. - 60., textureLod(m, c + vec2(.25, 0.), 0.).r * 110. - 60., textureLod(m, c + vec2(.5, 0.), 0.).r);
}
vec4 cell(ivec2 c, ivec2 s) { c.x = (c.x + s.x) % s.x; c.y = clamp(c.y, 0, s.y - 1); return texelFetch(uPlates, c, 0); }
vec3 turned(int id, int r, vec3 p) { return vec3(dot(texelFetch(uTurns, ivec2(id, r), 0).xyz, p), dot(texelFetch(uTurns, ivec2(id, r + 1), 0).xyz, p), dot(texelFetch(uTurns, ivec2(id, r + 2), 0).xyz, p)); }
float cap(vec3 p, vec2 at, float r) { at = radians(at); vec3 c = vec3(cos(at.x) * cos(at.y), cos(at.x) * sin(at.y), sin(at.x)); return 1. - acos(clamp(dot(p, c), -1., 1.)) / radians(r); }
void main() {
  vec3 d = rayAt(vUv); float t = ball(uEye, d, 1.); oHeight = vec4(0.); oColour = vec4(0.); if (t < 0.) return;
  vec3 p = uEye + d * t; float slant = max(.12, -dot(p, d)), pixel = uPix * t / slant;
  // The ground under this pixel, blended over the seams between plates.
  ivec2 size = textureSize(uPlates, 0); vec2 g = flatten(p) * vec2(size) - .5; ivec2 c = ivec2(floor(g)); vec2 f = fract(g);
  vec4 h = vec4(0.); vec3 q = vec3(0.); float most = 0., held = 0.;
  int ids[4]; float w[4]; w[0] = (1. - f.x) * (1. - f.y); w[1] = f.x * (1. - f.y); w[2] = (1. - f.x) * f.y; w[3] = f.x * f.y;
  for (int k = 0; k < 4; k++) { vec4 v = cell(c + ivec2(k & 1, k >> 1), size); ids[k] = int(v.z + .5); held += w[k] * step(.75, v.w); }
  for (int k = 0; k < 4; k++) {
    if (w[k] <= 0.) continue; for (int j = k + 1; j < 4; j++) if (ids[j] == ids[k]) { w[k] += w[j]; w[j] = 0.; }
    vec4 v = mix(past(uA, turned(ids[k], 3, p)), past(uB, turned(ids[k], 6, p)), uAt); h += v * w[k]; if (w[k] > most) { most = w[k]; q = turned(ids[k], 0, p); }
  }
  // Small shapes come from the same ground today. They only roughen what is there and never make a coast.
  float fresh = 1. - smoothstep(0., 5., uAge), texel = 2. * PI / uFineSize, near = max(0., log2(pixel / texel)); vec2 uq = flatten(q);
  float wide = mix(2.2, 4.6, smoothstep(5., 260., uAge)) - log2(4096. / uFineSize), fine = high(textureLod(uFine, uq, near).r), rough = high(textureLod(uFine, uq, max(near, wide)).r), detail = fine - rough;
  vec4 n = noise(q * 1.7 + .13), m = noise(q * 6.3), e = noise(q * 21.); float speck = smoothstep(.02, .004, pixel);
  float made = ((m.r - .5) * .9 + (m.g - .5) * .5 + ((e.r - .5) * .34 + (e.g - .5) * .16) * speck), onLand = smoothstep(-.02, .12, rough), size_ = clamp(sqrt(max(h.x, .03) / max(rough, .18)), .3, 1.7);
  float bump = mix(made * (.1 + .42 * max(h.x, 0.)), detail * size_ * .9, onLand * held); if (h.x < 0.) bump *= .12;
  bump = mix(clamp(bump, -.62 * max(h.x, 0.) - .02 * step(h.x, 0.), 3.), detail, fresh);
  float sink = uLand.z * (.22 + 2.1 * smoothstep(.3, .72, n.r + (m.r - .5) * .35)), y = h.x + bump - sink * step(.001, uLand.z);
  if (uLand.z > .6) { float isle = smoothstep(.735, .8, n.g * .55 + m.g * .5) * min(1., uLand.z - .6); y = max(y, mix(y, .25 + 1.6 * e.r, isle)); }
  y += uCold.z;
  float up = max(y, 0.), warm = h.y - 6.5 * min(up, 2.) - 4. * max(up - 2., 0.), mean = h.z - 6.5 * up, dry = h.w * (1. + (m.r - .5) * .5 + (m.g - .5) * .3 + (e.g - .5) * .3 * speck) - (n.g - .5) * .06, lat = asin(clamp(p.z, -1., 1.));
  // Colour of bare or green ground.
  float hot = clamp((warm + 25. + (e.r - .5) * 3.) / 70., .01, .99), wet = clamp(dry, 0.02, .98); vec3 own = textureLod(uGround, vec2(hot, wet), 0.).rgb, bare = textureLod(uGround, vec2(max(hot, .56), .07), 0.).rgb;
  float grey = dot(bare, vec3(.3, .5, .2)); vec3 stone = vec3(grey) * vec3(.58, .55, .47), iron = mix(bare * vec3(.92, .74, .56), vec3(grey) * vec3(1.0, .64, .33), smoothstep(.38, .62, n.g)); bare = mix(stone, mix(stone, iron, .45 + .55 * smoothstep(.34, .6, n.r + (m.g - .5) * .3)), uLand.y) * (.5 + 1.0 * m.r) * mix(1., .66, smoothstep(.25, .6, wet)) * mix(1., .8, smoothstep(.5, 2.5, up)); bare = mix(bare, vec3(grey) * vec3(1.25, 1.02, .74), smoothstep(.52, .7, m.g * .5 + n.b * .55) * .35);
  float reach = smoothstep(.02, .3, wet - .62 * (1. - uLand.x) + .16 * (m.r - .5) - .05 * up); vec3 land = mix(bare, own, reach * smoothstep(0., .5, uLand.x));
  if (uLand.w > 0.) { vec3 seen = textureLod(uDay, uq, max(0., near - log2(uFineSize / 4096.))).rgb; land = mix(land, seen, uLand.w); }
  land = max(mix(vec3(dot(land, vec3(.3, .55, .15))), land, 1.28), 0.) * 1.04; // the photograph is a little pale
  // Ice: where even the warmest month freezes, the great sheets of the ice age, and the frozen globe.
  vec4 still = noise(p * 6.3); // floating ice belongs to the cold, not to a plate
  float ice = smoothstep(1.2, -1.6, warm + (m.g - .5) * 3.), float_ = smoothstep(-9.5, -13., mean + (still.r - .5) * 5.);
  float under = 0.; if (uCold.y > 0.) { float r = (m.r - .5) * .34 + (n.g - .5) * .2, s = ${SHEETS.map(([lat, lon, r]) => `cap(p, vec2(${lat.toFixed(1)}, ${lon.toFixed(1)}), ${r.toFixed(1)})`).reduce((a, b) => `max(${a}, ${b})`)}; float sheet = smoothstep(.0, .03, s + r * .5 - (1. - uCold.y) * .9) * step(-.14, h.x); ice = max(ice, sheet); under = sheet; y = mix(y, max(y, .05) + (1.5 * sqrt(max(s, 0.)) + .5 * (e.r - .5) + .4 * (m.g - .5)) * uCold.y, sheet); float_ = max(float_, smoothstep(.02, .1, (abs(lat) - radians(mix(74., p.z > 0. ? (p.x > 0. ? 57. : 48.) : 57., uCold.y))) + (still.r - .5) * .07)); }
  if (uCold.x > 0.) { float edge = mix(1.75, -.12, uCold.x) + (noise(p * 1.7 + .13).r - .5) * .5 + (still.r - .5) * .12, froze = smoothstep(0., .035, abs(lat) - edge); ice = max(ice, froze * smoothstep(.3, .52, .9 - max(0., y - .45) * .62 + (e.g - .5) * .6)); float_ = max(float_, froze); }
  float sea = step(y, 0.), white = mix(ice, float_, sea); float split = texture(uNoise, p * 1.35).b, split2 = texture(uNoise, p * 4.3 + .4).b;
  if (sea > .5) { n = noise(p * 1.7 + .13); m = still; e = noise(p * 21.); } // no seams between plates in the ice on the sea
  vec3 snow = mix(vec3(.80, .85, .90), vec3(.62, .74, .84), smoothstep(.45, .7, n.g) * .5); if (sea > .5) { float open = smoothstep(.05, .0, split) * .8 + smoothstep(.07, .0, split2) * .4 * speck; snow = mix(snow * .97, vec3(.09, .27, .39), clamp(open, 0., 1.)); snow = mix(snow, vec3(.40, .60, .70), uCold.x * smoothstep(.16, .03, split) * .55); snow = mix(snow, vec3(.33, .52, .60), uCold.x * smoothstep(.46, .7, m.r * .6 + n.g * .45) * .6); }
  snow *= (.9 + .2 * m.g) * mix(vec3(1.), vec3(.75, .755, .77) * (.72 + .52 * e.g), under); snow = mix(snow, vec3(.46, .37, .28), uCold.x * .62 * smoothstep(.5, .68, n.r + (e.r - .5) * .25) * smoothstep(.62, .12, abs(lat)));
  // Fire: a skin of dark rock over melt, and later single vents.
  float glow = 0.; if (uFire.x > 0. || uFire.z > 0.) {
    vec3 drift = q + (noise(q * .55 + uTime * .0011).rgb - .5) * .3; drift += (noise(drift * 2.1 - uTime * .0009).gra - .5) * .07; vec4 a = noise(drift * .5), b = noise(drift * 1.5 + .21), s = noise(drift * 4.6), z = noise(drift * 13.);
    float open = smoothstep(.44, .68, a.r * .7 + b.r * .35), veins = pow(clamp(1. - a.b * 3.4, 0., 1.), 2.6) + .7 * pow(clamp(1. - b.b * 3., 0., 1.), 3.) * (.35 + open) + .5 * pow(clamp(1. - s.b * 2.6, 0., 1.), 2.5) * (.12 + open);
    float lake = smoothstep(.56, .66, a.r * .55 + b.g * .3 + s.r * .16), swirl = .42 + .75 * smoothstep(.35, .75, s.r * .6 + z.r * .4) * smoothstep(.0, .3, s.b); glow = uFire.x * clamp(max(veins * (.55 + .7 * b.g), lake * swirl) * uFire.y, 0., 1.35) * (.8 + .4 * z.g);
    land = mix(land, vec3(.045, .034, .031) * (.3 + 1.5 * s.r * b.g * 1.6), uFire.x); y = mix(y, .3 + 1.1 * s.r - .5 * glow, uFire.x); sea *= 1. - uFire.x; white *= 1. - uFire.x;
    glow = max(glow, uFire.z * smoothstep(.775, .84, n.g * .55 + m.g * .5) * smoothstep(.3, .0, e.b) * 1.1 * step(0., y));
  }
  // Today's coast, carried along by the plates: it tells which old land became which.
  float coast = 0.; if (uAge > 5. && uAge < 545.) { float v = textureLod(uFine, uq, near + 1.3).r - .5, w_ = fwidth(v); coast = (1. - smoothstep(.55, 1.5, abs(v) / max(w_, 1e-4))) * step(abs(v), .1) * smoothstep(.35, .8, held) * smoothstep(5., 45., uAge); }
  oHeight = vec4(y, white, glow, coast); oColour = vec4(mix(land, snow, white), sea);
}`

const light = /* glsl */`${common}
out vec4 o;
uniform sampler2D uHeight, uColour, uNight, uMoonMap; uniform sampler3D uNoise;
uniform vec3 uSun, uMoon, uHit; uniform vec4 uAir, uSky, uMood, uMoonLook; uniform vec2 uTexel; uniform float uRelief, uPix, uSpin, uLights, uLine, uFlash, uGlowing, uShown; // uMood: open space, steam, green sea, light from all around
const float H = .0026, TOP = 1.022;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
/** How much air lies toward the Sun, counted in heights of the whole air straight up. */
float toSun(float h, float c) { float X = 1. / H, k = sqrt(X + h); if (c >= 0.) return k / (k * c + 1.) * exp(-h) * 1.0; float x0 = sqrt(max(0., 1. - c * c)) * (X + h); return 2. * sqrt(x0) * exp(min(X - x0, 6.)) - k / (1. - k * c) * exp(-h); }
vec3 through(float amount) { return exp(-min(amount, 60.) * (uAir.rgb * uAir.a + uSky.a * vec3(.55, .95, 1.75))); }
/** The steam over the molten Earth. */
float veil(vec3 p) {
  float a = uSpin, s = sin(a), c = cos(a); vec3 q = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); vec4 n = texture(uNoise, q * vec3(1.5, 1.5, 3.1) + .2), k = texture(uNoise, q * vec3(6., 6., 11.)), j = texture(uNoise, q * 30.);
  return smoothstep(1.02 - uMood.y, 1.42 - uMood.y, n.r * .74 + k.r * .2 + j.g * .1 + .02);
}
vec3 stars(vec2 uv) { vec2 k = (uv * 2. - 1.) * uLens.xy / uLens.y * 90.; vec2 i = floor(k), f = fract(k) - .5; float r = hash(vec3(i, 3.)), s = hash(vec3(i, 9.)); if (r < .955) return vec3(0.); vec2 at = (vec2(hash(vec3(i, 5.)), hash(vec3(i, 7.))) - .5) * .7; float d = length(f - at) / 90. * uLens.y; float big = uPix * (.55 + .9 * s * s); return mix(vec3(1., .82, .64), vec3(.72, .84, 1.), hash(vec3(i, 2.))) * exp(-d * d / (big * big)) * (.05 + .5 * pow(s, 5.)); }
vec3 place(vec2 uv, out float hit) { vec3 d = rayAt(uv); hit = ball(uEye, d, 1.); return uEye + d * hit; }
vec2 onPage(vec3 x) { vec3 v = x - uEye; return (vec2(dot(v, uRight), dot(v, uUp)) / dot(v, uAhead) / uLens.xy + uLens.zw) * .5 + .5; }
vec3 fire(float g) { return g * g * mix(vec3(1.5, .1, .006), vec3(3.2, .95, .12), smoothstep(.3, 1.2, g)) * 1.35; }
void main() {
  vec3 d = rayAt(vUv); float t = ball(uEye, d, 1.); vec3 c = vec3(0.); float side = -dot(uEye, d), low = length(uEye + d * side);
  if (t < 0.) {
    // Behind it: a dark room with a little warm light on the wall, or, for the story of the whole day, open space.
    vec2 w = (vUv * 2. - 1. - uLens.zw) * uLens.xy / uLens.y; float pool = exp(-dot(w - vec2(-.75, .5), w - vec2(-.75, .5)) * .62);
    c = mix(mix(vec3(.0052, .0046, .0042), vec3(.040, .0335, .027), pool), stars(vUv), uMood.x);
  } else {
    vec3 p = uEye + d * t; vec4 a = texture(uHeight, vUv), col = texture(uColour, vUv); float facing = clamp(-dot(p, d), 0., 1.), mu = dot(p, uSun);
    // Slopes from the heights beside this pixel.
    float hx, hy, k = uRelief / 6371.; vec3 px = place(vUv + vec2(uTexel.x, 0.), hx), py = place(vUv + vec2(0., uTexel.y), hy); vec3 n = p;
    if (hx > 0. && hy > 0.) { float ax = max(texture(uHeight, vUv + vec2(uTexel.x, 0.)).x, 0.), ay = max(texture(uHeight, vUv + vec2(0., uTexel.y)).x, 0.), a0 = max(a.x, 0.); vec3 v = cross(px * (1. + ax * k) - p * (1. + a0 * k), py * (1. + ay * k) - p * (1. + a0 * k)); n = normalize(mix(p, normalize(v) * sign(dot(v, p)), smoothstep(.06, .3, facing))); }
    // Mountains throw shadows: walk toward the Sun and see whether something higher stands in the way.
    float shade = 1.; vec3 toward = uSun - p * mu; float flat_ = max(length(toward), .01); toward /= flat_;
    if (mu > -.05 && uGlowing < .5) { float climb = max(mu, .03) / flat_, own = max(a.x, 0.) * k; for (int i = 1; i < 8; i++) { float s = .0032 * float(i) * (1. + .3 * float(i)), high = max(texture(uHeight, onPage(normalize(p + toward * s))).x, 0.) * k; shade = min(shade, 1. - .74 * clamp((high - own - s * climb - s * s * .5) / (.0006 + s * .11), 0., 1.)); } shade = mix(1., shade, smoothstep(.1, .35, facing)); }
    float high = clamp(a.x, 0., 9.), thick = toSun(high / 8.5 * .6, max(mu, -.18)); vec3 sun = min(vec3(1.), through(thick) / through(1.) * mix(1., .82, uAir.a * .5)) * smoothstep(-.03, .07, mu) * 2.75, sky = (uAir.rgb * uAir.a * 1.05 + uSky.rgb * uSky.a * .5) * smoothstep(-.2, .45, mu) * .42 + vec3(.052, .056, .066) * uMood.w * (.45 + .55 * facing);
    // Hills are cut a little deeper than the Sun alone would show them, as on a relief globe: light from the upper left, everywhere.
    vec3 lamp_ = uUp * .5 - uRight * .85; lamp_ = normalize(lamp_ - p * dot(lamp_, p)); float hill = mix(1., clamp(1. + dot(n - p, lamp_) * 2.1, .42, 1.75), (1. - uGlowing) * smoothstep(.05, .3, facing));
    // Sea: green over the shelves, blue on the slopes, dark over the deep. The floor shows through a little: ridges, trenches, old scars.
    float depth = max(0., -a.x) * 1000.; vec2 e = uTexel * 3.5, s2 = vec2(dot(uSun, uRight), dot(uSun, uUp)); s2 = normalize(s2 + 1e-4) * e; float span = 7. * uPix * t * 6371.; float rise = clamp((min(texture(uHeight, vUv - s2).x, 0.) - min(texture(uHeight, vUv + s2).x, 0.)) / span * 46., -.42, .5);
    vec3 abyss = mix(vec3(.0016, .0085, .030), vec3(.006, .036, .034), uMood.z), open = mix(vec3(.0045, .031, .078), vec3(.012, .07, .062), uMood.z), shelf = mix(vec3(.012, .104, .124), vec3(.035, .12, .085), uMood.z), bank = mix(vec3(.058, .232, .182), vec3(.08, .2, .13), uMood.z);
    vec3 water = mix(abyss, open, exp(-max(0., depth - 700.) / 2300.)); water = mix(water, shelf, exp(-depth / 420.)); water = mix(water, bank, exp(-depth / 75.)); water *= (1. + rise * (1. - exp(-depth / 500.))) * (.95 + .13 * texture(uNoise, p * 9.).g);
    vec3 half_ = normalize(uSun - d); float ruffle = texture(uNoise, p * 5.).r, nh = clamp(dot(p, half_), 0., 1.), al = mix(.05, .1, ruffle), q = nh * nh * (al - 1.) + 1., mirror = al / (PI * q * q), fres = .02 + .98 * pow(clamp(1. - facing, 0., 1.), 5.);
    float wet = col.a * (1. - a.y); vec3 albedo = mix(col.rgb, water, wet), base = albedo * mix(hill, 1., wet) * (sun * max(0., mix(mix(mu, dot(n, uSun), .6), mu, wet)) * mix(shade, mix(1., shade, .5), wet) + sky);
    base += wet * sun * min(mirror, 5.) * .03 * smoothstep(0., .12, mu) * (.4 + fres * 1.4) + wet * sky * fres * .5; base += (1. - col.a) * a.y * sky * .1;
    base += fire(a.z);
    if (uMood.y > .01) { float cloud = veil(p), bulk = veil(normalize(p + toward * .012)), lit = clamp(1. + (cloud - bulk) * 1.25, .4, 1.6); vec3 white = vec3(.80, .815, .83) * (sun * (max(0., mu) * .92 + .06 * smoothstep(-.1, .1, mu)) * lit + sky * 1.1) * (1. - .93 * uGlowing) + uGlowing * vec3(.16, .035, .006) * cloud; base = mix(base, white, cloud * mix(.95, .7, uGlowing)); }
    if (uLights > 0.) { float lod = max(0., log2(uPix * t / max(facing, .2) / (2. * PI / 2048.))); vec3 lamp = textureLod(uNight, flatten(p), max(0., lod - 1.)).rgb; float l = max(0., dot(lamp, vec3(.4, .4, .2)) - .035); base += vec3(1., .67, .33) * (l * 1.5 + l * l * 9.) * uLights * smoothstep(.06, -.12, mu) * 1.5; }
    if (uFlash > 0.) { // The asteroid: a white heart, a glowing cloud, smoke rolling outward, a ring of pressed air, and dust over everything.
      float r = acos(clamp(dot(p, uHit), -1., 1.)); vec4 big = texture(uNoise, p * 2.3), rag = texture(uNoise, p * 6.7), fine = texture(uNoise, p * 17.); float s = r * (1. + 1.5 * (big.r - .5) + .8 * (rag.r - .5)), puff = rag.r * .55 + big.g * .2 + fine.r * .25, f = uFlash;
      base = mix(base, vec3(.05, .036, .028) * (max(0., mu) * 1.6 + .1), min(.86, f * 1.4) * smoothstep(3.2, .2, r - 2.4 * (1. - f)) * .8);
      base = mix(base, vec3(.21, .135, .09) * (max(0., mu) * (.25 + 2.6 * smoothstep(.3, .75, puff)) + .06), f * smoothstep(.36, .27, s) * .97); float heat = smoothstep(.24, .02, s) * (.12 + 1.5 * smoothstep(.4, .68, puff));
      base += f * heat * mix(vec3(1.5, .2, .02), vec3(4.2, 1.7, .42), heat) + f * f * vec3(6., 4.1, 2.2) * exp(-s * s / .0011) * 2.6 + f * vec3(.5, .47, .42) * exp(-pow(clamp(abs(r - .5 + (rag.g - .5) * .03) / .014, 0., 9.), 2.)) * max(0., mu) * (.15 + .7 * big.g); }
    base = mix(base, vec3(.82, .80, .72) * (.16 + .95 * max(mu, 0.)), a.w * .6 * smoothstep(.05, .3, facing));
    // The equator, inlaid like the brass ring of an old globe.
    if (uLine > 0.) { float w = uPix * t / max(facing, .16), z = abs(p.z) / w; base *= 1. - .42 * uLine * smoothstep(3.4, 1.2, z); base = mix(base, vec3(.80, .60, .27) * (.42 + .75 * smoothstep(-.1, .5, mu)), uLine * smoothstep(1.5, .7, z) * smoothstep(.02, .16, facing) * .92); }
    c = base;
  }
  // The air between: light scattered once toward the eye.
  float dt0 = side - sqrt(max(0., TOP * TOP - low * low)); if (low < TOP) {
    dt0 = max(dt0, 0.); bool land = t > 0.; float end = land ? t : side, span = end - dt0; const int N = 9; vec3 add = vec3(0.), seen = vec3(1.); float ph = dot(d, uSun), ray = .75 * (1. + ph * ph), mie = .55 + .9 * pow(clamp(ph * .5 + .5, 0., 1.), 6.), jitter = .5;
    int halves = land ? 1 : 2; for (int s = 0; s < halves; s++) for (int k = 0; k < N; k++) {
      float u0 = float(k) / float(N), u1 = float(k + 1) / float(N), w0, w1; if (s == 0) { w0 = 1. - (1. - u0) * (1. - u0); w1 = 1. - (1. - u1) * (1. - u1); } else { w0 = 1. + u0 * u0; w1 = 1. + u1 * u1; }
      float a = dt0 + span * w0, b = dt0 + span * w1; vec3 x = uEye + d * mix(a, b, jitter); float r = length(x), h = max(0., (r - 1.) / H), rho = exp(-h) * (b - a) / H; vec3 tau = rho * (uAir.rgb * uAir.a + uSky.a * vec3(.55, .95, 1.75)), sun = through(toSun(h, dot(x, uSun) / r));
      seen *= exp(-tau * .5); add += seen * sun * smoothstep(-.16, .02, dot(x, uSun) / r) * rho * (uAir.rgb * uAir.a * ray * .135 + uSky.rgb * uSky.a * mie * .24); seen *= exp(-tau * .5);
    }
    c = c * seen + add * 2.75;
  }
  float m = ball(uEye - uMoon, d, uMoonLook.x), md = length(cross(uMoon - uEye, d)), apart = length(uMoon - uEye); if (t < 0. || apart < length(uEye)) {
    if (m > 0. || md < uMoonLook.x * 1.02) { vec3 mp = normalize(uEye + d * (m > 0. ? m : side) - uMoon); float mu = dot(mp, uSun), edge = smoothstep(uMoonLook.x, uMoonLook.x - 1.5 * uPix * length(uMoon - uEye), md); vec3 l = vec3(dot(mp, uRight), dot(mp, uUp), dot(mp, -uAhead));
      vec4 n = texture(uNoise, l * .55 + .3), k = texture(uNoise, l * 1.9); vec3 face = mix(vec3(.16, .155, .15) * (.55 + 1. * n.r + .3 * k.g), textureLod(uMoonMap, vec2(atan(l.x, l.z) / (2. * PI) + .5, .5 - asin(clamp(l.y, -1., 1.)) / PI), 0.).rgb * .55, uMoonLook.z) * max(0., mu) * 2.1;
      vec4 j = texture(uNoise, l * 4.4 + .1); float melt = clamp(.85 * pow(clamp(1. - k.b * 3.2, 0., 1.), 3.) * (.3 + 1.2 * n.r) + .6 * pow(clamp(1. - j.b * 2.6, 0., 1.), 3.) * smoothstep(.4, .62, n.r) + .95 * smoothstep(.58, .7, n.g * .6 + k.r * .4), 0., 1.15); vec3 hot = vec3(.06, .048, .043) * (.35 + 1.1 * k.r * j.r * 2.) * (max(0., mu) * 2.4 + .05) + fire(melt); c = mix(c, mix(face, hot, uMoonLook.y), edge); } }
  o = vec4(max(c, 0.) * uShown, 1.);
}`

export type Scene = { eye: V3; right: V3; up: V3; ahead: V3; lens: [number, number, number, number]; pixel: number; sun: V3; moon: V3; time: number; line: number; hit: V3; now: number; /** 0: the dark room of the main story; 1: open space. */ space: number }
export type Pictures = { fine: T.Texture; ground: T.Texture; day: T.Texture; night: T.Texture; moon: T.Texture }

export class Globe {
  readonly noise: T.WebGL3DRenderTarget
  private maps: [T.WebGLRenderTarget, T.WebGLRenderTarget]
  private table = new Float32Array(PLATES * 9 * 4)
  private turns: T.DataTexture
  private label: T.Texture
  private claim: Fill
  private spread: Fill
  readonly ground: Fill
  readonly light: Fill
  private heights: T.WebGLRenderTarget
  private last = ''
  /** The steam slowly goes round. */
  spin = 0.6

  constructor(private gl: T.WebGLRenderer, private plates: Plates, readonly pictures: Pictures, small: boolean) {
    this.noise = noiseBlock(gl, small ? 64 : 96); const w = small ? 360 : 480; this.maps = [flat(w, w / 2), flat(w, w / 2)]
    this.turns = new T.DataTexture(this.table, PLATES, 9, T.RGBAFormat, T.FloatType)
    this.label = new T.Texture(plates.picture as unknown as HTMLImageElement); Object.assign(this.label, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, flipY: false, colorSpace: T.NoColorSpace, needsUpdate: true })
    const empty = { value: null }, v3 = () => ({ value: new T.Vector3() }), v4 = () => ({ value: new T.Vector4() }), eye = () => ({ uEye: v3(), uRight: v3(), uUp: v3(), uAhead: v3(), uLens: v4(), uPix: { value: 0 } })
    this.claim = new Fill(claim, { uTurns: { value: this.turns }, uToday: { value: this.label }, uAge: { value: 0 }, uRank: { value: RANK } }); this.spread = new Fill(spread, { uFrom: { ...empty }, uJump: { value: 1 } })
    this.heights = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, count: 2 })
    this.ground = new Fill(ground, { ...eye(), uPlates: { value: null }, uTurns: { value: this.turns }, uA: { ...empty }, uB: { ...empty }, uFine: { value: pictures.fine }, uGround: { value: pictures.ground }, uDay: { value: pictures.day }, uNoise: { value: this.noise.texture }, uAt: { value: 0 }, uAge: { value: 0 }, uTime: { value: 0 }, uFineSize: { value: 2048 }, uLand: v4(), uCold: v4(), uFire: v4() })
    this.light = new Fill(light, { ...eye(), uHeight: { value: this.heights.textures[0] }, uColour: { value: this.heights.textures[1] }, uNight: { value: pictures.night }, uMoonMap: { value: pictures.moon }, uNoise: { value: this.noise.texture }, uSun: v3(), uMoon: v3(), uHit: v3(), uAir: v4(), uSky: v4(), uMood: v4(), uMoonLook: v4(), uTexel: { value: new T.Vector2() }, uRelief: { value: 20 }, uSpin: { value: 0 }, uLights: { value: 0 }, uLine: { value: 0 }, uFlash: { value: 0 }, uGlowing: { value: 0 }, uShown: { value: 1 } })
  }
  resize(w: number, h: number) { this.heights.setSize(w, h); this.light.u.uTexel.value.set(1 / w, 1 / h) }
  warm() { return Promise.all([this.claim, this.spread, this.ground, this.light].map(f => f.warm(this.gl))) }
  /** A better picture arrived. */
  swap(name: keyof Pictures, texture: T.Texture) { const old = this.pictures[name]; this.pictures[name] = texture; if (name === 'fine') { this.ground.u.uFine.value = texture; this.ground.u.uFineSize.value = (texture.image as { width: number }).width } if (name === 'day') this.ground.u.uDay.value = texture; if (name === 'night') this.light.u.uNight.value = texture; if (name === 'moon') this.light.u.uMoonMap.value = texture; if (old !== texture) old.dispose() }

  /** Works out who is where, only when time has moved. */
  private settle(age: number, a: Era, b: Era) {
    const key = `${age}|${a.age}|${b.age}`; if (key === this.last) return; this.last = key; const old = Math.max(age, 0)
    this.plates.table(old, old > 540 ? 540 : a.age, old > 540 ? 540 : b.age, this.table); this.turns.needsUpdate = true; this.claim.u.uAge.value = old; let from = 0; this.claim.draw(this.gl, this.maps[0])
    for (let jump = this.maps[0].width / 4; jump >= 1; jump = Math.floor(jump / 2)) { this.spread.u.uFrom.value = this.maps[from].texture; this.spread.u.uJump.value = Math.floor(jump); from = 1 - from; this.spread.draw(this.gl, this.maps[from]) }
    this.ground.u.uPlates.value = this.maps[from].texture
  }

  draw(age: number, look: Look, era: { a: Era; b: Era; at: number }, s: Scene, target: T.WebGLRenderTarget) {
    this.settle(age, era.a, era.b); const g = this.ground.u, l = this.light.u
    for (const u of [g, l]) { u.uEye.value.set(...s.eye); u.uRight.value.set(...s.right); u.uUp.value.set(...s.up); u.uAhead.value.set(...s.ahead); u.uLens.value.set(...s.lens); u.uPix.value = s.pixel }
    g.uA.value = era.a.texture; g.uB.value = era.b.texture; g.uAt.value = era.at; g.uAge.value = age; g.uTime.value = s.time; g.uLand.value.set(look.plants, look.rust, look.sink, s.now); g.uCold.value.set(look.snow, look.ice, 0.13 * look.ice, 0); g.uFire.value.set(look.lava, look.heat, age > 3000 ? Math.min(1, (age - 3000) / 900) * (1 - look.lava) : 0, 0)
    l.uSun.value.set(...s.sun); l.uMoon.value.set(...s.moon); l.uHit.value.set(...s.hit); l.uSpin.value = this.spin; l.uLine.value = s.line; l.uFlash.value = look.hit; l.uLights.value = look.lights; l.uGlowing.value = look.lava; l.uShown.value = 1 - 0.42 * look.snow - 0.12 * look.ice
    const hazy = look.haze; l.uAir.value.set(0.05 * (1 + hazy * 0.4), 0.112, 0.262, mix(0.4, 1.12, s.space) * look.blue); l.uSky.value.set(1, 0.52, 0.17, hazy * 1.05 + look.lava * 0.1)
    l.uMood.value.set(s.space, look.steam, look.green, 1 - 0.82 * s.space); l.uMoonLook.value.set(0.2727 * s.space, look.lava * 0.92, look.lava > 0.02 ? 0 : 1, 0)
    this.ground.draw(this.gl, this.heights); this.light.draw(this.gl, target)
  }
  dispose() { this.noise.dispose(); this.maps.forEach(m => m.dispose()); this.turns.dispose(); this.label.dispose(); this.heights.dispose(); for (const f of [this.claim, this.spread, this.ground, this.light]) f.dispose(); for (const t of Object.values(this.pictures)) t.dispose() }
}
export { lightTarget }
