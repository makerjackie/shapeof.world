import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { bus } from './bus'
import { frame, type View } from './camera'
import { fairing } from './fairing'
import { ease, flight, vertex } from './model'
import { optics } from './optics'
import { shield } from './shield'
import { sky } from './sky'
import { surfaceVertex, metal } from './surfaces'
import { blanket, gold } from './reflections'

const v = () => new T.Vector3()

/** A single on-demand render. No background loop, even for the star field. */
export function theatre(canvas: HTMLCanvasElement, read: () => View) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.info.autoReset = false
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(29, 1, .4, 240)
  const sunCamera = new T.OrthographicCamera(-12,12,12,-12,.3,62)
  const virtual = new T.PerspectiveCamera(30,1,.5,240)
  const size = 2048
  const depth = new T.DepthTexture(size,size,T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const shadow = new T.WebGLRenderTarget(size,size,{ depthTexture: depth, format:T.RedFormat })
  const silhouette = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  const reflected = new T.WebGLRenderTarget(512,512,{ minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
  const opticsGroup = new T.Group()
  scene.add(opticsGroup)

  let request = 0, disposed = false
  function invalidate() {
    if (!disposed && !request) request = requestAnimationFrame(draw)
  }
  const skyMap = sky(invalidate)
  scene.add(skyMap.stars)
  const loader = new T.TextureLoader()
  const wrinkled = loader.load(new URL('./art/foil-normal.webp',import.meta.url).href, () => {
    uniforms.wrinkles.value = 1
    invalidate()
  })
  wrinkled.wrapS = wrinkled.wrapT = T.RepeatWrapping
  wrinkled.anisotropy = 2
  const earth = loader.load(new URL('./art/earth.webp',import.meta.url).href,invalidate)
  earth.wrapS = T.RepeatWrapping
  const uniforms = {
    sun: { value: v() }, centre: { value: v() }, support: { value: Array.from({length:8},v) }, secondary: { value: v() },
    texel: { value: 1/size }, sunView: { value: new T.Matrix4() }, shadowDepth: { value: depth },
    foil: { value: wrinkled }, wrinkles: { value: 0 }, stars: { value: skyMap.starMap }, earth: { value: earth },
    earthAxis: { value: new T.Vector3(-.542,-.098,-.835).normalize() }, earthSize: { value: .427 },
    reflectedView: { value: new T.Matrix4() }, image: { value: reflected.texture }, shine: { value: 0 },
    packed: { value: 1 }, tension: { value: 0 },
  }
  const material = (fragmentShader: string) => new T.ShaderMaterial({ vertexShader: surfaceVertex, fragmentShader, uniforms, side: T.DoubleSide })
  const hardware = material(metal), mirror = material(gold), cover = material(blanket)
  const payload = new T.Group()
  scene.add(payload)
  const launcher = fairing(scene,hardware)
  const telescope = optics(opticsGroup,hardware,mirror)
  const platform = bus(payload,hardware)
  const shade = shield(payload,hardware,cover)
  const source = v().set(.365,.655,.846).normalize()
  const hot = v().set(-.19,-1,.15).normalize()
  let width = 0, height = 0, last = ''

  function draw() {
    request = 0
    if (!width || !height || disposed) return
    const state = read()
    const {close,release,time} = state, f = flight(time)
    renderer.info.reset()
    launcher(close,release)
    const pose = telescope(f)
    platform(f)
    shade(f)
    const {left,right,joint,rods} = pose
    const bars = [left.base,left.head,right.base,right.head,...rods]
    bars.forEach((p,i) => uniforms.support.value[i].set(...p))
    uniforms.secondary.value.set(...pose.centre).lerp(v().set(...joint), .44)
    const centre = uniforms.centre.value.set(0, vertex.y+f.lift,vertex.z)
    uniforms.earthSize.value = .286 / (1 + time*38)
    uniforms.packed.value = 1 - ease(0,.28,f.forward)
    uniforms.tension.value = f.layer5
    uniforms.shine.value = ease(.36,.615,time)
    frame(camera,state,width,height)
    const key = [close,release,time].join(',')
    if (last !== key) {
      // Directional source. Change attitude as the rocket falls away.
      const light = uniforms.sun.value.copy(source).lerp(hot, ease(.28,1,release)).normalize()
      const y = release < 1 ? 5.58 : 2.4
      sunCamera.position.copy(light).multiplyScalar(31)
      sunCamera.position.y += y
      sunCamera.lookAt(0,y,0)
      sunCamera.updateMatrixWorld()
      uniforms.sunView.value.multiplyMatrices(sunCamera.projectionMatrix,sunCamera.matrixWorldInverse)
      scene.overrideMaterial = silhouette
      skyMap.stars.layers.set(1)
      renderer.setRenderTarget(shadow)
      renderer.render(scene,sunCamera)
      scene.overrideMaterial = null
      skyMap.stars.layers.set(0)
      last = key
    }
    if (uniforms.shine.value > 0) {
      // Trace the image of the actual mirror through the shield's mean plane.
      virtual.position.copy(camera.position)
      virtual.position.y = 1.36-camera.position.y
      virtual.lookAt(centre)
      virtual.fov = 2*T.MathUtils.radToDeg(Math.atan(6/virtual.position.distanceTo(centre)))
      virtual.updateProjectionMatrix()
      virtual.updateMatrixWorld()
      uniforms.reflectedView.value.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse)
      renderer.setRenderTarget(reflected)
      renderer.setClearColor(0,0)
      renderer.render(opticsGroup,virtual)
    }
    renderer.setRenderTarget(null)
    renderer.setClearColor(0x030305,1)
    film({ scene, camera, renderer, state, flight: f })
    renderer.render(scene,camera)
  }
  function measure() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || (width===w && height===h)) return
    width = w
    height = h
    const ratio = Math.min(Math.sqrt(2700000/(w*h)),Math.max(1.18,Math.min(devicePixelRatio,2.4)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(w,h,false)
    skyMap.resize(ratio)
    invalidate()
  }
  const observer = new ResizeObserver(measure)
  observer.observe(canvas)
  measure()
  function restore() { last = ''; invalidate() }
  canvas.addEventListener('webglcontextrestored',restore)
  return {
    invalidate,
    dispose() {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(request)
      canvas.removeEventListener('webglcontextrestored',restore)
      skyMap.dispose()
      scene.remove(skyMap.stars)
      const materials = new Set<T.Material>()
      scene.traverse(o => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose()
          materials.add(o.material)
        }
      })
      for (const m of materials) m.dispose()
      for (const texture of [earth,wrinkled,shadow,reflected,silhouette]) texture.dispose()
      renderer.dispose()
    },
  }
}
