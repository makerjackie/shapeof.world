/**
 * Simplified 7-day within-host viral & immune kinetics model (0–168 h).
 *
 * Conceptual basis: target-cell-limited viral dynamics (Baccam et al., 2006,
 * J. Virol. 80:7590-7599) coupled to a phased innate/adaptive response
 * inspired by Miao et al. (2010, J. Virol. 84:6687-6698).
 *
 * All trajectories are normalized to pedagogical [0, 1] display units
 * (except viralLog10 which spans roughly 0–7.5 log10 illustrative copies).
 * This is a simplified educational model, NOT a clinical predictor.
 */

export type ImmuneScale = 'tissue' | 'cell' | 'molecular'
export type ViralDose = 'low' | 'medium' | 'high'
export type ImmunePhase = 'innate' | 'expansion' | 'clearance'

export interface ImmuneSimParams {
  dose: ViralDose
  vaccinated: boolean
}

export interface ImmuneSample {
  hour: number
  day: number
  phase: ImmunePhase
  /** Uninfected mucosal target cells (0..1). */
  target: number
  /** Actively infected epithelial cells (0..1). */
  infected: number
  /** Normalized free viral load (0..1) for visual swarm intensity. */
  virus: number
  /** Illustrative viral load in log10 scale (0..7.5). */
  viralLog10: number
  /** Innate burst: type-I IFN, macrophages, neutrophils (0..1). */
  innate: number
  /** Dendritic cells carrying antigen to draining lymph node (0..1). */
  apc: number
  /** Activated CD4+ helper T cells (0..1). */
  tHelper: number
  /** Activated CD8+ cytotoxic T cells (0..1). */
  tKiller: number
  /** Antibody-secreting plasma B cells (0..1). */
  bPlasma: number
  /** Neutralizing IgG/IgM antibody titer (0..1). */
  antibody: number
  /** Memory B/T pool (0..1). */
  memory: number
}

export interface ImmuneTimeline {
  params: ImmuneSimParams
  samples: ImmuneSample[]
  peakHour: number
  peakViralLog10: number
  clearanceHour: number | null
  peakAntibody: number
  antibodyCrossHour: number | null
}

export const TOTAL_HOURS = 168 // 7 days
export const SAMPLE_STEP_HOURS = 1

export const DOSE_META: Record<ViralDose, { v0: number; labelZh: string; labelEn: string }> = {
  low: { v0: 0.004, labelZh: '低剂量', labelEn: 'Low' },
  medium: { v0: 0.022, labelZh: '中剂量', labelEn: 'Medium' },
  high: { v0: 0.095, labelZh: '高剂量', labelEn: 'High' },
}

export interface ImmuneState {
  scale: ImmuneScale
  hour: number
  dose: ViralDose
  vaccinated: boolean
  speed: number
  playing: boolean
}

export const DEFAULT_IMMUNE_STATE: ImmuneState = {
  scale: 'cell',
  hour: 18,
  dose: 'medium',
  vaccinated: false,
  speed: 1,
  playing: true,
}

