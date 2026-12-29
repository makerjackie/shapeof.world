/**
 * Prints the picture like an illustration: everything is first laid down in flat colour, together with how far away
 * it is and which molecule it belongs to. From that come the ink lines, the soft shade in every gap, the haze that
 * lets the distance fade and the blur in front of and behind the subject. Grown from the press of `cell-machines`;
 * new here are clean cuts through a molecule, depth of field, and two scenes printed over or beside one another.
 */
import * as T from 'three'

const vertex = /* glsl */`out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene(); private camera = new T.Camera(); private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, public uniforms: Record<string, T.IUniform>) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vertex, fragmentShader: `out vec4 oColour; in vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer, to: T.WebGLRenderTarget | null) { gl.setRenderTarget(to); gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

/** The air of a place: its colours from top to bottom, how soon it hides things, and what the lines and gaps are tinted with. */
export type Air = { top: string; middle: string; bottom: string; from: number; reach: number; ink: string; shade: string; lit: string }
const colour = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace)
/** Something halfway between two airs. */
export function blend(a: Air, b: Air, t: number): Air {
  if (t <= 0) return a; if (t >= 1) return b
  const c = (k: 'top' | 'middle' | 'bottom' | 'ink' | 'shade' | 'lit') => `#${colour(a[k]).lerp(colour(b[k]), t).getHexString(T.LinearSRGBColorSpace)}`, l = (x: number, y: number) => x * (y / x) ** t
  return { top: c('top'), middle: c('middle'), bottom: c('bottom'), ink: c('ink'), shade: c('shade'), lit: c('lit'), from: l(a.from, b.from), reach: l(a.reach, b.reach) }
}
/** One picture to print: what stands there, who looks, through what air, and how large one unit of its length is in the picture's own measure. */
export type Sheet = { scene: T.Scene; camera: T.PerspectiveCamera; air: Air; /** Lengths of shade, ink and blur are meant for a scene measured in this unit. */ unit: number; /** Distance that is sharp; 0 keeps everything sharp. */ focus: number; blur: number; /** How fine the unevenness of the pigment is, if not as fine as the lines. */ grain?: number }

/** The part of the page a picture is needed in: left, bottom, right, top, as shares. */
type Part = [number, number, number, number]
/** Which way the picture on top lies from the middle (x, y), where the two meet that way, in shares of the page from the middle, and half the width over which they melt. */
export type Seam = [number, number, number, number]

