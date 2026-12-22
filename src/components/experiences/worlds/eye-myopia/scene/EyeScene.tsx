import { type ComponentRef, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import {
  NAVARRO_1985,
  NAVARRO_DISPERSION,
  navarroAccommodationGeometry,
  type CorrectionMode,
  type OpticalStateResult,
  type RayPath,
} from '../model/optics'

const MM = 0.16
const CENTER_Z_MM = 11.8

function optToWorld(xMm: number, yMm: number, zMm: number): [number, number, number] {
  return [(zMm - CENTER_Z_MM) * MM, yMm * MM, xMm * MM]
}

interface EyeSceneProps {
  result: OpticalStateResult
  axialLengthMm: number
  pupilMm: number
  axisDeg: number
  cylinderD: number
  correction: CorrectionMode
  orthokProgress: number
  lasikProgress: number
  showChromatic: boolean
  showCutaway: boolean
  playing: boolean
  resetToken: number
  cleanMode?: boolean
  onInteraction: () => void
  onDiveRetina: () => void
}

function createFundusTexture(): THREE.CanvasTexture {
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  // Deep velvet dark-field retinal pigment epithelium base
  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#1e0b0d')
  bg.addColorStop(0.5, '#3b1514')
  bg.addColorStop(1, '#260d0f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Subtle choroidal vascular striations (organic marbled depth)
  for (let i = 0; i < 90; i++) {
    const y0 = (i / 90) * h
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(92, 34, 28, 0.28)' : 'rgba(20, 8, 10, 0.24)'
    ctx.lineWidth = 2 + (i % 5)
    ctx.beginPath()
    ctx.moveTo(0, y0)
    ctx.bezierCurveTo(w * 0.33, y0 + Math.sin(i * 0.7) * 28, w * 0.66, y0 - Math.cos(i * 0.5) * 24, w, y0 + Math.sin(i * 0.3) * 18)
    ctx.stroke()
  }

  // Macula lutea warm amber glow near posterior pole
  const macX = w * 0.52
  const macY = h * 0.50
  const macGlow = ctx.createRadialGradient(macX, macY, 6, macX, macY, 128)
  macGlow.addColorStop(0, 'rgba(255, 198, 102, 0.38)')
  macGlow.addColorStop(0.32, 'rgba(186, 86, 48, 0.22)')
  macGlow.addColorStop(1, 'rgba(59, 21, 20, 0)')
  ctx.fillStyle = macGlow
  ctx.beginPath()
  ctx.arc(macX, macY, 128, 0, Math.PI * 2)
  ctx.fill()

  // Brighter fovea centralis pinpoint highlight
  const fovGlow = ctx.createRadialGradient(macX, macY, 1, macX, macY, 18)
  fovGlow.addColorStop(0, 'rgba(255, 224, 150, 0.55)')
  fovGlow.addColorStop(1, 'rgba(255, 180, 90, 0)')
  ctx.fillStyle = fovGlow
  ctx.beginPath()
  ctx.arc(macX, macY, 18, 0, Math.PI * 2)
  ctx.fill()

  // Optic disc (pale warm cream glow slightly nasal)
  const discX = w * 0.36
  const discY = h * 0.52
  const discGlow = ctx.createRadialGradient(discX, discY, 4, discX, discY, 42)
  discGlow.addColorStop(0, 'rgba(245, 214, 156, 0.65)')
  discGlow.addColorStop(0.55, 'rgba(202, 134, 82, 0.28)')
  discGlow.addColorStop(1, 'rgba(120, 56, 36, 0)')
  ctx.fillStyle = discGlow
  ctx.beginPath()
  ctx.arc(discX, discY, 42, 0, Math.PI * 2)
  ctx.fill()

  // Recursive organic retinal vessel tree radiating from optic disc
  const drawBranch = (x: number, y: number, angle: number, len: number, width: number, depth: number, isVein: boolean) => {
    if (depth <= 0 || len < 10) return
    const ctrlAng = angle + (depth % 2 === 0 ? 0.18 : -0.16)
    const cx = x + Math.cos(ctrlAng) * len * 0.55
    const cy = y + Math.sin(ctrlAng) * len * 0.55
    const nx = x + Math.cos(angle) * len
    const ny = y + Math.sin(angle) * len
    ctx.strokeStyle = isVein ? 'rgba(64, 14, 20, 0.72)' : 'rgba(168, 42, 42, 0.78)'
    ctx.lineWidth = width
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(cx, cy, nx, ny)
    ctx.stroke()

    const spread = 0.28 + (depth * 0.05)
    drawBranch(nx, ny, angle - spread, len * 0.74, width * 0.68, depth - 1, isVein)
    drawBranch(nx, ny, angle + spread, len * 0.70, width * 0.66, depth - 1, isVein)
  }

  const trunks = [-1.25, -0.78, -0.35, 0.35, 0.82, 1.32, 2.35, -2.4]
  trunks.forEach((a, i) => {
    drawBranch(discX, discY, a, 86 + (i % 3) * 16, i % 2 === 0 ? 4.4 : 3.4, 4, i % 2 === 0)
  })

  // Micro grain so smooth bowl reads like a real biomedical image
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (((i * 2654435761) >>> 24) - 128) * 0.055
    d[i] = Math.max(0, Math.min(255, d[i] + n))
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n))
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n))
  }
  ctx.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function buildConicProfilePoints(
  radiusMm: number,
  conicQ: number,
  semiDiameterMm: number,
  zVertexMm: number,
  steps = 28,
): THREE.Vector2[] {
  const pts: THREE.Vector2[] = []
  const c = 1 / radiusMm
  const k = 1 + conicQ
  for (let i = 0; i <= steps; i++) {
    const r = (semiDiameterMm * i) / steps
    const disc = Math.max(0.02, 1 - k * c * c * r * r)
    const sag = (c * r * r) / (1 + Math.sqrt(disc))
    pts.push(new THREE.Vector2(r * MM, (zVertexMm + sag - CENTER_Z_MM) * MM))
  }
  return pts
}

