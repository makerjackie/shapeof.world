import { type ComponentRef, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { clamp, type ImmuneSample, type ImmuneScale } from './kinetics'
import { scalePositions, type LoadedMolecularBundle, type PdbStructureAsset } from './molecularData'
import { createBokehFieldMaterial, createFresnelBioMaterial } from './shaders'

export interface ImmuneSceneProps {
  scale: ImmuneScale
  sample: ImmuneSample
  vaccinated: boolean
  playing: boolean
  reducedMotion: boolean
  resetSignal: number
  molecularBundle: LoadedMolecularBundle
  showLabels?: boolean
  english?: boolean
  onInteract: () => void
}

const CAMERA_PRESETS: Record<ImmuneScale, { pos: [number, number, number]; target: [number, number, number] }> = {
  tissue: { pos: [-0.2, 3.2, 12.2], target: [0.15, -0.2, 0] },
  cell: { pos: [0.15, 0.9, 9.2], target: [0.25, 0.05, 0] },
  molecular: { pos: [0.1, 0.45, 7.1], target: [0.15, 0.0, 0] },
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function BioTag({
  position,
  label,
  tone = 'slate',
  visible = true,
}: {
  position: [number, number, number]
  label: string
  tone?: 'cyan' | 'gold' | 'crimson' | 'slate'
  visible?: boolean
}) {
  if (!visible || (typeof window !== "undefined" && window.innerWidth <= 768)) return null
  return (
    <Html position={position} center zIndexRange={[1, 0]}>
      <div className={`im-bio-tag im-bio-tag-${tone}`}>
        <i />
        <span>{label}</span>
      </div>
    </Html>
  )
}

/** Background bokeh particle cloud giving dark-field electron microscopy depth. */
function BokehParticles({ reducedMotion }: { reducedMotion: boolean }) {
  const mat = useMemo(() => createBokehFieldMaterial(), [])
  const geo = useMemo(() => {
    const count = 260
    const rng = seededRand(4207)
    const positions = new Float32Array(count * 3)
    const scales = new Float32Array(count)
    const phases = new Float32Array(count)
    const tints = new Float32Array(count * 3)
    const c1 = new THREE.Color('#6da8b5')
    const c2 = new THREE.Color('#e6c273')
    const c3 = new THREE.Color('#4c6e8c')
    const c4 = new THREE.Color('#9e5e5e')
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * 30
      positions[i * 3 + 1] = (rng() - 0.5) * 17
      positions[i * 3 + 2] = -2 - rng() * 20
      scales[i] = 0.65 + rng() * 2.6
      phases[i] = rng() * Math.PI * 2
      const r = rng()
      const pick = r < 0.17 ? c2 : r < 0.56 ? c1 : r < 0.88 ? c3 : c4
      tints[i * 3] = pick.r
      tints[i * 3 + 1] = pick.g
      tints[i * 3 + 2] = pick.b
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('aScale', new THREE.BufferAttribute(scales, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    g.setAttribute('aTint', new THREE.BufferAttribute(tints, 3))
    return g
  }, [])

  const { gl } = useThree()
  useEffect(() => {
    mat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2)
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat, gl])

  useFrame((state) => {
    if (!reducedMotion) {
      mat.uniforms.uTime.value = state.clock.elapsedTime
    }
  })

  return <points geometry={geo} material={mat} />
}

/** Delicate tapered Y-shaped IgG antibody geometry (sleek nanoscale silhouette). */
function buildAntibodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const stem = new THREE.CapsuleGeometry(0.022, 0.16, 4, 8)
  stem.translate(0, -0.075, 0)
  parts.push(stem)

  const leftArm = new THREE.CapsuleGeometry(0.018, 0.15, 4, 8)
  leftArm.rotateZ(0.7)
  leftArm.translate(-0.06, 0.088, 0)
  parts.push(leftArm)

  const rightArm = new THREE.CapsuleGeometry(0.018, 0.15, 4, 8)
  rightArm.rotateZ(-0.7)
  rightArm.translate(0.06, 0.088, 0)
  parts.push(rightArm)

  let totalVerts = 0
  const nonIndexed = parts.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g
    ni.computeVertexNormals()
    totalVerts += ni.attributes.position.count
    return ni
  })
  const pos = new Float32Array(totalVerts * 3)
  const norm = new Float32Array(totalVerts * 3)
  let offset = 0
  for (const g of nonIndexed) {
    pos.set(g.attributes.position.array as Float32Array, offset)
    norm.set(g.attributes.normal.array as Float32Array, offset)
    offset += g.attributes.position.count * 3
    g.dispose()
  }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3))
  return merged
}

/** Organic tapered sinuous branch geometry for dendritic cell extensions (never straight sticks). */
function buildOrganicDendriteGeo(seed: number, len = 0.72): THREE.BufferGeometry {
  const rng = seededRand(seed)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.34, 0),
    new THREE.Vector3((rng() - 0.5) * 0.24, 0.34 + len * 0.36, (rng() - 0.5) * 0.24),
    new THREE.Vector3((rng() - 0.5) * 0.42, 0.34 + len * 0.74, (rng() - 0.5) * 0.42),
    new THREE.Vector3((rng() - 0.5) * 0.48, 0.34 + len, (rng() - 0.5) * 0.48),
  ])
  const geo = new THREE.TubeGeometry(curve, 14, 0.055, 8, false)
  // Taper tube radius smoothly from broad root (base) to slender delicate tip
  const pos = geo.attributes.position
  const ringVerts = 9
  for (let i = 0; i <= 14; i++) {
    const u = i / 14
    const center = curve.getPointAt(u)
    const taper = THREE.MathUtils.lerp(1.55, 0.28, Math.pow(u, 0.8))
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j
      if (idx >= pos.count) continue
      const vx = pos.getX(idx) - center.x
      const vy = pos.getY(idx) - center.y
      const vz = pos.getZ(idx) - center.z
      pos.setXYZ(idx, center.x + vx * taper, center.y + vy * taper, center.z + vz * taper)
    }
  }
  geo.computeVertexNormals()
  return geo
}

