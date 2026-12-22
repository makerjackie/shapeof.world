import { type ComponentRef, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { CodonTranslation } from './codonEngine'
import { STAGES, type StageId } from './kinetics'
import { createBokehPointsMaterial, createCytoplasmBackdropMaterial } from './shaders'
import { KinesinStage } from './scenes/KinesinStage'
import { ReplicationStage } from './scenes/ReplicationStage'
import { TranscriptionStage } from './scenes/TranscriptionStage'
import { TranslationStage } from './scenes/TranslationStage'
import { MutationStage } from './scenes/MutationStage'

type SceneProps = {
  stage: StageId
  playing: boolean
  speedFactor: number
  jitter: boolean
  reducedMotion: boolean
  resetSignal: number
  mrna: string
  chain: CodonTranslation[]
  mutatedCodonIndices: number[]
  isSickle: boolean
  onInteract: () => void
  onActiveCodonChange?: (index: number) => void
}


function CytoplasmAtmosphere({ reducedMotion }: { reducedMotion: boolean }) {
  const domeMat = useMemo(() => createCytoplasmBackdropMaterial(), [])
  const filamentGeos = useMemo(() => {
    const specs: Array<[number, number, number, number, number]> = [
      [-10, 4.5, -13, 0.14, 0.35],
      [9.5, 5.2, -15, 0.18, -0.45],
      [-7.5, -4.2, -12, 0.16, -0.25],
      [8.0, -3.5, -14, 0.12, 0.28],
    ]
    return specs.map(([x, y, z, r, rot], i) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-8, -2, 0),
        new THREE.Vector3(-2, 0.8 * (i % 2 ? 1 : -1), 0.6),
        new THREE.Vector3(3, -0.6 * (i % 2 ? 1 : -1), -0.4),
        new THREE.Vector3(8, 2.2, 0),
      ])
      return { geo: new THREE.TubeGeometry(curve, 24, r, 6, false), pos: [x, y, z] as [number, number, number], rot }
    })
  }, [])

  useEffect(() => () => {
    domeMat.dispose()
    filamentGeos.forEach(f => f.geo.dispose())
  }, [domeMat, filamentGeos])

  useFrame((_, rawDelta) => {
    if (!reducedMotion) domeMat.uniforms.uTime.value += Math.min(rawDelta, 0.05)
  })

  return (
    <group>
      <mesh material={domeMat}>
        <sphereGeometry args={[34, 32, 24]} />
      </mesh>
      {filamentGeos.map((f, i) => (
        <mesh key={i} geometry={f.geo} position={f.pos} rotation={[0.1, 0.15 * i, f.rot]}>
          <meshBasicMaterial color="#1f3b4d" transparent opacity={0.18} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

function CytoplasmBokeh({ reducedMotion }: { reducedMotion: boolean }) {
  const mat = useMemo(() => createBokehPointsMaterial(), [])
  const geo = useMemo(() => {
    const count = 420
    const positions = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)
    const colors = new Float32Array(count * 3)
    const cCool = new THREE.Color('#5a8ea6')
    const cWarm = new THREE.Color('#ffd166')
    const cSoft = new THREE.Color('#9cb8c4')

    for (let i = 0; i < count; i += 1) {
      // Deterministic pseudo-random distribution (stable SSR & reproducible posters)
      const s1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453
      const s2 = Math.sin(i * 39.3468 + 11.135) * 24634.6345
      const s3 = Math.sin(i * 73.1562 + 52.871) * 19583.4217
      const r1 = s1 - Math.floor(s1)
      const r2 = s2 - Math.floor(s2)
      const r3 = s3 - Math.floor(s3)
      positions[i * 3] = (r1 - 0.5) * 26
      positions[i * 3 + 1] = (r2 - 0.5) * 15
      positions[i * 3 + 2] = -17 + r3 * 22
      sizes[i] = 2.4 + r1 * 8.5
      phases[i] = r2 * Math.PI * 2
      const pick = i % 11 === 0 ? cWarm : i % 3 === 0 ? cSoft : cCool
      colors[i * 3] = pick.r
      colors[i * 3 + 1] = pick.g
      colors[i * 3 + 2] = pick.b
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    g.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    return g
  }, [])

  const { gl } = useThree()
  useEffect(() => {
    mat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2)
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, gl, mat])

  useFrame((_, rawDelta) => {
    if (!reducedMotion) {
      mat.uniforms.uTime.value += Math.min(rawDelta, 0.05)
    }
  })

  return <points geometry={geo} material={mat} />
}

function CameraRig({ stage, resetSignal, onInteract }: { stage: StageId; resetSignal: number; onInteract: () => void }) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera, size } = useThree()
  const goalPos = useRef(new THREE.Vector3(-3.1, 1.55, 11.8))
  const goalTarget = useRef(new THREE.Vector3(0.25, 1.25, 0))
  const transitioning = useRef(true)

  useEffect(() => {
    const def = STAGES.find(s => s.id === stage) ?? STAGES[0]
    const portraitFactor = size.width < size.height ? Math.min(1.85, (size.height / Math.max(1, size.width)) * 0.85) : 1
    goalPos.current.set(def.cameraPos[0], def.cameraPos[1], def.cameraPos[2] * portraitFactor)
    goalTarget.current.set(...def.cameraTarget)
    transitioning.current = true
  }, [stage, resetSignal, size.width, size.height])

  useFrame((_, rawDelta) => {
    if (!transitioning.current || !controlsRef.current) return
    const k = 1 - Math.exp(-Math.min(rawDelta, 0.05) * 4.5)
    camera.position.lerp(goalPos.current, k)
    controlsRef.current.target.lerp(goalTarget.current, k)
    controlsRef.current.update()
    if (
      camera.position.distanceTo(goalPos.current) < 0.02
      && controlsRef.current.target.distanceTo(goalTarget.current) < 0.02
    ) {
      transitioning.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={3.6}
      maxDistance={20}
      maxPolarAngle={Math.PI * 0.88}
      minPolarAngle={Math.PI * 0.12}
      onStart={() => {
        transitioning.current = false
        onInteract()
      }}
    />
  )
}

export function CentralDogmaScene(props: SceneProps) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [-3.1, 1.55, 11.8], fov: 38, near: 0.1, far: 70 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
        preserveDrawingBuffer: true,
      }}
      style={{ width: '100%', height: '100%', background: '#07090b' }}
    >
      <color attach="background" args={['#07090b']} />
      <fog attach="fog" args={['#091117', 12.5, 32]} />

      {/* Drew Berry dark-field 3-point molecular lighting rig */}
      <hemisphereLight args={['#a9d2e4', '#162028', 0.58]} />
      <directionalLight position={[7, 9, 8]} intensity={1.75} color="#f6eedc" />
      <directionalLight position={[-8, 2, -6]} intensity={0.92} color="#66a7c7" />
      <directionalLight position={[0, -6, 6]} intensity={0.34} color="#3a5368" />

      <CytoplasmAtmosphere reducedMotion={props.reducedMotion} />
      <CytoplasmBokeh reducedMotion={props.reducedMotion} />

      {props.stage === 'kinesin' && (
        <KinesinStage
          playing={props.playing}
          speedFactor={props.speedFactor}
          jitter={props.jitter}
          reducedMotion={props.reducedMotion}
        />
      )}
      {props.stage === 'replication' && (
        <ReplicationStage
          playing={props.playing}
          speedFactor={props.speedFactor}
          jitter={props.jitter}
          reducedMotion={props.reducedMotion}
        />
      )}
      {props.stage === 'transcription' && (
        <TranscriptionStage
          playing={props.playing}
          speedFactor={props.speedFactor}
          jitter={props.jitter}
          reducedMotion={props.reducedMotion}
          mrna={props.mrna}
          mutatedCodonIndices={props.mutatedCodonIndices}
        />
      )}
      {props.stage === 'translation' && (
        <TranslationStage
          playing={props.playing}
          speedFactor={props.speedFactor}
          jitter={props.jitter}
          reducedMotion={props.reducedMotion}
          chain={props.chain}
          mutatedCodonIndices={props.mutatedCodonIndices}
          onActiveCodonChange={props.onActiveCodonChange}
        />
      )}
      {props.stage === 'mutation' && (
        <MutationStage
          playing={props.playing}
          speedFactor={props.speedFactor}
          jitter={props.jitter}
          reducedMotion={props.reducedMotion}
          isSickle={props.isSickle}
        />
      )}

      <CameraRig stage={props.stage} resetSignal={props.resetSignal} onInteract={props.onInteract} />
    </Canvas>
  )
}
