/** The scene: grows the forest once, then only moves the camera, the wind and the warmth. */
import * as THREE from 'three'
import { FOOT } from '../model'
import { Album } from './bake'
import * as glsl from './shaders'
import { pose, type Shot, type V } from './camera'
import { CENTRE, crest, heightAt, LAKE, LOOKOUT, noise, noisePicture, outlook, random, reach, smooth, sunlit } from './terrain'
import { grow, growLow, LOW, SPECIES, TIP, VARIANTS } from './trees'

/** The height the treeline is looked at from. */
export const LINE = 1975
const RAD = Math.PI / 180, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
const SUN_AT = { turn: 9 * RAD, up: 21 * RAD }
const SUN: V = [Math.sin(SUN_AT.turn) * Math.cos(SUN_AT.up), Math.sin(SUN_AT.up), -Math.cos(SUN_AT.turn) * Math.cos(SUN_AT.up)]
/** The sun as a tree sees it when the camera looks at that tree on the way up. */
const SIDE: V = [-.5, .36, -.79]
const REGION = { x: -4200, z: -9200, w: 13400, d: 14200 }
/** How far out from the lake's centre the finer mesh of the crater reaches. */
const PIT = 1330, MIDDLE = { uMiddle: { value: new THREE.Vector3(CENTRE.x, CENTRE.z, CENTRE.squash) } }
/** The land, lowered under the finely modelled ground at the top. */
const sunk = (x: number, z: number) => heightAt(x, z) - 3 * (1 - smooth(60, 88, outlook(x, z).r))

const PAINT = {
  linden: { dark: [.062, .112, .02], light: [.092, .175, .032], through: [.17, .33, .04] },
  oak: { dark: [.05, .085, .018], light: [.088, .135, .026], through: [.14, .25, .035] },
  birch: { dark: [.085, .145, .03], light: [.13, .205, .045], through: [.22, .37, .06] },
  pine: { dark: [.024, .05, .028], light: [.05, .088, .045], through: [.085, .125, .04] },
  spruce: { dark: [.016, .035, .021], light: [.036, .066, .034], through: [.055, .085, .028] },
  fir: { dark: [.018, .042, .03], light: [.042, .08, .052], through: [.055, .095, .045] },
  larch: { dark: [.075, .125, .032], light: [.11, .19, .05], through: [.21, .35, .07] },
  erman: { dark: [.08, .135, .028], light: [.112, .19, .045], through: [.21, .36, .055] },
  dwarf: { dark: [.07, .125, .028], light: [.105, .18, .045], through: [.2, .34, .055] },
} as const
const LOW_PAINT = {
  fern: { dark: [.06, .115, .02], light: [.1, .18, .03], through: [.17, .3, .04] },
  shrub: { dark: [.05, .095, .02], light: [.08, .15, .03], through: [.15, .27, .04] },
  sedge: { dark: [.1, .125, .035], light: [.16, .175, .065], through: [.26, .28, .09] },
  rhododendron: { dark: [.03, .062, .02], light: [.065, .11, .032], through: [.13, .19, .03], flower: [.84, .79, .46] },
  dryas: { dark: [.05, .085, .03], light: [.09, .13, .045], through: [.16, .22, .05], flower: [.9, .9, .84] },
  poppy: { dark: [.06, .1, .035], light: [.1, .15, .05], through: [.18, .25, .05], flower: [.88, .76, .22] },
  bilberry: { dark: [.055, .085, .035], light: [.115, .12, .05], through: [.23, .22, .06] },
  cushion: { dark: [.05, .085, .03], light: [.09, .13, .04], through: [.16, .22, .05], flower: [.72, .24, .48] },
} as const

export type Reading = { height: number; warming: number }

/** Metres of the layers of cloud above the lowest one. */
const LAYERS = [0, 26, 54, 84]

