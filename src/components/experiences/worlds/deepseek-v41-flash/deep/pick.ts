/** The whole vocabulary on one page, set in type too small to read: a stroke for each of its 129,280 entries, as long as
 * the entry is, and a glass to read them with. Chinese first, then Latin letters, then all the rest; within each, by number. */
import { clamp, HEAVY, INK, mix, RED, type Room, settle, shape, sway, WHITE } from './ink'
import type { Scene } from './painter'
import type { Told } from './state'
import { HAN, kinds, LATIN, lengths, readable, SIZE } from './vocab'

export interface Entry { id: number; text: string }
const unpack = (packed: string) => Uint8Array.from(atob(packed), c => c.charCodeAt(0))
let list: Entry[] | undefined, sorts: Uint8Array | undefined, spans: Uint8Array | undefined, near: Entry[][] | undefined, order: Int32Array | undefined, places: Int32Array | undefined
/** The entries that can be read, by number. */
export const words = () => list ??= (() => {
  let id = 0
  return readable.split(' ').map(part => { const cut = part.search(/[_~]/); id += parseInt(part.slice(0, cut), 16); return { id, text: part.slice(cut + 1) } })
})()
export const sort = (id: number) => { sorts ??= unpack(kinds); return sorts[id >> 2] >> (id & 3) * 2 & 3 }
/** How long it is written, in four steps. */
export const span = (id: number) => { spans ??= unpack(lengths); return spans[id >> 2] >> (id & 3) * 2 & 3 }
/** All that can be read of one kind, by number. */
const alike = (id: number) => (near ??= words().reduce((out, w) => { out[sort(w.id)].push(w); return out }, [[], [], []] as Entry[][]))[sort(id)]
/** The closest entry of the same kind that can be read. */
export function nearest(id: number) {
  const all = alike(id)
  let lo = 0, hi = all.length - 1
  while (hi - lo > 1) { const m = lo + hi >> 1; if (all[m].id <= id) lo = m; else hi = m }
  return Math.abs(id - all[lo].id) <= Math.abs(all[hi].id - id) ? all[lo] : all[hi]
}
/** The entry at each place on the page. */
export function arranged() {
  if (order) return order
  order = new Int32Array(SIZE); places = new Int32Array(SIZE)
  const at = [HAN + LATIN, HAN, 0]
  for (let id = 0; id < SIZE; id++) { const k = at[sort(id)]++; order[k] = id; places[id] = k }
  return order
}

/** The three parts of the page. Set in type they are about as long as 2 to 5 to 1, so that is how many columns each one gets. */
const PARTS = [
  { kind: 2, from: 0, count: HAN, columns: 2, ink: '#24272a', zh: ['中文', '中文'], en: ['Chinese', 'Chinese'] },
  { kind: 1, from: HAN, count: LATIN, columns: 5, ink: '#646c72', zh: ['拉丁字母', '拉丁字母'], en: ['Latin letters', 'Latin letters'] },
  { kind: 0, from: HAN + LATIN, count: SIZE - HAN - LATIN, columns: 1, ink: '#8f979c', zh: ['别的文字、数字和符号', '其他'], en: ['Other scripts, numbers, signs', 'The rest'] },
] as const
/** Widths of the four steps of length, in the height of a Chinese character, and the space after each entry. */
const WIDTHS = [[.7, 1.3, 2, 3.2], [.9, 2.1, 3.5, 5.2], [1, 2, 3, 4.2]], SPACE = .62

/** Sets part of the page in lines `wide` across, with characters of size `em`. Gives the place each line starts with. */
export function lines(from: number, count: number, kind: number, wide: number, em: number, into?: Float32Array) {
  const all = arranged(), starts = [from]
  let x = 0
  for (let k = from; k < from + count; k++) {
    const w = WIDTHS[kind][span(all[k])] * em
    if (x + w > wide && x) { starts.push(k); x = 0 }
    if (into) into[k] = x
    x += w + SPACE * em
  }
  return starts
}

