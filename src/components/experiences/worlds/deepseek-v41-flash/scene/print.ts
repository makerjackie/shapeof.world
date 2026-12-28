import type { Block, Print } from './space'

export function css(color: number) { return '#' + color.toString(16).padStart(6, '0') }
const tileW = 384, tileH = 192, columns = 4
const mono = 'ui-monospace, "SFMono-Regular", Menlo, monospace'
const regular = 'system-ui, "PingFang SC", "Noto Sans CJK SC", sans-serif'

function typeset(ctx: CanvasRenderingContext2D, print: Print, shape: number, foil: boolean) {
  const ratio = shape / 2
  // Texture is mapped back onto a physical plate. Compensate for its aspect ratio.
  ctx.scale(1 / ratio, 1)
  const text = (title: string, size: number, y: number, isMono: boolean, bold: number) => {
    const family = isMono ? mono : regular
    ctx.font = bold + ' ' + size + 'px ' + family
    const available = tileW * ratio * (print.large ? .866 : .81)
    const allowed = Math.min(size, size * available / Math.max(1, ctx.measureText(title).width))
    if (size !== allowed) ctx.font = bold + ' ' + allowed + 'px ' + family
    ctx.fillText(title, 0, y)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = css(print.ink ?? (foil ? 0x341a0c : 0xedfbff))
  if (print.detail) {
    text(print.title, print.large ? 97 : 89, -26, print.mono ?? false, 700)
    text(print.detail, print.large ? 48 : 40, 51, true, 600)
  } else text(print.title, print.large ? 125 : 96, 0, print.mono ?? false, print.large ? 700 : 640)
}

/** Hardware and software paths use this same local typographic atlas. No external fonts. */
export class Letterpress {
  readonly canvas = document.createElement('canvas')
  private signature = ''
  private ids = new Map<Block, number>()

  update(blocks: Block[]) {
    const labels = blocks.filter(b => b.mark)
    this.ids.clear()
    labels.forEach((b, i) => this.ids.set(b, i))
    const signature = JSON.stringify(labels.map(b => [b.mark, b.size[0] / b.size[1], b.surface]))
    if (signature === this.signature) return false
    this.signature = signature
    const w = tileW * Math.min(columns, Math.max(1, labels.length))
    const h = tileH * Math.max(1, Math.ceil(labels.length / columns))
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
    const ctx = this.canvas.getContext('2d')!
    ctx.clearRect(0, 0, w, h)
    labels.forEach((b, i) => {
      ctx.save()
      ctx.translate((i % columns + .5) * tileW, (Math.floor(i / columns) + .5) * tileH)
      typeset(ctx, b.mark!, b.size[0] / b.size[1], b.surface === 'foil')
      ctx.restore()
    })
    return true
  }

  rect(block: Block, normalized = true): [number, number, number, number] {
    const id = this.ids.get(block) ?? 0
    const w = tileW / (normalized ? this.canvas.width : 1)
    const h = tileH / (normalized ? this.canvas.height : 1)
    return [(id % columns) * w, Math.floor(id / columns) * h, w, h]
  }

  dispose() {
    this.ids.clear()
    this.canvas.width = 0
    this.canvas.height = 0
  }
}
