import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PDB_DATA, extractFilteredCloud, findSite } from '../pdbData'
import { createOrganicMolecularMaterial, createVesicleMaterial } from '../shaders'

type Props = {
  playing: boolean
  speedFactor: number
  jitter: boolean
  reducedMotion: boolean
}

/**
 * First-frame hero hook: real PDB 3J8Y kinesin-1 motor dimer walking hand-over-hand
 * along a 13-protofilament microtubule (8 nm step per ATP hydrolyzed), towing a
 * translucent secretory cargo vesicle.
 */
export function KinesinStage({ playing, speedFactor, jitter, reducedMotion }: Props) {
  const mtRef = useRef<THREE.InstancedMesh>(null)
  const headARef = useRef<THREE.InstancedMesh>(null)
  const headBRef = useRef<THREE.InstancedMesh>(null)
  const headAGroupRef = useRef<THREE.Group>(null)
  const headBGroupRef = useRef<THREE.Group>(null)
  const stalkLineRef = useRef<THREE.Mesh>(null)
  const linkerARef = useRef<THREE.Mesh>(null)
  const linkerBRef = useRef<THREE.Mesh>(null)
  const vesicleGroupRef = useRef<THREE.Group>(null)
  const atpFlashRef = useRef<THREE.Mesh>(null)
  const atpLightRef = useRef<THREE.PointLight>(null)
  const cargoCoreRef = useRef<THREE.InstancedMesh>(null)
  const walkGroupRef = useRef<THREE.Group>(null)
  const phaseRef = useRef(0.15)
  const timeRef = useRef(0)

  const kinesinCenter = useMemo(() => findSite(PDB_DATA['3J8Y'], 'mt-interface'), [])
  const atpSiteLocal = useMemo(() => {
    const p = findSite(PDB_DATA['3J8Y'], 'atp-pocket')
    return new THREE.Vector3(
      (p[2] - kinesinCenter[2]) * 0.036,
      (p[1] - kinesinCenter[1]) * 0.036,
      -(p[0] - kinesinCenter[0]) * 0.036,
    )
  }, [kinesinCenter])

  // Real 3J8Y kinesin motor head C-alpha trace (330 real atoms)
  const headCloud = useMemo(() => {
    return extractFilteredCloud(PDB_DATA['3J8Y'], {
      includeRoles: ['kinesin-motor'],
      scale: 0.028,
      centerOffset: kinesinCenter,
      rotateY90: 'cw',
    })
  }, [kinesinCenter])

  // 13-protofilament microtubule lattice (alternating alpha/beta tubulin dimers, 3-start helical pitch)
  const mtData = useMemo(() => {
    const protofilaments = 13
    const rings = 30
    const radius = 1.08
    const monomerStepX = 0.62 // ~4 nm scaled proportionally to 8 nm dimer step = 1.24 units
    const helicalOffsetPerPF = (1.5 * monomerStepX) / protofilaments // 3-monomer B-lattice helical pitch
    const total = protofilaments * rings
    const matrices: THREE.Matrix4[] = []
    const colors: THREE.Color[] = []
    const dummy = new THREE.Object3D()
    const colAlpha = new THREE.Color('#46677d')
    const colBeta = new THREE.Color('#809dac')
    const colTrackHighlight = new THREE.Color('#9ec0cf')

    for (let r = 0; r < rings; r += 1) {
      for (let pf = 0; pf < protofilaments; pf += 1) {
        const angle = (pf / protofilaments) * Math.PI * 2 + Math.PI * 0.5
        const isBeta = (r + (pf >= 13 ? 1 : 0)) % 2 === 1
        const x = (r - (rings - 1) / 2) * monomerStepX + pf * helicalOffsetPerPF - 0.45
        const y = Math.sin(angle) * radius - radius - 0.16
        const z = Math.cos(angle) * radius
        dummy.position.set(x, y, z)
        dummy.rotation.set(angle, 0, Math.PI / 2)
        const s = isBeta ? 1.0 : 0.97
        dummy.scale.set(0.31 * s, 0.34 * s, 0.28 * s)
        dummy.updateMatrix()
        matrices.push(dummy.matrix.clone())
        const onTopTrack = pf === 0 || pf === 1 || pf === 12
        const c = isBeta ? (onTopTrack ? colTrackHighlight : colBeta) : colAlpha
        colors.push(c.clone())
      }
    }
    return { total, matrices, colors }
  }, [])

  // Cargo vesicle interior glowing protein droplets
  const cargoDroplets = useMemo(() => {
    const count = 48
    const items: Array<{ pos: THREE.Vector3; scale: number; color: THREE.Color }> = []
    for (let i = 0; i < count; i += 1) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count)
      const theta = Math.PI * (1 + Math.sqrt(5)) * i
      const rad = 0.22 + ((i * 73) % 100) / 100 * 0.88
      items.push({
        pos: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * rad,
          Math.sin(phi) * Math.sin(theta) * rad,
          Math.cos(phi) * rad,
        ),
        scale: 0.055 + ((i * 19) % 10) * 0.008,
        color: i % 5 === 0 ? new THREE.Color('#ffd166') : new THREE.Color('#6db4cb'),
      })
    }
    return items
  }, [])

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 14, 10), [])
  const mtGeo = useMemo(() => new THREE.SphereGeometry(1, 18, 14), [])

  const mtMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.52,
      metalness: 0.06,
      rimColor: '#98cbe0',
      rimPower: 2.5,
      rimStrength: 0.45,
    }),
    [],
  )
  const headAMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#dfd0ad',
      roughness: 0.36,
      metalness: 0.1,
      rimColor: '#ffd166',
      rimPower: 2.3,
      rimStrength: 0.48,
    }),
    [],
  )
  const headBMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#c9a673',
      roughness: 0.36,
      metalness: 0.1,
      rimColor: '#f5d487',
      rimPower: 2.3,
      rimStrength: 0.42,
    }),
    [],
  )
  const stalkMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#c8b48e',
      roughness: 0.4,
      metalness: 0.12,
      rimColor: '#ffe099',
      rimPower: 2.8,
      rimStrength: 0.38,
    }),
    [],
  )
  const vesicleMat = useMemo(() => createVesicleMaterial(), [])
  const cargoMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#3f7e94',
      emissiveIntensity: 0.55,
      roughness: 0.35,
      transparent: true,
      opacity: 0.85,
    }),
    [],
  )

  useEffect(() => {
    const mt = mtRef.current
    if (mt) {
      for (let i = 0; i < mtData.total; i += 1) {
        mt.setMatrixAt(i, mtData.matrices[i])
        mt.setColorAt(i, mtData.colors[i])
      }
      mt.instanceMatrix.needsUpdate = true
      if (mt.instanceColor) mt.instanceColor.needsUpdate = true
    }

    const dummy = new THREE.Object3D()
    const fillHead = (mesh: THREE.InstancedMesh | null, tintA: string, tintB: string) => {
      if (!mesh) return
      const cA = new THREE.Color(tintA)
      const cB = new THREE.Color(tintB)
      for (let i = 0; i < headCloud.count; i += 1) {
        const px = headCloud.positions[i * 3]
        const py = headCloud.positions[i * 3 + 1]
        const pz = headCloud.positions[i * 3 + 2]
        dummy.position.set(px, py, pz)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.setScalar(0.095)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        const distAtp = Math.hypot(px - atpSiteLocal.x, py - atpSiteLocal.y, pz - atpSiteLocal.z)
        mesh.setColorAt(i, distAtp < 0.28 ? new THREE.Color('#ffd166') : cA.clone().lerp(cB, (i % 13) / 12))
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    fillHead(headARef.current, '#efe3c6', '#c6a571')
    fillHead(headBRef.current, '#d6c198', '#a88456')

    const cargo = cargoCoreRef.current
    if (cargo) {
      cargoDroplets.forEach((d, i) => {
        dummy.position.copy(d.pos)
        dummy.scale.setScalar(d.scale)
        dummy.updateMatrix()
        cargo.setMatrixAt(i, dummy.matrix)
        cargo.setColorAt(i, d.color)
      })
      cargo.instanceMatrix.needsUpdate = true
      if (cargo.instanceColor) cargo.instanceColor.needsUpdate = true
    }

    return () => {
      sphereGeo.dispose()
      mtGeo.dispose()
      mtMat.dispose()
      headAMat.dispose()
      headBMat.dispose()
      stalkMat.dispose()
      vesicleMat.dispose()
      cargoMat.dispose()
    }
  }, [atpSiteLocal, cargoDroplets, cargoMat, headAMat, headBMat, headCloud, mtData, mtGeo, mtMat, sphereGeo, stalkMat, vesicleMat])

  const tmpA = useMemo(() => new THREE.Vector3(), [])
  const tmpB = useMemo(() => new THREE.Vector3(), [])
  const tmpMid = useMemo(() => new THREE.Vector3(), [])
  const tmpDir = useMemo(() => new THREE.Vector3(), [])
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    timeRef.current += dt
    vesicleMat.uniforms.uTime.value = timeRef.current

    if (playing && !reducedMotion) {
      phaseRef.current += dt * 0.58 * speedFactor
    }

    const totalStep = phaseRef.current
    const stepIdx = Math.floor(totalStep)
    const u = totalStep - stepIdx // 0..1 within current single 8 nm step
    // Smooth eased lift & swing phase for hand-over-hand stepping
    const swing = u * u * (3 - 2 * u)
    const liftArc = Math.sin(u * Math.PI) * 0.92
    const dimerStepX = 1.48 // 8 nm scaled step (2 x 4 nm tubulin monomers)

    // Seamless looping treadmill: keep kinesin centered while microtubule translates back
    const treadmillOffset = -((stepIdx + swing) * dimerStepX)
    const wrapX = ((treadmillOffset % dimerStepX) + dimerStepX) % dimerStepX
    if (mtRef.current) {
      mtRef.current.position.x = wrapX - dimerStepX * 0.5
    }

    // Alternating feet: A swings on even steps, B swings on odd steps
    const aSwings = stepIdx % 2 === 0
    const jx = jitter && !reducedMotion ? (Math.sin(timeRef.current * 37.3) * 0.035 + Math.cos(timeRef.current * 53.1) * 0.025) : 0
    const jy = jitter && !reducedMotion ? (Math.cos(timeRef.current * 41.7) * 0.03) : 0
    const jz = jitter && !reducedMotion ? (Math.sin(timeRef.current * 29.9) * 0.035) : 0

    // Positions relative to moving center of mass (so dimer stays centered on frame)
    const xSwing = THREE.MathUtils.lerp(-dimerStepX * 1.15, dimerStepX * 1.15, swing) - swing * dimerStepX * 0.5
    const xStance = -swing * dimerStepX * 0.5 + 0.15
    const xA = aSwings ? xSwing : xStance
    const xB = aSwings ? xStance : xSwing
    const yA = aSwings ? liftArc : 0
    const yB = aSwings ? 0 : liftArc
    const zA = aSwings ? 0.24 * Math.sin(u * Math.PI) + 0.14 : -0.14
    const zB = aSwings ? -0.14 : -0.24 * Math.sin(u * Math.PI) - 0.14

    const pitchA = aSwings ? Math.sin(u * Math.PI) * -0.55 : 0.08
    const pitchB = aSwings ? 0.08 : Math.sin(u * Math.PI) * -0.55

    if (headAGroupRef.current) {
      headAGroupRef.current.position.set(xA + dimerStepX * 0.5 + jx, yA - 0.02 + jy, zA + jz)
      headAGroupRef.current.rotation.set(0.05, 0, pitchA)
    }
    if (headBGroupRef.current) {
      headBGroupRef.current.position.set(xB + dimerStepX * 0.5 - jx * 0.7, yB - 0.02 - jy * 0.6, zB - jz * 0.7)
      headBGroupRef.current.rotation.set(-0.05, 0, pitchB)
    }

    const neckCenterX = (xA + xB) * 0.5 + dimerStepX * 0.5
    const neckCenterY = 1.65 + Math.sin(u * Math.PI) * 0.14
    const vesX = neckCenterX - 0.18 + Math.sin(timeRef.current * 0.7) * 0.04
    const vesY = 3.45 + Math.sin(timeRef.current * 1.15) * 0.06

    if (vesicleGroupRef.current) {
      vesicleGroupRef.current.position.set(vesX + jx * 1.2, vesY + jy * 1.2, -0.05 + jz * 0.8)
      vesicleGroupRef.current.rotation.y = timeRef.current * 0.12
      vesicleGroupRef.current.rotation.z = Math.sin(timeRef.current * 0.55) * 0.05
    }

    // Helper to stretch a connector cylinder between two points
    const alignCyl = (mesh: THREE.Mesh | null, a: THREE.Vector3, b: THREE.Vector3) => {
      if (!mesh) return
      tmpMid.copy(a).add(b).multiplyScalar(0.5)
      tmpDir.copy(b).sub(a)
      const len = Math.max(0.001, tmpDir.length())
      mesh.position.copy(tmpMid)
      mesh.scale.set(1, len, 1)
      mesh.quaternion.setFromUnitVectors(upVec, tmpDir.normalize())
    }

    const junctionPos = new THREE.Vector3(neckCenterX, neckCenterY, 0)
    tmpA.set(xA + dimerStepX * 0.5, yA + 0.42, zA)
    tmpB.set(xB + dimerStepX * 0.5, yB + 0.42, zB)
    alignCyl(linkerARef.current, tmpA, junctionPos)
    alignCyl(linkerBRef.current, tmpB, junctionPos)
    alignCyl(stalkLineRef.current, junctionPos, new THREE.Vector3(vesX, vesY - 1.38, -0.05))

    // ATP hydrolysis gold pulse on the stance/leading pocket near u=0.05..0.38
    const atpPulse = Math.exp(-Math.pow((u - 0.18) / 0.14, 2))
    const activeHead = aSwings ? headBGroupRef.current : headAGroupRef.current
    if (atpFlashRef.current && activeHead) {
      atpFlashRef.current.position.copy(activeHead.position).add(atpSiteLocal)
      const s = 0.09 + atpPulse * 0.34
      atpFlashRef.current.scale.setScalar(s)
      const mat = atpFlashRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = 0.18 + atpPulse * 0.78
    }
    if (atpLightRef.current && activeHead) {
      atpLightRef.current.position.copy(activeHead.position).add(atpSiteLocal)
      atpLightRef.current.intensity = 1.2 + atpPulse * 6.5
    }
  })

  return (
    <group ref={walkGroupRef} position={[0, -0.35, 0]}>
      {/* 13-protofilament microtubule track */}
      <instancedMesh ref={mtRef} args={[mtGeo, mtMat, mtData.total]} frustumCulled={false} />

      {/* Two real PDB 3J8Y kinesin motor heads */}
      <group ref={headAGroupRef}>
        <instancedMesh ref={headARef} args={[sphereGeo, headAMat, headCloud.count]} frustumCulled={false} />
      </group>
      <group ref={headBGroupRef}>
        <instancedMesh ref={headBRef} args={[sphereGeo, headBMat, headCloud.count]} frustumCulled={false} />
      </group>

      {/* Neck linkers & coiled-coil stalk */}
      <mesh ref={linkerARef} material={stalkMat}>
        <cylinderGeometry args={[0.055, 0.055, 1, 10]} />
      </mesh>
      <mesh ref={linkerBRef} material={stalkMat}>
        <cylinderGeometry args={[0.055, 0.055, 1, 10]} />
      </mesh>
      <mesh ref={stalkLineRef} material={stalkMat}>
        <cylinderGeometry args={[0.068, 0.09, 1, 12]} />
      </mesh>

      {/* ATP hydrolysis catalytic flash */}
      <mesh ref={atpFlashRef}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={atpLightRef} color="#ffd166" intensity={2.5} distance={6.5} decay={2} />

      {/* Glowing secretory cargo vesicle */}
      <group ref={vesicleGroupRef}>
        <mesh material={vesicleMat}>
          <sphereGeometry args={[1.38, 36, 28]} />
        </mesh>
        <mesh position={[0, -1.36, 0]} material={stalkMat}><sphereGeometry args={[0.16, 14, 10]} /></mesh>
        <instancedMesh ref={cargoCoreRef} args={[sphereGeo, cargoMat, cargoDroplets.length]} />
      </group>
    </group>
  )
}
