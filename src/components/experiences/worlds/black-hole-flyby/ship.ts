/** The spaceship: built and baked by tools/build-ship.mjs, lit by the disc, the bent sky and its own lamps. */
// fetched, not inlined: the page may not fetch data: addresses
import meshUrl from './assets/ship.gz?url&no-inline'
import lightUrl from './assets/ship-light.gz?url&no-inline'
import { Cabin, FAN, type Inside } from './cabin'
import { seen } from './camera'
import type { GasView } from './engine'
import { isCompiled, makeProgram, makeTarget, makeTexture, unpack, useProgram, type Program } from './gl'
import { BODY_FS, BODY_VS, FLAME_FS, FLAME_VS, GATHER, SKIN } from './ship-shaders'
import { VS } from './shaders'
import { cross, dot, flip, sum, unit, type V3 } from './turns'

const SKINS = 7

/** Undoes the packing of tools/bake-ship.mjs: blocks of like numbers, each kept as the step from the one before. */
export function unpackShip(packed: ArrayBuffer, detail?: ArrayBuffer) {
  const head = new DataView(packed), n = head.getUint32(0, true), count = head.getUint32(4, true)
  const b = new Uint8Array(packed, 28)
  if (b.length !== n * 21 + count * 3) throw new Error('Bad hull length')
  const corners = new Uint8Array(n * 36), wide = new Int16Array(corners.buffer), faces = new Uint32Array(count)
  let at = 0
  const words = (slot: number) => { let was = 0; for (let v = 0; v < n; v++) { was = (was + (b[at + v] | b[at + n + v] << 8)) << 16 >> 16; wide[18 * v + slot] = was } at += 2 * n }
  const bytes = (slot: number) => { let was = 0; for (let v = 0; v < n; v++) { was = (was + b[at + v]) & 255; corners[36 * v + slot] = was } at += n }
  for (const slot of [0, 1, 2, 4, 5, 6, 7]) words(slot)
  for (let k = 0; k < 3; k++) bytes(16 + k)
  // A separate map adds the higher harmonics. The first four coefficients
  // keep the ambient light and its direction even if that map is missing.
  const coefficients = (src: Uint8Array, k: number, offset: number) => {
    const step = head.getUint8(24 + Math.floor(Math.sqrt(k)))
    let value = 0
    for (let v = 0; v < n; v++) {
      value = (value + src[offset + v]) << 24 >> 24
      corners[36 * v + 20 + k] = Math.max(-127, Math.min(127, step * value))
    }
  }
  for (let k = 0; k < 4; k++) { coefficients(b, k, at); at += n }
  const addLight = (map: ArrayBuffer) => {
    if (map.byteLength !== n * 12) return false
    const higher = new Uint8Array(map)
    for (let k = 0; k < 12; k++) coefficients(higher, k + 4, n * k)
    return true
  }
  if (detail) addLight(detail)
  let was = 0
  for (let i = 0; i < count; i++) { const z = b[at + i] | b[at + count + i] << 8 | b[at + 2 * count + i] << 16; was += z & 1 ? -((z + 1) >> 1) : z >> 1; faces[i] = was }
  return { corners, faces, addLight, scale: [head.getFloat32(8, true), head.getFloat32(12, true), head.getFloat32(16, true), head.getFloat32(20, true)] as const }
}

/** Where the ship is and how it lies. `eye`: where the eye is, in metres from the middle of the ship: across, over, towards the nose. */
export type Stand = { nose: V3; up: V3; eye: V3; engine: number }

type Face = { f: V3; r: V3; u: V3 }
export type DrawAround = (target: WebGLFramebuffer, size: number, face: Face) => void
/** Choices of taste: the hull is exposed longer than the disc, or it would be a silhouette. */
export const SHIP = { light: 7, lamps: 2, leak: .36, soft: .24, shine: .2, key: 1.8, windows: 6, cold: [.52, 1.2, 1.5] }

