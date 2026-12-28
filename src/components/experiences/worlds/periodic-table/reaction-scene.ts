import { clampProgress, type ExhibitExperiment } from './reaction-model'
import {
  across, beaker, behind, clamp, down, flat, footing, front, glow, mix, noise, oval, ramp, room, smooth, stroke, surface, TAU, trough, tweezers, water,
  type Pen, type Stops,
} from './reaction-glass'

/** Pure presentation: every ripple, grain and highlight is derived from playback position.
 * No frame counters or randomness, so pause, resize and backward seeking preserve the scene. */
export function drawReactionScene(ctx: CanvasRenderingContext2D, width: number, height: number, experiment: ExhibitExperiment, time: number, symbol: string) {
  const t = clampProgress(time), effect = experiment.effect
  ctx.clearRect(0, 0, width, height)
  if (effect === 'glow') return neon(ctx, width, height, t)
  ctx.save()
  const tall = effect === 'deposit' || effect === 'still' || effect === 'burn'
  const scale = Math.min(width / (effect === 'bubbles' ? 540 : 500), height / (tall ? 540 : 470))
  const base = effect === 'decay' ? .5 : tall ? .8 : effect === 'melt' ? .66 : effect === 'bubbles' ? .7 : .74
  ctx.translate(width / 2, height * base)
  ctx.scale(scale, scale)
  const view = [width / scale + 2, -height * base / scale - 1, height * (1 - base) / scale + 1] as const
  if (effect === 'bubbles') alkali(ctx, view, symbol, t)
  else if (effect === 'deposit') deposit(ctx, view, symbol, t)
  else if (effect === 'still') still(ctx, view, symbol, experiment.color, t)
  else if (effect === 'oxide') oxide(ctx, view, t)
  else if (effect === 'burn') burn(ctx, view, t)
  else if (effect === 'melt') melt(ctx, view, t)
  else decay(ctx, t)
  ctx.restore()
}
type Window = readonly [width: number, top: number, bottom: number]

const metals: Record<string, Stops> = {
  Au: [[0, '#8a5f1c'], [.3, '#ffe9a6'], [.52, '#d9a63d'], [.8, '#f6d67c'], [1, '#7b5417']],
  Cu: [[0, '#7a3d22'], [.3, '#ffc9a4'], [.52, '#c9764c'], [.8, '#eba27a'], [1, '#6d351d']],
  Fe: [[0, '#4b4844'], [.3, '#d6d1c8'], [.52, '#8b867e'], [.8, '#bab4aa'], [1, '#3f3c38']],
  Zn: [[0, '#5c6468'], [.3, '#eef2f2'], [.52, '#9aa5a8'], [.8, '#cdd6d7'], [1, '#535b5f']],
  other: [[0, '#6b6963'], [.3, '#ffffff'], [.52, '#b4b2aa'], [.8, '#eceae2'], [1, '#5e5b55']],
}
const steel = (symbol: string) => metals[symbol] ?? metals.other

/** Lithium, sodium and potassium on water with phenolphthalein in it.
 * Lithium stays a lump, sodium (m.p. 97.8 °C) melts into a ball and skates about, potassium burns lilac. */
