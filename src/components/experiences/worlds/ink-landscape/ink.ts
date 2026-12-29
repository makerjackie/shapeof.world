/**
 * Ink on unsized paper, worked out on the graphics card.
 *
 * Two sheets are kept. WATER (coarse) holds how wet every spot is; water creeps from wet fibres to dry ones,
 * stops where a fibre is too dry to be wetted, and evaporates. INK (fine) holds the soot that still floats and
 * the soot that has settled; what floats is carried by the creeping water, spreads a little by itself, and
 * settles as the paper dries. So the soft edge, the dark rim and the torn front are results, not effects.
 * After Curtis et al. (1997) and Chu & Tai (2005), much simplified; see SOURCE.md.
 */
import type { Dab, Fall, Marks } from './shanshui'

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
type Pair = { read: Target; write: Target; swap: () => void }
type Pass = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
export type View = { x: number; y: number; zoom: number }
export type Sheet = ReturnType<typeof makeSheet>

export const TICK = 1 / 60
const DAB = 10, FALL = 13

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
`
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s / .9375; }
`
const FULL = `${HEAD}out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0, 1); }`

/** Xuan paper: cloudy pulp and long bark fibres. r tooth, g how fast water runs, b fibre. */
const PAPER = `${HEAD}${NOISE}
in vec2 uv; out vec4 o; uniform vec2 size;
float strands(vec2 p, float turn, float seed) {
  p += (vec2(fbm(p * .012 + seed), fbm(p * .012 + seed + 40.)) - .5) * 90.;
  p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
  float line = abs(noise(vec2(p.x * .009, p.y * .21) + seed * 13.) * 2. - 1.);
  return (1. - smoothstep(0., .09, line)) * smoothstep(.42, .72, noise(vec2(p.x * .02, p.y * .06) + seed * 5.));
}
void main() {
  vec2 p = uv * size;
  float cloud = fbm(p * .017), tooth = noise(p * .62) * .45 + noise(p * 1.13 + 9.) * .35 + noise(p * .29 + 31.) * .2;
  float f = 0.; for (int i = 0; i < 7; i++) f = max(f, strands(p + float(i) * 173., float(i) * .9 + .2, float(i) * 1.7 + 1.));
  o = vec4(clamp(tooth + f * .22, 0., 1.), clamp(.18 + cloud * .5 + (tooth - .5) * .55 + f * .55, 0., 1.), f, cloud);
}`

const DAB_VERT = `${HEAD}
layout(location=0) in vec2 pos; layout(location=1) in vec4 where; layout(location=2) in vec4 load;
uniform vec2 size; out vec4 m; out vec4 c; out vec2 uv;
void main() { m = where; c = load; uv = vec2(pos.x / size.x, 1. - pos.y / size.y); gl_Position = vec4(uv * 2. - 1., 0, 1); }`
/** A brush is a bundle of hairs. With little ink each hair leaves its own line and only the high spots of the paper take it. */
const DAB_FRAG = `${HEAD}${NOISE}
in vec4 m; in vec4 c; in vec2 uv; out vec4 o;
uniform sampler2D paper; uniform float unit; uniform int into;
void main() {
  float u = m.x, s = m.y / unit, hw = m.z / unit, r = length(vec2(u, m.w)), dry = c.z, seed = c.w;
  float grain = texture(paper, uv).r, press = 1. - r * r;
  float hairs = noise(vec2(u * hw * 1.25 + seed * 17.3, s * .022 + seed * 3.1)), tufts = noise(vec2(u * hw * .33 + seed * 7.7, s * .009 + seed));
  float mark = hairs * .52 + tufts * .34 + (grain - .5) * .95 + .16;
  float a = smoothstep(0., .2, mix(1., .32 + press * .5 - mark, dry));
  a *= 1. - smoothstep(.62, 1., r + (grain - .5) * .4 + (tufts - .5) * .25 * dry);
  a *= .78 + .44 * hairs;
  if (into == 1) { o = vec4(c.y * a * .5, 0, 0, 0); return; }
  float ink = c.x * a, floats = smoothstep(.04, .5, c.y);
  o = vec4(ink * floats, ink * (1. - floats), 0, 0);
}`

