import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { Skin, Surface, tone, vec } from './mesh'
import { mix, random } from './model'

// Coordinates on a flattened forewing. Span in mm, v from the costa to the
// trailing edge. The two hindwings have their own shorter and narrower outline.
const chords = [
  [ .16, .69, 1.10, 1.53, 1.89, 2.21, 2.48, 2.72, 2.88, 3.02, 3.09, 3.12, 3.13, 3.10, 3.02, 2.92, 2.76, 2.51, 2.09, 1.48, .08 ],
  [ .09, .47, .83, 1.11, 1.28, 1.53, 1.66, 1.78, 1.88, 1.92, 1.93, 1.92, 1.84, 1.74, 1.59, 1.46, 1.28, 1.06, .83, .55, .04 ],
]
export function wingMesh(fine: boolean) {
  const skin = new Skin()
  for (const second of [1, 0]) for (const s of [-1, 1]) {
    const spans = chords[second], angle = second ? .070 : .20
    skin.grid(fine ? 70 : 22, fine ? 15 : 4, (t, v) => {
      // More stations near the apex preserve the rounded leading edge.
      const u = t < .9 ? t : .9 + .1 * Math.sin((t - .9) * Math.PI * 5)
      const at = Math.min(19, Math.floor(u * 20))
      const w = u >= .95 ? spans[19] * Math.sqrt(Math.max(.00024,20 * (1-u))) : mix(spans[at], spans[at + 1], u * 20 - at)
      const length = u * (second ? 6.39 : 9.29), chord = (.51 - v) * w
      const spread = Math.sin(angle) * length + chord * Math.cos(angle)
      const x = 1.35 + spread
      const y = (second ? 1.82 : 2.59) - Math.cos(angle) * length + chord * Math.sin(angle)
      const z = 1.14 + .45 * Math.sin(u * 2.7) - .44 * u * u - .48 * spread + .087 * Math.sin(9 * v + u * 5) + (second ? -.21 : .244)
      return vec(s * x, y, z)
    }, () => tone(0xf0d59d), second ? Surface.Vein : Surface.Wing, s === -1 ? -4 : -5)
  }
  return skin.mesh()
}

/** Draw the junctions once at high resolution. R stores veins, G stores
 * a small side highlight on each rib, B is the irregular grain of the film. */
export function veinTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const ctx = canvas.getContext('2d')!
  const rng = random(500)
  const pixels = ctx.createImageData(canvas.width, canvas.height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i + 2] = 255 * rng()
    pixels.data[i + 3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  ctx.scale(1.024, 1)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.globalCompositeOperation = 'lighter'
  const stroke = (data: string, width: number) => {
    const path = new Path2D(data)
    ctx.strokeStyle = '#004400'
    ctx.lineWidth = 1.4 * width
    ctx.translate(0, -1.4); ctx.stroke(path); ctx.translate(0, 1.4)
    ctx.strokeStyle = '#ee0000'
    ctx.lineWidth = width; ctx.stroke(path)
  }
  for (const hind of [false, true]) {
    ctx.save()
    if (hind) ctx.translate(0, 320)
    ctx.beginPath(); ctx.rect(0, 0, 1000, 320); ctx.clip()
    stroke('M0 5 Q457 1 994 4', 5.2)
    if (!hind) {
      stroke('M0 32 Q76 58 231 31 T493 24 Q553 42 653 25 T908 12', 8)
      stroke('M12 155 Q96 143 176 109 Q257 86 361 110 L457 79 C497 56 500 33 535 30', 6)
      stroke('M6 242 Q93 208 144 211 L318 208 Q399 234 483 244 L622 239', 4)
      stroke('M10 283 Q77 285 153 265 Q271 240 372 275 Q406 285 422 319 M184 206 Q185 157 211 98 M297 210 L328 275', 4)
      stroke('M342 105 Q368 97 386 140 Q422 197 488 162 C516 140 551 163 605 134 Q645 118 689 127 Q750 132 785 165', 5)
      stroke('M478 73 L536 87 Q557 85 581 71 Q601 65 637 90 Q671 104 696 81 L887 23 M514 52 L569 23', 4.5)
      stroke('M388 146 Q355 174 350 214 M467 170 Q462 192 479 243 M571 152 Q568 211 621 239 M617 239 Q674 246 720 290', 4.2)
      stroke('M474 76 Q496 110 482 165 M540 83 C532 104 567 129 589 142 M633 89 L668 125 M697 81 L720 131', 4)
      stroke('M471 14 Q508 9 540 9 L559 5', 14)
      stroke('M8 66 Q37 87 73 139 M8 205 L47 138 M16 254 L40 303', 8)
    } else {
      stroke('M0 24 Q112 55 301 31 T787 16 M0 126 Q185 106 258 92 L418 95 Q554 46 734 112', 6.5)
      stroke('M0 237 Q153 171 244 185 T512 228 Q590 245 631 288 M200 185 L251 94 M394 96 L462 219 M31 284 Q144 276 292 240 L378 318', 4.8)
      for (let i = 0; i < 18; i++) stroke('M' + (469 + i * 9) + ' 2 l-6 11', 2)
    }
    ctx.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.flipY = false
  return texture
}
