import * as T from 'three'

export const shared = {
  floors: { value: new Float32Array(7) },
  lamps: { value: Array.from({ length: 6 }, () => new T.Vector3()) },
  lightMap: { value: null as T.Texture | null },
  time: { value: 0 }, awake: { value: 0 },
  above: { value: new T.Vector3() }, horizon: { value: new T.Vector3() }, earth: { value: new T.Vector3() },
}
const decode = 'vec3 place(vec3 p) { return p * 64. - vec3(32., 8., 32.); }\nvec3 linear(vec3 c) { return c * c * (c * .305306 + .682171) + c * .012523; }\n'
// Use the storey at the actual vertex. The basement scanner and the
// laboratory share a lamp circuit. Their highlights must move independently.
const floor = `
uniform float floors[7];
varying float dim;
float floorAt(float y) {
  return floors[y < -.2 ? 0 : y < 3.8 ? 1 : y < 7.5 ? 2 : y < 11.2 ? 3 : y < 14.9 ? 4 : y < 18.6 ? 5 : 6];
}
`
const finish = `
varying float dim;
vec3 develop(vec3 c) {
  c *= .92; c = c * (1. + c / 7.8) / (1. + c);
  c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.12);
  c = pow(max(c, 0.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .34);
  c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), 1.28 * dim) * (1. - dim);
  return c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
}
`
// What shines by itself: lamps by group, then windows (6) and screens (7).
const glow = `
uniform vec3 lamps[6];
vec3 glowOf(int tag) {
  if (tag == 1) return lamps[0] * 2.1;
  if (tag == 2) return lamps[1] * 2.6;
  if (tag == 3) return lamps[2] * 2.4;
  if (tag == 4) return lamps[3] * 2.4;
  if (tag == 5) return lamps[4] * 2.1;
  if (tag == 6) return lamps[5] * 1.25 + vec3(.012, .016, .024);
  return vec3(.42, .56, .58);
}
`
/** Walls and floors: three lights are stored in one picture (this storey's lamps, the nurses' lamp, the sky). */
export function shellMaterial() {
  return new T.ShaderMaterial({
    uniforms: { floors: shared.floors, lamps: shared.lamps, lightMap: shared.lightMap },
    vertexShader: `${floor} attribute vec3 tint; attribute vec2 tag; varying vec2 at; varying vec3 colour; varying vec3 lamp; varying float cut; uniform vec3 lamps[6]; ${decode}
void main() { vec3 p = place(position); at = vec2(uv.x, 1. - uv.y); colour = linear(tint); lamp = lamps[int(tag.y + .5)]; cut = tag.x; dim = floorAt(p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D lightMap; varying vec2 at; varying vec3 colour; varying vec3 lamp; varying float cut; ${glow} ${finish}
void main() {
  vec3 m = pow(texture2D(lightMap, at).rgb, vec3(2.2));
  vec3 light = m.r * lamp + m.g * lamps[2] + m.b * lamps[5];
  if (cut > 8.5) light = lamps[5] * .66 + vec3(.02, .022, .026);
  gl_FragColor = vec4(develop(colour * light), 1.);
}`,
  })
}
export function propsMaterial() {
  return new T.ShaderMaterial({
    uniforms: { floors: shared.floors, lamps: shared.lamps },
    vertexShader: `${floor} attribute vec3 tint; attribute vec3 lit; attribute float lamp; attribute float tag; varying vec3 colour; ${decode} ${glow}
void main() {
  vec3 p = place(position), m = pow(lit, vec3(2.2));
  colour = tag > .5 ? glowOf(int(tag + .5)) : linear(tint) * (m.r * lamps[int(lamp + .5)] + m.g * lamps[2] + m.b * lamps[5]);
  dim = floorAt(p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: `varying vec3 colour; ${finish} void main() { gl_FragColor = vec4(develop(colour), 1.); }`,
  })
}
/** People are one mesh each. Hips, knees, shoulders and elbows turn here, on the graphics card. */
export function peopleMaterial() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { floors: shared.floors, lamps: shared.lamps, time: shared.time },
    vertexShader: `${floor} attribute float limb; attribute vec3 bend; attribute float part;
attribute vec3 spot; attribute vec4 turn; attribute vec4 pose; attribute vec3 coat; attribute vec3 hair; attribute vec3 lit; attribute float lamp;
varying vec3 colour; varying vec3 facing; uniform vec3 lamps[6]; uniform float time;
vec2 spin(vec2 q, float a) { float c = cos(a), s = sin(a); return vec2(q.x * c + q.y * s, q.y * c - q.x * s); }
void joint(inout vec3 p, inout vec3 n, vec2 at, float a) { p.yz = at + spin(p.yz - at, a); n.yz = spin(n.yz, a); }
void main() {
  vec3 p = position * 4. - 2., n = normalize(normal);
  float w = pose.y, sit = pose.z, work = pose.w, f = pose.x * 6.28318;
  if (limb > .5 && limb < 1.5) {
    float l = mix(sin(f), sin(f + 3.14159), bend.x), k = mix(max(0., cos(f)), max(0., cos(f + 3.14159)), bend.x);
    joint(p, n, vec2(.49, 0.), -bend.z * mix((.12 + .85 * k) * w, 1.52, sit));
    joint(p, n, vec2(.93, 0.), bend.y * mix(.47 * l * w, 1.5, sit));
  } else if (limb > 1.5) {
    float l = mix(sin(f + 3.14159), sin(f), bend.x);
    joint(p, n, vec2(1.14, -.02), bend.z * (.3 * w + .7 * sit + 1.05 * work));
    joint(p, n, vec2(1.4, -.01), bend.y * (.42 * l * w + .42 * sit + .5 * work));
  }
  float up = smoothstep(.9, 1.05, position.y * 4. - 2.); if (limb > 1.5) up = 1.;
  joint(p, n, vec2(.95, 0.), up * (.05 * w + .1 * work - .06 * sit + turn.w));
  p.y += abs(cos(f)) * .022 * w - .4 * sit;
  if (part < .5 && limb < .5 && turn.z > .5) p.y += .006 * sin(time * 1.7 + spot.x) * smoothstep(.62, .8, p.y);
  p.x *= turn.y; n.x *= turn.y;
  float c = cos(turn.x), s = sin(turn.x);
  p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
  vec3 skin = vec3(.60, .43, .33), dark = vec3(.045, .05, .055), grey = vec3(.42, .40, .37), gown = vec3(.78, .77, .73);
  vec3 a = part < .5 ? coat : part < 1.5 ? mix(vec3(.085, .10, .115), coat * .4, .35) : part < 2.5 ? skin : part < 3.5 ? hair : part < 4.5 ? dark : part < 5.5 ? grey : gown;
  vec3 light = lit.x * lamps[int(lamp + .5)] + lit.y * lamps[2] + lit.z * lamps[5];
  float top = n.y * .5 + .5, low = smoothstep(-.1, .8, p.y);
  colour = a * light * (.34 + .74 * top + .16 * max(0., n.z)) * mix(.62, 1., low) * 1.12;
  dim = floorAt(spot.y + 1.); gl_Position = projectionMatrix * viewMatrix * vec4(p + spot, 1.);
}`,
    fragmentShader: `varying vec3 colour; ${finish} void main() { gl_FragColor = vec4(develop(colour), 1.); }`,
  })
}
export function trolleyMaterial() {
  return new T.ShaderMaterial({
    uniforms: { floors: shared.floors, lamps: shared.lamps },
    vertexShader: `${floor} attribute vec3 tint; attribute vec3 spot; attribute vec3 lit; attribute float lamp; varying vec3 colour; uniform vec3 lamps[6]; ${decode}
void main() {
  vec3 p = position * 4. - 2., n = normalize(normal), light = lit.x * lamps[int(lamp + .5)] + lit.y * lamps[2] + lit.z * lamps[5];
  colour = linear(tint) * light * (.36 + .74 * (n.y * .5 + .5)) * mix(.5, 1., smoothstep(0., .7, p.y)) * 1.1;
  dim = floorAt(spot.y + 1.); gl_Position = projectionMatrix * viewMatrix * vec4(p + spot, 1.);
}`,
    fragmentShader: `varying vec3 colour; ${finish} void main() { gl_FragColor = vec4(develop(colour), 1.); }`,
  })
}
export function shadowMaterial() {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec3 spot; attribute vec3 size; varying vec2 q; varying float a; void main() { q = position.xy * 2.; a = size.z; gl_Position = projectionMatrix * viewMatrix * vec4(spot + vec3(position.x * size.x, .012, position.y * size.y), 1.); }',
    fragmentShader: 'varying vec2 q; varying float a; void main() { float d = 1. - smoothstep(.12, 1., length(q)); gl_FragColor = vec4(.02, .03, .035, d * d * a); }',
  })
}
/** Sky and earth are drawn as one flat sheet behind everything, so nothing in them can shimmer. */
export function skyMaterial() {
  return new T.ShaderMaterial({
    depthWrite: false, depthTest: false, uniforms: { above: shared.above, horizon: shared.horizon, line: { value: .3 } },
    vertexShader: 'varying vec2 q; void main() { q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `varying vec2 q; uniform vec3 above; uniform vec3 horizon; uniform float line;
void main() { float k = smoothstep(0., 1., clamp((q.y - line) / .78, 0., 1.)); vec3 c = mix(horizon, above, pow(k, .62)); gl_FragColor = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.); }`,
  })
}
/** Buildings far off: the colour of the haze at the foot, a little darker than the sky at the top. */
export function cityMaterial() {
  return new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { above: shared.above, horizon: shared.horizon, awake: shared.awake },
    vertexShader: 'attribute float kind; varying float k; varying float y; void main() { k = kind; y = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying float k; varying float y; uniform vec3 above; uniform vec3 horizon; uniform float awake;
void main() {
  vec3 c = mix(horizon * .96, mix(horizon, above, .5) * .8, smoothstep(-3., 13., y));
  if (k >= 0.) c = mix(c, vec3(.80, .64, .45), .34 * smoothstep(k, k + .03, awake));
  gl_FragColor = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.);
}`,
  })
}
export function earthMaterial() {
  return new T.ShaderMaterial({
    uniforms: { earth: shared.earth },
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 at; uniform vec3 earth;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
void main() {
  float bed = at.y + .5 * noise(at.xy * vec2(.16, .3)), k = .97 + .06 * smoothstep(.35, .65, noise(vec2(at.x * .05, bed * 1.3)));
  vec2 g = at.xy * 2.1; vec2 cell = floor(g); float r = hash(cell); vec2 o = fract(g) - vec2(hash(cell + 3.), hash(cell + 7.)) * .6 - .2;
  k += (1. - smoothstep(.05, .09, length(o * vec2(1., 1.5)))) * step(.8, r) * .16;
  gl_FragColor = vec4(earth * k * (1. + .035 * min(0., at.y + 3.) * .5), 1.);
}`,
  })
}
