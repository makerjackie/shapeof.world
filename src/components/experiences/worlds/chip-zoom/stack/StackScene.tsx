import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { advance, Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import {
  AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, Color, CustomBlending, DirectionalLight, DoubleSide, Fog, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShaderMaterial,
  HalfFloatType, Sphere, SphereGeometry, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderTarget, type Material, type WebGLRenderer,
} from 'three'
import type { StackFile } from './czs'
import { createStudio, DIE_BODY, DIE_PADS, DIE_RECT, dieGeometry, dieSideMaterial, dieTopMaterial, filmBlocks, GLASS_TOP, placeBox, type DieTextures, type Studio as StudioLights } from './die'
import { FILM_GLSL } from './film'
import { builtLayers, pickDie, pickStack, topOf, type PickHit } from './pick'
import { createStackUniforms, prismGeometry, prismMaterials, rectTrap, sectionTraps, type GrowMode, type LayerLook, type StackUniforms } from './prism'
import { cameraPath, coverFov, FIELD, flightSeconds, LIMITS, MASK, OPENING_MOVE, OPENING_SHOT, pathLift, poseFor, POSES, scanState, SCAN, SCAN_DISTANCE, SCAN_LAYER, SCAN_PREP, SCAN_STILL, windowOpen, ZOOM, zoomNeighbour, type CameraPath, type ScanPhase, type Shot, type ShotPose } from './shots'
import { MacroFocusEffect } from './focus'
import { GLINT, GLINT_PATH, GLINT_T0, glintAt, LENS, pathAt, POOL } from './look'
import { BUILD_ORDER, LICON_ON_POLY_Z0, RESIST_THICKNESS, STACK, SURFACE, builtBelow, type BuildLayer, type LayerId } from './sky130'

export type StackData = { corner: StackFile; cells: StackFile }
export type FrameInfo = { exag: number; layer: BuildLayer | null; progress: number; phase: ScanPhase | null; shot: Shot; x: number; dir: number }
export type LabelAnchor = {
  id: string
  at: [number, number, number]
  /** Leader line from the anchor to the label (px). */
  offset: [number, number]
  side: 'left' | 'right'
  /** Seconds after the camera settles. */
  delay: number
  el: HTMLElement | null
  line: SVGLineElement | null
  dot: SVGCircleElement | null
  /** Optional dimension line between two points (layout µm, true heights). */
  dim?: { a: [number, number, number]; b: [number, number, number] }
  dimEl?: SVGGElement | null
  /** Scan tags ride along the near edge of the field, this far (µm) behind the slit; no leader line. */
  zone?: number
  /** …this high (µm, true scale) above the level's top (default 1.2). */
  lift?: number
}
/** Screen areas labels must stay out of (px, canvas space), and the scale bar's nodes. */
export type Overlay = {
  zones: { x0: number; y0: number; x1: number; y1: number }[]
  scaleBar: HTMLElement | null
  scaleText: HTMLElement | null
}
export type RigApi = { nudge: (azimuth: number, elevation: number, zoom: number) => void; reset: () => void }

/** Materials in their own colours: aluminium is silver-white, titanium nitride gold; the plugs
 * a steel grey; polysilicon a dark satin slate; active area a blue-grey silicon. */
const ALUMINIUM: LayerLook = { color: '#e6e8eb', metalness: 1, roughness: 0.22 }
// Tungsten-grey plugs, satin rather than mirror: lit from the side they stay grey, never black silhouettes.
const PLUG: LayerLook = { color: '#9c9a95', metalness: 0.55, roughness: 0.4, fades: true, edge: 0.12, envMapIntensity: 1.0 }
const LOOKS: Record<string, LayerLook> = {
  nwell: { color: '#1d232b', metalness: 0, roughness: 0.5, fades: true, edge: 0 },
  // Textbook layout colours (illustrative): active area green, polysilicon red-brown.
  // Their real colours are greys (silicon; silicided polysilicon): the close-up turns textbook on the way down.
  diff: { color: '#3f8a5c', real: '#7e878c', metalness: 0.08, roughness: 0.36, fades: true, edge: 0.14, envMapIntensity: 1.5 },
  tap: { color: '#2f6b48', real: '#737c81', metalness: 0.08, roughness: 0.45, fades: true, edge: 0.1, envMapIntensity: 1.3 },
  poly: { color: '#b2543c', real: '#6d6560', metalness: 0.14, roughness: 0.3, fades: true, edge: 0.3, envMapIntensity: 1.6 },
  licon: PLUG, pcon: PLUG, mcon: PLUG,
  li1: { color: '#c9a55a', metalness: 1, roughness: 0.44, fades: true },
  met1: { ...ALUMINIUM, roughness: 0.25 }, met2: { ...ALUMINIUM, roughness: 0.24 }, met3: ALUMINIUM, met4: { ...ALUMINIUM, roughness: 0.2 },
  met5: { ...ALUMINIUM, roughness: 0.18 },
  via1: { ...PLUG, fades: false }, via2: { ...PLUG, fades: false }, via3: { ...PLUG, fades: false }, via4: { ...PLUG, fades: false },
  pad: { color: '#e2e4e8', metalness: 1, roughness: 0.15 },
}
/** Positive photoresist: a glossy amber film (illustrative colour). */
const RESIST: LayerLook = { color: '#b8691f', metalness: 0, roughness: 0.16, edge: 0.1, envMapIntensity: 1.1 }
/** The mask's chrome lines (illustrative). */
const CHROME: LayerLook = { color: '#9aa3ad', metalness: 1, roughness: 0.22, edge: 0.3 }
/** Contacts and vias finished just before each conductor. */
const FEEDS: Record<BuildLayer, string[]> = {
  li1: ['licon', 'pcon'], met1: ['mcon'], met2: ['via1'], met3: ['via2'], met4: ['via3'], met5: ['via4'],
}
const FRONT_END = new Set(['nwell', 'diff', 'tap', 'poly', 'licon', 'pcon', 'li1', 'mcon'])

type LayerMesh = {
  id: string
  stackId: LayerId
  /** Big layers come in tiles with real bounds, so off-screen tiles are culled. */
  meshes: Mesh[]
  front: Material
  cut: Material
  own: ReturnType<typeof prismMaterials>['own']
  setMode: (m: GrowMode) => void
  /** Resist lines on this conductor during its scan (null for contacts and vias). */
  cap: { mesh: Mesh; own: ReturnType<typeof prismMaterials>['own']; setMode: (m: GrowMode) => void } | null
  /** The same lines as chrome on the mask strip over the slit. */
  mask: Mesh | null
}

/** Terraced cutaway for the close-up: each conductor is cut back a little further than the one
 * below it, and each via with the conductor it stands on, so every level shows as a step and
 * the vias stand as posts. Index 0 is never cut. */
const TERRACE: Record<string, number> = {
  licon: 0, pcon: 0, li1: 1, mcon: 1,
  met1: 2, via1: 2, met2: 3, via2: 3, met3: 4, via3: 4, met4: 5, via4: 5, met5: 6, pad: 6,
}
function terraceBox(level: number, center: [number, number]): [number, number, number, number] | null {
  if (level <= 0) return null
  const [cx, cy] = center
  const hx = 1.5 + 0.6 * (level - 1), hy = 0.9 + 0.55 * (level - 1)
  // Open toward the camera (it looks north along the gate): steps rise on the far side and the flanks.
  return [cx - hx, cy - hy - 6, cx + hx, cy + hy]
}

/** x0, x1, y0, y1 of trapezoid i (layout µm). */
function trapBox(t: Float32Array, i: number, axis: 'h' | 'v') {
  const a0 = Math.min(t[i + 2], t[i + 4]), a1 = Math.max(t[i + 3], t[i + 5])
  return axis === 'h' ? [a0, a1, t[i], t[i + 1]] : [t[i], t[i + 1], a0, a1]
}
const TILES = 3, TILE = 640 / TILES, TALL = STACK.pad.z1 * 5
/** The labelled gate finger of a clkbuf_16 in the housekeeping block (window frame, µm). */
const GATE_CENTER: [number, number] = [288.5, 512.75]

/** Split a layer into a 3 × 3 grid by each shape's centre; each tile knows its real bounds. */
function tiles(traps: Float32Array, axis: 'h' | 'v') {
  const count = traps.length / 6
  if (count < 4000) return [{ data: traps, bounds: null as Sphere | null }]
  const buckets: number[][] = Array.from({ length: TILES * TILES }, () => [])
  for (let i = 0; i < traps.length; i += 6) {
    const [x0, x1, y0, y1] = trapBox(traps, i, axis)
    const tx = Math.min(TILES - 1, Math.max(0, Math.floor((x0 + x1) / 2 / TILE)))
    const ty = Math.min(TILES - 1, Math.max(0, Math.floor((y0 + y1) / 2 / TILE)))
    buckets[ty * TILES + tx].push(i)
  }
  return buckets.filter((b) => b.length).map((bucket) => {
    const data = new Float32Array(bucket.length * 6)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    bucket.forEach((i, k) => {
      data.set(traps.subarray(i, i + 6), k * 6)
      const [a, b, c, d] = trapBox(traps, i, axis)
      x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, c); y1 = Math.max(y1, d)
    })
    // World space: x, height (up to the tallest stretch), -y.
    const bounds = new Sphere(new Vector3((x0 + x1) / 2, TALL / 2, -(y0 + y1) / 2), Math.hypot((x1 - x0) / 2, (y1 - y0) / 2, TALL / 2) + 2)
    return { data, bounds }
  })
}

/** Only the shapes that can carry resist during the scan: those inside the field. */
function inField(traps: Float32Array, axis: 'h' | 'v') {
  const keep: number[] = []
  for (let i = 0; i < traps.length; i += 6) {
    const [x0, x1, y0, y1] = trapBox(traps, i, axis)
    if (x1 > FIELD[0] - 1 && x0 < FIELD[2] + 1 && y1 > FIELD[1] - 1 && y0 < FIELD[3] + 1) keep.push(i)
  }
  const data = new Float32Array(keep.length * 6)
  keep.forEach((i, k) => data.set(traps.subarray(i, i + 6), k * 6))
  return data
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
      const look = LOOKS[id] ?? ALUMINIUM
      const { material, cutMaterial, depth, own, setMode } = prismMaterials(uniforms, axis, z0, layer.z1, look)
      const meshes = tiles(traps, axis).map(({ data: part, bounds }) => {
        const geometry = prismGeometry(part, axis)
        const mesh = new Mesh(geometry, material)
        if (bounds) geometry.boundingSphere = bounds
        mesh.customDepthMaterial = depth
        mesh.frustumCulled = bounds !== null
        mesh.castShadow = layer.material !== 'well' && layer.material !== 'active'
        mesh.receiveShadow = true
        // Draw the top of the stack first so lower layers are rejected early.
        mesh.renderOrder = -layer.z0
        mesh.name = id
        return mesh
      })
      let cap: LayerMesh['cap'] = null
      let mask: Mesh | null = null
      if ((BUILD_ORDER as readonly string[]).includes(id)) {
        // Flush with the blanket resist; the polygon offset lets the lines win where both meet,
        // so behind the slit the latent image shows without anything poking out ahead of it.
        const capMat = prismMaterials(uniforms, axis, layer.z1, layer.z1 + RESIST_THICKNESS, RESIST)
        capMat.material.polygonOffset = true
        capMat.material.polygonOffsetFactor = -1
        capMat.material.polygonOffsetUnits = -2
        const capGeometry = prismGeometry(inField(traps, axis), axis)
        const capMesh = new Mesh(capGeometry, capMat.material)
        capMesh.customDepthMaterial = capMat.depth
        capMesh.frustumCulled = false
        capMesh.castShadow = false
        capMesh.receiveShadow = true
        capMesh.visible = false
        capMesh.renderOrder = -40
        capMesh.name = `${id}-resist`
        capMat.setMode(3)
        cap = { mesh: capMesh, own: capMat.own, setMode: capMat.setMode }
        const maskMat = prismMaterials(uniforms, axis, 0, 1, CHROME)
        maskMat.setMode(6)
        mask = new Mesh(capGeometry, maskMat.material)
        mask.frustumCulled = false
        mask.castShadow = false
        mask.receiveShadow = false
        mask.visible = false
        mask.renderOrder = 8
        mask.name = `${id}-mask`
      }
      out.push({ id, stackId, meshes, front: material, cut: cutMaterial, own, setMode, cap, mask })
    }
  }
  return out
}

/** The blanket film of the conductor being patterned, and the resist on top of it. */
function buildFilms(uniforms: StackUniforms) {
  const [x0, y0, x1, y1] = FIELD
  const geometry = prismGeometry(rectTrap(x0, y0, x1, y1), 'h')
  const film = prismMaterials(uniforms, 'h', STACK.met1.z0, STACK.met1.z1, ALUMINIUM)
  const resist = prismMaterials(uniforms, 'h', STACK.met1.z1, STACK.met1.z1 + RESIST_THICKNESS, RESIST, { coat: true })
  film.setMode(4); resist.setMode(5)
  // Always in the blended pass (switching would recompile): opacity 1 once it is deposited.
  ;(film.material as MeshStandardMaterial).transparent = true
  const filmMesh = new Mesh(geometry, film.material)
  const resistMesh = new Mesh(geometry, resist.material)
  // They change every frame: casting shadows would mean redrawing the shadow map every frame.
  for (const m of [filmMesh, resistMesh]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.visible = false }
  filmMesh.customDepthMaterial = film.depth
  resistMesh.customDepthMaterial = resist.depth
  // On top of everything while they exist: drawn first, so what they cover is rejected early.
  resistMesh.renderOrder = -42
  filmMesh.renderOrder = -41
  return { geometry, film, resist, filmMesh, resistMesh }
}

