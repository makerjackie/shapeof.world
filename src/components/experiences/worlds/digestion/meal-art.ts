import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

const { cos, sin, PI, abs, floor, sqrt, max, min } = Math
const tau = PI * 2
const unit = (x: number) => min(1, max(0, x))
type Brush = CanvasRenderingContext2D

/** All the little imperfections stay in the same place after a reset. */
export function seed(state: number) {
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function paint(width: number, height: number, draw: (c: Brush) => void, srgb = true) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')!
  draw(pen)
  const map = new CanvasTexture(canvas)
  if (srgb) map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = RepeatWrapping
  return map
}

/** Underglaze blue. Two borders frame an uninterrupted vine of peonies. */
export function porcelain() {
  const r = seed(9)
  const width = 2048, height = 384
  return paint(width, height, c => {
    const wash = c.createLinearGradient(0, 0, 0, height)
    for (const [offset, hex] of [
      [0, '#968274'], [.18, '#ddd1b4'], [.63, '#f1e6ce'], [.8, '#f8ecd5'], [.86, '#dab58c'], [1, '#8c451e'],
    ] as const) wash.addColorStop(offset, hex)
    c.fillStyle = wash
    c.fillRect(0, 0, width, height)
    c.lineCap = c.lineJoin = 'round'
    const cobalt = '#1d4768', pale = '#396e8d'
    const line = (v: number, weight: number, color = cobalt) => {
      c.strokeStyle = color
      c.lineWidth = weight
      c.beginPath()
      for (let i = 0; i <= width; i += 4) c.lineTo(i, v * height + .34 * sin(i * tau * 8 / width + v * 12) + r() * .25)
      c.stroke()
    }
    line(.115, 3, '#88623d')
    line(.18, 5)
    line(.205, 1.8)
    line(.23, 1.4, pale)
    line(.61, 1.6, pale)
    line(.633, 4)
    line(.682, 1.4)
    line(.706, 6)
    line(.728, 1.6)
    line(.774, 2, '#a87439')
    line(.792, 4, '#a46c38')
    line(.827, 2)
    line(.842, 1.2, pale)
    const leaf = (x: number, y: number, a: number, size: number) => {
      c.save()
      c.translate(x, y)
      c.rotate(a)
      c.scale(size, size)
      c.fillStyle = r() < .65 ? cobalt : pale
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(6, -13, 25, -11, 37, -18)
      c.bezierCurveTo(28, -4, 14, 4, 0, 0)
      c.fill()
      c.strokeStyle = '#fbecce9c'
      c.lineWidth = 1.25
      c.beginPath()
      c.moveTo(3, -.5)
      c.quadraticCurveTo(14, -5, 29, -13)
      c.stroke()
      c.restore()
    }
    const pitch = width / 10
    for (let j = -1; j <= 10; j++) {
      c.save()
      c.translate((j + .42) * pitch, height * .425)
      c.strokeStyle = cobalt
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(55, -2, 58, -58, 101, -39)
      c.bezierCurveTo(144, -21, 110, 57, 173, 37)
      c.quadraticCurveTo(189, 33, pitch, 0)
      c.stroke()
      c.beginPath()
      c.moveTo(110, -33)
      c.bezierCurveTo(148, -12, 184, -44, 151, -51)
      c.bezierCurveTo(135, -55, 138, -35, 146, -41)
      c.moveTo(127, 6)
      c.bezierCurveTo(106, 17, 101, 55, 79, 40)
      c.bezierCurveTo(62, 29, 85, 18, 88, 30)
      c.stroke()
      leaf(67, -33, -.22, .86)
      leaf(61, -29, 1.96, .74)
      leaf(89, -42, 1.19, .78)
      leaf(122, -14, -.26, .7)
      leaf(116, 18, 3.85, 1.12)
      leaf(135, 29, 2.98, .82)
      leaf(138, 34, -.57, .93)
      leaf(165, 39, -.4, .69)
      c.rotate(.18 * sin(j * 3.7))
      for (let k = 0; k < 8; k++) {
        c.rotate(tau / 8)
        c.fillStyle = k % 2 ? pale : cobalt
        c.beginPath()
        c.moveTo(0, -7)
        c.bezierCurveTo(-6, -14, -23, -23, -13, -34)
        c.quadraticCurveTo(-3, -49, 3, -41)
        c.bezierCurveTo(14, -50, 17, -26, 10, -16)
        c.quadraticCurveTo(4, -14, 0, -7)
        c.fill()
        c.strokeStyle = '#ffedcf'
        c.lineWidth = 1.4
        c.stroke()
        for (let m = -1; m <= 1; m++) {
          c.beginPath()
          c.moveTo(0, -11)
          c.quadraticCurveTo(m * 8, -21, m * 7, -34 + r() * 6)
          c.stroke()
        }
      }
      c.fillStyle = cobalt
      c.beginPath()
      c.arc(0, 0, 11, 0, tau)
      c.fill()
      c.stroke()
      for (let k = 0; k < 6; k++) {
        c.rotate(tau / 6)
        c.fillStyle = '#f9eacb'
        c.fillRect(-1, 5, 2, 2)
      }
      c.restore()
    }
    // Diluted pigment pools unevenly under the transparent glaze.
    for (let i = 0; i < 12000; i++) {
      c.fillStyle = i % 2 ? '#ffeed214' : '#47280810'
      c.fillRect(r() * width, r() * height, 1 + r() * 1.5, r() * 1.8)
    }
  })
}

