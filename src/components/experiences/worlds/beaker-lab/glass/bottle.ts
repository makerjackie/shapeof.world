import type { BottleFrame, LabFrame } from '../frame'
import { type Pen, type View, across, clamp, down, glow, mix, noise, oval, ramp, rect, smooth, stroke } from './draw'

/** Local units: the glass is 200 wide, stands on y = 0 and measures 404 to the top of the stopper. */
export const BOTTLE = { width: 200, height: 404 }
const lip = { x: -50, y: -343 }
const held = 1.8 // radians from upright while it pours

/** Where the bottle is, from standing on the bench to held over the beaker. */
export function pose(b: BottleFrame) {
  const s = b.width / BOTTLE.width
  const u = smooth(0, 1, b.reach)
  const angle = held * smooth(.38, 1, b.reach)
  const c = Math.cos(held), n = Math.sin(held)
  const over = { x: b.target.x - (lip.x * c + lip.y * n) * s, y: b.target.y - (-lip.x * n + lip.y * c) * s }
  const lift = Math.sin(Math.PI * Math.min(1, b.reach * 1.15)) * b.height * .22
  return { x: mix(b.x, over.x, u), y: mix(b.base, over.y, u) - Math.max(0, lift), angle, s }
}

/** The pointer can take hold of the glass wherever it is just now. */
export function hitBottle(bottles: readonly BottleFrame[], p: { x: number; y: number }) {
  for (const b of bottles) {
    const pad = Math.max(6, 22 - b.width * .2)
    if (Math.abs(p.x - b.x) <= b.width / 2 + pad && p.y <= b.base + pad && p.y >= b.base - b.height - pad) return b
    if (b.reach < .3) continue
    const q = pose(b), dx = p.x - q.x, dy = p.y - q.y
    const u = dx * Math.cos(q.angle) - dy * Math.sin(q.angle), v = dx * Math.sin(q.angle) + dy * Math.cos(q.angle)
    if (Math.abs(u) < b.width * .7 && v < b.width * .25 && v > -b.height * 1.05) return b
  }
  return null
}

function outline(p: Pen, inset = 0) {
  const w = 100 - inset, n = 41 - inset
  p.beginPath()
  p.moveTo(-w + 16, -4 - inset)
  p.quadraticCurveTo(-w, -6 - inset, -w, -24 - inset)
  p.lineTo(-w, -226)
  p.bezierCurveTo(-w, -272 + inset, -n, -268 + inset, -n, -306)
  p.lineTo(-n, -345)
  p.lineTo(n, -345)
  p.lineTo(n, -306)
  p.bezierCurveTo(n, -268 + inset, w, -272 + inset, w, -226)
  p.lineTo(w, -24 - inset)
  p.quadraticCurveTo(w, -6 - inset, w - 16, -4 - inset)
  p.quadraticCurveTo(0, 13 - inset, -w + 16, -4 - inset)
  p.closePath()
}

/** A ground-glass stopper. Out of the neck it lies upside down beside its place, as it is taught. */
function stopper(p: Pen, x: number, y: number, s: number, flipped: boolean) {
  p.save()
  p.translate(x, y)
  p.scale(s, flipped ? -s : s)
  rect(p, -30, -8, 60, 30, across(p, -30, 30, [[0, '#dfe8de'], [.2, '#f7faf4'], [.5, '#b9c8ba'], [.82, '#e9efe5'], [1, '#93a797']]))
  p.beginPath()
  p.roundRect(-52, -42, 104, 36, 12)
  p.fillStyle = across(p, -52, 52, [[0, '#7f9685'], [.12, '#eef4ec'], [.3, '#b6c7b8'], [.62, '#d4dfd3'], [.86, '#fffdf2'], [1, '#8aa08f']])
  p.fill()
  oval(p, 0, -40, 48, 9, '#f3f7f0', '#ffffff', 2)
  p.restore()
}

