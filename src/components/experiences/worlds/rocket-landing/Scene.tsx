import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl, Line } from '@react-three/drei'
import { Bloom, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type EffectComposer as ComposerImpl } from 'postprocessing'
import { PrecomputedTexturesGenerator, SunDirectionalLight } from '@takram/three-atmosphere'
import { AerialPerspective, Atmosphere, Sky, type AtmosphereApi } from '@takram/three-atmosphere/r3f'

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react'
import * as T from 'three'

import { isWorldPaused } from '~/lib/world-playback'

import { ambientPressure, P0 } from './atmosphere'
import { bakeNoise3D, captureSkyEnvironment } from './bake'
import { buildBooster, ggExitLocal } from './booster'
import { buildClouds } from './clouds'
import { buildDeckVfx } from './deck-vfx'
import { buildDroneship } from './droneship'
import { FireHazeEffect, OnboardLensEffect, SanitizeEffect, SunFlareEffect } from './effects'
import { sampleMission, type Mission } from './mission'
import { OceanMaterial, OceanWaves, oceanGeometry } from './ocean'
import { buildParticles, newEmitterState, type EmitterState } from './particles'
import { buildPlume, deckFireReach } from './plume'
import { BODY_RADIUS, BOOSTER_LENGTH, CENTER_HEIGHT, ENGINE_POSITIONS, firingEngines, footDrop, LEG, legFoot, STATIONS } from './rocket-geometry'
import { UpperStackModel } from './RocketModel'
import {
  axisAngle,
  keepOutDistance,
  launchFrameMatrix,
  ROCKET_YAW,
  maxPolarAngleAbove,
  nozzleHeight,
  rocketCenter,
  SCENE_SUN,
  shipPlacement,
  skySeaLift,
  sunDirectionAtShip,
  surfacePoint,
  upperStackPose,
  type Vec3,
} from './scene-frame'
import { applyLensShift, cutList, newCameraFrame, OPENING, publicShot, shotAt, shotFrame, type CameraMode, type FilmShot, type FrameContext } from './shots'
import { DRONESHIP, EARTH, MISSION } from './vehicle-spec'

export type SceneHandle = {
  resetCamera: (animate: boolean) => void
  /** Redraw now and return the frame as a data URL (for the share card). */
  capture: () => string | null
}

export type LoopWindow = { start: number; end: number }

export type SceneProps = {
  mission: Mission
  timeRef: RefObject<number>
  playingRef: RefObject<boolean>
  speedRef: RefObject<number>
  /** When set, playback wraps from `end` back to `start`. */
  loopRef: RefObject<LoopWindow | null>
  cameraModeRef: RefObject<CameraMode>
  /** Inside the landing loop, follow the cut list instead of one camera. */
  autoCutRef: RefObject<boolean>
  reducedMotion: boolean
  handle: RefObject<SceneHandle | null>
  onInteract: () => void
  /** The viewer took the camera (drag or zoom): the shot becomes a free orbit. */
  onTakeCamera: () => void
  /** The camera now showing (changes with the cut list). */
  onShotChange?: (shot: CameraMode) => void
  onEnded: () => void
  onAtmosphereReady: (milliseconds: number) => void
  /** A few frames after the atmosphere is ready: the picture is the finished one. */
  onFirstFrame?: () => void
}

/** Sea seen from altitude, linear albedo, for the sky's distant ground. 示意 */
const OCEAN_ALBEDO = new T.Color(0.012, 0.03, 0.05)
/** Exposure for the physical sky radiance (the takram stories use 10). */
const EXPOSURE = 13
const FLIGHT_EYE: Vec3 = [-150, 26, -38]
/** Free camera start near the droneship, relative to the stage centre: the stage fills about a third of the frame height. */
const LANDING_EYE: Vec3 = [-95, -4, 120]

/**
 * Flame light strengths relative to the sun's irradiance at 1 m (candela per unit of sun). 示意,
 * set so the engine section and the inside of the legs take about two to three times the light
 * of the sunlit side while the engine runs (the reviewers' 1.5x and more), and the lower ten
 * metres of the body about twice the sun once the jet spreads over the deck.
 */
const PLUME_LIGHT = 30
const PLUME_LIGHT_LOW = 42
const DECK_LIGHT = 300
/*
 * The C1 "black screen" in the low shot: the flight model's Earth is a 6,371 km sphere; over the
 * 82 km to the droneship it curves about 1 m more than the WGS84 ellipsoid the sky uses, so the
 * deck sat about 1 m under the sky's ground and the bow camera only half a metre above it. Float32
 * rounding in the sky's ECEF camera position (about 0.5 m at 6,400 km, and it changes every frame
 * while the stage moves and the scene is re-based on it) then put the camera underground on some
 * frames: the physical sky turned black or showed its ground for seconds at a time. Every point
 * handed to the sky is now lifted so our sea sits SKY_SEA_MARGIN (2.5 m) above the sky's sea
 * (scene-frame.ts, skySeaLift); a sanitize pass guards the rest of the chain against NaN.
 */
const YAW_MATRIX = new T.Matrix4().makeRotationY(ROCKET_YAW)

/**
 * Performance triage switches, e.g. `?rlq=nobloom,noshadow`: msaa2, msaa4, nosmaa, noshadow, noap
 * (no aerial perspective), nosky, noclouds, nobloom, noflare, noplume, nosea, nobarge, nosmoke,
 * float (full-float lookup tables), dpr1, fulldpr, low (mobile quality on desktop), tier1 (start
 * on the reduced touchdown tier), notier (never step down), open (start at OPENING in shots.ts, as
 * the page will once RocketLanding.tsx takes its opening time from there; for testing the
 * poster hand-off), debug (window.__rl: shot, camera distance, clock state). Not part of the
 * shared state.
 */
const QUALITY_FLAGS: ReadonlySet<string> = new Set(
  typeof window === 'undefined' ? [] : (new URLSearchParams(window.location.search).get('rlq') ?? '').split(',').filter(Boolean),
)

/** Development gains `?rlfx=jet,fire,plumeLight,deckLight,exposure` (1 = as tuned). */
const FX = (() => {
  const base = { jet: 0.6, fire: 1, plumeLight: 1, deckLight: 0.5, exposure: 1 }
  if (typeof window === 'undefined') return base
  const v = (new URLSearchParams(window.location.search).get('rlfx') ?? '').split(',').map(Number)
  const keys = Object.keys(base) as Array<keyof typeof base>
  keys.forEach((key, i) => {
    if (Number.isFinite(v[i]) && v[i] > 0) base[key] = v[i]
  })
  return base
})()

/** `?rlsky=disc,corona,veil,glintMax,seaTilt` tries other sun and sea settings (development). */
const SKY = (() => {
  const base = { disc: 600, corona: 140, veil: 4, glintMax: 3, seaTilt: 0.12 }
  if (typeof window === 'undefined') return base
  const raw = (new URLSearchParams(window.location.search).get('rlsky') ?? '').split(',')
  ;(Object.keys(base) as Array<keyof typeof base>).forEach((key, i) => {
    const v = Number(raw[i])
    if (raw[i] !== undefined && raw[i] !== '' && Number.isFinite(v) && v >= 0) base[key] = v
  })
  return base
})()

/** `?rlbloom=intensity,radius,threshold` tries another bloom (development). */
const BLOOM = (() => {
  const base = { intensity: 0.55, radius: 0.6, threshold: 1.0 }
  if (typeof window === 'undefined') return base
  const raw = (new URLSearchParams(window.location.search).get('rlbloom') ?? '').split(',')
  ;(Object.keys(base) as Array<keyof typeof base>).forEach((key, i) => {
    const v = Number(raw[i])
    if (raw[i] !== undefined && raw[i] !== '' && Number.isFinite(v) && v >= 0) base[key] = v
  })
  return base
})()

/** `?rlshot=hero` holds one film shot (chase, hero, foot, wide or a public one) in place of the cuts (development). */
const FORCE_SHOT = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('rlshot')
  const shots: ReadonlyArray<FilmShot> = ['top', 'legs', 'deck', 'phone', 'chase', 'hero', 'foot', 'wide']
  return shots.find((shot) => shot === v) ?? null
})()

/** `?rlsun=azimuth,elevation` tries another sun (development). */
const SUN = (() => {
  if (typeof window === 'undefined') return SCENE_SUN
  const v = (new URLSearchParams(window.location.search).get('rlsun') ?? '').split(',').map(Number)
  return v.length === 2 && v.every(Number.isFinite) ? { azimuthDeg: v[0], elevationDeg: v[1] } : SCENE_SUN
})()

