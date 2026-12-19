import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useImperativeHandle, useMemo, useRef, type ComponentRef, type RefObject } from 'react'
import * as T from 'three'

import { isWorldPaused } from '~/lib/world-playback'

import { bodyId } from '../sim/physics'
import type { HumanoidSim } from '../sim/simulation'
import type { Telemetry } from '../sim/telemetry'
import type { VisualMesh } from '../sim/visual-pack'
import { buildRobotRig, mujocoToThree, threeToMujoco } from './robot-geometry'

/** Placeholder studio: neutral dark cyclorama, 1 m floor grid, three-point light. The look pass replaces it. */
export const STUDIO = {
  background: '#1a1e23',
  floor: '#2b3036',
  grid: '#4a525c',
  fogNear: 7,
  fogFar: 26,
  // Offsets from the pelvis in the three.js frame. The default camera sits front-right of the robot
  // (it faces +x); the key is high on the camera's left, the fill low on its right, the rim behind.
  key: { color: '#fff2e2', intensity: 2.6, offset: [3.3, 4.4, 0.4] as const },
  fill: { color: '#cfdcff', intensity: 0.75, offset: [-1.4, 2.0, 3.0] as const },
  rim: { color: '#ffffff', intensity: 2.4, offset: [-2.4, 3.4, -3.2] as const },
  ambient: { sky: '#b9c4d4', ground: '#16191d', intensity: 0.45 },
} as const

/** Camera target height above the floor, m, and the default view offset from it (three.js frame). */
const LOOK_HEIGHT = 0.62
const DEFAULT_OFFSET = new T.Vector3(2.15, 0.5, 2.85)

/** Portrait screens: step back and aim lower so the whole robot sits above the control panel. */
function framing(aspect: number) {
  if (aspect >= 0.85) return { look: LOOK_HEIGHT, offset: DEFAULT_OFFSET }
  return { look: 0.3, offset: DEFAULT_OFFSET.clone().multiplyScalar(1.75).setY(1.25) }
}
/** Real seconds the robot stays down before it is stood back up. */
const AUTO_RESET_AFTER = 3
/** Simulated seconds the push arrow stays after a push ends. */
const PUSH_ARROW_LINGER = 0.8

export type StageHandle = {
  resetCamera: () => void
  /** Where the pelvis is on screen, client pixels (for guides and tests). */
  pelvisOnScreen: () => [number, number]
  /** Name of the robot mesh under a client point, or null (for tests). */
  pick: (clientX: number, clientY: number) => string | null
}

export type FrameStats = { frames: number; totalMs: number; worstMs: number; simSeconds: number; wallSeconds: number }

export type StageProps = {
  sim: HumanoidSim
  meshes: ReadonlyArray<VisualMesh>
  timeScaleRef: RefObject<number>
  telemetry: Telemetry
  frameStats: FrameStats
  reducedMotion: boolean
  mobile: boolean
  handle: RefObject<StageHandle | null>
  onInteract: () => void
  onAutoReset: () => void
}

type Follow = { pelvis: T.Vector3; pickables: Array<T.Mesh> }

function gridTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')
  if (g) {
    g.fillStyle = STUDIO.floor
    g.fillRect(0, 0, size, size)
    g.fillStyle = STUDIO.grid
    g.fillRect(0, 0, size, 3)
    g.fillRect(0, 0, 3, size)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

const FLOOR_SIZE = 120

/** Floor with a 1 m grid. It jumps in whole metres under the robot, so the grid never visibly moves. */
function Floor({ follow }: { follow: Follow }) {
  const mesh = useRef<T.Mesh>(null)
  const material = useMemo(() => {
    const map = gridTexture()
    map.repeat.set(FLOOR_SIZE, FLOOR_SIZE)
    return new T.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0 })
  }, [])
  useEffect(() => () => {
    material.map?.dispose()
    material.dispose()
  }, [material])
  useFrame(() => {
    if (!mesh.current) return
    mesh.current.position.set(Math.round(follow.pelvis.x), 0, Math.round(follow.pelvis.z))
  })
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} receiveShadow material={material}>
      <planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE]} />
    </mesh>
  )
}

