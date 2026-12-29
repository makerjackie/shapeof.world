import type { CupFrame, Impact } from '../frame'
import { coating } from './materials'
import { type Pen, type View, across, clamp, down, glow, mix, oval, rect, smooth, stroke, tau } from './draw'

/** Colour always comes from the indicator model. Only the spatial progression is illustrated. */
function blend(a: string, b: string, f: number) {
  let result = '#'
  for (const i of [1, 3, 5]) {
    const channel = (s: string) => Number.parseInt(s.slice(i, i + 2), 16)
    result += Math.round(mix(channel(a), channel(b), f)).toString(16).padStart(2, '0')
  }
  return result
}
export function dye(cup: CupFrame) {
  const { color, impacts } = cup
  const patches: { x: number; color: string; f: number }[] = []
  if (!color) return { tone: null, patches }
  let tone = color
  for (let i = impacts.length - 1; i >= 0; i--) {
    const e = impacts[i]
    if (e.age > 2.3) break
    if (!e.after || e.before === e.after || (!e.before && cup.reaction?.id !== 'plate')) continue
    const f = clamp((e.age + .85 * Math.min(e.age, .6) * cup.stir) / 2.3)
    if (e.before) tone = blend(e.before, tone, smooth(.24, 1, f))
    patches.unshift({ x: e.x * 1000, color: e.after, f })
  }
  return { tone, patches }
}

// The dissolved ions tint transmitted light much more weakly than an indicator.
function tint(cup: CupFrame) {
  const r = cup.reaction
  if (r?.id === 'plate') return .44 * Math.sqrt(coating(cup))
  if (r?.id === 'copper' || r?.id === 'iron') {
    return clamp(r.left / (.01 * r.stock)) * (r.id === 'iron' ? .58 : .54)
  }
  return 1
}

