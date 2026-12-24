import {
  BufferAttribute, BufferGeometry, Camera, Color, DataTexture, FloatType, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter,
  RawShaderMaterial, RepeatWrapping, RGBAFormat, RGFormat, Scene, Vector2, Vector3, WebGLRenderTarget, type IUniform, type WebGLRenderer,
} from 'three'
import { foamFragment, fourierFragment, mapFragment, spectrumFragment, surfaceFragment, surfaceVertex, tiles } from './ocean-shaders'
import { vertex } from './shaders'

/** Repeatable random numbers, so every visitor meets the same sea. */
function random(seed: number) {
  let a = seed
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/**
 * A sea made of tens of thousands of waves. Their sizes follow the JONSWAP
 * spectrum measured at sea, their speeds follow deep-water physics, and a
 * Fourier transform on the graphics card adds them up every frame. Lengths in metres.
 */
export class Ocean {
  private scene = new Scene()
  private flat = new Camera()
  private quad: Mesh
  private sheet: Mesh
  private water = new Scene()
  private uniforms: Record<string, IUniform>
  private passes: Record<'spectrum' | 'fourier' | 'foam' | 'map', RawShaderMaterial>
  private surfaceMaterial: RawShaderMaterial
  private chance: DataTexture
  private swap: [WebGLRenderTarget, WebGLRenderTarget]
  private foam: [WebGLRenderTarget, WebGLRenderTarget]
  private maps: WebGLRenderTarget[]
  private target: WebGLRenderTarget
  private cells: number
  private clock = 40
  private owed = 0
  private odd = false

  constructor(private gl: WebGLRenderer, light: boolean) {
    const n = this.cells = light ? 128 : 256
    const next = random(20101017)
    const noise = new Float32Array(n * tiles.length * n * 2)
    for (let i = 0; i < noise.length; i += 2) {
      const far = Math.sqrt(-2 * Math.log(next() + 1e-9)), turn = Math.PI * 2 * next()
      noise[i] = far * Math.cos(turn); noise[i + 1] = far * Math.sin(turn)
    }
    this.chance = new DataTexture(noise, n * tiles.length, n, RGFormat, FloatType)
    this.chance.needsUpdate = true
    const u = (value: unknown): IUniform => ({ value })
    this.uniforms = {
      uChance: u(this.chance), uCells: u(n), uSeaTime: u(0), uStep: u(0), uBlow: u(new Vector2(1, 0)), uSeaWind: u(50), uFetch: u(1e5), uMixed: u(0), uSwell: u(1),
      uA: u(null), uB: u(null), uSpan: u(2), uAcross: u(0), uFoam: u(null), uTile: u(0),
      uMoveA: u(null), uMoveB: u(null), uMoveC: u(null), uTiltA: u(null), uTiltB: u(null), uTiltC: u(null),
      uLook: u(new Matrix4()), uEyeAt: u(new Vector3()), uHeading: u(0), uHalf: u(1), uNearest: u(60), uGrid: u(0.01),
    }
    const pass = (fragmentShader: string) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader, uniforms: this.uniforms, depthTest: false, depthWrite: false })
    this.passes = { spectrum: pass(spectrumFragment), fourier: pass(fourierFragment), foam: pass(foamFragment), map: pass(mapFragment) }
    const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.quad = new Mesh(triangle, this.passes.spectrum)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)

    const plain = { format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } as const
    const wide = () => new WebGLRenderTarget(n * tiles.length, n, { ...plain, type: HalfFloatType, count: 2 })
    this.swap = [wide(), wide()]
    const patch = () => new WebGLRenderTarget(n * tiles.length, n, { ...plain, type: HalfFloatType })
    this.foam = [patch(), patch()]
    this.maps = tiles.map(() => {
      const map = new WebGLRenderTarget(n, n, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: true, depthBuffer: false, count: 2 })
      map.textures.forEach(texture => { texture.anisotropy = 8 })
      return map
    })
    ;['A', 'B', 'C'].forEach((name, i) => { this.uniforms[`uMove${name}`].value = this.maps[i].textures[0]; this.uniforms[`uTilt${name}`].value = this.maps[i].textures[1] })

    // A fan of rings around the camera: dense close by, wide far away.
    const [rings, spokes] = light ? [190, 150] : [380, 340]
    const place = new Float32Array((rings + 1) * (spokes + 1) * 3)
    const index = new Uint32Array(rings * spokes * 6)
    for (let i = 0, k = 0; i <= rings; i++) for (let j = 0; j <= spokes; j++, k += 3) { place[k] = i / rings; place[k + 1] = (j / spokes) * 2 - 1 }
    for (let i = 0, k = 0; i < rings; i++) for (let j = 0; j < spokes; j++) {
      const a = i * (spokes + 1) + j, b = a + spokes + 1
      index.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6
    }
    this.uniforms.uGrid.value = 1 / rings
    const sheet = new BufferGeometry().setAttribute('position', new BufferAttribute(place, 3))
    sheet.setIndex(new BufferAttribute(index, 1))
    this.surfaceMaterial = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: surfaceVertex, fragmentShader: surfaceFragment, uniforms: this.uniforms, side: 2 })
    this.sheet = new Mesh(sheet, this.surfaceMaterial)
    this.sheet.frustumCulled = false
    this.water.add(this.sheet)
    this.target = new WebGLRenderTarget(2, 2, { ...plain, type: HalfFloatType, depthBuffer: true })
  }

  /** Slope x, slope z, foam, height + 100. Zero where there is no water. */
  get surface() { return this.target.texture }
  get tilt() { return this.maps[1].textures[1] }

  private draw(material: RawShaderMaterial, target: WebGLRenderTarget) {
    this.quad.material = material
    this.gl.setRenderTarget(target)
    this.gl.render(this.scene, this.flat)
  }

  /** Move the waves on. mixed: 0 = running with the wind, 1 = from every side, as in the eye. */
  step(delta: number, wind: number, blow: Vector2, mixed: number, swell: number) {
    const u = this.uniforms
    if (delta === 0 && u.uSeaWind.value === wind && u.uMixed.value === mixed && u.uBlow.value.dot(blow) > blow.length() - 1e-6 && u.uA.value) return
    // Every other frame is enough: the camera moves far more than the water does.
    this.owed += delta
    this.odd = !this.odd
    if (!this.odd && delta > 0) return
    delta = this.owed; this.owed = 0
    this.clock += delta
    u.uSeaTime.value = this.clock; u.uStep.value = delta
    u.uSeaWind.value = wind; u.uBlow.value.copy(blow).normalize(); u.uMixed.value = mixed; u.uSwell.value = swell
    this.draw(this.passes.spectrum, this.swap[0])
    for (const across of [1, 0]) for (let span = 2; span <= this.cells; span *= 2) {
      u.uA.value = this.swap[0].textures[0]; u.uB.value = this.swap[0].textures[1]
      u.uSpan.value = span; u.uAcross.value = across
      this.draw(this.passes.fourier, this.swap[1])
      this.swap.reverse()
    }
    u.uA.value = this.swap[0].textures[0]; u.uB.value = this.swap[0].textures[1]
    u.uFoam.value = this.foam[0].texture
    this.draw(this.passes.foam, this.foam[1])
    this.foam.reverse()
    u.uFoam.value = this.foam[0].texture
    this.maps.forEach((map, i) => { u.uTile.value = i; this.draw(this.passes.map, map) })
  }

  /** Draw the surface as seen by the camera. look: projection x rotation. */
  paint(look: Matrix4, eye: Vector3, heading: number, half: number, height: number, width: number, tall: number) {
    const u = this.uniforms
    if (this.target.width !== width || this.target.height !== tall) this.target.setSize(width, tall)
    u.uLook.value.copy(look); u.uEyeAt.value.copy(eye); u.uHeading.value = heading; u.uHalf.value = half
    u.uNearest.value = Math.max(4, height * 1000 * (half > 3 ? 0.02 : 0.45))
    const before = this.gl.getClearColor(new Color()), alpha = this.gl.getClearAlpha()
    this.gl.setRenderTarget(this.target)
    this.gl.setClearColor(0x000000, 0)
    this.gl.clear(true, true, false)
    this.gl.render(this.water, this.flat)
    this.gl.setClearColor(before, alpha)
  }

  dispose() {
    Object.values(this.passes).forEach(material => material.dispose())
    this.surfaceMaterial.dispose(); this.sheet.geometry.dispose(); this.quad.geometry.dispose(); this.chance.dispose()
    ;[...this.swap, ...this.foam, ...this.maps, this.target].forEach(target => target.dispose())
  }
}
