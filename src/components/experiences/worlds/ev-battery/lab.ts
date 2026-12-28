/** Shared experiment state. The clock, road, section and electrical probes use one live object. */
import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { DEMO_INPUT, HILL, readInputs, shareInputs } from '~/lib/drive-compare'
import { COLD, NIGHT, NO_HELP, trip, WARM, type Help, type Way } from './model'
import { adjustRecovery, compareRecovery, HIGH_C, LOW_C, type Recovery } from './recovery'

const MODES = ['night', 'miles', 'heat', 'inside', 'charge'] as const
export type ModeId = (typeof MODES)[number]
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  temp: number
  hours: number
  scan: boolean
  way: Way
  help: Help
  /** Distance as a fraction of this day's range. */
  road: number
  /** From the whole car to the space between electrodes. */
  deep: number
  pedal: boolean
  /** Keep the visitor's braking decisions available on a return from another chapter. */
  descent: readonly number[]
  recovery: Recovery | null
  /** Charging request on a log slider, and the state of the simulated battery controller. */
  power: number
  warmed: boolean
  limit: boolean
  chargingTemp: number
  /** A shared measurement stays at its captured temperature until the controls are touched. */
  chargeHeld: boolean
  metal: number
  hand: Hand
  playing: boolean
  still: boolean
  tried: boolean
}

export const STEPS = [
  ['clock', 'night', '在雪里停一夜'],
  ['scan', 'night', '透视电池温度'],
  ['drive', 'miles', '量一次高速续航'],
  ['traffic', 'miles', '换成市区路况'],
  ['grid', 'miles', '借电网预热'],
  ['heater', 'heat', '用电给车厢供暖'],
  ['pump', 'heat', '用热泵搬运热量'],
  ['seats', 'heat', '把热送到座椅'],
  ['pack', 'inside', '揭开电池包'],
  ['cell', 'inside', '剖开一节电芯'],
  ['foil', 'inside', '辨认五层材料'],
  ['pedal', 'inside', '踩下加速踏板'],
  ['regen', 'charge', '比较下坡制动回收'],
  ['protect', 'charge', '观察冷车限流'],
  ['metal', 'charge', '看析锂模型'],
  ['warm', 'charge', '比较预热后的功率'],
] as const
export type StepId = (typeof STEPS)[number][0]

/** The selected mark follows the apparatus, including direct manipulations and old links. */
export function focus(l: Live): StepId {
  if (l.mode === 'night') return l.scan ? 'scan' : 'clock'
  if (l.mode === 'miles') return l.help.plug ? 'grid' : l.way === 'city' ? 'traffic' : 'drive'
  if (l.mode === 'heat') return l.help.seats ? 'seats' : l.help.pump ? 'pump' : 'heater'
  if (l.mode === 'charge') return l.recovery ? 'regen' : l.warmed ? 'warm' : l.limit ? 'protect' : 'metal'
  return l.deep < .36 ? 'pack' : l.deep < .77 ? 'cell' : l.deep < .921 ? 'foil' : 'pedal'
}

/** Old links without a distance meant the car had stopped at the end of its range. */
export function restore(incoming: Record<string,string>, calm: boolean): Live {
  const selected = readOption(incoming, 'mode', MODES, '')
  const mode = selected || 'night'
  const help = readPattern(incoming, 'help', /^[01]{3}$/, '000')
  const read = (key: string, value: number, min: number, max: number) => readNumber(incoming,key,value,{ min, max })
  const probe = mode === 'charge' && readBoolean(incoming,'regen',false)
  const descent = probe ? readInputs(incoming) : DEMO_INPUT
  const warmed = !probe && readBoolean(incoming, 'warmed', false)
  const measured = (key:string) => Number.isFinite(readNumber(incoming,key,NaN))
  const deep = read('deep', mode === 'inside' && calm ? 1 : 0, 0, 1)
  return {
    mode,
    temp: Math.round(read('temp', COLD, COLD, WARM)),
    hours: read('hours', selected ? NIGHT : 0, 0, NIGHT),
    scan: readBoolean(incoming, 'scan', false),
    way: readOption(incoming, 'way', ['fast','city'] as const, 'fast'),
    help: { plug: help[0] === '1', seats: help[1] === '1', pump: help[2] === '1' },
    road: read('road', 1, 0, 1),
    deep,
    pedal: mode === 'inside' && deep >= .921 && readBoolean(incoming,'pedal',false),
    descent,
    recovery: probe ? compareRecovery(descent,read('soc',HILL.soc,0,1),read('cellTemp',HILL.packC,LOW_C,HIGH_C),
      readOption(incoming,'axis',['soc','temp'] as const,'soc')) : null,
    power: read('power',0,0,1),
    warmed,
    limit: probe || warmed || readBoolean(incoming,'limit',mode !== 'charge' || !measured('power')),
    chargingTemp: read('cellTemp', warmed ? 35 : -10, -10, 35),
    chargeHeld: !probe && mode === 'charge' && measured(warmed ? 'cellTemp' : 'metal'),
    metal: probe ? 0 : read('metal',0,0,1),
    hand: { yaw: read('yaw',0,-3.2,3.2), pitch: read('pitch',0,-.6,1), zoom: read('zoom',1,.6,3.5) },
    playing: !calm && mode === 'inside' && !measured('deep'),
    still: calm,
    tried: readBoolean(incoming,'tried',false),
  }
}

