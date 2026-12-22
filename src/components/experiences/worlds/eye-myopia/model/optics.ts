/**
 * Real 3D Schematic Eye Optical Engine
 *
 * Primary model: Navarro, Santamaria & Bescos (1985), J. Opt. Soc. Am. A 2(8), 1273-1281.
 * Reference comparison: Gullstrand No. 1 Exact Schematic Eye (1909).
 *
 * Coordinate convention (right-handed, mm):
 *   - Optical axis is +z (light travels from object at z < 0 toward retina at z = axialLength).
 *   - Anterior corneal vertex sits at z = 0.
 *   - x is horizontal (temporal/nasal depending on laterality), y is vertical.
 *   - Radius R > 0 means center of curvature is in +z (convex toward incoming light).
 */

export type WavelengthBand = 'C' | 'd' | 'F'
export type EyeLaterality = 'OD' | 'OS'
export type CorrectionMode = 'none' | 'glasses' | 'orthok' | 'lasik'
export type ColorVisionMode = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia'

export interface EyeSurfaceParams {
  id: 'spectacle' | 'cornea-ant' | 'cornea-post' | 'lens-ant' | 'lens-post' | 'retina'
  z: number
  radiusX: number
  radiusY: number
  axisDeg: number
  conicQ: number
  nAfter: number
  semiDiameter: number
}

export interface NavarroBaseParams {
  corneaAntR: number
  corneaAntQ: number
  corneaThickness: number
  corneaPostR: number
  corneaPostQ: number
  aqueousBaseD: number
  lensBaseD: number
  lensAntBaseR: number
  lensPostBaseR: number
  lensAntBaseQ: number
  lensPostBaseQ: number
  emmetropicAxialLength: number
  retinaRadius: number
  vertexDistanceMm: number
  nCornea: number
  nAqueous: number
  nLensBase: number
  nVitreous: number
}

export const NAVARRO_1985: NavarroBaseParams = {
  corneaAntR: 7.72,
  corneaAntQ: -0.26,
  corneaThickness: 0.55,
  corneaPostR: 6.50,
  corneaPostQ: 0.0,
  aqueousBaseD: 3.05,
  lensBaseD: 4.00,
  lensAntBaseR: 10.20,
  lensPostBaseR: -6.00,
  lensAntBaseQ: -3.1316,
  lensPostBaseQ: -1.0,
  emmetropicAxialLength: 24.004,
  retinaRadius: -12.0,
  vertexDistanceMm: 12.0,
  nCornea: 1.376,
  nAqueous: 1.3374,
  nLensBase: 1.420,
  nVitreous: 1.336,
}

export const NAVARRO_DISPERSION: Record<
  WavelengthBand,
  { nm: number; label: string; colorHex: string; nCornea: number; nAqueous: number; nLensDelta: number; nVitreous: number }
> = {
  C: { nm: 656.3, label: '656 nm (C)', colorHex: '#ff6b57', nCornea: 1.37405, nAqueous: 1.3354, nLensDelta: -0.0025, nVitreous: 1.3341 },
  d: { nm: 587.6, label: '588 nm (d)', colorHex: '#ffd166', nCornea: 1.376, nAqueous: 1.3374, nLensDelta: 0.0, nVitreous: 1.336 },
  F: { nm: 486.1, label: '486 nm (F)', colorHex: '#63b8ff', nCornea: 1.3807, nAqueous: 1.3422, nLensDelta: 0.00625, nVitreous: 1.3407 },
}

export interface GullstrandSurfaceRow {
  surface: string
  radiusMm: number | null
  positionMm: number
  thicknessMm: number | null
  nAfter: number
  notes: string
}

