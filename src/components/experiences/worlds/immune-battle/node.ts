/**
 * Inside a lymph node. Thousands of T cells wander along a net of fibres; a
 * dendritic cell feels them one by one with its arms. Speeds are measured, the
 * crowd is a small cut-out that repeats as the scout moves on.
 */
import { BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { createScout } from './dendritic'
import { surface, type Light } from './light'
import { createClone, drawn, rest } from './clone'
import { army, divisions, growth, hoursPerDivision, population, type Run } from './course'
import { clamp, cloud, mix, seeded, smooth } from './math'
import type { Size } from './places'
import type { Shot } from './rig'
import { createFlock, lymphocyte, width } from './tcell'

/** Half of the space that is kept filled around the scout. */
const room = new Vector3(84, 58, 74)
const X = new Vector3(1, 0, 0)

/** The net of fibres repeats, so that it never runs out. It thins away in front of whoever is looked at. */
const tile = { x: 170, y: 130 }
function net(light: Light) {
  const random = seeded(3), points: number[] = [], normals: number[] = [], thickness: number[] = [], index: number[] = [], sides = 6, steps = 16
  const strand = (a: Vector3, b: Vector3, wide: number) => {
    const axis = b.clone().sub(a), long = axis.length(); axis.normalize()
    const u = new Vector3(-axis.y, axis.x, 0.01).normalize(), v = axis.clone().cross(u), first = points.length / 3, sag = (random() - 0.5) * long * 0.22, swing = (random() - 0.5) * long * 0.22
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, arch = Math.sin(t * Math.PI), centre = a.clone().lerp(b, t).addScaledVector(u, sag * arch).addScaledVector(v, swing * arch), thick = wide * (0.7 + 1.1 * (2 * t - 1) ** 4 + 0.5 * cloud(t * 9 + a.x, a.y, 0))
      for (let s = 0; s < sides; s++) { const turn = s / sides * Math.PI * 2, out = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn)); points.push(centre.x, centre.y, centre.z); normals.push(out.x, out.y, out.z); thickness.push(thick)
        if (i < steps) { const p = first + i * sides + s, q = first + i * sides + (s + 1) % sides; index.push(p, q, p + sides, q, q + sides, p + sides) } }
    }
  }
  const knots = Array.from({ length: 22 }, () => new Vector3((random() - 0.5) * tile.x, (random() - 0.5) * tile.y, -70 + random() * 52)), all = knots.flatMap((k, i) => [-1, 0, 1].flatMap(x => [-1, 0, 1].map(y => ({ i, k: k.clone().add(new Vector3(x * tile.x, y * tile.y, 0)), home: !x && !y }))))
  knots.forEach((a, i) => { for (const b of all.map(({ i: j, k, home }) => ({ j, k, home, d: k.distanceTo(a) })).filter(({ j, d, home }) => (j > i || (j === i && !home)) && d < 58 && d > 1).sort((p, q) => p.d - q.d).slice(0, 3)) strand(a, b.k, 0.7 + random() * 0.6) })
  const made = new InstancedBufferGeometry(); made.setAttribute('position', new BufferAttribute(new Float32Array(points), 3)); made.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3)); made.setAttribute('aThick', new BufferAttribute(new Float32Array(thickness), 1)); made.setIndex(index)
  const tiles: number[] = []; for (const y of [0, -1, 1]) for (const x of [0, -1, 1, -2, 2]) tiles.push(x * tile.x, y * tile.y); made.setAttribute('iTile', new InstancedBufferAttribute(new Float32Array(tiles), 2)); made.instanceCount = tiles.length / 2
  const behind = { value: 90 }, coat = surface(light, {
    uniforms: { uBehind: behind },
    vertexShader: /* glsl */ `attribute float aThick; attribute vec2 iTile; uniform float uBehind; varying vec3 vNormal, vView, vOwn;
      void main() { vec3 centre = position + vec3(iTile, 0.); float deep = -(modelViewMatrix * vec4(centre, 1.)).z; vec4 seen = modelViewMatrix * vec4(centre + normal * aThick * smoothstep(uBehind + 8., uBehind + 34., deep), 1.);
        vNormal = normalMatrix * normal; vView = -seen.xyz; vOwn = position + normal * aThick; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; void main() { vec3 n = normalize(vNormal), v = normalize(vView), b = bumps(vOwn * 1.1); n = normalize(n - (b - dot(b, n) * n) * .5); gl_FragColor = vec4(haze(lit(vec3(.78, .50, .46), n, v, .75, .6), length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const mesh = new Mesh(made, coat); mesh.frustumCulled = false
  return { mesh, behind, dispose() { made.dispose(); coat.dispose() } }
}

export type Phase = 'look' | 'search' | 'found' | 'divide'
export type NodeReport = { phase: Phase; touched: number; day: number; run: Run; /** How many descendants there are. */ army: number; /** True when they have stopped dividing. */ end: boolean }
type Limb = { target: number; clock: number; rest: number }
/** How long one touch lasts on screen. In life it is about three minutes (Miller et al. 2004). */
const touch = { meet: 0.42, part: 1.05 }

export function createNode(light: Light, detail: number) {
  const group = new Group(), count = Math.round(3400 * (detail < 1 ? 0.5 : 1)), flock = createFlock(light, detail, count + 4200), scout = createScout(light, detail), fibres = net(light), clone = createClone()
  group.add(flock.group, scout.group, fibres.mesh)
  let random = seeded(101)
  const cells = new Float32Array((count + 2 ** drawn) * width), family = cells.subarray(count * width), way = new Float32Array(count * 3), pace = new Float32Array(count), held = new Float32Array(count), full = new Float32Array(count)
  const turn = new Quaternion(), dir = new Vector3(), at = new Vector3(), tip = new Vector3(), second = new Vector3(), away = new Quaternion()
  /** Of those that remember, enough to see some wherever one looks. */
  const memory = 0.05
  const state = { phase: 'look' as Phase, run: 'first' as Run, touched: 0, needed: 60, place: new Vector3(), speed: new Vector3(), aim: null as Vector3 | null, golden: -1, home: new Vector3(), since: 0, seconds: 0, day: growth.wakes, playing: true, slow: 1 }
  const limbs: Limb[] = scout.tips.map(() => ({ target: -1, clock: 0, rest: random() * 1.2 }))

  const put = (i: number, fresh = false) => {
    const o = i * width
    dir.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize(); way.set([dir.x, dir.y, dir.z], i * 3); pace[i] = 0.55 + random() * 0.9; held[i] = 0; full[i] = 0.93 + random() * 0.16; turn.setFromUnitVectors(X, dir)
    cells.set([fresh ? 0.02 : full[i]!, turn.x, turn.y, turn.z, turn.w, 0.6, 0, 0, random(), random(), 0, state.run === 'second' && random() < memory ? 0.8 : 0, 0.5], o + 3)
    if (!fresh) cells.set([(random() * 2 - 1) * room.x + state.place.x, (random() * 2 - 1) * room.y + state.place.y, (random() * 2 - 1) * room.z + state.place.z], o)
  }
  /** Where the one stands in the first picture: beside the words, whatever the shape of the screen. */
  const corner: [number, number, number] = [-17, 17.5, -13]; let begun = false
  const begin = (run: Run, phase: Phase) => {
    begun = true
    random = seeded(run === 'first' ? 101 : 202); Object.assign(state, { run, phase, touched: 0, needed: run === 'first' ? 100 : 1, golden: -1, since: 0, day: growth.wakes, playing: true, aim: null, slow: 1 }); state.speed.set(0, 0, 0)
    for (let i = 0; i < count; i++) put(i)
    for (const limb of limbs) { limb.target = -1; limb.rest = random() * 0.8 }
    // The first picture already shows the one, just out of reach.
    if (phase === 'look') { state.golden = 0; state.home.set(...corner).add(state.place); cells.set([state.home.x, state.home.y, state.home.z, 1.02], 0); cells[14] = 1; cells[15] = 1.2 }
    // Everyone finds a place before the picture opens.
    const eye = state.place.clone().add(new Vector3(phase === 'look' ? -14 : 0, 6, phase === 'look' ? 88 : 104)); for (let i = 0; i < 24; i++) crowd(0.05, eye)
  }
  const size = 8.4, buckets = new Map<number, number[]>(), key = (x: number, y: number, z: number) => (x + 512) + (y + 512) * 1024 + (z + 512) * 1048576
  function crowd(delta: number, eye: Vector3) {
    buckets.clear()
    for (let i = 0; i < count; i++) {
      const o = i * width, k = key(Math.floor(cells[o]! / size), Math.floor(cells[o + 1]! / size), Math.floor(cells[o + 2]! / size)), list = buckets.get(k)
      if (list) list.push(i); else buckets.set(k, [i])
    }
    const { place, phase, golden } = state, speed = 4.6, middle = phase === 'divide' || phase === 'found' ? state.home : place, sight = tip.subVectors(middle, eye), far = sight.length(); sight.normalize(); const far2 = phase === 'look' ? second.subVectors(state.home, eye).length() : 0; second.normalize()
    // Room around whoever is in the middle of the picture.
    const clear = phase === 'divide' ? spreadOf() + 9 : 10.5, open = phase === 'divide' ? clear : 19
    for (let i = 0; i < count; i++) {
      const o = i * width, w = i * 3; let x = cells[o]!, y = cells[o + 1]!, z = cells[o + 2]!, px = 0, py = 0, pz = 0
      const r = lymphocyte.radius * cells[o + 3]!, cx = Math.floor(x / size), cy = Math.floor(y / size), cz = Math.floor(z / size)
      if (i === golden) { held[i] = 1; continue }
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const list = buckets.get(key(cx + a, cy + b, cz + c)); if (!list) continue
        for (const j of list) { if (j === i) continue; const q = j * width, dx = x - cells[q]!, dy = y - cells[q + 1]!, dz = z - cells[q + 2]!, d2 = dx * dx + dy * dy + dz * dz, apart = r + lymphocyte.radius * cells[q + 3]! + 0.35
          if (d2 < apart * apart && d2 > 1e-4) { const d = Math.sqrt(d2), push = (apart - d) / d * 0.5; px += dx * push; py += dy * push; pz += dz * push } }
      }
      // Nobody walks through the scout, and nobody blocks the view of it.
      for (const [c, keep] of [[place, 10.5], [phase === 'look' ? state.home : middle, phase === 'look' ? 7.6 : clear]] as const) { if (c === place && phase === 'divide') continue; const dx = x - c.x, dy = y - c.y, dz = z - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < keep) { const push = Math.min(4, keep - d) / Math.max(d, 0.1); px += dx * push; py += dy * push; pz += dz * push } }
      for (let s = 0; s < 2; s++) {
        const line = s ? second : sight, long = s ? far2 : far; if (s && !long) break
        const ex = x - eye.x, ey = y - eye.y, ez = z - eye.z, deep = ex * line.x + ey * line.y + ez * line.z; if (deep < 0 || deep > long) continue
        const lx = ex - line.x * deep, ly = ey - line.y * deep, lz = ez - line.z * deep, off = Math.sqrt(lx * lx + ly * ly + lz * lz), gap = s ? 9 : mix(12, open, deep / long); if (off < gap) { const push = Math.min(5, gap - off) / Math.max(off, 0.1) * (off < gap - 4 ? 0.8 : 0.35); px += lx * push; py += ly * push; pz += lz * push }
      }
      // A cell right in front of the lens would hide everything.
      { const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), keep = Math.min(38, far * 0.42); if (d < keep) { const push = Math.min(6, keep - d) / Math.max(d, 0.1) * 0.4; px += dx * push; py += dy * push; pz += dz * push } }
      const hold = held[i]! > 0 ? 0 : 1; if (held[i]! > 0) held[i]! -= delta
      // A crawl that keeps its way for a while and then turns.
      const s = state.seconds * 0.12 + i * 1.37, wx = way[w]! + (cloud(s, i, 1) - 0.5) * 0.09, wy = way[w + 1]! + (cloud(s, i, 5) - 0.5) * 0.09, wz = way[w + 2]! + (cloud(s, i, 9) - 0.5) * 0.09, l = 1 / Math.sqrt(wx * wx + wy * wy + wz * wz)
      way[w] = wx * l; way[w + 1] = wy * l; way[w + 2] = wz * l
      const soft = 1 - Math.exp(-delta * 9), v = speed * pace[i]! * hold * delta
      x += way[w]! * v + px * soft; y += way[w + 1]! * v + py * soft; z += way[w + 2]! * v + pz * soft
      let round = false
      if (x - place.x > room.x) { x -= room.x * 2; round = true } else if (x - place.x < -room.x) { x += room.x * 2; round = true }
      if (y - place.y > room.y) { y -= room.y * 2; round = true } else if (y - place.y < -room.y) { y += room.y * 2; round = true }
      if (z - place.z > room.z) { z -= room.z * 2; round = true } else if (z - place.z < -room.z) { z += room.z * 2; round = true }
      cells[o] = x; cells[o + 1] = y; cells[o + 2] = z
      if (round) { put(i, true); continue }
      // They come and go at the edges of the space without a jump.
      const rim = Math.min(room.x - Math.abs(x - place.x), room.y - Math.abs(y - place.y), room.z - Math.abs(z - place.z)); cells[o + 3] = mix(cells[o + 3]!, full[i]! * clamp(rim / 7, 0.02, 1), 1 - Math.exp(-delta * 4))
      turn.setFromUnitVectors(X, dir.set(way[w]!, way[w + 1]!, way[w + 2]!))
      const e = 1 - Math.exp(-delta * 2.2), sign = turn.x * cells[o + 4]! + turn.y * cells[o + 5]! + turn.z * cells[o + 6]! + turn.w * cells[o + 7]! < 0 ? -1 : 1
      const a = mix(cells[o + 4]!, turn.x * sign, e), b = mix(cells[o + 5]!, turn.y * sign, e), c = mix(cells[o + 6]!, turn.z * sign, e), d = mix(cells[o + 7]!, turn.w * sign, e), q = 1 / Math.sqrt(a * a + b * b + c * c + d * d)
      cells[o + 4] = a * q; cells[o + 5] = b * q; cells[o + 6] = c * q; cells[o + 7] = d * q
      cells[o + 8] = mix(cells[o + 8]!, hold * clamp(pace[i]! * 0.8), 1 - Math.exp(-delta * 2.5))
      if (cells[o + 13]! > 0 && cells[o + 13]! < 1) cells[o + 13] = Math.min(1, cells[o + 13]! + delta * 1.6)
    }
  }

  /** Arms look for someone new, touch, wait a moment and let go. */
  function feel(delta: number) {
    const searching = state.phase === 'search' || state.phase === 'look'
    limbs.forEach((limb, a) => {
      const reach = scout.reach[a]!, home = tip.copy(scout.tips[a]!).applyQuaternion(scout.group.quaternion).add(scout.group.position)
      limb.clock += delta
      if (limb.target < 0) {
        reach.multiplyScalar(Math.exp(-delta * 3)); limb.rest -= delta
        if (limb.rest > 0 || !searching) return
        let best = 8.5, who = -1
        for (let i = 0; i < count; i++) { const o = i * width; if (cells[o + 13]! > 0 || held[i]! > 0) continue; const known = state.run === 'second' && state.phase === 'search' && cells[o + 14]! > 0; if (state.run === 'first' && cells[o + 14]! > 0) continue
          const d = Math.hypot(cells[o]! - home.x, cells[o + 1]! - home.y, cells[o + 2]! - home.z) - lymphocyte.radius - (known ? 5 : 0); if (d < best) { best = d; who = i } }
        if (who < 0) { limb.rest = 0.15; return }
        limb.target = who; limb.clock = 0; held[who] = 1.3
        return
      }
      const o = limb.target * width, gold = limb.target === state.golden; at.set(cells[o]!, cells[o + 1]!, cells[o + 2]!)
      const back = at.sub(home), long = back.length(); back.multiplyScalar(Math.max(0, long - lymphocyte.radius * cells[o + 3]! * 0.94) / Math.max(long, 0.01)).applyQuaternion(away.copy(scout.group.quaternion).invert())
      if (!gold && (back.length() > 13 || !searching)) { limb.target = -1; limb.rest = 0.15; return }
      reach.lerp(back, 1 - Math.exp(-delta * 8))
      if (gold) return
      if (limb.clock > touch.meet && cells[o + 13] === 0) {
        const fits = state.phase === 'search' && (state.run === 'second' ? cells[o + 14]! > 0 : state.touched >= state.needed)
        if (state.phase === 'search') state.touched++
        if (fits) { state.golden = limb.target; state.phase = 'found'; state.since = 0; state.aim = null; state.home.set(cells[o]!, cells[o + 1]!, cells[o + 2]!); return }
        cells[o + 13] = 0.001
      }
      if (limb.clock > touch.part) { limb.target = -1; limb.rest = 0.1 + random() * 0.5 }
    })
  }

  /** The second time they start from many. */
  const shownDivisions = () => state.run === 'first' ? divisions(state.day) : Math.max(0, Math.log2(army(state.day, 'second')) - 8.7)
  const blast = lymphocyte.radius * 1.24
  const spreadOf = () => clone.reach(Math.min(drawn + rest, shownDivisions())) * blast
  /** The day the growing stops. */
  const last = () => state.run === 'first' ? growth.wakes + growth.takes : 3.5
  let used = 0
  const facing = new Vector3(); let shell = 0
  const hidden = (x: number, y: number, z: number) => x * facing.x + y * facing.y + z * facing.z < -0.12 * shell || x * x + y * y + z * z < Math.max(0, shell - 6.5) ** 2
  function multiply(eye: Vector3) {
    facing.subVectors(eye, state.home).normalize(); shell = spreadOf() / blast
    const x = Math.min(drawn + rest, shownDivisions()), n0 = count * width; used = 0
    // They pour out of the node towards the end; the ball they form keeps turning slowly.
    clone.each(x, (index, px, py, pz, s, ways, q, apart, side) => {
      const o = n0 + used * width; used++
      dir.set(ways[q]!, ways[q + 1]!, ways[q + 2]!); turn.setFromUnitVectors(X, dir)
      // Deep inside the ball, and behind it, nobody can be seen.
      if (x > 9 && hidden(px, py, pz)) { used--; return }
      const n = index * 0.618 % 1, drift = 0.35 * Math.min(1, x / 6)
      cells[o] = state.home.x + (px + Math.sin(state.seconds * 0.5 + n * 40) * drift) * blast; cells[o + 1] = state.home.y + (py + Math.sin(state.seconds * 0.43 + n * 90) * drift) * blast; cells[o + 2] = state.home.z + (pz + Math.sin(state.seconds * 0.47 + n * 70) * drift) * blast
      cells[o + 3] = 1.24 * s; cells[o + 4] = turn.x; cells[o + 5] = turn.y; cells[o + 6] = turn.z; cells[o + 7] = turn.w
      cells[o + 8] = 0; cells[o + 9] = apart; cells[o + 10] = side; cells[o + 11] = n; cells[o + 12] = n; cells[o + 13] = 0; cells[o + 14] = 1; cells[o + 15] = mix(1, 0.35, smooth(2, 9, x))
    })
  }

  return {
    group, state, flock, scout, begin,
    /** From the first picture into the crowd, without a break. */
    search() { if (state.phase !== 'look') return begin(state.run, 'search'); state.phase = 'search'; state.golden = -1; state.since = 0; state.touched = 0; held[0] = 0 },
    tint(light: Light) { light.uNear.value.set('#ff8a5c'); light.uMiddle.value.set('#8e2638'); light.uFar.value.set('#1a0714'); light.uShade.value.set('#54364f'); light.uRim.value.set('#ff9a78'); light.uLampColor.value.set('#fff0e0'); light.uGlow.value.set(0.6, 0.55, 0.62) },
    read: (): NodeReport => ({ phase: state.phase, touched: state.touched, day: state.day, run: state.run, army: state.run === 'first' ? population(state.day) : army(state.day, state.run), end: state.phase === 'divide' && state.day >= last() - 1e-6 }),
    shot({ upright, low }: Size): Shot {
      if (!begun) { if (upright) corner.splice(0, 2, 10, 21); else if (low) corner.splice(0, 2, -19, 10); begin('first', 'look') }
      const { phase } = state, t = state.seconds
      if (phase === 'look') return { at: state.place, distance: upright ? 128 : 88, yaw: Math.sin(t * 0.05) * 0.22, pitch: 0.06, x: upright ? 0.5 : 0.65, y: upright ? 0.6 : 0.5, open: 0.015 }
      if (phase === 'search') return { at: state.place, distance: upright ? 150 : low ? 118 : 104, yaw: 0, pitch: 0.05, x: 0.5, y: upright ? 0.55 : 0.52, open: 0.009, pace: 1.7 }
      if (phase === 'found') return { at: state.home, distance: upright ? 58 : 40, yaw: 0.25, pitch: 0.1, x: upright ? 0.5 : 0.6, y: upright ? 0.58 : 0.5, open: 0.028, pace: 1.5 }
      // At first the family is small in a wide crowd; at the end it is all there is to see.
      const reach = spreadOf(), distance = Math.max(upright ? 62 : 44, reach * (upright ? mix(6, 2.1, smooth(14, 60, reach)) : mix(4.3, 1.9, smooth(14, 60, reach)))), full = smooth(40, 64, reach)
      return { at: state.home, distance, yaw: 0.25 + state.since * 0.05, pitch: 0.12, x: upright ? 0.5 : mix(0.6, 0.52, full), y: upright ? 0.56 : 0.5, open: 0.014, focus: Math.max(distance - reach * 0.85, 30) }
    },
    divide() { if (state.phase !== 'found') return; state.phase = 'divide'; state.since = 0; state.day = state.run === 'first' ? growth.wakes : 1; state.playing = true },
    update(raw: number, camera: PerspectiveCamera) {
      if (!clone.ready() && state.phase !== 'look') clone.more()
      state.since += raw
      // Time holds its breath when the one that fits is met.
      state.slow = state.phase === 'found' ? mix(0.18, 0.6, smooth(1.5, 4, state.since)) : 1
      const delta = raw * state.slow; state.seconds += delta
      if (state.aim && state.phase === 'search') { dir.subVectors(state.aim, state.place); const want = Math.min(30, Math.max(0, dir.length() - 3) * 1.5); dir.normalize().multiplyScalar(want); state.speed.lerp(dir, 1 - Math.exp(-delta * 3)) } else state.speed.multiplyScalar(Math.exp(-delta * 2.4))
      state.place.addScaledVector(state.speed, delta)
      if (state.phase === 'divide') {
        const end = last()
        if (state.playing) state.day = Math.min(end, state.day + raw * (state.run === 'first' ? (0.5 + 0.05 * divisions(state.day)) * hoursPerDivision / 24 : 0.42))
        while (!clone.ready() && clone.more());
      }
      // Once the crowd of descendants grows, the scout is left behind.
      const leave = state.phase === 'divide' ? spreadOf() : 0
      scout.group.position.copy(state.place); if (leave) { dir.subVectors(state.place, state.home); const gap = dir.length(); scout.group.position.copy(state.home).addScaledVector(dir.divideScalar(Math.max(gap, 0.1)), Math.max(gap, leave + 16)) }
      scout.group.visible = leave < 60
      scout.group.quaternion.setFromAxisAngle(dir.set(0.15, 1, 0).normalize(), 0.35 + Math.sin(state.seconds * 0.11) * 0.25)
      // At the end the descendants fill the whole picture, and nobody behind them needs to be moved or drawn.
      const alone = state.phase === 'divide' && leave > 60
      feel(delta); if (!alone) crowd(delta, camera.position)
      const { golden } = state
      if (state.phase === 'search' && state.run === 'first' && cells[14]! > 0) { cells[14] = Math.max(0, cells[14]! - raw * 1.2); cells[15] = 0.5 }
      if (golden >= 0) { const o = golden * width; cells[o + 14] = Math.min(1, cells[o + 14]! + raw * 0.8); cells[o + 15] = mix(cells[o + 15]!, 1.4, 1 - Math.exp(-raw * 2)); cells[o + 8] = mix(cells[o + 8]!, 0, 1 - Math.exp(-raw * 3)); cells[o + 3] = state.phase === 'divide' ? 0 : state.phase === 'look' ? 1.02 : mix(cells[o + 3]!, 1.24, 1 - Math.exp(-raw * 0.7)) }
      flock.dim.value = mix(flock.dim.value, state.phase === 'found' ? 0.35 : 0, 1 - Math.exp(-raw * 2))
      if (state.phase === 'divide') multiply(camera.position); else used = 0
      fibres.mesh.position.set(Math.round(state.place.x / tile.x) * tile.x, Math.round(state.place.y / tile.y) * tile.y, state.place.z)
      fibres.behind.value = camera.position.distanceTo(state.phase === 'found' || state.phase === 'divide' ? state.home : state.place) + leave
      if (alone) flock.draw(family, used, camera, 0); else flock.draw(cells, count + used, camera, count)
    },
    dispose() { flock.dispose(); scout.dispose(); fibres.dispose() },
  }
}
export type Node = ReturnType<typeof createNode>
