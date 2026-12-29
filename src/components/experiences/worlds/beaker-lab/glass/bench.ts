import type { LabFrame } from '../frame'
import { type Layer, type Pen, type View, across, clamp, down, glow, noise, oval, rect, stroke } from './draw'

/** A school laboratory by the window: green gloss paint, a white glazed counter, the sun coming in from the right. */
export function bench(p: Pen, frame: LabFrame, cache: Layer) {
  const { width, height, active } = frame
  const low = frame.quality === 'low'
  const w = active.width, x = active.cx
  const horizon = active.bottom - .29 * w
  const k = Math.min(frame.dpr, (low ? 1040 : 2100) / Math.max(width, height))
  const image = cache.paint(
    [width, height, x, w, horizon, Number(low)].map(Math.round).join('/'),
    Math.ceil(width * k), Math.ceil(height * k), g => {
      g.scale(k, k)
      wall(g, width + 2, horizon, x, w, low)
      counter(g, width + 2, height + 2, horizon, x, w, low)
    },
  )
  p.drawImage(image, 0, 0, width, height)
}

function wall(g: Pen, width: number, horizon: number, x: number, w: number, low: boolean) {
  rect(g, 0, 0, width, horizon + 2, down(g, 0, horizon, [
    [0, '#4b6d59'], [.34, '#557a64'], [.82, '#4c705b'], [1, '#3f6150'],
  ]))
  // Shade gathers away from the window, where the words stand.
  rect(g, 0, 0, width, horizon + 2, across(g, 0, width, [
    [0, '#1d392c8a'], [.34, '#1d392c4a'], [.62, '#1d392c00'], [1, '#d8e6c81c'],
  ]))
  glow(g, x + .1 * w, horizon - .62 * w, 1.05 * w, .95 * w, '#a9c7a634', .5)
  // Gloss paint is never quite flat: wide, faint waves in the shine.
  for (let i = 0; i < (low ? 5 : 11); i++) {
    const u = noise(i * 5 + 3) * width, v = noise(i * 5 + 4) * horizon
    glow(g, u, v, (.3 + .5 * noise(i * 5 + 5)) * w, (.12 + .2 * noise(i * 5 + 6)) * w, i % 2 ? '#f4f7df0b' : '#10291d12', .5, .12)
  }
}

function counter(g: Pen, width: number, height: number, horizon: number, x: number, w: number, low: boolean) {
  const depth = height - horizon
  rect(g, 0, horizon, width, depth, down(g, horizon, height, [
    [0, '#b9c8b8'], [.07, '#cfd9cb'], [.3, '#e4e8dc'], [.7, '#f2f1e7'], [1, '#e9e8dd'],
  ]))
  // The glaze gives back the green of the wall, most of all at a grazing angle.
  rect(g, 0, horizon, width, .3 * w, down(g, horizon, horizon + .3 * w, [
    [0, '#4f735e96'], [.3, '#5f836c4d'], [1, '#7b9c8400'],
  ]))
  // Tile joints run to one vanishing point far behind the wall.
  const far = horizon - 1.75 * w
  g.save()
  g.beginPath()
  g.rect(0, horizon, width, depth)
  g.clip()
  const joint = (path: () => void) => {
    g.beginPath(); path(); stroke(g, '#8fa3936e', Math.max(1, w * .0042))
    g.save(); g.translate(1, 1); g.beginPath(); path(); stroke(g, '#ffffff8c', 1); g.restore()
  }
  for (let i = -14; i <= 14; i++) {
    const near = x + (i + .32) * .56 * w * (height - far) / (horizon - far + .5 * w)
    joint(() => { g.moveTo(x + (near - x) * (horizon - far) / (height - far), horizon); g.lineTo(near, height) })
  }
  for (let i = 1; i < 12; i++) {
    const y = far + (horizon - far) / Math.max(.02, 1 - i * .105)
    if (y > height) break
    joint(() => { g.moveTo(0, y); g.lineTo(width, y) })
  }
  g.restore()
  // Sun on the glaze.
  glow(g, x + 1.35 * w, horizon + .42 * w, 1.2 * w, .34 * w, '#fff8dfb8', .5)
  glow(g, x + 1.02 * w, horizon + .1 * w, .8 * w, .07 * w, '#fffbeb80', .5)
  if (!low) for (let i = 0; i < 70; i++) {
    const y = horizon + noise(i * 3 + 90) ** 1.4 * depth
    oval(g, noise(i * 3 + 91) * width, y, .7 + noise(i * 3 + 92), .5, '#6b7f6e2e')
  }
  // Where the wall meets the counter.
  rect(g, 0, horizon - .035 * w, width, .035 * w, down(g, horizon - .035 * w, horizon, [[0, '#16302400'], [1, '#1630246b']]))
  rect(g, 0, horizon, width, Math.max(1.4, .007 * w), '#eef3e8c8')
}

/** The window thrown on the wall, with the shadow of a branch moving in it. The picture is tiny and drawn
 * large, which gives the soft edge a real penumbra has. */
