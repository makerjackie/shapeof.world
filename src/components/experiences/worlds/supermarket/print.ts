import * as THREE from 'three'
import type { Swatch } from './geometry'
import { randomStream } from './model'

/** Paint directly into a padded atlas. All artwork is local and uses system
 * fonts, so zooming into stock needs neither a network request nor an SVG. */
export class Print {
  readonly ctx: CanvasRenderingContext2D
  private readonly size: number
  private readonly paper: HTMLCanvasElement

  constructor(size: number) {
    this.size = size
    this.paper = document.createElement('canvas')
    this.paper.width = this.paper.height = size
    this.ctx = this.paper.getContext('2d', { alpha: false })!
    this.rect(0, 0, size, size, '#fff')
  }

  tile(x: number, y: number, w: number, h: number, paint: () => void): Swatch {
    const c = this.ctx
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    paint()
    c.restore()
    const k = 1 / this.size,
      pad = 2
    return [(x + pad) * k, 1 - (y + h - pad) * k, (x + w - pad) * k, 1 - (y + pad) * k]
  }

  rect(x: number, y: number, w: number, h: number, tint: string | CanvasGradient) {
    this.ctx.fillStyle = tint
    this.ctx.fillRect(x, y, w, h)
  }

  oval(x: number, y: number, w: number, h: number, tint: string, angle = 0) {
    const c = this.ctx
    c.fillStyle = tint
    c.beginPath()
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2)
    c.fill()
  }

  path(points: string, tint: string) {
    this.ctx.fillStyle = tint
    this.ctx.fill(new Path2D(points))
  }

  line(points: string, tint: string, w = 2) {
    const c = this.ctx
    c.strokeStyle = tint
    c.lineWidth = w
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke(new Path2D(points))
  }

  type(
    words: string,
    x: number,
    y: number,
    px: number,
    tint: string,
    width: number,
    weight = 800,
    align: CanvasTextAlign = 'center',
  ) {
    const c = this.ctx
    c.fillStyle = tint
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = weight + ' ' + px + 'px "Avenir Next", "Arial", "PingFang SC", "Microsoft YaHei", sans-serif'
    c.fillText(words, x, y, width)
  }

  gradient(stops: string[], w: number, h: number) {
    const g = this.ctx.createLinearGradient(0, 0, w, h)
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color))
    return g
  }

  fibres(w: number, h: number) {
    const rng = randomStream(321)
    for (let i = 0; i < 2600; i++) {
      this.rect(rng() * w, rng() * h, 1 + rng() * 3, 1, rng() < 0.5 ? '#90978121' : '#fff8d527')
    }
  }

  texture() {
    const map = new THREE.CanvasTexture(this.paper)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    return map
  }
}

export function barcode(p: Print, x: number, y: number, w: number, h: number) {
  const random = randomStream(591)
  p.rect(x - 7, y - 4, w + 14, h + 8, '#fffef8')
  for (let xx = x; xx < x + w - 4; xx += 2 + 3 * random()) {
    const width = 1 + 3 * random()
    p.rect(xx, y, width, h, '#1a2a3e')
    xx += width
  }
}
