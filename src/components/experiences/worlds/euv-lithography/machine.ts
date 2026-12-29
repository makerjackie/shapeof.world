/** The whole machine cut open, and the way of the light through it. Metres; the light is folded in the plane z = 0. */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  Object3D, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector2, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three'
import { buildChassis, floor } from './chassis'
import { createFigure } from './figure'
import { clamp, mix, seeded, smooth } from './math'
import { noise } from './noise'
import { createKit, type Kit } from './parts'
import { left, perMirror } from './model'
import { along, bounced, entry, facing, plasma, sourceAxis, stops } from './path'
import type { Place, Size } from './places'
import { createGleam, createShade, createStuffs, createSurroundings } from './studio'

export type Filling = 'vacuum' | 'air' | 'glass'
export type MachineReport = { at: number; playing: boolean; whole: boolean; filling: Filling; fields: number; rush: boolean }
const last = stops.length - 1
type P3 = readonly [number, number, number]

/** One exposure after another: the wafer creeps and steps, the mask runs back and forth four times as fast the other way. */
export const waferRadius = 0.15
export const field = { wide: 0.026, long: 0.033, seconds: 0.17 } as const
export const fields = (() => {
  const all: { x: number; z: number }[] = [], r = 0.147
  for (let i = -5; i <= 5; i++) { const row: { x: number; z: number }[] = []; for (let j = -6; j <= 6; j++) { const x = i * field.long, z = (j + 0.5) * field.wide; if (Math.hypot(Math.max(0, Math.abs(x) - field.long * 0.22), Math.max(0, Math.abs(z) - field.wide * 0.22)) < r - 0.01) row.push({ x, z }) } if (i & 1) row.reverse(); all.push(...row) }
  return all
})()
export function stages(time: number) {
  const step = time / field.seconds, k = Math.floor(step) % fields.length, u = step - Math.floor(step), now = fields[k]!, before = fields[(k + fields.length - 1) % fields.length]!, way = k & 1 ? -1 : 1, over = field.long / 2 + 0.006, turn = 0.36
  const t = clamp(u / turn), e = t * t * (3 - 2 * t), v = clamp((u - turn) / (1 - turn)), swing = u < turn ? 1 + Math.sin(Math.PI * t) * 0.16 : 1 - 2 * v
  const q = -way * swing * over
  return { field: k, scan: u < turn ? 0 : v, wafer: { x: -(mix(before.x, now.x, e) + q), z: -mix(before.z, now.z, e) }, mask: q * 4, way }
}

// The first comparison sits on a field towards the front of the exposure stage.
const fieldHeight = 0.0002
export const firstField = (() => {
  const wafer = stages(0).wafer, stop = stops[stops.length - 1]!
  return new Vector3(stop.x + wafer.x, stop.y + fieldHeight, wafer.z + field.wide * 3.5)
})()

export function overviewShot(size: Size) {
  const { upright, low, width } = size
  return {
    at: new Vector3(-0.26, 1.48, 0),
    tall: upright ? Math.max(10, 6.74 * size.height / width) : low ? width <= 720 ? 6.5 : 5.55 : 5.9,
    yaw: upright ? 0.44 : 0.3, pitch: 0.13, x: upright ? 0.5 : low ? 0.6 : 0.57,
    y: upright ? size.height < 720 ? 0.62 : 0.56 : 0.52, fov: 30, pace: 1.7,
    turn: [0.75, 0.16, 0.6] as const, near: [-0.25, 1.5] as const,
  }
}

