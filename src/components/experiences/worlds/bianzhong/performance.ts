import { readNumber, readOption, type ShareState } from '~/lib/share-state'
import { END_CENTS, FACE, SIDE, START_CENTS, STRIKES, type Strike } from './model'

export const ACTS = ['hear','see','round','tune','cast','rack','play'] as const
export type Act = typeof ACTS[number]
export const LIMIT = 120
export const KEYS = { face: 'ASDFG', side: 'QWERT' }
export const mark = (mode: Strike) => mode===FACE ? 1 : 2

export type Turn = {
  act: Act
  struck: Strike | null
  when: number
  heard: number
  force: number
  round: number
  compared: boolean
  cents: number
  stone: number
  filed: number
  opened: number | null
}

export const start = (act: Act): Turn => ({
  act, struck:null, when:0, heard:0, force:1, round:0, compared:false, cents:START_CENTS,
  stone:.28, filed:-1e5, opened:null,
})

export type Note = { key: number; ms: number; force: number }
export const pitchKey = (index: number, mode: Strike) => 2*index+Number(mode===SIDE)
export const place = (key: number) => key%2===0 ? FACE : SIDE
export function keyOf(code: string) {
  if (!/^Key[A-Z]$/.test(code)) return -1
  for (const mode of STRIKES) {
    const i = KEYS[mode].indexOf(code.slice(3))
    if (i>=0) return pitchKey(i,mode)
  }
  return -1
}

// One note fits in four URL-safe characters. Delta from the previous
// strike in 5 ms ticks (14 bits), force (6), bell and strike area (4).
const alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_'
export function pack(notes: Note[]): ShareState {
  let digits = '', elapsed = 0
  for (const {key,ms,force} of notes.slice(0,LIMIT)) {
    const tick = Math.round(ms/5)
    const gap = Math.max(0, Math.min(16383,tick-elapsed))
    const velocity = Math.min(63,Math.max(1,Math.round(force*63)))
    const word = (gap<<10) | (velocity<<4) | key
    for (const shift of [18,12,6,0]) digits += alphabet[(word>>shift)&63]
    elapsed = tick
  }
  const state: ShareState = {}
  for (let i=0;i<digits.length;i+=64) state['n'+(i/64)] = digits.slice(i,i+64)
  return state
}

export function unpack(source: Record<string,string>) {
  const notes: Note[] = []
  let ms = 0
  for (let i=0;i<Math.ceil(LIMIT/16);i++) {
    const chunk = source['n'+i]
    if (!chunk) break
    if (chunk.length>64 || chunk.length%4!==0) return []
    for (let j=0;j<chunk.length;j+=4) {
      let word = 0
      for (const digit of chunk.slice(j,j+4)) {
        const value = alphabet.indexOf(digit)
        if (value<0) return []
        word = (word<<6) | value
      }
      const key = word&15, force = ((word>>4)&63)/63
      if (key>=2*KEYS.face.length || !force || (!notes.length && word>>10)) return []
      if (notes.length) ms += (word>>10)*5
      notes.push({key,ms,force})
      if (notes.length===LIMIT) return notes
    }
    if (chunk.length!==64) break
  }
  return notes
}

export function share(t: Turn, notes: Note[]): ShareState {
  const step = t.act
  if (step==='play') return {step, ...pack(notes)}
  if (step==='cast') return {step, open: t.opened!==null}
  if (step==='tune') return {step, cents:t.cents, stone:t.stone}
  if (step==='rack') return {step}
  const state: ShareState = {step}
  if (t.struck) Object.assign(state,{hit:t.struck,heard:t.heard})
  if (step==='round') Object.assign(state,{round:t.round,compared:t.compared})
  return state
}

export function readTurn(input: Record<string,string>): Turn {
  const t = start(readOption(input,'step',ACTS,'hear'))
  if (t.act==='cast' && input.open==='1') t.opened = -1e5
  if (t.act==='tune') {
    t.cents = readNumber(input,'cents',START_CENTS,{min:END_CENTS,max:START_CENTS})
    t.stone = readNumber(input,'stone',.28,{min:0,max:1})
  }
  if (t.act==='round') t.round = readNumber(input,'round',0,{min:0,max:1})
  if (['hear','see','round'].includes(t.act) && (input.hit===FACE || input.hit===SIDE || t.act==='see')) {
    t.struck = readOption(input,'hit',STRIKES,FACE)
    t.heard = input.heard==='3' ? 3 : mark(t.struck)
    t.when = performance.now()-(t.act==='see' ? 240 : 6e3)
  }
  if (t.act==='round') t.compared = input.compared==='1' || (t.round===1 && t.heard===3)
  return t
}

/** Separate the phrase just played from the whole take saved in the link.
 * Only a physical strike appends a note. Rests within a phrase are exact.
 * Listening back and reopening a link never insert that delay into the take. */
export class Take {
  private first: number
  private last?: number
  constructor(public notes: Note[]=[]) { this.first=notes.length }

  get pending() { return this.notes.length-this.first }

  append(key: number,force: number,now: number) {
    if (this.notes.length>=LIMIT) return false
    const gap=this.last===undefined ? 870 : Math.max(0,Math.min(81915,now-this.last))
    const ms=this.notes.length ? this.notes[this.notes.length-1].ms+gap : 0
    this.notes=[...this.notes,{key,force,ms}]
    this.last=now
    return true
  }

  finish() {
    const start=this.first
    this.last=undefined
    this.first=this.notes.length
    return this.notes.slice(start).map(n=>({...n,ms:n.ms-this.notes[start].ms}))
  }
}

