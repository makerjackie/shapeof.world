import { useEffect, useMemo, useRef, type ComponentRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'

import {
  stepDualSim,
  type DualSim,
} from './three-body-extra'
import { worldPosition, type Point } from './three-body-model'

export type ChaosHudSample = {
  t: number
  periods: number
  sep: number
  log10Sep: number
  maxLog10Sep: number
  relErrA: number
  relErrB: number
  minD: number
  history: Array<{ t: number; log10d: number }>
  diverged: boolean
}

export type ChaosLoopState = {
  playing: boolean
  speed: number
  sim: DualSim
  hudAt: number
}

const WORLD_SCALE = 1.65
const MAX_TRAIL_VERTS = 1400 * 2
const COLOR_A = '#22e4f0'
const COLOR_B = '#ff9f2e'

const NEBULA_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const NEBULA_FRAG = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec3 d = normalize(vWorldDir);
    float band = exp(-pow(d.y * 2.2 + d.x * 0.45, 2.0));
    float cy = smoothstep(-0.2, 0.85, d.x * 0.65 - d.y * 0.25);
    float am = smoothstep(-0.2, 0.85, -d.x * 0.7 + d.z * 0.3);
    vec3 base = vec3(0.002, 0.004, 0.009);
    vec3 teal = vec3(0.005, 0.022, 0.032) * band * cy * 0.85;
    vec3 warm = vec3(0.024, 0.011, 0.004) * band * am * 0.72;
    vec3 deep = vec3(0.004, 0.006, 0.018) * (1.0 - abs(d.y)) * 0.6;
    gl_FragColor = vec4(base + teal + warm + deep, 1.0);
  }
