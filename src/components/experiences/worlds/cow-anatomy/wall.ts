/**
 * The surface everything lies on: white glazed tiles under one warm lamp, with the animal printed on them.
 * One full-screen shader. The print multiplies the glaze, the lamp shines on top of both, so the highlight
 * slides over the drawing when the lamp sways.
 */
import { PLATE, TRIPE } from './regions'

export type WallState = {
  /** Where the plate lies, in CSS pixels. */
  cow: { x: number; y: number; w: number }
  /** Column the knife has reached. */
  knife: number
  /** For each number on the map, how far that piece has gone from the wall, 0–1. */
  gone: Float32Array
  /** How much the animal is shown divided by weight, or as a map of cuts, 0–1 each. */
  share: number
  map: number
  /** Gap between the divided pieces, in plate units, and the seven columns that bound them. */
  gap: number
  cuts: readonly number[]
  /** Piece or region picked out, and how strongly the others step back. */
  pick: number
  fade: number
  lamp: readonly [number, number]
  lit: number
}
export type Wall = { draw: (state: WallState) => void; resize: (w: number, h: number, dpr: number) => void; load: (which: 0 | 1 | 2, image: TexImageSource) => void; close: () => void }

const VERTEX = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uDpr, uTile, uKnife, uShare, uMap, uGap, uPick, uFade, uLit; uniform vec3 uCow; uniform vec2 uLamp;
uniform float uGone[16]; uniform float uCuts[7]; uniform vec3 uReady;
uniform sampler2D tHide, tMuscle, tBone, tIds;
out vec4 color;
const vec2 P = vec2(${PLATE.w}., ${PLATE.h}.);
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
bool inside(vec2 p) { return p.x > 0. && p.y > 0. && p.x < P.x && p.y < P.y; }
// The size of a pixel is given by hand: guessed by the card, it is wrong wherever a branch begins, and draws a line there.
vec3 plate(sampler2D t, vec2 p, float ready) { float d = .7 * P.x / (uCow.z * uDpr); return ready > 0. ? mix(vec3(1), textureGrad(t, p / P, vec2(d / P.x, 0), vec2(0, d / P.y)).rgb, ready) : vec3(1); }
// The map has hard edges, so its answers are blended between the four nearest points.
int number(ivec2 at) { return int(texelFetch(tIds, clamp(at, ivec2(0), ivec2(999, 625)), 0).r * 15.9375 + .5); }
// A long cut comes off in two pieces and is one cut again on the map of names; 12 is the neck around its best part.
int cutOf(int id) { return id > 12 ? id - 6 : id == 12 ? 0 : id; }
float gone(vec2 p) {
  float tail = smoothstep(0., 130., uKnife - 60. + 260. * smoothstep(1890., 1988., uKnife) - p.x), sum = 0.; vec2 u = p * .5 - .5, f = fract(u); ivec2 b = ivec2(floor(u));
  for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1); int id = number(b + o);
    sum += (id < 2 ? tail : uGone[id]) * (o.x == 1 ? f.x : 1. - f.x) * (o.y == 1 ? f.y : 1. - f.y); }
  return sum;
}
float picked(vec2 p) {
  if (uPick > 10.5) { float c = cos(${(TRIPE.turn * Math.PI / 180).toFixed(4)}), s = sin(${(TRIPE.turn * Math.PI / 180).toFixed(4)}); vec2 d = p - vec2(${TRIPE.x}., ${TRIPE.y}.); d = vec2(d.x * c + d.y * s, d.y * c - d.x * s) / vec2(${TRIPE.rx}., ${TRIPE.ry}.); return 1. - smoothstep(.98, 1.02, length(d)); }
  // Seen large, so its edge is drawn with a softer brush: nine points, weighted.
  float sum = 0.; vec2 u = p * .5; ivec2 b = ivec2(floor(u)); vec2 f = fract(u) - .5; int pick = int(uPick + .5);
  vec3 wx = vec3(.5 * (.5 - f.x) * (.5 - f.x), .75 - f.x * f.x, .5 * (.5 + f.x) * (.5 + f.x)), wy = vec3(.5 * (.5 - f.y) * (.5 - f.y), .75 - f.y * f.y, .5 * (.5 + f.y) * (.5 + f.y));
  for (int i = 0; i < 9; i++) { ivec2 o = ivec2(i % 3, i / 3); if (cutOf(number(b + o - 1)) == pick) sum += wx[o.x] * wy[o.y]; }
  return smoothstep(.06, .94, sum);
}
float luma(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
vec3 wash(vec3 print, vec3 c) { float l = luma(print); return l < .46 ? mix(c * .2, c, l / .46) : mix(c, mix(c, vec3(1), .78), (l - .46) / .54); }
vec3 back(vec3 print) { return mix(vec3(1), mix(vec3(luma(print)), print, .4), .3); }
void main() {
  vec2 at = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr, p = (at - uCow.xy) / uCow.z * P.x;
  vec3 hide = plate(tHide, p, uReady.x), print = hide;
  if (uShare < 1.) {
    vec3 muscle = plate(tMuscle, p, uReady.y);
    float px = P.x / uCow.z, cut = smoothstep(-px, px, uKnife - p.x);
    if (cut > 0.) print = mix(hide, mix(muscle, plate(tBone, p, uReady.z), gone(p)), cut);
    if (uMap > 0.) print = mix(print, mix(muscle, mix(back(muscle), muscle, picked(p)), uFade), uMap);
  }
  if (uShare > 0.) {
    vec3 piece = vec3(1); float px = P.x / uCow.z;
    for (int i = 0; i < 6; i++) {
      vec2 q = vec2(p.x - uGap * float(i), p.y); float from = i == 0 ? -60. : uCuts[i], to = i == 5 ? 2060. : uCuts[i + 1];
      float in_ = smoothstep(-.5 * px, .5 * px, q.x - from) * smoothstep(-.5 * px, .5 * px, to - q.x);
      if (in_ <= 0. || !inside(q)) continue;
      vec3 h = plate(tHide, q, uReady.x), c = i == 5 ? plate(tMuscle, q, uReady.y) : i == 3 ? plate(tBone, q, uReady.z) : i == 2 ? h : wash(h, i == 0 ? vec3(.62, .43, .47) : i == 1 ? vec3(.50, .60, .60) : vec3(.90, .73, .42));
      float body = 1. - smoothstep(.86, .97, i == 3 ? c.b : h.b), face = 1. - smoothstep(0., 2.2 * px, min(q.x - from, to - q.x));
      if (i < 2 || i == 4) c = mix(vec3(1), c, body);
      c = mix(c, c * .42, face * body);
      if (uPick > -.5 && abs(float(i) - uPick) > .5) c = mix(c, back(c), uFade);
      piece = mix(piece, c, in_);
    }
    print = mix(print, piece, uShare);
  }
  // The glaze: every tile sits a little differently and its surface is not quite flat.
  vec2 q = at / uTile, cell = floor(q), f = fract(q), e = min(f, 1. - f) * uTile; float edge = min(e.x, e.y), h = hash(cell + 7.);
  float joint = 1. - smoothstep(.7, 1.7, edge);
  vec2 lean = (vec2(hash(cell), hash(cell + 31.)) - .5) * .05, s = at / uTile * 2.3; float n = noise(s);
  lean += vec2(noise(s + vec2(.35, 0)) - n, noise(s + vec2(0, .35)) - n) * .2;
  lean += (e.x < e.y ? vec2(f.x < .5 ? -1. : 1., 0) : vec2(0, f.y < .5 ? -1. : 1.)) * pow(1. - smoothstep(0., 7., edge), 1.6) * .6;
  vec3 normal = normalize(vec3(lean, 1.)); float span = max(uSize.x, uSize.y);
  vec3 lamp = normalize(vec3(uLamp - at, span * .42)), eye = normalize(vec3(uSize * vec2(.5, .55) - at, span * 1.1)), mid = normalize(lamp + eye);
  float r = length((at - uLamp) / span), pool = mix(.73, 1.035, exp(-r * r * 2.6)), facing = max(dot(normal, mid), 0.);
  float shine = pow(facing, 900.) * .55 + pow(facing, 90.) * .11, slope = 1. + (dot(normal, lamp) - lamp.z) * .55;
  vec3 tile = mix(vec3(.972, .952, .915) * (.985 + .03 * h), vec3(.77, .73, .66), joint * .85);
  vec3 lit = tile * print * pool * slope * mix(vec3(1., .925, .80), vec3(1., .995, .98), smoothstep(.73, 1.03, pool));
  lit += shine * vec3(1., .96, .88) * (1. - joint) * mix(1., .6, 1. - luma(print));
  color = vec4(lit * mix(.34, 1., uLit) + (hash(gl_FragCoord.xy * .37) - .5) * .008, 1.);
}`

export function openWall(canvas: HTMLCanvasElement, ids: TexImageSource): Wall | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source); gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(shader)); return null }
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(program)); return null }
  gl.useProgram(program)
  const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const a = gl.getAttribLocation(program, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
  const where = new Map<string, WebGLUniformLocation | null>()
  const u = (name: string) => { if (!where.has(name)) where.set(name, gl.getUniformLocation(program, name)); return where.get(name)! }
  const ready = [0, 0, 0], since = [0, 0, 0], textures: WebGLTexture[] = []
  const texture = (unit: number, image: TexImageSource | null, map: boolean) => {
    const t = textures[unit] ?? gl.createTexture()!; textures[unit] = t
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t)
    if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, map ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, map ? gl.NEAREST : image ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    if (image && !map) gl.generateMipmap(gl.TEXTURE_2D)
  }
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  for (const unit of [0, 1, 2]) texture(unit, null, false)
  texture(3, ids, true)
  ;['tHide', 'tMuscle', 'tBone', 'tIds'].forEach((name, unit) => gl.uniform1i(u(name), unit))
  let w = 1, h = 1, dpr = 1
  return {
    load(which, image) { texture(which, image, false); since[which] = performance.now() },
    resize(width, height, ratio) {
      w = width; h = height; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
    },
    draw(s) {
      since.forEach((t, i) => { ready[i] = t ? Math.min(1, (performance.now() - t) / 500) : 0 })
      gl.uniform2f(u('uSize'), w, h); gl.uniform1f(u('uDpr'), dpr); gl.uniform1f(u('uTile'), Math.max(54, Math.min(120, Math.max(w, h) / 15)))
      gl.uniform3f(u('uCow'), s.cow.x, s.cow.y, s.cow.w); gl.uniform1f(u('uKnife'), s.knife); gl.uniform1fv(u('uGone'), s.gone)
      gl.uniform1f(u('uShare'), s.share); gl.uniform1f(u('uMap'), s.map); gl.uniform1f(u('uGap'), s.gap); gl.uniform1fv(u('uCuts'), s.cuts as number[])
      gl.uniform1f(u('uPick'), s.pick); gl.uniform1f(u('uFade'), s.fade); gl.uniform2f(u('uLamp'), s.lamp[0], s.lamp[1]); gl.uniform1f(u('uLit'), s.lit)
      gl.uniform3f(u('uReady'), ready[0], ready[1], ready[2])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    close() { textures.forEach(t => gl.deleteTexture(t)); gl.deleteBuffer(buffer); gl.deleteProgram(program); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
