import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { CodonTranslation } from '../codonEngine'
import { PDB_DATA, ROLE_COLORS, extractFilteredCloud, findSite } from '../pdbData'
import { createOrganicMolecularMaterial } from '../shaders'

type Props = {
  playing: boolean
  speedFactor: number
  jitter: boolean
  reducedMotion: boolean
  chain: CodonTranslation[]
  mutatedCodonIndices: number[]
  onActiveCodonChange?: (index: number) => void
}

/**
 * Real PDB 4V6X human 80S ribosome (60S LSU + 40S SSU + eEF2) translating the user's
 * edited mRNA codon-by-codon through A / P / E tRNA sites as the nascent polypeptide
 * emerges from the exit tunnel and dynamically folds into a helical globule.
 */
export function TranslationStage({ playing, speedFactor, jitter, reducedMotion, chain, mutatedCodonIndices, onActiveCodonChange }: Props) {
  const riboRef = useRef<THREE.InstancedMesh>(null)
  const mrnaTapeRef = useRef<THREE.InstancedMesh>(null)
  const peptideRef = useRef<THREE.InstancedMesh>(null)
  const trnaARef = useRef<THREE.Group>(null)
  const trnaPRef = useRef<THREE.Group>(null)
  const trnaERef = useRef<THREE.Group>(null)
  const ptcLightRef = useRef<THREE.PointLight>(null)
  const ptcGlowRef = useRef<THREE.Mesh>(null)
  const tRef = useRef(7.5)
  const lastCodonRef = useRef(-1)

  const ptcSite = useMemo(() => {
    const p = findSite(PDB_DATA['4V6X'], 'ptc-interface')
    return new THREE.Vector3(p[0] * 0.017, p[1] * 0.017, p[2] * 0.017)
  }, [])

  // Real PDB 4V6X (stride 3 -> ~3,316 real residues from 9,950 backbone points)
  const riboCloud = useMemo(
    () => extractFilteredCloud(PDB_DATA['4V6X'], { stride: 3, scale: 0.017 }),
    [],
  )

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])
  const beadGeo = useMemo(() => new THREE.SphereGeometry(1, 16, 12), [])

  const riboMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.46,
      metalness: 0.06,
      transparent: true,
      opacity: 0.48,
      rimColor: '#98c4d8',
      rimPower: 2.3,
      rimStrength: 0.48,
    }),
    [],
  )
  const mrnaMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#dfc38b',
      roughness: 0.34,
      emissive: '#3e2d10',
      emissiveIntensity: 0.28,
      rimColor: '#ffd166',
      rimStrength: 0.48,
    }),
    [],
  )
  const peptideMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.3,
      metalness: 0.1,
      rimColor: '#ffe4a8',
      rimPower: 2.0,
      rimStrength: 0.52,
    }),
    [],
  )
  const trnaMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#88c4b8',
      roughness: 0.34,
      emissive: '#1e4a44',
      emissiveIntensity: 0.36,
      rimColor: '#b8f0e4',
      rimStrength: 0.5,
    }),
    [],
  )
  const trnaEmptyMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#6b7e88',
      roughness: 0.48,
      transparent: true,
      opacity: 0.68,
      rimColor: '#98b4c4',
      rimStrength: 0.3,
    }),
    [],
  )

  useEffect(() => {
    const dummy = new THREE.Object3D()
    if (riboRef.current) {
      for (let i = 0; i < riboCloud.count; i += 1) {
        dummy.position.set(
          riboCloud.positions[i * 3],
          riboCloud.positions[i * 3 + 1],
          riboCloud.positions[i * 3 + 2],
        )
        dummy.scale.setScalar(0.145)
        dummy.updateMatrix()
        riboRef.current.setMatrixAt(i, dummy.matrix)
        riboRef.current.setColorAt(i, new THREE.Color(ROLE_COLORS[riboCloud.roles[i]] ?? '#6e8c9c'))
      }
      riboRef.current.instanceMatrix.needsUpdate = true
      if (riboRef.current.instanceColor) riboRef.current.instanceColor.needsUpdate = true
    }

    return () => {
      sphereGeo.dispose()
      beadGeo.dispose()
      riboMat.dispose()
      mrnaMat.dispose()
      peptideMat.dispose()
      trnaMat.dispose()
      trnaEmptyMat.dispose()
    }
  }, [beadGeo, mrnaMat, peptideMat, riboCloud, riboMat, sphereGeo, trnaEmptyMat, trnaMat])

  const maxBeads = 24
  const tapeLen = 42
  const mutatedSet = useMemo(() => new Set(mutatedCodonIndices), [mutatedCodonIndices])

  useEffect(() => {
    const pep = peptideRef.current
    if (!pep) return
    for (let i = 0; i < maxBeads; i += 1) {
      const aa = chain[i]
      if (!aa) {
        pep.setColorAt(i, new THREE.Color('#5a6570'))
        continue
      }
      const col = mutatedSet.has(aa.index)
        ? new THREE.Color('#ffd166')
        : new THREE.Color(aa.info.color)
      pep.setColorAt(i, col)
    }
    if (pep.instanceColor) pep.instanceColor.needsUpdate = true
  }, [chain, mutatedSet])

  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    if (playing && !reducedMotion) {
      tRef.current += dt * speedFactor
    }
    const t = tRef.current
    const jit = jitter && !reducedMotion ? Math.sin(t * 29) * 0.025 : 0
    const len = Math.max(1, chain.length)

    // Smooth stepping cycle across codons
    const cycleTotal = len + 2.5
    const stepPos = (t * 0.85) % cycleTotal
    const activeCodon = Math.min(len - 1, Math.floor(stepPos))
    const u = stepPos - Math.floor(stepPos)
    const smoothStep = u * u * (3 - 2 * u)

    if (activeCodon !== lastCodonRef.current) {
      lastCodonRef.current = activeCodon
      onActiveCodonChange?.(activeCodon)
    }

    if (riboRef.current) {
      riboRef.current.rotation.y = Math.sin(t * 0.22) * 0.06
      riboRef.current.position.y = jit
    }

    // Active peptide bond formation pulse at PTC
    const bondPulse = Math.exp(-Math.pow((u - 0.55) / 0.16, 2))
    if (ptcGlowRef.current) {
      ptcGlowRef.current.scale.setScalar(0.18 + bondPulse * 0.26)
    }
    if (ptcLightRef.current) {
      ptcLightRef.current.intensity = 2.6 + bondPulse * 4.5
    }

    // Moving mRNA tape across the decoding cleft
    const tape = mrnaTapeRef.current
    if (tape) {
      for (let i = 0; i < tapeLen; i += 1) {
        const x = -5.6 + i * 0.27 - smoothStep * 0.28
        const wave = Math.sin(i * 0.55 + t * 0.9) * 0.1
        dummy.position.set(x, -0.68 + wave + jit, 1.35 + Math.cos(i * 0.35) * 0.18)
        dummy.scale.setScalar(i % 3 === 0 ? 0.112 : 0.088)
        dummy.updateMatrix()
        tape.setMatrixAt(i, dummy.matrix)
      }
      tape.instanceMatrix.needsUpdate = true
    }

    // tRNA cycle: A site docks in -> P site holds -> E site ejects
    if (trnaARef.current) {
      const dock = THREE.MathUtils.smoothstep(u, 0.0, 0.45)
      trnaARef.current.position.set(
        THREE.MathUtils.lerp(2.4, 0.72, dock) + jit,
        THREE.MathUtils.lerp(1.4, -0.05, dock),
        THREE.MathUtils.lerp(2.3, 1.45, dock),
      )
      trnaARef.current.rotation.z = THREE.MathUtils.lerp(-0.5, -0.1, dock)
    }
    if (trnaPRef.current) {
      trnaPRef.current.position.set(0.05 - smoothStep * 0.12, 0.02 + jit, 1.48)
      trnaPRef.current.rotation.z = 0.08 + smoothStep * 0.15
    }
    if (trnaERef.current) {
      const eject = THREE.MathUtils.smoothstep(u, 0.45, 1.0)
      trnaERef.current.position.set(
        THREE.MathUtils.lerp(-0.72, -2.55, eject) - jit,
        THREE.MathUtils.lerp(-0.04, 1.25, eject),
        THREE.MathUtils.lerp(1.42, 2.25, eject),
      )
      trnaERef.current.rotation.z = THREE.MathUtils.lerp(0.25, 0.75, eject)
    }

    // Emerging polypeptide chain growing & folding into compact alpha-helix-like coil
    const pep = peptideRef.current
    if (pep) {
      const visible = Math.min(maxBeads, Math.min(len, activeCodon + 1))
      for (let i = 0; i < maxBeads; i += 1) {
        if (i < visible) {
          const distFromTip = visible - 1 - i
          if (distFromTip < 3) {
            // Inside exit tunnel rising straight up from PTC
            dummy.position.set(
              0.12 + Math.sin(i * 1.1) * 0.1,
              0.55 + distFromTip * 0.38,
              1.82 - distFromTip * 0.08,
            )
          } else {
            // Emerging & dynamically folding into compact coiled globule above 60S
            const f = distFromTip - 3
            const foldProgress = Math.min(1, f / 6)
            const helixAngle = f * 1.45 + t * 0.32
            const rad = THREE.MathUtils.lerp(0.22, 0.62, foldProgress)
            dummy.position.set(
              0.48 + Math.cos(helixAngle) * rad + f * 0.2,
              1.85 + Math.sin(helixAngle) * (rad * 0.72) + f * 0.14 + jit,
              1.68 + Math.sin(helixAngle * 0.7) * 0.45,
            )
          }
          const isMut = mutatedSet.has(i)
          dummy.scale.setScalar(isMut ? 0.28 : 0.22)
        } else {
          dummy.scale.setScalar(0.001)
        }
        dummy.updateMatrix()
        pep.setMatrixAt(i, dummy.matrix)
      }
      pep.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      {/* Real PDB 4V6X human 80S ribosome */}
      <instancedMesh ref={riboRef} args={[sphereGeo, riboMat, riboCloud.count]} />
      <mesh ref={ptcGlowRef} position={ptcSite}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.68} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={ptcLightRef} position={[ptcSite.x, ptcSite.y, ptcSite.z + 1.5]} color="#ffd166" intensity={2.8} distance={7} decay={2} />

      {/* Live mRNA tape */}
      <instancedMesh ref={mrnaTapeRef} args={[beadGeo, mrnaMat, tapeLen]} />

      {/* tRNA A / P / E site carriers */}
      <group ref={trnaARef}>
        <mesh material={trnaMat}>
          <capsuleGeometry args={[0.14, 0.72, 6, 12]} />
        </mesh>
        <mesh position={[0.18, 0.22, 0]} rotation={[0, 0, Math.PI / 2]} material={trnaMat}>
          <capsuleGeometry args={[0.1, 0.36, 6, 10]} />
        </mesh>
      </group>
      <group ref={trnaPRef}>
        <mesh material={trnaMat}>
          <capsuleGeometry args={[0.14, 0.72, 6, 12]} />
        </mesh>
        <mesh position={[0.18, 0.22, 0]} rotation={[0, 0, Math.PI / 2]} material={trnaMat}>
          <capsuleGeometry args={[0.1, 0.36, 6, 10]} />
        </mesh>
      </group>
      <group ref={trnaERef}>
        <mesh material={trnaEmptyMat}>
          <capsuleGeometry args={[0.13, 0.68, 6, 12]} />
        </mesh>
      </group>

      {/* Growing & folding polypeptide chain */}
      <instancedMesh ref={peptideRef} args={[beadGeo, peptideMat, maxBeads]} />
    </group>
  )
}
