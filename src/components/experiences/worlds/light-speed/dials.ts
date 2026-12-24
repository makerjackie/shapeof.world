/** Two clocks on the sill, the screen that looks back, the drawing from home. */
import * as T from 'three'
import { cabinGlsl, type CabinLight } from './lamplight'

const SILL = -0.36, RAD = Math.PI / 180
const vertexShader = 'varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }'
const place = (o: T.Object3D, at: T.Vector3, normal: T.Vector3, up: T.Vector3) => { const z = normal.clone().normalize(), x = new T.Vector3().crossVectors(up, z).normalize(), y = new T.Vector3().crossVectors(z, x); o.matrixAutoUpdate = false; o.matrix.makeBasis(x, y, z).setPosition(at) }
function sheet(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return { canvas: c, pen: c.getContext('2d')!, texture: t } }
const FONT = '"PingFang SC", "Helvetica Neue", "Microsoft YaHei", Arial, sans-serif'

const dialFragment = /* glsl */`
varying vec3 vP; varying vec2 vUv; uniform sampler2D uFace, uCount; uniform vec4 uTurn; uniform vec3 uHand, uSweep; uniform float uDark; uniform vec4 uSlot;
${cabinGlsl}
/** One hand: how much of it covers this point. smear is the angle it sweeps during one exposure. */
float hand(vec2 p, float turn, float from, float to, float wide, float smear) {
  float r = length(p), a = atan(p.x, p.y) - turn * 6.2831853; a = abs(mod(a + 3.14159265, 6.2831853) - 3.14159265); float half_ = wide / max(r, .03), soft = fwidth(r) / max(r, .03) + 1e-4;
  return clamp((half_ + smear * .5 - a) / soft + .5, 0., 1.) * min(1., 2. * half_ / (smear + 2. * half_) * 1.6) * smoothstep(to + .008, to - .008, r) * smoothstep(from - .008, from + .008, r);
}
void main() {
  vec2 p = vUv * 2. - 1.; vec3 light = cabinAt(normalize(vP)) / .72; vec3 ink = texture2D(uFace, vUv).rgb; ink *= ink; float glow = dot(ink, vec3(.33)) * uDark;
  vec2 s = (p - uSlot.xy) / uSlot.zw * .5 + .5; if (all(greaterThan(s, vec2(0.))) && all(lessThan(s, vec2(1.)))) { vec3 c = texture2D(uCount, s).rgb; ink = c * c; glow = ink.r * .9; }
  vec2 q = p - vec2(.018, -.022); float shade = max(max(hand(q, uTurn.x, 0., .50, .030, 0.), hand(q, uTurn.y, 0., .74, .022, uTurn.w * .02)), hand(q, uTurn.z, 0., .86, .010, uTurn.w)); ink *= 1. - .45 * shade;
  float big = max(hand(p, uTurn.x, 0., .50, .030, 0.), hand(p, uTurn.y, 0., .74, .022, uTurn.w * .02)); ink = mix(ink, uHand, big); glow = mix(glow, dot(uHand, vec3(.33)) * .8, big * uDark);
  float fast = max(hand(p, uTurn.z, 0., .86, .010, uTurn.w), hand(p, uTurn.z + .5, 0., .20, .022, uTurn.w)); fast = max(fast, smoothstep(.052, .044, length(p))); ink = mix(ink, uSweep, fast); glow *= 1. - fast;
  vec3 c = ink * light + vec3(.55, .95, .78) * glow * .035 + uSweep * fast * .02;
  // The curved glass in front of the dial.
  c += light * .05 * smoothstep(.2, 1., p.y + p.x * .3) * smoothstep(1., .6, length(p));
  gl_FragColor = vec4(c, 1.);
}`

