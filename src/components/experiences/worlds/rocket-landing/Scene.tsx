import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl, Line } from '@react-three/drei'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { PrecomputedTexturesGenerator, SunDirectionalLight } from '@takram/three-atmosphere'
import { AerialPerspective, Atmosphere, Sky, type AtmosphereApi } from '@takram/three-atmosphere/r3f'
import { Ellipsoid, Geodetic, radians } from '@takram/three-geospatial'
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react'
import * as T from 'three'

import { isWorldPaused } from '~/lib/world-playback'

import { ambientPressure, P0 } from './atmosphere'
import { captureSkyEnvironment } from './bake'
import { buildBooster, ggExitLocal } from './booster'
import { buildDroneship } from './droneship'
import { sampleMission, type Mission } from './mission'
import { OceanMaterial, OceanWaves, oceanGeometry } from './ocean'
import { buildParticles, type EmitterState } from './particles'
import { buildPlume } from './plume'
import { BOOSTER_LENGTH, CENTER_HEIGHT, ENGINE_POSITIONS, firingEngines } from './rocket-geometry'
import { UpperStackModel } from './RocketModel'
import {
  axisAngle,
  maxPolarAngleAbove,
  nozzleHeight,
  rocketCenter,
  shipPlacement,
  sunDirectionAtShip,
  surfacePoint,
  upperStackPose,
  type Vec3,
} from './scene-frame'
import { shotSpec, shotVfov, type CameraMode } from './shots'
import { DRONESHIP, EARTH, MISSION } from './vehicle-spec'

export type SceneHandle = {
  resetCamera: (animate: boolean) => void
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
  reducedMotion: boolean
  handle: RefObject<SceneHandle | null>
  onInteract: () => void
  /** The viewer took the camera (drag or zoom): the shot becomes a free orbit. */
  onTakeCamera: () => void
  onEnded: () => void
  onAtmosphereReady: (milliseconds: number) => void
  onFirstFrame?: () => void
}

/** Sea seen from altitude, linear albedo, for the sky's distant ground. 示意 */
const OCEAN_ALBEDO = new T.Color(0.012, 0.03, 0.05)
/** Exposure for the physical sky radiance (the takram stories use 10). */
const EXPOSURE = 10
const FLIGHT_EYE: Vec3 = [-150, 26, -38]
/** Turn of the stage about its own axis, to set the markings against the sun. 示意 */
export const ROCKET_YAW = -0.96
/** Plume light strength relative to the sun's irradiance at 1 m. 示意, by eye. */
const PLUME_LIGHT = 260
const DECK_LIGHT = 2000
const Y_AXIS = new T.Vector3(0, 1, 0)

/**
 * Performance triage switches, e.g. `?rlq=msaa4,noshadow`: msaa2, msaa4, nosmaa, noshadow, noap
 * (no aerial perspective), nosky, nobloom, noplume, float (full-float lookup tables), dpr1, low
 * (mobile quality on desktop). Not part of the shared state.
 */
const QUALITY_FLAGS: ReadonlySet<string> = new Set(
  typeof window === 'undefined' ? [] : (new URLSearchParams(window.location.search).get('rlq') ?? '').split(',').filter(Boolean),
)

function isMobileViewport() {
  return typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 700
}

const LAUNCH_FRAME = (() => {
  const site = new Geodetic(radians(MISSION.site.longitude), radians(MISSION.site.latitude), 0)
  return Ellipsoid.WGS84.getNorthUpEastFrame(site.toECEF(), new T.Matrix4())
})()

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
  out.impinge = firing ? Math.min(1, Math.max(0, (58 - h) / 50)) ** 1.3 * Math.min(1, sample.throttle / 0.6) : 0
  // The stage is nearly over the target by then; use its along-track offset from the deck centre.
  const landing = surfacePoint(mission.landing.downrange)
  const contact = surfacePoint(sample.downrange)
  out.center.set(0, 0, contact[2] - landing[2])
  return out
}

