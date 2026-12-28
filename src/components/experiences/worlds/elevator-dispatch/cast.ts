/**
 * Where everybody stands, walks and sits. The model says when people arrive, board and leave; this file only gives them
 * a place and a way there. It is worked out once per run, so any moment can be shown at once, forwards or backwards.
 */
import { LEVELS, type Person, type Run } from './model'
import type { ClipName, Seat } from './scene/data'

export const SHAFTS = [-2.9, 0, 2.9] as const
const DOOR = -3.5
type Point = readonly [x: number, z: number]
type Part = { t0: number; t1: number; way: Point[]; length: number }
export type Track = {
  id: number; person: Person | null; /** picks the character, clothes and habits */ dice: number
  parts: Part[]; born: number; gone: number; sit: Seat | null; /** the slot inside the lift */ inside: Point
}
export type Actor = { track: Track; x: number; y: number; z: number; yaw: number; moving: number; clip: ClipName; heat: number; alpha: number; seated: boolean; riding: number }

export const dice = (n: number, k = 0) => { let h = Math.imul(n + 1, 374761393) ^ Math.imul(k + 7, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const span = (way: Point[]) => { let s = 0; for (let i = 1; i < way.length; i++) s += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]); return s }

/** The first two dozen gather at the doors; after that a line grows to the left, through the lobby and out into the street. */
const ORDER = [3, 4, 1, 6, 2, 5, 0, 7]
export function lobbySpot(rank: number, id: number): Point {
  const a = dice(id, 1) - .5, b = dice(id, 2) - .5
  if (rank < 24) return [-3.75 + ORDER[rank % 8] * 1.07 + a * .5 + (Math.floor(rank / 8) % 2) * .4, -3.0 + Math.floor(rank / 8) * .78 + b * .3]
  const k = rank - 24
  return [-4.75 - Math.floor(k / 3) * .66 + a * .2 - (k % 3) * .2, -2.8 + (k % 3) * .78 + b * .18]
}
/** Told which lift to take, people line up in front of it. */
export function laneSpot(rank: number, car: number, id: number): Point {
  const a = dice(id, 1) - .5, b = dice(id, 2) - .5
  if (rank < 12) return [SHAFTS[car] + (rank % 2 ? .34 : -.34) + a * .16, -3.05 + Math.floor(rank / 2) * .52 + b * .1]
  const k = rank - 12
  return [SHAFTS[car] + (k % 2 ? 1.02 : -1.02) + a * .2, -3.0 + Math.floor(k / 2) * .52 + b * .1]
}
/** The way up from the metro, on the street: where the morning comes from. */
export const METRO = { x: -33.7, front: -.95, back: -3.4 } as const
/** Upstairs people come round the side of the lift core, out of its shadow. */
const BEHIND: Point[] = [[4.5, -5.3], [5.6, -4.9], [5.5, -3.1]]
const HALL: Point[] = [[-.15, -2.55], [1.5, -2.8], [-1.6, -2.6], [2.9, -2.4], [.6, -1.7], [-2.9, -2.5], [1.9, -1.6], [-1.2, -1.6]]
const hallSpot = (rank: number, id: number): Point => { const s = HALL[rank % HALL.length]; return [s[0] + (dice(id, 1) - .5) * .3, s[1] + Math.floor(rank / HALL.length) * .5 + (dice(id, 2) - .5) * .2] }
const INSIDE: Point[] = [[-.72, -5.3], [.72, -5.32], [-.25, -5.38], [.26, -5.28], [.74, -4.62], [-.74, -4.6], [.27, -4.7], [-.27, -4.66]]