export const GULLSTRAND_NO1_RELAXED: GullstrandSurfaceRow[] = [
  { surface: 'Anterior cornea', radiusMm: 7.7, positionMm: 0.0, thicknessMm: 0.5, nAfter: 1.376, notes: 'Cornea' },
  { surface: 'Posterior cornea', radiusMm: 6.8, positionMm: 0.5, thicknessMm: 3.1, nAfter: 1.336, notes: 'Aqueous humor' },
  { surface: 'Anterior lens cortex', radiusMm: 10.0, positionMm: 3.6, thicknessMm: 0.546, nAfter: 1.386, notes: 'Outer cortex' },
  { surface: 'Anterior lens core', radiusMm: 7.911, positionMm: 4.146, thicknessMm: 2.419, nAfter: 1.406, notes: 'Equivalent nucleus' },
  { surface: 'Posterior lens core', radiusMm: -5.76, positionMm: 6.565, thicknessMm: 0.635, nAfter: 1.386, notes: 'Posterior cortex' },
  { surface: 'Posterior lens cortex', radiusMm: -6.0, positionMm: 7.2, thicknessMm: 16.8, nAfter: 1.336, notes: 'Vitreous humor' },
  { surface: 'Retina (axial apex)', radiusMm: -12.0, positionMm: 24.0, thicknessMm: null, nAfter: 1.336, notes: 'Approx. +1 D hyperopic' },
]

export interface OpticalInput {
  axialLengthMm: number
  objectDistanceM: number
  accommodationD: number
  ageYears: number
  pupilMm: number
  cylinderD: number
  axisDeg: number
  correction: CorrectionMode
  orthokProgress: number
  lasikProgress: number
  opticalZoneMm?: number
  spectacleSphereOverrideD?: number | null
  spectacleCylinderOverrideD?: number | null
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface RayPath {
  wavelength: WavelengthBand
  meridian: 'horizontal' | 'vertical'
  pupilOffsetMm: number
  points: Vec3[]
  hitRetina: Vec3
}

export interface ParaxialSummary {
  totalPowerD: number
  corneaPowerD: number
  lensPowerD: number
  effectiveFocalLengthMm: number
  imageFocusZMm: number
  focusMeridianXZMm: number
  focusMeridianYZMm: number
  focusOffsetMm: number
  ocularRefractionD: number
  spectacleRxSphereD: number
  spectacleRxCylD: number
  residualDefocusD: number
  residualAstigD: number
  blurCircleMm: number
  blurEllipseMm: { x: number; y: number }
  blurArcmin: number
  acuity: { decimal: number; snellen: string; logMAR: number }
  effectiveAccommodationD: number
  maxAccommodationD: number
  lasikAblationUm: number
  corneaAntEffectiveR: number
  corneaDeltaPowerD: number
  spectacleCenterPowerD: number
  chromaticShiftMm: number
  chromaticShiftD: number
}

export interface OpticalStateResult {
  surfaces: EyeSurfaceParams[]
  summary: ParaxialSummary
  rays: RayPath[]
  chromaticRays: RayPath[]
  uncorrectedSummary: ParaxialSummary
  correctedSummary: ParaxialSummary
}

/**
 * Hofstetter average formula for maximum accommodative amplitude (D) by age (years):
 *   A_max = 18.5 - 0.30 * age  (clamped to [0.5, 14] for physiological continuity).
 */
export function maxAccommodationForAge(ageYears: number): number {
  const clampedAge = Math.max(5, Math.min(90, ageYears))
  return Math.max(0.5, Math.min(14.0, 18.5 - 0.30 * clampedAge))
}

/**
 * Munnerlyn formula approximation for laser refractive corneal central ablation depth (um):
 *   depth_um = |D| * (opticalZone_mm)^2 / 3
 */
export function estimateMunnerlynAblationUm(sphereEquivalentD: number, opticalZoneMm = 6.5): number {
  const absD = Math.abs(sphereEquivalentD)
  const zone = Math.max(4.5, Math.min(8.0, opticalZoneMm))
  return (absD * zone * zone) / 3.0
}

/** Navarro (1985) accommodation equations as functions of accommodation demand A (D). */
export function navarroAccommodationGeometry(accommodationD: number, base: NavarroBaseParams = NAVARRO_1985) {
  const A = Math.max(0, Math.min(12, accommodationD))
  const lnA = Math.log(A + 1)
  return {
    R3: base.lensAntBaseR - 1.75 * lnA,
    R4: base.lensPostBaseR + 0.2294 * lnA,
    d2: base.aqueousBaseD - 0.05 * lnA,
    d3: base.lensBaseD + 0.10 * lnA,
    n3: base.nLensBase + 9e-5 * (10 * A + A * A),
    Q3: base.lensAntBaseQ - 0.34 * lnA,
    Q4: base.lensPostBaseQ - 0.125 * lnA,
  }
}

export function ocularToSpectaclePower(ocularD: number, vertexDistanceMm = NAVARRO_1985.vertexDistanceMm): number {
  const vdM = vertexDistanceMm / 1000
  const denom = 1 + vdM * ocularD
  if (Math.abs(denom) < 1e-4) return ocularD
  return ocularD / denom
}

export function spectacleToOcularPower(spectacleD: number, vertexDistanceMm = NAVARRO_1985.vertexDistanceMm): number {
  const vdM = vertexDistanceMm / 1000
  const denom = 1 - vdM * spectacleD
  if (Math.abs(denom) < 1e-4) return spectacleD
  return spectacleD / denom
}

export function reshapeCorneaRadius(baseR: number, deltaPowerD: number, nCornea = NAVARRO_1985.nCornea): number {
  const basePowerD = ((nCornea - 1) * 1000) / baseR
  const targetPowerD = Math.max(24, Math.min(62, basePowerD + deltaPowerD))
  return ((nCornea - 1) * 1000) / targetPowerD
}

function traceParaxialMeridian(
  surfaces: EyeSurfaceParams[],
  meridian: 'x' | 'y',
  objectDistanceM: number,
): { focusZ: number; powerD: number; uFinal: number; hFinal: number; eflMm: number } {
  const first = surfaces[0]
  const n0 = 1.0
  let h = 1.0
  let u = Number.isFinite(objectDistanceM) && objectDistanceM > 0
    ? h / (objectDistanceM * 1000 + Math.abs(Math.min(0, first.z)))
    : 0
  let nPrev = n0
  let zPrev = first.z
  let totalSystemPowerMmInv = 0

  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i]
    if (s.id === 'retina') break
    if (i > 0) {
      h = h + (s.z - zPrev) * u
    }
    const R = meridian === 'x' ? s.radiusX : s.radiusY
    const P = Math.abs(R) > 1e5 ? 0 : (s.nAfter - nPrev) / R
    totalSystemPowerMmInv += P * h
    const nu = nPrev * u - h * P
    u = nu / s.nAfter
    nPrev = s.nAfter
    zPrev = s.z
  }

  const focusZ = Math.abs(u) < 1e-8 ? 1e6 : zPrev - h / u
  const nVit = nPrev
  const eflMm = Math.abs(totalSystemPowerMmInv) > 1e-8 ? nVit / totalSystemPowerMmInv : 22.1
  return {
    focusZ,
    powerD: totalSystemPowerMmInv * 1000,
    uFinal: u,
    hFinal: h,
    eflMm,
  }
}

