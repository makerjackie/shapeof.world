import './styles/ThreeBody.css'

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, Stars } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { ArrowCounterClockwise, CaretLeft, FilmStrip, Pause, Play, Question, X } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { Freebar } from '~/components/experiences/Freebar'
import { GhostHint } from '~/components/experiences/GhostHint'
import { GuideTour, replayGuide, type GuideStep } from '~/components/experiences/GuideTour'
import { useStoryFreeMode } from '~/components/experiences/useStoryFreeMode'
import { useExperienceI18n } from '~/i18n/experience'
import { useI18n } from '~/i18n/index'

import {
  CHAOS_EPSILON,
  PERIODIC_EPSILON,
  STAR_COLORS,
  accelerations,
  clamp,
  makeSim,
  maxAbsZ,
  mechanicalEnergy,
  minPair,
  simulate,
  trailPairConnected,
  worldPosition,
  type Point,
  type Sim,
} from './three-body-model'
import {
  DEFAULT_FAMILY,
  DEFAULT_ORBIT_ID,
  DEFAULT_SPATIAL_MASS,
  PAGE_SIZE,
  SPATIAL_MASSES,
  UNEQUAL_MASSES,
  displayName,
  getOrbit,
  listOrbits,
  starsForOrbit,
  type OrbitFamily,
  type PeriodicOrbit,
} from './three-body-orbits'
import {
  ALPHA_CEN_PARAMS,
  CHAOS_PRESETS,
  TRIPLE_SUN_SPECS,
  createDualSim,
  stepDualSim,
  createPlanetSkySim,
  hierarchicalPerturbationRatio,
  relativeEnergyError,
  thermalBandLabel,
  type ChaosPresetId,
  type SkyScenarioId,
} from './three-body-extra'
import { ChaosScene, type ChaosHudSample, type ChaosLoopState } from './scene-chaos'
import { PlanetSkyScene, type PlanetSkyHudSample, type PlanetSkyLoopState } from './scene-planet-sky'
import { AlphaCenScene, type AlphaCenHudSample, type AlphaCenLoopState } from './scene-alpha-cen'
import { AlphaCenMiniRadar, DivergenceSparkline, TempSparkline, formatSci } from './scene-telemetry'

const WORLD = 1.35
const HANDLE = 0.72
const TRAIL_SHORT = 420
const TRAIL_KEEP = 12000
const SPEED_OPTIONS = [1, 2, 4] as const
type Speed = (typeof SPEED_OPTIONS)[number]
const WORLD_ID = 'three-body-next'
const CELL = 4.35

type View = 'chaos' | 'planet-sky' | 'alpha-centauri' | 'atlas' | 'watch' | 'perturb'
type Scene = 'chaos' | 'sky' | 'alpha' | 'wall' | 'free'

const TOP_MODES: Array<{ id: 'chaos' | 'planet-sky' | 'alpha-centauri' | 'atlas'; labelZh: string; labelEn: string }> = [
  { id: 'chaos', labelZh: '双宇宙分叉', labelEn: '10⁻⁹ Chaos' },
  { id: 'planet-sky', labelZh: '三星天穹', labelEn: 'Planet Sky' },
  { id: 'alpha-centauri', labelZh: '南门二', labelEn: 'α Centauri' },
  { id: 'atlas', labelZh: '2,416 轨道', labelEn: 'Atlas' },
]

const SKY_SCENARIOS: Array<{ id: SkyScenarioId; labelZh: string; labelEn: string }> = [
  { id: 'three-sun-dance', labelZh: '三星共舞', labelEn: 'Triple Dance' },
  { id: 'eccentric-drift', labelZh: '偏心漂移', labelEn: 'Chaotic Drift' },
  { id: 'hierarchical-sky', labelZh: '层级双星', labelEn: 'Hierarchical' },
]

const VALID_VIEWS = new Set<View>(['chaos', 'planet-sky', 'alpha-centauri', 'atlas', 'watch', 'perturb'])
const VALID_PRESETS = new Set<ChaosPresetId>(['chaotic-drop', 'butterfly-i', 'figure-8'])

function readInitialParams(): { view: View; orbitId: string; preset: ChaosPresetId } {
  if (typeof window === 'undefined') {
    return { view: 'chaos', orbitId: DEFAULT_ORBIT_ID, preset: 'chaotic-drop' }
  }
  const params = new URLSearchParams(window.location.search)
  const rawMode = params.get('mode') as View | null
  const view: View = rawMode && VALID_VIEWS.has(rawMode) ? rawMode : 'chaos'
  const orbitId = params.get('orbit') || DEFAULT_ORBIT_ID
  const rawPreset = params.get('preset') as ChaosPresetId | null
  const preset: ChaosPresetId = rawPreset && VALID_PRESETS.has(rawPreset) ? rawPreset : 'chaotic-drop'
  return { view, orbitId, preset }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

let haloTexture: THREE.CanvasTexture | null = null

function getHaloTexture() {
  if (haloTexture) return haloTexture
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.96)')
  gradient.addColorStop(0.16, 'rgba(255, 255, 255, 0.54)')
  gradient.addColorStop(0.45, 'rgba(255, 255, 255, 0.14)')
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)
  haloTexture = new THREE.CanvasTexture(canvas)
  return haloTexture
}

type LiveSystem = { id: string; label: string; sim: Sim; energy0: number }

type LoopState = {
  playing: boolean
  view: 'atlas' | 'watch' | 'perturb'
  systems: Array<LiveSystem>
  hudAt: number
  dragging: null | 'pos' | 'vel'
  speed: number
  keepTrail: boolean
  showAxes: boolean
}

type HudSample = { t: number; minD: number; escaped: number | null; maxAbsZ: number; relErr: number }

type TrailMesh = {
  line: THREE.LineSegments
  geometry: THREE.BufferGeometry
  positions: Float32Array
  colors: Float32Array
  baseColor: THREE.Color
}

type DropLine = {
  line: THREE.Line
  geometry: THREE.BufferGeometry
  positions: Float32Array
}

type Rig = {
  group: THREE.Group
  stars: Array<{ group: THREE.Group; sprite: THREE.Sprite; core: THREE.Mesh }>
  trails: Array<TrailMesh>
  drops: Array<DropLine>
  grid: THREE.GridHelper
  axes: THREE.Group
}

const FAMILY_OPTIONS: Array<{ id: OrbitFamily; label: string }> = [
  { id: 'named', label: '经典舞' },
  { id: 'equal', label: '三颗一样重' },
  { id: 'unequal', label: '第三颗不同' },
  { id: 'spatial', label: '3D空间解' },
]

function disableRaycast(object: THREE.Object3D) {
  object.raycast = () => {}
}

function cellOffset(index: number): [number, number, number] {
  const col = index % 4
  const row = Math.floor(index / 4)
  return [(col - 1.5) * CELL, 0, (row - 0.45) * CELL * 1.08]
}