function buildLensGeometry(
  zAntMm: number,
  rAntMm: number,
  qAnt: number,
  zPostMm: number,
  rPostMm: number,
  qPost: number,
  semiDiameterMm: number,
  segments = 48,
  phiLength = Math.PI * 2,
  phiStart = 0,
): THREE.LatheGeometry {
  const ant = buildConicProfilePoints(rAntMm, qAnt, semiDiameterMm, zAntMm, 24)
  const post = buildConicProfilePoints(rPostMm, qPost, semiDiameterMm, zPostMm, 24)
  const contour: THREE.Vector2[] = [...ant, ...post.reverse()]
  const geo = new THREE.LatheGeometry(contour, segments, phiStart, phiLength)
  geo.computeVertexNormals()
  return geo
}

function buildShellGeometry(
  innerR: number,
  outerR: number,
  centerZMm: number,
  thetaStart: number,
  thetaEnd: number,
  phiStart: number,
  phiLength: number,
  steps = 34,
): THREE.BufferGeometry {
  const contour: THREE.Vector2[] = []
  for (let i = 0; i <= steps; i++) {
    const th = thetaStart + ((thetaEnd - thetaStart) * i) / steps
    contour.push(new THREE.Vector2(Math.sin(th) * outerR * MM, (centerZMm - Math.cos(th) * outerR - CENTER_Z_MM) * MM))
  }
  for (let i = steps; i >= 0; i--) {
    const th = thetaStart + ((thetaEnd - thetaStart) * i) / steps
    contour.push(new THREE.Vector2(Math.sin(th) * innerR * MM, (centerZMm - Math.cos(th) * innerR - CENTER_Z_MM) * MM))
  }
  const geo = new THREE.LatheGeometry(contour, 48, phiStart, phiLength)
  geo.computeVertexNormals()
  return geo
}