function computeOcularRefractionD(
  ocularSurfaces: EyeSurfaceParams[],
  axialLengthMm: number,
  meridian: 'x' | 'y',
): number {
  const active = ocularSurfaces.filter((s) => s.id !== 'retina' && s.id !== 'spectacle')
  if (active.length === 0) return 0

  const nVit = active[active.length - 1].nAfter
  let z = axialLengthMm
  let h = 0
  let nu = nVit * 1.0

  for (let i = active.length - 1; i >= 0; i--) {
    const s = active[i]
    const nRight = s.nAfter
    const nLeft = i === 0 ? 1.0 : active[i - 1].nAfter
    const dist = z - s.z
    h = h + dist * (nu / nRight)
    const R = meridian === 'x' ? s.radiusX : s.radiusY
    const P = Math.abs(R) > 1e5 ? 0 : (nRight - nLeft) / R
    nu = nu - h * P
    z = s.z
  }

  if (Math.abs(h) < 1e-8) return 0
  return (nu / h) * 1000
}

function buildOcularSurfaces(
  geom: ReturnType<typeof navarroAccommodationGeometry>,
  corneaAntRX: number,
  corneaAntRY: number,
  axisDeg: number,
  axialLengthMm: number,
  wavelength: WavelengthBand,
  base: NavarroBaseParams = NAVARRO_1985,
): EyeSurfaceParams[] {
  const disp = NAVARRO_DISPERSION[wavelength]
  const nCornea = wavelength === 'd' ? base.nCornea : disp.nCornea
  const nAqueous = wavelength === 'd' ? base.nAqueous : disp.nAqueous
  const nLens = geom.n3 + disp.nLensDelta
  const nVitreous = wavelength === 'd' ? base.nVitreous : disp.nVitreous

  const zCorneaAnt = 0
  const zCorneaPost = base.corneaThickness
  const zLensAnt = zCorneaPost + geom.d2
  const zLensPost = zLensAnt + geom.d3

  return [
    {
      id: 'cornea-ant',
      z: zCorneaAnt,
      radiusX: corneaAntRX,
      radiusY: corneaAntRY,
      axisDeg,
      conicQ: base.corneaAntQ,
      nAfter: nCornea,
      semiDiameter: 5.5,
    },
    {
      id: 'cornea-post',
      z: zCorneaPost,
      radiusX: base.corneaPostR,
      radiusY: base.corneaPostR,
      axisDeg,
      conicQ: base.corneaPostQ,
      nAfter: nAqueous,
      semiDiameter: 5.3,
    },
    {
      id: 'lens-ant',
      z: zLensAnt,
      radiusX: geom.R3,
      radiusY: geom.R3,
      axisDeg: 0,
      conicQ: geom.Q3,
      nAfter: nLens,
      semiDiameter: 4.5,
    },
    {
      id: 'lens-post',
      z: zLensPost,
      radiusX: geom.R4,
      radiusY: geom.R4,
      axisDeg: 0,
      conicQ: geom.Q4,
      nAfter: nVitreous,
      semiDiameter: 4.5,
    },
    {
      id: 'retina',
      z: axialLengthMm,
      radiusX: base.retinaRadius,
      radiusY: base.retinaRadius,
      axisDeg: 0,
      conicQ: 0,
      nAfter: nVitreous,
      semiDiameter: 11.5,
    },
  ]
}

