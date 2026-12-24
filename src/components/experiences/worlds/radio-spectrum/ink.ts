/**
 * How each eye paints. One shader for everything solid, one for everything see-through, one for the shadows of X-rays;
 * `EYE` picks the kind of light. House coordinates: x to the right, y away from the viewer, z up, metres.
 */
export const TOOLS = `
precision highp float; precision highp int; precision highp sampler2D;
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * .5 + noise(p * 2.03 + 7.1) * .25 + noise(p * 4.1 + 3.7) * .15 + noise(p * 8.3) * .1; }
vec3 linear(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
vec3 iron(float t) { t = clamp(t, 0., 1.); vec3 a = vec3(.012, .006, .06), b = vec3(.16, .01, .36), c = vec3(.68, .03, .30), d = vec3(1., .28, .03), e = vec3(1., .74, .12), f = vec3(1.25, 1.2, .95); t *= 5.; return t < 1. ? mix(a, b, t) : t < 2. ? mix(b, c, t - 1.) : t < 3. ? mix(c, d, t - 2.) : t < 4. ? mix(d, e, t - 3.) : mix(e, f, t - 4.); }
`
/** The field, read from the solver: soft strength and direction, and the fine pattern. */
export const FIELD = `
uniform sampler2D uSoft0, uSoft1, uWave0, uWave1; uniform vec4 uBox; uniform vec3 uInk0, uInk1; uniform vec4 uTone; uniform vec2 uShow; uniform vec3 uLamp, uLamp1; uniform float uFar, uTurn, uFine; uniform vec3 uDim;
float tone(float s) { return pow(clamp((4.3429448 * log(max(s, 1e-12)) - uTone.x) / uTone.y, 0., 1.35), uTone.z) * uTone.w; }
float deep(vec3 p, vec3 lamp) { vec3 d = p - lamp; float s = dot(d.xz, d.xz) + .03; return uFar > .5 ? 1. : s / (s + d.y * d.y); }
/** Strength at one spot; part of it beats with the wave, slowed down several thousand million times. The field is A cos(turn + phase), so the crests run away from the lamp. */
float beat(vec2 a, float turn) { float s = dot(a, a), r = a.x * cos(turn) - a.y * sin(turn); return mix(s, 2. * r * r, .55); }
float turned(vec4 a, vec3 n, vec3 p, vec3 lamp) { vec2 w = -a.yz / (a.x + 1e-6); float m = clamp(length(w), 0., 1.); vec3 l = normalize(vec3(w.x, uFar > .5 ? -.25 : clamp((lamp.y - p.y) * .35, -.9, .9) * (m + .02), w.y) + 1e-5); float c = dot(n, l) * .5 + .5; return mix(.5, c * c * 1.5 + .06, .25 + .75 * m); }
vec3 lit(vec3 p, vec3 n, float lod) {
  vec2 q = (p.xz - uBox.xy) * uBox.zw; vec4 a = textureLod(uSoft0, q, lod), b = textureLod(uSoft1, q, lod);
  // Walls carry the pattern itself: bright and dark spots half a wave apart.
  if (lod < 2.) { a.x = mix(a.x, beat(texture(uWave0, q).xy, uTurn), .85); b.x = mix(b.x, beat(texture(uWave1, q).xy, uTurn * 1.3), .85); }
  return uInk0 * tone(a.x * deep(p, uLamp)) * turned(a, n, p, uLamp) * uShow.x + uInk1 * tone(b.x * deep(p, uLamp1)) * turned(b, n, p, uLamp1) * uShow.y;
}
vec2 smoothWave(sampler2D t, vec2 q) {
  vec2 size = vec2(textureSize(t, 0)), p = q * size - .5, i = floor(p), f = p - i, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), g = w1 + w2, o = w2 / g;
  vec2 a = (i - .5) / size, b = (i + .5 + o) / size, c = (i + 2.5) / size;
  return texture(t, vec2(b.x, a.y)).xy * g.x * w0.y + texture(t, vec2(a.x, b.y)).xy * w0.x * g.y + texture(t, b).xy * g.x * g.y + texture(t, vec2(c.x, b.y)).xy * w3.x * g.y + texture(t, vec2(b.x, c.y)).xy * g.x * w3.y;
}
`
const VERTEX_IN = `
in vec4 position; in vec4 normal; uniform mat4 projectionMatrix, viewMatrix, modelMatrix; uniform vec3 uLow; uniform float uStep;
vec4 put() { vec3 h = uLow + position.xyz * uStep; return modelMatrix * vec4(h.x, h.z, -h.y, 1.); }
vec3 house(vec4 w) { return vec3(w.x, -w.z, w.y); }
vec3 facing() { vec3 n = normal.xyz / 127.; vec3 t = mat3(modelMatrix) * vec3(n.x, n.z, -n.y); return vec3(t.x, -t.z, t.y); }
`
export const SURFACE_VERTEX = TOOLS + VERTEX_IN + `
in vec4 tint, lightA, lightB; in vec2 spot; out vec3 vP, vN; out vec4 vTint, vA, vB; out vec2 vSpot; flat out int vM, vO;
void main() { vec4 w = put(); vP = house(w); vN = facing(); vTint = tint; vA = lightA; vB = lightB; vSpot = spot * (65535. / 65000.); vM = int(normal.w + .5); vO = int(position.w + .5); gl_Position = projectionMatrix * viewMatrix * w; }`

