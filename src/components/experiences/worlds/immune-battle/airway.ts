/**
 * The lining of the airways: cells packed side by side, most of them with a
 * lawn of beating hairs. A cell that makes virus loses its hairs and is studded
 * with buds. From near, killer T cells can be sent to one after another; from
 * far, fourteen days pass over the whole field. Lengths are micrometres.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, Sphere, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { at as onDay, course, days, type Day, type Run } from './course'
import { surface, type Light } from './light'
import { clamp, cloud, ease, mix, seeded, smooth } from './math'
import { ball } from './mesh'
import type { Place, Size } from './places'
import type { Shot } from './rig'
import { createFlock, lymphocyte, width } from './tcell'

/** Cells are about 9 micrometres across; their hairs are 6 to 7 long and 0.25 thick. */
const cell = { across: 9, tall: 11, hair: 6.5 }
const field = { columns: 40, rows: 30 }
export type AirwayReport = { /** Cells making virus, in the near picture. */ sick: number; killed: number; killers: number; day: number; run: Run; busy: boolean }
type Killer = { at: Vector3; to: Vector3; heading: Vector3; target: number; clock: number; step: 'roam' | 'go' | 'hold'; seed: number; there: number }
/** Seconds on screen: a touch, and the time a cell needs to fall apart. In life they are minutes, and up to hours. */
const beat = { hold: 2.4, fall: 6.5, heal: 5 }

