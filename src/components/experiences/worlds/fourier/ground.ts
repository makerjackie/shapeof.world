/** The desk and the sheet on it. The sheet is silk or paper; azurite, ink, pencil and washes are laid on it one after another. */
import * as T from 'three'
import { light, LIGHT, NOISE } from './light'
import type { Sheet } from './ink'

/** What the area inside (or under) the line is filled with. */
export const FILLS = { white: 0, wash: 1, wall: 2, water: 3 } as const
export type Look = {
  /** Half width, half height and middle of the sheet. */
  size: [number, number, number, number]
  /** Azurite over the whole sheet, 0 to 1. */
  azure: number
  fill: keyof typeof FILLS
  tint?: [number, number, number]
  /** Upright ruled lines: distance and strength. */
  rule?: [number, number]
}
export const look = {
  uSize: { value: new T.Vector4(1.35, 1, 0, 0) }, uAzure: { value: 1 }, uFill: { value: 0 }, uFillKind: { value: 0 }, uTint: { value: new T.Vector3(1, 1, 1) }, uScroll: { value: 0 }, uRule: { value: new T.Vector3(1, 0, 0) }, uTime: { value: 0 }, uDetail: { value: 1 }, uFlood: { value: 1 }, uMarks: { value: 1 },
}
const SHEET = /* glsl */`
uniform sampler2D uInk, uPaint; uniform vec4 uRect, uSize; uniform vec3 uTint, uRule; uniform float uAzure, uFill, uFillKind, uScroll, uTime, uDetail, uFlood, uMarks;
/** Threads of the cloth: fine lines both ways that fade before they can shimmer. */
float threads(vec2 p, float px) {
  float a = smoothstep(.0034, .0012, px), v = 0.;
  if (a > 0.) v += a * ((noise(vec2(p.x * 26., p.y * 330.)) - .5) * .75 + (noise(vec2(p.x * 330., p.y * 90.)) - .5) * .4);
  v += smoothstep(.02, .006, px) * ((noise(vec2(p.x * 7., p.y * 120.)) - .5) * .34 + (noise(vec2(p.x * 150., p.y * 40.)) - .5) * .1);
  return v;
}
/** Colour of the bare sheet before anything is painted on it. */
vec3 bare(vec2 q, float t) { float m = cloud(q * 2.1 + 3.), s = smoothstep(.62, .8, cloud(q * 5.3 + 11.)); vec3 c = mix(paintbox(226., 205., 164.), paintbox(240., 224., 188.), m); return c * (1. + t * .13) * (1. - s * .07); }
vec3 azurite(vec2 q, float t) {
  float m = cloud(q * vec2(1.3, 1.9) + 1.7), n = cloud(q * vec2(2.6, 4.2) + 9.), crack = pow(noise(vec2(q.x * 3.5, q.y * 46.) + 5.), 7.) * smoothstep(.35, .7, cloud(q * 1.7 + 20.));
  vec3 c = mix(paintbox(92., 126., 118.), paintbox(48., 118., 142.), smoothstep(.36, .66, m)); c = mix(c, paintbox(106., 116., 90.), smoothstep(.5, .78, n) * .7); c = mix(c, paintbox(56., 62., 50.), crack * .75);
  if (uSize.x < 2.) {
    // Pale evening clouds along the foot of the picture.
    float y = q.y + (cloud(q * vec2(1.1, 2.6) + 31.) - .5) * .75, far = smoothstep(-.42, -.86, y), lit_ = cloud(q * vec2(2.2, 7.) + 3.); c = mix(c, mix(paintbox(150., 150., 126.), paintbox(214., 196., 156.), smoothstep(.3, .7, lit_)), far * .82);
  }
  return c * (1. + t * .34);
}
/** Colour of the sheet at p; wet comes back as how shiny the ink is there, slope as which way its surface leans. */
vec3 sheetAt(vec2 p, float px, out float wet, out vec2 slope) {
  vec2 q = p + vec2(uScroll, 0.), uv = (p - uRect.xy) / uRect.zw; float t = threads(q, px) * uDetail;
  vec3 c = bare(q, t);
  vec2 e = uSize.xy - abs(p - uSize.zw); float rim = min(e.x, e.y) - .055 + (noise(q * vec2(9., 34.)) - .5) * .03 + (noise(q * 90.) - .5) * .012;
  float sky = uAzure * smoothstep(0., .006 + px, rim); vec3 blue = azurite(q, t);
  if (uFlood < 1.) { float r = length(p * vec2(.8, 1.)) - (cloud(q * 3.) - .5) * .7; sky *= smoothstep(-.02, .1, uFlood * 2. - .25 - r); }
  sky *= 1. - .07 * smoothstep(.6, .95, noise(q * vec2(420., 260.))) * uDetail * smoothstep(.006, .002, px); c = mix(c, blue, sky);
  vec4 paint = abs(texture2D(uPaint, uv)) * vec4(1., vec3(uMarks)); float soft = abs(textureLod(uPaint, uv, 3.6).r), softer = abs(textureLod(uPaint, uv, 5.2).r);
  float in_ = smoothstep(.25, .75, paint.r) * uFill * (uFillKind > .5 ? smoothstep(0., .006 + px, rim) : 1.);
  if (uFillKind < .5) {
    // Shell white, thick in the middle and thin at the edges.
    vec3 white = mix(paintbox(206., 192., 156.), paintbox(247., 241., 222.), smoothstep(.25, 1., soft * .55 + softer * .6)); white *= 1. + t * .16; c = mix(c, white, in_ * .97);
  } else if (uFillKind < 1.5) c *= mix(vec3(1.), uTint, in_ * (.72 + .5 * (cloud(q * 4.) - .4)));
  else if (uFillKind < 2.5) {
    // Courses of grey-gold brick.
    vec2 b = q / vec2(.105, .042); float row = floor(b.y); b.x += .5 * mod(row, 2.); vec2 f = abs(fract(b) - .5); float w = px / .042, joint = max(smoothstep(.5 - .055 - w, .5, f.y), smoothstep(.5 - .024 - w * .5, .5, f.x));
    vec3 brick = mix(paintbox(178., 146., 96.), paintbox(208., 180., 126.), hash(vec2(floor(b.x), row))) * (.84 + .32 * cloud(q * 7.)) * (1. + t * .2); brick = mix(brick, paintbox(116., 92., 62.), joint * .62); c = mix(c, brick, in_ * .95);
  } else {
    // The sea, darker with depth, with the brush still showing.
    float deep = smoothstep(.34, -.62, p.y + (cloud(q * vec2(2.4, 5.)) - .5) * .5); vec3 sea = mix(paintbox(96., 168., 162.), paintbox(18., 74., 116.), deep); sea *= .86 + .3 * noise(vec2(q.x * 3., q.y * 60.)) + t * .4; sea = mix(sea, paintbox(232., 236., 220.), .6 * smoothstep(.97, .6, soft) * (.55 + .45 * noise(q * vec2(50., 20.)))); c = mix(c, sea, in_ * .96);
  }
  float brush = .86 + .2 * noise(vec2(q.x * 40. + q.y * 90., q.y * 30.)); c = mix(c, paintbox(36., 33., 30.) * (1. + t * .5), smoothstep(.3, .8, paint.g) * in_ * min(1., brush)); c = mix(c, paintbox(196., 52., 36.) * (1. + t * .3), smoothstep(.3, .8, paint.b) * in_ * .96); c = mix(c, paintbox(20., 18., 16.), smoothstep(.3, .8, paint.a) * in_);
  if (uRule.y > 0.) { float x = abs(fract((q.x + uRule.z) / uRule.x + .5) - .5) * uRule.x, g = abs(p.y); c = mix(c, c * paintbox(196., 120., 96.), uRule.y * max(smoothstep(.0012 + px, .0004, x) * step(.09, min(e.x, e.y)), .75 * smoothstep(.0012 + px, .0004, g))); }
  vec3 ink = texture2D(uInk, uv).rgb * step(0., uv.x) * step(uv.x, 1.); float grain = (noise(q * 210.) - .5) * .16 + (noise(q * vec2(60., 300.)) - .5) * .1, w = .1 + px * 9.;
  c = mix(c, c * .42, smoothstep(.35, .8, ink.b + grain) * (.35 + .5 * noise(q * 330.)));
  float line = smoothstep(.5 - w, .5 + w, ink.r + grain * uDetail); vec2 st = 1.5 / vec2(textureSize(uInk, 0)); wet = ink.g * line;
  slope = vec2(texture2D(uInk, uv + vec2(st.x, 0.)).r - texture2D(uInk, uv - vec2(st.x, 0.)).r, texture2D(uInk, uv + vec2(0., st.y)).r - texture2D(uInk, uv - vec2(0., st.y)).r);
  c = mix(c, mix(paintbox(46., 38., 33.), paintbox(16., 17., 22.), ink.g), line * mix(.9, 1., ink.g));
  return c;
}
vec3 lit(vec3 c, vec3 P, vec3 V, float wet, vec2 slope, float dark) {
  vec3 E = vec3(1., .85, .655) * pool(P) * (1. - dark * .9) * 1.02 + vec3(.05, .055, .066); c *= E;
  if (wet > .01) { vec3 n = normalize(vec3(-slope * 1.1, 1.)), r = reflect(-V, n); c += wet * (.05 + .35 * pow(clamp(1. - dot(n, V), 0., 1.), 4.)) * (bulb(r, P, .1) * (1. - dark) + room(r, .1)); }
  return c;
}`