/** Key (shadow casting), fill and rim lights that travel with the robot. */
function StudioLights({ follow, mobile }: { follow: Follow; mobile: boolean }) {
  const key = useRef<T.DirectionalLight>(null)
  const fill = useRef<T.DirectionalLight>(null)
  const rim = useRef<T.DirectionalLight>(null)
  const { scene } = useThree()
  useEffect(() => {
    const lights = [key.current, fill.current, rim.current]
    for (const light of lights) if (light) scene.add(light.target)
    return () => {
      for (const light of lights) if (light) scene.remove(light.target)
    }
  }, [scene])
  useFrame(() => {
    const p = follow.pelvis
    for (const [light, offset] of [[key.current, STUDIO.key.offset], [fill.current, STUDIO.fill.offset], [rim.current, STUDIO.rim.offset]] as const) {
      if (!light) continue
      light.position.set(p.x + offset[0], offset[1], p.z + offset[2])
      light.target.position.set(p.x, 0.5, p.z)
      light.target.updateMatrixWorld()
    }
  })
  const shadowSize = mobile ? 1024 : 2048
  return (
    <>
      <hemisphereLight args={[STUDIO.ambient.sky, STUDIO.ambient.ground, STUDIO.ambient.intensity]} />
      <directionalLight
        ref={key}
        color={STUDIO.key.color}
        intensity={STUDIO.key.intensity}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-camera-near={0.5}
        shadow-camera-far={14}
      />
      <directionalLight ref={fill} color={STUDIO.fill.color} intensity={STUDIO.fill.intensity} />
      <directionalLight ref={rim} color={STUDIO.rim.color} intensity={STUDIO.rim.intensity} />
    </>
  )
}