/** Tissue scale: organic rounded mucosal columnar epithelium + cilia + lymph node clonal expansion. */
function TissueScale({
  sample,
  vaccinated,
  reducedMotion,
  showLabels,
  english,
}: {
  sample: ImmuneSample
  vaccinated: boolean
  reducedMotion: boolean
  showLabels: boolean
  english: boolean
}) {
  const epiCount = 36
  const ciliaCount = 108
  const epiRef = useRef<THREE.InstancedMesh>(null)
  const ciliaRef = useRef<THREE.InstancedMesh>(null)
  const virusRef = useRef<THREE.InstancedMesh>(null)
  const dcRef = useRef<THREE.InstancedMesh>(null)
  const cloneRef = useRef<THREE.InstancedMesh>(null)

  const lymphMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#1a150b',
        rimColor: '#ffd166',
        power: 1.9,
        intensity: 1.38,
        opacity: 0.78,
        pulseSpeed: 2.0,
        pulseAmp: 0.14,
        deformAmp: 0.045,
        deformFreq: 3.4,
        deformSpeed: 0.9,
      }),
    [],
  )
  const capsuleMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#0e171e',
        rimColor: '#7fb3b8',
        power: 2.4,
        intensity: 1.05,
        opacity: 0.58,
      }),
    [],
  )

  const epiGrid = useMemo(() => {
    const rng = seededRand(99)
    const cells: Array<{ x: number; z: number; h: number; thresh: number }> = []
    for (let gx = 0; gx < 9; gx++) {
      for (let gz = 0; gz < 4; gz++) {
        cells.push({
          x: -5.65 + gx * 0.61 + (rng() - 0.5) * 0.06,
          z: -1.1 + gz * 0.72 + (rng() - 0.5) * 0.06,
          h: 1.0 + rng() * 0.28,
          thresh: rng() * 0.85,
        })
      }
    }
    return cells
  }, [])

  const vesselCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.9, -1.02, 0.2),
        new THREE.Vector3(-1.05, -1.28, 0.45),
        new THREE.Vector3(0.65, -0.76, 0.15),
        new THREE.Vector3(2.2, 0.12, 0),
      ]),
    [],
  )
  const vesselGeo = useMemo(() => new THREE.TubeGeometry(vesselCurve, 36, 0.17, 12, false), [vesselCurve])

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const color = useMemo(() => new THREE.Color(), [])
  const cHealthy = useMemo(() => new THREE.Color('#2d5966'), [])
  const cInfected = useMemo(() => new THREE.Color('#c85a5a'), [])
  const cRecovered = useMemo(() => new THREE.Color('#4d8d8d'), [])
  const cGold = useMemo(() => new THREE.Color('#ffd166'), [])
  const cBlue = useMemo(() => new THREE.Color('#8ecae6'), [])

  useEffect(() => {
    return () => {
      vesselGeo.dispose()
      lymphMat.dispose()
      capsuleMat.dispose()
    }
  }, [vesselGeo, lymphMat, capsuleMat])

  useFrame((state) => {
    const t = reducedMotion ? 1.2 : state.clock.elapsedTime
    lymphMat.uniforms.uTime.value = t
    lymphMat.uniforms.uIntensity.value = 0.65 + sample.apc * 0.85 + sample.tHelper * 0.6 + (vaccinated ? 0.35 : 0)

    if (epiRef.current) {
      for (let i = 0; i < epiCount; i++) {
        const c = epiGrid[i]
        const wave = reducedMotion ? 0 : Math.sin(t * 1.9 + c.x * 1.2 + c.z) * 0.035
        dummy.position.set(c.x, -0.45 + c.h * 0.5 + wave, c.z)
        dummy.rotation.set(0, i * 0.3, wave * 0.3)
        const isInf = sample.infected > c.thresh
        const cleared = sample.day > 4.2 && sample.antibody > 0.45 && c.thresh > 0.45
        const sy = isInf ? c.h * (0.94 + 0.06 * Math.sin(t * 4 + i)) : c.h
        dummy.scale.set(0.28, sy * 0.58, 0.3)
        dummy.updateMatrix()
        epiRef.current.setMatrixAt(i, dummy.matrix)
        if (cleared) color.copy(cRecovered)
        else if (isInf) color.lerpColors(cHealthy, cInfected, clamp((sample.infected - c.thresh) * 2.4))
        else color.copy(cHealthy)
        epiRef.current.setColorAt(i, color)
      }
      epiRef.current.instanceMatrix.needsUpdate = true
      if (epiRef.current.instanceColor) epiRef.current.instanceColor.needsUpdate = true
    }

    if (ciliaRef.current) {
      let idx = 0
      for (let i = 0; i < epiCount; i++) {
        const c = epiGrid[i]
        for (let k = 0; k < 3; k++) {
          const ox = (k - 1) * 0.13
          const oz = ((i + k) % 2 - 0.5) * 0.1
          const sway = reducedMotion ? 0.15 : Math.sin(t * 3.1 + c.x * 1.5 + k * 0.7) * 0.28
          dummy.position.set(c.x + ox, 0.18 + c.h * 0.58, c.z + oz)
          dummy.rotation.set(sway * 0.35, 0, sway)
          dummy.scale.set(0.022, 0.24, 0.022)
          dummy.updateMatrix()
          ciliaRef.current.setMatrixAt(idx++, dummy.matrix)
        }
      }
      ciliaRef.current.instanceMatrix.needsUpdate = true
    }

    if (virusRef.current) {
      const n = 28
      const active = Math.max(5, Math.round(n * clamp(sample.virus * 1.15 + 0.12)))
      for (let i = 0; i < n; i++) {
        if (i >= active) {
          dummy.scale.setScalar(0.0001)
          dummy.position.set(0, -20, 0)
        } else {
          const ang = i * 2.399
          const r = (i % 5) * 0.44 + 0.22
          const drop = sample.day < 0.8 ? clamp(sample.day * 1.1) : 1
          dummy.position.set(
            -3.25 + Math.cos(ang) * r * 1.2,
            2.6 - drop * 1.25 + (reducedMotion ? 0 : Math.sin(t * 1.5 + i) * 0.16),
            Math.sin(ang) * r * 0.65,
          )
          dummy.rotation.set(t * 0.4 + i, t * 0.3, 0)
          dummy.scale.setScalar(0.105 + (i % 3) * 0.024)
        }
        dummy.updateMatrix()
        virusRef.current.setMatrixAt(i, dummy.matrix)
      }
      virusRef.current.instanceMatrix.needsUpdate = true
    }

    if (dcRef.current) {
      const n = 10
      const active = Math.max(2, Math.round(n * clamp(sample.apc * 1.2 + 0.2)))
      for (let i = 0; i < n; i++) {
        if (i >= active) {
          dummy.scale.setScalar(0.0001)
        } else {
          const u = (t * 0.16 + i / n) % 1
          const p = vesselCurve.getPointAt(u)
          dummy.position.set(p.x, p.y, p.z + Math.sin(t * 2 + i) * 0.04)
          dummy.scale.setScalar(0.095 + sample.apc * 0.04)
        }
        dummy.updateMatrix()
        dcRef.current.setMatrixAt(i, dummy.matrix)
      }
      dcRef.current.instanceMatrix.needsUpdate = true
    }

    if (cloneRef.current) {
      const drive = clamp((sample.tHelper * 0.6 + sample.bPlasma * 0.65 + (vaccinated ? 0.35 : 0)) * 1.15)
      const genCount = drive < 0.12 ? 1 : drive < 0.28 ? 2 : drive < 0.48 ? 4 : drive < 0.72 ? 8 : 16
      const pulsePhase = reducedMotion ? 0 : (t * 0.85) % 1
      for (let i = 0; i < 16; i++) {
        if (i >= genCount) {
          dummy.scale.setScalar(0.0001)
          dummy.position.set(2.55, 0.12, 0)
        } else {
          const phi = Math.acos(1 - (2 * (i + 0.5)) / Math.max(1, genCount))
          const theta = Math.PI * (1 + Math.sqrt(5)) * i + (reducedMotion ? 0 : t * 0.35)
          const spread = genCount === 1 ? 0 : 0.2 + 0.56 * clamp((genCount - 1) / 15) + pulsePhase * 0.055
          dummy.position.set(
            2.55 + Math.sin(phi) * Math.cos(theta) * spread,
            0.12 + Math.cos(phi) * spread,
            Math.sin(phi) * Math.sin(theta) * spread,
          )
          const sz = genCount <= 2 ? 0.24 : genCount <= 4 ? 0.19 : genCount <= 8 ? 0.16 : 0.13
          dummy.scale.setScalar(sz)
          color.copy(i % 2 === 0 ? cGold : cBlue)
          cloneRef.current.setColorAt(i, color)
        }
        dummy.updateMatrix()
        cloneRef.current.setMatrixAt(i, dummy.matrix)
      }
      cloneRef.current.instanceMatrix.needsUpdate = true
      if (cloneRef.current.instanceColor) cloneRef.current.instanceColor.needsUpdate = true
    }
  })

  return (
    <group>
      <mesh position={[-3.2, -0.78, 0]}>
        <boxGeometry args={[6.0, 0.28, 3.2]} />
        <meshStandardMaterial color="#1a2630" roughness={0.82} metalness={0.08} />
      </mesh>
      <mesh position={[-3.2, -1.24, 0]}>
        <boxGeometry args={[6.0, 0.58, 3.2]} />
        <meshStandardMaterial color="#0d141a" roughness={0.95} />
      </mesh>

      <instancedMesh ref={epiRef} args={[undefined, undefined, epiCount]}>
        <capsuleGeometry args={[0.92, 0.9, 6, 12]} />
        <meshStandardMaterial roughness={0.38} metalness={0.1} emissive="#0a161b" emissiveIntensity={0.45} />
      </instancedMesh>

      <instancedMesh ref={ciliaRef} args={[undefined, undefined, ciliaCount]}>
        <capsuleGeometry args={[0.45, 1.0, 3, 5]} />
        <meshStandardMaterial color="#6aa4b5" emissive="#1c3842" emissiveIntensity={0.4} roughness={0.5} />
      </instancedMesh>

      <instancedMesh ref={virusRef} args={[undefined, undefined, 28]}>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial color="#c95d5d" emissive="#632020" emissiveIntensity={0.6} roughness={0.38} />
      </instancedMesh>

      <mesh geometry={vesselGeo} material={capsuleMat} />

      <instancedMesh ref={dcRef} args={[undefined, undefined, 10]}>
        <sphereGeometry args={[1, 14, 12]} />
        <meshStandardMaterial color="#ffd166" emissive="#b5831a" emissiveIntensity={0.85} roughness={0.28} />
      </instancedMesh>

      <mesh position={[2.55, 0.12, 0]} scale={[1.5, 1.22, 1.12]} material={capsuleMat}>
        <sphereGeometry args={[1.05, 36, 26]} />
      </mesh>
      <mesh position={[2.55, 0.12, 0]} material={lymphMat}>
        <sphereGeometry args={[0.94, 32, 24]} />
      </mesh>

      <instancedMesh ref={cloneRef} args={[undefined, undefined, 16]}>
        <sphereGeometry args={[1, 18, 14]} />
        <meshStandardMaterial roughness={0.28} metalness={0.16} emissive="#ffd166" emissiveIntensity={0.38} />
      </instancedMesh>

      <BioTag position={[-3.3, 2.35, 0]} label={english ? 'Mucosal epithelium' : '黏膜纤毛上皮'} tone="cyan" visible={showLabels} />
      <BioTag position={[-0.1, -1.6, 0.3]} label={english ? 'Lymphatic vessel' : '输入淋巴管'} tone="gold" visible={showLabels} />
      <BioTag position={[2.55, 1.72, 0]} label={english ? 'Lymph node · expansion' : '淋巴结生发中心'} tone="gold" visible={showLabels} />
    </group>
  )
}

