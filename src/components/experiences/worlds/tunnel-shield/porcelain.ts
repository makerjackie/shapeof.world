import { CanvasTexture, RepeatWrapping } from 'three'
import { randomSequence } from './load'

/** Paint a sprig of flowering plum in a single wash. Coverage is the amount
 * of cobalt below the glaze. The tile wraps the bowl three times. */
export function plum() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const pen = canvas.getContext('2d')!
  pen.fillStyle = 'black'
  pen.fillRect(0, 0, 1024, 256)
  pen.fillStyle = pen.strokeStyle = 'white'
  pen.lineCap = 'round'
  const rng = randomSequence(312)
  function dab(x: number, y: number, r: number, opacity: number) {
    pen.beginPath()
    pen.arc(x, y, r, 0, Math.PI * 2)
    pen.globalAlpha = opacity
    pen.fill()
  }
  function stroke(curve: string, size: number, opacity: number) {
    pen.globalAlpha = opacity
    pen.lineWidth = size
    pen.stroke(new Path2D(curve))
  }
  function leaf(x: number, y: number, theta: number, length: number, width: number) {
    pen.save()
    pen.translate(x, y)
    pen.rotate(theta)
    pen.scale(length / 100, width / 30)
    pen.globalAlpha = 0.59 + 0.34 * rng()
    pen.fill(new Path2D('M0 0 Q33 -38 100 -4 Q65 -5 46 5 Q16 19 0 0'))
    pen.strokeStyle = 'black'
    stroke('M-1 1 Q33 -9 75 -7', 2, 0.36)
    pen.restore()
  }
  function flower(x: number, y: number, size: number) {
    pen.save()
    pen.translate(x, y)
    pen.scale(size, size)
    pen.rotate(rng() * 6)
    pen.fillStyle = 'black'
    dab(0, 0, 28, 0.87)
    pen.fillStyle = 'white'
    for (let i = 0; i < 5; i++) {
      pen.rotate(Math.PI * 0.4)
      const petal = new Path2D('M5 -3 C23 -51 55 -6 31 6 Q28 15 6 3')
      pen.globalAlpha = 0.28 + rng() * 0.39
      pen.fill(petal)
      pen.globalAlpha = 0.9
      pen.lineWidth = 2.6
      pen.stroke(petal)
      for (let j = -1; j <= 1; j++) {
        const d = 12 + 7 * rng()
        stroke('M0 0 L' + d + ' ' + j * 6, 0.97, 0.91)
        dab(d, j * 6, 1.84, 0.97)
      }
    }
    dab(0, 0, 5, 0.82)
    pen.restore()
  }
  for (const shift of [-1024, 0, 1024]) {
    pen.save()
    pen.translate(shift, 0)
    // One continuous branch crosses the seam.
    const trunk = 'M0 157 Q116 176 192 136 Q340 50 448 117 C608 223 741 153 838 117 Q897 88 1024 157'
    stroke(trunk, 9, 0.62)
    stroke(trunk, 3, 0.94)
    stroke(
      'M72 163 C136 157 131 91 207 90 M420 102 Q327 53 277 42 M458 121 Q521 158 576 94 Q607 52 702 55 M542 118 Q565 95 555 63 M709 152 Q782 114 758 51 M835 118 Q902 96 969 53',
      4.8,
      0.92,
    )
    stroke(
      'M220 122 Q307 114 332 185 M327 173 Q369 197 384 205 M645 166 Q706 167 768 204 M879 106 Q837 110 855 68',
      3,
      0.76,
    )
    for (const [x, y, a, l, b] of [
      [20, 159, 0.38, 88, 29],
      [52, 162, -2.27, 66, 30],
      [114, 148, -1.7, 64, 25],
      [119, 149, -1.29, 107, 34],
      [209, 128, 0.4, 76, 23],
      [230, 122, -0.38, 47, 18],
      [313, 155, -0.05, 76, 33],
      [319, 168, 2.76, 76, 39],
      [385, 87, -0.92, 49, 21],
      [393, 88, -1.96, 72, 26],
      [485, 133, -1.73, 85, 27],
      [495, 138, 1.69, 47, 21],
      [540, 120, -1.82, 94, 27],
      [565, 104, 0.27, 57, 25],
      [637, 63, 0.44, 70, 31],
      [656, 166, 2.45, 66, 24],
      [674, 166, 0.84, 72, 38],
      [757, 116, -2.24, 85, 26],
      [784, 136, 0.79, 70, 26],
      [819, 124, 1.5, 87, 40],
      [902, 112, 1.12, 93, 39],
      [924, 92, -1.92, 53, 26],
      [938, 122, -0.31, 63, 21],
    ])
      leaf(x, y, a, l, b)
    for (const p of [
      [204, 87, 1.31],
      [282, 50, 0.66],
      [415, 159, 0.9],
      [562, 50, 0.44],
      [706, 55, 0.83],
      [755, 70, 0.47],
      [824, 95, 1.04],
      [977, 53, 0.67],
    ]) {
      flower(p[0], p[1], p[2])
    }
    for (const [x, y] of [
      [380, 204],
      [327, 188],
      [161, 76],
      [460, 63],
      [612, 126],
      [698, 106],
      [765, 201],
      [880, 59],
    ]) {
      dab(x, y, 5 + 6 * rng(), 0.87)
      dab(x - 8, y - 11, 3, 0.8)
    }
    pen.restore()
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = RepeatWrapping
  map.anisotropy = 4
  return map
}