export class Press {
  readonly gl: T.WebGLRenderer
  readonly plate = new T.WebGLRenderTarget(2, 2, { count: 2, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthBuffer: true, stencilBuffer: false })
  private soft = new T.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })
  private soft2 = this.soft.clone()
  /** Colour, and in the last channel how far out of focus it is. */
  private sheet = new T.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })
  private under = this.sheet.clone()
  private air = { uTop: { value: new T.Color() }, uMiddle: { value: new T.Color() }, uBottom: { value: new T.Color() }, uInk: { value: new T.Color() }, uShade: { value: new T.Color() }, uLit: { value: new T.Color() }, uHaze: { value: new T.Vector2(100, 200) } }
  private lens = { uScale: { value: 1 }, uDot: { value: new T.Vector2() } }
  private gaps: Fill; private wash: Fill; private inkwell: Fill; private last: Fill; private blurs: Fill
  /** How thick the ink runs, and how many looks the blur takes. */
  line = 1; private deep = false

  constructor(canvas: HTMLCanvasElement, taps = 22) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.plate.textures[1].type = T.HalfFloatType
    const [tint, form] = this.plate.textures
    // All lengths below are nanometres of a molecule; `uScale` already carries the unit of the scene, and form.z is in the same measure.
    this.gaps = new Fill(/* glsl */`uniform sampler2D uForm; uniform vec2 uDot; uniform float uScale;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  float d = texture(uForm, vUv).z; if (d > 9000.) { oColour = vec4(1.); return; }
  float small = 0., big = 0., a = hash(gl_FragCoord.xy) * 6.2832;
  // How much stands in front, close by and further around: 1.6 nm and 8 nm.
  for (int i = 0; i < 8; i++) {
    float r = sqrt((float(i) + .5) / 8.), t = a + float(i) * 2.39996; vec2 w = vec2(cos(t), sin(t)) * r * uScale / d;
    float n = texture(uForm, vUv + w * clamp(1.6, 0., 60. * d / uScale) * uDot).z, f = texture(uForm, vUv + w * clamp(8., 0., 150. * d / uScale) * uDot).z;
    small += smoothstep(.15, 1.4, d - n) * smoothstep(8., 2.5, d - n); big += smoothstep(1., 8., d - f) * smoothstep(50., 14., d - f);
  }
  oColour = vec4(clamp(1. - small / 8. * 1.15, 0., 1.), clamp(1. - big / 8. * 1.25, 0., 1.), 0., 1.);
}`, { uForm: { value: form }, ...this.lens })
    this.wash = new Fill(/* glsl */`uniform sampler2D uFrom, uForm; uniform vec2 uStep;
void main() {
  float d = texture(uForm, vUv).z, all = 0.; vec2 sum = vec2(0.);
  for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) { vec2 at = vUv + (vec2(x, y) + .5) * uStep; float w = 1. / (.02 + abs(texture(uForm, at).z - d) / max(d, 1.) * 8.); sum += texture(uFrom, at).rg * w; all += w; }
  oColour = vec4(sum / all, 0., 1.);
}`, { uFrom: { value: this.soft.texture }, uForm: { value: form }, uStep: { value: new T.Vector2() } })
    this.inkwell = new Fill(/* glsl */`uniform sampler2D uTint, uForm, uGaps; uniform vec2 uDot, uHaze; uniform float uScale, uLine, uFocus, uBlur; uniform vec3 uTop, uMiddle, uBottom, uInk, uShade, uLit;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
vec3 sky() { float y = vUv.y; vec3 c = mix(uBottom, uMiddle, smoothstep(0., .5, y)); c = mix(c, uTop, smoothstep(.42, 1., y)); vec2 q = vUv - vec2(.7, .74); c = mix(c, uLit, .8 * exp(-dot(q * vec2(1.4, 1.6), q * vec2(1.4, 1.6)) * 3.)); vec2 p = vUv / uDot / 520.; return c * (.975 + .05 * (cloud(p * 3.) * .6 + cloud(p * 7.) * .4)); }
void main() {
  vec4 tint = texture(uTint, vUv), f = texture(uForm, vUv); vec3 air = sky();
  float d = f.z, line = 0., rim = 0.;
  // Lines grow with nearness, as if every molecule had been drawn with one pen.
  float width = clamp(uLine * uScale / max(d, .5) * .075, .75, 2.4);
  vec2 s = uDot * width;
  vec4 a = texture(uForm, vUv + vec2(s.x, 0.)), b = texture(uForm, vUv - vec2(s.x, 0.)), c = texture(uForm, vUv + vec2(0., s.y)), e = texture(uForm, vUv - vec2(0., s.y));
  s *= .7071; vec4 g = texture(uForm, vUv + s), h = texture(uForm, vUv - s), k = texture(uForm, vUv + vec2(s.x, -s.y)), l = texture(uForm, vUv + vec2(-s.x, s.y));
  float unit = .7 + d * .006;
  #define PAIR(p, q) { float bend = min(d, 9000.) * 2. - min(p.z, 9000.) - min(q.z, 9000.); line = max(line, smoothstep(.5, 1.5, bend / unit) * .75); rim = max(rim, smoothstep(4., 10., bend / unit)); }
  PAIR(a, b) PAIR(c, e) PAIR(g, h) PAIR(k, l)
  // Where one part meets the next.
  float other = step(.5, abs(a.w - f.w)) + step(.5, abs(b.w - f.w)) + step(.5, abs(c.w - f.w)) + step(.5, abs(e.w - f.w));
  if (d < 9000.) line = max(line, min(other, 2.) * .3);
  line = max(line, rim);
  // Letters and specks (their number is below zero) are too thin for lines of their own; what lies behind them still outlines them.
  if (f.w < 0.) line = 0.;
  if (d > 9000.) { oColour = vec4(air, 1.); return; }
  vec2 gap = texture(uGaps, vUv).rg; vec3 col = tint.rgb;
  float shut = 1. - gap.r * mix(1., gap.g, .75);
  float rich = smoothstep(.08, .5, max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b))); col = mix(col, col * mix(uShade, col, rich * .75), clamp(shut, 0., 1.) * .95);
  float far = 1. - exp(-max(d - uHaze.x, 0.) / uHaze.y); far = far * far * (3. - 2. * far) * .5 + far * .5;
  vec3 ink = mix(col * uInk, uInk * .32, .45);
  col = mix(col, ink, line * mix(.9, .45, far));
  // Distance pales and evens out the colours before it hides them.
  float grey = dot(col, vec3(.3, .55, .15)); col = mix(col, mix(vec3(grey), air, .6), far * .5); col = mix(col, air, far * .94);
  // Below the middle in front of what is sharp, above it behind.
  oColour = vec4(col, clamp(.5 + .5 * (d - uFocus) / max(d, .5) * uBlur, 0., 1.));
}`, { uTint: { value: tint }, uForm: { value: form }, uGaps: { value: this.soft2.texture }, uLine: { value: 1 }, uFocus: { value: 0 }, uBlur: { value: 0 }, ...this.lens, ...this.air })
    this.blurs = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uDot; uniform float uWide;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec4 here = texture(uFrom, vUv); float a = hash(gl_FragCoord.xy) * 6.2832, own = abs(here.a - .5) * 2.; vec3 sum = here.rgb; float all = 1.;
  // Every look counts as far as it is blurred itself, so that what is sharp never bleeds; and what lies behind only as far as the thing in front of it is blurred.
  for (int i = 0; i < ${taps}; i++) { float r = sqrt((float(i) + .5) / ${taps}.), t = a + float(i) * 2.39996; vec4 c = texture(uFrom, vUv + vec2(cos(t), sin(t)) * r * uWide * uDot); float k = abs(c.a - .5) * 2.; if (c.a > here.a) k = min(k, own); float w = smoothstep(r - .08, r + .12, k) * step(.02, k); sum += c.rgb * w; all += w; }
  oColour = vec4(sum / all, here.a);
}`, { uFrom: { value: this.sheet.texture }, uWide: { value: 14 }, uDot: this.lens.uDot })
    this.last = new Fill(/* glsl */`uniform sampler2D uSheet, uUnder; uniform vec2 uDot; uniform vec4 uSeam; uniform float uMix, uSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 at(vec2 p) { return texture(uSheet, p).rgb; }
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec3 finish(vec3 col) { vec2 q = vUv - .5; col *= 1. - dot(q, q) * .28; return col + (hash(gl_FragCoord.xy + uSeed) - .5) * .012; }
void main() {
  float over = max(uMix, smoothstep(uSeam.z - uSeam.w, uSeam.z + uSeam.w, dot(vUv - .5, uSeam.xy))); if (over <= 0.) { oColour = vec4(finish(texture(uUnder, vUv).rgb), 1.); return; }
  vec3 col = at(vUv);
  // Smooth the stairs along the ink lines.
  vec3 nw = at(vUv + vec2(-.5, .5) * uDot), ne = at(vUv + vec2(.5) * uDot), sw = at(vUv - vec2(.5) * uDot), se = at(vUv + vec2(.5, -.5) * uDot);
  float a = luma(nw), b = luma(ne), c = luma(sw), d = luma(se), m = luma(col), lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d)));
  if (hi - lo > .04) { vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .02, .004)), -6., 6.) * uDot; vec3 p = .5 * (at(vUv - dir / 6.) + at(vUv + dir / 6.)), q = p * .5 + .25 * (at(vUv - dir * .5) + at(vUv + dir * .5)); float n = luma(q); col = n < lo || n > hi ? p : q; }
  if (over < 1.) col = mix(texture(uUnder, vUv).rgb, col, over);
  oColour = vec4(finish(col), 1.);
}`, { uSheet: { value: this.sheet.texture }, uUnder: { value: this.under.texture }, uMix: { value: 1 }, uSeam: { value: new T.Vector4(1, 0, -9, 0.1) }, uSeed: { value: 0 }, uDot: this.lens.uDot })
  }
  private paint(air: Air) { const u = this.air; u.uTop.value.copy(colour(air.top)); u.uMiddle.value.copy(colour(air.middle)); u.uBottom.value.copy(colour(air.bottom)); u.uInk.value.copy(colour(air.ink)); u.uShade.value.copy(colour(air.shade)); u.uLit.value.copy(colour(air.lit)); u.uHaze.value.set(air.from, air.reach) }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false); const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.plate.setSize(w, h); this.sheet.setSize(w, h); this.soft.setSize(w >> 1, h >> 1); this.soft2.setSize(w >> 1, h >> 1); if (this.deep) this.under.setSize(w, h)
  }
  /** Lays one picture down, in full or only in its part of the page, and leaves it on `to`. */
  private lay({ scene, camera, air, unit, focus, blur, grain }: Sheet, to: T.WebGLRenderTarget, part: Part | null) {
    for (const t of [this.plate, this.soft, this.soft2, to, this.between()]) { t.scissorTest = !!part; if (part) t.scissor.set(Math.floor(part[0] * t.width), Math.floor(part[1] * t.height), Math.ceil((part[2] - part[0]) * t.width), Math.ceil((part[3] - part[1]) * t.height)) }
    const { gl, lens } = this, { width, height } = this.plate, tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), ink = this.inkwell.uniforms
    this.paint(air); lens.uScale.value = height / 2 / tan; lens.uDot.value.set(1 / width, 1 / height); measure.value = unit; light.uGrain.value = grain ?? unit
    ink.uLine.value = this.line; ink.uFocus.value = focus * unit; ink.uBlur.value = blur; this.wash.uniforms.uStep.value.set(2 / width, 2 / height)
    gl.setRenderTarget(this.plate); gl.setClearColor(0x000000, 0); gl.clear(); clearForm(gl); gl.render(scene, camera)
    this.gaps.draw(gl, this.soft); this.wash.draw(gl, this.soft2); const sharp = focus <= 0 || blur <= 0
    if (sharp) { this.inkwell.draw(gl, to); return }
    const between = this.between(); this.inkwell.draw(gl, between); this.blurs.uniforms.uFrom.value = between.texture; this.blurs.uniforms.uWide.value = height * 0.013; this.blurs.draw(gl, to)
  }
  private spare: T.WebGLRenderTarget | null = null
  private between() { const { width, height } = this.plate; this.spare ??= this.sheet.clone(); if (this.spare.width !== width || this.spare.height !== height) this.spare.setSize(width, height); return this.spare }
  /** `over` at `mix` 1 hides `under`; in between both are printed. With a `seam` the two stand side by side and melt into one another there. */
  print(over: Sheet, under: Sheet | null = null, mix = 1, seam: Seam | null = null) {
    const last = this.last.uniforms; last.uSeed.value = (last.uSeed.value + 1.37) % 97; last.uMix.value = under ? mix : 1
    const [x, y, at, soft] = seam ?? [1, 0, -9, 0.1]; last.uSeam.value.set(x, y, at, soft); const half = seam && under && mix <= 0 ? seam : null, a = half && half[2] - soft + 0.47, b = half && half[2] + soft + 0.53, wide = Math.abs(x) > Math.abs(y), k = (v: number) => Math.min(1, Math.max(0, v))
    // A seam runs straight up or straight across, or nearly so: what the other picture hides need not be drawn.
    const overPart: Part | null = a === null ? null : wide ? [k(a - Math.abs(y) / 2), 0, 1, 1] : [0, k(a), 1, 1], underPart: Part | null = b === null ? null : wide ? [0, 0, k(b + Math.abs(y) / 2), 1] : [0, 0, 1, k(b)]
    if (under) { if (!this.deep) { this.deep = true; this.under.setSize(this.plate.width, this.plate.height) } this.lay(under, this.under, underPart) }
    this.lay(over, this.sheet, overPart); this.last.draw(this.gl, null)
  }
  dispose() { for (const t of [this.plate, this.soft, this.soft2, this.sheet, this.under, this.spare]) t?.dispose(); for (const f of [this.gaps, this.wash, this.inkwell, this.last, this.blurs]) f.dispose(); this.gl.dispose() }
}
/** Nothing there is very far away. */
function clearForm(gl: T.WebGLRenderer) { (gl.getContext() as WebGL2RenderingContext).clearBufferfv(WebGL2RenderingContext.COLOR, 1, [0, 0, 10000, 0]) }

const measure = { value: 1 }
/** What every material of this world shares: how light falls on it and what it leaves on the plate. */
export const light = { uKey: { value: new T.Vector3(-0.38, 0.8, 0.5).normalize() }, uTime: { value: 0 }, uDusk: { value: new T.Color() }, uDawn: { value: new T.Color() }, uUnit: measure, uGrain: { value: 1 } }
export function shine(dusk: string, dawn: string) { light.uDusk.value.copy(colour(dusk)); light.uDawn.value.copy(colour(dawn)) }
export const common = /* glsl */`uniform vec3 uKey, uDusk, uDawn; uniform float uTime, uUnit, uGrain;
vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float hash1(float n) { return fract(sin(n) * 43758.5453123); }
float hash31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cloud3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash31(i), hash31(i + vec3(1., 0., 0.)), f.x), mix(hash31(i + vec3(0., 1., 0.)), hash31(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hash31(i + vec3(0., 0., 1.)), hash31(i + vec3(1., 0., 1.)), f.x), mix(hash31(i + vec3(0., 1., 1.)), hash31(i + vec3(1.)), f.x), f.y), f.z); }
`
/** A knife: everything in front of all of these planes is left standing; where it went through, the inside shows as a flat face. `xyz` points to the eye's side, `w` is how far out the plane lies. */
export type Knife = { uKnife: { value: T.Vector4[] }; uEye: { value: T.Vector3 } }
export const knife = (n = 2): Knife => ({ uKnife: { value: Array.from({ length: n }, () => new T.Vector4(0, 0, 1, 1e4)) }, uEye: { value: new T.Vector3() } })

type Recipe = { uniforms?: Record<string, T.IUniform>; attrs?: string; head?: string; /** Moves a corner `at` facing `out_` to where it stands. */ place: string; /** Gives its colour: `col`, and `matt` 1 to lay it on flat. */ dye: string; /** Colour of a cut face, from `col`. */ face?: string; cut?: Knife; extra?: Partial<T.ShaderMaterialParameters> }
/** `head` is declared for both stages, `attrs` only where corners are placed. Both snippets may use `vTone`, `vMore` and `vId`. */
export function pigment({ uniforms = {}, attrs = '', head = '', place, dye, face = 'col = mix(col, vec3(1., .95, .88), .38);', cut, extra = {} }: Recipe) {
  const planes = cut?.uKnife.value.length ?? 0
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3, uniforms: { ...light, ...uniforms, ...(cut ?? {}) }, side: cut ? T.DoubleSide : T.FrontSide, ...extra,
    vertexShader: /* glsl */`${common}in vec4 aMark; ${attrs} out vec3 vOut, vSeen, vAt, vOwn; out vec4 vHue; flat out float vId, vTone, vMore; out float vOpen;