function body(p: Pen, v: View, tone: string | null, patches: ReturnType<typeof dye>['patches']) {
  const { y, t, cup } = v
  const height = -y + 90
  const fill = (paint: string | CanvasGradient) => rect(p, -480, y - 110, 960, height + 30, paint)
  // Clear water by a window: a little deeper than the wall behind it, brightest where the plate shows through.
  fill(down(p, y - 84, -40, [
    [0, '#6d927fa8'], [.2, '#567c6796'], [.55, '#466b57a4'], [.84, '#55796696'], [1, '#c2d2c1b0'],
  ]))
  // Through the cylindrical water column, the rear highlights are reversed and compressed.
  fill(across(p, -474, 474, [
    [0, '#f4faf0c8'], [.018, '#a9c2b0cf'], [.035, '#3a5c4a9a'], [.05, '#d3e2d38c'],
    [.075, '#2f513f9c'], [.12, '#6d937c4b'], [.15, '#cfe0ca58'], [.2, '#40635030'],
    [.33, '#2f523f30'], [.5, '#2b4c3a1c'], [.66, '#5d846b30'], [.8, '#8fb29738'],
    [.85, '#dfeadb60'], [.89, '#4c6f5b96'], [.915, '#25443492'], [.955, '#a9c4ae68'],
    [.966, '#fff1cc9e'], [.981, '#3557447c'], [1, '#eef5e8d9'],
  ]))
  // The far edge of the counter appears higher through the water than through the air.
  const horizon = -290 + .14 * (y + 290)
  glow(p, 14, horizon - 15, 558, 46, '#2c4c3b50')
  glow(p, 41, horizon + 44, 472, 70, '#c4d4c32e')
  glow(p, -210, -150, 380, 120, '#f1f6e64a', .6, -.1)
  glow(p, 170, -116, 300, 46, '#fffbe64a', .47, .053)
  // The enamel plate under the glass, lifted and flattened by the water above it.
  oval(p, 0, -88, 462, 74, down(p, -162, -14, [[0, '#eef2e600'], [.3, '#f0f3e85e'], [.7, '#fbfbf2a8'], [1, '#fffef6c8']]))
  p.beginPath()
  p.ellipse(0, -96, 452, 66, 0, Math.PI * 1.08, Math.PI * 1.92)
  stroke(p, across(p, -452, 452, [[0, '#2a56a000'], [.2, '#2a56a05c'], [.5, '#2a56a03a'], [.8, '#3e6fba66'], [1, '#2a56a000']]), 9)
  if (tone) {
    // Coloured transmission, followed by the light scattered into the camera.
    // Keep the background visible even for the yellow end of the indicator.
    p.save()
    if (cup.reaction) p.globalAlpha = tint(cup)
    p.globalCompositeOperation = 'multiply'
    fill(tone + 'dc')
    p.globalCompositeOperation = 'screen'
    fill(down(p, y - 87, -27, [
      [0, tone + '58'], [.18, tone + 'a4'], [.43, tone + '82'],
      [.72, tone + '56'], [.93, tone + '9d'], [1, tone + 'bf'],
    ]))
    glow(p, -196, y + .24 * height, 277, height * .59, tone + '57')
    glow(p, 196, y + .47 * height, 99, height * .77, tone + '3d')
    glow(p, -83, -117, 516, 122, tone + 'b5')
    glow(p, 274, y + .36 * height, 182, height * .76, '#e1a48133')
    glow(p, -191, -96, 217, 11, '#f2ecc769', .49, .076)
    glow(p, 243, -113, 127, 8, '#f6f3d968', .52, -.113)
    p.restore()
    // A visible front spreads from the actual drop coordinate before the bulk colour takes over.
    for (const patch of patches) {
      const { f, x, color } = patch
      const spread = Math.sqrt(f)
      const r = 22 + 681 * f + 224 * spread
      const fall = y + spread * (height * .43)
      const dx = (Math.sin(t * 4.8) * 42 + cup.stir * 160 * Math.sin(t * 8)) * spread
      p.save()
      p.globalAlpha = (cup.reaction && cup.reaction.id !== 'neutral' ? .22 : .8) * (1 - smooth(.47, 1, f))
      glow(p, x + dx, fall, r, r * 1.51, color + 'ec', .68)
      glow(p, x - r * .31 + dx, fall + r * .22, r * .47, r * .51, color + 'ba')
      glow(p, x + r * .29, fall - r * .16, r * .38, r * .62, color + 'cc', .61, -.36)
      p.restore()
    }
  }
  // Curvature is strongest near the cylinder wall. A dark strip and a soft
  // transmitted highlight preserve continuity with the bench behind the glass.
  if (horizon > y + 62) {
    p.save()
    p.globalAlpha = tone ? .4 : .34
    p.beginPath()
    p.moveTo(-470, horizon + 14)
    p.bezierCurveTo(-440, horizon - 9, -380, horizon - 12, 0, horizon - 12)
    p.bezierCurveTo(380, horizon - 12, 440, horizon - 9, 470, horizon + 14)
    p.lineTo(471, 3)
    p.lineTo(-471, 3)
    p.closePath()
    p.fillStyle = down(p, horizon - 15, horizon + 243, [
      [0, '#0b171100'], [.072, '#0c1a1463'], [.14, '#0b1b134b'],
      [.26, '#08110d24'], [.49, '#98a09b0d'], [1, '#c7d2cc00'],
    ])
    p.fill()
    glow(p, -139, horizon + 52, 301, 47, tone ? tone + '30' : '#a6c3b21c')
    glow(p, 184, horizon + 44, 167, 34, '#e6e9e411')
    p.restore()
  }
  // Clear drops still refract the light locally, without producing white particles.
  if (cup.reaction?.id === 'lime') return
  for (const e of cup.impacts) {
    if (e.age > 1.54 || e.solid > 1e-5 || e.gas > 1e-5) continue
    const q = e.age / 1.54
    p.save()
    p.globalAlpha = (1 - q) * Math.min(1, .56 + e.ml * .2) * (tone ? .46 : 1)
    const x = e.x * 1000
    const fall = Math.max(0, Math.min(-y - 92, 406 * (1 - Math.exp(-3 * q))))
    const light = down(p, y, y + fall + 8, [
      [0, '#e9efe500'], [.34, '#edf2ea49'], [.53, '#bed6c81c'], [.82, '#e2e9dd70'], [1, '#a7c7b400'],
    ])
    for (let i = 0; i < 4; i++) {
      const phase = e.id * 4.9 + q * 6 + i * 1.9
      const drift = Math.sin(phase) * (13 + q * 63)
      p.beginPath()
      p.moveTo(x + Math.sin(phase) * 7, y + q * 75)
      p.bezierCurveTo(x - drift * .65, y + fall * .48,
        x + drift * 1.65, y + fall * .71, x + Math.cos(phase) * 42, y + fall)
      stroke(p, light, 3.5 + i * 1.85)
    }
    p.restore()
  }
}

