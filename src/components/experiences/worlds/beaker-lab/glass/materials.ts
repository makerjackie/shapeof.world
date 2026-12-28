import type { CupFrame } from '../frame'
import { type Pen, type View, across, clamp, down, glow, mix, noise, oval, rect, smooth, stroke, tau } from './draw'

const pigments = {
  copper: { shade: '#064391', body: '#219cf9', edge: '#a8ecff', dark: [0, 33, 91], bright: [49, 184, 255], gain: 3.9,
    descent: .82, spread: 1.23, fleck: 1.3 },
  iron: { shade: '#481711', body: '#ac431d', edge: '#ffac65', dark: [52, 8, 3], bright: [212, 87, 32], gain: 5.2,
    descent: .93, spread: 1.12, fleck: 1.82 },
  silver: { shade: '#848e9d', body: '#e4e4dc', edge: '#fffdf4', dark: [104, 110, 119], bright: [255, 252, 239], gain: 2.1,
    descent: 1.12, spread: 1.02, fleck: 2.14 },
} as const

export function pigment(cup: CupFrame) {
  const id = cup.reaction?.id
  return id === 'iron' || id === 'copper' || id === 'silver' ? pigments[id] : undefined
}

/** Coverage is an optical animation of the model's metal amount, never free flocs. */
export function coating(cup: CupFrame) {
  const r = cup.reaction
  if (r?.id !== 'plate' || r.solid <= 0) return 0
  let amount = r.solid
  for (const e of cup.impacts) amount -= Math.max(0, e.solid) * (1 - smooth(.04, .93, e.age))
  return clamp(amount / Math.max(1e-9, r.solid + r.left))
}