export class Ship {
  ready = false
  picture: WebGLTexture | null = null
  stand: Stand = { nose: [1, 0, 0], up: [0, 0, 1], eye: [40, 10, -70], engine: 1 }
  private readonly body: Program; private readonly flame: Program; private readonly gather: Program; private readonly paint: Program
  private readonly stop = new AbortController()
  private mesh: WebGLVertexArrayObject | null = null
  private count = 0
  private scale: readonly number[] = []
  private skin: WebGLTexture | null = null
  private readonly around: WebGLTexture
  private readonly faces: WebGLFramebuffer[] = []
  private readonly light: WebGLTexture; private readonly lightTarget: WebGLFramebuffer
  private readonly size: number
  private readonly levels: number
  private drawn = 0
  private turn = false
  /** The unbent sky as a cube, and its colour and brightness. */
  vault: { map: WebGLTexture | null; light: number[] } = { map: null, light: [0, 0, 0] }
  private hole: number[] = [0, 0, 1]
  readonly cabin: Cabin
  /** Set while the eye is on board. */
  inside: Inside | null = null
  /** Seconds, for the beacons. */
  time = .65
  private W = 0; private H = 0
  private many: WebGLFramebuffer | null = null; private colour: WebGLRenderbuffer | null = null; private depth: WebGLRenderbuffer | null = null; private out: WebGLFramebuffer | null = null
  private wanted = { W: 2, H: 2 }
  private readonly samples: number