/** Cellular scale: organic amoeba macrophage + internal lysosomes + curved dendritic branches + spiked virion + delicate IgG. */
function CellScale({
  sample,
  vaccinated,
  reducedMotion,
  showLabels,
  english,
}: {
  sample: ImmuneSample
  vaccinated: boolean
  reducedMotion: boolean
  showLabels: boolean
  english: boolean
}) {
  const macroGroup = useRef<THREE.Group>(null)
  const preyVirusRef = useRef<THREE.Group>(null)
  const dcGroup = useRef<THREE.Group>(null)
  const thGroup = useRef<THREE.Group>(null)
  const tkGroup = useRef<THREE.Group>(null)
  const plasmaGroup = useRef<THREE.Group>(null)
  const pulseRingRef = useRef<THREE.Mesh>(null)
  const swarmVirusRef = useRef<THREE.InstancedMesh>(null)
  const swarmAbRef = useRef<THREE.InstancedMesh>(null)
  const memoryRef = useRef<THREE.InstancedMesh>(null)

  const macroMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#0c1b24',
        rimColor: '#7fd6e8',
        power: 1.95,
        intensity: 1.48,
        opacity: 0.84,
        pulseSpeed: 1.3,
        pulseAmp: 0.08,
        deformAmp: 0.16,
        deformFreq: 3.1,
        deformSpeed: 0.85,
        lobeAmp: 0.22,
        lobeBiasDir: [1, 0.08, 0.05],
      }),
    [],
  )
  const dcMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#1f180b',
        rimColor: '#ffd166',
        power: 2.0,
        intensity: 1.35,
        opacity: 0.88,
        deformAmp: 0.11,
        deformFreq: 4.0,
        deformSpeed: 0.65,
        lobeAmp: 0.16,
      }),
    [],
  )
  const branchMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#261c0b',
        rimColor: '#f5ce6d',
        power: 1.85,
        intensity: 1.18,
        opacity: 0.82,
      }),
    [],
  )
  const tHelperMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#11202e',
        rimColor: '#8ecae6',
        power: 2.05,
        intensity: 1.32,
        opacity: 0.88,
        deformAmp: 0.05,
        deformFreq: 5.2,
        deformSpeed: 1.1,
      }),
    [],
  )
  const tKillerMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#0e242a',
        rimColor: '#67d1c6',
        power: 2.05,
        intensity: 1.35,
        opacity: 0.88,
        deformAmp: 0.055,
        deformFreq: 5.0,
        deformSpeed: 1.2,
      }),
    [],
  )
  const plasmaMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#221b0f',
        rimColor: '#f5d27b',
        power: 1.95,
        intensity: 1.4,
        opacity: 0.88,
        deformAmp: 0.06,
        deformFreq: 4.0,
        deformSpeed: 0.9,
      }),
    [],
  )
  const infectedMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#261114',
        rimColor: '#d46a6a',
        power: 2.0,
        intensity: 1.25,
        opacity: 0.84,
        deformAmp: 0.075,
        deformFreq: 3.8,
        deformSpeed: 1.4,
      }),
    [],
  )
  const virionMat = useMemo(
    () =>
      createFresnelBioMaterial({
        coreColor: '#361316',
        rimColor: '#d96b6b',
        power: 1.75,
        intensity: 1.22,
        opacity: 0.95,
        deformAmp: 0.14,
        deformFreq: 11.0,
        deformSpeed: 0.5,
      }),
    [],
  )

  const abGeo = useMemo(() => buildAntibodyGeo(), [])
  const dcBranches = useMemo(() => {
    const dirs = [
      new THREE.Vector3(0.92, 0.34, 0.18).normalize(),
      new THREE.Vector3(-0.88, 0.42, 0.28).normalize(),
      new THREE.Vector3(0.26, 0.92, -0.25).normalize(),
      new THREE.Vector3(-0.34, -0.88, 0.28).normalize(),
      new THREE.Vector3(0.58, -0.68, -0.44).normalize(),
      new THREE.Vector3(-0.62, 0.16, -0.76).normalize(),
    ]
    return dirs.map((dir, i) => ({
      dir,
      quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
      geo: buildOrganicDendriteGeo(501 + i * 19, 0.58 + (i % 3) * 0.15),
    }))
  }, [])

  const lysosomes = useMemo(() => {
    const rng = seededRand(888)
    return Array.from({ length: 9 }, () => ({
      pos: [(rng() - 0.5) * 1.15, (rng() - 0.5) * 0.95, (rng() - 0.5) * 0.7] as [number, number, number],
      r: 0.08 + rng() * 0.085,
      tint: rng() < 0.45 ? '#ffd166' : '#5bb6c9',
    }))
  }, [])

  const dummy = useMemo(() => new THREE.Object3D(), [])

  const virusSeeds = useMemo(() => {
    const rng = seededRand(1337)
    return Array.from({ length: 28 }, () => ({
      angle: rng() * Math.PI * 2,
      rad: 1.65 + rng() * 4.1,
      y: (rng() - 0.5) * 3.4,
      spd: 0.24 + rng() * 0.42,
      size: 0.085 + rng() * 0.055,
    }))
  }, [])

  const abSeeds = useMemo(() => {
    const rng = seededRand(777)
    return Array.from({ length: 76 }, () => ({
      angle: rng() * Math.PI * 2,
      rad: 0.85 + rng() * 4.0,
      y: (rng() - 0.5) * 3.2,
      spd: 0.42 + rng() * 0.62,
    }))
  }, [])

  const spikeDirs = useMemo(() => {
    const dirs: THREE.Vector3[] = []
    const n = 22
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n
      const r = Math.sqrt(1 - y * y)
      const th = i * 2.39996
      dirs.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r))
    }
    return dirs
  }, [])

  useEffect(() => {
    return () => {
      abGeo.dispose()
      dcBranches.forEach((b) => b.geo.dispose())
      macroMat.dispose()
      dcMat.dispose()
      branchMat.dispose()
      tHelperMat.dispose()
      tKillerMat.dispose()
      plasmaMat.dispose()
      infectedMat.dispose()
      virionMat.dispose()
    }
  }, [abGeo, dcBranches, macroMat, dcMat, branchMat, tHelperMat, tKillerMat, plasmaMat, infectedMat, virionMat])

  useFrame((state) => {
    const t = reducedMotion ? 1.65 : state.clock.elapsedTime
    macroMat.uniforms.uTime.value = t
    dcMat.uniforms.uTime.value = t
    tHelperMat.uniforms.uTime.value = t
    tKillerMat.uniforms.uTime.value = t
    plasmaMat.uniforms.uTime.value = t
    infectedMat.uniforms.uTime.value = t
    virionMat.uniforms.uTime.value = t

    const phagoCycle = reducedMotion ? 0.5 : (t * 0.3) % 1
    const reach = phagoCycle < 0.62 ? Math.sin((phagoCycle / 0.62) * Math.PI) : 0
    macroMat.uniforms.uReach.value = reach

    if (macroGroup.current) {
      macroGroup.current.position.set(-1.55, Math.sin(t * 0.45) * 0.14, 0.15)
      macroGroup.current.rotation.y = Math.sin(t * 0.25) * 0.16
    }
    if (preyVirusRef.current) {
      const pull = clamp((phagoCycle - 0.14) / 0.66)
      const vx = 0.08 - pull * 1.48
      const vy = 0.12 - pull * 0.06 + (reducedMotion ? 0 : Math.sin(t * 2.1) * 0.05)
      const vs = phagoCycle > 0.84 ? clamp(1 - (phagoCycle - 0.84) / 0.15) : 1
      preyVirusRef.current.position.set(vx, vy, 0.26)
      preyVirusRef.current.rotation.set(t * 0.6, t * 0.45, 0)
      preyVirusRef.current.scale.setScalar(0.38 * Math.max(0.01, vs))
    }

    if (dcGroup.current) {
      const apcScale = 0.68 + sample.apc * 0.24
      dcGroup.current.position.set(0.68, -1.08 + Math.sin(t * 0.55 + 1) * 0.1, -0.3)
      dcGroup.current.scale.setScalar(apcScale)
      dcGroup.current.rotation.y = t * 0.14
    }

    if (thGroup.current) {
      const s = 0.54 + sample.tHelper * 0.36
      thGroup.current.position.set(1.52, -0.1 + Math.sin(t * 0.7 + 2) * 0.09, 0.25)
      thGroup.current.scale.setScalar(s)
    }
    if (pulseRingRef.current) {
      const ringT = reducedMotion ? 0.35 : (t * 0.75) % 1
      pulseRingRef.current.scale.setScalar(0.6 + ringT * 1.75)
      const mat = pulseRingRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = (1 - ringT) * (0.14 + sample.tHelper * 0.42)
    }

    if (tkGroup.current) {
      const approach = clamp(sample.tKiller * 1.15)
      tkGroup.current.position.set(2.25 - approach * 0.48, 0.98 + Math.cos(t * 0.8) * 0.08, -0.25)
      tkGroup.current.scale.setScalar(0.48 + sample.tKiller * 0.32)
    }

    if (plasmaGroup.current) {
      const bScale = 0.48 + sample.bPlasma * 0.5
      plasmaGroup.current.position.set(-0.1, 1.5 + Math.sin(t * 0.6) * 0.08, -0.55)
      plasmaGroup.current.scale.setScalar(bScale)
      plasmaGroup.current.rotation.y = -t * 0.2
    }

    if (swarmVirusRef.current) {
      const active = Math.max(5, Math.round(virusSeeds.length * clamp(sample.virus * 1.05 + 0.08)))
      for (let i = 0; i < virusSeeds.length; i++) {
        if (i >= active) {
          dummy.scale.setScalar(0.0001)
          dummy.position.set(0, -30, 0)
        } else {
          const s = virusSeeds[i]
          const ang = s.angle + t * s.spd * 0.26
          dummy.position.set(
            Math.cos(ang) * s.rad,
            s.y + Math.sin(t * 0.85 + i) * 0.16,
            Math.sin(ang) * s.rad * 0.42 - 1.1,
          )
          dummy.rotation.set(t * 0.4 + i, t * 0.3, 0)
          dummy.scale.setScalar(s.size)
        }
        dummy.updateMatrix()
        swarmVirusRef.current.setMatrixAt(i, dummy.matrix)
      }
      swarmVirusRef.current.instanceMatrix.needsUpdate = true
    }

    if (swarmAbRef.current) {
      const active = Math.round(abSeeds.length * clamp(sample.antibody * 1.1 + (vaccinated ? 0.18 : 0.06)))
      for (let i = 0; i < abSeeds.length; i++) {
        if (i >= active) {
          dummy.scale.setScalar(0.0001)
          dummy.position.set(0, -30, 0)
        } else {
          const s = abSeeds[i]
          const flow = s.angle + t * s.spd * 0.38
          dummy.position.set(
            Math.cos(flow) * s.rad * 0.9,
            s.y + Math.sin(t * 1.15 + i) * 0.2,
            Math.sin(flow) * s.rad * 0.42,
          )
          dummy.rotation.set(t * 0.8 + i, flow, Math.sin(t + i))
          dummy.scale.setScalar(0.58)
        }
        dummy.updateMatrix()
        swarmAbRef.current.setMatrixAt(i, dummy.matrix)
      }
      swarmAbRef.current.instanceMatrix.needsUpdate = true
    }

    if (memoryRef.current) {
      const total = 8
      const active = Math.round(total * clamp(sample.memory * 1.15))
      for (let i = 0; i < total; i++) {
        if (i >= active) {
          dummy.scale.setScalar(0.0001)
        } else {
          const a = (i / total) * Math.PI * 2 + t * 0.12
          dummy.position.set(Math.cos(a) * 3.1, Math.sin(a * 1.5) * 1.65, -1.65 + Math.sin(a) * 0.55)
          dummy.scale.setScalar(0.2)
        }
        dummy.updateMatrix()
        memoryRef.current.setMatrixAt(i, dummy.matrix)
      }
      memoryRef.current.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      {/* Continuous organic macrophage membrane + nucleus + internal lysosomes/organelles */}
      <group ref={macroGroup}>
        <mesh material={macroMat}>
          <icosahedronGeometry args={[1.22, 4]} />
        </mesh>
        <mesh position={[-0.28, 0.04, -0.06]} scale={[0.46, 0.35, 0.4]}>
          <sphereGeometry args={[1, 22, 18]} />
          <meshStandardMaterial color="#1b3b4a" roughness={0.55} emissive="#0a2029" emissiveIntensity={0.65} />
        </mesh>
        {lysosomes.map((ly, i) => (
          <mesh key={i} position={ly.pos}>
            <sphereGeometry args={[ly.r, 12, 10]} />
            <meshBasicMaterial color={ly.tint} transparent opacity={0.42} />
          </mesh>
        ))}
      </group>

      {/* Hero spiked virion being engulfed */}
      <group ref={preyVirusRef}>
        <mesh>
          <icosahedronGeometry args={[0.72, 2]} />
          <meshStandardMaterial color="#3c171a" emissive="#260b0d" roughness={0.42} metalness={0.18} />
        </mesh>
        {spikeDirs.map((dir, i) => (
          <mesh
            key={i}
            position={[dir.x * 0.86, dir.y * 0.86, dir.z * 0.86]}
            quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)}
          >
            <capsuleGeometry args={[0.075, 0.24, 4, 6]} />
            <meshStandardMaterial color="#d46a6a" emissive="#6d2222" emissiveIntensity={0.7} roughness={0.35} />
          </mesh>
        ))}
      </group>

      {/* Organic curved branching dendritic cell (no straight sticks!) */}
      <group ref={dcGroup}>
        <mesh material={dcMat}>
          <icosahedronGeometry args={[0.58, 4]} />
        </mesh>
        <mesh scale={[0.3, 0.26, 0.28]}>
          <sphereGeometry args={[1, 14, 12]} />
          <meshBasicMaterial color="#ffd166" transparent opacity={0.28} />
        </mesh>
        {dcBranches.map((b, i) => (
          <mesh key={i} geometry={b.geo} quaternion={b.quat} material={branchMat} />
        ))}
      </group>

      {/* CD4+ Helper T cell + cytokine ring */}
      <group ref={thGroup}>
        <mesh material={tHelperMat}>
          <icosahedronGeometry args={[0.54, 3]} />
        </mesh>
        <mesh scale={0.32}>
          <sphereGeometry args={[1, 14, 12]} />
          <meshBasicMaterial color="#8ecae6" transparent opacity={0.3} />
        </mesh>
        <mesh ref={pulseRingRef} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.72, 0.78, 40]} />
          <meshBasicMaterial color="#8ecae6" transparent opacity={0.35} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* CD8+ Cytotoxic T cell & stressed infected host cell */}
      <group ref={tkGroup}>
        <mesh material={tKillerMat}>
          <icosahedronGeometry args={[0.5, 3]} />
        </mesh>
        <mesh scale={0.28}>
          <sphereGeometry args={[1, 14, 12]} />
          <meshBasicMaterial color="#67d1c6" transparent opacity={0.32} />
        </mesh>
      </group>
      <mesh position={[2.45, 1.35, -0.55]} material={infectedMat} scale={0.86 - sample.tKiller * 0.2}>
        <icosahedronGeometry args={[0.74, 4]} />
      </mesh>

      {/* Plasma B cell */}
      <group ref={plasmaGroup}>
        <mesh material={plasmaMat}>
          <icosahedronGeometry args={[0.6, 4]} />
        </mesh>
        <mesh rotation={[0.55, 0.2, 0.4]}>
          <torusGeometry args={[0.72, 0.022, 8, 36]} />
          <meshBasicMaterial color="#ffd166" transparent opacity={0.42} />
        </mesh>
      </group>

      {/* Free virus swarm with bumpy corona shader (no plain red marbles!) */}
      <instancedMesh ref={swarmVirusRef} args={[undefined, undefined, virusSeeds.length]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#b84f53" emissive="#4d191b" emissiveIntensity={0.62} roughness={0.44} metalness={0.14} flatShading />
      </instancedMesh>

      {/* Delicate nanoscale IgG antibody swarm */}
      <instancedMesh ref={swarmAbRef} args={[abGeo, undefined, abSeeds.length]}>
        <meshStandardMaterial color="#ffd166" emissive="#7d5f1d" emissiveIntensity={0.48} roughness={0.34} metalness={0.2} />
      </instancedMesh>

      {/* Memory sentinel pool */}
      <instancedMesh ref={memoryRef} args={[undefined, undefined, 8]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#f5e3b0" emissive="#b58d2a" emissiveIntensity={0.6} roughness={0.25} />
      </instancedMesh>

      {/* Subtle diegetic role tags (auto-hidden in clean poster/fullscreen mode) */}
      <BioTag position={[-1.6, 1.55, 0.2]} label={english ? 'Macrophage' : '巨噬细胞'} tone="cyan" visible={showLabels} />
      <BioTag position={[0.15, 0.65, 0.2]} label={english ? 'Virion' : '病毒颗粒'} tone="crimson" visible={showLabels} />
      <BioTag position={[0.68, -1.92, -0.2]} label={english ? 'Dendritic cell' : '树突状细胞'} tone="gold" visible={showLabels} />
      <BioTag position={[1.75, -0.8, 0.2]} label={english ? 'CD4+ Helper T' : '辅助 T 细胞'} tone="cyan" visible={showLabels} />
      <BioTag position={[2.45, 2.15, -0.4]} label={english ? 'Infected cell' : '受染细胞'} tone="crimson" visible={showLabels} />
      <BioTag position={[-0.1, 2.28, -0.4]} label={english ? 'Plasma B cell' : '浆细胞'} tone="gold" visible={showLabels} />
    </group>
  )
}

