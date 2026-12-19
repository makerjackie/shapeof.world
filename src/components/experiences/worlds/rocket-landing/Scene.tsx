import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl, Line } from '@react-three/drei'
import { EffectComposer, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { PrecomputedTexturesGenerator } from '@takram/three-atmosphere'
import { AerialPerspective, Atmosphere, Sky, SkyLight, SunLight, type AtmosphereApi } from '@takram/three-atmosphere/r3f'
import { Ellipsoid, Geodetic, radians } from '@takram/three-geospatial'
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react'
import * as T from 'three'

import { isWorldPaused } from '~/lib/world-playback'

import { ambientPressure, P0 } from './atmosphere'
import { sampleMission, type FlightSample, type Mission } from './mission'
import { CENTER_HEIGHT, BOOSTER_LENGTH } from './rocket-geometry'
import { RocketModel, UpperStackModel, type RocketPose } from './RocketModel'
import {
  axisAngle,
  maxPolarAngleAbove,
  rocketCenter,
  sunDirectionLocal,
  surfacePoint,
  upperStackPose,
  type Vec3,
} from './scene-frame'
import { EARTH, MISSION } from './vehicle-spec'

export type SceneHandle = {
  resetCamera: (animate: boolean) => void
}

export type SceneProps = {
  mission: Mission
  timeRef: RefObject<number>
  playingRef: RefObject<boolean>
  speedRef: RefObject<number>
  reducedMotion: boolean
  handle: RefObject<SceneHandle | null>
  onInteract: () => void
  onEnded: () => void
  onAtmosphereReady: (milliseconds: number) => void
}

/** Ocean seen from altitude, linear albedo. 示意 */
const OCEAN_ALBEDO = new T.Color(0.018, 0.04, 0.062)
/** Exposure for the physical sky radiance (the takram stories use 10). */
const EXPOSURE = 10
const DEFAULT_EYE: Vec3 = [-150, 26, -38]

/**
 * Performance triage switches, e.g. `?rlq=msaa4,noshadow`: msaa2, msaa4, nosmaa, noshadow, noap
 * (no aerial perspective), nosky, float (full-float lookup tables), dpr1. Not part of the
 * shared state. Default anti-aliasing is SMAA: 4x MSAA on the half-float buffers roughly
 * halved the frame rate in the M1 test browser.
 */
const QUALITY_FLAGS: ReadonlySet<string> = new Set(
  typeof window === 'undefined' ? [] : (new URLSearchParams(window.location.search).get('rlq') ?? '').split(',').filter(Boolean),
)

const LAUNCH_FRAME = (() => {
  const site = new Geodetic(radians(MISSION.site.longitude), radians(MISSION.site.latitude), 0)
  return Ellipsoid.WGS84.getNorthUpEastFrame(site.toECEF(), new T.Matrix4())
})()

const SUN_ECEF = (() => {
  const [x, y, z] = sunDirectionLocal(MISSION.sun.azimuthDeg, MISSION.sun.elevationDeg)
  return new T.Vector3(x, y, z).transformDirection(LAUNCH_FRAME)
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
  const readyRef = useRef(onReady)
  readyRef.current = onReady
  useEffect(() => {
    // Half-float tables are plenty for display and halve the texture bandwidth.
    const next = new PrecomputedTexturesGenerator(gl, { type: QUALITY_FLAGS.has('float') ? T.FloatType : T.HalfFloatType })
    const started = performance.now()
    let live = true
    setGenerator(next)
    next
      .update()
      .then(() => {
        if (live) readyRef.current(performance.now() - started)
      })
      .catch((error: unknown) => console.error(error))
    return () => {
      live = false
      next.dispose()
    }
  }, [gl])
  return generator
}

/**
 * A patch of coast around both pads (示意, not a real coastline), bent to the Earth's curvature
 * (y = -(x² + z²) / 2R in the launch frame) and kept 5 cm under the true surface so the pads
 * sit on it.
 */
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

function LaunchAndLandingSites({ mission }: { mission: Mission }) {
  const landing = surfacePoint(mission.landing.downrange)
  const landingTilt = mission.landing.downrange / EARTH.radius
  const resources = useMemo(
    () => ({
      ground: new T.MeshStandardMaterial({ color: '#3f4a3c', roughness: 0.95 }),
      concrete: new T.MeshStandardMaterial({ color: '#8d8b86', roughness: 0.9 }),
      land: landGeometry(mission.landing.downrange / 2 - 1_200, 4_200),
    }),
    [mission],
  )
  useEffect(() => () => Object.values(resources).forEach((resource) => resource.dispose()), [resources])
  const materials = resources
  return (
    <group name="sites">
      <mesh geometry={resources.land} material={materials.ground} receiveShadow />
      <mesh position={[0, -0.25, 0]} material={materials.concrete} receiveShadow>
        <boxGeometry args={[70, 0.5, 70]} />
      </mesh>
      <mesh position={[landing[0], landing[1] - 0.15, landing[2]]} rotation-x={landingTilt} material={materials.concrete} receiveShadow>
        <cylinderGeometry args={[43, 43, 0.3, 96]} />
      </mesh>
    </group>
  )
}

function TrajectoryLine({ mission }: { mission: Mission }) {
  const points = useMemo(() => {
    const list: Array<Vec3> = []
    for (let t = 0; t <= mission.events.touchdown; t += 1) list.push(rocketCenter(sampleMission(mission, t)))
    return list
  }, [mission])
  // Pale guide line for the whole flight; the C1 pass decides how (and whether) to show it.
  return <Line points={points} color="#9fb0c2" lineWidth={1} transparent opacity={0.16} depthWrite={false} />
}

function FlightRig(props: SceneProps & { atmosphereRef: RefObject<AtmosphereApi | null> }) {
  const { mission, timeRef, playingRef, speedRef } = props
  const rocket = useRef<T.Group>(null)
  const upperAttached = useRef<T.Group>(null)
  const upperFree = useRef<T.Group>(null)
  const sites = useRef<T.Group>(null)
  const controls = useRef<CameraControls>(null)
  const poseRef = useRef<RocketPose>({ sample: null, pressureRatio: 1 })
  const upperFiring = useRef(false)
  const shift = useMemo(() => new T.Matrix4(), [])
  const endedRef = useRef(false)
  const size = useThree((state) => state.size)
  const mobile = size.width < 700

  useImperativeHandle(props.handle, () => ({
    resetCamera(animate: boolean) {
      void controls.current?.setLookAt(...DEFAULT_EYE, 0, 0, 0, animate)
    },
  }))

  useEffect(() => {
    void controls.current?.setLookAt(...DEFAULT_EYE, 0, 0, 0, false)
  }, [])

  useFrame((_, delta) => {
    if (playingRef.current && !isWorldPaused()) {
      const next = Math.min(mission.duration, timeRef.current + Math.min(delta, 0.1) * speedRef.current)
      timeRef.current = next
      if (next >= mission.duration && !endedRef.current) {
        endedRef.current = true
        props.onEnded()
      }
    }
    if (timeRef.current < mission.duration) endedRef.current = false
    const sample: FlightSample = sampleMission(mission, timeRef.current)
    poseRef.current.sample = sample
    poseRef.current.pressureRatio = ambientPressure(sample.altitude) / P0
    const center = rocketCenter(sample)
    if (rocket.current) rocket.current.rotation.x = axisAngle(sample)
    if (upperAttached.current) upperAttached.current.visible = sample.stackAttached
    if (sites.current) sites.current.position.set(-center[0], -center[1], -center[2])
    const free = sample.stackAttached ? null : upperStackPose(mission, timeRef.current)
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
      atmosphere.sunDirection.copy(SUN_ECEF)
    }
    const camera = controls.current
    if (camera) {
      const limit = maxPolarAngleAbove(center[1], camera.distance)
      if (Math.abs(camera.maxPolarAngle - limit) > 1e-3) camera.maxPolarAngle = limit
    }
  }, -2)

  return (
    <>
      <CameraControls
        ref={controls}
        makeDefault
        minDistance={34}
        maxDistance={400_000}
        smoothTime={props.reducedMotion ? 0 : 0.35}
        dollySpeed={0.6}
        onStart={props.onInteract}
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
          <RocketModel poseRef={poseRef} />
          <group ref={upperAttached} position-y={BOOSTER_LENGTH}>
            <UpperStackModel firing={{ current: false }} />
          </group>
        </group>
      </group>
      <group ref={upperFree} visible={false}>
        <UpperStackModel firing={upperFiring} />
      </group>
      <group ref={sites}>
        <LaunchAndLandingSites mission={mission} />
        <TrajectoryLine mission={mission} />
      </group>
      <SunLight
        distance={300}
        castShadow={!QUALITY_FLAGS.has('noshadow')}
        shadow-mapSize={mobile ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={700}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <SkyLight />
    </>
  )
}

function Contents(props: SceneProps) {
  const generator = useAtmosphereTextures(props.onAtmosphereReady)
  const atmosphereRef = useRef<AtmosphereApi>(null)
  if (!generator) return null
  return (
    <Atmosphere ref={atmosphereRef} textures={generator.textures} correctAltitude>
      {QUALITY_FLAGS.has('nosky') ? null : <Sky groundAlbedo={OCEAN_ALBEDO} moon={false} />}
      <FlightRig {...props} atmosphereRef={atmosphereRef} />
      <EffectComposer multisampling={multisampling()} enableNormalPass={false}>
        {QUALITY_FLAGS.has('noap') ? <></> : <AerialPerspective correctGeometricError={false} />}
        <ToneMapping mode={ToneMappingMode.AGX} />
        {QUALITY_FLAGS.has('nosmaa') ? <></> : <SMAA />}
      </EffectComposer>
    </Atmosphere>
  )
}

export function FlightScene(props: SceneProps) {
  const mobile = typeof window !== 'undefined' && window.innerWidth < 700
  return (
    <Canvas
      className="rl-canvas"
      dpr={QUALITY_FLAGS.has('dpr1') ? 1 : [1, mobile ? 2 : 1.5]}
      shadows={QUALITY_FLAGS.has('noshadow') ? false : { type: T.PCFShadowMap }}
      camera={{ fov: mobile ? 55 : 38, near: 0.5, far: 1e7, position: DEFAULT_EYE }}
      gl={{ antialias: false, depth: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = EXPOSURE
      }}
    >
      <Contents {...props} />
    </Canvas>
  )
}
