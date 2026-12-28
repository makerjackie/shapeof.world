import {
  type Pen, type View, Layer, across, clamp, down, glow, oval, ramp, rect, stroke,
} from './draw'

/** Each segment of the rolled rim catches a different part of the studio light. */
function lip(p: Pen, h: number, near: boolean) {
  p.save()
  p.translate(0, -h)
  const rim = new Path2D()
  if (near) {
    rim.moveTo(-557, -30)
    rim.bezierCurveTo(-520, -27, -502, 5, -466, 24)
    rim.bezierCurveTo(-336, 94, 75, 93, 313, 61)
    rim.bezierCurveTo(446, 43, 515, 23, 511, -1)
  } else {
    rim.moveTo(-557, -30)
    rim.bezierCurveTo(-537, -42, -473, -25, -429, -41)
    rim.bezierCurveTo(-214, -104, 298, -83, 456, -35)
    rim.bezierCurveTo(496, -23, 511, -11, 511, -1)
  }
  const glare = across(p, -559, 513, [
    [0, '#ffffff'], [.021, '#70dfed'], [.034, '#253648'], [.055, '#eef9ff'],
    [.1, '#a2f9ff'], [.19, '#d3fbff'], [.23, '#528d9e'], [.31, '#aad3d8'],
    [.37, '#377289'], [.53, '#6694a6'], [.7, '#c6eef3'], [.78, '#4a7581'],
    [.86, '#e6b792'], [.904, '#fff3cc'], [.931, '#513626'], [.951, '#f6ecdd'],
    [.97, '#f2bb82'], [1, '#c5f7ff'],
  ])
  p.lineCap = 'round'
  p.globalAlpha = near ? .98 : .84
  const line = (dy: number, w: number, tone: string | CanvasGradient) => {
    p.save()
    p.translate(0, dy)
    p.strokeStyle = tone
    p.lineWidth = w
    p.stroke(rim)
    p.restore()
  }
  line(3.2, 19, '#071522a0')
  line(.5, 15.5, glare)
  line(1, 10.5, '#0a202bae')
  line(-2, 4, '#020c17cc')
  line(-5, 1.6, '#f1ffffce')
  line(6.5, 3, glare)
  line(8.3, 1.6, '#f9ffff7e')
  line(1, 2.4, across(p, -557, 513, [
    [0, '#fffcea'], [.14, '#e8ffffcf'], [.43, '#7eb2bf00'], [.64, '#ccfaff44'],
    [.79, '#ffead900'], [.913, '#fff9e4f8'], [.954, '#ffcb86be'], [1, '#fffefcfa'],
  ]))
  if (near) {
    glow(p, -416, 42, 134, 10, '#bdffffac', .55, .263)
    glow(p, -383, 46, 60, 4, '#ffffffea', .56, .20)
    glow(p, 415, 42, 81, 6, '#fff9d8ce', .53, -.216)
    glow(p, 82, 79, 121, 3.4, '#d2feffbf', .41, -.029)
  }
  p.restore()
}

function side(p: Pen, h: number) {
  p.beginPath()
  p.moveTo(-496, -h + 2)
  p.lineTo(-489, -127)
  p.bezierCurveTo(-488, -76, -470, -57, -387, -37)
  p.bezierCurveTo(-184, 12, 188, 12, 384, -37)
  p.bezierCurveTo(466, -57, 489, -75, 489, -127)
  p.lineTo(496, -h + 2)
  p.bezierCurveTo(367, -h + 101, -367, -h + 101, -496, -h + 2)
  p.closePath()
}

