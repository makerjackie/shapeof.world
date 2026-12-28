/** The whole vocabulary on one page, a dot for each of its 129,280 entries, and a glass to read them with.
 * Chinese at the top, then Latin letters, then all the rest; within each, by number. */
import { clamp, hand, HEAVY, INK, mix, PAPER, RED, type Room, settle, sway, WHITE } from './ink'
import type { Scene } from './painter'
import type { Told } from './state'
import { HAN, kinds, LATIN, readable, SIZE } from './vocab'

export interface Entry { id: number; text: string }
let list: Entry[] | undefined, sorts: Uint8Array | undefined, near: Entry[][] | undefined, order: Int32Array | undefined, places: Int32Array | undefined
/** The entries that can be read, by number. */
export const words = () => list ??= (() => {
  let id = 0
  return readable.split(' ').map(part => { const cut = part.search(/[_~]/); id += parseInt(part.slice(0, cut), 16); return { id, text: part.slice(cut + 1) } })
})()
export const sort = (id: number) => { sorts ??= Uint8Array.from(atob(kinds), c => c.charCodeAt(0)); return sorts[id >> 2] >> (id & 3) * 2 & 3 }
/** The closest entry of the same kind that can be read. */
export function nearest(id: number) {
  near ??= words().reduce((out, w) => { out[sort(w.id)].push(w); return out }, [[], [], []] as Entry[][])
  const all = near[sort(id)]
  let lo = 0, hi = all.length - 1
  while (hi - lo > 1) { const m = lo + hi >> 1; if (all[m].id <= id) lo = m; else hi = m }
  return Math.abs(id - all[lo].id) <= Math.abs(all[hi].id - id) ? all[lo] : all[hi]
}
/** Which kind lies where on the page: Chinese, Latin, the rest. */
const BANDS = [{ kind: 2, count: HAN, zh: '中文', en: 'Chinese' }, { kind: 1, count: LATIN, zh: '拉丁字母', en: 'Latin letters' }, { kind: 0, count: SIZE - HAN - LATIN, zh: '别的文字、数字和符号', en: 'Other scripts, numbers, signs' }] as const
/** The entry at each place on the page. */
export function arranged() {
  if (order) return order
  order = new Int32Array(SIZE); places = new Int32Array(SIZE)
  const at = [HAN + LATIN, HAN, 0]
  for (let id = 0; id < SIZE; id++) { const k = at[sort(id)]++; order[k] = id; places[id] = k }
  return order
}
const SHADES = ['#c3c8cb', '#8b9298', INK]

