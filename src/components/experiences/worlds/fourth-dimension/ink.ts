/** The world on paper, drawn with code: ink lines, thin washes of colour, and the people who live there. */
export const SHEET_PIXELS = { w: 1536, h: 1024 }
/** Where the ground is, from the bottom of the sheet, as a share of its height. */
export const GROUND = 0.19
export const INK = '#2a2c3a'
const rand = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
type P = [number, number]

class Pen {
  constructor(readonly c: CanvasRenderingContext2D, private r: () => number) {}
  jit(k: number) { return (this.r() - 0.5) * 2 * k }
  /** A line with the slight wander and swell of a brush. */
  line(points: P[], width = 5, wander = 1.2, colour = INK) {
    const { c } = this, all: P[] = []
    for (let i = 0; i < points.length - 1; i++) { const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]], n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2.5)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, at = (a: number, b: number, d: number, e: number) => 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (3 * b - a - 3 * d + e) * t3); all.push([at(p0[0], p1[0], p2[0], p3[0]), at(p0[1], p1[1], p2[1], p3[1])]) } }
    all.push(points[points.length - 1]); c.fillStyle = colour; c.beginPath(); let w = width, dx = 0, dy = 0
    for (const [x, y] of all) { w += ((width * (0.45 + this.r() * 1.1)) - w) * 0.09; dx += (this.jit(wander) * 2 - dx) * 0.08; dy += (this.jit(wander) * 2 - dy) * 0.08; c.moveTo(x + dx + w / 2, y + dy); c.arc(x + dx, y + dy, w / 2, 0, 7) }
    c.fill(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = colour; c.lineWidth = width * 0.8; c.beginPath(); all.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke()
  }
  straight(points: P[], width = 5, colour = INK) { for (let i = 0; i < points.length - 1; i++) { const [a, b] = [points[i], points[i + 1]], n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 70)); this.line(Array.from({ length: n + 1 }, (_, k) => [a[0] + (b[0] - a[0]) * k / n + this.jit(1.2), a[1] + (b[1] - a[1]) * k / n + this.jit(1.2)] as P), width, 0.8, colour) } }
  /** Thin paint: uneven, a little darker where it dried at the edge. */
  wash(points: P[], colour: string, strength = 0.5) {
    const { c } = this, path = (k: number) => { c.beginPath(); points.forEach(([x, y], i) => { const px = x + this.jit(k), py = y + this.jit(k); if (i) c.lineTo(px, py); else c.moveTo(px, py) }); c.closePath() }
    c.save(); c.fillStyle = colour; c.strokeStyle = colour; c.lineJoin = 'round'
    for (let i = 0; i < 3; i++) { c.globalAlpha = strength * 0.36; path(5); c.fill() }
    c.globalAlpha = strength * 0.4; c.lineWidth = 3; path(1.5); c.stroke(); path(0); c.clip(); c.globalAlpha = strength * 0.12
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    for (let i = 0; i < 26; i++) { const x = x0 + this.r() * (x1 - x0), y = y0 + this.r() * (y1 - y0), s = (0.08 + this.r() * 0.22) * Math.max(x1 - x0, y1 - y0); const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, colour); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2) }
    c.restore()
  }
  blob(x: number, y: number, rx: number, ry: number, n = 22, rough = 0.09): P[] { const f = this.r() * 6; return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 + rough * Math.sin(a * 3 + f) + rough * 0.6 * Math.sin(a * 5 + f * 2) + this.jit(rough * 0.3); return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k] as P }) }
  ring(p: P[], width: number, colour = INK) { this.line([...p, p[0], p[1]], width, 1, colour) }
}
const hill = (y: number, a: number, b: number, k: number, w: number): P[] => Array.from({ length: 40 }, (_, i) => { const x = (i / 39) * w; return [x, y - Math.sin(x * a + k) * b - Math.sin(x * a * 2.3 + k * 2) * b * 0.35] as P })

function tree(p: Pen, x: number, ground: number, h: number, colour: string) {
  p.line([[x - 2, ground], [x + 1, ground - h * 0.3], [x, ground - h * 0.55]], 8, 1); p.line([[x, ground - h * 0.36], [x + h * 0.12, ground - h * 0.52]], 5, 1)
  const crown = p.blob(x, ground - h * 0.72, h * 0.27, h * 0.33, 26, 0.07); p.wash(crown, colour, 0.75); p.ring(crown, 4)
  for (let i = 0; i < 6; i++) { const a = p.jit(h * 0.15), b = p.jit(h * 0.18); p.line([[x + a, ground - h * 0.72 + b], [x + a + 9, ground - h * 0.72 + b - 7]], 3, 0.4) }
}
function cloud(p: Pen, x: number, y: number, s: number) { p.line([[x - 90 * s, y], [x - 74 * s, y - 26 * s], [x - 44 * s, y - 24 * s], [x - 20 * s, y - 52 * s], [x + 22 * s, y - 46 * s], [x + 40 * s, y - 22 * s], [x + 76 * s, y - 24 * s], [x + 94 * s, y]], 4, 1); p.line([[x - 90 * s, y], [x + 94 * s, y + 1]], 3, 1) }

