import { detent, segment, sequence, type FocusLayout } from './focus'
import { clamp, hexRadius } from './model'
import { COUNT } from './story'

type Ctx = CanvasRenderingContext2D
const tau = Math.PI * 2
type Stops = [number, string][]
function shade(gradient: CanvasGradient, stops: Stops) {
  for (const [at, colour] of stops) gradient.addColorStop(at, colour)
  return gradient
}
function circle(c: Ctx, r: number, colour: string | CanvasGradient) {
  c.fillStyle = colour
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.fill()
}

// A turned aluminium collar with a rough, fluted outer edge. Cache this
// lighting in screen coordinates so the glint stays put as the ring turns.
function lathe() {
  const plate = document.createElement('canvas')
  plate.width = plate.height = 800
  const c = plate.getContext('2d')!
  c.translate(400, 400)
  const face = (start: number, stops: Stops) => shade(c.createConicGradient(start, 0, 0), stops)
  const radial = (stops: Stops) => shade(c.createRadialGradient(0, 0, 0, 0, 0, 400), stops)
  circle(
    c,
    400,
    radial([
      [0, '#080709'],
      [0.953, '#131419'],
      [0.964, '#393836'],
      [0.981, '#0b0a0a'],
      [0.996, '#736d63'],
      [1, '#171718'],
    ]),
  )
  const steel = face(0.63, [
    [0, '#1e1d1b'],
    [0.08, '#514f4b'],
    [0.17, '#161517'],
    [0.24, '#2e2d2e'],
    [0.314, '#a19e99'],
    [0.343, '#535252'],
    [0.379, '#262829'],
    [0.437, '#8b8986'],
    [0.481, '#f7f5ee'],
    [0.51, '#aba9a6'],
    [0.584, '#363435'],
    [0.649, '#9c9284'],
    [0.685, '#373535'],
    [0.784, '#161518'],
    [0.835, '#8b8173'],
    [0.879, '#2e2c2d'],
    [0.93, '#5f5853'],
    [1, '#1e1d1b'],
  ])
  circle(c, 388, steel)
  // Cross sections at the edge of the knurl.
  for (let i = 0; i < 144; i++) {
    c.rotate(tau / 144)
    c.fillStyle = '#080809d9'
    c.fillRect(-4, -389, 8, 45)
    c.fillStyle = '#faf1dd45'
    c.fillRect(4, -383, 2, 39)
  }
  circle(
    c,
    357,
    radial([
      [0, '#191919'],
      [0.854, '#151414'],
      [0.889, '#09090b'],
      [0.893, '#444145'],
    ]),
  )
  circle(c, 351, steel)
  circle(
    c,
    344,
    radial([
      [0, '#0b0b0d'],
      [0.78, '#111012'],
      [0.853, '#2f2c2a'],
      [0.86, '#151414'],
    ]),
  )
  circle(
    c,
    339,
    face(0.4, [
      [0, '#171617'],
      [0.25, '#2d2f31'],
      [0.484, '#605f60'],
      [0.612, '#1d1e20'],
      [0.7, '#343335'],
      [0.94, '#090909'],
      [1, '#171617'],
    ]),
  )
  for (let i = 0; i < 47; i++) {
    c.beginPath()
    c.arc(0, 0, 241 + i * 2, 0, tau)
    c.lineWidth = 0.89
    c.strokeStyle = i % 2 ? '#00000052' : '#f7f6f51a'
    c.stroke()
  }
  circle(c, 265, '#0c0c0e')
  circle(c, 258, steel)
  circle(c, 251, '#070708')
  circle(
    c,
    238,
    shade(c.createLinearGradient(-80, -280, 140, 228), [
      [0, '#060707'],
      [0.55, '#1b1a19'],
      [1, '#343232'],
    ]),
  )
  return plate
}
const cells = sequence.map((id) => {
  const { x, y } = segment(id)
  return { x: x * 64, y: -y * 64, shine: 0.5 + 0.25 * Math.sin(x * 2.9 + y * 5.74) }
})

export function dialPainter() {
  let plate: HTMLCanvasElement | undefined
  return (c: Ctx, { x, y, r }: FocusLayout['dial'], turns: number) => {
    plate ??= lathe()
    c.save()
    c.translate(x, y)
    c.scale(r / 400, r / 400)
    c.drawImage(plate, -400, -400)
    c.save()
    c.rotate(turns * detent)
    for (let i = 0; i < COUNT * 4; i++) {
      const marker = i === 0
      c.fillStyle = marker ? '#ffc65d' : i % 4 === 0 ? '#f4ede4c9' : '#e8dfd86b'
      c.fillRect(marker ? -7 : -2, -319, marker ? 14 : 4, i % 4 === 0 ? 38 : 17)
      c.rotate(detent / 4)
    }
    c.restore()
    // A short engraving on the fixed rim shows the direction of the next turn.
    if (turns < 1 || turns === COUNT) {
      const sign = turns === COUNT ? -1 : 1
      c.save()
      c.scale(sign, 1)
      c.strokeStyle = '#ffcb69'
      c.fillStyle = '#ffcb69'
      c.lineWidth = 4.2
      c.beginPath()
      c.arc(0, 0, 423, -Math.PI * 0.727, -Math.PI * 0.296)
      c.stroke()
      c.rotate(0.674)
      c.beginPath()
      c.moveTo(23, -423)
      c.lineTo(-23, -436)
      c.lineTo(-20, -410)
      c.fill()
      c.restore()
    }
    for (const [i, p] of cells.entries()) {
      c.save()
      c.translate(p.x, p.y)
      c.beginPath()
      for (let k = 0; k < 6; k++) {
        const a = (tau * k) / 6
        c.lineTo(hexRadius * 61 * Math.cos(a), hexRadius * 61 * Math.sin(a))
      }
      c.closePath()
      const chosen = i === Math.floor(turns)
      const light = clamp(turns - i)
      const hot = shade(c.createLinearGradient(-16, -42, 23, 49), [
        [0, '#94552b'],
        [p.shine * 0.67, '#f9ce7b'],
        [p.shine, '#f2b54e'],
        [p.shine + 0.17, '#b87227'],
        [1, '#804219'],
      ])
      c.fillStyle = shade(c.createLinearGradient(-37, -34, 28, 54), [
        [0, '#605f60'],
        [p.shine, '#2d2e2f'],
        [1, '#191918'],
      ])
      c.fill()
      if (light > 0 || chosen) {
        const alpha = c.globalAlpha
        c.globalAlpha *= Math.max(chosen ? 0.26 : 0, light)
        c.fillStyle = hot
        c.fill()
        c.globalAlpha = alpha
      }
      c.lineWidth = chosen ? 6 : 1.6
      c.strokeStyle = chosen ? '#ffd27a' : light > 0 ? '#fee1a7a3' : '#afafb15e'
      c.stroke()
      c.restore()
    }
    c.restore()
  }
}
