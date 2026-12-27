/** What each element does in the phone, and what happens the moment it leaves. All of it hangs on the phone, in centimetres. */
import * as T from 'three'
import { lump } from './bench'
import { ball, HEAPS, MEASURED } from './numbers'
import type { Phone } from './phone'
import type { glassCoat, Screen } from './screen'
import type { PullId } from './words'

export type Face = { caller: string; calling: string; missed: string; lost: string; charging: string; stopped: string }
export type Heard = { ring: boolean; tap: number; crack: number; fall: number; pull: number }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }, rand = Math.random
const grams = (id: string) => HEAPS.find(h => h.id === id)!, HOT: Record<PullId, string> = { nd: '#ffd08a', in: '#a8d8ff', ir: '#ffb28f', li: '#ff8f9c', co: '#7ea6ff', ga: '#b8f0ff', sn: '#f2f0e4', k: '#d3a6ff' }
/** Where the atoms leave from: middle, half width, half height, depth; and whether that lies with the screen or behind it. */
const FROM: Record<PullId, { side: 'front' | 'rear'; boxes: [number, number, number, number, number][] }> = {
  nd: { side: 'rear', boxes: [[2.22, -5.75, .6, .4, .15], [-2.05, -5.72, .7, .6, .1], [-1.42, 5.95, .6, .6, .1], [1.42, 5.95, .6, .6, .1]] }, in: { side: 'front', boxes: [[0, 0, 3.3, 7.1, .33]] }, ir: { side: 'front', boxes: [[0, 0, 3.3, 7.1, .33]] }, li: { side: 'rear', boxes: [[0, -.72, 2.9, 3.3, .2]] }, co: { side: 'rear', boxes: [[0, -.72, 2.9, 3.3, .2]] },
  ga: { side: 'rear', boxes: [[-2.88, 5.86, .25, .2, .2], [2.88, 5.86, .25, .2, .2]] }, sn: { side: 'rear', boxes: [[0, 4, 3.1, .95, .15]] }, k: { side: 'front', boxes: [[0, 0, 3.4, 7.2, .42]] },
}
/** Actual lumps, as far as the weight was measured. */
const LUMP: Partial<Record<PullId, { grams: number; dense: number; colour: string; rough: number }>> = { nd: { grams: MEASURED.rare, dense: 7, colour: '#cfc6ae', rough: .34 }, in: { grams: MEASURED.indium, dense: 7.31, colour: '#dde2ea', rough: .16 }, li: { grams: grams('lithium').grams, dense: .534, colour: '#c9c9cd', rough: .44 }, co: { grams: grams('cobalt').grams, dense: 8.9, colour: '#8f9cb8', rough: .3 }, ga: { grams: MEASURED.gallium, dense: 5.91, colour: '#cdd6e2', rough: .06 }, sn: { grams: MEASURED.tin, dense: 7.31, colour: '#ecebe6', rough: .26 } }
const ATOMS = 900

export class Faults {
  readonly group = new T.Group()
  /** 0 the element is there, 1 it is out. */
  out = 0
  /** Seconds since this element was chosen. */
  since = 0
  private callTime = 0
  readonly lumpAt = new T.Vector3()
  readonly heard: Heard = { ring: false, tap: 0, crack: 0, fall: 0, pull: 0 }
  private id: PullId | null = null
  private was = 0
  private atoms: T.Points
  private body: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private waves: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  private finger: T.Mesh
  private pebble: T.Mesh
  private cord: T.Group
  private charge = 61
  private drawn = ''
  private hit = -1
  private taps = 0
  private toss = 0
  private dust: T.ShaderMaterial

