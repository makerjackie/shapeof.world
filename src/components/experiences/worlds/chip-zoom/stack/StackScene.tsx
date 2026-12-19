import { memo, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing'
import {
  AdditiveBlending, BackSide, BoxGeometry, Color, DirectionalLight, DoubleSide, FogExp2, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3,
  type WebGLRenderer,
} from 'three'
import type { StackFile } from './czs'
import { createStackUniforms, prismGeometry, prismMaterials, sectionTraps, type GrowMode, type LayerLook, type StackUniforms } from './prism'
import { fitPose, POSES, SCAN, scanState, type Shot, type ShotPose } from './shots'
import { BUILD_ORDER, LICON_ON_POLY_Z0, STACK, SURFACE, builtBelow, type BuildLayer, type LayerId } from './sky130'

export type StackData = { corner: StackFile; cells: StackFile }
export type FrameInfo = { exag: number; layer: BuildLayer | null; sweep: number; shot: Shot }
export type LabelAnchor = { id: string; at: [number, number, number]; offset: [number, number]; el: HTMLElement | null; line: SVGLineElement | null; dot: SVGCircleElement | null }

/** Illustrative colours: one warm-to-cool ramp up the stack so depth reads at a glance.
 * Satin metals (part diffuse) because the real ones sit under glass and oxide. */
const LOOKS: Record<string, LayerLook> = {
  nwell: { color: '#1a2130', metalness: 0.15, roughness: 0.62, fades: true },
  diff: { color: '#2f5a55', metalness: 0.2, roughness: 0.42, fades: true },
  tap: { color: '#34506a', metalness: 0.2, roughness: 0.42, fades: true },
  poly: { color: '#8e3a2e', metalness: 0.2, roughness: 0.42, fades: true },
  licon: { color: '#8a8782', metalness: 0.75, roughness: 0.4, fades: true },
  pcon: { color: '#8a8782', metalness: 0.75, roughness: 0.4, fades: true },
  li1: { color: '#c49a5a', metalness: 0.7, roughness: 0.38, fades: true },
  mcon: { color: '#8a8782', metalness: 0.75, roughness: 0.4, fades: true },
  met1: { color: '#bf9472', metalness: 0.68, roughness: 0.4 },
  via1: { color: '#7d7a76', metalness: 0.75, roughness: 0.42 },
  met2: { color: '#d8b98a', metalness: 0.66, roughness: 0.38 },
  via2: { color: '#7d7a76', metalness: 0.75, roughness: 0.42 },
  met3: { color: '#d9cfbf', metalness: 0.66, roughness: 0.36 },
  via3: { color: '#7d7a76', metalness: 0.75, roughness: 0.42 },
  met4: { color: '#c3c8cf', metalness: 0.66, roughness: 0.34 },
  via4: { color: '#808084', metalness: 0.75, roughness: 0.4 },
  met5: { color: '#dfe6ee', metalness: 0.66, roughness: 0.3 },
  pad: { color: '#eceae4', metalness: 0.6, roughness: 0.62 },
}
/** Contacts and vias that grow with each conductor during the scan. */
const FEEDS: Record<BuildLayer, string[]> = {
  li1: ['licon', 'pcon'], met1: ['mcon'], met2: ['via1'], met3: ['via2'], met4: ['via3'], met5: ['via4'],
}

type LayerMesh = { id: string; stackId: LayerId; mesh: Mesh; setMode: (m: GrowMode) => void; setCut: (box: [number, number, number, number] | null) => void }

/** Terraced cutaway for the close-up: each conductor is cut back a little further than the one
 * below it, and each via with the conductor it stands on, so every level shows as a step and
 * the vias stand as posts. Index 0 is never cut. */
const TERRACE: Record<string, number> = {
  licon: 0, pcon: 0, li1: 1, mcon: 1,
  met1: 2, via1: 2, met2: 3, via2: 3, met3: 4, via3: 4, met4: 5, via4: 5, met5: 6, pad: 6,
}
function terraceBox(level: number, patch: [number, number, number, number], center: [number, number]): [number, number, number, number] | null {
  if (level <= 0) return null
  const [cx, cy] = center
  const hx = 4.2 + 2.9 * (level - 1), hy = 2.6 + 2.2 * (level - 1)
  return [Math.max(patch[0] + 0.5, cx - hx), Math.max(patch[1] + 0.5, cy - hy), Math.min(patch[2] - 0.5, cx + hx), Math.min(patch[3] - 0.5, cy + hy)]
}

function buildLayers(data: StackData, uniforms: StackUniforms): LayerMesh[] {
  const out: LayerMesh[] = []
  for (const file of [data.cells, data.corner]) {
    const [ox, oy] = [file.origin[0] - data.corner.origin[0], file.origin[1] - data.corner.origin[1]]
    for (const section of file.sections) {
      const id = section.layer
      const stackId = (id === 'pcon' ? 'licon' : id) as LayerId
      const layer = STACK[stackId]
      if (!layer) continue
      const decoded = sectionTraps(section)
      const axis = decoded.axis
      let traps = decoded.data
      if (ox || oy) {
        // Both files share one frame: the corner window's origin. Copy, never shift the decoded data in place.
        traps = traps.slice()
        const dx = axis === 'h' ? ox : oy, dy = axis === 'h' ? oy : ox
        for (let i = 0; i < traps.length; i += 6) { traps[i] += dy; traps[i + 1] += dy; traps[i + 2] += dx; traps[i + 3] += dx; traps[i + 4] += dx; traps[i + 5] += dx }
      }
      const z0 = id === 'pcon' ? LICON_ON_POLY_Z0 : layer.z0
      const look = LOOKS[id] ?? LOOKS.met1
      const { material, depth, setMode, setCut } = prismMaterials(uniforms, axis, z0, layer.z1, look)
      const mesh = new Mesh(prismGeometry(traps, axis), material)
      mesh.customDepthMaterial = depth
      mesh.frustumCulled = false
      mesh.castShadow = layer.material !== 'well' && layer.material !== 'active'
      mesh.receiveShadow = true
      // Draw the top of the stack first so lower layers are rejected early.
      mesh.renderOrder = -layer.z0
      mesh.name = id
      out.push({ id, stackId, mesh, setMode, setCut })
    }
  }
  return out
}

/** A dim studio: one broad warm softbox, a cool strip opposite, a faint floor bounce. */
function studioEnvironment(renderer: WebGLRenderer) {
  const scene = new Scene()
  const sphere = new Mesh(new SphereGeometry(10, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; void main(){
      float up = vDir.y;
      // Camera space (the scene rotates this map with the camera): -z is straight ahead.
      // Near-black dome; a warm low glow ahead is what the flat metal tops reflect.
      float ahead = max(0.0, -vDir.z);
      vec3 sky = vec3(0.005,0.006,0.008);
      sky += vec3(0.55,0.36,0.20) * pow(ahead, 6.0) * exp(-pow((up - 0.16) * 5.0, 2.0));
      sky += vec3(0.020,0.028,0.045) * exp(-pow((up - 0.05) * 9.0, 2.0));
      gl_FragColor = vec4(sky, 1.0); }`,
  }))
  scene.add(sphere)
  const panel = (w: number, h: number, color: string, intensity: number, pos: [number, number, number]) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), side: DoubleSide }))
    m.position.set(...pos); m.lookAt(0, 0, 0); scene.add(m)
  }
  panel(10, 1.1, '#ffe2bf', 1.6, [0, 2.6, -9])    // warm strip ahead, low: a sheen on every top
  panel(14, 0.45, '#9fbcff', 2.2, [9, 1.2, -2])   // cool strip to the right: edges of side walls
  panel(3, 3, '#ffffff', 0.35, [-2, 9, 2])        // small soft top
  const pmrem = new PMREMGenerator(renderer)
  const env = pmrem.fromScene(scene, 0.035).texture
  pmrem.dispose()
  scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose() } })
  return env
}

function Studio() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const env = studioEnvironment(gl)
    scene.environment = env
    scene.environmentIntensity = 0.85
    scene.background = new Color('#06080a')
    scene.fog = new FogExp2('#06080a', 0)
    return () => { scene.environment = null; env.dispose() }
  }, [gl, scene])
  return null
}

function Substrate({ uniforms }: { uniforms: StackUniforms }) {
  const mesh = useMemo(() => {
    const depth = 80
    const geometry = new BoxGeometry(640, depth, 640)
    geometry.translate(320, -depth / 2, -320)
    const material = new MeshStandardMaterial({ color: '#171b22', metalness: 0.45, roughness: 0.42, envMapIntensity: 0.7 })
    const m = new Mesh(geometry, material)
    m.receiveShadow = true
    return m
  }, [])
  useFrame(() => { mesh.position.y = SURFACE * uniforms.uExag.value })
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as MeshStandardMaterial).dispose() }, [mesh])
  return <primitive object={mesh} />
}

/** The top of the oxide and passivation: drawn only as a faint reflection, so the wiring
 * below stays visible but the die reads as one glazed block. */
function Glaze({ uniforms, show }: { uniforms: StackUniforms; show: MutableRefObject<boolean> }) {
  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(640, 640)
    geometry.rotateX(-Math.PI / 2)
    geometry.translate(320, 0, -320)
    const material = new MeshStandardMaterial({ color: '#000000', metalness: 0, roughness: 0.12, transparent: true, depthWrite: false, blending: AdditiveBlending, envMapIntensity: 1.6 })
    const m = new Mesh(geometry, material)
    m.renderOrder = 5
    return m
  }, [])
  useFrame(() => {
    mesh.visible = show.current
    mesh.position.y = (STACK.met5.z1 + 0.35) * uniforms.uExag.value
  })
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as MeshStandardMaterial).dispose() }, [mesh])
  return <primitive object={mesh} />
}

/** The exposure slit: a thin vertical sheet of light standing on the wafer. */
function Slit({ uniforms, active }: { uniforms: StackUniforms; active: MutableRefObject<boolean> }) {
  const mesh = useMemo(() => {
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      uniforms: { uColor: { value: new Color('#b9ccff') }, uPower: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uPower; varying vec2 vUv;
        void main(){
          // vUv.x runs along the slit, vUv.y up from the wafer.
          float rise = pow(1.0 - vUv.y, 3.0);
          float ends = smoothstep(0.0, 0.18, min(vUv.x, 1.0 - vUv.x));
          gl_FragColor = vec4(uColor * rise * uPower * ends * 0.55, 1.0);
        }`,
    })
    const geometry = new PlaneGeometry(1, 1)
    geometry.rotateY(Math.PI / 2)
    const m = new Mesh(geometry, material)
    m.renderOrder = 10
    return m
  }, [])
  useFrame(() => {
    const material = mesh.material as ShaderMaterial
    const exag = uniforms.uExag.value
    const on = active.current && uniforms.uSlitPower.value > 0.01
    mesh.visible = on
    if (!on) return
    const length = 220, height = 14 * exag
    mesh.scale.set(1, height, length)
    mesh.position.set(uniforms.uSweep.value, SURFACE * exag + height / 2, -(SCAN_CENTER_Y))
    material.uniforms.uPower.value = uniforms.uSlitPower.value
  })
  return <primitive object={mesh} />
}
const SCAN_CENTER_Y = 530