/** Paper with the double blue frame of a school reagent label. */
function label(p: Pen, b: BottleFrame, s: number, locale: LabFrame['locale']) {
  const top = -210, bottom = -44, w = 86
  p.save()
  p.beginPath()
  p.moveTo(-w, top)
  p.quadraticCurveTo(0, top + 13, w, top)
  p.lineTo(w, bottom)
  p.quadraticCurveTo(0, bottom + 15, -w, bottom)
  p.closePath()
  p.fillStyle = across(p, -w, w, [[0, '#d9d4c2'], [.16, '#f3efe1'], [.6, '#fffcf1'], [.9, '#fbf6e6'], [1, '#dcd6c3']])
  p.fill()
  const frame = (inset: number, width: number) => {
    p.beginPath()
    p.moveTo(-w + inset, top + inset + 1)
    p.quadraticCurveTo(0, top + inset + 14, w - inset, top + inset + 1)
    p.lineTo(w - inset, bottom - inset)
    p.quadraticCurveTo(0, bottom - inset + 15, -w + inset, bottom - inset)
    p.closePath()
    stroke(p, '#24508f', width)
  }
  frame(7, Math.max(3.2, .9 / s))
  if (s > .36) frame(14, 1.4)
  p.fillStyle = '#1c2f45'
  p.textAlign = 'center'
  p.textBaseline = 'middle'
  const room = 2 * w - (s > .36 ? 44 : 26) // clear of the inner line
  const write = (text: string, y: number, size: number, weight: number, family: string) => {
    p.font = weight + ' ' + size + 'px ' + family
    p.fillText(text, 0, y)
  }
  /** One size for all the lines of a name, so that the longest just fits. */
  const fitted = (texts: string[], size: number, weight: number, family: string) => {
    p.font = weight + ' ' + size + 'px ' + family
    return size * Math.min(1, room / Math.max(...texts.map(text => p.measureText(text).width)))
  }
  const px = (n: number) => n / s // a size on screen, in local units
  const serif = '"Songti SC", "Noto Serif SC", Georgia, serif', sans = '"Helvetica Neue", Arial, sans-serif'
  const lines = locale === 'zh' ? [b.name] : b.name.split(' ')
  const family = locale === 'zh' ? serif : sans
  const size = fitted(lines, Math.max(locale === 'zh' ? 44 : 33, px(12.5)), 700, family)
  const formula = fitted([b.formula], Math.max(29, px(12)), 500, sans)
  const both = lines.length * size * 1.12 + formula * 1.25 < bottom - top - 30
  const tall = lines.length * size * 1.12 + (both ? formula * 1.25 : 0)
  let y = (top + bottom) / 2 + 8 - tall / 2 + size * .56
  for (const line of lines) { write(line, y, size, 700, family); y += size * 1.12 }
  if (both) write(b.formula, y + formula * .06, formula, 500, sans)
  p.restore()
}

function glass(p: Pen, amber: boolean) {
  outline(p)
  p.fillStyle = amber
    ? across(p, -100, 100, [[0, '#2c1206f2'], [.08, '#8a4312e6'], [.2, '#5d2708ea'], [.55, '#7a3a10e0'], [.86, '#c4702ae0'], [1, '#33150786']])
    : across(p, -100, 100, [[0, '#e9f2e6b8'], [.07, '#6d8b7899'], [.16, '#dbe7da5c'], [.5, '#a9c0ae38'], [.84, '#f0f6ec66'], [.94, '#7f9b89a0'], [1, '#fffef0c4']])
  p.fill()
}

function shine(p: Pen, amber: boolean) {
  outline(p)
  stroke(p, amber ? '#2a1005a8' : '#567562a0', 3)
  outline(p, 4)
  stroke(p, across(p, -100, 100, [[0, '#ffffffd0'], [.3, '#ffffff30'], [.7, '#ffffff20'], [1, '#fffdeee6']]), 2.4)
  // The window again, small, on the shoulder.
  p.save()
  p.transform(1, .22, 0, 1, 0, 0)
  p.fillStyle = '#fffdf0c4'
  for (const [x, y] of [[44, -270], [58, -270], [44, -254], [58, -254]]) p.fillRect(x, y, 12, 14)
  p.restore()
  rect(p, -91, -214, 7, 178, down(p, -214, -36, [[0, '#ffffff00'], [.2, '#ffffffb8'], [.7, '#ffffff70'], [1, '#ffffff00']]))
  rect(p, 84, -214, 5, 178, down(p, -214, -36, [[0, '#fffbe600'], [.3, '#fffbe6e0'], [.8, '#fffbe670'], [1, '#fffbe600']]))
  rect(p, -33, -336, 6, 58, '#ffffffa0')
  // Rolled lip.
  p.beginPath()
  p.roundRect(-52, -352, 104, 17, 8)
  p.fillStyle = across(p, -52, 52, amber
    ? [[0, '#4a1f08'], [.14, '#c98a4c'], [.4, '#7a3a10'], [.84, '#efb878'], [1, '#4a1f08']]
    : [[0, '#6f8a78'], [.12, '#f8fbf5'], [.36, '#a9beac'], [.7, '#d8e3d6'], [.88, '#fffef4'], [1, '#7f9886']])
  p.fill()
}

/** The contents keep a level surface however the glass is held. */
function contents(p: Pen, b: BottleFrame, angle: number, amber: boolean) {
  const f = .88
  p.save()
  outline(p, 8)
  p.clip()
  p.translate(0, -125)
  p.rotate(angle)
  const reach = (232 * Math.abs(Math.cos(angle)) + 184 * Math.abs(Math.sin(angle))) / 2
  const level = reach * (1 - 2 * f)
  const tone = b.tint
  rect(p, -330, level, 660, 660, down(p, level, level + 230, amber
    ? [[0, '#d98f4a70'], [.1, '#5d270880'], [1, '#3a160590']]
    : tone ? [[0, tone + 'e0'], [.5, tone + 'b0'], [1, tone + 'e8']]
      : [[0, '#f4faf2a8'], [.06, '#b7cdbd80'], [.55, '#8fae9b6e'], [1, '#dbe9dba0']]))
  if (angle < .5) oval(p, 0, level, 92, 13, tone ? tone + 'd0' : amber ? '#c98a4c70' : '#eef6ec90', '#ffffffb0', 1.8)
  else rect(p, -330, level - 1.5, 660, 3.5, '#ffffffb8')
  p.restore()
}

