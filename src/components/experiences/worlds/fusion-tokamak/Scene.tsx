import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react'
import * as T from 'three'

import { isWorldPaused } from '~/lib/world-playback'

import {
  HELIX,
  ITER_LIKE,
  MIRROR,
  TEACHING_TORUS,
  advance,
  createSimulation,
  prime,
  relaunch,
  type SceneId,
  type Simulation,
  type Trail,
} from './scenes'

export type SceneHandle = {
  resetCamera: () => void
  relaunch: () => void
}

/** What the panel reads a few times a second. */
export type SceneStats = { simTime: number; statuses: Array<string>; ready: boolean }

export type SceneProps = {
  scene: SceneId
  pitch: number
  playingRef: RefObject<boolean>
  reducedMotion: boolean
  handle: RefObject<SceneHandle | null>
  statsRef: RefObject<SceneStats>
  onInteract: () => void
}

/** Placeholder palette: pseudo-colours that tell the particles apart. The look pass replaces it. */
const COLORS = {
  ion: new T.Color('#ff9f5a'),
  electron: new T.Color('#6cc6ff'),
  alpha: new T.Color('#ffb347'),
  centre: new T.Color('#7ef0c6'),
  field: '#5a7ea6',
  vessel: '#8aa0b8',
  coil: '#c7a86b',
}

const BACKGROUND = '#07090b'
/** Simulated "reduce motion" picture: run this many real seconds up front, then hold still. */
const PRIME_SECONDS = 8

/** A fading line drawn from a Trail ring buffer (1 px WebGL line; placeholder). */
function TrailLine({ trail, scale, color }: { trail: Trail; scale: number; color: T.Color }) {
  const geometry = useMemo(() => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(trail.capacity * 3), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(trail.capacity * 3), 3).setUsage(T.DynamicDrawUsage))
    g.setDrawRange(0, 0)
    return g
  }, [trail])
  const material = useMemo(
    () => new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
    [],
  )
  const line = useMemo(() => {
    const object = new T.Line(geometry, material)
    // The trail moves every frame; skip culling instead of recomputing bounds.
    object.frustumCulled = false
    return object
  }, [geometry, material])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  useFrame(() => {
    const position = geometry.getAttribute('position') as T.BufferAttribute
    const colors = geometry.getAttribute('color') as T.BufferAttribute
    const count = trail.writeScene(position.array as Float32Array, scale)
    const c = colors.array as Float32Array
    const last = Math.max(1, count - 1)
    for (let k = 0; k < count; k++) {
      const f = 0.12 + 0.88 * (k / last) ** 1.6
      c[3 * k] = color.r * f
      c[3 * k + 1] = color.g * f
      c[3 * k + 2] = color.b * f
    }
    position.needsUpdate = true
    colors.needsUpdate = true
    geometry.setDrawRange(0, count)
  })
  return <primitive object={line} />
}

function Head({ sim, index, color, radius }: { sim: RefObject<Simulation>; index: number; color: T.Color; radius: number }) {
  const mesh = useRef<T.Mesh>(null)
  useFrame(() => {
    const p = sim.current.particles[index]
    if (!mesh.current || !p) return
    const s = p.state
    const k = sim.current.scale
    mesh.current.position.set(s[0] * k, s[2] * k, -s[1] * k)
    mesh.current.visible = p.status === 'running' || p.stoppedFor < 0.4
  })
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[radius, 16, 12]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  )
}

/** Static hardware for each scene: coils, vessel, a floor disc. Placeholder geometry at true size. */
function Hardware({ scene }: { scene: SceneId }) {
  if (scene === 'mirror') {
    const s = 10
    return (
      <group>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[0, side * MIRROR.halfLength * s, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[MIRROR.coilRadius * s, 0.12, 12, 64]} />
            <meshStandardMaterial color={COLORS.coil} roughness={0.5} metalness={0.6} />
          </mesh>
        ))}
      </group>
    )
  }
  if (scene === 'torus' || scene === 'tokamak') {
    const params = scene === 'torus' ? TEACHING_TORUS : ITER_LIKE
    const s = scene === 'torus' ? 10 : 1
    return (
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[params.R0 * s, params.a * s, 32, 128]} />
        <meshStandardMaterial color={COLORS.vessel} transparent opacity={0.07} depthWrite={false} side={T.DoubleSide} />
      </mesh>
    )
  }
  return (
    <mesh position={[0, -HELIX.halfHeight * 100 - 0.2, 0]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[9, 64]} />
      <meshStandardMaterial color="#10161d" />
    </mesh>
  )
}

const HEAD_RADIUS: Record<SceneId, number> = { helix: 0.35, mirror: 0.12, torus: 0.08, tokamak: 0.07 }

