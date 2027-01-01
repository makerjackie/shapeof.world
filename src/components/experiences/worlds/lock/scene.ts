import * as T from 'three'
import { pocket } from './pocket'
import { film } from '~/components/experiences/world-kit/film'
import { bolt, finish, loadStock, makeStacks, pin } from './hardware'
import { fragments, grain, lens, vertex } from './light'
import { cabinet, CENTRES, DOOR_Y, FRONT, carriedZ, restKey } from './doors'
import { karanis } from './karanis'
import { filing } from './filing'
import { bores, spool } from './clearance'
import { keyBody, group, mount, dial, type Rig } from './fixtures'
import { aim, shot, interpolate, type Shot } from './framing'
import { CHAPTERS, crossing, type Pose } from './pose'
import { KEYS, chamber, MANAGER, excessive } from './mechanisms'
import { cloth, lamp, swarf } from './bench'
import {
  FACE,
  FLOOR,
  OFFSET,
  PLUG,
  STATIONS,
  TRAVEL,
  UPPERS,
  WIRE,
  camHeight,
  root,
  CUTS,
  LOWERS,
  SPRING_SEAT,
} from './model'

// A station keeps its own cut, seam and machining coordinates while the
// camera tracks to the next one. The light and its depth map are shared.
function localUniforms() {
  return {
    uShift: { value: 0 },
    uCut: { value: -2 },
    uStage: { value: 0 },
    uStudy: { value: 0 },
    uTravel: { value: 0 },
    uTurn: { value: 0 },
    uOn: { value: [0, 0, 0, 0, 0] },
    uPick: { value: -1 },
    uBlock: { value: 0 },
  }
}
type Exhibit = {
  root: T.Group
  update: (p: Pose) => void
  depart?: (progress: number) => void
  local: ReturnType<typeof localUniforms>
}
const station = (s: Pose['step']) => (s === 'cut' || s === 'gap' || s === 'spool' || s === 'master' ? s : 'cylinder')
type Station = ReturnType<typeof station>
const mix = T.MathUtils.lerp
function limits(step: Pose['step'], tall: boolean) {
  switch (step) {
    case 'gap':
      return [-0.51, 27.44]
    case 'spool':
      return [6.5, 21.9]
    case 'master':
      return [-23.6, 35.6]
    case 'cut':
      return [-27.6, 29.6]
    case 'wood':
      return [tall ? -37 : -95, 34.5]
    case 'wafer':
      return [-27.6, 34.5]
    default:
      return [-56, 34.5]
  }
}