type RigState = { azimuth: number; elevation: number; distance: number; target: Vector3; fov: number; exag: number }

function poseToState(pose: ShotPose): RigState {
  return { azimuth: pose.azimuth, elevation: pose.elevation, distance: pose.distance, target: new Vector3(...pose.target), fov: pose.fov, exag: pose.exag }
}

/** Camera: eases between shots, drifts slowly, and yields to the user's drag, wheel and pinch. */
function Rig({ shot, playing, reduced, uniforms, revision, onInteract, debugPose, focus }: {
  shot: Shot; playing: boolean; reduced: boolean; uniforms: StackUniforms; revision: number; onInteract: () => void; debugPose: ShotPose | null
  focus: MutableRefObject<{ point: Vector3; range: number }>
}) {
  const { camera, gl, size, scene } = useThree()
  const aspect = size.width / Math.max(1, size.height)
  const goal = useMemo(() => poseToState(debugPose ?? fitPose(POSES[shot], aspect)), [shot, aspect, debugPose])
  const current = useRef<RigState>(poseToState(debugPose ?? fitPose(POSES[shot], aspect)))
  const user = useRef({ azimuth: 0, elevation: 0, zoom: 0, active: false, lastInput: -1e9 })
  const clock = useRef({ t: 0, drift: 0 })
  const first = useRef(true)
  useEffect(() => { user.current.azimuth = 0; user.current.elevation = 0; user.current.zoom = 0 }, [shot, revision])
  useEffect(() => {
    const el = gl.domElement
    let drag: { x: number; y: number; id: number } | null = null
    const pointers = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null }
      el.setPointerCapture(e.pointerId)
      user.current.active = true; onInteract()
    }
    const move = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch > 0) user.current.zoom = Math.max(-1.2, Math.min(0.9, user.current.zoom - Math.log(d / pinch)))
        pinch = d
      } else if (drag && drag.id === e.pointerId) {
        user.current.azimuth -= (e.clientX - drag.x) * 0.22
        user.current.elevation = Math.max(-current.current.elevation + 4, Math.min(80 - current.current.elevation, user.current.elevation + (e.clientY - drag.y) * 0.16))
        drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
      }
      user.current.lastInput = performance.now()
    }
    const up = (e: PointerEvent) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = 0; if (!pointers.size) { drag = null; user.current.active = false } }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      user.current.zoom = Math.max(-1.2, Math.min(0.9, user.current.zoom + e.deltaY * 0.0012))
      user.current.lastInput = performance.now(); onInteract()
    }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel)
    }
  }, [gl, onInteract])
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05)
    const c = current.current, g = goal
    const k = first.current || reduced ? 1 : 1 - Math.exp(-step * 1.6)
    first.current = false
    c.azimuth += (g.azimuth - c.azimuth) * k
    c.elevation += (g.elevation - c.elevation) * k
    c.distance = Math.exp(Math.log(c.distance) + (Math.log(g.distance) - Math.log(c.distance)) * k)
    c.target.lerp(g.target, k)
    c.fov += (g.fov - c.fov) * k
    c.exag = Math.exp(Math.log(c.exag) + (Math.log(g.exag) - Math.log(c.exag)) * k)
    const idle = performance.now() - user.current.lastInput > 4000 && !user.current.active
    if (playing && !reduced && idle) clock.current.drift += step
    const pose = POSES[shot]
    const sway = reduced ? 0 : Math.sin((clock.current.drift / pose.period) * Math.PI * 2) * pose.swing
    const azimuth = (c.azimuth + sway + user.current.azimuth) * Math.PI / 180
    const elevation = Math.max(3, Math.min(85, c.elevation + user.current.elevation)) * Math.PI / 180
    const distance = c.distance * Math.exp(user.current.zoom)
    const exag = c.exag
    uniforms.uExag.value = exag
    const tx = c.target.x, ty = c.target.y, tz = c.target.z * exag
    const horizontal = Math.cos(elevation) * distance
    // Azimuth 0 looks toward +y (world -z); the camera sits behind the target.
    camera.position.set(tx - Math.sin(azimuth) * horizontal, tz + Math.sin(elevation) * distance, -(ty - Math.cos(azimuth) * horizontal))
    camera.lookAt(tx, tz, -ty)
    const cam = camera as PerspectiveCamera
    cam.fov = c.fov
    cam.near = Math.max(0.02, distance * 0.02)
    cam.far = distance * 12 + 2000
    cam.updateProjectionMatrix()
    uniforms.uCamera.value = [camera.position.x, camera.position.y, camera.position.z]
    // The studio turns with the camera so the warm glow always sits behind the subject.
    scene.environmentRotation.set(0, -azimuth, 0)
    focus.current.point.set(tx, tz, -ty)
    focus.current.range = distance * (shot === 'cells' ? 0.42 : shot === 'corner' ? 0.95 : 0.9)
  }, -2)
  return null
}