/** The robot: steps the simulation, poses one group per MuJoCo body, shows push and drag arrows. */
function Robot(props: StageProps & { follow: Follow }) {
  const { sim, meshes, follow, telemetry, frameStats, timeScaleRef, onAutoReset } = props
  const rig = useMemo(() => buildRobotRig(meshes, (name) => bodyId(sim.mujoco, sim.model, name)), [meshes, sim])
  useEffect(() => {
    follow.pickables = rig.pickables
    return () => {
      follow.pickables = []
      rig.dispose()
    }
  }, [rig, follow])
  const pushArrow = useMemo(() => new T.ArrowHelper(new T.Vector3(1, 0, 0), new T.Vector3(), 0.5, 0xffc857, 0.12, 0.07), [])
  const dragArrow = useMemo(() => new T.ArrowHelper(new T.Vector3(1, 0, 0), new T.Vector3(), 0.5, 0x7fe0d0, 0.1, 0.06), [])
  useEffect(() => () => {
    pushArrow.dispose()
    dragArrow.dispose()
  }, [pushArrow, dragArrow])
  const fellWall = useRef<number | null>(null)
  const scratch = useMemo(() => ({ v: new T.Vector3(), q: new T.Quaternion(), one: new T.Vector3(1, 1, 1), d: new T.Vector3() }), [])

  // Before every other frame callback: advance the physics, then everything reads the new pose.
  useFrame((_, delta) => {
    const wall = Math.min(delta, 0.1)
    frameStats.frames += 1
    frameStats.totalMs += delta * 1000
    frameStats.worstMs = Math.max(frameStats.worstMs, delta * 1000)
    if (!isWorldPaused()) {
      const scaled = Math.min(wall, 0.05) * (timeScaleRef.current ?? 1)
      const steps = sim.advance(scaled)
      frameStats.simSeconds += steps * sim.model.opt.timestep
      frameStats.wallSeconds += wall * (timeScaleRef.current ?? 1)
    }
    if (sim.fallen) {
      fellWall.current ??= performance.now()
      if (performance.now() - fellWall.current > AUTO_RESET_AFTER * 1000) {
        fellWall.current = null
        sim.reset()
        onAutoReset()
      }
    } else {
      fellWall.current = null
    }
    const { xpos, xquat } = sim.data
    for (const { body, group } of rig.bodies) {
      group.matrix.compose(
        scratch.v.set(xpos[3 * body], xpos[3 * body + 1], xpos[3 * body + 2]),
        scratch.q.set(xquat[4 * body + 1], xquat[4 * body + 2], xquat[4 * body + 3], xquat[4 * body]),
        scratch.one,
      )
      group.matrixWorldNeedsUpdate = true
    }
    const pelvis = sim.ids.pelvis
    mujocoToThree(xpos[3 * pelvis], xpos[3 * pelvis + 1], xpos[3 * pelvis + 2], follow.pelvis)
    sim.readTelemetry(telemetry)
    // The push arrow stays for PUSH_ARROW_LINGER s after the 0.2 s push, shrinking, so it is seen.
    const last = sim.lastPush
    const since = last ? sim.time - last.endTime : Infinity
    const pushN = last ? Math.hypot(last.fx, last.fy) : 0
    pushArrow.visible = last !== null && pushN > 0 && since < PUSH_ARROW_LINGER
    if (last && pushArrow.visible) {
      const com = sim.data.xipos
      mujocoToThree(last.fx, last.fy, 0, scratch.d).normalize()
      const fade = since <= 0 ? 1 : 1 - since / PUSH_ARROW_LINGER
      const length = (0.25 + pushN / 400) * Math.max(0.15, fade)
      mujocoToThree(com[3 * pelvis], com[3 * pelvis + 1], com[3 * pelvis + 2], scratch.v).addScaledVector(scratch.d, -length)
      pushArrow.position.copy(scratch.v)
      pushArrow.setDirection(scratch.d)
      pushArrow.setLength(length, 0.12, 0.07)
    }
    const drag = sim.drag
    const dragN = Math.hypot(telemetry.dragForce[0], telemetry.dragForce[1])
    dragArrow.visible = drag !== null && dragN > 1
    if (drag && dragArrow.visible) {
      mujocoToThree(drag.target[0], drag.target[1], drag.target[2], scratch.v)
      mujocoToThree(-telemetry.dragForce[0], -telemetry.dragForce[1], 0, scratch.d).normalize()
      dragArrow.position.copy(scratch.v)
      dragArrow.setDirection(scratch.d)
      dragArrow.setLength(Math.max(0.08, dragN / 500), 0.1, 0.06)
    }
  }, -1)

  return (
    <>
      <group rotation-x={-Math.PI / 2}>
        {rig.bodies.map(({ body, group }) => (
          <primitive key={body} object={group} />
        ))}
      </group>
      <primitive object={pushArrow} />
      <primitive object={dragArrow} />
      <DragInput sim={sim} pickables={rig.pickables} onInteract={props.onInteract} />
    </>
  )
}

/**
 * Grab any part of the robot and pull: a horizontal spring from the grabbed point to the cursor
 * (HumanoidSim.drag). Elsewhere, pointer input orbits the camera as usual.
 */
function DragInput({ sim, pickables, onInteract }: { sim: HumanoidSim; pickables: Array<T.Mesh>; onInteract: () => void }) {
  const { gl, camera, controls } = useThree()
  // The shell hands out a new callback after the first interaction; re-binding the listeners
  // then would cancel the drag that caused it. Keep the latest callback in a ref instead.
  const interact = useRef(onInteract)
  interact.current = onInteract
  useEffect(() => {
    const canvas = gl.domElement
    const host = canvas.parentElement ?? canvas
    const raycaster = new T.Raycaster()
    const ndc = new T.Vector2()
    const plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
    const hit = new T.Vector3()
    let pointer: number | null = null
    const orbit = () => controls as unknown as { enabled: boolean } | null
    const aim = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
    }
    const down = (event: PointerEvent) => {
      if (pointer !== null || (event.pointerType === 'mouse' && event.button !== 0)) return
      aim(event)
      const [first] = raycaster.intersectObjects(pickables, false)
      if (!first) return
      const body = first.object.userData.body as number
      const p = threeToMujoco(first.point)
      const { xpos, xmat } = sim.data
      const d = [p[0] - xpos[3 * body], p[1] - xpos[3 * body + 1], p[2] - xpos[3 * body + 2]]
      const local: [number, number, number] = [0, 1, 2].map(
        (c) => xmat[9 * body + c] * d[0] + xmat[9 * body + 3 + c] * d[1] + xmat[9 * body + 6 + c] * d[2],
      ) as [number, number, number]
      sim.drag = { body, local, target: p }
      plane.constant = -first.point.y
      pointer = event.pointerId
      const control = orbit()
      if (control) control.enabled = false
      event.stopPropagation()
      event.preventDefault()
      interact.current()
    }
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer || !sim.drag) return
      aim(event)
      if (raycaster.ray.intersectPlane(plane, hit)) sim.drag.target = threeToMujoco(hit)
    }
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return
      pointer = null
      sim.drag = null
      const control = orbit()
      if (control) control.enabled = true
    }
    host.addEventListener('pointerdown', down, { capture: true })
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      host.removeEventListener('pointerdown', down, { capture: true })
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      sim.drag = null
    }
  }, [gl, camera, controls, pickables, sim])
  return null
}