export type ClockId = 'ship' | 'earth'
export class Clock {
  readonly mesh: T.Mesh
  private face = sheet(1024, 1024)
  private count = sheet(512, 128)
  private text = ''
  readonly u
  constructor(readonly id: ClockId, light: CabinLight, x: number, tilt = 15) {
    const dark = id === 'ship'; this.count.texture.generateMipmaps = false; this.count.texture.minFilter = T.LinearFilter
    this.u = { ...light, uFace: { value: this.face.texture }, uCount: { value: this.count.texture }, uTurn: { value: new T.Vector4() }, uHand: { value: dark ? new T.Color(0.72, 0.68, 0.58) : new T.Color(0.02, 0.03, 0.05) }, uSweep: { value: dark ? new T.Color(0.95, 0.24, 0.03) : new T.Color(0.03, 0.16, 0.5) }, uDark: { value: dark ? 1 : 0 }, uSlot: { value: new T.Vector4(0, -0.40, 0.44, 0.11) } }
    this.mesh = new T.Mesh(new T.CircleGeometry(0.0716, 72), new T.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader: dialFragment }))
    const t = tilt * RAD, axis = new T.Vector3(0, Math.sin(t), Math.cos(t)), up = new T.Vector3(0, Math.cos(t), -Math.sin(t)); place(this.mesh, new T.Vector3(x, SILL + 0.113, -0.86).addScaledVector(axis, 0.0036), axis, up)
  }
  /** Prints the dial with its name. */
  print(name: string) {
    const { pen: g, texture } = this.face, dark = this.id === 'ship', ink = dark ? '#eee6d2' : '#1c2430', paper = dark ? '#16181b' : '#efe8d8', R = 512
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = paper; g.fillRect(0, 0, 1024, 1024); g.translate(R, R); g.fillStyle = g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
    for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * 6 * RAD); g.lineWidth = i % 5 ? 5 : 14; g.beginPath(); g.moveTo(0, -R * 0.955); g.lineTo(0, -R * (i % 5 ? 0.905 : 0.865)); g.stroke(); g.restore() }
    g.font = `600 104px ${FONT}`; for (let h = 1; h <= 12; h++) { if (h === 6) continue; const a = h * 30 * RAD, r = R * 0.70; g.fillText(String(h), Math.sin(a) * r, -Math.cos(a) * r + 6) }
    g.font = `700 ${name.length > 3 ? 74 : 92}px ${FONT}`; g.fillStyle = dark ? '#ff9a4a' : '#1b57a8'; g.fillText(name, 0, -R * 0.36)
    texture.needsUpdate = true
  }
  /** Figures in the small window. */
  show(text: string) {
    if (text === this.text) return; this.text = text
    const { pen: g, texture } = this.count; g.fillStyle = '#07090a'; g.fillRect(0, 0, 512, 128); g.fillStyle = this.id === 'ship' ? '#ffd9a8' : '#cfe4ff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 92px ${FONT}`; const wide = g.measureText(text).width; if (wide > 480) g.font = `600 ${Math.floor(92 * 480 / wide)}px ${FONT}`; g.fillText(text, 256, 70); texture.needsUpdate = true
  }
  /** Seconds shown, and how far the sweep hand moves in one exposure (in turns). */
  turn(seconds: number, smear: number) { const t = this.u.uTurn.value; t.set((10 + seconds / 3600) / 12 % 1, (8.6 + seconds / 60) / 60 % 1, seconds / 60 % 1, Math.min(6.2, smear * 6.2831853)) }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.face.texture.dispose(); this.count.texture.dispose() }
}

/** The small screen on the left: the sky behind the ship. */
export class BackScreen {
  readonly mesh: T.Mesh
  private label = sheet(256, 192)
  private at = { uMark: { value: 0 } }
  constructor(light: CabinLight, picture: T.Texture) {
    const x = -0.5, z = -0.93, look = new T.Vector3(-x, 0.22, -z).normalize(), up = new T.Vector3(0, 1, 0).addScaledVector(look, -look.y).normalize(), g = new T.PlaneGeometry(0.224, 0.156); g.translate(0, 0.006, 0)
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ...light, uPicture: { value: picture }, uLabel: { value: this.label.texture }, ...this.at }, vertexShader, fragmentShader: /* glsl */`
varying vec3 vP; varying vec2 vUv; uniform sampler2D uPicture, uLabel; uniform float uMark;
float word(vec2 l, float row) { return all(greaterThan(l, vec2(0.))) && all(lessThan(l, vec2(1.))) ? texture2D(uLabel, vec2(l.x, (l.y + 2. - row) / 3.)).r : 0.; }
${cabinGlsl}
void main() {
  vec2 q = (vUv - .5) * (1. + .05 * dot(vUv - .5, vUv - .5)) + .5; vec3 c = texture2D(uPicture, q).rgb; c = c / (1. + c * .35) * 1.15 + vec3(.0022, .0042, .0044);
  float line = .82 + .18 * cos(q.y * 3.14159 * 2. * 112.), side = smoothstep(0., .05, q.x) * smoothstep(1., .95, q.x) * smoothstep(0., .06, q.y) * smoothstep(1., .94, q.y); c *= line * side;
  c += vec3(.42, .85, .74) * .5 * word((vUv - vec2(.055, .80)) / vec2(.40, .15), 0.);
  if (uMark > .5) {
    // A ring round home, and its name. Our galaxy, from the next one, is a faint streak three degrees long.
    vec2 o = (vUv - .5) * vec2(1.436, 1.); float r = length(o); c += vec3(.42, .85, .74) * .6 * (smoothstep(.012, .004, abs(r - .11)) + word((vUv - vec2(.60, .43)) / vec2(.40, .15), uMark));
    if (uMark > 1.5) { vec2 g = mat2(.82, .57, -.57, .82) * o; c += vec3(.95, .92, 1.) * (.9 * exp(-length(g * vec2(1., 3.6)) * 46.) + 1.2 * exp(-dot(g, g) * 9000.)); }
  }
  gl_FragColor = vec4(c + cabinAt(normalize(vP)) * .8, 1.);
}` })); place(this.mesh, new T.Vector3(x, SILL + 0.118, z).addScaledVector(look, 0.0042), look, up)
  }
  /** 0: nothing to point out; 1: the Sun; 2: our galaxy. */
  mark(kind: number) { this.at.uMark.value = kind }
  print(...names: string[]) { const { pen: g, texture } = this.label; g.fillStyle = '#000'; g.fillRect(0, 0, 256, 192); g.fillStyle = '#fff'; g.textBaseline = 'middle'; names.forEach((name, i) => { let size = 40; do g.font = `600 ${size}px ${FONT}`; while (g.measureText(name).width > 244 && --size > 18); g.fillText(name, 6, 34 + i * 64) }); texture.needsUpdate = true }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.label.texture.dispose() }
}