function makeTrail(color: string): TrailMesh {
  const vertexCap = TRAIL_KEEP * 2
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(vertexCap * 3)
  const colors = new Float32Array(vertexCap * 3)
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
  return { line, geometry, positions, colors, baseColor: new THREE.Color(color) }
}

function makeAxisSprite(text: string, color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const context = canvas.getContext('2d')!
  context.font = '700 56px ui-sans-serif, system-ui, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.strokeStyle = 'rgba(4, 8, 14, 0.7)'
  context.lineWidth = 8
  context.strokeText(text, 48, 52)
  context.fillStyle = color
  context.fillText(text, 48, 52)
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  sprite.scale.setScalar(0.3)
  disableRaycast(sprite)
  return sprite
}

function makeAxes(size = 1.42) {
  const group = new THREE.Group()
  const specs: Array<{ dir: THREE.Vector3; color: number; label: string; hex: string }> = [
    { dir: new THREE.Vector3(size, 0, 0), color: 0xff6d6d, label: 'X', hex: '#ff8a8a' },
    { dir: new THREE.Vector3(0, 0, size), color: 0x74e08a, label: 'Y', hex: '#8af0a0' },
    { dir: new THREE.Vector3(0, size, 0), color: 0x6ec4ff, label: 'Z', hex: '#8ad4ff' },
  ]
  for (const spec of specs) {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), spec.dir])
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    disableRaycast(line)
    const label = makeAxisSprite(spec.label, spec.hex)
    label.position.copy(spec.dir).multiplyScalar(1.1)
    group.add(line, label)
  }
  group.visible = false
  return group
}

