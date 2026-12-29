/** A square seal that reads 山水, mountain and water, in the old seal script: three peaks above, a stream below. White on red. */
export function drawSeal(side = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = side
  const c = canvas.getContext('2d')!, s = side / 100
  c.fillStyle = '#000'; c.fillRect(0, 0, side, side)
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(3 * s, 3 * s, 94 * s, 94 * s, 7 * s); c.fill()
  c.strokeStyle = '#000'; c.lineWidth = 6.4 * s; c.lineCap = 'round'; c.lineJoin = 'round'
  const path = (d: string) => { c.save(); c.scale(s, s); c.lineWidth = 6.4; c.stroke(new Path2D(d)); c.restore() }
  path('M19 22 V44 H81 V22 M50 12 V44')
  path('M50 55 C43 63 57 70 50 78 C46 83 50 87 50 90')
  path('M33 56 C28 61 35 64 31 69 M30 76 C25 80 32 84 28 89 M67 56 C72 61 65 64 69 69 M70 76 C75 80 68 84 72 89')
  return canvas
}
