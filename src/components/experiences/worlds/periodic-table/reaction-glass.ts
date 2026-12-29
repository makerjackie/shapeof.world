/**
 * The bench under every experiment of the cabinet: a stone plinth in lamplight, clear glass and what is in it.
 * The lamp stands at the upper left, so shadows and the light gathered by the water fall to the right.
 * y = 0 is the top of the plinth, up is negative. Everything is a pure function of its arguments.
 */
export type Pen = CanvasRenderingContext2D
export type Stops = ReadonlyArray<readonly [at: number, color: string]>
type Paint = string | CanvasGradient
export const TAU = Math.PI * 2
export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, t: number) => { const p = clamp((t - a) / (b - a)); return p * p * (3 - 2 * p) }
export const noise = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

export function ramp(p: Pen, x0: number, y0: number, x1: number, y1: number, stops: Stops) {
  const g = p.createLinearGradient(x0, y0, x1, y1)
  for (const [at, color] of stops) g.addColorStop(at, color)
  return g
}
export const down = (p: Pen, y0: number, y1: number, stops: Stops) => ramp(p, 0, y0, 0, y1, stops)
export const across = (p: Pen, x0: number, x1: number, stops: Stops) => ramp(p, x0, 0, x1, 0, stops)
export function oval(p: Pen, x: number, y: number, rx: number, ry: number, fill: Paint | null, line?: Paint, width = 1) {
  p.beginPath()
  p.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), 0, 0, TAU)
  if (fill) { p.fillStyle = fill; p.fill() }
  if (line) stroke(p, line, width)
}
export function stroke(p: Pen, line: Paint, width: number) { p.strokeStyle = line; p.lineWidth = width; p.stroke() }
/** `rgb` is written '255,240,200'. */
export function glow(p: Pen, x: number, y: number, rx: number, ry: number, rgb: string, alpha: number, solid = 0) {
  if (!(alpha > .003) || rx <= 0 || ry <= 0) return
  p.save()
  p.translate(x, y)
  p.scale(1, ry / rx)
  const g = p.createRadialGradient(0, 0, 0, 0, 0, rx)
  g.addColorStop(0, `rgba(${rgb},${alpha.toFixed(3)})`)
  if (solid) g.addColorStop(solid, `rgba(${rgb},${(alpha * .92).toFixed(3)})`)
  g.addColorStop(solid + (1 - solid) * .5, `rgba(${rgb},${(alpha * .34).toFixed(3)})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  p.fillStyle = g
  p.beginPath()
  p.arc(0, 0, rx, 0, TAU)
  p.fill()
  p.restore()
}

/** Circles look flatter the nearer they are to the height of the eye. */
export const flat = (height: number) => .268 - height * .00026

export interface Vessel { r: number; foot: number; h: number; level: number }
export const trough: Vessel = { r: 206, foot: 194, h: 142, level: 104 }
export const beaker: Vessel = { r: 112, foot: 106, h: 268, level: 196 }
const wall = 9
const inner = (v: Vessel, y: number) => mix(v.foot, v.r, -y / v.h) - wall

/** Wall, table and plinth. `width` and `y1` are the edges of the picture in these units. */
export function room(p: Pen, width: number, y0: number, y1: number, r: number, light: number) {
  const edge = -92
  glow(p, -40, -170, width * .52, 250, '255,214,160', .2 * light)
  p.fillStyle = down(p, edge, y1, [[0, '#33241800'], [.03, '#3c2a1cb8'], [.2, '#5b4029d0'], [.62, '#3d2a1be0'], [1, '#22170ff0']])
  p.fillRect(-width / 2, edge, width, y1 - edge)
  // Grain of the wood, running across.
  for (let i = 0; i < 34; i++) {
    const y = edge + 8 + (y1 - edge) * noise(i + 3) ** 1.5, x = (noise(i + 40) - .5) * width, w = 40 + 170 * noise(i + 77)
    p.fillStyle = i % 2 ? '#ffd9a00b' : '#1a0e0618'
    p.fillRect(x - w / 2, y, w, 1.2 + (y - edge) * .008)
  }
  glow(p, -70, 34, width * .42, 96, '255,218,166', .2 * light)
  const ry = r * flat(0)
  glow(p, 44, 34, r * 1.36, ry * 1.42, '16,8,2', .72, .5)
  // A disc of pale stone.
  oval(p, 0, 20, r, ry, across(p, -r, r, [[0, '#8f7c62'], [.24, '#cdb998'], [.55, '#a38d6e'], [1, '#54432f']]))
  p.fillStyle = across(p, -r, r, [[0, '#8f7c62'], [.24, '#cdb998'], [.55, '#a38d6e'], [1, '#54432f']])
  p.fillRect(-r, 0, 2 * r, 20)
  oval(p, 0, 0, r, ry, ramp(p, -r, -ry, r, ry, [[0, '#fbf2de'], [.42, '#ece0c7'], [1, '#bda98a']]), '#fff8e7c0', 1.4)
  for (let i = 0; i < 26; i++) {
    const a = noise(i + 11) * TAU, d = Math.sqrt(noise(i + 60)) * r * .96
    oval(p, Math.cos(a) * d, Math.sin(a) * d * flat(0), 1 + noise(i + 90) * 1.6, .7, '#8c765230')
  }
}

/** Shadow of the glass, and the light its water throws on the stone. */
export function footing(p: Pen, v: Vessel, rgb: string, color: number) {
  const { foot: r } = v
  glow(p, r * .3, 7, r * 1.3, r * .36, '70,48,24', .5, .4)
  glow(p, 0, 3, r * 1.08, r * .31, '58,40,20', .42, .86)
  if (!v.level) return
  p.save()
  p.globalCompositeOperation = 'lighter'
  glow(p, r * 1.06, 16, r * .46, r * .1, '255,236,190', .5)
  p.lineCap = 'round'
  for (const s of [-1, 1]) {
    p.beginPath()
    p.moveTo(r * .9, 15)
    p.quadraticCurveTo(r * 1.12, 16 + s * 2, r * 1.33, 17 + s * r * .045)
    stroke(p, across(p, r * .9, r * 1.33, [[0, '#fff3cf96'], [1, '#fff3cf00']]), 4)
  }
  p.restore()
  if (color > 0) {
    p.save()
    p.globalCompositeOperation = 'multiply'
    glow(p, r * .92, 16, r * .62, r * .15, rgb, .7 * color)
    p.restore()
  }
}

/** Down one wall, round the near edge of the foot and up the other, `d` inside the outer face of the glass. */
function shell(p: Pen, v: Vessel, d: number) {
  const b = v.foot - d, y = -d * .7
  p.beginPath()
  p.moveTo(d - v.r, -v.h)
  p.lineTo(-b, y)
  p.ellipse(0, y, b, b * flat(0), 0, Math.PI, 0, true)
  p.lineTo(v.r - d, -v.h)
}

/** The far half of the glass. */
export function behind(p: Pen, v: Vessel) {
  const { r, foot, h } = v, b = foot - wall
  shell(p, v, 0)
  p.fillStyle = across(p, -r, r, [[0, '#fff6e23c'], [.1, '#e8d9bd14'], [.5, '#fff6e20c'], [.9, '#e8d9bd18'], [1, '#fff6e240']])
  p.fill()
  // The far edge of the foot, and the thick floor of the glass.
  oval(p, 0, -wall * .7, b, b * flat(0), down(p, -b * flat(0), b * flat(0), [[0, '#fff9ea1c'], [1, '#fff9ea44']]))
  p.beginPath()
  p.ellipse(0, -wall * .7, b, b * flat(0), 0, Math.PI, TAU)
  stroke(p, '#fff9ea4d', 2)
  // The far side of the rim.
  p.beginPath()
  p.ellipse(0, -h, r, r * flat(h), 0, Math.PI, TAU)
  p.ellipse(0, -h + .6, r - 6, r * flat(h) - 3, 0, TAU, Math.PI, true)
  p.closePath()
  p.fillStyle = across(p, -r, r, [[0, '#fffaf0e0'], [.26, '#fffaf086'], [.7, '#fffaf05c'], [1, '#fffaf0d0']])
  p.fill()
}

function bodyPath(p: Pen, v: Vessel) {
  const y = -v.level, a = inner(v, y), b = v.foot - wall
  p.beginPath()
  p.moveTo(-a, y)
  p.lineTo(-b, -wall)
  p.ellipse(0, -wall, b, b * flat(0), 0, Math.PI, 0, true)
  p.lineTo(a, y)
  p.ellipse(0, y, a, a * flat(v.level), 0, 0, Math.PI)
  p.closePath()
}

/** The body of the liquid seen through the front of the glass. `inside` is drawn within it. */
export function water(p: Pen, v: Vessel, rgb: string, color: number, inside?: () => void) {
  const y = -v.level, a = inner(v, y), b = v.foot - wall, low = b * flat(0), all = v.level + low + 6
  p.save()
  bodyPath(p, v)
  p.clip()
  p.fillStyle = down(p, y, low, [[0, '#dfe3d024'], [.5, '#e4e2cc1c'], [1, '#fdf6e25c']])
  p.fillRect(-a, y - 4, 2 * a, all)
  if (color > 0) {
    p.globalAlpha = color
    p.fillStyle = down(p, y, low, [[0, `rgba(${rgb},.84)`], [.6, `rgba(${rgb},.64)`], [1, `rgba(${rgb},.46)`]])
    p.fillRect(-a, y - 4, 2 * a, all)
    p.globalAlpha = 1
  }
  // Through water the floor seems to lie higher than it does.
  const lift = v.level * .2
  p.save()
  p.translate(0, -wall - lift)
  p.scale(1, flat(0) * .8)
  const floor = p.createRadialGradient(b * .24, b * .2, 0, 0, 0, b * .96)
  for (const [at, color] of [[0, '#fff8e378'], [.7, '#fff6df2e'], [.95, '#fff6df26'], [1, '#fff6df00']] as const) floor.addColorStop(at, color)
  p.fillStyle = floor
  p.beginPath()
  p.arc(0, 0, b * .97, 0, TAU)
  p.fill()
  p.restore()
  inside?.()
  // From below, the surface is a mirror: a bright band under its near edge.
  p.fillStyle = down(p, y + a * flat(v.level) * .4, y + a * flat(v.level) + 26, [[0, '#fffbef00'], [.5, '#fffbef34'], [1, '#fffbef00']])
  p.fillRect(-a, y, 2 * a, a * flat(v.level) + 28)
  // A round body of water bends the dark room in at both edges and gathers the lamp beside them.
  p.fillStyle = across(p, -a, a, [
    [0, '#1f130896'], [.03, '#2a1b0e52'], [.065, '#fff8e63d'], [.15, '#fff8e600'], [.8, '#fff8e600'], [.915, '#fff8e666'], [.95, '#fff8e62e'], [.975, '#2a1b0e4d'], [1, '#1f130899'],
  ])
  p.fillRect(-a, y, 2 * a, all)
  p.restore()
}

/** The top of the liquid. `on` is drawn within its edge: ripples, stains, reflections. */
export function surface(p: Pen, v: Vessel, rgb: string, color: number, on?: () => void) {
  const y = -v.level, a = inner(v, y), ry = a * flat(v.level)
  p.save()
  p.beginPath()
  p.ellipse(0, y, a, ry, 0, 0, TAU)
  p.fillStyle = down(p, y - ry, y + ry, [[0, '#8d785a82'], [.45, '#cfc3a454'], [1, '#fff8e63a']])
  p.fill()
  if (color > 0) { p.fillStyle = down(p, y - ry, y + ry, [[0, `rgba(${rgb},${(.42 * color).toFixed(3)})`], [1, `rgba(${rgb},${(.62 * color).toFixed(3)})`]]); p.fill() }
  p.clip()
  glow(p, -a * .5, y - ry * .2, a * .46, ry * .36, '255,250,232', .34)
  on?.()
  p.restore()
  oval(p, 0, y, a, ry, null, down(p, y - ry, y + ry, [[0, '#fff8e666'], [.6, '#fff8e63c'], [1, '#fffdf4e6']]), 1.8)
  p.beginPath()
  p.ellipse(0, y + 3.4, a, ry, 0, .12, Math.PI - .12)
  stroke(p, '#2b1c1040', 2.4)
}

/** The near half: the thickness of the glass, the lamp in it, the rim. */
export function front(p: Pen, v: Vessel, marks: boolean) {
  const { r, foot, h } = v, ry = r * flat(h)
  p.lineCap = 'butt'
  p.lineJoin = 'round'
  // One wall in five tones, from the outer face to the inner one.
  shell(p, v, 5); stroke(p, across(p, -r, r, [[0, '#f3e6cc4a'], [.3, '#f3e6cc2b'], [.62, '#fff6e052'], [.8, '#fffaeca0'], [1, '#f3e6cc52']]), 9)
  shell(p, v, 9.4); stroke(p, across(p, -r, r, [[0, '#22150a70'], [.2, '#22150a30'], [.8, '#22150a26'], [1, '#22150a7a']]), 1.8)
  shell(p, v, 7.6); stroke(p, across(p, -r, r, [[0, '#fffbf078'], [.2, '#fffbf034'], [.7, '#fffbf070'], [1, '#fffbf0a0']]), 1.2)
  shell(p, v, 2.2); stroke(p, across(p, -r, r, [[0, '#fffdf6ee'], [.12, '#fffdf69c'], [.4, '#fffdf64a'], [.7, '#fffdf6b8'], [.82, '#ffffff'], [.93, '#fffdf69c'], [1, '#fffdf6e6']]), 2)
  shell(p, v, 0); stroke(p, across(p, -r, r, [[0, '#22150a9c'], [.2, '#22150a4d'], [.8, '#22150a4d'], [1, '#22150a9c']]), 1.3)
  // The lamp stands tall in the left side of the glass, the room faintly in the right.
  const pane = (from: number, to: number, top: number, end: number, stops: Stops) => {
    const at = (x: number, y: number) => {
      const w = mix(foot, r, -y / h)
      return [w * x, y + Math.sqrt(1 - x * x) * w * flat(-y)] as const
    }
    p.beginPath()
    for (let i = 0; i <= 6; i++) p.lineTo(...at(mix(from, to, i / 6), top))
    for (let i = 6; i >= 0; i--) p.lineTo(...at(mix(from, to, i / 6), end))
    p.closePath()
    p.fillStyle = across(p, from * r, to * r, stops)
    p.fill()
  }
  const lamp = -h * .9, foothill = -h * .2
  pane(-.93, -.7, lamp, foothill, [[0, '#fffdf400'], [.2, '#fffdf45c'], [.72, '#fffdf43a'], [1, '#fffdf400']])
  pane(-.66, -.625, lamp, foothill, [[0, '#fffdf400'], [.5, '#fffdf44d'], [1, '#fffdf400']])
  pane(.82, .94, -h * .86, -h * .26, [[0, '#fffdf400'], [.6, '#fffdf43d'], [1, '#fffdf400']])
  if (marks) for (let i = 0; i < 5; i++) {
    const y = -v.level * (.24 + i * .17), w = mix(foot, r, -y / h), long = i % 2 ? .1 : .18
    p.beginPath()
    for (let j = 0; j <= 4; j++) { const x = .4 + long * j / 4; p.lineTo(w * x, y + Math.sqrt(1 - x * x) * w * flat(-y) * .96) }
    stroke(p, '#fffdf4b0', 1.6)
  }
  // The rim is a rounded bead, brightest where it faces the lamp.
  oval(p, 0, -h + 1.6, r - .6, ry, null, '#22150a42', 5.4)
  p.beginPath()
  p.ellipse(0, -h, r + .6, ry + .6, 0, 0, Math.PI)
  p.ellipse(0, -h, r - 6, ry - 4, 0, Math.PI, 0, true)
  p.closePath()
  p.fillStyle = across(p, -r, r, [[0, '#fff9eacc'], [.1, '#fff9ea9c'], [.24, '#ffffffe6'], [.36, '#fff9ea84'], [.72, '#fff9ea78'], [.86, '#fffdf4e0'], [1, '#fff9eacc']])
  p.fill()
  p.beginPath()
  p.ellipse(0, -h + .8, r - 6, ry - 4, 0, .06, Math.PI - .06)
  stroke(p, '#22150a5c', 1.1)
  p.beginPath()
  p.ellipse(0, -h, r - 2.4, ry - 1.4, 0, Math.PI * .56, Math.PI * .84)
  stroke(p, '#ffffff', 2)
}

/** Steel tweezers coming in from the upper right; `open` lets go and draws back. */
export function tweezers(p: Pen, x: number, y: number, open: number, size = 1) {
  if (open >= 1) return
  p.save()
  p.globalAlpha = 1 - smooth(.55, 1, open)
  p.translate(x + open * 90, y - open * 90)
  p.rotate(-.66)
  p.scale(size, size)
  p.lineJoin = 'round'
  for (const s of [-1, 1]) {
    const gap = 5 + open * 12
    p.beginPath()
    p.moveTo(-3, s * (gap - 3))
    p.quadraticCurveTo(60, s * (gap + 7), 150, s * 5)
    p.lineTo(270, s * 2)
    p.lineTo(270, s * 2 + 5)
    p.lineTo(150, s * 5 + 6)
    p.quadraticCurveTo(60, s * (gap + 7) + 6, -3, s * (gap - 3) + 2)
    p.closePath()
    p.fillStyle = down(p, -20, 20, [[0, '#5d5a55'], [.3, '#f4f1ea'], [.5, '#8f8b84'], [.72, '#e9e4da'], [1, '#4b4640']])
    p.fill()
    stroke(p, '#2a1b0e70', .8)
  }
  p.restore()
}