function alkali(p: Pen, [width, top, bottom]: Window, symbol: string, t: number) {
  const v = trough, level = -v.level, pink = '222,44,132'
  const lithium = symbol === 'Li', potassium = symbol === 'K'
  const landed = .1, gone = .9
  const u = clamp((t - landed) / (gone - landed)), left = Math.cbrt(1 - u)
  const color = smooth(.12, 1, t) * .62
  const a = v.r - 12, k = flat(v.level)
  const pace = lithium ? 7 : potassium ? 17 : 13
  // Where it is on the water: x across, z towards us, both from -1 to 1.
  const way = (s: number) => {
    const q = s * pace, reach = .66 * smooth(0, .18, s) * (1 - .25 * s)
    return { x: Math.sin(q * .83 + .5) * reach - .04, z: Math.sin(q * 1.31 + 2.3) * reach * .86 }
  }
  const at = (s: number) => { const { x, z } = way(s); return { x: x * a, y: level + z * a * k, z } }
  const here = at(u), size = (lithium ? 17 : potassium ? 14 : 16.5) * (potassium ? Math.max(left, .2) : left) * (1 + .16 * here.z)

  room(p, width, top, bottom, 262, 1)
  footing(p, v, pink, color * .9)
  behind(p, v)
  water(p, v, pink, color * .8, () => {
    // The hydroxide it leaves behind is heavier than water: threads of pink sink from its path.
    for (let i = 0; i < 46; i++) {
      const s = i / 46 * gone, age = u - s
      if (age <= 0 || t < landed) continue
      const q = at(s), fall = 88 * (1 - Math.exp(-age * 3.4)) * (.5 + .5 * noise(i + 5)), wide = 7 + age * 44
      glow(p, q.x + Math.sin(age * 7 + i) * 9 * age, q.y + a * k * .3 + fall, wide, wide * .8 + fall * .34, pink, .5 * Math.exp(-age * 2.1))
    }
  })
  surface(p, v, pink, color, () => {
    for (let i = 0; i < 54; i++) {
      const s = i / 54, age = u - s
      if (age <= 0 || t < landed) continue
      const q = at(s), wide = 9 + 74 * age
      glow(p, q.x, q.y, wide, wide * k * 1.1, pink, .56 * Math.exp(-age * 2.6))
    }
    // The splash, then the wake of every turn.
    const rings = [[0, 1.5], ...Array.from({ length: 15 }, (_, i) => [i / 15 * .97, .8])]
    for (const [s, strength] of rings) {
      const age = (u - s) / .16
      if (age <= 0 || age >= 1 || t < landed) continue
      const q = at(s), r = 12 + age * 88
      p.globalAlpha = (1 - age) ** 1.5 * strength * .62
      oval(p, q.x, q.y, r, r * k, null, '#fffaf0', 1.7)
      oval(p, q.x, q.y + 2, r - 3, (r - 3) * k, null, '#5d3a24', 1.2)
      p.globalAlpha = 1
    }
    if (t >= landed && size > .8 && u < 1) {
      glow(p, here.x, here.y + size * .5, size * 1.9, size * .7, '40,20,20', .5)
      if (potassium) glow(p, here.x, here.y + 6, 92, 24, '214,160,255', .55 * smooth(.02, .1, u) * (1 - smooth(.86, 1, u)))
    }
  })
  // Tweezers hold the piece over the water until the visitor starts.
  const start = way(0), sx = start.x * a, held = level - 118
  if (t < landed) {
    const fall = smooth(.02, landed, t) ** 1.6
    lump(p, sx, mix(held, level + start.z * a * k - 5, fall), lithium ? 17 : 16.5, 0, lithium)
  } else if (size > .8 && u < 1) {
    const round = lithium ? .3 : smooth(0, .1, u)
    const y = here.y - size * .42 + Math.sin(t * 160) * .5
    if (potassium) flame(p, here.x, y, u, t)
    steam(p, at, u, potassium ? '235,214,255' : '255,250,240', lithium ? .5 : 1)
    p.save()
    p.beginPath()
    p.rect(here.x - 60, y - 90, 120, 90 + size * .72)
    p.clip()
    lump(p, here.x, y, size, round, lithium)
    p.restore()
    fizz(p, here.x, here.y, size, t, lithium ? 64 : 54)
  }
  tweezers(p, sx + 12, held - 12, smooth(0, .16, t), .92)
  front(p, v, false)
}

/** A cut piece of metal, or the ball it melts into. */
function lump(p: Pen, x: number, y: number, r: number, round: number, dull: boolean) {
  p.save()
  p.translate(x, y)
  const path = () => {
    p.beginPath()
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * TAU, c = Math.cos(a - .24), s = Math.sin(a - .24)
      // A knife leaves flat sides and blunt corners.
      const cube = .95 / (c ** 6 + s ** 6) ** (1 / 6) * (1 + .035 * Math.sin(a * 2 + 1) + .03 * Math.sin(a * 3 + .4))
      const q = r * mix(cube, 1, round)
      p.lineTo(Math.cos(a) * q, Math.sin(a) * q * mix(.86, .9, round))
    }
    p.closePath()
  }
  path()
  p.fillStyle = dull
    ? ramp(p, -r, -r, r, r, [[0, '#d8d4ca'], [.4, '#a6a29a'], [1, '#4c4944']])
    : ramp(p, -r * .3, -r, r * .4, r, [[0, '#fffdf6'], [.22, '#f2efe8'], [.44, '#a9a49b'], [.56, '#5c564e'], [.7, '#b9a894'], [1, '#6c5a48']])
  p.fill()
  stroke(p, '#2a1b0e80', 1)
  p.save()
  path()
  p.clip()
  if (round < 1) {
    p.globalAlpha = 1 - round
    p.beginPath()
    p.moveTo(-r * 1.2, -r * .24); p.lineTo(r * .3, -r * .5); p.lineTo(r * 1.2, -r * 1.2); p.lineTo(-r, -r * 1.3)
    p.closePath()
    p.fillStyle = '#ffffff70'
    p.fill()
    p.globalAlpha = 1
  }
  glow(p, -r * .34, -r * .42, r * .46, r * .32, '255,255,250', .95 * round, .3)
  glow(p, r * .5, r * .5, r * .5, r * .3, '255,214,166', .4)
  p.restore()
  p.restore()
}

/** Hydrogen: small bubbles crowd round the waterline and burst, and throw up fine drops. */
function fizz(p: Pen, x: number, y: number, r: number, t: number, count: number) {
  for (let i = 0; i < count; i++) {
    const age = (t * (9 + 7 * noise(i)) + noise(i + 30)) % 1, a = noise(i + 60 + Math.floor(t * 9 + noise(i + 30))) * TAU
    const d = r * (.98 + .62 * age * noise(i + 120)), q = (.7 + 1.5 * noise(i + 90) ** 2) * Math.sin(age * Math.PI)
    if (q <= .05) continue
    oval(p, x + Math.cos(a) * d, y + Math.sin(a) * d * .34, q, q, '#ffffff52', '#fffdf6d0', .7)
  }
  for (let i = 0; i < 12; i++) {
    const n = Math.floor(t * 11 + noise(i + 200)), age = (t * 11 + noise(i + 200)) % 1, a = (noise(i * 13 + n) - .5) * 2.2
    const d = 34 * age * (.5 + noise(i + n * 3)), up = Math.cos(a) * d * 1.5 - 42 * age * age
    oval(p, x + Math.sin(a) * d, y - r * .3 - up, 1.2, 1.2, `rgba(255,252,244,${(.9 * (1 - age)).toFixed(3)})`)
  }
}