export function clamp(x: number, lo = 0, hi = 1): number {
  if (!Number.isFinite(x)) return lo
  return Math.min(hi, Math.max(lo, x))
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

export function phaseAtHour(hour: number): ImmunePhase {
  if (hour < 24) return 'innate'
  if (hour < 96) return 'expansion'
  return 'clearance'
}

interface OdeVec {
  target: number
  infected: number
  virus: number
  innate: number
  apc: number
  tHelper: number
  tKiller: number
  bPlasma: number
  antibody: number
  memory: number
}

function deriv(s: OdeVec, tDays: number, vaccinated: boolean): OdeVec {
  const v = Math.max(0, s.virus)
  const i = Math.max(0, s.infected)
  const tgt = Math.max(0, s.target)

  const beta = 5.4
  const deltaBase = 0.55
  const kCTL = 2.85
  const p = 11.2
  const c = 2.4
  const kInnate = 1.9
  const kAb = vaccinated ? 21.0 : 8.2

  const apcGate = smoothstep(0.15, 0.9, tDays)
  const adaptiveGate = vaccinated
    ? smoothstep(0.25, 1.35, tDays)
    : smoothstep(1.35, 3.2, tDays)
  const abGate = vaccinated
    ? smoothstep(0.45, 1.9, tDays)
    : smoothstep(2.6, 4.9, tDays)

  const newInf = (beta * tgt * v) / (1 + 1.15 * s.innate)
  const regen = 0.08 * (1 - tgt)

  const dTarget = -newInf + regen
  const dInfected = newInf - (deltaBase + kCTL * s.tKiller) * i
  const dVirus = p * i - (c + kInnate * s.innate + kAb * s.antibody) * v

  const innateDrive = (3.4 * v + 1.8 * i) * (1 - s.innate * 0.88)
  const dInnate = innateDrive - 0.65 * s.innate

  const apcDrive = apcGate * (2.6 * v + 1.9 * i + 0.5 * s.innate) * (1 - s.apc * 0.92)
  const dApc = apcDrive - 0.34 * s.apc

  const memBoost = vaccinated ? 2.15 : 1.0
  const thDrive = adaptiveGate * memBoost * (2.1 * s.apc + 0.45 * s.memory) * (1 - s.tHelper * 0.95)
  const dTHelper = thDrive - 0.14 * s.tHelper

  const tkDrive = adaptiveGate * memBoost * (1.85 * s.apc + 1.35 * s.tHelper) * (1 - s.tKiller * 0.96)
  const dTKiller = tkDrive - 0.15 * s.tKiller

  const bpDrive =
    abGate *
    (vaccinated ? 2.4 : 1.55) *
    (0.9 * s.tHelper + 0.65 * s.apc + (vaccinated ? 0.55 * s.memory : 0)) *
    (1 - s.bPlasma * 0.96)
  const dBPlasma = bpDrive - 0.11 * s.bPlasma

  const abProd = (vaccinated ? 1.95 : 0.92) * s.bPlasma + (vaccinated ? 0.28 * abGate * s.memory : 0)
  const dAntibody = abProd * (1 - s.antibody * 0.96) - 0.055 * s.antibody

  const memDrive = (0.16 * s.tHelper + 0.18 * s.bPlasma + 0.08 * s.tKiller) * (1 - s.memory * 0.95)
  const dMemory = memDrive - 0.01 * s.memory

  return {
    target: dTarget,
    infected: dInfected,
    virus: dVirus,
    innate: dInnate,
    apc: dApc,
    tHelper: dTHelper,
    tKiller: dTKiller,
    bPlasma: dBPlasma,
    antibody: dAntibody,
    memory: dMemory,
  }
}

function addVec(a: OdeVec, b: OdeVec, k: number): OdeVec {
  return {
    target: a.target + b.target * k,
    infected: a.infected + b.infected * k,
    virus: a.virus + b.virus * k,
    innate: a.innate + b.innate * k,
    apc: a.apc + b.apc * k,
    tHelper: a.tHelper + b.tHelper * k,
    tKiller: a.tKiller + b.tKiller * k,
    bPlasma: a.bPlasma + b.bPlasma * k,
    antibody: a.antibody + b.antibody * k,
    memory: a.memory + b.memory * k,
  }
}

function clampVec(v: OdeVec): OdeVec {
  return {
    target: clamp(v.target, 0, 1),
    infected: clamp(v.infected, 0, 1.5),
    virus: clamp(v.virus, 0, 2.5),
    innate: clamp(v.innate, 0, 1),
    apc: clamp(v.apc, 0, 1),
    tHelper: clamp(v.tHelper, 0, 1),
    tKiller: clamp(v.tKiller, 0, 1),
    bPlasma: clamp(v.bPlasma, 0, 1),
    antibody: clamp(v.antibody, 0, 1),
    memory: clamp(v.memory, 0, 1),
  }
}

/** Deterministic RK4 simulation from hour 0 to hour 168. */
export function simulateImmuneTimeline(params: ImmuneSimParams): ImmuneTimeline {
  const { dose, vaccinated } = params
  const v0 = DOSE_META[dose].v0
  const rawStepsPerHour = 8
  const dtDays = 1 / (24 * rawStepsPerHour)

  let state: OdeVec = {
    target: 1.0,
    infected: v0 * 0.12,
    virus: v0,
    innate: 0.04,
    apc: vaccinated ? 0.06 : 0.01,
    tHelper: vaccinated ? 0.14 : 0.0,
    tKiller: vaccinated ? 0.10 : 0.0,
    bPlasma: vaccinated ? 0.12 : 0.0,
    antibody: vaccinated ? 0.36 : 0.0,
    memory: vaccinated ? 0.72 : 0.02,
  }

  const rawSamples: Array<{ hour: number; vec: OdeVec }> = []
  for (let hour = 0; hour <= TOTAL_HOURS; hour += SAMPLE_STEP_HOURS) {
    rawSamples.push({ hour, vec: { ...state } })
    if (hour === TOTAL_HOURS) break
    for (let sub = 0; sub < rawStepsPerHour; sub++) {
      const tDays = (hour + sub / rawStepsPerHour) / 24
      const k1 = deriv(state, tDays, vaccinated)
      const k2 = deriv(addVec(state, k1, dtDays * 0.5), tDays + dtDays * 0.5, vaccinated)
      const k3 = deriv(addVec(state, k2, dtDays * 0.5), tDays + dtDays * 0.5, vaccinated)
      const k4 = deriv(addVec(state, k3, dtDays), tDays + dtDays, vaccinated)
      const sum = addVec(addVec(k1, k2, 2), addVec(k3, k4, 2), 1)
      state = clampVec(addVec(state, sum, dtDays / 6))
    }
  }

  const virusRef = 0.68
  const infectedRef = 0.42

  let peakHour = 0
  let peakViralLog10 = 0
  let peakAntibody = 0
  let antibodyCrossHour: number | null = null

  const samples: ImmuneSample[] = rawSamples.map(({ hour, vec }) => {
    const vNorm = clamp(vec.virus / virusRef, 0, 1)
    const viralLog10 = clamp(Math.log10(1 + vec.virus * 3.8e6) * (7.2 / 6.7), 0, 7.6)
    if (viralLog10 > peakViralLog10) {
      peakViralLog10 = viralLog10
      peakHour = hour
    }
    if (vec.antibody > peakAntibody) peakAntibody = vec.antibody
    if (antibodyCrossHour === null && vec.antibody >= 0.45) antibodyCrossHour = hour
    return {
      hour,
      day: hour / 24,
      phase: phaseAtHour(hour),
      target: clamp(vec.target, 0, 1),
      infected: clamp(vec.infected / infectedRef, 0, 1),
      virus: vNorm,
      viralLog10,
      innate: clamp(vec.innate, 0, 1),
      apc: clamp(vec.apc, 0, 1),
      tHelper: clamp(vec.tHelper, 0, 1),
      tKiller: clamp(vec.tKiller, 0, 1),
      bPlasma: clamp(vec.bPlasma, 0, 1),
      antibody: clamp(vec.antibody, 0, 1),
      memory: clamp(vec.memory, 0, 1),
    }
  })

  let clearanceHour: number | null = null
  for (const sample of samples) {
    if (sample.hour > peakHour && sample.viralLog10 < Math.min(3.5, peakViralLog10 - 1.6)) {
      clearanceHour = sample.hour
      break
    }
  }

  return {
    params,
    samples,
    peakHour,
    peakViralLog10,
    clearanceHour,
    peakAntibody,
    antibodyCrossHour,
  }
}

export function sampleAtHour(timeline: ImmuneTimeline, rawHour: number): ImmuneSample {
  const h = clamp(rawHour, 0, TOTAL_HOURS)
  const i0 = Math.floor(h / SAMPLE_STEP_HOURS)
  const i1 = Math.min(timeline.samples.length - 1, i0 + 1)
  const a = timeline.samples[i0]
  const b = timeline.samples[i1]
  if (!a) return timeline.samples[0]
  if (!b || i0 === i1) return a
  const t = (h - a.hour) / Math.max(1e-6, b.hour - a.hour)
  const lerp = (x: number, y: number) => x + (y - x) * t
  return {
    hour: h,
    day: h / 24,
    phase: phaseAtHour(h),
    target: lerp(a.target, b.target),
    infected: lerp(a.infected, b.infected),
    virus: lerp(a.virus, b.virus),
    viralLog10: lerp(a.viralLog10, b.viralLog10),
    innate: lerp(a.innate, b.innate),
    apc: lerp(a.apc, b.apc),
    tHelper: lerp(a.tHelper, b.tHelper),
    tKiller: lerp(a.tKiller, b.tKiller),
    bPlasma: lerp(a.bPlasma, b.bPlasma),
    antibody: lerp(a.antibody, b.antibody),
    memory: lerp(a.memory, b.memory),
  }
}

export function advanceHour(hour: number, elapsedSec: number, speed: number): number {
  const dt = clamp(elapsedSec, 0, 0.1)
  const next = hour + dt * clamp(speed, 0.25, 8) * 4.0
  return next > TOTAL_HOURS ? TOTAL_HOURS : next
}

export function formatDayHour(hour: number, english: boolean): string {
  const h = clamp(hour, 0, TOTAL_HOURS)
  const day = Math.floor(h / 24)
  const rem = Math.floor(h % 24)
  const hh = String(rem).padStart(2, '0')
  return english ? `D${day} · ${hh}h` : `第 ${day} 天 · ${hh} 时`
}

const VALID_SCALES = new Set<ImmuneScale>(['tissue', 'cell', 'molecular'])
const VALID_DOSES = new Set<ViralDose>(['low', 'medium', 'high'])
const VALID_SPEEDS = [0.5, 1, 2, 4]

export function readImmuneStateFromSearch(search: string): Partial<ImmuneState> {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const out: Partial<ImmuneState> = {}
  const sc = params.get('scale')
  if (sc && VALID_SCALES.has(sc as ImmuneScale)) out.scale = sc as ImmuneScale
  const d = params.get('dose')
  if (d && VALID_DOSES.has(d as ViralDose)) out.dose = d as ViralDose
  const h = params.get('h')
  if (h !== null && h.trim() !== '') {
    const parsed = Number(h)
    if (Number.isFinite(parsed)) out.hour = Math.round(clamp(parsed, 0, TOTAL_HOURS))
  }
  const vax = params.get('vax')
  if (vax === '1' || vax === 'true') out.vaccinated = true
  else if (vax === '0' || vax === 'false') out.vaccinated = false
  const sp = params.get('speed')
  if (sp !== null && sp.trim() !== '') {
    const parsed = Number(sp)
    if (VALID_SPEEDS.includes(parsed)) out.speed = parsed
  }
  const play = params.get('play')
  if (play === '0') out.playing = false
  else if (play === '1') out.playing = true
  return out
}

export function writeImmuneStateToSearch(state: ImmuneState, existingSearch = ''): string {
  const params = new URLSearchParams(existingSearch.startsWith('?') ? existingSearch.slice(1) : existingSearch)
  params.set('scale', state.scale)
  params.set('h', String(Math.round(clamp(state.hour, 0, TOTAL_HOURS))))
  params.set('dose', state.dose)
  params.set('vax', state.vaccinated ? '1' : '0')
  params.set('speed', String(state.speed))
  params.set('play', state.playing ? '1' : '0')
  const str = params.toString()
  return str ? `?${str}` : ''
}