/** Developer aid: ?czlight=key,env,rim,keyAzimuth,keyElevation (intensities; degrees relative to the view). */
const LIGHT_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czlight')?.split(',').map(Number)
  return v && v.length === 5 && v.every(Number.isFinite) ? v : null
})()
/** Developer aid: ?czq=post,msaa,lod (post 0|1, MSAA samples, lod 0|1) for measuring cost. */
const QUALITY_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czq')?.split(',').map(Number)
  return v && v.length === 3 && v.every(Number.isFinite) ? { post: v[0] > 0, msaa: v[1], lod: v[2] > 0 } : null
})()
/** In the wide corner view the smallest posts are far below a pixel: skip them there. */
const WIDE_SKIP = new Set(['via1', 'via2'])

/** Key light relative to the view: degrees clockwise from straight ahead, and elevation.
 * The close-up needs a high light to reach the floor of the cutaway. */
const KEY: Record<Shot, { azimuth: number; elevation: number }> = {
  corner: { azimuth: 132, elevation: 24 }, scan: { azimuth: 120, elevation: 32 }, cells: { azimuth: 105, elevation: 58 },
}
const GLASS: Record<Shot, number> = { corner: 0.075, scan: 0.05, cells: 0.03 }

function Lights({ shot, uniforms }: { shot: Shot; uniforms: StackUniforms }) {
  const key = useRef<DirectionalLight>(null!)
  const rim = useRef<DirectionalLight>(null!)
  const { gl, scene } = useThree()
  const lastExag = useRef(0)
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  useFrame(() => {
    const light = key.current
    const pose = POSES[shot]
    const [tx, ty] = pose.target
    const reach = Math.max(30, pose.distance * 0.9)
    // Camera-relative: a raking key from the front-right, a cool rim from behind the subject.
    const az = pose.azimuth * Math.PI / 180
    const look = [Math.sin(az), Math.cos(az)], right = [Math.cos(az), -Math.sin(az)]
    light.target.position.set(tx, 0, -ty)
    light.target.updateMatrixWorld()
    const keyAz = ((LIGHT_OVERRIDE?.[3] ?? KEY[shot].azimuth) * Math.PI) / 180, keyEl = ((LIGHT_OVERRIDE?.[4] ?? KEY[shot].elevation) * Math.PI) / 180
    uniforms.uGlassK.value += (GLASS[shot] - uniforms.uGlassK.value) * 0.08
    // Direction toward the light, rotated from the view direction (clockwise seen from above).
    const lx = look[0] * Math.cos(keyAz) + right[0] * Math.sin(keyAz), ly = look[1] * Math.cos(keyAz) + right[1] * Math.sin(keyAz)
    const kx = tx + lx * Math.cos(keyEl) * reach, ky = ty + ly * Math.cos(keyEl) * reach
    light.position.set(kx, Math.sin(keyEl) * reach, -ky)
    const r = rim.current
    r.target.position.set(tx, 0, -ty)
    r.target.updateMatrixWorld()
    r.position.set(tx + (look[0] - right[0] * 0.55) * reach, reach * 0.28, -(ty + (look[1] - right[1] * 0.55) * reach))
    r.intensity = shot === 'corner' ? 1.15 : 1.3
    const cam = light.shadow.camera
    const half = Math.min(340, reach * 1.25)
    if (cam.right !== half) {
      cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 1; cam.far = reach * 4
      cam.updateProjectionMatrix()
      gl.shadowMap.needsUpdate = true
    }
    const exag = uniforms.uExag.value
    if (Math.abs(exag - lastExag.current) > 0.01 || uniforms.uSlitPower.value > 0.01) { gl.shadowMap.needsUpdate = true; lastExag.current = exag }
    const fog = scene.fog as FogExp2 | null
    if (fog) fog.density = 0.55 / Math.max(40, pose.distance * 2.2)
    if (LIGHT_OVERRIDE) { light.intensity = LIGHT_OVERRIDE[0]; scene.environmentIntensity = LIGHT_OVERRIDE[1]; r.intensity = LIGHT_OVERRIDE[2] }
  })
  return <>
    <hemisphereLight args={['#9fb4cc', '#07080a', 0.22]} />
    <directionalLight ref={key} intensity={2.3} color="#ffe4c4" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
    <directionalLight ref={rim} intensity={1.6} color="#8fb2ff" />
  </>
}

