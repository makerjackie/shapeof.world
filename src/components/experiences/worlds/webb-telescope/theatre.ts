import * as T from 'three'
import type { ExperienceTextTranslator as Tx } from '~/i18n/experience'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { film } from '~/components/experiences/world-kit/film'
import { bus } from './bus'
import { frame } from './camera'
import { fairing } from './fairing'
import { sunlight } from './heat'
import { ease, flight, SUN, vertex } from './model'
import { optics } from './optics'
import { shield } from './shield'
import { sky } from './sky'
import { opticsView, sectionAt, wingsReady, pose as momentPose, type Moment, type Pose } from './story'
import { cardImage, cardView } from './share'
import { exposure } from './exposure'
import { surfaceVertex, metal } from './surfaces'
import { blanket, gold } from './reflections'

const v = () => new T.Vector3()

/** A single on-demand render. No background loop, even for the star field. */
export function theatre(canvas: HTMLCanvasElement, plate: HTMLCanvasElement, read: () => Pose) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.info.autoReset = false
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(29, 1, 0.4, 240)
  const sunCamera = new T.OrthographicCamera(-12, 12, 12, -12, 0.3, 62)
  const virtual = new T.PerspectiveCamera(30, 1, 0.5, 240)
  const size = 2048
  const depth = new T.DepthTexture(size, size, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const shadow = new T.WebGLRenderTarget(size, size, { depthTexture: depth, format: T.RedFormat })
  const silhouette = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  const reflected = new T.WebGLRenderTarget(512, 512, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
  const behind = new T.WebGLRenderTarget()
  const opticsGroup = new T.Group()
  scene.add(opticsGroup)

  let request = 0,
    disposed = false
  function invalidate() {
    if (!disposed && !request) request = requestAnimationFrame(() => draw())
  }
  const images = exposure(plate, invalidate)
  const opening = read()
  const skyMap = sky(invalidate)
  scene.add(skyMap.background)
  const loader = new T.TextureLoader()
  const wrinkled = loader.load(new URL('./art/foil-normal.webp', import.meta.url).href, () => {
    uniforms.wrinkles.value = 1
    invalidate()
  })
  wrinkled.wrapS = wrinkled.wrapT = T.RepeatWrapping
  wrinkled.anisotropy = 2
  const earth = loader.load(new URL('./art/earth.webp', import.meta.url).href, invalidate)
  earth.wrapS = T.RepeatWrapping
  const uniforms = {
    sun: { value: v() },
    centre: { value: v() },
    support: { value: Array.from({ length: 8 }, v) },
    secondary: { value: v() },
    texel: { value: 1 / size },
    sunView: { value: new T.Matrix4() },
    shadowDepth: { value: depth },
    foil: { value: wrinkled },
    wrinkles: { value: 0 },
    stars: { value: skyMap.starMap },
    earth: { value: earth },
    earthAxis: { value: new T.Vector3(-0.542, -0.098, -0.835).normalize() },
    earthSize: { value: 0.427 },
    reflectedView: { value: new T.Matrix4() },
    image: { value: reflected.texture },
    shine: { value: 0 },
    behind: { value: behind.texture },
    screenSize: { value: new T.Vector2() },
    packed: { value: 1 },
    tension: { value: 0 },
    isolated: { value: 0 },
    heat: { value: 0 },
    lift: { value: [0, 0, 0, 0, 0] },
    sweep: { value: -1 },
  }
  const material = (fragmentShader: string) =>
    new T.ShaderMaterial({ vertexShader: surfaceVertex, fragmentShader, uniforms, side: T.DoubleSide })
  const hardware = material(metal),
    mirror = material(gold),
    cover = material(blanket)
  cover.defines = { MEMBRANES: 1 }
  const payload = new T.Group()
  scene.add(payload)
  const launcher = fairing(scene, hardware)
  const telescope = optics(opticsGroup, hardware, mirror)
  const platform = bus(payload, hardware)
  const shade = shield(payload, hardware, cover)
  const ties = payload.getObjectByName('Corner tension lines') as T.LineSegments<T.BufferGeometry, T.LineBasicMaterial>
  const source = v().set(0.365, 0.655, 0.846).normalize()
  const hot = v().set(...SUN).normalize()
  const rays = sunlight(hot)
  scene.add(rays)
  let latched = -Infinity
  let width = 0,
    height = 0,
    last = ''
  let outgoing: HTMLCanvasElement | null = null,
    opacity = 0

  function draw(still?: Pose) {
    request = 0
    if (!width || !height || disposed) return
    const picture = still ?? read(),
      state = opticsView(picture)
    const { close, release, time } = state,
      f = flight(time)
    frame(camera, state, width, height)
    const { heat, layers } = picture
    const section = heat ? sectionAt(heat, layers) : undefined
    const covered = images.draw(picture, width, height, renderer.getPixelRatio(), camera, f, section)
    // The lock is an event, not a property of a pose. Restoring a link,
    // turning back or taking a share snapshot never triggers a new glint.
    let sweep = -1
    if (!still && Number.isFinite(latched)) {
      const elapsed = (performance.now() - latched) / 918
      if (elapsed < 1 && picture.wings === 1 && time === 1 && !picture.focus && !picture.compare && !worldPrefersReducedMotion()) {
        sweep = ease(0, 1, elapsed)
        invalidate()
      } else latched = -Infinity
    }
    uniforms.sweep.value = sweep
    if (!still && outgoing && opacity > 0) images.dissolve(outgoing, opacity)
    const record = () => !still && film({ scene, camera, renderer, state, flight: f, picture, sweep })
    renderer.info.reset()
    if (covered) {
      record()
      return
    }
    launcher(close, release)
    const pose = telescope(f)
    platform(f)
    shade(f)
    const isolated = (uniforms.isolated.value = section?.isolated ?? 0)
    uniforms.heat.value = heat
    for (let i = 0; i < 5; i++) uniforms.lift.value[i] = section?.lift[i] ?? 0
    hardware.visible = mirror.visible = isolated < 1
    ties.material.opacity = 0.64 * ease(0.022, 0.12, f.portBoom) * (1 - isolated)
    const { left, right, joint, rods } = pose
    const bars = [left.base, left.head, right.base, right.head, ...rods]
    bars.forEach((p, i) => uniforms.support.value[i].set(...p))
    uniforms.secondary.value.set(...pose.centre).lerp(v().set(...joint), 0.44)
    const centre = uniforms.centre.value.set(0, vertex.y + f.lift, vertex.z)
    uniforms.earthSize.value = 0.286 / (1 + time * 38)
    uniforms.packed.value = 1 - ease(0, 0.28, f.forward)
    uniforms.tension.value = f.layer5
    uniforms.shine.value = ease(0.36, 0.615, time) * ease(0.4, 1.55, camera.position.y) * (1 - isolated)
    // Both wings turn entirely inside the shadow of the taut shield and
    // centre deck. Only the reflection changes after the radiator opens.
    const key = isolated === 1 ? 'section' : [close, release, Math.min(time, wingsReady)].join(',')
    if (last !== key) {
      // Directional source. Change attitude as the rocket falls away.
      const light = uniforms.sun.value
        .copy(source)
        .lerp(hot, ease(0.28, 1, release))
        .normalize()
      const y = release < 1 ? 5.58 : 2.4
      sunCamera.position.copy(light).multiplyScalar(31)
      sunCamera.position.y += y
      sunCamera.lookAt(0, y, 0)
      sunCamera.updateMatrixWorld()
      uniforms.sunView.value.multiplyMatrices(sunCamera.projectionMatrix, sunCamera.matrixWorldInverse)
      rays.visible = false
      scene.overrideMaterial = silhouette
      skyMap.background.visible = false
      renderer.setRenderTarget(shadow)
      if (isolated === 1) renderer.clear()
      else renderer.render(scene, sunCamera)
      scene.overrideMaterial = null
      skyMap.background.visible = true
      last = key
    }
    if (uniforms.shine.value > 0) {
      // Trace the image of the actual mirror through the shield's mean plane.
      virtual.position.copy(camera.position)
      virtual.position.y = 1.36 - camera.position.y
      virtual.lookAt(centre)
      virtual.fov = 2 * T.MathUtils.radToDeg(Math.atan(6 / virtual.position.distanceTo(centre)))
      virtual.updateProjectionMatrix()
      virtual.updateMatrixWorld()
      uniforms.reflectedView.value.multiplyMatrices(virtual.projectionMatrix, virtual.matrixWorldInverse)
      renderer.setRenderTarget(reflected)
      renderer.setClearColor(0, 0)
      renderer.render(opticsGroup, virtual)
    }
    if (isolated > 0 && isolated < 1) {
      // Only during the fade. Draw the actual sky and foil at this angle
      // once, then dissolve each visible piece of hardware into this view.
      behind.setSize(Math.ceil(canvas.width * 0.67), Math.ceil(canvas.height * 0.67))
      hardware.visible = mirror.visible = ties.visible = rays.visible = false
      renderer.setRenderTarget(behind)
      renderer.render(scene, camera)
      hardware.visible = mirror.visible = ties.visible = true
    }
    rays.material.uniforms.strength.value = picture.wings ? 0 : heat * (1 - isolated)
    rays.visible = rays.material.uniforms.strength.value > 0
    renderer.setRenderTarget(null)
    renderer.setClearColor(0x030305, 1)
    record()
    renderer.render(scene, camera)
    if (picture === opening && !outgoing) images.retainOpening(canvas)
  }
  function measure() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || (width === w && height === h)) return
    const ratio = Math.min(Math.sqrt(2700000 / (w * h)), Math.max(1.18, Math.min(devicePixelRatio, 2.4)))
    setViewport(w, h, ratio)
    invalidate()
  }
  function setViewport(w: number, h: number, ratio: number) {
    width = w
    height = h
    renderer.setDrawingBufferSize(w, h, ratio)
    renderer.getDrawingBufferSize(uniforms.screenSize.value)
    plate.width = canvas.width
    plate.height = canvas.height
    skyMap.resize(ratio)
  }
  const observer = new ResizeObserver(measure)
  observer.observe(canvas)
  measure()
  function restore() {
    last = ''
    invalidate()
  }
  canvas.addEventListener('webglcontextrestored', restore)
  function snapshot(still?: Pose) {
    cancelAnimationFrame(request)
    draw(still)
    const copy = document.createElement('canvas')
    copy.width = canvas.width
    copy.height = canvas.height
    const ctx = copy.getContext('2d')!
    ctx.drawImage(canvas, 0, 0)
    ctx.drawImage(plate, 0, 0, copy.width, copy.height)
    return copy
  }
  return {
    invalidate,
    catchLight() {
      if (!worldPrefersReducedMotion()) {
        latched = performance.now()
        invalidate()
      }
    },
    hold() {
      outgoing = snapshot()
      opacity = 1
    },
    fade(value: number) {
      if (!outgoing) return
      opacity = value
      if (!value) outgoing = null
      invalidate()
    },
    capture(tx: Tx, moment: Moment) {
      if (disposed || !width || !height) return null
      const live = [width, height, renderer.getPixelRatio()] as const
      const { w, h } = cardView(moment)
      // The drawing buffer is transient. Finish both the read and restore
      // synchronously, without changing the canvas CSS or the live pose.
      try {
        setViewport(w, h, 1)
        return cardImage(snapshot(momentPose(moment)), tx, moment)
      } finally {
        setViewport(...live)
        cancelAnimationFrame(request)
        draw()
      }
    },
    dispose() {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(request)
      canvas.removeEventListener('webglcontextrestored', restore)
      images.dispose()
      skyMap.dispose()
      scene.remove(skyMap.background)
      const materials = new Set<T.Material>()
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose()
          materials.add(o.material)
        }
      })
      for (const m of materials) m.dispose()
      for (const texture of [earth, wrinkled, shadow, reflected, behind, silhouette]) texture.dispose()
      renderer.dispose()
    },
  }
}
