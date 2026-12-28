/** Further out: one whole cell, then the longest nerve of a person, then the person beside a day's worth of ATP. */
import * as T from 'three'
import { bare, geometry, iron, skin, unpack } from './molecules'
import { airs } from './palette'
import type { Frame, Live, Place, View } from './place'
import { light, pigment, type Air } from './press'
import { ball, even, many, tubes, type Line } from './thread'

const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace), clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
const rolls = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** In the cell one unit is half a micrometre, so it is about 21 micrometres across. Parcels keep their real pace: 0.8 micrometres a second. */
const CELL = 21, PACE = 1.6
/** The person is measured in tenths of a metre and drawn this much larger. */
const TALL = 3.2
const rim = (x: number, y: number, z: number) => { const r = Math.hypot(x, y, z) || 1; x /= r; y /= r; z /= r; return CELL * (1 + 0.045 * Math.sin(3.1 * x + 1) * Math.cos(2.3 * y) + 0.05 * Math.sin(2.6 * y + 2.3 * x + 2.2) + 0.03 * Math.sin(5.2 * z + 3 * x)) }
const core = new T.Vector3(-4.2, -1.2, -3), CORE = 6.6, hub = new T.Vector3(4.4, 1.6, 0.6)

export class Whole implements Place {
  readonly scene = new T.Scene(); ready = false; seen = 1; moved = false; air: Air = airs.tissue
  /** Share of the day that has gone by, as poured so far. */
  poured = 0
  private shown: 'cell' | 'person' | null = null; private bin: { dispose(): void }[] = []; private gone = false
  private cell = new T.Group(); private person = new T.Group(); private twin = new T.Group(); private stage = new T.Group(); private made = { cell: false, person: false }
  private riders: { line: number; at: number; pace: number; off: T.Vector3 }[] = []; private tracks: T.Vector3[][] = []; private cargo!: ReturnType<typeof many>; private grain = { uFill: { value: 0 }, uPour: { value: 0 }, uFar: { value: 1 } }
  private heights: number[] = []; private level = { value: 0 }; private nerve: T.Vector3[] = []; private runners!: ReturnType<typeof many>; private runner!: T.Mesh; private turned = 0.6
  constructor(private url: string, private frame: Frame, live: Live) { this.stage.add(this.person, this.twin); void this.build(live) }

  private paint(tones: readonly string[], id: number, more: { attrs?: string; head?: string; place?: string; dye?: string; uniforms?: Record<string, T.IUniform>; extra?: Partial<T.ShaderMaterialParameters> } = {}) {
    const m = pigment({ uniforms: { uTones: { value: tones.map(rgb) }, ...more.uniforms }, attrs: more.attrs, head: `uniform vec3 uTones[${tones.length}];${more.head ?? ''}`, place: more.place ?? `vId = ${id}. + vTone; vMoves = 0.;`, dye: more.dye ?? `col = uTones[int(vTone)];`, extra: more.extra }); this.bin.push(m); return m
  }
  private put(into: T.Group, g: T.BufferGeometry, m: T.Material, order = 0) { const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; into.add(mesh); this.bin.push(g); return mesh }
  private async build(live: Live) {
    const first = live.far === 'cell' ? 'cell' : 'person'; await this.raise(first); if (this.gone) return
    this.scene.add(this.cell, this.stage); this.ready = true; await new Promise(r => setTimeout(r, 400)); if (!this.gone) await this.raise(first === 'cell' ? 'person' : 'cell')
  }
  private async raise(what: 'cell' | 'person') { await (what === 'cell' ? this.buildCell() : this.buildPerson()); this.made[what] = true }