/** Instanced real PDB atomic C-alpha cloud renderer (sow-pdb-backbone-v1). */
function PdbCloud({
  asset,
  targetRadius,
  beadRadius,
  colorForPoint,
  showSites = false,
}: {
  asset: PdbStructureAsset
  targetRadius: number
  beadRadius: number
  colorForPoint: (domain: string, chainId: string) => string
  showSites?: boolean
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const scaled = useMemo(() => scalePositions(asset, targetRadius), [asset, targetRadius])

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    const col = new THREE.Color()
    const colorCache = new Map<string, THREE.Color>()
    const getCol = (hex: string) => {
      let c = colorCache.get(hex)
      if (!c) {
        c = new THREE.Color(hex)
        colorCache.set(hex, c)
      }
      return c
    }

    for (let i = 0; i < asset.sampledCount; i++) {
      dummy.position.set(
        scaled.positions[i * 3],
        scaled.positions[i * 3 + 1],
        scaled.positions[i * 3 + 2],
      )
      const dom = asset.domains[asset.domainIdx[i]] ?? ''
      const ch = asset.chains[asset.chainIdx[i]]?.id ?? ''
      const isHighlight = dom === 'RBD' || dom === 'VH' || dom === 'VL'
      dummy.scale.setScalar(isHighlight ? beadRadius * 1.18 : beadRadius)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      col.copy(getCol(colorForPoint(dom, ch)))
      mesh.setColorAt(i, col)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [asset, scaled, beadRadius, colorForPoint])

  return (
    <group>
      <instancedMesh ref={meshRef} args={[undefined, undefined, asset.sampledCount]}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshStandardMaterial roughness={0.38} metalness={0.14} />
      </instancedMesh>
      {showSites && asset.bindingSites.slice(0, 2).map((site) => (
        <mesh
          key={site.id}
          position={[
            site.pos[0] * scaled.scale,
            site.pos[1] * scaled.scale,
            site.pos[2] * scaled.scale,
          ]}
        >
          <sphereGeometry args={[Math.max(0.08, site.radiusA * scaled.scale * 0.4), 14, 10]} />
          <meshBasicMaterial color="#ffd166" transparent opacity={0.26} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Molecular scale: Real PDB 1HZH IgG1 antibodies engaging real PDB 7KNB Spike RBD + ACE2. */
function MolecularScale({
  sample,
  vaccinated,
  reducedMotion,
  bundle,
  showLabels,
  english,
}: {
  sample: ImmuneSample
  vaccinated: boolean
  reducedMotion: boolean
  bundle: LoadedMolecularBundle
  showLabels: boolean
  english: boolean
}) {
  const centerRef = useRef<THREE.Group>(null)
  const heroAbRefs = useRef<Array<THREE.Group | null>>([])
  const swarmAbRefs = useRef<Array<THREE.Mesh | null>>([])
  const abGeo = useMemo(() => buildAntibodyGeo(), [])

  const colorSpike = useMemo(
    () => (dom: string) => {
      if (dom === 'ACE2') return '#78b6de'
      if (dom === 'RBD') return '#d96a6a'
      if (dom === 'NTD') return '#5e7d8c'
      if (dom === 'S2') return '#355362'
      return '#486b7a'
    },
    [],
  )
  const colorIgG = useMemo(
    () => (dom: string, ch: string) => {
      if (dom === 'VH' || dom === 'VL') return '#ffd166'
      if (dom === 'hinge') return '#c9a659'
      return ch === 'L' || ch === 'M' ? '#e6d2a0' : '#bfd4df'
    },
    [],
  )

  const heroDirs = useMemo(() => {
    const site = bundle.rbd7Knb?.bindingSites.find((s) => s.id === 'rbd-ace2-interface')
    const base = site
      ? new THREE.Vector3(site.pos[0], site.pos[1], site.pos[2]).normalize()
      : new THREE.Vector3(0.45, 0.78, 0.42).normalize()
    const up = new THREE.Vector3(0, 1, 0)
    const side1 = new THREE.Vector3().crossVectors(base, up).normalize()
    if (side1.lengthSq() < 0.01) side1.set(1, 0, 0)
    const side2 = new THREE.Vector3().crossVectors(base, side1).normalize()
    return [
      base.clone().addScaledVector(side1, 0.48).normalize(),
      base.clone().addScaledVector(side1, -0.52).addScaledVector(side2, 0.25).normalize(),
      base.clone().addScaledVector(side2, -0.55).normalize(),
    ]
  }, [bundle.rbd7Knb])

  const swarmDirs = useMemo(
    () => [
      new THREE.Vector3(1.55, 0.85, -1.5),
      new THREE.Vector3(-1.55, 0.65, -1.2),
      new THREE.Vector3(1.65, -0.75, -1.1),
      new THREE.Vector3(-1.5, -0.95, -1.3),
    ],
    [],
  )

  useEffect(() => {
    return () => {
      abGeo.dispose()
    }
  }, [abGeo])

  useFrame((state) => {
    const t = reducedMotion ? 1.4 : state.clock.elapsedTime
    if (centerRef.current && !reducedMotion) {
      centerRef.current.rotation.y = t * 0.14
    }

    const bindProgress = clamp(sample.antibody * 1.15 + (vaccinated ? 0.3 : 0.08))
    const lockedCount = Math.max(1, Math.round(heroDirs.length * bindProgress))

    for (let i = 0; i < heroDirs.length; i++) {
      const grp = heroAbRefs.current[i]
      if (!grp) continue
      const dir = heroDirs[i]
      const locked = i < lockedCount
      const dist = locked ? 2.02 + Math.sin(t * 2 + i) * 0.04 : 3.2 + Math.sin(t * 0.9 + i) * 0.2
      grp.position.copy(dir).multiplyScalar(dist)
      grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
    }

    for (let i = 0; i < swarmDirs.length; i++) {
      const mesh = swarmAbRefs.current[i]
      if (!mesh) continue
      const active = i < Math.round(swarmDirs.length * clamp(bindProgress * 1.15))
      mesh.visible = active
      const d = swarmDirs[i]
      const r = 1.9 + Math.sin(t * 0.7 + i) * 0.12
      mesh.position.set(d.x * r, d.y * r, d.z * r)
      mesh.rotation.set(t * 0.3 + i, t * 0.22, i)
      mesh.scale.setScalar(0.8)
    }
  })

  return (
    <group ref={centerRef}>
      {bundle.rbd7Knb && (
        <PdbCloud
          asset={bundle.rbd7Knb}
          targetRadius={2.25}
          beadRadius={0.045}
          colorForPoint={colorSpike}
          showSites
        />
      )}

      {heroDirs.map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            heroAbRefs.current[i] = el
          }}
        >
          {bundle.igg1Hzh && (
            <PdbCloud
              asset={bundle.igg1Hzh}
              targetRadius={0.94}
              beadRadius={0.026}
              colorForPoint={colorIgG}
              showSites
            />
          )}
        </group>
      ))}

      {swarmDirs.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            swarmAbRefs.current[i] = el
          }}
          geometry={abGeo}
        >
          <meshStandardMaterial
            color="#c9b478"
            emissive="#5c4716"
            emissiveIntensity={0.28}
            roughness={0.48}
            transparent
            opacity={0.42}
          />
        </mesh>
      ))}

      <BioTag position={[0.45, 2.38, 0.2]} label={english ? 'IgG1 template · 1HZH' : 'IgG1 模板 · 1HZH'} tone="gold" visible={showLabels} />
      <BioTag position={[1.45, 0.35, 0.5]} label={english ? 'Spike RBD · 7KNB' : '刺突 RBD · 7KNB'} tone="crimson" visible={showLabels} />
      <BioTag position={[-1.65, -0.45, 0.5]} label={english ? 'Host ACE2' : 'ACE2 受体'} tone="cyan" visible={showLabels} />
    </group>
  )
}