/** A projected height field, with a capillary rise against the wall. */
function surface(v: View) {
  const { t, y, cup, quiet, low } = v
  const radius = 471
  const n = low ? 28 : 66
  const ry = Math.min(86, -y * .49)
  const waves = cup.reaction?.id === 'lime' ? [] : cup.impacts.filter(e => e.age < 1.45)
  const spin = quiet ? 0 : cup.stir
  function at(x: number, z: number) {
    const r2 = (x * x + z * z) / (radius * radius)
    let dy = z * ry / radius - 18 * (x / radius) ** 24
    if (!quiet) {
      dy += 1.2 * Math.sin(.0087 * x + t * 1.65) + .85 * Math.sin(.017 * z - t * 1.91)
      if (spin > .002) {
        dy += spin * (47 * Math.exp(-r2 * 3.7) - 10 * r2 + 13 * Math.sin(.01 * x + .004 * z - t * 8.6))
      }
      for (const e of waves) {
        const distance = Math.hypot(x - 1000 * e.x, z)
        const ring = distance - 486 * e.age
        dy -= Math.exp(-.00017 * ring * ring - 2.35 * e.age) * Math.cos(ring * .055) * Math.min(28, 12 + 5 * e.ml)
      }
    }
    return y + dy
  }
  function arc(front: boolean) {
    for (let i = 0; i <= n; i++) {
      const angle = Math.PI * i / n + (front ? 0 : Math.PI)
      const x = Math.cos(angle) * radius
      pnt(x, at(x, Math.sin(angle) * radius))
    }
  }
  const path = new Path2D()
  const face = new Path2D()
  const near = new Path2D()
  let target = path
  const pnt = (x: number, level: number) => target.lineTo(x, level)
  arc(false)
  face.addPath(path)
  path.lineTo(465, -129)
  path.bezierCurveTo(464, -84, 414, -71, 315, -54)
  path.bezierCurveTo(156, -26, -148, -26, -315, -54)
  path.bezierCurveTo(-411, -71, -464, -84, -465, -129)
  path.closePath()
  target = face
  arc(true)
  face.closePath()
  target = near
  arc(true)
  return { path, face, near, waves, ry, spin }
}

function ring(p: Pen, e: Impact, y: number, low: boolean) {
  const x = 1000 * e.x
  const radius = 14 + 486 * e.age
  const strength = Math.min(1, .62 + .17 * e.ml) * (1 - smooth(0, 1.32, e.age))
  p.save()
  p.globalAlpha = strength
  for (let i = 0; i < (low ? 2 : 3); i++) {
    const r = radius - i * 70
    if (r < 1) break
    const v = .188 * r
    oval(p, x, y + 4, r, v, null, '#0d2017c5', 5.6)
    oval(p, x, y, r, v, null, across(p, x - r, x + r, [
      [0, '#f4f6f2b6'], [.32, '#dbe4d53f'], [.54, '#ffffffc9'], [.88, '#e2e8dd28'], [1, '#f5eed6c9'],
    ]), 3.5)
    p.globalAlpha *= .57
  }
  p.restore()
}

function crown(p: Pen, e: Impact, y: number) {
  if (e.age > .47) return
  const t = e.age / .47
  const a = Math.sin(t * Math.PI)
  p.save()
  p.translate(e.x * 1000, y)
  p.globalAlpha = 1 - t
  glow(p, 0, -7, 135, 38, '#bcd4c685')
  const lift = 72 * Math.sin(Math.PI * Math.min(1, t * 1.82))
  p.beginPath()
  p.moveTo(-86, 0)
  p.bezierCurveTo(-17, -4, -17, -lift, 0, -lift)
  p.bezierCurveTo(13, -lift, 14, 3, 86, 0)
  p.fillStyle = across(p, -21, 27, [
    [0, '#f3f6f19f'], [.41, '#2e5945c1'], [.53, '#173728e1'], [1, '#f3f6f19e'],
  ])
  p.fill()
  stroke(p, '#e1e8dcdf', 3)
  for (const i of [-2, -1, 1, 2]) {
    const h = Math.abs(i) === 1 ? 123 : 61
    oval(p, i * (14 + 61 * t), -h * a, 4.3, 6.2, '#9ab1a4ac', '#fbfcfbe6', 1.7)
  }
  p.restore()
}