${head}
void main() {
  vec3 at = position, out_ = normal.xyz; vOwn = position; vOpen = aMark.x / 255.; vTone = floor(aMark.y + .5); vMore = floor(aMark.z + .5); vId = 1.; vHue = vec4(0.);
  ${place}
  vec4 stood = modelMatrix * vec4(at, 1.); vAt = stood.xyz; vOut = mat3(modelMatrix) * out_; vec4 seen = viewMatrix * stood; vSeen = seen.xyz; gl_Position = projectionMatrix * seen;
}`,
    fragmentShader: /* glsl */`${common}layout(location = 0) out vec4 oTint; layout(location = 1) out vec4 oForm;
in vec3 vOut, vSeen, vAt, vOwn; in vec4 vHue; flat in float vId, vTone, vMore; in float vOpen;
${cut ? `uniform vec4 uKnife[${planes}]; uniform vec3 uEye;` : ''}
${head}
void main() {
  vec3 n = normalize(vOut), col = vec3(1.), spot = vAt; float open = vOpen, id = vId, matt = 0., deep = -vSeen.z; bool inside = false;
  ${cut ? /* glsl */`float t = 0.; vec3 ray = vAt - uEye, facing = n;
  for (int i = 0; i < ${planes}; i++) { vec4 k = uKnife[i]; float over = dot(vAt, k.xyz) - k.w; if (over > 0.) discard; float h = k.w - dot(uEye, k.xyz), v = dot(ray, k.xyz); if (h < 0.) { float s = h / v; if (s > t) { t = s; facing = k.xyz; } } }
  // The back of a wall seen first means the knife went through solid matter here: show the flat face instead.
  if (!gl_FrontFacing) { inside = true; n = facing; spot = uEye + ray * t; deep *= t; open = 1.; }` : ''}
  ${dye}
  if (inside) { ${face} matt = 1.; }
  // Half light, half shadow, with a soft step between, the way gouache is laid.
  float k = dot(n, uKey) * .5 + .5; k = k * k * .35 + k * .65; k *= mix(.5, 1., open);
  float rich = smoothstep(.08, .5, max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b)));
  // Pigment never dries quite evenly.
  col *= .955 + .09 * cloud3(spot * uGrain * .55 + id);
  vec3 dark = mix(col * uDusk * 1.35, col * col * .82, .2 + .7 * rich), pale = mix(col, uDawn, .42);
  vec3 laid = mix(dark, col, smoothstep(.18, .56, k)); laid = mix(laid, pale, smoothstep(.7, .98, k) * .66);
  if (matt > .5) laid = col * mix(.8, 1., open);
  oTint = vec4(clamp(laid, 0., 1.), 1.); oForm = vec4(0., 0., deep * uUnit, id);
}`,
  })
}
/** Where the eye is, for every knife. */
export function sharpen(k: Knife, camera: T.Camera) { k.uEye.value.setFromMatrixPosition(camera.matrixWorld) }