function noiseSource() {
  const r = seed(881)
  const values = Float32Array.from({ length: 65536 }, () => r() - .5)
  const pick = (i: number, j: number) => values[((j & 255) << 8) + (i & 255)]
  return (x: number, y: number) => {
    const i = floor(x), j = floor(y)
    let a = x - i, b = y - j
    a *= a * (3 - 2 * a)
    b *= b * (3 - 2 * b)
    return (1 - b) * ((1 - a) * pick(i, j) + a * pick(i + 1, j))
      + b * ((1 - a) * pick(i, j + 1) + a * pick(i + 1, j + 1))
  }
}

/**
 * A set of distinct cuts in one map. Warp the boundaries of the muscle bundles,
 * then draw the finer grain along each bundle's own axis.
 */
export function braise() {
  const n = noiseSource(), r = seed(2719), size = 288
  const muscles = [
    [[.19,.29,-.21], [.56,.14,.4], [.74,.52,-.08], [.2,.72,.5], [.65,.92,.1]],
    [[.18,.17,.24], [.72,.19,-.15], [.39,.73,-.58], [.82,.68,.24]],
    [[.1,.28,.6], [.67,.27,.73], [.56,.79,.21]],
    [[.25,.3,.36], [.8,.43,-.1], [.18,.78,.1], [.66,.87,-.7]],
    [[.08,.1,-.73], [.46,.37,-.42], [.83,.34,.1], [.31,.78,-.26], [.72,.93,-.65]],
  ]
  const width = size * 3, height = size * 2
  return paint(width, height, c => {
    const image = c.createImageData(width, height)
    const data = image.data
    for (let cut = 0; cut < muscles.length; cut++) {
      const lobes = muscles[cut], px = cut % 3 * size, py = floor(cut / 3) * size
      for (let j = 0; j < size; j++) for (let k = 0; k < size; k++) {
        const x = k / size, y = j / size, u = x + 21 * cut
        const grain = n(40 * u, 41 * y) * .67 + .31 * n(134 * u, 117 * y)
        const dx = x + n(u * 5, y * 4) * .146 + grain * .055 + .054 * sin(y * 8 + cut)
        const dy = y + n(u * 4, y * 4 + 26) * .22 + grain * .046 + .07 * cos(x * 11 + cut * 2.8)
        let first = 8, second = 8, tilt = 0
        for (let m = 0; m < lobes.length; m++) {
          const lobe = lobes[m], d = (dx - lobe[0]) ** 2 + (dy - lobe[1]) ** 2
          if (d < first) {
            second = first
            first = d
            tilt = lobe[2]
          } else if (d < second) second = d
        }
        const gap = sqrt(second) - sqrt(first)
        const seam = unit(1 - gap / max(.002, .018 + n(6 * u, 8 * y) * .067 + .012 * sin(17 * y + cut)))
        const angle = x + .027 * sin((y + cut) * 11) + .011 * grain - tilt * y
        const fibre = n(angle * 119, y * 32)
        const wet = .98 + .32 * grain + .44 * fibre + .35 * n(dx * 15, dy * 13)
          + .16 * (r() - .5) + .09 * sin(cut * 2.57)
        const line = max(0, abs(fibre) - .23) ** 2 * 4.7 + (seam + .11 * unit(1 - gap * 12)) * (.8 + grain)
        const i = ((py + j) * width + px + k) * 4
        data[i] = (137 + 12 * tilt + line * 77) * wet
        data[i+1] = (60 + 10 * tilt + line * 95) * wet
        data[i+2] = (28 + 6 * tilt + line * 69) * wet
        data[i+3] = 255
      }
    }
    c.putImageData(image, 0, 0)
  })
}

