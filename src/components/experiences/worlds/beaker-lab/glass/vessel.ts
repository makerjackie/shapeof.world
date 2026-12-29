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
    [0, '#ffffff'], [.021, '#a5bfb0'], [.034, '#2e3d36'], [.055, '#f6f8f5'],
    [.1, '#cfdbc6'], [.19, '#e8eee4'], [.23, '#728379'], [.31, '#c0cac4'],
    [.37, '#4a6d5d'], [.53, '#829088'], [.7, '#dce1d8'], [.78, '#556c61'],
    [.86, '#dbc1ad'], [.904, '#f6f0db'], [.931, '#664e40'], [.951, '#f3ede5'],
    [.97, '#e1c3a4'], [1, '#e1e8dc'],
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
  line(3.2, 19, '#0f1c16a0')
  line(.5, 15.5, glare)
  line(1, 10.5, '#14231cae')
  line(-2, 4, '#09140fcc')
  line(-5, 1.6, '#f8faf6ce')
  line(6.5, 3, glare)
  line(8.3, 1.6, '#fcfdfb7e')
  line(1, 2.4, across(p, -557, 513, [
    [0, '#fbfaf0'], [.14, '#f3f6f1cf'], [.43, '#9ba9a100'], [.64, '#e5ebe044'],
    [.79, '#f9ede400'], [.913, '#faf7ecf8'], [.954, '#ebcea9be'], [1, '#fefefdfa'],
  ]))
  if (near) {
    glow(p, -416, 42, 134, 10, '#dde5d7ac', .55, .263)
    glow(p, -383, 46, 60, 4, '#ffffffea', .56, .20)
    glow(p, 415, 42, 81, 6, '#f8f5e3ce', .53, -.216)
    glow(p, 82, 79, 121, 3.4, '#e8ede4bf', .41, -.029)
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
    [0, '#45725dd2'], [.019, '#0b1611b3'], [.052, '#b1c5ba8e'], [.071, '#0c1b14aa'],
    [.105, '#1631246d'], [.22, '#8ba99721'], [.38, '#11221a27'], [.67, '#18292132'],
    [.79, '#98ada017'], [.861, '#111f194d'], [.925, '#c2c9c526'], [.936, '#e9c29f68'],
    [.955, '#0f1a15ae'], [.97, '#f2e2c677'], [.987, '#11261cc3'], [1, '#f6efd7af'],
  ])
  p.fill()
  oval(p, 0, -h + 2, 500, 77, '#c3d3ca0b')
  lip(p, h, false)
  p.save()
  p.translate(0, -h)
  p.beginPath()
  p.moveTo(-554, -29)
  p.bezierCurveTo(-501, -23, -475, -34, -420, -40)
  p.bezierCurveTo(-450, -7, -453, 54, -494, 112)
  p.bezierCurveTo(-497, 36, -538, -4, -554, -29)
  p.fillStyle = ramp(p, -551, -18, -454, 48, [
    [0, '#b8cfc2af'], [.11, '#1c352aa1'], [.24, '#c7d9ce71'], [.35, '#233a2f87'],
    [.39, '#e8ede4ba'], [.42, '#b0c2b88b'], [.53, '#14302360'], [1, '#1e382c00'],
  ])
  p.fill()
  p.beginPath()
  p.moveTo(-556, -29)
  p.quadraticCurveTo(-505, 7, -494, 108)
  stroke(p, '#f1f4efcf', 3.2)
  p.restore()
  for (const d of [-1, 1]) {
    p.save()
    p.scale(d, 1)
    p.beginPath()
    p.moveTo(509, -h - 4)
    p.bezierCurveTo(511, -h + 13, 495, -h + 18, 495, -h + 53)
    p.lineTo(488, -118)
    p.quadraticCurveTo(484, -62, 405, -51)
    stroke(p, d < 0 ? '#cdd9c4c2' : '#f6ebdacd', 3.6)
    p.beginPath()
    p.moveTo(472, -h + 21)
    p.lineTo(463, -133)
    p.quadraticCurveTo(462, -90, 412, -84)
    stroke(p, '#0917109d', 6)
    stroke(p, '#d5dece80', 2.3)
    p.restore()
  }
  oval(p, 0, -102, 478, 89, '#0d1c15c9', '#b7c9bf65', 4)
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
    stroke(p, '#152a2060', major ? 7.6 : 5.3)
    stroke(p, major ? '#e7f9edc4' : mid ? '#e2f4e9a0' : '#dadfd689', major ? 4.7 : 3.1)
    if (major) {
      p.save()
      p.translate(last + 14, level(v) + bow(v, last) + 4)
      p.transform(.86, .086, 0, 1, 0, 0)
      p.strokeStyle = '#12211aa3'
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
    [0, '#0e1814e8'], [.007, '#ebf0e8ba'], [.014, '#14261eea'], [.022, '#2b4438aa'],
    [.027, '#d7e0d1af'], [.034, '#30413946'], [.047, '#0f171395'], [.062, '#29403648'],
    [.088, '#93a69b2a'], [.097, '#08110d50'], [.175, '#10191500'], [.25, '#08110d00'],
    [.78, '#0e1d1600'], [.84, '#10281d4b'], [.865, '#18272000'], [.927, '#0c1c152b'],
    [.949, '#0a120e80'], [.96, '#2230297e'], [.972, '#14211bd0'], [.982, '#ebcba991'],
    [.988, '#111f18d0'], [.995, '#f4ecd1de'], [1, '#dfe6dab0'],
  ]))
  for (const [x, width, off, tone] of [
    [-485, 3.6, .03, '#edf1ead9'], [-468, 7, .0, '#d9e2d2cd'], [-438, 5, .14, '#eff3ecc7'],
    [-421, 26, .21, '#e4eadf68'], [-365, 14, .18, '#b6d0c117'], [314, 11, .08, '#c5dace42'],
    [383, 6, .30, '#e7b79a53'], [423, 24, .08, '#eccfad77'], [440, 4.3, .18, '#f8f4e0de'],
    [468, 4, .03, '#f5e8d6b6'], [485, 6.6, .06, '#ced4c9ae'],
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
  glow(p, -411, -h * .79, 50, 168, '#cbd7c24f')
  glow(p, 432, -h * .85, 44, 239, '#f3e5cc32')
  glow(p, -381, -196, 48, 148, '#dae3d34f')
  // Thick, polished bottom. The bright arc sits above a dark internal-reflection band.
  const base = across(p, -485, 485, [
    [0, '#0e1a14'], [.06, '#b8cbc0'], [.13, '#f4f6f2'], [.18, '#3e6553'],
    [.34, '#95a49b'], [.56, '#2a4237'], [.68, '#929a95'], [.79, '#7c8b82'],
    [.91, '#f3e6cc'], [.945, '#ad8b76'], [1, '#18251f'],
  ])
  for (const [dy, width, tone] of [
    [8, 32, '#121f19e9'], [9, 17, base], [11, 8, '#091610ac'],
    [0, 3, '#e2e7deb7'], [-9, 7, '#13221b9b'], [-13, 3, base],
  ] as const) {
    p.beginPath()
    p.ellipse(0, -112 + dy, 477, 90, 0, 0, Math.PI)
    stroke(p, tone, width)
  }
  p.restore()
  lip(p, h, true)
  graduations(p, h, capacity)
  glow(p, -440, -65, 48, 6, '#ebf0e8c5', .54, .397)
  glow(p, 378, -40, 67, 6, '#f7eedbc0', .55, -.286)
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