function Layers({ data, uniforms, shot, playing, reduced, startLayer, startProgress, onFrame }: {
  data: StackData; uniforms: StackUniforms; shot: Shot; playing: boolean; reduced: boolean; startLayer: BuildLayer
  startProgress: number; onFrame: (info: FrameInfo) => void
}) {
  const layers = useMemo(() => buildLayers(data, uniforms), [data, uniforms])
  const { gl } = useThree()
  // A shared link may start partway through the first sweep; later changes start from zero.
  const time = useRef(startProgress * SCAN.seconds)
  const previous = useRef({ shot, startLayer })
  const lastLayer = useRef<BuildLayer | null>(null)
  useEffect(() => {
    // Compare with the last values (effects run twice in development, so no first-run flag).
    if (previous.current.shot !== shot || previous.current.startLayer !== startLayer) time.current = 0
    previous.current = { shot, startLayer }
    gl.shadowMap.needsUpdate = true
  }, [shot, startLayer, gl])
  // The shadow map is static between changes: render it again once the layers exist.
  useEffect(() => { gl.shadowMap.needsUpdate = true }, [layers, gl])
  useEffect(() => () => layers.forEach(({ mesh }) => { mesh.geometry.dispose(); (mesh.material as MeshStandardMaterial).dispose(); mesh.customDepthMaterial?.dispose() }), [layers])
  const patch = useMemo((): [number, number, number, number] => {
    const [ox, oy] = [data.cells.origin[0] - data.corner.origin[0], data.cells.origin[1] - data.corner.origin[1]]
    return [ox, oy, ox + data.cells.size[0], oy + data.cells.size[1]]
  }, [data])
  useFrame((_, dt) => {
    if (playing) time.current += Math.min(dt, 0.05)
    const scanning = shot === 'scan'
    const scan = scanning ? scanState(time.current, startLayer, reduced) : null
    const building = scan?.layer ?? null
    uniforms.uSweep.value = scan ? scan.x : 1e9
    uniforms.uSlitPower.value = scan ? scan.power : 0
    const lod = QUALITY_OVERRIDE ? QUALITY_OVERRIDE.lod : true
    for (const layer of layers) {
      layer.mesh.visible = builtBelow(layer.stackId, building) && !(lod && shot === 'corner' && WIDE_SKIP.has(layer.id))
      let mode: GrowMode = 0
      if (building && scan && !scan.done) {
        if (layer.id === building) mode = 1
        else if (FEEDS[building].includes(layer.id)) mode = 2
      }
      layer.setMode(mode)
      layer.setCut(shot === 'cells' ? terraceBox(TERRACE[layer.id] ?? 0, patch, [POSES.cells.target[0], POSES.cells.target[1]]) : null)
    }
    const fadeAt = shot === 'cells' ? 400 : 160
    uniforms.uFade.value = [fadeAt, fadeAt * 1.6]
    if (building !== lastLayer.current) { lastLayer.current = building; gl.shadowMap.needsUpdate = true }
    onFrame({ exag: uniforms.uExag.value, layer: building, sweep: scan?.progress ?? 1, shot })
  }, -1)
  return <>{layers.map((l) => <primitive key={l.id + l.mesh.uuid} object={l.mesh} />)}</>
}

