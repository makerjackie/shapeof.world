/** Puts sky, gas and sparks together, adds the glow of bright things, and prints the result like film. */
import { FULL, makeProgram, Target, useProgram, type Program } from './gl'
import { noiseGlsl } from './looks'

const MERGE = /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D uSpace, uGas, uFlow, uSparks; uniform float uTime, uThick; uniform vec2 uSize;
${noiseGlsl}
void main() {
  // Thin gas in front of the shadow would only grey it: there it takes a real stream to be seen.
  vec4 far = texture(uSpace, vUv), g = texture(uGas, vUv), f = texture(uFlow, vUv); vec3 c = far.rgb, spark = texture(uSparks, vUv).rgb; g *= mix(1., smoothstep(.02, .30, g.a * uThick), far.a); spark *= mix(1., smoothstep(.02, .3, spark.r), far.a);
  if (g.a > 1e-4) {
    // The gas flows along f: noise smeared that way gives it strands finer than the specks it is made of.
    vec2 way = f.xy / max(length(f.xy), 1e-4), px = 900. / vec2(uSize.y); float sure = smoothstep(.15, .7, length(f.xy) / max(f.z, 1e-4)), sum = 0., fine = 0.;
    for (int i = 0; i < 13; i++) { float k = float(i) - 6.; vec2 at = (gl_FragCoord.xy + way * k * 2.7 * uSize.y / 900.) * px; sum += noise(vec3(at * .12, 3. + uTime * .5)); fine += noise(vec3(at * .27, 9. + uTime * .8)); }
    float strand = mix(.5, sum / 13., sure), hair = mix(.5, fine / 13., sure); float body = clamp(.5 + (strand - .5) * 3.6 + (hair - .5) * 3.8, 0., 1.6);
    float deep = g.a * uThick * (.35 + 1.3 * body), cover = 1. - exp(-deep); vec3 hue = g.rgb / g.a; c = c * exp(-deep * .85) + hue * cover * (.12 + .74 * body * body);
  }
  o = vec4(c + spark, 1.);
}`
const DOWN = /* glsl */`in vec2 vUv; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uMost; out vec4 o; vec3 at(vec2 k) { return min(max(texture(uFrom, vUv + k * uStep).rgb, 0.), vec3(uMost)); }
void main() { o = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`
const UP = /* glsl */`in vec2 vUv; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uShare; out vec4 o; vec3 at(vec2 k) { return texture(uFrom, vUv + k * uStep).rgb; }
void main() { o = vec4((at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625) * uShare, 1.); }`
const PRINT = /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D uLight, uGlow; uniform float uSeed, uFade, uGlowing, uFlash; uniform vec2 uSize, uFlashAt;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 c = texture(uLight, vUv).rgb + texture(uGlow, vUv).rgb * vec3(.80, .66, .56) * uGlowing; vec2 f = (vUv - uFlashAt) * vec2(uSize.x / uSize.y, 1.); float near = dot(f, f); c += vec3(1., .72, .47) * uFlash * (2. * exp(-near * 90.) + .34 * exp(-near * 6.) + .03); vec2 xy = (vUv - .5) * vec2(max(uSize.x / uSize.y, .8) / 1.6, 1.); c *= 1. - .85 * dot(xy, xy); c = max(c * .84, 0.);
  c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); c = pow(c, vec3(1. / 2.2)); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(c, vec3(l), .10 * smoothstep(.45, 1., l)); c = c * vec3(1., .992, .985) + vec3(.004, .006, .011);
  c += (hash(gl_FragCoord.xy + uSeed) + hash(gl_FragCoord.xy * 1.18 - uSeed) - 1.) * (.008 + .008 * (1. - abs(2. * l - 1.))); o = vec4(mix(vec3(.027, .035, .043), c, uFade), 1.);
}`
const LEVELS = 6
export class Stage {
  readonly space: Target
  readonly sparks: Target
  readonly gas: Target
  readonly light: Target
  private glows: Target[]
  private merge: Program
  private down: Program
  private up: Program
  private print: Program
  fade = 0
  flash = 0
  flashAt: [number, number] = [0.5, 0.5]
  glow = 0.42
  constructor(private gl: WebGL2RenderingContext) {
    const half = [gl.RGBA16F]; this.space = new Target(gl, half, gl.LINEAR); this.sparks = new Target(gl, half, gl.LINEAR); this.light = new Target(gl, half, gl.LINEAR); this.gas = new Target(gl, [gl.RGBA16F, gl.RGBA16F], gl.LINEAR); this.glows = Array.from({ length: LEVELS }, () => new Target(gl, half, gl.LINEAR))
    this.merge = makeProgram(gl, 'merge', FULL, MERGE); this.down = makeProgram(gl, 'down', FULL, DOWN); this.up = makeProgram(gl, 'up', FULL, UP); this.print = makeProgram(gl, 'print', FULL, PRINT)
  }
  get programs() { return [this.merge, this.down, this.up, this.print] }
  resize(w: number, h: number) { this.space.size(w, h); this.sparks.size(w, h); this.light.size(w, h); this.gas.size(w / 3, h / 3); this.glows.forEach((g, i) => g.size(w / 2 ** (i + 1), h / 2 ** (i + 1))) }
  show(noise: WebGLTexture, time: number, thick: number) {
    const { gl, light } = this, draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND)
    light.bind(); useProgram(gl, this.merge, { uSpace: this.space.textures[0], uGas: this.gas.textures[0], uFlow: this.gas.textures[1], uSparks: this.sparks.textures[0], uNoise: noise, uTime: time, uThick: thick, uSize: [light.width, light.height] }); draw()
    let from = light; for (const g of this.glows) { g.bind(); useProgram(gl, this.down, { uFrom: from.textures[0], uStep: [1 / from.width, 1 / from.height], uMost: 12 }); draw(); from = g }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = LEVELS - 1; i > 0; i--) { const g = this.glows[i]; this.glows[i - 1].bind(); useProgram(gl, this.up, { uFrom: g.textures[0], uStep: [1 / g.width, 1 / g.height], uShare: 1 }); draw() } gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); useProgram(gl, this.print, { uLight: light.textures[0], uGlow: this.glows[0].textures[0], uSeed: (time * 61.7) % 97, uFade: this.fade * this.fade * (3 - 2 * this.fade), uGlowing: this.glow / LEVELS * 2, uFlash: this.flash, uFlashAt: this.flashAt, uSize: [light.width, light.height] }); draw()
  }
  dispose() { for (const t of [this.space, this.sparks, this.gas, this.light, ...this.glows]) t.dispose(); for (const p of this.programs) this.gl.deleteProgram(p.program) }
}