function rear(p: Pen, h: number) {
  // Far wall and the inner surface of the rolled glass spout.
  side(p, h)
  p.fillStyle = across(p, -500, 500, [
    [0, '#2c8495d2'], [.019, '#04121ab3'], [.052, '#89dbe68e'], [.071, '#031621aa'],
    [.105, '#0532416d'], [.22, '#4fc9df21'], [.38, '#061c2a27'], [.67, '#0d243332'],
    [.79, '#6ec7d017'], [.861, '#0816264d'], [.925, '#b1cfd226'], [.936, '#ffb87968'],
    [.955, '#080d1eae'], [.97, '#ffe3af77'], [.987, '#042831c3'], [1, '#fff3c7af'],
  ])
  p.fill()
  oval(p, 0, -h + 2, 500, 77, '#a0e4ee0b')
  lip(p, h, false)
  p.save()
  p.translate(0, -h)
  p.beginPath()
  p.moveTo(-554, -29)
  p.bezierCurveTo(-501, -23, -475, -34, -420, -40)
  p.bezierCurveTo(-450, -7, -453, 54, -494, 112)
  p.bezierCurveTo(-497, 36, -538, -4, -554, -29)
  p.fillStyle = ramp(p, -551, -18, -454, 48, [
    [0, '#89e3f7af'], [.11, '#0d3845a1'], [.24, '#9fe5f871'], [.35, '#15384987'],
    [.39, '#d2ffffba'], [.42, '#89cae28b'], [.53, '#00324360'], [1, '#0e324900'],
  ])
  p.fill()
  p.beginPath()
  p.moveTo(-556, -29)
  p.quadraticCurveTo(-505, 7, -494, 108)
  stroke(p, '#e4ffffcf', 3.2)
  p.restore()
  for (const d of [-1, 1]) {
    p.save()
    p.scale(d, 1)
    p.beginPath()
    p.moveTo(509, -h - 4)
    p.bezierCurveTo(511, -h + 13, 495, -h + 18, 495, -h + 53)
    p.lineTo(488, -118)
    p.quadraticCurveTo(484, -62, 405, -51)
    stroke(p, d < 0 ? '#9ff3fec2' : '#ffeacbcd', 3.6)
    p.beginPath()
    p.moveTo(472, -h + 21)
    p.lineTo(463, -133)
    p.quadraticCurveTo(462, -90, 412, -84)
    stroke(p, '#01131b9d', 6)
    stroke(p, '#b3f5f980', 2.3)
    p.restore()
  }
  oval(p, 0, -102, 478, 89, '#041322c9', '#91dce865', 4)
}

/** Camera-facing cylindrical highlights. The reflected ray turns twice the normal angle. */
function reflection(p: Pen) {
  const g = p.createLinearGradient(-494, 0, 494, 0)
  for (let i = 0; i <= 212; i++) {
    const u = i / 212
    const angle = Math.asin(u * 2 - 1)
    const edge = (1 - Math.cos(angle)) ** 5
    const light = (a: number, w: number, power = 2) => Math.exp(-(Math.abs((angle * 2 - a) / w) ** power))
    const cool = .15 * light(-1.37, .28) + .22 * light(-1.96, .10, 6)
      + .44 * light(-2.17, .048) + .052 * light(-.65, .21) + .135 * light(1.32, .076, 4)
    const warm = .26 * light(2.07, .068, 4) + .08 * light(1.83, .19)
    const opacity = .015 + .54 * edge + cool + warm
    const r = warm / opacity
    g.addColorStop(u, 'rgba(' + (170 + 85 * r) + ',' + (235 - 30 * r) + ',' + (245 - 101 * r) + ',' + clamp(opacity) + ')')
  }
  return g
}

function graduations(p: Pen, h: number, capacity: number) {
  // Printed marks are projected onto the near wall. Labels sit at the projected height.
  const tick = Math.max(1, Math.round(capacity / 20))
  const level = (v: number) => -70 - (h - 160) * v / capacity
  const bow = (v: number, x: number) => (95 - 17 * v / capacity) * Math.sqrt(1 - (x / 493) ** 2)
  p.save()
  p.lineCap = 'round'
  p.font = '500 36px "Helvetica Neue", Arial, sans-serif'
  p.textAlign = 'left'
  p.textBaseline = 'middle'
  for (let v = tick; v <= capacity; v += tick) {
    const major = v % (tick * 4) === 0 || v === capacity
    const mid = v % (tick * 2) === 0
    const last = major ? -278 : mid ? -316 : -347
    p.beginPath()
    for (let x = -395; x <= last; x += 4) p.lineTo(x, level(v) + bow(v, x))
    stroke(p, '#08253660', major ? 7.6 : 5.3)
    stroke(p, major ? '#e7f9edc4' : mid ? '#e2f4e9a0' : '#c7eedf89', major ? 4.7 : 3.1)
    if (major) {
      p.save()
      p.translate(last + 14, level(v) + bow(v, last) + 4)
      p.transform(.86, .086, 0, 1, 0, 0)
      p.strokeStyle = '#082029a3'
      p.lineWidth = 4.9
      p.strokeText(String(v), 0, 0)
      p.fillStyle = '#ecf7e9e6'
      p.fillText(String(v), 0, 0)
      if (v === capacity) {
        p.font = '500 28px "Helvetica Neue", Arial, sans-serif'
        p.strokeText('mL', 73, 3)
        p.fillText('mL', 73, 3)
      }
      p.restore()
    }
  }
  p.restore()
}