function plate(p: Pen, v: View) {
  const { cup, low } = v
  const cover = coating(cup)
  const h = Math.min(450, -v.y - 144)
  if (h < 1) return
  p.save()
  // The contact edge and its occlusion share one transform. The long cast
  // shadow is softer and runs away from the key light along the glass base.
  glow(p, 85, -106, 268, 37, '#000914eb', .71, -.087)
  glow(p, -57, -63, 96, 21, '#01050afe', .8)
  p.translate(38, -79)
  p.rotate(-.255)
  glow(p, 7, 6, 169, 19, '#00040aff', .81)
  glow(p, 31, 15, 112, 8, cover > .25 ? '#b85c3373' : '#729cac59')
  rect(p, -111, -1, 236, 13, down(p, 0, 12, [
    [0, '#01050aff'], [.31, '#01070ef1'], [1, '#00102100'],
  ]))
  // Flat strip, seen obliquely. The beveled edge has its own narrow reflection.
  rect(p, -108, -h, 233, h, across(p, 108, 125, [
    [0, '#0c273b'], [.27, '#4b6f79'], [.9, '#a2cdd6'], [1, '#f6f8f6'],
  ]))
  if (cover > 0) {
    p.globalAlpha = smooth(.10, .90, cover)
    rect(p, 108, -h, 17, h, across(p, 108, 125, [
      [0, '#651a13'], [.42, '#9a4320'], [.93, '#e69358'], [1, '#ffd58e'],
    ]))
    p.globalAlpha = 1
  }
  p.beginPath()
  p.roundRect(-112, -h - 5, 222, h + 5, 5)
  p.fillStyle = across(p, -112, 110, [
    [0, '#e6f8ff'], [.03, '#6591aa'], [.13, '#7a999e'], [.39, '#b3c8cb'],
    [.55, '#90a5ad'], [.88, '#455d69'], [.99, '#bcd4d8'], [1, '#fff4d1'],
  ])
  p.fill()
  stroke(p, cover > .9 ? '#ebae79' : '#dae7e8', 2.4)
  p.clip()
  if (cover > 0) {
    const copper = across(p, -112, 110, [
      [0, '#6b2318'], [.06, '#bf522a'], [.21, '#de865d'], [.28, '#f9b47e'],
      [.39, '#d27544'], [.69, '#9f3e24'], [.87, '#742715'], [1, '#bd5a35'],
    ])
    // Crystallites first occupy isolated scratches. Their irregular fronts
    // coalesce into a continuous copper film, retaining a finely pitted face.
    p.globalAlpha = smooth(.15, .84, cover)
    rect(p, -112, -h - 6, 224, h + 7, copper)
    p.globalAlpha = 1
    const n = low ? 45 : 133
    const specks = ['#49201594', '#69241678', '#fa975d77', '#ffcc8888']
    p.lineJoin = 'bevel'
    for (let i = 0; i < n; i++) {
      const k = cup.seed + i * 571
      const x = -112 + 224 * noise(k)
      const y = -h * noise(k + 1)
      const start = noise(k + 2) ** 1.72 * .81
      const growth = smooth(start, start + .17, cover)
      if (!growth) continue
      const span = growth * (low ? 1.6 : 1) * (12 + 38 * noise(k + 3))
      const lean = (noise(k + 4) - .5) * .82
      const width = span * (.096 + .17 * noise(k + 5))
      const segments = low ? 4 : 7
      p.beginPath()
      p.moveTo(x, y)
      for (const side of [-1, 1]) {
        for (let j = 1; j < segments; j++) {
          const u = side < 0 ? j / segments : 1 - j / segments
          const key = k + 29 * j + side
          const stem = x + lean * span * u
          const w = width * side * Math.sin(u * Math.PI)
          p.lineTo(stem + w * (.14 + .38 * noise(key)), y - span * u)
          p.lineTo(stem + w * (.65 + noise(key + 2)), y - span * (u + .32 * noise(key + 3)))
        }
        if (side < 0) p.lineTo(x + lean * span, y - span)
      }
      p.closePath()
      p.fillStyle = copper
      p.fill()
      p.fillStyle = specks[i % specks.length]
      p.globalAlpha = .34 + .66 * (1 - cover)
      p.fill()
      p.globalAlpha = 1
      if (!low) {
        // Minute grains and edge glints use the same fixed sites as the film.
        for (let j = 0; j < 6; j++) {
          const key = k + 17 * j
          const f = noise(key + 6)
          const px = x + f * span * lean + width * (noise(key + 8) * 3 - 1.5)
          const py = y - f * span
          const size = (.8 + 3.5 * noise(key + 9)) * growth
          rect(p, px, py, size * .78, size, specks[(i + j) % specks.length])
        }
      }
    }
  }
  // A grazing reflection and long, interrupted grind marks run through
  // neighbouring deposits instead of giving each crystal its own highlight.
  rect(p, -112, -h, 222, h, down(p, -h, 0, [
    [0, '#faffffc0'], [.012, '#def1ff13'], [.16, '#e4fcff2a'], [.38, '#10182935'],
    [.62, '#ffddaf15'], [.86, '#08333a22'], [.97, '#120b16a1'], [1, '#010411ef'],
  ]))
  glow(p, -45, -h * .69, 207, 48, '#ffe8bc66', .68, -.43)
  for (let i = 0; i < (low ? 29 : 127); i++) {
    const k = cup.seed + i * 311
    const x = -111 + noise(k) * 221
    const y = -h * 1.15 + noise(k + 1) * h * 1.16
    const length = 6 + h * .67 * noise(k + 2) ** 3
    rect(p, x, y, .68 + noise(k + 3) * .99, length, i % 3 ? '#fff6e635' : '#190c1551')
  }
  rect(p, -112, -h, 2, h, '#ffffff83')
  rect(p, 107, -h, 2, h, '#ffe2b790')
  p.restore()
}

const rocks = [[-236, -114, 68], [58, -136, 100], [221, -94, 61], [-86, -96, 105], [115, -73, 48]] as const

export function stoneScale(cup: CupFrame) {
  const r = cup.reaction
  return r?.id === 'chalk' ? Math.cbrt(clamp(r.left / (.01 * r.stock))) : 1
}