/** Everything about one point of a surface that the eyes ask for. */
export const SURFACE = TOOLS + FIELD + `
in vec3 vP, vN; in vec4 vTint, vA, vB; in vec2 vSpot; flat in int vM, vO; out vec4 o;
uniform vec4 uLook[26]; uniform sampler2D uLight, uExtra; uniform vec3 uEye; uniform float uTime, uPower; uniform vec4 uWarm[8]; uniform vec4 uSpots[4]; uniform vec4 uFlower[5]; uniform vec3 uFaceAt, uFaceFrom;
const int CONCRETE = 0, BRICK = 1, PLASTER = 2, WOOD = 3, CLOTH = 4, GLASS = 5, METAL = 6, WATER = 7, FLESH = 8, BONE = 9, PLASTIC = 10, PLANT = 11, CERAMIC = 12, PAPER = 13, SCREEN = 14, LAMP = 15, HAIR = 16, SOIL = 17, ROOF = 18, MESH = 19, FOOD = 20, CUT = 21, FUR = 22, RUBBER = 23, DRESS = 24, PYJAMA = 25;
float open(float v) { v = min(v, .985); v *= v; return v / (1. - v); }
vec3 open(vec3 v) { v = min(v, .985); v *= v; return v / (1. - v); }
bool inPicture() { return vSpot.x < 1.003; }
vec3 evening() { return inPicture() ? open(texture(uLight, vSpot).rgb) : open(vA.rgb); }
float hidden() { return inPicture() ? texture(uExtra, clamp(vSpot, .002, .998) * .5 + vec2(0., .5)).r : vA.a; }
float cameraLight() { return inPicture() ? open(texture(uExtra, clamp(vSpot, .002, .998) * .5).r) : open(vB.x); }
float violet() { return (inPicture() ? open(texture(uExtra, clamp(vSpot, .002, .998) * .5 + vec2(.5, 0.)).r) : open(vB.y)) / 2.2; }
float warmth() { return (inPicture() ? open(texture(uExtra, clamp(vSpot, .002, .998) * .5 + .5).r) : open(vB.z)) / 2.5; }
float grey(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
/** Flat coordinates lying in the surface, for boards and tiles. */
vec2 flatAt(vec3 n) { vec3 a = abs(n); return a.z > a.x && a.z > a.y ? vP.xy : a.y > a.x ? vP.xz : vP.yz; }
float grainOf(vec2 q) { float board = floor(q.y / .13), shift = hash(vec2(board, 3.)) * 3., piece = floor((q.x + shift) / 1.3), tone = hash(vec2(board, piece)); float line = smoothstep(.0, .035, abs(fract(q.y / .13) - .5) * 2. - .93 + .0) ; return (.82 + .3 * tone) * (.93 + .14 * noise(vec2(q.x * 3., q.y * 90. + tone * 40.))) * (1. - .45 * line); }
vec3 paint(vec3 n) {
  vec3 c = linear(vTint.rgb); vec2 q = flatAt(n);
  if (vM == WOOD) c *= abs(n.z) > .8 && inPicture() ? grainOf(q) : .9 + .2 * noise(q * vec2(6., 60.));
  else if (vM == CONCRETE || vM == PLASTER) c *= .95 + .1 * cloud(q * 5.);
  else if (vM == BRICK) { vec2 b = q / vec2(.21, .07); b.x += .5 * mod(floor(b.y), 2.); vec2 f = abs(fract(b) - .5) * 2.; c *= (.8 + .35 * hash(floor(b))) * (1. - .4 * smoothstep(.86, .97, max(f.x * 1.02 - .02, f.y - .02))); }
  else if (vM == ROOF) { vec2 b = vec2(vP.y / .19, vP.x / .24); vec2 f = fract(b); c *= .72 + .4 * sin(f.x * 3.14159) * (.7 + .3 * hash(floor(b))) - .3 * smoothstep(.9, 1., f.y); }
  else if (vM == CERAMIC && inPicture()) { vec2 f = abs(fract(q / .2) - .5) * 2.; c *= (.94 + .1 * hash(floor(q / .2))) * (1. - .3 * smoothstep(.93, .97, max(f.x, f.y))); }
  else if (vM == CLOTH || vM >= DRESS) c *= .88 + .2 * noise(q * 120.);
  else if (vM == FUR) c *= .75 + .45 * noise(vec2(q.x * 60. + q.y * 30., q.y * 160.));
  return c;
}
vec3 cutFace(vec3 deepInk, vec3 stone) { vec2 q = flatAt(vec3(0., 1., 0.)); float n = noise(q * 38.), m = smoothstep(.62, .72, noise(q * 21. + 9.)); return mix(deepInk, stone, .35 + .3 * n + .5 * m); }
/** A dull room for polished things to mirror. */
vec3 around(vec3 r, vec3 a, vec3 b) { return mix(a, b, smoothstep(-.5, .8, r.z + .25 * sin(r.x * 5.))) ; }
`
export const SOLID = `
vec3 seen(vec3 n, vec3 v, vec4 k) {
  float nv = clamp(dot(n, v), 0., 1.), rim = pow(1. - nv, 3.), dark = .35 + .65 * hidden();
#if EYE <= 2
  float own = .55 + .6 * sqrt(grey(linear(vTint.rgb)));
  if (vM == METAL) { vec3 r = reflect(-v, n), far = lit(vP + r * .9, -r, 3.), close = lit(vP + n * .04, n, 1.5); return far * 1.15 * k.y + close * .45 + uDim * .6 + rim * close * 1.2; }
  vec3 l = lit(vP + n * .05, n, 1.6); return l * k.y * own * dark + rim * k.z * lit(vP + n * .12, vec3(0.), 2.5) * 2.6 + uDim * (.35 + n.z * .2);
#elif EYE == 3
  if (vM == FLESH || vM == FUR) { float f = smoothstep(.0, .55, nv); return mix(vec3(.50, .16, .02), vec3(1.10, .66, .22), f) * (.62 + .38 * dark) * k.y; }
  if (vM == METAL) { vec3 r = reflect(-v, n); float g = pow(clamp(dot(r, normalize(vec3(-.15, -1., .12))), 0., 1.), 3.); return mix(vec3(.05, .16, .19), vec3(.85, 1.15, 1.2), g) * (.4 + .6 * dark) + rim * vec3(.2, .4, .45); }
  if (vM == CUT) return vec3(.012, .05, .06);
  float g = mix(.55, 1., sqrt(grey(linear(vTint.rgb)))) * k.y; return mix(vec3(.02, .10, .13), vec3(.16, .34, .34), g) * (.25 + .75 * dark) * (.5 + .35 * n.z + .3 * nv) + rim * k.z * vec3(.1, .25, .25);
#elif EYE == 4
  float t = vTint.a * 127.5; bool alive = vM == FLESH || vM == FUR || vM == HAIR || vM == LAMP || vM == SCREEN;
  if (vM == CUT) return vec3(.02, .012, .07) + .02 * noise(flatAt(vec3(0., 1., 0.)) * 30.);
  float add = warmth() * 26.; if (vM == DRESS || vM == PYJAMA) add *= .2; if (vM == METAL) { add *= .5; t -= 1.5 * n.z; }
  for (int i = 0; i < 8; i++) { vec4 w = uWarm[i]; if (w.w <= 0.) continue; vec3 d = (vP - w.xyz) / vec3(1., 1., .7); float r = fract(w.w) * 2., g = floor(w.w); if (!alive) add += g * exp(-dot(d, d) / (r * r)); }
  // The way he came: every step a little cooler than the next one.
  for (int i = 0; i < 4; i++) { vec2 d = vP.xy - uSpots[i].xy; float a = uSpots[i].w, c = cos(a), s = sin(a); d = vec2(c * d.x + s * d.y, c * d.y - s * d.x); d.x += .018 * sign(float(i % 2) - .5); float sole = smoothstep(.055, .03, length(d * vec2(1., .42) + vec2(0., .012))), heel = smoothstep(.042, .02, length(d - vec2(0., -.10))); if (vP.z < uSpots[i].z + .05 && n.z > .7) add += max(sole, heel) * (3. + 2.2 * float(i)); }
  t += add; float cold = (t - 12.) / 26.; vec3 c = iron(.03 + .97 * pow(clamp(cold, 0., 1.), 2.3) - .10 * rim * (alive ? 1.2 : .3)); return c * (alive ? .82 + .25 * nv : .55 + .5 * hidden()) * (.93 + .1 * noise(flatAt(n) * 7.));
#elif EYE == 5
  float l = cameraLight() * 3.2, own = mix(k.y, k.y * (.35 + 1.0 * sqrt(grey(linear(vTint.rgb)))), vM == PLASTIC || vM == WOOD || vM == METAL || vM == CERAMIC || vM == PAPER || vM == FUR ? 1. : .15);
  if (vM == CUT) return vec3(.05, .008, .022) * (.6 + .6 * noise(flatAt(vec3(0., 1., 0.)) * 30.));
  float s = l * own + .02 * hidden(); vec3 to = uSpots[0].xyz - vP; if (vM == METAL || vM == SCREEN) s = s * .7 + .25 * pow(clamp(dot(reflect(-v, n), normalize(to)), 0., 1.), 8.);
  // Eyes throw the lamp straight back.
  vec3 f = vP - uFaceFrom; if (vM == FLESH || vM == HAIR || vM == DRESS) { float r = length(f); vec3 d = f / r, a = normalize(uFaceAt - uFaceFrom), x = normalize(cross(a, vec3(0., 0., 1.))), y = cross(x, a); vec2 q = vec2(dot(d, x), dot(d, y)) / dot(d, a) * 40.; float near = step(r, .75) * smoothstep(.62, .5, length(q) / 40.); q.x += .5 * mod(floor(q.y), 2.); vec2 c = fract(q) - .5; s += near * smoothstep(.26, .12, length(c)) * 1.6 * max(0., -dot(n, d)) * (.75 + .25 * sin(uTime * 9.)); }
  s = 1. - exp(-s * 1.5); vec3 c = mix(vec3(.055, .004, .024), vec3(.62, .08, .13), smoothstep(0., .35, s)); c = mix(c, vec3(1., .62, .46), smoothstep(.25, .68, s)); return mix(c, vec3(1.1, 1.02, .92), smoothstep(.6, 1., s)) * (.12 + 1.0 * s);
#elif EYE == 6
  vec3 c = paint(n), l = evening() * uPower; if (vM == CUT) return cutFace(vec3(.05, .045, .05), vec3(.13, .115, .11)) * .8;
  if (vM == LAMP) return c * 3.6 * uPower; if (vM == SCREEN) return c * 1.15 * uPower + .08 * rim;
  if (vM == METAL) { vec3 r = reflect(-v, n); vec3 e = around(r, vec3(.10, .07, .05), vec3(.62, .50, .38)) * (.35 + 1.4 * grey(l)); return c * (l * .55 + e * .8) + rim * .12 * l; }
  vec3 out1 = c * l * 1.5; if (k.w > 0.) { vec3 r = reflect(-v, n); out1 += k.w * (.04 + .5 * rim) * around(r, vec3(.05), vec3(.9, .75, .55)) * (.3 + grey(l)); } return out1 + rim * k.z * l * .5;
#elif EYE == 7
  if (vM == CUT) return vec3(.018, .012, .045); if (vM == LAMP) return distance(vP, uSpots[1].xyz) < .22 ? vec3(1.6, 1.5, 3.4) : vec3(.02, .015, .05);
  float bright = grey(linear(vTint.rgb)), r = k.y * (.65 + .7 * bright); if (vM == CLOTH || vM >= DRESS) r = mix(.30, .035, smoothstep(.5, .85, bright));
  if (vM == PLANT) for (int i = 0; i < 5; i++) { float d = distance(vP, uFlower[i].xyz); if (d < .058) { float eye = smoothstep(.027, .032, d), leaf = .5 + .5 * cos(atan(vP.z - uFlower[i].z, vP.x - uFlower[i].x) * 13.); return mix(vec3(.05, .02, .16), vec3(.72, .80, 1.15) * (.62 + .45 * leaf), eye); } }
  float l = pow(violet(), .62) * 4.6; if (vM == METAL) l = l * .5 + .5 * l * pow(nv, .5); vec3 to = uSpots[1].xyz - vP; float s = 1. - exp(-(l * r * 3.2 + .030 * hidden())); return mix(vec3(.020, .008, .075), vec3(.36, .22, 1.05), smoothstep(0., .45, s)) * (.25 + s) + vec3(.75, .85, 1.) * smoothstep(.3, 1., s) * .9;
#else
  return vec3(0.);
#endif
}
void main() { vec3 n = normalize(gl_FrontFacing ? vN : -vN), v = normalize(uEye - vP); o = vec4(clamp(seen(n, v, uLook[vM]), 0., 40.), vP.y); }`

