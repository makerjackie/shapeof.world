/**
 * Pure physiological simulation engine for the real-time 3D beating heart.
 * Zero DOM or Three.js dependencies so every physiological law and arrhythmia
 * transition is deterministically unit-testable.
 *
 * Timing follows standard Wiggers diagram physiology (textbook approximation,
 * not patient-specific clinical output).
 */

export type RhythmMode = 'sinus' | 'afib' | 'vtach' | 'avblock'
export type OcclusionMode = 'none' | 'lad' | 'rca' | 'lcx'
export type ViewMode = 'cutaway' | 'circulation' | 'rbc-ride'
export type CutPreset = 'coronal' | 'four-chamber' | 'sagittal' | 'transverse' | 'whole' | 'custom'
export type HeartSound = 'none' | 'S1' | 'S2'

export type CardiacPhaseId =
  | 'atrial-systole'
  | 'av-delay'
  | 'isovol-contraction'
  | 'ejection'
  | 'isovol-relaxation'
  | 'passive-filling'
  | 'afib-flutter'
  | 'vtach-contraction'
  | 'av-blocked'

export type CardiacPartId =
  | 'ra'
  | 'rv'
  | 'la'
  | 'lv'
  | 'septum'
  | 'tricuspid'
  | 'pulmonary'
  | 'mitral'
  | 'aortic'
  | 'sa'
  | 'av'
  | 'his'
  | 'purkinje'
  | 'lad'
  | 'rca'
  | 'lcx'
  | 'aorta'
  | 'pulmonary-trunk'

export interface CutPlaneState {
  preset: CutPreset
  /** Azimuth in degrees (-180..180). */
  azimuthDeg: number
  /** Elevation tilt in degrees (-80..80). */
  tiltDeg: number
  /** Plane offset along normal (-1.2..1.8, 0 cuts through heart center). */
  depth: number
}

export interface HeartState {
  heartRate: number
  rhythm: RhythmMode
  occlusion: OcclusionMode
  view: ViewMode
  cut: CutPlaneState
  showConduction: boolean
  showFlow: boolean
  showCoronary: boolean
  slowMo: number
  selectedPart: CardiacPartId | null
}

export interface CycleTiming {
  rrSec: number
  pStart: number
  pEnd: number
  qrsStart: number
  qrsEnd: number
  tStart: number
  tEnd: number
  s1Phase: number
  s2Phase: number
  avValveClose: number
  avValveOpen: number
  slValveOpen: number
  slValveClose: number
  systoleFraction: number
}

export interface ConductionWave {
  sa: number
  internodal: number
  av: number
  his: number
  bundleBranches: number
  purkinje: number
  /** True when the current beat is blocked at the AV node (2:1 AV block). */
  blockedAtAv: boolean
}

export interface IschemiaTerritory {
  anteriorLv: number
  septum: number
  inferiorRv: number
  lateralLv: number
  stElevationMv: number
  contractilityFactor: number
  occludedVessel: OcclusionMode
}

export interface CardiacFrame {
  phase: number
  beatIndex: number
  effectiveBpm: number
  phaseId: CardiacPhaseId
  phaseLabel: string
  /** 0 = relaxed, 1 = peak atrial contraction. */
  atrialContraction: number
  /** 0 = relaxed, 1 = peak ventricular contraction. */
  ventricularContraction: number
  /** Subtle fibrillatory shimmer for AFib atrial walls (0..1). */
  atrialFibrillation: number
  /** Valve opening fraction: 0 = shut, 1 = wide open. */
  tricuspidOpen: number
  mitralOpen: number
  pulmonaryOpen: number
  aorticOpen: number
  /** Pulse highlights (0..1) triggered when valves snap shut. */
  s1Flash: number
  s2Flash: number
  sound: HeartSound
  conduction: ConductionWave
  ischemia: IschemiaTerritory
  ecgMv: number
  lvPressureMmHg: number
  aoPressureMmHg: number
  laPressureMmHg: number
  rvPressureMmHg: number
  strokeVolumeMl: number
  cardiacOutputLpm: number
  ejectionFractionPct: number
  timing: CycleTiming
}

export interface PartInfo {
  id: CardiacPartId
  name: string
  category: 'chamber' | 'valve' | 'conduction' | 'vessel' | 'coronary'
  oxygenation?: 'oxygenated' | 'deoxygenated' | 'mixed'
  note: string
  metrics: string
}