`

function makeGlowTexture(innerHex: string, midHex: string) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1.0)')
  g.addColorStop(0.06, 'rgba(255,255,255,0.92)')
  g.addColorStop(0.14, innerHex)
  g.addColorStop(0.30, midHex)
  g.addColorStop(0.68, 'rgba(0,0,0,0.08)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}

type RibbonSet = {
  line: THREE.LineSegments
  geometry: THREE.BufferGeometry
  positions: Float32Array
  colors: Float32Array
  base: THREE.Color
  hot: THREE.Color
}

function makeRibbon(colorHex: string, hotHex: string): RibbonSet {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(MAX_TRAIL_VERTS * 3)
  const colors = new Float32Array(MAX_TRAIL_VERTS * 3)
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const line = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  line.frustumCulled = false
  return {
    line,
    geometry,
    positions,
    colors,
    base: new THREE.Color(colorHex),
    hot: new THREE.Color(hotHex),
  }
}

function writeRibbon(ribbon: RibbonSet, points: Array<Point>, gain: number) {
  const { positions, colors, base, hot, geometry } = ribbon
  const n = points.length
  let out = 0
  const tmp = new THREE.Color()
  for (let i = 1; i < n; i += 1) {
    if (out + 2 > MAX_TRAIL_VERTS) break
    const p0 = worldPosition(points[i - 1], WORLD_SCALE)
    const p1 = worldPosition(points[i], WORLD_SCALE)
    if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) > 2.2) continue

    const f0 = n <= 1 ? 1 : (i - 1) / (n - 1)
    const f1 = n <= 1 ? 1 : i / (n - 1)

    const b0 = (0.06 + Math.pow(f0, 1.8) * 1.15) * gain
    const b1 = (0.06 + Math.pow(f1, 1.8) * 1.15) * gain

    tmp.copy(base).lerp(hot, Math.pow(f0, 3.2) * 0.42)
    positions[out * 3] = p0[0]
    positions[out * 3 + 1] = p0[1]
    positions[out * 3 + 2] = p0[2]
    colors[out * 3] = tmp.r * b0
    colors[out * 3 + 1] = tmp.g * b0
    colors[out * 3 + 2] = tmp.b * b0
    out += 1

    tmp.copy(base).lerp(hot, Math.pow(f1, 3.2) * 0.42)
    positions[out * 3] = p1[0]
    positions[out * 3 + 1] = p1[1]
    positions[out * 3 + 2] = p1[2]
    colors[out * 3] = tmp.r * b1
    colors[out * 3 + 1] = tmp.g * b1
    colors[out * 3 + 2] = tmp.b * b1
    out += 1
  }
  geometry.setDrawRange(0, out)
  ;(geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
  ;(geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true
}

function makeStarMesh(colorHex: string, coreHex: string, haloTex: THREE.CanvasTexture) {
  const group = new THREE.Group()
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.058, 24, 24),
    new THREE.MeshBasicMaterial({ color: coreHex, toneMapped: false }),
  )
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  sprite.scale.setScalar(0.86)
  group.add(core, sprite)
  return { group, core, sprite }
}

function makePolarGrid() {
  const group = new THREE.Group()
  const ringRadii = [1.2, 2.4, 3.6, 4.8]
  for (const r of ringRadii) {
    const pts: Array<THREE.Vector3> = []
    for (let i = 0; i <= 96; i += 1) {
      const a = (i / 96) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * r, -1.35, Math.sin(a) * r))
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts)
    const mat = new THREE.LineBasicMaterial({
      color: r === 2.4 ? '#3d6074' : '#203444',
      transparent: true,
      opacity: r === 2.4 ? 0.34 : 0.2,
      depthWrite: false,
    })
    group.add(new THREE.Line(geo, mat))
  }
  const spokePts: Array<THREE.Vector3> = []
  for (let s = 0; s < 6; s += 1) {
    const a = (s / 6) * Math.PI * 2
    spokePts.push(
      new THREE.Vector3(Math.cos(a) * 0.4, -1.35, Math.sin(a) * 0.4),
      new THREE.Vector3(Math.cos(a) * 4.8, -1.35, Math.sin(a) * 4.8),
    )
  }
  group.add(
    new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(spokePts),
      new THREE.LineBasicMaterial({
        color: '#203444',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    ),
  )
  return group
}

export function ChaosScene({
  loop,
  reducedMotion,
  onHud,
  onInteract,
}: {
  loop: MutableRefObject<ChaosLoopState>
  reducedMotion: boolean
  onHud: (sample: ChaosHudSample) => void
  onInteract: () => void
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const userDraggingRef = useRef(false)
  const { camera, size } = useThree()
  const aspect = size.width / Math.max(size.height, 1)
  const zoom = aspect < 0.92 ? 1.7 : aspect < 1.2 ? 1.2 : 1

  const rig = useMemo(() => {
    const root = new THREE.Group()
    const texA = makeGlowTexture('rgba(92, 225, 230, 0.85)', 'rgba(34, 152, 184, 0.28)')
    const texB = makeGlowTexture('rgba(255, 209, 102, 0.9)', 'rgba(244, 128, 54, 0.30)')

    const starsA = [0, 1, 2].map(() => makeStarMesh(COLOR_A, '#e8ffff', texA))
    const starsB = [0, 1, 2].map(() => makeStarMesh(COLOR_B, '#fff6d6', texB))
    const ribbonsA = [0, 1, 2].map(() => makeRibbon(COLOR_A, '#e4ffff'))
    const ribbonsB = [0, 1, 2].map(() => makeRibbon(COLOR_B, '#fff4c8'))

    // Faint echo bridges connecting matching stars A <-> B once they diverge
    const bridgePos = new Float32Array(6 * 3)
    const bridgeGeo = new THREE.BufferGeometry()
    bridgeGeo.setAttribute('position', new THREE.BufferAttribute(bridgePos, 3))
    const bridges = new THREE.LineSegments(
      bridgeGeo,
      new THREE.LineBasicMaterial({
        color: '#a6f0e8',
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    bridges.frustumCulled = false

    const polarGrid = makePolarGrid()
    root.add(polarGrid)
    ribbonsA.forEach((r) => root.add(r.line))
    ribbonsB.forEach((r) => root.add(r.line))
    root.add(bridges)
    starsA.forEach((s) => root.add(s.group))
    starsB.forEach((s) => root.add(s.group))

    const nebulaGeo = new THREE.SphereGeometry(95, 32, 24)
    const nebulaMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    })
    const nebula = new THREE.Mesh(nebulaGeo, nebulaMat)

    return { root, starsA, starsB, ribbonsA, ribbonsB, bridges, bridgeGeo, bridgePos, nebula, texA, texB }
  }, [])

  useEffect(() => {
    camera.position.set(3.65 * zoom, 2.25 * zoom, 4.6 * zoom)
    const controls = controlsRef.current
    if (controls) {
      controls.target.set(0, 0.05, 0)
      controls.update()
    }
  }, [camera, zoom])

  useEffect(() => {
    return () => {
      rig.texA.dispose()
      rig.texB.dispose()
    }
  }, [rig])

  useFrame(({ clock }, delta) => {
    const state = loop.current
    const sim = state.sim
    if (state.playing && sim.t < sim.preset.maxTime) {
      const clamped = Math.min(delta, 0.05)
      const stepDt = clamped * sim.preset.speedBase * state.speed
      // Cap sub-step budget so close passes stay buttery smooth
      const subCount = Math.max(1, Math.ceil(Math.min(stepDt, 0.25) / 0.025))
      const subDt = Math.min(stepDt, 0.25) / subCount
      for (let s = 0; s < subCount; s += 1) stepDualSim(sim, subDt)
    }

    const pulse = reducedMotion ? 1 : 1 + Math.sin(clock.elapsedTime * 3.1) * 0.06
    const bAttr = rig.bridgeGeo.getAttribute('position') as THREE.BufferAttribute
    let bridgeOut = 0

    for (let i = 0; i < 3; i += 1) {
      const pa = worldPosition(sim.starsA[i], WORLD_SCALE)
      const pb = worldPosition(sim.starsB[i], WORLD_SCALE)
      rig.starsA[i].group.position.set(pa[0], pa[1], pa[2])
      rig.starsB[i].group.position.set(pb[0], pb[1], pb[2])
      const mScale = Math.pow(sim.starsA[i].m, 0.35)
      rig.starsA[i].sprite.scale.setScalar(0.62 * mScale * pulse)
      rig.starsB[i].sprite.scale.setScalar(0.66 * mScale * pulse)
      writeRibbon(rig.ribbonsA[i], sim.trailsA[i], 0.92)
      writeRibbon(rig.ribbonsB[i], sim.trailsB[i], 0.95)

      const sep = Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2])
      if (sep > 0.06 && sep < 6.5) {
        rig.bridgePos[bridgeOut * 3] = pa[0]
        rig.bridgePos[bridgeOut * 3 + 1] = pa[1]
        rig.bridgePos[bridgeOut * 3 + 2] = pa[2]
        bridgeOut += 1
        rig.bridgePos[bridgeOut * 3] = pb[0]
        rig.bridgePos[bridgeOut * 3 + 1] = pb[1]
        rig.bridgePos[bridgeOut * 3 + 2] = pb[2]
        bridgeOut += 1
      }
    }
    rig.bridgeGeo.setDrawRange(0, bridgeOut)
    bAttr.needsUpdate = true

    // Dynamic gentle pullback when chaotic ejection expands beyond core viewport
    if (!userDraggingRef.current) {
      let maxR = 1.8
      for (let i = 0; i < 3; i += 1) {
        const pa = worldPosition(sim.starsA[i], WORLD_SCALE)
        const pb = worldPosition(sim.starsB[i], WORLD_SCALE)
        maxR = Math.max(maxR, Math.hypot(pa[0], pa[1], pa[2]), Math.hypot(pb[0], pb[1], pb[2]))
      }
      const desiredDist = Math.min(13.5, Math.max(5.8, maxR * 1.48)) * zoom
      const curDist = camera.position.length()
      if (desiredDist > curDist + 0.15) {
        camera.position.setLength(curDist + (desiredDist - curDist) * 0.035)
      }
    }

    const now = performance.now()
    if (now - state.hudAt > 140) {
      state.hudAt = now
      onHud({
        t: sim.t,
        periods: sim.t / sim.preset.periodRef,
        sep: sim.sep,
        log10Sep: sim.log10Sep,
        maxLog10Sep: sim.maxLog10Sep,
        relErrA: sim.relErrA,
        relErrB: sim.relErrB,
        minD: sim.minD,
        history: sim.history.slice(),
        diverged: sim.maxLog10Sep > -1.0,
      })
    }
  })

  return (
    <>
      <color attach="background" args={["#02040a"]} />
      <primitive object={rig.nebula} />
      <Stars radius={82} depth={48} count={reducedMotion ? 1600 : 3400} factor={2.9} saturation={0.14} fade speed={reducedMotion ? 0 : 0.08} />
      <primitive object={rig.root} />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.055}
        minDistance={2.2}
        maxDistance={18 * zoom}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.28}
        onStart={() => { userDraggingRef.current = true; onInteract() }}
      />
    </>
  )
}