export type Footprint = [number, number, number, number, number, number]

/** The top of the stock is translucent; deeper strands disappear in the dark broth below. */
export function stock(footprints: Footprint[]) {
  const r = seed(723), size = 768, h = size / 2
  return paint(size, size, c => {
    const wash = c.createRadialGradient(h, h, 0, h, h, h)
    wash.addColorStop(0, '#6b2904')
    wash.addColorStop(.55, '#772804')
    wash.addColorStop(.82, '#963c06')
    wash.addColorStop(.92, '#9c4207')
    wash.addColorStop(.96, '#732506')
    wash.addColorStop(.99, '#5a1c04')
    wash.addColorStop(1, '#b16a18')
    c.fillStyle = wash
    c.fillRect(0, 0, size, size)
    for (let i = 0; i < 60; i++) {
      const a = tau * r(), radius = h * (.45 + .47 * r())
      const x = h + cos(a) * radius, y = h + sin(a) * radius
      const w = (1 + r() * 12) * (i < 14 ? 4 : 1)
      c.fillStyle = i % 3 === 0 ? '#e9910a7d' : '#9b1e0da6'
      c.beginPath()
      for (let k = 0; k <= 72; k++) {
        const t = k * tau / 72
        const d = w * (1 + .18 * cos(3 * t + a) + .11 * sin(5 * t + a * 2))
        c.lineTo(x + d * sin(t), y + d * cos(t))
      }
      c.fill()
      c.lineWidth = 1.2
      c.strokeStyle = '#ffad3c75'
      c.stroke()
    }
    for (let k = 0; k < 2800; k++) {
      const x = r() * size, y = r() * size, radius = .6 + 5 * r() ** 4
      c.fillStyle = k % 2 ? '#ef942670' : '#77100675'
      c.beginPath()
      c.arc(x, y, radius, 0, tau)
      c.fill()
      c.strokeStyle = '#ffcc7152'
      c.lineWidth = .65
      c.stroke()
    }
    // Contact shadows of the meat, greens and floating chilis in the stock.
    c.save()
    c.translate(h, h)
    c.scale(h / 1.955, h / 1.955)
    const dark = c.createRadialGradient(0,0,0,0,0,1)
    dark.addColorStop(0, '#160500')
    dark.addColorStop(.73, '#260500ee')
    dark.addColorStop(.86, '#3e0d0277')
    dark.addColorStop(1, '#46130000')
    for (const [x,z,w,d,angle,weight] of footprints) {
      c.save()
      c.translate(x + .013, z - .014)
      c.rotate(-angle)
      c.scale(w,d)
      c.globalAlpha = weight
      c.fillStyle = dark
      c.fillRect(-1,-1,2,2)
      c.restore()
    }
    c.restore()
  })
}