export function sunlight(p: Pen, frame: LabFrame, cache: Layer) {
  const { active, width } = frame
  const w = active.width, bottom = active.bottom - .29 * w
  const tall = frame.width < frame.height
  const left = tall ? active.cx - .62 * w : active.cx - .66 * w
  const right = Math.min(width, active.cx + (tall ? .86 : 1.18) * w)
  const top = tall ? bottom - 1.62 * w : 0
  const t = frame.reduced ? 0 : frame.now ?? 0
  const cols = 264, rows = 192
  const image = cache.paint(String(Math.floor(t * 24)), cols, rows, g => {
    // Seen from the wall the sun has a width, so every edge is drawn a few times, a little apart.
    g.globalCompositeOperation = 'lighter'
    g.fillStyle = 'rgba(66,70,44,.25)'
    for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
      const x0 = 14 + i * 82 + k * 1.7, x1 = x0 + 68
      const y = (x: number) => -24 + j * 54 + k * 1.5 + (cols - x) * .2
      g.beginPath()
      g.moveTo(x0, y(x0)); g.lineTo(x1, y(x1)); g.lineTo(x1, y(x1) + 43); g.lineTo(x0, y(x0) + 43)
      g.closePath(); g.fill()
    }
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 46; i++) {
      const branch = i % 4, along = noise(i * 7 + 1)
      const sway = Math.sin(t * (.5 + .16 * branch) + branch * 2.1 + along * 1.6) * (2 + 9 * along)
      const x = 268 - along * (116 + 26 * branch) + sway
      const y = 4 + branch * 38 + along * 48 + (noise(i * 7 + 2) - .5) * 34 + sway * .4
      g.save()
      g.translate(x, y)
      g.rotate(.5 + noise(i * 7 + 3) * 1.5 + sway * .025)
      g.fillStyle = 'rgba(0,0,0,' + (.13 + .13 * noise(i * 7 + 5)).toFixed(3) + ')'
      for (let k = 0; k < 3; k++) {
        g.beginPath()
        g.ellipse(k * 1.6, 0, 11.5 + 6 * noise(i * 7 + 4) + k * 1.6, 2.6 + k * 1.7, 0, 0, Math.PI * 2)
        g.fill()
      }
      g.restore()
    }
    // It fades out towards the words and towards the counter.
    g.fillStyle = across(g, 0, 104, [[0, '#000'], [1, '#0000']])
    g.fillRect(0, 0, cols, rows)
    g.fillStyle = down(g, 140, rows, [[0, '#0000'], [1, '#000b']])
    g.fillRect(0, 0, cols, rows)
    if (tall) {
      g.fillStyle = down(g, 0, 76, [[0, '#000'], [1, '#0000']])
      g.fillRect(0, 0, cols, rows)
    }
  })
  p.save()
  p.globalCompositeOperation = 'lighter'
  p.imageSmoothingQuality = 'high'
  p.drawImage(image, left, top, right - left, bottom - top)
  p.restore()
}

/** The enamel plate under the beaker, then its shadow, then the light the liquid lets through. */
export function contact(p: Pen, { cup, low }: View, tint: string | null) {
  const level = (cup.surface - cup.bottom) * 1000 / cup.width
  p.save()
  p.globalCompositeOperation = 'multiply'
  glow(p, -120, 18, 900, 176, '#5b71617a', .66)
  glow(p, -30, 30, 720, 128, '#4f655680', .82)
  p.restore()
  const rx = 690, ry = 126, y = -44
  oval(p, 0, y + 17, rx, ry, across(p, -rx, rx, [[0, '#8fa091'], [.3, '#b9c4b6'], [.8, '#dfe2d6'], [1, '#c7cdbf']]))
  oval(p, 0, y, rx, ry, across(p, -rx, rx, [[0, '#dde3d8'], [.42, '#f4f4ec'], [1, '#fffdf4']]))
  oval(p, 0, y, rx - 5, ry - 1, null, across(p, -rx, rx, [
    [0, '#1f4582'], [.2, '#2a56a0'], [.46, '#234a8c'], [.72, '#3e6fba'], [.86, '#7ea2d6'], [.92, '#3363ad'], [1, '#234a8c'],
  ]), 15)
  oval(p, 0, y - 1, rx - 15, ry - 4, null, '#ffffffb8', 2)
  // The well of the plate: shade under the near lip of light, brightness where it curves back up.
  oval(p, 0, y + 4, 572, 97, down(p, y - 96, y + 101, [[0, '#c9d3c6'], [.2, '#e4e8de'], [.66, '#f6f6ef'], [1, '#ffffff']]), '#b7c3b5a0', 2)
  for (const [a, r] of [[2.4, 7], [2.52, 4], [.62, 5]]) oval(p, Math.cos(a) * (rx - 6), y + Math.sin(a) * (ry - 1), r, r * .55, '#1b2730')
  p.save()
  p.globalCompositeOperation = 'multiply'
  glow(p, -36, -52, 548, 92, '#51695a9c', .74)
  glow(p, -270, -58, 420, 62, '#6f86747a', .6)
  // Colour first, as a stain of light on the enamel.
  const stain = tint ?? '#dfeadd'
  const strength = clamp(-level / 560)
  p.globalAlpha = strength
  glow(p, -418, -62, 330, 62, stain + (tint ? 'f0' : '66'), .7, .02)
  glow(p, -300, 18, 300, 34, stain + (tint ? '9c' : '30'), .6, -.03)
  glow(p, 392, -20, 190, 34, stain + (tint ? '70' : '22'), .6, .05)
  p.restore()
  // The cylinder is a lens: the sun gathers into a bright fold on the side away from the window.
  const clear = strength * (1 - .8 * clamp(cup.solid / .16))
  if (clear > .02) {
    p.save()
    p.globalCompositeOperation = 'lighter'
    p.globalAlpha = clear
    glow(p, -520, -62, 118, 15, tint ? tint + '9a' : '#fff3c98a', .5, .05)
    glow(p, -596, -56, 92, 24, tint ? tint + '52' : '#fff3c94a', .5, .05)
    if (!low) glow(p, -488, -62, 46, 5, '#fffdf0e0', .5, .04)
    p.restore()
  }
}