/** Developer aid: ?czenv=width,height,intensity,elevation[,azimuth] for the key strip. */
const ENV_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czenv')?.split(',').map(Number)
  return v && (v.length === 4 || v.length === 5) && v.every(Number.isFinite) ? v : null
})()
/** How strongly each shot's metal mirrors the studio. */
const ENV_INTENSITY: Record<Shot, number> = { die: 0.7, corner: 0.55, cells: 0.85, scan: 0.55 }

/** A dim studio: a broad warm softbox ahead and above (what the flat metal tops mirror),
 * a cool strip behind the camera (what the walls facing it mirror), a faint top light. */
function studioEnvironment(renderer: WebGLRenderer) {
  const scene = new Scene()
  const sphere = new Mesh(new SphereGeometry(10, 48, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; void main(){
      float up = vDir.y;
      vec3 sky = mix(vec3(0.010,0.013,0.017), vec3(0.020,0.026,0.032), smoothstep(-0.2, 0.25, up));
      sky += vec3(0.07,0.085,0.10) * exp(-pow((up - 0.05) * 6.0, 2.0));
      // A dim floor bounce: walls facing the camera mirror the floor, and pure black reads as soot.
      sky += vec3(0.085,0.082,0.078) * smoothstep(0.05, -0.5, up);
      gl_FragColor = vec4(sky, 1.0); }`,
  }))
  scene.add(sphere)
  const panel = (w: number, h: number, color: string, intensity: number, azimuth: number, elevation: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), side: DoubleSide }))
    // Camera space at azimuth 0: -z is straight ahead, +x to the right.
    const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180
    m.position.set(Math.sin(a) * Math.cos(e) * 8, Math.sin(e) * 8, -Math.cos(a) * Math.cos(e) * 8)
    m.lookAt(0, 0, 0); scene.add(m)
  }
  // A narrow, bright warm strip low ahead (the flat aluminium tops mirror it as a highlight band
  // that travels with the drift), a broad dim box above it (the rest of the sheen), a cool strip
  // to the right and one behind the camera (rims on the walls), a faint top.
  // Two narrow strips at the heights the flat tops mirror from the corner and scan cameras (so
  // the aluminium shows bright bands with dark between them, like metal), a soft box high in
  // front for the close-up, cool strips at the side and behind for the walls, a faint top.
  const strip = ENV_OVERRIDE ?? [12, 0.7, 6, 29, -14]
  panel(strip[0], strip[1], '#ffe3bf', strip[2], strip[4] ?? -14, strip[3])
  panel(10, 0.6, '#fff1de', 4, 12, 41)
  panel(14, 5, '#ffe9d2', 0.22, 0, 58)
  panel(1.1, 5, '#afc6ff', 2.0, 72, 14)
  panel(9, 0.7, '#c9daff', 2.0, 170, 9)
  panel(5, 5, '#d8e2ef', 0.35, 0, 88)
  const pmrem = new PMREMGenerator(renderer)
  const env = pmrem.fromScene(scene, 0.02).texture
  pmrem.dispose()
  scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose() } })
  return env
}

function backdrop() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')!
  const grad = g.createRadialGradient(128, 110, 10, 128, 128, 190)
  grad.addColorStop(0, '#0d1217')
  grad.addColorStop(1, '#050607')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** What the die lies on (illustrative staging, not data): a dark slate surface with a soft pool of
 * light around the die and a contact shadow at its edges, so the dark beyond the die has depth and
 * the die has somewhere to be. */
function Ground({ view }: { view: MutableRefObject<View> }) {
  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(60000, 60000)
    geometry.rotateX(-Math.PI / 2)
    const material = new ShaderMaterial({
      uniforms: { uDie: { value: new Vector4(...DIE_RECT) }, uLook: { value: new Vector2() }, uReach: { value: 1000 }, uFogColor: { value: new Color(FOG) }, uFog: { value: new Vector2(1e9, 2e9) } },
      vertexShader: 'varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec4 uDie; uniform vec2 uLook; uniform float uReach; uniform vec3 uFogColor; uniform vec2 uFog; varying vec3 vWorld;
        void main(){
          vec2 p = vec2(vWorld.x, -vWorld.z);
          // Distance outside the die's outline (µm).
          vec2 q = max(uDie.xy - p, p - uDie.zw);
          float outside = length(max(q, 0.0));
          float pool = exp(-pow(distance(p, uLook) / uReach, 2.0));
          vec3 col = mix(vec3(0.012, 0.015, 0.019), vec3(0.036, 0.043, 0.052), pool);
          // A soft contact shadow hugging the die.
          col *= mix(0.35, 1.0, smoothstep(0.0, 0.08 * uReach + 30.0, outside));
          float d = distance(cameraPosition, vWorld);
          col = mix(col, uFogColor, smoothstep(uFog.x, uFog.y, d) * 0.85);
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
    const m = new Mesh(geometry, material)
    m.position.y = -DIE_BODY - 0.5
    m.renderOrder = 2
    m.frustumCulled = false
    return m
  }, [])
  const { scene } = useThree()
  useFrame(() => {
    const u = (mesh.material as ShaderMaterial).uniforms
    u.uLook.value.set(view.current.tx, view.current.ty)
    u.uReach.value = Math.max(400, view.current.distance * 1.1)
    const fog = scene.fog as Fog | null
    if (fog) u.uFog.value.set(fog.near * 1.2, fog.far * 1.6)
  })
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose() }, [mesh])
  return <primitive object={mesh} />
}

const FOG = '#0b1116'
function Studio({ view, shot }: { view: MutableRefObject<View>; shot: Shot }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const env = studioEnvironment(gl)
    const background = backdrop()
    scene.environment = env
    scene.environmentIntensity = ENV_INTENSITY.die
    scene.background = background
    scene.fog = new Fog(FOG, 1e5, 2e5)
    return () => { scene.environment = null; scene.background = null; env.dispose(); background.dispose() }
  }, [gl, scene])
  useFrame(() => {
    // The studio is fixed to each shot, not to the camera: drift and drags slide the highlights.
    scene.environmentRotation.set(0, -view.current.lightAzimuth * Math.PI / 180, 0)
    if (!LIGHT_OVERRIDE) scene.environmentIntensity += (ENV_INTENSITY[shot] - scene.environmentIntensity) * 0.08
    const fog = scene.fog as Fog | null
    if (fog) { fog.near = view.current.distance * 1.05; fog.far = view.current.distance * view.current.fogFar }
  })
  return null
}

/** Developer aid: ?czfilm=glow,sat for the field's film colour. */
const FILM_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czfilm')?.split(',').map(Number)
  return v && v.length === 2 && v.every(Number.isFinite) ? v : null
})()
/** The empty field between the wiring: silicon under its stack of glass, coloured by the glass's
 * thin-film interference (film.ts: the same colours, block by block, as the whole-die picture around
 * the window), seen as a microscope's light from above would show it. Only its top: the sides are the
 * die's own sawn faces. */
function Substrate({ uniforms, view, shot }: { uniforms: StackUniforms; view: MutableRefObject<View>; shot: Shot }) {
  const glow = useMemo(() => ({ value: shot === 'scan' ? 0.4 : 1 }), [])  // eslint-disable-line react-hooks/exhaustive-deps
  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(640, 640)
    geometry.rotateX(-Math.PI / 2)
    geometry.translate(320, 0, -320)
    const film = FILM_OVERRIDE ?? [0.82, 1.3]
    const material = new MeshStandardMaterial({ color: '#141a20', metalness: 0, roughness: 0.3, envMapIntensity: 0.6 })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uPool: uniforms.uFocus, uPoolDim: uniforms.uFocusDim, uFilmLook: { value: film }, uBlocks: { value: filmBlocks() }, uFieldGlow: glow,
        uGlintPos: uniforms.uGlintPos, uGlintColor: uniforms.uGlintColor,
      })
      shader.vertexShader = 'varying vec2 vCzXY; varying vec3 vCzWorld;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCzXY = vec2(position.x, -position.z);')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vCzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      shader.fragmentShader = FILM_GLSL + /* glsl */`
        varying vec2 vCzXY; varying vec3 vCzWorld;
        uniform vec4 uPool; uniform float uPoolDim; uniform float uFilmLook[2]; uniform vec3 uGlintPos, uGlintColor; uniform float uFieldGlow;
      ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
        #include <emissivemap_fragment>
        {
          float ci = clamp(dot(normal, normalize(vViewPosition)), 0.05, 1.0);
          vec3 R = czOxide(czThick(vCzXY), czInside(ci));
          R = max(vec3(0.0), mix(vec3(dot(R, vec3(0.3333))), R, uFilmLook[1]));
          float away = smoothstep(uPool.z, uPool.w, distance(vCzXY, uPool.xy));
          float lit = 1.0 - away * uPoolDim;
          diffuseColor.rgb = R * 0.55;
          // The microscope's light from straight above: what makes the field read as coloured glass.
          totalEmissiveRadiance += R * uFilmLook[0] * 0.42 * lit * uFieldGlow;
          // The glint's sheen on the glass (a broad, faint mirror image of it).
          if (uGlintColor.r > 0.0) {
            vec3 gv = normalize(cameraPosition - vCzWorld), gl = normalize(uGlintPos - vCzWorld), gh = normalize(gl + gv);
            const float a2 = 0.02;
            float dd = gh.y * gh.y * (a2 - 1.0) + 1.0;
            totalEmissiveRadiance += uGlintColor * (0.05 + R) * 0.06 * a2 / (3.14159 * dd * dd) * max(gl.y, 0.0);
          }
        }
      `)
    }
    material.customProgramCacheKey = () => 'cz-field-film-2'
    const m = new Mesh(geometry, material)
    // Metal hangs in (undrawn) dielectric at ×5: its shadow on the silicon would read as a mirror image.
    m.receiveShadow = false
    return m
  }, [uniforms, glow])
  useFrame(() => {
    mesh.position.y = SURFACE * uniforms.uExag.value; mesh.visible = view.current.windowOpen > 0
    // The scan is about the wiring being made: the glass around the field steps back there.
    glow.value += ((shot === 'scan' ? 0.4 : 1) - glow.value) * 0.05
  })
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as MeshStandardMaterial).dispose() }, [mesh])
  return <primitive object={mesh} />
}

/** Top of the passivation, drawn about 1 µm above metal 5. Illustrative: metal_stack.svg names
 * the layers there (TOPOX, TOPNIT) but its thickness labels are not unambiguous enough to cite. */
const DIELECTRIC_TOP = STACK.met5.z1 + 1.0

/** The dielectric the wiring is buried in, drawn as glass: a faintly tinted top with thin-film
 * colours at grazing angles and the pad openings ("glass cut") left bare, and cut faces at the
 * edges of the window that show the stack in strata, like a polished cross-section. */
function Dielectric({ uniforms, pads, show, view }: { uniforms: StackUniforms; pads: Vector4[]; show: MutableRefObject<boolean>; view: MutableRefObject<View> }) {
  const mesh = useMemo(() => {
    const geometry = new BoxGeometry(640.4, 1, 640.4)
    geometry.translate(320, 0.5, -320)
    const padRects = Array.from({ length: 4 }, (_, i) => pads[i] ?? new Vector4(-1, -1, -1, -1))
    const levels = [STACK.li1.z0, STACK.met1.z0, STACK.met2.z0, STACK.met3.z0, STACK.met4.z0, STACK.met5.z0, STACK.met5.z1]
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: {
        uPads: { value: padRects }, uCam: { value: new Vector3() }, uPower: { value: 1 }, uExag: uniforms.uExag,
        uLevels: { value: levels }, uBottom: { value: SURFACE }, uTop: { value: DIELECTRIC_TOP },
      },
      vertexShader: `uniform float uExag, uBottom, uTop; varying vec3 vWorld; varying vec3 vN; varying vec3 vL;
        void main(){
          vec3 p = position; p.y = mix(uBottom, uTop, p.y) * uExag;
          vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz; vN = normal; vL = vec3(w.x, -w.z, w.y / uExag);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec4 uPads[4]; uniform vec3 uCam; uniform float uPower; uniform float uLevels[7];
        varying vec3 vWorld; varying vec3 vN; varying vec3 vL;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
        float film(float lambda, float d, float c){ return 0.5 + 0.5 * cos(12.566 * 1.6 * d * c / lambda); }
        void main(){
          vec3 v = normalize(uCam - vWorld);
          if (vN.y > 0.5) {
            for (int i = 0; i < 4; i++) { vec4 r = uPads[i]; if (vL.x > r.x && vL.x < r.z && vL.y > r.y && vL.y < r.w) discard; }
            float ci = clamp(v.y, 0.0, 1.0);
            float ct = sqrt(1.0 - (1.0 - ci * ci) / 2.56);
            float fres = 0.03 + 0.97 * pow(1.0 - ci, 5.0);
            // Thickness varies only over hundreds of micrometres: a tint, never a speckle.
            float d = mix(330.0, 640.0, n(vL.xy / 160.0));
            vec3 tint = vec3(film(640.0, d, ct), film(540.0, d, ct), film(450.0, d, ct));
            // Faint: a tint at grazing angles, never a wash over the metal.
            vec3 col = max(tint - 0.3, vec3(0.0)) * (0.006 + fres * 0.09) + vec3(0.004, 0.006, 0.007);
            gl_FragColor = vec4(col * uPower, 0.07 * uPower);
            return;
          }
          if (vN.y < -0.5) discard;
          // Only the window's faces on the die's own edges are cut faces; inside the die the picture
          // around the window takes over, feathered, with no dark wall between them.
          if (vN.x < -0.5 || vN.z < -0.5) discard;
          // A cut face: oxide strata between the metal levels, a brighter nitride line at each level.
          float z = vL.z;
          float line = 0.0;
          for (int i = 0; i < 7; i++) line += exp(-pow((z - uLevels[i]) / 0.05, 2.0));
          float band = 0.5 + 0.5 * sin(z * 7.0);
          vec3 base = mix(vec3(0.030, 0.042, 0.050), vec3(0.042, 0.056, 0.064), band);
          float fres = pow(1.0 - abs(dot(v, normalize(vN))), 3.0);
          vec3 col = base + vec3(0.10, 0.12, 0.13) * line * 0.45 + vec3(0.05, 0.065, 0.08) * fres;
          float a = 0.62;
          gl_FragColor = vec4(col * a * uPower, a * uPower);
        }`,
    })
    // Coplanar with the die's top: always drawn over it while the window opens.
    material.polygonOffset = true
    material.polygonOffsetFactor = -1
    material.polygonOffsetUnits = -2
    const m = new Mesh(geometry, material)
    m.renderOrder = 5
    return m
  }, [pads, uniforms])
  const { camera } = useThree()
  useFrame(() => {
    const open = view.current.windowOpen
    mesh.visible = show.current && open > 0.01
    const u = (mesh.material as ShaderMaterial).uniforms
    u.uCam.value.copy(camera.position)
    u.uPower.value = open
  })
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose() }, [mesh])
  return <primitive object={mesh} />
}

/** The exposure slit: a thin sheet of light across the field, fading near the camera. */
function Slit({ uniforms, active }: { uniforms: StackUniforms; active: MutableRefObject<boolean> }) {
  const mesh = useMemo(() => {
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      uniforms: { uColor: { value: new Color('#b9ccff') }, uPower: { value: 0 }, uCam: { value: new Vector3() } },
      vertexShader: 'varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 uColor; uniform float uPower; uniform vec3 uCam; varying vec2 vUv; varying vec3 vWorld;
        void main(){
          // vUv.x runs along the slit, vUv.y up from the wafer.
          float rise = pow(1.0 - vUv.y, 2.6);
          float ends = smoothstep(0.0, 0.16, min(vUv.x, 1.0 - vUv.x));
          // Close to the camera the sheet would fill the view: let it thin out there.
          float near = smoothstep(25.0, 90.0, distance(uCam, vWorld));
          gl_FragColor = vec4(uColor * rise * uPower * ends * near * 0.42, 1.0);
        }`,
    })
    const geometry = new PlaneGeometry(1, 1)
    geometry.rotateY(Math.PI / 2)
    const m = new Mesh(geometry, material)
    m.renderOrder = 10
    return m
  }, [])
  const { camera, gl } = useThree()
  // Compile now, not on the first frame of the scan (into a target, as the composer draws it).
  useEffect(() => {
    const target = new WebGLRenderTarget(16, 16, { type: HalfFloatType })
    const previous = gl.getRenderTarget()
    gl.setRenderTarget(target)
    gl.compile(mesh, camera)
    gl.setRenderTarget(previous)
    target.dispose()
  }, [gl, mesh, camera])
  useFrame(() => {
    const material = mesh.material as ShaderMaterial
    const exag = uniforms.uExag.value
    const on = active.current && uniforms.uSlitPower.value > 0.01
    mesh.visible = on
    if (!on) return
    const [, y0, , y1] = FIELD
    // From the wafer up to the bottom of the mask strip.
    const length = y1 - y0 + 8, height = Math.max(4, (uniforms.uMask.value.y - SURFACE) * exag)
    mesh.scale.set(1, height, length)
    mesh.position.set(uniforms.uSweep.value, SURFACE * exag + height / 2, -(y0 + y1) / 2)
    material.uniforms.uPower.value = uniforms.uSlitPower.value
    material.uniforms.uCam.value.copy(camera.position)
  })
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose() }, [mesh])
  return <primitive object={mesh} />
}