function isMobileViewport() {
  return typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 700
}

/**
 * Canvas pixel ratio. Desktop up to 1.5 and never more than about 2 million canvas pixels (the
 * flame, smoke and bloom cost per pixel; at dpr 2 on a 1920 x 1080 screen the touchdown fell to
 * 28 fps). Phones up to 1.6 within about 1 million pixels (1.15 drew a soft picture on a 3x
 * screen); a phone that cannot hold the frame rate steps down once to PHONE_FALLBACK_DPR while
 * it plays (LandingRig), and the post-processing buffers are resized with it.
 */
export function pixelRatioFor(width: number, height: number, devicePixelRatio: number, mobile: boolean): number {
  const cap = mobile ? 1.6 : 1.5
  const budget = mobile ? 1.0e6 : 2.0e6
  const byBudget = Math.sqrt(budget / Math.max(1, width * height))
  return Math.max(mobile ? 0.8 : 1, Math.min(cap, devicePixelRatio, byBudget))
}

/** The phone pixel ratio after a step down for a slow frame rate. */
const PHONE_FALLBACK_DPR = 1.15

const LAUNCH_FRAME = launchFrameMatrix()

function multisampling() {
  if (QUALITY_FLAGS.has('msaa2')) return 2
  if (QUALITY_FLAGS.has('msaa4')) return 4
  return 0
}

/** Runtime-generated atmosphere lookup tables: no download, a few frames of GPU work. */
function useAtmosphereTextures(onReady: (milliseconds: number) => void) {
  const gl = useThree((state) => state.gl)
  const [generator, setGenerator] = useState<PrecomputedTexturesGenerator | null>(null)
  const [ready, setReady] = useState(false)
  const readyRef = useRef(onReady)
  readyRef.current = onReady
  useEffect(() => {
    const next = new PrecomputedTexturesGenerator(gl, { type: QUALITY_FLAGS.has('float') ? T.FloatType : T.HalfFloatType })
    const started = performance.now()
    let live = true
    setGenerator(next)
    next
      .update()
      .then(() => {
        if (!live) return
        setReady(true)
        readyRef.current(performance.now() - started)
      })
      .catch((error: unknown) => console.error(error))
    return () => {
      live = false
      next.dispose()
    }
  }, [gl])
  return { generator, ready }
}

/** Launch pad and a patch of coast near it (示意, not a real coastline). */
function landGeometry(centerZ: number, radius: number) {
  const geometry = new T.RingGeometry(0.01, radius, 128, 24).rotateX(-Math.PI / 2).translate(0, 0, centerZ)
  const position = geometry.getAttribute('position')
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index)
    const z = position.getZ(index)
    position.setY(index, -(x * x + z * z) / (2 * EARTH.radius) - 0.05)
  }
  geometry.computeVertexNormals()
  return geometry
}

function LaunchSite() {
  const resources = useMemo(
    () => ({
      ground: new T.MeshStandardMaterial({ color: '#3f4a3c', roughness: 0.95 }),
      concrete: new T.MeshStandardMaterial({ color: '#8d8b86', roughness: 0.9 }),
      land: landGeometry(-1_200, 4_200),
    }),
    [],
  )
  useEffect(() => () => Object.values(resources).forEach((resource) => resource.dispose()), [resources])
  return (
    <group name="launch-site">
      <mesh geometry={resources.land} material={resources.ground} receiveShadow />
      <mesh position={[0, -0.25, 0]} material={resources.concrete} receiveShadow>
        <boxGeometry args={[70, 0.5, 70]} />
      </mesh>
    </group>
  )
}

function TrajectoryLine({ mission, visibleRef }: { mission: Mission; visibleRef: RefObject<boolean> }) {
  const points = useMemo(() => {
    const list: Array<Vec3> = []
    for (let t = 0; t <= mission.events.touchdown; t += 1) list.push(rocketCenter(sampleMission(mission, t)))
    return list
  }, [mission])
  const group = useRef<T.Group>(null)
  useFrame(() => {
    if (group.current) group.current.visible = Boolean(visibleRef.current)
  })
  return (
    <group ref={group}>
      <Line points={points} color="#9fb0c2" lineWidth={1} transparent opacity={0.16} depthWrite={false} />
    </group>
  )
}

/** How hard the jet hits the deck (0..1), where, and how far the fire reaches, at time t. */
function emitterAt(mission: Mission, t: number, out: EmitterState): EmitterState {
  const sample = sampleMission(mission, t)
  const h = nozzleHeight(sample)
  const firing = sample.engines > 0 && sample.altitude < 400
  out.firing = firing
  out.impinge = firing ? Math.min(1, Math.max(0, (42 - h) / 36)) ** 1.2 * Math.min(1, sample.throttle / 0.6) : 0
  // The stage is nearly over the target by then; use its along-track offset from the deck centre.
  const landing = surfacePoint(mission.landing.downrange)
  const contact = surfacePoint(sample.downrange)
  out.center.set(0, 0, contact[2] - landing[2])
  out.cutoff = sample.engines > 0 ? 0 : Math.max(0, t - mission.events.touchdown)
  out.reach = deckFireReach(h)
  return out
}

/** `?rlhaze=density,fire,sun,sky,size` tries other haze settings (development). */
const HAZE = (() => {
  const base = { density: 1.3, fire: 2, sun: 0.35, sky: 1, size: 0.8 }
  if (typeof window === 'undefined') return base
  const raw = (new URLSearchParams(window.location.search).get('rlhaze') ?? '').split(',')
  ;(Object.keys(base) as Array<keyof typeof base>).forEach((key, i) => {
    const v = Number(raw[i])
    if (raw[i] !== undefined && raw[i] !== '' && Number.isFinite(v) && v >= 0) base[key] = v
  })
  return base
})()

/** The wind over the deck in the ship frame, m/s: across the deck-edge camera's view. 示意 */
const DECK_WIND = new T.Vector3(-5.6, 0, 2.6)

type HazeState = { center: T.Vector3; radius: number; height: number; density: number }

/**
 * The lit smoke and steam over the deck (FireHazeEffect) at time t: it builds up while the jet
 * hits the deck, rising to about half the stage's height, and after shutdown lingers for about
 * eight seconds, thinning, growing and drifting off with the wind. Driven by simulation time
 * only. 示意
 */
function hazeAt(t: number, touchdown: number, fireStart: number, emitter: EmitterState, out: HazeState): HazeState {
  const since = t - fireStart
  if (since <= 0) {
    out.density = 0
    return out
  }
  const burn = Math.min(since, touchdown - fireStart)
  const after = Math.max(0, t - touchdown)
  const grow = T.MathUtils.smoothstep(burn, 0, 2.4)
  out.radius = (7 + 2.3 * emitter.reach * grow + 2.6 * after) * HAZE.size
  out.height = (3 + 16 * grow + 2.2 * after) * HAZE.size
  out.center.set(emitter.center.x, 0, emitter.center.z).addScaledVector(DECK_WIND, 0.5 * after)
  // After shutdown the lit dome thins within a couple of seconds (left at full strength it hung as
  // a milky veil over the legs); the drifting puffs carry the smoke that lingers.
  out.density = 0.03 * grow * Math.exp(-after / 1.8) * HAZE.density
  return out
}

/** When the fire on the deck first becomes strong, s (the lit steam rises from then on). */
function fireStartTime(mission: Mission): number {
  const probe = newEmitterState()
  const td = mission.events.touchdown
  for (let t = td - 8; t < td; t += 0.05) if (emitterAt(mission, t, probe).impinge > 0.12) return t
  return td - 2
}

type RigProps = SceneProps & {
  atmosphereRef: RefObject<AtmosphereApi | null>
  ready: boolean
  generator: PrecomputedTexturesGenerator
  flare: SunFlareEffect
  haze: FireHazeEffect
  lens: OnboardLensEffect
  composerRef: RefObject<ComposerImpl | null>
  aerialRef: RefObject<{ blendMode: { opacity: { value: number } } } | null>
  /** Lower the canvas pixel ratio (the Canvas prop: R3F resets a store-only change on its next render). */
  onDprStep: (dpr: number) => void
}

type ContentsProps = SceneProps & { onDprStep: (dpr: number) => void }