export function createAirway(light: Light, detail: number) {
  const group = new Group(), random = seeded(53), rough = detail < 1, trash: { dispose(): void }[] = []
  const list: { x: number; y: number; z: number; size: number; turn: number; goblet: boolean; rank: number }[] = []
  // The field sags and swells a little, like the inside of a real airway.
  const land = (x: number, z: number) => (cloud(x * 0.016 + 9, z * 0.016, 3) - 0.5) * 22 + Math.max(0, -z - 60) ** 2 * 0.0016
  const step = cell.across * 0.93
  for (let r = 0; r < field.rows; r++) for (let c = 0; c < field.columns; c++) {
    const x = (c - field.columns / 2 + (r % 2) * 0.5) * step + (random() - 0.5) * 1.5, z = 62 - r * step * 0.87 + (random() - 0.5) * 1.5
    list.push({ x, y: land(x, z), z, size: 0.94 + random() * 0.2, turn: random() * 6.28, goblet: random() < 0.14, rank: 0 })
  }
  const count = list.length
  // Infection spreads from a few first cells; the order in which cells are reached makes patches with ragged edges.
  const seeds = [[8, 12], [-46, -34], [58, -52], [-92, 6], [104, -4], [6, -104]] as const
  const reached = list.map(({ x, z }, i) => ({ i, d: Math.min(...seeds.map(([a, b], k) => Math.hypot(x - a, z - b) + k * 7)) + (cloud(x * 0.09, z * 0.09, 1) - 0.5) * 34 + random() * 7 })).sort((a, b) => a.d - b.d)
  reached.forEach(({ i }, order) => { list[i]!.rank = (order + 0.5) / count })
  const near = list.map((c, i) => ({ i, d: Math.hypot(c.x - 4, c.z - 10) + random() * 9 })).sort((a, b) => a.d - b.d).slice(0, 19).map(({ i }) => i)

  /** For each cell: how sick, how far fallen apart, how healed, a number of its own. */
  const states = new InstancedBufferAttribute(new Float32Array(count * 4), 4); states.setUsage(DynamicDrawUsage)
  const places = new InstancedBufferAttribute(new Float32Array(list.flatMap(c => [c.x, c.y, c.z, c.size])), 4)
  list.forEach((c, i) => states.setW(i, c.turn / 6.2832))

  // One cell: a rounded pillar, its top a dome.
  const around = rough ? 26 : 42, up = rough ? 16 : 26, dome = new BufferGeometry()
  { const p: number[] = [], index: number[] = []
    for (let r = 0; r <= up; r++) for (let s = 0; s < around; s++) { const t = r / up, a = s / around * Math.PI * 2; p.push(Math.cos(a) , t, Math.sin(a)); if (r < up) { const i = r * around + s, j = r * around + (s + 1) % around; index.push(i, j, i + around, j, j + around, i + around) } }
    dome.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); dome.setIndex(index) }
  const pillars = new InstancedBufferGeometry(); pillars.index = dome.index; pillars.setAttribute('position', dome.getAttribute('position')); pillars.setAttribute('iPlace', places); pillars.setAttribute('iState', states); pillars.instanceCount = count; pillars.boundingSphere = new Sphere(new Vector3(), 1e5)
  const form = /* glsl */ `
    attribute vec4 iPlace, iState; const float WIDE = ${(cell.across / 2).toFixed(2)}, TALL = ${cell.tall.toFixed(1)};
    /* ring: a point of a unit circle; t: 0 in the middle of the top, 1 at the foot. */
    vec3 pillar(vec2 ring, float t) {
      float a = atan(ring.y, ring.x) + iState.w * 6.2832, s = iState.w * 57.;
      float six = 1. + .045 * cos(a * 6.) + .05 * sin(a * 3. + s) + .035 * sin(a * 5. + s * 2.);
      float r = sin(min(t / .52, 1.) * 1.5708), h = t < .52 ? cos(t / .52 * 1.5708) * 1.7 : -(t - .52) / .48 * TALL;
      float sick = iState.x, fall = iState.y, whole = 1. - iState.z;
      r = pow(clamp(r, 0., 1.), .72);
      vec3 p = vec3(ring.x * r * WIDE * six, h, ring.y * r * WIDE * six); vec3 way = normalize(vec3(p.x, max(p.y, 0.) * 1.5 + .7, p.z));
      p.y += sick * 1.5 * (1. - t); p.xz *= 1. + sick * .03;
      // A cell that dies boils over in blisters, shrinks and comes apart.
      float boil = smoothstep(0., .22, fall) * (1. - smoothstep(.8, 1., fall)), lump = cloud(p * .62 + s + vec3(0., uSeconds * .5, 0.));
      p += way * boil * (pow(clamp(lump * 1.55 - .28, 0., 1.), 2.) * 5.6) * (1. - smoothstep(.6, .95, t));
      float shrink = 1. - .46 * smoothstep(.2, .72, fall) - .5 * smoothstep(.72, 1., fall); p.xz *= shrink; p.y = mix(p.y, p.y * .55 + 2.4 * smoothstep(.1, .5, fall) * (1. - t) - 7. * smoothstep(.72, 1., fall), step(.001, fall)) - 16. * smoothstep(.9, 1., fall);
      // What grows back is flat and bare at first.
      float back = iState.z; if (back > 0.) p = vec3(ring.x * r * WIDE * six * 1.07, h * .55 - 9.5 * (1. - back) - .5, ring.y * r * WIDE * six * 1.07);
      return p * vec3(iPlace.w, 1., iPlace.w) + iPlace.xyz;
    }`
  const skinOf = surface(light, {
    vertexShader: /* glsl */ `${form} varying vec3 vNormal, vView, vOwn; varying vec4 vState; varying float vTop;
      void main() { vec2 ring = position.xz; float t = position.y, e = .02; vec3 p = pillar(ring, t);
        vec2 side = normalize(ring + vec2(-ring.y, ring.x) * .05); float t2 = t > .5 ? t - e : t + e; vec3 a = pillar(side, t) - p, b = pillar(ring, t2) - p; vec3 n = cross(a, b) * (t > .5 ? -1. : 1.); if (t < .004) n = vec3(0., 1., 0.);
        n = dot(n, n) > 0. ? normalize(n) : vec3(0., 1., 0.); vec4 seen = modelViewMatrix * vec4(p, 1.); vNormal = normalMatrix * n; vView = -seen.xyz; vOwn = p; vState = iState; vTop = 1. - t; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; varying vec4 vState; varying float vTop;
      void main() { vec3 n = normalize(vNormal), v = normalize(vView); if (!gl_FrontFacing) n = -n; vec3 b = bumps(vOwn * 3.1) * .7 + bumps(vOwn * .8) * .5; n = normalize(n - (b - dot(b, n) * n) * .5);
        float open = clamp(smoothstep(.36, .8, vTop) * .75 + .1 + .25 * cloud(vOwn * 3.1), 0., 1.);
        vec3 well = mix(vec3(.80, .47, .44), vec3(.90, .62, .54), fract(vState.w * 7.)), ill = vec3(.62, .60, .30), gone = vec3(.52, .44, .42), colour = mix(mix(well, ill, vState.x * .85), gone, smoothstep(.1, .8, vState.y)); colour = mix(colour, vec3(.92, .66, .62), vState.z);
        gl_FragColor = vec4(haze(lit(colour, n, v, open, .35), length(vView), gl_FragCoord.xy), 1.); }`, side: 2,
  })
  const pillarMesh = new Mesh(pillars, skinOf); pillarMesh.frustumCulled = false; group.add(pillarMesh); trash.push(dome, pillars, skinOf)

  // The low cells underneath stay when the tall ones are gone; the new lining grows from them.
  const bed = new BufferGeometry(); { const nx = 90, nz = 72, p: number[] = [], index: number[] = []; for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) { const x = (c / nx - 0.5) * 400, z = 74 - r / nz * 300; p.push(x, land(x, z) - 8.4, z); if (r < nz && c < nx) { const i = r * (nx + 1) + c; index.push(i, i + 1, i + nx + 1, i + 1, i + nx + 2, i + nx + 1) } } bed.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); bed.setIndex(index); bed.computeVertexNormals() }
  const bedSkin = surface(light, {
    vertexShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; void main() { vec4 seen = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = -seen.xyz; vOwn = position; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn;
      void main() { vec2 q = vOwn.xz / 8.2 + .3 * vec2(cloud(vOwn * .4), cloud(vOwn * .4 + 7.)), i = floor(q), f = fract(q), to = vec2(0.); float a = 9., b = 9., mine = 0.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec3 k = vec3(i + g, 2.); vec2 d = g + .15 + .7 * vec2(hash(k), hash(k + 11.)) - f; float l = length(d); if (l < a) { b = a; a = l; to = d; mine = hash(k + 5.); } else if (l < b) b = l; }
        float edge = smoothstep(0., .35, b - a); vec3 tilt = normalMatrixOf(vec3(to.x, 0., to.y)) * (1.1 - edge * .7), n = normalize(vNormal), e = bumps(vOwn * 1.7) * .5; n = normalize(n - tilt * .8 - (e - dot(e, n) * n) * .5);
        gl_FragColor = vec4(haze(lit(mix(vec3(.62, .30, .32), vec3(.74, .42, .38), mine), n, normalize(vView), .12 + .55 * edge, .4), length(vView), gl_FragCoord.xy), 1.); }`.replace('varying vec3 vNormal', 'uniform mat4 viewMatrix_; vec3 normalMatrixOf(vec3 v) { return (viewMatrix * vec4(v, 0.)).xyz; } varying vec3 vNormal').replace('uniform mat4 viewMatrix_; ', ''),
  })
  const bedMesh = new Mesh(bed, bedSkin); bedMesh.frustumCulled = false; group.add(bedMesh); trash.push(bed, bedSkin)

  // The hairs. They beat about fourteen times a second in life; here a slow wave.
  const each = rough ? 34 : 74, blades = list.flatMap((c, i) => c.goblet || (rough && c.z < -70) ? [] : Array.from({ length: each }, (_, k) => { const a = k * 2.39996, r = Math.sqrt((k + 0.5) / each) * cell.across * 0.45 * c.size; return { i, x: Math.cos(a) * r + (random() - 0.5) * 0.25, z: Math.sin(a) * r + (random() - 0.5) * 0.25, r: r / (cell.across * 0.5 * c.size) } }))
  const hair = new BufferGeometry(); { const p: number[] = [], index: number[] = [], sides = 3, rings = rough ? 4 : 6; for (let r = 0; r <= rings; r++) for (let s = 0; s < sides; s++) { const a = s / sides * Math.PI * 2; p.push(Math.cos(a), r / rings, Math.sin(a)); if (r < rings) { const i = r * sides + s, j = r * sides + (s + 1) % sides; index.push(i, i + sides, j, j, i + sides, j + sides) } } hair.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); hair.setIndex(index) }
  const lawn = new InstancedBufferGeometry(); lawn.index = hair.index; lawn.setAttribute('position', hair.getAttribute('position')); lawn.setAttribute('iRoot', new InstancedBufferAttribute(new Float32Array(blades.flatMap(b => { const c = list[b.i]!; return [c.x + b.x, c.y + 1.55 * Math.sqrt(Math.max(0, 1 - b.r * b.r * 0.8)) - 0.15, c.z + b.z, random()] })), 4))
  const bald = new InstancedBufferAttribute(new Float32Array(blades.length), 1); bald.setUsage(DynamicDrawUsage); lawn.setAttribute('iBald', bald); lawn.instanceCount = blades.length; lawn.boundingSphere = new Sphere(new Vector3(), 1e5)
  const press = { value: Array.from({ length: 12 }, () => new Vector3(0, -99, 0)) }
  const coat = surface(light, {
    uniforms: { uPress: press },
    vertexShader: /* glsl */ `attribute vec4 iRoot; attribute float iBald; uniform vec3 uPress[12]; varying vec3 vNormal, vView; varying float vUp;
      void main() { float t = position.y, long = ${cell.hair.toFixed(1)} * (.82 + .3 * iRoot.w) * (1. - iBald); float wave = uSeconds * 7. - iRoot.x * .42 - iRoot.z * .16 + iRoot.w * .7; float sweep = sin(wave) * .85 + .25, bend = cos(wave) * .5;
        vec3 p = vec3(sweep * t * .75 + bend * t * t * .6, t * (1. - .16 * sweep * sweep * t), .12 * sin(wave * .5) * t) * long;
        // Hairs lie down where a cell sits on them.
        for (int i = 0; i < 12; i++) { vec2 away = iRoot.xz - uPress[i].xy; float d = length(away), down = smoothstep(uPress[i].z + 2.2, uPress[i].z - 1., d) * step(.1, uPress[i].z); p = mix(p, vec3(away.x / max(d, .1) * long * t * .95, .5 * t, away.y / max(d, .1) * long * t * .95), down); }
        p.xz += position.xz * .15 * (1.05 - .45 * t) * step(.02, 1. - iBald); vec4 seen = modelViewMatrix * vec4(iRoot.xyz + p, 1.); vNormal = normalMatrix * normalize(vec3(position.x, .25, position.z)); vView = -seen.xyz; vUp = t; gl_Position = projectionMatrix * seen; }`.replaceAll('long', 'tall'),
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView; varying float vUp; void main() { gl_FragColor = vec4(haze(lit(mix(vec3(.78, .50, .48), vec3(1., .88, .80), vUp), normalize(vNormal), normalize(vView), .18 + .82 * vUp, .6), length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const lawnMesh = new Mesh(lawn, coat); lawnMesh.frustumCulled = false; group.add(lawnMesh); trash.push(hair, lawn, coat)

  // Buds of new virus on the sick cells, drawn four times too large so that they can be seen at all.
  const most = rough ? 26 : 44, buds = new InstancedBufferGeometry(), bead = ball(rough ? 1 : 2); buds.index = bead.index; buds.setAttribute('position', bead.getAttribute('position'))
  const budded = [...new Set([...near, ...reached.slice(0, Math.round(count * (rough ? 0.42 : 0.6))).map(({ i }) => i)])], budRoot = new Float32Array(budded.length * most * 4), budState = new InstancedBufferAttribute(new Float32Array(budded.length * most), 1); budState.setUsage(DynamicDrawUsage)
  budded.forEach((i, n) => { const c = list[i]!; for (let k = 0; k < most; k++) { const a = k * 2.39996 + c.turn, r = Math.sqrt((k + 0.6) / most) * 0.96; budRoot.set([c.x + Math.cos(a) * r * cell.across * 0.47 * c.size, c.y + 3.35 * Math.sqrt(Math.max(0, 1 - r * r * 0.86)) - 0.05, c.z + Math.sin(a) * r * cell.across * 0.47 * c.size, random()], (n * most + k) * 4) } })
  buds.setAttribute('iRoot', new InstancedBufferAttribute(budRoot, 4)); buds.setAttribute('iSick', budState); buds.instanceCount = budded.length * most; buds.boundingSphere = new Sphere(new Vector3(), 1e5)
  const green = surface(light, {
    vertexShader: /* glsl */ `attribute vec4 iRoot; attribute float iSick; varying vec3 vNormal, vView; void main() { float mine = fract(iRoot.w * 7. + uSeconds * .045 * (1. + iRoot.w)), size = smoothstep(iRoot.w * .8, iRoot.w * .8 + .2, iSick) * .24, off = smoothstep(.8, 1., mine);
      vec3 p = iRoot.xyz + position * size * (smoothstep(0., .1, mine)) + vec3(sin(iRoot.w * 90. + uSeconds), 0., cos(iRoot.w * 70. + uSeconds)) * off * 3. + vec3(0., off * off * 9., 0.); vec4 seen = modelViewMatrix * vec4(p, 1.); vNormal = normalMatrix * position; vView = -seen.xyz; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView; void main() { vec3 c = lit(vec3(.42, .95, .36), normalize(vNormal), normalize(vView), 1., .4) + vec3(.16, .55, .14) * .4; gl_FragColor = vec4(haze(c, length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const budMesh = new Mesh(buds, green); budMesh.frustumCulled = false; group.add(budMesh); trash.push(bead, buds, green)

  // The descendants of the one, now killers.
  const army = rough ? 60 : 130, flock = createFlock(light, detail, army), cells = new Float32Array(army * width); group.add(flock.group); trash.push(flock)
  const killers: Killer[] = Array.from({ length: army }, (_, k) => { const a = k * 2.39996, r = 15 + Math.sqrt(k) * 11; return { at: new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8 - 6), to: new Vector3(), heading: new Vector3(Math.cos(a * 3), 0, Math.sin(a * 3)), target: -1, clock: 0, step: 'roam', seed: random(), there: 0 } })
  // Those of the near picture start in sight.
  killers.slice(0, 3).forEach((k, i) => k.at.set((rough ? [-9, 24, -4] : [-21, 24, -4])[i]!, 0, [16, 24, -14][i]!))

  const sick = new Float32Array(count), fallen = new Float32Array(count), healed = new Float32Array(count), marked = new Int32Array(count).fill(-1)
  const state = { wide: false, was: false, playing: true, day: 0, run: 'first' as Run, seconds: 0, killed: 0, killers: 1, idle: 0, picked: -1 }
  const runs: Record<Run, Day[]> = { first: course('first'), second: course('second') }
  const start = () => { sick.fill(0); fallen.fill(0); healed.fill(0); marked.fill(-1); for (const i of near) sick[i] = 1; for (const k of killers) { k.target = -1; k.step = 'roam' } state.killed = 0; state.idle = 0 }
  start()
  const send = (i: number) => {
    if (sick[i]! < 0.5 || fallen[i]! > 0 || marked[i]! >= 0) return false
    const c = list[i]!; let best = 1e9, who = -1
    killers.forEach((k, n) => { if (n >= state.killers || k.step !== 'roam') return; const d = Math.hypot(k.at.x - c.x, k.at.z - c.z); if (d < best) { best = d; who = n } })
    if (who < 0) return false
    killers[who]!.target = i; killers[who]!.step = 'go'; killers[who]!.clock = 0; marked[i] = who; return true
  }
  const X = new Vector3(1, 0, 0), dir = new Vector3(), turn = new Quaternion(), at = new Vector3(), ray = new Vector3()

  /** Nobody stands inside anybody else. */
  function apart() { const keep = lymphocyte.radius * 2.45; for (let a = 0; a < army; a++) for (let b = a + 1; b < army; b++) { const p = killers[a]!, q = killers[b]!; if (p.there < 0.1 || q.there < 0.1) continue; const x = p.at.x - q.at.x, z = p.at.z - q.at.z, d = Math.hypot(x, z); if (d > keep || d < 0.01) continue; const push = (keep - d) / d * 0.12; if (p.step !== 'hold') { p.at.x += x * push; p.at.z += z * push } if (q.step !== 'hold') { q.at.x -= x * push; q.at.z -= z * push } } }
  function fight(delta: number) {
    state.idle += delta
    // Left alone they find their own way, only more slowly.
    if (state.idle > (state.killers > 1 ? 0.5 : 5)) { const free = near.filter(i => sick[i]! > 0.5 && fallen[i] === 0 && marked[i]! < 0); if (free.length) { send(free[Math.floor(random() * free.length)]!); state.idle = state.killers > 1 ? 0.15 : 3.5 } }
    for (const i of near) {
      if (fallen[i]! > 0 && fallen[i]! < 1) fallen[i] = Math.min(1, fallen[i]! + delta / beat.fall)
      if (fallen[i]! >= 1) { sick[i] = 0; healed[i] = Math.min(1, healed[i]! + delta / beat.heal) }
    }
    killers.forEach((k, n) => {
      const shown = n < state.killers ? 1 : 0; k.there = mix(k.there, shown, 1 - Math.exp(-delta * 2.5))
      k.clock += delta
      if (k.step === 'roam') { const s = state.seconds * 0.16 + k.seed * 90; k.heading.x += (cloud(s, 1, n) - 0.5) * delta * 3; k.heading.z += (cloud(s, 7, n) - 0.5) * delta * 3; k.heading.x -= k.at.x * delta * 0.018; k.heading.z -= (k.at.z - 8) * delta * 0.018; k.heading.normalize(); k.at.addScaledVector(k.heading, delta * 3.4) }
      else {
        const c = list[k.target]!; dir.set(c.x - k.at.x, 0, c.z - k.at.z); const far = dir.length()
        if (k.step === 'go') { k.heading.lerp(dir.normalize(), 1 - Math.exp(-delta * 4)).normalize(); k.at.addScaledVector(k.heading, Math.min(far, delta * 13)); if (far < 1.2) { k.step = 'hold'; k.clock = 0 } }
        else { k.at.x = mix(k.at.x, c.x, 1 - Math.exp(-delta * 5)); k.at.z = mix(k.at.z, c.z, 1 - Math.exp(-delta * 5)); if (k.clock > beat.hold) { fallen[k.target] = 0.001; state.killed++; marked[k.target] = -1; k.step = 'roam'; k.target = -1; k.heading.set(random() - 0.5, 0, random() - 0.5).normalize(); k.clock = 0 } }
      }
    })
  }
  /** The state of every cell follows from the day, so time can run both ways. */
  function pass(delta: number) {
    if (state.playing) state.day = Math.min(days, state.day + delta * 0.42)
    const now = onDay(runs[state.run], state.day), ever = 1 - now.healthy - now.guarded, dead = ever - now.caught - now.making
    for (let i = 0; i < count; i++) {
      const { rank } = list[i]!; sick[i] = smooth(rank - 0.004, rank + 0.02, ever) * (1 - smooth(rank, rank + 0.02, dead)); fallen[i] = clamp((dead - rank) / 0.03)
      // Bare patches close within days; hairs take longer to come back.
      healed[i] = fallen[i]! >= 1 ? smooth(0, 0.5, (dead - rank - 0.03) * 2.2 + Math.max(0, state.day - 8) * 0.18) : 0
    }
    const many = state.run === 'first' ? smooth(5, 9, state.day) * (1 - 0.6 * smooth(10, 14, state.day)) : smooth(0.8, 2.6, state.day) * (1 - 0.6 * smooth(5, 10, state.day)) + 0.05
    killers.forEach((k, n) => {
      const shown = (n + 0.5) / army < many ? 1 : 0; k.there = mix(k.there, shown, 1 - Math.exp(-Math.max(delta, 0.016) * 3))
      const s = state.seconds * 0.12 + k.seed * 90; k.heading.x += (cloud(s, 1, n) - 0.5) * delta * 3; k.heading.z += (cloud(s, 7, n) - 0.5) * delta * 3; k.heading.normalize(); k.at.addScaledVector(k.heading, delta * 4)
      if (Math.abs(k.at.x) > 120) k.heading.x -= Math.sign(k.at.x) * delta * 2; if (k.at.z > 50) k.heading.z -= delta * 2; if (k.at.z < -120) k.heading.z += delta * 2
    })
  }

  return {
    group, state, send,
    read: (): AirwayReport => ({ sick: near.filter(i => sick[i]! > 0.5 && fallen[i] === 0).length, killed: state.killed, killers: state.killers, day: state.day, run: state.run, busy: killers.some(k => k.step === 'hold') }),
    reset: start,
    tint(light: Light) { light.uNear.value.set('#ff9d78'); light.uMiddle.value.set('#93324a'); light.uFar.value.set('#1d0a1c'); light.uShade.value.set('#5a3a52'); light.uRim.value.set('#ffab8c'); light.uLampColor.value.set('#fff0e2'); light.uGlow.value.set(0.62, 0.86, 0.7) },
    shot({ upright, low }: Size): Shot {
      if (state.wide) return { at: at.set(0, 4, upright ? -12 : -18), distance: upright ? 190 : low ? 130 : 138, yaw: Math.sin(state.seconds * 0.04) * 0.12, pitch: 0.52, x: 0.5, y: upright ? 0.5 : 0.52, open: 0.007, turn: [0.9, 0.28, 0.6] }
      return { at: at.set(3, 5, 10), distance: upright ? 104 : low ? 78 : 74, yaw: Math.sin(state.seconds * 0.05) * 0.16 - 0.1, pitch: 0.42, x: upright ? 0.5 : 0.58, y: upright ? 0.56 : 0.53, open: 0.014, turn: [1.2, 0.22, 0.7] }
    },
    tap(point: Vector2, camera: PerspectiveCamera) {
      if (state.wide) return
      ray.set(point.x, point.y, 0.5).unproject(camera).sub(camera.position).normalize(); const t = (list[near[0]!]!.y + 3 - camera.position.y) / ray.y; if (t < 0) return; at.copy(camera.position).addScaledVector(ray, t)
      let best = 9, who = -1; for (const i of near) { if (sick[i]! < 0.5 || fallen[i]! > 0) continue; const c = list[i]!, d = Math.hypot(c.x - at.x, c.z - at.z); if (d < best) { best = d; who = i } }
      if (who >= 0 && send(who)) state.idle = -2
    },
    update(delta: number, camera: PerspectiveCamera) {
      state.seconds += delta
      if (state.wide !== state.was) { state.was = state.wide; if (!state.wide) start() }
      if (state.wide) pass(delta); else fight(delta)
      if (delta > 0) apart()
      for (let i = 0; i < count; i++) states.setXYZ(i, sick[i]!, Math.min(fallen[i]!, 1), healed[i]!); states.needsUpdate = true
      blades.forEach(({ i }, n) => bald.setX(n, Math.max(smooth(0, 0.7, sick[i]!), fallen[i]! > 0 ? 1 : 0))); bald.needsUpdate = true
      budded.forEach((i, n) => { const v = sick[i]! * (1 - clamp(fallen[i]! * 3)); for (let k = 0; k < most; k++) budState.setX(n * most + k, v) }); budState.needsUpdate = true
      let used = 0, pressed = 0; for (const spot of press.value) spot.z = 0
      killers.forEach((k, n) => {
        if (k.there < 0.02) return
        const size = 1.24, holding = k.step === 'hold' ? smooth(0, 0.4, k.clock) : 0, ground = land(k.at.x, k.at.z), o = used++ * width
        turn.setFromUnitVectors(X, dir.set(k.heading.x, 0, k.heading.z).normalize())
        cells.set([k.at.x, ground + 1.7 + lymphocyte.radius * size * mix(0.86, 0.95, holding) + (1 - ease(k.there)) * 34 + holding * 1.4, k.at.z, size, turn.x, turn.y, turn.z, turn.w, mix(1, 0.15, holding), 0, 0, k.seed, k.seed, 0, 1, 0.5 + holding * 0.8], o); void n
        if (pressed < 12 && Math.hypot(k.at.x - 4, k.at.z - 8) < 70) press.value[pressed++]!.set(k.at.x, k.at.z, lymphocyte.radius * size * 0.95 * ease(k.there))
      })
      flock.draw(cells, used, camera)
    },
    dispose() { for (const thing of trash) thing.dispose() },
  } satisfies Place & Record<string, unknown>
}
export type Airway = ReturnType<typeof createAirway>