export class Mountain {
  readonly renderer: THREE.WebGLRenderer
  /** Where the hand has put things; the picture follows. */
  readonly goal = { height: FOOT, warming: 0, turn: 0, tilt: 0 }
  readonly now = { height: FOOT, warming: 0, turn: 0, tilt: 0, away: 0, foot: 1 }
  still = false
  onReading?: (reading: Reading) => void
  private shot: Shot = 'foot'
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(40, 1, .6, 30000)
  private readonly uniforms = {
    uSun: { value: new THREE.Vector3(...SUN) }, uSunCol: { value: new THREE.Color(3.35, 2.75, 2) }, uSkyCol: { value: new THREE.Color(.72, .92, 1.08) },
    uHazeCool: { value: new THREE.Color(.47, .62, .68) }, uHazeWarm: { value: new THREE.Color(1.0, .80, .53) }, uZenith: { value: new THREE.Color(.17, .36, .56) },
    uAir: { value: new THREE.Vector4(.00003, .00018, 420, 0) }, uTime: { value: 0 }, uWind: { value: .4 }, uWarm: { value: 0 }, uMist: { value: 1 }, uUnder: { value: 0 }, uNoise: { value: null as THREE.Texture | null },
  }
  private readonly small: boolean
  private readonly mist: THREE.Mesh[] = []
  private album?: Album
  private lowAlbum?: Album
  private picture!: THREE.WebGLRenderTarget
  private beams!: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private readonly flat = new THREE.Scene()
  private readonly plate = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)))
  private readonly beam: THREE.ShaderMaterial
  private readonly last: THREE.ShaderMaterial
  private ratio = 1
  private size = [1, 1]
  private slow = 0
  private seen = 0
  private gone = false
  private ready = false

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.info.autoReset = false
    this.small = Math.min(window.innerWidth, window.innerHeight) < 560
    const flat = { depthTest: false, depthWrite: false, vertexShader: glsl.flat }
    this.beam = new THREE.ShaderMaterial({ ...flat, fragmentShader: glsl.beamFragment, uniforms: { uPicture: { value: null }, uSource: { value: new THREE.Vector3() }, uFirst: { value: 1 } } })
    this.last = new THREE.ShaderMaterial({ ...flat, fragmentShader: glsl.lastFragment, uniforms: { uPicture: { value: null }, uBeams: { value: null }, uBeam: { value: .5 }, uAspect: { value: 1 } } })
    this.plate.frustumCulled = false; this.flat.add(this.plate)
  }

  private material(vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) {
    return new THREE.ShaderMaterial({ vertexShader, fragmentShader, ...more, uniforms: { ...this.uniforms, ...more.uniforms } })
  }

  /** Builds everything in short slices, so the page keeps answering. */
  async build() {
    const pause = () => new Promise<void>(done => setTimeout(done, 0)), { small, scene } = this
    this.resize()
    const { size, picture } = noisePicture(), grain = new THREE.DataTexture(Uint16Array.from(picture, v => THREE.DataUtils.toHalfFloat(v)), size, size, THREE.RGFormat, THREE.HalfFloatType)
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.magFilter = grain.minFilter = THREE.LinearFilter; grain.needsUpdate = true; this.uniforms.uNoise.value = grain
    // All species stand side by side in one picture, and some phones and tablets take none wider than 4096.
    const w = Math.min(small ? 256 : 512, Math.floor(this.renderer.capabilities.maxTextureSize / SPECIES.length / 16) * 16), h = w * 1.5
    const album = this.album = new Album(this.renderer, SPECIES.length, VARIANTS, w, h, SIDE)
    for (const [column, species] of SPECIES.entries()) for (let row = 0; row < VARIANTS; row++) {
      album.add(grow(species, row, small ? .7 : 1, SIDE), column, row, PAINT[species]); await pause(); if (this.gone) return
    }
    album.finish()
    const low = this.lowAlbum = new Album(this.renderer, LOW.length, 1, small ? 192 : 288, small ? 288 : 432, SIDE)
    for (const [column, kind] of LOW.entries()) { low.add(growLow(kind, small ? .8 : 1, SIDE), column, 0, LOW_PAINT[kind], TIP); await pause(); if (this.gone) return }
    low.finish()

    this.ground(); await pause(); if (this.gone) return
    this.heights(); await pause(); if (this.gone) return
    const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 24, 16), this.material(glsl.skyVertex, glsl.skyFragment, { side: THREE.BackSide, depthWrite: false }))
    sky.frustumCulled = false; sky.renderOrder = 5; sky.onBeforeRender = () => {}; this.sky = sky; scene.add(sky)
    const lake = new THREE.Mesh(new THREE.CircleGeometry(1050, 48).rotateX(-Math.PI / 2).scale(1, 1, 1 / CENTRE.squash), this.material(glsl.cloudVertex, glsl.lakeFragment, { uniforms: MIDDLE }))
    lake.position.set(CENTRE.x, LAKE, CENTRE.z); scene.add(lake)
    this.forest(); await pause(); if (this.gone) return
    this.meadow(); await pause(); if (this.gone) return
    this.crater(); await pause(); if (this.gone) return
    this.lookout(); await pause(); if (this.gone) return
    for (const [i, y] of LAYERS.entries()) {
      if (small && i === 3) continue
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000).rotateX(-Math.PI / 2), this.material(glsl.cloudVertex, glsl.cloudFragment, { transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uHeights: { value: this.field }, uRegion: { value: new THREE.Vector4(REGION.x, REGION.z, REGION.w, REGION.d) }, uLayer: { value: i / 3 } } }))
      mist.position.y = 1130 + y; mist.renderOrder = 10 + i; this.mist.push(mist); scene.add(mist)
    }
    this.ready = true; this.resize()
  }
  private sky?: THREE.Mesh
  private field!: THREE.DataTexture

  /** The land, finest along the crest the visitor climbs. */
  private ground() {
    const nx = this.small ? 330 : 560, nz = this.small ? 190 : 300, points = new Float32Array(nx * nz * 3), sun = new Float32Array(nx * nz), index = new Uint32Array((nx - 1) * (nz - 1) * 6)
    const xs = Array.from({ length: nx }, (_, i) => { const t = i / (nx - 1); return t < .1 ? mix(-4200, -400, t / .1) : t < .84 ? mix(-400, 4700, (t - .1) / .74) : mix(4700, 9000, (t - .84) / .16) })
    for (let j = 0; j < nz; j++) {
      const t = j / (nz - 1) * 2 - 1, a = Math.abs(t), out = t < 0 ? -(260 * a + 8600 * a ** 3.1) : 260 * a + 4300 * a ** 3.1
      for (let i = 0; i < nx; i++) {
        const x = xs[i], z = crest(clamp(x, -900, 4150)).z + out, k = j * nx + i
        points[k * 3] = x; points[k * 3 + 1] = sunk(x, z); points[k * 3 + 2] = z
      }
    }
    // The crater has a finer mesh of its own.
    const inside = (k: number) => Math.hypot(points[k * 3] - CENTRE.x, (points[k * 3 + 2] - CENTRE.z) * CENTRE.squash) < PIT - 45
    for (let j = 0, k = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, c = a + nx; if (inside(a) && inside(a + 1) && inside(c) && inside(c + 1)) continue; index[k++] = a; index[k++] = c; index[k++] = a + 1; index[k++] = a + 1; index[k++] = c; index[k++] = c + 1 }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3)); geometry.setIndex(new THREE.BufferAttribute(index, 1)); geometry.computeVertexNormals()
    this.coarse = this.sample()
    for (let k = 0; k < nx * nz; k++) sun[k] = sunlit(this.coarse, points[k * 3], points[k * 3 + 1], points[k * 3 + 2], SUN)
    geometry.setAttribute('aSun', new THREE.BufferAttribute(sun, 1))
    const land = new THREE.Mesh(geometry, this.soil = this.material(glsl.groundVertex, glsl.groundFragment, { uniforms: MIDDLE })); land.frustumCulled = false; land.renderOrder = 2; this.scene.add(land)
  }
  private soil!: THREE.ShaderMaterial
  /** A ring of land: `rows` circles of `across` points, joined up. */
  private ring(across: number, rows: number, at: (turn: number, out: number) => V, sun: (p: V) => number, material: THREE.Material, bank?: (p: V) => number) {
    const n = across * rows, points = new Float32Array(n * 3), light = new Float32Array(n), index = new Uint32Array((across - 1) * (rows - 1) * 6), snow = bank && new Float32Array(n)
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < across; i++, k++) { const p = at(i / (across - 1), j / (rows - 1)); points.set(p, k * 3); light[k] = sun(p); if (snow && bank) snow[k] = bank(p) }
    for (let j = 0, q = 0; j < rows - 1; j++) for (let i = 0; i < across - 1; i++) { const k = j * across + i; for (const v of [k, k + 1, k + across, k + across, k + 1, k + across + 1]) index[q++] = v }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3)); geometry.setIndex(new THREE.BufferAttribute(index, 1)); geometry.computeVertexNormals()
    geometry.setAttribute('aSun', new THREE.BufferAttribute(light, 1)); if (snow) geometry.setAttribute('aBank', new THREE.BufferAttribute(snow, 1))
    const mesh = new THREE.Mesh(geometry, material); mesh.renderOrder = 2; this.scene.add(mesh)
    return mesh
  }
  /** The walls around the lake. */
  private crater() {
    const { small, coarse } = this
    this.ring(small ? 340 : 620, small ? 44 : 76, (t, out) => { const a = t * Math.PI * 2, d = mix(690, PIT, out), x = CENTRE.x + Math.cos(a) * d, z = CENTRE.z + Math.sin(a) * d / CENTRE.squash; return [x, sunk(x, z), z] }, p => sunlit(coarse, p[0], p[1], p[2], SUN), this.soil)
  }
  /** The last few steps, modelled finely: low mounds, a drift of old snow, stones that throw shadows, and what flowers here. */
  private lookout() {
    const { small, coarse } = this, rand = random(21), to = (f: number, g: number): [number, number] => [LOOKOUT.x + LOOKOUT.fx * f - LOOKOUT.fz * g, LOOKOUT.z + LOOKOUT.fz * f + LOOKOUT.fx * g]
    /** Metres of snow on the ground, below zero where there is none. */
    const bank = (f: number, g: number) => {
      const q = (g - 5.2 - .42 * f - 1.1 * Math.sin(f * .5 + 1)) / (2.3 + .13 * Math.max(0, f)), ragged = (noise(f / 2.7 + 3, g / 2.7) - .5) * .5 + (noise(f / .9, g / .9 + 8) - .5) * .12
      return Math.min(.55, Math.max(.5 * (1 - q * q) + ragged, (noise(f / 5 + 31, g / 5) - .8) * 1.5 + ragged * .4))
    }
    const level = (x: number, z: number) => {
      const { r, f, g } = outlook(x, z), near = 1 - smooth(45, 95, r)
      return heightAt(x, z) + near * ((noise(x / 2.6, z / 2.6) - .5) * .36 + (noise(x / .8 + 5, z / .8) - .5) * .12 + Math.max(0, bank(f, g)))
    }
    const stones: number[] = [], solid: number[][] = []
    const stone = (f: number, g: number, size: number) => { const [x, z] = to(f, g), y = level(x, z); stones.push(x, y + size * .12, z, size, rand(), rand(), rand(), 1); solid.push([x, y + size * .3, z, size * .8]) }
    for (const [f, g, size] of [[8.6, -5.6, .95], [9.6, -7.2, .6], [7.1, -4.3, .28], [12.4, 6.4, .7], [5.2, 2.2, .2], [6.3, 1.2, .34], [4.3, -2.6, .16]]) stone(f, g, size)
    for (let i = 0; i < (small ? 70 : 150); i++) { const f = 2.4 + 24 * rand() ** 1.2, g = (rand() - .5) * (6 + f * 1.7); if (bank(f, g) < .12) stone(f, g, .035 + .5 * rand() ** 5) }
    // Shade from the ground's own mounds, then from the stones.
    const light = (x: number, y: number, z: number) => {
      const { r } = outlook(x, z); let sun = 1
      if (r < 40) for (let i = 0, t = .28; i < 8; i++, t *= 1.6) sun = Math.min(sun, clamp(.55 + (y + .02 + SUN[1] * t - level(x + SUN[0] * t, z + SUN[2] * t)) / (.02 + t * .1), 0, 1))
      if (r < 32 && sun > 0) for (const s of solid) { const a = s[0] - x, b = s[1] - y, c = s[2] - z, t = a * SUN[0] + b * SUN[1] + c * SUN[2]; if (t > 0 && t < 6) sun = Math.min(sun, smooth(s[3] * .72, s[3] * 1.08, Math.sqrt(Math.max(0, a * a + b * b + c * c - t * t)))) }
      const far = smooth(40, 90, r); return far > 0 ? mix(sun, sunlit(coarse, x, y, z, SUN), far) : sun
    }
    this.ring(small ? 170 : 300, small ? 96 : 170, (t, out) => {
      const turn = LOOKOUT.turn * RAD + Math.PI * Math.sign(t - .5) * Math.abs(t * 2 - 1) ** 1.6, r = .5 * 224 ** out, x = LOOKOUT.x + Math.sin(turn) * r, z = LOOKOUT.z - Math.cos(turn) * r
      return [x, level(x, z), z]
    }, p => light(...p), this.material(glsl.groundVertex, glsl.groundFragment, { defines: { FINE: 1 }, uniforms: { ...MIDDLE, uLook: { value: new THREE.Vector2(LOOKOUT.x, LOOKOUT.z) } } }), p => { const { f, g } = outlook(p[0], p[2]); return bank(f, g) })
    this.boulders(stones)
    const bed: number[] = []
    for (let i = 0; i < (small ? 3000 : 7000); i++) {
      const turn = LOOKOUT.turn * RAD + (rand() - .5) * 2.7, r = 1.7 + 25 * rand() ** 1.5, x = LOOKOUT.x + Math.sin(turn) * r, z = LOOKOUT.z - Math.cos(turn) * r, { f, g } = outlook(x, z)
      if (bank(f, g) > -.03) continue
      const y = level(x, z); bed.push(x, y, z, rand(), rand(), 0, rand(), light(x, y + .06, z), .72 + .6 * rand(), 0)
    }
    const mesh = this.stand(bed, this.low, 1); this.beds.push(mesh); this.scene.add(mesh)
  }
  /** Broken lava, faceted by a few flat cuts. */
  private boulders(list: number[]) {
    const rock = new THREE.IcosahedronGeometry(1, this.small ? 2 : 3), at = rock.getAttribute('position'), rand = random(33), p = new THREE.Vector3()
    const cuts = Array.from({ length: 13 }, () => { const y = rand() * 2 - 1, a = rand() * 6.2832, r = Math.sqrt(1 - y * y); return [new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), mix(.52, .82, rand())] as const })
    for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i); for (const [n, h] of cuts) { const d = p.dot(n) - h; if (d > 0) p.addScaledVector(n, -d) } p.multiplyScalar(1.12 + .05 * Math.sin(p.x * 9 + p.y * 5) * Math.sin(p.z * 8 + 1)); at.setXYZ(i, p.x, p.y, p.z) }
    rock.computeVertexNormals()
    const geometry = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(list), 8); geometry.index = rock.index; geometry.setAttribute('position', at); geometry.setAttribute('normal', rock.getAttribute('normal')); geometry.instanceCount = list.length / 8
    geometry.setAttribute('aRoot', new THREE.InterleavedBufferAttribute(data, 4, 0)); geometry.setAttribute('aDice', new THREE.InterleavedBufferAttribute(data, 4, 4))
    const mesh = new THREE.Mesh(geometry, this.material(glsl.stoneVertex, glsl.stoneFragment)); mesh.frustumCulled = false; mesh.renderOrder = 1; this.scene.add(mesh)
  }
  private coarse!: (x: number, z: number) => number
  private grid!: Float32Array
  /** A quick look-up of heights, for shade and for the clouds. */
  private sample() {
    const n = 320, grid = this.grid = new Float32Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) grid[j * n + i] = heightAt(REGION.x + i / (n - 1) * REGION.w, REGION.z + j / (n - 1) * REGION.d)
    return (x: number, z: number) => {
      const u = clamp((x - REGION.x) / REGION.w, 0, .9999) * (n - 1), v = clamp((z - REGION.z) / REGION.d, 0, .9999) * (n - 1), i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * n + i
      return (grid[k] * (1 - p) + grid[k + 1] * p) * (1 - q) + (grid[k + n] * (1 - p) + grid[k + n + 1] * p) * q
    }
  }
  private heights() {
    const n = Math.sqrt(this.grid.length)
    this.field = new THREE.DataTexture(Uint16Array.from(this.grid, v => THREE.DataUtils.toHalfFloat(v)), n, n, THREE.RedFormat, THREE.HalfFloatType)
    this.field.magFilter = this.field.minFilter = THREE.LinearFilter; this.field.needsUpdate = true
  }

  private quad(count: number) {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); geometry.setIndex([0, 1, 2, 0, 2, 3]); geometry.instanceCount = count
    return geometry
  }

  /** One tree for every place a tree could stand; the shader decides which kind, or none, from height and warmth. */
  private forest() {
    const { small, coarse } = this, rand = random(4), eyes: V[] = [], places: number[][] = []
    for (let h = 700; h <= 2300; h += 40) { const c = crest(reach(h)); eyes.push([c.x, h, c.z]) }
    const looks = [true, false].flatMap(tall => [[pose('foot', FOOT, tall).at, .9, 0], [pose('far', FOOT, tall).at, .8, 120]] as const)
    const rings = small ? [[0, 300, 9.5, 1], [300, 900, 14, 1.15], [900, 2600, 27, 1.5]] : [[0, 360, 7, 1], [360, 1050, 8.6, 1.04], [1050, 3000, 17, 1.3]]
    const chunk = 420, key = (x: number, z: number) => `${Math.floor(x / chunk)},${Math.floor(z / (chunk * 1.6))}`, chunks = new Map<string, number[]>()
    const nearest = (x: number, z: number) => { let d = Infinity; for (const e of eyes) d = Math.min(d, (e[0] - x) ** 2 + (e[2] - z) ** 2); return Math.min(Math.sqrt(d), ...looks.map(([at, k, more]) => Math.hypot(at[0] - x, at[2] - z) * k + more)) }
    for (const [from, to, gap, size] of rings) for (let x = -2600; x < 4300; x += gap) for (let z = -4600; z < 4300; z += gap) {
      const px = x + (rand() - .5) * gap * .95, pz = z + (rand() - .5) * gap * .95, d = nearest(px, pz)
      if (d < from || d >= to) continue
      const path = crest(clamp(px, -900, 4150)).z
      if (Math.abs(pz - path) < 7 && px > -300) continue
      const y = coarse(px, pz); if (y > 2620) continue
      if (d > 240 && coarse(px, pz + 14) - coarse(px, pz - 14) > 6) continue
      places.push([px, heightAt(px, pz), pz, size])
    }
    // Small birches stand closer together.
    for (let i = 0; i < (small ? 5000 : 15000); i++) { const s = reach(mix(1660, 2060, rand())), c = crest(s), z = c.z - 9 - 190 * rand() ** 1.4, x = c.x + (rand() - .5) * 12; places.push([x, heightAt(x, z), z, .92]) }
    // The birches that the third step is about, set out by hand in front of where it looks from.
    const heroes: number[][] = []
    {
      const { at, to } = pose('climb', LINE, false), facing = Math.atan2(to[0] - at[0], at[2] - to[2])
      for (const [far, turn, size] of [[12.5, -11, 1.3], [17, -21, 1.35], [15.5, 3, 1.05], [22, -4, 1.4], [25, -15, 1.3], [27, 6, 1.1], [33, 1, 1.25], [36, -9, 1.3], [44, 5, 1.1], [30, -26, 1.4], [20, -31, 1.3]]) {
        const a = facing + turn * RAD, x = at[0] + Math.sin(a) * far, z = at[2] - Math.cos(a) * far
        heroes.push([x, heightAt(x, z), z, size])
      }
    }
    const field = { uHeights: { value: this.field }, uRegion: { value: new THREE.Vector4(REGION.x, REGION.z, REGION.w, REGION.d) } }
    const album = this.album!, material = this.material(glsl.treeVertex, glsl.treeFragment, {
      side: THREE.DoubleSide, alphaToCoverage: true,
      uniforms: { ...field, uSunMap: { value: album.sun.texture }, uSkyMap: { value: album.sky.texture }, uNear: { value: new THREE.Vector2(9, 17) }, uGrid: { value: new THREE.Vector4(1 / SPECIES.length, 1 / VARIANTS, 1 / album.sun.width, 1 / album.sun.height) } },
    })
    for (const [n, [x, y, z, size]] of [...heroes, ...places].entries()) {
      const open = clamp((y - (coarse(x + 60, z) + coarse(x - 60, z) + coarse(x, z + 60) + coarse(x, z - 60)) / 4) / 11, 0, 1), k = key(x, z)
      let list = chunks.get(k); if (!list) chunks.set(k, list = [])
      if (n < heroes.length) list.push(x, y, z, .3, (n * .37 + .1) % 1, -1, .5, 1, 1, size)
      else list.push(x, y, z, rand(), rand(), rand(), rand(), sunlit(coarse, x, y + 12, z, SUN), open, size)
    }
    for (const list of chunks.values()) this.scene.add(this.stand(list, material, 30))
    this.trees = places.length
  }
  trees = 0
  private readonly beds: THREE.Mesh[] = []
  private low!: THREE.ShaderMaterial
  private stand(list: number[], material: THREE.Material, high: number) {
    const geometry = this.quad(list.length / 10), data = new THREE.InstancedInterleavedBuffer(new Float32Array(list), 10), box = new THREE.Box3()
    for (let i = 0; i < list.length; i += 10) { box.expandByPoint(new THREE.Vector3(list[i], list[i + 1] - 1, list[i + 2])); box.expandByPoint(new THREE.Vector3(list[i], list[i + 1] + high, list[i + 2])) }
    geometry.setAttribute('aRoot', new THREE.InterleavedBufferAttribute(data, 3, 0)); geometry.setAttribute('aDice', new THREE.InterleavedBufferAttribute(data, 4, 3)); geometry.setAttribute('aGround', new THREE.InterleavedBufferAttribute(data, 3, 7))
    box.expandByScalar(12); geometry.boundingBox = box; geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    const mesh = new THREE.Mesh(geometry, material); mesh.renderOrder = 1
    return mesh
  }

  /** Ferns, heath, flowers and stones within reach of the path. */
  private meadow() {
    const { small, coarse } = this, rand = random(9), chunks = new Map<number, number[]>(), stones: number[] = [], total = small ? 80000 : 185000
    // Heights beside the path, looked up instead of worked out again for every plant.
    const along = 1060, across = 34, from = -160, to = 4152, deep = -52, wide = 64, strip = new Float32Array(along * across), line = Array.from({ length: along }, (_, i) => crest(mix(from, to, i / (along - 1))))
    for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) strip[i * across + j] = heightAt(line[i].x, line[i].z + deep + wide * j / (across - 1))
    for (let n = 0; n < total; n++) {
      const u = (rand() < .3 ? .66 + .34 * rand() : rand()) * (along - 1.001), i = Math.floor(u), p = u - i, off = rand() < .86 ? -46 * rand() ** 1.7 : 9 * rand(), v = (off - deep) / wide * (across - 1), j = Math.floor(v), q = v - j, k = i * across + j
      const y = (strip[k] * (1 - q) + strip[k + 1] * q) * (1 - p) + (strip[k + across] * (1 - q) + strip[k + across + 1] * q) * p, x = mix(line[i].x, line[i + 1].x, p), z = mix(line[i].z, line[i + 1].z, p) + off, c = Math.floor(x / 90)
      if (outlook(x, z).r < 31) continue
      let list = chunks.get(c); if (!list) chunks.set(c, list = [])
      list.push(x, y, z, rand(), rand(), rand(), rand(), 0, .7 + .6 * rand(), 0)
      if (y > 1980 && rand() < .008 + .05 * smooth(2150, 2600, y)) stones.push(x, y, z, .1 + 1.2 * rand() ** 4.5, rand(), rand(), rand(), 1)
    }
    for (const list of chunks.values()) { let sun = 1; for (let i = 0; i < list.length; i += 10) { if (i % 80 === 0) sun = sunlit(coarse, list[i], list[i + 1] + 3, list[i + 2], SUN); list[i + 7] = sun } }
    const album = this.lowAlbum!, material = this.low = this.material(glsl.lowVertex, glsl.treeFragment, { side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { uHeights: { value: this.field }, uRegion: { value: new THREE.Vector4(REGION.x, REGION.z, REGION.w, REGION.d) }, uSunMap: { value: album.sun.texture }, uSkyMap: { value: album.sky.texture }, uGrid: { value: new THREE.Vector4(1 / LOW.length, 1, 1 / album.sun.width, 1 / album.sun.height) } } })
    for (const list of chunks.values()) { const bed = this.stand(list, material, 2); this.beds.push(bed); this.scene.add(bed) }
    for (let i = 0; i < stones.length; i += 8) stones[i + 1] += stones[i + 3] * .08
    this.boulders(stones)
  }

  private pose(shot: Shot) { return pose(shot, this.now.height, this.size[0] < this.size[1]) }

  /** Moves to a view. `jump` skips the flight. */
  look(shot: Shot, jump = false) {
    this.shot = shot
    if (jump || this.still) { this.now.away = shot === 'far' ? 1 : 0; this.now.foot = shot === 'foot' ? 1 : 0; Object.assign(this.now, this.goal) }
  }

  resize() {
    const box = this.canvas.getBoundingClientRect(), w = Math.max(1, box.width), h = Math.max(1, box.height)
    this.size = [w, h]
    const most = this.small || Math.min(w, h) < 560 ? 1.6 : 1.5, ratio = Math.min(window.devicePixelRatio || 1, most) * (1 - this.slow * .16)
    this.ratio = Math.max(.7, ratio)
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    const pw = Math.round(w * this.ratio), ph = Math.round(h * this.ratio)
    this.picture?.dispose(); this.beams?.forEach(b => b.dispose())
    this.picture = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: 4 })
    const quarter = () => new THREE.WebGLRenderTarget(Math.ceil(pw / 4), Math.ceil(ph / 4), { type: THREE.HalfFloatType, depthBuffer: false })
    this.beams = [quarter(), quarter()]
    this.camera.aspect = w / h; this.last.uniforms.uAspect.value = w / h
  }

  frame(dt: number) {
    if (!this.ready || this.gone) return
    const { now, goal, uniforms, camera, renderer } = this, ease = (speed: number) => this.still ? 1 : 1 - Math.exp(-dt * speed)
    now.height += (goal.height - now.height) * ease(5); now.warming += (goal.warming - now.warming) * ease(3.4)
    now.turn += (goal.turn - now.turn) * ease(6); now.tilt += (goal.tilt - now.tilt) * ease(6)
    const slide = (v: number, to: number) => this.still ? to : v + clamp(to - v, -dt / 1.5, dt / 1.5)
    now.away = slide(now.away, this.shot === 'far' ? 1 : 0); now.foot = slide(now.foot, this.shot === 'foot' ? 1 : 0)
    if (!this.still) uniforms.uTime.value += dt
    const drift = this.still ? 0 : Math.sin(uniforms.uTime.value * .11)

    const a = this.pose('climb'), f = this.pose('foot'), g = this.pose('far'), kf = smooth(0, 1, now.foot), kg = smooth(0, 1, now.away)
    const blend = (i: number, k: 'at' | 'to') => mix(mix(a[k][i], f[k][i], kf), g[k][i], kg)
    // Aim along directions rather than points: the near and far views look over very different distances.
    const aim = (p: { at: V; to: V }) => new THREE.Vector3(p.to[0] - p.at[0], p.to[1] - p.at[1], p.to[2] - p.at[2]).normalize()
    const dir = aim(a).lerp(aim(f), kf).lerp(aim(g), kg).normalize()
    const turn = now.turn + drift * .012 * (1 + kf), c = Math.cos(turn), s = Math.sin(turn), x = dir.x * c - dir.z * s, z = dir.x * s + dir.z * c
    camera.position.set(blend(0, 'at'), blend(1, 'at'), blend(2, 'at'))
    const floor = heightAt(camera.position.x, camera.position.z) + 2.2; if (camera.position.y < floor) camera.position.y = floor
    camera.fov = mix(mix(a.lens, f.lens, kf), g.lens, kg)
    camera.lookAt(camera.position.x + x, camera.position.y + dir.y + now.tilt, camera.position.z + z)
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    this.sky?.position.copy(camera.position)

    const eye = camera.position.y
    uniforms.uWarm.value = now.warming
    uniforms.uWind.value = (this.still ? 0 : 1) * mix(.35, 1.9, smooth(1200, 2500, now.height))
    // Below the cloud it is a thin band across the mountain; above, a floor.
    uniforms.uMist.value = mix(.5, .97, smooth(1180, 1480, eye)); uniforms.uUnder.value = 1 - smooth(1120, 1240, eye)
    for (const bed of this.beds) bed.visible = Math.abs(bed.geometry.boundingSphere!.center.x - camera.position.x) < 170
    // The climb goes through the cloud, and comes out above it.
    uniforms.uAir.value.w = (1 - Math.max(kf, kg)) * .0085 * smooth(1040, 1130, now.height) * (1 - smooth(1190, 1310, now.height))
    // Edge-on from below, layers this far apart show as ribs, so they close up into one soft band.
    this.mist.forEach((m, i) => m.position.set(camera.position.x, 1130 + LAYERS[i] * mix(1, .34, uniforms.uUnder.value), camera.position.z))

    renderer.info.reset()
    renderer.setRenderTarget(this.picture); renderer.render(this.scene, camera)
    const sun = new THREE.Vector3(...SUN).multiplyScalar(1000).add(camera.position).project(camera), ahead = new THREE.Vector3(...SUN).dot(new THREE.Vector3(x, dir.y, z))
    const pass = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => { this.plate.material = material; renderer.setRenderTarget(target); renderer.render(this.flat, camera) }
    const { beam, last, beams } = this
    beam.uniforms.uSource.value.set(sun.x * .5 + .5, sun.y * .5 + .5, 0)
    beam.uniforms.uPicture.value = this.picture.texture; beam.uniforms.uFirst.value = 1; pass(beam, beams[0])
    beam.uniforms.uPicture.value = beams[0].texture; beam.uniforms.uFirst.value = 0; pass(beam, beams[1])
    last.uniforms.uPicture.value = this.picture.texture; last.uniforms.uBeams.value = beams[1].texture; last.uniforms.uBeam.value = .55 * smooth(.15, .7, ahead)
    pass(last, null)
    this.onReading?.({ height: now.height, warming: now.warming })
    this.pace(dt)
  }

  /** Gives up a little sharpness when frames come late, and never asks for it back. */
  private pace(dt: number) {
    if (dt > .2) { this.seen = 0; return }
    this.seen = this.seen * .97 + (dt > 1 / 44 ? 1 : 0)
    if (this.seen > 17 && this.slow < 3) { this.slow++; this.seen = 0; this.resize() }
  }
  stats() { const { calls, triangles } = this.renderer.info.render; return { calls, triangles, trees: this.trees, ratio: this.ratio } }

  dispose() {
    this.gone = true
    this.scene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
    this.album?.dispose(); this.lowAlbum?.dispose(); this.field?.dispose(); this.uniforms.uNoise.value?.dispose(); this.picture?.dispose(); this.beams?.forEach(b => b.dispose())
    this.plate.geometry.dispose(); this.beam.dispose(); this.last.dispose(); this.renderer.dispose()
  }
}