export interface TourStep {
  title: string
  body: string
  durationMs: number
  view: ViewMode
  cutPreset?: CutPreset
  rhythm?: RhythmMode
  occlusion?: OcclusionMode
  showConduction?: boolean
  showFlow?: boolean
  showCoronary?: boolean
  part?: CardiacPartId | null
}

export interface DiscussionQuestion {
  prompt: string
  hint: string
}

export interface PtbxlSample {
  id: string
  recordId: number
  label: string
  samplingRateHz: number
  lead: string
  valuesMv: number[]
}

export const RHYTHM_MODES: ReadonlyArray<RhythmMode> = ['sinus', 'afib', 'vtach', 'avblock']
export const OCCLUSION_MODES: ReadonlyArray<OcclusionMode> = ['none', 'lad', 'rca', 'lcx']
export const VIEW_MODES: ReadonlyArray<ViewMode> = ['cutaway', 'circulation', 'rbc-ride']
export const CUT_PRESETS: ReadonlyArray<CutPreset> = [
  'coronal',
  'four-chamber',
  'sagittal',
  'transverse',
  'whole',
  'custom',
]

export const CUT_PRESET_ANGLES: Record<Exclude<CutPreset, 'custom'>, Omit<CutPlaneState, 'preset'>> = {
  coronal: { azimuthDeg: 10, tiltDeg: 4, depth: 0.36 },
  'four-chamber': { azimuthDeg: 24, tiltDeg: -14, depth: 0.22 },
  sagittal: { azimuthDeg: -78, tiltDeg: 4, depth: 0.0 },
  transverse: { azimuthDeg: 0, tiltDeg: 80, depth: 0.06 },
  whole: { azimuthDeg: 14, tiltDeg: 6, depth: 1.8 },
}

