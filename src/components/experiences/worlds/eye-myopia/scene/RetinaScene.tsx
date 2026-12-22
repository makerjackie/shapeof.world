import { type ComponentRef, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { ColorVisionMode } from '../model/optics'

export type RetinaZone = 'fovea' | 'parafovea' | 'periphery' | 'disc'

interface RetinaSceneProps {
  zone: RetinaZone
  colorVision: ColorVisionMode
  playing: boolean
  onInteraction: () => void
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const ZONE_CAMERA: Record<RetinaZone, { pos: [number, number, number]; target: [number, number, number] }> = {
  fovea: { pos: [0.3, 3.1, 6.2], target: [0.4, 0.35, 0.0] },
  parafovea: { pos: [2.6, 3.4, 6.6], target: [1.5, 0.35, 0.4] },
  periphery: { pos: [-4.1, 3.6, 7.0], target: [-2.6, 0.4, -0.3] },
  disc: { pos: [5.6, 3.4, 6.2], target: [4.0, 0.25, -0.3] },
}

function coneColor(type: 'S' | 'M' | 'L', cv: ColorVisionMode): string {
  if (cv === 'protanopia' && type === 'L') return '#3d4550'
  if (cv === 'deuteranopia' && type === 'M') return '#3d4550'
  if (cv === 'tritanopia' && type === 'S') return '#3d4550'
  if (type === 'S') return '#5c9de0'
  if (type === 'M') return '#49b596'
  return '#d97b62'
}

/** Organic sculpted photoreceptor cone geometry (bulbous inner segment + tapered rounded outer tip). */
function buildOrganicConeGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.072, 0.03),
    new THREE.Vector2(0.105, 0.16),
    new THREE.Vector2(0.112, 0.32),
    new THREE.Vector2(0.095, 0.46),
    new THREE.Vector2(0.068, 0.62),
    new THREE.Vector2(0.044, 0.80),
    new THREE.Vector2(0.026, 0.94),
    new THREE.Vector2(0.0, 1.0),
  ]
  const geo = new THREE.LatheGeometry(pts, 20)
  geo.computeVertexNormals()
  return geo
}

/** Organic sculpted rod geometry (slender rounded cylinder with subtle swollen synaptic base). */
function buildOrganicRodGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.052, 0.04),
    new THREE.Vector2(0.060, 0.22),
    new THREE.Vector2(0.050, 0.38),
    new THREE.Vector2(0.048, 0.86),
    new THREE.Vector2(0.040, 0.96),
    new THREE.Vector2(0.0, 1.0),
  ]
  const geo = new THREE.LatheGeometry(pts, 18)
  geo.computeVertexNormals()
  return geo
}