/** Project label anchors to the screen and move their DOM nodes (no React re-render). */
function Labels({ anchors, uniforms }: { anchors: MutableRefObject<LabelAnchor[]>; uniforms: StackUniforms }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new Vector3(), [])
  useFrame(() => {
    for (const a of anchors.current) {
      if (!a.el) continue
      v.set(a.at[0], a.at[2] * uniforms.uExag.value, -a.at[1]).project(camera)
      const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height
      const visible = v.z < 1 && x > -40 && x < size.width + 40 && y > -40 && y < size.height + 40
      a.el.style.opacity = visible ? '' : '0'
      a.el.style.setProperty('--ax', `${x.toFixed(1)}px`)
      a.el.style.setProperty('--ay', `${y.toFixed(1)}px`)
      if (a.dot) { a.dot.setAttribute('cx', x.toFixed(1)); a.dot.setAttribute('cy', y.toFixed(1)); a.dot.style.opacity = visible ? '' : '0' }
      if (a.line) {
        a.line.setAttribute('x1', x.toFixed(1)); a.line.setAttribute('y1', y.toFixed(1))
        a.line.setAttribute('x2', (x + a.offset[0]).toFixed(1)); a.line.setAttribute('y2', (y + a.offset[1]).toFixed(1))
        a.line.style.opacity = visible ? '' : '0'
      }
    }
  })
  return null
}