export function bottle(p: Pen, b: BottleFrame, locale: LabFrame['locale']) {
  const { x, y, angle, s } = pose(b)
  const rest = 1 - smooth(0, .3, b.reach)
  if (rest > 0) {
    p.save()
    p.globalCompositeOperation = 'multiply'
    p.globalAlpha = rest
    glow(p, b.x - b.width * .34, b.base - b.width * .03, b.width * 1.02, b.width * .19, '#5a70618c', .6)
    glow(p, b.x, b.base, b.width * .58, b.width * .1, '#3f5648a8', .78)
    if (b.tint) glow(p, b.x - b.width * .6, b.base - b.width * .02, b.width * .5, b.width * .1, b.tint + 'b0', .6)
    p.restore()
  }
  const open = smooth(.02, .2, b.reach)
  if (open > 0) {
    p.save()
    p.globalAlpha = open
    glow(p, b.x + b.width * .1, b.base, b.width * .4, b.width * .07, '#3f564870', .7)
    stopper(p, b.x + b.width * .16, b.base - 26 * s, s, true)
    p.restore()
  }
  p.save()
  p.translate(x, y)
  p.rotate(-angle)
  p.scale(s, s)
  p.lineJoin = 'round'
  glass(p, b.amber)
  contents(p, b, angle, b.amber)
  label(p, b, s, locale)
  shine(p, b.amber)
  if (open < 1) {
    p.globalAlpha = 1 - open
    stopper(p, 0, -354 - 60 * open, 1, false)
  }
  p.restore()
}

/** One falling thread of liquid, in beaker units. It thins as it speeds up and tears into drops at the end. */
export function stream(p: Pen, v: View, frame: LabFrame) {
  const pour = frame.pour
  if (!pour || !v.cup.active) return
  const { cup, y } = v
  const k = 1000 / cup.width
  const x0 = (cup.tip.x - cup.cx) * k, top = (cup.tip.y - cup.bottom) * k
  const depth = y - top + 6
  const fallen = (age: number) => depth * clamp(age / pour.seconds) ** 2
  const a = fallen(pour.tail), b = fallen(pour.head)
  if (b <= a || pour.tail > pour.seconds) return
  const t = v.quiet ? 0 : pour.head
  const bend = (u: number) => x0 + 16 * (1 - u) - 6 * u * u
  const half = (d: number) => {
    const u = d / depth
    const end = Math.min(1, (b - d) / 40, pour.tail > 0 ? (d - a) / 34 + .25 : 1)
    return (17 - 7.5 * Math.sqrt(u) + 1.6 * Math.sin(d * .047 - t * 31) + 1.1 * Math.sin(d * .11 - t * 47)) * Math.max(0, end)
  }
  const side = (sign: number, i: number, n: number) => {
    const d = mix(a, b, i / n)
    return [bend(d / depth) + sign * half(d), top + d] as const
  }
  const n = 22
  p.save()
  p.beginPath()
  for (let i = 0; i <= n; i++) p.lineTo(...side(-1, i, n))
  for (let i = n; i >= 0; i--) p.lineTo(...side(1, i, n))
  p.closePath()
  const tone = pour.tint
  p.fillStyle = across(p, x0 - 22, x0 + 26, tone
    ? [[0, '#ffffffd8'], [.2, tone + 'd0'], [.62, tone + 'a0'], [.84, '#ffffffd8'], [1, tone + 'e0']]
    : [[0, '#ffffffe8'], [.24, '#9db9a8a0'], [.5, '#dfeadf70'], [.74, '#6f8f7e80'], [.88, '#ffffffee'], [1, '#c8d8caa0']])
  p.fill()
  p.beginPath()
  for (let i = 0; i <= n; i++) { const [x, d] = side(-.46, i, n); p.lineTo(x, d) }
  stroke(p, ramp(p, 0, top, 0, y, [[0, '#ffffffd0'], [.5, '#ffffff60'], [1, '#ffffffb8']]), 3.4)
  // The last of it falls as separate drops.
  if (pour.tail > 0) for (let i = 0; i < 4; i++) {
    const d = a - (18 + 34 * i) * (.5 + pour.tail * 3)
    if (d > 0) oval(p, bend(d / depth), top + d, 8 - i * 1.4, 11 - i * 1.6, tone ? tone + 'd8' : '#e6f0e6c8', '#ffffffd0', 1.6)
  }
  // Air is dragged under where the thread goes in.
  if (b >= depth - 2) {
    p.globalAlpha = 1 - smooth(0, pour.seconds, pour.tail)
    for (let i = 0; i < (v.low ? 7 : 18); i++) {
      const u = (noise(i * 9 + 5) + t * (1.4 + noise(i * 9 + 6))) % 1
      const r = 3 + 6 * noise(i * 9 + 7)
      oval(p, bend(1) + (noise(i * 9 + 8) - .5) * (40 + 130 * u), y + 6 + 132 * u * (1 - .45 * u), r, r, '#f4faf350', '#ffffffb8', 1.5)
    }
  }
  p.restore()
}
