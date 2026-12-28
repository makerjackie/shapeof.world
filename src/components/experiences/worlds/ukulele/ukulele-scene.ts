// Three.js scene: one ukulele on a dark table, lit from one side.
//
// Coordinates (metres): origin at the saddle, +x toward the A string, +y up, the nut at z = -SCALE_LENGTH.
// On a wide stage the neck points left; on a tall one it points up. The camera always looks across the strings,
// never along them, so half a string is half as long on the screen too.
import * as THREE from 'three'

import {
  BODY_DEPTH,
  FRET_COUNT,
  R_HOLE,
  SCALE_LENGTH as S,
  STRING_RADIUS,
  Y_BOARD,
  Y_BRIDGE,
  Y_FRET,
  Y_HOLE,
  Y_NUT,
  fretZ,
  fretboardWidth,
  pluckZ,
  stringX,
} from './ukulele-geometry'
import { SLOWER, fingerZ, pluckMode, stringHz } from './ukulele-lesson'
import { UkulelePost } from './ukulele-post'
import { makeEnvironment, rosetteTexture } from './ukulele-textures'
import type { Theme } from './ukulele-theme'
import { makeWood, type Wood } from './ukulele-wood'

const V3 = THREE.Vector3
const PI = Math.PI
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

const NV = 72 // samples along the part of a string that moves
const RING = 8
const MODES = 6
/** Seconds for the drawn swing to fall to a third. */
const RING_OUT = 1.7

/** Half width of the body against distance from the saddle: a concert ukulele, 27 cm long. */
const OUTLINE: ReadonlyArray<readonly [along: number, half: number]> = [
  [-0.084, 0], [-0.0825, 0.03], [-0.076, 0.059], [-0.06, 0.084], [-0.036, 0.0985], [-0.008, 0.1025], [0.02, 0.098],
  [0.046, 0.085], [0.068, 0.0715], [0.09, 0.0645], [0.112, 0.0665], [0.133, 0.0735], [0.151, 0.0762], [0.167, 0.072],
  [0.18, 0.058], [0.187, 0.036], [0.1892, 0.016], [0.1892, 0],
]
/** The area the top's wood covers, metres: across, then from the saddle. */
const TOP = [-0.105, 0.105, -0.09, 0.195] as const

/** What the picture is framed on: all of it, one whole string, or the first frets. */
export type Shot = 'whole' | 'string' | 'neck'
type Cam = { x: number; z: number; scale: number; tilt: number; yaw: number; fov: number; blur: number }
const CAM_KEYS = ['x', 'z', 'scale', 'tilt', 'yaw', 'fov', 'blur'] as const

export type Hold = { s: number; up: number; dx: number }
type Swing = { at: number; vel: number; up: number; hz: number }
type Rig = {
  live: THREE.Mesh
  dead: THREE.Mesh
  blur: THREE.Mesh
  tail: THREE.Mesh
  mat: THREE.MeshPhysicalMaterial
  deadMat: THREE.MeshPhysicalMaterial
  blurMat: THREE.ShaderMaterial
  finger: THREE.Mesh
  fret: number
  swing: Swing | null
  shown: number
  fingerAt: number
  lift: number
  lit: number
  energy: number
}

function plate(shape: THREE.Shape, depth: number, box: readonly [number, number, number, number], bevel = 0): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, curveSegments: 64,
    bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4,
  })
  geo.translate(0, 0, bevel)
  geo.rotateX(-PI / 2) // (x, y, z) -> (x, z, -y)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - box[0]) / (box[1] - box[0]), (-pos.getZ(i) - box[2]) / (box[3] - box[2]))
  return geo
}

/** Move a closed outline inward by `d`, along its own normals. */
function inset(points: ReadonlyArray<THREE.Vector2>, d: number): Array<THREE.Vector2> {
  const n = points.length
  return points.map((p, i) => {
    const a = points[(i + n - 1) % n]
    const b = points[(i + 1) % n]
    const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize()
    return new THREE.Vector2(p.x - t.y * d, p.y + t.x * d)
  })
}

const pathOf = (points: ReadonlyArray<THREE.Vector2>) => new THREE.Path(points.map((p) => p.clone()))