/** Cut open like everything in a flat world: from outside the sheet you look straight into closed rooms. */
function house(p: Pen, x: number, g: number, s: number) {
  const w = 210 * s, h = 170 * s, roof: P[] = [[x - w * 0.6, g - h], [x, g - h * 1.62], [x + w * 0.6, g - h]]
  p.wash([[x - w / 2, g], [x - w / 2, g - h], [x + w / 2, g - h], [x + w / 2, g]], '#f0cf8d', 0.55); p.wash(roof, '#d8674c', 0.85); p.straight([...roof, roof[0]], 6)
  p.straight([[x - w / 2, g - h], [x - w / 2, g]], 7); p.straight([[x + w / 2, g - h], [x + w / 2, g]], 7)
  p.straight([[x + w * 0.2, g - h * 1.42], [x + w * 0.2, g - h * 1.72], [x + w * 0.34, g - h * 1.72], [x + w * 0.34, g - h * 1.26]], 5)
  // Someone asleep inside.
  p.straight([[x - w * 0.4, g], [x - w * 0.4, g - 30 * s], [x + w * 0.3, g - 30 * s], [x + w * 0.3, g]], 5); p.wash(p.blob(x - w * 0.02, g - 42 * s, w * 0.26, 14 * s), '#5d86a8', 0.9); p.wash(p.blob(x - w * 0.3, g - 45 * s, 15 * s, 13 * s, 16, 0.02), INK, 1.6)
  p.line([[x - w * 0.24, g - 74 * s], [x - w * 0.17, g - 74 * s], [x - w * 0.24, g - 62 * s], [x - w * 0.17, g - 62 * s]], 3, 0.3); p.line([[x - w * 0.12, g - 98 * s], [x - w * 0.02, g - 98 * s], [x - w * 0.12, g - 82 * s], [x - w * 0.02, g - 82 * s]], 3.5, 0.3)
  p.line([[x + w * 0.36, g - h], [x + w * 0.36, g - h + 32 * s]], 3, 0.3); p.wash(p.blob(x + w * 0.36, g - h + 42 * s, 13 * s, 11 * s), '#ffc23d', 1)
}
function ground(p: Pen, w: number, h: number, g: number, seed: number) {
  p.wash([...hill(g - 90, 0.0052, 46, seed, w), [w, g], [0, g]], '#9fb8b4', 0.32); p.wash([...hill(g - 34, 0.0078, 30, seed + 2, w), [w, g], [0, g]], '#b7c08a', 0.42)
  p.wash([[0, g], [w, g], [w, h], [0, h]], '#c9a36a', 0.34); p.line(Array.from({ length: 25 }, (_, i) => [i / 24 * w, g + p.jit(2)] as P), 7, 1.6)
  for (let i = 0; i < 46; i++) { const x = p.jit(w / 2) + w / 2, y = g + 24 + (h - g - 40) * ((i * 0.618) % 1); p.line([[x, y], [x + 16 + p.jit(8), y + p.jit(2)]], 2.6, 0.5, '#7a6248') }
  for (let i = 0; i < 26; i++) { const x = p.jit(w / 2) + w / 2; p.line([[x, g], [x - 4, g - 13]], 2.6, 0.2); p.line([[x + 5, g], [x + 10, g - 11]], 2.6, 0.2) }
}
export type SheetName = 'town' | 'vault' | 'blank'
/** Place of the flat safe on the sheet, in metres from its middle, matched to reach.ts. */
export const FLAT_SAFE = { x: 0.155, y: -0.075, outer: 0.125, inner: 0.113 }