function LandingRig(props: RigProps) {
  const { mission, timeRef, playingRef, speedRef, loopRef, cameraModeRef, autoCutRef } = props
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const size = useThree((state) => state.size)

  const mobile = isMobileViewport() || QUALITY_FLAGS.has('low')
  const quality = mobile ? 'low' : 'high'

  const rocket = useRef<T.Group>(null)
  const upperAttached = useRef<T.Group>(null)
  const upperFree = useRef<T.Group>(null)
  const sites = useRef<T.Group>(null)
  const ship = useRef<T.Group>(null)
  const controls = useRef<CameraControls>(null)
  const upperFiring = useRef(false)
  const trajectoryVisible = useRef(false)
  const shift = useMemo(() => new T.Matrix4(), [])
  const endedRef = useRef(false)
  const framesReady = useRef(0)
  const lastShot = useRef<FilmShot | 'orbit' | null>(null)
  const cuts = useMemo(() => cutList(MISSION.legsLead), [])
  const fireStart = useMemo(() => fireStartTime(mission), [mission])
  // The opening: the clock waits until the live picture has replaced the poster (no frozen
  // picture with readouts counting down, no two stages cross-fading).
  const opening = useRef({ liveAt: -1, released: false, poster: null as Element | null })
  // Touchdown tier: a slow device drops to cheaper fire, flame and smoke once and stays there.
  const tier = useRef({ level: mobile || QUALITY_FLAGS.has('tier1') ? 1 : 0, slow: 0, average: 1 / 60 })
  // Phones: one step down in pixel ratio when the frame rate cannot be held while playing.
  const dprStep = useRef({ slow: 0, stepped: false, resize: 0, frames: 0, lastDpr: 0 })

  const placement = useMemo(() => shipPlacement(mission.landing.downrange), [mission])
  const shipUpLaunch = useMemo(() => new T.Vector3(0, Math.cos(placement.tilt), Math.sin(placement.tilt)), [placement])
  // Lift every scene point for the sky so our sea sits SKY_SEA_MARGIN above the sky's sea level.
  const skyLift = useMemo(() => skySeaLift(mission.landing.downrange, DRONESHIP.freeboard), [mission])
  const sunLaunch = useMemo(() => {
    const [x, y, z] = sunDirectionAtShip(SUN.azimuthDeg, SUN.elevationDeg, placement.tilt)
    return new T.Vector3(x, y, z).normalize()
  }, [placement])
  const sunECEF = useMemo(() => sunLaunch.clone().transformDirection(LAUNCH_FRAME), [sunLaunch])

  const noise = useMemo(() => bakeNoise3D(gl), [gl])
  const booster = useMemo(() => buildBooster(gl, quality), [gl, quality])
  const droneship = useMemo(() => buildDroneship(gl, quality), [gl, quality])
  const plumes = useMemo(() => [buildPlume(quality, noise.texture), buildPlume(quality, noise.texture), buildPlume(quality, noise.texture)], [quality, noise])
  const particles = useMemo(() => buildParticles(gl, quality), [gl, quality])
  // Deck fire, smoke and steam from simulated flipbooks; until they load (or with ?rlq=novfx) the
  // volume fire and the procedural puffs above stand in.
  const deckVfx = useMemo(() => buildDeckVfx(QUALITY_FLAGS.has('novfx') ? 'off' : quality, gl), [quality, gl])
  const clouds = useMemo(() => buildClouds(gl, quality), [gl, quality])
  const waves = useMemo(() => new OceanWaves(gl, mobile ? 128 : 256, 250), [gl, mobile])
  const ocean = useMemo(() => {
    const material = new OceanMaterial()
    material.uniforms.seaTilt.value = SKY.seaTilt
    material.uniforms.glintMax.value = SKY.glintMax
    material.uniforms.oceanTex.value = waves.texture
    material.uniforms.patchSize.value = waves.patch
    const mesh = new T.Mesh(mobile ? oceanGeometry(170, 128) : oceanGeometry(), material)
    mesh.frustumCulled = false
    mesh.renderOrder = -1
    return mesh
  }, [waves, mobile])
  const sun = useMemo(() => {
    const light = new SunDirectionalLight({ distance: 400 })
    light.castShadow = !QUALITY_FLAGS.has('noshadow')
    light.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048)
    light.shadow.bias = -0.0003
    light.shadow.normalBias = 0.03
    return light
  }, [mobile])
  // Flame light near the engines and further down the jet (the engine section and the inside of
  // the legs), and where the jet meets the deck: about 1,900 K, with the flicker of the flame.
  // Saturated (about #FF8A3A): the legs and the engine section take an orange light, not a cream one.
  const plumeLight = useMemo(() => new T.PointLight(new T.Color(1, 0.46, 0.16), 0, 70, 2), [])
  const plumeLightLow = useMemo(() => new T.PointLight(new T.Color(1, 0.44, 0.15), 0, 70, 2), [])
  const deckLight = useMemo(() => new T.PointLight(new T.Color(1, 0.45, 0.15), 0, 140, 2), [])

  useEffect(() => {
    // Sky fill on the stage: enough that the side away from the low sun reads as dark grey paint
    // and soot, not a black pole (0.62 in pass 2 lost it against the brighter exposure).
    scene.environmentIntensity = 0.9
    return () => {
      scene.environmentIntensity = 1
    }
  }, [scene])

  useEffect(() => {
    // The tier's march budgets.
    const level = tier.current.level
    plumes.forEach((p) => p.setSteps(level ? 14 : 22, level ? 14 : 24))
  }, [plumes])

  useEffect(
    () => () => {
      booster.dispose()
      droneship.dispose()
      plumes.forEach((p) => p.dispose())
      particles.dispose()
      deckVfx.dispose()
      clouds.dispose()
      waves.dispose()
      ocean.geometry.dispose()
      ;(ocean.material as T.Material).dispose()
      sun.dispose()
      noise.dispose()
    },
    [booster, droneship, plumes, particles, deckVfx, clouds, waves, ocean, sun, noise],
  )

  // Wire the precomputed atmosphere into the sun light and the sea.
  useEffect(() => {
    const textures = props.generator.textures
    sun.transmittanceTexture = textures.transmittanceTexture
    const material = ocean.material as OceanMaterial
    material.irradianceTexture = textures.irradianceTexture
    material.scatteringTexture = textures.scatteringTexture
    material.transmittanceTexture = textures.transmittanceTexture
  }, [props.generator, sun, ocean])

  // Once the tables exist, capture the sky at the droneship for the paint and metal.
  useEffect(() => {
    if (!props.ready) return
    const shipECEF = LAUNCH_FRAME.clone().multiply(
      new T.Matrix4().makeTranslation(new T.Vector3(...placement.point).addScaledVector(shipUpLaunch, skyLift)),
    )
    const env = captureSkyEnvironment(gl, props.generator.textures, shipECEF, sunECEF, new T.Vector3(0, 30, 0), OCEAN_ALBEDO, mobile ? 128 : 256)
    scene.environment = env.environment
    const material = ocean.material as OceanMaterial
    material.uniforms.skyCube.value = env.cube.texture
    return () => {
      if (scene.environment === env.environment) scene.environment = null
      if (material.uniforms.skyCube.value === env.cube.texture) material.uniforms.skyCube.value = null
      env.dispose()
    }
  }, [props.ready, props.generator, gl, scene, placement, shipUpLaunch, skyLift, sunECEF, mobile, ocean])

  const scratch = useMemo(
    () => ({
      v: new T.Vector3(),
      w: new T.Vector3(),
      m: new T.Matrix4(),
      target: new T.Vector3(),
      up: new T.Vector3(),
      deckNormal: new T.Vector3(),
      deckPoint: new T.Vector3(),
      emitter: newEmitterState(),
      probe: newEmitterState(),
      heatCenter: new T.Vector3(),
      sunWorld: new T.Vector3(),
      boosterFrame: new T.Matrix4(),
      wallInverse: new T.Matrix4(),
      oceanClock: 0,
      frame: 0,
      throttle: 0,
      firing: false,
      deckGlow: 0,
      smokeAtCutoff: 0,
      wrappedAt: -1e9,
      rocketFrame: new T.Matrix4(),
      frameCtx: {
        aspect: 1,
        nozzle: new T.Vector3(),
        axis: new T.Vector3(),
        height: 0,
        footDrop: 0,
        descent: 0,
        ship: new T.Matrix4(),
        rocket: new T.Matrix4(),
        sun: new T.Vector3(0, 1, 0),
      } as FrameContext,
      shot: newCameraFrame(),
      haze: { center: new T.Vector3(), radius: 10, height: 5, density: 0 } as HazeState,
      shipInverse: new T.Matrix4(),
      hazeFire: new T.Vector3(),
      // Rate-limited operator moves (no whip pans): the camera's last orientation, lens and shift.
      smooth: { mode: '' as string, time: -1e9, q: new T.Quaternion(), fov: 40, shift: 0, target: new T.Quaternion() },
      nearShip: false,
    }),
    [],
  )

  useImperativeHandle(props.handle, () => ({
    resetCamera(animate: boolean) {
      const ctl = controls.current
      if (!ctl) return
      void ctl.setFocalOffset(0, 0, 0, false)
      const eye = scratch.nearShip ? LANDING_EYE : FLIGHT_EYE
      void ctl.setLookAt(...eye, 0, 0, 0, animate)
    },
    capture() {
      const composer = props.composerRef.current
      try {
        if (composer) composer.render(0)
        return gl.domElement.toDataURL('image/jpeg', 0.9)
      } catch {
        return null
      }
    },
  }))

  const openOverride = useRef(QUALITY_FLAGS.has('open'))

  // --- Simulation time, poses and effects ------------------------------------------------------
  useFrame((state, delta) => {
    if (openOverride.current) {
      openOverride.current = false
      timeRef.current = mission.events.touchdown + OPENING.beforeTouchdown
    }
    const playing = playingRef.current && !isWorldPaused() && opening.current.released
    if (playing) {
      let next = timeRef.current + Math.min(delta, 0.1) * speedRef.current
      const loop = loopRef.current
      if (loop && next > loop.end) {
        // The automatic cuts are a film that starts at the opening frame: wrap back there, not to
        // the start of the loop 20 s out, where the stage is a speck high in an empty sky.
        const filmStart = mission.events.touchdown + OPENING.beforeTouchdown
        next = autoCutRef.current ? Math.min(loop.end, Math.max(loop.start, filmStart)) : loop.start
        scratch.wrappedAt = state.clock.elapsedTime
      }
      next = Math.min(mission.duration, next)
      timeRef.current = next
      if (next >= mission.duration && !endedRef.current) {
        endedRef.current = true
        props.onEnded()
      }
      scratch.oceanClock += Math.min(delta, 0.1)
    }
    if (timeRef.current < mission.duration) endedRef.current = false
    // Effects time: frozen when the viewer asked for less motion (the frame holds still).
    const fxTime = props.reducedMotion ? 3.7 : state.clock.elapsedTime
    const time = timeRef.current
    const sample = sampleMission(mission, time)
    scratch.throttle = sample.throttle
    scratch.firing = sample.engines > 0
    const center = rocketCenter(sample)
    if (rocket.current) rocket.current.rotation.x = axisAngle(sample)
    if (upperAttached.current) upperAttached.current.visible = sample.stackAttached
    if (sites.current) {
      sites.current.position.set(-center[0], -center[1], -center[2])
      // Refresh now: the shot cameras are placed from the droneship's world matrix later in this
      // frame. Left to the renderer, it lagged a frame behind the re-based origin, so while the
      // stage fell at 200 m/s the cameras sat metres (tens of metres on a long frame) away from
      // where the sky rendered them. That lag, with the 1 m Earth-shape mismatch, put the low
      // camera under the sky's ground: the C1 black frames.
      sites.current.updateMatrixWorld(true)
    }
    const free = sample.stackAttached ? null : upperStackPose(mission, time)
    if (upperFree.current) {
      upperFree.current.visible = Boolean(free)
      if (free) {
        upperFree.current.position.set(free.base[0] - center[0], free.base[1] - center[1], free.base[2] - center[2])
        upperFree.current.rotation.x = free.angle
      }
    }
    upperFiring.current = Boolean(free?.firing)
    // The landing scene shows near the droneship; far away the sky's own ground stands in for the sea.
    const nearShip = Math.abs(sample.downrange - mission.landing.downrange) < 60_000 && sample.altitude < 30_000
    scratch.nearShip = nearShip
    const atmosphere = props.atmosphereRef.current
    const lift = nearShip ? skyLift : 0
    if (atmosphere) {
      atmosphere.worldToECEFMatrix
        .copy(LAUNCH_FRAME)
        .multiply(
          shift.makeTranslation(center[0] + shipUpLaunch.x * lift, center[1] + shipUpLaunch.y * lift, center[2] + shipUpLaunch.z * lift),
        )
      atmosphere.sunDirection.copy(sunECEF)
    }
    if (ship.current) ship.current.visible = nearShip
    trajectoryVisible.current = cameraModeRef.current === 'orbit' && !loopRef.current

    // Booster pose. Fin deflection: small steering motions while they fly the stage (示意).
    const fins = Math.min(1, sample.gridFins)
    const steer = (k: number) => fins * (0.05 * Math.sin(time * 0.9 + k * 1.7) + 0.035 * Math.sin(time * 2.3 + k) + sample.attitude * 1.6)
    const firing = firingEngines(sample.engines)
    booster.update({
      legs: sample.legs,
      gridFins: sample.gridFins,
      finDeflection: [steer(0), steer(1), -steer(2), -steer(3)],
      firing,
      throttle: sample.throttle,
      time: fxTime,
    })

    // Plumes.
    const pressureRatio = ambientPressure(sample.altitude) / P0
    // The jet only balloons once the air thins (above about 8 km); low down it stays a column.
    const spread = 1 + (2.6 * Math.max(0, 0.72 - pressureRatio)) / 0.72
    const lit = firing.length
    const shown = lit >= 9 ? [0] : lit >= 3 ? [0, 1, 5] : lit >= 1 ? [0] : []
    const h = nozzleHeight(sample)
    if (ship.current) {
      ship.current.updateMatrixWorld()
      scratch.deckPoint.setFromMatrixPosition(ship.current.matrixWorld)
      scratch.deckNormal.set(0, 1, 0).transformDirection(ship.current.matrixWorld)
    }
    if (nearShip) emitterAt(mission, time, scratch.emitter)
    else {
      scratch.emitter.impinge = 0
      scratch.emitter.firing = false
      scratch.emitter.cutoff = 0
    }
    const impinge = nearShip && lit > 0 ? scratch.emitter.impinge : 0
    // After the engine stops, the burning gas on the deck fades over a fraction of a second; the
    // smoke and steam it lit linger for a few seconds.
    const cutoff = scratch.emitter.cutoff
    const afterglow = nearShip && lit === 0 && cutoff > 0 ? Math.exp(-cutoff / 0.22) : 0
    const deckFire = Math.max(impinge * Math.min(1, sample.throttle / 0.65), afterglow)
    scratch.deckGlow = deckFire
    if (lit > 0) scratch.smokeAtCutoff = impinge
    const smoke = nearShip ? (lit > 0 ? impinge : cutoff > 0 ? scratch.smokeAtCutoff * Math.exp(-cutoff / 2.2) : 0) : 0
    // Fast descent squeezes the flame: oncoming air shortens it and rolls it back (示意, S2).
    const descent = Math.max(0, -sample.verticalSpeed)
    const squeeze = Math.min(1, Math.max(0, (descent - 90) / 150)) * Math.min(1, pressureRatio * 2)
    rocket.current?.updateMatrixWorld()
    if (rocket.current) {
      scratch.boosterFrame.copy(rocket.current.matrixWorld).multiply(scratch.m.makeTranslation(0, -CENTER_HEIGHT, 0)).multiply(YAW_MATRIX)
    }
    const sunE = (sun.color.r + sun.color.g + sun.color.b) / 3 || 1
    plumes.forEach((plume, i) => {
      const on = i < shown.length && !QUALITY_FLAGS.has('noplume')
      plume.jet.visible = on
      plume.gg.visible = on && i === 0 && lit < 3 && tier.current.level === 0
      plume.wall.visible = i === 0 && !QUALITY_FLAGS.has('noplume') && !deckVfx.ready && (deckFire > 0.002 || smoke > 0.01)
      if (plume.wall.visible) {
        plume.wall.position.set(scratch.emitter.center.x, 0.02, scratch.emitter.center.z)
        plume.wall.updateMatrixWorld()
        const wallMat = plume.materials[2]
        const u = wallMat.uniforms
        u.uThrottle.value = 1
        u.uImpinge.value = Math.max(impinge, afterglow)
        u.uIntensity.value = deckFire
        u.uHeight.value = h
        u.uReach.value = scratch.emitter.reach
        u.uRise.value = Math.min(1, Math.max(0, (time - fireStart) / 3))
        plume.fitFire(scratch.emitter.reach, u.uRise.value)
        u.uSmoke.value = smoke
        u.uGain.value = FX.fire
        u.uDeck.value.set(0, 1, 0, 0)
        u.uSunColor.value.set(sun.color.r, sun.color.g, sun.color.b)
        u.uAmbient.value.set(0.13, 0.17, 0.25).multiplyScalar(sunE)
        // The stage and its legs, in the fire's frame, to hide what burns behind them.
        scratch.wallInverse.copy(plume.wall.matrixWorld).invert()
        u.uSunDir.value.copy(sunLaunch).transformDirection(scratch.wallInverse)
        scratch.m.multiplyMatrices(scratch.wallInverse, scratch.boosterFrame)
        u.uBodyA.value.set(0, -0.05, 0).applyMatrix4(scratch.m)
        u.uBodyB.value.set(0, BOOSTER_LENGTH, 0).applyMatrix4(scratch.m)
        const foot = legFoot(sample.legs)
        STATIONS.forEach((angle, k) => {
          const c = Math.cos(angle)
          const s = Math.sin(angle)
          u.uLegA.value[k].set(c * LEG.hingeRadius, LEG.hingeHeight, s * LEG.hingeRadius).applyMatrix4(scratch.m)
          u.uLegB.value[k].set(c * foot.radial, foot.axial, s * foot.radial).applyMatrix4(scratch.m)
        })
        u.uOccluders.value = QUALITY_FLAGS.has('nooccl') ? 0 : 1
      }
      if (!on) return
      const engine = ENGINE_POSITIONS[shown[i]]
      plume.jet.position.set(engine[0], 0, engine[1])
      const widen = lit >= 9 ? 2.4 : 1
      const stretch = (0.45 + 0.75 * sample.throttle) * (lit >= 9 ? 1.6 : 1) * (1 + 0.6 * (spread - 1)) * (1 - 0.35 * squeeze)
      plume.jet.scale.set(spread * widen * (1 + 0.25 * squeeze), stretch, spread * widen * (1 + 0.25 * squeeze))
      const jetMat = plume.materials[0]
      jetMat.uniforms.uThrottle.value = 0.55 + 0.45 * Math.min(1, sample.throttle / 0.7)
      jetMat.uniforms.uIntensity.value = FX.jet
      // With the simulated sheet of fire on the deck, the jet's own glow where it lands is mostly its.
      jetMat.uniforms.uImpinge.value = impinge * (deckVfx.ready ? 0.35 : 1)
      jetMat.uniforms.uNear.value = impinge
      jetMat.uniforms.uSqueeze.value = squeeze
      plume.jet.updateMatrixWorld()
      scratch.m.copy(plume.jet.matrixWorld).invert()
      scratch.v.copy(scratch.deckNormal).transformDirection(scratch.m)
      scratch.w.copy(scratch.deckPoint).applyMatrix4(scratch.m)
      jetMat.uniforms.uDeck.value.set(scratch.v.x, scratch.v.y, scratch.v.z, nearShip ? -scratch.v.dot(scratch.w) : 1e5)
      if (plume.gg.visible) {
        ggExitLocal(0, scratch.w)
        plume.gg.position.copy(scratch.w)
        plume.gg.rotation.set(-0.1, 0, 0.1)
        const ggMat = plume.materials[1]
        ggMat.uniforms.uThrottle.value = sample.throttle
        ggMat.uniforms.uIntensity.value = 0.7
        plume.gg.updateMatrixWorld()
        scratch.m.copy(plume.gg.matrixWorld).invert()
        scratch.v.copy(scratch.deckNormal).transformDirection(scratch.m)
        scratch.w.copy(scratch.deckPoint).applyMatrix4(scratch.m)
        ggMat.uniforms.uDeck.value.set(scratch.v.x, scratch.v.y, scratch.v.z, nearShip ? -scratch.v.dot(scratch.w) : 1e5)
      }
    })
    plumes.forEach((plume) => plume.setTime(fxTime))

    // Lights from the flame.
    const flicker = props.reducedMotion
      ? 0.95
      : 0.9 + 0.06 * Math.sin(fxTime * 2 * Math.PI * 11.3) + 0.04 * Math.sin(fxTime * 2 * Math.PI * 8.7 + 1.3)
    const glow = 0.55 + 0.45 * Math.min(1, sample.throttle / 0.7)
    if (lit > 0 && rocket.current) {
      plumeLight.position.copy(scratch.v.set(0, -2.6, 0).applyMatrix4(scratch.boosterFrame))
      plumeLight.intensity = PLUME_LIGHT * FX.plumeLight * sunE * glow * flicker * (lit >= 3 ? 2 : 1)
      // Lower down the jet, but never under the deck.
      const down = Math.min(9, Math.max(2, h - 1.5))
      plumeLightLow.position.copy(scratch.v.set(0, -down, 0).applyMatrix4(scratch.boosterFrame))
      plumeLightLow.intensity = PLUME_LIGHT_LOW * FX.plumeLight * sunE * glow * flicker
    } else {
      plumeLight.intensity = 0
      plumeLightLow.intensity = 0
    }
    if (deckFire > 0 && ship.current) {
      deckLight.position.copy(scratch.v.set(scratch.emitter.center.x, 1.5, scratch.emitter.center.z).applyMatrix4(ship.current.matrixWorld))
      deckLight.intensity = DECK_LIGHT * FX.deckLight * sunE * deckFire * (deckVfx.ready ? deckVfx.fireLight : flicker)
    } else deckLight.intensity = 0
    // The lit smoke over the deck: its shape from simulation time, its fire light from the lamp.
    if (nearShip) hazeAt(time, mission.events.touchdown, fireStart, scratch.emitter, scratch.haze)
    else scratch.haze.density = 0
    scratch.hazeFire.set(deckLight.color.r, deckLight.color.g, deckLight.color.b).multiplyScalar(deckLight.intensity * HAZE.fire)

    // Sea: waves and the flame's light on the water.
    const material = ocean.material as OceanMaterial
    if (atmosphere) {
      material.uniforms.worldToECEFMatrix.value.copy(atmosphere.worldToECEFMatrix)
      material.uniforms.sunDirection.value.copy(sunECEF)
    }
    if (nearShip) {
      scratch.frame++
      if (!mobile || scratch.frame % 2 === 0) waves.update(gl, scratch.oceanClock + 40)
      material.uniforms.uTime.value = scratch.oceanClock
      material.uniforms.plumeLightPos.value.copy(plumeLightLow.position)
      material.uniforms.plumeLightColor.value
        .set(plumeLight.color.r, plumeLight.color.g, plumeLight.color.b)
        .multiplyScalar(plumeLight.intensity + plumeLightLow.intensity)
      material.uniforms.deckLightPos.value.copy(deckLight.position)
      material.uniforms.deckLightColor.value.set(deckLight.color.r, deckLight.color.g, deckLight.color.b).multiplyScalar(deckLight.intensity)
      material.uniforms.logDepthBufFC.value = 2.0 / (Math.log(state.camera.far + 1.0) / Math.LN2)
      if (ship.current) {
        scratch.m.copy(ship.current.matrixWorld).invert()
        material.uniforms.cameraLocal.value.copy(state.camera.position).applyMatrix4(scratch.m)
      }
    }

    // Particles follow simulation time only.
    if (nearShip && !deckVfx.ready) particles.advance(time, (at) => emitterAt(mission, at, scratch.probe))
    else particles.reset()

    // Sun light: colour from the atmosphere, and a shadow box fitted to the shot.
    sun.worldToECEFMatrix.copy(atmosphere?.worldToECEFMatrix ?? LAUNCH_FRAME)
    sun.sunDirection.copy(sunECEF)
    const shadow = sun.shadow.camera as T.OrthographicCamera
    let half = 60
    const mode = lastShot.current ?? cameraModeRef.current
    if (mode === 'top' && rocket.current) {
      scratch.target.set(0, BOOSTER_LENGTH - 4 - CENTER_HEIGHT, 0).applyMatrix4(rocket.current.matrixWorld)
      half = 8
    } else if (nearShip && ship.current && sample.altitude < 300) {
      scratch.target.set(0, 14, 0).applyMatrix4(ship.current.matrixWorld)
      half = 46
    } else scratch.target.set(0, 0, 0)
    sun.target.position.copy(scratch.target)
    sun.target.updateMatrixWorld()
    if (shadow.right !== half) {
      shadow.left = -half
      shadow.right = half
      shadow.top = half
      shadow.bottom = -half
      shadow.near = 1
      shadow.far = 900
      shadow.updateProjectionMatrix()
    }
    sun.update()
    // A warm white rather than a saturated orange on the paint (the physical colour at 5.5° turns
    // white paint brassy on screen): a quarter of the way toward its own luminance. 示意
    {
      const c = sun.color
      const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
      c.setRGB(c.r + (l - c.r) * 0.25, c.g + (l - c.g) * 0.25, c.b + (l - c.b) * 0.25)
    }
    booster.setLight(sunLaunch, sun.color)

    // Touchdown tier: if the fire and smoke hold the frame rate under about 45 fps for most of a
    // second, step down once (fewer march steps, fewer puffs, no gas-generator flame).
    const t0 = tier.current
    t0.average += (Math.min(delta, 0.25) - t0.average) * 0.12
    // Phones: under about 40 fps for two seconds of play, drop the pixel ratio once (through the
    // Canvas prop: a store-only setDpr was undone by R3F on the Canvas's next render, so the step
    // never took effect); resize the post-processing buffers a few frames after the canvas changed
    // (the composer only follows the canvas's CSS size).
    {
      const d = dprStep.current
      if (d.lastDpr !== state.viewport.dpr) {
        if (d.lastDpr > 0) d.resize = 2
        d.lastDpr = state.viewport.dpr
      }
      if (d.resize > 0 && --d.resize === 0) props.composerRef.current?.setSize(size.width, size.height)
      if (mobile && !d.stepped && playing && !QUALITY_FLAGS.has('notier') && state.viewport.dpr > PHONE_FALLBACK_DPR + 0.01) {
        d.slow = t0.average > 1 / 40 ? d.slow + delta : Math.max(0, d.slow - delta)
        if (d.slow > 2) {
          d.stepped = true
          props.onDprStep(PHONE_FALLBACK_DPR)
        }
      }
    }
    // Phones: the sun's shadow map every other frame (half its draw calls).
    if (mobile && gl.shadowMap.enabled) {
      gl.shadowMap.autoUpdate = false
      gl.shadowMap.needsUpdate = ++dprStep.current.frames % 2 === 0 || !playing
    }
    const heavy = deckFire > 0.05 || smoke > 0.05
    if (t0.level === 0 && heavy && playing && !QUALITY_FLAGS.has('notier')) {
      t0.slow = t0.average > 1 / 44 ? t0.slow + delta : Math.max(0, t0.slow - delta * 0.5)
      if (t0.slow > 0.8) {
        t0.level = 1
        plumes.forEach((p) => p.setSteps(14, 15))
      }
    }
  }, -2)

  // --- Camera: scripted shots, the cut list, or the free orbit ----------------------------------
  useFrame((state) => {
    const camera = state.camera as T.PerspectiveCamera
    const ctl = controls.current
    const time = timeRef.current
    const looping = Boolean(loopRef.current)
    let mode: FilmShot | 'orbit' = cameraModeRef.current
    if (autoCutRef.current && looping && mode !== 'orbit') mode = shotAt(cuts, time - mission.events.touchdown)
    if (FORCE_SHOT && mode !== 'orbit') mode = FORCE_SHOT
    if (mode !== lastShot.current) {
      const previous = lastShot.current
      const fromOrbit = previous === 'orbit'
      lastShot.current = mode
      props.onShotChange?.(mode === 'orbit' ? 'orbit' : publicShot(mode))
      if (ctl && !fromOrbit && mode !== 'orbit') void ctl.setFocalOffset(0, 0, 0, false)
      if (ctl && mode === 'orbit' && previous !== null && !fromOrbit) {
        // Into the free camera from a shot: the controls were left looking at the shot's aim
        // point, 100 m in front of it, so a drag swung the stage out of the frame (the pass-2
        // phone report). Orbit the stage instead, from where the shot was, or from the overview
        // when the shot was far off or on the stage itself.
        orbitTheStage(ctl, camera.position)
      }
    }
    // Where the loop wraps: the film fades out on its closing aerial and fades in on the opening
    // frame (a short dip for the single cameras, so a shot does not jump-cut to itself). The
    // picture is dimmed after tone mapping (the lens pass), on an eased ramp of screen brightness.
    const loop = loopRef.current
    const running = playingRef.current && !isWorldPaused() && opening.current.released
    const film = autoCutRef.current && mode !== 'orbit'
    const fadeIn = film ? 0.75 : 0.45
    const fadeOut = film ? 0.9 : 0.3
    let shown = T.MathUtils.smoothstep(state.clock.elapsedTime - scratch.wrappedAt, 0, fadeIn)
    if (loop && running && speedRef.current <= 1.01) shown = Math.min(shown, T.MathUtils.smoothstep(loop.end - time, 0, fadeOut))
    props.lens.fade = shown
    if (mode !== 'orbit' && rocket.current && ship.current) {
      rocket.current.updateMatrixWorld()
      ship.current.updateMatrixWorld()
      const ctx = scratch.frameCtx
      const sample = sampleMission(mission, time)
      ctx.aspect = size.width / Math.max(1, size.height)
      scratch.rocketFrame.copy(rocket.current.matrixWorld).multiply(scratch.m.makeTranslation(0, -CENTER_HEIGHT, 0)).multiply(YAW_MATRIX)
      ctx.rocket.copy(scratch.rocketFrame)
      ctx.ship.copy(ship.current.matrixWorld)
      ctx.nozzle.set(0, 0, 0).applyMatrix4(ctx.rocket)
      ctx.axis.set(0, 1, 0).transformDirection(ctx.rocket)
      ctx.height = nozzleHeight(sample)
      ctx.footDrop = footDrop(sample.legs)
      ctx.descent = Math.max(0, -sample.verticalSpeed)
      ctx.sun.copy(sunLaunch)
      const frame = shotFrame(mode, ctx, scratch.shot, time - mission.events.touchdown)
      camera.position.copy(frame.position)
      camera.up.copy(frame.up)
      camera.lookAt(frame.target)
      // The operators (low, stern, far) turn and zoom at most about 35° per second of flight: the
      // settle from following the stage to the rest framing was a 30° tilt in 0.2 s on the stern
      // camera. Cuts, scrubbing, pauses and other speeds of the clock snap at once.
      const sm = scratch.smooth
      const simStep = time - sm.time
      const operator = mode === 'legs' || mode === 'deck' || mode === 'phone'
      const continuous = operator && running && sm.mode === mode && simStep > 0 && simStep < 0.25 && !props.reducedMotion
      if (continuous) {
        sm.target.copy(camera.quaternion)
        const angle = sm.q.angleTo(sm.target)
        const step = (35 * Math.PI) / 180 * simStep
        if (angle > step) sm.q.slerp(sm.target, step / angle)
        else sm.q.copy(sm.target)
        camera.quaternion.copy(sm.q)
        const fovStep = 25 * simStep
        sm.fov += Math.max(-fovStep, Math.min(fovStep, frame.vfov - sm.fov))
        sm.shift += Math.max(-0.6 * simStep, Math.min(0.6 * simStep, frame.shift - sm.shift))
        frame.vfov = sm.fov
        frame.shift = sm.shift
      } else {
        sm.q.copy(camera.quaternion)
        sm.fov = frame.vfov
        sm.shift = frame.shift
      }
      sm.mode = mode
      sm.time = time
      if (frame.shake > 0 && !props.reducedMotion) {
        const tt = state.clock.elapsedTime
        const a = frame.shake * (scratch.firing ? 1 : 0.3)
        camera.rotateX(a * (Math.sin(tt * 2 * Math.PI * 23.0) + 0.6 * Math.sin(tt * 2 * Math.PI * 37.3)))
        camera.rotateY(a * (Math.sin(tt * 2 * Math.PI * 29.1 + 1.3) + 0.5 * Math.sin(tt * 2 * Math.PI * 31.7)))
      }
      if (Math.abs(camera.fov - frame.vfov) > 1e-4 || camera.near !== frame.near) {
        camera.fov = frame.vfov
        camera.near = frame.near
        camera.updateProjectionMatrix()
      }
      applyLensShift(camera, frame.shift)
      camera.updateMatrixWorld()
      props.lens.strength = frame.lens
      props.flare.exposureScale = frame.exposure * FX.exposure
      props.flare.warmth = frame.warm
      props.haze.uniform<number>('hazeExposure').value = frame.exposure * FX.exposure
      if (props.aerialRef.current) props.aerialRef.current.blendMode.opacity.value = frame.haze
      // Keep the orbit controls where the shot is, so a drag starts from here without a jump.
      if (ctl) {
        const ahead = scratch.target.set(0, 0, -100).applyQuaternion(camera.quaternion).add(camera.position)
        void ctl.setLookAt(camera.position.x, camera.position.y, camera.position.z, ahead.x, ahead.y, ahead.z, false)
      }
    } else {
      scratch.smooth.mode = 'orbit'
      props.lens.strength = 0
      props.flare.exposureScale = FX.exposure
      props.flare.warmth = 0
      props.haze.uniform<number>('hazeExposure').value = FX.exposure
      if (props.aerialRef.current) props.aerialRef.current.blendMode.opacity.value = 1
      const portrait = size.width < size.height
      const fov = portrait ? 55 : 38
      if (camera.fov !== fov || camera.near !== 0.5) {
        camera.fov = fov
        camera.near = 0.5
        camera.updateProjectionMatrix()
      }
      applyLensShift(camera, 0)
      camera.up.set(0, 1, 0)
      if (ctl && rocket.current) {
        // The orbit centre is the stage (the scene is re-based on it every frame). Keep the camera
        // above the deck (and well above the sea), out of the stage, and within reach of it.
        const sample = sampleMission(mission, time)
        const landing = scratch.nearShip
        const maxDistance = landing ? 5_000 : 250_000
        if (ctl.maxDistance !== maxDistance) ctl.maxDistance = maxDistance
        const limit = landing
          ? maxPolarAngleAbove(nozzleHeight(sample) + CENTER_HEIGHT, ctl.distance, 2)
          : maxPolarAngleAbove(rocketCenter(sample)[1], ctl.distance)
        if (Math.abs(ctl.maxPolarAngle - limit) > 1e-3) ctl.maxPolarAngle = limit
        if (ctl.polarAngle > limit + 1e-3) void ctl.rotatePolarTo(limit, true)
        // Keep at least 3 m off the body: the shortest distance from the stage middle along this
        // direction that leaves a capsule round the axis.
        rocket.current.updateMatrixWorld()
        const axis = scratch.w.set(0, 1, 0).transformDirection(rocket.current.matrixWorld)
        const offset = scratch.v.copy(camera.position)
        const distance = offset.length()
        const need = keepOutDistance(distance > 1e-6 ? offset.dot(axis) / distance : 1, CENTER_HEIGHT + 1.5, BODY_RADIUS + 3)
        ctl.minDistance = need
        if (ctl.distance < need - 0.05) void ctl.dollyTo(need, true)
      }
    }

    if (QUALITY_FLAGS.has('debug') && typeof window !== 'undefined') {
      ;(window as unknown as { __rl: unknown }).__rl = {
        mode,
        distance: Math.round(camera.position.length() * 10) / 10,
        polar: ctl ? Math.round((ctl.polarAngle * 180) / Math.PI) : null,
        minDistance: ctl ? Math.round(ctl.minDistance * 10) / 10 : null,
        controlsDistance: ctl ? Math.round(ctl.distance * 10) / 10 : null,
        time: Math.round(time * 100) / 100,
        released: opening.current.released,
        tier: tier.current.level,
        dpr: state.viewport.dpr,
        frameAverage: Math.round(tier.current.average * 1e4) / 10,
        dprSlow: Math.round(dprStep.current.slow * 100) / 100,
        dprStepped: dprStep.current.stepped,
      }
    }

    // Clouds follow the camera.
    if (ship.current) {
      scratch.sunWorld.copy(sunLaunch)
      clouds.mesh.visible = !QUALITY_FLAGS.has('noclouds') && scratch.nearShip
      if (clouds.mesh.visible) clouds.update(camera, ship.current.matrixWorld, DRONESHIP.freeboard, scratch.sunWorld, sun.color, props.reducedMotion ? 0 : state.clock.elapsedTime)
    }

    // Sun flare: where the sun is on screen, and whether it is in front of the camera.
    {
      scratch.v.copy(sunLaunch).multiplyScalar(1e5).add(camera.position).project(camera)
      const inFront = scratch.w.copy(sunLaunch).dot(camera.getWorldDirection(scratch.target)) > 0
      const onScreen = inFront && Math.abs(scratch.v.x) < 1.15 && Math.abs(scratch.v.y) < 1.15
      props.flare.sunUv.set(scratch.v.x * 0.5 + 0.5, scratch.v.y * 0.5 + 0.5)
      props.flare.sunOn = onScreen && !QUALITY_FLAGS.has('noflare') ? 1 - Math.max(0, Math.max(Math.abs(scratch.v.x), Math.abs(scratch.v.y)) - 1) / 0.15 : 0
      props.flare.flareColor.set(sun.color.r, sun.color.g * 0.92, sun.color.b * 0.8).multiplyScalar(0.06)
      // The sun's angular radius (0.266°) in frame heights for this lens.
      props.flare.sunRadius = 0.00465 / (2 * Math.tan(((camera.fov * Math.PI) / 180) / 2))
    }

    // The lit smoke over the deck, for this camera (effects.ts FireHazeEffect).
    {
      const hz = props.haze
      const on = scratch.nearShip && Boolean(ship.current?.visible) && scratch.haze.density > 1e-4 && !QUALITY_FLAGS.has('nohaze')
      hz.uniform<T.Vector4>('hazeShape').value.set(scratch.haze.radius, scratch.haze.height, on ? scratch.haze.density : 0, timeRef.current - fireStart)
      if (on && ship.current) {
        scratch.shipInverse.copy(ship.current.matrixWorld).invert()
        hz.uniform<T.Matrix4>('projInv').value.copy(camera.projectionMatrixInverse)
        scratch.m.multiplyMatrices(scratch.shipInverse, camera.matrixWorld)
        hz.uniform<T.Matrix3>('viewToShip').value.setFromMatrix4(scratch.m)
        hz.uniform<T.Vector3>('camShip').value.setFromMatrixPosition(scratch.m)
        hz.uniform<T.Vector3>('hazeCenter').value.copy(scratch.haze.center)
        hz.uniform<T.Vector3>('firePos').value.set(scratch.emitter.center.x, 1.2, scratch.emitter.center.z)
        hz.uniform<T.Vector3>('fireColor').value.copy(scratch.hazeFire)
        hz.uniform<T.Vector3>('sunShip').value.copy(sunLaunch).transformDirection(scratch.shipInverse)
        const sunE = (sun.color.r + sun.color.g + sun.color.b) / 3
        hz.uniform<T.Vector3>('sunColor').value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(HAZE.sun)
        hz.uniform<T.Vector3>('skyColor').value.set(0.05, 0.065, 0.095).multiplyScalar(sunE * HAZE.sky)
      }
    }

    // Deck fire, smoke and steam from the flipbooks (deck-vfx.ts), placed for this camera.
    if (ship.current) {
      deckVfx.update({
        time,
        fxTime: props.reducedMotion ? 3.7 : state.clock.elapsedTime,
        camera,
        nearShip: scratch.nearShip && ship.current.visible,
        emitter: scratch.emitter,
        stateAt: (at) => emitterAt(mission, at, scratch.probe),
        deckFire: scratch.deckGlow,
        sunWorld: sunLaunch,
        sunColor: sun.color,
        boosterFrame: scratch.boosterFrame,
        legs: sampleMission(mission, time).legs,
        budget: tier.current.level ? 90 : undefined,
        gain: FX.fire,
      })
      particles.mesh.visible = !deckVfx.ready && !QUALITY_FLAGS.has('nosmoke')
    }
    // Particles sorted for this camera, lit by the sun, the sky and the fire.
    if (ship.current?.visible && !deckVfx.ready) {
      const mat = particles.material
      scratch.v.copy(sunLaunch).transformDirection(camera.matrixWorldInverse)
      mat.uniforms.sunViewDir.value.copy(scratch.v)
      scratch.v.set(0, 1, 0).transformDirection(ship.current.matrixWorld).transformDirection(camera.matrixWorldInverse)
      mat.uniforms.upView.value.copy(scratch.v)
      const sunE = (sun.color.r + sun.color.g + sun.color.b) / 3
      mat.uniforms.sunColor.value.set(sun.color.r, sun.color.g, sun.color.b)
      mat.uniforms.ambient.value.set(0.13, 0.17, 0.25).multiplyScalar(sunE)
      // Firelight on the smoke: #FFB070, strongest near the flame.
      mat.uniforms.fireColor.value.set(1, 0.62, 0.32).multiplyScalar(sunE * 1.1 * FX.fire * scratch.deckGlow)
      mat.uniforms.fireShip.value.set(scratch.emitter.center.x, 1.5, scratch.emitter.center.z)
      scratch.heatCenter.copy(scratch.emitter.center)
      const hc = scratch.heatCenter
      const reach2 = (scratch.emitter.reach + 6) ** 2
      particles.upload(
        camera,
        (x, y, z) => {
          const d2 = (x - hc.x) ** 2 + (z - hc.z) ** 2 + y * y
          return Math.exp(-d2 / reach2)
        },
        tier.current.level ? 340 : particles.capacity,
      )
    }

    if (props.ready && framesReady.current < 4) {
      framesReady.current++
      if (framesReady.current === 4) {
        props.onFirstFrame?.()
        opening.current.liveAt = performance.now()
        opening.current.poster = gl.domElement.closest('.rl-world')?.querySelector('.rl-poster') ?? null
      }
    }
    // Start the clock once the poster has faded (or at once when there is none).
    const o = opening.current
    if (!o.released && o.liveAt > 0) {
      const poster = o.poster
      const faded = !poster || !poster.isConnected || Number(getComputedStyle(poster).opacity) < 0.03
      if (faded || performance.now() - o.liveAt > 1800) o.released = true
    }
  }, 0)

  /**
   * Orbit about the stage, looking along the direction the shot looked from `from` but pulled to
   * where the stage fills about a third of the frame height, and never below the deck; from on
   * the stage itself (the onboard camera), from the overview direction.
   */
  function orbitTheStage(ctl: CameraControls, from: T.Vector3) {
    void ctl.setFocalOffset(0, 0, 0, false)
    const portrait = size.width < size.height
    const fov = ((portrait ? 55 : 38) * Math.PI) / 180
    const want = BOOSTER_LENGTH / (2 * Math.tan(fov / 2) * 0.36)
    const dir = scratch.w.copy(from)
    if (dir.length() < CENTER_HEIGHT + BODY_RADIUS + 4) dir.set(...(scratch.nearShip ? LANDING_EYE : FLIGHT_EYE))
    dir.normalize().multiplyScalar(want)
    if (scratch.nearShip) {
      // Stay at least 6 m above the deck (the stage middle is this far above it).
      const sample = sampleMission(mission, timeRef.current)
      dir.y = Math.max(dir.y, 6 - (nozzleHeight(sample) + CENTER_HEIGHT))
    }
    void ctl.setLookAt(dir.x, dir.y, dir.z, 0, 0, 0, true)
  }

  const handleStart = () => {
    props.onInteract()
    if (cameraModeRef.current !== 'orbit' || lastShot.current !== 'orbit') {
      props.onTakeCamera()
      const ctl = controls.current
      if (ctl) orbitTheStage(ctl, (ctl.camera as T.PerspectiveCamera).position.clone())
    }
  }

  return (
    <>
      <CameraControls
        ref={controls}
        makeDefault
        minDistance={8}
        maxDistance={5_000}
        smoothTime={props.reducedMotion ? 0 : 0.35}
        dollySpeed={0.6}
        onStart={handleStart}
        mouseButtons={{
          left: CameraControlsImpl.ACTION.ROTATE,
          middle: CameraControlsImpl.ACTION.DOLLY,
          right: CameraControlsImpl.ACTION.NONE,
          wheel: CameraControlsImpl.ACTION.DOLLY,
        }}
        touches={{
          one: CameraControlsImpl.ACTION.TOUCH_ROTATE,
          two: CameraControlsImpl.ACTION.TOUCH_DOLLY,
          three: CameraControlsImpl.ACTION.NONE,
        }}
      />
      <primitive object={clouds.mesh} />
      <group ref={rocket}>
        <group position-y={-CENTER_HEIGHT}>
          <group rotation-y={ROCKET_YAW}>
            <primitive object={booster.group} />
            {plumes.map((plume, i) => (
              <group key={i}>
                <primitive object={plume.jet} />
                <primitive object={plume.gg} />
              </group>
            ))}
          </group>
          <group ref={upperAttached} position-y={BOOSTER_LENGTH}>
            <UpperStackModel firing={{ current: false }} />
          </group>
        </group>
      </group>
      <group ref={upperFree} visible={false}>
        <UpperStackModel firing={upperFiring} />
      </group>
      <group ref={sites}>
        <LaunchSite />
        <TrajectoryLine mission={mission} visibleRef={trajectoryVisible} />
        <group ref={ship} position={placement.point} rotation-x={placement.tilt}>
          <primitive object={droneship.group} visible={!QUALITY_FLAGS.has('nobarge')} />
          <group position-y={-DRONESHIP.freeboard} visible={!QUALITY_FLAGS.has('nosea')}>
            <primitive object={ocean} />
          </group>
          {plumes.map((plume, i) => (
            <primitive key={i} object={plume.wall} />
          ))}
          <primitive object={particles.mesh} visible={!QUALITY_FLAGS.has('nosmoke')} />
          <primitive object={deckVfx.group} />
        </group>
      </group>
      <primitive object={sun} />
      <primitive object={sun.target} />
      <primitive object={plumeLight} />
      <primitive object={plumeLightLow} />
      <primitive object={deckLight} />
    </>
  )
}