function steam(p: Pen, at: (s: number) => { x: number; y: number }, u: number, rgb: string, amount: number) {
  for (let i = 0; i < 34; i++) {
    const s = i / 34, age = (u - s) / .2
    if (age <= 0 || age >= 1) continue
    const q = at(s), r = 7 + 30 * age
    glow(p, q.x + Math.sin(i * 2.1 + age * 3) * 9 * age, q.y - 12 - 72 * age, r, r * 1.1, rgb, .26 * amount * Math.sin(Math.PI * Math.min(1, age * 1.05)) ** .8)
  }
}

/** Potassium vapour colours the burning hydrogen lilac. */
function flame(p: Pen, x: number, y: number, u: number, t: number) {
  const power = smooth(.01, .08, u) * (1 - smooth(.88, 1, u))
  if (power <= 0) return
  p.save()
  p.globalCompositeOperation = 'lighter'
  glow(p, x, y - 34, 96, 96, '176,122,255', .34 * power)
  for (let i = 0; i < 5; i++) {
    const sway = Math.sin(t * 90 + i * 2.2) * (3 + i), h = (74 - i * 12) * power * (1 + .1 * Math.sin(t * 130 + i * 4)), w = 19 - i * 3.2
    p.beginPath()
    p.moveTo(x - w, y + 3)
    p.bezierCurveTo(x - w * 1.25, y - h * .4, x + sway - 3, y - h * .62, x + sway, y - h)
    p.bezierCurveTo(x + sway + 3, y - h * .58, x + w * 1.25, y - h * .4, x + w, y + 3)
    p.closePath()
    p.fillStyle = down(p, y - h, y + 4, [[0, '#9a6bff00'], [.4, '#b184ff5c'], [.8, '#ffb9f07a'], [1, '#fff0ff8c']])
    p.fill()
  }
  p.restore()
}

/** What hangs in the beaker: a nail for iron, a strip for everything else. Drawn along its own axis. */
function piece(p: Pen, symbol: string) {
  const nail = symbol === 'Fe', w = nail ? 7 : symbol === 'Mg' ? 9 : 17
  p.beginPath()
  if (nail) {
    p.moveTo(-15, -128); p.lineTo(15, -128); p.lineTo(15, -121); p.lineTo(w, -118); p.lineTo(w, 82)
    p.lineTo(0, 104); p.lineTo(-w, 82); p.lineTo(-w, -118); p.lineTo(-15, -121)
  } else { p.moveTo(-w, -128); p.lineTo(w, -128); p.lineTo(w, 98); p.lineTo(-w, 98) }
  p.closePath()
  return w
}
function metal(p: Pen, symbol: string) {
  const w = piece(p, symbol)
  p.fillStyle = across(p, -w, w, steel(symbol))
  p.fill()
  stroke(p, '#2a1b0e70', 1)
  p.save()
  piece(p, symbol)
  p.clip()
  for (let i = 0; i < 16; i++) { p.fillStyle = i % 2 ? '#ffffff24' : '#1d140c1c'; p.fillRect((noise(i + 7) - .5) * 2 * w, -128, .9, 232) }
  p.fillStyle = down(p, -128, 100, [[0, '#ffffff38'], [.5, '#ffffff00'], [1, '#2a1b0e40']])
  p.fillRect(-w - 9, -128, 2 * w + 18, 232)
  p.restore()
}
const lean = -.26
/** Dry above the water, wider and shifted below it, the way a beaker of water shows a spoon. */
function immersed(p: Pen, x: number, y: number, draw: () => void, angle = lean) {
  p.save()
  p.beginPath(); p.rect(-200, -v0, 400, v0 + 60); p.clip()
  p.translate(x + 7, y)
  p.scale(1.24, 1)
  p.rotate(angle)
  draw()
  p.restore()
}
const v0 = beaker.level

function inBeaker(p: Pen, [width, top, bottom]: Window, symbol: string, t: number, rgb: string, color: number, below: (arrived: number) => void, over: (arrived: number) => void) {
  // It waits slanted above the rim, clear of the words, and swings upright before it goes in.
  const v = beaker, turn = smooth(0, .07, t), arrive = smooth(.04, .17, t), angle = mix(1.1, lean, turn), y = mix(-322, -122, arrive), x = mix(40, 6, turn)
  room(p, width, top, bottom, 196, 1)
  footing(p, v, rgb, color)
  behind(p, v)
  const dry = () => { p.save(); p.translate(x, y); p.rotate(angle); metal(p, symbol); p.restore() }
  water(p, v, rgb, color, () => { if (arrive > .2) { immersed(p, x, y, () => metal(p, symbol), angle); below(arrive) } })
  surface(p, v, rgb, color, () => {
    const age = (t - .1) / .4
    if (age > 0 && age < 1) for (let i = 0; i < 3; i++) {
      const r = 14 + 96 * age - i * 13
      if (r <= 0) continue
      p.globalAlpha = (1 - age) ** 1.4 * .7
      oval(p, x + 14, -v0, r, r * flat(v0), null, '#fffaf0', 1.6)
      p.globalAlpha = 1
    }
  })
  p.save()
  p.beginPath(); p.rect(-600, top, 1200, -v0 - top + 2); p.clip()
  dry()
  p.restore()
  over(arrive)
  tweezers(p, x + 118 * Math.sin(angle) + 8 * Math.cos(angle), y - 118 * Math.cos(angle), smooth(.18, .32, t), 1.05)
  front(p, v, true)
}

