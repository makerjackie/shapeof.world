import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PDB_DATA, ROLE_COLORS, extractFilteredCloud } from '../pdbData'
import { createOrganicMolecularMaterial } from '../shaders'

type Props = {
  playing: boolean
  speedFactor: number
  jitter: boolean
  reducedMotion: boolean
  isSickle: boolean
}

/**
 * Side-by-side comparison of real PDB 1A3N (normal deoxy-HbA tetramer, soluble)
 * vs real PDB 2HBS (sickle deoxy-HbS octamer fiber contact, polymerizing via hydrophobic Val6 patch).
 */
export function MutationStage({ playing, speedFactor, jitter, reducedMotion, isSickle }: Props) {
  const hbaGroupRef = useRef<THREE.Group>(null)
  const hbsGroupRef = useRef<THREE.Group>(null)
  const hbaMeshRef = useRef<THREE.InstancedMesh>(null)
  const hbaFloatRef = useRef<THREE.InstancedMesh>(null)
  const hbsUpperRef = useRef<THREE.InstancedMesh>(null)
  const hbsMidRef = useRef<THREE.InstancedMesh>(null)
  const hbsLowerRef = useRef<THREE.InstancedMesh>(null)
  const patchRef = useRef<THREE.Mesh>(null)
  const patchLightRef = useRef<THREE.PointLight>(null)
  const tRef = useRef(0)

  const hbaCloud = useMemo(() => extractFilteredCloud(PDB_DATA['1A3N'], { scale: 0.044 }), [])
  const hbsCloud = useMemo(() => extractFilteredCloud(PDB_DATA['2HBS'], { scale: 0.032 }), [])

  const hbaHemes = useMemo(() => {
    return PDB_DATA['1A3N'].bindingSites
      .filter(s => s.id.startsWith('heme-'))
      .map(s => new THREE.Vector3(s.pos[0] * 0.044, s.pos[1] * 0.044, s.pos[2] * 0.044))
  }, [])

  const contactPos = useMemo(() => {
    const s = PDB_DATA['2HBS'].bindingSites.find(b => b.id === 'hbs-fiber-contact')?.pos ?? [0, 0, 0]
    return new THREE.Vector3(s[0] * 0.032, s[1] * 0.032, s[2] * 0.032)
  }, [])

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])

  const hbaMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.08,
      rimColor: '#98d2df',
      rimPower: 2.3,
      rimStrength: 0.46,
    }),
    [],
  )
  const hbsMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.4,
      metalness: 0.1,
      rimColor: '#e8a268',
      rimPower: 2.2,
      rimStrength: 0.5,
    }),
    [],
  )
  const hemeMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#d96b62',
      emissive: '#a8362e',
      emissiveIntensity: 0.72,
      roughness: 0.28,
    }),
    [],
  )

  useEffect(() => {
    const dummy = new THREE.Object3D()
    const fill = (mesh: THREE.InstancedMesh | null, cloud: typeof hbaCloud, radius: number, highlightVal: boolean) => {
      if (!mesh) return
      for (let i = 0; i < cloud.count; i += 1) {
        dummy.position.set(cloud.positions[i * 3], cloud.positions[i * 3 + 1], cloud.positions[i * 3 + 2])
        dummy.scale.setScalar(radius)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        const baseColor = new THREE.Color(ROLE_COLORS[cloud.roles[i]] ?? '#98b4c4')
        if (highlightVal) {
          const dist = Math.hypot(
            cloud.positions[i * 3] - contactPos.x,
            cloud.positions[i * 3 + 1] - contactPos.y,
            cloud.positions[i * 3 + 2] - contactPos.z,
          )
          mesh.setColorAt(i, dist < 0.42 ? new THREE.Color('#ffd166') : baseColor)
        } else {
          mesh.setColorAt(i, baseColor)
        }
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    fill(hbaMeshRef.current, hbaCloud, 0.145, false)
    fill(hbaFloatRef.current, hbaCloud, 0.145, false)
    fill(hbsMidRef.current, hbsCloud, 0.105, true)
    fill(hbsUpperRef.current, hbsCloud, 0.105, true)
    fill(hbsLowerRef.current, hbsCloud, 0.105, true)

    return () => {
      sphereGeo.dispose()
      hbaMat.dispose()
      hbsMat.dispose()
      hemeMat.dispose()
    }
  }, [contactPos, hbaCloud, hbaMat, hbsCloud, hbsMat, hemeMat, sphereGeo])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    if (playing && !reducedMotion) tRef.current += dt * speedFactor
    const t = tRef.current
    const jit = jitter && !reducedMotion ? Math.sin(t * 32) * 0.03 : 0

    // Left: HbA stays freely dispersed & soluble (gentle drift apart)
    if (hbaGroupRef.current) {
      hbaGroupRef.current.rotation.y = t * 0.22
      hbaGroupRef.current.position.y = 0.25 + Math.sin(t * 0.8) * 0.18 + jit
    }
    if (hbaFloatRef.current) {
      hbaFloatRef.current.position.set(
        -0.45 + Math.sin(t * 0.65) * 0.35,
        -1.55 + Math.cos(t * 0.85) * 0.28,
        -0.4 + Math.sin(t * 0.5) * 0.25,
      )
      hbaFloatRef.current.rotation.y = -t * 0.19
      hbaFloatRef.current.rotation.z = t * 0.09
    }

    // Right: HbS stacks repetitively into a stiff helical deoxy-hemoglobin fiber!
    const dockWave = 0.5 + 0.5 * Math.sin(t * 0.9)
    const spacing = isSickle ? 1.56 : THREE.MathUtils.lerp(1.56, 2.05, 1 - dockWave * 0.3)
    if (hbsGroupRef.current) {
      hbsGroupRef.current.rotation.y = t * 0.16
      hbsGroupRef.current.position.y = jit
    }
    if (hbsUpperRef.current) {
      hbsUpperRef.current.position.set(0.28, spacing, -0.18)
      hbsUpperRef.current.rotation.y = 0.35
    }
    if (hbsLowerRef.current) {
      hbsLowerRef.current.position.set(-0.28, -spacing, 0.18)
      hbsLowerRef.current.rotation.y = -0.35
    }
    if (patchRef.current) {
      const pulse = 0.2 + Math.sin(t * 3.4) * 0.06
      patchRef.current.scale.setScalar(isSickle ? pulse * 1.45 : pulse * 0.95)
    }
    if (patchLightRef.current) {
      patchLightRef.current.intensity = isSickle ? 4.2 + Math.sin(t * 3.4) * 1.4 : 2.1
    }
  })

  return (
    <group>
      {/* LEFT: Normal deoxy-HbA (1A3N) — soluble dispersed tetramers */}
      <group position={[-2.95, 0.25, 0]}>
        <group ref={hbaGroupRef}>
          <instancedMesh ref={hbaMeshRef} args={[sphereGeo, hbaMat, hbaCloud.count]} />
          {hbaHemes.map((pos, i) => (
            <mesh key={i} position={pos} material={hemeMat}>
              <sphereGeometry args={[0.17, 12, 10]} />
            </mesh>
          ))}
        </group>
        <instancedMesh ref={hbaFloatRef} args={[sphereGeo, hbaMat, hbaCloud.count]} />
      </group>

      {/* Subtle hairline vertical divider separating soluble HbA vs polymerized HbS */}
      <mesh position={[0, 0, -0.6]}>
        <cylinderGeometry args={[0.008, 0.008, 5.2, 6]} />
        <meshBasicMaterial color="#4e5a64" transparent opacity={0.35} />
      </mesh>

      {/* RIGHT: Sickle deoxy-HbS (2HBS) — Val6 hydrophobic patch polymerizing into fiber */}
      <group ref={hbsGroupRef} position={[2.85, 0, 0]}>
        <instancedMesh ref={hbsUpperRef} args={[sphereGeo, hbsMat, hbsCloud.count]} />
        <instancedMesh ref={hbsMidRef} args={[sphereGeo, hbsMat, hbsCloud.count]} />
        <instancedMesh ref={hbsLowerRef} args={[sphereGeo, hbsMat, hbsCloud.count]} />
        <mesh ref={patchRef} position={contactPos}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#ffd166" transparent opacity={0.78} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        <pointLight ref={patchLightRef} position={[contactPos.x, contactPos.y, contactPos.z + 1.2]} color="#ffd166" intensity={3.8} distance={7.5} decay={2} />
      </group>
    </group>
  )
}