function intersectConicSurface(origin: Vec3, dir: Vec3, s: EyeSurfaceParams): { t: number; point: Vec3; normal: Vec3 } {
  const dz0 = origin.z - s.z
  const rad = (s.axisDeg * Math.PI) / 180
  const c = Math.cos(rad)
  const sn = Math.sin(rad)

  const ox = origin.x * c + origin.y * sn
  const oy = -origin.x * sn + origin.y * c
  const dx = dir.x * c + dir.y * sn
  const dy = -dir.x * sn + dir.y * c

  const Rx = s.radiusX
  const Ry = s.radiusY

  if (Math.abs(Rx) > 1e5 && Math.abs(Ry) > 1e5) {
    const t = Math.abs(dir.z) > 1e-9 ? (s.z - origin.z) / dir.z : 0
    const p = { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t }
    return { t, point: p, normal: { x: 0, y: 0, z: -1 } }
  }

  const cx = 1 / Rx
  const cy = 1 / Ry
  const k = 1 + s.conicQ

  const sagAt = (x: number, y: number): { z: number; dfdx: number; dfdy: number } => {
    const rho2 = cx * x * x + cy * y * y
    const cAvg = 0.5 * (cx + cy)
    const disc = 1 - k * cAvg * rho2
    const root = Math.sqrt(Math.max(1e-6, disc))
    const denom = 1 + root
    const zSurf = s.z + rho2 / denom
    const dZ_dRho2 = (denom + (k * cAvg * rho2) / (2 * root)) / (denom * denom)
    return {
      z: zSurf,
      dfdx: dZ_dRho2 * 2 * cx * x,
      dfdy: dZ_dRho2 * 2 * cy * y,
    }
  }

  let t = Math.abs(dir.z) > 1e-9 ? -dz0 / dir.z : 0
  for (let iter = 0; iter < 6; iter++) {
    const x = ox + dx * t
    const y = oy + dy * t
    const z = origin.z + dir.z * t
    const sg = sagAt(x, y)
    const f = z - sg.z
    const dfdt = dir.z - sg.dfdx * dx - sg.dfdy * dy
    if (Math.abs(f) < 1e-7 || Math.abs(dfdt) < 1e-8) break
    t -= f / dfdt
  }

  const lx = ox + dx * t
  const ly = oy + dy * t
  const lz = origin.z + dir.z * t
  const sg = sagAt(lx, ly)

  const nlx = sg.dfdx
  const nly = sg.dfdy
  const nlz = -1
  const nLen = Math.hypot(nlx, nly, nlz) || 1
  const unx = nlx / nLen
  const uny = nly / nLen
  const unz = nlz / nLen

  const wx = lx * c - ly * sn
  const wy = lx * sn + ly * c
  const wnx = unx * c - uny * sn
  const wny = unx * sn + uny * c
  return {
    t,
    point: { x: wx, y: wy, z: lz },
    normal: { x: wnx, y: wny, z: unz },
  }
}

