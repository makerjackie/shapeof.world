import { decodeShareState, readBoolean, readNumber, readOption, SHARE_STATE_PARAM, type ShareState } from '~/lib/share-state'
import { START_NM, wavelength, type Observation } from './thermal'
import { ANATOMY, type AnatomyId } from './anatomy'
import { CANDLE_REGIONS, type CandleRegion } from './candle/model'
import { FIELDS, INITIAL_SLICE, type Slice, type Vec3 } from './fields'

export type Chapter = 'camp' | 'anatomy' | 'slice' | 'lab' | 'candle'
export type Lab = 'supply' | 'wind' | 'gravity' | 'meters'
export type CandleStep = CandleRegion | 'micro'
export type FlameStep = 'watch' | 'spectrum' | 'pins' | AnatomyId | 'section' | 'compare' | Lab
export type Stop = FlameStep | CandleStep
export type Pose = { yaw: number; pitch: number; dist: number; ty: number }

export const STOPS: { id: Stop; chapter: Chapter; title: string }[] = [
  { id: 'watch', chapter: 'camp', title: '最亮的地方一定最热吗？' },
  { id: 'spectrum', chapter: 'camp', title: '拖动白线，比较两颗火星' },
  { id: 'pins', chapter: 'anatomy', title: '点开火中的八个位置' },
  ...ANATOMY.map(({ id, title }) => ({ id, title, chapter: 'anatomy' as const })),
  { id: 'section', chapter: 'slice', title: '切开看温度' },
  { id: 'compare', chapter: 'slice', title: '同一刻的黄焰与火根' },
  { id: 'supply', chapter: 'lab', title: '加柴或撤掉燃料' },
  { id: 'wind', chapter: 'lab', title: '刮一阵风' },
  { id: 'gravity', chapter: 'lab', title: '改变重力' },
  { id: 'meters', chapter: 'lab', title: '仪器面板' },
  ...CANDLE_REGIONS.map(({ id, title }) => ({ id, title, chapter: 'candle' as const })),
  { id: 'micro', chapter: 'candle', title: '微重力下的烛火' },
]
export function isCandle(stop: Stop): stop is CandleStep {
  return stop === 'micro' || CANDLE_REGIONS.some(s => s.id === stop)
}
export function stationAt(stop: Stop): AnatomyId | null {
  return ANATOMY.find(a => a.id === stop)?.id ?? null
}
export function labAt(stop: Stop) {
  return stop === 'wind' || stop === 'supply' || stop === 'gravity'
}

export type Setup = {
  at: Stop; paused: boolean; speed: number; fuel: number; gravity: number; blue: boolean
  slice: Slice; pose?: Pose; probe?: Vec3; observation?: Observation
}
export function readHistorySetup(search: string, calm: boolean) {
  const params = new URLSearchParams(search)
  return readSetup(decodeShareState(params.get(SHARE_STATE_PARAM)), params.get('scene') === 'candle', calm)
}

export function readSetup(source: Record<string, string>, legacyCandle: boolean, calm: boolean): Setup {
  const at = readOption(source,'at',STOPS.map(s => s.id),legacyCandle ? 'whole' : 'watch')
  const value = (key: string, fallback: number, min: number, max: number) =>
    readNumber(source, key, fallback, { min, max })
  const valid = (...keys: string[]) => keys.every(k => Number.isFinite(readNumber(source,k,NaN)))
  const horizontal = readBoolean(source,'h',false)
  const slicing = at === 'section' || at === 'compare' || labAt(at) && readBoolean(source,'slice',false)
  const slice: Slice = slicing ? {
    enabled: true, horizontal, cut: readBoolean(source,'cut',true),
    opacity: value('alpha',1,0,1),
    offset: horizontal ? value('offset',.30,.03,1.5) : value('offset',0,-.55,.55),
    field: readOption(source,'field',FIELDS.map(s => s.id),'temperature'),
  } : { ...INITIAL_SLICE }
  return {
    at, slice, speed: value('rate',1,.1,1), paused: calm || readBoolean(source,'hold',false),
    blue: readBoolean(source,'blue',false), fuel: value('fuel',1,0,2), gravity: value('g',at === 'gravity' ? .2 : 1,0,1),
    observation: at === 'spectrum' ? {
      nm: wavelength(readNumber(source,'nm',START_NM)),
      via: readBoolean(source,'seen',false) ? 'link' : 'ready',
    } : undefined,
    pose: valid('yaw','p','d','y') ? {
      yaw: value('yaw',0,-Math.PI,Math.PI), pitch: value('p',.18,-.02,1.25),
      dist: value('d',2,.72,7), ty: value('y',.4,0,1.8),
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
    at: s.at, hold: s.paused, rate: s.speed, fuel: s.fuel, g: s.gravity, blue: s.blue,
    ...(s.at === 'spectrum' && s.observation ? {
      nm: s.observation.nm, seen: s.observation.via !== 'ready',
    } : {}),
    ...(slice.enabled ? { slice: true, h: slice.horizontal, offset: slice.offset, field: slice.field,
      alpha: slice.opacity, cut: slice.cut } : {}),
    ...(slice.enabled && s.probe ? { px: s.probe[0], py: s.probe[1], pz: s.probe[2] } : {}),
    ...(pose ? { yaw: Math.atan2(Math.sin(pose.yaw),Math.cos(pose.yaw)), p: pose.pitch, d: pose.dist, y: pose.ty } : {}),
  }
}
