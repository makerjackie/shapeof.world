/** A text of up to 1,048,576 words. It starts as a slip of paper with the sentence on it, fills a sheet of 1,024 words,
 * and goes on over 1,024 such sheets. All of it is drawn to scale, so the longer the text, the further away you stand. */
import { clamp, HEAVY, INK, mix, RED, type Room, shape, sway, WHITE } from './ink'
import { random } from './layers'
import type { Scene } from './painter'
import { LONGEST, SHORTEST, type Told } from './state'

/** From the public configuration: the last 128 words are all looked at, and at most 512 places before them. */
export const NEAR = 128, FAR = 512, SHEET = 1024, LINE = 32, TOTAL = 2 ** LONGEST

/** Which places it picks is not known, so they are spread evenly by chance. The longer the text, the more of them move
 * further back. Each slot keeps a list of [length of the text, distance from the last word]. */
const slots: (readonly [from: number, back: number])[][] = (() => {
  const next = random(20260917), list: (readonly [number, number])[][] = Array.from({ length: FAR }, (_, i) => [[NEAR + i + 1, NEAR + i]])
  let n = NEAR + FAR
  while (n < TOTAL) {
    // Reservoir sampling, skipping ahead to the next one that gets in.
    n += Math.max(1, Math.ceil(Math.log(1 - next()) / Math.log(1 - FAR / n)))
    if (n < TOTAL) list[Math.floor(next() * FAR)].push([n + 1, n])
  }
  return list
})()
/** Distances back from the last word of the places it picks in a text of n words. */
export function picks(n: number): number[] {
  const out: number[] = []
  for (const slot of slots) {
    if (slot[0][0] > n) continue
    let i = slot.length - 1
    while (slot[i][0] > n) i--
    out.push(slot[i][1])
  }
  return out
}
export const looked = (n: number) => Math.min(n, NEAR + FAR)
/** Never shorter than the sentence itself. */
export const wordsAt = (long: number, sentence = 1) => Math.max(sentence, Math.round(2 ** long))

// In words: a word is 1 wide, a line 1.55 high. A sheet has a margin all round, and there is a little air between sheets.
const HIGH = 1.55, EDGE = 3.2, HEAD = 4.2, PAGE = { w: LINE + 2 * EDGE, h: SHEET / LINE * HIGH + 2 * HEAD }, STEP = { x: PAGE.w + 3, y: PAGE.h + 3 }
/** Steps of the camera in one doubling, how many it is ahead, and the room under the wall for one line of writing. */
const FINE = 16, AHEAD = 12, NAME = 26
const side = (n: number) => clamp(.55 + .09 * n, .6, EDGE), foot = (lines: number) => clamp(.72 + .14 * (lines - 1), .72, HEAD + HIGH / 2)

/** Sheets are hung so that the wall keeps its shape as it grows: beside, above, beside, above. Where there is a lot of
 * width, two beside each other come first. */
export function wall(sheet: number, wide: boolean) {
  let x = 0, y = 0, i = 0, j = 0
  for (let bit = 0; bit < 10; bit++) if (wide ? bit && !(bit % 2) : bit % 2) y |= (sheet >> bit & 1) << j++; else x |= (sheet >> bit & 1) << i++
  return [x, y] as const
}