const FALL_VERT = `${HEAD}
layout(location=0) in vec2 pos; layout(location=1) in vec4 where; layout(location=2) in vec4 load; layout(location=3) in vec3 when;
uniform vec2 size; out vec4 m; out vec4 c; out vec3 w; out vec2 uv;
void main() { m = where; c = load; w = when; uv = vec2(pos.x / size.x, 1. - pos.y / size.y); gl_Position = vec4(uv * 2. - 1., 0, 1); }`
const FALL_FRAG = `${HEAD}${NOISE}
in vec4 m; in vec4 c; in vec3 w; in vec2 uv; out vec4 o;
uniform sampler2D paper; uniform float unit; uniform vec2 now; uniform int into;
float part(float q, float from, float len) { return smoothstep(from, from + len, q); }
void main() {
  float v = m.x, s = m.y / unit, deep = m.z / unit, seed = m.w, ink = c.x, water = c.y, relief = c.z, cover = c.w;
  vec2 q = clamp((now - w.x) / w.y, 0., 1.);
  if (into == 2) {
    float add = part(q.y, v * .2, .15) - part(q.x, v * .2, .15), k = cover * smoothstep(.0, .03, v) * (1. - smoothstep(.62, 1., v));
    o = vec4(0, 0, 0, 1. - pow(1. - k, add)); return;
  }
  float down = v * deep, n = fbm(vec2(s * .016 + seed * 9., down * .011 + seed * 4.));
  float vv = clamp(v + (n - .5) * .5 * v, 0., 1.), add = part(q.y, vv * .7, .3) - part(q.x, vv * .7, .3);
  // Dry rock breaks into faces that lean one way or the other.
  float lean = .55 * relief, drop = down * .012 + seed * 3., warp = (n - .5) * .7 + seed;
  float streak = mix(fbm(vec2((s + down * lean) * .036 + warp, drop)), fbm(vec2((s - down * lean) * .036 + warp + 7., drop)), smoothstep(.42, .58, noise(vec2(s * .012 + seed * 5., down * .008 + seed))));
  float fold = mix(.8 + (n - .5) * .7, .18 + 1.35 * smoothstep(.3, .75, streak) * (.55 + .9 * n), relief);
  // Ink gathers along the upper edge of a wet wash.
  float lip = exp(-down / (3. + 9. * noise(vec2(s * .05, seed + 2.)))) * (.35 + .9 * noise(vec2(s * .023, seed + 6.))) * smoothstep(.3, .8, water);
  float body = mix(pow(1. - vv, mix(1.15, 1.75, water)), (.72 + .28 * v) * (1. - smoothstep(.93, 1., v)), w.z) * fold + lip * .8;
  if (into == 1) { o = vec4(water * add * mix(.55, 1., 1. - v) * (.75 + .5 * n), 0, 0, 0); return; }
  o = vec4(ink * body * add, 0, 0, 0);
}`

