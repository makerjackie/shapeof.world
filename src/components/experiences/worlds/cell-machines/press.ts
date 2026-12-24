/**
 * Prints the picture like an illustration: everything is first laid down in flat colour, together with
 * how far away it is, which way it faces and which molecule it belongs to. From that come the ink lines,
 * the soft shade in every gap, and the haze that lets the distance fade.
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

export class Press {
  readonly gl: T.WebGLRenderer
  readonly plate = new T.WebGLRenderTarget(2, 2, { count: 2, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthBuffer: true, stencilBuffer: false })
  private soft = new T.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })
  private soft2 = this.soft.clone()
  private sheet = new T.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })
  readonly air = { uTop: { value: new T.Color() }, uMiddle: { value: new T.Color() }, uBottom: { value: new T.Color() }, uInk: { value: new T.Color() }, uShade: { value: new T.Color() }, uLit: { value: new T.Color() }, uHaze: { value: new T.Vector2(100, 200) } }
  /** One nanometre at a distance of one, in pixels. */
  private lens = { uScale: { value: 1 }, uDot: { value: new T.Vector2() }, uTan: { value: new T.Vector2() } }
  readonly smear = { uSmear: { value: new T.Vector3() }, uTurn: { value: new T.Matrix4() } }
  private gaps: Fill; private wash: Fill; private inkwell: Fill; private last: Fill
  line = 1; fade = 1

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.plate.textures[1].type = T.HalfFloatType
    const [tint, form] = this.plate.textures
    this.gaps = new Fill(/* glsl */`uniform sampler2D uForm; uniform vec2 uDot, uTan; uniform float uScale;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  float d = texture(uForm, vUv).z; if (d > 9000.) { oColour = vec4(1.); return; }
  float small = 0., big = 0., a = hash(gl_FragCoord.xy) * 6.2832;
  // How much stands in front, close by and further around: 2 nm and 9 nm.
  for (int i = 0; i < 8; i++) {
    float r = sqrt((float(i) + .5) / 8.), t = a + float(i) * 2.39996; vec2 w = vec2(cos(t), sin(t)) * r * uScale / d;
    float n = texture(uForm, vUv + w * clamp(2.2, 0., 60. * d / uScale) * uDot).z, f = texture(uForm, vUv + w * clamp(10., 0., 150. * d / uScale) * uDot).z;
    small += smoothstep(.25, 2., d - n) * smoothstep(9., 3., d - n); big += smoothstep(1., 9., d - f) * smoothstep(55., 16., d - f);
  }
  oColour = vec4(clamp(1. - small / 8. * 1.1, 0., 1.), clamp(1. - big / 8. * 1.25, 0., 1.), 0., 1.);
}`, { uForm: { value: form }, ...this.lens })
    this.wash = new Fill(/* glsl */`uniform sampler2D uFrom, uForm; uniform vec2 uStep;
void main() {
  float d = texture(uForm, vUv).z, all = 0.; vec2 sum = vec2(0.);
  for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) { vec2 at = vUv + (vec2(x, y) + .5) * uStep; float w = 1. / (.02 + abs(texture(uForm, at).z - d) / max(d, 1.) * 8.); sum += texture(uFrom, at).rg * w; all += w; }
  oColour = vec4(sum / all, 0., 1.);
}`, { uFrom: { value: this.soft.texture }, uForm: { value: form }, uStep: { value: new T.Vector2() } })
    this.inkwell = new Fill(/* glsl */`uniform sampler2D uTint, uForm, uGaps; uniform vec2 uDot, uTan, uHaze; uniform float uScale, uLine; uniform vec3 uTop, uMiddle, uBottom, uInk, uShade, uLit;
vec3 sky() { float y = vUv.y; vec3 c = mix(uBottom, uMiddle, smoothstep(0., .5, y)); c = mix(c, uTop, smoothstep(.42, 1., y)); vec2 q = vUv - vec2(.74, .78); return mix(c, uLit, .75 * exp(-dot(q * vec2(1.5, 1.7), q * vec2(1.5, 1.7)) * 3.2)); }
void main() {
  vec4 tint = texture(uTint, vUv), f = texture(uForm, vUv); vec3 air = sky();
  float d = f.z, line = 0., rim = 0.;
  // Lines grow with nearness, as if every molecule had been drawn with one pen.
  float width = clamp(uLine * uScale / max(d, 1.) * .11, .75, 2.6);
  vec2 s = uDot * width;
  vec4 a = texture(uForm, vUv + vec2(s.x, 0.)), b = texture(uForm, vUv - vec2(s.x, 0.)), c = texture(uForm, vUv + vec2(0., s.y)), e = texture(uForm, vUv - vec2(0., s.y));
  s *= .7071; vec4 g = texture(uForm, vUv + s), h = texture(uForm, vUv - s), k = texture(uForm, vUv + vec2(s.x, -s.y)), l = texture(uForm, vUv + vec2(-s.x, s.y));
  float unit = 1. + d * .004;
  #define PAIR(p, q) { float bend = min(d, 9000.) * 2. - min(p.z, 9000.) - min(q.z, 9000.); line = max(line, smoothstep(.55, 1.5, bend / unit) * .8); rim = max(rim, smoothstep(5., 12., bend / unit)); }
  PAIR(a, b) PAIR(c, e) PAIR(g, h) PAIR(k, l)
  // Where one part meets the next.
  float other = step(.5, abs(a.w - f.w)) + step(.5, abs(b.w - f.w)) + step(.5, abs(c.w - f.w)) + step(.5, abs(e.w - f.w)); float close = min(min(abs(a.z - d), abs(b.z - d)), min(abs(c.z - d), abs(e.z - d)));
  if (d < 9000.) line = max(line, min(other, 2.) * .36);
  line = max(line, rim);
  // Threads and specks (their number is below zero) are too thin for lines of their own; what lies behind them still outlines them.
  if (f.w < 0.) line = 0.;
  if (d > 9000.) { oColour = vec4(air, 1.); return; }
  vec2 gap = texture(uGaps, vUv).rg; vec3 col = tint.rgb;
  float shut = 1. - gap.r * mix(1., gap.g, .75);
  float rich = smoothstep(.08, .5, max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b))); col = mix(col, col * mix(uShade, col, rich * .8), clamp(shut, 0., 1.) * .95);
  float far = 1. - exp(-max(d - uHaze.x, 0.) / uHaze.y); far = far * far * (3. - 2. * far) * .5 + far * .5;
  vec3 ink = mix(col * uInk, uInk * .32, .45);
  col = mix(col, ink, line * mix(.92, .5, far));
  // Distance pales and evens out the colours before it hides them.
  float grey = dot(col, vec3(.3, .55, .15)); col = mix(col, mix(vec3(grey), air, .6), far * .55); col = mix(col, air, far * .93);
  oColour = vec4(col, tint.a);
}`, { uTint: { value: tint }, uForm: { value: form }, uGaps: { value: this.soft2.texture }, uLine: { value: 1 }, ...this.lens, ...this.air })
    this.last = new Fill(/* glsl */`uniform sampler2D uSheet, uForm; uniform vec2 uDot, uTan; uniform vec3 uSmear; uniform vec3 uTop, uMiddle, uBottom; uniform mat4 uTurn; uniform float uFade, uSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 at(vec2 p) { return texture(uSheet, p).rgb; }
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
void main() {
  vec4 here = texture(uSheet, vUv); vec3 col = here.rgb;
  // Smooth the stairs along the ink lines.
  vec3 nw = at(vUv + vec2(-.5, .5) * uDot), ne = at(vUv + vec2(.5) * uDot), sw = at(vUv - vec2(.5) * uDot), se = at(vUv + vec2(.5, -.5) * uDot);
  float a = luma(nw), b = luma(ne), c = luma(sw), d = luma(se), m = luma(col), lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d)));
  if (hi - lo > .04) { vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .02, .004)), -6., 6.) * uDot; vec3 p = .5 * (at(vUv - dir / 6.) + at(vUv + dir / 6.)), q = p * .5 + .25 * (at(vUv - dir * .5) + at(vUv + dir * .5)); float n = luma(q); col = n < lo || n > hi ? p : q; }
  // The road and the crowd smear when the walker runs; it does not.
  if (dot(uSmear, uSmear) > .01) {
    vec3 sum = vec3(0.); float all = 0., j = hash(gl_FragCoord.xy + uSeed) - .5;
    vec4 f = texture(uForm, vUv); float dd = f.z > 9000. ? 140. : f.z; vec3 p = vec3((vUv * 2. - 1.) * uTan * dd, -dd); vec4 q = uTurn * vec4(p + uSmear, 1.); vec2 to = (q.xy / q.w * .5 + .5 - vUv);
    float size = length(to); to *= min(1., .22 / max(size, 1e-4));
    for (int i = 0; i < 13; i++) { vec4 s = texture(uSheet, vUv + to * ((float(i) + j) / 12. - .5)); sum += s.rgb * (s.a + .002); all += s.a + .002; }
    col = mix(col, sum / all, here.a);
  }
  col += (hash(gl_FragCoord.xy + uSeed) - .5) * .012;
  vec3 veil = mix(mix(uBottom, uMiddle, smoothstep(0., .5, vUv.y)), uTop, smoothstep(.42, 1., vUv.y)); oColour = vec4(mix(veil, col, uFade), 1.);
}`, { uSheet: { value: this.sheet.texture }, uForm: { value: form }, uFade: { value: 1 }, uSeed: { value: 0 }, ...this.lens, ...this.smear, ...this.air })
  }
  paint(air: Air) { const u = this.air; u.uTop.value.copy(colour(air.top)); u.uMiddle.value.copy(colour(air.middle)); u.uBottom.value.copy(colour(air.bottom)); u.uInk.value.copy(colour(air.ink)); u.uShade.value.copy(colour(air.shade)); u.uLit.value.copy(colour(air.lit)); u.uHaze.value.set(air.from, air.reach) }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false); const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.plate.setSize(w, h); this.sheet.setSize(w, h); this.soft.setSize(w >> 1, h >> 1); this.soft2.setSize(w >> 1, h >> 1)
  }
  print(scene: T.Scene, camera: T.PerspectiveCamera) {
    const { gl, lens } = this, { width, height } = this.plate, tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    lens.uScale.value = height / 2 / tan; lens.uDot.value.set(1 / width, 1 / height); lens.uTan.value.set(tan * camera.aspect, tan); this.smear.uTurn.value.copy(camera.projectionMatrix)
    this.inkwell.uniforms.uLine.value = this.line; this.wash.uniforms.uStep.value.set(2 / width, 2 / height)
    const last = this.last.uniforms; last.uFade.value = this.fade; last.uSeed.value = (last.uSeed.value + 1.37) % 97
    gl.setRenderTarget(this.plate); gl.setClearColor(0x000000, 0); gl.clear(); clearForm(gl); gl.render(scene, camera)
    this.gaps.draw(gl, this.soft); this.wash.draw(gl, this.soft2); this.inkwell.draw(gl, this.sheet); this.last.draw(gl, null)
  }
  dispose() { for (const t of [this.plate, this.soft, this.soft2, this.sheet]) t.dispose(); for (const f of [this.gaps, this.wash, this.inkwell, this.last]) f.dispose(); this.gl.dispose() }
}
/** Nothing there is very far away. */
function clearForm(gl: T.WebGLRenderer) { (gl.getContext() as WebGL2RenderingContext).clearBufferfv(WebGL2RenderingContext.COLOR, 1, [0, 0, 10000, 0]) }