/** A child's drawing of home: a house, a tree, two people under the sun. */
export function drawing(light: CabinLight) {
  const { canvas, pen: g, texture } = sheet(368, 440), look = new T.Vector3(0.32, 0.2, 1).normalize(), up = new T.Vector3(0, 1, 0).addScaledVector(look, -look.y).normalize()
  let seed = 7; const some = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5
  const stroke = (points: number[], colour: string, wide = 6) => { for (let pass = 0; pass < 3; pass++) { g.strokeStyle = colour; g.globalAlpha = 0.55; g.lineWidth = wide * (0.7 + 0.3 * pass); g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < points.length; i += 2) g.lineTo(points[i] + some() * 4, points[i + 1] + some() * 4); g.stroke() } g.globalAlpha = 1 }
  const scribble = (x: number, y: number, w: number, h: number, colour: string, gap = 8) => { const p: number[] = []; for (let i = 0; i <= w / gap; i++) p.push(x + i * gap, i % 2 ? y : y + h); stroke(p, colour, 7) }
  g.fillStyle = '#efeadd'; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#e4eef2'; g.fillRect(26, 26, 316, 316)
  scribble(30, 296, 308, 42, '#5a9a4a', 9); stroke([92, 300, 92, 196, 212, 196, 212, 300, 92, 300], '#a8442e'); scribble(98, 204, 108, 90, '#e0a27c', 10); stroke([78, 200, 152, 128, 226, 200, 78, 200], '#7a3b2a', 8); scribble(108, 160, 90, 34, '#b9573a', 9); stroke([138, 300, 138, 246, 168, 246, 168, 300], '#5a3a22', 7)
  stroke([274, 300, 274, 214], '#6d4a2a', 10); for (let i = 0; i < 4; i++) stroke(Array.from({ length: 26 }, (_, k) => (k % 2 ? 188 - i * 4 : 272) + (k % 2 ? 0 : (22 + i * 5) * Math.cos(k * 0.5 + i))).map((v, k) => k % 2 ? 186 + (22 + i * 5) * Math.sin((k - 1) * 0.5 + i) : v), '#3f7f3c', 6)
  for (let i = 0; i < 9; i++) { const a = i * 0.7; stroke([78 + 30 * Math.cos(a), 78 + 30 * Math.sin(a), 78 + 46 * Math.cos(a), 78 + 46 * Math.sin(a)], '#e8a21c', 6) } stroke(Array.from({ length: 34 }, (_, k) => 78 + 21 * (k % 2 ? Math.sin(k * 0.4) : Math.cos((k + 1) * 0.4))), '#e8a21c', 8)
  for (const [x, h, c] of [[232, 54, '#2f5fa8'], [256, 36, '#c23a5a']] as const) { stroke([x, 318 - h, x, 336 - h * 0.35, x - 7, 338, x, 336 - h * 0.35, x + 7, 338], c, 5); stroke([x - 11, 326 - h * 0.8, x, 322 - h * 0.82, x + 11, 326 - h * 0.8], c, 5); g.fillStyle = '#e9b892'; g.beginPath(); g.arc(x, 310 - h, 8, 0, 7); g.fill() }
  texture.needsUpdate = true
  const mesh = new T.Mesh(new T.PlaneGeometry(0.092, 0.11), new T.ShaderMaterial({ uniforms: { ...light, uFace: { value: texture } }, vertexShader, fragmentShader: `varying vec3 vP; varying vec2 vUv; uniform sampler2D uFace;${cabinGlsl} void main() { vec3 c = texture2D(uFace, vUv).rgb; gl_FragColor = vec4(c * c * cabinAt(normalize(vP)) / .70, 1.); }` }))
  place(mesh, new T.Vector3(-0.305, SILL + 0.066, -0.985).addScaledVector(look, 0.0012), look, up)
  return { mesh, dispose: () => { mesh.geometry.dispose(); mesh.material.dispose(); texture.dispose() } }
}