function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current !== 4) return
    // First frames with the real layout on screen: measurable from tests and audits.
    performance.mark('chip-zoom:stack-ready')
    onReady()
  })
  return null
}

export type StackSceneProps = {
  data: StackData | null
  shot: Shot
  playing: boolean
  reduced: boolean
  startLayer: BuildLayer
  startProgress: number
  revision: number
  quality: 'high' | 'mobile' | 'low'
  anchors: MutableRefObject<LabelAnchor[]>
  debugPose: ShotPose | null
  onFrame: (info: FrameInfo) => void
  onReady: () => void
  onInteract: () => void
}

/** Keeps the depth of field focused on the rig's look-at point. */
function Focus({ effect, focus }: { effect: MutableRefObject<DepthOfFieldEffect | null>; focus: MutableRefObject<{ point: Vector3; range: number }> }) {
  useFrame(() => {
    const dof = effect.current
    if (!dof) return
    if (dof.target !== focus.current.point) dof.target = focus.current.point
    dof.cocMaterial.focusRange = focus.current.range
  }, -1)
  return null
}

export const StackScene = memo(function StackScene(props: StackSceneProps) {
  const uniforms = useMemo(() => createStackUniforms(), [])
  const slitActive = useRef(false)
  slitActive.current = props.shot === 'scan'
  const glazed = useRef(true)
  glazed.current = props.shot === 'corner'
  const pose = POSES[props.shot]
  const focus = useRef({ point: new Vector3(), range: 100 })
  const dof = useRef<DepthOfFieldEffect | null>(null)
  const high = props.quality === 'high'
  const mobile = props.quality === 'mobile'
  return <Canvas
    dpr={high || mobile ? [1, 2] : [1, 1.25]}
    shadows="percentage"
    gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
    camera={{ fov: pose.fov, near: 1, far: 5000, position: [900, 120, 200] }}
    onCreated={({ gl }) => { gl.toneMappingExposure = 1.0 }}
  >
    <Studio />
    <Lights shot={props.shot} uniforms={uniforms} />
    <Substrate uniforms={uniforms} />
    {props.data && <Layers data={props.data} uniforms={uniforms} shot={props.shot} playing={props.playing} reduced={props.reduced} startLayer={props.startLayer} startProgress={props.startProgress} onFrame={props.onFrame} />}
    <Slit uniforms={uniforms} active={slitActive} />
    <Glaze uniforms={uniforms} show={glazed} />
    <Rig shot={props.shot} playing={props.playing} reduced={props.reduced} uniforms={uniforms} revision={props.revision} onInteract={props.onInteract} debugPose={props.debugPose} focus={focus} />
    <Focus effect={dof} focus={focus} />
    <Labels anchors={props.anchors} uniforms={uniforms} />
    {props.data && <Ready onReady={props.onReady} />}
    {(QUALITY_OVERRIDE?.post ?? true) && <EffectComposer multisampling={QUALITY_OVERRIDE?.msaa ?? (high ? 4 : mobile ? 2 : 0)} enableNormalPass={false}>
      <DepthOfField ref={dof} focusDistance={pose.distance} focusRange={pose.distance} bokehScale={high ? 2.2 : mobile ? 2.6 : 1.5} resolutionScale={0.5} />
      <Bloom mipmapBlur intensity={0.45} luminanceThreshold={0.9} luminanceSmoothing={0.15} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.32} darkness={0.62} />
      {/* Film grain changes every frame: leave it out when motion is reduced. */}
      <Noise opacity={props.reduced ? 0 : 0.035} premultiply />
    </EffectComposer>}
  </Canvas>
})