function refractRay(dir: Vec3, normal: Vec3, n1: number, n2: number): Vec3 {
  let n = normal
  let cosI = -(n.x * dir.x + n.y * dir.y + n.z * dir.z)
  if (cosI < 0) {
    n = { x: -n.x, y: -n.y, z: -n.z }
    cosI = -cosI
  }
  const eta = n1 / n2
  const sin2T = eta * eta * (1 - cosI * cosI)
  if (sin2T >= 1.0) return dir
  const cosT = Math.sqrt(1 - sin2T)
  const k = eta * cosI - cosT
  const rx = eta * dir.x + k * n.x
  const ry = eta * dir.y + k * n.y
  const rz = eta * dir.z + k * n.z
  const len = Math.hypot(rx, ry, rz) || 1
  return { x: rx / len, y: ry / len, z: rz / len }
}

function traceSingleRay(
  surfaces: EyeSurfaceParams[],
  pupilOffsetMm: number,
  meridian: 'horizontal' | 'vertical',
  objectDistanceM: number,
  wavelength: WavelengthBand,
  startZMm = -22,
): RayPath {
  const isHoriz = meridian === 'horizontal'
  const target: Vec3 = isHoriz ? { x: pupilOffsetMm, y: 0, z: 0 } : { x: 0, y: pupilOffsetMm, z: 0 }

  let origin: Vec3
  let dir: Vec3
  if (Number.isFinite(objectDistanceM) && objectDistanceM > 0) {
    const objZ = -objectDistanceM * 1000
    const dx = target.x
    const dy = target.y
    const dz = -objZ
    const len = Math.hypot(dx, dy, dz) || 1
    dir = { x: dx / len, y: dy / len, z: dz / len }
    const tStart = startZMm / dir.z
    origin = {
      x: target.x + dir.x * tStart,
      y: target.y + dir.y * tStart,
      z: startZMm,
    }
  } else {
    dir = { x: 0, y: 0, z: 1 }
    origin = { x: target.x, y: target.y, z: startZMm }
  }

  const points: Vec3[] = [origin]
  let curOrigin = origin
  let curDir = dir
  let nPrev = 1.0

  for (const surface of surfaces) {
    const hit = intersectConicSurface(curOrigin, curDir, surface)
    points.push(hit.point)
    curOrigin = hit.point
    if (surface.id === 'retina') {
      return { wavelength, meridian, pupilOffsetMm, points, hitRetina: hit.point }
    }
    curDir = refractRay(curDir, hit.normal, nPrev, surface.nAfter)
    nPrev = surface.nAfter
  }

  return { wavelength, meridian, pupilOffsetMm, points, hitRetina: points[points.length - 1] }
}

export function estimateAcuity(residualDefocusD: number, pupilMm = 4.0): { decimal: number; snellen: string; logMAR: number } {
  const absD = Math.abs(residualDefocusD)
  if (absD < 0.12) {
    return { decimal: 1.2, snellen: '20/16', logMAR: -0.08 }
  }
  const pupilFactor = Math.pow(Math.max(2.0, Math.min(8.0, pupilMm)) / 4.0, 0.45)
  const logMAR = Math.min(1.6, Math.max(-0.08, -0.04 + 0.36 * Math.pow(absD * pupilFactor, 0.92)))
  const decimal = Math.round(Math.pow(10, -logMAR) * 100) / 100
  const snellenDenom = Math.round(20 * Math.pow(10, logMAR))
  const stdDenoms = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 600, 800]
  let closest = stdDenoms[0]
  for (const d of stdDenoms) {
    if (Math.abs(d - snellenDenom) < Math.abs(closest - snellenDenom)) closest = d
  }
  return { decimal: Math.max(0.03, decimal), snellen: `20/${closest}`, logMAR: Math.round(logMAR * 100) / 100 }
}