  private async buildCell() {
    const { small } = this.frame, rest = () => new Promise(r => setTimeout(r)), into = this.cell, random = rolls(11), any = () => new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize()
    // ---- the wall, open towards the eye, and the store of plans, cut open as well
    const edge = (x: number, y: number) => 4.2 + 0.7 * Math.sin(x * 0.31 + 1) + 0.6 * Math.sin(y * 0.37), wall = bare()
    skin([-24, -24, -24, 24, 24, 6], { step: small ? 0.75 : 0.5, blur: 0.4, form: (x, y, z) => 0.5 - Math.abs(Math.hypot(x, y, z) - rim(x, y, z)), cut: (x, y, z) => edge(x, y) - z }, wall); this.put(into, geometry(wall), this.paint(['#2f8a93'], 10, { dye: 'col = dot(normalize(vOut), normalize(vAt)) < 0. ? vec3(.36, .69, .69) : uTones[0]; if (vHue.w > .5 || vOwn.z > 3.75 + .7 * sin(vOwn.x * .31 + 1.) + .6 * sin(vOwn.y * .37)) { col = vec3(.93, .96, .84); matt = 1.; }' })); await rest(); if (this.gone) return
    const store = bare(), c = core; skin([c.x - 7, c.y - 7, c.z - 7, c.x + 7, c.y + 7, c.z + 7], { step: small ? 0.42 : 0.28, blur: 0.3, form: (x, y, z) => 0.3 - Math.abs(Math.hypot(x - c.x, y - c.y, z - c.z) - CORE * (1 + 0.03 * Math.sin(x * 0.9 + y))), cut: (x, y, z) => c.z + 2.9 + 0.4 * Math.sin(x * 0.8) - z }, store)
    this.put(into, geometry(store), this.paint(['#e58a55'], 12, { head: 'uniform vec3 uCore;', uniforms: { uCore: { value: core } }, dye: 'col = dot(normalize(vOut), vAt - uCore) < 0. ? vec3(.97, .74, .5) : uTones[0]; if (vHue.w > .5) { col = vec3(1., .9, .68); matt = 1.; }' })); await rest(); if (this.gone) return
    const wound: Line[] = []; for (let k = 0; k < 11; k++) { const home = any().multiplyScalar(3.7), p = home.clone(), list: T.Vector3[] = []; for (let i = 0; i < 46; i++) { p.addScaledVector(any(), 1.25).lerp(home, 0.16); if (p.length() > CORE - 1) p.setLength(CORE - 1); list.push(p.clone().add(core)) } wound.push({ points: even(list, small ? 130 : 260), thick: 0.17, tone: k % 5 }) }
    this.put(into, tubes(wound, 5), this.paint(['#38508f', '#a1588a', '#4b6fb5', '#c97a9d', '#6a4f96'], 14)); await rest(); if (this.gone) return
    // ---- the tracks spread from one point beside the store
    const lines: Line[] = []; for (let k = 0; k < (small ? 90 : 150); k++) {
      const d = any(); if (d.z > 0.16) d.z *= -1; const end = d.multiplyScalar(rim(d.x, d.y, d.z) * 0.95), list: T.Vector3[] = [], bow = any().multiplyScalar(4 * random()); if (end.z > 2.6) end.z = 2.6
      for (let i = 0; i <= 16; i++) { const t = i / 16, p = hub.clone().lerp(end, t).addScaledVector(bow, Math.sin(Math.PI * t)), off = p.clone().sub(core); if (off.length() < CORE + 0.8) p.copy(core).add(off.setLength(CORE + 0.8)); if (p.z > 3) p.z = 3; list.push(p) }
      for (let r = 0; r < 3; r++) for (let i = 1; i < 16; i++) list[i].lerp(list[i - 1].clone().add(list[i + 1]).multiplyScalar(0.5), 0.5)
      const points = even(list, small ? 26 : 44); this.tracks.push(points); lines.push({ points, thick: 0.085, tone: k % 2 })
    }
    this.put(into, tubes(lines, small ? 4 : 5), this.paint(['#fff2d2', '#dfe0b8'], 24, { place: 'vId = -24. - vTone; vMoves = 0.;', dye: 'col = uTones[int(vTone)]; matt = 1.;' })); await rest(); if (this.gone) return
    // ---- folds, stacks and power stations
    const folds = bare(), wave = (x: number, y: number, z: number) => Math.sin(x * 0.95) * Math.cos(y * 0.95) + Math.sin(y * 0.95) * Math.cos(z * 0.95) + Math.sin(z * 0.95) * Math.cos(x * 0.95)
    skin([c.x - 11, c.y - 11, c.z - 9, c.x + 9, c.y + 9, c.z + 4], { step: small ? 0.5 : 0.36, blur: 0.3, form: (x, y, z) => { const r = Math.hypot(x - c.x, y - c.y, z - c.z); return Math.min(0.2 - Math.abs(wave(x, y, z) - 0.2) * 0.62, r - CORE - 0.7, CORE + 3.4 - r, Math.hypot(x - hub.x, y - hub.y) - 4.4, c.z + 3.4 - z) } }, folds); this.put(into, geometry(folds), this.paint(['#8a84c6'], 30)); await rest(); if (this.gone) return
    const stack: number[] = []; for (let k = 0; k < 5; k++) for (let a = -0.75; a <= 0.75; a += 0.055) for (let w = -1.5; w <= 1.5; w += 0.3) { const r = 3 + k * 0.62, wide = 1 - Math.abs(a) * 0.3; stack.push(hub.x + 1.2 + Math.cos(a + 0.5) * r, hub.y + 0.6 + Math.sin(a + 0.5) * r, hub.z - 1.2 + w * wide) }
    const golgi = bare(); skin(stack, { step: small ? 0.2 : 0.15, blur: 0.17, level: 0.7 }, golgi); this.put(into, geometry(golgi), this.paint(['#c3cf62'], 32)); await rest(); if (this.gone) return
    for (let kind = 0; kind < 3; kind++) {
      const bean: number[] = [], long = 1.5 + kind * 0.7, bend = [0.5, -0.9, 1.2][kind]; for (let t = -1; t <= 1.001; t += 0.12) for (let a = 0; a < 6; a++) bean.push(t * long, bend * (1 - t * t) + Math.cos(a) * 0.32, Math.sin(a) * 0.32)
      const s = bare(); skin(bean, { step: small ? 0.24 : 0.17, blur: 0.27, level: 1.2 }, s); const shape = geometry(s), n = small ? 16 : 26, m = many(shape, n); this.bin.push(shape); let k = 0
      for (let tries = 0; k < n && tries < 4000; tries++) { const p = any().multiplyScalar(CELL * 0.86 * Math.cbrt(random())); if (p.z > 0.5 || p.distanceTo(core) < CORE + 4.2 || p.distanceTo(hub) < 5 || p.length() > CELL * 0.86) continue; m.spot.setXYZW(k, p.x, p.y, p.z, 1); m.hue.setXYZW(k, random() * 6.28, random() * 0.9 - 0.45, random(), k); k++ }
      this.put(into, m.g, this.paint(['#dd6a4c', '#c9566a'], 0, { attrs: 'in vec4 iSpot, iHue;', place: `float a = iHue.x + sin(uTime * .25 + iHue.w) * .12, b = iHue.y; vec3 u = vec3(cos(a) * cos(b), sin(a) * cos(b), sin(b)), w = normalize(cross(u, vec3(.1, .2, 1.))), v = cross(w, u); at = iSpot.xyz + u * at.x + v * at.y + w * at.z + sin(uTime * .3 + iHue.w * vec3(1., 2., 3.)) * .2; out_ = u * out_.x + v * out_.y + w * out_.z; vMoves = 0.; vId = ${100 + kind * 60}. + iHue.w; vHue.rgb = mix(uTones[0], uTones[1], iHue.z);`, dye: 'col = vHue.rgb * (1. - .2 * smoothstep(.1, .8, sin(vOwn.x * 9. + 1.6 * sin(vOwn.y * 7. + vOwn.z * 5.))));' })); await rest(); if (this.gone) return
    }
    // ---- everything too small to have a shape here
    const dust = many(this.keep(ball(1)), small ? 500 : 1100); for (let k = 0; k < dust.spot.count;) { const p = any().multiplyScalar(CELL * 0.93 * Math.cbrt(random())); if (p.z > 3 || p.distanceTo(core) < CORE + 0.5) continue; dust.spot.setXYZW(k, p.x, p.y, p.z, 0.1 + random() * 0.11); const h = rgb(['#a49be0', '#8d86cf', '#5fa8c4', '#e3f0d0'][Math.floor(random() * 4)]); dust.hue.setXYZW(k, h.r, h.g, h.b, random() * 90); k++ }
    const drifting = 'at = iSpot.xyz + at * iSpot.w + sin(uTime * (.4 + iHue.w * .01) + iHue.w * vec3(1., 2.3, 3.1)) * .25; vHue.rgb = iHue.rgb; vMoves = 0.; vId = -300. - iHue.w;'; this.put(into, dust.g, this.paint(['#fff'], 0, { attrs: 'in vec4 iSpot, iHue;', place: drifting, dye: 'col = vHue.rgb;' }))
    // ---- the parcels, both ways along every track
    const n = small ? 650 : 1500; this.cargo = many(this.keep(ball(1)), n); this.cargo.spot.setUsage(T.DynamicDrawUsage)
    for (let k = 0; k < n; k++) { const out = random() < 0.62; this.riders.push({ line: Math.floor(random() * this.tracks.length), at: random(), pace: (out ? 1 : -1) * PACE * (0.6 + random() * 0.7), off: any().multiplyScalar(0.2) }); const h = rgb(out ? ['#f8b838', '#ffcf5a', '#f3a52f'][k % 3] : ['#ff7a55', '#f7e3b0'][k % 2]); this.cargo.hue.setXYZW(k, h.r, h.g, h.b, 0.13 + random() * 0.12) }
    this.put(into, this.cargo.g, this.paint(['#fff'], 0, { attrs: 'in vec4 iSpot, iHue;', place: 'at = iSpot.xyz + at * iHue.w; vHue.rgb = iHue.rgb; vMoves = 0.; vId = -420. - iSpot.w;', dye: 'col = vHue.rgb;' }))
    // ---- and the neighbours, who are just as busy
    const near = bare(); skin([-19, -19, -19, 19, 19, 19], { step: small ? 1.5 : 1.1, blur: 1, form: (x, y, z) => rim(x, y, z) * 0.8 - Math.hypot(x, y, z) }, near); const others = many(this.keep(geometry(near)), 8), spots = [[-45, 14, -22, 1.05], [45, -10, -20, 1.1], [30, 33, -34, 1], [-30, -36, -30, 1.1], [8, -46, -24, 1], [-16, 44, -44, 1.2], [70, 24, -60, 1.3], [-74, -18, -60, 1.3]]
    spots.forEach(([x, y, z, s], i) => { others.spot.setXYZW(i, x, y, z, s); others.hue.setXYZW(i, 0, 0, 0, i) }); this.put(into, others.g, this.paint(['#4aa3a6', '#5bb0a6'], 0, { attrs: 'in vec4 iSpot, iHue;', place: 'float a = iHue.w * 2.1; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a)); at.xy = r * at.xy; out_.xy = r * out_.xy; at = iSpot.xyz + at * iSpot.w; vMoves = 0.; vId = 5. + iHue.w; vTone = mod(iHue.w, 2.);' }))
  }
  private keep<G extends { dispose(): void }>(g: G) { this.bin.push(g); return g }

