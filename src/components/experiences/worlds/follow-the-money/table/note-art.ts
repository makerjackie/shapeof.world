/**
 * An invented 100 ticket: a sunrise over ploughed fields, in one ink on cream paper. It copies no banknote and
 * carries nothing a banknote carries for security: no portrait, emblem, bank, serial number, thread or guilloche.
 */
import { mix, NOTE_INK, rgba } from '../art/palette'
import type { Locale } from '../money-model'
import type { Land } from '../split'

export const PAPER = '#f8efdc'
export const NOTE_ASPECT = 2.1
const SERIF = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif'

const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)

/** One bold old-style numeral, `h` tall, its left edge at x and its foot at y. Returns the width. */
function numeral(c: CanvasRenderingContext2D, digit: '1' | '0', x: number, y: number, h: number) {
  c.beginPath()
  if (digit === '0') {
    const w = h * .66
    c.ellipse(x + w / 2, y - h / 2, w / 2, h * .515, 0, 0, Math.PI * 2)
    c.ellipse(x + w / 2, y - h / 2, w * .2, h * .445, 0, 0, Math.PI * 2, true)
    c.fill()
    return w
  }
  const w = h * .42, s = h * .17, l = x + w * .54 - s / 2
  c.moveTo(l, y - h * .88); c.quadraticCurveTo(x + w * .1, y - h * .82, x, y - h * .76); c.lineTo(x, y - h * .8)
  c.quadraticCurveTo(l + s * .2, y - h * .9, l + s * .8, y - h * 1.015); c.lineTo(l + s, y - h * 1.015); c.lineTo(l + s, y - h * .045)
  c.quadraticCurveTo(l + s * 1.1, y - h * .025, x + w, y - h * .025); c.lineTo(x + w, y); c.lineTo(x, y); c.lineTo(x, y - h * .025)
  c.quadraticCurveTo(l - s * .1, y - h * .025, l, y - h * .045); c.closePath(); c.fill()
  return w
}
const hundredWidth = (h: number) => h * (.42 + .66 * 2 + .075 * 2)
function hundred(c: CanvasRenderingContext2D, x: number, y: number, h: number) {
  let at = x + numeral(c, '1', x, y, h) + h * .075
  at += numeral(c, '0', at, y, h) + h * .075
  numeral(c, '0', at, y, h)
}

/** Sun, rays and furrows: lines that swell and thin out, the way an engraver shades. */
function landscape(c: CanvasRenderingContext2D, w: number, h: number, sun: { x: number; y: number; r: number }, ground: number, ink: string) {
  c.save()
  c.strokeStyle = rgba(ink, .2)
  const far = Math.hypot(w, h)
  for (let i = 0; i < 132; i++) {
    const a = Math.PI + (i / 131) * Math.PI, long = i % 2 ? 1 : .8
    c.lineWidth = i % 2 ? 1.6 : 3
    c.beginPath(); c.moveTo(sun.x + Math.cos(a) * sun.r * 1.18, sun.y + Math.sin(a) * sun.r * 1.18); c.lineTo(sun.x + Math.cos(a) * far * long, sun.y + Math.sin(a) * far * long); c.stroke()
  }
  c.beginPath(); c.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2); c.clip()
  c.strokeStyle = rgba(ink, .85)
  for (let y = -sun.r; y < sun.r; y += sun.r * .062) { c.lineWidth = sun.r * (.012 + .03 * (y / sun.r * .5 + .5)); c.beginPath(); c.moveTo(sun.x - sun.r, sun.y + y); c.lineTo(sun.x + sun.r, sun.y + y); c.stroke() }
  c.restore()
  c.save()
  const hills = [[.0, .30, .05, 1.1], [.30, .16, .055, 2.7], [.55, .0, .05, 4.2]] as const
  hills.forEach(([dy, tilt, amp, ph], k) => {
    const top = (x: number) => ground + dy * (h - ground) + Math.sin(x / w * 4.4 + ph) * amp * h + (x / w - .5) * tilt * h * .18
    c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, top(x)); c.lineTo(w, h); c.closePath()
    c.save(); c.fillStyle = PAPER; c.fill(); c.clip()
    c.strokeStyle = rgba(ink, .5)
    const vx = w * (.2 + .32 * k), vy = top(vx) - h * .05
    for (let i = -46; i <= 46; i++) {
      const bottom = vx + i * w * .034 + Math.sign(i) * i * i * w * .0007
      c.lineWidth = 1.3 + 2 * Math.abs(Math.sin(i * 1.7 + k)); c.beginPath(); c.moveTo(vx + i * w * .006, vy); c.quadraticCurveTo(vx + i * w * .014, (vy + h) / 2, bottom, h * 1.04); c.stroke()
    }
    c.restore(); c.strokeStyle = rgba(ink, .8); c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= w; x += 16) x ? c.lineTo(x, top(x)) : c.moveTo(x, top(x)); c.stroke()
  })
  c.restore()
}