export function drawSheet(name: SheetName) {
  const { w, h } = SHEET_PIXELS, canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
  const c = canvas.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); const p = new Pen(c, rand(name === 'town' ? 71 : 913)), g = h * (1 - GROUND)
  if (name === 'blank') return canvas
  if (name === 'town') {
    ground(p, w, h, g, 0.6); cloud(p, 236, 210, 1); cloud(p, 1322, 156, 0.8); cloud(p, 1180, 330, 0.55)
    tree(p, 96, g, 250, '#7fa56a'); house(p, 300, g, 1.12); tree(p, 1130, g, 190, '#d99a3f'); tree(p, 1232, g, 275, '#6f9d7a'); tree(p, 1450, g, 215, '#c9743f')
    for (const [x, y] of [[560, 130], [610, 104], [1000, 120]] as P[]) p.line([[x - 17, y - 8], [x - 7, y - 13], [x, y], [x + 8, y - 13], [x + 18, y - 7]], 3.4, 0.4)
    for (let x = 440; x < 540; x += 24) p.straight([[x, g], [x, g - 42]], 5); p.straight([[432, g - 29], [546, g - 29]], 4)
  } else {
    ground(p, w, h, g, 2.1); cloud(p, 330, 170, 0.9); cloud(p, 1220, 130, 0.7); tree(p, 1420, g, 260, '#7fa56a'); tree(p, 120, g, 230, '#d99a3f')
    const k = w / 0.96, x = w / 2 + FLAT_SAFE.x * k, y = h / 2 - FLAT_SAFE.y * k, a = FLAT_SAFE.inner * k, b = FLAT_SAFE.outer * k
    c.save(); c.globalCompositeOperation = 'multiply'; p.wash([[x - a, y - a], [x + a, y - a], [x + a, y + a], [x - a, y + a]], '#e39a86', 0.62); c.restore()
    c.fillStyle = '#2f5a52'; c.beginPath(); c.roundRect(x - b, y - b, b * 2, b * 2, 9); c.roundRect(x - a, y - a, a * 2, a * 2, 3); c.fill('evenodd')
    // Bolts and the lock sit in the wall itself: there is nowhere else to put them in a flat world.
    c.fillStyle = '#e9c069'; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const o = (i - 2.5) / 2.5 * a * 0.86, m = (a + b) / 2; for (const [u, v] of [[o, s * m], [s * m, o]]) { c.beginPath(); c.arc(x + u, y + v, 4.6, 0, 7); c.fill() } }
    c.beginPath(); c.arc(x - (a + b) / 2, y, 16, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); c.beginPath(); c.moveTo(x - (a + b) / 2, y); c.lineTo(x - (a + b) / 2, y - 11); c.stroke()
    p.straight([[x - b, y - b], [x + b, y - b], [x + b, y + b], [x - b, y + b], [x - b, y - b]], 5)
  }
  return canvas
}

