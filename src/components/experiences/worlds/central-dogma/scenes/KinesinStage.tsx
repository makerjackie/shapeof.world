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

function BraidedStalk({ mat }: { mat: THREE.Material }) {
  const { geoA, geoB } = useMemo(() => {
    const ptsA: THREE.Vector3[] = []
    const ptsB: THREE.Vector3[] = []
    const segs = 40
    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs
      const y = THREE.MathUtils.lerp(0, 1, t)
      const twist = t * Math.PI * 5.0
      const rad = 0.046 * (0.65 + 0.35 * Math.sin(t * Math.PI))
      const bendX = Math.sin(t * Math.PI) * 0.08
      const bendZ = Math.sin(t * Math.PI) * 0.04
      ptsA.push(new THREE.Vector3(bendX + Math.cos(twist) * rad, y, bendZ + Math.sin(twist) * rad))
      ptsB.push(new THREE.Vector3(bendX - Math.cos(twist) * rad, y, bendZ - Math.sin(twist) * rad))
    }
    const cA = new THREE.CatmullRomCurve3(ptsA)
    const cB = new THREE.CatmullRomCurve3(ptsB)
    return {
      geoA: new THREE.TubeGeometry(cA, 40, 0.036, 8, false),
      geoB: new THREE.TubeGeometry(cB, 40, 0.036, 8, false),
    }
  }, [])

  useEffect(() => () => {
    geoA.dispose()
    geoB.dispose()
  }, [geoA, geoB])

  return (
    <group>
      <mesh geometry={geoA} material={mat} />
      <mesh geometry={geoB} material={mat} />
    </group>
  )
}

function CurvedLinker({ mat }: { mat: THREE.Material }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, 0.35, 0.09),
      new THREE.Vector3(0.03, 0.72, 0.05),
      new THREE.Vector3(0, 1, 0),
    ])
    return new THREE.TubeGeometry(curve, 20, 0.042, 8, false)
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return <mesh geometry={geo} material={mat} />
}

/**
 * First-frame hero hook: real PDB 3J8Y kinesin-1 motor dimer walking hand-over-hand
 * along a 13-protofilament microtubule (8 nm step per ATP hydrolyzed), towing a
 * luminous secretory cargo vesicle via a braided coiled-coil stalk.
 */