export function pick(on: { read(word: Entry): void }): Scene {
  let told: Told, still = false, memo = '', board: HTMLCanvasElement | null = null, chosen = false, bloom = 0
  let glass = { x: 0, y: 0 }, held: { x: number; y: number } | null = null, target: { x: number; y: number } | null = null, word: Entry = { id: -1, text: '' }
  let trip: { from: { x: number; y: number }; id: number; since: number } | null = null, placed = false
  const g0 = { x: 0, y: 0, w: 0, h: 0, cols: 1, d: 2, R: 90, gap: 9, bands: [] as { from: number; count: number; y: number; rows: number }[] }

  const spot = (id: number) => {
    arranged()
    const k = places![id], b = g0.bands.find(b => k < b.from + b.count)!, i = k - b.from
    return { x: g0.x + (i % g0.cols + .5) * g0.d, y: b.y + (Math.floor(i / g0.cols) + .5) * g0.d }
  }
  const under = (x: number, y: number) => {
    const b = g0.bands.find(b => y < b.y + b.rows * g0.d + g0.gap / 2) ?? g0.bands[2]
    const i = clamp(Math.floor((y - b.y) / g0.d), 0, b.rows - 1) * g0.cols + clamp(Math.floor((x - g0.x) / g0.d), 0, g0.cols - 1)
    return arranged()[b.from + Math.min(i, b.count - 1)]
  }
  function measure(r: Room, dpr: number) {
    // As large as fits, on whole pixels, so the dots stay even.
    const gap = Math.round(9 * dpr), rows = (step: number) => { const cols = Math.floor(r.w * dpr / step); return BANDS.map(b => Math.ceil(b.count / cols)) }
    const high = (step: number) => rows(step).reduce((a, b) => a + b, 0) * step + 2 * gap
    let step = 1
    while (high(step + 1) <= r.h * dpr) step++
    const cols = Math.floor(r.w * dpr / step), d = step / dpr, h = high(step) / dpr
    Object.assign(g0, { cols, d, gap: gap / dpr, x: Math.round((r.x + (r.w - cols * d) / 2) * dpr) / dpr, y: Math.round((r.y + (r.h - h) / 2) * dpr) / dpr, w: cols * d, h, R: clamp(Math.min(r.w, r.h) * .23, 58, 104) })
    let y = g0.y, from = 0
    g0.bands = rows(step).map((n, i) => { const b = { from, count: BANDS[i].count, y, rows: n }; from += b.count; y += n * d + g0.gap; return b })
    board = document.createElement('canvas'); board.width = cols * step; board.height = high(step)
    const g = board.getContext('2d')!, size = Math.max(1, Math.round(step * .62))
    g0.bands.forEach((b, i) => {
      const top = Math.round((b.y - g0.y) * dpr)
      g.fillStyle = step === 1 ? ['#5d6266', '#b3b8bc', '#dcdfe0'][i] : SHADES[BANDS[i].kind]
      for (let k = 0; k < b.count; k++) g.fillRect(k % cols * step, top + Math.floor(k / cols) * step, size, size)
    })
  }
  const look = (x: number, y: number) => {
    const found = nearest(under(x, y))
    if (found.id !== word.id) { word = found; on.read(found) }
  }
  const inside = (x: number, y: number) => ({ x: clamp(x, g0.x, g0.x + g0.w), y: clamp(y, g0.y, g0.y + g0.h) })

  return {
    set(next, p, reduced) {
      if (told && told !== next) placed = false
      told = next; still = reduced
      if (p.picked !== chosen) { chosen = p.picked; if (!chosen) { bloom = 0; placed = false } else if (!trip) placed = false }
    },
    play() { trip = { from: { ...glass }, id: told.next.id, since: 0 }; held = null },
    grab(x, y) {
      trip = null
      // Taken by the rim or the middle, it moves with the hand. Pressed elsewhere, it comes, and stays a little above the finger.
      held = Math.hypot(x - glass.x, y - glass.y) < g0.R * 1.4 ? { x: glass.x - x, y: glass.y - y } : { x: 0, y: -g0.R * .35 }
      target = inside(x + held.x, y + held.y)
      return true
    },
    drag(x, y) { if (held) target = inside(x + held.x, y + held.y) },
    drop() { held = null },
    nudge(by, big) {
      arranged()
      const all = words().slice().sort((a, b) => places![a.id] - places![b.id]), i = all.findIndex(w => w.id === word.id), to = all[clamp(i + by * (big ? 100 : 1), 0, all.length - 1)]
      trip = null; target = spot(to.id); word = to; on.read(to)
    },
    draw(g, r, now, dt) {
      const dpr = g.getTransform().a, key = [r.x, r.y, r.w, r.h, dpr].join()
      if (key !== memo) { memo = key; measure(r, dpr); placed = false }
      if (!placed) { placed = true; const id = chosen ? told.next.id : told.own; glass = spot(id); target = null; word = nearest(id); on.read(word); if (chosen) bloom = 1 }
      let moving = false
      if (trip) {
        trip.since ||= now
        const t = still ? 1 : (now - trip.since) / 2400, end = spot(trip.id), a = sway((t - .3) / .7)
        bloom = settle(t / .4)
        // It swings out on the way.
        glass = { x: mix(trip.from.x, end.x, a), y: mix(trip.from.y, end.y, a) + Math.sin(a * Math.PI) * g0.h * .16 }
        look(glass.x, glass.y); moving = t < 1
        if (!moving) { word = { id: trip.id, text: told.next.text }; on.read(word); trip = null; chosen = true }
      } else if (target) {
        const a = still ? 1 : 1 - Math.exp(-dt * 20)
        glass = { x: mix(glass.x, target.x, a), y: mix(glass.y, target.y, a) }
        if (Math.hypot(glass.x - target.x, glass.y - target.y) > .3) moving = true
        if (held) look(glass.x, glass.y); else if (!moving) target = null
      }
      g.imageSmoothingEnabled = false; g.drawImage(board!, g0.x, g0.y, g0.w, g0.h); g.imageSmoothingEnabled = true

      // What each part of the page holds.
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '600 14px system-ui, "PingFang SC", sans-serif'
      g0.bands.forEach((b, i) => {
        const name = BANDS[i][told.lang] + '  ' + b.count.toLocaleString('en-US'), wide = g.measureText(name).width
        if (b.rows * g0.d < 26) return
        g.fillStyle = PAPER; g.fillRect(g0.x - 1, b.y - 1, wide + 15, 25); g.fillStyle = INK; g.fillText(name, g0.x + 2, b.y + 11)
      })

      // The words of the little model, as large as it finds them likely.
      if (bloom > 0) told.reading.next.forEach(n => { const p = spot(n.id), size = Math.sqrt(n.p) * g0.R * .42 * bloom; if (size < .6) return; g.globalAlpha = .9; g.fillStyle = RED; g.beginPath(); g.arc(p.x, p.y, size, 0, 7); g.fill(); g.globalAlpha = 1 })
      const own = spot(told.own)
      g.fillStyle = RED; g.beginPath(); g.arc(own.x, own.y, 3.2, 0, 7); g.fill()

      // The glass. It stays on the page, over the dot it shows.
      const { R } = g0, gx = clamp(glass.x, g0.x + R * .4, g0.x + g0.w - R * .4), gy = clamp(glass.y, g0.y + R * .8, g0.y + g0.h - R * .4)
      const low = gy + R * 1.5 > g0.y + g0.h, turn = low ? -.72 : .72, flip = gx + R * 1.8 > r.x + r.w ? -1 : 1, cx = Math.cos(turn) * flip, cy = Math.sin(turn)
      g.lineCap = 'round'; g.strokeStyle = PAPER; g.lineWidth = R * .15 + 5
      const handle = () => { g.beginPath(); g.moveTo(gx + cx * R * 1.12, gy + cy * R * 1.12); g.lineTo(gx + cx * R * 1.86, gy + cy * R * 1.86); g.stroke() }
      handle(); g.strokeStyle = INK; g.lineWidth = R * .15; handle()
      g.fillStyle = WHITE; g.beginPath(); g.arc(gx, gy, R, 0, 7); g.fill()
      g.save(); g.beginPath(); g.arc(gx, gy, R, 0, 7); g.clip()
      const big = R * .17, shade = SHADES[sort(word.id)]
      for (let row = -6; row <= 6; row++) for (let col = -6; col <= 6; col++) {
        const x = gx + col * big, y = gy + row * big, off = Math.hypot(x - gx, (y - gy) * 1.5) / R
        g.globalAlpha = clamp(off * 1.5 - .62, 0, .8); if (g.globalAlpha < .02) continue
        g.fillStyle = shade; g.beginPath(); g.arc(x, y, big * .27, 0, 7); g.fill()
      }
      g.globalAlpha = 1
      const { text } = word, red = word.id === told.own || (chosen && word.id === told.next.id)
      g.font = `900 100px ${HEAVY}`
      const size = Math.min(R * .62, R * 1.56 / (g.measureText(text).width / 100))
      g.font = `900 ${size}px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
      g.strokeStyle = WHITE; g.lineWidth = R * .12; g.lineJoin = 'round'; g.strokeText(text, gx, gy + size * .3)
      g.fillStyle = red ? RED : INK; g.fillText(text, gx, gy + size * .3)
      g.font = `640 ${Math.max(12, R * .18)}px system-ui, sans-serif`; g.lineWidth = R * .1; g.strokeText(String(word.id), gx, gy + size * .3 + R * .28); g.fillText(String(word.id), gx, gy + size * .3 + R * .28)
      g.restore()
      const rim = new Path2D(), n = 40, wob = (i: number) => R + Math.sin(i % n * 2.4) * .5
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; hand(rim, [gx + Math.cos(a) * wob(i), gy + Math.sin(a) * wob(i)], [gx + Math.cos(b) * wob(i + 1), gy + Math.sin(b) * wob(i + 1)], i, 0, i === 0) }
      rim.closePath()
      g.strokeStyle = INK; g.lineWidth = Math.max(4, R * .062); g.stroke(rim)
      return moving || !!held
    },
  }
}
