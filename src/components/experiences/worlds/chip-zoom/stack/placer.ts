import { Vector3 } from 'three'
import type { LabelAnchor } from './StackScene'
import { liveView } from './view'

/** One place a label can take: its anchor (layout µm, true height) and where its plate sits
 * against the leader's end (px, and which side of it). */
export type Spot = { at: [number, number, number]; offset: [number, number]; side: 'left' | 'right' }
type Rect = { x0: number; y0: number; x1: number; y1: number }

/** The spots a label tries in order: its own, any extra ones it names, then its own mirrored left
 * and right, up and down. */
export function spotsFor(own: Spot, extra: Spot[] = []): Spot[] {
  const [dx, dy] = own.offset
  const flip = (side: Spot['side']) => (side === 'left' ? 'right' : 'left')
  return [
    own, ...extra,
    { at: own.at, offset: [-dx, dy], side: flip(own.side) },
    { at: own.at, offset: [dx, -dy], side: own.side },
    { at: own.at, offset: [-dx, -dy], side: flip(own.side) },
  ]
}

const v = new Vector3()
/** Labels whose spot is covered by a text panel, runs off the screen or lands on another label
 * move to the first spot that is clear, instead of fading out (the scene hides a covered label).
 * A spot in use is kept while it stays clear, so labels do not hop as the camera drifts. Every
 * label keeps its place even before it fades in, so two never meet while one fades. */
export class LabelPlacer {
  private chosen = new Map<string, number>()
  private applied = new WeakSet<LabelAnchor>()

  place(anchors: LabelAnchor[], spots: Map<string, Spot[]>, zones: Rect[], exag: number) {
    const view = liveView()
    if (!view) return
    // The camera's matrices as of the last frame drawn (read only).
    const { camera, width, height } = view
    const placed: Rect[] = []
    for (const a of anchors) {
      if (!a.el || a.zone !== undefined) continue
      const list = spots.get(a.id)
      if (!list?.length) continue
      const bw = a.el.offsetWidth, bh = a.el.offsetHeight
      if (!bw) continue
      const test = (s: Spot): Rect | null => {
        v.set(s.at[0], s.at[2] * exag, -s.at[1]).project(camera)
        if (v.z >= 1) return null
        const x = (v.x * 0.5 + 0.5) * width, y = (-v.y * 0.5 + 0.5) * height
        if (x < 0 || x > width || y < 0 || y > height) return null
        const lx = x + s.offset[0], ly = y + s.offset[1]
        let r = s.side === 'right' ? { x0: lx, y0: ly - bh / 2, x1: lx + bw, y1: ly + bh / 2 } : { x0: lx - bw, y0: ly - bh / 2, x1: lx, y1: ly + bh / 2 }
        // The scene slides a label back inside the screen: judge it where it will be drawn.
        const sx = r.x0 < 8 ? 8 - r.x0 : r.x1 > width - 8 ? width - 8 - r.x1 : 0
        const sy = r.y0 < 8 ? 8 - r.y0 : r.y1 > height - 8 ? height - 8 - r.y1 : 0
        r = { x0: r.x0 + sx, y0: r.y0 + sy, x1: r.x1 + sx, y1: r.y1 + sy }
        const hit = (z: Rect) => z.x0 < r.x1 + 6 && z.x1 > r.x0 - 6 && z.y0 < r.y1 + 6 && z.y1 > r.y0 - 6
        const dot = (z: Rect) => x > z.x0 - 4 && x < z.x1 + 4 && y > z.y0 - 4 && y < z.y1 + 4
        if (zones.some((z) => hit(z) || dot(z)) || placed.some((p) => hit(p) || dot(p))) return null
        return r
      }
      const current = Math.min(this.chosen.get(a.id) ?? 0, list.length - 1)
      let pick = current
      let rect = test(list[current])
      if (!rect) {
        for (let i = 0; i < list.length && !rect; i++) {
          if (i === current) continue
          const r = test(list[i])
          if (r) { pick = i; rect = r }
        }
      }
      if (rect) placed.push(rect)
      if (pick !== current || !this.applied.has(a)) this.apply(a, list[pick])
      this.chosen.set(a.id, pick)
    }
  }

  /** A new set of labels (another shot, another width) starts from their own spots. */
  reset() {
    this.chosen.clear()
  }

  private apply(a: LabelAnchor, s: Spot) {
    this.applied.add(a)
    a.at = s.at
    a.offset = s.offset
    a.side = s.side
    const el = a.el
    if (!el) return
    el.style.setProperty('--dx', `${s.offset[0]}px`)
    el.style.setProperty('--dy', `${s.offset[1]}px`)
    el.classList.toggle('is-left', s.side === 'left')
    el.classList.toggle('is-right', s.side === 'right')
  }
}