export function KinesinStage({ playing, speedFactor, jitter, reducedMotion }: Props) {
  const mtRef = useRef<THREE.InstancedMesh>(null)
  const headARef = useRef<THREE.InstancedMesh>(null)
  const headBRef = useRef<THREE.InstancedMesh>(null)
  const headAGroupRef = useRef<THREE.Group>(null)
  const headBGroupRef = useRef<THREE.Group>(null)
  const stalkGroupRef = useRef<THREE.Group>(null)
  const linkerAGroupRef = useRef<THREE.Group>(null)
  const linkerBGroupRef = useRef<THREE.Group>(null)
  const vesicleGroupRef = useRef<THREE.Group>(null)
  const atpFlashRef = useRef<THREE.Mesh>(null)
  const atpLightRef = useRef<THREE.PointLight>(null)
  const cargoCoreRef = useRef<THREE.InstancedMesh>(null)
  const walkGroupRef = useRef<THREE.Group>(null)
  const phaseRef = useRef(0.18)
  const timeRef = useRef(0)

  const kinesinCenter = useMemo(() => findSite(PDB_DATA['3J8Y'], 'mt-interface'), [])
  const atpSiteLocal = useMemo(() => {
    const p = findSite(PDB_DATA['3J8Y'], 'atp-pocket')
    return new THREE.Vector3(
      (p[2] - kinesinCenter[2]) * 0.028,
      (p[1] - kinesinCenter[1]) * 0.028,
      -(p[0] - kinesinCenter[0]) * 0.028,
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

  // 13-protofilament microtubule lattice with subtle organic shading & AO attenuation at ends
  const mtData = useMemo(() => {
    const protofilaments = 13
    const rings = 34
    const radius = 1.08
    const monomerStepX = 0.74 // 4 nm monomer -> 1.48 unit 8 nm dimer step
    const helicalOffsetPerPF = (1.5 * monomerStepX) / protofilaments
    const total = protofilaments * rings
    const matrices: THREE.Matrix4[] = []
    const colors: THREE.Color[] = []
    const dummy = new THREE.Object3D()
    const colAlpha = new THREE.Color('#3b596d')
    const colBeta = new THREE.Color('#7090a2')
    const colTrackHighlight = new THREE.Color('#92b8c9')

    for (let r = 0; r < rings; r += 1) {
      for (let pf = 0; pf < protofilaments; pf += 1) {
        const angle = (pf / protofilaments) * Math.PI * 2 + Math.PI * 0.5
        const isBeta = r % 2 === 1
        const x = (r - (rings - 1) / 2) * monomerStepX + pf * helicalOffsetPerPF - 0.5
        const y = Math.sin(angle) * radius - radius - 0.16
        const z = Math.cos(angle) * radius
        const jitterS = 0.96 + Math.sin(r * 1.9 + pf * 2.7) * 0.035
        dummy.position.set(x, y, z)
        dummy.rotation.set(angle, 0, Math.PI / 2)
        dummy.scale.set(0.36 * jitterS, 0.39 * jitterS, 0.31 * jitterS)
        dummy.updateMatrix()
        matrices.push(dummy.matrix.clone())

        const onTopTrack = pf === 0 || pf === 1 || pf === 12
        const farSideAO = 0.68 + 0.32 * (Math.sin(angle) * 0.5 + 0.5)
        const base = isBeta ? (onTopTrack ? colTrackHighlight : colBeta) : colAlpha
        colors.push(base.clone().multiplyScalar(farSideAO * (0.94 + 0.08 * Math.cos(r * 1.3 + pf))))
      }
    }
    return { total, matrices, colors }
  }, [])

  // Organic internal secretory cargo clusters inside vesicle
  const cargoDroplets = useMemo(() => {
    const count = 42
    const items: Array<{ pos: THREE.Vector3; scale: number; color: THREE.Color }> = []
    for (let i = 0; i < count; i += 1) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count)
      const theta = Math.PI * (1 + Math.sqrt(5)) * i
      const rad = 0.18 + ((i * 61) % 100) / 100 * 0.84
      items.push({
        pos: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * rad,
          Math.sin(phi) * Math.sin(theta) * rad,
          Math.cos(phi) * rad,
        ),
        scale: 0.065 + ((i * 19) % 10) * 0.011,
        color: i % 5 === 0 ? new THREE.Color('#ffd166') : i % 2 === 0 ? new THREE.Color('#4f9ab2') : new THREE.Color('#78bed1'),
      })
    }
    return items
  }, [])

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 14, 10), [])
  const mtGeo = useMemo(() => new THREE.SphereGeometry(1, 18, 14), [])

  const mtMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.56,
      metalness: 0.05,
      rimColor: '#88c0d8',
      rimPower: 2.3,
      rimStrength: 0.5,
    }),
    [],
  )
  const headAMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#e5d4ae',
      roughness: 0.34,
      metalness: 0.08,
      rimColor: '#ffd166',
      rimPower: 2.1,
      rimStrength: 0.56,
    }),
    [],
  )
  const headBMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#c69e68',
      roughness: 0.36,
      metalness: 0.08,
      rimColor: '#f5cf7f',
      rimPower: 2.2,
      rimStrength: 0.48,
    }),
    [],
  )
  const stalkMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#cbb48a',
      roughness: 0.38,
      metalness: 0.12,
      rimColor: '#ffe09c',
      rimPower: 2.5,
      rimStrength: 0.46,
    }),
    [],
  )
  const vesicleMat = useMemo(() => createVesicleMaterial(), [])
  const cargoMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      emissive: '#2c6c82',
      emissiveIntensity: 0.45,
      roughness: 0.45,
      transparent: true,
      opacity: 0.72,
      rimColor: '#a2e2f2',
      rimStrength: 0.55,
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
        mesh.setColorAt(i, distAtp < 0.25 ? new THREE.Color('#ffd166') : cA.clone().lerp(cB, (i % 13) / 12))
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    fillHead(headARef.current, '#f2e4c2', '#c7a068')
    fillHead(headBRef.current, '#d6bf92', '#a07949')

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
  const tmpDir = useMemo(() => new THREE.Vector3(), [])
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    timeRef.current += dt
    vesicleMat.uniforms.uTime.value = timeRef.current

    if (playing && !reducedMotion) {
      phaseRef.current += dt * 0.56 * speedFactor
    }

    const totalStep = phaseRef.current
    const stepIdx = Math.floor(totalStep)
    const u = totalStep - stepIdx
    const swing = u * u * (3 - 2 * u)
    const liftArc = Math.sin(u * Math.PI) * 0.92
    const dimerStepX = 1.48

    const treadmillOffset = -((stepIdx + swing) * dimerStepX)
    const wrapX = ((treadmillOffset % dimerStepX) + dimerStepX) % dimerStepX
    if (mtRef.current) {
      mtRef.current.position.x = wrapX - dimerStepX * 0.5
    }

    const aSwings = stepIdx % 2 === 0
    const jx = jitter && !reducedMotion ? (Math.sin(timeRef.current * 37.3) * 0.035 + Math.cos(timeRef.current * 53.1) * 0.025) : 0
    const jy = jitter && !reducedMotion ? (Math.cos(timeRef.current * 41.7) * 0.03) : 0
    const jz = jitter && !reducedMotion ? (Math.sin(timeRef.current * 29.9) * 0.035) : 0

    const xSwing = THREE.MathUtils.lerp(-dimerStepX * 1.12, dimerStepX * 1.12, swing) - swing * dimerStepX * 0.5
    const xStance = -swing * dimerStepX * 0.5 + 0.14
    const xA = aSwings ? xSwing : xStance
    const xB = aSwings ? xStance : xSwing
    const yA = aSwings ? liftArc : 0
    const yB = aSwings ? 0 : liftArc
    const zA = aSwings ? 0.28 * Math.sin(u * Math.PI) + 0.16 : -0.16
    const zB = aSwings ? -0.16 : -0.28 * Math.sin(u * Math.PI) - 0.16

    const pitchA = aSwings ? Math.sin(u * Math.PI) * -0.48 : 0.06
    const pitchB = aSwings ? 0.06 : Math.sin(u * Math.PI) * -0.48

    if (headAGroupRef.current) {
      headAGroupRef.current.position.set(xA + dimerStepX * 0.5 + jx, yA - 0.02 + jy, zA + jz)
      headAGroupRef.current.rotation.set(0.05, 0, pitchA)
    }
    if (headBGroupRef.current) {
      headBGroupRef.current.position.set(xB + dimerStepX * 0.5 - jx * 0.7, yB - 0.02 - jy * 0.6, zB - jz * 0.7)
      headBGroupRef.current.rotation.set(-0.05, 0, pitchB)
    }

    const neckCenterX = (xA + xB) * 0.5 + dimerStepX * 0.5
    const neckCenterY = 1.62 + Math.sin(u * Math.PI) * 0.14
    const vesX = neckCenterX - 0.2 + Math.sin(timeRef.current * 0.65) * 0.05
    const vesY = 3.52 + Math.sin(timeRef.current * 1.1) * 0.06

    if (vesicleGroupRef.current) {
      vesicleGroupRef.current.position.set(vesX + jx * 1.1, vesY + jy * 1.1, -0.05 + jz * 0.7)
      vesicleGroupRef.current.rotation.y = timeRef.current * 0.11
      vesicleGroupRef.current.rotation.z = Math.sin(timeRef.current * 0.5) * 0.04
    }

    const alignGroup = (grp: THREE.Group | null, a: THREE.Vector3, b: THREE.Vector3) => {
      if (!grp) return
      tmpDir.copy(b).sub(a)
      const len = Math.max(0.001, tmpDir.length())
      grp.position.copy(a)
      grp.scale.set(1, len, 1)
      grp.quaternion.setFromUnitVectors(upVec, tmpDir.normalize())
    }

    const junctionPos = new THREE.Vector3(neckCenterX, neckCenterY, 0)
    tmpA.set(xA + dimerStepX * 0.5, yA + 0.42, zA)
    tmpB.set(xB + dimerStepX * 0.5, yB + 0.42, zB)
    alignGroup(linkerAGroupRef.current, tmpA, junctionPos)
    alignGroup(linkerBGroupRef.current, tmpB, junctionPos)
    alignGroup(stalkGroupRef.current, junctionPos, new THREE.Vector3(vesX, vesY - 1.38, -0.05))

    const atpPulse = Math.exp(-Math.pow((u - 0.18) / 0.14, 2))
    const activeHead = aSwings ? headBGroupRef.current : headAGroupRef.current
    if (atpFlashRef.current && activeHead) {
      atpFlashRef.current.position.copy(activeHead.position).add(atpSiteLocal)
      atpFlashRef.current.scale.setScalar(0.11 + atpPulse * 0.42)
      const mat = atpFlashRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = 0.24 + atpPulse * 0.74
    }
    if (atpLightRef.current && activeHead) {
      atpLightRef.current.position.copy(activeHead.position).add(atpSiteLocal)
      atpLightRef.current.intensity = 1.8 + atpPulse * 7.8
    }
  })

  return (
    <group ref={walkGroupRef} position={[0, -0.45, 0]}>
      {/* 13-protofilament microtubule track */}
      <instancedMesh ref={mtRef} args={[mtGeo, mtMat, mtData.total]} frustumCulled={false} />

      {/* Two real PDB 3J8Y kinesin motor heads */}
      <group ref={headAGroupRef}>
        <instancedMesh ref={headARef} args={[sphereGeo, headAMat, headCloud.count]} frustumCulled={false} />
      </group>
      <group ref={headBGroupRef}>
        <instancedMesh ref={headBRef} args={[sphereGeo, headBMat, headCloud.count]} frustumCulled={false} />
      </group>

      {/* Curved flexible neck linkers & braided coiled-coil double-helix stalk */}
      <group ref={linkerAGroupRef}>
        <CurvedLinker mat={stalkMat} />
      </group>
      <group ref={linkerBGroupRef}>
        <CurvedLinker mat={stalkMat} />
      </group>
      <group ref={stalkGroupRef}>
        <BraidedStalk mat={stalkMat} />
      </group>

      {/*ATP hydrolysis gold active-site flash & warm bounce light*/}
      <mesh ref={atpFlashRef}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.65} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={atpLightRef} color="#ffd166" intensity={3.2} distance={8.5} decay={2} />

      {/* Luminous secretory cargo vesicle + adaptor collar + subtle soft outer aura */}
      <group ref={vesicleGroupRef}>
        <mesh material={vesicleMat}>
          <sphereGeometry args={[1.38, 40, 32]} />
        </mesh>
        <mesh scale={1.12}>
          <sphereGeometry args={[1.38, 28, 20]} />
          <meshBasicMaterial color="#60adc8" transparent opacity={0.07} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.BackSide} />
        </mesh>
        <mesh position={[0, -1.36, 0]} material={stalkMat}>
          <sphereGeometry args={[0.17, 14, 10]} />
        </mesh>
        <instancedMesh ref={cargoCoreRef} args={[sphereGeo, cargoMat, cargoDroplets.length]} />
      </group>
    </group>
  )
}