  constructor(private readonly gl: WebGL2RenderingContext, private readonly empty: WebGLVertexArrayObject, private readonly small: boolean) {
    // MAX_SAMPLES by itself does not say whether floating-point colour
    // targets support those sample counts. Some mobile GPUs report none.
    const counts = (format: number) => Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array ?? [])
    const depth = counts(gl.DEPTH_COMPONENT24)
    // A phone draws the hull at the full density of its screen, where two samples already look round;
    // four would take 150 MB there.
    const most = small ? 2 : 4
    this.samples = Math.max(0, ...counts(gl.RGBA16F).filter(k => k <= most && depth.includes(k)))
    this.body = makeProgram(gl, 'ship', BODY_VS, BODY_FS)
    this.flame = makeProgram(gl, 'flame', FLAME_VS, FLAME_FS)
    this.gather = makeProgram(gl, 'light on the ship', VS, GATHER)
    this.paint = makeProgram(gl, 'skin', VS, SKIN)
    this.cabin = new Cabin(gl, small)
    this.size = small ? 64 : 128
    this.levels = Math.log2(this.size) + 1
    this.around = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.around)
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, this.levels, gl.RGBA16F, this.size, this.size)
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (let i = 0; i < 6; i++) {
      const target = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, this.around, 0)
      this.faces.push(target)
    }
    this.light = makeTexture(gl, 16, 4, { filter: gl.NEAREST }); this.lightTarget = makeTarget(gl, this.light)
  }

  async load(changed: () => void) {
    const { signal } = this.stop, gl = this.gl
    // The hull should appear as soon as the base mesh is available. Fetch
    // the fine shadows in parallel, but never hold the camera up for them.
    const body = unpack(meshUrl, signal)
    let light: ArrayBuffer | undefined
    const detail = unpack(lightUrl, signal).then(map => { light = map }, error => {
      if (!signal.aborted) console.warn('ship lighting', error)
    })
    const mesh = await body
    if (signal.aborted) return
    while (!signal.aborted && !gl.isContextLost() && !isCompiled(gl, [this.body, this.flame, this.gather, this.paint])) await new Promise(done => setTimeout(done, 40))
    if (signal.aborted || gl.isContextLost()) return
    const packed = unpackShip(mesh, light)
    const vertex = gl.createBuffer()
    this.mesh = gl.createVertexArray()!
    gl.bindVertexArray(this.mesh)
    gl.bindBuffer(gl.ARRAY_BUFFER, vertex)
    gl.bufferData(gl.ARRAY_BUFFER, packed.corners, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, packed.faces, gl.STATIC_DRAW)
    ;([[3, gl.SHORT, 0], [2, gl.SHORT, 8], [2, gl.SHORT, 12], [4, gl.UNSIGNED_BYTE, 16], [4, gl.BYTE, 20], [4, gl.BYTE, 24], [4, gl.BYTE, 28], [4, gl.BYTE, 32]] as const).forEach(([n, type, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, true, 36, at) })
    gl.bindVertexArray(this.empty)
    this.count = packed.faces.length; this.scale = packed.scale
    this.drawSkin()
    this.ready = true
    changed()
    if (light) return
    await detail
    if (signal.aborted || gl.isContextLost() || !light || !packed.addLight(light)) return
    gl.bindBuffer(gl.ARRAY_BUFFER, vertex)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, packed.corners)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
    changed()
  }

  dispose() {
    this.stop.abort()
    this.releaseTargets()
    this.cabin.dispose()
  }

  /** Draws the patterns of all materials, once. */
  private drawSkin() {
    const gl = this.gl, size = this.small ? 512 : 1024, target = gl.createFramebuffer()!
    this.skin = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.skin)
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, SKINS)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, wrap, gl.REPEAT)
    const wide = gl.getExtension('EXT_texture_filter_anisotropic')
    if (wide) gl.texParameterf(gl.TEXTURE_2D_ARRAY, wide.TEXTURE_MAX_ANISOTROPY_EXT, this.small ? 2 : 8)
    for (let i = 0; i < SKINS; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.skin, 0, i); gl.viewport(0, 0, size, size)
      useProgram(gl, this.paint, { uLayer: i, uSize: size }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.deleteFramebuffer(target)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.skin); gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  }

  resize(W: number, H: number) {
    this.wanted.W = W
    this.wanted.H = H
  }

  /** No depth or multisampling on board. Release both when the camera goes
   * inside, before the lens and sky have to allocate their own targets. */
  private releaseHull() {
    if (!this.many) return
    const gl = this.gl
    gl.deleteFramebuffer(this.many)
    gl.deleteRenderbuffer(this.colour)
    gl.deleteRenderbuffer(this.depth)
    this.many = this.colour = this.depth = null
  }

  releaseTargets(clearReflection = true) {
    this.releaseHull()
    this.gl.deleteFramebuffer(this.out)
    this.gl.deleteTexture(this.picture)
    this.out = this.picture = null
    if (clearReflection) this.cut()
  }

  private makeRoom() {
    const gl = this.gl, { W, H } = this.wanted
    if (this.picture && (W !== this.W || H !== this.H)) this.releaseTargets(false)
    if (!this.picture) {
      this.W = W
      this.H = H
      this.picture = makeTexture(gl, W, H)
      this.out = makeTarget(gl, this.picture)
    }
    if (this.inside) { this.releaseHull(); return }
    if (this.many) return
    this.many = gl.createFramebuffer()
    this.colour = gl.createRenderbuffer()
    this.depth = gl.createRenderbuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.many)
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.colour)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA16F, W, H)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.colour)
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, W, H)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth)
  }

  /** The three axes of the ship: across, over, towards the nose. */
  private axes() {
    const z = this.stand.nose, y = unit(sum([1, this.stand.up], [-dot(this.stand.up, z), z]))
    return { x: cross(y, z), y, z }
  }

  /** Renews one side of the surroundings, and in the next frame adds up how much light comes from where. All of it the first time. */
  reflect(view: GasView, draw: DrawAround) {
    const { x, y, z } = this.axes(), gl = this.gl, first = !this.drawn, gathers = first || this.turn
    this.turn = !this.turn
    const sides: Face[] = [{ f: x, r: flip(z), u: flip(y) }, { f: flip(x), r: z, u: flip(y) }, { f: y, r: x, u: z }, { f: flip(y), r: x, u: flip(z) }, { f: z, r: x, u: flip(y) }, { f: flip(z), r: flip(x), u: flip(y) }]
    if (first || !gathers) {
      for (let k = first ? 6 : 1; k > 0; k--) { const i = this.drawn++ % 6; draw(this.faces[i], this.size, sides[i]) }
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.around)
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP)
    }
    if (!gathers) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lightTarget); gl.viewport(0, 0, 16, 4)
    // where the disc stands, seen from the moving ship, and how much of the sky it takes up
    const away = Math.hypot(...view.p)
    const to = seen([-view.p[0] / away, -view.p[1] / away, -view.p[2] / away], view.beta), flat = Math.hypot(to[0], to[1]) || 1, along: V3 = [-to[1] / flat, to[0] / flat, 0], over = cross(to, along)
    const own = (d: V3) => [dot(d, x), dot(d, y), dot(d, z)], wide = Math.min(1.35, Math.atan(14 / away)), tall = wide * Math.max(.45, Math.min(1, Math.abs(view.p[2]) / away * 1.1))
    this.hole = own(to)
    useProgram(gl, this.gather, { uAround: this.around, uLod: this.levels - 6, ...(this.inside ? { uAim: [this.inside.window.x, this.inside.window.y, this.inside.window.z].flatMap(own), uReach: FAN } : { uAim: [...own(along), ...own(over), ...this.hole], uReach: [wide, tall] }), uSky: this.vault.map, uVault: this.vault.light, uAxes: [...x, ...y, ...z] }); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** Forget the surroundings: the ship is somewhere else now. */
  cut() { this.drawn = 0 }

  draw(view: GasView, aspect: number, gain: number) {
    this.makeRoom()
    const gl = this.gl, { stand, inside } = this
    if (inside) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.out); gl.viewport(0, 0, this.W, this.H)
      if (this.cabin.ready) this.cabin.draw(view, inside, aspect, this.light, gain * SHIP.light)
      else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) }
      return
    }
    const { x, y, z } = this.axes(), tx = view.tanY * aspect, ty = view.tanY, near = 1.5, far = 900
    const at = sum([-stand.eye[0], x], [-stand.eye[1], y], [-stand.eye[2], z])
    const column = (a: V3, w: number) => { const d = dot(a, view.f); return [dot(a, view.r) / tx + view.shift[0] * d, dot(a, view.u) / ty + view.shift[1] * d, (far + near) / (far - near) * d - w * 2 * far * near / (far - near), d] }
    const matrix = new Float32Array([...column(x, 0), ...column(y, 0), ...column(z, 0), ...column(at, 1)])
    const shared = { uM: matrix, uEye: stand.eye, uFlame: stand.engine, uTime: this.time }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.many)
    gl.viewport(0, 0, this.W, this.H)
    gl.clearColor(0, 0, 0, 0)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    useProgram(gl, this.body, { ...shared, uSkin: this.skin, uAround: this.around, uLight: this.light, uScale: this.scale, uLeak: SHIP.leak, uSoft: SHIP.soft, uShine: SHIP.shine, uKey: SHIP.key, uGlass: SHIP.windows, uHole: this.hole, uSky: this.vault.map, uVault: this.vault.light, uAxes: [...x, ...y, ...z], uGain: gain * SHIP.light, uNight: SHIP.lamps, uLevels: this.levels })
    gl.bindVertexArray(this.mesh)
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0)
    gl.bindVertexArray(this.empty)
    if (stand.engine > .01) {
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
      useProgram(gl, this.flame, shared)
      // the far side of the jets, so that they stay in the picture when the eye is inside them
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 66); gl.drawArrays(gl.TRIANGLE_STRIP, 66, 64)
      gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true)
    }
    gl.disable(gl.DEPTH_TEST)
    // Nothing reads the depth after the jets. Tile renderers can discard
    // it in place rather than storing a full multisampled depth surface.
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT])
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.many)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.out)
    gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0])
  }
}