function CameraRig({
  scale,
  resetSignal,
  reducedMotion,
  onInteract,
}: {
  scale: ImmuneScale
  resetSignal: number
  reducedMotion: boolean
  onInteract: () => void
}) {
  const { camera, size } = useThree()
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null)
  const goalPos = useRef(new THREE.Vector3(...CAMERA_PRESETS[scale].pos))
  const goalTarget = useRef(new THREE.Vector3(...CAMERA_PRESETS[scale].target))
  const transitioning = useRef(true)

  useEffect(() => {
    const preset = CAMERA_PRESETS[scale]
    const portrait = size.width / Math.max(1, size.height) < 0.78
    const zoomOut = portrait ? 1.54 : 1.0
    const tgtX = portrait ? 0.0 : preset.target[0]
    goalPos.current.set(preset.pos[0], preset.pos[1] * (portrait ? 1.08 : 1), preset.pos[2] * zoomOut)
    goalTarget.current.set(tgtX, preset.target[1], preset.target[2])
    transitioning.current = true
  }, [scale, resetSignal, size.width, size.height])

  useFrame((_, delta) => {
    if (!transitioning.current || !controlsRef.current) return
    const k = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 4.5)
    camera.position.lerp(goalPos.current, k)
    controlsRef.current.target.lerp(goalTarget.current, k)
    controlsRef.current.update()
    if (camera.position.distanceTo(goalPos.current) < 0.04) {
      transitioning.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.06}
      minDistance={3.0}
      maxDistance={26}
      onStart={() => {
        transitioning.current = false
        onInteract()
      }}
    />
  )
}