function tuples(points: Float32Array): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = []
  for (let i = 0; i + 2 < points.length; i += 3) out.push([points[i], points[i + 1], points[i + 2]])
  return out
}

function FieldLines({ sim }: { sim: Simulation }) {
  const lines = useMemo(() => sim.fieldLines.map(tuples), [sim])
  return (
    <>
      {lines.map((points, i) => (
        <Line key={`${sim.scene}-${i}`} points={points} color={COLORS.field} lineWidth={1} transparent opacity={0.45} />
      ))}
    </>
  )
}

function Rig(props: SceneProps) {
  const { scene, pitch, reducedMotion } = props
  const [sim, setSim] = useState(() => {
    const first = createSimulation(scene, pitch)
    if (reducedMotion) prime(first, PRIME_SECONDS)
    return first
  })
  // Bumped whenever particles are replaced, so the trail lines bind to the new trails.
  const [generation, setGeneration] = useState(0)
  const simRef = useRef(sim)
  simRef.current = sim
  const pitchRef = useRef(pitch)
  pitchRef.current = pitch
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const seen = useRef(sim.particles)
  // The default views are framed for a 16:10 window; back off on narrow (portrait) screens.
  const backOff = Math.max(1, (1.6 / Math.max(0.2, size.width / Math.max(1, size.height))) ** 0.6)
  const backOffRef = useRef(backOff)
  backOffRef.current = backOff

  const resetCamera = () => {
    const { eye, target } = simRef.current.camera
    const k = backOffRef.current
    camera.position.set(target[0] + (eye[0] - target[0]) * k, target[1] + (eye[1] - target[1]) * k, target[2] + (eye[2] - target[2]) * k)
    controls.current?.target.set(...target)
    controls.current?.update()
  }

  useEffect(() => {
    if (simRef.current.scene === scene) return
    const next = createSimulation(scene, pitchRef.current)
    if (reducedMotion) prime(next, PRIME_SECONDS)
    setSim(next)
  }, [scene, reducedMotion])

  useEffect(() => {
    if (simRef.current.pitch === pitch) return
    relaunch(simRef.current, pitch)
    if (reducedMotion) prime(simRef.current, PRIME_SECONDS)
    setGeneration((n) => n + 1)
  }, [pitch, reducedMotion])

  // Every new simulation starts from its default view.
  useEffect(resetCamera, [sim])

  useImperativeHandle(props.handle, () => ({
    resetCamera,
    relaunch() {
      relaunch(simRef.current, simRef.current.pitch)
      if (reducedMotion) prime(simRef.current, PRIME_SECONDS)
      setGeneration((n) => n + 1)
    },
  }))

  useFrame((_, delta) => {
    const current = simRef.current
    if (props.playingRef.current && !isWorldPaused()) advance(current, delta)
    if (current.particles.some((p, i) => p !== seen.current[i]) || current.particles.length !== seen.current.length) {
      seen.current = current.particles
      setGeneration((n) => n + 1)
    }
    const stats = props.statsRef.current
    stats.simTime = current.particles[0]?.time ?? 0
    stats.statuses = current.particles.map((p) => p.status)
    stats.ready = true
  })

  return (
    <>
      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping={!reducedMotion}
        dampingFactor={0.08}
        enablePan={false}
        minDistance={sim.camera.minDistance}
        maxDistance={sim.camera.maxDistance * backOff}
        onStart={props.onInteract}
      />
      <ambientLight intensity={0.6} />
      <directionalLight position={[6, 10, 8]} intensity={1.4} />
      <Hardware scene={sim.scene} />
      <FieldLines sim={sim} />
      {sim.particles.map((p, i) => {
        const color = p.species.chargeNumber < 0 ? COLORS.electron : sim.scene === 'tokamak' ? COLORS.alpha : COLORS.ion
        return (
          <group key={`${sim.scene}-${i}-${generation}`}>
            <TrailLine trail={p.trail} scale={sim.scale} color={color} />
            {p.centre ? <TrailLine trail={p.centre.trail} scale={sim.scale} color={COLORS.centre} /> : null}
            <Head sim={simRef} index={i} color={color} radius={HEAD_RADIUS[sim.scene]} />
          </group>
        )
      })}
    </>
  )
}

export function FusionScene(props: SceneProps) {
  const mobile = typeof window !== 'undefined' && window.innerWidth < 700
  // Poster captures (?capture=1) render at the full device pixel ratio.
  const capture = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('capture') === '1'
  return (
    <Canvas
      className="ft-canvas"
      dpr={[1, mobile || capture ? 2 : 1.5]}
      camera={{ fov: mobile ? 50 : 38, near: 0.01, far: 500, position: [18, 9, 24] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ scene }) => {
        scene.background = new T.Color(BACKGROUND)
      }}
    >
      <Rig {...props} />
    </Canvas>
  )
}