export class Bench {
  private gl: T.WebGLRenderer
  private world = new T.Scene()
  private camera = new T.PerspectiveCamera(31, 1, 4, 550)
  private lamp = new T.OrthographicCamera(-56, 56, 56, -56, 5, 240)
  private shadows = new T.WebGLRenderTarget(1536, 1536, { depthTexture: new T.DepthTexture(1536, 1536) })
  private image = new T.WebGLRenderTarget(1, 1, { samples: 4, resolveDepthBuffer: false, resolveStencilBuffer: false })
  private screen = new T.Scene()
  private lensCamera = new T.Camera()
  private surface = new T.Group()
  private rotor = new T.Group()
  private key: ReturnType<typeof keyBody>
  private masterKey?: ReturnType<typeof keyBody>
  private ancient?: ReturnType<typeof karanis>
  private cabinet = group()
  private rig: Rig
  private stations = new Map<Station, Exhibit>()
  private station: Station = 'cylinder'
  private previous?: Station
  private recoil?: Animation
  private last?: Shot
  private start?: Shot
  private dir = 1
  private departed: Pose['step'] = 'turn'
  private cylinderUniforms = localUniforms()
  private leaving?: Pose
  private held?: Pose
  private sequence = 0
  private discs: (T.Mesh | undefined)[] = []
  private door = -1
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
    ...localUniforms(),
    uLight: { value: new T.Vector3(-0.83, 1.26, 0.41).normalize() },
    uFocus: { value: 100 },
    uShadow: { value: 0 },
    uMoving: { value: false },
    uValley: { value: CUTS.map(root) },
    uFault: { value: CUTS.map(() => 0) },
    uImage: { value: this.image.texture },
    uPixel: { value: new T.Vector2() },
    uFootprint: { value: new T.Vector2() },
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
  private materials(kind: keyof typeof fragments, layer = 0, local = this.cylinderUniforms) {
    const line = kind === 'seam'
    const mat = new T.ShaderMaterial({
      vertexShader: line ? 'varying vec2 vUv;\n' + vertex.replace('void main(){', 'void main(){vUv=uv;') : vertex,
      fragmentShader: fragments[kind],
      uniforms: { ...this.uniforms, ...local, uLayer: { value: layer } },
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
    this.gl = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    })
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
    this.world.add(this.cabinet, this.surface)
    // Draw the opaque foreground first, including exhibits built later.
    // Early depth rejection saves shading the hidden workbench and wall.
    this.surface.renderOrder = 1
    this.cabinet.add(this.rotor)
    this.stations.set('cylinder', { root: this.cabinet, update: p => this.cylinder(p), local: this.cylinderUniforms })
    this.rig = { stock, metal: m, wood: this.materials('timber'), seam: this.materials('seam') }
    const add = (g: T.BufferGeometry, parent: T.Object3D = this.cabinet, material = m) => {
      const piece = new T.Mesh(g, material)
      parent.add(piece)
      return piece
    }
    add(stock.shell)
    add(stock.plug, this.rotor)
    this.front = [add(stock.cover, this.cabinet, front), add(stock.jacket, this.rotor, front)]
    this.cut = [add(stock.cut, this.cabinet, cut), add(stock.core, this.rotor, cut)]
    const end = finish(new T.PlaneGeometry(FACE, 2 * FACE).rotateY(-Math.PI / 2).translate(0, OFFSET, FACE / 2), 7)
    this.movingFaces = [
      add(end, this.cabinet, this.materials('cutter', 3)),
      add(end, this.rotor, this.materials('cutter', 4)),
    ]
    this.key = keyBody(this.rig, this.cabinet)
    add(stock.cam, this.rotor)
    this.tongue = bolt(add, this.rotor)
    this.cabinet.add(this.tongue)
    this.stacks = makeStacks(add, this.rotor)
    this.stripe = add(finish(new T.PlaneGeometry(20.22, 1.52), 12), this.cabinet, this.rig.seam)
    this.stripe.position.set(STATIONS[2], PLUG - 0.014, 0.94)
    add(
      finish(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, FLOOR, 0), 13),
      this.surface,
      this.materials('bench', 0, this.uniforms),
    )
    add(
      finish(new T.PlaneGeometry(680, 196).translate(0, FLOOR + 98, -209), 13),
      this.surface,
      this.materials('backboard', 0, this.uniforms),
    )
    add(cloth(), this.cabinet, this.materials('fabric'))
    add(swarf(), this.cabinet)
    add(lamp(), this.world, this.materials('metal', 0, this.uniforms))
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
    this.shadowShape = []
    this.width = width
    this.height = height
    this.tall = width / height < 0.9
    const native = Math.min(2, window.devicePixelRatio, Math.sqrt(2.35e6 / width / height))
    const detail = Math.min(Math.max(1.68, native * 1.125), Math.sqrt(3.72e6 / width / height))
    // Keep four coverage samples per pixel. High-DPI touch views also
    // have to resolve the full-resolution lens during every pointer move.
    const budget = native > 1.25 ? 0.89e6 : 1.26e6
    this.movingScale = Math.min(native, Math.sqrt(budget / width / height)) / detail
    this.gl.setPixelRatio(native)
    this.gl.setSize(width, height, false)
    this.image.setSize(Math.round(width * detail), Math.round(height * detail))
    this.uniforms.uPixel.value.set(1 / this.image.width, 1 / this.image.height)
    this.uniforms.uTall.value = Number(this.tall)
    this.uniforms.uFootprint.value.set(1 / this.gl.domElement.width, 1 / this.gl.domElement.height)
  }
  private cylinder(p: Pose) {
    const coming = CHAPTERS[this.sequence]
    const arriving = coming === 'wood'
    const retreat = this.leaving?.step === 'wood' && p.enter < 1
    if (arriving || retreat) {
      if (!this.ancient) {
        this.ancient = karanis(this.rig)
        this.cabinet.add(this.ancient.root)
      }
      this.ancient.root.visible = true
      this.ancient.update(retreat ? this.leaving!.history * (1 - p.enter) : p.history, this.tall)
      if (this.leaving && this.leaving.step !== coming) {
        const v = arriving ? 1 - p.enter : p.enter
        this.ancient.root.position.x -= v * (this.tall ? 86 : 106)
      }
    } else if (this.ancient) this.ancient.root.visible = false
    this.front.forEach(m => (m.visible = p.slice < 1))
    this.cut.forEach(m => (m.visible = p.slice > 0))
    for (const face of this.movingFaces) {
      face.visible = p.slice > 0 && p.slice < 1
      face.position.x = this.cylinderUniforms.uCut.value
    }
    const door = p.step === 'wafer' ? p.door : -1
    if (this.door !== door) {
      this.door = door
      this.key.recut(door < 0 ? CUTS : KEYS[door])
      if (door >= 0 && !this.masterKey) this.masterKey = keyBody(this.rig, this.cabinet, CUTS, true)
      this.stacks.forEach(({ lower }, i) => {
        const { foot, disc } = door < 0 ? { foot: LOWERS[i], disc: 0 } : chamber(door, i)
        const slice = this.discs[i]
        if (slice) {
          slice.removeFromParent()
          slice.geometry.dispose()
          this.discs[i] = undefined
        }
        if (foot === LOWERS[i] && i !== 1 && i !== 3) return
        lower.geometry.dispose()
        lower.geometry = pin(foot, true)
        if (disc > 0) {
          const middle = mount(
            dial(1.46, disc, 24, 0.34).rotateX(-Math.PI / 2),
            this.cabinet,
            this.rig.metal,
            STATIONS[i],
          )
          this.discs[i] = middle
        }
      })
    }
    const master = door >= 0 && p.swap >= 0.5
    this.key.body.visible = !master
    if (this.masterKey) this.masterKey.body.visible = master
    const key = master ? this.masterKey!.body : this.key.body
    key.position.x = p.travel - TRAVEL
    key.rotation.x = p.travel === TRAVEL ? p.angle : 0
    this.rotor.rotation.x = p.angle
    this.tongue.position.y = camHeight(p.angle)
    this.stacks.forEach(({ lower, upper, coil }, i) => {
      lower.position.y = p.heights[i]
      upper.position.y = p.heights[i] + LOWERS[i]
      const disc = this.discs[i]
      if (disc) disc.position.y = p.heights[i] + chamber(door, i).foot
      coil.position.y = upper.position.y + UPPERS[i]
      coil.scale.y = SPRING_SEAT - coil.position.y - WIRE
    })
    this.stripe.visible = p.slice === 1 && p.angle < 0.58
  }
  project(x: number, y: number, z = 0, to = new T.Vector2()) {
    const v = new T.Vector3(x, y, z).project(this.camera)
    return to.set(((1 + v.x) * this.width) / 2, ((1 - v.y) * this.height) / 2)
  }
  nearest(x: number) {
    const pts = this.points
    const i = pts.reduce((best, v, j) => (Math.abs(v.x - x) < Math.abs(pts[best].x - x) ? j : best), 0)
    return Math.abs(pts[i].x - x) < Math.max(24, (pts[1].x - pts[0].x) * 0.69) ? i : -1
  }
  get doors() {
    return CENTRES.map(x => this.project(x, DOOR_Y, FRONT))
  }
  get keys() {
    return KEYS.map((_, i) => {
      const a = restKey(i)
      return this.project(a.x, a.y, a.z)
    })
  }
  doorAt(x: number, y: number, snap = false) {
    const pts = this.doors
    const i = pts.reduce((best, v, j) => (Math.abs(v.x - x) < Math.abs(pts[best].x - x) ? j : best), 0)
    const w = pts[1].x - pts[0].x
    return snap || (Math.abs(x - pts[i].x) < w * 0.53 && Math.abs(y - pts[i].y) < w * 0.824) ? i : -1
  }
  keyAt(x: number, y: number) {
    const pts = this.keys
    const w = pts[1].x - pts[0].x
    const i = pts.reduce(
      (b, p, j) => (Math.hypot(p.x - x, (p.y - y) * 2.36) < Math.hypot(pts[b].x - x, (pts[b].y - y) * 2.36) ? j : b),
      0,
    )
    return Math.abs(x - pts[i].x) < Math.max(28, w * (i === MANAGER ? 0.93 : 0.51)) &&
      Math.abs(y - pts[i].y) < Math.max(23, w * 0.36)
      ? i
      : -1
  }
  pickup(x: number, y: number) {
    const point = new T.Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(this.camera)
    const dir = point.sub(this.camera.position)
    const v = this.camera.position.clone().addScaledVector(dir, (carriedZ - this.camera.position.z) / dir.z)
    return { x: v.x, y: v.y }
  }
  private arrange(p: Pose) {
    const here = station(p.step),
      t = p.enter
    if (!this.stations.has(here)) {
      const build = here === 'cut' ? filing : here === 'gap' ? bores : here === 'master' ? cabinet : spool
      const local = localUniforms()
      const rig = build({
        stock: this.rig.stock,
        metal: this.materials(here === 'gap' || here === 'spool' ? 'machined' : 'metal', 0, local),
        wood: this.materials('timber', 0, local),
        seam: this.materials('seam', 0, local),
      })
      this.stations.set(here, { ...rig, local })
      this.world.add(rig.root)
    }
    const n = CHAPTERS.indexOf(p.step)
    if (this.sequence !== n) {
      this.start = this.last
      this.previous = this.station
      this.departed = CHAPTERS[this.sequence]
      this.leaving = here === 'cylinder' && this.previous === here ? this.held : undefined
      this.dir = n > this.sequence ? 1 : -1
      this.sequence = n
      this.station = here
    }
    const target = shot(p, this.width, this.height)
    const slide = this.start && t < 1
    this.last = slide ? interpolate(this.start!, target, t) : target
    const tracking = slide && this.previous !== here
    let incoming = 0,
      outgoing = 0
    if (tracking) {
      const a = this.start!,
        aspect = this.width / this.height
      const [left, right] = limits(this.departed, this.tall)
      const [nextL, nextR] = limits(p.step, this.tall)
      // Keep adjacent objects disjoint even when the viewport shows
      // only a few millimetres of the previous exhibit.
      const d = this.dir
      const space = (d > 0 ? right - nextL : nextR - left) + 4.8
      const start = a.span * aspect * (d > 0 ? 1 - a.cx : a.cx)
      const end = target.span * aspect * (d > 0 ? target.cx : 1 - target.cx)
      incoming = d * (1 - t) * Math.max(space, start + 7 + d * (a.x - (d > 0 ? nextL : nextR)))
      outgoing = -d * t * Math.max(space, end + 7 + d * ((d > 0 ? right : left) - target.x))
      this.last.span += Math.sin(Math.PI * t) * Math.min(16, space * 0.18)
    }
    this.uniforms.uFocus.value = aim(this.camera, this.width, this.height, this.last, p.zoom)
    for (const [name, rig] of this.stations) {
      const active = name === here
      rig.root.visible = active || !!(tracking && name === this.previous)
      if (!rig.root.visible) continue
      const u = rig.local
      rig.root.position.x = u.uShift.value = active ? incoming : outgoing
      if (!active) {
        rig.depart?.(t)
        continue
      }
      const state = name === 'cylinder' ? crossing(this.leaving, p) : p
      u.uCut.value = mix(-1, 28, state.slice)
      u.uStage.value = state.view
      u.uStudy.value = Number(name !== 'cylinder')
      u.uTravel.value = state.travel
      u.uTurn.value = state.angle
      u.uPick.value = state.step === 'master' ? -1 : (STATIONS[state.pick] ?? -1)
      u.uOn.value = state.on
      u.uBlock.value = state.block
      rig.update(state)
      if (name === 'cylinder') this.held = { ...state }
    }
    STATIONS.forEach((x, i) => this.project(x, p.step === 'cut' ? p.heights[i] : PLUG, 0, this.points[i]))
    this.stroke.copy(this.project(-13, -0.45)).sub(this.project(-13 - TRAVEL, -0.45))
  }
  draw(p: Pose, moving = false) {
    if (!this.width || !this.height) return
    const { uniforms: u, gl } = this
    u.uStage.value = p.view
    u.uMoving.value = moving
    if (p.step === 'cut') {
      u.uValley.value = p.cuts.map(root)
      u.uFault.value = p.cuts.map((_, i) => Number(excessive(p.cuts, i)))
    }
    this.arrange(p)
    gl.info.reset()
    // The lamp does not travel with the camera. Reuse its depth map on
    // camera-only moves, hover, the contact flash and the final still.
    const shape = [
      this.sequence,
      p.tool,
      p.key,
      p.trial,
      p.visited,
      p.pick >= 0 && p.step === 'master' ? p.pick : -1,
      p.enter,
      p.slice,
      p.angle,
      p.travel,
      ...p.heights,
      p.stroke,
      p.sample,
      p.pressure,
      p.spool,
      p.swing,
      p.door,
      p.swap,
      p.history,
      p.opened,
      p.carry?.x ?? 0,
      p.carry?.y ?? 0,
      ...p.cuts,
    ]
    if (shape.some((x, i) => x !== this.shadowShape[i])) {
      this.shadowShape = shape
      // Resolve the moving lip shadows in the two macro sections.
      const macro = p.step === 'gap' || p.step === 'spool' ? p.enter : 0
      const centre = macro
        ? new T.Vector3(STATIONS[2], 6, 0).multiplyScalar(macro)
        : p.step === 'wood'
          ? this.tall
            ? new T.Vector3(1, 20, -10)
            : new T.Vector3(-27, 1, 0)
          : new T.Vector3()
      const distance = p.step === 'wood' ? 76 : mix(50, 21, macro)
      this.lamp.left = this.lamp.bottom = -distance
      this.lamp.right = this.lamp.top = distance
      this.lamp.position.copy(centre).addScaledVector(u.uLight.value, 120)
      this.lamp.lookAt(centre)
      this.lamp.updateProjectionMatrix()
      this.lamp.updateMatrixWorld()
      u.uLamp.value.multiplyMatrices(this.lamp.projectionMatrix, this.lamp.matrixWorldInverse)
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
    // Restrict the MSAA colour resolve as well as the draw. Neither the
    // depth buffer nor the unused part of the still target feeds the lens.
    this.image.scissor.set(0, 0, vw, vh)
    this.image.scissorTest = moving
    gl.setRenderTarget(this.image)
    gl.render(this.world, this.camera)
    gl.setRenderTarget(null)
    this.present()
    film({
      camera: this.camera,
      pose: p,
      draws: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      points: this.points,
      stroke: this.stroke,
      ...(p.step === 'master' ? { keys: this.keys, doors: this.doors } : {}),
    })
  }
  // A single, damped jolt of the image at the stop. Composite the canvas
  // only, leaving text, touch targets and the share camera stationary.
  impact() {
    const amplitude = Math.min(1.64, 0.00242 * Math.min(this.width, this.height))
    this.recoil?.cancel()
    const frame = (offset: number, force: number) => ({
      offset,
      transform: `translate(${-0.36 * amplitude * force}px, ${amplitude * force}px) scale(${1 + Math.abs(force) * 0.0052})`,
    })
    this.recoil = this.gl.domElement.animate(
      [frame(0, 0), frame(0.135, 1), frame(0.355, -0.54), frame(0.615, 0.227), frame(1, 0)],
      { duration: 116, easing: 'linear' },
    )
  }
  private putAway?: () => void
  keepKey() {
    this.putAway?.()
    this.putAway = pocket(this.gl, this.rig, () => this.present())
  }
  present() {
    this.gl.render(this.screen, this.lensCamera)
  }
  capture(p: Pose) {
    this.draw(p)
    return this.gl.domElement.toDataURL('image/jpeg', 0.92)
  }
  dispose() {
    this.putAway?.()
    this.recoil?.cancel()
    const all = new Set<T.BufferGeometry>()
    for (const root of [this.world, this.screen])
      root.traverse(m => {
        if (m instanceof T.InstancedMesh) m.dispose()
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