/** Tiled height field for animated reflections, generated once at start. */
export function ripples() {
  const m = 256
  const map = paint(m, m, c => {
    const image = c.createImageData(m, m)
    const data = image.data
    for (let j = 0, i = 0; j < m; j++) for (let k = 0; k < m; k++) {
      const x = k * tau / m, y = j * tau / m
      const a = 3 * x - 2 * y + .9 * cos(y * 4) + 1.51 * sin(y + x * 2)
      const b = 3 * y - x + sin(3 * x) + 1.6 * cos(2 * y - 3 * x)
      data[i++] = 127 + 37 * sin(a + sin(1 + b)) + 23 * cos(a - b) + 12 * sin(b * 4 + a)
      data[i++] = 127 + 42 * cos(b + cos(a - y)) + 21 * sin(a + b) + 14 * cos(a * 4)
      data[i++] = 241
      data[i++] = 255
    }
    c.putImageData(image, 0, 0)
  }, false)
  map.wrapT = RepeatWrapping
  map.repeat.set(2.4, 2.4)
  return map
}

export function wood() {
  const r = seed(117)
  return paint(128, 768, c => {
    const body = c.createLinearGradient(0, 0, 0, 768)
    body.addColorStop(0, '#8e4b28')
    body.addColorStop(.27, '#7e3c1b')
    body.addColorStop(1, '#4f210d')
    c.fillStyle = body
    c.fillRect(0, 0, 128, 768)
    for (let i = 0; i < 500; i++) {
      const x = r() * 128, y = r() * 768
      c.strokeStyle = i % 2 ? '#27120c42' : '#ffc3654a'
      c.lineWidth = r() * 1.48
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x - 2, y + r() * 98, x + 2, y + r() * 160)
      c.stroke()
    }
    for (const v of [.6, .622, .633]) {
      c.fillStyle = '#d59843'
      c.fillRect(0, v * 768, 128, v === .6 ? 7 : 3)
    }
  })
}

export function shadow() {
  return paint(384, 384, c => {
    const spread = c.createRadialGradient(192, 192, 20, 192, 192, 192)
    spread.addColorStop(0, '#110b07fb')
    spread.addColorStop(.16, '#120b07de')
    spread.addColorStop(.32, '#160c0672')
    spread.addColorStop(.8, '#170f0a13')
    spread.addColorStop(1, '#190f0a00')
    c.fillStyle = spread
    c.fillRect(0, 0, 384, 384)
  })
}

/** Leaf cuticle and fine secondary veins, shared by all of the greens. */
export function blade() {
  const n = noiseSource(), width = 256, height = 384
  return paint(width, height, c => {
    const image = c.createImageData(width, height)
    const data = image.data
    for (let j = 0, i = 0; j < height; j++) for (let k = 0; k < width; k++) {
      const x = k / width, y = 1 - j / height, edge = abs(x * 2 - 1)
      const speckle = n(x * 80, y * 146)
      const wave = n(x * 11, y * 7)
      const ray = y - .162 * edge - .076 * edge * edge + .012 * wave + .0021 * speckle
      const vein = 1 - unit(abs(sin(23 * ray)) * 8)
      const fissure = 1 - unit(abs(sin(23 * ray * 4 + 8 * edge + wave * 1.6)) * 8)
      const grain = 206 + 24 * speckle + 16 * n(81 * x, 11 * y) + 29 * wave
      data[i++] = grain + 37 * vein + 16 * fissure
      data[i++] = grain + 14 + 23 * vein + 17 * fissure
      data[i++] = grain - 5 + 14 * vein + 8 * fissure
      data[i++] = 255
    }
    c.putImageData(image, 0, 0)
  })
}
