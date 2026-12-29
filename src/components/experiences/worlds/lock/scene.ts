import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { bolt, finish, loadStock, makeStacks } from './hardware'
import { fragments, grain, lens, vertex } from './light'
import { cloth, lamp, swarf } from './bench'
import { FACE, FLOOR, OFFSET, PLUG, STATIONS, TRAVEL, UPPERS, WIRE, camHeight, clamp, ease, seam, springLength } from './model'

export type Pose = {
  view: number
  slice: number
  travel: number
  angle: number
  heights: number[]
  on: number[]
  pick: number
  block: number
  zoom: number
}
const mix = T.MathUtils.lerp

export class Bench {
  private gl: T.WebGLRenderer
  private world = new T.Scene()
  private camera = new T.PerspectiveCamera(31, 1, 4, 550)
  private lamp = new T.OrthographicCamera(-56, 56, 56, -56, 5, 240)
  private shadows = new T.WebGLRenderTarget(1536, 1536, { depthTexture: new T.DepthTexture(1536, 1536) })
  private image = new T.WebGLRenderTarget(1, 1, { samples: 4 })
  private screen = new T.Scene()
  private lensCamera = new T.Camera()
  private surface = new T.Group()
  private rotor = new T.Group()
  private key: T.Mesh
  private tongue: T.Group
  private stacks: ReturnType<typeof makeStacks>
  private stripe: T.Mesh
  private front: T.Mesh[] = []
  private cut: T.Mesh[] = []
  private movingFaces: T.Mesh[]
  private uniforms = {
    uGrain: { value: grain() },
    uShadows: { value: null as T.Texture | null },
    uLamp: { value: new T.Matrix4() },
    uCut: { value: -2 },
    uStage: { value: 0 },
    uTravel: { value: 0 },
    uTurn: { value: 0 },
    uLight: { value: new T.Vector3(-0.83, 1.26, 0.41).normalize() },
    uFocus: { value: 100 },
    uShadow: { value: 0 },
    uOn: { value: [0, 0, 0, 0, 0] },
    uPick: { value: -1 },
    uBlock: { value: 0 },
    uImage: { value: this.image.texture },
    uPixel: { value: new T.Vector2() },
    uCrop: { value: new T.Vector2(1, 1) },
    uTall: { value: 0 },
  }
  private surfaceMaps: T.Material[] = []
  width = 0
  height = 0
  tall = false
  private movingScale = 1
  private shadowShape: number[] = []
  readonly points = STATIONS.map(() => new T.Vector2())
  readonly stroke = new T.Vector2()
  private materials(kind: keyof typeof fragments, layer = 0) {
    const line = kind === 'seam'
    const mat = new T.ShaderMaterial({
      vertexShader: line ? 'varying vec2 vUv;\n' + vertex.replace('void main(){', 'void main(){vUv=uv;') : vertex,
      fragmentShader: fragments[kind],
      uniforms: { ...this.uniforms, uLayer: { value: layer } },
      transparent: line,
      depthTest: !line,
      depthWrite: !line,
      blending: line ? T.CustomBlending : T.NormalBlending,
      // Add light, leaving the lens's depth of field in alpha intact.
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    })
    this.surfaceMaps.push(mat)
    return mat
  }
  constructor(canvas: HTMLCanvasElement, stock: Awaited<ReturnType<typeof loadStock>>) {
    this.gl = new T.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' })
    this.gl.setClearColor(new T.Color(0.079, 0.049, 0.034), 1)
    this.gl.info.autoReset = false
    const u = this.uniforms
    this.lamp.position.copy(u.uLight.value).multiplyScalar(120)
    this.lamp.lookAt(0, 0, 0)
    this.lamp.updateMatrixWorld()
    u.uLamp.value.multiplyMatrices(this.lamp.projectionMatrix, this.lamp.matrixWorldInverse)
    const m = this.materials('metal'),
      front = this.materials('metal', 1),
      cut = this.materials('metal', 2)
    this.world.add(this.rotor, this.surface)
    const add = (g: T.BufferGeometry, parent: T.Object3D = this.world, material = m) => {
      const piece = new T.Mesh(g, material)
      parent.add(piece)
      return piece
    }
    add(stock.shell)
    add(stock.plug, this.rotor)
    this.front = [add(stock.cover, this.world, front), add(stock.jacket, this.rotor, front)]
    this.cut = [add(stock.cut, this.world, cut), add(stock.core, this.rotor, cut)]
    const end = finish(new T.PlaneGeometry(FACE, 2 * FACE).rotateY(-Math.PI / 2).translate(0, OFFSET, FACE / 2), 7)
    this.movingFaces = [add(end, this.world, this.materials('cutter', 3)), add(end, this.rotor, this.materials('cutter', 4))]
    this.key = add(stock.key)
    add(stock.cam, this.rotor)
    this.tongue = bolt(add, this.rotor)
    this.world.add(this.tongue)
    this.stacks = makeStacks(add, this.rotor)
    this.stripe = add(finish(new T.PlaneGeometry(20.22, 1.52), 12), this.surface, this.materials('seam'))
    this.stripe.position.set(STATIONS[2], PLUG - 0.014, 0.94)
    add(
      finish(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, FLOOR, 0), 13),
      this.surface,
      this.materials('bench'),
    )
    add(finish(new T.PlaneGeometry(680, 196).translate(0, FLOOR + 98, -209), 13), this.surface, this.materials('backboard'))
    add(cloth(), this.world, this.materials('fabric'))
    add(swarf())
    add(lamp())
    const glass = new T.ShaderMaterial({
      uniforms: u,
      fragmentShader: lens,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position,1.);}',
    })
    this.surfaceMaps.push(glass)
    add(new T.PlaneGeometry(2, 2), this.screen, glass).frustumCulled = false
  }
  resize(width: number, height: number) {
    this.width = width
    this.height = height
    this.tall = width / height < 0.9
    const native = Math.min(2, window.devicePixelRatio, Math.sqrt(2.35e6 / width / height))
    const detail = Math.min(Math.max(1.37, native), Math.sqrt(2.46e6 / width / height))
    this.movingScale = Math.min(native, Math.sqrt(1.37e6 / width / height)) / detail
    this.gl.setPixelRatio(native)
    this.gl.setSize(width, height, false)
    this.image.setSize(Math.round(width * detail), Math.round(height * detail))
    this.uniforms.uPixel.value.set(1 / this.image.width, 1 / this.image.height)
    this.uniforms.uTall.value = Number(this.tall)
  }
  private aim(p: Pose) {
    const { camera: c, tall: t, width: w, height: h } = this
    const a = w / h,
      low = h <= 510,
      home = clamp(p.view),
      close = clamp(p.view - 1)
    const turned = ease((p.angle * 2) / Math.PI)
    const frame = (first: number, second: number, third: number) => mix(mix(first, second, home), third, close)
    const yaw = frame(t ? -1.018 : -0.82, -0.224, -0.033)
    const angle = frame(t ? 0.73 : 0.446, 0.121, 0.019) + 0.117 * close * p.angle
    // Frame the last bore inside the right edge. On short screens the
    // extended bolt then clears the site's controls above the cutaway.
    const macroSpan = Math.max(44.2 / a, low ? 38.5 : 37.9)
    const macroX = clamp(1 - 15.1 / (a * macroSpan), 0.656, 0.807)
    const cx = frame(t ? 0.462 : 0.652, t ? 0.56 : 0.598, t ? 0.5 : macroX)
    const cy = frame(
      t ? (h < 725 ? 0.602 : 0.591) : 0.52,
      t ? (h < 725 ? 0.585 : 0.558) : low ? 0.519 : 0.509,
      t ? 0.575 : low ? 0.539 : 0.468,
    )
    const target = new T.Vector3(
      frame(mix(-10.5, 1.65, turned), 8.81, 13.73),
      frame(1.6 + turned, 6.3, t ? 6.56 : low ? 8.15 : 7.03),
      0,
    )
    const span = frame(
      t ? Math.max((50 - turned * 6) / a, 128) : Math.max((76 - turned * 11) / (0.633 * a), (low ? 89 : 78) - turned * 8),
      t ? Math.max(39.7 / a, 71) : Math.max(48 / (0.657 * a), low ? 57 : 50),
      t ? Math.max(27.9 / a, 56, (34.6 * h) / Math.max(120, h - 301)) : macroSpan,
    )
    const length = span / 0.51
    const look = new T.Vector3(Math.sin(yaw) * Math.cos(angle), Math.sin(angle), Math.cos(yaw) * Math.cos(angle))
    c.position.copy(target).addScaledVector(look, length)
    c.lookAt(target)
    c.fov = (2 * Math.atan(span / length / 2 / p.zoom) * 180) / Math.PI
    c.setViewOffset(w, h, (0.5 - cx) * w, (0.5 - cy) * h, w, h)
    c.updateMatrixWorld()
    this.uniforms.uFocus.value = length
    const project = (x: number, y: number, to = new T.Vector2()) => {
      const v = new T.Vector3(x, y, 0).project(c)
      return to.set(((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2)
    }
    STATIONS.forEach((x, i) => project(x, PLUG, this.points[i]))
    this.stroke.copy(project(-13, -0.45)).sub(project(-13 - TRAVEL, -0.45))
  }
  draw(p: Pose, moving = false) {
    if (!this.width || !this.height) return
    const { uniforms: u, gl } = this
    this.aim(p)
    u.uCut.value = mix(-1, 28, p.slice)
    u.uStage.value = p.view
    u.uTravel.value = p.travel
    u.uTurn.value = p.angle
    u.uPick.value = STATIONS[p.pick] ?? -1
    u.uOn.value = p.on
    u.uBlock.value = p.block
    this.front.forEach(m => (m.visible = p.slice < 1))
    this.cut.forEach(m => (m.visible = p.slice > 0))
    for (const face of this.movingFaces) {
      face.visible = p.slice > 0 && p.slice < 1
      face.position.x = u.uCut.value
    }
    this.key.position.x = p.travel - TRAVEL
    this.key.rotation.x = p.travel === TRAVEL ? p.angle : 0
    this.rotor.rotation.x = p.angle
    this.tongue.position.y = camHeight(p.angle)
    this.stacks.forEach(({ lower, upper, coil }, i) => {
      lower.position.y = p.heights[i]
      upper.position.y = seam(i, p.heights[i])
      coil.position.y = upper.position.y + UPPERS[i]
      coil.scale.y = springLength(i, p.heights[i]) - WIRE
    })
    this.stripe.visible = p.slice === 1 && p.angle < 0.58
    gl.info.reset()
    // The lamp does not travel with the camera. Reuse its depth map on
    // camera-only moves, hover, the contact flash and the final still.
    const shape = [p.slice, p.angle, p.travel, ...p.heights]
    if (shape.some((x, i) => x !== this.shadowShape[i])) {
      this.shadowShape = shape
      u.uShadow.value = 1
      u.uShadows.value = null
      this.surface.visible = false
      gl.setRenderTarget(this.shadows)
      gl.render(this.world, this.lamp)
      this.surface.visible = true
      u.uShadow.value = 0
      u.uShadows.value = this.shadows.depthTexture
    }
    // Keep a single MSAA target. Render a smaller viewport while moving,
    // then supersample the resting image on the final requested frame.
    const { width: w, height: h } = this.image
    const scale = moving ? this.movingScale : 1
    const vw = Math.round(w * scale),
      vh = Math.round(h * scale)
    u.uCrop.value.set(vw / w, vh / h)
    this.image.viewport.set(0, 0, vw, vh)
    gl.setRenderTarget(this.image)
    gl.render(this.world, this.camera)
    gl.setRenderTarget(null)
    gl.render(this.screen, this.lensCamera)
    film({
      camera: this.camera,
      pose: p,
      draws: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      points: this.points,
      stroke: this.stroke,
    })
  }
  capture(p: Pose) {
    this.draw(p)
    return this.gl.domElement.toDataURL('image/jpeg', 0.92)
  }
  dispose() {
    const all = new Set<T.BufferGeometry>()
    for (const root of [this.world, this.screen])
      root.traverse(m => {
        if (m instanceof T.Mesh) all.add(m.geometry)
      })
    for (const g of all) g.dispose()
    for (const m of this.surfaceMaps) m.dispose()
    this.uniforms.uGrain.value.dispose()
    this.shadows.dispose()
    this.image.dispose()
    this.gl.dispose()
  }
}