export class Ground {
  readonly mesh: T.Mesh
  readonly glass: T.Mesh
  readonly lens = { uAt: { value: new T.Vector3() }, uLook: { value: new T.Vector2() }, uZoom: { value: 6 }, uRadius: { value: 0.2 } }
  private maps = { uInk: { value: null as T.Texture | null }, uPaint: { value: null as T.Texture | null }, uRect: { value: new T.Vector4() } }
  private near = { uInk: { value: null as T.Texture | null }, uPaint: { value: null as T.Texture | null }, uRect: { value: new T.Vector4() } }
  constructor() {
    const vertexShader = 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'
    this.mesh = new T.Mesh(new T.PlaneGeometry(40, 30), new T.ShaderMaterial({
      uniforms: { ...light, ...look, ...this.maps }, vertexShader,
      fragmentShader: /* glsl */`${NOISE}${LIGHT}${SHEET} varying vec3 vP;
vec3 desk(vec2 p, vec3 V, float dark) {
  // Walnut boards: long bent rings, pores, and an oiled shine.
  vec2 q = p * vec2(.42, 1.); float board = floor(q.y / .78 + .5), h = hash(vec2(board, 3.)); q.x += h * 9.; float bend = cloud(q * vec2(1.1, 2.4) + h * 20.), ring = sin((q.y * 15. + bend * 11. + sin(q.x * 1.3 + h * 6.) * 1.6)) * .5 + .5;
  float px = length(fwidth(p)), pore = noise(vec2(q.x * 34., q.y * 420.)) * smoothstep(.006, .0016, px), seam = smoothstep(.006 + px, 0., abs(fract(q.y / .78) - .0) * .78) + smoothstep(.006 + px, 0., abs(1. - fract(q.y / .78)) * .78);
  vec3 c = mix(paintbox(58., 34., 22.), paintbox(104., 64., 40.), ring * .6 + bend * .5); c *= (.82 + .3 * h) * (1. - pore * .3) * (1. - .8 * min(1., seam));
  vec3 P = vec3(p, 0.); float E = pool(P); c *= WARM * E * (1. - dark * .85) * 1.1 + vec3(.035, .04, .05);
  vec3 n = normalize(vec3((bend - .5) * .05, (ring - .5) * .035, 1.)), r = reflect(-V, n); float F = .035 + .5 * pow(clamp(1. - V.z, 0., 1.), 4.); return c + F * (bulb(r, P, .34) * (1. - dark) * .55 * min(1., E) + room(r, .3) * .8);
}
void main() {
  vec3 V = normalize(cameraPosition - vP); vec2 p = vP.xy; float px = length(fwidth(p)) * .7, dark = shadow(vP); vec2 d = abs(p - uSize.zw) - uSize.xy; float out_ = max(d.x, d.y) + (noise((p + vec2(uScroll, 0.)) * vec2(46., 60.)) - .5) * .007;
  float on = smoothstep(px, -px, out_); vec3 c = vec3(0.);
  if (on < 1.) {
    // The sheet throws a thin shadow away from the lamp.
    vec2 s = abs(p - uSize.zw - vec2(.018, -.02)) - uSize.xy; float under = smoothstep(.05, -.02, length(max(s, 0.)) + min(max(s.x, s.y), 0.)); c = desk(p, V, max(dark, under * .85));
  }
  if (on > 0.) { float wet; vec2 slope; vec3 s = sheetAt(p, px, wet, slope); s *= 1. - .22 * smoothstep(-.02, 0., out_); c = mix(c, lit(s, vP, V, wet, slope, dark), on); }
  gl_FragColor = vec4(c, 1.);
}` }))
    this.mesh.frustumCulled = false
    this.glass = new T.Mesh(new T.CircleGeometry(1, 64), new T.ShaderMaterial({
      uniforms: { ...light, ...look, ...this.near, ...this.lens }, vertexShader,
      fragmentShader: /* glsl */`${NOISE}${LIGHT}${SHEET} varying vec3 vP; uniform vec3 uAt; uniform vec2 uLook; uniform float uZoom, uRadius;
void main() {
  vec3 V = normalize(cameraPosition - vP); vec2 d = (vP.xy - uAt.xy) / uRadius; float r2 = dot(d, d); vec2 p = uLook + d * uRadius / uZoom * (1. + .22 * r2 * r2); float px = length(fwidth(p)) * .7, wet; vec2 slope;
  vec3 c = sheetAt(p, px, wet, slope); vec3 P = vec3(uLook, 0.); c = lit(c, P, V, wet, slope, 0.) * 1.06;
  c *= 1. - .5 * smoothstep(.72, 1., r2); vec3 n = normalize(vec3(d * .55, 1.)), r = reflect(-V, n); float F = .035 + .5 * pow(clamp(1. - dot(n, V), 0., 1.), 5.); c += F * (bulb(r, vP, .16) * .55 + room(r, .03)) + vec3(1., .84, .6) * .16 * smoothstep(.55, .95, r2) * smoothstep(.35, 1., dot(normalize(d + 1e-4), normalize(vec2(-.7, .7))));
  gl_FragColor = vec4(c, 1.);
}` }))
    this.glass.frustumCulled = false
  }
  use(main: Sheet, close: Sheet | null) {
    this.maps.uInk.value = main.ink.texture; this.maps.uPaint.value = main.paint.texture; this.maps.uRect.value.copy(main.rect)
    if (close) { this.near.uInk.value = close.ink.texture; this.near.uPaint.value = close.paint.texture; this.near.uRect.value.copy(close.rect) }
  }
  dispose() { for (const m of [this.mesh, this.glass]) { m.geometry.dispose(); (m.material as T.Material).dispose() } }
}