/** Copper grows on the immersed metal, loose and mossy, while the blue leaves the water. */
function deposit(p: Pen, view: Window, symbol: string, t: number) {
  const grown = smooth(.16, .94, t), blue = '38,142,214', after = symbol === 'Fe' ? '158,200,146' : '214,226,220'
  const mixed = blue.split(',').map((c, i) => Math.round(mix(+c, +after.split(',')[i], smooth(.2, 1, grown)))).join(',')
  const strength = mix(.94, symbol === 'Fe' ? .4 : .12, smooth(.1, 1, grown))
  inBeaker(p, view, symbol, t, mixed, strength, () => {
    immersed(p, 6, -122, () => moss(p, symbol, grown))
    // Loose copper drops off and gathers on the bottom.
    for (let i = 0; i < 74; i++) {
      const s = .24 + .6 * noise(i + 400), age = (grown - s) / .2
      if (age <= 0) continue
      const x0 = 20 + (noise(i + 410) - .5) * 60, y0 = -110 + 90 * noise(i + 430), rest = -9 - 18 * noise(i + 440) - 14 * Math.max(0, 1 - Math.abs(x0 - 20) / 34)
      const fall = clamp(age) ** 1.4, r = 1.2 + 2.6 * noise(i + 450)
      oval(p, x0 + Math.sin(age * 5 + i) * 5 * (1 - fall) + (x0 - 20) * .5 * fall, mix(y0, rest, fall), r * 1.3, r, i % 3 ? '#8f4a2c' : '#c67a50')
    }
  }, () => {})
}
function moss(p: Pen, symbol: string, grown: number) {
  const half = symbol === 'Fe' ? 7 : symbol === 'Mg' ? 9 : 17
  p.save()
  piece(p, symbol)
  p.fillStyle = `rgba(122,58,32,${(.92 * smooth(0, .34, grown)).toFixed(3)})`
  p.fill()
  p.restore()
  p.lineCap = 'round'
  // Twigs first, then grains lit from the left.
  for (let i = 0; i < 170; i++) {
    const birth = noise(i + 500) * .62, size = smooth(birth, birth + .38, grown)
    if (size <= 0) continue
    const s = noise(i + 510) < .5 ? -1 : 1, y = -88 + 190 * noise(i + 520), long = (4 + 15 * noise(i + 530) ** 1.6) * size, tilt = (noise(i + 540) - .3) * 9
    p.beginPath()
    p.moveTo(s * (half - 3), y)
    p.quadraticCurveTo(s * (half + long * .5), y + tilt * .3, s * (half + long), y + tilt)
    p.moveTo(s * (half + long * .45), y + tilt * .28)
    p.lineTo(s * (half + long * .8), y + tilt * .3 - 5 * size)
    p.moveTo(s * (half + long * .3), y + tilt * .16)
    p.lineTo(s * (half + long * .56), y + tilt * .3 + 4 * size)
    stroke(p, i % 3 ? '#8a4527' : '#b5673f', .9 + .9 * size)
  }
  for (let i = 0; i < 380; i++) {
    const birth = noise(i + 600) * .72, size = smooth(birth, birth + .26, grown)
    if (size <= 0) continue
    const x = (noise(i + 610) - .5) * 2 * (half + 6 * size), y = -90 + 192 * noise(i + 620), r = (1.1 + 2.1 * noise(i + 630) ** 1.5) * size
    oval(p, x + .7, y + .9, r, r, '#5b2814')
    oval(p, x, y, r * .86, r * .84, i % 4 ? '#a9572f' : '#d48a5c')
    if (i % 3 === 0) oval(p, x - r * .3, y - r * .34, r * .36, r * .3, '#ffd0aad0')
  }
}

function still(p: Pen, view: Window, symbol: string, tint: string | undefined, t: number) {
  inBeaker(p, view, symbol, t, tint ? '158,200,146' : '214,226,220', tint ? .55 : .1, () => {}, () => {})
}