export function sourceSite(cup: CupFrame, key: number) {
  if (cup.reaction?.id === 'lime') return { x: (cup.tip.x - cup.cx) * 1000 / cup.width, y: -213 }
  if (cup.reaction?.id === 'oxygen') return { x: (noise(key) - .5) * 443, y: -102 - noise(key + 1) * 48 }
  const [x, y, radius] = rocks[Math.floor(noise(key) * rocks.length)]
  const r = radius * stoneScale(cup)
  return { x: x + r * (noise(key + 2) - .5), y: y - r * 1.13 }
}

/** A lump of limestone: a broken block with its corners worn off, lit from the window side. */
function lump(p: Pen, x: number, y: number, r: number, k: number, low: boolean) {
  const n = 9, at = Array.from({ length: n }, (_, j) => {
    const a = tau * (j + .5 * noise(k + j * 7)) / n
    return [x + Math.cos(a) * r * (.78 + .26 * noise(k + j)), y - r * .5 + Math.min(r * .5, Math.sin(a) * r * (.66 + .26 * noise(k - j)))] as const
  })
  const middle = (j: number) => { const [ax, ay] = at[j % n], [bx, by] = at[(j + 1) % n]; return [(ax + bx) / 2, (ay + by) / 2] as const }
  const outline = () => {
    p.beginPath()
    p.moveTo(...middle(0))
    for (let j = 1; j <= n; j++) {
      const [cx, cy] = at[j % n], [px, py] = middle(j - 1), [qx, qy] = middle(j), round = .17
      // Straight between the corners, with only the corner itself rounded.
      p.lineTo(px + (cx - px) * (1 - round), py + (cy - py) * (1 - round))
      p.quadraticCurveTo(cx, cy, cx + (qx - cx) * round, cy + (qy - cy) * round)
    }
    p.closePath()
  }
  glow(p, x + r * .1, y + r * .06, r * 1.5, r * .36, '#1b2f22b8')
  p.save()
  outline()
  p.fillStyle = across(p, x - r, x + r, [[0, '#8f8468'], [.34, '#bdb092'], [.7, '#e2d7b8'], [1, '#d3c6a4']])
  p.fill()
  p.clip()
  // The top catches the light, the foot stands in shade.
  glow(p, x + r * .16, y - r * 1.04, r * .95, r * .44, '#fffbe6f0')
  glow(p, x - r * .3, y + r * .12, r * 1.2, r * .5, '#4c4331d8')
  // Two broken planes meeting in a ridge.
  const ridge = x + (noise(k + 60) - .5) * r * .6, brow = y - r * (.62 + .16 * noise(k + 61))
  p.beginPath()
  p.moveTo(x - r * 1.3, brow + r * .1); p.lineTo(ridge, brow); p.lineTo(ridge + r * .16, y + r * .4); p.lineTo(x - r * 1.3, y + r * .4)
  p.closePath(); p.fillStyle = '#5f553e7a'; p.fill()
  p.beginPath()
  p.moveTo(ridge, brow); p.lineTo(x + r * 1.3, brow + r * .16); p.lineTo(x + r * 1.3, y + r * .4); p.lineTo(x + r * .62, y - r * .2)
  p.closePath(); p.fillStyle = '#8b7f6040'; p.fill()
  p.beginPath()
  p.moveTo(x - r * 1.3, brow + r * .1); p.lineTo(ridge, brow); p.lineTo(x + r * 1.3, brow + r * .16)
  stroke(p, '#fffdeb70', Math.max(1.2, r * .03))
  if (!low) for (let j = 0; j < 90; j++) {
    const px = x + (noise(k + j * 17) * 2 - 1) * r, py = y - r * .5 + (noise(k + j * 13) * 2 - 1) * r * .72, d = .6 + r * .032 * noise(k + j * 5) ** 2
    oval(p, px, py, d * 1.5, d, j % 3 ? '#5b513a4d' : '#fffdf080')
  }
  p.restore()
  outline()
  stroke(p, '#4a412d8c', 1.6)
}