type RigProps = SceneProps & { atmosphereRef: RefObject<AtmosphereApi | null>; ready: boolean; generator: PrecomputedTexturesGenerator }

function LandingRig(props: RigProps) {
  const { mission, timeRef, playingRef, speedRef, loopRef, cameraModeRef } = props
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
  const firstFrame = useRef(false)

  const placement = useMemo(() => shipPlacement(mission.landing.downrange), [mission])
  const sunLaunch = useMemo(() => {
    const [x, y, z] = sunDirectionAtShip(MISSION.sun.azimuthDeg, MISSION.sun.elevationDeg, placement.tilt)
    return new T.Vector3(x, y, z).normalize()
  }, [placement])
  const sunECEF = useMemo(() => sunLaunch.clone().transformDirection(LAUNCH_FRAME), [sunLaunch])

  const booster = useMemo(() => buildBooster(gl, quality), [gl, quality])
  const droneship = useMemo(() => buildDroneship(gl, quality), [gl, quality])
  const plumes = useMemo(() => [buildPlume(quality), buildPlume(quality), buildPlume(quality)], [quality])
  const particles = useMemo(() => buildParticles(gl, quality), [gl, quality])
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
  const plumeLight = useMemo(() => new T.PointLight(new T.Color(1, 0.6, 0.3), 0, 0, 2), [])
  const deckLight = useMemo(() => new T.PointLight(new T.Color(1, 0.52, 0.24), 0, 0, 2), [])

  useEffect(
    () => () => {
      booster.dispose()
      droneship.dispose()
      plumes.forEach((p) => p.dispose())
      particles.dispose()
      waves.dispose()
      ocean.geometry.dispose()
      ;(ocean.material as T.Material).dispose()
      sun.dispose()
    },
    [booster, droneship, plumes, particles, waves, ocean, sun],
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
    const shipECEF = LAUNCH_FRAME.clone().multiply(new T.Matrix4().makeTranslation(...placement.point))
    const env = captureSkyEnvironment(gl, props.generator.textures, shipECEF, sunECEF, new T.Vector3(0, 30, 0), OCEAN_ALBEDO, mobile ? 128 : 256)
    scene.environment = env.environment
    const material = ocean.material as OceanMaterial
    material.uniforms.skyCube.value = env.cube.texture
    return () => {
      if (scene.environment === env.environment) scene.environment = null
      if (material.uniforms.skyCube.value === env.cube.texture) material.uniforms.skyCube.value = null
      env.dispose()
    }
  }, [props.ready, props.generator, gl, scene, placement, sunECEF, mobile, ocean])

  useImperativeHandle(props.handle, () => ({
    resetCamera(animate: boolean) {
      void controls.current?.setLookAt(...FLIGHT_EYE, 0, 0, 0, animate)
    },
  }))

  const scratch = useMemo(
    () => ({
      v: new T.Vector3(),
      w: new T.Vector3(),
      m: new T.Matrix4(),
      target: new T.Vector3(),
      up: new T.Vector3(),
      deckNormal: new T.Vector3(),
      deckPoint: new T.Vector3(),
      emitter: { impinge: 0, center: new T.Vector3(), firing: false } as EmitterState,
      heatCenter: new T.Vector3(),
      oceanClock: 0,
      frame: 0,
      throttle: 0,
      firing: false,
    }),
    [],
  )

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
    const atmosphere = props.atmosphereRef.current
    if (atmosphere) {
      atmosphere.worldToECEFMatrix.copy(LAUNCH_FRAME).multiply(shift.makeTranslation(center[0], center[1], center[2]))
      atmosphere.sunDirection.copy(sunECEF)
    }
    // The landing scene shows near the droneship; far away the sky's own ground stands in for the sea.
    const nearShip = !QUALITY_FLAGS.has('noocean') && Math.abs(sample.downrange - mission.landing.downrange) < 60_000 && sample.altitude < 30_000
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
    const spread = 1 + 2.6 * (1 - Math.min(1, pressureRatio))
    const lit = firing.length
    const shown = lit >= 9 ? [0] : lit >= 3 ? [0, 1, 5] : lit >= 1 ? [0] : []
    const h = nozzleHeight(sample)
    const impinge = lit > 0 && nearShip ? Math.min(1, Math.max(0, (58 - h) / 50)) ** 1.25 : 0
    if (ship.current) {
      ship.current.updateMatrixWorld()
      scratch.deckPoint.setFromMatrixPosition(ship.current.matrixWorld)
      scratch.deckNormal.set(0, 1, 0).transformDirection(ship.current.matrixWorld)
    }
    if (nearShip) emitterAt(mission, time, scratch.emitter)
    plumes.forEach((plume, i) => {
      const on = i < shown.length && !QUALITY_FLAGS.has('noplume')
      plume.jet.visible = on
      plume.gg.visible = on && i === 0 && lit < 3
      plume.wall.visible = on && i === 0 && impinge > 0.001
      if (!on) return
      const engine = ENGINE_POSITIONS[shown[i]]
      plume.jet.position.set(engine[0], 0, engine[1])
      const widen = lit >= 9 ? 2.4 : 1
      const stretch = (0.45 + 0.75 * sample.throttle) * (lit >= 9 ? 1.6 : 1) * (1 + 0.6 * (spread - 1))
      plume.jet.scale.set(spread * widen, stretch, spread * widen)
      const jetMat = plume.materials[0]
      jetMat.uniforms.uThrottle.value = sample.throttle
      jetMat.uniforms.uIntensity.value = 0.9
      jetMat.uniforms.uImpinge.value = impinge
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
      if (plume.wall.visible) {
        plume.wall.position.set(scratch.emitter.center.x, 0.02, scratch.emitter.center.z)
        const wallMat = plume.materials[2]
        wallMat.uniforms.uThrottle.value = sample.throttle
        wallMat.uniforms.uImpinge.value = impinge
        wallMat.uniforms.uIntensity.value = 0.55
        wallMat.uniforms.uDeck.value.set(0, 1, 0, 0)
      }
      plume.setTime(state.clock.elapsedTime)
    })

    // Lights from the flame: one along the jet, one where it meets the deck.
    const sunE = (sun.color.r + sun.color.g + sun.color.b) / 3 || 1
    const t = state.clock.elapsedTime
    const flicker = 0.88 + 0.12 * Math.sin(t * 37) * Math.sin(t * 13.7)
    if (lit > 0 && rocket.current) {
      rocket.current.updateMatrixWorld()
      scratch.v.set(0, -CENTER_HEIGHT - 5 - 4 * sample.throttle, 0)
      plumeLight.position.copy(scratch.v.applyMatrix4(rocket.current.matrixWorld))
      plumeLight.intensity = PLUME_LIGHT * sunE * sample.throttle * flicker * (lit >= 3 ? 2 : 1)
    } else plumeLight.intensity = 0
    if (impinge > 0 && ship.current) {
      deckLight.position.copy(scratch.v.set(scratch.emitter.center.x, 2.2, scratch.emitter.center.z).applyMatrix4(ship.current.matrixWorld))
      deckLight.intensity = DECK_LIGHT * sunE * impinge * sample.throttle * flicker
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
    if (nearShip) particles.advance(time, (at) => emitterAt(mission, at, { impinge: 0, center: new T.Vector3(), firing: false }))
    else particles.reset()

    // Sun light: colour from the atmosphere, and a shadow box fitted to the shot.
    sun.worldToECEFMatrix.copy(atmosphere?.worldToECEFMatrix ?? LAUNCH_FRAME)
    sun.sunDirection.copy(sunECEF)
    const mode = cameraModeRef.current
    const shadow = sun.shadow.camera as T.OrthographicCamera
    let half = 60
    if (mode === 'top' && rocket.current) {
      scratch.target.set(0, BOOSTER_LENGTH - 4 - CENTER_HEIGHT, 0).applyMatrix4(rocket.current.matrixWorld)
      half = 8
    } else if (nearShip && ship.current && sample.altitude < 300) {
      scratch.target.set(0, 14, 0).applyMatrix4(ship.current.matrixWorld)
      half = 44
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

  // --- Camera: scripted shots, or the free orbit ------------------------------------------------
  useFrame((state) => {
    const camera = state.camera as T.PerspectiveCamera
    const mode = cameraModeRef.current
    const ctl = controls.current
    if (mode !== 'orbit' && rocket.current && ship.current) {
      const spec = shotSpec(mode)
      rocket.current.updateMatrixWorld()
      ship.current.updateMatrixWorld()
      const frameOf = (frame: 'rocket' | 'ship') => (frame === 'rocket' ? rocket.current! : ship.current!)
      // Rocket-frame points are relative to the nozzle exit; the group origin is the stage middle.
      const toWorld = (p: T.Vector3, frame: 'rocket' | 'ship', out: T.Vector3) => {
        out.copy(p)
        if (frame === 'rocket') {
          out.applyAxisAngle(Y_AXIS, ROCKET_YAW)
          out.y -= CENTER_HEIGHT
        }
        return out.applyMatrix4(frameOf(frame).matrixWorld)
      }
      const portrait = size.width < size.height && spec.portrait ? spec.portrait : null
      toWorld(spec.position, spec.frame, camera.position)
      toWorld(portrait ? portrait.target : spec.target, spec.targetFrame, scratch.target)
      const upLocal = portrait ? portrait.up : spec.up
      if (upLocal) scratch.up.copy(upLocal).applyAxisAngle(Y_AXIS, ROCKET_YAW).transformDirection(frameOf(spec.frame).matrixWorld)
      else scratch.up.set(0, 1, 0).transformDirection(ship.current.matrixWorld)
      camera.up.copy(scratch.up)
      const aspect = size.width / Math.max(1, size.height)
      const vfov = shotVfov(spec, aspect)
      if (spec.horizonAt !== undefined) {
        // Yaw toward the target, pitch so the horizon sits at a fixed height in the frame.
        const up = scratch.up
        scratch.v.subVectors(scratch.target, camera.position)
        scratch.v.addScaledVector(up, -scratch.v.dot(up)).normalize()
        const pitch = ((0.5 - spec.horizonAt) * vfov * Math.PI) / 180
        scratch.target.copy(camera.position).addScaledVector(scratch.v, Math.cos(pitch) * 50).addScaledVector(up, Math.sin(pitch) * 50)
      }
      camera.lookAt(scratch.target)
      if (spec.shake > 0 && !props.reducedMotion) {
        const t = state.clock.elapsedTime
        const a = spec.shake * (scratch.firing ? 1 : 0.3)
        camera.rotateX(a * (Math.sin(t * 31.0) + 0.6 * Math.sin(t * 57.3)))
        camera.rotateY(a * (Math.sin(t * 27.1 + 1.3) + 0.5 * Math.sin(t * 71.9)))
      }
      const near = mode === 'top' ? 0.08 : 0.5
      if (Math.abs(camera.fov - vfov) > 1e-3 || camera.near !== near) {
        camera.fov = vfov
        camera.near = near
        camera.updateProjectionMatrix()
      }
      camera.updateMatrixWorld()
      // Keep the orbit controls where the shot is, so a drag starts from here without a jump.
      if (ctl) void ctl.setLookAt(camera.position.x, camera.position.y, camera.position.z, scratch.target.x, scratch.target.y, scratch.target.z, false)
    } else {
      const portrait = size.width < size.height
      const fov = portrait ? 55 : 38
      if (camera.fov !== fov || camera.near !== 0.5) {
        camera.fov = fov
        camera.near = 0.5
        camera.updateProjectionMatrix()
      }
      camera.up.set(0, 1, 0)
      if (ctl) {
        // Stay above the sea near the droneship (heights there are relative to the deck), above
        // the launch-site ground elsewhere.
        const sample = sampleMission(mission, timeRef.current)
        const limit = ship.current?.visible
          ? maxPolarAngleAbove(nozzleHeight(sample) + CENTER_HEIGHT, ctl.distance, -DRONESHIP.freeboard + 1.5)
          : maxPolarAngleAbove(rocketCenter(sample)[1], ctl.distance)
        if (Math.abs(ctl.maxPolarAngle - limit) > 1e-3) ctl.maxPolarAngle = limit
      }
    }
    // Particles sorted for this camera, lit by the sun and the flame.
    if (ship.current?.visible) {
      const mat = particles.material
      scratch.v.copy(sunLaunch).transformDirection(camera.matrixWorldInverse)
      mat.uniforms.sunViewDir.value.copy(scratch.v)
      const sunE = (sun.color.r + sun.color.g + sun.color.b) / 3
      mat.uniforms.sunColor.value.set(sun.color.r, sun.color.g, sun.color.b)
      mat.uniforms.ambient.value.set(0.16, 0.2, 0.28).multiplyScalar(sunE)
      mat.uniforms.fireColor.value.set(1, 0.48, 0.17).multiplyScalar(sunE * 2.4 * scratch.throttle)
      scratch.heatCenter.copy(scratch.emitter.center)
      const hc = scratch.heatCenter
      const firingNow = scratch.firing
      particles.upload(camera, (x, y, z) => {
        if (!firingNow) return 0
        const d2 = (x - hc.x) ** 2 + (z - hc.z) ** 2 + y * y
        return Math.exp(-d2 / 260)
      })
    }
    if (!firstFrame.current) {
      firstFrame.current = true
      props.onFirstFrame?.()
    }
  }, 0)

  const handleStart = () => {
    props.onInteract()
    if (cameraModeRef.current !== 'orbit') props.onTakeCamera()
  }

  return (
    <>
      <CameraControls
        ref={controls}
        makeDefault
        minDistance={6}
        maxDistance={400_000}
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
          <primitive object={particles.mesh} />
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
  if (!generator) return null
  const mobile = isMobileViewport() || QUALITY_FLAGS.has('low')
  return (
    <Atmosphere ref={atmosphereRef} textures={generator.textures} correctAltitude>
      {QUALITY_FLAGS.has('nosky') ? null : <Sky groundAlbedo={OCEAN_ALBEDO} moon={false} />}
      <LandingRig {...props} atmosphereRef={atmosphereRef} ready={ready} generator={generator} />
      <EffectComposer multisampling={multisampling()} enableNormalPass={false}>
        {QUALITY_FLAGS.has('noap') ? <></> : <AerialPerspective correctGeometricError={false} />}
        {QUALITY_FLAGS.has('nobloom') ? (
          <></>
        ) : (
          <Bloom mipmapBlur intensity={mobile ? 0.5 : 0.55} luminanceThreshold={1.15} luminanceSmoothing={0.35} radius={0.62} levels={mobile ? 5 : 6} />
        )}
        <ToneMapping mode={ToneMappingMode.AGX} />
        <Vignette offset={0.28} darkness={0.42} />
        {QUALITY_FLAGS.has('nosmaa') ? <></> : <SMAA />}
      </EffectComposer>
    </Atmosphere>
  )
}

export function FlightScene(props: SceneProps) {
  const mobile = isMobileViewport()
  return (
    <Canvas
      className="rl-canvas"
      dpr={QUALITY_FLAGS.has('dpr1') ? 1 : [1, mobile ? 2 : 1.5]}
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
