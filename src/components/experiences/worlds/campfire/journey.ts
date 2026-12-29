import { decodeShareState, readBoolean, readNumber, readOption, SHARE_STATE_PARAM, type ShareState } from '~/lib/share-state'
import { START_NM, wavelength, type Observation } from './thermal'
import { ANATOMY, type AnatomyId } from './anatomy'
import { CANDLE_REGIONS, type CandleRegion } from './candle/model'
import { FIELDS, INITIAL_SLICE, type Slice, type Vec3 } from './fields'

export type Chapter = 'sit' | 'burn' | 'out'
/** The way through: one thing to do to the fire at each step. */
export type MainStep = 'watch' | 'log' | 'soot' | 'wind' | 'cover' | 'water'
export type CandleStep = CandleRegion | 'micro'
/** Off the main line, for anyone who wants to look closer. Old links lead here too. */
export type Aside = 'spectrum' | 'pins' | AnatomyId | 'section' | 'compare' | 'gravity' | 'meters'
export type FlameStep = MainStep | Aside
export type Stop = FlameStep | CandleStep
export type Pose = { yaw: number; pitch: number; dist: number; ty: number }

export const STEPS: { id: MainStep; chapter: Chapter; title: string }[] = [
  { id: 'watch', chapter: 'sit', title: '篝火' },
  { id: 'log', chapter: 'burn', title: '木头先变成气，气才着火' },
  { id: 'soot', chapter: 'burn', title: '火苗的亮光，来自碳粒' },
  { id: 'wind', chapter: 'burn', title: '火靠空气喂' },
  { id: 'cover', chapter: 'out', title: '盖住它，火就断了气' },
  { id: 'water', chapter: 'out', title: '浇水，把热带走' },
]
/** `near` is the step the bar at the bottom carries on from. */
export const ASIDES: { id: Aside | CandleStep; near: MainStep; title: string }[] = [
  { id: 'spectrum', near: 'soot', title: '拖动白线，比较两颗火星' },
  { id: 'pins', near: 'log', title: '点开火中的八个位置' },
  ...ANATOMY.map(({ id, title }) => ({ id, title, near: 'log' as const })),
  { id: 'section', near: 'soot', title: '切开看温度' },
  { id: 'compare', near: 'soot', title: '同一刻的黄焰与火根' },
  { id: 'gravity', near: 'wind', title: '把重力调小' },
  { id: 'meters', near: 'wind', title: '这团火有多大' },
  ...CANDLE_REGIONS.map(({ id, title }) => ({ id, title, near: 'soot' as const })),
  { id: 'micro', near: 'wind', title: '没有上下，烛火变成蓝色圆顶' },
]
export const STOPS: { id: Stop; title: string }[] = [...STEPS, ...ASIDES]

export function mainStep(stop: Stop): MainStep | null {
  return STEPS.find(s => s.id === stop)?.id ?? null
}
export function nearest(stop: Stop): MainStep {
  return mainStep(stop) ?? ASIDES.find(s => s.id === stop)!.near
}
export function isCandle(stop: Stop): stop is CandleStep {
  return stop === 'micro' || CANDLE_REGIONS.some(s => s.id === stop)
}
export function stationAt(stop: Stop): AnatomyId | null {
  return ANATOMY.find(a => a.id === stop)?.id ?? null
}

export type Setup = {
  at: Stop; paused: boolean; speed: number; fuel: number; gravity: number; blue: boolean
  /** The step's one thing has been done: the log burns, the cover is down. */
  done: boolean
  slice: Slice; pose?: Pose; probe?: Vec3; observation?: Observation
}
export function readHistorySetup(search: string, calm: boolean) {
  const params = new URLSearchParams(search)
  return readSetup(decodeShareState(params.get(SHARE_STATE_PARAM)), params.get('scene') === 'candle', calm)
}

export function readSetup(source: Record<string, string>, legacyCandle: boolean, calm: boolean): Setup {
  // Until December 2026 fuel and wind had panels of their own, sometimes with a cut through the air.
  const cutLink = (source.at === 'supply' || source.at === 'wind') && readBoolean(source,'slice',false)
  const named = cutLink ? { ...source, at: 'section' } : source.at === 'supply' ? { ...source, at: 'log' } : source
  const at = readOption(named,'at',STOPS.map(s => s.id),legacyCandle ? 'whole' : 'watch')
  const value = (key: string, fallback: number, min: number, max: number) =>
    readNumber(source, key, fallback, { min, max })
  const valid = (...keys: string[]) => keys.every(k => Number.isFinite(readNumber(source,k,NaN)))
  const horizontal = readBoolean(source,'h',false)
  const slicing = at === 'section' || at === 'compare' || at === 'gravity' && readBoolean(source,'slice',false)
  const slice: Slice = slicing ? {
    enabled: true, horizontal, cut: readBoolean(source,'cut',true),
    opacity: value('alpha',1,0,1),
    offset: horizontal ? value('offset',.30,.03,1.5) : value('offset',0,-.55,.55),
    field: readOption(source,'field',FIELDS.map(s => s.id),'temperature'),
  } : { ...INITIAL_SLICE }
  const main = !!mainStep(at)
  return {
    at, slice, speed: value('rate',1,.1,1), paused: calm || readBoolean(source,'hold',false),
    done: main && at !== 'watch' && readBoolean(source,'did',false),
    blue: readBoolean(source,'blue',false), fuel: main ? 1 : value('fuel',1,0,2),
    gravity: main ? 1 : value('g',at === 'gravity' ? .2 : 1,0,1),
    observation: at === 'spectrum' ? {
      nm: wavelength(readNumber(source,'nm',START_NM)),
      via: readBoolean(source,'seen',false) ? 'link' : 'ready',
    } : undefined,
    pose: valid('yaw','p','d','y') ? {
      yaw: value('yaw',0,-Math.PI,Math.PI), pitch: value('p',.18,-.3,1.25),
      dist: value('d',2,.72,4.6), ty: value('y',.4,0,1.8),
    } : undefined,
    probe: slicing && valid('px','py','pz') ? [
      value('px',0,-.6,.6), horizontal ? slice.offset : value('py',.3,0,1.8),
      horizontal ? value('pz',0,-.6,.6) : slice.offset,
    ] : undefined,
  }
}

/** Share a reproducible setup. Numerical readouts on a different grid are
 * always recomputed locally. No sampled temperature is accepted from a URL. */
export function publishSetup(s: Setup): ShareState {
  if (isCandle(s.at)) return { at: s.at, hold: s.paused }
  const { slice, pose } = s
  return {
    at: s.at, hold: s.paused,
    ...(mainStep(s.at) ? { did: s.done } : { rate: s.speed, fuel: s.fuel, g: s.gravity, blue: s.blue }),
    ...(s.at === 'spectrum' && s.observation ? {
      nm: s.observation.nm, seen: s.observation.via !== 'ready',
    } : {}),
    ...(slice.enabled ? { slice: true, h: slice.horizontal, offset: slice.offset, field: slice.field,
      alpha: slice.opacity, cut: slice.cut } : {}),
    ...(slice.enabled && s.probe ? { px: s.probe[0], py: s.probe[1], pz: s.probe[2] } : {}),
    ...(pose ? { yaw: Math.atan2(Math.sin(pose.yaw),Math.cos(pose.yaw)), p: pose.pitch, d: pose.dist, y: pose.ty } : {}),
  }
}
