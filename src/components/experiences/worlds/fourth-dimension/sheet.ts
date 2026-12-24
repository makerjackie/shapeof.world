/** The sheet of paper on the desk, lit like the rest of the room, with the cut of whatever is passing through it. */
import * as T from 'three'
import { glassVectors, paintGlsl } from './colours'
import { drawFolk, drawSheet, SHEET_PIXELS, STRIP, type Folk, type Mood, type SheetName } from './ink'
import { lightGlsl, SHEET, type Light } from './light'
import type { Room } from './room'

/** Rectangle of the sheet in the baked light picture; see tools/room.py. */
const RECT = [(1580 + 4) / 2048, (850 + 4) / 2048, (468 - 8) / 2048, (312 - 8) / 2048] as const
const fragmentShader = /* glsl */`uniform sampler2D uRest, uSun, uGlim, uFrom, uTo, uFolk; uniform vec2 uRange, uStrip; uniform float uBlend, uKind, uR, uH, uHeight, uFill, uFolkOn; uniform vec3 uCutAt; uniform vec3 uN[4]; uniform vec4 uO; uniform vec3 uGlass[8]; varying vec3 vP; varying vec2 vUv;
${lightGlsl}${paintGlsl}
float speck(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float grain(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(speck(i), speck(i + vec2(1., 0.)), f.x), mix(speck(i + vec2(0., 1.)), speck(i + 1.), f.x), f.y); }
void main() {
  vec3 v = normalize(vP - cameraPosition), n = vec3(0., 0., 1.); if (!gl_FrontFacing) n = -n;
  vec2 q = vUv * vec2(900., 600.); float fibre = grain(q * vec2(.12, .5)) * .5 + grain(q * .9) * .3 + grain(q * vec2(.02, .05)) * .2;
  vec3 ink = mix(texture2D(uFrom, vUv).rgb, texture2D(uTo, vUv).rgb, uBlend); float s = (vUv.y - uStrip.x) / (uStrip.y - uStrip.x); if (s > 0. && s < 1.) ink *= mix(vec3(1.), texture2D(uFolk, vec2(vUv.x, s)).rgb, uFolkOn);
  ink *= ink * .35 + ink * .65; vec3 base = vec3(.86, .80, .69) * (.93 + .1 * fibre) * ink;
  // The cut: exactly the points of the sheet that lie inside the shape.
  vec2 p = vP.xy - uCutAt.xy; float inside = -1.; vec3 fill = vec3(1.), rim = vec3(1.);
  if (uKind > .5 && uKind < 1.5) { inside = uR - length(p); fill = rim = paint(uHeight); }
  else if (uKind > 1.5) { inside = 1e3; for (int i = 0; i < 3; i++) { float b = dot(uN[i].xy, p) + uN[i].z * uHeight, l = max(length(uN[i].xy), 1e-4), d = (uH - abs(b)) / l; if (d < inside) { inside = d; rim = uGlass[i * 2 + (b > 0. ? 1 : 0)]; } } fill = mix(rim, vec3(1.), .55); }
  if (uKind > .5) {
    float px = fwidth(inside) + 1e-5, in1 = smoothstep(-px, px, inside), edge = in1 * (1. - smoothstep(.007, .009, inside));
    base = mix(base, vec3(.80, .74, .64) * mix(fill, rim, edge) , in1 * uFill); base *= 1. - .86 * smoothstep(px, 0., abs(inside + .0013) - .0013);
  }
  vec2 l = vec2(${RECT[0].toFixed(6)}, ${RECT[1].toFixed(6)}) + vUv * vec2(${RECT[2].toFixed(6)}, ${RECT[3].toFixed(6)});
  vec3 rest = texture2D(uRest, l).rgb; rest *= rest * uRange.x; float sun = texture2D(uSun, l).r, glim = texture2D(uGlim, l).r; sun *= sun * .32; glim *= glim * uRange.y;
  vec3 held = vec3(1.); if (uDarkOn > .01) { vec3 a = vec3(0.); for (int i = 0; i < 8; i++) { float w = float(i) * .7854; a += textureLod(uDark, vUv + vec2(cos(w), sin(w) * 1.5) * .0021, 1.).rgb; } held = mix(vec3(1.), a / 8., uDarkOn); }
  float front = step(0., n.z); vec3 light = rest * 1.4 * uDay + uSunColour * sun * throughGlass(vP) * uDay * mix(.22, 1., front) + uCandleColour * glim * mix(vec3(.05), vec3(1.), held) * uCandle * mix(.3, 1., front);
  gl_FragColor = vec4(base * light + around(vP, reflect(v, n), 6.) * .02, 1.);
}`
export class Sheet {
  readonly mesh: T.Mesh
  private textures = new Map<SheetName, T.Texture>()
  private strip = document.createElement('canvas')
  private pen: CanvasRenderingContext2D
  private folk: T.CanvasTexture
  private u
  private drawn = -1
  private showing: SheetName = 'town'
  constructor(light: Light, private fine: number) {
    this.strip.width = Math.round(SHEET_PIXELS.w * fine); this.strip.height = Math.round(SHEET_PIXELS.h * (STRIP.to - STRIP.from) * fine); this.pen = this.strip.getContext('2d')!; this.folk = new T.CanvasTexture(this.strip); this.folk.colorSpace = T.NoColorSpace; this.folk.generateMipmaps = false; this.folk.minFilter = T.LinearFilter
    this.u = { ...light.uniforms, uRest: { value: null as T.Texture | null }, uSun: { value: null as T.Texture | null }, uGlim: { value: null as T.Texture | null }, uRange: { value: new T.Vector2() }, uFrom: { value: this.page('town') }, uTo: { value: this.page('town') }, uBlend: { value: 1 }, uFolk: { value: this.folk }, uFolkOn: { value: 1 }, uStrip: { value: new T.Vector2(STRIP.from, STRIP.to) },
      uKind: { value: 0 }, uR: { value: 0 }, uH: { value: 0 }, uHeight: { value: 0 }, uFill: { value: 1 }, uCutAt: { value: new T.Vector3() }, uN: { value: [0, 1, 2, 3].map(() => new T.Vector3()) }, uO: { value: new T.Vector4() }, uGlass: { value: glassVectors() } }
    this.mesh = new T.Mesh(new T.PlaneGeometry(SHEET.w, SHEET.h), new T.ShaderMaterial({ side: T.DoubleSide, uniforms: this.u, fragmentShader, vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }' }))
    this.mesh.position.set(SHEET.x, SHEET.y, SHEET.z)
  }
  private page(name: SheetName) {
    let t = this.textures.get(name)
    if (!t) { t = new T.CanvasTexture(drawSheet(name)); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; this.textures.set(name, t) }
    return t
  }
  light(room: Room) { const u = this.u, m = room.maps; u.uRest.value = m.rest; u.uSun.value = m.sun; u.uGlim.value = m.candle; u.uRange.value.set(m.range.rest, m.range.candle) }
  show(name: SheetName) { if (name === this.showing) return; this.u.uFrom.value = this.page(this.showing); this.u.uTo.value = this.page(name); this.u.uBlend.value = 0; this.showing = name }
  /** Shows the cut of a ball (radius) or of a cube (half size), at a height within the shape, or nothing. */
  cut(what: null | { ball: number; at: T.Vector3; depth: number } | { cube: number; n: T.Vector3[]; at: T.Vector3; height: number }) {
    const u = this.u; if (!what) { u.uKind.value = 0; return }
    u.uCutAt.value.copy(what.at)
    if ('ball' in what) { u.uKind.value = what.ball > 0 ? 1 : 0; u.uR.value = what.ball; u.uHeight.value = what.depth } else { u.uKind.value = 2; u.uH.value = what.cube; u.uHeight.value = what.height; what.n.forEach((v, i) => u.uN.value[i].copy(v)) }
  }
  people(folk: readonly Folk[], mood: Mood, on: number) {
    this.u.uFolkOn.value = on; const frame = Math.floor(mood.time * 12); if (frame === this.drawn || on < 0.01) return
    this.drawn = frame; drawFolk(this.pen, folk, mood); this.folk.needsUpdate = true
  }
  tick(delta: number) { this.u.uBlend.value = Math.min(1, this.u.uBlend.value + delta / 0.7) }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.folk.dispose(); this.textures.forEach(t => t.dispose()) }
}