/** The ticket, lying down or standing up. */
export function noteArt(land: Land, locale: Locale, wide: boolean, long: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), k = long / 2048
  canvas.width = Math.round(wide ? long : long / NOTE_ASPECT)
  canvas.height = Math.round(wide ? long / NOTE_ASPECT : long)
  const c = canvas.getContext('2d')
  if (!c) return canvas
  c.scale(k, k)
  const w = canvas.width / k, h = canvas.height / k, { ink, deep } = NOTE_INK[land], random = seeded(41)
  c.fillStyle = PAPER; c.fillRect(0, 0, w, h)
  const m = 44, inner = 84
  c.save(); c.beginPath(); c.rect(inner, inner, w - inner * 2, h - inner * 2); c.clip()
  landscape(c, w, h, wide ? { x: w * .235, y: h * .56, r: 172 } : { x: w * .5, y: h * .655, r: 176 }, wide ? h * .62 : h * .7, ink)
  // The paper stays quiet where the big figure is printed.
  const size = wide ? 470 : 366, x0 = wide ? w * .43 : (w - hundredWidth(size)) / 2 + (land === 'us' ? 34 : 0), y0 = wide ? h * .66 : h * .355
  const calm = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  calm.addColorStop(0, PAPER); calm.addColorStop(.62, rgba(PAPER, .92)); calm.addColorStop(1, rgba(PAPER, 0))
  c.save(); c.translate(x0 + hundredWidth(size) / 2, y0 - size / 2); c.scale(hundredWidth(size) * .78, size * 1.02); c.fillStyle = calm; c.fillRect(-1, -1, 2, 2); c.restore()
  c.fillStyle = mix(ink, deep, .12)
  hundred(c, x0, y0, size)
  c.fillStyle = PAPER; c.globalAlpha = .92
  c.globalAlpha = 1
  c.fillStyle = mix(ink, deep, .12)
  c.textBaseline = 'alphabetic'
  if (land === 'us') { c.font = `700 ${size * .5}px Georgia, "Times New Roman", serif`; c.textAlign = 'right'; c.fillText('$', x0 - 12, y0 - size * .54) }
  else { c.font = `900 ${wide ? 150 : 176}px ${SERIF}`; c.textAlign = wide ? 'left' : 'center'; c.fillText('元', wide ? x0 + hundredWidth(size) + 28 : w / 2, wide ? y0 - 4 : y0 + 222) }
  c.restore()
  // A frame of little waves between two rules.
  c.strokeStyle = ink
  c.lineWidth = 7; c.strokeRect(m, m, w - m * 2, h - m * 2); c.lineWidth = 2.5; c.strokeRect(inner, inner, w - inner * 2, h - inner * 2)
  c.lineWidth = 2.6
  const waves = (len: number, place: (t: number, o: number) => [number, number]) => {
    const n = Math.round(len / 40), step = len / n
    for (let i = 0; i < n; i++) for (const r of [17, 10, 4]) { c.beginPath(); for (let a = 0; a <= 12; a++) { const q = Math.PI * a / 12, [x, y] = place((i + .5) * step - Math.cos(q) * r, Math.sin(q) * r); a ? c.lineTo(x, y) : c.moveTo(x, y) } c.stroke() }
  }
  waves(w - inner * 2, (t, o) => [inner + t, inner - 9 - o]); waves(w - inner * 2, (t, o) => [inner + t, h - inner + 9 + o])
  waves(h - inner * 2, (t, o) => [inner - 9 - o, inner + t]); waves(h - inner * 2, (t, o) => [w - inner + 9 + o, inner + t])
  // Small print that says what this is.
  const print = locale === 'zh' ? '示意纸券  ·  不能当钱花' : 'Sample ticket  ·  not money'
  c.font = `600 ${locale === 'zh' ? 34 : 33}px ${locale === 'zh' ? SERIF : 'Georgia, serif'}`; c.textAlign = 'center'
  const px = w / 2, py = h - inner - 34, pw = c.measureText(print).width / 2 + 34
  c.fillStyle = PAPER; c.beginPath(); c.roundRect(px - pw, py - 40, pw * 2, 56, 28); c.fill(); c.fillStyle = deep; c.fillText(print, px, py)
  // Fibres, and ink that did not take everywhere.
  for (let i = 0; i < 2600; i++) {
    const x = random() * w, y = random() * h, a = random() * 7, l = 6 + random() * 22
    c.strokeStyle = random() < .45 ? 'rgba(120, 84, 40, .10)' : 'rgba(255, 252, 240, .20)'; c.lineWidth = 1 + random()
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke()
  }
  return canvas
}

/** A dotted line for the scissors, one dash per repeat. */
export function dash(ink: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas'); canvas.width = 16; canvas.height = 32
  const c = canvas.getContext('2d')
  if (c) { c.fillStyle = ink; c.beginPath(); c.roundRect(3, 5, 10, 20, 5); c.fill() }
  return canvas
}