/** `pace`: seconds of the morning per second on the screen. People walk at a pace that looks like walking, so they set off earlier when time runs faster. */
export function direct(run: Run, seats: readonly Seat[], pace: number): Track[] {
  const stroll = 1.75 / pace, brisk = 2.3 / pace
  const tracks: Track[] = run.people.map(person => ({ id: person.id, person, dice: person.id, parts: [], born: 0, gone: Infinity, sit: null, inside: INSIDE[0] }))
  const free = Array.from({ length: LEVELS.length }, (_, f) => seats.filter(s => s.f === f).sort((a, b) => dice(a.x * 100 | 0, a.z * 100 | 0) - dice(b.x * 100 | 0, b.z * 100 | 0)))
  // A few came in before eight.
  const early: Track[] = []
  free.forEach((list, f) => { for (let k = 0; k < (f === 0 ? 0 : 1 + (f * 5 + 1) % 2); k++) { const sit = list.pop(); if (sit) early.push({ id: -1 - early.length, person: null, dice: 900 + early.length, parts: [], born: -1e9, gone: Infinity, sit, inside: INSIDE[0] }) } })

  const end = (tr: Track): Point => { const p = tr.parts.at(-1); return p ? p.way.at(-1)! : [0, 0] }
  const spot = (tr: Track, t: number): Point => { const p = tr.parts.at(-1); if (!p) return [0, 0]; const at = along(p, t); return [at.x, at.z] }
  const go = (tr: Track, t0: number, to: Point[], speed: number) => {
    const from = spot(tr, t0), last = tr.parts.at(-1); if (last && last.t1 > t0) last.t1 = Math.max(last.t0 + 1e-3, last.t1)
    const way = [from, ...to], length = span(way); tr.parts.push({ t0, t1: t0 + Math.max(.01, length / speed), way, length })
  }

  // ---- waiting: who stands where, and moving up when a lift has left
  type Event = { t: number; kind: 0 | 1 | 2; who: Track | null; floor: number; car: number }
  const events: Event[] = []
  for (const tr of tracks) { const p = tr.person!; if (p.board === 0 && p.at < 0) continue; events.push({ t: p.at, kind: 0, who: tr, floor: p.from, car: p.told }); if (Number.isFinite(p.board)) events.push({ t: p.board, kind: 1, who: tr, floor: p.from, car: p.told }) }
  run.legs.forEach((legs, car) => legs.forEach(l => { if (l.kind === 'close') events.push({ t: l.t0 + .4, kind: 2, who: null, floor: l.from, car }) }))
  events.sort((a, b) => a.t - b.t || a.kind - b.kind)
  const lines = new Map<string, { who: Track; rank: number }[]>(), told = run.rule === 'ask'
  const line = (floor: number, car: number) => { const key = floor + ':' + (told ? car : 0); let l = lines.get(key); if (!l) lines.set(key, l = []); return l }
  const place = (rank: number, tr: Track): Point => { const p = tr.person!; return p.from > 1 ? hallSpot(rank, tr.id) : told ? laneSpot(rank, p.told, tr.id) : lobbySpot(rank, tr.id) }
  for (const e of events) {
    const l = line(e.floor, e.car)
    if (e.kind === 0) {
      const tr = e.who!, rank = l.reduce((a, b) => Math.max(a, b.rank + 1), 0), to = place(rank, tr), side = dice(tr.id, 3) < .5 ? -1 : 1
      const way: Point[] = e.floor === 1 ? [[METRO.x, -1.6 - dice(tr.id, 4)], [-30.6, -1.5 - dice(tr.id, 4) * 1.6], ...(to[0] > -11 ? [[-11.9, -1.7 - dice(tr.id, 5) * 1.4] as Point, [-9.5, to[1] * .6 - .8] as Point] : []), to] : [...BEHIND.map(([x, z]): Point => [side * x, z]), to]
      const length = span(way), t0 = e.t - length / stroll
      tr.parts.push({ t0, t1: e.t, way, length }); tr.born = t0; l.push({ who: tr, rank })
    } else if (e.kind === 1) {
      const tr = e.who!, i = l.findIndex(x => x.who === tr); if (i >= 0) l.splice(i, 1)
    } else l.forEach((x, i) => { if (x.rank === i) return; x.rank = i; const to = place(i, x.who), t0 = e.t + dice(x.who.id, e.t | 0) * .5 * pace; if (t0 < x.who.person!.board - 1.5 * pace) go(x.who, t0, [to], 1.15 / pace) })
  }

  // ---- in, up, out
  const riding: (Track | null)[][] = run.legs.map(() => Array(INSIDE.length).fill(null)), moves: { t: number; in: boolean; tr: Track }[] = []
  for (const tr of tracks) { const p = tr.person!; if (Number.isFinite(p.board)) moves.push({ t: p.board, in: true, tr }); if (Number.isFinite(p.exit)) moves.push({ t: p.exit, in: false, tr }) }
  moves.sort((a, b) => a.t - b.t || Number(a.in) - Number(b.in))
  for (const { t, in: boards, tr } of moves) {
    const p = tr.person!, c = SHAFTS[p.car], slots = riding[p.car]
    if (boards) {
      const k = Math.max(0, slots.indexOf(null)); slots[k] = tr; tr.inside = [INSIDE[k][0] + (dice(tr.id, 6) - .5) * .12, INSIDE[k][1]]
      const at: Point = [c + tr.inside[0], tr.inside[1]]
      if (p.at < 0 && p.board === 0) { tr.parts.push({ t0: -1, t1: 0, way: [at, at], length: 0 }); tr.born = -1e9; continue }
      const door: Point = [c + (dice(tr.id, 7) - .5) * .5, DOOR], here = end(tr), reach = Math.hypot(door[0] - here[0], door[1] - here[1])
      const enters = t - .4, t0 = Math.max(p.at, enters - reach / brisk), first = tr.parts[0]
      // Someone who comes while the doors are open walks straight in.
      if (tr.parts.length === 1 && enters - reach / brisk < p.at) { first.way = [...first.way.slice(0, -1), door]; first.length = span(first.way); first.t1 = enters; first.t0 = tr.born = enters - first.length / stroll }
      else { const now = spot(tr, t0); tr.parts.push({ t0, t1: enters, way: [now, door], length: span([now, door]) }) }
      // Inside before the doors have closed, however fast the morning runs.
      const deep = span([door, at]); tr.parts.push({ t0: enters, t1: enters + Math.min(deep / brisk, 2.6), way: [door, at], length: deep })
      continue
    }
    slots[slots.indexOf(tr)] = null
    const door: Point = [c + (dice(tr.id, 8) - .5) * .5, DOOR + .2], side = dice(tr.id, 9) < .5 ? -1 : 1, inner = tr.inside[0] + c === end(tr)[0] ? end(tr) : [c + tr.inside[0], tr.inside[1]] as Point, deep = span([inner, door]), leave = Math.min(deep / brisk, 1.6), t0 = t + leave * .5
    tr.parts.push({ t0: t - leave * .5, t1: t0, way: [inner, door], length: deep })
    if (p.to === 1) { const z = -.9 - dice(tr.id, 4) * .8; go(tr, t0, [[c - .4, -1.6], [-9.5, z], [-12, -1.6], [-30.4, z], [METRO.x, -2]], stroll); tr.gone = tr.parts.at(-1)!.t1; continue }
    const list = free[p.to - 1], sit = list.pop() ?? null
    if (sit) { tr.sit = sit; const s = Math.sign(sit.x), front = sit.z > -2.5; go(tr, t0, [[c + s * .5, -2.3], [s * 5.4, front ? -.75 : -2.75], [sit.x + sit.face * .1 + (sit.face ? 0 : .1), sit.z + (sit.face ? .62 : .35)], [sit.x, sit.z]], stroll) }
    else { go(tr, t0, [[c + side * .5, -2.2], ...BEHIND.map(([x, z]): Point => [side * x, z]).reverse()], stroll); tr.gone = tr.parts.at(-1)!.t1 }
  }
  return [...early, ...tracks]
}