/** Orbit camera that keeps the robot in view: target and camera slide along with the pelvis. */
function CameraRig({ follow, reducedMotion, handle }: { follow: Follow; reducedMotion: boolean; handle: RefObject<StageHandle | null> }) {
  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera, gl, size } = useThree()
  const frame = framing(size.width / Math.max(1, size.height))
  const desired = useMemo(() => new T.Vector3(), [])
  const delta = useMemo(() => new T.Vector3(), [])
  useImperativeHandle(handle, () => ({
    resetCamera: () => {
      const target = new T.Vector3(follow.pelvis.x, frame.look, follow.pelvis.z)
      camera.position.copy(target).add(frame.offset)
      orbit.current?.target.copy(target)
      orbit.current?.update()
    },
    pelvisOnScreen: () => {
      const v = follow.pelvis.clone().project(camera)
      const rect = gl.domElement.getBoundingClientRect()
      return [rect.left + ((v.x + 1) / 2) * rect.width, rect.top + ((1 - v.y) / 2) * rect.height]
    },
    pick: (clientX, clientY) => {
      const rect = gl.domElement.getBoundingClientRect()
      const raycaster = new T.Raycaster()
      raycaster.setFromCamera(new T.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera)
      return raycaster.intersectObjects(follow.pickables, false)[0]?.object.name ?? null
    },
  }), [camera, follow, gl, frame])
  const portrait = frame.look !== LOOK_HEIGHT
  useEffect(() => {
    const { look, offset } = framing(portrait ? 0.5 : 1)
    camera.position.set(follow.pelvis.x + offset.x, look + offset.y, follow.pelvis.z + offset.z)
    orbit.current?.target.set(follow.pelvis.x, look, follow.pelvis.z)
    orbit.current?.update()
  }, [camera, portrait, follow])
  useFrame((_, dt) => {
    const controls = orbit.current
    if (!controls) return
    desired.set(follow.pelvis.x, frame.look, follow.pelvis.z)
    delta.subVectors(desired, controls.target)
    if (!reducedMotion) delta.multiplyScalar(1 - Math.exp(-Math.min(dt, 0.1) * 5))
    controls.target.add(delta)
    camera.position.add(delta)
  })
  return (
    <OrbitControls
      ref={orbit}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.09}
      minDistance={1.1}
      maxDistance={9}
      maxPolarAngle={Math.PI * 0.49}
    />
  )
}

export function RobotStage(props: StageProps) {
  const follow = useMemo<Follow>(() => ({ pelvis: new T.Vector3(0, 0.79, 0), pickables: [] }), [])
  return (
    <Canvas
      className="hr-canvas"
      shadows="percentage"
      dpr={[1, props.mobile ? 2 : 1.5]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 35, near: 0.05, far: 120, position: [DEFAULT_OFFSET.x, LOOK_HEIGHT + DEFAULT_OFFSET.y, DEFAULT_OFFSET.z] }}
    >
      <color attach="background" args={[STUDIO.background]} />
      <fog attach="fog" args={[STUDIO.background, STUDIO.fogNear, STUDIO.fogFar]} />
      <StudioLights follow={follow} mobile={props.mobile} />
      <Floor follow={follow} />
      <Robot {...props} follow={follow} />
      <CameraRig follow={follow} reducedMotion={props.reducedMotion} handle={props.handle} />
    </Canvas>
  )
}
