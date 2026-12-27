import type { Element, Link } from './field'
import type { Disc, View } from './view'

type RGB = [number, number, number]
const pigment: Record<Element, RGB> = {
  Ca: [64, 195, 242], C: [67, 86, 111], O: [240, 88, 63], H: [228, 242, 252],
  Na: [176, 128, 249], Cl: [81, 223, 162],
}
const cool = [181, 241, 255]
const warm = [255, 206, 145]
const square = (v: number) => v * v
const bound = (v: number) => Math.min(1, Math.max(0, v))

/** Shade one unit sphere from its normal. Two studio lights, a backlit
 * caustic, grazing Fresnel and a softbox reflected across the upper pole.
 * No external texture. This small material cache is independent of the scene. */
function shade(element: Element, size: number) {
  if (typeof OffscreenCanvas === 'undefined') return null
  const canvas = new OffscreenCanvas(size, size)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const pixels = ctx.createImageData(size, size)
  const base = pigment[element]
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5) * 2 / size - 1
    const y = (j + .5) * 2 / size - 1
    const d = x * x + y * y
    if (d >= 1) continue
    const z = Math.sqrt(1 - d)
    const offset = (i + j * size) * 4
    const key = Math.max(0, -.48 * x - .67 * y + .56 * z)
    const secondary = Math.max(0, .8 * x + .3 * y - .25 * z)
    const glow = Math.max(0, .39 * x + .64 * y + .65 * z)
    const diffuse = .16 + .85 * key + .64 * secondary ** 3 + .54 * glow ** 9
    const reflect = (1 - z) ** 3
    const coolEdge = .91 * reflect + Math.max(0, -.93 * x - .31 * y + .18 * z) ** 18 * .95
    const goldEdge = Math.max(0, .85 * x + .48 * y + .21 * z) ** 22
    const hi = Math.max(0, -.35 * x - .48 * y + .804 * z) ** 82
    const sheen = .12 * Math.max(0, -.37 * x - .31 * y + .87 * z) ** 7
    const stripe = Math.exp(-square((y + .51 - x * .29 + .34 * x * x) * 29) - square((x + .28) * 2.9))
    const caustic = .56 * Math.exp(-square((d - .74) * 10) - square((.72 * x + .27 * y - .49) * 2.8)) * bound(1.7 * y)
    for (let k = 0; k < 3; k++) {
      pixels.data[offset + k] = base[k] * diffuse + cool[k] * (coolEdge + sheen) +
        warm[k] * (.87 * goldEdge + caustic) + 255 * (hi + .91 * stripe)
    }
    pixels.data[offset + 3] = 255 * bound((1 - d) * size * .42)
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

export function materials() {
  const sprites = new Map<Element, OffscreenCanvas | null>()
  function draw(ctx: CanvasRenderingContext2D, { atom, x, y, r }: Disc, low: boolean) {
    if (!sprites.has(atom.element)) sprites.set(atom.element, shade(atom.element, low ? 72 : 160))
    const sprite = sprites.get(atom.element)
    if (sprite) {
      ctx.drawImage(sprite, x - r, y - r, 2 * r, 2 * r)
    } else {
      // On older WebKit, keep the same colour and lighting direction.
      const gradient = ctx.createRadialGradient(x - r * .35, y - r * .48, 0, x, y, r)
      const rgb = pigment[atom.element]
      gradient.addColorStop(0, '#fff')
      gradient.addColorStop(.19, 'rgb(' + rgb.join(',') + ')')
      gradient.addColorStop(.74, 'rgb(' + rgb.map(v => Math.round(v * .39)).join(',') + ')')
      gradient.addColorStop(1, '#b1daf0')
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  function dispose() {
    for (const sprite of sprites.values()) if (sprite) sprite.width = sprite.height = 1
    sprites.clear()
  }
  return { draw, dispose }
}

function connector(ctx: CanvasRenderingContext2D, view: View, link: Link) {
  const a = view.byAtom.get(link.a)!
  const b = view.byAtom.get(link.b)!
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  if (length < .2) return
  const contact = link.type === 'contact'
  if (contact && length < a.r + b.r) return
  const double = link.type === 'double'
  const width = Math.max(1, Math.min(a.r, b.r) * (double ? .34 : .72))
  const nx = dy / length * width
  const ny = -dx / length * width
  if (contact) {
    const gap = Math.max(2.3, view.c.radius * .013)
    ctx.setLineDash([.2, gap])
    ctx.strokeStyle = '#c3f7ff'
    ctx.lineWidth = Math.max(1.2, gap * .55)
  } else {
    ctx.lineWidth = width
    const gradient = ctx.createLinearGradient(a.x - nx / 2, a.y - ny / 2, a.x + nx / 2, a.y + ny / 2)
    gradient.addColorStop(0, '#263d50')
    gradient.addColorStop(.3, '#50768b')
    gradient.addColorStop(.7, '#dcebf6')
    gradient.addColorStop(1, '#608da5')
    ctx.strokeStyle = gradient
  }
  for (const sign of double ? [-.76, .76] : [0]) {
    ctx.beginPath()
    const start = Math.min(.47, a.r * (contact ? .98 : .77) / length)
    const end = Math.min(.47, b.r * (contact ? .98 : .77) / length)
    ctx.moveTo(a.x + sign * nx + start * dx, a.y + sign * ny + start * dy)
    ctx.lineTo(b.x + sign * nx - end * dx, b.y + sign * ny - end * dy)
    ctx.stroke()
  }
  if (contact) ctx.setLineDash([])
}

/** Paint back to front. A bond sits behind its farther endpoint and
 * does not show through the face of either atom. */
export function particles(ctx: CanvasRenderingContext2D, view: View, cache: ReturnType<typeof materials>, low: boolean) {
  const alpha = ctx.globalAlpha
  const links = view.scene.links.slice()
  const depth = (l: Link) => Math.min(l.a.p[2], l.b.p[2])
  links.sort((a, b) => depth(a) - depth(b))
  let k = 0
  ctx.lineCap = 'round'
  for (const disc of view.discs) {
    while (k < links.length && depth(links[k]) <= disc.atom.p[2]) {
      const next = links[k++]
      ctx.globalAlpha = alpha * next.alpha
      connector(ctx, view, next)
    }
    ctx.globalAlpha = alpha * disc.atom.alpha
    cache.draw(ctx, disc, low)
  }
  ctx.globalAlpha = alpha
}