function solveSummary(
  input: OpticalInput,
  correctionOverride: CorrectionMode,
  base: NavarroBaseParams = NAVARRO_1985,
): { surfaces: EyeSurfaceParams[]; summary: ParaxialSummary } {
  const axial = Math.max(19.0, Math.min(30.0, input.axialLengthMm))
  const maxAcc = maxAccommodationForAge(input.ageYears)
  const effAcc = Math.max(0, Math.min(maxAcc, input.accommodationD))
  const geom = navarroAccommodationGeometry(effAcc, base)

  const cylAbs = Math.max(0, Math.min(5.0, Math.abs(input.cylinderD)))
  const baseCorneaPowerD = ((base.nCornea - 1) * 1000) / base.corneaAntR
  const corneaBaseRX = base.corneaAntR
  const corneaBaseRY = ((base.nCornea - 1) * 1000) / (baseCorneaPowerD + cylAbs)

  const relaxedGeom = navarroAccommodationGeometry(0, base)
  const relaxedOcular = buildOcularSurfaces(relaxedGeom, corneaBaseRX, corneaBaseRY, input.axisDeg, axial, 'd', base)
  const rxOcularX = computeOcularRefractionD(relaxedOcular, axial, 'x')
  const rxOcularY = computeOcularRefractionD(relaxedOcular, axial, 'y')
  const rxOcularSE = 0.5 * (rxOcularX + rxOcularY)
  const rxSpectacleSphere = ocularToSpectaclePower(rxOcularX, base.vertexDistanceMm)
  const rxSpectacleY = ocularToSpectaclePower(rxOcularY, base.vertexDistanceMm)
  const rxSpectacleCyl = rxSpectacleY - rxSpectacleSphere

  let corneaRX = corneaBaseRX
  let corneaRY = corneaBaseRY
  let corneaDeltaPowerD = 0
  if (correctionOverride === 'orthok') {
    const p = Math.max(0, Math.min(1, input.orthokProgress))
    const maxFlat = Math.max(-6.0, Math.min(0.0, rxOcularX))
    corneaDeltaPowerD = maxFlat * p
    corneaRX = reshapeCorneaRadius(corneaBaseRX, corneaDeltaPowerD, base.nCornea)
    corneaRY = reshapeCorneaRadius(corneaBaseRY, corneaDeltaPowerD + Math.min(cylAbs, 1.5) * p, base.nCornea)
  } else if (correctionOverride === 'lasik') {
    const p = Math.max(0, Math.min(1, input.lasikProgress))
    const deltaX = rxOcularX * p
    const deltaY = rxOcularY * p
    corneaDeltaPowerD = 0.5 * (deltaX + deltaY)
    corneaRX = reshapeCorneaRadius(corneaBaseRX, deltaX, base.nCornea)
    corneaRY = reshapeCorneaRadius(corneaBaseRY, deltaY, base.nCornea)
  }

  const ocularSurfaces = buildOcularSurfaces(geom, corneaRX, corneaRY, input.axisDeg, axial, 'd', base)

  const allSurfaces: EyeSurfaceParams[] = []
  let specCenterPowerD = 0
  if (correctionOverride === 'glasses') {
    const specSphere = input.spectacleSphereOverrideD ?? rxSpectacleSphere
    const specCyl = input.spectacleCylinderOverrideD ?? rxSpectacleCyl
    specCenterPowerD = specSphere + 0.5 * specCyl
    const powerX = specSphere
    const powerY = specSphere + specCyl
    const nSpec = 1.50
    const rX = Math.abs(powerX) < 0.01 ? 1e7 : ((nSpec - 1) * 1000) / powerX
    const rY = Math.abs(powerY) < 0.01 ? 1e7 : ((nSpec - 1) * 1000) / powerY
    allSurfaces.push({
      id: 'spectacle',
      z: -base.vertexDistanceMm,
      radiusX: rX,
      radiusY: rY,
      axisDeg: input.axisDeg,
      conicQ: 0,
      nAfter: nSpec,
      semiDiameter: 16.0,
    })
    allSurfaces.push({
      id: 'spectacle',
      z: -base.vertexDistanceMm + 0.001,
      radiusX: 1e7,
      radiusY: 1e7,
      axisDeg: input.axisDeg,
      conicQ: 0,
      nAfter: 1.0,
      semiDiameter: 16.0,
    })
  }
  allSurfaces.push(...ocularSurfaces)

  const traceX = traceParaxialMeridian(allSurfaces, 'x', input.objectDistanceM)
  const traceY = traceParaxialMeridian(allSurfaces, 'y', input.objectDistanceM)
  const focusZ = 0.5 * (traceX.focusZ + traceY.focusZ)
  const focusOffsetMm = focusZ - axial

  const vergenceErr = (fZ: number) => {
    const dImg = fZ - base.lensBaseD - base.aqueousBaseD - base.corneaThickness
    const dRet = axial - base.lensBaseD - base.aqueousBaseD - base.corneaThickness
    if (dImg <= 1 || dRet <= 1) return 0
    return (base.nVitreous * 1000) * (1 / dRet - 1 / dImg)
  }
  const resErrX = vergenceErr(traceX.focusZ)
  const resErrY = vergenceErr(traceY.focusZ)
  const residualDefocusD = 0.5 * (resErrX + resErrY)
  const residualAstigD = Math.abs(resErrX - resErrY)

  const pupilMm = Math.max(2.0, Math.min(8.0, input.pupilMm))
  const blurAt = (fZ: number) => {
    const distFromExit = Math.max(5.0, fZ - 7.0)
    return (pupilMm * Math.abs(fZ - axial)) / distFromExit
  }
  const blurX = blurAt(traceX.focusZ)
  const blurY = blurAt(traceY.focusZ)
  const blurCircleMm = Math.sqrt(0.5 * (blurX * blurX + blurY * blurY))
  const blurArcmin = (blurCircleMm / 17.0) * (180 / Math.PI) * 60

  const ocularC = buildOcularSurfaces(geom, corneaRX, corneaRY, input.axisDeg, axial, 'C', base)
  const ocularF = buildOcularSurfaces(geom, corneaRX, corneaRY, input.axisDeg, axial, 'F', base)
  const fC = traceParaxialMeridian(ocularC, 'x', input.objectDistanceM).focusZ
  const fF = traceParaxialMeridian(ocularF, 'x', input.objectDistanceM).focusZ
  const chromaticShiftMm = fC - fF
  const chromaticShiftD = Math.abs(vergenceErr(fC) - vergenceErr(fF))

  const corneaPowerD = ((base.nCornea - 1) * 1000) / corneaRX + ((base.nAqueous - base.nCornea) * 1000) / base.corneaPostR
  const lensPowerD = ((geom.n3 - base.nAqueous) * 1000) / geom.R3 + ((base.nVitreous - geom.n3) * 1000) / geom.R4

  const summary: ParaxialSummary = {
    totalPowerD: 0.5 * (traceX.powerD + traceY.powerD),
    corneaPowerD,
    lensPowerD,
    effectiveFocalLengthMm: 0.5 * (traceX.eflMm + traceY.eflMm),
    imageFocusZMm: focusZ,
    focusMeridianXZMm: traceX.focusZ,
    focusMeridianYZMm: traceY.focusZ,
    focusOffsetMm,
    ocularRefractionD: rxOcularSE,
    spectacleRxSphereD: rxSpectacleSphere,
    spectacleRxCylD: rxSpectacleCyl,
    residualDefocusD,
    residualAstigD,
    blurCircleMm,
    blurEllipseMm: { x: blurX, y: blurY },
    blurArcmin,
    acuity: estimateAcuity(residualDefocusD, pupilMm),
    effectiveAccommodationD: effAcc,
    maxAccommodationD: maxAcc,
    lasikAblationUm: estimateMunnerlynAblationUm(rxOcularSE, input.opticalZoneMm ?? 6.5),
    corneaAntEffectiveR: corneaRX,
    corneaDeltaPowerD,
    spectacleCenterPowerD: specCenterPowerD,
    chromaticShiftMm,
    chromaticShiftD,
  }

  return { surfaces: allSurfaces, summary }
}