function meniscus(p: Pen, v: View, s: ReturnType<typeof surface>, color: string | null) {
  const { y, low, t, quiet } = v
  const { ry } = s
  p.save()
  p.clip(s.face)
  rect(p, -490, y - 120, 980, 250, down(p, y - ry, y + ry, [
    [0, '#e7ede393'], [.08, '#a9c2b3a3'], [.22, '#828f8861'], [.58, '#b1c7ba31'],
    [.89, '#f1f4ef7a'], [.961, '#69857459'], [1, '#10281d7e'],
  ]))
  if (color) {
    p.save()
    if (v.cup.reaction) p.globalAlpha = tint(v.cup)
    p.globalCompositeOperation = 'multiply'
    rect(p, -486, y - ry - 26, 972, ry * 2 + 52, color + '8d')
    p.restore()
  }
  glow(p, -289, y - 53, 161, 25, '#edf2ea99', .5, -.083)
  glow(p, 325, y + 4, 182, 44, '#f5ebd482', .52, .032)
  glow(p, 3, y + 43, 292, 16, '#6f8d7c65')
  if (!low) {
    const shift = 18 * Math.sin(t * 1.74)
    glow(p, -252 + shift, y + 20, 137, 6, '#e5ece0a5', .57, .071)
    glow(p, 77 - shift, y - 52, 166, 4, '#d6e0cf80', .56, -.024)
    glow(p, 357, y - 27, 75, 8, '#f9f3e7b6', .56, .072)
  }
  if (!quiet) {
    for (const e of s.waves) ring(p, e, y, low)
    if (s.spin > .008) {
      p.globalAlpha = s.spin
      for (let i = 0; i < 7; i++) {
        const r = 52 + i * 59
        const a = t * (9 - i * .42) + i * 2.41
        p.beginPath()
        p.ellipse(0, y + (41 - i * 7) * s.spin, r, r * .19, 0, a, a + 1.65)
        stroke(p, i % 2 ? '#132e2192' : '#eff3ecae', 4.3)
      }
    }
  }
  p.restore()
  const line = (path: Path2D, dy: number, paint: CanvasGradient | string, width: number) => {
    p.save()
    p.translate(0, dy)
    p.strokeStyle = paint
    p.lineWidth = width
    p.stroke(path)
    p.restore()
  }
  line(s.face, 0, '#ced8c6b5', 2.4)
  line(s.near, 5, '#13291ebf', 8.3)
  line(s.near, 0, across(p, -470, 470, [
    [0, '#ffffff'], [.135, '#edf2ea'], [.182, '#567868'], [.307, '#eff3ec'], [.56, '#718278'],
    [.681, '#f3f6f1c8'], [.81, '#a2b1a8ff'], [.94, '#f8f4e3'], [1, '#ffffff'],
  ]), 4.1)
  if (!quiet) for (const e of s.waves) crown(p, e, y)
}

/** The stirring rod bends at entry due to refraction. It never changes the product amount. */
function rod(p: Pen, v: View, wet: boolean) {
  const { cup, quiet, y } = v
  const t = cup.stirAge
  if (quiet || t > 1.62) return
  const move = smooth(0, .23, t) * (1 - smooth(1.28, 1.62, t))
  if (!move) return
  const side = cup.aim < 0 ? 1 : -1
  const phase = t * tau * 1.16
  const cx = side * 153 + 117 * Math.sin(phase)
  const cy = y + 25 * Math.cos(phase)
  const length = Math.max(0, -y - 178) * move
  const dry = Math.max(671, v.h + cy + 245)
  const x = wet ? cx - .16 * length * side : clamp(cx + side * .36 * dry, -448, 448)
  const end = wet ? cy + length : cy - dry
  p.save()
  p.globalAlpha = (wet ? .51 : .92) * move
  p.translate(cx, cy)
  p.rotate(Math.atan2(end - cy, x - cx))
  const w = wet ? 44 : 39
  p.beginPath()
  p.roundRect(-5, -w * .5, Math.hypot(x - cx, end - cy), w, [0, 17, 17, 0])
  p.fillStyle = down(p, -w * .5, w * .5, [
    [0, '#f3f6f0'], [.08, '#bed3c7'], [.21, '#f5f8f3'], [.26, '#98a79e'],
    [.53, '#22362da4'], [.78, '#37524597'], [.91, '#f5e8d3'], [1, '#bdc4c0a9'],
  ])
  p.fill()
  stroke(p, '#e9efe5ca', 2.1)
  p.restore()
}

export function liquid(p: Pen, v: View, color: ReturnType<typeof dye>, contents: () => void) {
  if (v.cup.volume <= 0) return
  const s = surface(v)
  const { tone, patches } = color
  p.save()
  p.clip(s.path)
  body(p, v, tone, patches)
  rod(p, v, true)
  contents()
  rect(p, -476, v.y - 122, 952, -v.y + 140, across(p, -471, 471, [
    [0, '#c4d7cccd'], [.021, '#193c2bb0'], [.07, '#52836c50'], [.18, '#22413216'],
    [.35, '#2b4c3c00'], [.66, '#1b292200'], [.823, '#8fa59819'], [.937, '#12211a71'],
    [.984, '#6f7e75b3'], [1, '#f5e7d4ba'],
  ]))
  p.restore()
  meniscus(p, v, s, tone)
  rod(p, v, false)
}