export class UkuleleScene {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.05, 6)
  private post: UkulelePost | null
  private theme!: Theme
  private disposed = false

  private w = 0
  private h = 0
  private pr = 1
  private tall = false
  private shot: Shot = 'whole'
  private cam: Cam = { x: 0, z: -0.2, scale: 0.0005, tilt: 0.3, yaw: 0, fov: 28, blur: 0.5 }
  private vel: Record<(typeof CAM_KEYS)[number], number> = { x: 0, z: 0, scale: 0, tilt: 0, yaw: 0, fov: 0, blur: 0 }
  private snap = true
  private target = new V3()

  private key!: THREE.SpotLight
  private fill!: THREE.HemisphereLight
  private litMaterials: Array<THREE.MeshStandardMaterial> = []
  private envs = new Map<string, THREE.WebGLRenderTarget>()
  private woods: Array<Wood> = []
  private wood: Record<'top' | 'side' | 'board' | 'table', THREE.MeshPhysicalMaterial>
  private frets: Array<THREE.MeshStandardMaterial | null> = [null]
  private fingerMat!: THREE.MeshPhysicalMaterial
  private rigs: Array<Rig> = []
  private focus = [true, true, true, true]
  private hold: Hold | null = null
  private swell = 0
  private shadowFrames = 4
  private ray = new THREE.Raycaster()
  private plane = new THREE.Plane(new V3(0, 1, 0), -0.0075)
  private tmp = new V3()

  constructor(canvas: HTMLCanvasElement, theme: Theme, options: { small?: boolean } = {}) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }))
    r.outputColorSpace = THREE.SRGBColorSpace
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.shadowMap.autoUpdate = false
    this.post = new UkulelePost(r)
    if (!this.post.ok) this.post = null
    if (!this.post) r.toneMapping = THREE.ACESFilmicToneMapping
    this.scene.background = new THREE.Color(theme.bg)
    this.camera.layers.enable(1) // layer 1 = light only, kept out of the depth pass

    const small = options.small === true
    const wood = (spec: Parameters<typeof makeWood>[1]) => {
      const made = makeWood(r, spec)
      this.woods.push(made)
      return made
    }
    const mm = (box: readonly number[]) => ({ size: [(box[1] - box[0]) * 1000, (box[3] - box[2]) * 1000] as const, from: [box[0] * 1000, box[2] * 1000] as const })
    const k = small ? 0.6 : 1
    const px = (a: number, b: number) => [Math.round(a * k), Math.round(b * k)] as const
    const top = wood({ ...mm(TOP), px: px(1536, 2084), dark: 0x6b3310, mid: 0xb86a26, light: 0xe2a050, mirror: true, curl: 0.17, grain: 1.05, seed: 3, pores: 0.7 })
    const side = wood({ size: [120, 480], from: [-60, -90], px: px(512, 1536), dark: 0x32150a, mid: 0x5c2b14, light: 0x7d4422, curl: 0.12, grain: 1, seed: 8, pores: 0.25 })
    const board = wood({ size: [50, 260], from: [-25, 140], px: px(512, 2048), dark: 0x0f0705, mid: 0x21110b, light: 0x371d12, curl: 0, grain: 2.6, seed: 5, pores: 0.22 })
    const table = wood({ size: [900, 900], from: [0, 0], px: px(1024, 1024), dark: 0x0b0603, mid: 0x160c06, light: 0x24140a, curl: 0.04, grain: 0.3, seed: 12, pores: 0 })
    const mat = (w: Wood, o: THREE.MeshPhysicalMaterialParameters) => this.lit(new THREE.MeshPhysicalMaterial({ map: w.map, bumpMap: w.bump, ...o }))
    this.wood = {
      top: mat(top, { roughness: 0.46, bumpScale: 0.6, clearcoat: 1, clearcoatRoughness: 0.13 }),
      side: mat(side, { roughness: 0.42, bumpScale: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      board: mat(board, { roughness: 0.58, bumpScale: 0.4, envMapIntensity: 0.45 }),
      table: mat(table, { roughness: 0.7, bumpScale: 0.12, envMapIntensity: 0.4 }),
    }

    this.buildLight(small)
    this.buildBody()
    this.buildNeck()
    this.buildStrings()
    this.applyTheme(theme)
  }

  private lit<T extends THREE.MeshStandardMaterial>(m: T): T {
    this.litMaterials.push(m)
    return m
  }

  // ---- look --------------------------------------------------------------------------------------
  applyTheme(th: Theme) {
    this.theme = th
    let env = this.envs.get(th.id)
    if (!env) this.envs.set(th.id, (env = makeEnvironment(this.renderer, th.env)))
    this.scene.environment = env.texture
    // r163+ ignores material.envMapIntensity unless the material owns its envMap, so hand it over explicitly.
    this.litMaterials.forEach((m) => {
      m.envMap = env.texture
      m.needsUpdate = true
    })
    ;(this.scene.background as THREE.Color).set(th.bg)
    this.renderer.setClearColor(th.bg, 1)
    if (this.post) {
      this.post.clearColor.set(th.bg)
      Object.assign(this.post.params, { bloom: th.post.bloom, threshold: th.post.threshold, vig: th.post.vig })
      this.post.grade = th.post
    }
    this.fill.color.set(th.hemi[0])
    this.fill.groundColor.set(th.hemi[1])
    this.fill.intensity = th.hemi[2]
    this.key.color.set(th.key[0])
    this.key.intensity = th.key[1]
    this.wood.top.color.set(th.topTint)
    this.wood.side.color.set(th.woodTint)
    this.wood.table.color.set(th.table)
    this.fingerMat.color.set(th.finger)
    this.fingerMat.emissive.set(th.finger)
    this.rigs.forEach((r, i) => {
      r.mat.color.set(th.string)
      r.mat.emissive.set(th.strings[i])
      r.deadMat.color.set(th.string)
      ;(r.blurMat.uniforms.color.value as THREE.Color).set(th.strings[i]).lerp(new THREE.Color(1, 1, 1), 0.35)
    })
    this.frets.forEach((m) => m?.emissive.set(th.fret))
    this.shadowFrames = 4
  }

  private buildLight(small: boolean) {
    this.fill = new THREE.HemisphereLight(0xffffff, 0x000000, 0.2)
    this.scene.add(this.fill)
    // one lamp, low and to the side: it rakes across the grain and lays every string's shadow on the wood
    const key = (this.key = new THREE.SpotLight(0xffffff, 5, 0, 0.31, 0.75, 0))
    key.castShadow = true
    key.shadow.mapSize.setScalar(small ? 2048 : 4096)
    key.shadow.camera.near = 0.6
    key.shadow.camera.far = 2.4
    key.shadow.bias = -0.00012
    key.shadow.normalBias = 0.00012
    key.shadow.radius = 1
    this.scene.add(key, key.target)
  }

  private aimLight() {
    const at = new V3(0, 0, -0.19)
    const from = this.tall ? new V3(-0.66, 0.62, -0.42) : new V3(0.62, 0.62, -0.5)
    this.key.target.position.copy(at)
    this.key.position.copy(from.normalize().multiplyScalar(1.35)).add(at)
    this.shadowFrames = 4
  }

  // ---- the instrument ------------------------------------------------------------------------------
  private add(geo: THREE.BufferGeometry, mat: THREE.Material | Array<THREE.Material>, at?: readonly [number, number, number], cast = true): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat)
    if (at) m.position.set(...at)
    m.castShadow = cast
    m.receiveShadow = true
    this.scene.add(m)
    return m
  }

  private buildBody() {
    const { top, side, board, table } = this.wood
    const half = new THREE.SplineCurve(OUTLINE.map(([y, w]) => new THREE.Vector2(w, y))).getPoints(150).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y))
    // once around, anticlockwise: up the right side, down the left
    const outline = half.concat(half.slice(1, -1).reverse().map((p) => new THREE.Vector2(-p.x, p.y)))
    const hole = new THREE.Path().absarc(0, Y_HOLE, R_HOLE, 0, PI * 2, true)

    const shape = new THREE.Shape(outline)
    shape.holes.push(hole)
    this.add(plate(shape, 0.0032, TOP, 0.0009), top, [0, -0.0032, 0])

    // binding: a dark strip, a hair of cream, then the wood of the top
    const strip = (from: number, to: number, y: number, color: number, rough: number) => {
      const s = new THREE.Shape(inset(outline, from))
      s.holes.push(pathOf(inset(outline, to).reverse()))
      const m = this.lit(new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.13 }))
      const g = new THREE.ShapeGeometry(s, 4)
      g.rotateX(-PI / 2)
      this.add(g, m, [0, y, 0], false)
    }
    strip(0.0009, 0.0026, 0.00005, 0x1d0d07, 0.4)
    strip(0.0026, 0.0031, 0.00006, 0xd9c49a, 0.5)

    // the rosette: a ring laid around the soundhole
    const ring = new THREE.RingGeometry(R_HOLE + 0.0012, R_HOLE + 0.0068, 160, 1)
    const pos = ring.attributes.position
    const uv = ring.attributes.uv
    for (let i = 0; i < pos.count; i++) {
      const row = i < 161 ? 0 : 1
      uv.setXY(i, ((i % 161) / 160) * 3, row)
    }
    ring.rotateX(-PI / 2)
    this.add(ring, this.lit(new THREE.MeshPhysicalMaterial({ map: rosetteTexture(), roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.13 })), [0, 0.00008, -Y_HOLE], false)

    // sides, and an inside deep enough to see the light fall in
    const wall = new THREE.Shape(outline)
    wall.holes.push(pathOf(inset(outline, 0.0022).reverse()))
    this.add(plate(wall, BODY_DEPTH - 0.0034, [-0.1, 0.1, -0.09, 0.39]), side, [0, -BODY_DEPTH, 0])
    const inside = new THREE.MeshStandardMaterial({ color: 0x7a4322, roughness: 0.9, map: side.map })
    this.add(plate(new THREE.Shape(inset(outline, 0.001)), 0.003, [-0.1, 0.1, -0.09, 0.39]), inside, [0, -BODY_DEPTH, 0], false)

    // bridge, saddle
    const block = new THREE.Shape()
    const bw = 0.033, b0 = -0.0135, b1 = 0.0045, br = 0.0035
    block.moveTo(-bw + br, b0).lineTo(bw - br, b0).quadraticCurveTo(bw, b0, bw, b0 + br).lineTo(bw, b1 - br).quadraticCurveTo(bw, b1, bw - br, b1)
      .lineTo(-bw + br, b1).quadraticCurveTo(-bw, b1, -bw, b1 - br).lineTo(-bw, b0 + br).quadraticCurveTo(-bw, b0, -bw + br, b0)
    this.add(plate(block, 0.0072, [-0.04, 0.04, -0.1, 0.1], 0.0014), board, [0, 0, 0])
    const bone = this.lit(new THREE.MeshPhysicalMaterial({ color: 0xcbb68e, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 }))
    const saddle = new THREE.CapsuleGeometry(0.0013, 0.046, 4, 10).rotateZ(PI / 2)
    this.add(saddle, bone, [0, Y_BRIDGE - 0.0017, 0.0006])
    this.add(new THREE.BoxGeometry(0.0475, 0.004, 0.0024), bone, [0, 0.0068, 0.0006])

    const floor = new THREE.PlaneGeometry(4.5, 4.5).rotateX(-PI / 2)
    const fuv = floor.attributes.uv
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 5, fuv.getY(i) * 5)
    this.add(floor, table, [0.03, -BODY_DEPTH - 0.0004, -0.2], false)
  }

  private buildNeck() {
    const { side, board } = this.wood
    const end = 0.1425
    const wN = fretboardWidth(-S) / 2
    const wE = fretboardWidth(-end) / 2
    const taper = (grow: number, from: number, to: number) => {
      const at = (y: number) => wN + ((wE - wN) * (S - y)) / (S - end) + grow
      const s = new THREE.Shape()
      s.moveTo(-at(from), from).lineTo(at(from), from).lineTo(at(to), to).lineTo(-at(to), to).closePath()
      return s
    }
    const uvb = [-0.025, 0.025, 0.14, 0.4] as const
    this.add(plate(taper(0, end, S), 0.0042, uvb, 0.0004), board, [0, Y_BOARD - 0.0042, 0])
    this.add(plate(taper(0.0003, 0.187, S), 0.013, [-0.1, 0.1, -0.09, 0.39], 0.0035), side, [0, Y_BOARD - 0.0042 - 0.013, 0])

    // headstock: a crown shape, a little lower than the board
    const h = new THREE.Shape()
    h.moveTo(-0.0172, S - 0.001).lineTo(0.0172, S - 0.001)
      .bezierCurveTo(0.018, S + 0.012, 0.0275, S + 0.014, 0.027, S + 0.028)
      .bezierCurveTo(0.0262, S + 0.05, 0.03, S + 0.066, 0.0315, S + 0.083)
      .bezierCurveTo(0.026, S + 0.0815, 0.017, S + 0.0815, 0.0125, S + 0.0865)
      .bezierCurveTo(0.008, S + 0.0915, -0.008, S + 0.0915, -0.0125, S + 0.0865)
      .bezierCurveTo(-0.017, S + 0.0815, -0.026, S + 0.0815, -0.0315, S + 0.083)
      .bezierCurveTo(-0.03, S + 0.066, -0.0262, S + 0.05, -0.027, S + 0.028)
      .bezierCurveTo(-0.0275, S + 0.014, -0.018, S + 0.012, -0.0172, S - 0.001)
    const yHead = 0.0006
    this.add(plate(h, 0.0105, [-0.1, 0.1, 0, 0.48], 0.0011), side, [0, yHead - 0.0105, 0])

    const metal = this.lit(new THREE.MeshStandardMaterial({ color: 0xe8d9b8, metalness: 1, roughness: 0.26 }))
    const pearl = this.lit(new THREE.MeshPhysicalMaterial({ color: 0xe6dcc6, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 }))
    PEGS.forEach(([x, y]) => {
      this.add(new THREE.CylinderGeometry(0.0046, 0.0049, 0.0012, 28), metal, [x, yHead + 0.0006, -y])
      this.add(new THREE.CylinderGeometry(0.0026, 0.0028, 0.0085, 20), metal, [x, yHead + 0.0042, -y])
      const out = Math.sign(x)
      const stem = this.add(new THREE.CylinderGeometry(0.0013, 0.0013, 0.014, 10), metal, [out * 0.0335, yHead - 0.0055, -y])
      stem.rotation.z = PI / 2
      const knob = this.add(new THREE.SphereGeometry(0.0062, 24, 16), pearl, [out * 0.0425, yHead - 0.0055, -y])
      knob.scale.set(0.72, 0.5, 1)
    })

    const bone = this.lit(new THREE.MeshPhysicalMaterial({ color: 0xc4ad84, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.25 }))
    this.add(new THREE.BoxGeometry(wN * 2, 0.0052, 0.0034), bone, [0, Y_NUT - 0.0029, -S - 0.0016])

    for (let n = 1; n <= FRET_COUNT; n++) {
      const z = fretZ(n)
      const mat = this.lit(new THREE.MeshStandardMaterial({ color: 0xf0e8d8, roughness: 0.24, metalness: 1, emissiveIntensity: 0 }))
      const wire = this.add(new THREE.CylinderGeometry(0.00062, 0.00062, fretboardWidth(z) - 0.0006, 12), mat, [0, Y_FRET - 0.00062, z])
      wire.rotation.z = PI / 2
      this.frets.push(mat)
    }
    const dot = (n: number, x: number) => this.add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.0004, 32), pearl, [x, Y_BOARD + 0.00005, (fretZ(n - 1) + fretZ(n)) / 2], false)
    ;[5, 7, 10, 15].forEach((n) => dot(n, 0))
    dot(12, -0.0098)
    dot(12, 0.0098)
  }

  private buildStrings() {
    const tube: Array<number> = []
    for (let k = 0; k < NV - 1; k++) for (let j = 0; j < RING; j++) {
      const a = k * RING + j, b = k * RING + ((j + 1) % RING), c = a + RING, d = b + RING
      tube.push(a, b, c, b, d, c)
    }
    const band: Array<number> = []
    for (let k = 0; k < NV - 1; k++) band.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2)
    this.fingerMat = this.lit(new THREE.MeshPhysicalMaterial({ roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, emissiveIntensity: 0.1 }))
    const tip = new THREE.SphereGeometry(1, 36, 24)

    for (let i = 0; i < 4; i++) {
      const nylon = () => this.lit(new THREE.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2, emissiveIntensity: 0 }))
      const mat = nylon()
      const deadMat = nylon()
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NV * RING * 3), 3))
      const normal = new Float32Array(NV * RING * 3)
      for (let k = 0; k < NV; k++) for (let j = 0; j < RING; j++) {
        normal[(k * RING + j) * 3] = Math.cos((j / RING) * PI * 2)
        normal[(k * RING + j) * 3 + 1] = Math.sin((j / RING) * PI * 2)
      }
      geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
      geo.setIndex(tube)
      const live = this.add(geo, mat)
      live.frustumCulled = false
      const rod = new THREE.CylinderGeometry(1, 1, 1, RING, 1, true).rotateX(PI / 2)
      const dead = this.add(rod, deadMat)
      const tail = this.add(rod, deadMat)
      const lead = this.add(rod, deadMat)
      const peg = PEGS[i]
      this.stretch(lead, [stringX(i, -S), Y_NUT, -S - 0.0025], [peg[0] - Math.sign(peg[0]) * 0.0022, 0.0042, -peg[1]], STRING_RADIUS[i])
      this.stretch(tail, [stringX(i, 0), Y_BRIDGE, 0.0008], [stringX(i, 0), 0.0066, 0.0085], STRING_RADIUS[i])

      // what the eye makes of a string that moves too fast: a spindle, thin in the middle and dense at the edges
      const flat = new THREE.BufferGeometry()
      const uv = new Float32Array(NV * 2 * 2)
      for (let k = 0; k < NV; k++) for (let e = 0; e < 2; e++) uv.set([k / (NV - 1), e * 2 - 1], (k * 2 + e) * 2)
      flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      flat.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NV * 2 * 3), 3))
      flat.setIndex(band)
      const blurMat = new THREE.ShaderMaterial({
        uniforms: { a: { value: new V3() }, b: { value: new V3() }, amp: { value: 0 }, thick: { value: 0.0004 }, alpha: { value: 0 }, line: { value: 0 }, color: { value: new THREE.Color(1, 0.8, 0.5) } },
        vertexShader: `uniform vec3 a, b; uniform float amp, thick; varying float vX, vA; void main(){
          float w = amp * pow(max(0., sin(3.14159265 * uv.x)), .92); vA = w / (w + thick * 3.); vX = uv.y;
          vec3 p = mix(a, b, uv.x) + vec3(uv.y * (w + thick), 0., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: `uniform vec3 color; uniform float alpha, line; varying float vX, vA; void main(){
          float x = abs(vX), e = min(.5, fwidth(vX) * 1.2);
          float dense = .17 + .7 * pow(x, 5.);
          float rim = smoothstep(1. - e * 2.4, 1. - e * 1.1, x) * line;
          gl_FragColor = vec4(color, alpha * vA * max(dense, rim) * (1. - smoothstep(1. - e, 1., x))); }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      })
      const blur = new THREE.Mesh(flat, blurMat)
      blur.frustumCulled = false
      blur.layers.set(1)
      this.scene.add(blur)

      const finger = this.add(tip, this.fingerMat)
      finger.visible = false
      this.rigs.push({ live, dead, tail, blur, mat, deadMat, blurMat, finger, fret: 0, swing: null, shown: -1, fingerAt: fingerZ(0), lift: 1, lit: 1, energy: 0 })
    }
  }

  private stretch(m: THREE.Mesh, a: readonly [number, number, number], b: readonly [number, number, number], r: number) {
    const d = this.tmp.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    m.quaternion.setFromUnitVectors(new V3(0, 0, 1), d.divideScalar(len))
    m.scale.set(r, r, len)
  }

  // ---- what happens to it ---------------------------------------------------------------------------
  /** Put a finger on string `s` at fret `f`, or take it off with 0. */
  setFret(s: number, f: number) {
    this.rigs[s].fret = clamp(Math.round(f), 0, FRET_COUNT)
  }

  /** Let string `s` go: `at` is the scene clock in seconds, `up` where along the live part it was pulled. */
  pluck(s: number, vel: number, at: number, up?: number) {
    const r = this.rigs[s]
    const f = r.fret
    r.swing = { at, vel, hz: stringHz(s, f), up: clamp(up ?? 1 - pluckZ(f) / (f > 0 ? fretZ(f) : -S), 0.1, 0.9) }
  }

  still() {
    this.rigs.forEach((r) => {
      r.swing = null
    })
  }

  /** The lamp comes up for a moment. */
  brighten() {
    this.swell = 1
  }

  /** The strings that matter now; the others go dark. */
  setFocus(on: ReadonlyArray<number>) {
    this.focus = [0, 1, 2, 3].map((s) => on.includes(s))
  }

  /** A string held aside by the visitor, before it is let go. */
  setHold(hold: Hold | null) {
    this.hold = hold
  }

  // ---- framing -------------------------------------------------------------------------------------
  setShot(shot: Shot) {
    this.shot = shot
  }

  snapCamera() {
    this.snap = true
  }

  resize(w: number, h: number, pixelRatio: number) {
    const tall = w < h * 0.9
    if (tall !== this.tall || !this.w) {
      this.tall = tall
      this.snap = true
      this.aimLight()
    }
    this.w = w
    this.h = h
    this.pr = pixelRatio
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.post?.resize(Math.round(w * pixelRatio), Math.round(h * pixelRatio))
  }

  get upright() {
    return this.tall
  }

  /** Where the camera has to be so that a stretch of the instrument lands on a stretch of the screen. */
  private frame(): Cam {
    const { w, h, tall, shot } = this
    const low = h < 511
    const place = (z0: number, z1: number, a: number, b: number, across: number, least: number, rest: Omit<Cam, 'x' | 'z' | 'scale'>): Cam => {
      const scale = Math.max((z1 - z0) / (b - a), least)
      const mid = (tall ? h : w) / 2
      // a stage too flat for the width keeps the far end where it is and lets the near end move in
      const z = z1 + (mid - b) * scale
      return { scale, z, x: tall ? (w / 2 - across) * scale : (across - h / 2) * scale, ...rest }
    }
    if (tall) {
      const head = h < 700 ? 168 : 196
      if (shot === 'whole') return place(-0.47, 0.012, h * (h < 700 ? 0.33 : 0.25), h * (h < 700 ? 0.83 : 0.825), w / 2, 0, { tilt: 0.42, yaw: 0, fov: 34, blur: 0.8 })
      if (shot === 'string') return place(-0.392, 0.01, head, h - (h < 700 ? 118 : 146), w / 2, 0, { tilt: 0, yaw: -0.12, fov: 28, blur: 0.35 })
      const scale = clamp(0.078 / (h - head - 256), 0.000205, 0.00026)
      return { scale, z: -0.3985 + (h / 2 - head - 4) * scale, x: 0, tilt: 0, yaw: -0.14, fov: 28, blur: 0.4 }
    }
    const side = Math.max(18, w * 0.042)
    if (shot === 'whole') return place(-0.478, 0.09, side, w - side * 0.8, h * (low ? 0.57 : 0.585), 0.205 / (h * (low ? 0.86 : 0.68)), { tilt: 0.4, yaw: -0.1, fov: 30, blur: 0.8 })
    if (shot === 'string') return place(-0.398, 0.036, side, w - side, h * (low ? 0.51 : 0.475), 0.205 / (h * 1.02), { tilt: 0.2, yaw: 0, fov: 28, blur: 0.35 })
    return place(-0.3955, -0.165, 0, w, h * (low ? 0.53 : 0.48), 0.036 / (h * (low ? 0.36 : 0.27)), { tilt: 0.2, yaw: 0, fov: 28, blur: 0.4 })
  }

  private moveCamera(dt: number, calm: boolean) {
    const to = this.frame()
    const c = this.cam
    // critically damped: settles in about 1.2 s and can be turned round at any moment
    const om = 4.6
    const ex = Math.exp(-om * dt)
    for (const key of CAM_KEYS) {
      if (this.snap || calm) {
        c[key] = to[key]
        this.vel[key] = 0
        continue
      }
      const d = c[key] - to[key]
      const step = (this.vel[key] + om * d) * dt
      this.vel[key] = (this.vel[key] - om * step) * ex
      c[key] = to[key] + (d + step) * ex
    }
    this.snap = false
    const cam = this.camera
    const dist = (c.scale * this.h) / (2 * Math.tan((c.fov * PI) / 360))
    const t = this.target.set(c.x, 0.006, c.z)
    const lift = Math.cos(c.tilt) * Math.cos(c.yaw)
    // down the screen by `tilt`, to the right by `yaw`
    const down = Math.sin(c.tilt)
    const right = Math.sin(c.yaw)
    if (this.tall) cam.position.set(right * dist, lift * dist, down * dist)
    else cam.position.set(-down * dist, lift * dist, right * dist)
    cam.position.add(t)
    if (this.tall) cam.up.set(0, 0, -1)
    else cam.up.set(1, 0, 0)
    cam.fov = c.fov
    cam.lookAt(t)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  /** Stage pixels of a point on the instrument. */
  project(x: number, y: number, z: number): [number, number] {
    const v = this.tmp.set(x, y, z).project(this.camera)
    return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h]
  }

  /** The point at string height under a stage pixel. */
  pick(px: number, py: number): { x: number; z: number } | null {
    this.ray.setFromCamera(new THREE.Vector2((px / this.w) * 2 - 1, 1 - (py / this.h) * 2), this.camera)
    const hit = this.ray.ray.intersectPlane(this.plane, new V3())
    return hit && { x: hit.x, z: hit.z }
  }

  /** Metres per stage pixel at the strings. */
  get scale() {
    return this.cam.scale
  }

  fingerPoint(s: number): [number, number] {
    const r = this.rigs[s]
    return this.project(stringX(s, r.fingerAt), 0.006, r.fingerAt)
  }

  // ---- drawing -------------------------------------------------------------------------------------
  private drawString(i: number, now: number, dt: number, calm: boolean): boolean {
    const r = this.rigs[i]
    const f = r.fret
    const zB = f > 0 ? fretZ(f) : -S
    const thin = STRING_RADIUS[i]
    // never thinner than the screen can show, and the one that matters a little stouter
    const rad = Math.max(thin, this.cam.scale * (alone && this.focus[i] ? 1.25 : 0.7))
    const Bx = stringX(i, zB)
    const By = f > 0 ? Y_FRET + rad : Y_NUT
    const Cx = stringX(i, 0)
    const alone = this.focus.filter(Boolean).length === 1

    const swing = r.swing
    const age = swing ? Math.max(0, now - swing.at) : 99
    const fade = swing ? Math.exp(-age / RING_OUT) : 0
    if (swing && fade < 0.006) r.swing = null
    r.energy = fade * (swing?.vel ?? 0)
    r.lit += ((this.focus[i] ? 1 : 0) - r.lit) * (calm ? 1 : 1 - Math.exp(-dt * 9))

    // big enough to see, small enough to stay off the next string
    const size = Math.min((this.shot === 'whole' ? 14 : this.shot === 'neck' ? 24 : 26) * this.cam.scale, alone ? 0.0088 : 0.0052)
    const amp = swing ? size * (0.45 + 0.55 * swing.vel) : 0
    const held = this.hold?.s === i ? this.hold : null
    const moving = !calm && swing !== null && !held
    const a: Array<number> = []
    if (moving && swing) {
      for (let n = 1; n <= MODES; n++) {
        // overtones die first, so the shape softens into one long bow
        const dec = Math.exp((-age / RING_OUT) * (1 + 1.6 * (n - 1)))
        a.push(pluckMode(n, swing.up) * dec * Math.cos((2 * PI * swing.hz * n * age) / SLOWER))
      }
    }
    const dir = i < 2 ? 1 : -1
    const p = (r.live.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute
    const arr = p.array as Float32Array
    for (let k = 0; k < NV; k++) {
      const u = k / (NV - 1)
      let dx = 0
      if (held) dx = held.dx * (u < held.up ? u / held.up : (1 - u) / (1 - held.up))
      else for (let n = 0; n < a.length; n++) dx += dir * amp * a[n] * Math.sin((n + 1) * PI * u)
      const x = Bx + (Cx - Bx) * u + dx
      const y = By + (Y_BRIDGE - By) * u
      const z = zB * (1 - u)
      for (let j = 0; j < RING; j++) {
        const o = (k * RING + j) * 3
        arr[o] = x + Math.cos((j / RING) * PI * 2) * rad
        arr[o + 1] = y + Math.sin((j / RING) * PI * 2) * rad
        arr[o + 2] = z
      }
    }
    p.needsUpdate = true

    r.dead.visible = f > 0
    if (f > 0) this.stretch(r.dead, [stringX(i, -S), Y_NUT, -S - 0.002], [Bx, By, zB], rad)

    const u = r.blurMat.uniforms
    u.a.value.set(Bx, By, zB)
    u.b.value.set(Cx, Y_BRIDGE, 0)
    u.thick.value = rad
    // with motion off the outline of the swing stays, still, for as long as the string is the one being looked at
    const rest = calm && (alone ? this.focus[i] : fade > 0.02)
    u.amp.value = rest ? size : amp * fade
    u.alpha.value = held ? 0 : rest ? 0.95 : Math.min(1, age / 0.05 + 0.4) * (0.5 + 0.5 * fade)
    u.line.value = rest ? 0.8 : 0
    r.blur.visible = !held && u.amp.value > this.cam.scale * 0.6

    const glow = r.lit * ((alone ? 0.55 : 0.1) + 1.5 * r.energy) + (held ? 0.5 : 0)
    r.mat.emissiveIntensity = glow
    r.mat.color.set(this.theme.string).multiplyScalar(0.3 + 0.7 * r.lit)
    r.deadMat.color.set(this.theme.string).multiplyScalar(0.3 + 0.2 * r.lit)

    // the fingertip: comes down behind the fret, or lifts away
    const goal = fingerZ(f > 0 ? f : Math.max(1, r.shown))
    r.fingerAt = calm || r.lift > 0.95 ? goal : r.fingerAt + (goal - r.fingerAt) * (1 - Math.exp(-dt * 34))
    r.lift += ((f > 0 ? 0 : 1) - r.lift) * (calm ? 1 : 1 - Math.exp(-dt * 16))
    if (f > 0) r.shown = f
    const tip = r.finger
    tip.visible = r.lift < 0.94
    if (tip.visible) {
      // side by side on a chord they may touch, not overlap
      const big = Math.min(Math.max(0.0046, 9.5 * this.cam.scale), alone ? 1 : 0.0056) * (1 - 0.35 * r.lift)
      tip.scale.set(big, big * 0.62, big * 1.12)
      tip.position.set(stringX(i, r.fingerAt), Y_FRET + big * 0.5 + 0.02 * r.lift, r.fingerAt)
    }
    return moving || held !== null || (tip.visible && (r.lift > 0.01 || Math.abs(r.fingerAt - goal) > 1e-5))
  }

  render(now: number, dtIn: number, calm: boolean) {
    if (this.disposed || !this.w) return
    const dt = clamp(dtIn, 0, 0.1)
    this.moveCamera(dt, calm)
    let moving = false
    for (let i = 0; i < 4; i++) moving = this.drawString(i, now, dt, calm) || moving
    for (let n = 1; n <= FRET_COUNT; n++) {
      const on = this.rigs.some((r) => r.fret === n)
      const m = this.frets[n]!
      m.emissiveIntensity += ((on ? 0.9 : 0) - m.emissiveIntensity) * (calm ? 1 : 1 - Math.exp(-dt * 14))
    }
    this.swell *= Math.exp(-dt / 0.9)
    this.key.intensity = this.theme.key[1] * (1 + (calm ? 0 : 0.45 * this.swell))
    if (moving || this.shadowFrames > 0) {
      this.renderer.shadowMap.needsUpdate = true
      this.shadowFrames = moving ? 2 : this.shadowFrames - 1
    }
    if (this.post) {
      this.post.params.focus = this.camera.position.distanceTo(this.target)
      this.post.params.strength = this.cam.blur
      this.post.render(this.scene, this.camera, 0)
    } else this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    const textures = new Set<THREE.Texture>()
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      mesh.geometry?.dispose()
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
      mats.forEach((m) => {
        Object.values(m).forEach((v) => {
          if (v instanceof THREE.Texture) textures.add(v)
        })
        m.dispose()
      })
    })
    textures.forEach((t) => t.dispose())
    this.woods.forEach((w) => w.dispose())
    this.envs.forEach((rt) => rt.dispose())
    this.envs.clear()
    this.key.shadow.map?.dispose()
    this.post?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

/** Tuning posts, one per string from G to A: across, then distance from the saddle. */
const PEGS: ReadonlyArray<readonly [number, number]> = [[-0.0165, S + 0.03], [-0.0175, S + 0.063], [0.0175, S + 0.063], [0.0165, S + 0.03]]