export function simulateEyeOptics(input: OpticalInput, base: NavarroBaseParams = NAVARRO_1985): OpticalStateResult {
  const active = solveSummary(input, input.correction, base)
  const uncorrected = solveSummary(input, 'none', base)
  const corrected = solveSummary(
    { ...input, spectacleSphereOverrideD: null, spectacleCylinderOverrideD: null },
    'glasses',
    base,
  )

  const halfPupil = Math.max(1.0, Math.min(4.0, input.pupilMm / 2))
  const fractions = [-1.0, -0.62, -0.28, 0.0, 0.28, 0.62, 1.0]
  const rays: RayPath[] = []
  for (const frac of fractions) {
    rays.push(traceSingleRay(active.surfaces, frac * halfPupil, 'vertical', input.objectDistanceM, 'd'))
  }
  const hFractions = [-0.95, -0.45, 0.45, 0.95]
  for (const frac of hFractions) {
    rays.push(traceSingleRay(active.surfaces, frac * halfPupil, 'horizontal', input.objectDistanceM, 'd'))
  }

  const axial = Math.max(19.0, Math.min(30.0, input.axialLengthMm))
  const effAcc = Math.max(0, Math.min(maxAccommodationForAge(input.ageYears), input.accommodationD))
  const geom = navarroAccommodationGeometry(effAcc, base)
  const cylAbs = Math.max(0, Math.min(5.0, Math.abs(input.cylinderD)))
  const baseCorneaPowerD = ((base.nCornea - 1) * 1000) / base.corneaAntR
  const corneaBaseRY = ((base.nCornea - 1) * 1000) / (baseCorneaPowerD + cylAbs)
  const cRX = active.summary.corneaAntEffectiveR
  const cRY = input.correction === 'none' || input.correction === 'glasses'
    ? corneaBaseRY
    : active.surfaces.find((s) => s.id === 'cornea-ant')!.radiusY

  const chromaticRays: RayPath[] = []
  for (const band of ['C', 'd', 'F'] as WavelengthBand[]) {
    const surfs = buildOcularSurfaces(geom, cRX, cRY, input.axisDeg, axial, band, base)
    for (const sign of [-0.92, 0.92]) {
      chromaticRays.push(traceSingleRay(surfs, sign * halfPupil, 'vertical', input.objectDistanceM, band))
    }
  }

  return {
    surfaces: active.surfaces,
    summary: active.summary,
    rays,
    chromaticRays,
    uncorrectedSummary: uncorrected.summary,
    correctedSummary: corrected.summary,
  }
}