function fragments(p: Pen, v: View, dark: boolean) {
  const scale = stoneScale(v.cup)
  if (!(scale > 0)) return
  if (!dark) {
    // Far ones first.
    for (const i of rocks.map((_, i) => i).sort((a, b) => rocks[a][1] - rocks[b][1]))
      lump(p, rocks[i][0], rocks[i][1], rocks[i][2] * scale, v.cup.seed + i * 461, v.low)
    return
  }
  const faces = ['#3c4b5a', '#17222d', '#080b10', '#05070b', '#101a23', '#283445']
  for (let i = 0; i < 23; i++) {
    const k = v.cup.seed + i * 461
    const x = (noise(k) - .5) * 468, y = -120 + i * 2.3, r = scale * (14 + 29 * noise(k + 1))
    glow(p, x, y, r * 1.56, r * .44, '#020b12cd')
    const points = Array.from({ length: 6 }, (_, j) => {
      const a = -2.26 + tau * j / 6
      return [x + Math.cos(a) * r * (.8 + .31 * noise(k + j)), y - r * .54 + Math.sin(a) * r * (.53 + .26 * noise(k - j))]
    })
    for (let j = 0; j < 6; j++) {
      const a = points[j], b = points[(j + 1) % 6]
      p.beginPath()
      p.moveTo(x - .17 * r, y - .73 * r)
      p.lineTo(a[0], a[1])
      p.lineTo(b[0], b[1])
      p.closePath()
      p.fillStyle = faces[j]
      p.fill()
      stroke(p, faces[j], 1.3)
      p.beginPath()
      p.moveTo(a[0], a[1])
      p.lineTo(b[0], b[1])
      stroke(p, j < 2 ? '#fcfffead' : '#0408106b', 1.7)
    }
    if (!v.low) for (let j = 0; j < 4; j++) {
      const a = tau * noise(k + j * 17)
      const d = noise(k + j * 13) ** .5 * r * .66
      oval(p, x + Math.cos(a) * d, y - .58 * r + Math.sin(a) * d * .71, 1 + r * .024, 1 + r * .018,
        j % 3 ? '#00020a33' : '#ffffff53')
    }
  }
  for (let i = 0; i < (v.low ? 55 : 179); i++) {
    const k = v.cup.seed + 159 * i
    const x = (noise(k) - .5) * 673
    const y = -81 - 46 * noise(k + 1)
    const r = 1 + noise(k + 2) * 6
    oval(p, x, y, r, r * .74, '#03070d')
  }
}

export function gasTube(p: Pen, v: View, wet: boolean) {
  const { cup, y } = v
  const { x, y: end } = sourceSite(cup, 0)
  const top = (cup.tip.y - cup.bottom) * 1000 / cup.width
  p.save()
  p.translate(x, 0)
  const draw = (a: number, b: number) => {
    rect(p, -19, a, 38, b - a, across(p, -19, 19, [
      [0, '#fafffff5'], [.065, '#93def4cc'], [.19, '#d6fffffc'], [.26, '#244755a4'],
      [.42, '#709cad5b'], [.69, '#051326a9'], [.84, '#e0bf9785'], [1, '#c9e6f8fb'],
    ]))
  }
  if (wet) {
    p.globalAlpha = .73
    draw(y, end)
    oval(p, 0, end, 19, 5, '#081929', '#cffbff', 2.5)
    if (cup.fall !== null) oval(p, 0, mix(y, end, cup.fall), 10, 25, '#d3f8fead')
  } else {
    draw(top, y)
    p.translate(0, top)
    p.rotate(cup.tilt ?? 0)
    draw(-2000, 0)
    oval(p, 0, 0, 20, 15, '#94d1e0', '#efffff', 2)
  }
  p.restore()
}

/** Draw only the material actually present, below the liquid surface. */
export function substrate(p: Pen, v: View) {
  switch (v.cup.reaction?.id) {
    case 'plate': plate(p, v); break
    case 'chalk': fragments(p, v, false); break
    case 'oxygen': fragments(p, v, true); break
    case 'lime': gasTube(p, v, true); break
  }
}