/** What every material of this world shares: how light falls on it and what it leaves on the plate. */
export const light = { uKey: { value: new T.Vector3(0.45, 0.78, 0.44).normalize() }, uTime: { value: 0 }, uScroll: { value: 0 }, uShadow: { value: new T.Vector4(0, 1e4, 0, 1) }, uDusk: { value: new T.Color('#3b6f9b') }, uDawn: { value: new T.Color('#fff3cf') } }
const common = /* glsl */`uniform vec3 uKey, uDusk, uDawn; uniform vec4 uShadow; uniform float uTime, uScroll;
vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float hash1(float n) { return fract(sin(n) * 43758.5453123); }
vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
`
/** `head` is declared for both stages, `attrs` only where corners are placed. `place` moves a corner `at` facing `out_` to where it stands; `dye` gives its colour. Both may use `vTone` and `vId`. */
export function pigment({ uniforms = {}, attrs = '', head = '', place, dye, extra = {} }: { uniforms?: Record<string, T.IUniform>; attrs?: string; head?: string; place: string; dye: string; extra?: Partial<T.ShaderMaterialParameters> }) {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3, uniforms: { ...light, ...uniforms }, ...extra,
    vertexShader: /* glsl */`${common}in vec4 aMark; ${attrs} out vec3 vOut, vSeen, vAt, vOwn; out vec4 vHue; flat out float vId, vTone; out float vOpen, vMoves;
${head}
void main() {
  vec3 at = position, out_ = normal.xyz; vOwn = position; vOpen = aMark.x / 255.; vTone = floor(aMark.y + .5); vId = 1.; vHue = vec4(0.); vMoves = 1.;
  ${place}
  vHue.w = aMark.z / 255.;
  vec4 stood = modelMatrix * vec4(at, 1.); vAt = stood.xyz; vOut = mat3(modelMatrix) * out_; vec4 seen = viewMatrix * stood; vSeen = seen.xyz; gl_Position = projectionMatrix * seen;
}`,
    fragmentShader: /* glsl */`${common}layout(location = 0) out vec4 oTint; layout(location = 1) out vec4 oForm;
in vec3 vOut, vSeen, vAt, vOwn; in vec4 vHue; flat in float vId, vTone; in float vOpen, vMoves;
${head}
void main() {
  vec3 n = normalize(vOut), col = vec3(1.); float open = vOpen, id = vId, matt = 0.;
  ${dye}
  // Half light, half shadow, with a soft step between, the way gouache is laid.
  float k = dot(n, uKey) * .5 + .5; k = k * k * .35 + k * .65; k *= mix(.55, 1., open);
  vec3 to = vAt - uShadow.xyz; float s = length(to); k *= 1. - .42 * clamp(-dot(n, to) / s * .5 + .5, 0., 1.) * clamp(uShadow.w * uShadow.w / (s * s), 0., 1.) * smoothstep(uShadow.w * .97, uShadow.w * 1.02, s);
  float rich = smoothstep(.08, .5, max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b)));
  vec3 dark = mix(col * uDusk * 1.35, col * col * .82, .2 + .7 * rich), pale = mix(col, uDawn, .42);
  vec3 c = mix(dark, col, smoothstep(.2, .56, k)); c = mix(c, pale, smoothstep(.72, .98, k) * .62);
  if (matt > .5) c = col * mix(.8, 1., open);
  oTint = vec4(c, vMoves); oForm = vec4(0., 0., -vSeen.z, id);
}`,
  })
}