export type Folk = { x: number; size: number; colour: string; walk: number }
/** How the flat people feel: where they look, how startled they are (0 to 1). */
export type Mood = { look: P; fright: number; time: number }
export const TOWN: Folk[] = [{ x: 0.425, size: 1, colour: '#33486b', walk: 0.012 }, { x: 0.60, size: 0.72, colour: '#b5483a', walk: 0.02 }, { x: 0.675, size: 1.12, colour: '#3f6b57', walk: 0.008 }]
export const GUARDS: Folk[] = [{ x: 0.335, size: 1.15, colour: '#33486b', walk: 0 }, { x: 0.215, size: 0.75, colour: '#b5483a', walk: 0.012 }]
/** The strip above the ground where people stand, as a share of the sheet's height. */
export const STRIP = { from: GROUND - 0.03, to: GROUND + 0.23 }
export function drawFolk(c: CanvasRenderingContext2D, folk: readonly Folk[], mood: Mood) {
  const { width: w, height: h } = c.canvas, k = w / SHEET_PIXELS.w, tall = SHEET_PIXELS.h * (STRIP.to - STRIP.from) * k, g = h - SHEET_PIXELS.h * (GROUND - STRIP.from) * k; void tall
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.lineCap = 'round'; c.lineJoin = 'round'
  folk.forEach((f, i) => {
    const s = f.size * k, step = mood.time * (1 - mood.fright), away = mood.fright * (f.x < mood.look[0] ? -1 : 1), shake = mood.fright > 0.55 ? Math.sin(mood.time * 31 + i) * 1.6 : 0
    const x = (f.x + Math.sin(step * 0.5 + i * 2) * f.walk * 2 + away * 0.018) * w + shake * s, hop = Math.max(0, Math.sin(mood.time * 9 + i * 1.7)) * mood.fright * 10 * s, y = g - hop, swing = Math.sin(mood.time * (f.walk ? 5 : 1.4) + i) * (f.walk ? 7 : 1.5) * (1 - mood.fright)
    const dx = mood.look[0] * w - x, dy = g - mood.look[1] * SHEET_PIXELS.h * k - (y - 90 * s), d = Math.hypot(dx, dy) || 1, wob = () => (Math.random() - 0.5) * 1.6 * s
    c.strokeStyle = INK; c.lineWidth = 6.5 * s
    for (const e of [-1, 1]) { c.beginPath(); c.moveTo(x + e * 11 * s, y - 30 * s); c.quadraticCurveTo(x + e * 13 * s + wob(), y - 14 * s, x + e * 13 * s + swing * e * s, y - 2 * s); c.lineTo(x + e * 13 * s + swing * e * s + 9 * s * Math.sign(dx || 1), y - 2 * s); c.stroke() }
    // Arms go up with fright, one points at the thing in the sky.
    for (const e of [-1, 1]) { const up = mood.fright, point = e === Math.sign(dx) ? 0.5 : 0, lift = Math.max(up, point); c.beginPath(); c.moveTo(x + e * 23 * s, y - 62 * s); c.quadraticCurveTo(x + e * 38 * s, y - (56 + lift * 14) * s + wob(), x + e * (34 + lift * 10) * s, y - (38 + lift * 72) * s + wob()); c.stroke() }
    c.fillStyle = f.colour; c.beginPath(); c.moveTo(x - 27 * s + wob(), y - 32 * s); c.bezierCurveTo(x - 31 * s, y - 96 * s, x - 23 * s, y - 128 * s + wob(), x, y - 128 * s); c.bezierCurveTo(x + 23 * s, y - 128 * s + wob(), x + 31 * s, y - 96 * s, x + 27 * s + wob(), y - 32 * s); c.quadraticCurveTo(x, y - 20 * s, x - 27 * s, y - 32 * s); c.fill(); c.lineWidth = 3.6 * s; c.stroke()
    const big = 1 + mood.fright * 0.34, ox = dx / d * 5.2 * s, oy = dy / d * 5.2 * s
    for (const e of [-1, 1]) { const ex = x + (e * 10.5 + dx / d * 5) * s, ey = y - 96 * s + dy / d * 3 * s; c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, 9.6 * big * s, 0, 7); c.fill(); c.fillStyle = INK; c.beginPath(); c.arc(ex + ox * 0.78, ey + oy * 0.78, (4.6 - mood.fright) * s, 0, 7); c.fill() }
    c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 3.4 * s; c.beginPath(); if (mood.fright > 0.4) { c.ellipse(x + dx / d * 5 * s, y - 70 * s, 5.4 * s, 8 * mood.fright * s, 0, 0, 7); c.fill() } else { c.arc(x + dx / d * 5 * s, y - 76 * s, 6 * s, 0.4, 2.7); c.stroke() }
    if (mood.fright > 0.6) { c.strokeStyle = '#c8402e'; c.lineWidth = 7 * s; const bx = x - away * 34 * s, by = y - 168 * s; c.beginPath(); c.moveTo(bx, by - 16 * s); c.lineTo(bx + wob(), by + 6 * s); c.stroke(); c.beginPath(); c.moveTo(bx, by + 19 * s); c.lineTo(bx, by + 20 * s); c.stroke() }
  })
}
/** The duck as people on paper know it, with nothing around it. */
export function drawDuck() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; const c = canvas.getContext('2d')!, p = new Pen(c, rand(5)); c.translate(0, 6)
  const body = new Path2D('M30 150 C20 128 24 112 34 104 C46 124 70 128 98 118 C84 96 88 46 134 42 C172 40 190 70 184 98 C182 112 176 120 172 126 C214 140 226 172 206 200 C186 224 84 226 56 206 C40 194 34 172 30 150 Z')
  c.fillStyle = '#f7c331'; c.fill(body); c.save(); c.clip(body); c.globalAlpha = 0.35; c.fillStyle = '#d98a1c'; c.beginPath(); c.ellipse(120, 226, 110, 44, 0, 0, 7); c.fill(); c.restore()
  c.fillStyle = '#e8622c'; c.beginPath(); c.moveTo(180, 82); c.quadraticCurveTo(216, 78, 222, 92); c.quadraticCurveTo(212, 108, 178, 104); c.closePath(); c.fill(); c.strokeStyle = INK; c.lineWidth = 6; c.lineJoin = 'round'; c.stroke(); c.stroke(body)
  p.line([[84, 158], [104, 178], [136, 180], [160, 160]], 5, 0.6); c.fillStyle = INK; c.beginPath(); c.arc(150, 80, 8, 0, 7); c.fill(); return canvas
}