/** Water creeping through the sheet. r water, g clean water that loosens ink. */
const WATER = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D water, paper; uniform vec2 cell;
void main() {
  vec2 me = texture(water, uv).rg; vec4 sheet = texture(paper, uv);
  float hold = .035 + .2 * (1. - sheet.g) * (1. - sheet.g); vec2 sum = vec2(0);
  for (int i = 0; i < 4; i++) {
    vec2 d = i == 0 ? vec2(cell.x, 0) : i == 1 ? vec2(-cell.x, 0) : i == 2 ? vec2(0, cell.y) : vec2(0, -cell.y);
    vec2 other = texture(water, uv + d).rg; float run = min(sheet.g, texture(paper, uv + d).g) * 1.02 + .14;
    sum += (other - me) * run * smoothstep(hold, hold + .22, max(me.r, other.r));
  }
  me += .2 * sum;
  me.r = max(0., me.r - .0009 - .0042 * me.r); me.g = max(0., me.g * .985 - .0008);
  o = vec4(min(me, vec2(2.2)), 0, 0);
}`
const INK = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D water, paper, ink; uniform vec2 cell, texel; uniform float grainy;
void main() {
  vec2 w = texture(water, uv).rg; vec4 here = texture(ink, uv);
  if (w.r < .002 && here.r < .0004) { o = vec4(0, here.g + here.r, here.ba); return; }
  vec4 sheet = texture(paper, uv);
  float l = texture(water, uv - vec2(cell.x, 0)).r, r = texture(water, uv + vec2(cell.x, 0)).r, b = texture(water, uv - vec2(0, cell.y)).r, t = texture(water, uv + vec2(0, cell.y)).r;
  float wet = smoothstep(.015, .4, w.r), bend = l + r + b + t - 4. * w.r;
  vec2 v = -vec2(r - l, t - b) * .5 * (.25 + 1.5 * sheet.g) * (5.5 + 16. * min(w.g, 1.)) * grainy; float len = length(v); v *= min(1., 2.6 * grainy / max(len, .0001));
  float s = texture(ink, uv - v * texel).r; vec2 d = texel * 1.25 * grainy;
  float about = .25 * (texture(ink, uv + vec2(d.x, 0)).r + texture(ink, uv - vec2(d.x, 0)).r + texture(ink, uv + vec2(0, d.y)).r + texture(ink, uv - vec2(0, d.y)).r);
  s = mix(here.r, mix(s, about, .26 * (.3 + sheet.g)), wet);
  s *= 1. + clamp(bend * .55, -.02, .04) * clamp(1.15 - (s + here.g) * 1.5, 0., 1.);
  float fixed_ = here.g, loose = fixed_ * min(.16, w.g * .22); fixed_ -= loose; s += loose;
  float settle = s * mix(.2, .0065, wet) * (.45 + 1.1 * sheet.r) * (1. - .85 * min(1., w.g * 2.)); s -= settle; fixed_ += settle;
  s *= 1. - .035 * min(1., w.g);
  o = vec4(max(s, 0.), fixed_, here.b, 1);
}`
const SEAL = `${HEAD}${NOISE}
in vec2 uv; out vec4 o; uniform sampler2D stamp, paper; uniform vec4 box; uniform vec2 size;
void main() {
  vec2 q = (uv - box.xy) / box.zw; if (any(lessThan(q, vec2(0))) || any(greaterThan(q, vec2(1)))) discard;
  float a = texture(stamp, vec2(q.x, 1. - q.y)).r, grain = texture(paper, uv).r;
  a *= smoothstep(.06, .42, .62 - (grain - .5) * .9 - noise(uv * size * .045) * .34 + .2);
  o = vec4(0, 0, a, 0);
}`
const RINSE = `${HEAD}${NOISE}
in vec2 uv; out vec4 o; uniform sampler2D paper; uniform vec2 size; uniform vec4 line; uniform float wide, unit; uniform int into;
void main() {
  vec2 p = vec2(uv.x, 1. - uv.y) * size, ab = line.zw - line.xy; float k = clamp(dot(p - line.xy, ab) / max(dot(ab, ab), .01), 0., 1.);
  vec2 off = p - line.xy - ab * k; off.y *= off.y > 0. ? .82 : 1.25;
  float d = length(off) / wide + (fbm(p / unit * .02) - .5) * 1.1 + (fbm(p / unit * .06 + 5.) - .5) * .3;
  float a = 1. - smoothstep(.3, 1., d); if (a <= 0.) discard;
  // The same amount of water whether the hand is quick or slow.
  float go = min(1., length(ab) / wide);
  o = into == 2 ? vec4(0, 0, 0, 1. - pow(1. - a * .97, go * 1.5)) : vec4(a * .9, a, 0, 0) * go;
}`
/** Light through a layer of soot: the more there is, the less comes back. Thin soot looks cool, thick soot warm. */
const SHOW = `${HEAD}${NOISE}
in vec2 uv; out vec4 o; uniform sampler2D water, paper, ink; uniform vec2 size, texel, cell; uniform vec3 view; uniform float fine;
/** Up close: a cubic spline between the grains, so an edge stays a curve instead of a staircase. */
vec4 soft(sampler2D t, vec2 p, vec2 px) {
  vec2 q = p / px - .5, i = floor(q), f = q - i, g = 1. - f, ff = f * f, a = g * g * g / 6., b = (4. - 6. * ff + 3. * ff * f) / 6., d = ff * f / 6., low = a + b, high = 1. - low;
  vec2 from = (i - .5 + b / low) * px, to = (i + 1.5 + d / high) * px;
  return low.y * (low.x * texture(t, from) + high.x * texture(t, vec2(to.x, from.y))) + high.y * (low.x * texture(t, vec2(from.x, to.y)) + high.x * texture(t, to));
}
void main() {
  vec2 p = view.xy + (uv - .5) / view.z, at = p * size;
  vec4 sheet = texture(paper, p), i = fine > 1.15 ? soft(ink, p, texel) : texture(ink, p); float w = texture(water, p).r;
  float close = noise(at * 2.3) * .6 + noise(at * 4.9 + 3.) * .4;
  float tooth = mix(sheet.r, close, .3), d = i.r + i.g;
  d *= mix(1., .45 + 1.1 * tooth, .62 * exp(-d * 1.1));
  d *= 1. + .16 * (sheet.b - .1);
  vec3 page = vec3(.955, .935, .888) * (1. - .03 * (sheet.a - .45) - .05 * (tooth - .5)) + sheet.b * vec3(.016, .015, .012);
  page *= 1. - .075 * smoothstep(.3, 1.25, length((uv - vec2(.36, .72)) * vec2(1.05, .9)));
  float wl = texture(water, p + vec2(cell.x * 1.5, 0)).r - w, wt = texture(water, p + vec2(0, cell.y * 1.5)).r - w, wet = smoothstep(.02, .7, w);
  page *= 1. - wet * vec3(.045, .05, .062); page += clamp((wt - wl) * .22, -.03, .05) * wet;
  vec3 eat = mix(vec3(1.2, 1.09, 1.), vec3(1.02, 1., 1.03), smoothstep(.1, 1., d));
  vec3 col = page * exp(-d * 2.1 * eat); col = max(col, vec3(.062, .058, .06) * (1. + .5 * tooth));
  col = mix(col, col * vec3(.77, .16, .115) + vec3(.02, .0, .0), clamp(i.b, 0., 1.) * .93);
  o = vec4(col, 1);
}`