/** Built in small steps, so that it can be made while something else is on the screen; it comes with the last one. */
export function* createMachine(gl: WebGLRenderer, scene: Scene, detail: number) {
  const group = new Group(), gleam = createGleam(), stuffs = createStuffs(gleam, detail), shade = createShade(gleam), around = createSurroundings(gl), mirrors = createKit(detail), housing = createKit(detail, true), random = seeded(11), trash: { dispose(): void }[] = [around, shade, ...Object.values(stuffs)]
  const keep = <T extends { dispose(): void }>(one: T) => { trash.push(one); return one }
  const solid = function* (into: Group, pieces: Kit, dark = false) {
    for (const { stuff, shape, places } of pieces.join()) {
      const mesh = places ? new InstancedMesh(keep(shape), stuffs[stuff], places.length) : new Mesh(keep(shape), dark && stuff !== 'screen' ? shade : stuffs[stuff]); places?.forEach((place, i) => (mesh as InstancedMesh).setMatrixAt(i, place))
      into.add(mesh); yield
    }
  }
  yield

  // ---- what stands still
  const tiles = yield* buildChassis(mirrors, housing); yield
  for (const { stop, shape, spots, loose } of tiles) {
    const s = stops[stop]!, face = facing(stop), turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(face.x, face.y, 0)), mesh = new InstancedMesh(keep(shape), stuffs.coat, spots.length), m = new Matrix4(), q = new Quaternion(), p = new Vector3(), one = new Vector3(1, 1, 1), axis = new Vector3()
    spots.forEach(([x, z], k) => { axis.set(random() - 0.5, 0, random() - 0.5).normalize(); q.setFromAxisAngle(axis, random() * loose).premultiply(turn); p.set(x, 0.006, z).applyQuaternion(turn); m.compose(p.add(new Vector3(s.x, s.y, 0)), q, one); mesh.setMatrixAt(k, m) }); group.add(mesh)
  }
  yield* solid(group, mirrors); yield* solid(group, housing, true)

  // ---- what moves: two wafers and the mask
  const waferPaint = keep(new ShaderMaterial({
    uniforms: { uNow: { value: 0 }, uScan: { value: 0 }, uShow: { value: 1 }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `attribute float order; varying float vOrder; varying vec2 vUv, vWafer; varying vec3 vP, vN; void main() { vOrder = order; vUv = uv; vec4 local = instanceMatrix * vec4(position, 1.); vWafer = local.xz; vec4 p = modelMatrix * local; vP = p.xyz; vN = vec3(0., 1., 0.); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */ `uniform float uNow, uScan, uShow, uGlow; varying float vOrder; varying vec2 vUv, vWafer; varying vec3 vP, vN;
      vec3 rainbow(float x) { return clamp(vec3(abs(fract(x) * 6. - 3.) - 1., 2. - abs(fract(x) * 6. - 2.), 2. - abs(fract(x) * 6. - 4.)), 0., 1.); }
      void main() {
        vec3 v = normalize(cameraPosition - vP); float shift = dot(v.xz, vec2(1.7, .9)) + dot(vP.xz, vec2(1.1, 2.3)); vec3 bare = mix(vec3(.059, .079, .124), vec3(.18, .19, .24), pow(1. - v.y, 1.5));
        vec2 e = min(vUv, 1. - vUv);
        vec2 die = vUv * vec2(3., 4.), cell = abs(fract(die) - .5);
        float pixel = max(fwidth(die.x), fwidth(die.y));
        float street = smoothstep(.0, .019, min(e.x, e.y * 1.27));
        street *= .68 + .32 * (1. - smoothstep(.476, .50, max(cell.x, cell.y)));
        vec2 block = fract(die * vec2(5., 3.));
        float trace = smoothstep(.9, 1., max(block.x, block.y));
        street *= 1. - (1. - smoothstep(.002, .07, pixel)) * (.14 * trace + .11 * step(.34, block.y) * step(.70, block.x));
        if (length(vWafer) > ${(waferRadius - 0.002).toFixed(3)}) discard;
        float done = vOrder < uNow ? 1. : vOrder > uNow ? 0. : step(vUv.x, uScan); done *= uShow;
        vec3 c = bare * (.55 + .5 * street) + rainbow(shift * 1.6) * vec3(.24, .2, .34) * (.24 + .58 * done) * street;
        c += vec3(.12, .05, .34) * done * street; if (abs(vOrder - uNow) < .5) c += uGlow * vec3(.5, .3, 1.5) * smoothstep(.10, .0, abs(vUv.x - uScan)) * uShow;
        gl_FragColor = vec4(c, 1.);
      }`,
  }))
  const waferStage = (withFields: boolean) => {
    const g = new Group(), k = createKit(detail)
    // A block of black ceramic with mirrors along its sides, by which its place is measured, on a sled that floats over the magnets.
    k.box('ceramic', [0, -0.046, 0], [0.4, 0.07, 0.4], 0.006, 0, null); k.turn('mill', [0, -0.0115, 0], [0, 1, 0], [[0.1515, 0], [0.166, 0], [0.166, 0.004], [0.164, 0.0055], [0.1515, 0.0055]], 90)
    for (const s of [-1, 1]) { k.box('coat', [0, -0.044, 0.2008 * s], [0.37, 0.042, 0.003], 0.0008, 0, null); k.box('coat', [0.2008 * s, -0.044, 0], [0.003, 0.042, 0.37], 0.0008, 0, null) }
    k.box('mill', [0, -0.102, 0], [0.47, 0.034, 0.45], 0.007); k.box('dark', [0, -0.138, 0], [0.5, 0.034, 0.48], 0.01)
    for (const s of [-1, 1]) for (const u of [-1, 1]) { k.box('cast', [0.214 * s, -0.062, 0.204 * u], [0.042, 0.05, 0.042], 0.006); k.rod('ceramic', [0.214 * s, -0.037, 0.204 * u], [0, 1, 0], 0.0025, 0.013, 0.013, 20); k.screw([0.19 * s, -0.102, 0.2255 * u], [0, 0, u], 0.0065); k.box('screen', [0.172 * s, -0.0104, 0.172 * u], [0.016, 0.0012, 0.016], 0.0004); k.screw([0.186 * s, -0.011, 0.14 * u], [0, 1, 0], 0.0045) }
    for (let i = -2; i <= 2; i++) k.screw([i * 0.08, -0.102, 0.2255], [0, 0, 1], 0.005); k.run('black', [[-0.18, -0.112, 0.236], [0.18, -0.112, 0.236]], 0.004)
    // The outer shots end at the edge of the circular wafer. Retain the
    // unexposed rim and a continuous surface underneath the scribe lanes.
    k.rod('steel', [0, -0.0062, 0], [0, 1, 0], 0.0053, waferRadius, waferRadius, 128)
    k.turn('dark', [0, -0.0009, 0], [0, 1, 0], [[waferRadius, 0], [waferRadius, 0.0007], [waferRadius - 0.0002, 0.0009], [0, 0.0009]], 128)
    Array.from(solid(g, k))
    const cell = keep(new PlaneGeometry(field.long * 0.985, field.wide * 0.98)); cell.rotateX(-Math.PI / 2); const quads = new InstancedMesh(cell, withFields ? waferPaint : keep(waferPaint.clone()), fields.length), order = new Float32Array(fields.length)
    fields.forEach((f, i) => { quads.setMatrixAt(i, new Matrix4().makeTranslation(f.x, fieldHeight, f.z)); order[i] = i }); cell.setAttribute('order', new InstancedBufferAttribute(order, 1)); g.add(quads); if (!withFields) (quads.material as ShaderMaterial).uniforms.uShow!.value = 0
    group.add(g); return g
  }
  const exposing = waferStage(true), measuring = waferStage(false); yield
  const maskStage = new Group(); {
    const k = createKit(detail), y = stops[6]!.y; k.box('ceramic', [0, y + 0.036, 0], [0.32, 0.05, 0.3], 0.006, 0, null); k.box('mill', [0, y + 0.076, 0], [0.4, 0.026, 0.36], 0.006); k.box('dark', [0, y + 0.108, 0], [0.5, 0.036, 0.44], 0.008)
    for (const s of [-1, 1]) { k.box('mill', [0, y + 0.138, 0.27 * s], [0.46, 0.024, 0.08], 0.005); k.box('coat', [0, y + 0.036, 0.1512 * s], [0.29, 0.03, 0.002], 0.0008, 0, null); for (const x of [-0.17, -0.06, 0.06, 0.17]) { k.screw([x, y + 0.108, 0.22 * s], [0, 0, s], 0.0075); k.screw([x, y + 0.063, 0.17 * s], [0, -1, 0], 0.0055) } for (const u of [-1, 1]) k.box('cast', [0.1 * u, y + 0.007, 0.095 * s], [0.03, 0.01, 0.022], 0.002) }
    k.box('black', [0, y + 0.0045, 0], [0.152, 0.0064, 0.152], 0.001); k.box('coat', [0, y + 0.0008, 0], [0.134, 0.0012, 0.106], 0.0004, 0, null); Array.from(solid(maskStage, k))
    maskStage.position.x = stops[6]!.x; group.add(maskStage)
  }
  yield

  // ---- someone to measure it by
  const suit = keep(yield* createFigure(detail < 1 ? 0.018 : 0.015)), figure = new Mesh(suit, shade); figure.position.set(3.02, floor, 0.98); figure.rotation.y = -Math.PI * 0.62; group.add(figure); yield

  // ---- the hall: far, and amber like the rooms where chips are really made, so that the machine stands black before it
  const dusk = /* glsl */ `vec3 dusk(vec3 d) { float h = d.y; vec3 c = mix(vec3(.0050, .0034, .0036), vec3(.150, .078, .024), exp(-pow((h - .05) * 3.9, 2.)) * (.40 + .60 * smoothstep(-.9, .8, d.x))); return c * mix(.10, 1., smoothstep(-.26, .03, h)); }`
  const ground = new Mesh(keep(new PlaneGeometry(44, 24)), keep(new MeshStandardMaterial({ color: '#38301f', roughness: 0.34, metalness: 0, envMapIntensity: 0.5 }))); ground.rotation.x = -Math.PI / 2; ground.position.set(0, floor, -2); group.add(ground)
  ;(ground.material as MeshStandardMaterial).onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xyz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${noise}\n${dusk}\nvarying vec3 vSpot;`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec2 tile = vSpot.xz / .6, cell = abs(fract(tile) - .5); float wide = max(fwidth(tile.x), fwidth(tile.y)), seam = smoothstep(.496 - wide * .5, .496 + wide * .3, max(cell.x, cell.y)) * smoothstep(.10, .012, wide);
      diffuseColor.rgb *= (.92 + .16 * hash(vec3(floor(tile), 3.))) * (1. - .55 * seam); roughnessFactor += .16 * cloud(vSpot * 1.7) + .3 * seam - .06;`)
      .replace('#include <opaque_fragment>', `float away = length(vSpot.xz - vec2(-.3, .3)); outgoingLight += vec3(.40, .24, 1.) * .012 * exp(-dot(vSpot.xz - vec2(-3.1, .4), vSpot.xz - vec2(-3.1, .4)) * .9); outgoingLight = mix(outgoingLight, dusk(normalize(vSpot - cameraPosition)), smoothstep(3.2, 10.5, away));\n#include <opaque_fragment>`)
  }
  const hall = new Mesh(keep(new SphereGeometry(26, 32, 20)), keep(new ShaderMaterial({ side: BackSide, depthWrite: false, vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: /* glsl */ `varying vec3 vP; ${dusk}
    void main() { vec3 d = normalize(vP - cameraPosition); float a = atan(d.x, -d.z), h = d.y; vec3 c = dusk(d);
      // Lamps in long rows, far down the hall and out of focus.
      for (int i = 0; i < 3; i++) { float k = float(i), up = .17 + k * .075, row = abs(h - up - .012 * sin(a * 2. + k)); float gap = smoothstep(.5, .34, abs(fract(a * (2.6 - k * .5) + k * .37) - .5)); c += vec3(1., .66, .32) * (.19 - k * .045) * smoothstep(.016 + k * .008, 0., row) * gap; }
      gl_FragColor = vec4(c, 1.); }` }))); hall.renderOrder = -5; group.add(hall)
  // Only the mirrors, the mask and the wafers take this light, just enough to see what they are.
  const key = new DirectionalLight('#f3f1ff', 0.5); key.position.set(-3.6, 6.8, 5.2); key.target.position.set(-0.6, 0.8, 0)
  const fill = new HemisphereLight('#c9d2ea', '#2a2436', 0.06); group.add(key, key.target, fill); yield

  // ---- the light itself: one soft body from mirror to mirror
  const down: P3 = [sourceAxis.y, -sourceAxis.x, 0], points: number[] = [], normals: number[] = [], ways: number[] = [], broad: number[] = [], index: number[] = [], n = 40
  for (let i = 0; i < last; i++) {
    const a = stops[i]!, b = stops[i + 1]!, dir = new Vector2(b.x - a.x, b.y - a.y).normalize(), across = new Vector2(dir.y, -dir.x), end = (k: number) => { const f = k === 0 ? sourceAxis : k === entry ? sourceAxis : facing(k), s = new Vector2(f.y, -f.x); return s.multiplyScalar(s.dot(across) < 0 ? -1 : 1) }, ea = end(i), eb = end(i + 1)
    const deep = (k: number) => { const s = stops[k]!; return s.id === 'mask' ? 0.05 : s.id === 'wafer' ? 0.013 : s.wide * (s.id === 'shrink' ? 1.1 : 1) }, from = points.length / 3, lift = i === 0 ? 0.13 : 0
    for (let m = 0; m <= 6; m++) for (let k = 0; k < n; k++) { const w = m / 6, t_ = k / n * Math.PI * 2, c = Math.cos(t_), s = Math.sin(t_), wa = a.wide, wb = b.wide, cross = i === entry ? 1 : 1; points.push(mix(a.x + ea.x * wa * c, b.x + eb.x * wb * c * cross, w) + dir.x * lift * (1 - w), mix(a.y + ea.y * wa * c, b.y + eb.y * wb * c, w) + dir.y * lift * (1 - w), mix(deep(i), deep(i + 1), w) * s); normals.push(across.x * c, across.y * c, s); ways.push(i + w); broad.push(mix(wa, wb, w)) }
    for (let m = 0; m < 6; m++) for (let k = 0; k < n; k++) { const p = from + m * n + k, q = from + m * n + (k + 1) % n; index.push(p, q, p + n, q, q + n, p + n) }
  }
  const body = keep(new BufferGeometry()); body.setAttribute('position', new BufferAttribute(new Float32Array(points), 3)); body.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3)); body.setAttribute('way', new BufferAttribute(new Float32Array(ways), 1)); body.setAttribute('broad', new BufferAttribute(new Float32Array(broad), 1)); body.setIndex(index)
  const beam = keep(new ShaderMaterial({
    uniforms: { uFront: { value: last }, uClock: { value: 0 }, uStrength: { value: 1 }, uGain: { value: 1 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: 'attribute float way, broad; varying float vWay, vBroad; varying vec3 vN, vP; void main() { vWay = way; vBroad = broad; vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `${noise} uniform float uFront, uClock, uStrength, uGain; varying float vWay, vBroad; varying vec3 vN, vP;
      void main() {
        vec3 v = normalize(cameraPosition - vP); float across = abs(dot(normalize(vN), v)), body = across * across * (.55 + .45 * across), core = pow(across, 7.); float hit = floor(vWay + 1e-4), t = fract(vWay);
        float power = pow(${perMirror}, max(0., hit - ${entry}.)) * uGain; float lit = smoothstep(uFront + .02, uFront - .02, vWay), lead = exp(-pow((vWay - uFront) / .11, 2.)) * step(uFront, ${last}. - .05);
        float dust = .78 + .44 * cloud(vP * 7. + vec3(0., 0., uClock * .25)) * cloud(vP * 19. - uClock * .2); float pulse = .9 + .1 * sin(vWay * 21. - uClock * 5.);
        vec3 c = mix(vec3(.24, .10, 1.), vec3(.36, .19, 1.), min(1., power)) * .66 * power * lit * dust * pulse + vec3(.75, .6, 1.) * lead * .42 * max(.2, power);
        // Denser where it is narrow, but never so much that it hides what the mirrors take: side by side, one stretch is always seven tenths of the one before.
        float dense = clamp(.125 / (vBroad + .035), .88, 1.12); c = c * dense + vec3(.62, .50, 1.) * core * lit * power * dense * .22;
        c += vec3(.10, .07, .3) * .10 * (1. - lit); gl_FragColor = vec4(c * body * uStrength, 1.);
      }`,
  }))
  const light = new Mesh(body, beam); light.renderOrder = 6; group.add(light)
  // The laser from below, the drops crossing it, and the spark where they meet.
  const red = keep(new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uOn: { value: 1 } }, vertexShader: 'varying vec3 vN, vP; varying float vH; void main() { vH = position.y; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'uniform float uOn; varying vec3 vN, vP; varying float vH; void main() { float body = pow(abs(dot(normalize(vN), normalize(cameraPosition - vP))), 1.6); gl_FragColor = vec4(vec3(1., .03, .02) * body * .8 * uOn, 1.); }' }))
  const ray = new Mesh(keep(new CylinderGeometry(0.0015, 0.056, 0.3, 32, 1, true)), red); ray.position.copy(plasma).addScaledVector(new Vector3(sourceAxis.x, sourceAxis.y, 0), -0.15); ray.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(sourceAxis.x, sourceAxis.y, 0)); ray.renderOrder = 7; group.add(ray)
  const flare = keep(new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { uPower: { value: 1 }, uTint: { value: new Color(0.5, 0.36, 1) } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2. - 1.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float uPower; uniform vec3 uTint; varying vec2 vUv; void main() { float r = length(vUv), e = smoothstep(1., .0, r); gl_FragColor = vec4((uTint * e * e * e * .9 + vec3(.9, .82, 1.) * exp(-r * r * 160.) * 3.) * uPower, 1.); }' }))
  const disc = keep(new PlaneGeometry(2, 2)), spark = new Mesh(disc, flare); spark.scale.setScalar(0.26); spark.position.copy(plasma); spark.renderOrder = 9; group.add(spark)
  const dots = new InstancedMesh(keep(new SphereGeometry(0.0022, 8, 6)), stuffs.steel, 26); group.add(dots)
  // A lens in the way, for those who want to try.
  const lens = new Mesh(keep(new SphereGeometry(0.17, 48, 24)), keep(new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 vN, vP; void main() { vN = normalize(mat3(modelMatrix) * (normal / vec3(1., .04, 1.))); vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying vec3 vN, vP; void main() { vec3 v = normalize(cameraPosition - vP), n = normalize(vN); float e = pow(clamp(1. - abs(dot(n, v)), 0., 1.), 2.2); float shine = pow(clamp(dot(reflect(-v, n), normalize(vec3(-.4, .75, .6))), 0., 1.), 40.); gl_FragColor = vec4(vec3(.5, .8, .95) * (.10 + e) + shine * 1.2, .16 + .7 * e + shine * .6); }' })))
  const where = entry + 0.42, lensAt = along(where); lens.scale.set(1, 0.17, 1); lens.position.copy(lensAt); { const d = new Vector3(stops[2]!.x - stops[1]!.x, stops[2]!.y - stops[1]!.y, 0).normalize(); lens.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d) } lens.renderOrder = 8; lens.visible = false; group.add(lens)
  const glare = new Mesh(disc, keep(flare.clone())); glare.scale.setScalar(0.2); glare.position.copy(lensAt); glare.renderOrder = 9; glare.visible = false; group.add(glare)

  const state = { at: last as number, playing: false, whole: true, filling: 'vacuum' as Filling, time: 0, rush: false, run: 0 }
  const look = new Vector3(-0.5, 1.42, 0), eye = new Vector3(), holder = new Object3D(); let clock = 0, gain = 1
  const reach = () => state.filling === 'vacuum' ? last : state.filling === 'air' ? 0.004 : where
  const api = {
    group, surroundings: around.texture, near: 0.05, far: 60, state,
    seek(p: number) { state.at = clamp(p, 0, last); state.playing = false; state.whole = false },
    /** Lets the light run on from where it is, or from the start. */
    play(anew = false) { if (anew || state.at >= last - 0.01) state.at = 0; state.playing = true; state.whole = false },
    overview() { Object.assign(state, { whole: true, playing: false, at: last, filling: 'vacuum', rush: false }) },
    enter() { api.overview(); scene.environment = around.texture; scene.environmentIntensity = 0.3 },
    leave() { scene.environment = null },
    shot(size: Size) {
      if (state.whole) return overviewShot(size)
      const p = state.at, here = along(p), stop = Math.round(p), near = 1 - smooth(0.12, 0.5, Math.abs(p - stop)), small = stops[Math.min(last, stop)]!
      const tall = mix(2.15, small.id === 'wafer' ? 1.15 : small.id === 'mask' ? 1.35 : small.id === 'source' ? 1.6 : 1.55, near); look.lerp(here, 0.5).copy(here); if (small.id === 'source') look.lerp(plasma, near)
      const aim = state.filling === 'air' && (size.low || size.upright) ? 0.42 : size.upright ? 0.52 : 0.48
      return { at: look, tall: tall * (size.upright ? 1.32 : size.low ? 0.9 : 1), yaw: small.id === 'wafer' ? 0.42 : mix(0.42, 0.24, p / last), pitch: small.id === 'wafer' ? 0.36 : small.id === 'source' ? 0.16 : mix(0.06, stop > entry && facing(stop).y < 0 ? -0.2 : 0.2, near * (state.playing ? 0.45 : 1)), x: size.upright ? 0.5 : 0.62, y: aim, fov: 34, pace: state.playing ? 2.6 : 3.2, turn: [0.75, 0.4, 0.8] as const, near: [-0.8, 1.2] as const }
    },
    update(delta: number, camera: PerspectiveCamera) {
      clock = (clock + delta) % 512; beam.uniforms.uClock!.value = clock; eye.copy(camera.position)
      if (state.playing) { const pace = state.at < entry ? 0.55 : 0.85; state.at = Math.min(last, state.at + delta * pace); if (state.at >= last) { state.playing = false; state.run = 0 } }
      else if (!state.whole && state.at >= last && state.run >= 0) { state.run += delta; if (state.run > 60) state.run = -1 }
      const far = reach(), shown = Math.min(state.at, far); beam.uniforms.uFront!.value = shown; beam.uniforms.uStrength!.value = state.whole ? 1.9 : 1.6
      const flick = 0.92 + 0.08 * Math.sin(clock * 9); flare.uniforms.uPower!.value = (state.filling === 'air' ? 0.5 : 1) * flick; lens.visible = glare.visible = state.filling === 'glass'; (glare.material as ShaderMaterial).uniforms.uPower!.value = shown >= where - 0.02 ? 0.8 * flick : 0
      // Close by, the eye gets used to the dark, but only in part: what is ahead is always dimmer than what lies behind.
      gain += ((state.whole ? 1 : left(bounced(shown)) ** -0.25) - gain) * (1 - Math.exp(-delta * 1.6)); beam.uniforms.uGain!.value = gain; gleam.set(shown, flick * gain)
      for (let i = 0; i < 26; i++) { const d = ((i / 26 + clock * 0.35) % 1) * 0.5 - 0.25; holder.position.set(plasma.x + down[0] * d, plasma.y + down[1] * d, 0); holder.scale.setScalar(d > 0.002 ? 0.001 : 1); holder.updateMatrix(); dots.setMatrixAt(i, holder.matrix) } dots.instanceMatrix.needsUpdate = true
      state.time += delta * (state.rush ? 1 : 0.09); const now = stages(state.time), w = stops[last]!
      exposing.position.set(w.x + now.wafer.x, w.y, now.wafer.z); measuring.position.set(1.88 + Math.sin(state.time * 1.7) * 0.05, w.y, -0.05 + Math.sin(state.time * 2.9) * 0.06); maskStage.position.x = stops[6]!.x + now.mask
      waferPaint.uniforms.uNow!.value = now.field; waferPaint.uniforms.uScan!.value = now.way > 0 ? now.scan : 1 - now.scan; waferPaint.uniforms.uGlow!.value = shown >= last - 0.02 && now.scan > 0 && now.scan < 1 ? 1 : 0
    },
    read(): MachineReport { return { at: state.at, playing: state.playing, whole: state.whole, filling: state.filling, fields: stages(state.time).field, rush: state.rush } },
    dispose() { scene.environment = null; for (const one of trash) one.dispose() },
  }
  return api satisfies Place & Record<string, unknown>
}
export type Machine = ReturnType<typeof createMachine> extends Generator<unknown, infer Made> ? Made : never
