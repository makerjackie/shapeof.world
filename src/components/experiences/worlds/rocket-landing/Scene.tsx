import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl, Line } from '@react-three/drei'
import { Bloom, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type EffectComposer as ComposerImpl } from 'postprocessing'
import { PrecomputedTexturesGenerator, SunDirectionalLight } from '@takram/three-atmosphere'
import { AerialPerspective, Atmosphere, Sky, type AtmosphereApi } from '@takram/three-atmosphere/r3f'

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react'
import * as T from 'three'

import { isWorldPaused } from '~/lib/world-playback'

import { ambientPressure, P0 } from './atmosphere'
import { captureSkyEnvironment } from './bake'
import { buildBooster, ggExitLocal } from './booster'
import { buildClouds } from './clouds'
import { buildDroneship } from './droneship'
import { OnboardLensEffect, SanitizeEffect, SunFlareEffect } from './effects'
import { sampleMission, type Mission } from './mission'
import { OceanMaterial, OceanWaves, oceanGeometry } from './ocean'
import { buildParticles, type EmitterState } from './particles'
import { buildPlume } from './plume'
import { BOOSTER_LENGTH, CENTER_HEIGHT, ENGINE_POSITIONS, firingEngines, footDrop } from './rocket-geometry'
import { UpperStackModel } from './RocketModel'
import {
  axisAngle,
  launchFrameMatrix,
  ROCKET_YAW,
  maxPolarAngleAbove,
  nozzleHeight,
  rocketCenter,
  shipPlacement,
  skySeaLift,
  sunDirectionAtShip,
  surfacePoint,
  upperStackPose,
  type Vec3,
} from './scene-frame'
import { cutList, newCameraFrame, shotAt, shotFrame, type CameraMode, type FrameContext, type ShotId } from './shots'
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
const EXPOSURE = 10
const FLIGHT_EYE: Vec3 = [-150, 26, -38]
/** Free camera start near the droneship, relative to the stage centre. */
const LANDING_EYE: Vec3 = [-70, -6, 82]

/** Flame light strengths relative to the sun's irradiance at 1 m. 示意, by eye. */
const PLUME_LIGHT = 110
const DECK_LIGHT = 1400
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
 * (no aerial perspective), nosky, noclouds, nobloom, noflare, noplume, nosea, nobarge, float
 * (full-float lookup tables), dpr1, low (mobile quality on desktop), fixdpr (no adaptive
 * resolution). Not part of the shared state.
 */
const QUALITY_FLAGS: ReadonlySet<string> = new Set(
  typeof window === 'undefined' ? [] : (new URLSearchParams(window.location.search).get('rlq') ?? '').split(',').filter(Boolean),
)

function isMobileViewport() {
  return typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 700
}

/**
 * Canvas pixel ratio. Desktop up to 1.5 and phones up to 1.15 (as the car world does), and never
 * more than about 2.2 million canvas pixels: the flame, smoke and bloom cost per pixel, and at
 * dpr 2 on a 1920 x 1080 screen the touchdown fell to 28 fps.
 */
export function pixelRatioFor(width: number, height: number, devicePixelRatio: number, mobile: boolean): number {
  const cap = mobile ? 1.15 : 1.5
  const budget = mobile ? 0.62e6 : 2.2e6
  const byBudget = Math.sqrt(budget / Math.max(1, width * height))
  return Math.max(mobile ? 0.8 : 1, Math.min(cap, devicePixelRatio, byBudget))
}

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

/** How hard the jet hits the deck (0..1) and where, from the simulation at time t. */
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
  return out
}

type RigProps = SceneProps & {
  atmosphereRef: RefObject<AtmosphereApi | null>
  ready: boolean
  generator: PrecomputedTexturesGenerator
  flare: SunFlareEffect
  lens: OnboardLensEffect
  composerRef: RefObject<ComposerImpl | null>
  aerialRef: RefObject<{ blendMode: { opacity: { value: number } } } | null>
}