  private async buildPerson() {
    const { small } = this.frame, rest = () => new Promise(r => setTimeout(r)), parts = await unpack(this.url); if (this.gone) return
    const [body] = parts.get('body')!, s = bare(); skin(body.points, { step: small ? 0.12 : 0.085, blur: 0.17, level: 1.45 }, s); iron(s, small ? 18 : 30)
    // The person is a shape cut out of the same dark water as the cell, with the same pale edge, so that the nerves are what one sees.
    this.put(this.person, geometry(s), this.paint(['#134657', '#1f6b78', '#8fd6c6', '#fff0cf'], 1, { dye: 'float e = 1. - abs(dot(n, normalize(cameraPosition - vAt))), w = fwidth(e) + .02; col = mix(uTones[0], uTones[1], smoothstep(.05, .62, e)); col = mix(col, uTones[2], smoothstep(.66 - w, .66 + w, e) * .85); col = mix(col, uTones[3], smoothstep(.84 - w, .84 + w, e)); matt = 1.; open = 1.;' })); await rest(); if (this.gone) return
    const lines: Line[] = [...parts.get('nerve')!].map(p => ({ points: even(Array.from({ length: p.count }, (_, i) => new T.Vector3(p.points[i * 3], p.points[i * 3 + 1], p.points[i * 3 + 2])), p.name === 'brain' ? (small ? 500 : 1100) : Math.max(6, Math.round(p.count * 1.8))), thick: (p.thick as number) * (p.name === 'long-l' ? 0.95 : p.name === 'brain' ? 0.62 : 0.8), tone: p.name === 'long-l' ? 1 : p.name === 'brain' ? 2 : 0 }))
    const through = { depthTest: false }; this.put(this.person, tubes(lines, 6), this.paint(['#ffae4d', '#f2402a', '#ff9a58'], 2, { place: 'vId = -2. - vTone; vMoves = 0.;', dye: 'col = uTones[int(vTone)]; matt = 1.;', extra: through }), 1)
    this.nerve = lines.find(l => l.tone === 1)!.points; this.runners = many(this.keep(ball(2)), 15); this.runners.spot.setUsage(T.DynamicDrawUsage); for (let i = 0; i < 15; i++) { const h = rgb(i % 4 === 3 ? '#fff4d6' : '#ffc53d'); this.runners.hue.setXYZW(i, h.r, h.g, h.b, i) }
    this.runner = this.put(this.person, this.runners.g, this.paint(['#fff'], 0, { attrs: 'in vec4 iSpot, iHue;', place: 'at = iSpot.xyz + at * iSpot.w; vHue.rgb = iHue.rgb; vMoves = 0.; vId = 20. + iHue.w;', dye: 'col = vHue.rgb;', extra: through }), 2)
    // ---- the same shape, poured out of ATP from the feet up
    const each = small ? 1 : 2, random = rolls(5), total = body.count * each, dots: { x: number; y: number; z: number }[] = []; for (let i = 0; i < total; i++) { const k = Math.floor(i / each) * 3; dots.push({ x: body.points[k] + (random() - 0.5) * 0.2, y: Math.max(0.05, body.points[k + 1] + (random() - 0.5) * 0.2), z: body.points[k + 2] + (random() - 0.5) * 0.2 }) }
    dots.sort((a, b) => a.y - b.y); const grains = many(this.keep(ball(small ? 1 : 1)), total); dots.forEach((d, i) => { grains.spot.setXYZW(i, d.x, d.y, d.z, (i + random() * 40) / total); const h = rgb(['#fff07a', '#ffe14a', '#ffd23a', '#fff6b8'][Math.floor(random() * 3.4)]); grains.hue.setXYZW(i, h.r, h.g, h.b, i) })
    this.put(this.twin, grains.g, this.paint(['#fff'], 0, { attrs: 'in vec4 iSpot, iHue;', head: 'uniform float uFill, uPour, uFar;', uniforms: this.grain, place: `float s = clamp((uFill - iSpot.w) / max(uPour, 1e-4) + 1., 0., 1.), k = 1. - s; float size = iSpot.w > uFill + uPour ? 0. : ${small ? '.135' : '.112'} * (.8 + .4 * hash1(iHue.w)); at = iSpot.xyz + at * size + vec3(sin(iHue.w) * k * .5, k * k * 9., cos(iHue.w * 2.) * k * .5); vHue.rgb = iHue.rgb; vMoves = 0.; vId = 60. + mod(iHue.w, 1900.);`, dye: 'col = vHue.rgb;' }))
    // What is still to come stands there as an empty outline.
    this.heights = dots.map(d => d.y); this.put(this.twin, geometry(s), this.paint(['#8fcfca'], 4, { uniforms: { uLevel: this.level }, head: 'uniform float uLevel;', place: 'vId = 4.; vMoves = 0.; vOwn = position;', dye: 'if (vOwn.y < uLevel) discard; col = uTones[0]; matt = 1.;', extra: { side: T.DoubleSide } }))
    // ---- the ground they walk on, with a soft shadow under each
    const floor = new T.CircleGeometry(520, 48); floor.rotateX(-Math.PI / 2); floor.deleteAttribute('uv'); floor.setAttribute('aMark', new T.BufferAttribute(new Uint8Array(floor.getAttribute('position').count * 4).fill(255).map((v, i) => i % 4 ? 0 : v), 4))
    this.put(this.stage, floor, this.paint(['#3c8b9c'], 3, { uniforms: { uOne: { value: this.person.position }, uTwo: { value: this.twin.position }, uFill: this.grain.uFill }, head: 'uniform vec3 uOne, uTwo; uniform float uFill;', dye: 'float a = exp(-dot((vAt - uOne).xz * vec2(1., 1.1), (vAt - uOne).xz * vec2(1., 1.1)) / 130.), b = exp(-dot((vAt - uTwo).xz * vec2(1., 1.1), (vAt - uTwo).xz * vec2(1., 1.1)) / 130.) * smoothstep(0., .1, uFill); col = uTones[0] * (1. - .42 * max(a, b)); matt = 1.;' }))
    for (const g of [this.person, this.twin]) g.scale.setScalar(TALL)
  }