function PhotoreceptorField({ zone, colorVision, playing, onInteraction }: RetinaSceneProps) {
  const { camera } = useThree()
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const rodsRef = useRef<THREE.InstancedMesh>(null)
  const conesSRef = useRef<THREE.InstancedMesh>(null)
  const conesMRef = useRef<THREE.InstancedMesh>(null)
  const conesLRef = useRef<THREE.InstancedMesh>(null)
  const targetPos = useMemo(() => new THREE.Vector3(...ZONE_CAMERA[zone].pos), [zone])
  const targetLook = useMemo(() => new THREE.Vector3(...ZONE_CAMERA[zone].target), [zone])

  const rodGeo = useMemo(() => buildOrganicRodGeo(), [])
  const coneGeo = useMemo(() => buildOrganicConeGeo(), [])

  useEffect(() => {
    return () => {
      rodGeo.dispose()
      coneGeo.dispose()
    }
  }, [rodGeo, coneGeo])

  const layout = useMemo(() => {
    const rng = seededRandom(4207)
    const rods: { x: number; z: number; h: number; r: number }[] = []
    const conesS: { x: number; z: number; h: number; r: number }[] = []
    const conesM: { x: number; z: number; h: number; r: number }[] = []
    const conesL: { x: number; z: number; h: number; r: number }[] = []

    const discX = 4.0
    const discZ = -0.3
    const discR = 1.45

    for (let i = 0; i < 920; i++) {
      const ang = rng() * Math.PI * 2
      const rad = Math.sqrt(rng()) * 7.8
      const x = Math.cos(ang) * rad
      const z = Math.sin(ang) * rad

      if (Math.hypot(x - discX, z - discZ) < discR) continue

      const distFovea = Math.hypot(x, z)
      const isFovea = distFovea < 1.75
      const coneProb = isFovea ? 0.94 : distFovea < 3.2 ? 0.44 : 0.14
      const rScale = 0.88 + rng() * 0.24

      if (rng() < coneProb) {
        const u = rng()
        const h = isFovea ? 0.82 + rng() * 0.18 : 0.66 + rng() * 0.16
        if (u < 0.10 && distFovea > 0.35) conesS.push({ x, z, h, r: rScale })
        else if (u < 0.44) conesM.push({ x, z, h, r: rScale })
        else conesL.push({ x, z, h, r: rScale })
      } else {
        rods.push({ x, z, h: 1.08 + rng() * 0.24, r: rScale })
      }
    }
    return { rods, conesS, conesM, conesL }
  }, [])

  const floorY = (x: number, z: number) => {
    const r = Math.hypot(x, z)
    const foveaDip = -0.32 * Math.exp(-(r * r) / 1.8)
    return 0.022 * r * r + foveaDip
  }

  useEffect(() => {
    const dummy = new THREE.Object3D()
    const fill = (mesh: THREE.InstancedMesh | null, list: { x: number; z: number; h: number; r: number }[]) => {
      if (!mesh) return
      list.forEach((p, idx) => {
        const y = floorY(p.x, p.z)
        dummy.position.set(p.x, y, p.z)
        dummy.rotation.set(p.z * 0.025, (idx * 1.7) % (Math.PI * 2), -p.x * 0.025)
        dummy.scale.set(p.r, p.h, p.r)
        dummy.updateMatrix()
        mesh.setMatrixAt(idx, dummy.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
    fill(rodsRef.current, layout.rods)
    fill(conesSRef.current, layout.conesS)
    fill(conesMRef.current, layout.conesM)
    fill(conesLRef.current, layout.conesL)
  }, [layout])

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta)
    if (playing && state.clock.elapsedTime > 0.1) {
      camera.position.lerp(targetPos, Math.min(1, dt * 2.4))
      if (controlsRef.current) {
        controlsRef.current.target.lerp(targetLook, Math.min(1, dt * 2.6))
        controlsRef.current.update()
      }
    }
  })

  const nerveBundles = useMemo(() => {
    const lines: THREE.Vector3[][] = []
    for (let i = 0; i < 18; i++) {
      const ang = (Math.PI * 2 * i) / 18
      const pts: THREE.Vector3[] = []
      for (let s = 0; s <= 12; s++) {
        const t = s / 12
        const r = 1.28 - t * 1.05
        const x = 4.0 + Math.cos(ang) * r * (1.25 + t * 0.6)
        const z = -0.3 + Math.sin(ang) * r * 1.1
        const y = floorY(x, z) + 0.08 - t * 0.36
        pts.push(new THREE.Vector3(x, y, z))
      }
      lines.push(pts)
    }
    return lines
  }, [])

  return (
    <>
      <color attach="background" args={['#06080c']} />
      <fog attach="fog" args={['#06080c', 6.5, 16.5]} />
      <ambientLight intensity={0.22} color="#9db4cc" />
      <directionalLight position={[-5, 8, 4]} intensity={1.7} color="#ffe9cc" />
      <directionalLight position={[6, 3, -5]} intensity={1.15} color="#6ea8e0" />
      <pointLight position={[0, 1.8, 0.2]} intensity={3.8} distance={7.5} color="#ffd166" />
      <pointLight position={[4.0, 1.4, -0.3]} intensity={2.4} distance={5.5} color="#e8b878" />

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        minDistance={2.8}
        maxDistance={12.5}
        maxPolarAngle={Math.PI * 0.46}
        onStart={onInteraction}
      />

      {/* Velvety curved RPE floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]}>
        <circleGeometry args={[9.0, 64]} />
        <meshStandardMaterial color="#140d10" roughness={0.92} metalness={0.05} />
      </mesh>

      {/* Subtle golden fovea light well */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]}>
        <ringGeometry args={[1.65, 1.72, 64]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.42} side={THREE.DoubleSide} />
      </mesh>

      {/* Optic Disc (Blind Spot) depression */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4.0, 0.28, -0.3]}>
        <circleGeometry args={[1.38, 48]} />
        <meshStandardMaterial color="#1e1714" emissive="#402b18" emissiveIntensity={0.45} roughness={0.82} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4.0, 0.30, -0.3]}>
        <ringGeometry args={[1.34, 1.42, 48]} />
        <meshBasicMaterial color="#e8b474" transparent opacity={0.58} side={THREE.DoubleSide} />
      </mesh>

      {/* Converging Nerve Fiber Bundles */}
      {nerveBundles.map((pts, idx) => (
        <mesh key={idx}>
          <tubeGeometry args={[new THREE.CatmullRomCurve3(pts), 16, 0.032, 8, false]} />
          <meshStandardMaterial color="#d4ab6a" emissive="#5c3d14" emissiveIntensity={0.32} roughness={0.45} />
        </mesh>
      ))}

      {/* Organic Rods (pearlescent silver-slate) */}
      <instancedMesh ref={rodsRef} args={[rodGeo, undefined, layout.rods.length]}>
        <meshStandardMaterial color="#8fa0b2" emissive="#1c2733" emissiveIntensity={0.22} roughness={0.38} metalness={0.18} />
      </instancedMesh>

      {/* S-Cones */}
      <instancedMesh ref={conesSRef} args={[coneGeo, undefined, layout.conesS.length]}>
        <meshStandardMaterial
          color={coneColor('S', colorVision)}
          emissive={colorVision === 'tritanopia' ? '#000000' : '#1a4278'}
          emissiveIntensity={0.38}
          roughness={0.32}
          metalness={0.12}
        />
      </instancedMesh>

      {/* M-Cones */}
      <instancedMesh ref={conesMRef} args={[coneGeo, undefined, layout.conesM.length]}>
        <meshStandardMaterial
          color={coneColor('M', colorVision)}
          emissive={colorVision === 'deuteranopia' ? '#000000' : '#145243'}
          emissiveIntensity={0.36}
          roughness={0.32}
          metalness={0.12}
        />
      </instancedMesh>

      {/* L-Cones */}
      <instancedMesh ref={conesLRef} args={[coneGeo, undefined, layout.conesL.length]}>
        <meshStandardMaterial
          color={coneColor('L', colorVision)}
          emissive={colorVision === 'protanopia' ? '#000000' : '#6e2f1e'}
          emissiveIntensity={0.36}
          roughness={0.32}
          metalness={0.12}
        />
      </instancedMesh>
    </>
  )
}

export function RetinaScene(props: RetinaSceneProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 40, near: 0.1, far: 50, position: ZONE_CAMERA[props.zone].pos }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
      style={{ width: '100%', height: '100%', display: 'block', background: '#06080c' }}
    >
      <PhotoreceptorField {...props} />
    </Canvas>
  )
}