export const DEFAULT_HEART_STATE: HeartState = {
  heartRate: 72,
  rhythm: 'sinus',
  occlusion: 'none',
  view: 'cutaway',
  cut: { preset: 'coronal', ...CUT_PRESET_ANGLES.coronal },
  showConduction: true,
  showFlow: true,
  showCoronary: true,
  slowMo: 1,
  selectedPart: null,
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function bell(x: number, center: number, width: number): number {
  const z = (x - center) / Math.max(1e-5, width)
  return Math.exp(-0.5 * z * z)
}

function seededJitter(beatIndex: number): number {
  const x = Math.sin((beatIndex + 1) * 12.9898 + 78.233) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}

export function beatDurationFactor(rhythm: RhythmMode, beatIndex: number): number {
  if (rhythm === 'afib') {
    return clamp(1 + 0.36 * seededJitter(beatIndex) + 0.14 * seededJitter(beatIndex * 3 + 7), 0.62, 1.48)
  }
  return 1
}

export function getEffectiveBpm(heartRate: number, rhythm: RhythmMode): number {
  const base = clamp(heartRate, 45, 180)
  if (rhythm === 'vtach') return Math.max(base, 155)
  if (rhythm === 'avblock') return Math.round(base * 0.5)
  return Math.round(base)
}

export function computeCycleTiming(heartRate: number, rhythm: RhythmMode): CycleTiming {
  const atrialBpm = rhythm === 'vtach' ? Math.max(heartRate, 155) : clamp(heartRate, 45, 180)
  const rrSec = 60 / atrialBpm
  const qtSec = clamp(0.37 * Math.sqrt(rrSec), 0.21, 0.44)
  const systoleFraction = clamp(qtSec / rrSec, 0.24, 0.62)

  const pStart = 0.0
  const pEnd = clamp(0.11 * (0.85 / rrSec), 0.075, 0.16)
  const qrsStart = clamp(pEnd + 0.075 * (0.85 / rrSec), 0.15, 0.28)
  const qrsWidth = rhythm === 'vtach' ? 0.22 : clamp(0.095 * (0.85 / rrSec), 0.075, 0.14)
  const qrsEnd = clamp(qrsStart + qrsWidth, qrsStart + 0.07, 0.48)
  const s1Phase = clamp(qrsStart + 0.032, 0.16, 0.34)
  const slValveOpen = clamp(s1Phase + 0.055, s1Phase + 0.03, 0.46)
  const s2Phase = clamp(s1Phase + systoleFraction * 0.88, slValveOpen + 0.14, 0.80)
  const tStart = clamp(s2Phase - 0.12, qrsEnd + 0.02, s2Phase - 0.05)
  const tEnd = clamp(s2Phase + 0.04, tStart + 0.06, 0.88)
  const avValveOpen = clamp(s2Phase + 0.062, s2Phase + 0.035, 0.90)

  return {
    rrSec,
    pStart,
    pEnd,
    qrsStart,
    qrsEnd,
    tStart,
    tEnd,
    s1Phase,
    s2Phase,
    avValveClose: s1Phase,
    avValveOpen,
    slValveOpen,
    slValveClose: s2Phase,
    systoleFraction,
  }
}

export function getIschemiaTerritory(occlusion: OcclusionMode): IschemiaTerritory {
  switch (occlusion) {
    case 'lad':
      return {
        anteriorLv: 1,
        septum: 0.72,
        inferiorRv: 0.08,
        lateralLv: 0.22,
        stElevationMv: 0.28,
        contractilityFactor: 0.72,
        occludedVessel: 'lad',
      }
    case 'rca':
      return {
        anteriorLv: 0.08,
        septum: 0.25,
        inferiorRv: 0.95,
        lateralLv: 0.06,
        stElevationMv: 0.18,
        contractilityFactor: 0.82,
        occludedVessel: 'rca',
      }
    case 'lcx':
      return {
        anteriorLv: 0.18,
        septum: 0.08,
        inferiorRv: 0.12,
        lateralLv: 0.95,
        stElevationMv: 0.2,
        contractilityFactor: 0.78,
        occludedVessel: 'lcx',
      }
    default:
      return {
        anteriorLv: 0,
        septum: 0,
        inferiorRv: 0,
        lateralLv: 0,
        stElevationMv: 0,
        contractilityFactor: 1,
        occludedVessel: 'none',
      }
  }
}

export function sampleEcgMv(
  phase: number,
  beatIndex: number,
  rhythm: RhythmMode,
  occlusion: OcclusionMode,
  timing?: CycleTiming,
): number {
  const t = timing ?? computeCycleTiming(72, rhythm)
  const ischemia = getIschemiaTerritory(occlusion)
  const p = ((phase % 1) + 1) % 1
  const blocked = rhythm === 'avblock' && beatIndex % 2 === 1

  if (rhythm === 'vtach') {
    const u = (p - 0.15) * Math.PI * 2
    const wave =
      1.15 * Math.sin(u) +
      0.34 * Math.sin(u * 2 - 0.65) -
      0.22 * Math.cos(u * 3)
    return wave + ischemia.stElevationMv * 0.4
  }

  let mv = 0

  if (rhythm === 'afib') {
    mv +=
      0.06 * Math.sin((p * 11 + beatIndex * 0.7) * Math.PI * 2) +
      0.035 * Math.sin((p * 19 + beatIndex * 1.9) * Math.PI * 2)
  } else {
    const pCenter = (t.pStart + t.pEnd) * 0.5
    mv += 0.16 * bell(p, pCenter, Math.max(0.018, (t.pEnd - t.pStart) * 0.28))
  }

  if (blocked) {
    return mv
  }

  const qrsCenter = (t.qrsStart + t.qrsEnd) * 0.5
  const qrsSigma = Math.max(0.008, (t.qrsEnd - t.qrsStart) * 0.14)
  mv -= 0.17 * bell(p, qrsCenter - qrsSigma * 1.85, qrsSigma * 0.75)
  mv += 1.24 * bell(p, qrsCenter, qrsSigma * 0.82)
  mv -= 0.30 * bell(p, qrsCenter + qrsSigma * 1.95, qrsSigma * 0.78)

  if (ischemia.stElevationMv > 0) {
    const stMask =
      smoothstep(t.qrsEnd - 0.01, t.qrsEnd + 0.025, p) *
      (1 - smoothstep(t.tEnd - 0.06, t.tEnd + 0.02, p))
    mv += ischemia.stElevationMv * stMask
  }

  const tCenter = (t.tStart + t.tEnd) * 0.5
  const tSigma = Math.max(0.022, (t.tEnd - t.tStart) * 0.28)
  mv += 0.31 * bell(p, tCenter, tSigma) * (occlusion === 'lad' ? 1.18 : 1.0)

  return mv
}

export function evaluateCardiacFrame(
  phaseInput: number,
  beatIndex: number,
  heartRate: number,
  rhythm: RhythmMode,
  occlusion: OcclusionMode,
): CardiacFrame {
  const phase = ((phaseInput % 1) + 1) % 1
  const timing = computeCycleTiming(heartRate, rhythm)
  const effectiveBpm = getEffectiveBpm(heartRate, rhythm)
  const ischemia = getIschemiaTerritory(occlusion)
  const blockedAtAv = rhythm === 'avblock' && beatIndex % 2 === 1

  let sa = 0
  let internodal = 0
  let av = 0
  let his = 0
  let bundleBranches = 0
  let purkinje = 0

  if (rhythm === 'vtach') {
    sa = 0.12 * bell(phase, 0.06, 0.04)
    his = 0.5 * bell(phase, 0.18, 0.07)
    bundleBranches = 0.85 * bell(phase, 0.24, 0.08)
    purkinje = bell(phase, 0.32, 0.10)
  } else if (rhythm === 'afib') {
    sa = 0.25 + 0.25 * Math.sin((phase * 9 + beatIndex) * Math.PI * 2)
    internodal = 0.35 + 0.35 * Math.sin((phase * 13 + beatIndex * 2.1) * Math.PI * 2)
    av = bell(phase, timing.qrsStart - 0.028, 0.032)
    his = bell(phase, timing.qrsStart + 0.004, 0.022)
    bundleBranches = bell(phase, timing.qrsStart + 0.026, 0.026)
    purkinje = bell(phase, timing.qrsStart + 0.056, 0.036)
  } else {
    sa = bell(phase, timing.pStart + 0.018, 0.032)
    internodal = bell(phase, (timing.pStart + timing.pEnd) * 0.62, 0.036)
    av = bell(phase, timing.pEnd + 0.025, 0.038)
    if (!blockedAtAv) {
      his = bell(phase, timing.qrsStart + 0.004, 0.022)
      bundleBranches = bell(phase, timing.qrsStart + 0.026, 0.026)
      purkinje = bell(phase, timing.qrsStart + 0.056, 0.038)
    }
  }

  let atrialContraction = 0
  let atrialFibrillation = 0
  if (rhythm === 'afib') {
    atrialFibrillation = 0.85
    atrialContraction = 0.08 * (0.5 + 0.5 * Math.sin((phase * 12 + beatIndex) * Math.PI * 2))
  } else if (rhythm === 'vtach') {
    atrialContraction = 0.14 * bell(phase, 0.62, 0.07)
  } else {
    const aPeak = clamp(timing.pEnd + 0.04, 0.1, 0.24)
    atrialContraction =
      smoothstep(timing.pStart + 0.02, aPeak, phase) *
      (1 - smoothstep(aPeak + 0.02, timing.qrsStart + 0.08, phase))
  }

  let ventricularContraction = 0
  if (blockedAtAv) {
    ventricularContraction = 0
  } else if (rhythm === 'vtach') {
    ventricularContraction =
      0.72 *
      smoothstep(timing.qrsStart - 0.04, timing.qrsEnd, phase) *
      (1 - smoothstep(timing.qrsEnd + 0.04, 0.90, phase)) *
      ischemia.contractilityFactor
  } else {
    ventricularContraction =
      smoothstep(timing.s1Phase - 0.012, timing.slValveOpen + 0.10, phase) *
      (1 - smoothstep(timing.s2Phase - 0.015, timing.avValveOpen + 0.08, phase)) *
      ischemia.contractilityFactor
  }

  let avOpen = 1
  let slOpen = 0
  if (!blockedAtAv) {
    if (phase < timing.avValveClose) {
      avOpen = 0.78 + 0.22 * atrialContraction
      slOpen = 0
    } else if (phase < timing.slValveOpen) {
      avOpen = 0
      slOpen = 0
    } else if (phase < timing.slValveClose) {
      const ejProgress = (phase - timing.slValveOpen) / Math.max(0.01, timing.slValveClose - timing.slValveOpen)
      avOpen = 0
      slOpen = smoothstep(0, 0.14, ejProgress) * (1 - smoothstep(0.84, 1.0, ejProgress))
    } else if (phase < timing.avValveOpen) {
      avOpen = 0
      slOpen = 0
    } else {
      const fillProgress = (phase - timing.avValveOpen) / Math.max(0.01, 1 - timing.avValveOpen)
      avOpen = smoothstep(0, 0.22, fillProgress) * 0.85
      slOpen = 0
    }
  }

  const s1Flash = blockedAtAv
    ? 0
    : Math.exp(-Math.pow(Math.max(0, phase - timing.s1Phase) / 0.035, 2)) * (phase >= timing.s1Phase - 0.01 ? 1 : 0)
  const s2Flash = blockedAtAv
    ? 0
    : Math.exp(-Math.pow(Math.max(0, phase - timing.s2Phase) / 0.035, 2)) * (phase >= timing.s2Phase - 0.01 ? 1 : 0)

  let sound: HeartSound = 'none'
  if (!blockedAtAv) {
    if (phase >= timing.s1Phase && phase < timing.s1Phase + 0.055) sound = 'S1'
    else if (phase >= timing.s2Phase && phase < timing.s2Phase + 0.055) sound = 'S2'
  }

  let phaseId: CardiacPhaseId
  let phaseLabel: string
  if (rhythm === 'vtach') {
    phaseId = 'vtach-contraction'
    phaseLabel = '室速快速除极'
  } else if (blockedAtAv) {
    phaseId = 'av-blocked'
    phaseLabel = '房室阻滞漏搏'
  } else if (phase < timing.pEnd) {
    phaseId = rhythm === 'afib' ? 'afib-flutter' : 'atrial-systole'
    phaseLabel = rhythm === 'afib' ? '心房颤动' : '心房收缩'
  } else if (phase < timing.avValveClose) {
    phaseId = 'av-delay'
    phaseLabel = '房室结延搁'
  } else if (phase < timing.slValveOpen) {
    phaseId = 'isovol-contraction'
    phaseLabel = '等容收缩 · S1'
  } else if (phase < timing.slValveClose) {
    phaseId = 'ejection'
    phaseLabel = '心室射血'
  } else if (phase < timing.avValveOpen) {
    phaseId = 'isovol-relaxation'
    phaseLabel = '等容舒张 · S2'
  } else {
    phaseId = 'passive-filling'
    phaseLabel = '心室充盈'
  }

  const peakLv = rhythm === 'vtach' ? 88 : Math.round(122 * ischemia.contractilityFactor + (heartRate > 120 ? 18 : 0))
  const diaAo = rhythm === 'vtach' ? 56 : Math.round(78 + (heartRate > 120 ? 8 : 0))
  const lvBase = 7 + atrialContraction * 7
  const lvPressureMmHg = blockedAtAv
    ? Math.round(lvBase)
    : Math.round(lvBase + (peakLv - lvBase) * ventricularContraction)
  const aoPressureMmHg = Math.round(
    diaAo +
      (peakLv - diaAo) *
        (slOpen > 0.05 ? Math.max(0, ventricularContraction - 0.12) * 1.12 : Math.max(0, 1 - phase) * 0.25) *
        (blockedAtAv ? 0.55 : 1),
  )
  const laPressureMmHg = Math.round(6 + atrialContraction * 9 + (phase > timing.slValveClose ? 4 * (1 - avOpen) : 0))
  const rvPressureMmHg = blockedAtAv ? 4 : Math.round(4 + 22 * ventricularContraction * (occlusion === 'rca' ? 0.72 : 1))

  let baseSv = 72
  if (rhythm === 'afib') baseSv = 56
  if (rhythm === 'vtach') baseSv = 34
  if (rhythm === 'avblock') baseSv = 78
  if (heartRate > 110 && rhythm === 'sinus') baseSv = clamp(72 + (heartRate - 72) * 0.18, 68, 92)
  const strokeVolumeMl = Math.round(baseSv * ischemia.contractilityFactor)
  const cardiacOutputLpm = Math.round(((effectiveBpm * strokeVolumeMl) / 1000) * 10) / 10
  const ejectionFractionPct = Math.round(
    clamp(
      (rhythm === 'vtach' ? 32 : rhythm === 'afib' ? 50 : 62) * ischemia.contractilityFactor,
      20,
      72,
    ),
  )

  const ecgMv = sampleEcgMv(phase, beatIndex, rhythm, occlusion, timing)

  return {
    phase,
    beatIndex,
    effectiveBpm,
    phaseId,
    phaseLabel,
    atrialContraction,
    ventricularContraction,
    atrialFibrillation,
    tricuspidOpen: avOpen,
    mitralOpen: avOpen,
    pulmonaryOpen: slOpen,
    aorticOpen: slOpen,
    s1Flash,
    s2Flash,
    sound,
    conduction: {
      sa,
      internodal,
      av,
      his,
      bundleBranches,
      purkinje,
      blockedAtAv,
    },
    ischemia,
    ecgMv,
    lvPressureMmHg,
    aoPressureMmHg,
    laPressureMmHg,
    rvPressureMmHg,
    strokeVolumeMl,
    cardiacOutputLpm,
    ejectionFractionPct,
    timing,
  }
}

export interface CardiacClock {
  phase: number
  beatIndex: number
}

export function advanceCardiacClock(
  clock: CardiacClock,
  dtSec: number,
  heartRate: number,
  rhythm: RhythmMode,
  slowMo = 1,
): { clock: CardiacClock; crossedS1: boolean; crossedS2: boolean } {
  const safeDt = clamp(dtSec, 0, 0.1) * clamp(slowMo, 0.1, 2.0)
  const timing = computeCycleTiming(heartRate, rhythm)
  const factor = beatDurationFactor(rhythm, clock.beatIndex)
  const effectiveRr = timing.rrSec * factor
  const prevPhase = clock.phase
  const nextRaw = prevPhase + safeDt / effectiveRr
  const beatIndex = nextRaw >= 1 ? clock.beatIndex + Math.floor(nextRaw) : clock.beatIndex
  const phase = nextRaw % 1
  const blocked = rhythm === 'avblock' && clock.beatIndex % 2 === 1

  const crossed = (mark: number) =>
    nextRaw >= 1
      ? (prevPhase < mark && mark <= 1) || (0 <= mark && mark <= phase)
      : prevPhase < mark && mark <= phase

  return {
    clock: { phase, beatIndex },
    crossedS1: !blocked && crossed(timing.s1Phase),
    crossedS2: !blocked && crossed(timing.s2Phase),
  }
}

export const CARDIAC_PARTS: Record<CardiacPartId, PartInfo> = {
  ra: {
    id: 'ra',
    name: '右心房',
    category: 'chamber',
    oxygenation: 'deoxygenated',
    note: '接收上下腔静脉回流的脱氧血，壁内窦房结发起每一次心跳。',
    metrics: '壁厚约 2 mm · 压力 2–8 mmHg',
  },
  rv: {
    id: 'rv',
    name: '右心室',
    category: 'chamber',
    oxygenation: 'deoxygenated',
    note: '新月形包裹于心脏前方，仅需将血泵入低压肺循环。',
    metrics: '壁厚约 3–5 mm · 压力 25/4 mmHg',
  },
  la: {
    id: 'la',
    name: '左心房',
    category: 'chamber',
    oxygenation: 'oxygenated',
    note: '接收左右四条肺静脉送回的富氧血，舒张末期收缩补足约两成充盈。',
    metrics: '壁厚约 2–3 mm · 压力 6–12 mmHg',
  },
  lv: {
    id: 'lv',
    name: '左心室',
    category: 'chamber',
    oxygenation: 'oxygenated',
    note: '心肌壁最厚的心腔，产生足够压力把富氧血泵向全身动脉。',
    metrics: '壁厚约 10–14 mm · 压力 120/8 mmHg',
  },
  septum: {
    id: 'septum',
    name: '室间隔',
    category: 'chamber',
    oxygenation: 'mixed',
    note: '隔开左右心室的厚肌性隔墙，内部走形希氏束与左右束支。',
    metrics: '厚约 9–12 mm · 含传导干',
  },
  tricuspid: {
    id: 'tricuspid',
    name: '三尖瓣',
    category: 'valve',
    note: '右心房与右心室之间的三瓣叶房室瓣，腱索防其收缩时反翻。',
    metrics: '关闭参与第一心音 S1',
  },
  pulmonary: {
    id: 'pulmonary',
    name: '肺动脉瓣',
    category: 'valve',
    note: '三个半月瓣组成，防止右心室射血后血液倒流回心室。',
    metrics: '关闭参与第二心音 S2',
  },
  mitral: {
    id: 'mitral',
    name: '二尖瓣',
    category: 'valve',
    note: '左心房与左心室之间的厚韧双瓣叶瓣膜，承受全身循环反压。',
    metrics: '关闭主导第一心音 S1',
  },
  aortic: {
    id: 'aortic',
    name: '主动脉瓣',
    category: 'valve',
    note: '三个半月瓣构成；舒张期关闭瞬间形成动脉压切迹与第二心音。',
    metrics: '关闭主导第二心音 S2',
  },
  sa: {
    id: 'sa',
    name: '窦房结',
    category: 'conduction',
    note: '右心房上壁的自然起搏点，静息约每分钟 60–100 次自发除极。',
    metrics: '对应心电图 P 波起点',
  },
  av: {
    id: 'av',
    name: '房室结',
    category: 'conduction',
    note: '将电信号暂缓约 120–200 ms，让心房先把血挤入心室再触发心室收缩。',
    metrics: '对应心电图 PR 段',
  },
  his: {
    id: 'his',
    name: '希氏束',
    category: 'conduction',
    note: '正常情况下心房与心室间唯一的电传导桥梁，随后分为左右束支。',
    metrics: '传导速度约 1–2 m/s',
  },
  purkinje: {
    id: 'purkinje',
    name: '浦肯野纤维',
    category: 'conduction',
    note: '铺满心室内膜下的高速传导网，使两心室几乎同步自心尖向上挤压。',
    metrics: '传导速度约 2–4 m/s',
  },
  lad: {
    id: 'lad',
    name: '左前降支 (LAD)',
    category: 'coronary',
    note: '沿前室间沟下行，滋养左室前壁与前三分之二室间隔。',
    metrics: '堵塞易致前壁大面积缺血',
  },
  rca: {
    id: 'rca',
    name: '右冠状动脉 (RCA)',
    category: 'coronary',
    note: '供应右心房、右心室及多数人的窦房结、房室结和左室下壁。',
    metrics: '堵塞可伴缓慢性心律失常',
  },
  lcx: {
    id: 'lcx',
    name: '左回旋支 (LCX)',
    category: 'coronary',
    note: '沿房室沟绕向左侧壁，主要滋养左心室侧壁与后侧壁。',
    metrics: '堵塞影响侧壁收缩',
  },
  aorta: {
    id: 'aorta',
    name: '主动脉弓',
    category: 'vessel',
    oxygenation: 'oxygenated',
    note: '发出头臂干、左颈总与左锁骨下动脉，将富氧血送向脑与全身。',
    metrics: '体循环动脉主干',
  },
  'pulmonary-trunk': {
    id: 'pulmonary-trunk',
    name: '肺动脉干',
    category: 'vessel',
    oxygenation: 'deoxygenated',
    note: '携带脱氧血分叉至左右肺完成气体交换（注意动脉按流向定义，而非含氧量）。',
    metrics: '肺循环出口',
  },
}

export const TOUR_STEPS: ReadonlyArray<TourStep> = [
  {
    title: '一颗永不停歇的肌肉泵',
    body: '心脏一生约跳动三十亿次。剖面展示左心室厚实心肌与右心室较薄新月腔的鲜明分工。',
    durationMs: 9000,
    view: 'cutaway',
    cutPreset: 'coronal',
    rhythm: 'sinus',
    occlusion: 'none',
    showConduction: true,
    showFlow: true,
    part: 'lv',
  },
  {
    title: '第一心音与第二心音',
    body: '开启心音后细听“咚-嗒”：二尖瓣与三尖瓣闭合形成 S1；主动脉瓣与肺动脉瓣闭合形成 S2。',
    durationMs: 9000,
    view: 'cutaway',
    cutPreset: 'four-chamber',
    rhythm: 'sinus',
    occlusion: 'none',
    part: 'mitral',
  },
  {
    title: '从窦房结出发的电波',
    body: '金色脉冲从窦房结出发，在房室结短暂停顿，再经希氏束与浦肯野纤维点燃心室，同步绘出 P-QRS-T。',
    durationMs: 9500,
    view: 'cutaway',
    cutPreset: 'coronal',
    rhythm: 'sinus',
    occlusion: 'none',
    showConduction: true,
    part: 'sa',
  },
  {
    title: '心律失常：信号堵在房室结',
    body: '切换至二度房室传导阻滞（2:1），每两次心房 P 波中只有一次能通过房室结传下，心室出现漏搏。',
    durationMs: 9500,
    view: 'cutaway',
    cutPreset: 'coronal',
    rhythm: 'avblock',
    occlusion: 'none',
    showConduction: true,
    part: 'av',
  },
  {
    title: '冠脉堵塞与缺血暗区',
    body: '模拟左前降支（LAD）闭塞后，前壁与室间隔缺血转暗、收缩减弱，心电图 ST 段同步抬高。',
    durationMs: 9500,
    view: 'cutaway',
    cutPreset: 'whole',
    rhythm: 'sinus',
    occlusion: 'lad',
    showCoronary: true,
    part: 'lad',
  },
  {
    title: '拉远看双循环，再随红细胞出发',
    body: '体循环与肺循环串联成闭环。注意红蓝只是生理示意配色；点击红细胞视角即可穿越四个腔室。',
    durationMs: 10000,
    view: 'circulation',
    rhythm: 'sinus',
    occlusion: 'none',
    showFlow: true,
    part: null,
  },
]

export const DISCUSSION_QUESTIONS: ReadonlyArray<DiscussionQuestion> = [
  {
    prompt: '为什么左心室的心肌壁明显比右心室厚得多？',
    hint: '对比肺循环与体循环所遇到的阻力及需要维持的收缩压（约 25 mmHg vs 120 mmHg）。',
  },
  {
    prompt: '为什么电信号必须先在房室结“慢下来”约 0.1–0.2 秒？',
    hint: '若心房与心室同时收缩，心室还没来得及被心房补满血液就会把房室瓣关上。',
  },
  {
    prompt: '“动脉里一定流着鲜红的富氧血”这句话哪里不严谨？',
    hint: '动脉和静脉按血流离开还是回到心脏定义——肺动脉携带的是脱氧血，肺静脉送回的是富氧血。',
  },
]

export function buildShareState(state: HeartState): Record<string, string | number | boolean> {
  return {
    hr: Math.round(clamp(state.heartRate, 45, 180)),
    rh: state.rhythm,
    oc: state.occlusion,
    vw: state.view,
    cp: state.cut.preset,
    ca: Math.round(clamp(state.cut.azimuthDeg, -180, 180)),
    ct: Math.round(clamp(state.cut.tiltDeg, -80, 80)),
    cd: Math.round(clamp(state.cut.depth, -1.2, 1.8) * 100) / 100,
    sc: state.showConduction,
    sf: state.showFlow,
    co: state.showCoronary,
  }
}

export function parseHeartShareState(raw: Record<string, string>): HeartState {
  const num = (key: string, fallback: number, min: number, max: number) => {
    const val = raw[key]
    if (val === undefined) return fallback
    const parsed = Number(val)
    return Number.isFinite(parsed) ? clamp(parsed, min, max) : fallback
  }
  const opt = <T extends string>(key: string, list: ReadonlyArray<T>, fallback: T): T => {
    const val = raw[key]
    return list.includes(val as T) ? (val as T) : fallback
  }
  const bool = (key: string, fallback: boolean) => {
    const val = raw[key]
    if (val === undefined) return fallback
    return val === '1' || val === 'true'
  }

  const preset = opt('cp', CUT_PRESETS, DEFAULT_HEART_STATE.cut.preset)
  const presetAngles = preset === 'custom' ? CUT_PRESET_ANGLES.coronal : CUT_PRESET_ANGLES[preset]

  return {
    heartRate: Math.round(num('hr', DEFAULT_HEART_STATE.heartRate, 45, 180)),
    rhythm: opt('rh', RHYTHM_MODES, DEFAULT_HEART_STATE.rhythm),
    occlusion: opt('oc', OCCLUSION_MODES, DEFAULT_HEART_STATE.occlusion),
    view: opt('vw', VIEW_MODES, DEFAULT_HEART_STATE.view),
    cut: {
      preset,
      azimuthDeg: num('ca', presetAngles.azimuthDeg, -180, 180),
      tiltDeg: num('ct', presetAngles.tiltDeg, -80, 80),
      depth: num('cd', presetAngles.depth, -1.2, 1.8),
    },
    showConduction: bool('sc', DEFAULT_HEART_STATE.showConduction),
    showFlow: bool('sf', DEFAULT_HEART_STATE.showFlow),
    showCoronary: bool('co', DEFAULT_HEART_STATE.showCoronary),
    slowMo: 1,
    selectedPart: null,
  }
}

export function describeRbcLoopStop(t: number): { label: string; oxygen: 'oxygenated' | 'deoxygenated' } {
  const u = ((t % 1) + 1) % 1
  if (u < 0.14) return { label: '上腔静脉 → 右心房', oxygen: 'deoxygenated' }
  if (u < 0.25) return { label: '三尖瓣 → 右心室', oxygen: 'deoxygenated' }
  if (u < 0.40) return { label: '肺动脉瓣 → 肺循环毛细血管', oxygen: 'deoxygenated' }
  if (u < 0.56) return { label: '肺静脉 → 左心房', oxygen: 'oxygenated' }
  if (u < 0.67) return { label: '二尖瓣 → 左心室', oxygen: 'oxygenated' }
  if (u < 0.80) return { label: '主动脉瓣 → 主动脉弓', oxygen: 'oxygenated' }
  if (u < 0.90) return { label: '体循环动脉 → 全身毛细血管', oxygen: 'oxygenated' }
  return { label: '体静脉回流 → 上下腔静脉', oxygen: 'deoxygenated' }
}