/** A column of one part, and the lines that stand in it. */
interface Cell { x: number; y: number; part: number; first: number; rows: number }
export function pick(on: { read(word: Entry): void }): Scene {
  let told: Told, still = false, memo = '', board: HTMLCanvasElement | null = null, sheet: Path2D | null = null, chosen = false, bloom = 0
  let glass = { x: 0, y: 0 }, held: { x: number; y: number } | null = null, target: { x: number; y: number } | null = null, word: Entry = { id: -1, text: '' }
  let trip: { from: { x: number; y: number }; id: number; since: number } | null = null, placed = false
  /** Everything here is in pixels of the page: a column is `wide` across, its lines are `line` apart. */
  const g0 = { x: 0, y: 0, w: 0, h: 0, R: 90, head: 24, wide: 1, line: 1, em: 1, q: 1, cells: [] as Cell[], starts: [] as number[][], heads: [] as { x: number; y: number; wide: number }[] }
  const xs = new Float32Array(SIZE)

  /** Which line of which part a place is in. */
  const lineOf = (part: number, k: number) => { const s = g0.starts[part]; let lo = 0, hi = s.length; while (hi - lo > 1) { const m = lo + hi >> 1; if (s[m] <= k) lo = m; else hi = m } return lo }
  const spot = (id: number) => {
    arranged()
    const k = places![id], part = PARTS.findIndex(p => k < p.from + p.count), l = lineOf(part, k), c = g0.cells.find(c => c.part === part && l < c.first + c.rows)!
    return { x: c.x + xs[k] + WIDTHS[PARTS[part].kind][span(id)] * g0.em / 2, y: c.y + (l - c.first + .4) * g0.line }
  }
  const under = (x: number, y: number) => {
    const off = (c: Cell) => Math.max(0, c.x - x, x - c.x - g0.wide) + Math.max(0, c.y - y, y - c.y - c.rows * g0.line)
    const c = g0.cells.reduce((a, b) => off(b) < off(a) ? b : a), s = g0.starts[c.part], part = PARTS[c.part]
    const l = clamp(c.first + clamp(Math.floor((y - c.y) / g0.line), 0, c.rows - 1), 0, s.length - 1)
    let k = s[l]
    const end = s[l + 1] ?? part.from + part.count
    while (k + 1 < end && xs[k + 1] <= x - c.x) k++
    return arranged()[k]
  }
  function measure(r: Room, dpr: number) {
    // Side by side where there is width, one above the other on a phone.
    const row = r.w / r.h > 1.6, small = Math.min(r.w, r.h) < 260, pad = small ? 9 : clamp(Math.min(r.w, r.h) * .045, 12, 20), head = small ? 19 : 25
    const x0 = Math.round(r.x + pad), y0 = Math.round(r.y + pad * .7), w = r.w - 2 * pad, gut = clamp(w * .012, 5, 14), apart = row ? gut * 2.2 : 8
    const own: number[] = PARTS.map(p => row ? p.columns : w > 560 ? 5 : 3), across = row ? own.reduce((a, b) => a + b) : own[0]
    const wide = (w - (row ? (across - 3) * gut + 2 * apart : (across - 1) * gut)) / across, high = r.h - pad * 1.7 - (row ? head : 3 * head + 2 * apart)
    // Drawn on whole pixels. Where an entry has fewer than nine of them, it is drawn twice as large and brought down.
    const each = across * wide * high * dpr * dpr / SIZE, q = dpr * (each < 9 ? 2 : 1), line = Math.max(2, Math.round(Math.sqrt(each * (each < 9 ? 4 : 1) / 1.5)))
    const edge = Math.floor(wide * q), most = Math.floor(high * q / line)
    /** How many lines the columns of each part get with type of size `em`. */
    const need = (em: number) => PARTS.map((p, i) => Math.ceil(lines(p.from, p.count, p.kind, edge, em).length / own[i]))
    let lo = .2, hi = 12
    // The largest type with which it all still fits.
    for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2, n = need(m); if ((row ? Math.max(...n) : n[0] + n[1] + n[2]) <= most) lo = m; else hi = m }
    const starts = PARTS.map(p => lines(p.from, p.count, p.kind, edge, lo, xs)), rows = need(lo), cells: Cell[] = [], heads: typeof g0.heads = []
    if (row) rows.fill(Math.max(...rows))
    let x = x0, y = y0
    PARTS.forEach((_, part) => {
      const all = own[part] * (wide + gut) - gut
      heads.push({ x, y, wide: all })
      for (let c = 0; c < own[part]; c++) cells.push({ part, first: c * rows[part], rows: rows[part], x: x + c * (wide + gut), y: y + head })
      if (row) x += all + apart; else y += head + rows[part] * line / q + apart
    })
    // Every column starts on a whole pixel, or its lines would blur.
    cells.forEach(c => { c.x = r.x + Math.round((c.x - r.x) * q) / q; c.y = r.y + Math.round((c.y - r.y) * q) / q })
    Object.assign(g0, { x: r.x, y: r.y, w: r.w, h: r.h, R: clamp(Math.min(r.w, r.h) * .24, 54, 108), head, wide, line: line / q, em: lo / q, q, cells, starts, heads })

    board = document.createElement('canvas'); board.width = Math.ceil(r.w * q); board.height = Math.ceil(r.h * q)
    const g = board.getContext('2d')!, image = g.createImageData(board.width, board.height), dots = new Uint32Array(image.data.buffer), W = board.width
    const thick = Math.max(1, Math.round(line * .56)), all = arranged()
    for (const c of cells) {
      const p = PARTS[c.part], s = starts[c.part], left = Math.round((c.x - r.x) * q), top = Math.round((c.y - r.y) * q)
      const [red, green, blue] = [1, 3, 5].map(i => parseInt(p.ink.slice(i, i + 2), 16)), ink = (255 << 24 | blue << 16 | green << 8 | red) >>> 0
      for (let l = c.first; l < Math.min(s.length, c.first + c.rows); l++) {
        const from = (top + (l - c.first) * line) * W + left
        for (let k = s[l], end = s[l + 1] ?? p.from + p.count; k < end; k++) {
          const a = Math.round(xs[k]), b = Math.min(edge, Math.max(a + 1, Math.round(xs[k] + WIDTHS[p.kind][span(all[k])] * lo)))
          for (let t = 0; t < thick; t++) dots.fill(ink, from + t * W + a, from + t * W + b)
        }
      }
    }
    g.putImageData(image, 0, 0)
    for (let k = 0; k < SIZE; k++) xs[k] /= q
    sheet = shape([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]], 11, 1)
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
      g.fillStyle = WHITE; g.fill(sheet!); g.drawImage(board!, Math.round(r.x * dpr) / dpr, Math.round(r.y * dpr) / dpr, board!.width / g0.q, board!.height / g0.q)
      g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(sheet!)

      // What each part of the page holds.
      const sans = 'system-ui, "PingFang SC", sans-serif', tiny = g0.head < 22 ? 12 : 14
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'
      g0.heads.forEach(({ x, y, wide }, i) => {
        const p = PARTS[i], count = p.count.toLocaleString('en-US'), room = (name: string) => { g.font = `640 ${tiny}px ${sans}`; return g.measureText(name).width + 8 }
        g.font = `450 ${tiny}px ${sans}`
        const last = g.measureText(count).width, name = room(p[told.lang][0]) + last <= wide ? p[told.lang][0] : p[told.lang][1], by = room(name)
        g.fillStyle = INK; g.fillText(name, x + Math.min(0, wide - by + 8), y + g0.head - 8)
        if (by + last <= wide) { g.font = `450 ${tiny}px ${sans}`; g.fillStyle = '#555b61'; g.fillText(count, x + by, y + g0.head - 8) }
      })

      // The glass never leaves the page. At an edge, the word it shows is off its middle.
      const { R } = g0, rim = R + 5, gx = clamp(glass.x, r.x + rim, r.x + r.w - rim), gy = clamp(glass.y, r.y + rim, r.y + r.h - rim)
      const free = (p: { x: number; y: number }, by = 1) => Math.hypot(p.x - gx, p.y - gy) > R * by
      const dot = (at: { x: number; y: number }, size: number, name: string) => {
        // A large dot near the edge of the page stays on the page.
        const p = { x: clamp(at.x, r.x + size + 4, r.x + r.w - size - 4), y: clamp(at.y, r.y + size + 4, r.y + r.h - size - 4) }
        g.fillStyle = RED; g.beginPath(); g.arc(p.x, p.y, size, 0, 7); g.fill()
        if (!name || !free(p, 1.35)) return
        g.font = `900 ${Math.max(15, R * .2)}px ${HEAVY}`; g.textBaseline = 'middle'
        const wide = g.measureText(name).width, left = p.x + size + 6 + wide > r.x + r.w - 6
        g.textAlign = left ? 'right' : 'left'; g.strokeStyle = WHITE; g.lineWidth = 6; g.lineJoin = 'round'
        const x = p.x + (size + 6) * (left ? -1 : 1); g.strokeText(name, x, p.y + 1); g.fillText(name, x, p.y + 1)
      }
      // The words of the little model, as large as it finds them likely. Before that, only the word the sentence ends with.
      if (bloom > 0) told.reading.next.forEach(n => { const p = spot(n.id), size = Math.sqrt(n.p) * R * .42 * bloom; if (size > .6 && free(p, n.id === word.id ? 1.5 : 1.07 + size / R)) dot(p, size, n.p > .03 && bloom === 1 ? nearest(n.id).text : '') })
      else { const own = spot(told.own); if (free(own)) dot(own, 3.2, nearest(told.own).text) }

      // The glass, and through it a few neighbours of the word in the middle. Its handle points to where there is room.
      const turn = gy > r.y + r.h / 2 ? -.72 : .72, flip = gx + R * 1.6 > r.x + r.w ? -1 : 1, cx = Math.cos(turn) * flip, cy = Math.sin(turn)
      g.lineCap = 'round'; g.strokeStyle = WHITE; g.lineWidth = R * .15 + 6
      const handle = () => { g.beginPath(); g.moveTo(gx + cx * R * 1.1, gy + cy * R * 1.1); g.lineTo(gx + cx * R * 1.78, gy + cy * R * 1.78); g.stroke() }
      handle(); g.beginPath(); g.arc(gx, gy, R + 5, 0, 7); g.fillStyle = WHITE; g.fill(); g.strokeStyle = INK; g.lineWidth = R * .15; handle()
      g.save(); g.beginPath(); g.arc(gx, gy, R, 0, 7); g.clip()
      const { text } = word, red = word.id === told.own || (chosen && word.id === told.next.id), all = alike(word.id), i = all.findIndex(w => w.id >= word.id), many = R > 76 ? 2 : 1
      g.font = `900 100px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
      const size = Math.min(R * .56, R * 1.6 / (g.measureText(text).width / 100))
      g.font = `900 ${size}px ${HEAVY}`; g.fillStyle = red ? RED : INK; g.fillText(text, gx, gy + size * .28)
      g.font = `640 ${Math.max(12, R * .16)}px ${sans}`; g.fillText(String(word.id), gx, gy + size * .28 + Math.max(13, R * .23))
      const beside = (some: Entry[], y: number) => {
        const line = some.map(w => w.text).join('   '), chord = 1.84 * Math.sqrt(R * R - Math.max(gy - y + R * .14, y - gy) ** 2)
        g.font = `900 100px ${HEAVY}`; g.font = `900 ${Math.min(Math.max(12, R * .17), chord / (g.measureText(line).width / 100))}px ${HEAVY}`; g.fillStyle = '#9aa1a6'; g.fillText(line, gx, y)
      }
      beside(all.slice(Math.max(0, i - many), i), gy - R * .5); beside(all.slice(i + 1, i + 1 + many), gy + R * .72)
      g.restore()
      // A ring drawn by hand is never quite round.
      g.beginPath()
      for (let a = 0; a <= 64; a++) { const t = a / 32 * Math.PI, far = R + Math.sin(t * 2 + .7) * .8 + Math.sin(t * 3) * .5; g.lineTo(gx + Math.cos(t) * far, gy + Math.sin(t) * far) }
      g.closePath(); g.strokeStyle = INK; g.lineWidth = Math.max(4, R * .062); g.lineJoin = 'round'; g.stroke()
      return moving || !!held
    },
  }
}
