import { clamp } from './model'

export type Rect = { x: number; y: number; width: number; height: number }
export type Room = Rect & { full: boolean; guide: boolean; tall: boolean; low: boolean; blocked: Rect[] }
export const inBox = (r: Rect, x: number, y: number, w = 0, h = 0) =>
  x + w > r.x && x - w < r.x + r.width && y + h > r.y && y - h < r.y + r.height

// The entry camera stays 100 cm from the focal plane. Its scale in pixels
// per centimetre comes from the space left by the localised controls.
export const pitScale = (room: Room) => Math.min(room.width / (room.tall ? 36 : 70), room.height / 38)

/** Both first-frame WebPs include spare sky and ground. Their crop can
 * follow a wrapped title without stretching the handset. See tools/arrival.mjs. */
export function pitFrame(room: Room, zoom = 1) {
  const unit = pitScale(room) * zoom
  const [width, height, x, y] = room.tall ? [52, 122, 22, 71] : [160, 108, 104, 54]
  return { width: width * unit, height: height * unit, x: room.x - x * unit, y: room.y - y * unit }
}

/** Read layout only when controls change. In particular, do not measure
 * dozens of moving labels on every animation frame. */
export class StageRoom {
  room: Room
  private page: HTMLElement | null
  private stage: HTMLElement
  private observer: ResizeObserver
  private children: MutationObserver
  private chrome: MutationObserver

  constructor(el: HTMLElement) {
    this.page = el.closest('.experience-page')
    this.stage = el.closest('.wk') ?? el
    this.room = this.measure()
    const refresh = () => { this.room = this.measure() }
    this.observer = new ResizeObserver(refresh)
    const bind = () => {
      this.observer.disconnect()
      this.observer.observe(this.stage)
      this.stage.querySelectorAll('.wk-title,.wk-transport,.wk-tools,.wk-hint,.wk-steps,.pe-readout').forEach(node => this.observer.observe(node))
      refresh()
    }
    this.children = new MutationObserver(bind)
    this.children.observe(this.stage, { childList: true })
    this.chrome = new MutationObserver(refresh)
    if (this.page) this.chrome.observe(this.page, { attributes: true, attributeFilter: ['data-overlays-hidden', 'data-guide-autoplay'] })
    bind()
  }
  private measure(): Room {
    const { width: w, height: h, x: x0, y: y0 } = this.stage.getBoundingClientRect()
    const low = w > h && h <= 510, tall = !low && (w <= 720 || w < h * .9)
    const guide = this.page?.dataset.guideAutoplay === 'true'
    const full = this.page?.dataset.overlaysHidden === 'true' && !guide
    const gap = low ? 6 : 12
    let x = gap, y = full ? gap : low ? 47 : 65, right = w - gap, bottom = h - gap
    const blocked = [{ x: 0, y: 0, width: w, height: y }]
    const read = (selector: string) => {
      const node = this.stage.querySelector<HTMLElement>(selector)
      if (!node) return
      const rect = node.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return
      // The kit slides a new heading up 8 px on entry. Caching that first
      // transformed rectangle would shift the portrait comparison by 4 px.
      const title = selector === '.wk-title' && !node.classList.contains('is-opening') && node.offsetParent === this.stage
      const box = { x: rect.x - x0, y: title ? node.offsetTop : rect.y - y0, width: rect.width, height: rect.height }
      blocked.push(box)
      return box
    }
    if (!full) {
      const title = read('.wk-title')
      if (title) {
        if (tall) y = Math.max(y, title.y + title.height + gap)
        else x = Math.min(w * .46, title.x + title.width + gap)
      }
      if (!guide) {
        for (const selector of ['.wk-steps', '.wk-transport', '.pe-readout']) {
          const row = read(selector)
          if (row) bottom = Math.min(bottom, row.y - gap)
        }
        const tools = read('.wk-tools'), hint = read('.wk-hint')
        if (tools && tools.height > 66 && tools.x > w * .68) right = tools.x - gap
        if (tall && hint) bottom = Math.min(bottom, hint.y - 4)
      }
    }
    const width = clamp(right - x, w * .31, w), height = clamp(bottom - y, h * .18, h)
    const room = { x: x + width / 2, y: y + height / 2, width, height, tall, low, guide, full, blocked }
    const preview = this.stage.querySelector<HTMLElement>('.pe-stage[data-pit] + .pe-loading:not([data-error])')
    if (preview) {
      const crop = pitFrame(room)
      const fill = Math.max(1, w / crop.width, h / crop.height)
      preview.style.backgroundSize = `${crop.width * fill}px ${crop.height * fill}px`
      preview.style.backgroundPosition = `${clamp(crop.x, w - crop.width * fill, 0)}px ${clamp(crop.y, h - crop.height * fill, 0)}px`
    }
    return room
  }
  dispose() { this.observer.disconnect(); this.children.disconnect(); this.chrome.disconnect() }
}