function along(p: Part, t: number) {
  const u = Math.min(1, Math.max(0, (t - p.t0) / (p.t1 - p.t0))); let left = u * p.length
  for (let i = 1; i < p.way.length; i++) {
    const a = p.way[i - 1], b = p.way[i], d = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (left <= d || i === p.way.length - 1) { const k = d ? Math.min(1, left / d) : 1; return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: d > .02 ? Math.atan2(b[0] - a[0], b[1] - a[1]) : NaN, moving: u > 0 && u < 1 && p.length > .02 } }
    left -= d
  }
  return { x: p.way[0][0], z: p.way[0][1], yaw: NaN, moving: false }
}

/** 0 = just came, 1 = has waited far too long. Shown as colour on the clothes. */
export const heatOf = (wait: number) => smooth(18, 95, wait)

/** Where this person is at `t`, or null when out of the picture. */
export function act(tr: Track, t: number, pace: number, carY: (car: number) => number, late?: Run['late']): Actor | null {
  if (t < tr.born || t > tr.gone) return null
  const p = tr.person, alpha = Math.min(1, (t - tr.born) / (.4 * pace), (tr.gone - t) / (.4 * pace))
  if (!p) return { track: tr, x: tr.sit!.x, y: LEVELS[tr.sit!.f], z: tr.sit!.z, yaw: tr.sit!.face * Math.PI / 2, moving: 0, clip: 'sit', heat: 0, alpha: 1, seated: true, riding: -1 }
  let i = tr.parts.length - 1; while (i > 0 && tr.parts[i].t0 > t) i--
  const at = along(tr.parts[i], t), rides = t >= p.board && t < p.exit, wait = Math.max(0, Math.min(t, p.board) - p.at)
  const y = rides ? carY(p.car) : t < p.board ? LEVELS[p.from - 1] : LEVELS[p.to - 1]
  const cool = t > p.board ? Math.exp(-(t - p.board) / 26) : 1, lost = late?.by.get(p.id) ?? 0
  const heat = Math.max(heatOf(wait) * cool, lost ? smooth(2, 13, lost) * smooth(late!.at - 3, late!.at + 5, t) * (t > p.exit ? Math.exp(-(t - p.exit) / 12) : 1) : 0)
  let yaw = at.yaw, clip: ClipName = 'walk'
  const seated = !!tr.sit && t >= tr.parts.at(-1)!.t1 && t > p.exit
  if (seated) { yaw = tr.sit!.face * Math.PI / 2; clip = 'sit' }
  else if (!at.moving) {
    const h = dice(tr.id, 11), g = dice(tr.id, 12)
    if (rides) { yaw = (h - .5) * .7; clip = g < .4 ? 'phone' : 'stand' }
    else { yaw = Math.PI + (h - .5) * (1.1 + wait * .012); clip = wait < 26 ? (g < .42 ? 'phone' : 'stand') : wait < 62 ? (g < .3 ? 'phone' : g < .6 ? 'look' : 'hips') : (g < .45 ? 'fidget' : g < .8 ? 'weary' : 'hips') }
  }
  return { track: tr, x: at.x, y, z: at.z, yaw, moving: at.moving && !seated ? 1 : 0, clip, heat, alpha, seated, riding: rides ? p.car : -1 }
}