function front(p: Pen, h: number, capacity: number) {
  p.save()
  side(p, h)
  p.clip()
  rect(p, -500, -h, 1000, h, reflection(p))
  // Softbox ends and flags break up the long bands of reflected light.
  rect(p, -500, -h, 1000, h, across(p, -500, 500, [
    [0, '#07101ce8'], [.007, '#d9ffffba'], [.014, '#091d30ea'], [.022, '#1c4c55aa'],
    [.027, '#b8f5f9af'], [.034, '#273c4d46'], [.047, '#090e1a95'], [.062, '#1c445048'],
    [.088, '#6cb7c72a'], [.097, '#02091250'], [.175, '#0a111c00'], [.25, '#020a1300'],
    [.78, '#05142400'], [.84, '#0120364b'], [.865, '#0e253000'], [.927, '#0214232b'],
    [.949, '#04091480'], [.96, '#1926397e'], [.972, '#0b1728d0'], [.982, '#ffc48691'],
    [.988, '#081625d0'], [.995, '#ffefbfde'], [1, '#c6f9fab0'],
  ]))
  for (const [x, width, off, tone] of [
    [-485, 3.6, .03, '#dcffffd9'], [-468, 7, .0, '#b5fbffcd'], [-438, 5, .14, '#e0ffffc7'],
    [-421, 26, .21, '#cbf6fe68'], [-365, 14, .18, '#80edff17'], [314, 11, .08, '#98eaff42'],
    [383, 6, .30, '#ffa77153'], [423, 24, .08, '#ffcb8c77'], [440, 4.3, .18, '#fff9d3de'],
    [468, 4, .03, '#fee7c6b6'], [485, 6.6, .06, '#b6dbe7ae'],
  ] as const) {
    const colorless = tone.slice(0, 7) + '00'
    const y = -h * (1 - off)
    p.beginPath()
    p.moveTo(x, y)
    p.lineTo(x + width, y)
    p.lineTo(x + width - Math.sign(x) * 7, -95)
    p.lineTo(x - Math.sign(x) * 7, -95)
    p.closePath()
    p.fillStyle = down(p, y, -95, [
      [0, colorless], [.116, tone], [.26, tone], [.42, colorless], [.78, tone], [1, colorless],
    ])
    p.fill()
  }
  glow(p, -411, -h * .79, 50, 168, '#9de7fc4f')
  glow(p, 432, -h * .85, 44, 239, '#ffe6b832')
  glow(p, -381, -196, 48, 148, '#b7f5ff4f')
  // Thick, polished bottom. The bright arc sits above a dark internal-reflection band.
  const base = across(p, -485, 485, [
    [0, '#07111e'], [.06, '#90dfeb'], [.13, '#e9ffff'], [.18, '#286382'],
    [.34, '#76b5bc'], [.56, '#1c4453'], [.68, '#81a2a5'], [.79, '#5e98a3'],
    [.91, '#ffe7b8'], [.945, '#b57750'], [1, '#101d2c'],
  ])
  for (const [dy, width, tone] of [
    [8, 32, '#0a1825e9'], [9, 17, base], [11, 8, '#000d1bac'],
    [0, 3, '#ccf9f7b7'], [-9, 7, '#09202a9b'], [-13, 3, base],
  ] as const) {
    p.beginPath()
    p.ellipse(0, -112 + dy, 477, 90, 0, 0, Math.PI)
    stroke(p, tone, width)
  }
  p.restore()
  lip(p, h, true)
  graduations(p, h, capacity)
  glow(p, -440, -65, 48, 6, '#d9ffffc5', .54, .397)
  glow(p, 378, -40, 67, 6, '#ffefcdc0', .55, -.286)
}

export class Vessel {
  private back = new Layer()
  private face = new Layer()
  draw(p: Pen, v: View, near: boolean, dpr: number) {
    const { h, low, cup } = v
    const k = clamp(cup.width * dpr / 1000, .33, low ? .58 : 1.16)
    const cache = near ? this.face : this.back
    const pixels = Math.ceil(1180 * k)
    const rows = Math.ceil((h + 150) * k)
    const image = cache.paint(h.toFixed(2) + '/' + cup.capacity, pixels, rows, g => {
      g.scale(pixels / 1180, rows / (h + 150))
      g.translate(589, h + 127)
      if (near) front(g, h, cup.capacity)
      else rear(g, h)
    })
    p.drawImage(image, -589, -h - 127, 1180, h + 150)
  }
  dispose() {
    this.back.dispose()
    this.face.dispose()
  }
}
