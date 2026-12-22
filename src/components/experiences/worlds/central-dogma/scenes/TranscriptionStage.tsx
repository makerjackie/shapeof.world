import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PDB_DATA, ROLE_COLORS, extractFilteredCloud, findSite } from '../pdbData'
import { createOrganicMolecularMaterial } from '../shaders'

type Props = {
  playing: boolean
  speedFactor: number
  jitter: boolean
  reducedMotion: boolean
  mrna: string
  mutatedCodonIndices: number[]
}

const BASE_COLORS: Record<string, string> = {
  A: '#6cc4b8',
  U: '#e8a258',
  G: '#ffd166',
  C: '#7ba4d1',
}

/**
 * Real PDB 5FLM transcribing mammalian RNA Polymerase II reading the template strand
 * inside an open transcription bubble and emitting the user's live edited mRNA sequence.
 */
export function TranscriptionStage({ playing, speedFactor, jitter, reducedMotion, mrna, mutatedCodonIndices }: Props) {
  const polRef = useRef<THREE.InstancedMesh>(null)
  const dnaARef = useRef<THREE.InstancedMesh>(null)
  const dnaBRef = useRef<THREE.InstancedMesh>(null)
  const mrnaRef = useRef<THREE.InstancedMesh>(null)
  const activeLightRef = useRef<THREE.PointLight>(null)
  const activeGlowRef = useRef<THREE.Mesh>(null)
  const tRef = useRef(5.2)

  const activeSite = useMemo(() => {
    const s = findSite(PDB_DATA['5FLM'], 'pol2-active-site')
    return new THREE.Vector3(s[0] * 0.033, s[1] * 0.033, s[2] * 0.033)
  }, [])

  // Real PDB 5FLM (stride 2 -> ~1,988 real residues for velvety cryo-EM density)
  const polCloud = useMemo(
    () => extractFilteredCloud(PDB_DATA['5FLM'], { stride: 2, scale: 0.033 }),
    [],
  )

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])
  const baseGeo = useMemo(() => new THREE.SphereGeometry(1, 12, 10), [])

  const polMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.44,
      metalness: 0.06,
      transparent: true,
      opacity: 0.46,
      rimColor: '#90c8dc',
      rimPower: 2.3,
      rimStrength: 0.52,
    }),
    [],
  )
  const dnaMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#d8e0e6',
      roughness: 0.36,
      rimColor: '#8cbdd4',
      rimStrength: 0.4,
    }),
    [],
  )
  const mrnaMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.28,
      emissive: '#3a2a12',
      emissiveIntensity: 0.32,
      rimColor: '#ffd166',
      rimStrength: 0.55,
    }),
    [],
  )

  useEffect(() => {
    const dummy = new THREE.Object3D()
    if (polRef.current) {
      for (let i = 0; i < polCloud.count; i += 1) {
        dummy.position.set(
          polCloud.positions[i * 3],
          polCloud.positions[i * 3 + 1],
          polCloud.positions[i * 3 + 2],
        )
        dummy.scale.setScalar(0.145)
        dummy.updateMatrix()
        polRef.current.setMatrixAt(i, dummy.matrix)
        polRef.current.setColorAt(i, new THREE.Color(ROLE_COLORS[polCloud.roles[i]] ?? '#688c9c'))
      }
      polRef.current.instanceMatrix.needsUpdate = true
      if (polRef.current.instanceColor) polRef.current.instanceColor.needsUpdate = true
    }

    return () => {
      sphereGeo.dispose()
      baseGeo.dispose()
      polMat.dispose()
      dnaMat.dispose()
      mrnaMat.dispose()
    }
  }, [baseGeo, dnaMat, mrnaMat, polCloud, polMat, sphereGeo])

  const dnaLen = 58
  const maxMrna = 60
  const mutatedSet = useMemo(() => new Set(mutatedCodonIndices), [mutatedCodonIndices])

  useEffect(() => {
    const mr = mrnaRef.current
    if (!mr) return
    for (let i = 0; i < maxMrna; i += 1) {
      const ch = mrna[i] ?? 'A'
      const codonIdx = Math.floor(i / 3)
      const isMut = mutatedSet.has(codonIdx)
      const col = new THREE.Color(isMut ? '#ff9f43' : (BASE_COLORS[ch] ?? '#e8a258'))
      mr.setColorAt(i, col)
    }
    if (mr.instanceColor) mr.instanceColor.needsUpdate = true
  }, [mrna, mutatedSet])

  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    if (playing && !reducedMotion) {
      tRef.current += dt * speedFactor
    }
    const t = tRef.current
    const jit = jitter && !reducedMotion ? Math.sin(t * 31) * 0.025 : 0

    if (polRef.current) {
      polRef.current.rotation.y = Math.sin(t * 0.25) * 0.06
      polRef.current.position.y = jit
    }
    if (activeGlowRef.current) {
      const pulse = 0.22 + Math.sin(t * 3.8) * 0.07
      activeGlowRef.current.scale.setScalar(pulse)
    }
    if (activeLightRef.current) {
      activeLightRef.current.intensity = 3.2 + Math.sin(t * 3.8) * 1.1
    }

    const dA = dnaARef.current
    const dB = dnaBRef.current
    const mr = mrnaRef.current
    if (!dA || !dB || !mr) return

    for (let i = 0; i < dnaLen; i += 1) {
      const x = -5.6 + (i / (dnaLen - 1)) * 11.2
      const bubble = Math.exp(-Math.pow(x / 1.85, 2))
      const twist = x * 1.45 - t * 1.35
      const r = 0.56 * (1 - bubble) + 0.14
      const sep = bubble * 1.12

      dummy.position.set(x, sep + Math.sin(twist) * r + jit, Math.cos(twist) * r)
      dummy.scale.setScalar(0.115)
      dummy.updateMatrix()
      dA.setMatrixAt(i, dummy.matrix)

      dummy.position.set(x, -sep - Math.sin(twist) * r - jit, -Math.cos(twist) * r)
      dummy.scale.setScalar(0.115)
      dummy.updateMatrix()
      dB.setMatrixAt(i, dummy.matrix)
    }

    const len = Math.min(maxMrna, mrna.length)
    const growth = ((t * 4.2) % (len + 6))
    const visibleCount = Math.min(len, Math.max(8, Math.floor(growth)))
    for (let i = 0; i < maxMrna; i += 1) {
      if (i < visibleCount) {
        const tailIdx = visibleCount - 1 - i
        if (tailIdx < 8) {
          // Inside DNA-RNA hybrid bubble paired against template strand
          dummy.position.set(0.45 - tailIdx * 0.25, -0.15 + tailIdx * 0.12 + jit, 1.45)
        } else {
          // Single-strand mRNA graceful exit tail curving out upper-left
          const ex = tailIdx - 8
          dummy.position.set(
            -1.55 - ex * 0.22,
            0.8 + Math.sin(ex * 0.45 - t * 1.4) * 0.42 + ex * 0.095 + jit,
            1.55 + Math.cos(ex * 0.38 - t * 1.1) * 0.42,
          )
        }
        const codonIdx = Math.floor(i / 3)
        dummy.scale.setScalar(mutatedSet.has(codonIdx) ? 0.185 : 0.148)
      } else {
        dummy.scale.setScalar(0.001)
      }
      dummy.updateMatrix()
      mr.setMatrixAt(i, dummy.matrix)
    }

    dA.instanceMatrix.needsUpdate = true
    dB.instanceMatrix.needsUpdate = true
    mr.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={polRef} args={[sphereGeo, polMat, polCloud.count]} />
      <mesh ref={activeGlowRef} position={activeSite}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={activeLightRef} position={activeSite} color="#ffd166" intensity={3.2} distance={6.5} decay={2} />

      <instancedMesh ref={dnaARef} args={[baseGeo, dnaMat, dnaLen]} />
      <instancedMesh ref={dnaBRef} args={[baseGeo, dnaMat, dnaLen]} />
      <instancedMesh ref={mrnaRef} args={[baseGeo, mrnaMat, maxMrna]} />
    </group>
  )
}
