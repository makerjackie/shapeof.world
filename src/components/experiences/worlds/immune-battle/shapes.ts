/**
 * Down among the molecules, where fitting is everything. Two pictures: a whole
 * influenza virus being covered by antibodies, and the receptor of a T cell
 * feeling a piece of the virus that another cell holds out. Lengths are
 * nanometres; the proteins are measured (see SOURCE.md).
 */
import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Quaternion, Sphere, SphereGeometry, Vector3, type PerspectiveCamera } from 'three'
import { surface, type Light } from './light'
import { clamp, cloud, ease, mix, seeded, smooth } from './math'
import { ball, spread } from './mesh'
import { createCopies, grow, loadMolecules, type Part } from './molecules'
import type { Place, Size } from './places'
import type { Shot } from './rig'

export type ShapeView = 'virus' | 'receptor'
export const receptors = ['tax', 'eso', 'cmv', 'flu'] as const
export type Receptor = typeof receptors[number]
export type ShapeReport = { view: ShapeView; ready: boolean; /** Antibodies that have taken hold, and how much of the coat that is. */ bound: number; released: boolean; receptor: Receptor; /** 0 while the two feel each other, 1 once they hold. */ fit: number }

/** A round flu virus is about 120 nanometres wide with its spikes (Harris et al. 2006); the spikes stand about 10 apart. */
export const virus = { skin: 47, spikes: 300, others: 40 }
const Y = new Vector3(0, 1, 0)