function makeDrop(color: string): DropLine {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(6)
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const line = new THREE.Line(
    geometry,
    new THREE.LineDashedMaterial({
      color,
      transparent: true,
      opacity: 0.38,
      dashSize: 0.045,
      gapSize: 0.04,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  line.frustumCulled = false
  return { line, geometry, positions }
}

function writeTrail(trail: TrailMesh, points: Array<Point>, scale: number, gain: number, keep = false) {
  const { positions, colors, baseColor, geometry } = trail
  const vertexCap = TRAIL_KEEP * 2
  const last = points.length
  let out = 0
  for (let i = 1; i < last; i += 1) {
    if (out + 2 > vertexCap) break
    const from = points[i - 1]
    const to = points[i]
    if (!trailPairConnected(from, to)) continue
    const start = worldPosition(from, scale)
    const end = worldPosition(to, scale)
    const fractionFrom = last <= 1 ? 1 : (i - 1) / (last - 1)
    const fractionTo = last <= 1 ? 1 : i / (last - 1)
    const fadeFrom = keep ? 0.84 + fractionFrom * 0.2 : 0.02 + Math.pow(fractionFrom, 2.4) * 1.7
    const fadeTo = keep ? 0.84 + fractionTo * 0.2 : 0.02 + Math.pow(fractionTo, 2.4) * 1.7
    const brightnessFrom = fadeFrom * gain
    const brightnessTo = fadeTo * gain
    positions[out * 3] = start[0]
    positions[out * 3 + 1] = start[1]
    positions[out * 3 + 2] = start[2]
    colors[out * 3] = baseColor.r * brightnessFrom
    colors[out * 3 + 1] = baseColor.g * brightnessFrom
    colors[out * 3 + 2] = baseColor.b * brightnessFrom
    out += 1
    positions[out * 3] = end[0]
    positions[out * 3 + 1] = end[1]
    positions[out * 3 + 2] = end[2]
    colors[out * 3] = baseColor.r * brightnessTo
    colors[out * 3 + 1] = baseColor.g * brightnessTo
    colors[out * 3 + 2] = baseColor.b * brightnessTo
    out += 1
  }
  geometry.setDrawRange(0, out)
  ;(geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
  ;(geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true
}

function atlasCameraPosition(zoom: number): [number, number, number] {
  return [8.8 * zoom, 6.2 * zoom, 11.2 * zoom]
}

function watchCameraPosition(zoom: number): [number, number, number] {
  return [3.28 * zoom, 0.92 * zoom, 2.48 * zoom]
}

function createSim(orbit: PeriodicOrbit, view: 'atlas' | 'watch' | 'perturb', nudge = 0, keepTrail = false): Sim {
  return makeSim(starsForOrbit(orbit, nudge), {
    epsilon: view === 'perturb' ? CHAOS_EPSILON : PERIODIC_EPSILON,
    trailMax: view === 'atlas' ? 280 : keepTrail ? TRAIL_KEEP : TRAIL_SHORT,
    trailEvery: view === 'atlas' ? 0.02 : 0.005,
    maxStep: view === 'atlas' ? 0.004 : 0.003,
    period: view === 'perturb' ? null : orbit.period,
  })
}

function ThreeBodyScene({
  loop,
  view,
  reducedMotion,
  onHud,
  onInteract,
  onPick,
}: {
  loop: MutableRefObject<LoopState>
  view: 'atlas' | 'watch' | 'perturb'
  reducedMotion: boolean
  onHud: (sample: HudSample) => void
  onInteract: () => void
  onPick: (id: string) => void
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera, gl, size } = useThree()
  const aspect = size.width / Math.max(size.height, 1)
  const zoomFactor = aspect < 0.92 ? 2.05 : aspect < 1.15 ? 1.12 : 1
  const scratch = useMemo(
    () => ({
      vec: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      ndc: new THREE.Vector2(),
      raycaster: new THREE.Raycaster(),
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    }),
    [],
  )

  const objects = useMemo(() => {
    const root = new THREE.Group()
    const halo = getHaloTexture()
    const rigs: Array<Rig> = []
    for (let r = 0; r < PAGE_SIZE; r += 1) {
      const group = new THREE.Group()
      group.userData.index = r
      const stars = STAR_COLORS.map((color) => {
        const starGroup = new THREE.Group()
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.056, 24, 24),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.65), toneMapped: false }),
        )
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: halo, color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
        )
        sprite.scale.setScalar(0.75)
        starGroup.add(core, sprite)
        group.add(starGroup)
        return { group: starGroup, sprite, core }
      })
      const trails = STAR_COLORS.map((color) => {
        const trail = makeTrail(color)
        disableRaycast(trail.line)
        group.add(trail.line)
        return trail
      })
      const drops = STAR_COLORS.map((color) => {
        const drop = makeDrop(color)
        disableRaycast(drop.line)
        group.add(drop.line)
        return drop
      })
      const grid = new THREE.GridHelper(2.7, 8, 0x355064, 0x1a2732)
      const gridMaterial = grid.material as THREE.Material | Array<THREE.Material>
      const materials = Array.isArray(gridMaterial) ? gridMaterial : [gridMaterial]
      materials.forEach((material) => {
        material.transparent = true
        material.opacity = 0.42
        material.depthWrite = false
      })
      disableRaycast(grid)
      const axes = makeAxes()
      group.add(axes)
      const pick = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 16, 12),
        new THREE.MeshBasicMaterial({ visible: false }),
      )
      pick.userData.pick = true
      group.add(grid, pick)
      root.add(group)
      rigs.push({ group, stars, trails, drops, grid, axes })
    }

    const handleGeometry = new THREE.BufferGeometry()
    handleGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
    const handleLine = new THREE.Line(
      handleGeometry,
      new THREE.LineDashedMaterial({
        color: STAR_COLORS[2],
        transparent: true,
        opacity: 0.72,
        dashSize: 0.04,
        gapSize: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    handleLine.frustumCulled = false
    root.add(handleLine)
    const handleTip = new THREE.Group()
    handleTip.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 24), new THREE.MeshBasicMaterial({ color: '#fff1c2', toneMapped: false })),
    )
    root.add(handleTip)
    return { root, rigs, handle: { line: handleLine, tip: handleTip } }
  }, [])

  useEffect(() => {
    const target = new THREE.Vector3(0, view === 'atlas' ? 0.28 : 0.16, 0)
    const position = view === 'atlas' ? atlasCameraPosition(zoomFactor) : watchCameraPosition(zoomFactor)
    camera.position.set(...position)
    const controls = controlsRef.current
    if (controls) {
      controls.target.copy(target)
      controls.update()
    }
  }, [camera, view, zoomFactor])

  useEffect(() => {
    const element = gl.domElement
    const onMove = (event: PointerEvent) => {
      const state = loop.current
      if (!state.dragging || state.view !== 'perturb' || !state.systems[0]) return
      const rect = element.getBoundingClientRect()
      scratch.ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      scratch.raycaster.setFromCamera(scratch.ndc, camera)
      if (!scratch.raycaster.ray.intersectPlane(scratch.plane, scratch.vec)) return
      const star = state.systems[0].sim.stars[2]
      if (state.dragging === 'pos') {
        star.x = scratch.vec.x / WORLD
        star.y = scratch.vec.z / WORLD
      } else {
        star.vx = clamp((scratch.vec.x / WORLD - star.x) / HANDLE, -3, 3)
        star.vy = clamp((scratch.vec.z / WORLD - star.y) / HANDLE, -3, 3)
      }
      state.systems[0].sim.acc = accelerations(state.systems[0].sim.stars, state.systems[0].sim.epsilon)
      state.systems[0].sim.minD = minPair(state.systems[0].sim.stars).d
      state.systems[0].sim.period = null
      state.systems[0].energy0 = mechanicalEnergy(state.systems[0].sim.stars)
    }
    const onUp = () => {
      const state = loop.current
      if (!state.dragging) return
      state.dragging = null
      const controls = controlsRef.current
      if (controls) controls.enabled = true
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [gl, camera, loop, scratch])

  const beginDrag = (kind: 'pos' | 'vel') => (event: { stopPropagation: () => void }) => {
    const state = loop.current
    if (state.view !== 'perturb' || !state.systems[0] || state.systems[0].sim.escaped !== null) return
    event.stopPropagation()
    state.dragging = kind
    const controls = controlsRef.current
    if (controls) controls.enabled = false
    onInteract()
  }

  useFrame((_, delta) => {
    const state = loop.current
    const atlas = state.view === 'atlas'
    objects.rigs.forEach((rig, index) => {
      const system = state.systems[index]
      rig.group.visible = Boolean(system)
      if (!system) return
      if (state.playing && !state.dragging) {
        const lifted = system.sim.origin.some((star) => Math.abs(star.z) > 0.08 || Math.abs(star.vz) > 0.04)
        const period = system.sim.period ?? 8
        const tempo = atlas
          ? Math.min(period, 10) / (lifted ? 8.2 : 5.5)
          : state.view === 'perturb'
            ? 1.05
            : lifted
              ? Math.max(0.4, Math.min(period, 10) / 11)
              : Math.max(0.45, period / 8)
        simulate(system.sim, Math.min(0.05, delta) * tempo * state.speed)
      }
      system.sim.trailMax = atlas ? 280 : state.keepTrail ? TRAIL_KEEP : TRAIL_SHORT
      if (!atlas && !state.keepTrail) {
        for (const trail of system.sim.trails) {
          if (trail.length > TRAIL_SHORT) trail.splice(0, trail.length - TRAIL_SHORT)
        }
      }
      const scale = atlas ? 1.2 / Math.max(system.sim.extent, 0.8) : WORLD
      const [ox, oy, oz] = atlas ? cellOffset(index) : [0, 0, 0]
      rig.group.position.set(ox, oy, oz)
      rig.grid.scale.setScalar(atlas ? 1 : 1.65)
      rig.axes.visible = Boolean(system) && state.showAxes && !atlas
      system.sim.stars.forEach((star, starIndex) => {
        const [x, y, z] = worldPosition(star, scale)
        rig.stars[starIndex].group.position.set(x, y, z)
        const glow = (atlas ? 0.52 : 0.8) + 0.22 * Math.sqrt(star.m)
        rig.stars[starIndex].sprite.scale.setScalar(glow)
        const drop = rig.drops[starIndex]
        drop.positions[0] = x
        drop.positions[1] = y
        drop.positions[2] = z
        drop.positions[3] = x
        drop.positions[4] = 0
        drop.positions[5] = z
        drop.line.visible = Math.abs(y) > 0.03
        ;(drop.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
        drop.line.computeLineDistances()
      })
      rig.trails.forEach((trail, trailIndex) =>
        writeTrail(trail, system.sim.trails[trailIndex], scale, atlas ? 0.88 : 1.05, state.keepTrail && !atlas),
      )
    })

    const focused = state.systems[0]
    const showHandle = state.view === 'perturb' && focused && focused.sim.escaped === null
    objects.handle.line.visible = Boolean(showHandle)
    objects.handle.tip.visible = Boolean(showHandle)
    if (showHandle && focused) {
      const star = focused.sim.stars[2]
      const [x0, y0, z0] = worldPosition(star, WORLD)
      const tip = { x: star.x + star.vx * HANDLE, y: star.y + star.vy * HANDLE, z: star.z }
      const [x1, y1, z1] = worldPosition(tip, WORLD)
      const attribute = objects.handle.line.geometry.getAttribute('position') as THREE.BufferAttribute
      attribute.setXYZ(0, x0, y0, z0)
      attribute.setXYZ(1, x1, y1, z1)
      attribute.needsUpdate = true
      objects.handle.line.computeLineDistances()
      objects.handle.tip.position.set(x1, y1, z1)
    }

    const stamp = performance.now()
    if (stamp - state.hudAt > 200 && focused) {
      state.hudAt = stamp
      onHud({
        t: focused.sim.t,
        minD: focused.sim.minD,
        escaped: focused.sim.escaped,
        maxAbsZ: maxAbsZ(focused.sim.stars),
        relErr: relativeEnergyError(focused.energy0, focused.sim.stars, focused.sim.epsilon),
      })
    }
  })

  return (
    <>
      <color attach="background" args={['#04060c']} />
      <Stars radius={100} depth={55} count={reducedMotion ? 1800 : 3600} factor={3.3} saturation={0.08} fade speed={reducedMotion ? 0 : 0.12} />
      <primitive object={objects.root} />
      {objects.rigs.map((rig, index) => (
        <primitive
          key={index}
          object={rig.group}
          onPointerDown={(event: { object?: { userData?: { pick?: boolean } }; stopPropagation: () => void }) => {
            const system = loop.current.systems[index]
            if (!system) return
            event.stopPropagation()
            if (loop.current.view === 'atlas') {
              onPick(system.id)
              return
            }
            beginDrag('pos')(event)
          }}
        >
          {view === 'atlas' && loop.current.systems[index] ? (
            <Html position={[0, 1.22, 0]} center sprite distanceFactor={14} zIndexRange={[20, 0]} className="tb-atlas-html">
              <button
                type="button"
                className="tb-atlas-label"
                onClick={(event) => {
                  event.stopPropagation()
                  const system = loop.current.systems[index]
                  if (system) onPick(system.id)
                }}
              >
                {loop.current.systems[index]?.label ?? ''}
              </button>
            </Html>
          ) : null}
        </primitive>
      ))}
      <primitive object={objects.handle.tip} onPointerDown={beginDrag('vel')} />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.06}
        enablePan={view !== 'atlas'}
        screenSpacePanning
        minDistance={view === 'atlas' ? 8 : 1.6}
        maxDistance={(view === 'atlas' ? 28 : 18) * zoomFactor}
        minPolarAngle={view === 'atlas' ? 0.32 : 0.04}
        maxPolarAngle={view === 'atlas' ? 1.28 : Math.PI - 0.06}
        autoRotate={!reducedMotion && view !== 'perturb'}
        autoRotateSpeed={view === 'atlas' ? 0.22 : 0.38}
        onStart={() => onInteract()}
      />
    </>
  )
}

export function ThreeBody({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const english = locale === 'en'
  const reducedMotion = usePrefersReducedMotion()
  const initial = useMemo(readInitialParams, [])
  const { storyMode, enterFree, enterStory } = useStoryFreeMode(WORLD_ID, { firstVisit: 'free' })

  const [view, setView] = useState<View>(initial.view)
  const [family, setFamily] = useState<OrbitFamily>(DEFAULT_FAMILY)
  const [massFilter, setMassFilter] = useState<number>(0.5)
  const [spatialMass, setSpatialMass] = useState<number>(DEFAULT_SPATIAL_MASS)
  const [page, setPage] = useState(0)
  const [orbitId, setOrbitId] = useState(initial.orbitId)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<Speed>(2)
  const [keepTrail, setKeepTrail] = useState(false)
  const [showAxes, setShowAxes] = useState(false)
  const [whyOpen, setWhyOpen] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)
  const [chaosPreset, setChaosPreset] = useState<ChaosPresetId>(initial.preset)
  const [skyScenario, setSkyScenario] = useState<SkyScenarioId>('three-sun-dance')
  const [trueScale, setTrueScale] = useState(false)
  const [scene, setScene] = useState<Scene>('free')

  const [hud, setHud] = useState<HudSample>({ t: 0, minD: 9, escaped: null, maxAbsZ: 0, relErr: 0 })
  const [chaosHud, setChaosHud] = useState<ChaosHudSample>({
    t: 0,
    periods: 0,
    sep: 1e-9,
    log10Sep: -9,
    maxLog10Sep: -9,
    relErrA: 0,
    relErrB: 0,
    minD: 1,
    history: [{ t: 0, log10d: -9 }],
    diverged: false,
  })
  const [skyHud, setSkyHud] = useState<PlanetSkyHudSample>({
    t: 0,
    tempK: 282,
    tempEqK: 282,
    totalFluxWm2: 1361,
    band: 'temperate',
    suns: [],
    tempHistory: [],
    relErr: 0,
  })
  const [alphaHud, setAlphaHud] = useState<AlphaCenHudSample>({
    timeYr: 0,
    sepAB: 11.2,
    distProximaAu: 8700,
    posA: [-5, 0, 0],
    posB: [6, 0, 0],
  })

  const orbit = getOrbit(orbitId)
  const familyList = listOrbits(
    family,
    family === 'unequal' ? massFilter : family === 'spatial' ? spatialMass : undefined,
  )
  const pageCount = Math.max(1, Math.ceil(familyList.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pageOrbits = familyList.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)

  const atlasLoop = useRef<LoopState | null>(null)
  if (!atlasLoop.current) {
    const opening = listOrbits(DEFAULT_FAMILY, DEFAULT_SPATIAL_MASS).slice(0, PAGE_SIZE)
    atlasLoop.current = {
      playing,
      view: 'atlas',
      systems: opening.map((item) => {
        const sim = createSim(item, 'atlas')
        return { id: item.id, label: displayName(item, english), sim, energy0: mechanicalEnergy(sim.stars) }
      }),
      hudAt: 0,
      dragging: null,
      speed: 2,
      keepTrail: false,
      showAxes: false,
    }
  }
  atlasLoop.current.playing = playing
  atlasLoop.current.speed = speed
  atlasLoop.current.keepTrail = keepTrail
  atlasLoop.current.showAxes = showAxes
  if (view === 'atlas' || view === 'watch' || view === 'perturb') {
    atlasLoop.current.view = view
  }
  atlasLoop.current.systems.forEach((system) => {
    system.label = displayName(getOrbit(system.id), english)
  })

  const chaosLoop = useRef<ChaosLoopState | null>(null)
  if (!chaosLoop.current) {
    chaosLoop.current = {
      playing: true,
      speed: 2,
      sim: (() => {
        const s = createDualSim(initial.preset, 1e-9)
        if (initial.preset === 'chaotic-drop') {
          for (let k = 0; k < 56; k += 1) stepDualSim(s, 0.22)
        }
        return s
      })(),
      hudAt: 0,
    }
  }
  chaosLoop.current.playing = playing
  chaosLoop.current.speed = speed

  const skyLoop = useRef<PlanetSkyLoopState | null>(null)
  if (!skyLoop.current) {
    skyLoop.current = {
      playing: true,
      speed: 2,
      sim: createPlanetSkySim('three-sun-dance'),
      hudAt: 0,
    }
  }
  skyLoop.current.playing = playing
  skyLoop.current.speed = speed

  const alphaLoop = useRef<AlphaCenLoopState | null>(null)
  if (!alphaLoop.current) {
    alphaLoop.current = {
      playing: true,
      speed: 2,
      timeYr: 0,
      trueScale: false,
      hudAt: 0,
    }
  }
  alphaLoop.current.playing = playing
  alphaLoop.current.speed = speed
  alphaLoop.current.trueScale = trueScale

  useEffect(() => {
    controls.completeOnboarding()
  }, [controls])

  // Sync shareable URL state cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    url.searchParams.set('mode', view)
    if (view === 'watch' || view === 'perturb') {
      url.searchParams.set('orbit', orbitId)
    } else {
      url.searchParams.delete('orbit')
    }
    if (view === 'chaos') {
      url.searchParams.set('preset', chaosPreset)
    } else {
      url.searchParams.delete('preset')
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }, [view, orbitId, chaosPreset])

  const loadPage = useCallback((orbits: Array<PeriodicOrbit>, nextView: 'atlas') => {
    setView(nextView)
    atlasLoop.current!.view = nextView
    atlasLoop.current!.systems = orbits.map((item) => {
      const sim = createSim(item, nextView, 0, keepTrail)
      return { id: item.id, label: displayName(item, english), sim, energy0: mechanicalEnergy(sim.stars) }
    })
    atlasLoop.current!.dragging = null
    if (orbits[0]) {
      setOrbitId(orbits[0].id)
      const first = atlasLoop.current!.systems[0]
      setHud({
        t: 0,
        minD: first.sim.minD,
        escaped: null,
        maxAbsZ: maxAbsZ(first.sim.stars),
        relErr: 0,
      })
    }
    setPlaying(true)
  }, [english, keepTrail])

  const loadOrbit = useCallback((id: string, nextView: 'watch' | 'perturb') => {
    const next = getOrbit(id)
    setOrbitId(id)
    setView(nextView)
    atlasLoop.current!.view = nextView
    const sim = createSim(next, nextView, nextView === 'perturb' ? 0.05 : 0, keepTrail)
    atlasLoop.current!.systems = [
      { id: next.id, label: displayName(next, english), sim, energy0: mechanicalEnergy(sim.stars) },
    ]
    atlasLoop.current!.dragging = null
    setHud({ t: 0, minD: sim.minD, escaped: null, maxAbsZ: maxAbsZ(sim.stars), relErr: 0 })
    setPlaying(true)
  }, [english, keepTrail])

  const resetChaos = useCallback((presetId: ChaosPresetId) => {
    setChaosPreset(presetId)
    const sim = createDualSim(presetId, 1e-9)
    chaosLoop.current!.sim = sim
    chaosLoop.current!.hudAt = 0
    setChaosHud({
      t: 0,
      periods: 0,
      sep: sim.sep,
      log10Sep: sim.log10Sep,
      maxLog10Sep: sim.maxLog10Sep,
      relErrA: 0,
      relErrB: 0,
      minD: sim.minD,
      history: [{ t: 0, log10d: sim.log10Sep }],
      diverged: false,
    })
    setPlaying(true)
  }, [])

  const resetSky = useCallback((scenarioId: SkyScenarioId) => {
    setSkyScenario(scenarioId)
    const sim = createPlanetSkySim(scenarioId)
    skyLoop.current!.sim = sim
    skyLoop.current!.hudAt = 0
    setSkyHud({
      t: 0,
      tempK: sim.tempK,
      tempEqK: sim.tempEqK,
      totalFluxWm2: sim.totalFluxWm2,
      band: sim.band,
      suns: sim.suns.map((s) => ({ elevation: s.elevation, distanceAu: s.distanceAu, fluxWm2: s.fluxWm2 })),
      tempHistory: [],
      relErr: 0,
    })
    setPlaying(true)
  }, [])

  const resetAlpha = useCallback(() => {
    alphaLoop.current!.timeYr = 0
    alphaLoop.current!.hudAt = 0
    setPlaying(true)
  }, [])

  const resetActive = useCallback(() => {
    if (view === 'chaos') resetChaos(chaosPreset)
    else if (view === 'planet-sky') resetSky(skyScenario)
    else if (view === 'alpha-centauri') resetAlpha()
    else if (view === 'atlas') loadPage(pageOrbits, 'atlas')
    else loadOrbit(orbitId, view)
  }, [view, chaosPreset, skyScenario, orbitId, pageOrbits, resetChaos, resetSky, resetAlpha, loadPage, loadOrbit])

  useEffect(() => {
    if (view !== 'atlas') return
    loadPage(pageOrbits, 'atlas')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family, massFilter, spatialMass, safePage, view])

  // Keyboard shortcuts: Space pause, R reset, Esc (capture phase) closes dialogs without leaving world
  useEffect(() => {
    const onKeyCapture = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (whyOpen || legendOpen)) {
        event.stopPropagation()
        event.preventDefault()
        setWhyOpen(false)
        setLegendOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (event.key === ' ') {
        event.preventDefault()
        setPlaying((p) => !p)
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault()
        resetActive()
      } else if (view === 'atlas' && !storyMode && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        if (event.key === 'ArrowLeft' && safePage > 0) {
          setPage(safePage - 1)
          setView('atlas')
        }
        if (event.key === 'ArrowRight' && safePage < pageCount - 1) {
          setPage(safePage + 1)
          setView('atlas')
        }
      }
    }
    window.addEventListener('keydown', onKeyCapture, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKeyCapture, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [whyOpen, legendOpen, resetActive, view, storyMode, safePage, pageCount])

  const guideSteps: Array<GuideStep> = [
    {
      title: tx('十亿分之一的差异，分裂两个宇宙'),
      body: tx('青色与金色三体仅在 1 号星位置相差 10⁻⁹。自适应 RK4(5) 同时积分两条轨迹，看微小误差如何指数放大。'),
      action: () => {
        setScene('chaos')
        setView('chaos')
        resetChaos('chaotic-drop')
      },
      durationMs: 8200,
    },
    {
      title: tx('站在三星天穹下的行星表面'),
      body: tx('三颗真实引力积分的恒星在头顶升落、交错与食相。右栏按平方反比辐射平衡计算地表温度 T_eq。'),
      action: () => {
        setScene('sky')
        setView('planet-sky')
        resetSky('three-sun-dance')
      },
      durationMs: 8400,
    },
    {
      title: tx('真实三星为什么能稳定？'),
      body: tx('南门二 A、B 紧邻绕转（23.4 AU），比邻星远在 8,700 AU 外。切换真比例，直观感受 372 倍尺度层级。'),
      action: () => {
        setScene('alpha')
        setView('alpha-centauri')
        setTrueScale(false)
      },
      durationMs: 8200,
    },
    {
      title: tx('混沌海里的 2,416 座稳定岛'),
      body: tx('翻阅 2013–2025 年发表的平面与三维空间周期解。点进任意一簇，拖金色星体就能亲手破坏周期舞。'),
      action: () => {
        setScene('wall')
        setFamily('spatial')
        setSpatialMass(DEFAULT_SPATIAL_MASS)
        setPage(0)
        setView('atlas')
      },
      durationMs: 8500,
    },
  ]

  const leaveStory = () => {
    setScene('free')
    setView('chaos')
    enterFree()
  }

  const massButtons = family === 'spatial' ? SPATIAL_MASSES : UNEQUAL_MASSES
  const massValue = family === 'spatial' ? spatialMass : massFilter
  const familyMeta = FAMILY_OPTIONS.find((item) => item.id === family) ?? FAMILY_OPTIONS[0]
  const activeTop = view === 'watch' || view === 'perturb' ? 'atlas' : view
  const perturbationRatio = hierarchicalPerturbationRatio(ALPHA_CEN_PARAMS.aInnerAu, ALPHA_CEN_PARAMS.aOuterAu)
  const tempC = skyHud.tempK - 273.15

  const switchTopMode = (next: 'chaos' | 'planet-sky' | 'alpha-centauri' | 'atlas') => {
    controls.registerInteraction()
    setLegendOpen(false)
    setView(next)
    setPlaying(true)
  }

  const isAtlasMode = view === 'atlas' || view === 'watch' || view === 'perturb'

  return (
    <div
      className={`oss-experience tb-experience${storyMode ? ' is-story' : ' is-free'} is-${view}${legendOpen ? ' is-legend' : ''}`}
      data-scene={scene}
    >
      <div
        className="tb-stage"
        style={{ touchAction: 'none', cursor: view === 'perturb' ? 'grab' : 'default' }}
        role="img"
        aria-label={tx('三体引力交互舞台：双宇宙分叉、三星天穹、南门二与周期轨道')}
      >
        <Canvas
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          camera={{ position: [4.15, 2.55, 5.15], fov: 44, near: 0.05, far: 360 }}
        >
          {view === 'chaos' && (
            <ChaosScene
              loop={chaosLoop as MutableRefObject<ChaosLoopState>}
              reducedMotion={reducedMotion}
              onHud={setChaosHud}
              onInteract={() => controls.registerInteraction()}
            />
          )}
          {view === 'planet-sky' && (
            <PlanetSkyScene
              loop={skyLoop as MutableRefObject<PlanetSkyLoopState>}
              reducedMotion={reducedMotion}
              onHud={setSkyHud}
              onInteract={() => controls.registerInteraction()}
            />
          )}
          {view === 'alpha-centauri' && (
            <AlphaCenScene
              loop={alphaLoop as MutableRefObject<AlphaCenLoopState>}
              trueScale={trueScale}
              reducedMotion={reducedMotion}
              english={english}
              onHud={setAlphaHud}
              onInteract={() => controls.registerInteraction()}
            />
          )}
          {isAtlasMode && (
            <ThreeBodyScene
              loop={atlasLoop as MutableRefObject<LoopState>}
              view={view}
              reducedMotion={reducedMotion}
              onHud={setHud}
              onInteract={() => controls.registerInteraction()}
              onPick={(id) => {
                controls.registerInteraction()
                loadOrbit(id, 'watch')
              }}
            />
          )}
          {view !== 'planet-sky' && (
            <EffectComposer multisampling={0} enableNormalPass={false}>
              <Bloom mipmapBlur intensity={view === 'chaos' ? 0.85 : 0.95} luminanceThreshold={0.38} luminanceSmoothing={0.32} />
            </EffectComposer>
          )}
        </Canvas>
      </div>
      {view !== 'planet-sky' && <div className="tb-vignette" aria-hidden="true" />}

      {!storyMode && (
        <nav className="tb-mode-pills" aria-label={tx('体验模式')} data-experience-overlay="true">
          {TOP_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={activeTop === m.id ? 'is-active' : ''}
              onClick={() => switchTopMode(m.id)}
            >
              {english ? m.labelEn : m.labelZh}
            </button>
          ))}
        </nav>
      )}

      {!storyMode && (
        <header className="tb-plaque" data-experience-overlay="true">
          {view === 'chaos' && (
            <>
              <p>{tx('自适应 RK4(5) · Δx = 10⁻⁹')}</p>
              <h1>{tx('差之毫厘，两个宇宙怎样分道扬镳？')}</h1>
              <strong>{tx('青色与金色三体初始几乎重合，仅 1 号星相差 10⁻⁹。看指数混沌怎样撕开轨迹。')}</strong>
            </>
          )}
          {view === 'planet-sky' && (
            <>
              <p>{tx('辐射平衡 · 三恒星天穹')}</p>
              <h1>{tx('三颗太阳同时升落，天空会怎样？')}</h1>
              <strong>{tx('三颗恒星按真实引力运动。地表温度随距离平方反比与仰角实时起伏。')}</strong>
            </>
          )}
          {view === 'alpha-centauri' && (
            <>
              <p>{tx('真实三星 · 层级稳定')}</p>
              <h1>{tx('南门二为何不会失控？')}</h1>
              <strong>
                {trueScale
                  ? tx('真实 372 倍尺度：内双星缩成亮点，比邻星在 8,700 AU 外安静绕行。')
                  : tx('示意图缩放：内双星按真实偏心率 e=0.52 互绕，比邻星虚线环非等比。')}
              </strong>
            </>
          )}
          {isAtlasMode && (
            <>
              <p>{view === 'atlas' ? tx(familyMeta.label) : displayName(orbit, english)}</p>
              <h1>{view === 'atlas' ? tx('三颗星，能跳出这么多完美的舞吗？') : displayName(orbit, english)}</h1>
              <strong>
                {tx(
                  view === 'atlas'
                    ? family === 'named'
                      ? '8 字、蝴蝶、蛾这些有名字的平面周期解。点一簇恒星进入这一组。'
                      : family === 'equal'
                        ? '等质量平面周期解 695 族。点一簇恒星细看。'
                        : family === 'unequal'
                          ? '第三颗质量不同的平面解 1,349 族。点一簇细看。'
                          : '2025 年 3D 空间周期解。虚线标出离地高度。'
                    : view === 'perturb'
                      ? '拖金色星体或速度手柄，看周期舞散场。'
                      : orbit.kind === 'spatial'
                        ? '三维空间周期解，恒星离开水平面。'
                        : '平面周期解，转镜头看它贴在一张纸上。',
                )}
              </strong>
            </>
          )}
          <button type="button" className="tb-why-btn" onClick={() => setWhyOpen(true)}>
            <Question weight="bold" /> {tx('看懂它')}
          </button>
        </header>
      )}

      {!storyMode && view === 'chaos' && (
        <aside className="tb-readout tb-readout-card" data-experience-overlay="true" data-freebar-clearance="true" aria-live="polite">
          <div className="tb-readout-head">
            <span className="tb-dot is-cyan" /> A
            <span className="tb-dot is-gold" /> B (Δx = 10⁻⁹)
          </div>
          <DivergenceSparkline history={chaosHud.history} maxTime={chaosLoop.current.sim.preset.maxTime} />
          <div className="tb-readout-row">
            <small>log₁₀ ‖Δr‖</small>
            <strong className={chaosHud.diverged ? 'is-danger' : ''}>{chaosHud.log10Sep.toFixed(2)}</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('周期数')}</small>
            <strong>{chaosHud.periods.toFixed(2)}</strong>
          </div>
          <div className="tb-readout-row">
            <small>|ΔE/E₀|</small>
            <strong>{formatSci(Math.max(chaosHud.relErrA, chaosHud.relErrB))}</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('状态')}</small>
            <strong className={chaosHud.diverged ? 'is-danger' : ''}>
              {chaosHud.diverged ? tx('已分叉') : tx('几乎重合')}
            </strong>
          </div>
          <a className="tb-cross-link" href="/butterfly-effect">
            {tx('更多混沌理论 → 蝴蝶效应')}
          </a>
        </aside>
      )}

      {!storyMode && view === 'planet-sky' && (
        <aside className="tb-readout tb-readout-card" data-experience-overlay="true" data-freebar-clearance="true" aria-live="polite">
          <div className="tb-temp-hero">
            <span className={`tb-band-pill is-${skyHud.band}`}>
              {thermalBandLabel(skyHud.band, english)}
            </span>
            <strong className="tb-temp-value">{Math.round(skyHud.tempK)} K</strong>
            <small className="tb-temp-sub">{tempC >= 0 ? `+${tempC.toFixed(0)}` : tempC.toFixed(0)} °C · T_eq</small>
          </div>
          <TempSparkline history={skyHud.tempHistory} band={skyHud.band} />
          <div className="tb-sun-bars">
            {TRIPLE_SUN_SPECS.map((spec, idx) => {
              const s = skyHud.suns[idx]
              const elevPct = s ? Math.max(0, Math.min(100, (s.elevation + 0.2) * 85)) : 0
              return (
                <div key={spec.id} className="tb-sun-bar-row">
                  <span style={{ color: spec.colorHex }}>{spec.spectral}</span>
                  <div className="tb-sun-bar-track">
                    <div className="tb-sun-bar-fill" style={{ width: `${elevPct}%`, background: spec.colorHex }} />
                  </div>
                  <small>{s ? `${Math.round(s.fluxWm2)} W` : '—'}</small>
                </div>
              )
            })}
          </div>
          <div className="tb-readout-row">
            <small>|ΔE/E₀|</small>
            <strong>{formatSci(skyHud.relErr)}</strong>
          </div>
        </aside>
      )}

      {!storyMode && view === 'alpha-centauri' && (
        <aside className="tb-readout tb-readout-card" data-experience-overlay="true" data-freebar-clearance="true" aria-live="polite">
          <div className="tb-ac-badge">
            {trueScale ? tx('真比例 · 1:1') : tx('示意图 · 比邻星未按比例')}
          </div>
          {trueScale && <AlphaCenMiniRadar posA={alphaHud.posA} posB={alphaHud.posB} />}
          <div className="tb-readout-row">
            <small>{tx('内双星间距')}</small>
            <strong>{alphaHud.sepAB.toFixed(1)} AU</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('内轨道周期')}</small>
            <strong>{ALPHA_CEN_PARAMS.pInnerYr} yr</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('比邻星轨道')}</small>
            <strong>≈ 8,700 AU</strong>
          </div>
          <div className="tb-readout-row">
            <small>a_out / a_in</small>
            <strong>372×</strong>
          </div>
          <div className="tb-readout-row">
            <small>(a_in/a_out)³</small>
            <strong>{formatSci(perturbationRatio)}</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('模拟年份')}</small>
            <strong>{alphaHud.timeYr.toFixed(1)} yr</strong>
          </div>
        </aside>
      )}

      {!storyMode && (view === 'watch' || view === 'perturb') && (
        <aside className="tb-readout tb-readout-card" data-experience-overlay="true" data-freebar-clearance="true" aria-live="polite">
          <div className="tb-readout-row">
            <small>{tx('周期 T')}</small>
            <strong>{orbit.period.toFixed(2)}</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('模型时间')}</small>
            <strong>{hud.t.toFixed(1)}</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('质量')}</small>
            <strong>1 : 1 : {orbit.m3}</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('离面 |z|')}</small>
            <strong>{hud.maxAbsZ.toFixed(2)}</strong>
          </div>
          <div className="tb-readout-row">
            <small>|ΔE/E₀|</small>
            <strong>{formatSci(hud.relErr)}</strong>
          </div>
          <div className="tb-readout-row">
            <small>{tx('命运')}</small>
            <strong className={hud.escaped !== null ? 'is-danger' : ''}>
              {hud.escaped === null ? tx('仍在共舞') : tx('已逃逸')}
            </strong>
          </div>
        </aside>
      )}

      {!storyMode && (
        <Freebar
          className="tb-freebar"
          mainClassName="tb-freebar-main"
          ariaLabel={tx('三体控制栏')}
          primaryControlBudget={view === 'atlas' ? 1 : 4}
          secondaryDefault="closed"
          secondary={
            <div className="tb-secondary">
              {view === 'atlas' ? (
                <>
                  <div className="tb-secondary-row tb-row-families">
                    <div className="tb-family-cluster">
                      <div className="tb-presets experience-freebar-seg" role="group" aria-label={tx('轨道家族')}>
                        {FAMILY_OPTIONS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={family === item.id ? 'is-active' : ''}
                            onClick={() => {
                              controls.registerInteraction()
                              setFamily(item.id)
                              setPage(0)
                              setView('atlas')
                              setLegendOpen(false)
                            }}
                          >
                            {tx(item.label)}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className={`tb-legend-btn${legendOpen ? ' is-open' : ''}`}
                        aria-label={tx('这四栏是什么')}
                        aria-expanded={legendOpen}
                        onClick={() => setLegendOpen((c) => !c)}
                      >
                        ?
                      </button>
                    </div>
                  </div>
                  <div className="tb-secondary-row tb-row-tools">
                    {(family === 'unequal' || family === 'spatial') && (
                      <div className="tb-mass">
                        <span>{tx('第三颗质量')}</span>
                        <div className="tb-presets experience-freebar-seg" role="group" aria-label={tx('第三颗质量')}>
                          {massButtons.map((mass) => (
                            <button
                              key={mass}
                              type="button"
                              className={massValue === mass ? 'is-active' : ''}
                              onClick={() => {
                                if (family === 'spatial') setSpatialMass(mass)
                                else setMassFilter(mass)
                                setPage(0)
                                setView('atlas')
                              }}
                            >
                              {mass}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {pageCount > 1 && (
                      <div className="tb-pager" role="navigation" aria-label={tx('翻页')}>
                        <button type="button" aria-label={tx('上一页')} disabled={safePage <= 0} onClick={() => setPage(Math.max(0, safePage - 1))}>‹</button>
                        <span>{safePage + 1}/{pageCount}</span>
                        <button type="button" aria-label={tx('下一页')} disabled={safePage >= pageCount - 1} onClick={() => setPage(Math.min(pageCount - 1, safePage + 1))}>›</button>
                      </div>
                    )}
                  </div>
                  {legendOpen && (
                    <div className="tb-legend" role="region" aria-label={tx('这四栏是什么')}>
                      <p>{tx('四类发表过的周期轨道：经典舞（名解）、等质量 695 族、不等质量 1,349 族与 2025 空间解。')}</p>
                    </div>
                  )}
                </>
              ) : (
                <div className="tb-secondary-row tb-row-watch">
                  <div className="tb-speed">
                    <span>{tx('速度')}</span>
                    <div className="tb-presets experience-freebar-seg" role="group" aria-label={tx('播放速度')}>
                      {SPEED_OPTIONS.map((option) => (
                        <button
                          key={option}
                          type="button"
                          className={speed === option ? 'is-active' : ''}
                          onClick={() => setSpeed(option)}
                        >
                          {option}×
                        </button>
                      ))}
                    </div>
                  </div>
                  {(view === 'watch' || view === 'perturb') && (
                    <>
                      <button type="button" className={`tb-adv-toggle${showAxes ? ' is-active' : ''}`} onClick={() => setShowAxes((c) => !c)}>
                        {tx('坐标轴')}
                      </button>
                      <button type="button" className={`tb-adv-toggle${keepTrail ? ' is-active' : ''}`} onClick={() => setKeepTrail((c) => !c)}>
                        {tx('轨迹全貌')}
                      </button>
                    </>
                  )}
                  <div className="tb-corner-actions">
                    <button type="button" className="experience-freebar-reset" aria-label={tx('重置')} onClick={resetActive}>
                      <ArrowCounterClockwise weight="bold" aria-hidden="true" />
                      <span>{tx('重置')}</span>
                    </button>
                    <button
                      type="button"
                      className="tb-freebar-replay experience-freebar-story"
                      onClick={() => {
                        enterStory()
                        replayGuide(WORLD_ID)
                      }}
                      aria-label={tx('重播故事')}
                    >
                      <FilmStrip weight="fill" aria-hidden="true" />
                      <span>{tx('故事')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          }
        >
          <button
            type="button"
            className="tb-freebar-icon"
            aria-label={playing ? tx('暂停') : tx('播放')}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause weight="fill" size={15} /> : <Play weight="fill" size={15} />}
          </button>
          <button
            type="button"
            className="tb-freebar-icon"
            aria-label={tx('重置')}
            onClick={resetActive}
          >
            <ArrowCounterClockwise weight="bold" size={15} />
          </button>

          {view === 'chaos' && (
            <div className="tb-presets experience-freebar-seg" role="group" aria-label={tx('混沌预设')}>
              {CHAOS_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={chaosPreset === p.id ? 'is-active' : ''}
                  onClick={() => resetChaos(p.id)}
                >
                  {english ? p.labelEn : p.labelZh}
                </button>
              ))}
            </div>
          )}

          {view === 'planet-sky' && (
            <div className="tb-presets experience-freebar-seg" role="group" aria-label={tx('天穹场景')}>
              {SKY_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  className={skyScenario === sc.id ? 'is-active' : ''}
                  onClick={() => resetSky(sc.id)}
                >
                  {english ? sc.labelEn : sc.labelZh}
                </button>
              ))}
            </div>
          )}

          {view === 'alpha-centauri' && (
            <div className="tb-presets experience-freebar-seg" role="group" aria-label={tx('尺度切换')}>
              <button
                type="button"
                className={!trueScale ? 'is-active' : ''}
                onClick={() => setTrueScale(false)}
              >
                {tx('示意图缩放')}
              </button>
              <button
                type="button"
                className={trueScale ? 'is-active' : ''}
                onClick={() => setTrueScale(true)}
              >
                {tx('真实 372× 比例')}
              </button>
            </div>
          )}

          {view === 'atlas' && (
            <button
              type="button"
              className="tb-freebar-more"
              onClick={() => loadOrbit(orbitId, 'watch')}
            >
              {tx('打开这一组')}
            </button>
          )}

          {(view === 'watch' || view === 'perturb') && (
            <>
              <button type="button" className="tb-back-btn" onClick={() => loadPage(pageOrbits, 'atlas')}>
                <CaretLeft weight="bold" /> {tx('全部')}
              </button>
              <div className="tb-presets experience-freebar-seg" role="group" aria-label={tx('三体视图')}>
                <button type="button" className={view === 'watch' ? 'is-active' : ''} onClick={() => loadOrbit(orbitId, 'watch')}>
                  {tx('这一组')}
                </button>
                <button type="button" className={`tb-preset-chaos${view === 'perturb' ? ' is-active' : ''}`} onClick={() => loadOrbit(orbitId, 'perturb')}>
                  {tx('拧乱')}
                </button>
              </div>
            </>
          )}
        </Freebar>
      )}

      {whyOpen && (
        <div className="tb-why" role="dialog" aria-modal="true" aria-label={tx('三体问题原理解释')} data-experience-overlay="true">
          <div className="tb-why-card">
            <button type="button" className="tb-why-close" onClick={() => setWhyOpen(false)} aria-label={tx('关闭')}>
              <X weight="bold" />
            </button>
            <span className="tb-why-kicker">{tx('牛顿引力 · 数值积分 · 真实天体')}</span>
            <h2>{tx('为什么三颗星会失控，又能共舞？')}</h2>
            <p>{tx('两个天体沿圆锥曲线运动；加入第三颗后一般无封闭通解，且对初值指数敏感。本页用自适应 RK4(5) 实时积分并公开相对能量误差 |ΔE/E₀|。')}</p>
            <h3>{tx('三个新视角')}</h3>
            <p>{tx('双宇宙分叉对比 10⁻⁹ 初值扰动在混沌与稳定轨道上的命运差异；三星天穹按平方反比辐射平衡计算 T_eq；南门二展示层级三星（372× 间距比）如何压制潮汐摄动。')}</p>
            <h3>{tx('2,416 条发表周期解')}</h3>
            <p>{tx('收录 Šuvakov 2013 名解、李与廖 2017/2018 平面族及 2025 年三维空间解。周期模式一周期后按发表初值重播并断笔，微扰模式关闭复位。')}</p>
            <div className="tb-model-note">{tx('模型仅含牛顿引力与辐射平衡近似，未计入潮汐耗散、质量损失与广义相对论。文献链接见 ⓘ 资料。')}</div>
          </div>
        </div>
      )}

      <GuideTour
        worldId={WORLD_ID}
        steps={guideSteps}
        defaultOpen={storyMode}
        placement="stage"
        stagePlan={[
          { position: 'top-left', mobilePosition: 'top-left', treatment: 'monumental', width: 'wide' },
          { position: 'top-right', mobilePosition: 'top-left', treatment: 'annotation', cue: 'left' },
          { position: 'bottom-left', mobilePosition: 'bottom-left', treatment: 'caption' },
          { position: 'bottom-right', mobilePosition: 'bottom-left', treatment: 'editorial' },
        ]}
        showReplayChip={false}
        replayLabel={tx('重播故事')}
        onExit={leaveStory}
      />
      {!storyMode && view === 'atlas' && (
        <GhostHint worldId={WORLD_ID} delay={1600} gesture={{ type: 'tap', target: '.tb-stage', label: tx('点一簇恒星') }} />
      )}
      {!storyMode && view === 'perturb' && (
        <GhostHint worldId={`${WORLD_ID}-nudge`} delay={700} gesture={{ type: 'drag', target: '.tb-stage', dx: 70, dy: -40, label: tx('拖金色星体') }} />
      )}
    </div>
  )
}