  constructor(private phone: Phone, private screen: Screen, private glass: ReturnType<typeof glassCoat>, env: T.Texture | null, private words: Face) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ATOMS * 3), 3)); g.setAttribute('seed', new T.BufferAttribute(Float32Array.from({ length: ATOMS * 3 }, rand), 3))
    this.dust = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uOut: { value: 0 }, uTo: { value: new T.Vector3() }, uHue: { value: new T.Color() }, uSize: { value: 1 }, uTime: { value: 0 }, uStay: { value: 0 } }, vertexShader: /* glsl */`
attribute vec3 seed; uniform float uOut, uSize, uTime, uStay; uniform vec3 uTo; varying float vOn;
void main() { float t = clamp(uOut * 1.55 - seed.x * .55, 0., 1.), k = t * t * (3. - 2. * t); vec3 bend = (seed - .5) * vec3(5., 4., 5.) + vec3(0., 1.5, 3.2), a = seed * 6.283 + uTime * (1. + seed.zxy);
  vec3 cloud = vec3(sin(a.x) * cos(a.y), sin(a.y), cos(a.x) * cos(a.y)) * (.22 + .34 * seed.z), p = mix(position, uTo + cloud * mix(.35, 1., uStay), k) + bend * 4. * k * (1. - k) * .55;
  vOn = smoothstep(0., .04, t) * mix(1. - smoothstep(.9, 1., t), 1., uStay) * (.45 + .55 * seed.y); vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = uSize * (.45 + seed.y * .75) / -e.z; }`, fragmentShader: 'uniform vec3 uHue; varying float vOn; void main() { float d = length(gl_PointCoord - .5) * 2.; float c = exp(-d * d * 5.) * vOn; if (c < .004) discard; gl_FragColor = vec4(uHue * c * 2.6 + vec3(1.) * pow(clamp(1. - d, 0., 1.), 6.) * vOn * 1.4, 1.); }' })
    this.atoms = new T.Points(g, this.dust); this.atoms.frustumCulled = false; this.atoms.renderOrder = 8
    this.body = new T.Mesh(lump(4, .3, 5), new T.MeshStandardMaterial({ metalness: env ? 1 : .43, envMap: env, envMapIntensity: 1.2 })); this.body.frustumCulled = false
    this.waves = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uHue: { value: new T.Color() }, uFew: { value: 5 }, uBeat: { value: 1 } }, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vQ; uniform float uTime, uOn, uFew, uBeat; uniform vec3 uHue; void main() { float r = length(vQ); if (r > 1.) discard; float s = r * uFew - uTime * 1.7, k = floor(s), f = fract(s) - .5, w = fwidth(s); float line = smoothstep(.055 + w, .012, abs(f)) + .22 * smoothstep(.5, 0., abs(f)); float beat = mix(1., step(.32, fract(k * .25 + .1)), uBeat); gl_FragColor = vec4(uHue * line * beat * uOn * smoothstep(1., .25, r) * smoothstep(.02, .12, r), 1.); }' })); this.waves.renderOrder = -1; this.waves.frustumCulled = false
    this.finger = new T.Mesh(new T.CircleGeometry(.62, 40), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy / .62; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vQ; void main() { float r = length(vQ); gl_FragColor = vec4(vec3(1.6), smoothstep(.94, .86, r) * (.20 + .62 * smoothstep(.70, .80, r))); }' })); this.finger.renderOrder = 7
    this.pebble = new T.Mesh(lump(3, .75, 9), new T.MeshStandardMaterial({ color: '#8b7a68', roughness: .85, envMap: env, envMapIntensity: .8 })); this.pebble.scale.setScalar(.52)
    const rubber = new T.MeshStandardMaterial({ color: '#d8d6d0', roughness: .55, envMap: env }), steel = new T.MeshStandardMaterial({ color: '#c8c8c6', roughness: .25, metalness: env ? 1 : .43, envMap: env }), path = new T.CatmullRomCurve3([[0, -9.2, 0], [0, -10.6, .1], [.4, -13, 1.2], [2.6, -17, 4], [7, -23, 5]].map(([x, y, z]) => new T.Vector3(x, y, z)))
    this.cord = new T.Group(); const plug = new T.Mesh(new T.CapsuleGeometry(.27, 1.3, 6, 20).scale(1.9, 1, 1), rubber); plug.position.set(0, -8.5, 0); const tip = new T.Mesh(new T.BoxGeometry(.8, .5, .22), steel); tip.position.set(0, -7.55, 0); this.cord.add(plug, tip, new T.Mesh(new T.TubeGeometry(path, 60, .15, 12), rubber)); this.cord.position.x = 0
    this.group.add(this.atoms, this.body, this.waves, this.finger, this.pebble, this.cord); this.rest()
  }
  /** Everything as it was before an element was chosen. */
  private lastTouch = -100
  rest() {
    this.lastTouch = -100
    this.callTime = 0
    this.group.visible = false; this.id = null; this.out = this.was = 0; const u = this.screen.material.uniforms; u.uBlue.value = u.uLoupe.value = u.uFlat.value = 0; u.uOn.value = u.uDim.value = 1; this.glass.marks.uCrack.value = 0; this.paper('', () => {}); this.heard.ring = false; if (this.phone.parts.shield) this.phone.parts.shield.mesh.visible = true
    for (const c of this.phone.coats.values()) { c.marks.uLift.value = c.marks.uSpring.value = c.marks.uLit.value = c.marks.uGone.value = c.marks.uFall.value = 0; c.marks.uTint.value.setRGB(1, 1, 1) } this.phone.coats.get('frame')?.marks.uTint.value.setRGB(.80, .93, 1.10)
  }
  name(words: Face) { this.words = words; this.drawn = '' }
  /** Leaving the inspection without refitting returns to an already silent
   * phone. Replaying extraction would also replay its departing-atom cue. */
  restoreMissedCall() {
    this.begin('nd')
    this.out = this.was = 1
    this.since = 3.2
  }
  private paper(key: string, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) { if (key === this.drawn) return; this.drawn = key; this.screen.draw(draw) }
  /** The visitor's own finger on the screen, 0 to 1 across and up. */
  poke(x: number, y: number) { this.lastTouch = this.since; if (!this.id || (this.id === 'in' && this.out > .4) || this.screen.material.uniforms.uOn.value < .5) return; this.screen.touch(x, y); this.heard.tap++ }
  private begin(id: PullId) {
    this.rest(); this.id = id; this.group.visible = true; this.since = 0; this.charge = 61; this.hit = -1; this.taps = 0; this.toss = 0; const { boxes } = FROM[id], p = this.atoms.geometry.getAttribute('position') as T.BufferAttribute
    for (let i = 0; i < ATOMS; i++) { const [x, y, w, h, z] = boxes[i % boxes.length]; p.setXYZ(i, x + (rand() * 2 - 1) * w, y + (rand() * 2 - 1) * h, z) } p.needsUpdate = true; this.dust.uniforms.uHue.value.set(HOT[id])
    const l = LUMP[id]; if (l) { this.body.material.color.set(l.colour); this.body.material.roughness = l.rough } this.body.userData.size = l ? ball(l.grams, l.dense) / 2 : 0; this.dust.uniforms.uStay.value = l ? 0 : 1
  }
  /** Moves everything on. `front` and `rear` are where the two halves of the opened phone stand. */
  step(delta: number, id: PullId, gone: boolean, lumpTo: T.Vector3, front: T.Vector3, rear: T.Vector3, pixels: number, still: boolean) {
    if (id !== this.id) this.begin(id)
    if (!still) this.since += delta
    const goal = gone ? 1 : 0
    this.was = this.out
    this.out = still ? goal : clamp(this.out + Math.sign(goal - this.out) * delta / (gone ? 1.7 : .9))
    if (Math.abs(this.out - goal) < 1e-4) this.out = goal
    if (this.was === 0 && this.out > 0 && gone) this.heard.pull++
    const u = this.screen.material.uniforms, t = this.since, side = FROM[id].side === 'front' ? front : rear, b = smooth(.35, .7, this.out), here = 1 - b, P = this.phone, coats = P.coats, d = this.dust.uniforms; this.lumpAt.copy(lumpTo)
    this.atoms.position.copy(side); d.uTo.value.copy(lumpTo).sub(side); d.uOut.value = this.out; d.uTime.value = t; d.uSize.value = pixels * .30; this.atoms.visible = this.out > 0
    const size = this.body.userData.size as number, grown = smooth(.72, 1, this.out); this.body.visible = size > 0 && grown > 0; this.body.position.copy(lumpTo); this.body.scale.setScalar(Math.max(1e-4, size * grown)); this.body.rotation.y = t * .5
    this.waves.visible = (id === 'nd' || id === 'ga') && here > .01; this.finger.visible = id === 'in' && !still && t - this.lastTouch > 2; this.pebble.visible = id === 'k'; this.cord.visible = id === 'co'
    const lit = (names: Parameters<typeof coats.get>[0][], v: number) => { for (const n of names) { const c = coats.get(n); if (c) c.marks.uLit.value = v } }, w = this.waves.material.uniforms, wave = (x: number, y: number, z: number, wide: number, few: number, hue: string, on: number, beat: number) => { this.waves.position.set(side.x + x, side.y + y, side.z + z); this.waves.scale.setScalar(wide); w.uFew.value = few; w.uHue.value.set(hue); w.uOn.value = on; w.uTime.value = t * 1.5; w.uBeat.value = beat }
    // Reduced motion still needs the silent gap in each ring cycle.
    if (id === 'nd') this.callTime += delta
    const ringing = !gone && (this.callTime % 3.2) < 2.1
    this.heard.ring = id === 'nd' && here > .5 && ringing
    if (id === 'nd') {
      const shake = still ? 0 : here * (ringing ? 1 : 0); P.parts.mass.mesh.position.x += Math.sin(t * 95) * .11 * shake; P.parts.speakercone.mesh.position.z += Math.sin(t * 60) * .07 * shake; P.group.position.x += Math.sin(t * 88) * .035 * shake; P.group.rotation.z = Math.sin(t * 71) * .004 * shake
      lit(['mass', 'speaker', 'speakercone', 'lens'], .9 * here * (.6 + .4 * Math.sin(t * 5))); wave(-2.05, -5.72, 1.2, 21, 7, '#ffb765', here * .55, 1); u.uFlat.value = .982
      const missed = this.out >= 1 && (t > 3 || still); this.paper(missed ? 'missed' : `call${Math.floor(t * 2) % 2}`, (g, W) => missed ? this.missed(g, W) : this.call(g, W))
    }
    if (id === 'in') {
      const s = t * 1.25, x = .5 + .33 * Math.sin(s * 1.3 + .4), y = .47 + .27 * Math.sin(s * .83); this.finger.position.set(front.x + (x - .5) * 6.7, front.y + (y - .5) * 14.5, front.z + .46); if (this.finger.visible && here > .5 && t - this.taps > .055) { this.taps = t; this.screen.touch(x, y) } this.paper('', () => {})
    } else if (id === 'ir') { u.uLoupe.value = still ? 1 : smooth(.1, .9, t); u.uBlue.value = b; this.paper('', () => {}) }
    else if (id === 'li') { const flick = b > .02 && b < .9 && !still ? (Math.sin(t * 41) > -.2 ? .9 : .1) : 1; u.uOn.value = b >= .9 ? 0 : flick; u.uFlat.value = .982; const pct = Math.round(100 * (1 - smooth(.05, .4, this.out))); this.paper(`li${pct}`, (g, W, H) => this.cell(g, W, H, pct, false)); lit(['battery'], .55 * here); coats.get('battery')!.marks.uTint.value.setScalar(1 - .55 * b) }
    else if (id === 'co') { if (here > .5) this.charge = Math.min(100, 61 + t * 1.6); const pct = b > .5 ? 0 : Math.round(this.charge * (1 - b)); u.uFlat.value = .982; this.paper(`co${pct}${Math.floor(t * 1.4) % 2}`, (g, W, H) => this.cell(g, W, H, pct, Math.floor(t * 1.4) % 2 === 0 || b < .5)); lit(['battery'], .35 * here * (1 + Math.sin(t * 3))); coats.get('battery')!.marks.uTint.value.setScalar(1 - .5 * b) }
    else if (id === 'ga') { wave(0, 6.6, -.9, 34, 8, '#8fdcff', here * .5, 0); u.uFlat.value = .982; const bars = b > .5 ? 0 : 2 + Math.floor(t * 1.3) % 3; this.paper(`ga${bars}`, (g, W, H) => this.bars(g, W, H, bars)); lit(['chips'], .12 * here) }
    else if (id === 'sn') {
      P.parts.shield.mesh.visible = false
      const f = coats.get('chips')!.marks.uFall, before = f.value, fall = gone && b > .15
      f.value = still ? goal : clamp(f.value + (fall ? delta / 2.3 : gone ? 0 : -delta / .8))
      coats.get('bits')!.marks.uFall.value = coats.get('board')!.marks.uFall.value = f.value
      if (before === 0 && f.value > 0) this.heard.fall++
      u.uOn.value = 1 - smooth(.1, .3, f.value); this.paper('', () => {})
    } else if (id === 'k') this.stone(t, still ? 0 : delta, front, b, gone, still)
  }
  /** A pebble flies at the glass every few seconds. With potassium it bounces off. */
  private stone(t: number, delta: number, front: T.Vector3, b: number, gone: boolean, still: boolean) {
    const crack = this.glass.marks.uCrack, at = this.glass.marks.uHit.value, period = 3.1, before = this.toss; if (this.hit < 0) this.toss = (this.toss + delta) % period; else this.toss += delta
    if (gone && this.was < 1 && this.out >= 1 && this.hit < 0) this.toss = .15
    const s = this.toss, strike = .62; if (before < strike && s >= strike) { if (gone && this.out >= 1) { this.hit = t; this.heard.crack++ } else { this.heard.tap += 3; this.screen.touch(at.x / 6.7 + .5, at.y / 14.5 + .5) } }
    if (!gone) this.hit = -1; crack.value = this.hit >= 0 || (still && b === 1) ? 18 * smooth(0, .16, still ? 9 : t - this.hit) ** .7 : 0
    const p = this.pebble; if (s < strike) { const k = 1 - s / strike; p.position.set(at.x + 7.5 * k, at.y + 9 * k + 5 * k * (1 - k), .92 + 15 * k) } else { const q = s - strike; p.position.set(at.x - (this.hit >= 0 ? 1.4 : 3.4) * q, at.y + (this.hit >= 0 ? 1 : 5) * q - 21 * q * q, .92 + (this.hit >= 0 ? 2.5 : 7) * q) } p.position.add(front); p.rotation.set(s * 6, s * 4.4, s * 2); p.visible = !still && s < 2.2; this.paper('', () => {})
  }
  // ---------- what the screen says
  private font(g: CanvasRenderingContext2D, size: number, weight = 500) { g.font = `${weight} ${size}px system-ui, "PingFang SC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle' }
  private call(g: CanvasRenderingContext2D, W: number) {
    const on = Math.floor(this.since * 2) % 2; for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(255,205,140,${(on ? .55 : .3) - i * .14})`; g.lineWidth = 5; g.beginPath(); g.arc(W / 2, 350, 112 + i * 34 + on * 8, 0, 7); g.stroke() }
    g.fillStyle = '#d8a56a'; g.beginPath(); g.arc(W / 2, 350, 92, 0, 7); g.fill(); g.fillStyle = '#fff4e0'; g.beginPath(); g.arc(W / 2, 326, 32, 0, 7); g.fill(); g.beginPath(); g.ellipse(W / 2, 410, 56, 40, 0, Math.PI, 0); g.fill()
    g.fillStyle = '#ffffff'; this.font(g, 62, 600); g.fillText(this.words.caller, W / 2, 575); g.fillStyle = '#b9c6d2'; this.font(g, 34); g.fillText(this.words.calling, W / 2, 640)
    for (const [x, hue, turn] of [[W * .27, '#e6493f', 2.35], [W * .73, '#37b45d', 0]] as const) { g.fillStyle = hue; g.beginPath(); g.arc(x, 890, 62, 0, 7); g.fill(); g.save(); g.translate(x, 890); g.rotate(turn - .8); g.strokeStyle = '#fff'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.arc(0, -16, 32, .5, Math.PI - .5); g.stroke(); g.restore() }
  }
  private missed(g: CanvasRenderingContext2D, W: number) { g.fillStyle = '#ffffff1f'; g.beginPath(); g.roundRect(44, 440, W - 88, 168, 40); g.fill(); g.fillStyle = '#fff'; this.font(g, 40, 600); g.fillText(this.words.caller, W / 2, 494); g.fillStyle = '#ff8b7d'; this.font(g, 34, 560); g.fillText(this.words.missed, W / 2, 552) }
  private cell(g: CanvasRenderingContext2D, W: number, H: number, pct: number, bolt: boolean) {
    const w = 190, h = 330, x = (W - w) / 2, y = 330, hue = pct > 20 ? '#5fd17c' : '#ff5a4a'; g.strokeStyle = '#eef3f7'; g.lineWidth = 10; g.beginPath(); g.roundRect(x, y, w, h, 34); g.stroke(); g.fillStyle = '#eef3f7'; g.beginPath(); g.roundRect(x + 60, y - 30, 70, 18, 8); g.fill()
    const f = Math.max(pct ? 14 : 8, (h - 40) * pct / 100); g.fillStyle = hue; g.beginPath(); g.roundRect(x + 20, y + h - 20 - f, w - 40, f, Math.min(18, f / 2)); g.fill(); g.fillStyle = '#fff'; this.font(g, 104, 650); g.fillText(`${pct}%`, W / 2, y + h + 110)
    if (bolt && pct > 0 && this.id === 'co') { g.fillStyle = '#fff'; g.beginPath(); const cx = W / 2, cy = y + h / 2; for (const [a, b] of [[14, -74], [-44, 14], [-6, 14], [-14, 74], [44, -16], [6, -16]]) g.lineTo(cx + a, cy + b); g.closePath(); g.fill() } if (this.id === 'co') { g.fillStyle = pct ? '#b9c6d2' : '#ff917d'; this.font(g, 34); g.fillText(pct ? this.words.charging : this.words.stopped, W / 2, H - 230) }
  }
  private bars(g: CanvasRenderingContext2D, W: number, H: number, n: number) {
    for (let i = 0; i < 4; i++) { const h = 70 + i * 62, x = W / 2 - 172 + i * 92; g.fillStyle = i < n ? '#8fe0ff' : '#ffffff26'; g.beginPath(); g.roundRect(x, 640 - h, 68, h, 16); g.fill() }
    if (!n) { g.strokeStyle = '#ff6a5a'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(W / 2 - 170, 650); g.lineTo(W / 2 + 170, 370); g.stroke(); g.fillStyle = '#fff'; this.font(g, 56, 600); g.fillText(this.words.lost, W / 2, H - 340) }
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose() }) }
}