export function createShapes(light: Light, detail: number) {
  const group = new Group(), whole = new Group(), close = new Group(), body = new Group(), random = seeded(71)
  group.add(whole, close); whole.add(body)
  const state = { view: 'virus' as ShapeView, ready: false, gone: false, seconds: 0, released: false, since: 0, bound: 0, receptor: 'tax' as Receptor, tried: 0, height: 74, sink: 0, fit: 0, swap: 1 }
  const trash: { dispose(): void }[] = [], rough = detail < 1

  // The skin of the virus, and the surface of a cell of the airways beneath it.
  const shell = new SphereGeometry(virus.skin, rough ? 64 : 110, rough ? 44 : 80), coat = surface(light, {
    vertexShader: 'varying vec3 vNormal, vView, vOwn; void main() { vec4 seen = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = -seen.xyz; vOwn = position; gl_Position = projectionMatrix * seen; }',
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; void main() { vec3 n = normalize(vNormal), v = normalize(vView), b = bumps(vOwn * 1.15); n = normalize(n - (b - dot(b, n) * n) * .75); float open = .22 + .3 * cloud(vOwn * 1.15); gl_FragColor = vec4(haze(lit(vec3(.30, .46, .30), n, v, open, .2), length(vView), gl_FragCoord.xy), 1.); }`,
  })
  body.add(new Mesh(shell, coat)); trash.push(shell, coat)
  const hills = (x: number, z: number) => (cloud(x * 0.018 + 4, z * 0.018, 0) - 0.5) * 34 + (cloud(x * 0.05, z * 0.05, 7) - 0.5) * 7 - Math.max(0, Math.hypot(x, z) - 120) ** 2 * 0.0011
  const ground = new PlaneGeometry(900, 620, rough ? 110 : 200, rough ? 80 : 140); ground.rotateX(-Math.PI / 2); ground.translate(0, 0, -120)
  { const at = ground.getAttribute('position'); for (let i = 0; i < at.count; i++) at.setY(i, hills(at.getX(i), at.getZ(i))); ground.computeVertexNormals() }
  const lawn = surface(light, {
    vertexShader: 'varying vec3 vNormal, vView, vOwn; void main() { vec4 seen = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = -seen.xyz; vOwn = position; gl_Position = projectionMatrix * seen; }',
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; void main() { vec3 n = normalize(vNormal), v = normalize(vView), b = bumps(vOwn * .9) * .8 + bumps(vOwn * .22) * .5; n = normalize(n - (b - dot(b, n) * n) * .8); gl_FragColor = vec4(haze(lit(vec3(.80, .50, .46), n, v, .3 + .5 * cloud(vOwn * .9), .3), length(vView), gl_FragCoord.xy), 1.); }`,
  })
  whole.add(new Mesh(ground, lawn)); trash.push(ground, lawn)
  // Sugar chains stand on the cell like grass; the tips are what the spikes hold on to.
  const blade = new BufferGeometry(); { const p: number[] = [], n: number[] = [], up: number[] = [], index: number[] = [], sides = 4, rings = 5; for (let r = 0; r <= rings; r++) for (let s = 0; s < sides; s++) { const a = s / sides * Math.PI * 2, t = r / rings, w = 0.55 * (t > 0.95 ? 1.5 : 1 - t * 0.35); p.push(Math.cos(a) * w, t * 13, Math.sin(a) * w); n.push(Math.cos(a), 0.2, Math.sin(a)); up.push(t); if (r < rings) { const i = r * sides + s, j = r * sides + (s + 1) % sides; index.push(i, i + sides, j, j, i + sides, j + sides) } } blade.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); blade.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); blade.setAttribute('aUp', new BufferAttribute(new Float32Array(up), 1)); blade.setIndex(index) }
  const grass = new InstancedBufferGeometry(); grass.index = blade.index; for (const name of Object.keys(blade.attributes)) grass.setAttribute(name, blade.getAttribute(name))
  { const n = rough ? 1500 : 4200, list = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const x = (random() - 0.5) * 560, z = -300 + random() * 380; list.set([x, hills(x, z) - 0.5, z, random()], i * 4) } grass.setAttribute('iRoot', new InstancedBufferAttribute(list, 4)); grass.instanceCount = n; grass.boundingSphere = new Sphere(new Vector3(), 1e5) }
  const reed = surface(light, {
    side: 2, vertexShader: /* glsl */ `attribute float aUp; attribute vec4 iRoot; varying vec3 vNormal, vView; varying float vUp; void main() { float t = uSeconds * .8 + iRoot.w * 40.; vec3 p = position * (.7 + iRoot.w * .6); p.xz += vec2(sin(t + iRoot.x * .05), cos(t * .8 + iRoot.z * .05)) * aUp * aUp * 4.5 + (vec2(fract(iRoot.w * 13.), fract(iRoot.w * 29.)) - .5) * aUp * 10.; vec4 seen = modelViewMatrix * vec4(iRoot.xyz + p, 1.); vNormal = normalMatrix * normal; vView = -seen.xyz; vUp = aUp; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView; varying float vUp; void main() { gl_FragColor = vec4(haze(lit(mix(vec3(.80, .52, .50), vec3(.98, .86, .74), vUp), normalize(vNormal), normalize(vView), .3 + .7 * vUp, .5), length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const field = new Mesh(grass, reed); field.frustumCulled = false; whole.add(field); trash.push(blade, grass, reed)

  // Where the spikes stand. The second protein sits in a few patches among them, as seen in the microscope.
  const total = virus.spikes + virus.others, seats = spread(total).map(way => ({ way: way.add(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.07)).normalize(), turn: random() * Math.PI * 2, tilt: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.1), other: false }))
  const patches = [new Vector3(0.35, 0.72, 0.6), new Vector3(-0.8, -0.1, 0.59), new Vector3(0.2, -0.6, -0.8), new Vector3(0.75, 0.1, -0.6)].map(v => v.normalize()), near = (way: Vector3) => Math.min(...patches.map(p => p.angleTo(way)))
  for (const seat of [...seats].sort((a, b) => near(a.way) - near(b.way)).slice(0, virus.others)) seat.other = true
  const poses = seats.map(({ way, turn, tilt }) => ({ at: way.clone().multiplyScalar(virus.skin - 0.6), q: new Quaternion().setFromUnitVectors(Y, way.clone().add(tilt).normalize()).multiply(new Quaternion().setFromAxisAngle(Y, turn)) }))
  const spikes = seats.flatMap((seat, i) => seat.other ? [] : [i])

  // Antibodies: each has a spike it is bound for, and a way there.
  const most = rough ? 70 : 130, chosen: number[] = []
  for (const i of [...spikes].sort((a, b) => cloud(a * 7.3, 1, 1) - cloud(b * 7.3, 1, 1))) { if (chosen.length >= most) break; if (chosen.every(j => seats[j]!.way.angleTo(seats[i]!.way) > 0.235)) chosen.push(i) }
  const flights = chosen.map((spike, k) => ({ spike, side: Math.floor(random() * 3), start: 0.3 + 5.5 * (k / most) ** 0.8 + random() * 0.6, from: seats[spike]!.way.clone().multiplyScalar(150 + random() * 130).add(new Vector3((random() - 0.5) * 130, 40 + random() * 90, (random() - 0.5) * 130)), spin: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), speed: 1 + random() }))
  const drifters = Array.from({ length: rough ? 10 : 22 }, () => ({ at: new Vector3((random() - 0.5) * 320, 60 + random() * 150, -150 + random() * 170), spin: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), n: random() * 100 }))

  type Copies = ReturnType<typeof createCopies>
  let models: { spike: Copies; other: Copies; antibody: Copies; stand: Copies; tips: Record<Receptor, Copies>; holder: Copies; piece: Copies; head: Copies; tail: Copies } | null = null
  // The colour of the gold family belongs to the one that fits; the others wear tints of the crowd.
  const tints: Record<Receptor, [string, string]> = { tax: ['#8f86d8', '#a9a0ea'], eso: ['#5aa3b8', '#79bfd0'], cmv: ['#b98ac6', '#cfa4da'], flu: ['#f0a63c', '#ffc765'] }

  loadMolecules().then(async parts => {
    if (state.gone) return
    const get = (...names: string[]) => names.map(name => parts.get(name)!) as Part[], rest = () => new Promise(done => setTimeout(done, 0)), soft = { step: rough ? 0.62 : 0.46, blur: 0.34, level: 0.62 }, sharp = { step: rough ? 0.21 : 0.165, blur: 0.17, level: 1.15 }
    const spike = createCopies(light, grow(get('head', 'stem'), { ...soft, tones: [1, 0], copies: 3 }), total, ['#4f8a4a', '#9bd66a']); await rest()
    const other = createCopies(light, grow(get('na'), { ...soft, tones: [1], copies: 4 }), total, ['#c96f57', '#e58d6c']); await rest()
    const antibody = createCopies(light, grow(get('heavy', 'light', 'heavy2', 'light2'), { ...soft, tones: [0, 1, 0, 1] }), most + 40, ['#9db7e8', '#dfe9ff']); await rest()
    // The part all receptors share, then the four ends that differ.
    const stand = createCopies(light, grow(get('alpha', 'beta', 'alphaRoot', 'betaRoot', 'cd3a', 'cd3b', 'cd3d', 'cd3e', 'cd3f', 'cd3g'), { ...sharp, tones: [1, 1, 1, 1, 0.35, 0.3, 0, 0.12, 0.05, 0.2] }), 12, ['#9a6b45', '#d8a866']); await rest()
    const tips = {} as Record<Receptor, Copies>; for (const name of receptors) { tips[name] = createCopies(light, grow(get(`${name}A`, `${name}B`), { ...sharp, tones: [0, 1] }), 12, tints[name]); await rest() }
    const holder = createCopies(light, grow(get('mhc', 'b2m'), { ...sharp, tones: [1, 0] }), 12, ['#b98a86', '#f0dccb']), piece = createCopies(light, grow(get('piece'), { step: 0.11, blur: 0.14, level: 0.8, tones: [1] }), 12, ['#5fd43f', '#8df05c'], { rough: 0.1 })
    // Two layers of fatty molecules, heads out and tails in.
    const bead = ball(2); bead.scale(0.42, 0.42, 0.42); { const at = bead.getAttribute('position'), n = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) { const l = Math.hypot(at.getX(i), at.getY(i), at.getZ(i)); n.set([at.getX(i) / l, at.getY(i) / l, at.getZ(i) / l], i * 3) } bead.setAttribute('normal', new BufferAttribute(n, 3)); bead.setAttribute('aOpen', new BufferAttribute(new Float32Array(at.count).fill(0.8), 1)); bead.setAttribute('aTone', new BufferAttribute(new Float32Array(at.count).fill(1), 1)) }
    const strand = new BufferGeometry(); { const p: number[] = [], n: number[] = [], index: number[] = []; for (const side of [-1, 1]) { const first = p.length / 3; for (let r = 0; r <= 4; r++) for (let s = 0; s < 4; s++) { const a = s / 4 * Math.PI * 2, t = r / 4; p.push(side * 0.17 + Math.sin(t * 5 + side) * 0.07 + Math.cos(a) * 0.11, -t * 1.55, Math.sin(a) * 0.11 + Math.cos(t * 4) * 0.05); n.push(Math.cos(a), 0, Math.sin(a)); if (r < 4) { const i = first + r * 4 + s, j = first + r * 4 + (s + 1) % 4; index.push(i, j, i + 4, j, j + 4, i + 4) } } } const c = p.length / 3; strand.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); strand.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); strand.setAttribute('aOpen', new BufferAttribute(new Float32Array(c).fill(0.4), 1)); strand.setAttribute('aTone', new BufferAttribute(new Float32Array(c).fill(0), 1)); strand.setIndex(index) }
    const wide = rough ? 44 : 78, deep = rough ? 34 : 44, gap = 0.86, heads = wide * deep * 4
    const head = createCopies(light, bead, heads / 2, ['#d69a62', '#e6b27a']), head2 = createCopies(light, bead.clone(), heads / 2, ['#c9938c', '#eccabb']), tail = createCopies(light, strand, heads, ['#9c6a52', '#c98f66'])
    const flat = new Quaternion(), flip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI), p = new Vector3(), low = (x: number, z: number) => (cloud(x * 0.07, z * 0.07, 2) - 0.5) * 1.8, high = (x: number, z: number) => 19.4 + (cloud(x * 0.07 + 30, z * 0.07, 2) - 0.5) * 1.8
    for (const [face, own] of [[low, 0], [high, 1]] as const) for (let i = 0; i < wide; i++) for (let k = 0; k < deep; k++) {
      const x = (i - wide / 2 + (k % 2) * 0.5) * gap + (random() - 0.5) * 0.25, z = 9 - k * gap * 0.87 + (random() - 0.5) * 0.25
      if (own === 0 && Math.hypot(x, z) < 1.9) continue
      for (const side of [1, -1]) { p.set(x, face(x, z) + side * 1.95 + (random() - 0.5) * 0.2, z); (own ? head2 : head).add(p, flat); p.y -= side * 0.25; tail.add(p, side > 0 ? flat : flip, 1) }
    }
    head.done(); head2.done(); tail.done()
    if (state.gone) return
    body.add(spike.mesh, other.mesh); whole.add(antibody.mesh); close.add(stand.mesh, holder.mesh, piece.mesh, head.mesh, head2.mesh, tail.mesh, ...receptors.map(name => tips[name].mesh))
    models = { spike, other, antibody, stand, tips, holder, piece, head, tail }; trash.push(spike, other, antibody, stand, holder, piece, head, head2, tail, ...Object.values(tips)); state.ready = true
  }).catch(error => console.error(error))

  // The crowd behind the pair in front: receptors that wait, and holders with other pieces.
  const others = Array.from({ length: 7 }, (_, i) => ({ at: new Vector3([-15, 13, -24, 22, -6, 6, 30][i]! + (random() - 0.5) * 3, 0, [-9, -11, -17, -19, -24, -22, -25][i]!), turn: random() * 6.28, kind: receptors[Math.floor(random() * 3)]! }))
  const held = Array.from({ length: 6 }, (_, i) => ({ at: new Vector3([-9, 19, -28, 9, -18, 28][i]!, 1.4 + random() * 1.6, [-13, -9, -12, -17, -23, -22][i]!), turn: random() * 6.28 }))
  const q = new Quaternion(), r = new Quaternion(), at = new Vector3(), way = new Vector3(), eye = new Vector3()

  function drawVirus(camera: PerspectiveCamera) {
    if (!models) return
    const { spike, other, antibody } = models
    body.position.set(0, state.height, 0); body.quaternion.setFromAxisAngle(way.set(0.25, 1, 0.12).normalize(), state.seconds * 0.05).multiply(q.setFromAxisAngle(way.set(1, 0, 0), Math.sin(state.seconds * 0.23) * 0.12)); body.updateMatrixWorld()
    eye.copy(camera.position); body.worldToLocal(eye); spike.clear(); other.clear()
    poses.forEach(({ at: root, q: stand }, i) => {
      const { way: up } = seats[i]!; if (up.x * (eye.x - root.x) + up.y * (eye.y - root.y) + up.z * (eye.z - root.z) < -34) return
      r.copy(stand).multiply(q.setFromAxisAngle(way.set(Math.sin(i), 0, Math.cos(i)), Math.sin(state.seconds * 1.3 + i * 2.1) * 0.05)); (seats[i]!.other ? other : spike).add(root, r)
    })
    spike.done(); other.done(); antibody.clear()
    let took = 0
    for (const { spike: which, side, start, from, spin, speed } of flights) {
      const t = state.released ? clamp((state.since - start) / 2.6) : 0, e = ease(t), pose = poses[which]!
      if (t >= 1) took++
      const target = at.copy(pose.at).applyQuaternion(body.quaternion).add(body.position), k = r.copy(body.quaternion).multiply(pose.q).multiply(q.setFromAxisAngle(Y, side * Math.PI * 2 / 3))
      if (t < 1) { const n = state.seconds * 0.25 * speed; way.copy(from).add(body.position); way.x += Math.sin(n + which) * 14; way.y += Math.sin(n * 0.8 + which * 2) * 12; way.z += Math.cos(n * 0.9 + which) * 14; target.lerpVectors(way, at, e); k.slerp(q.setFromAxisAngle(spin, state.seconds * 0.5 * speed + which), 1 - smooth(0.35, 1, t)) }
      if (state.released) antibody.add(target, k, 1, t >= 1 ? 0.35 * Math.exp(-(state.since - start - 2.6) * 1.1) : 0)
    }
    for (const { at: home, spin, n } of drifters) if (state.released) { const t = state.seconds * 0.3 + n; at.set(home.x + Math.sin(t) * 16, home.y + Math.sin(t * 0.7) * 13, home.z + Math.cos(t * 0.8) * 16); if (at.distanceTo(body.position) > 92) antibody.add(at, q.setFromAxisAngle(spin, t * 1.4)) }
    antibody.done(); state.bound = took
  }

  function drawReceptor(delta: number) {
    if (!models) return
    const { stand, tips, holder, piece } = models, fits = state.receptor === 'flu', t = state.tried
    state.swap = Math.min(1, state.swap + delta * 2.6)
    // It leans in, feels, and either holds or lets go again.
    const lean = fits ? 1 - ease(clamp((t - 0.5) / 1.5)) : 0.42 + 0.58 * (0.5 + 0.5 * Math.cos(clamp((t - 0.5) / 1.3, 0, 100) * Math.PI)), gap = lean * (fits ? 3 : 2.4) + (fits ? 0 : 0.55)
    state.fit = fits ? smooth(1.7, 2.3, t) : 0
    const sway = (1 - state.fit) * 0.06, flash = fits ? Math.exp(-Math.max(0, t - 2) * 0.9) * smooth(1.8, 2.05, t) * 1.6 + state.fit * 0.18 : 0
    stand.clear(); holder.clear(); piece.clear(); for (const name of receptors) tips[name].clear()
    const pose = (into: ReturnType<typeof createCopies>, size = 1, shine = 0) => into.add(at, q, size, shine)
    at.set(0, 0, 0); q.setFromAxisAngle(way.set(0.3, 0, 1).normalize(), Math.sin(state.seconds * 0.7) * sway * 0.6); pose(stand, 1, flash * 0.25); pose(tips[state.receptor], mix(0.72, 1, ease(state.swap)), flash)
    at.set(Math.sin(state.seconds * 0.6) * sway * 8, gap, Math.cos(state.seconds * 0.5) * sway * 5); q.setFromAxisAngle(way.set(0.2, 0.3, 1).normalize(), Math.sin(state.seconds * 0.55 + 1) * sway); pose(holder, 1, flash * 0.15); pose(piece, 1, 0.45 + flash)
    for (const { at: home, turn, kind } of others) { at.copy(home); q.setFromAxisAngle(way.set(Math.sin(state.seconds * 0.4 + turn) * 0.06, 1, Math.cos(state.seconds * 0.5 + turn) * 0.06).normalize(), turn); pose(stand); pose(tips[kind]) }
    for (const { at: home, turn } of held) { at.copy(home); at.y += Math.sin(state.seconds * 0.5 + turn) * 0.4; q.setFromAxisAngle(Y, turn); pose(holder); pose(piece, 1, 0.3) }
    for (const list of [stand, holder, piece, ...receptors.map(name => tips[name])]) list.done()
  }

  return {
    group, state,
    read: (): ShapeReport => ({ view: state.view, ready: state.ready, bound: state.bound, released: state.released, receptor: state.receptor, fit: state.fit }),
    show(view: ShapeView) { state.view = view },
    release() { state.released = true; state.since = 0 },
    again() { state.released = false; state.since = 0; state.bound = 0 },
    /** Tries another receptor. */
    pick(receptor: Receptor) { if (receptor === state.receptor) return; state.receptor = receptor; state.tried = 0; state.swap = 0; state.fit = 0 },
    tint(light: Light) { light.uNear.value.set('#c86a7c'); light.uMiddle.value.set('#5a2450'); light.uFar.value.set('#10081a'); light.uShade.value.set('#4c3c5e'); light.uRim.value.set('#ffb0a0'); light.uLampColor.value.set('#fff3e6'); light.uGlow.value.set(0.6, 0.5, 0.66) },
    shot({ upright, low }: Size): Shot {
      if (state.view === 'virus') return { at: at.set(0, 66 + state.sink, 0), distance: upright ? 520 : low ? 290 : 262, yaw: 0.2 + Math.sin(state.seconds * 0.06) * 0.12, pitch: 0.12, x: upright ? 0.5 : 0.61, y: upright ? 0.6 : 0.5, open: 0.012, focus: (upright ? 520 : low ? 290 : 262) - 46, turn: [9, 0.2, 0.9] }
      return { at: at.set(0, 9.4, 0), distance: upright ? 62 : 41, yaw: Math.sin(state.seconds * 0.09) * 0.16 + 0.1, pitch: 0.03, x: upright ? 0.5 : 0.6, y: upright ? 0.63 : 0.5, open: 0.02, turn: [0.8, 0.12, 0.12] }
    },
    update(delta: number, camera: PerspectiveCamera) {
      state.seconds += delta; whole.visible = state.view === 'virus'; close.visible = state.view === 'receptor'
      if (state.released) state.since += delta
      if (state.ready) state.tried += delta
      // Bare, it settles onto the cell; coated, the antibodies keep it off.
      const cover = clamp(state.bound / (rough ? 22 : 34)), want = mix(68, 98, cover) + Math.sin(state.seconds * 0.7) * mix(1.2, 5, cover)
      state.height = mix(state.height, want, 1 - Math.exp(-delta * 0.9)); state.sink = mix(state.sink, (state.height - 68) * 0.5, 1 - Math.exp(-delta))
      if (whole.visible) drawVirus(camera); else drawReceptor(delta)
    },
    dispose() { state.gone = true; for (const thing of trash) thing.dispose() },
  } satisfies Place & Record<string, unknown>
}
export type Shapes = ReturnType<typeof createShapes>