/** Copper held in a flame: the rainbow of a very thin skin of oxide runs ahead of the black. */
function oxide(p: Pen, [width, top, bottom]: Window, t: number) {
  const hot = smooth(.02, .12, t) * (1 - smooth(.86, .95, t)), p0 = smooth(.1, .86, t)
  const x0 = -158, x1 = 116, y = -226
  room(p, width, top, bottom, 190, 1 + .3 * hot)
  glow(p, 26, 6, 84, 22, '58,40,20', .6, .5)
  burner(p, hot, t)
  // Tongs from the right.
  p.lineCap = 'round'
  p.beginPath(); p.moveTo(98, y - 4); p.lineTo(width / 2 + 20, y - 74)
  stroke(p, '#2a1b0e90', 11); stroke(p, '#8d8981', 8); stroke(p, '#efece4', 2.4)
  p.beginPath(); p.moveTo(98, y + 12); p.lineTo(width / 2 + 20, y - 58)
  stroke(p, '#2a1b0e90', 11); stroke(p, '#77736b', 8); stroke(p, '#dcd8ce', 2)
  const sheet = () => {
    p.beginPath()
    p.moveTo(x0 + 24, y - 27); p.lineTo(x1 + 12, y - 27); p.lineTo(x1 - 12, y + 29); p.lineTo(x0, y + 29)
    p.closePath()
  }
  p.save()
  p.translate(3, 7); sheet(); p.fillStyle = '#120a0560'; p.fill()
  p.restore()
  p.save()
  sheet()
  p.clip()
  p.fillStyle = ramp(p, x0, y - 27, x1, y + 29, [[0, '#8d4426'], [.24, '#f2a878'], [.46, '#c26a42'], [.7, '#eb9d6e'], [1, '#8a4124']])
  p.fillRect(x0, y - 40, x1 - x0 + 30, 90)
  // One gradient per row, each a little out of step with the last, so the colours run in smooth uneven rings.
  const skins = [[217, 124, 70], [196, 78, 62], [150, 62, 124], [78, 90, 158], [112, 156, 158], [164, 140, 84], [62, 46, 38], [27, 23, 21]]
  const ageAt = (x: number, row: number) => clamp((p0 * 1.62 - (Math.hypot(x + 26, row * 1.5) + 9 * Math.sin(row * .11 + 1) + 5 * Math.sin(x * .05 + row * .19)) / 150) / .62) * (1 - .92 * smooth(84, 108, x))
  for (let row = -30; row < 32; row += 3) {
    p.fillStyle = across(p, x0, x1 + 16, Array.from({ length: 33 }, (_, i) => {
      const age = ageAt(mix(x0, x1 + 16, i / 32), row), s = Math.min(skins.length - 1.001, age * (skins.length - 1)), n = Math.floor(s)
      return [i / 32, `rgba(${skins[n].map((c, k) => Math.round(mix(c, skins[n + 1][k], s - n))).join(',')},${(smooth(0, .12, age) * .93).toFixed(3)})`] as const
    }))
    p.fillRect(x0, y + row, x1 - x0 + 16, 3.4)
  }
  p.globalAlpha = 1
  for (let i = 0; i < 260; i++) {
    const x = x0 + 268 * noise(i + 800), black = smooth(.5, 1, clamp((p0 * 1.62 - Math.abs(x + 26) / 150) / .62)) * (1 - smooth(78, 100, x))
    if (black > 0) oval(p, x, y - 27 + 58 * noise(i + 810), 1 + 1.8 * noise(i + 820), .9, i % 3 ? `rgba(10,8,7,${(.7 * black).toFixed(3)})` : `rgba(150,138,124,${(.3 * black).toFixed(3)})`)
  }
  p.save()
  p.globalCompositeOperation = 'lighter'
  glow(p, -26, y + 14, 92, 38, '255,86,22', .85 * hot * smooth(.08, .3, t))
  p.restore()
  p.fillStyle = ramp(p, x0, y - 27, x0 + 70, y + 29, [[0, '#ffffff00'], [.5, '#ffffff2e'], [1, '#ffffff00']])
  p.fillRect(x0, y - 40, 120, 90)
  p.restore()
  sheet()
  stroke(p, '#ffe2c678', 1.3)
}

function burner(p: Pen, hot: number, t: number) {
  const x = -26
  oval(p, x, -2, 62, 17, ramp(p, x - 62, 0, x + 62, 0, [[0, '#4a4640'], [.3, '#a8a298'], [1, '#2f2b26']]), '#d8d2c670', 1.2)
  p.fillStyle = across(p, x - 11, x + 11, [[0, '#6b4a18'], [.3, '#f2d491'], [.55, '#b98a3c'], [1, '#573a10']])
  p.fillRect(x - 11, -100, 22, 96)
  p.fillStyle = across(p, x - 15, x + 15, [[0, '#6b4a18'], [.3, '#ffe6a8'], [.55, '#b98a3c'], [1, '#573a10']])
  p.fillRect(x - 15, -44, 30, 17)
  oval(p, x, -100, 11, 3, '#2a1c0c', '#ffe6a8', 1)
  if (hot <= 0) return
  p.save()
  p.globalCompositeOperation = 'lighter'
  glow(p, x, -152, 78, 104, '66,120,255', .3 * hot)
  const cone = (w: number, h: number, stops: Stops, sway: number) => {
    p.beginPath()
    p.moveTo(x - w, -101)
    p.bezierCurveTo(x - w * 1.7, -101 - h * .4, x + sway - w * .5, -101 - h * .8, x + sway, -101 - h)
    p.bezierCurveTo(x + sway + w * .5, -101 - h * .8, x + w * 1.7, -101 - h * .4, x + w, -101)
    p.closePath()
    p.fillStyle = down(p, -101 - h, -101, stops)
    p.fill()
  }
  p.globalAlpha = hot
  const f = Math.sin(t * 120) * 1.4
  cone(13, 102 + f, [[0, '#6f8bff30'], [.4, '#4a76ff70'], [1, '#3c6cff96']], f)
  cone(8, 48, [[0, '#d2f0ffe8'], [.5, '#6fb6ffb8'], [1, '#4a8cff70']], 0)
  // It spreads where it meets the metal.
  glow(p, x, -196, 86, 12, '92,134,255', .5)
  p.restore()
}