export function far(on: { length(long: number): void; rest(long: number): void }): Scene {
  let told: Told, still = false, at = SHORTEST, goal = SHORTEST, memo = '', wide = true, run: { from: number; since: number } | null = null
  let looks: { n: number; list: number[] } = { n: -1, list: [] }, shown = NaN, views: { s: number; x: number; y: number }[] = [], cells: (readonly [number, number])[] = [], span: (readonly [number, number])[] = []
  const plates = new Map<string, HTMLCanvasElement>()

  /** Where the word lies that is `back` words before the last one, counted from the last one. */
  const spot = (back: number) => {
    const sheet = Math.floor(back / SHEET), i = back % SHEET, [cx, cy] = cells[sheet]
    return { x: -cx * STEP.x - i % LINE, y: -cy * STEP.y - Math.floor(i / LINE) * HIGH }
  }
  /** What the text covers, as distances from its last word. */
  function reach(n: number) {
    if (n <= SHEET) { const lines = Math.ceil(n / LINE), e = side(n), f = foot(lines); return { l: Math.min(n, LINE) - .5 + e, r: .5 + e, u: (lines - 1) * HIGH + f, d: f } }
    const [x, y] = span[Math.ceil(n / SHEET) - 1]
    return { l: x * STEP.x + LINE - .5 + EDGE, r: .5 + EDGE, u: y * STEP.y + (SHEET / LINE - 1) * HIGH + HIGH / 2 + HEAD, d: HIGH / 2 + HEAD }
  }
  /** Where to stand for each length of text, in steps of a sixteenth of a doubling. A new sheet needs its room at once, so
   * the view moves back ahead of time: each one is the mean of what the next three quarters of a doubling call for.
   * No view in that mean is closer than the first, so whatever is on the wall is always wholly in the room. */
  function measure(r: Room) {
    wide = r.w / r.h > 1.25
    cells = Array.from({ length: SHEET }, (_, i) => wall(i, wide))
    let s = Infinity, x = 0, y = 0
    span = cells.map(c => [x = Math.max(x, c[0]), y = Math.max(y, c[1])])
    const high = r.h - NAME, need = Array.from({ length: LONGEST * FINE + 1 }, (_, i) => {
      const n = wordsAt(i / FINE, told.words.length), { l, r: right, u, d } = reach(n)
      s = Math.min(s, r.w / (l + right), high * (n <= LINE ? .56 : .92) / (u + d))
      return { s: Math.log(s), x: r.x + r.w / 2 + (l - right) * s / 2, y: r.y + high - (high - (u + d) * s) * .34 - d * s }
    })
    views = need.map((_, i) => {
      const sum = { s: 0, x: 0, y: 0 }
      for (let k = 0; k <= AHEAD; k++) { const v = need[Math.min(need.length - 1, i + k)]; sum.s += v.s; sum.x += v.x; sum.y += v.y }
      return { s: sum.s / (AHEAD + 1), x: sum.x / (AHEAD + 1), y: sum.y / (AHEAD + 1) }
    })
  }
  /** Lines of words as grey strokes, each sheet a little different. Drawn once for each size. */
  function plate(kind: number, px: number) {
    const size = 2 ** Math.ceil(Math.log2(Math.max(12, px))), key = kind + '/' + size, old = plates.get(key)
    if (old) return old
    const c = document.createElement('canvas'), k = size / PAGE.w, g = c.getContext('2d')!, next = random(kind * 71 + 9)
    c.width = size; c.height = Math.round(PAGE.h * k)
    g.fillStyle = WHITE; g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#b4babd'
    for (let l = 0; l < SHEET / LINE; l++) for (let w = 0; w < LINE; w++) { const long = .5 + .4 * next(); g.fillRect((EDGE + w + .05) * k, (HEAD + (l + .32) * HIGH) * k, long * k, HIGH * .36 * k) }
    g.strokeStyle = INK; g.lineWidth = Math.max(.6, size * .006); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, c.width - g.lineWidth, c.height - g.lineWidth)
    plates.set(key, c)
    return c
  }
  /** Every word has a length of its own. */
  const long = (back: number) => .5 + .4 * ((back * 9301 + 49297) % 233 / 233)

  return {
    set(next, p, reduced) { if (told !== next) memo = ''; told = next; still = reduced; if (!run && Math.abs(p.long - goal) > 1e-4) goal = p.long; if (reduced) at = goal },
    play() { if (still) { at = goal = LONGEST; on.rest(LONGEST); return } run = { from: at, since: 0 }; goal = LONGEST },
    draw(g, r, now, dt) {
      const key = [r.x, r.y, r.w, r.h].join()
      if (key !== memo) { memo = key; measure(r) }
      let moving = false
      if (run) {
        run.since ||= now
        const t = (now - run.since) / 6800
        at = mix(run.from, LONGEST, .3 * clamp(t) + .7 * sway(t)); moving = t < 1
        if (!moving) { run = null; at = LONGEST; on.rest(LONGEST) }
      } else { at = still ? goal : at + (goal - at) * (1 - Math.exp(-dt * 14)); if (Math.abs(at - goal) < .002) at = goal; else moving = true }
      if (at !== shown) { shown = at; on.length(at) }

      const sentence = told.words.length, n = wordsAt(at, sentence), i = Math.min(LONGEST * FINE - 1, Math.floor(at * FINE)), a = views[i], b = views[i + 1], t = at * FINE - i
      const S = Math.exp(mix(a.s, b.s, t)), ax = mix(a.x, b.x, t), ay = mix(a.y, b.y, t), dpr = g.getTransform().a
      const own = S > 15, tall = S < 24 ? S * .558 : 13.4 + (S - 24) * .05, stage = g.canvas.width / dpr, deep = g.canvas.height / dpr
      const sheets = Math.ceil(n / SHEET), w = PAGE.w * S, h = PAGE.h * S
      const bar = (back: number, least = 0) => {
        const p = spot(back), x = ax + (p.x - .45) * S, y = ay + p.y * S - Math.max(tall, least) / 2, wideness = Math.max(long(back) * S, least)
        if (x > stage || y > deep || x + wideness < 0 || y + tall < 0) return
        if (S > 9) { g.beginPath(); g.roundRect(x, y, wideness, tall, Math.min(tall / 2, S * .1)); g.fill() } else g.fillRect(x, y, wideness, Math.max(tall, least))
      }

      if (sheets === 1) {
        // One sheet, no larger than what is written on it.
        const e = reach(n), paper = shape([[ax - e.l * S, ay - e.u * S], [ax + e.r * S, ay - e.u * S], [ax + e.r * S, ay + e.d * S], [ax - e.l * S, ay + e.d * S]], 7, 1)
        g.fillStyle = WHITE; g.fill(paper); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(paper)
        g.fillStyle = '#b4babd'
        for (let back = own ? sentence : 0; back < n; back++) bar(back)
      } else {
        // From afar a sheet is a patch of grey. Closer by, its lines come out.
        const near = clamp((w - 16) / 18)
        for (let s = sheets - 1; s >= 0; s--) {
          const [cx, cy] = cells[s], x = ax + (.5 + EDGE - PAGE.w - cx * STEP.x) * S, y = ay + (HIGH / 2 + HEAD - PAGE.h - cy * STEP.y) * S
          if (near < 1) { g.fillStyle = '#dde0e1'; g.fillRect(x, y, w, h) }
          if (near > 0) { g.globalAlpha = near; g.drawImage(plate(s * 7 % 5, w * dpr), x, y, w, h); g.globalAlpha = 1 }
          // The first sheet is only written from where the text begins.
          if (s === sheets - 1 && n % SHEET) {
            const gone = SHEET - n % SHEET, lines = Math.floor(gone / LINE)
            g.fillStyle = WHITE
            g.fillRect(x + S * EDGE * .5, y + S * HEAD * .6, w - S * EDGE, S * (HEAD * .4 + lines * HIGH)); g.fillRect(x + S * EDGE * .5, y + S * (HEAD + lines * HIGH), S * (EDGE * .5 + gone % LINE), S * HIGH)
          }
        }
      }

      // Everything it looks at is red.
      if (looks.n !== n) looks = { n, list: picks(n) }
      const near = Math.min(n, NEAR), many = near + looks.list.length
      g.fillStyle = RED
      for (let back = own ? sentence : 0; back < near; back++) bar(back, 1.8)
      looks.list.forEach(back => bar(back, 2.1))

      // Lines of sight. The more there are, the thinner each one. None of them rises above the room it has.
      const from = { x: ax, y: ay - (own ? S * .3 : 2) }
      const sight = (back: number, thick: number) => {
        const p = spot(back), x = ax + p.x * S, y = ay + p.y * S - (own ? back < sentence ? S * .3 : tall * .7 : 0), across = from.x - x, high = Math.min(from.y, y)
        const up = Math.min(Math.max(5, (high - r.y) / .75), 14 + Math.abs(across) * .3)
        g.lineWidth = thick
        g.beginPath(); g.moveTo(from.x, from.y); g.bezierCurveTo(from.x - across * .1, high - up, x + across * .14, high - up, x, y); g.stroke()
      }
      g.strokeStyle = RED; g.lineCap = 'round'
      if (own) for (let k = 1; k < sentence; k++) sight(k, 1.2 + told.gaze[sentence - 1 - k] * S * .13)
      g.globalAlpha = clamp(8 / Math.sqrt(many) - .1, .2, .85)
      if (n > sentence) {
        const some = Math.max(1, Math.floor(near / 40))
        for (let back = own ? sentence : 1; back < near; back += some) sight(back, S > 20 ? 1.4 : .7)
        looks.list.forEach(back => sight(back, .75))
      }
      g.globalAlpha = 1

      // The last 128, which are all red, by name.
      const named = clamp((at - 9.4) * 2.5)
      if (named > 0) {
        const name = told.lang === 'zh' ? '最近 ' + NEAR + ' 个词，全看' : 'the last ' + NEAR + ' words, all of them', foot = ay + (HIGH / 2 + HEAD) * S, x = ax - (LINE / 2 - .5) * S
        g.globalAlpha = named; g.font = '640 13px system-ui, "PingFang SC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
        g.lineWidth = 1; g.beginPath(); g.moveTo(x, ay + HIGH * .5 * S + 2); g.lineTo(x, foot + 7); g.stroke()
        g.fillStyle = RED; g.fillText(name, Math.min(x, ax + (.5 + EDGE) * S - g.measureText(name).width / 2), foot + 20); g.globalAlpha = 1
      }

      // The words of the sentence, as long as they can be read.
      if (own) {
        g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.font = `900 100px ${HEAVY}`
        const size = Math.min(S * .62, ...told.words.map(word => S * .94 / (g.measureText(word).width / 100)))
        g.font = `900 ${size}px ${HEAVY}`
        told.words.forEach((word, k) => { const p = spot(sentence - 1 - k); g.fillStyle = k === sentence - 1 ? RED : INK; g.fillText(word, ax + p.x * S, ay + p.y * S + size * .36) })
      } else { g.fillStyle = RED; g.beginPath(); g.arc(ax, ay, 3.4, 0, 7); g.fill() }
      return moving
    },
  }
}
