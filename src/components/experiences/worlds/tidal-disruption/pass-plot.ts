import { FIRST_PASS, LIMIT, orbitOf, type Pass, type Side } from './pass'

const TAU = 2 * Math.PI
const ENLARGE = 32
const AMBER = '#ffb566', BLUE = '#8fdcff'
const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = color; c.fill()
}
function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r)
}

function star(c: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  glow(c, x, y, radius * 2.65, '#f6642699')
  const g = c.createRadialGradient(x - radius * .24, y - radius * .22, 0, x, y, radius)
  g.addColorStop(0, '#fff7cb'); g.addColorStop(.67, '#ffbc4d'); g.addColorStop(.94, '#fc7124'); g.addColorStop(1, '#ffcea1')
  c.beginPath(); c.arc(x, y, radius, 0, TAU); c.fillStyle = g; c.fill()
  c.save(); c.clip()
  for (let i = 1; i < 480; i++) {
    const a = i * 2.39996 + .17 * Math.sin(91 * i), r = radius * Math.sqrt(i / 480)
    dot(c, x + r * Math.cos(a), y + r * Math.sin(a), radius * (.012 + .032 * Math.sin(41 * i) ** 2), i % 3 ? '#ffffef44' : '#dc45082a')
  }
  c.restore()
}

/** A plan view. Black-hole symbol and luminous stream widths are schematic. */
export function drawPass(c: CanvasRenderingContext2D, box: HTMLElement, pass: Pass) {
  const { canvas } = c, w = canvas.clientWidth, h = canvas.clientHeight
  const dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(1.5e6 / Math.max(1, w * h)))
  const width = Math.round(w * dpr), height = Math.round(h * dpr)
  if (width !== canvas.width || height !== canvas.height) { canvas.width = width; canvas.height = height }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  const x = box.offsetLeft + box.offsetWidth * .35, y = box.offsetTop + box.offsetHeight * .5
  const px = Math.max(.70, Math.min(box.offsetWidth / 3.75, box.offsetHeight / 2.7) / LIMIT)
  const { radius, side } = pass, torn = radius < LIMIT, orbit = orbitOf(radius)

  function point(theta: number, offset: number, first = false) {
    const u = Math.cos(theta)
    let r = first ? 2 * FIRST_PASS / (1 + u) : orbit.distance(theta)
    if (torn && offset && theta >= orbit.release) {
      // Match the magnified star at release. Reduce the exaggeration
      // downstream so the bound stream never folds through the origin.
      const gap = orbit.distance(theta, offset) - r
      const length = Math.abs(gap)
      const shown = length <= 1 ? length : 1 + .14 * Math.tanh((length - 1) / .14)
      r += gap + (ENLARGE - 1) * Math.sign(gap) * shown
    }
    return { x: x + px * r * u, y: y - px * r * Math.sin(theta) }
  }
  const solar = point(0, 0)
  const pin = (side: Side) => {
    const sign = side === 'near' ? -1 : 1
    return torn ? point(0, sign) : { x: solar.x + sign * ENLARGE * px, y }
  }

  c.fillStyle = '#060a13'; c.fillRect(0, 0, w, h)
  glow(c, x, y, px * 340, '#1b345197')
  for (let i = 1; i <= 600; i++) {
    c.fillStyle = i % 7 ? '#bbdcff55' : '#ffeaccaa'
    c.fillRect(w * ((i * 9871) % 13037) / 13037, h * ((i * i * 677) % 15527) / 15527, i % 8 ? .9 : 1.45, 1)
  }
  c.beginPath(); c.arc(x, y, LIMIT * px, 0, TAU)
  c.fillStyle = '#76c3ff08'; c.fill()
  c.strokeStyle = '#93d7ffb3'; c.lineWidth = 1.4; c.setLineDash([5, 6]); c.stroke(); c.setLineDash([])

  const hole = .18 * LIMIT * px
  glow(c, x, y, hole * 3.4, '#ff956b9a')
  for (let i = 0; i < 20; i++) {
    c.beginPath(); c.arc(x, y, hole * (1.05 + .023 * i), 0, TAU)
    c.lineWidth = 1; c.strokeStyle = i % 3 ? '#e784393d' : '#ffcea550'; c.stroke()
  }
  dot(c, x, y, hole * 1.05, '#ffe0bd')
  dot(c, x, y, hole, '#020308')

  c.lineCap = 'round'; c.lineJoin = 'round'
  function line(start: number, offset: number, color: string, width: number, first = false) {
    c.strokeStyle = color; c.lineWidth = width; c.beginPath()
    for (let i = 0; i <= 150; i++) {
      const p = point(start + (2.52 - start) * i / 150, offset, first)
      c.lineTo(p.x, p.y)
    }
    c.stroke()
  }
  if (radius !== FIRST_PASS) {
    line(-2.52, 0, '#c6d7ee78', 1.3, true)
    const a = point(0, 0, true)
    c.beginPath(); c.arc(a.x, a.y, ENLARGE * px, 0, TAU)
    c.strokeStyle = '#bdd3f1a3'; c.setLineDash([2, 4]); c.stroke(); c.setLineDash([])
  }
  line(-2.52, 0, '#ffd3989a', 1.7)
  function stream(which: Side, sign: number, color: string) {
    c.save()
    if (side && side !== which) c.globalAlpha = .42
    line(orbit.release, sign * .89, color + '15', px * 22)
    for (let i = 1; i <= 13; i++) line(orbit.release, sign * (.68 + i * .028), color + '33', px * 4)
    line(orbit.release, sign, color, 1.6)
    c.restore()
  }
  if (torn) {
    stream('near', -1, BLUE); stream('far', 1, AMBER)
    const release = point(orbit.release, 0)
    // The translucent star marks the two points where the streams part.
    c.save(); c.globalAlpha = .42
    star(c, release.x, release.y, ENLARGE * px)
    c.restore()
  } else star(c, solar.x, solar.y, ENLARGE * px)
  if (side) {
    const p = pin(side)
    c.beginPath(); c.arc(p.x, y, 15, 0, TAU)
    c.lineWidth = 1.4; c.strokeStyle = side === 'near' ? BLUE : AMBER; c.stroke()
  }
  // Flow marks show direction, not elapsed time or orbital speed.
  for (const offset of torn ? [-1, 1] : [0]) {
    const a = torn ? .9 : .65, p = point(a, offset), q = point(a + .01, offset)
    c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(q.y - p.y, q.x - p.x))
    c.beginPath(); c.moveTo(-6, -4); c.lineTo(4, 0); c.lineTo(-6, 4)
    c.strokeStyle = '#fff9e8'; c.lineWidth = 2; c.stroke(); c.restore()
  }
  const tracer = (fraction: number) => {
    const theta = orbit.release + (1.35 - orbit.release) * fraction
    return point(theta, side === 'near' ? -1 : 1)
  }
  return { solar, pin, px, tracer }
}