/** Magnesium ribbon in a jar of oxygen. The light is kept steady and well below the real thing. */
function burn(p: Pen, [width, top, bottom]: Window, t: number) {
  const v = { ...beaker, r: 116, foot: 112, h: 276, level: 0 }
  const flare = smooth(.05, .16, t) * (1 - smooth(.8, .94, t)), eaten = smooth(.08, .88, t), smoke = smooth(.12, .7, t) * (1 - .45 * smooth(.88, 1, t))
  room(p, width, top, bottom, 200, 1 + 1.1 * flare)
  footing(p, v, '255,255,255', 0)
  behind(p, v)
  const point = (s: number) => ({ x: 4 + Math.sin(s * 9.4) * 17 * (1 - .2 * s), y: -58 - 176 * s })
  const tip = point(eaten)
  p.save()
  p.globalCompositeOperation = 'lighter'
  glow(p, 0, -8, 150, 34, '255,247,226', .62 * flare)
  p.restore()
  // White oxide: a crust that keeps the shape of the ribbon, flakes below, smoke in the jar.
  const ribbon = (from: number, to: number, w: number, color: string | CanvasGradient) => {
    if (to - from < .005) return
    p.beginPath()
    for (let i = 0; i <= 40; i++) { const q = point(mix(from, to, i / 40)); p.lineTo(q.x, q.y) }
    stroke(p, color, w)
  }
  p.lineCap = 'round'
  p.lineJoin = 'round'
  for (let i = 0; i < 150; i++) {
    const s = noise(i + 900) * .92, age = (eaten - s) / .16
    if (age <= 0) continue
    const q = point(s), fall = clamp(age) ** 1.5, x = q.x + (noise(i + 910) - .5) * (20 + 120 * fall), r = .8 + 1.9 * noise(i + 920) ** 1.4
    oval(p, x, mix(q.y, 2 - 16 * noise(i + 930) * (1 - Math.abs(x) / 110), fall), r * 1.5, r * .8, i % 3 ? '#f4f0e6' : '#cfc8b8')
  }
  // The ash is chalk. It holds the shape of the ribbon until its own weight breaks the lower half off.
  const cut = .4, drop = clamp((eaten - .56) / .13) ** 2
  const ash = (from: number, to: number) => {
    ribbon(from, to, 6.4, '#9f978a')
    ribbon(from, to, 4.4, '#efebe0')
    for (let i = 0; i < 60; i++) {
      const at = i / 60 + noise(i + 940) * .012
      if (at < from || at > to) continue
      const q = point(at)
      oval(p, q.x + (noise(i + 942) - .5) * 5.5, q.y, 1 + 1.3 * noise(i + 944), .8 + noise(i + 946), i % 3 ? '#fffdf5' : '#b5ad9e')
    }
  }
  ash(drop > 0 ? cut : 0, eaten)
  if (drop > 0 && drop < 1) {
    p.save()
    p.translate(7 * drop, 46 * drop)
    ash(0, cut)
    p.restore()
  }
  // What came down lies in short lengths among the flakes.
  if (drop === 1) for (let i = 0; i < 9; i++) {
    const x = -34 + i * 8.6 + 4 * noise(i + 950), y = 3 - 13 * noise(i + 952), a = noise(i + 954) * 2.6, r = 4 + 5 * noise(i + 956)
    for (const [w, c] of [[6, '#9f978a'], [4.2, '#f4f0e6']] as const) {
      p.beginPath(); p.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r * .34); p.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * .34); stroke(p, c, w)
    }
  }
  // The metal is a flat grey strip that catches the light where it turns.
  ribbon(eaten, 1.1, 8.6, '#4b4742')
  ribbon(eaten, 1.1, 6.6, '#8d8983')
  for (let i = 0; i < 9; i++) {
    const s = .08 + i * .125
    if (s > eaten) ribbon(s, s + .06, 3.6, i % 2 ? '#dcd9d3' : '#b4b0a9')
  }
  for (let i = 0; i < 26; i++) {
    const rise = (t * 2.2 + noise(i + 950)) % 1, x = (noise(i + 960) - .5) * 150 * (.4 + rise), y = mix(-40, -262, rise)
    glow(p, x, y, 40 + 26 * rise, 34, '250,247,238', .26 * smoke * Math.sin(Math.PI * rise))
  }
  if (flare > 0) {
    p.save()
    p.globalCompositeOperation = 'lighter'
    glow(p, tip.x, tip.y, 330, 300, '255,246,226', .34 * flare)
    glow(p, tip.x, tip.y, 110, 104, '255,252,242', .72 * flare)
    glow(p, tip.x, tip.y, 34, 32, '255,255,255', flare, .5)
    for (let i = 0; i < 22; i++) {
      const age = (t * 7 + noise(i + 970)) % 1, a = noise(i + 980 + Math.floor(t * 7 + noise(i + 970)) * 3) * TAU, d = 12 + 62 * age
      oval(p, tip.x + Math.cos(a) * d, tip.y + Math.sin(a) * d * .8 + 26 * age * age, 1.5 * (1 - age) + .3, 1.5 * (1 - age) + .3, `rgba(255,250,232,${((1 - age) * flare).toFixed(3)})`)
    }
    p.restore()
  }
  tweezers(p, point(1.1).x + 1, point(1.1).y + 4, 0, 1.05)
  front(p, v, false)
}