export function blindSpotTargetDeg(eye: EyeLaterality): { xDeg: number; yDeg: number; halfWidthDeg: number; halfHeightDeg: number } {
  return {
    xDeg: eye === 'OD' ? 15.0 : -15.0,
    yDeg: -1.5,
    halfWidthDeg: 2.75,
    halfHeightDeg: 3.75,
  }
}

export function isPointInBlindSpot(eye: EyeLaterality, xDeg: number, yDeg: number): boolean {
  const b = blindSpotTargetDeg(eye)
  const nx = (xDeg - b.xDeg) / b.halfWidthDeg
  const ny = (yDeg - b.yDeg) / b.halfHeightDeg
  return nx * nx + ny * ny <= 1.0
}

export const COLOR_VISION_MATRICES: Record<ColorVisionMode, number[]> = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protanopia: [0.567, 0.433, 0.0, 0.558, 0.442, 0.0, 0.0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0.0, 0.70, 0.30, 0.0, 0.0, 0.30, 0.70],
  tritanopia: [0.95, 0.05, 0.0, 0.0, 0.433, 0.567, 0.0, 0.475, 0.525],
}

export function formatDiopter(value: number): string {
  const rounded = Math.round(value * 4) / 4
  if (Math.abs(rounded) < 0.01) return '0.00 D'
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)} D`
}

export function computeRequiredAccommodationD(objectDistanceM: number, ocularRefractionD: number): number {
  if (!Number.isFinite(objectDistanceM) || objectDistanceM <= 0) return Math.max(0, -ocularRefractionD)
  const demand = 1.0 / objectDistanceM
  return Math.max(0, Math.min(10, demand + ocularRefractionD))
}