export const CLEAR = `
void main() {
  vec3 n = normalize(gl_FrontFacing ? vN : -vN), v = normalize(uEye - vP); vec4 k = uLook[vM]; float nv = clamp(dot(n, v), .08, 1.), rim = pow(1. - nv, 2.5), pass = pow(k.x, min(1. / nv, 5.)); vec3 c;
#if EYE <= 2
  float own = .55 + .6 * sqrt(grey(linear(vTint.rgb))); vec3 l = lit(vP + n * .05, n, 1.6), soft = lit(vP + n * .1, vec3(0.), 2.5) * 2.;
  if (vM == CUT) { vec2 q = (vP.xz - uBox.xy) * uBox.zw; c = soft * (.12 + .14 * noise(vP.xz * 30.)) + uDim * .8; }
  else c = l * k.y * own * (.4 + .6 * hidden()) + rim * k.z * (soft + uDim * 5.) + uDim * (1. - k.x);
#elif EYE == 3
  c = (vM == CLOTH || vM == DRESS ? vec3(.55, .42, .22) : vec3(.05, .20, .22)) * (k.y * (.3 + .5 * hidden()) * (.45 + .3 * n.z + .3 * nv) + rim * k.z * 1.6);
#elif EYE == 5
  c = vec3(.5, .09, .13) * (k.y + rim * k.z * .5) * (.15 + cameraLight() * 2.);
#elif EYE == 6
  vec3 l = evening() * uPower, r = reflect(-v, n); if (vM == WATER) c = linear(vTint.rgb) * l * .55 + rim * k.z * l; else if (vM == MESH) c = vec3(.012); else c = vec3(.9, 1., 1.05) * (k.y * l * .5 + rim * k.z * (l * .6 + .05)) + pow(clamp(r.z, 0., 1.), 12.) * .12 * l;
#elif EYE == 7
  c = vec3(.28, .22, .8) * (k.y + rim * k.z) * (.05 + pow(violet(), .62) * 3.);
#else
  c = vec3(0.);
#endif
  o = vec4(clamp(c, 0., 20.), pass);
}`
/** Sheets of glowing air: `uFine` 1 draws the pattern itself, 0 only the haze. */
export const AIR_VERTEX = TOOLS + 'in vec3 position; uniform mat4 projectionMatrix, viewMatrix; uniform vec4 uBox; uniform float uDepth; out vec3 vP; void main() { vP = vec3(uBox.x + position.x / uBox.z, uDepth, uBox.y + position.y / uBox.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP.x, vP.z, -vP.y, 1.); }'
export const AIR = TOOLS + FIELD + `
in vec3 vP; out vec4 o; uniform float uGlow, uOut;
void main() {
  vec2 q = (vP.xz - uBox.xy) * uBox.zw, e = min(q, 1. - q) / uBox.zw; float edge = smoothstep(.5, uFar > .5 ? 4.5 : 2., min(e.x, e.y + (uFar > .5 ? 2.5 : 0.))), roof = 7.72 - abs(vP.x - 4.8) * .461, inside = smoothstep(.25, -.1, max(max(-vP.x, vP.x - 9.6), max(-.28 - vP.z, vP.z - roof))); edge *= mix(uOut * smoothstep(-.12, .0, vP.z), 1., inside); vec3 c;
  if (uFine > .5) { vec2 a = smoothWave(uWave0, q), b = smoothWave(uWave1, q); c = uInk0 * tone(beat(a, uTurn)) * uShow.x + uInk1 * tone(beat(b, uTurn * 1.3)) * uShow.y; }
  else c = uInk0 * tone(textureLod(uSoft0, q, 2.).x * deep(vP, uLamp)) * uShow.x + uInk1 * tone(textureLod(uSoft1, q, 2.).x * deep(vP, uLamp1)) * uShow.y;
  // Bright rooms keep their furniture: there the sheet is thin.
  if (uFar < .5) c /= 1. + 3.2 * max(c.r, c.b); o = vec4(clamp(c * uGlow * edge, 0., 20.), 0.);
}`
export const XRAY_VERTEX = TOOLS + VERTEX_IN + `
uniform sampler2D uMids; uniform vec3 uEye; out float vD; flat out int vM;
void main() { vec4 w = put(); int id = int(position.w + .5); vec3 mid = texelFetch(uMids, ivec2(id & 63, id >> 6), 0).xyz; vec4 m = modelMatrix * vec4(mid.x, mid.z, -mid.y, 1.); vD = distance(w.xyz, vec3(uEye.x, uEye.z, -uEye.y)) - distance(m.xyz, vec3(uEye.x, uEye.z, -uEye.y)); vM = int(normal.w + .5); gl_Position = projectionMatrix * viewMatrix * w; }`
export const XRAY = TOOLS + `
in float vD; flat in int vM; out vec4 o; uniform float uDense[26];
void main() { float d = (gl_FrontFacing ? -1. : 1.) * vD * 100. * uDense[vM]; o = vM == 9 ? vec4(0., d, 0., 0.) : vM == 6 ? vec4(0., 0., d, 0.) : vM <= 2 || vM == 18 ? vec4(0., 0., 0., d) : vec4(d, 0., 0., 0.); }`
/** Shadows into a picture: soft parts blue, bones ivory, metal gold. */
export const DEVELOP = TOOLS + `
in vec2 vAt; out vec4 o; uniform sampler2D uSum, uBack; uniform float uTime;
void main() {
  vec4 s = max(texture(uSum, vAt), 0.); vec3 back = texture(uBack, vAt).rgb; float soft = 1. - exp(-s.x * .55), bone = 1. - exp(-s.y * 1.15), metal = 1. - exp(-s.z * .35), wall = 1. - exp(-s.w * .9);
  vec3 c = back * (1. - .6 * wall) + vec3(.035, .075, .16) * wall + mix(vec3(.02, .10, .24), vec3(.18, .46, .78), soft) * soft * .75; c = mix(c, vec3(1.05, .98, .84), bone * .94); c = mix(c, vec3(1., .68, .26), metal * .78);
  o = vec4(c, 0.);
}`
/** The oven door: a metal net with the bright room behind it. */
export const DOOR_VERTEX = TOOLS + 'in vec3 position; uniform mat4 projectionMatrix, viewMatrix; uniform vec4 uHoleAt; uniform float uFront; out vec2 vQ; void main() { vQ = mix(uHoleAt.xz, uHoleAt.yw, position.xy); gl_Position = projectionMatrix * viewMatrix * vec4(vQ.x, vQ.y, -uFront, 1.); }'
export const DOOR = TOOLS + `
in vec2 vQ; out vec4 o; uniform vec4 uCave; uniform float uHole, uGain, uTurn; uniform vec3 uInk0;
void main() {
  vec2 p = (vQ - uCave.xz) / (uCave.yw - uCave.xz) * 3.14159265; float a = sin(3. * p.x) * sin(2. * p.y), b = sin(5. * p.x) * sin(p.y), c = sin(4. * p.x) * sin(3. * p.y), e = a * .85 + b * .6 * cos(uTurn * .11) + c * .55 * sin(uTurn * .083), beat = .5 + .5 * cos(uTurn);
  float hot = e * e * mix(1., 2. * beat, .4), pitch = uHole * 1.55; vec2 g = vQ / vec2(pitch, pitch * .866); g.x += .5 * mod(floor(g.y), 2.); vec2 f = (fract(g) - .5) * vec2(pitch, pitch * .866); float px = length(fwidth(vQ)) * .7, r = length(f), open = mix(smoothstep(uHole * .5 + px, uHole * .5 - px, r), .377, smoothstep(.30, .75, px / pitch));
  float strong = pow(clamp((4.3429448 * log(uGain) + 34.) / 74., 0., 1.), 1.7) * 6.; vec3 light = uInk0 * hot * strong + vec3(1., .75, .45) * pow(hot, 2.) * strong * .35 + uInk0 * .012;
  vec3 net = vec3(.020, .024, .040) + uInk0 * hot * strong * .05; o = vec4(mix(net, light, open), .12);
}`
export const PROBE = TOOLS + `
out vec4 o; uniform sampler2D uSoft0, uSoft1, uWave0, uWave1; uniform vec4 uBox; uniform vec2 uAt; uniform vec2 uPlaces[8];
void main() { ivec2 i = ivec2(gl_FragCoord.xy); if (i.y == 24) { vec2 q = (uPlaces[min(i.x, 7)] - uBox.xy) * uBox.zw; o = vec4(textureLod(uSoft0, q, 2.5).x, textureLod(uSoft1, q, 2.5).x, 0., 1.); return; }
  vec2 q = (uAt + (vec2(i) - 11.5) * .006 - uBox.xy) * uBox.zw, a = texture(uWave0, q).xy, b = texture(uWave1, q).xy; o = vec4(dot(a, a), dot(b, b), 0., 1.); }`