function LandingRig(props: RigProps) {
  const { mission, timeRef, playingRef, speedRef, loopRef, cameraModeRef, autoCutRef } = props
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const size = useThree((state) => state.size)
  const setDpr = useThree((state) => state.setDpr)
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
  const lastShot = useRef<CameraMode | null>(null)
  const cuts = useMemo(() => cutList(MISSION.legsLead), [])

  const placement = useMemo(() => shipPlacement(mission.landing.downrange), [mission])
  const shipUpLaunch = useMemo(() => new T.Vector3(0, Math.cos(placement.tilt), Math.sin(placement.tilt)), [placement])
  // Lift every scene point for the sky so our sea sits SKY_SEA_MARGIN above the sky's sea level.
  const skyLift = useMemo(() => skySeaLift(mission.landing.downrange, DRONESHIP.freeboard), [mission])
  const sunLaunch = useMemo(() => {
    const [x, y, z] = sunDirectionAtShip(MISSION.sun.azimuthDeg, MISSION.sun.elevationDeg, placement.tilt)
    return new T.Vector3(x, y, z).normalize()
  }, [placement])
  const sunECEF = useMemo(() => sunLaunch.clone().transformDirection(LAUNCH_FRAME), [sunLaunch])

  const booster = useMemo(() => buildBooster(gl, quality), [gl, quality])
  const droneship = useMemo(() => buildDroneship(gl, quality), [gl, quality])
  const plumes = useMemo(() => [buildPlume(quality), buildPlume(quality), buildPlume(quality)], [quality])
  const particles = useMemo(() => buildParticles(gl, quality), [gl, quality])
  const clouds = useMemo(() => buildClouds(), [])
  const waves = useMemo(() => new OceanWaves(gl, mobile ? 128 : 256, 250), [gl, mobile])
  const ocean = useMemo(() => {
    const material = new OceanMaterial()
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
  // Flame light near the engines (lights the engine section and the inside of the legs), and a
  // second where the jet meets the deck: about 1,900 K, with the flicker of the flame.
  const plumeLight = useMemo(() => new T.PointLight(new T.Color(1, 0.62, 0.3), 0, 32, 2), [])
  const deckLight = useMemo(() => new T.PointLight(new T.Color(1, 0.55, 0.2), 0, 90, 2), [])

  useEffect(() => {
    scene.environmentIntensity = 0.62
    return () => {
      scene.environmentIntensity = 1
    }
  }, [scene])

  useEffect(
    () => () => {
      booster.dispose()
      droneship.dispose()
      plumes.forEach((p) => p.dispose())
      particles.dispose()
      clouds.dispose()
      waves.dispose()
      ocean.geometry.dispose()
      ;(ocean.material as T.Material).dispose()
      sun.dispose()
    },
    [booster, droneship, plumes, particles, clouds, waves, ocean, sun],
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
      emitter: { impinge: 0, center: new T.Vector3(), firing: false, cutoff: 0 } as EmitterState,
      probe: { impinge: 0, center: new T.Vector3(), firing: false, cutoff: 0 } as EmitterState,
      heatCenter: new T.Vector3(),
      sunWorld: new T.Vector3(),
      oceanClock: 0,
      frame: 0,
      throttle: 0,
      firing: false,
      deckGlow: 0,
      rocketFrame: new T.Matrix4(),
      frameCtx: {
        aspect: 1,
        nozzle: new T.Vector3(),
        axis: new T.Vector3(),
        height: 0,
        footDrop: 0,
        ship: new T.Matrix4(),
        rocket: new T.Matrix4(),
      } as FrameContext,
      shot: newCameraFrame(),
      nearShip: false,
      // Adaptive resolution.
      perfWindow: 0,
      perfFrames: 0,
      perfCooldown: 0,
      dpr: 0,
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

  // --- Simulation time, poses and effects ------------------------------------------------------
  useFrame((state, delta) => {
    const playing = playingRef.current && !isWorldPaused()
    if (playing) {
      let next = timeRef.current + Math.min(delta, 0.1) * speedRef.current
      const loop = loopRef.current
      if (loop && next > loop.end) next = loop.start
      next = Math.min(mission.duration, next)
      timeRef.current = next
      if (next >= mission.duration && !endedRef.current) {
        endedRef.current = true
        props.onEnded()
      }
      scratch.oceanClock += Math.min(delta, 0.1)
    }
    if (timeRef.current < mission.duration) endedRef.current = false
    const time = timeRef.current
    const sample = sampleMission(mission, time)
    scratch.throttle = sample.throttle
    scratch.firing = sample.engines > 0
    const center = rocketCenter(sample)
    if (rocket.current) rocket.current.rotation.x = axisAngle(sample)
    if (upperAttached.current) upperAttached.current.visible = sample.stackAttached
    if (sites.current) sites.current.position.set(-center[0], -center[1], -center[2])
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
      time: state.clock.elapsedTime,
    })

    // Plumes.
    const pressureRatio = ambientPressure(sample.altitude) / P0
    // The jet only balloons once the air thins (above about 8 km); low down it stays a column.
    const spread = 1 + 2.6 * Math.max(0, 0.72 - pressureRatio) / 0.72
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
    // After the engine stops, the burning gas on the deck fades over a fraction of a second.
    const afterglow = nearShip && lit === 0 && scratch.emitter.cutoff > 0 ? Math.exp(-scratch.emitter.cutoff / 0.22) : 0
    const deckFire = Math.max(impinge * sample.throttle, afterglow * 0.68)
    scratch.deckGlow = deckFire
    // Fast descent squeezes the flame: oncoming air shortens it and rolls it back (示意, S2).
    const descent = Math.max(0, -sample.verticalSpeed)
    const squeeze = Math.min(1, Math.max(0, (descent - 90) / 150)) * Math.min(1, pressureRatio * 2)
    plumes.forEach((plume, i) => {
      const on = i < shown.length && !QUALITY_FLAGS.has('noplume')
      plume.jet.visible = on
      plume.gg.visible = on && i === 0 && lit < 3
      plume.wall.visible = i === 0 && !QUALITY_FLAGS.has('noplume') && deckFire > 0.002
      if (plume.wall.visible) {
        plume.wall.position.set(scratch.emitter.center.x, 0.02, scratch.emitter.center.z)
        const wallMat = plume.materials[2]
        wallMat.uniforms.uThrottle.value = 1
        wallMat.uniforms.uImpinge.value = Math.max(impinge, afterglow)
        wallMat.uniforms.uIntensity.value = deckFire
        wallMat.uniforms.uHeight.value = h
        wallMat.uniforms.uDeck.value.set(0, 1, 0, 0)
      }
      if (!on) return
      const engine = ENGINE_POSITIONS[shown[i]]
      plume.jet.position.set(engine[0], 0, engine[1])
      const widen = lit >= 9 ? 2.4 : 1
      const stretch = (0.45 + 0.75 * sample.throttle) * (lit >= 9 ? 1.6 : 1) * (1 + 0.6 * (spread - 1)) * (1 - 0.35 * squeeze)
      plume.jet.scale.set(spread * widen * (1 + 0.25 * squeeze), stretch, spread * widen * (1 + 0.25 * squeeze))
      const jetMat = plume.materials[0]
      jetMat.uniforms.uThrottle.value = sample.throttle
      jetMat.uniforms.uIntensity.value = 1
      jetMat.uniforms.uImpinge.value = impinge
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
    plumes.forEach((plume) => plume.setTime(state.clock.elapsedTime))

    // Lights from the flame.
    const sunE = (sun.color.r + sun.color.g + sun.color.b) / 3 || 1
    const t = state.clock.elapsedTime
    const flicker = 0.9 + 0.06 * Math.sin(t * 2 * Math.PI * 11.3) + 0.04 * Math.sin(t * 2 * Math.PI * 8.7 + 1.3)
    if (lit > 0 && rocket.current) {
      rocket.current.updateMatrixWorld()
      scratch.v.set(0, -CENTER_HEIGHT - 3.5 - 3 * sample.throttle, 0)
      plumeLight.position.copy(scratch.v.applyMatrix4(rocket.current.matrixWorld))
      plumeLight.intensity = PLUME_LIGHT * sunE * sample.throttle * flicker * (lit >= 3 ? 2 : 1)
    } else plumeLight.intensity = 0
    if (deckFire > 0 && ship.current) {
      deckLight.position.copy(scratch.v.set(scratch.emitter.center.x, 2.0, scratch.emitter.center.z).applyMatrix4(ship.current.matrixWorld))
      deckLight.intensity = DECK_LIGHT * sunE * deckFire * flicker
    } else deckLight.intensity = 0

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
      material.uniforms.plumeLightPos.value.copy(plumeLight.position)
      material.uniforms.plumeLightColor.value.set(plumeLight.color.r, plumeLight.color.g, plumeLight.color.b).multiplyScalar(plumeLight.intensity)
      material.uniforms.deckLightPos.value.copy(deckLight.position)
      material.uniforms.deckLightColor.value.set(deckLight.color.r, deckLight.color.g, deckLight.color.b).multiplyScalar(deckLight.intensity)
      material.uniforms.logDepthBufFC.value = 2.0 / (Math.log(state.camera.far + 1.0) / Math.LN2)
      if (ship.current) {
        scratch.m.copy(ship.current.matrixWorld).invert()
        material.uniforms.cameraLocal.value.copy(state.camera.position).applyMatrix4(scratch.m)
      }
    }

    // Particles follow simulation time only.
    if (nearShip) particles.advance(time, (at) => emitterAt(mission, at, scratch.probe))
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
  }, -2)

  // --- Camera: scripted shots, the cut list, or the free orbit ----------------------------------
  useFrame((state, delta) => {
    const camera = state.camera as T.PerspectiveCamera
    const ctl = controls.current
    const time = timeRef.current
    const looping = Boolean(loopRef.current)
    let mode: CameraMode = cameraModeRef.current
    if (autoCutRef.current && looping && mode !== 'orbit') mode = shotAt(cuts, time - mission.events.touchdown)
    if (mode !== lastShot.current) {
      const fromOrbit = lastShot.current === 'orbit'
      lastShot.current = mode
      props.onShotChange?.(mode)
      if (ctl && !fromOrbit && mode !== 'orbit') void ctl.setFocalOffset(0, 0, 0, false)
    }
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
      const frame = shotFrame(mode as ShotId, ctx, scratch.shot)
      camera.position.copy(frame.position)
      camera.up.copy(frame.up)
      camera.lookAt(frame.target)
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
      camera.updateMatrixWorld()
      props.lens.strength = frame.lens
      props.flare.exposureScale = frame.exposure
      if (props.aerialRef.current) props.aerialRef.current.blendMode.opacity.value = frame.haze
      // Keep the orbit controls where the shot is, so a drag starts from here without a jump.
      if (ctl) void ctl.setLookAt(camera.position.x, camera.position.y, camera.position.z, frame.target.x, frame.target.y, frame.target.z, false)
    } else {
      props.lens.strength = 0
      props.flare.exposureScale = 1
      if (props.aerialRef.current) props.aerialRef.current.blendMode.opacity.value = 1
      const portrait = size.width < size.height
      const fov = portrait ? 55 : 38
      if (camera.fov !== fov || camera.near !== 0.5) {
        camera.fov = fov
        camera.near = 0.5
        camera.updateProjectionMatrix()
      }
      camera.up.set(0, 1, 0)
      if (ctl) {
        // The orbit centre is the stage (the scene is re-based on it every frame). Keep the camera
        // above the sea or the deck, and within reach of the stage.
        const sample = sampleMission(mission, time)
        const landing = scratch.nearShip
        const maxDistance = landing ? 5_000 : 250_000
        if (ctl.maxDistance !== maxDistance) ctl.maxDistance = maxDistance
        const limit = landing
          ? maxPolarAngleAbove(nozzleHeight(sample) + CENTER_HEIGHT, ctl.distance, -DRONESHIP.freeboard + 2)
          : maxPolarAngleAbove(rocketCenter(sample)[1], ctl.distance)
        if (Math.abs(ctl.maxPolarAngle - limit) > 1e-3) ctl.maxPolarAngle = limit
      }
    }

    // Clouds follow the camera.
    if (ship.current) {
      scratch.sunWorld.copy(sunLaunch)
      clouds.mesh.visible = !QUALITY_FLAGS.has('noclouds') && scratch.nearShip
      if (clouds.mesh.visible) clouds.update(camera, ship.current.matrixWorld, DRONESHIP.freeboard, scratch.sunWorld, sun.color, state.clock.elapsedTime)
    }

    // Sun flare: where the sun is on screen, and whether it is in front of the camera.
    {
      scratch.v.copy(sunLaunch).multiplyScalar(1e5).add(camera.position).project(camera)
      const inFront = scratch.w.copy(sunLaunch).dot(camera.getWorldDirection(scratch.target)) > 0
      const onScreen = inFront && Math.abs(scratch.v.x) < 1.15 && Math.abs(scratch.v.y) < 1.15
      props.flare.sunUv.set(scratch.v.x * 0.5 + 0.5, scratch.v.y * 0.5 + 0.5)
      props.flare.sunOn = onScreen && !QUALITY_FLAGS.has('noflare') ? 1 - Math.max(0, Math.max(Math.abs(scratch.v.x), Math.abs(scratch.v.y)) - 1) / 0.15 : 0
      props.flare.flareColor.set(sun.color.r, sun.color.g * 0.92, sun.color.b * 0.8).multiplyScalar(0.06)
    }

    // Particles sorted for this camera, lit by the sun and the flame.
    if (ship.current?.visible) {
      const mat = particles.material
      scratch.v.copy(sunLaunch).transformDirection(camera.matrixWorldInverse)
      mat.uniforms.sunViewDir.value.copy(scratch.v)
      const sunE = (sun.color.r + sun.color.g + sun.color.b) / 3
      mat.uniforms.sunColor.value.set(sun.color.r, sun.color.g, sun.color.b)
      mat.uniforms.ambient.value.set(0.13, 0.17, 0.25).multiplyScalar(sunE)
      // Firelight on the smoke: #FFB070, strongest near the flame.
      mat.uniforms.fireColor.value.set(1, 0.69, 0.44).multiplyScalar(sunE * 0.9 * scratch.deckGlow)
      scratch.heatCenter.copy(scratch.emitter.center)
      const hc = scratch.heatCenter
      particles.upload(camera, (x, y, z) => {
        const d2 = (x - hc.x) ** 2 + (z - hc.z) ** 2 + y * y
        return Math.exp(-d2 / 225)
      })
    }

    // Adaptive resolution: step the pixel ratio down when frames run long, back up when there is room.
    if (!QUALITY_FLAGS.has('fixdpr') && !QUALITY_FLAGS.has('dpr1') && !QUALITY_FLAGS.has('fulldpr')) {
      scratch.perfWindow += delta
      scratch.perfFrames++
      scratch.perfCooldown = Math.max(0, scratch.perfCooldown - delta)
      if (scratch.perfWindow >= 1.5) {
        const fps = scratch.perfFrames / scratch.perfWindow
        const base = pixelRatioFor(size.width, size.height, window.devicePixelRatio || 1, isMobileViewport())
        const current = scratch.dpr || state.viewport.dpr
        let next = current
        if (scratch.perfCooldown <= 0 && fps < (isMobileViewport() ? 34 : 50) && current > base * 0.7) next = Math.max(base * 0.7, current * 0.85)
        else if (scratch.perfCooldown <= 0 && fps > 58 && current < base) next = Math.min(base, current * 1.1)
        if (Math.abs(next - current) > 0.01) {
          scratch.dpr = next
          setDpr(next)
          scratch.perfCooldown = 3
        }
        scratch.perfWindow = 0
        scratch.perfFrames = 0
      }
    }

    if (props.ready && framesReady.current < 4) {
      framesReady.current++
      if (framesReady.current === 4) props.onFirstFrame?.()
    }
  }, 0)

  const handleStart = () => {
    props.onInteract()
    if (cameraModeRef.current !== 'orbit' || lastShot.current !== 'orbit') {
      props.onTakeCamera()
      // Orbit about the stage from where the shot was.
      const ctl = controls.current
      if (ctl) {
        const p = (ctl.camera as T.PerspectiveCamera).position
        void ctl.setFocalOffset(0, 0, 0, false)
        void ctl.setLookAt(p.x, p.y, p.z, 0, 0, 0, true)
      }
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
        </group>
      </group>
      <primitive object={sun} />
      <primitive object={sun.target} />
      <primitive object={plumeLight} />
      <primitive object={deckLight} />
    </>
  )
}

function Contents(props: SceneProps) {
  const { generator, ready } = useAtmosphereTextures(props.onAtmosphereReady)
  const atmosphereRef = useRef<AtmosphereApi>(null)
  const composerRef = useRef<ComposerImpl | null>(null)
  const aerialRef = useRef<{ blendMode: { opacity: { value: number } } } | null>(null)
  const effects = useMemo(() => ({ sanitize: new SanitizeEffect(), flare: new SunFlareEffect(), lens: new OnboardLensEffect() }), [])
  useEffect(
    () => () => {
      effects.sanitize.dispose()
      effects.flare.dispose()
      effects.lens.dispose()
    },
    [effects],
  )
  if (!generator) return null
  const mobile = isMobileViewport() || QUALITY_FLAGS.has('low')
  return (
    <Atmosphere ref={atmosphereRef} textures={generator.textures} correctAltitude>
      {QUALITY_FLAGS.has('nosky') ? null : <Sky groundAlbedo={OCEAN_ALBEDO} moon={false} />}
      <LandingRig
        {...props}
        atmosphereRef={atmosphereRef}
        ready={ready}
        generator={generator}
        flare={effects.flare}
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
        {QUALITY_FLAGS.has('nobloom') ? (
          <></>
        ) : (
          <Bloom mipmapBlur intensity={mobile ? 0.45 : 0.55} luminanceThreshold={0.45} luminanceSmoothing={0.2} radius={0.62} levels={mobile ? 5 : 6} />
        )}
        <ToneMapping mode={ToneMappingMode.AGX} />
        {/* AgX desaturates bright colours; give back some (deeper blue sky, orange rather than salmon flame). */}
        <HueSaturation saturation={0.16} />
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
  const [dpr] = useState(() =>
    typeof window === 'undefined' || QUALITY_FLAGS.has('dpr1')
      ? 1
      : QUALITY_FLAGS.has('fulldpr')
        ? window.devicePixelRatio || 1
        : pixelRatioFor(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, mobile),
  )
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
      <Contents {...props} />
    </Canvas>
  )
}