/** Gallium: a crystal lump sinks into a mirror. It is the same metal before and after. */
function melt(p: Pen, [width, top, bottom]: Window, t: number) {
  const u = smooth(.16, .92, t), warm = smooth(.02, .4, t)
  room(p, width, top, bottom, 236, 1)
  // A shallow glass dish.
  glow(p, 26, 5, 196, 48, '70,48,24', .5, .55)
  oval(p, 0, -2, 176, 176 * .268, '#fff6e21c', '#fffbf0a0', 2)
  oval(p, 0, -8, 170, 170 * .262, null, '#fffbf04d', 1.4)
  p.save()
  p.globalCompositeOperation = 'lighter'
  glow(p, 0, -2, 210, 56, '255,128,40', .34 * warm)
  p.restore()
  const wide = mix(92, 150, u), high = mix(122, 27, u ** .8), y = -5
  glow(p, 10, y + 6, wide * 1.12, wide * .3, '48,28,12', .72, .72)
  const facets = 1 - smooth(.06, .62, u)
  const body = () => {
    p.beginPath()
    for (let i = 0; i <= 120; i++) {
      const a = i / 120 * TAU, c = Math.cos(a), s = Math.sin(a)
      // Low corners and a broken ridge while it is solid; a drop held by its own surface once it is not.
      const rough = 1 + facets * (.075 * Math.sin(a * 4 + .6) + .05 * Math.cos(a * 7 + 1.1) + .02 * Math.sin(a * 13))
      p.lineTo(c * wide * rough, y + (s > 0 ? s * wide * .24 : s * high) * rough)
    }
    p.closePath()
  }
  p.save()
  body()
  p.fillStyle = down(p, y - high, y + wide * .24, [
    [0, '#fffefa'], [.16, '#e9e8e6'], [.3, '#8f8a84'], [.46, '#3d352e'], [.58, '#54473b'], [.7, '#c9b594'], [.86, '#fff3da'], [1, '#8d7a60'],
  ])
  p.fill()
  p.clip()
  glow(p, -wide * .36, y - high * .56, wide * .5, high * .3, '255,255,252', .95, .2)
  glow(p, wide * .5, y - high * .1, wide * .42, high * .34, '255,226,184', .36)
  // Crystal faces fade as they lose their edges.
  if (facets > 0) {
    const face = (points: number[], color: string) => {
      p.beginPath()
      for (let i = 0; i < points.length; i += 2) p.lineTo(points[i] * wide, y + points[i + 1] * (points[i + 1] > 0 ? wide * .24 : high))
      p.closePath()
      p.fillStyle = color
      p.fill()
      stroke(p, '#ffffff66', 1)
    }
    p.globalAlpha = facets
    face([-1.2, -.3, -.62, -.72, -.42, .1, -.8, 1.1, -1.3, .8], '#b9b7b4f2')
    face([-.62, -.72, -.1, -1.2, .16, -.62, -.42, .1], '#f4f3f0f2')
    face([-.42, .1, .16, -.62, .34, .22, -.1, 1.2, -.8, 1.1], '#8d8a87f2')
    face([-.1, -1.2, .7, -1.1, .62, -.5, .16, -.62], '#ffffff')
    face([.16, -.62, .62, -.5, .84, .1, .34, .22], '#cbc9c6f2')
    face([.62, -.5, .7, -1.1, 1.3, -.4, 1.2, .3, .84, .1], '#67625df2')
    face([.34, .22, .84, .1, 1.2, .3, 1, 1.2, -.1, 1.2], '#54504bf2')
    p.globalAlpha = 1
  }
  p.restore()
  body()
  stroke(p, down(p, y - high, y + wide * .24, [[0, '#ffffffd0'], [.6, '#ffffff40'], [1, '#fff6e2f0']]), 1.6)
  // The lamp, stretched along the drop.
  if (u > .3) {
    p.save()
    p.globalAlpha = smooth(.3, .8, u)
    p.lineCap = 'round'
    p.beginPath()
    p.ellipse(-wide * .1, y - 1, wide * .72, high * .74, 0, Math.PI * 1.12, Math.PI * 1.56)
    stroke(p, '#ffffff', 5)
    p.restore()
  }
  p.beginPath()
  p.ellipse(0, -2, 176, 176 * .268, 0, .1, Math.PI - .1)
  stroke(p, across(p, -176, 176, [[0, '#fffdf4d0'], [.3, '#fffdf480'], [.7, '#ffffff'], [1, '#fffdf4c0']]), 2.8)
}