export function ImmuneScene({
  scale,
  sample,
  vaccinated,
  playing,
  reducedMotion,
  resetSignal,
  molecularBundle,
  showLabels = true,
  english = false,
  onInteract,
}: ImmuneSceneProps) {
  return (
    <Canvas
      className="im-canvas"
      dpr={typeof window !== "undefined" && window.innerWidth <= 768 ? [1, 1.35] : [1, 2]}
      camera={{ position: CAMERA_PRESETS[scale].pos, fov: 42, near: 0.1, far: 120 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      frameloop={playing || !reducedMotion ? 'always' : 'demand'}
    >
      <color attach="background" args={['#07090b']} />
      <fogExp2 attach="fog" args={['#07090b', 0.032]} />

      <ambientLight intensity={0.34} color="#8ba6b8" />
      <directionalLight position={[6, 9, 8]} intensity={1.42} color="#dcecf5" />
      <directionalLight position={[-7, -3, -6]} intensity={0.7} color="#6d9fb8" />
      <pointLight position={[2.2, 1.8, 5.5]} intensity={1.28} distance={18} color="#ffd166" decay={2} />

      <BokehParticles reducedMotion={reducedMotion} />

      {scale === 'tissue' && (
        <TissueScale
          sample={sample}
          vaccinated={vaccinated}
          reducedMotion={reducedMotion}
          showLabels={showLabels}
          english={english}
        />
      )}
      {scale === 'cell' && (
        <CellScale
          sample={sample}
          vaccinated={vaccinated}
          reducedMotion={reducedMotion}
          showLabels={showLabels}
          english={english}
        />
      )}
      {scale === 'molecular' && (
        <MolecularScale
          sample={sample}
          vaccinated={vaccinated}
          reducedMotion={reducedMotion}
          bundle={molecularBundle}
          showLabels={showLabels}
          english={english}
        />
      )}

      <CameraRig
        scale={scale}
        resetSignal={resetSignal}
        reducedMotion={reducedMotion}
        onInteract={onInteract}
      />
    </Canvas>
  )
}
