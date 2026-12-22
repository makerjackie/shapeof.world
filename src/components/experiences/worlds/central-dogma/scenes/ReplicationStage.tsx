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
}

/**
 * DNA Replication Fork using real PDB 7PFO (human core replisome) and 1KX5 (nucleosome core particle).
 * Leading strand elongates continuously 5'->3'; lagging strand stitches Okazaki fragments with RNA primers.
 */
export function ReplicationStage({ playing, speedFactor, jitter, reducedMotion }: Props) {
  const replisomeRef = useRef<THREE.InstancedMesh>(null)
  const nucleosomeRef = useRef<THREE.InstancedMesh>(null)
  const duplexARef = useRef<THREE.InstancedMesh>(null)
  const duplexBRef = useRef<THREE.InstancedMesh>(null)
  const leadingNewRef = useRef<THREE.InstancedMesh>(null)
  const laggingNewRef = useRef<THREE.InstancedMesh>(null)
  const primerRef = useRef<THREE.InstancedMesh>(null)
  const ringGlowRef = useRef<THREE.PointLight>(null)
  const tRef = useRef(0)

  // Real PDB 7PFO replisome (stride 3 -> ~2,823 real residues for crisp 60 FPS)
  const replisomeCloud = useMemo(
    () => extractFilteredCloud(PDB_DATA['7PFO'], { stride: 3, scale: 0.022 }),
    [],
  )
  // Real PDB 1KX5 nucleosome upstream (stride 2 -> 634 real histone + 147 bp DNA residues)
  const nucleosomeCloud = useMemo(
    () => extractFilteredCloud(PDB_DATA['1KX5'], { stride: 2, scale: 0.022 }),
    [],
  )

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])
  const strandGeo = useMemo(() => new THREE.SphereGeometry(1, 12, 10), [])
  const primerGeo = useMemo(() => new THREE.CapsuleGeometry(0.085, 0.16, 6, 12), [])

  const replisomeMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.45,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
      rimColor: '#90c7dc',
      rimPower: 2.3,
      rimStrength: 0.5,
    }),
    [],
  )
  const nucleosomeMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#ffffff',
      roughness: 0.48,
      metalness: 0.05,
      rimColor: '#dfd1ad',
      rimPower: 2.6,
      rimStrength: 0.35,
    }),
    [],
  )
  const parentMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#d4dce2',
      roughness: 0.38,
      rimColor: '#88bfd8',
      rimStrength: 0.42,
    }),
    [],
  )
  const leadingMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#6ec4b4',
      roughness: 0.34,
      emissive: '#1e5c52',
      emissiveIntensity: 0.32,
      rimColor: '#a2f0e0',
      rimStrength: 0.55,
    }),
    [],
  )
  const laggingMat = useMemo(
    () => createOrganicMolecularMaterial({
      color: '#e0a25e',
      roughness: 0.34,
      emissive: '#6e4018',
      emissiveIntensity: 0.32,
      rimColor: '#ffd166',
      rimStrength: 0.55,
    }),
    [],
  )
  const primerMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#ffd166',
      emissive: '#ffd166',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }),
    [],
  )

  useEffect(() => {
    const dummy = new THREE.Object3D()
    if (replisomeRef.current) {
      for (let i = 0; i < replisomeCloud.count; i += 1) {
        dummy.position.set(
          replisomeCloud.positions[i * 3],
          replisomeCloud.positions[i * 3 + 1],
          replisomeCloud.positions[i * 3 + 2],
        )
        dummy.scale.setScalar(0.11)
        dummy.updateMatrix()
        replisomeRef.current.setMatrixAt(i, dummy.matrix)
        replisomeRef.current.setColorAt(i, new THREE.Color(ROLE_COLORS[replisomeCloud.roles[i]] ?? '#688c9c'))
      }
      replisomeRef.current.instanceMatrix.needsUpdate = true
      if (replisomeRef.current.instanceColor) replisomeRef.current.instanceColor.needsUpdate = true
    }

    if (nucleosomeRef.current) {
      for (let i = 0; i < nucleosomeCloud.count; i += 1) {
        dummy.position.set(
          nucleosomeCloud.positions[i * 3],
          nucleosomeCloud.positions[i * 3 + 1],
          nucleosomeCloud.positions[i * 3 + 2],
        )
        dummy.scale.setScalar(0.092)
        dummy.updateMatrix()
        nucleosomeRef.current.setMatrixAt(i, dummy.matrix)
        nucleosomeRef.current.setColorAt(i, new THREE.Color(ROLE_COLORS[nucleosomeCloud.roles[i]] ?? '#9aaea8'))
      }
      nucleosomeRef.current.instanceMatrix.needsUpdate = true
      if (nucleosomeRef.current.instanceColor) nucleosomeRef.current.instanceColor.needsUpdate = true
    }

    return () => {
      sphereGeo.dispose()
      strandGeo.dispose()
      primerGeo.dispose()
      replisomeMat.dispose()
      nucleosomeMat.dispose()
      parentMat.dispose()
      leadingMat.dispose()
      laggingMat.dispose()
      primerMat.dispose()
    }
  }, [laggingMat, leadingMat, nucleosomeCloud, nucleosomeMat, parentMat, primerGeo, primerMat, replisomeCloud, replisomeMat, sphereGeo, strandGeo])

  const strandCount = 64
  const fragCount = 4
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    if (playing && !reducedMotion) {
      tRef.current += dt * speedFactor
    }
    const t = tRef.current
    const jit = jitter && !reducedMotion ? Math.sin(t * 26) * 0.025 : 0

    if (replisomeRef.current) {
      replisomeRef.current.rotation.x = Math.sin(t * 0.5) * 0.05
      replisomeRef.current.position.y = jit
    }
    if (nucleosomeRef.current) {
      nucleosomeRef.current.rotation.y = t * 0.14
    }
    if (ringGlowRef.current) {
      ringGlowRef.current.intensity = 3.2 + Math.sin(t * 2.4) * 0.9
    }

    const dA = duplexARef.current
    const dB = duplexBRef.current
    const lN = leadingNewRef.current
    const gN = laggingNewRef.current
    const pR = primerRef.current
    if (!dA || !dB || !lN || !gN || !pR) return

    const forkX = -0.35
    const flow = (t * 0.95) % 0.68

    for (let i = 0; i < strandCount; i += 1) {
      const s = i / (strandCount - 1)
      const xBase = -5.6 + s * 11.4 + flow * 0.45
      const twist = xBase * 1.45 - t * 1.1
      const unwound = THREE.MathUtils.smoothstep(xBase, forkX - 0.5, forkX + 1.8)
      const ySplit = unwound * 1.75
      const rHelix = THREE.MathUtils.lerp(0.55, 0.24, unwound)

      // Parental strand A (top fork -> leading template)
      const ax = xBase
      const ay = ySplit + Math.sin(twist) * rHelix + jit
      const az = Math.cos(twist) * rHelix
      dummy.position.set(ax, ay, az)
      dummy.scale.setScalar(0.115)
      dummy.updateMatrix()
      dA.setMatrixAt(i, dummy.matrix)

      // Parental strand B (bottom fork -> lagging template)
      const bx = xBase
      const by = -ySplit - Math.sin(twist) * rHelix - jit
      const bz = -Math.cos(twist) * rHelix
      dummy.position.set(bx, by, bz)
      dummy.scale.setScalar(0.115)
      dummy.updateMatrix()
      dB.setMatrixAt(i, dummy.matrix)

      // Newly synthesized leading strand (continuous 5'->3' right into fork)
      if (xBase > forkX + 0.15) {
        dummy.position.set(ax, ay - 0.36, az * -0.8)
        dummy.scale.setScalar(0.105)
      } else {
        dummy.scale.setScalar(0.001)
      }
      dummy.updateMatrix()
      lN.setMatrixAt(i, dummy.matrix)

      // Newly synthesized lagging strand (discontinuous Okazaki fragments moving with fork flow)
      const okPeriod = 1.65
      const fragOffset = (flow * 0.45) % okPeriod
      const fragPhase = (((xBase - forkX - 0.2 - fragOffset) % okPeriod) + okPeriod) % okPeriod
      const inGap = fragPhase < 0.24
      const growWindow = ((t * 0.8) % 1.0)
      const nearFork = xBase > forkX + 0.1 && xBase < forkX + 1.5
      const showLag = xBase > forkX + 0.25 && !inGap && (!nearFork || fragPhase < 0.24 + growWindow * 1.41)
      if (showLag) {
        const loopArch = nearFork ? Math.sin(((xBase - forkX) / 1.5) * Math.PI) * 0.48 : 0
        dummy.position.set(bx, by + 0.36 - loopArch, -bz * 0.8)
        dummy.scale.setScalar(0.105)
      } else {
        dummy.scale.setScalar(0.001)
      }
      dummy.updateMatrix()
      gN.setMatrixAt(i, dummy.matrix)
    }

    // Glowing RNA primer capsules locked to the EXACT leading edge of each Okazaki fragment gap
    const okPeriod = 1.65
    const fragOffset = (flow * 0.45) % okPeriod
    for (let f = 0; f < fragCount; f += 1) {
      const px = forkX + 0.34 + fragOffset + f * okPeriod
      if (px > forkX + 0.25 && px < 5.75) {
        const nearFork = px < forkX + 1.5
        const loopArch = nearFork ? Math.sin(((px - forkX) / 1.5) * Math.PI) * 0.48 : 0
        dummy.position.set(px, -1.4 - loopArch * 0.7, 0.16)
        dummy.rotation.set(0, 0, Math.PI / 2)
        dummy.scale.set(1, 1, 1)
      } else {
        dummy.scale.setScalar(0.001)
      }
      dummy.updateMatrix()
      pR.setMatrixAt(f, dummy.matrix)
    }

    dA.instanceMatrix.needsUpdate = true
    dB.instanceMatrix.needsUpdate = true
    lN.instanceMatrix.needsUpdate = true
    gN.instanceMatrix.needsUpdate = true
    pR.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {/* Real PDB 7PFO human core replisome */}
      <instancedMesh ref={replisomeRef} position={[-0.35, 0, -0.3]} args={[sphereGeo, replisomeMat, replisomeCloud.count]} />
      <pointLight ref={ringGlowRef} position={[0.2, 0, 1.2]} color="#ffd166" intensity={3.2} distance={7.5} decay={2} />

      {/* Real PDB 1KX5 nucleosome upstream (entering DNA coiled on histones) */}
      <instancedMesh ref={nucleosomeRef} position={[-5.1, 0.1, -1.35]} args={[sphereGeo, nucleosomeMat, nucleosomeCloud.count]} />

      {/* Parental duplex + continuous leading + discontinuous Okazaki lagging strands */}
      <instancedMesh ref={duplexARef} args={[strandGeo, parentMat, strandCount]} />
      <instancedMesh ref={duplexBRef} args={[strandGeo, parentMat, strandCount]} />
      <instancedMesh ref={leadingNewRef} args={[strandGeo, leadingMat, strandCount]} />
      <instancedMesh ref={laggingNewRef} args={[strandGeo, laggingMat, strandCount]} />
      <instancedMesh ref={primerRef} args={[primerGeo, primerMat, fragCount]} />
    </group>
  )
}