/** Timelines resume paused at the measured instant. Sound and motion preferences belong to the viewer. */
export function share(l: Live): ShareState {
  const { mode, temp, hours, scan, way, help, road, deep, pedal, power, warmed, limit, chargingTemp, metal, tried } = l
  if (mode === 'charge' && l.recovery) {
    const { selected, axis, input } = l.recovery
    return { mode, regen:true, soc:selected.startSoc, cellTemp:selected.startC, axis, tried, ...l.hand, ...shareInputs(input) }
  }
  const flags = [help.plug,help.seats,help.pump].map(Number).join('')
  return {
    mode, temp, hours, tried, ...l.hand,
    ...(mode === 'night' && { scan }),
    ...((mode === 'miles' || mode === 'heat') && { way, help: flags, road }),
    ...(mode === 'inside' && { deep, pedal }),
    ...(mode === 'charge' && { power, warmed, limit, cellTemp:chargingTemp, metal }),
  }
}

export function setup(id: StepId, from: Live): Partial<Live> {
  const mode = STEPS.find(([name]) => name === id)![1]
  // Preserve deliberately selected parking durations and road parameters across related experiments.
  const hours = from.mode === 'night' && (from.playing || (!from.tried && from.hours === 0)) ? NIGHT : from.hours
  const reset = { mode, hours, hand:still(), playing:false, pedal:false, tried:false, scan:false, metal:0, chargeHeld:false, recovery:null }
  switch (id) {
    case 'clock': return { ...reset, hours:0, temp:COLD, help:{ ...NO_HELP }, way:'fast' }
    case 'scan': return { ...reset, scan:true, hours:from.mode === 'night' ? hours : NIGHT }
    case 'drive': return { ...reset, way:'fast', road:0, help:{ ...NO_HELP } }
    case 'traffic': return { ...reset, way:'city', road:1, help:{ ...NO_HELP } }
    case 'grid': return { ...reset, way:from.way, road:1, help:{ ...NO_HELP, plug:true } }
    case 'heater':
    case 'pump':
    case 'seats':
      return { ...reset, help:{ plug:from.help.plug, pump:id !== 'heater', seats:id === 'seats' } }
    case 'pack': return { ...reset, deep:0 }
    case 'cell': return { ...reset, deep:.4 }
    case 'foil': return { ...reset, deep:.801 }
    case 'pedal': return { ...reset, deep:1, temp:COLD }
    case 'regen': return { ...reset, recovery:compareRecovery(from.descent), limit:true, warmed:false }
    case 'protect': return { ...reset, power:0, limit:true, warmed:false, chargingTemp:-10 }
    case 'metal': return { ...reset, power:0, limit:false, warmed:false, chargingTemp:-10 }
    case 'warm': return { ...reset, power:1, limit:true, warmed:true, chargingTemp:from.still ? 35 : -10 }
  }
}

export function scrub(l: Live, delta: number) {
  if (!l.playing) return
  if (l.mode === 'night') {
    l.hours = Math.min(NIGHT, l.hours + delta * 2)
    if (l.hours === NIGHT) l.playing = false
  } else if (l.mode === 'miles') {
    l.road = Math.min(1,l.road + delta / 7)
    if (l.road === 1) l.playing = false
  } else if (l.mode === 'inside') {
    l.deep = Math.min(1, l.deep + delta / 17)
    if (l.deep === 1) l.playing = false
  }
}

export function experiment(l: Live): Partial<Live> {
  switch (focus(l)) {
    case 'clock': return l.still ? { hours:NIGHT } : { hours:Math.min(l.hours, NIGHT-.5), playing:true }
    case 'scan': return {
      hand:{ yaw:-.315, pitch:.193, zoom:.968 },
      ...(l.hours === NIGHT && !l.still ? { hours:1.5, playing:true } : {}),
    }
    case 'drive': return l.still ? { road:1 } : { playing:true, road:0 }
    case 'traffic':
    case 'grid': {
      // Hold the distance constant so that the change in time and energy can be compared directly.
      const route = trip(l.temp,l.way,l.help,l.hours)
      return { road:Math.min(1,100/route.left), playing:false }
    }
    case 'heater':
    case 'pump': return { temp:l.temp < -6 ? 0 : COLD }
    case 'seats': return { temp:l.temp < -6 ? 0 : COLD }
    case 'pack': return { deep:.217, playing:false }
    case 'cell': return { deep:.575, playing:false }
    case 'foil': return { deep:.855, playing:false }
    case 'pedal': return { deep:1, pedal:!l.pedal, playing:false }
    case 'regen': {
      const r = l.recovery!
      // Demonstrate one change even when entering from a near-full shared link.
      return { recovery:adjustRecovery(r, 'soc', r.selected.startSoc === HILL.near ? HILL.soc : HILL.near) }
    }
    case 'protect':
    case 'metal': return { power:l.power < .8 ? 1 : 0, chargeHeld:false }
    case 'warm': return { power:l.power < .8 ? 1 : .59, chargeHeld:false }
  }
}