function Contents(props: ContentsProps) {
  const { generator, ready } = useAtmosphereTextures(props.onAtmosphereReady)
  const atmosphereRef = useRef<AtmosphereApi>(null)
  const composerRef = useRef<ComposerImpl | null>(null)
  const aerialRef = useRef<{ blendMode: { opacity: { value: number } } } | null>(null)
  const effects = useMemo(() => {
    const flare = new SunFlareEffect()
    flare.sunFx.set(SKY.disc, SKY.corona, SKY.veil)
    return { sanitize: new SanitizeEffect(), flare, haze: new FireHazeEffect(), lens: new OnboardLensEffect() }
  }, [])
  useEffect(
    () => () => {
      effects.sanitize.dispose()
      effects.flare.dispose()
      effects.haze.dispose()
      effects.lens.dispose()
    },
    [effects],
  )
  if (!generator) return null
  const mobile = isMobileViewport() || QUALITY_FLAGS.has('low')
  return (
    <Atmosphere ref={atmosphereRef} textures={generator.textures} correctAltitude>
      {/* No sun disc from the sky: the flare effect draws it (see effects.ts). */}
      {QUALITY_FLAGS.has('nosky') ? null : <Sky groundAlbedo={OCEAN_ALBEDO} moon={false} sun={false} />}
      <LandingRig
        {...props}
        atmosphereRef={atmosphereRef}
        ready={ready}
        generator={generator}
        flare={effects.flare}
        haze={effects.haze}
        lens={effects.lens}
        composerRef={composerRef}
        aerialRef={aerialRef}
      />
      <EffectComposer ref={composerRef} multisampling={multisampling()} enableNormalPass={false}>
        <primitive object={effects.sanitize} />
        {QUALITY_FLAGS.has('noap') ? (
          <></>
        ) : (
          <AerialPerspective ref={aerialRef as unknown as RefObject<never>} correctGeometricError={false} />
        )}
        <primitive object={effects.flare} />
        <primitive object={effects.haze} />
        {QUALITY_FLAGS.has('nobloom') ? (
          <></>
        ) : (
          <Bloom
            mipmapBlur
            intensity={mobile ? BLOOM.intensity * 0.8 : BLOOM.intensity}
            luminanceThreshold={BLOOM.threshold}
            luminanceSmoothing={0.25}
            radius={BLOOM.radius}
            levels={6}
          />
        )}
        <ToneMapping mode={ToneMappingMode.AGX} />
        {/* AgX desaturates bright colours; give back some (deeper blue sky, orange rather than salmon flame). */}
        <HueSaturation saturation={0.1} />
        <primitive object={effects.lens} />
        <Vignette offset={0.3} darkness={0.36} />
        {QUALITY_FLAGS.has('nosmaa') ? <></> : <SMAA />}
      </EffectComposer>
    </Atmosphere>
  )
}

export function FlightScene(props: SceneProps) {
  const mobile = isMobileViewport()
  // `?rlq=fulldpr` renders at the device pixel ratio (poster and screenshot captures).
  const [dpr, setDpr] = useState(() =>
    typeof window === 'undefined' || QUALITY_FLAGS.has('dpr1')
      ? 1
      : QUALITY_FLAGS.has('fulldpr')
        ? window.devicePixelRatio || 1
        : pixelRatioFor(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, mobile),
  )
  const onDprStep = useCallback((next: number) => setDpr((current) => Math.min(current, next)), [])
  return (
    <Canvas
      className="rl-canvas"
      dpr={dpr}
      shadows={QUALITY_FLAGS.has('noshadow') ? false : { type: T.PCFShadowMap }}
      camera={{ fov: mobile ? 55 : 38, near: 0.5, far: 1e7, position: FLIGHT_EYE }}
      gl={{ antialias: false, depth: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = EXPOSURE
      }}
    >
      <Contents {...props} onDprStep={onDprStep} />
    </Canvas>
  )
}