/** A hundred atoms of radon-222 over one half-life. Each that decays leaves the short straight streak
 * an alpha particle draws in a cloud chamber; all of them are the same length, for all have the same energy. */
function decay(p: Pen, t: number) {
  const now = smooth(.06, .94, t)
  oval(p, 0, 6, 214, 214, '#0c0705a8', '#d6b57038', 2)
  glow(p, -50, -60, 220, 210, '180,196,214', .1)
  const threshold = (i: number) => -Math.log2((((i * 37) % 100) + .5) / 100)
  const place = (i: number) => {
    // A sunflower packing fills the disc evenly without a grid.
    const r = 176 * Math.sqrt((i + .5) / 100), a = i * 2.399963
    return [Math.cos(a) * r, 6 + Math.sin(a) * r] as const
  }
  p.lineCap = 'round'
  p.save()
  p.beginPath()
  p.arc(0, 6, 212, 0, TAU)
  p.clip()
  for (let i = 0; i < 100; i++) {
    const age = (now - threshold(i)) / .34
    if (age <= 0 || age >= 1) continue
    const [x, y] = place(i), a = noise(i) * TAU, long = 78 * smooth(0, .07, age), fade = (1 - age) ** 1.3
    for (const [w, alpha] of [[9 + 9 * age, .12], [4 + 4 * age, .3], [1.6, .9]]) {
      p.beginPath()
      p.moveTo(x, y)
      p.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long)
      stroke(p, `rgba(244,240,228,${(alpha * fade).toFixed(3)})`, w)
    }
  }
  p.restore()
  for (let i = 0; i < 100; i++) {
    const [x, y] = place(i), age = now - threshold(i), changed = age >= 0
    if (changed && age < .1) glow(p, x, y, 26, 26, '255,226,160', .9 * (1 - age / .1))
    const g = p.createRadialGradient(x - 2.4, y - 3, .5, x, y, 7.4)
    g.addColorStop(0, changed ? '#dbe6e2' : '#fff6d6')
    g.addColorStop(.45, changed ? '#7f948f' : '#e3b85e')
    g.addColorStop(1, changed ? '#33423f' : '#7d5518')
    oval(p, x, y, changed ? 6 : 7, changed ? 6 : 7, g)
  }
}

/** The neon tube keeps its own drawing and its own 600 × 300 frame. */
function neon(ctx: Pen, width: number, height: number, t: number) {
  const scale = Math.min(width / (width < 420 ? 400 : 450), height / 300)
  ctx.save(); ctx.translate(width / 2 - 300 * scale, (height - 300 * scale) / 2); ctx.scale(scale, scale)
  const ellipse = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), 0, 0, TAU); ctx.fillStyle = fill; ctx.fill() }
  const line = (points: number[], color: string, lineWidth = 1) => { ctx.beginPath(); ctx.moveTo(points[0], points[1]); for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]); ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.stroke() }
  const halo = (x: number, y: number, r: number, color: string) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, '#ffffff00'); ellipse(x, y, r, r, g) }
  const ring = (x: number, y: number, r: number, alpha: number) => { ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath(); ctx.ellipse(x, y, r, r * .22, 0, 0, TAU); ctx.strokeStyle = '#ffe9c9'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore() }
  for (let i = 0; i < 3; i++) ring(300, 260, 180 + i * 14, .08)
  const shadow = ctx.createRadialGradient(300, 265, 5, 300, 265, 180); shadow.addColorStop(0, '#140b0599'); shadow.addColorStop(1, '#140b0500'); ellipse(300, 265, 180, 23, shadow)
  const power=smooth(.13,.48,t),x=300,y=147
  halo(x,y,145,`rgba(255,99,33,${power*.25})`)
  ctx.lineCap='round';ctx.lineJoin='round'
  const tube=()=>{ctx.beginPath();ctx.moveTo(238,52);ctx.lineTo(238,205);ctx.bezierCurveTo(238,259,362,259,362,205);ctx.lineTo(362,52)}
  tube();ctx.strokeStyle='#b9ab9888';ctx.lineWidth=19;ctx.stroke()
  tube();ctx.strokeStyle=`rgba(237,243,223,${.15+.72*power})`;ctx.lineWidth=13;ctx.stroke()
  ctx.save();tube();ctx.strokeStyle=`rgba(255,86,27,${power})`;ctx.shadowColor='#ff713a';ctx.shadowBlur=22*power;ctx.lineWidth=9;ctx.stroke()
  tube();ctx.strokeStyle=`rgba(255,187,111,${power*.9})`;ctx.lineWidth=3;ctx.stroke();ctx.restore()
  line([233,58,233,203],'#ffffff88',1.5);line([357,58,357,203],'#ffffff66',1.5)
  for(const ex of [238,362]){ctx.fillStyle='#615f55';ctx.fillRect(ex-12,40,24,27);ctx.fillStyle='#b9c3b1';ctx.fillRect(ex-10,45,20,5);line([ex,40,ex,26,300,26],'#9ca998',2)}
  ellipse(300,257,80,8,`rgba(255,117,59,${power*.17})`)
  ctx.restore()
}