  aim(live: Live, { tall, width, height }: Frame): View {
    const low = height < 520 && !tall, wide = width / height
    if (this.shown === 'cell') return { yaw: 0.1, pitch: 0.06, far: tall ? 124 : low ? 78 : 71, at: [0, 0, -2], fov: 42, x: tall ? 0 : wide > 1.5 ? 0.12 : 0.08, y: tall ? 0.08 : -0.02 }
    const near = live.far === 'nerve', x = this.person.position.x
    if (near) return { yaw: tall ? 0.12 : 0.05, pitch: 0.05, far: tall ? 146 : low ? 72 : 60, at: [x + 1, tall ? 37 : 17, 0], fov: 40, x: tall ? 0 : 0.12, y: tall ? 0.055 : 0 }
    return { yaw: 0.02, pitch: 0.07, far: tall ? 172 : low ? 150 : 111, at: [0, tall ? 34 : low ? 24.5 : 26, 0], fov: 40, x: tall ? 0 : 0.12, y: tall ? 0.012 : -0.03 }
  }
  step(dt: number, time: number, live: Live, _camera: T.PerspectiveCamera, frame: Frame) {
    const want = live.far === 'cell' ? 'cell' : 'person', quick = live.still ? 99 : 1
    if (this.shown === null) { this.shown = want; this.moved = true }
    if (this.shown !== want) { this.seen = Math.max(0, this.seen - dt * 3 * quick); if (this.seen === 0 && this.made[want]) { this.shown = want; this.moved = true } } else this.seen = Math.min(1, this.seen + dt * 1.8 * quick)
    this.cell.visible = this.shown === 'cell'; this.stage.visible = this.shown === 'person'; const plain = this.shown === 'cell' ? airs.tissue : airs.you; this.air = frame.tall ? { ...plain, from: plain.from + 55 } : plain
    light.uShadow.value.set(0, 1e4, 0, 1); light.uScroll.value = 0
    if (this.shown === 'cell') {
      const { spot } = this.cargo, v = new T.Vector3()
      this.riders.forEach((r, i) => { const line = this.tracks[r.line], long = line[0].distanceTo(line[line.length - 1]) * 1.12; r.at += dt * r.pace / long; if (r.at > 1 || r.at < 0) { r.at = r.at > 1 ? 0 : 1; r.line = (r.line * 7 + i) % this.tracks.length } const f = clamp(r.at, 0, 0.9999) * (line.length - 1), k = Math.floor(f); v.copy(line[k]).lerp(line[k + 1], f - k).add(r.off); spot.setXYZW(i, v.x, v.y, v.z, i % 500) }); spot.needsUpdate = true; return
    }
    const you = live.far === 'you', gap = frame.tall ? 11.5 : 14.5; this.turned = mix(this.turned, frame.tall ? (you ? 0.5 : 0.95) : you ? 0.72 : 1.05, live.still ? 1 : 1 - Math.exp(-dt * 2.4)); this.person.rotation.y = this.twin.rotation.y = this.turned; this.person.position.x = -gap; this.twin.position.x = gap; this.twin.visible = you || this.poured > 0.002
    const hour = live.hour < 0 ? now() : live.hour, target = you ? hour / 24 : 0, old = this.poured; this.poured = live.still ? target : mix(old, target, 1 - Math.exp(-dt * (you ? 1.5 : 5))); if (Math.abs(target - this.poured) < 4e-4) this.poured = target
    this.level.value = this.poured >= 1 ? 99 : this.heights[Math.floor(this.poured * this.heights.length)] ?? 0; this.grain.uFill.value = this.poured; this.grain.uPour.value = mix(this.grain.uPour.value, clamp(Math.abs(this.poured - old) / Math.max(dt, 1e-3) * 0.5, 0, 0.09), 1 - Math.exp(-dt * 8)); if (this.poured === target && this.grain.uPour.value < 2e-3) this.grain.uPour.value = 0
    const { spot } = this.runners, n = spot.count, line = this.nerve, v = new T.Vector3(); this.runner.visible = true
    for (let i = 0; i < n; i++) { const back = i % 4 === 3, t = ((i / n + time * 0.035 * (back ? -0.8 : 1)) % 1 + 1) % 1, f = t * (line.length - 1.001), k = Math.floor(f); v.copy(line[k]).lerp(line[k + 1], f - k); spot.setXYZW(i, v.x, v.y, v.z, (you ? 0.15 : 0.17) * Math.min(1, t * 14, (1 - t) * 14)) } spot.needsUpdate = true
  }
  dispose() { this.gone = true; for (const b of this.bin) b.dispose() }
}
/** Hours since midnight on this device's clock. */
export function now() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 }