function PhotonPulses({
  rays,
  playing,
  color,
  speed = 0.34,
}: {
  rays: RayPath[]
  playing: boolean
  color: string
  speed?: number
}) {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const curves = useMemo(
    () =>
      rays.map((ray) => {
        const pts = ray.points.map((p) => new THREE.Vector3(...optToWorld(p.x, p.y, p.z)))
        const cumLen = pts.reduce<number[]>((acc, p, i) => [...acc, i === 0 ? 0 : acc[i - 1] + p.distanceTo(pts[i - 1])], [])
        return { pts, cumLen }
      }),
    [rays],
  )
  const phaseRef = useRef(0)
  const count = rays.length * 3

  useFrame((_, delta) => {
    const mesh = instRef.current
    if (!mesh) return
    if (playing) phaseRef.current = (phaseRef.current + Math.min(0.05, delta) * speed) % 1
    let idx = 0
    for (let r = 0; r < curves.length; r++) {
      const { pts, cumLen } = curves[r]
      const total = cumLen[cumLen.length - 1] || 1
      for (let k = 0; k < 3; k++) {
        const u = (phaseRef.current + k / 3 + r * 0.09) % 1
        const target = u * total
        let seg = 0
        while (seg < cumLen.length - 2 && cumLen[seg + 1] < target) seg++
        const segLen = Math.max(1e-5, cumLen[seg + 1] - cumLen[seg])
        const alpha = (target - cumLen[seg]) / segLen
        dummy.position.lerpVectors(pts[seg], pts[seg + 1], alpha)
        const fade = Math.sin(u * Math.PI)
        const s = 0.028 + 0.024 * fade
        dummy.scale.set(s, s, s)
        dummy.updateMatrix()
        mesh.setMatrixAt(idx++, dummy.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={instRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 10]} />
      <meshBasicMaterial color={color} transparent opacity={0.92} blending={THREE.AdditiveBlending} depthWrite={false} />
    </instancedMesh>
  )
}

function OpticalAxisRuler({
  axialLengthMm,
  focusZMm,
  focusOffsetMm,
  cleanMode,
}: {
  axialLengthMm: number
  focusZMm: number
  focusOffsetMm: number
  cleanMode: boolean
}) {
  // Position neatly BELOW globe bottom with zero overlap against bottom-left telemetry pill!
  const y = -2.14
  const startX = optToWorld(0, 0, -14)[0]
  const endX = optToWorld(0, 0, Math.max(27.5, axialLengthMm + 1.5))[0]
  const corneaX = optToWorld(0, 0, 0)[0]
  const retinaX = optToWorld(0, 0, axialLengthMm)[0]
  const clampedFocusX = optToWorld(0, 0, Math.min(30, Math.max(-4, focusZMm)))[0]

  const ticks = useMemo(() => {
    const arr: { x: number; tall: boolean }[] = []
    for (let mm = -10; mm <= 28; mm += 1) {
      arr.push({ x: optToWorld(0, 0, mm)[0], tall: mm % 5 === 0 })
    }
    return arr
  }, [])

  return (
    <group>
      <Line points={[[startX, y, 0], [endX, y, 0]]} color="#3a4552" lineWidth={1} transparent opacity={0.62} />
      <Line
        points={[[optToWorld(0, 0, -34)[0], 0, 0], [optToWorld(0, 0, axialLengthMm + 0.5)[0], 0, 0]]}
        color="#6a7a8a"
        lineWidth={0.75}
        dashed
        dashSize={0.12}
        gapSize={0.12}
        transparent
        opacity={0.34}
      />
      {ticks.map((t, i) => (
        <Line
          key={i}
          points={[[t.x, y, 0], [t.x, y + (t.tall ? 0.13 : 0.055), 0]]}
          color={t.tall ? '#8e9cad' : '#333d49'}
          lineWidth={t.tall ? 1.1 : 0.75}
          transparent
          opacity={t.tall ? 0.75 : 0.42}
        />
      ))}
      <Line points={[[corneaX, y, 0], [corneaX, y + 0.24, 0]]} color="#7dd3fc" lineWidth={1.6} transparent opacity={0.85} />
      <Line points={[[retinaX, y, 0], [retinaX, y + 0.24, 0]]} color="#f4f0e8" lineWidth={1.7} transparent opacity={0.88} />

      {/* Focal diamond snapped directly onto the ruler axis line */}
      <mesh position={[clampedFocusX, y, 0]}>
        <octahedronGeometry args={[0.058, 0]} />
        <meshBasicMaterial color="#ffd166" />
      </mesh>
      <Line
        points={[[clampedFocusX, y + 0.07, 0], [clampedFocusX, -0.06, 0]]}
        color="#ffd166"
        lineWidth={0.95}
        dashed
        dashSize={0.08}
        gapSize={0.11}
        transparent
        opacity={0.35}
      />

      {/* Minimal Swiss hairline callout labels (hidden in clean poster mode) */}
      {!cleanMode && (
        <>
          <Html position={[corneaX, y - 0.18, 0]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
            <div className="eym-3d-tag eym-3d-cyan">0 mm</div>
          </Html>
          <Html position={[clampedFocusX, y - 0.18, 0]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
            <div className="eym-3d-tag eym-3d-gold">
              {focusOffsetMm >= 0 ? '+' : ''}
              {focusOffsetMm.toFixed(2)} mm
            </div>
          </Html>
          <Html position={[retinaX + 0.34, y - 0.18, 0]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
            <div className="eym-3d-tag">L {axialLengthMm.toFixed(1)}</div>
          </Html>
        </>
      )}
    </group>
  )
}

function EyeRig({
  result,
  axialLengthMm,
  pupilMm,
  axisDeg,
  cylinderD,
  correction,
  orthokProgress,
  lasikProgress,
  showChromatic,
  showCutaway,
  playing,
  resetToken,
  cleanMode = false,
  onInteraction,
}: EyeSceneProps) {
  const { camera, size } = useThree()
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const laserRef = useRef<THREE.Group>(null)
  const laserBeamRef = useRef<THREE.Mesh>(null)
  const focalRingRef = useRef<THREE.Mesh>(null)

  const summary = result.summary
  const geom = useMemo(() => navarroAccommodationGeometry(summary.effectiveAccommodationD), [summary.effectiveAccommodationD])
  const fundusTex = useMemo(() => createFundusTexture(), [])

  useEffect(() => {
    return () => {
      fundusTex.dispose()
    }
  }, [fundusTex])

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const aspect = size.width / Math.max(1, size.height)
    const dist = aspect < 0.85 ? 19.5 : aspect < 1.2 ? 11.2 : cleanMode ? 7.2 : 8.15
    const xOff = aspect < 0.85 ? 0.0 : cleanMode ? 0.18 : 0.42
    const yTarget = aspect < 0.85 ? -0.1 : -0.32
    cam.position.set(xOff, 0.72, dist)
    cam.lookAt(xOff * 0.65, yTarget, 0.0)
    if (controlsRef.current) {
      controlsRef.current.target.set(xOff * 0.65, yTarget, 0.0)
      controlsRef.current.update()
    }
  }, [camera, resetToken, size.width, size.height, cleanMode])

  const globeRadiusMm = 11.85
  const retinaInnerR = globeRadiusMm - 1.08
  const eyeCenterZMm = axialLengthMm - retinaInnerR
  const cutawayPhiStart = showCutaway ? Math.PI * 0.5 : 0
  const cutawayPhiLength = showCutaway ? Math.PI : Math.PI * 2

  const scleraGeo = useMemo(
    () => buildShellGeometry(globeRadiusMm - 0.46, globeRadiusMm + 0.18, eyeCenterZMm, 0.44, Math.PI - 0.015, cutawayPhiStart, cutawayPhiLength),
    [eyeCenterZMm, cutawayPhiStart, cutawayPhiLength],
  )
  const choroidGeo = useMemo(
    () => buildShellGeometry(globeRadiusMm - 0.80, globeRadiusMm - 0.52, eyeCenterZMm, 0.48, Math.PI - 0.015, cutawayPhiStart, cutawayPhiLength),
    [eyeCenterZMm, cutawayPhiStart, cutawayPhiLength],
  )
  const retinaGeo = useMemo(
    () => buildShellGeometry(retinaInnerR, globeRadiusMm - 0.86, eyeCenterZMm, 0.54, Math.PI - 0.015, cutawayPhiStart, cutawayPhiLength),
    [eyeCenterZMm, retinaInnerR, cutawayPhiStart, cutawayPhiLength],
  )

  const corneaR = summary.corneaAntEffectiveR
  const corneaGeo = useMemo(
    () => buildLensGeometry(0.0, corneaR, NAVARRO_1985.corneaAntQ, 0.55, NAVARRO_1985.corneaPostR, 0, 5.75, 48, cutawayPhiLength, cutawayPhiStart),
    [corneaR, cutawayPhiLength, cutawayPhiStart],
  )
  const lensAntZ = 0.55 + geom.d2
  const lensPostZ = lensAntZ + geom.d3
  const lensGeo = useMemo(
    () => buildLensGeometry(lensAntZ, geom.R3, geom.Q3, lensPostZ, geom.R4, geom.Q4, 4.55, 48, cutawayPhiLength, cutawayPhiStart),
    [lensAntZ, lensPostZ, geom.R3, geom.R4, geom.Q3, geom.Q4, cutawayPhiLength, cutawayPhiStart],
  )

  const specPowerD = summary.spectacleRxSphereD + 0.5 * summary.spectacleRxCylD
  const specGeo = useMemo(() => {
    const rFront = Math.abs(specPowerD) < 0.05 ? 1e4 : 180 / Math.max(-10, Math.min(10, specPowerD))
    const edgeThick = specPowerD < 0 ? Math.min(3.2, 0.8 + Math.abs(specPowerD) * 0.25) : 0.7
    const centerThick = specPowerD > 0 ? Math.min(3.2, 0.8 + Math.abs(specPowerD) * 0.24) : 0.85
    const semi = 9.2
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 16; i++) {
      const r = (semi * i) / 16
      const sag = specPowerD < 0 ? -(r * r) / (2 * Math.max(25, Math.abs(rFront) * 1.4)) : (r * r) / (2 * Math.max(25, Math.abs(rFront) * 1.4))
      pts.push(new THREE.Vector2(r * MM, (-12.0 - centerThick * 0.5 + sag - CENTER_Z_MM) * MM))
    }
    for (let i = 16; i >= 0; i--) {
      const r = (semi * i) / 16
      const edgeDelta = ((edgeThick - centerThick) * (r * r)) / (semi * semi)
      pts.push(new THREE.Vector2(r * MM, (-12.0 + centerThick * 0.5 + edgeDelta * 0.45 - CENTER_Z_MM) * MM))
    }
    const geo = new THREE.LatheGeometry(pts, 44, 0, Math.PI * 2)
    geo.computeVertexNormals()
    return geo
  }, [specPowerD])

  const orthokGeo = useMemo(
    () => buildLensGeometry(-0.18, Math.max(7.8, corneaR + 0.35), -0.1, -0.02, Math.max(7.5, corneaR + 0.22), -0.1, 5.2, 48, cutawayPhiLength, cutawayPhiStart),
    [corneaR, cutawayPhiLength, cutawayPhiStart],
  )

  const zonules = useMemo(() => {
    const arr: [[number, number, number], [number, number, number]][] = []
    const zLensEq = 0.55 + geom.d2 + geom.d3 * 0.48
    const n = showCutaway ? 10 : 18
    for (let i = 0; i < n; i++) {
      const phi = showCutaway ? Math.PI + (Math.PI * i) / (n - 1) : (Math.PI * 2 * i) / n
      const x1 = Math.sin(phi) * 4.4
      const y1 = Math.cos(phi) * 4.4
      const x2 = Math.sin(phi) * 6.45
      const y2 = Math.cos(phi) * 6.45
      arr.push([optToWorld(x1, y1, zLensEq), optToWorld(x2, y2, zLensEq - 0.55)])
    }
    return arr
  }, [geom.d2, geom.d3, showCutaway])

  const opticNervePos = optToWorld(-3.1, -0.35, axialLengthMm + 1.5)

  useEffect(() => {
    return () => {
      scleraGeo.dispose()
      choroidGeo.dispose()
      retinaGeo.dispose()
      corneaGeo.dispose()
      lensGeo.dispose()
      specGeo.dispose()
      orthokGeo.dispose()
    }
  }, [scleraGeo, choroidGeo, retinaGeo, corneaGeo, lensGeo, specGeo, orthokGeo])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (laserRef.current && correction === 'lasik') {
      const sweepY = playing ? Math.sin(t * 3.1) * 0.28 : 0.1
      const sweepZ = playing ? Math.cos(t * 2.3) * 0.14 : 0
      laserRef.current.position.y = sweepY
      laserRef.current.position.z = sweepZ
    }
    if (laserBeamRef.current && correction === 'lasik') {
      const pulse = playing ? 0.45 + 0.35 * Math.sin(t * 14) : 0.4
      const mat = laserBeamRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = lasikProgress > 0.02 ? pulse * (0.4 + 0.6 * (1 - Math.abs(lasikProgress - 0.5))) : 0.2
    }
    if (focalRingRef.current) {
      const s = 1 + (playing ? Math.sin(t * 3.0) * 0.05 : 0)
      focalRingRef.current.scale.set(s, s, 1)
    }
  })

  // Primary golden rays lie in the visible Y-Z camera plane; cyan rays show orthogonal meridian!
  const primaryRays = result.rays.filter((r) => r.meridian === 'vertical')
  const orthoRays = result.rays.filter((r) => r.meridian === 'horizontal')
  const showOrthoMeridian = Math.abs(cylinderD) > 0.05
  const focusWorldX = optToWorld(0, 0, Math.min(31, Math.max(-4, summary.imageFocusZMm)))[0]
  const retinaWorldX = optToWorld(0, 0, axialLengthMm - 0.08)[0]
  const blurRadiusWorld = Math.max(0.04, Math.min(0.75, summary.blurCircleMm * MM * 0.85))
  const isSharp = Math.abs(summary.focusOffsetMm) < 0.16
  const irisInner = Math.max(0.95, Math.min(4.0, pupilMm * 0.5)) * MM
  const irisOuter = 5.45 * MM
  const irisX = optToWorld(0, 0, 3.2)[0]
  const corneaApexX = optToWorld(0, 0, 0)[0]

  return (
    <>
      <color attach="background" args={['#07090b']} />
      <fog attach="fog" args={['#07090b', 24, 52]} />

      <ambientLight intensity={0.30} color="#c9d6e5" />
      <directionalLight position={[-4.5, 5.5, 6.0]} intensity={1.85} color="#f6efe2" />
      <directionalLight position={[5.0, -2.5, 3.5]} intensity={0.85} color="#7db8e8" />
      <pointLight position={[corneaApexX - 1.5, 0.9, 2.6]} intensity={5.2} distance={10} color="#c4e6ff" />
      <pointLight position={[0.6, 0.8, 3.8]} intensity={3.2} distance={10} color="#fff2d6" />
      <pointLight position={[retinaWorldX - 0.4, 0.1, 0.2]} intensity={isSharp ? 2.6 : 1.3} distance={4.5} color="#ffd166" />

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.07}
        minDistance={3.2}
        maxDistance={26}
        enablePan={false}
        onStart={onInteraction}
      />

      {/* Eyeball Optical Assembly */}
      <group rotation={[0, 0, -Math.PI / 2]}>
        <mesh geometry={scleraGeo}>
          <meshStandardMaterial color="#d6cec2" roughness={0.56} metalness={0.08} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={choroidGeo}>
          <meshStandardMaterial color="#3c1f24" roughness={0.78} metalness={0.05} side={THREE.DoubleSide} />
        </mesh>
        {/* Inner Retina membrane with rich procedural vascular & macula fundus texture */}
        <mesh geometry={retinaGeo}>
          <meshStandardMaterial
            map={fundusTex}
            emissive="#2b0f0e"
            emissiveIntensity={0.32}
            roughness={0.52}
            metalness={0.04}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={corneaGeo}>
          <meshPhysicalMaterial
            color="#a8dbff"
            emissive="#1d4f73"
            emissiveIntensity={0.28}
            roughness={0.06}
            metalness={0.12}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            transparent
            opacity={0.34}
            reflectivity={0.9}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <mesh geometry={lensGeo}>
          <meshPhysicalMaterial
            color="#ffe2a3"
            emissive="#8a5a18"
            emissiveIntensity={0.34}
            roughness={0.08}
            metalness={0.1}
            clearcoat={1.0}
            clearcoatRoughness={0.06}
            transparent
            opacity={0.52}
            reflectivity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
        {correction === 'glasses' && (
          <mesh geometry={specGeo}>
            <meshPhysicalMaterial
              color="#9be0ff"
              emissive="#1d4f73"
              emissiveIntensity={0.26}
              roughness={0.05}
              metalness={0.15}
              clearcoat={1.0}
              clearcoatRoughness={0.03}
              transparent
              opacity={0.32}
              reflectivity={0.95}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}
        {correction === 'orthok' && (
          <mesh geometry={orthokGeo}>
            <meshPhysicalMaterial
              color="#5eead4"
              emissive="#0f766e"
              emissiveIntensity={0.28 + 0.35 * orthokProgress}
              roughness={0.06}
              transparent
              opacity={0.44 + 0.2 * orthokProgress}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {/* Iris & Pupil */}
      <mesh position={[irisX, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <ringGeometry args={[irisInner, irisOuter, 48, 1, showCutaway ? Math.PI * 0.5 : 0, showCutaway ? Math.PI : Math.PI * 2]} />
        <meshStandardMaterial color="#3c4c57" roughness={0.68} metalness={0.18} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[irisX - 0.01, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <ringGeometry args={[irisInner, irisInner + 0.025, 48, 1, showCutaway ? Math.PI * 0.5 : 0, showCutaway ? Math.PI : Math.PI * 2]} />
        <meshBasicMaterial color="#9fb6c7" transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>

      {/* Ciliary zonules */}
      {zonules.map(([a, b], i) => (
        <Line key={`z-${i}`} points={[a, b]} color="#c9c2b2" lineWidth={0.9} transparent opacity={0.35} />
      ))}

      {/* Optic Nerve Trunk */}
      <mesh position={opticNervePos} rotation={[0.04, 0.25, -Math.PI / 2]}>
        <cylinderGeometry args={[0.24, 0.30, 0.72, 24]} />
        <meshStandardMaterial color="#b9a993" roughness={0.72} metalness={0.04} />
      </mesh>

      <OpticalAxisRuler
        axialLengthMm={axialLengthMm}
        focusZMm={summary.imageFocusZMm}
        focusOffsetMm={summary.focusOffsetMm}
        cleanMode={cleanMode}
      />

      {/* Primary Gold Ray Bundle (Y-Z camera plane) */}
      {primaryRays.map((ray, i) => {
        const pts = ray.points.map((p) => optToWorld(p.x, p.y, p.z))
        const isAxis = Math.abs(ray.pupilOffsetMm) < 0.01
        return (
          <Line
            key={`rp-${i}`}
            points={pts}
            color={isAxis ? '#f4f0e8' : '#ffd166'}
            lineWidth={isAxis ? 1.1 : 2.15}
            transparent
            opacity={isAxis ? 0.48 : 0.9}
          />
        )
      })}

      {/* Orthogonal Cyan Meridian Bundle (astigmatism focal line split) */}
      {orthoRays.map((ray, i) => {
        const pts = ray.points.map((p) => optToWorld(p.x, p.y, p.z))
        return (
          <Line
            key={`ro-${i}`}
            points={pts}
            color="#63c5ff"
            lineWidth={showOrthoMeridian ? 1.8 : 0.85}
            transparent
            opacity={showOrthoMeridian ? 0.85 : 0.2}
          />
        )
      })}

      {/* Chromatic dispersion bundle */}
      {showChromatic &&
        result.chromaticRays.map((ray, i) => {
          const pts = ray.points.map((p) => optToWorld(p.x, p.y, p.z))
          return (
            <Line
              key={`rc-${i}`}
              points={pts}
              color={NAVARRO_DISPERSION[ray.wavelength].colorHex}
              lineWidth={2.0}
              transparent
              opacity={0.78}
            />
          )
        })}

      <PhotonPulses rays={primaryRays} playing={playing} color="#fff2c2" speed={0.52} />
      {showOrthoMeridian && <PhotonPulses rays={orthoRays} playing={playing} color="#9be2ff" speed={0.56} />}

      {/* Live Focus Marker */}
      <mesh position={[focusWorldX, 0, 0]} rotation={[0, Math.PI / 2, 0]} ref={focalRingRef}>
        <ringGeometry args={[0.045, 0.085, 32]} />
        <meshBasicMaterial color={isSharp ? '#ffd166' : '#ff8a5b'} transparent opacity={0.92} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[focusWorldX, 0, 0]}>
        <sphereGeometry args={[isSharp ? 0.055 : 0.036, 16, 16]} />
        <meshBasicMaterial color={isSharp ? '#fff4cc' : '#ff8a5b'} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* Retinal Blur Circle */}
      <group position={[retinaWorldX, 0, 0]} rotation={[0, Math.PI / 2, (axisDeg * Math.PI) / 180]}>
        <mesh>
          <circleGeometry args={[blurRadiusWorld, 40]} />
          <meshBasicMaterial
            color={isSharp ? '#ffd166' : '#ff7b54'}
            transparent
            opacity={isSharp ? 0.65 : 0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh>
          <ringGeometry args={[Math.max(0.02, blurRadiusWorld - 0.018), blurRadiusWorld + 0.012, 48]} />
          <meshBasicMaterial
            color={isSharp ? '#fff5cf' : '#ffb07c'}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Animated LASIK Excimer Laser Beam */}
      {correction === 'lasik' && (
        <group position={[corneaApexX - 0.04, 0, 0]}>
          <group ref={laserRef}>
            <mesh ref={laserBeamRef} position={[-1.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.022, 0.09, 2.7, 16]} />
              <meshBasicMaterial color="#7dd3fc" transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          </group>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <ringGeometry args={[0.45 * lasikProgress + 0.05, 0.50 * lasikProgress + 0.09, 48]} />
            <meshBasicMaterial color="#a5f3fc" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
    </>
  )
}

export function EyeScene(props: EyeSceneProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 36, near: 0.1, far: 80, position: [0.42, 0.72, 8.15] }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
      style={{ width: '100%', height: '100%', display: 'block', background: '#07090b' }}
    >
      <EyeRig {...props} />
    </Canvas>
  )
}