/** The glass of the mask strip over the slit (illustrative: a real mask is a 6-inch quartz plate,
 * its pattern four times larger, imaged down through a lens). Chrome lines sit on top of it. */
function MaskPlate({ uniforms, active }: { uniforms: StackUniforms; active: MutableRefObject<boolean> }) {
  const mesh = useMemo(() => {
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      uniforms: { uPower: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uPower; varying vec3 vP;
        void main(){
          // Unit box: x across the strip, z along it. Faint quartz, bright along its long edges.
          float across = abs(vP.x) * 2.0, along = abs(vP.z) * 2.0;
          float edge = smoothstep(0.86, 1.0, across) + 0.6 * smoothstep(0.96, 1.0, along);
          float core = exp(-across * across * 3.0);
          vec3 col = vec3(0.30, 0.42, 0.62) * (0.04 + 0.08 * core) + vec3(0.7, 0.82, 1.0) * edge * 0.09;
          gl_FragColor = vec4(col * uPower, 1.0);
        }`,
    })
    const m = new Mesh(new BoxGeometry(1, 1, 1), material)
    m.renderOrder = 9
    return m
  }, [])
  useFrame(() => {
    const on = active.current && uniforms.uSlitPower.value > 0.01
    mesh.visible = on
    if (!on) return
    const exag = uniforms.uExag.value
    const [, y0, , y1] = FIELD
    const thick = 0.45
    mesh.scale.set(uniforms.uMask.value.x * 2 + 2, thick * exag, y1 - y0 + 4)
    mesh.position.set(uniforms.uSweep.value, (uniforms.uMask.value.y - thick / 2) * exag, -(y0 + y1) / 2)
    ;(mesh.material as ShaderMaterial).uniforms.uPower.value = uniforms.uSlitPower.value
  })
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose() }, [mesh])
  return <primitive object={mesh} />
}

/** What the camera is doing, shared with the lights, the studio and the labels; and where the slit is. */
type View = {
  baseAzimuth: number; distance: number; fogFar: number; settled: boolean; strayed: boolean; pull: number; elevation: number; tx: number; ty: number
  goalExag: number
  /** 0–1: how far the real 3D window in the corner is opened (the whole die is a picture). */
  windowOpen: number
  /** The shot's azimuth plus the user's turn: the studio and the lights follow a drag (a turntable under
   * fixed lights), so a turned view never faces into the softbox; the slow drift still slides the highlights. */
  lightAzimuth: number
  dragging: boolean
  baseDistance: number
  slit: { x: number; dir: number; sweeping: boolean; top: number; layer: BuildLayer | null }
  /** A flight or a zoom rail is moving the camera between shots. */
  flying: boolean
  /** Share of the opening's camera move still to go (0 once it has landed or was taken over). */
  introLeft: number
}

type RigState = { azimuth: number; elevation: number; distance: number; target: Vector3; fov: number; exag: number }
function poseToState(pose: ShotPose): RigState {
  return { azimuth: pose.azimuth, elevation: pose.elevation, distance: pose.distance, target: new Vector3(...pose.target), fov: pose.fov, exag: pose.exag }
}
function stateToPose(state: RigState, swing = 0, period = 60): ShotPose {
  return { target: [state.target.x, state.target.y, state.target.z], distance: state.distance, elevation: state.elevation, azimuth: state.azimuth, fov: state.fov, exag: state.exag, swing, period }
}
function setState(out: RigState, pose: ShotPose) {
  out.azimuth = pose.azimuth; out.elevation = pose.elevation; out.distance = pose.distance
  out.target.set(pose.target[0], pose.target[1], pose.target[2]); out.fov = pose.fov; out.exag = pose.exag
}
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** Extra push needed at the end of a stop on the chain before the camera moves on (log units). */
const DETENT = 0.22

/** Camera: flies between shots along smooth zoom-and-pan paths, drifts slowly, and yields to drag,
 * wheel, pinch and keys. Zooming in from the whole die rides one continuous rail into the corner
 * (and from the corner down into a standard cell), so the push never aims at the empty middle,
 * stalls or cuts. Elevation and zoom are clamped, so the camera can always be seen back to the shot. */
function Rig({ shot, playing, reduced, uniforms, revision, onInteract, onZoomPast, onTap, debugPose, view, api, live }: {
  shot: Shot; playing: boolean; reduced: boolean; uniforms: StackUniforms; revision: number; onInteract: () => void
  /** True once the scene's own picture is on screen (the poster fades): the opening move waits for it. */
  live: MutableRefObject<boolean>
  /** Zooming on past the end of this shot's range: +1 in, −1 out. */
  onZoomPast: (direction: 1 | -1) => void
  /** A tap or click without a drag, in canvas pixels. */
  onTap: (x: number, y: number) => void
  debugPose: ShotPose | null
  view: MutableRefObject<View>; api: MutableRefObject<RigApi | null>
}) {
  const { camera, gl, size } = useThree()
  const aspect = size.width / Math.max(1, size.height)
  const aspectRef = useRef(aspect)
  aspectRef.current = aspect
  const goalFor = useCallback((s: Shot, a: number) => {
    const state = poseToState(debugPose && s === shot ? debugPose : poseFor(s, a))
    if (s === OPENING_SHOT && !(debugPose && s === shot)) state.fov = coverFov(state.fov, a)
    return state
  }, [debugPose, shot])
  const goal = useMemo(() => goalFor(shot, aspect), [goalFor, shot, aspect])
  const current = useRef<RigState>({ ...goal, target: goal.target.clone() })
  const user = useRef({ azimuth: 0, elevation: 0, zoom: 0, active: false, lastInput: -1e9, push: 0 })
  /** The opening's camera move: seconds run since the picture went live, and the share of the move
   * still to go (1 on the first frame, which is also the poster; 0 once it has landed). */
  const intro = useRef({ t: 0, left: shot === OPENING_SHOT && !debugPose ? 1 : 0 })
  const first = useRef(true)
  const interactRef = useRef(onInteract)
  interactRef.current = onInteract
  const zoomPastRef = useRef(onZoomPast)
  zoomPastRef.current = onZoomPast
  const tapRef = useRef(onTap)
  tapRef.current = onTap
  const shotRef = useRef(shot)
  shotRef.current = shot
  const settledRef = useRef(false)
  /** A timed flight between shots (buttons, links). */
  const flight = useRef<{ path: CameraPath; t: number; T: number } | null>(null)
  /** The zoom rail along the chain: progress p eases toward goal (both 0–1); `sign` −1 when
   * zooming in moves along it, +1 when zooming out does; `span` is its length in log distance. */
  const rail = useRef<{ path: CameraPath; p: number; goal: number; to: Shot; sign: 1 | -1; span: number; direction: 1 | -1; snap: boolean } | null>(null)
  /** When a rail last delivered the camera to a shot (its short detent applies only just after). */
  const railArrivedAt = useRef(-1e9)
  /** A small elastic give at the ends of a shot's zoom range (log distance), easing back to 0. */
  const bounce = useRef(0)
  /** The shot a rail just delivered the camera to: no flight needed when the shot changes. */
  const arrived = useRef<Shot | null>(null)
  const previousShot = useRef(shot)
  // Folds the user's turn and zoom (and what is left of the opening move) into the eased camera, so a
  // reset flies back and a new shot starts its flight from exactly what was on screen.
  const fold = () => {
    const c = current.current, u = user.current, f = intro.current.left
    c.azimuth += u.azimuth + OPENING_MOVE.azimuth * f
    c.elevation = Math.max(LIMITS.minElevation, Math.min(LIMITS.maxElevation, c.elevation + u.elevation + OPENING_MOVE.elevation * f))
    c.distance *= Math.exp(u.zoom + OPENING_MOVE.zoom * f)
    u.azimuth = 0; u.elevation = 0; u.zoom = 0; u.push = 0; u.lastInput = -1e9
    intro.current.left = 0
  }
  /** The user takes the camera during the opening move: what is left of it eases out under their hand. */
  const foldIntro = () => {
    const o = intro.current
    if (o.left <= 0) return
    const c = current.current
    c.azimuth += OPENING_MOVE.azimuth * o.left
    c.elevation = Math.max(LIMITS.minElevation, Math.min(LIMITS.maxElevation, c.elevation + OPENING_MOVE.elevation * o.left))
    c.distance *= Math.exp(OPENING_MOVE.zoom * o.left)
    o.left = 0
  }
  const startFlight = (to: RigState, lift: number) => {
    const from = stateToPose(current.current)
    const path = cameraPath(from, stateToPose(to), lift)
    flight.current = reduced ? null : { path, t: 0, T: flightSeconds(path.length) }
    if (reduced) { const c = current.current; c.azimuth = to.azimuth; c.elevation = to.elevation; c.distance = to.distance; c.target.copy(to.target); c.fov = to.fov; c.exag = to.exag }
  }
  const reset = () => {
    fold()
    rail.current = null
    const same = previousShot.current === shotRef.current
    if (!first.current && arrived.current !== shotRef.current && !(same && shotRef.current === 'scan')) startFlight(goalFor(shotRef.current, aspectRef.current), pathLift(previousShot.current, shotRef.current))
    arrived.current = null
    previousShot.current = shotRef.current
  }
  // A new shot or a new start (a level picked in the scan) resets the camera. Mounting is not a reset
  // (development mounts twice, sometimes after a frame): the opening move must survive it.
  const resetKey = useRef(`${shot}:${revision}`)
  useEffect(() => {
    const key = `${shot}:${revision}`
    if (key === resetKey.current) return
    resetKey.current = key
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot, revision])
  useEffect(() => {
    api.current = {
      nudge: (az, el, zoom) => {
        foldIntro()
        const u = user.current
        u.azimuth += az
        u.elevation = clampElevation(u.elevation + el)
        if (zoom) zoomBy(zoom * 2.4)
        u.lastInput = performance.now()
      },
      reset,
    }
    return () => { api.current = null }
  })
  const clampElevation = (offset: number) => Math.max(LIMITS.minElevation - current.current.elevation, Math.min(LIMITS.maxElevation - current.current.elevation, offset))
  const clampZoom = (zoom: number) => {
    const [lo, hi] = ZOOM[shotRef.current]
    return Math.max(Math.log(lo), Math.min(Math.log(hi), zoom))
  }
  /** Start riding the chain from this shot toward its neighbour (+1 in, −1 out). */
  const startRail = (direction: 1 | -1) => {
    const from = shotRef.current
    const to = zoomNeighbour(from, direction)
    if (!to) return false
    fold()
    flight.current = null
    const end = goalFor(to, aspectRef.current)
    const path = cameraPath(stateToPose(current.current), stateToPose(end), pathLift(from, to))
    // Down into the cells (or back up) the wiring in between is one dense sameness: the wheel goes
    // twice as fast there, and past halfway the camera carries on by itself.
    const snap = from === 'cells' || to === 'cells'
    const span = (Math.abs(Math.log(end.distance / current.current.distance)) || 1) / (snap ? 2 : 1)
    rail.current = { path, p: 0, goal: 0, to, sign: direction > 0 ? -1 : 1, span, direction, snap }
    return true
  }
  /** Zoom by `step` (log distance, negative = in). Along the chain (die, corner, cell) the camera
   * rides a rail to the neighbouring shot; elsewhere it zooms within the shot's range. */
  const zoomBy = (step: number) => {
    const u = user.current
    const r = rail.current
    if (r) {
      const forward = r.sign * step > 0
      r.goal = Math.min(1, Math.max(-0.02, r.goal + (r.sign * step) / r.span))
      if (r.snap && forward && r.goal > 0.55) r.goal = 1
      return
    }
    const s = shotRef.current
    const inward = step < 0
    // Zoomed out (or in) within the shot first comes back to the shot's own distance.
    if ((inward && u.zoom > 0) || (!inward && u.zoom < 0)) {
      u.zoom = inward ? Math.max(0, u.zoom + step) : Math.min(0, u.zoom + step)
      return
    }
    const neighbour = zoomNeighbour(s, inward ? 1 : -1)
    if (neighbour && !flight.current) {
      // Just after the camera has arrived along the chain, a short detent holds the framing (the stop
      // at the corner); from a shot the user has been looking at, the wheel moves at once.
      const fresh = performance.now() - railArrivedAt.current < 2500
      u.push += Math.abs(step)
      if (!fresh || u.push > DETENT) { u.push = 0; startRail(inward ? 1 : -1); zoomBy(step) }
      return
    }
    if (neighbour) return
    const next = u.zoom + step
    // At the end of the range the camera gives a little and settles back: the end is felt, not a wall.
    const [lo, hi] = ZOOM[shotRef.current]
    const over = next < Math.log(lo) ? next - Math.log(lo) : next > Math.log(hi) ? next - Math.log(hi) : 0
    if (over) bounce.current = Math.max(-0.07, Math.min(0.07, bounce.current + over * 0.35))
    u.zoom = clampZoom(next)
  }
  useEffect(() => {
    // Listeners are attached once; callbacks are read through refs, so a re-render of the page
    // in the middle of a drag (the shell reacts to the first interaction) cannot drop it.
    const el = gl.domElement
    let drag: { x: number; y: number; id: number } | null = null
    const pointers = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const down = (e: PointerEvent) => {
      press = pointers.size === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null }
      try { el.setPointerCapture(e.pointerId) } catch { /* already released */ }
      foldIntro()
      user.current.active = true
      user.current.lastInput = performance.now()
      interactRef.current()
    }
    const move = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch > 0) zoomBy(-Math.log(d / pinch))
        pinch = d
      } else if (drag && drag.id === e.pointerId) {
        user.current.azimuth -= (e.clientX - drag.x) * 0.22
        user.current.elevation = clampElevation(user.current.elevation + (e.clientY - drag.y) * 0.16)
        drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
      }
      user.current.lastInput = performance.now()
    }
    let press: { x: number; y: number; t: number } | null = null
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId); if (pointers.size < 2) pinch = 0; if (!pointers.size) { drag = null; user.current.active = false }
      // A tap (no drag): ask what is under the pointer.
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7 && performance.now() - press.t < 450) {
        const rect = el.getBoundingClientRect()
        tapRef.current?.(e.clientX - rect.left, e.clientY - rect.top)
      }
      press = null
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      foldIntro()
      const step = Math.max(-120, Math.min(120, e.deltaY))
      zoomBy(step * 0.0016)
      user.current.lastInput = performance.now()
      interactRef.current()
    }
    const double = () => { reset(); interactRef.current() }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('dblclick', double)
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel); el.removeEventListener('dblclick', double)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl])
  const scanFollow = useRef({ x: (FIELD[0] + FIELD[2]) / 2 })
  const scanGoal = useRef<RigState>({ ...goal, target: goal.target.clone() })
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05)
    const c = current.current
    let g = goal
    let tracking = false
    const r = rail.current
    const f = flight.current
    if (r) {
      // Ride the rail: the camera eases toward where the wheel has pushed it.
      r.p = reduced ? r.goal : r.p + (r.goal - r.p) * (1 - Math.exp(-step * 5))
      if (r.goal < 0 && r.p < 0.004) {
        // Backed off all the way: stay in this shot.
        setState(c, r.path.at(0)); rail.current = null
      } else {
        const p = Math.min(1, Math.max(0, r.p))
        setState(c, r.path.at(p))
        if (r.goal >= 1 && r.p > 0.996) {
          // Arrived: the next shot takes over from exactly this frame.
          setState(c, r.path.at(1))
          rail.current = null
          arrived.current = r.to
          railArrivedAt.current = performance.now()
          zoomPastRef.current(r.direction)
        }
      }
    } else if (arrived.current && arrived.current !== shot) {
      // The rail has arrived and the next shot is about to take over: hold this frame.
    } else if (f) {
      f.t += step
      const t = Math.min(1, f.t / f.T)
      setState(c, f.path.at(ease(t)))
      if (t >= 1) flight.current = null
    } else {
      if (shot === 'scan' && !debugPose) {
        // The slit stays put on screen and the wafer slides under it: during a sweep the camera
        // rides exactly with the slit; between levels it glides back to where the next sweep starts.
        const s = view.current.slit
        const sf = scanFollow.current
        // Inside the field only: past its far end the slit leaves the frame and the fronts finish in view.
        const want = s.layer && s.x < 1e8 ? Math.min(FIELD[2] - 12, Math.max(FIELD[0] + 18, s.x)) : (FIELD[0] + FIELD[2]) / 2
        // Only the error decays: a moving slit is followed with no lag, a jump between levels glides.
        // Paused, the camera lands within a fraction of a second: a teacher pointing at the screen
        // gets a still picture.
        sf.x = want + (sf.x - want) * (reduced ? 0 : Math.exp(-step * (playing ? 2.4 : 14)))
        const sg = scanGoal.current
        sg.azimuth = goal.azimuth; sg.elevation = goal.elevation; sg.fov = goal.fov; sg.exag = goal.exag
        sg.target.set(sf.x, goal.target.y, goal.target.z)
        sg.distance = s.layer ? SCAN_DISTANCE[s.layer] * (goal.distance / POSES.scan.distance) : goal.distance
        g = sg
        tracking = true
      }
      const k = first.current || reduced ? 1 : 1 - Math.exp(-step * (playing ? 1.6 : 12))
      // The short way round, however far the user has turned.
      c.azimuth += ((((g.azimuth - c.azimuth) % 360) + 540) % 360 - 180) * k
      c.elevation += (g.elevation - c.elevation) * k
      const pull = shot === 'scan' ? view.current.pull : 0
      const goalDistance = g.distance * (1 + 0.3 * pull)
      c.distance = Math.exp(Math.log(c.distance) + (Math.log(goalDistance) - Math.log(c.distance)) * k)
      // Tracking the slit is exact in x: easing it would let the slit run off the frame.
      if (tracking) { c.target.y += (g.target.y - c.target.y) * k; c.target.z += (g.target.z - c.target.z) * k; c.target.x = g.target.x }
      else c.target.lerp(g.target, k)
      c.fov += (g.fov - c.fov) * k
      c.exag = Math.exp(Math.log(c.exag) + (Math.log(g.exag) - Math.log(c.exag)) * k)
    }
    first.current = false
    const u = user.current
    u.push *= Math.exp(-step * 1.5)
    const moving = playing && !reduced && !STILL
    // The opening's move runs once the picture is live (the poster is its first frame), then the camera
    // stands still: no idle drift anywhere, so fine wiring never crawls and a paused picture is still.
    const o = intro.current
    if (o.left > 0 && moving && live.current && !r && !f) {
      o.t += step
      const x = Math.min(1, o.t / OPENING_MOVE.seconds)
      o.left = 1 - x * x * x * (x * (x * 6 - 15) + 10)
    }
    const azimuth = (c.azimuth + u.azimuth + OPENING_MOVE.azimuth * o.left) * Math.PI / 180
    const elevation = Math.max(LIMITS.minElevation, Math.min(LIMITS.maxElevation, c.elevation + u.elevation + OPENING_MOVE.elevation * o.left)) * Math.PI / 180
    bounce.current *= Math.exp(-step * 7)
    const distance = c.distance * Math.exp(u.zoom + OPENING_MOVE.zoom * o.left + bounce.current)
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
    // Nothing beyond the fog is visible: a near far plane lets whole tiles be culled.
    cam.far = distance * (view.current.fogFar + 1.5) + 40
    cam.updateProjectionMatrix()
    uniforms.uCamera.value = [camera.position.x, camera.position.y, camera.position.z]
    const v = view.current
    v.baseAzimuth = c.azimuth
    v.lightAzimuth = c.azimuth + u.azimuth
    v.dragging = u.active
    v.goalExag = g.exag
    v.tx = c.target.x
    v.ty = c.target.y
    // Fog and the scale bar follow the real camera distance; the lights follow the shot.
    v.distance = distance
    v.baseDistance = c.distance
    v.elevation = c.elevation
    // Fog reach follows the distance smoothly: far for the whole die, near for the close shots.
    // The corner's far side sinks into the dark sooner: depth, and a quieter field behind the title.
    const near = shot === 'cells' ? 4 : shot === 'scan' ? 2.6 : 1.9
    v.fogFar = near + (60 - near) * (1 - windowOpen(c.distance))
    v.windowOpen = windowOpen(c.distance)
    v.flying = !!rail.current || !!flight.current
    v.introLeft = o.left
    // The scan camera keeps following the slit: there it counts as settled once it is near.
    const settled = !r && !f && o.left < 0.01 && Math.abs((((g.azimuth - c.azimuth) % 360) + 540) % 360 - 180) < 1.5 && Math.abs(Math.log(g.distance * (1 + 0.3 * (shot === 'scan' ? view.current.pull : 0)) / c.distance)) < (tracking ? 0.2 : 0.04)
      && c.target.distanceTo(g.target) < g.distance * (tracking ? 0.4 : 0.02) && Math.abs(Math.log(g.exag / c.exag)) < 0.05
    v.settled = settled
    settledRef.current = settled
    v.strayed = Math.abs(u.azimuth) > 28 || Math.abs(u.elevation) > 16 || Math.abs(u.zoom) > 0.45
    if (import.meta.env.DEV) (window as unknown as { __czCam?: unknown }).__czCam = { az: +(azimuth * 180 / Math.PI).toFixed(2), el: +(elevation * 180 / Math.PI).toFixed(2), d: +distance.toFixed(1), t: [+c.target.x.toFixed(1), +c.target.y.toFixed(1)], left: +o.left.toFixed(3), live: live.current, shot, ux: [u.azimuth, u.elevation, u.zoom], g: [g.azimuth, g.elevation, +g.distance.toFixed(1)], size: [size.width, size.height] }
  }, -2)
  return null
}

/** Developer aid: ?czstill=1 holds the camera at the opening's first frame (poster rendering). */
const STILL = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('czstill') === '1'
/** Developer aid: ?czlight=key,env,rim,keyAzimuth,keyElevation (intensities; degrees relative to the view). */
const LIGHT_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czlight')?.split(',').map(Number)
  return v && v.length === 5 && v.every(Number.isFinite) ? v : null
})()
/** Developer aid: ?czglint=intensity,height for the corner's glint. */
const GLINT_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czglint')?.split(',').map(Number)
  return v && v.length === 2 && v.every(Number.isFinite) ? v : null
})()
/** Developer aid: ?czpool=x,y,r0,r1,dim for the corner's pool of light. */
const POOL_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czpool')?.split(',').map(Number)
  return v && v.length === 5 && v.every(Number.isFinite) ? { x: v[0], y: v[1], r0: v[2], r1: v[3], dim: v[4] } : null
})()
/** Developer aid: ?czq=post,lod (post 0|1, lod 0|1) for measuring cost. */
const QUALITY_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('czq')?.split(',').map(Number)
  return v && v.length === 2 && v.every(Number.isFinite) ? { post: v[0] > 0, lod: v[1] > 0 } : null
})()
/** Developer aid: ?cztm=aces|agx|neutral and ?czexp=exposure, to compare tone mappings. */
const TONE = (() => {
  if (typeof window === 'undefined') return { mode: ToneMappingMode.ACES_FILMIC, exposure: 1 }
  const q = new URLSearchParams(window.location.search)
  const name = q.get('cztm')
  const mode = name === 'agx' ? ToneMappingMode.AGX : name === 'neutral' ? ToneMappingMode.NEUTRAL : ToneMappingMode.ACES_FILMIC
  const exposure = Number(q.get('czexp') ?? 1)
  return { mode, exposure: Number.isFinite(exposure) && exposure > 0 ? exposure : 1 }
})()
/** In the wide corner view the smallest posts are far below a pixel: skip them there. */
const WIDE_SKIP = new Set(['via1', 'via2', 'via3'])

/** Key light relative to each shot's view: degrees clockwise from straight ahead, and elevation.
 * Ahead-left and moderately high, so the flat aluminium tops catch its reflection. */
const KEY: Record<Shot, { azimuth: number; elevation: number; intensity: number; rim: number }> = {
  die: { azimuth: -38, elevation: 33, intensity: 2.1, rim: 1.3 },
  corner: { azimuth: -38, elevation: 33, intensity: 2.1, rim: 1.3 },
  scan: { azimuth: -48, elevation: 36, intensity: 1.15, rim: 1.3 },
  cells: { azimuth: -40, elevation: 55, intensity: 1.75, rim: 1.0 },
}
const GLASS: Record<Shot, number> = { die: 0.16, corner: 0.16, scan: 0.08, cells: 0 }

/** The whole-die studio, relative to the shot's view (degrees clockwise from straight ahead):
 * a broad warm strip box low behind the die (its reflection is the sheen), a narrow cool strip
 * to the right, a faint panel overhead; a warm key skimming in from the left for the glints, a
 * cool rim from the right. Developer aid: ?czs=b0:az,el,hw,hh,i|b1:…|b2:…|key:az,el,i|rim:az,el,i|bump:k|film:k|bright:k */
type DieLook = {
  boxes: [number, number, number, number, number, string][]; key: [number, number, number]; rim: [number, number, number]
  ridge: number; film: number; bright: number; sheen: number; amb: number; diff: number; glint: number; lod: number; fine: number; edge: number; fall: number
  /** Box 2 (the one the met5 shoulders mirror) sweeps this many degrees either way, slowly. */
  sweep: number; glass: number
  /** How much the boxes rise with the camera (0–1): the band stays on the die as the push climbs. */
  lift: number
  /** Bright field (the microscope's light from above): top metal, deeper metal, glass over silicon. */
  coax: [number, number, number]
}
const DIE_LOOK: DieLook = {
  // A narrow, dim sheen at the far edge (it no longer lies over the management area), a cool strip at
  // the side, and the small box the met5 shoulders mirror, sweeping.
  boxes: [[10, 21, 30, 0.9, 1.1, '#ffe3bf'], [74, 14, 7, 24, 1.2, '#afc6ff'], [-50, 48, 10, 5, 3, '#eaf1ff']],
  key: [-52, 47, 1.6], rim: [112, 20, 1.1], ridge: 1, film: 1, bright: 1, sheen: 1, amb: 2, diff: 1, glint: 1, lod: 0.6, fine: 0.6, edge: 1, fall: 0.8,
  sweep: 16, glass: 0.4, lift: 1, coax: [0.5, 0.11, 0.34],
}
const DIE_OVERRIDE = (() => {
  if (typeof window === 'undefined') return DIE_LOOK
  const raw = new URLSearchParams(window.location.search).get('czs')
  if (!raw) return DIE_LOOK
  const look: DieLook = { ...DIE_LOOK, boxes: DIE_LOOK.boxes.map((b) => [...b] as DieLook['boxes'][number]), coax: [...DIE_LOOK.coax] }
  for (const part of raw.split('|')) {
    const [name, values] = part.split(':')
    const v = (values ?? '').split(',').map(Number)
    if (v.some((n) => !Number.isFinite(n))) continue
    if (/^b[012]$/.test(name) && v.length === 5) { const i = Number(name[1]); look.boxes[i] = [v[0], v[1], v[2], v[3], v[4], look.boxes[i][5]] }
    else if ((name === 'key' || name === 'rim' || name === 'coax') && v.length === 3) look[name] = [v[0], v[1], v[2]]
    else if ((name === 'ridge' || name === 'film' || name === 'bright' || name === 'sheen' || name === 'amb' || name === 'diff' || name === 'glint' || name === 'lod' || name === 'fine' || name === 'edge' || name === 'fall' || name === 'sweep' || name === 'glass' || name === 'lift') && v.length === 1) look[name] = v[0]
  }
  return look
})()

function dirFrom(out: Vector3, azimuth: number, elevation: number) {
  const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}

/** The whole die: a slab whose top is the six coverage images under glass and whose sides are
 * cut faces. In the corner shots a window over the real 3D geometry dissolves out of it. */
function Die({ textures, uniforms, view, moving }: { textures: DieTextures; uniforms: StackUniforms; view: MutableRefObject<View>; moving: MutableRefObject<boolean> }) {
  const { scene, gl } = useThree()
  const studio = useMemo<StudioLights>(() => createStudio(), [])
  const geometry = useMemo(() => dieGeometry(), [])
  const top = useMemo(() => dieTopMaterial(textures, studio, uniforms), [textures, studio, uniforms])
  const side = useMemo(() => dieSideMaterial(studio, uniforms), [studio, uniforms])
  const meshes = useMemo(() => {
    const t = new Mesh(geometry.top, top.material)
    const s = new Mesh(geometry.sides, side.material)
    for (const m of [t, s]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false }
    // After the stacked metal (drawn top-first), before the glass and the slit.
    t.renderOrder = 1; s.renderOrder = 1
    t.name = 'die-top'; s.name = 'die-sides'
    return { t, s }
  }, [geometry, top, side])
  const sweepClock = useRef(0)
  const { size } = useThree()
  const portrait = size.width / Math.max(1, size.height) < 0.8
  useFrame((_, dt) => {
    const look = DIE_OVERRIDE
    const base = view.current.lightAzimuth
    // The boxes ride with the camera's height: the strip stays where the top mirrors it.
    const lift = (view.current.elevation - POSES.die.elevation) * look.lift
    // The box the met5 shoulders mirror sweeps slowly: a glint travels along the wires.
    if (moving.current && !STILL) sweepClock.current += Math.min(dt, 0.05)
    const sweep = look.sweep * Math.sin((sweepClock.current / 26) * Math.PI * 2)
    // A phone held upright looks down more steeply: the same band would be wide and blinding there.
    const thin = portrait ? 0.5 : 1
    look.boxes.forEach(([az, el, hw, hh, intensity, color], i) => placeBox(studio, i, base + az + (i === 2 ? sweep : 0), i === 1 ? el : el + lift, hw, i === 0 ? hh * thin : hh, color, i === 0 ? intensity * (portrait ? 0.75 : 1) : intensity))
    dirFrom(studio.keyDir, base + look.key[0], look.key[1]).normalize()
    studio.keyColor.set('#ffe3bf').multiplyScalar(look.key[2])
    dirFrom(studio.rimDir, base + look.rim[0], look.rim[1]).normalize()
    studio.rimColor.set('#afc6ff').multiplyScalar(look.rim[2])
    const open = view.current.windowOpen
    top.uniforms.uWindowOpen.value = open
    side.uniforms.uWindowOpen.value = open
    top.uniforms.uRidge.value = look.ridge
    top.uniforms.uFine.value = look.fine
    top.uniforms.uEdge.value = look.edge
    // The far end of the die steps back: light pools on the near corner, where the push goes.
    ;(top.uniforms.uFall.value as Vector3).set(view.current.distance * 0.98, view.current.distance * 1.32, look.fall)
    top.uniforms.uFilm.value = look.film
    top.uniforms.uGlass.value = look.glass
    top.uniforms.uBright.value = look.bright
    top.uniforms.uSheen.value = look.sheen
    top.uniforms.uDiffuse.value = look.diff
    top.uniforms.uGlint.value = look.glint
    top.uniforms.uLodBias.value = look.lod
    ;(top.uniforms.uCoax.value as Vector3).set(look.coax[0], look.coax[1], look.coax[2])
    ;(top.uniforms.uAmbient.value as Color).setRGB(0.035 * look.amb, 0.05 * look.amb, 0.06 * look.amb)
    side.uniforms.uBright.value = look.bright
    const fog = scene.fog as Fog | null
    for (const u of [top.uniforms, side.uniforms]) {
      if (fog) { (u.uFog.value as Vector2).set(fog.near, fog.far); (u.uFogColor.value as Color).copy(fog.color) }
    }
  })
  // Desktops: the finest level of the pyramid is fetched only when it can matter: when the camera is
  // between the whole die and the corner (the picture big on screen, the 3D window not yet over it),
  // or after a long while on the page. The corner opening never needs it (the 3D window covers the
  // view), so it is not downloaded or uploaded while the opening moves.
  const upgrade = useRef<{ started: boolean; age: number; live: boolean }>({ started: false, age: 0, live: true })
  useEffect(() => {
    const state = { started: false, age: 0, live: true }
    upgrade.current = state
    return () => { state.live = false }
  }, [textures, top])
  useFrame((_, dt) => {
    const state = upgrade.current
    const load = textures.upgrade
    if (!load || state.started) return
    state.age += Math.min(dt, 0.1)
    const d = view.current.distance
    if (!(d > 900 && d < 6500) && state.age < 45) return
    state.started = true
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    load().then(async (full) => {
      // Upload one map per idle slice (each is several megabytes with its pyramid), then swap.
      for (const texture of Object.values(full.maps)) {
        await new Promise<void>((resolve) => { if (w.requestIdleCallback) w.requestIdleCallback(() => resolve(), { timeout: 300 }); else window.setTimeout(resolve, 20) })
        if (!state.live) return
        gl.initTexture(texture)
      }
      const u = top.uniforms
      u.tM5.value = full.maps.m5; u.tM4.value = full.maps.m4; u.tM3.value = full.maps.m3
      u.tM2.value = full.maps.m2; u.tM1.value = full.maps.m1; u.tFE.value = full.maps.fe
      u.tRX.value = full.maps.rx; u.tRY.value = full.maps.ry
      ;(u.uTexSize.value as Vector2).set(full.size[0], full.size[1])
      u.uDensLod.value = Math.log2(56 / full.texel)
    }).catch(() => undefined)
  })
  useEffect(() => () => { top.material.dispose(); side.material.dispose() }, [top, side])
  useEffect(() => () => { geometry.top.dispose(); geometry.sides.dispose() }, [geometry])
  return <><primitive object={meshes.t} /><primitive object={meshes.s} /></>
}

/** Where the glint starts (seconds into its cycle): just short of the chamfer, at full strength, so
 * the opening's first frame (and the poster) already has it. */
const GLINT_START = (() => {
  // Developer aid: ?czgt=seconds starts the glint elsewhere on its path.
  const v = typeof window === 'undefined' ? NaN : Number(new URLSearchParams(window.location.search).get('czgt') ?? NaN)
  return Number.isFinite(v) ? v : GLINT_T0
})()

function Lights({ shot, uniforms, view, scanTop, shadowSize, moving, live }: {
  shot: Shot; uniforms: StackUniforms; view: MutableRefObject<View>; scanTop: MutableRefObject<number>; shadowSize: number
  moving: MutableRefObject<boolean>; live: MutableRefObject<boolean>
}) {
  const key = useRef<DirectionalLight>(null!)
  const rim = useRef<DirectionalLight>(null!)
  const glintClock = useRef(GLINT_START)
  const glintOn = useRef(shot === 'corner' ? 1 : 0)
  const { gl, scene, camera } = useThree()
  const q = useMemo(() => new Vector3(), [])
  const eye = useMemo(() => new Vector3(), [])
  const shadowFrames = useRef(0)
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  const lastExag = useRef(0)
  const lastAzimuth = useRef(0)
  useFrame((_, dt) => {
    const light = key.current
    const { tx, ty } = view.current
    const reach = Math.max(shot === 'cells' ? 4.6 : 30, view.current.baseDistance * 0.9)
    // Light directions follow the shot, not the drift or the user's drag.
    const az = view.current.lightAzimuth * Math.PI / 180
    const look = [Math.sin(az), Math.cos(az)], right = [Math.cos(az), -Math.sin(az)]
    const k = KEY[shot]
    const keyAz = ((LIGHT_OVERRIDE?.[3] ?? k.azimuth) * Math.PI) / 180, keyEl = ((LIGHT_OVERRIDE?.[4] ?? k.elevation) * Math.PI) / 180
    const lx = look[0] * Math.cos(keyAz) + right[0] * Math.sin(keyAz), ly = look[1] * Math.cos(keyAz) + right[1] * Math.sin(keyAz)
    light.target.position.set(tx, 0, -ty)
    light.target.updateMatrixWorld()
    light.position.set(tx + lx * Math.cos(keyEl) * reach, Math.sin(keyEl) * reach, -(ty + ly * Math.cos(keyEl) * reach))
    light.intensity = LIGHT_OVERRIDE?.[0] ?? k.intensity
    // Cool rim from behind the camera, a little to the right, low.
    const r = rim.current
    const rimAz = (160 * Math.PI) / 180, rimEl = (15 * Math.PI) / 180
    const rx = look[0] * Math.cos(rimAz) + right[0] * Math.sin(rimAz), ry = look[1] * Math.cos(rimAz) + right[1] * Math.sin(rimAz)
    r.target.position.set(tx, 0, -ty)
    r.target.updateMatrixWorld()
    r.position.set(tx + rx * Math.cos(rimEl) * reach, Math.sin(rimEl) * reach, -(ty + ry * Math.cos(rimEl) * reach))
    r.intensity = (LIGHT_OVERRIDE?.[2] ?? k.rim) * (LIGHT_OVERRIDE ? 1 : k.intensity)
    if (LIGHT_OVERRIDE) scene.environmentIntensity = LIGHT_OVERRIDE[1]
    // The glint: a small warm light held where the flat metal tops mirror it to the eye, sliding along
    // the power ring. Evaluated in the layer and field shaders only (no scene light: one more light
    // would cost every material), dark in the other shots.
    {
      if (moving.current && live.current && !STILL) glintClock.current += Math.min(dt, 0.05)
      glintOn.current += ((shot === 'corner' ? 1 : 0) - glintOn.current) * 0.05
      const { s, power } = glintAt(glintClock.current)
      const [gx, gy] = pathAt(GLINT_PATH, s)
      q.set(gx, STACK.met5.z1 * uniforms.uExag.value, -gy)
      eye.copy(camera.position).sub(q).normalize()
      // Mirror the view ray in the horizontal tops: the light sits on the reflected ray.
      const h = GLINT_OVERRIDE?.[1] ?? GLINT.height
      uniforms.uGlintPos.value.set(q.x - eye.x * h, q.y + eye.y * h, q.z - eye.z * h)
      const strength = (GLINT_OVERRIDE?.[0] ?? GLINT.intensity) * power * glintOn.current * view.current.windowOpen
      uniforms.uGlintColor.value.set(GLINT.color).multiplyScalar(strength)
    }
    uniforms.uGlassK.value += (GLASS[shot] - uniforms.uGlassK.value) * 0.08
    uniforms.uTopZ.value = shot === 'scan' ? scanTop.current : STACK.met5.z1
    // The shadow map is expensive (every layer drawn again): while the camera travels between
    // shots it is redrawn only after large changes, then once, exactly, when the camera settles.
    // The scan's moving films and resist cast no shadows, so the sweep never redraws it.
    const cam = light.shadow.camera
    const half = Math.min(340, reach * 1.1)
    const exag = uniforms.uExag.value
    const boundsOff = Math.abs(cam.right - half) / half, exagOff = Math.abs(exag - lastExag.current) / exag
    const settled = view.current.settled
    // While a drag is in progress the shadows follow coarsely; they catch up when it ends.
    const turned = Math.abs(view.current.lightAzimuth - lastAzimuth.current) > (view.current.dragging ? 15 : 3)
    if (turned || boundsOff > 0.45 || exagOff > 0.45 || (settled && (boundsOff > 0.01 || exagOff > 0.003))) {
      lastAzimuth.current = view.current.lightAzimuth
      cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = Math.min(1, reach * 0.05); cam.far = reach * 4
      cam.updateProjectionMatrix()
      // A normal offset of about two shadow texels: no acne stripes at any zoom; the close-up's edges blurred.
      light.shadow.normalBias = 2.2 * (2 * half / light.shadow.mapSize.x)
      light.shadow.radius = shot === 'cells' ? 3.5 : 1.5
      light.shadow.bias = -0.0002
      lastExag.current = exag
      gl.shadowMap.needsUpdate = true
      shadowFrames.current++
    }
  })
  return <>
    <directionalLight ref={key} intensity={2.6} color="#ffe9d2" castShadow shadow-mapSize={[shadowSize, shadowSize]} shadow-bias={-0.0002} shadow-normalBias={0.03} />
    <directionalLight ref={rim} intensity={3} color="#c9daff" />
  </>
}

/** Free GPU objects when their owner really goes away. In development React mounts, unmounts and
 * remounts every effect at once; deleting programs that the driver is still linking in parallel
 * then makes Chrome's Metal backend log "glGetProgramiv: Program object expected" for each of them.
 * So the free waits a moment and is called off if the same objects come straight back. */
const pendingFrees = new Map<unknown, number>()
function useFreeLater(key: unknown, free: () => void) {
  const freeRef = useRef(free)
  freeRef.current = free
  useEffect(() => {
    const waiting = pendingFrees.get(key)
    if (waiting !== undefined) { window.clearTimeout(waiting); pendingFrees.delete(key) }
    return () => { pendingFrees.set(key, window.setTimeout(() => { pendingFrees.delete(key); freeRef.current() }, 0)) }
  }, [key])
}

function Layers({ data, uniforms, shot, playing, reduced, startLayer, startProgress, onFrame, view, scanTop, focusGlow, linked }: {
  /** Set once every layer program has been linked (the first draws no longer wait on the driver). */
  linked: MutableRefObject<boolean>
  data: StackData; uniforms: StackUniforms; shot: Shot; playing: boolean; reduced: boolean; startLayer: BuildLayer
  startProgress: number; onFrame: (info: FrameInfo) => void; view: MutableRefObject<View>; scanTop: MutableRefObject<number>
  focusGlow: MutableRefObject<number>
}) {
  const layers = useMemo(() => buildLayers(data, uniforms), [data, uniforms])
  const films = useMemo(() => buildFilms(uniforms), [uniforms])
  const { gl, scene, camera } = useThree()
  // A shared link may start partway through a level; later changes start from that level's beginning.
  const time = useRef(startProgress * SCAN_LAYER)
  const previous = useRef({ shot, startLayer })
  const lastKey = useRef('')
  useEffect(() => {
    // Compare with the last values (effects run twice in development, so no first-run flag).
    if (previous.current.shot !== shot || previous.current.startLayer !== startLayer) time.current = reduced ? SCAN_STILL : 0
    previous.current = { shot, startLayer }
    gl.shadowMap.needsUpdate = true
  }, [shot, startLayer, gl, reduced])
  useEffect(() => { if (reduced && shot === 'scan' && startProgress === 0) time.current = SCAN_STILL }, [reduced, shot, startProgress])
  // Compile every program once, up front (both sides of the cutaway, the scan's films and caps),
  // so that switching shots never stalls on a shader compile.
  useEffect(() => {
    const all: Mesh[] = [...layers.flatMap((l) => l.meshes), ...layers.flatMap((l) => (l.cap ? [l.cap.mesh] : [])), ...layers.flatMap((l) => (l.mask ? [l.mask] : [])), films.filmMesh, films.resistMesh]
    let cancelled = false
    // Into an offscreen half-float target, like the effect composer's: programs drawn into a target
    // differ from those drawn to the screen (no tone mapping, linear output).
    const target = new WebGLRenderTarget(64, 64, { type: HalfFloatType })
    // 1. Compile every material without blocking (parallel compile where the GPU driver offers it):
    //    stand-ins that share geometry and material, so nothing on screen changes meanwhile.
    const proxies = new Scene()
    for (const m of all) {
      proxies.add(new Mesh(m.geometry, m.material))
    }
    for (const l of layers) for (const m of l.meshes) proxies.add(new Mesh(m.geometry, l.cut))
    proxies.traverse((o) => { o.frustumCulled = false })
    const previous = gl.getRenderTarget()
    gl.setRenderTarget(target)
    // Start every link now (the driver links in parallel), then wait for them without blocking.
    // Unlike three's compileAsync, the wait stops when this effect is cleaned up, so it never asks
    // about a program that was freed meanwhile.
    const materials = gl.compile(proxies, camera, scene)
    gl.setRenderTarget(previous)
    const started = performance.now()
    const compiled = new Promise<void>((resolve) => {
      const check = () => {
        if (cancelled) return
        let pending = 0
        materials.forEach((material) => {
          const program = (gl.properties.get(material) as { currentProgram?: { isReady: () => boolean } }).currentProgram
          if (program && !program.isReady()) pending++
        })
        if (pending === 0 || performance.now() - started > 4000) resolve()
        else window.setTimeout(check, 30)
      }
      check()
    })
    // 2. Then, when the page is idle, draw everything once with the shadow map in both material
    //    states, so every buffer is on the GPU and the shadow programs exist before the first switch.
    // One material state per idle slot, so neither pass holds a frame for long.
    const draw = (cut: boolean) => {
      if (cancelled) return
      const visible = all.map((m) => m.visible)
      const casts = all.map((m) => m.castShadow), culled = all.map((m) => m.frustumCulled)
      all.forEach((m) => { m.visible = true; m.castShadow = true; m.frustumCulled = false })
      if (cut) layers.forEach((l) => l.meshes.forEach((m) => { m.material = l.cut }))
      const before = gl.getRenderTarget()
      try {
        gl.setRenderTarget(target)
        gl.shadowMap.needsUpdate = true
        gl.render(scene, camera)
      } finally {
        gl.setRenderTarget(before)
        all.forEach((m, i) => { m.castShadow = casts[i]; m.frustumCulled = culled[i] })
        layers.forEach((l) => l.meshes.forEach((m) => { m.material = l.front }))
        all.forEach((m, i) => { m.visible = visible[i] })
        gl.shadowMap.needsUpdate = true
      }
    }
    const idle = (cb: () => void) => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
      if (ric) ric(cb, { timeout: 800 })
      else window.setTimeout(cb, 50)
    }
    compiled.then(() => {
      if (cancelled) return
      linked.current = true
      // The warm-up draws are long frames: they wait until the opening's move has landed (or the user
      // has taken the camera), so the move itself never stutters.
      const start = performance.now()
      const wait = () => {
        if (cancelled) return
        if (view.current.introLeft > 0 && performance.now() - start < 15000) { window.setTimeout(wait, 250); return }
        idle(() => { draw(false); idle(() => draw(true)) })
      }
      wait()
    })
    return () => { cancelled = true; target.dispose() }
  }, [layers, films, gl, scene, camera])
  useFreeLater(layers, () => {
    layers.forEach(({ meshes, front, cut, cap }) => {
      meshes.forEach((m) => m.geometry.dispose())
      front.dispose(); cut.dispose(); meshes[0]?.customDepthMaterial?.dispose()
      if (cap) { cap.mesh.geometry.dispose(); (cap.mesh.material as Material).dispose(); cap.mesh.customDepthMaterial?.dispose() }
    })
    layers.forEach(({ mask }) => { if (mask) (mask.material as Material).dispose() })
  })
  useFreeLater(films, () => {
    films.geometry.dispose()
    for (const m of [films.film, films.resist]) { m.material.dispose(); m.cutMaterial.dispose(); m.depth.dispose() }
  })
  // The cutaway is centred on the labelled gate, wherever the camera looks from.
  const cellsCenter = useMemo((): [number, number] => [GATE_CENTER[0], GATE_CENTER[1]], [])
  useFrame((_, dt) => {
    const scanning = shot === 'scan'
    // The scan waits for the camera to arrive: a film or resist appearing around a camera still low
    // in the stack (coming from the close-up) would fill the screen.
    if (playing && !(reduced && scanning) && !(scanning && view.current.flying)) time.current += Math.min(dt, 0.05)
    const scan = scanning ? scanState(time.current, startLayer) : null
    const building = scan && scan.phase !== 'pull' && scan.phase !== 'rewind' ? scan.layer : null
    uniforms.uSweep.value = scan ? scan.x : 1e9
    uniforms.uDir.value = scan?.dir ?? 1
    uniforms.uRise.value = scan?.rise ?? 1
    uniforms.uDeposit.value = scan?.deposit ?? 1
    uniforms.uCoat.value = scan?.coat ?? 1
    uniforms.uSlitPower.value = scan?.power ?? 0
    if (building) {
      const z = STACK[building].z1 + MASK.height
      uniforms.uMask.value.set(MASK.half, z, z + 0.25)
    }
    view.current.pull = scan?.pull ?? 0
    scanTop.current = building ? STACK[building].z1 + RESIST_THICKNESS : STACK.met5.z1
    const slit = view.current.slit
    slit.x = scan?.x ?? 1e9; slit.dir = scan?.dir ?? 1; slit.sweeping = scan?.phase === 'sweep'; slit.top = building ? STACK[building].z1 : 0; slit.layer = building
    const lod = QUALITY_OVERRIDE ? QUALITY_OVERRIDE.lod : true
    const rewind = scan?.rewind ?? 0
    const focus = shot === 'cells' ? focusGlow.current : 0
    for (const layer of layers) {
      // The level being patterned changes every frame: it casts its shadow once it is complete.
      const casts = layer.id !== building && layer.stackId !== 'nwell' && layer.stackId !== 'diff' && layer.stackId !== 'tap'
      let visible = builtBelow(layer.stackId, building)
      if ((shot === 'corner' || shot === 'die') && (FRONT_END.has(layer.id) || (lod && WIDE_SKIP.has(layer.id)))) visible = false
      // While the camera is out at the whole die, the window is closed and the die is one picture.
      if (view.current.windowOpen <= 0.001) visible = false
      for (const m of layer.meshes) { m.visible = visible; m.castShadow = casts }
      let mode: GrowMode = 0
      if (building) {
        if (layer.id === building) mode = 1
        else if (FEEDS[building].includes(layer.id)) mode = 2
      }
      layer.setMode(mode)
      // Rewind: the levels sink back, top first; contacts and vias with their conductor.
      const conductor = (BUILD_ORDER as readonly string[]).indexOf(layer.id)
      const fedBy = BUILD_ORDER.findIndex((b) => FEEDS[b].includes(layer.id))
      const order = conductor >= 0 ? conductor : fedBy
      layer.own.uRetract.value = order >= 0 ? Math.min(1, Math.max(0, rewind * 6.5 - (BUILD_ORDER.length - 1 - order))) : 0
      if (layer.cap) {
        layer.cap.mesh.visible = layer.id === building && scan !== null && scan.phase !== 'rise' && scan.phase !== 'deposit' && scan.phase !== 'coat'
      }
      if (layer.mask) layer.mask.visible = layer.id === building && scan !== null && scan.phase === 'sweep'
      const cut = shot === 'cells' ? terraceBox(TERRACE[layer.id] ?? 0, cellsCenter) : null
      // The level being patterned exists only in the scanned field until it is finished; then the
      // rest of the wafer (outside the field) dissolves in. Nothing outside is etched before its time.
      const fieldOnly = scanning && building !== null && layer.id === building && !cut
      layer.own.uCutOn.value = cut ? 1 : fieldOnly ? 2 : 0
      if (fieldOnly) {
        layer.own.uCutBox.value.set(FIELD[0], FIELD[1], FIELD[2], FIELD[3])
        layer.own.uReveal.value = scan ? Math.min(1, Math.max(0, (scan.progress * SCAN_LAYER - SCAN_PREP - SCAN.sweep) / 0.6)) : 1
      }
      if (cut) layer.own.uCutBox.value.set(cut[0], cut[1], cut[2], cut[3])
      const material = cut || fieldOnly ? layer.cut : layer.front
      if (layer.meshes[0].material !== material) for (const m of layer.meshes) m.material = material
      layer.own.uGlow.value = layer.id === 'poly' ? focus : 0
    }
    // The blanket film and resist of the level being made.
    const filmOn = building !== null && scan !== null && scan.phase !== 'rise'
    films.filmMesh.visible = filmOn
    films.resistMesh.visible = filmOn && scan !== null && scan.phase !== 'deposit'
    // The film condenses: see-through at first, so the wiring below never vanishes at once.
    const filmMaterial = films.film.material as MeshStandardMaterial
    // Condensing, the film stays see-through (the wiring below never vanishes at once); it closes up
    // while the resist flows over it.
    const opacity = scan?.phase === 'deposit' ? 0.15 + 0.55 * (scan.deposit ?? 1) : scan?.phase === 'coat' ? 0.7 + 0.3 * (scan.coat ?? 1) : 1
    filmMaterial.opacity = opacity
    if (building) {
      const layer = STACK[building]
      films.film.own.uZ0.value = layer.z0; films.film.own.uZ1.value = layer.z1
      films.resist.own.uZ0.value = layer.z1; films.resist.own.uZ1.value = layer.z1 + RESIST_THICKNESS
      const look = LOOKS[building] ?? ALUMINIUM
      const colour = (films.film.material as MeshStandardMaterial).color
      if (colour.getHexString() !== look.color.slice(1)) {
        // An unpatterned film is one big flat mirror: a satin finish keeps it from glaring white.
        // A fresh film is a mirror: it shows the studio's strips as bands (titanium nitride a little duller).
        // A satin finish and a dimmer mirror: one flat film the size of the field would otherwise mirror
        // the studio's strips as a white fog.
        for (const m of [films.film.material, films.film.cutMaterial] as MeshStandardMaterial[]) { m.color.set(look.color).multiplyScalar(building === 'li1' ? 1 : 0.86); m.roughness = building === 'li1' ? 0.36 : 0.32; m.metalness = 1; m.envMapIntensity = 0.55 }
      }
    }
    // The scan looks at the tops from where the studio is dark between its strips: a dim even light
    // keeps the aluminium silver there (as in the corner), not charcoal.
    uniforms.uMetalLift.value += ((shot === 'scan' ? 0.16 : shot === 'corner' ? 0.03 : shot === 'cells' ? 0.12 : 0.05) - uniforms.uMetalLift.value) * 0.08
    // Textbook colours fade in over the last stretch down to the transistors (and stay for the scan).
    const tb = shot === 'scan' ? 1 : 1 - Math.min(1, Math.max(0, (view.current.distance - 6) / 19))
    uniforms.uTextbook.value += (tb - uniforms.uTextbook.value) * (view.current.flying ? 1 : 0.1)
    const fadeAt = shot === 'cells' ? 400 : 260
    uniforms.uFade.value = [fadeAt, fadeAt * 1.6]
    // A pool of light on the subject. The close-up dims everything but the labelled cell only once the
    // camera is down there, the corner its far side only once the camera is near: on the way in the
    // whole block stays lit. The pool's centre and size glide, so a shot change never jumps it.
    const pool = (shot === 'corner' && POOL_OVERRIDE) || POOL[shot]
    const d = view.current.distance
    const near = shot === 'cells' ? 1 - Math.min(1, Math.max(0, (d - 7) / 30)) : shot === 'corner' ? 1 - Math.min(1, Math.max(0, (d - 800) / 1200))
      : shot === 'scan' ? 1 - Math.min(1, Math.max(0, (d - 220) / 300)) : 0
    const pf = uniforms.uFocus.value
    const glide = 0.06
    pf.x += (pool.x - pf.x) * glide
    pf.y += (pool.y - pf.y) * glide
    pf.z = Math.exp(Math.log(pf.z) + (Math.log(pool.r0) - Math.log(pf.z)) * glide)
    pf.w = Math.exp(Math.log(pf.w) + (Math.log(pool.r1) - Math.log(pf.w)) * glide)
    uniforms.uFocusDim.value += (pool.dim * near - uniforms.uFocusDim.value) * 0.1
    const key = `${shot}:${building ?? ''}:${scan?.phase === 'pull' ? 'pull' : scan?.phase === 'rewind' ? 'rewind' : ''}`
    if (key !== lastKey.current) { lastKey.current = key; gl.shadowMap.needsUpdate = true }
    onFrame({ exag: uniforms.uExag.value, layer: scan ? scan.layer : null, progress: scan?.progress ?? 0, phase: scan?.phase ?? null, shot, x: scan?.x ?? 0, dir: scan?.dir ?? 1 })
  }, -1)
  return <>
    {layers.flatMap((l) => l.meshes.map((m) => <primitive key={m.uuid} object={m} />))}
    {layers.flatMap((l) => (l.cap ? [<primitive key={l.cap.mesh.uuid} object={l.cap.mesh} />] : []))}
    {layers.flatMap((l) => (l.mask ? [<primitive key={l.mask.uuid} object={l.mask} />] : []))}
    <primitive object={films.filmMesh} />
    <primitive object={films.resistMesh} />
  </>
}

const NICE = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000]

/** Project label anchors to the screen and move their DOM nodes (no React re-render). Labels
 * wait for the camera to settle, appear one after another, and step out of the way of the text
 * panels; when the user turns far away from the shot they fade out. Also sizes the scale bar. */
function Labels({ anchors, overlay, uniforms, view }: { anchors: MutableRefObject<LabelAnchor[]>; overlay: MutableRefObject<Overlay>; uniforms: StackUniforms; view: MutableRefObject<View> }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new Vector3(), [])
  const w = useMemo(() => new Vector3(), [])
  const settledFor = useRef(0)
  const sizes = useRef(new Map<HTMLElement, [number, number]>())
  useFrame((_, dt) => {
    const exag = uniforms.uExag.value
    const project = (p: [number, number, number]) => {
      v.set(p[0], p[2] * exag, -p[1]).project(camera)
      return [(v.x * 0.5 + 0.5) * size.width, (-v.y * 0.5 + 0.5) * size.height, v.z] as const
    }
    const ok = view.current.settled && !view.current.strayed
    settledFor.current = ok ? settledFor.current + Math.min(dt, 0.1) : 0
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = []
    const slit = view.current.slit
    for (const a of anchors.current) {
      if (!a.el) continue
      let tracked = true
      if (a.zone !== undefined) {
        // Ride along the near edge of the field, a fixed distance behind the slit.
        const zx = slit.x - slit.dir * a.zone
        tracked = slit.sweeping && zx > FIELD[0] + 2 && zx < FIELD[2] - 2
        a.at = [zx, FIELD[1] + (FIELD[3] - FIELD[1]) * 0.3, slit.top + (a.lift ?? 1.2)]
      }
      const [x, y, z] = project(a.at)
      let box = sizes.current.get(a.el)
      if (!box || box[0] === 0) { box = [a.el.offsetWidth, a.el.offsetHeight]; sizes.current.set(a.el, box) }
      const [bw, bh] = box
      let lx = x + a.offset[0], ly = y + a.offset[1]
      const tag = a.zone !== undefined
      let rect = tag ? { x0: lx - bw / 2, y0: ly - bh / 2, x1: lx + bw / 2, y1: ly + bh / 2 }
        : a.side === 'right' ? { x0: lx, y0: ly - bh / 2, x1: lx + bw, y1: ly + bh / 2 } : { x0: lx - bw, y0: ly - bh / 2, x1: lx, y1: ly + bh / 2 }
      // Slide a label back inside the screen (the leader still points at its anchor).
      const sx = rect.x0 < 8 ? 8 - rect.x0 : rect.x1 > size.width - 8 ? size.width - 8 - rect.x1 : 0
      const sy = rect.y0 < 8 ? 8 - rect.y0 : rect.y1 > size.height - 8 ? size.height - 8 - rect.y1 : 0
      if (sx || sy) { lx += sx; ly += sy; rect = { x0: rect.x0 + sx, y0: rect.y0 + sy, x1: rect.x1 + sx, y1: rect.y1 + sy } }
      a.el.style.setProperty('--sx', `${sx.toFixed(1)}px`)
      a.el.style.setProperty('--sy', `${sy.toFixed(1)}px`)
      const inView = tracked && z < 1 && x > 0 && x < size.width && y > 0 && y < size.height
      const hit = (r: { x0: number; y0: number; x1: number; y1: number }) => r.x0 < rect.x1 + 6 && r.x1 > rect.x0 - 6 && r.y0 < rect.y1 + 6 && r.y1 > rect.y0 - 6
      const dotHit = (r: { x0: number; y0: number; x1: number; y1: number }) => x > r.x0 - 4 && x < r.x1 + 4 && y > r.y0 - 4 && y < r.y1 + 4
      const clear = !overlay.current.zones.some((r) => hit(r) || dotHit(r)) && !placed.some(hit)
      const show = ok && inView && clear && (tag || settledFor.current > a.delay)
      if (show) placed.push(rect)
      const opacity = show ? '1' : '0'
      if (a.el.style.opacity !== opacity) a.el.style.opacity = opacity
      a.el.style.setProperty('--ax', `${x.toFixed(1)}px`)
      a.el.style.setProperty('--ay', `${y.toFixed(1)}px`)
      if (a.dot) { a.dot.setAttribute('cx', x.toFixed(1)); a.dot.setAttribute('cy', y.toFixed(1)); a.dot.style.opacity = opacity }
      if (a.line) {
        a.line.setAttribute('x1', x.toFixed(1)); a.line.setAttribute('y1', y.toFixed(1))
        a.line.setAttribute('x2', lx.toFixed(1)); a.line.setAttribute('y2', ly.toFixed(1))
        a.line.style.opacity = opacity
      }
      if (a.dim && a.dimEl) {
        const [ax, ay] = project(a.dim.a), [bx, by] = project(a.dim.b)
        const lines = a.dimEl.querySelectorAll('line')
        // Main line between the two edges, with short ticks across it.
        const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, nx = -dy / len * 9, ny = dx / len * 9
        const set = (el: Element | undefined, x1: number, y1: number, x2: number, y2: number) => {
          if (!el) return
          el.setAttribute('x1', x1.toFixed(1)); el.setAttribute('y1', y1.toFixed(1)); el.setAttribute('x2', x2.toFixed(1)); el.setAttribute('y2', y2.toFixed(1))
        }
        set(lines[0], ax, ay, bx, by)
        set(lines[1], ax - nx, ay - ny, ax + nx, ay + ny)
        set(lines[2], bx - nx, by - ny, bx + nx, by + ny)
        a.dimEl.style.opacity = opacity
      }
    }
    // Scale bar: how many pixels 1 µm spans at the look-at point, along the screen.
    const { scaleBar, scaleText } = overlay.current
    if (scaleBar && scaleText) {
      camera.getWorldDirection(w)
      const target = w.multiplyScalar(view.current.distance).add(camera.position)
      v.copy(target).project(camera)
      const x0 = v.x
      const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
      v.copy(target).addScaledVector(right, 1).project(camera)
      const perUm = Math.abs(v.x - x0) * 0.5 * size.width
      if (perUm > 0) {
        const want = 110 / perUm
        const length = NICE.reduce((best, n) => (Math.abs(Math.log(n / want)) < Math.abs(Math.log(best / want)) ? n : best), NICE[0])
        const px = `${(length * perUm).toFixed(0)}px`
        if (scaleBar.style.width !== px) scaleBar.style.width = px
        const text = length >= 1000 ? `${length / 1000} mm` : `${length} µm`
        if (scaleText.textContent !== text) scaleText.textContent = text
      }
    }
  })
  return null
}

/** Taps: what is under the pointer. Out at the whole die, which block of the die; in the real 3D
 * window, the top-most layer the eye sees there (cut terraces and unbuilt levels skipped). */
function Picker({ data, shot, uniforms, view, onPicked, tap }: {
  data: StackData | null; shot: Shot; uniforms: StackUniforms; view: MutableRefObject<View>
  onPicked: (hit: (PickHit & { x: number; y: number }) | null) => void
  tap: MutableRefObject<((x: number, y: number) => void) | null>
}) {
  const { camera, size } = useThree()
  useEffect(() => {
    const raycaster = new Raycaster()
    tap.current = (px, py) => {
      raycaster.setFromCamera(new Vector2((px / size.width) * 2 - 1, -(py / size.height) * 2 + 1), camera)
      const { origin, direction } = raycaster.ray
      const exag = uniforms.uExag.value
      const at = (z: number): [number, number] | null => {
        if (Math.abs(direction.y) < 1e-6) return null
        const t = (z * exag - origin.y) / direction.y
        return t > 0 ? [origin.x + direction.x * t, -(origin.z + direction.z * t)] : null
      }
      const v = view.current
      let hit: PickHit | null = null
      let point: [number, number] | null = null
      if (v.windowOpen < 0.5 || !data) {
        point = at(GLASS_TOP)
        if (point) hit = pickDie(point[0], point[1], DIE_PADS)
      } else {
        const built = shot === 'scan' ? builtLayers(v.slit.layer) : null
        hit = pickStack(data, (id) => (point = at(topOf(id))), (id, x, y) => {
          if (shot === 'corner' && (FRONT_END.has(id) || WIDE_SKIP.has(id))) return false
          if (built && !built(id)) return false
          if (shot === 'cells') {
            const cut = terraceBox(TERRACE[id] ?? 0, GATE_CENTER)
            if (cut && x > cut[0] && x < cut[2] && y > cut[1] && y < cut[3]) return false
          }
          return true
        })
        if (!hit) { point = at(SURFACE); hit = point ? { id: 'si', title: '硅表面', note: '层间绝缘没画' } : null }
      }
      if (import.meta.env.DEV) (window as unknown as { __czLastPick?: unknown }).__czLastPick = { hit, point, exag, open: v.windowOpen, shot }
      onPicked(hit ? { ...hit, x: px, y: py } : null)
    }
    return () => { tap.current = null }
  })
  return null
}

/** The lens: focus where the camera looks, an aperture per shot that eases between shots. The
 * effect never leaves the chain (that would rebuild the post shaders, a long frame). */
function Lens({ effect, shot, view, mobile }: { effect: MacroFocusEffect; shot: Shot; view: MutableRefObject<View>; mobile: boolean }) {
  const aperture = useRef(LENS[shot].aperture)
  const { camera } = useThree()
  useFrame(() => {
    const cam = camera as PerspectiveCamera
    effect.planes(cam.near, cam.far)
    const lens = LENS[shot]
    const want = (LENS_OVERRIDE ?? lens.aperture) * (mobile ? 0.8 : 1)
    aperture.current += (want - aperture.current) * 0.05
    effect.aperture = aperture.current < 2e-4 ? 0 : aperture.current
    effect.nearK = lens.near
    // The whole die focuses on its near side (where the push goes); the far end goes soft.
    effect.focus = view.current.distance * (shot === 'die' ? 0.82 : 1)
  })
  return null
}

/** The picture counts as live (the opening's move and the glint start) once it is on screen and the
 * layer programs are linked, so the move never starts on frames that wait for the driver. */
function LiveGate({ ready, linked, live, hasLayers }: { ready: MutableRefObject<number>; linked: MutableRefObject<boolean>; live: MutableRefObject<boolean>; hasLayers: boolean }) {
  useFrame(() => {
    if (live.current || ready.current <= 0) return
    if (linked.current || !hasLayers || performance.now() - ready.current > 3000) live.current = true
  })
  return null
}

function Ready({ onReady, ready }: { onReady: () => void; ready: MutableRefObject<number> }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current !== 4) return
    // First frames with the real layout on screen: measurable from tests and audits.
    performance.mark('chip-zoom:stack-ready')
    ready.current = performance.now()
    onReady()
  })
  return null
}

/** The share card asks for a picture: draw one frame now and read it in the same task. */
function Capture({ target }: { target: MutableRefObject<(() => string | null) | null> }) {
  const { gl } = useThree()
  useEffect(() => {
    target.current = () => {
      try { advance(performance.now()); return gl.domElement.toDataURL('image/jpeg', 0.9) } catch { return null }
    }
    return () => { target.current = null }
  }, [gl, target])
  return null
}

/** Hold the frame rate: drop the render scale when frames run long, raise it again when there is room.
 * The scale lives in the parent's state, so a re-render of the canvas keeps it. */
function AdaptiveResolution({ max, min, dpr, onChange }: { max: number; min: number; dpr: number; onChange: (dpr: number) => void }) {
  const state = useRef({ time: 0, frames: [] as number[], good: 0, bad: 0, age: 0 })
  const current = useRef(dpr)
  current.current = dpr
  useFrame((_, dt) => {
    const s = state.current
    s.age += Math.min(dt, 0.1)
    // Ignore stalls (tab hidden, a shader compile) and the first moments, while the programs are
    // linked: one-off work says nothing about the steady cost of a frame. The opening moves from its
    // second second, so the scale has to settle soon.
    if (dt > 0.25 || s.age < 2.5) return
    s.time += dt; s.frames.push(dt)
    if (s.time < 0.9) return
    // The typical frame of the window (its median): a single long frame (a texture upload, a
    // warm-up draw) says nothing about the steady cost either.
    const sorted = s.frames.sort((a, b) => a - b)
    const fps = 1 / Math.max(1e-3, sorted[Math.floor(sorted.length / 2)])
    s.time = 0; s.frames = []
    const d = current.current
    // Down at once when the typical frame is clearly slow, after two windows when it is just short; up slowly.
    if (fps < 50 && d > min) { s.good = 0; s.bad = 0; onChange(Math.max(min, +(d - 0.15).toFixed(2))) }
    else if (fps < 56 && d > min) { s.good = 0; if (++s.bad >= 2) { s.bad = 0; onChange(Math.max(min, +(d - 0.1).toFixed(2))) } }
    else if (fps > 59 && d < max) { s.bad = 0; if (++s.good >= 4) { s.good = 0; onChange(Math.min(max, +(d + 0.05).toFixed(2))) } }
    else { s.good = 0; s.bad = 0 }
  })
  return null
}
/** Developer aid: ?czaa=0 turns anti-aliasing off, ?czbloom=0 bloom (cost measurements). */
const FLAG = (name: string) => typeof window === 'undefined' || new URLSearchParams(window.location.search).get(name) !== '0'
const AA = FLAG('czaa'), BLOOM = FLAG('czbloom'), DOF = FLAG('czdof')
/** Developer aid: ?czground=0 leaves the ground out (to measure the die alone against black). */
const GROUND = FLAG('czground')
/** Developer aid: ?czlens=aperture overrides the shot's aperture. */
const LENS_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = Number(new URLSearchParams(window.location.search).get('czlens') ?? NaN)
  return Number.isFinite(v) ? v : null
})()
/** Developer aid: ?czdpr=1.25 fixes the render scale (no adapting) for measurements. */
const DPR_OVERRIDE = (() => {
  if (typeof window === 'undefined') return null
  const v = Number(new URLSearchParams(window.location.search).get('czdpr'))
  return Number.isFinite(v) && v > 0 ? v : null
})()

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
  overlay: MutableRefObject<Overlay>
  rigApi: MutableRefObject<RigApi | null>
  capture: MutableRefObject<(() => string | null) | null>
  /** 0–1: how strongly the labelled gate is picked out in the close-up. */
  focusGlow: MutableRefObject<number>
  debugPose: ShotPose | null
  /** The whole-die images (the opening needs only these). */
  dieTextures: DieTextures | null
  onFrame: (info: FrameInfo) => void
  onReady: () => void
  onInteract: () => void
  onZoomPast: (direction: 1 | -1) => void
  /** A tap found something (canvas px), or nothing. */
  onPicked: (hit: (PickHit & { x: number; y: number }) | null) => void
}

function padRects(data: StackData | null) {
  const pads: Vector4[] = []
  const section = data?.corner.sections.find((s) => s.layer === 'pad')
  if (!section || section.kind !== 'trap') return pads
  // Merge the pad trapezoids into one box per opening (openings are far apart).
  for (let i = 0; i < section.data.length; i += 6) {
    const d = section.data
    const [x0, x1, y0, y1] = section.axis === 'h'
      ? [Math.min(d[i + 2], d[i + 4]), Math.max(d[i + 3], d[i + 5]), d[i], d[i + 1]]
      : [d[i], d[i + 1], Math.min(d[i + 2], d[i + 4]), Math.max(d[i + 3], d[i + 5])]
    const near = pads.find((p) => x0 < p.z + 5 && x1 > p.x - 5 && y0 < p.w + 5 && y1 > p.y - 5)
    if (near) near.set(Math.min(near.x, x0), Math.min(near.y, y0), Math.max(near.z, x1), Math.max(near.w, y1))
    else pads.push(new Vector4(x0, y0, x1, y1))
  }
  return pads
}

export const StackScene = memo(function StackScene(props: StackSceneProps) {
  const uniforms = useMemo(() => createStackUniforms(), [])
  useMemo(() => { uniforms.uField.value.set(FIELD[0], FIELD[1], FIELD[2], FIELD[3]); uniforms.uFronts.value = [SCAN.fronts.develop, SCAN.fronts.etch, SCAN.fronts.strip] }, [uniforms])
  useMemo(() => {
    // The pool of light starts where the opening shot has it (it glides from there).
    const pool = POOL[props.shot]
    uniforms.uFocus.value.set(pool.x, pool.y, pool.r0, pool.r1)
    // The labelled gate: one poly finger where it crosses active area (0.150 µm across).
    uniforms.uMark.value.set(288.435, 512.255, 288.585, 513.255)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uniforms])
  const slitActive = useRef(false)
  slitActive.current = props.shot === 'scan'
  const moving = useRef(true)
  moving.current = props.playing && !props.reduced
  const glazed = useRef(true)
  glazed.current = props.shot === 'corner' || props.shot === 'die'
  const pose = POSES[props.shot]
  const view = useRef<View>({ baseAzimuth: pose.azimuth, distance: pose.distance, fogFar: 2.3, settled: false, strayed: false, pull: 0, elevation: pose.elevation, tx: pose.target[0], ty: pose.target[1], goalExag: pose.exag, windowOpen: windowOpen(pose.distance), lightAzimuth: pose.azimuth, dragging: false, baseDistance: pose.distance, slit: { x: 1e9, dir: 1, sweeping: false, top: 0, layer: null }, flying: false, introLeft: props.shot === OPENING_SHOT ? 1 : 0 })
  const scanTop = useRef(STACK.met5.z1)
  const tapApi = useRef<((x: number, y: number) => void) | null>(null)
  const onTap = useCallback((x: number, y: number) => tapApi.current?.(x, y), [])
  const mobile = props.quality === 'mobile'
  const pads = useMemo(() => padRects(props.data), [props.data])
  const deviceRatio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  // At most 1.5× on desktops and 1.6× on phones held either way (then adapts down if frames run
  // long): Retina at a full 2× halved the frame rate.
  // The 3D shots draw the most (every level, the films, the slit, the close-up's depth of field):
  // on a Retina desktop they start a step lower, so 1920 × 1080 at 2× holds 60 frames; the opening,
  // one textured slab, starts at 1.5×.
  // Every shot carries the lens pass now: on large Retina screens the canvas keeps to about 2.3
  // million pixels (1920 × 1080 at 2× starts at 1.05×, where it settled when it started higher),
  // smaller windows keep their 1.3×.
  const shotCap = 1.3
  const pixels = typeof window === 'undefined' ? 2e6 : Math.max(1, window.innerWidth * window.innerHeight)
  const budget = Math.sqrt(2.3e6 / pixels)
  const maxDpr = DPR_OVERRIDE ?? Math.min(deviceRatio, mobile ? 1.6 : Math.max(1, Math.min(shotCap, budget)))
  const [dpr, setDpr] = useState(maxDpr)
  useEffect(() => { setDpr((d) => Math.min(d, maxDpr)) }, [maxDpr])
  const post = QUALITY_OVERRIDE?.post ?? true
  /** Set once the scene's own picture is on screen: the opening move and the glint wait for it. */
  const live = useRef(false)
  const readyAt = useRef(0)
  const linked = useRef(false)
  const lens = useMemo(() => new MacroFocusEffect(mobile ? 8 : 12), [mobile])
  useEffect(() => () => lens.dispose(), [lens])
  // One element tree for the whole life of the canvas: the composer rebuilds (and recompiles) its
  // passes whenever its children change, so nothing in it depends on the shot.
  const reducedMotion = props.reduced
  const composer = useMemo(() => post ? <EffectComposer multisampling={0} enableNormalPass={false}>
    {AA ? <SMAA /> : <></>}
    {/* Macro depth of field (illustrative): every shot has a focus; only the aperture changes. */}
    {DOF ? <primitive object={lens} dispose={null} /> : <></>}
    {BLOOM ? <Bloom mipmapBlur intensity={0.3} luminanceThreshold={0.9} luminanceSmoothing={0.12} radius={0.45} /> : <></>}
    <ToneMapping mode={TONE.mode} />
    <Vignette offset={0.34} darkness={0.5} />
    {/* Film grain changes every frame: leave it out when motion is reduced. */}
    <Noise opacity={reducedMotion ? 0 : 0.03} premultiply />
  </EffectComposer> : null, [post, lens, reducedMotion])
  return <Canvas
    dpr={dpr}
    shadows="percentage"
    gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
    camera={{ fov: pose.fov, near: 1, far: 5000, position: [900, 120, 200] }}
    onCreated={({ gl }) => { gl.toneMappingExposure = TONE.exposure }}
  >
    <Studio view={view} shot={props.shot} />
    <Lights shot={props.shot} uniforms={uniforms} view={view} scanTop={scanTop} shadowSize={mobile ? 1024 : 2048} moving={moving} live={live} />
    <Substrate uniforms={uniforms} view={view} shot={props.shot} />
    {GROUND && <Ground view={view} />}
    {props.dieTextures && <Die textures={props.dieTextures} uniforms={uniforms} view={view} moving={moving} />}
    {props.data && <Layers data={props.data} uniforms={uniforms} shot={props.shot} playing={props.playing} reduced={props.reduced} startLayer={props.startLayer} startProgress={props.startProgress} onFrame={props.onFrame} view={view} scanTop={scanTop} focusGlow={props.focusGlow} linked={linked} />}
    <LiveGate ready={readyAt} linked={linked} live={live} hasLayers={!!props.data} />
    <Slit uniforms={uniforms} active={slitActive} />
    <MaskPlate uniforms={uniforms} active={slitActive} />
    <Dielectric uniforms={uniforms} pads={pads} show={glazed} view={view} />
    <Rig shot={props.shot} playing={props.playing} reduced={props.reduced} uniforms={uniforms} revision={props.revision} onInteract={props.onInteract} onZoomPast={props.onZoomPast} onTap={onTap} debugPose={props.debugPose} view={view} api={props.rigApi} live={live} />
    <Picker data={props.data} shot={props.shot} uniforms={uniforms} view={view} onPicked={props.onPicked} tap={tapApi} />
    <Labels anchors={props.anchors} overlay={props.overlay} uniforms={uniforms} view={view} />
    <Capture target={props.capture} />
    {DOF && post && <Lens effect={lens} shot={props.shot} view={view} mobile={mobile} />}
    {!DPR_OVERRIDE && <AdaptiveResolution max={maxDpr} min={mobile ? 1.1 : 1} dpr={dpr} onChange={setDpr} />}
    {props.dieTextures && (props.shot === 'die' || props.data) && <Ready onReady={props.onReady} ready={readyAt} />}
    {composer}
  </Canvas>
})