function compile(gl: WebGL2RenderingContext, vert: string, frag: string): Pass | null {
  const program = gl.createProgram()
  if (!program) return null
  for (const [kind, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const shader = gl.createShader(kind)
    if (!shader) return null
    gl.shaderSource(shader, text); gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.error('Ink shader', gl.getShaderInfoLog(shader)); return null }
    gl.attachShader(program, shader); gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error('Ink shader', gl.getProgramInfoLog(program)); return null }
  const names = new Map<string, WebGLUniformLocation | null>()
  return { program, at: name => { if (!names.has(name)) names.set(name, gl.getUniformLocation(program, name)); return names.get(name)! } }
}

/** Returns null where the device cannot do this. */
export function makeSheet(canvas: HTMLCanvasElement, css: { width: number; height: number }, touch: boolean) {
  const gl = canvas.getContext('webgl2', { alpha: false, depth: false, stencil: false, antialias: false, powerPreference: 'high-performance' })
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null
  gl.getExtension('OES_texture_float_linear')
  const passes = { paper: compile(gl, FULL, PAPER), dab: compile(gl, DAB_VERT, DAB_FRAG), fall: compile(gl, FALL_VERT, FALL_FRAG), water: compile(gl, FULL, WATER), ink: compile(gl, FULL, INK), seal: compile(gl, FULL, SEAL), rinse: compile(gl, FULL, RINSE), show: compile(gl, FULL, SHOW) }
  if (Object.values(passes).some(p => !p)) return null
  const pass = passes as { [K in keyof typeof passes]: Pass }

  const area = css.width * css.height, dpr = Math.min(window.devicePixelRatio || 1, 2)
  const most = touch ? 1.2e6 : dpr > 1 ? 2.9e6 : 2.2e6, scale = Math.min(2, Math.sqrt(most / area)), shown = Math.min(dpr, Math.sqrt(4.6e6 / area))
  const W = Math.round(css.width * scale), H = Math.round(css.height * scale), unit = Math.sqrt(area) / 1000
  canvas.width = Math.round(css.width * shown); canvas.height = Math.round(css.height * shown)
  /** One cell of the water sheet, in units, so that water runs equally far on every screen. */
  const coarse = 3.1 * unit, cw = Math.round(css.width / coarse), ch = Math.round(css.height / coarse)

  const made: Target[] = []
  const target = (w: number, h: number): Target => {
    const tex = gl.createTexture()!, fbo = gl.createFramebuffer()!
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    const it = { tex, fbo, w, h }; made.push(it); return it
  }
  const pair = (w: number, h: number): Pair => { const p: Pair = { read: target(w, h), write: target(w, h), swap() { [p.read, p.write] = [p.write, p.read] } }; return p }
  const paper = target(W, H), water = pair(cw, ch), ink = pair(W, H), saved = target(W, H)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null
  const empty = gl.createVertexArray()!
  const buffer = (stride: number, parts: number[]) => {
    const vao = gl.createVertexArray()!, vbo = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); let from = 0
    parts.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, from * 4); from += n })
    return { vao, vbo }
  }
  const dabs = buffer(DAB, [2, 4, 4]), falls = buffer(FALL, [2, 4, 4, 3])
  const stampTex = gl.createTexture()!
  const setStamp = (image: CanvasImageSource) => {
    gl.bindTexture(gl.TEXTURE_2D, stampTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image as HTMLCanvasElement)
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  const use = (p: Pass, into: Target | null, textures: Record<string, WebGLTexture>) => {
    gl.useProgram(p.program); gl.bindFramebuffer(gl.FRAMEBUFFER, into?.fbo ?? null)
    gl.viewport(0, 0, into?.w ?? canvas.width, into?.h ?? canvas.height)
    Object.entries(textures).forEach(([name, tex], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p.at(name), i) })
    gl.uniform2f(p.at('size'), css.width, css.height); gl.uniform2f(p.at('cell'), 1 / cw, 1 / ch); gl.uniform2f(p.at('texel'), 1 / W, 1 / H); gl.uniform1f(p.at('unit'), unit)
  }
  const cover = () => { gl.disable(gl.BLEND); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  use(pass.paper, paper, {}); cover()

  /** Seconds of painting so far. Marks wait here, in order, until the brush gets to them. */
  let clock = 0, waiting: Dab[] = [], next = 0, running: Fall[] = [], lastWet = -99, stale = true, fallen = 0
  const lay = (marks: Marks) => {
    const fresh = marks.dabs.map(d => ({ ...d, t: Math.max(clock, d.t + clock) }))
    waiting = [...waiting.slice(next), ...fresh].sort((a, b) => a.t - b.t); next = 0
    running.push(...marks.falls.map(f => ({ ...f, t: f.t + clock })))
  }
  const dabData = (list: Dab[]) => {
    const data = new Float32Array(list.length * 6 * DAB); let n = 0
    const thin = .62 / scale
    for (const d of list) {
      const dx = d.b.x - d.a.x, dy = d.b.y - d.a.y, long = Math.hypot(dx, dy) || 1, own = { x: -dy / long, y: dx / long }, na = d.na ?? own, nb = d.nb ?? own
      const wa = Math.max(d.wa, thin), wb = Math.max(d.wb, thin), pad = d.round ? d.wb * .5 / long : 0
      const put = (end: 0 | 1, u: number) => {
        const p = end ? d.b : d.a, q = end ? nb : na, w = end ? wb : wa, out = end ? pad : -pad
        data.set([p.x + dx * out + q.x * w * u, p.y + dy * out + q.y * w * u, u, end ? d.sb : d.sa, w, d.round ? end * 2 - 1 : 0, d.ink * Math.min(1, (end ? d.wb : d.wa) / w), d.water, d.dry, d.seed], n); n += DAB
      }
      put(0, -1); put(1, -1); put(1, 1); put(0, -1); put(1, 1); put(0, 1)
    }
    return data
  }
  const fallData = (list: Fall[]) => {
    const data = new Float32Array(list.length * 6 * FALL); let n = 0
    for (const f of list) {
      const put = (end: 0 | 1, v: number) => { const p = end ? f.b : f.a, h = end ? f.hb : f.ha, on = end ? f.ob : f.oa; data.set([p.x, p.y + h * v, v, end ? f.sb : f.sa, h, f.seed, f.ink * on, f.water * on, f.relief, f.cover * on, f.t, f.run, f.foot ?? 0], n); n += FALL }
      put(0, 0); put(1, 0); put(1, 1); put(0, 0); put(1, 1); put(0, 1)
    }
    return data
  }
  const paint = (now: number) => {
    const due: Dab[] = []
    while (next < waiting.length && waiting[next].t <= now) due.push(waiting[next++])
    // The washes cover a lot of paper and change slowly: every third tick is enough for them.
    const washing = now - fallen > TICK * 2.5, before = fallen
    if (washing) { running = running.filter(f => f.t + f.run > before); fallen = now }
    const live = washing ? running.filter(f => f.t < now) : []
    gl.enable(gl.BLEND)
    if (live.length) {
      gl.bindVertexArray(falls.vao); gl.bindBuffer(gl.ARRAY_BUFFER, falls.vbo); gl.bufferData(gl.ARRAY_BUFFER, fallData(live), gl.STREAM_DRAW)
      for (const [into, to] of [[2, ink.read], [0, ink.read], [1, water.read]] as const) {
        use(pass.fall, to, { paper: paper.tex }); gl.uniform2f(pass.fall.at('now'), before, now); gl.uniform1i(pass.fall.at('into'), into)
        if (into === 2) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE)
        gl.drawArrays(gl.TRIANGLES, 0, live.length * 6)
      }
      lastWet = now
    }
    if (due.length) {
      gl.bindVertexArray(dabs.vao); gl.bindBuffer(gl.ARRAY_BUFFER, dabs.vbo); gl.bufferData(gl.ARRAY_BUFFER, dabData(due), gl.STREAM_DRAW); gl.blendFunc(gl.ONE, gl.ONE)
      for (const [into, to] of [[0, ink.read], [1, water.read]] as const) { use(pass.dab, to, { paper: paper.tex }); gl.uniform1i(pass.dab.at('into'), into); gl.drawArrays(gl.TRIANGLES, 0, due.length * 6) }
      lastWet = now
    }
  }
  const tick = () => {
    clock += TICK; paint(clock)
    if (clock - lastWet > 11) return
    for (let i = 0; i < 2; i++) { use(pass.water, water.write, { water: water.read.tex, paper: paper.tex }); cover(); water.swap() }
    use(pass.ink, ink.write, { water: water.read.tex, paper: paper.tex, ink: ink.read.tex }); gl.uniform1f(pass.ink.at('grainy'), scale * unit); cover(); ink.swap()
  }
  /** A brush with nothing but clean water: it floods the fibres and loosens the ink, which runs off to the sides. */
  const rinse = (a: { x: number; y: number }, b: { x: number; y: number }, wide: number) => {
    gl.enable(gl.BLEND); gl.bindVertexArray(empty)
    for (const [into, to] of [[2, ink.read], [1, water.read]] as const) {
      use(pass.rinse, to, { paper: paper.tex }); gl.uniform4f(pass.rinse.at('line'), a.x, a.y, b.x, b.y); gl.uniform1f(pass.rinse.at('wide'), wide); gl.uniform1i(pass.rinse.at('into'), into)
      if (into === 2) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.disable(gl.BLEND); lastWet = clock; stale = true
  }
  const clear = () => {
    clock = 0; fallen = 0; waiting = []; next = 0; running = []; lastWet = -99; stale = true; gl.clearColor(0, 0, 0, 1)
    for (const t of [water.read, water.write, ink.read, ink.write]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clear(gl.COLOR_BUFFER_BIT) }
  }
  const copy = (from: Target, to: Target) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fbo)
    gl.blitFramebuffer(0, 0, from.w, from.h, 0, 0, to.w, to.h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
  }
  clear()
  return {
    unit, lay, clear, setStamp,
    get busy() { return next < waiting.length || running.length > 0 },
    /** Nothing moves on the paper any more. */
    get still() { return !stale && clock - lastWet > 11 && next >= waiting.length && !running.length },
    tick,
    /** Something other than the ink has changed: draw once more. */
    touch() { stale = true },
    /** Remembers the sheet as it is now, and brings that back, dry. */
    keep() { copy(ink.read, saved) },
    back() {
      copy(saved, ink.read); waiting = []; next = 0; running = []; stale = true; gl.clearColor(0, 0, 0, 1)
      for (const t of [water.read, water.write]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clear(gl.COLOR_BUFFER_BIT) }
    },
    /** Paints ahead without showing it. */
    skip(seconds: number) { for (let t = 0; t < seconds; t += TICK) tick() },
    seal(x: number, y: number, side: number) {
      use(pass.seal, ink.read, { stamp: stampTex, paper: paper.tex }); gl.uniform4f(pass.seal.at('box'), (x - side / 2) / css.width, 1 - (y + side / 2) / css.height, side / css.width, side / css.height)
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); stale = true
    },
    draw(view: View = { x: .5, y: .5, zoom: 1 }) {
      use(pass.show, null, { water: water.read.tex, paper: paper.tex, ink: ink.read.tex }); gl.uniform3f(pass.show.at('view'), view.x, view.y, view.zoom); gl.uniform1f(pass.show.at('fine'), shown / scale * view.zoom); cover(); stale = false
    },
    rinse,
    dispose() {
      for (const t of made) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo) }
      for (const b of [dabs, falls]) { gl.deleteBuffer(b.vbo); gl.deleteVertexArray(b.vao) }
      gl.deleteVertexArray(empty); gl.deleteTexture(stampTex); for (const p of Object.values(pass)) gl.deleteProgram(p.program)
    },
  }
}
