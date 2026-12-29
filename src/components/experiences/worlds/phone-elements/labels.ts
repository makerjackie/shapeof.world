import * as T from 'three'
import { SLAB } from './bench'
import { inBox, type Rect, type Room } from './frame'
import type { Faults } from './faults'
import type { Mining } from './mining'
import { clamp, ease, heapAt, opticParts, type Live, type OpticPart } from './model'
import type { PartName, Phone } from './phone'
import type { Specimens } from './specimen'
import { LENS } from './studio'
import type { PartId } from './words'

/** On an upright screen these parts leave room at their side. */
const beside = new Set<PartId>(['touch', 'screen', 'frame', 'back'])

type Tie = { id: PartId; part: PartName; at: [number, number, number]; lower?: boolean; left?: boolean }
export const ties: readonly Tie[] = [
  { id: 'glass', part: 'glass', at: [2.4, 7.4, .4] },
  { id: 'screen', part: 'screen', at: [.62, 7.18, .3] },
  { id: 'board', part: 'board', at: [-2.7, 6.9, .05], left: true },
  { id: 'camera', part: 'lens', at: [1.42, 5.95, -.31], left: true },
  { id: 'battery', part: 'battery', at: [-1.4, -4.1, .1], left: true, lower: true },
  { id: 'motor', part: 'motorlid', at: [2.22, -6.1, .1], lower: true },
  { id: 'coil', part: 'coil', at: [2.17, -1.16, -.295], lower: true, left: true },
]

/** Reserve edge lanes for part labels. Hide a label if its landing spot
 * would cover a control, if it overlaps a nearer one, or if the pin is behind
 * the eye. No layout reads are needed while orbiting. */
export class Labels {
  private w = new T.Vector3()
  private occupied: Rect[] = []
  private active = new Set<string>()
  private width = 1
  private height = 1
  constructor(private camera: T.PerspectiveCamera, private marks: ReadonlyMap<string, HTMLElement>) {}
  private project(p: T.Vector3) {
    p.project(this.camera)
    return { x: (p.x + 1) * .5 * this.width, y: (1 - p.y) * .5 * this.height, valid: Math.abs(p.z) <= 1 }
  }
  private put(id: string, x: number, y: number, half: number, h: number, on: number, point?: { x: number; y: number }) {
    const el = this.marks.get(id)
    if (!el || on < .02 || !(x > half && x < this.width - half && y > h && y < this.height - h)) return
    if (this.occupied.some(b => inBox(b, x, y, half, h))) return
    this.active.add(id)
    this.occupied.push({ x: x - half, y: y - h, width: half * 2, height: 2 * h })
    const transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'
    if (transform !== el.style.transform) el.style.transform = transform
    el.style.opacity = on.toFixed(2)
    el.style.visibility = 'visible'
    const line = el.querySelector('i')
    if (line && line.hidden === !!point) line.hidden = !point
    if (line && point) {
      const dx = point.x - x, dy = point.y - y
      line.style.width = Math.hypot(dx, dy).toFixed(1) + 'px'
      line.style.transform = 'rotate(' + Math.atan2(dy, dx).toFixed(4) + 'rad)'
    }
  }
  private parts(phone: Phone, room: Room, on: number) {
    const sides = room.tall || room.low, compact = sides || this.width <= 1000
    const half = compact ? 28 : 58, h = compact ? 22 : 21
    const pins = ties.filter(({ id }) => {
      if (!sides || room.height >= 200) return true
      if (room.height >= 150) return id !== 'camera'
      return id === 'glass' || id === 'board' || id === 'screen' || id === 'battery'
    }).map(t => {
      const p = this.project(phone.parts[t.part].mesh.localToWorld(this.w.set(...t.at)))
      return { ...t, ...p, to: sides ? p.y : p.x }
    }).filter(p => p.valid && p.x > 3 && p.y > 3 && p.x < this.width - 3 && p.y < this.height - 3)
    for (const side of [true, false]) {
      const row = pins.filter(t => !!(sides ? t.left : t.lower) === side).sort((a, b) => a.to - b.to)
      const span = sides ? room.height : room.width, mid = sides ? room.y : room.x
      const step = 2 * (sides ? h : half) + 5
      const edge = side ? 1 : -1
      let limit = mid - (span - step) / 2
      for (let i = 0; i < row.length; i++) {
        const p = row[i]
        const end = mid + (span - step) / 2 - step * (row.length - i - 1)
        p.to = clamp(p.to, limit, Math.max(limit, end))
        limit = p.to + step
        const x = sides ? room.x - (room.width / 2 - half) * edge : p.to
        const y = sides ? p.to : room.y + (room.height / 2 - h) * edge
        if (y > room.y + room.height / 2 || x > room.x + room.width / 2) break
        this.put('tile-' + p.id, x, y, half, h, on, p)
      }
    }
  }
  /** Length perpendicular to the view axis, at the current focus plane.
   * This follows the zoom and uses only 1, 2 and 5 multiples. */
  private ruler(m: Mining, room: Room) {
    const el = this.marks.get('ruler')
    if (!el) return
    const px = this.height / (2 * m.reach)
    const limit = Math.min(114, room.width * .33)
    const power = 10 ** Math.floor(Math.log10(limit / px))
    const cm = power * (limit >= px * power * 5 ? 5 : limit >= px * power * 2 ? 2 : 1)
    const length = px * cm
    const label = cm >= 1 ? +cm.toFixed(1) + ' cm' : +(cm * 10).toFixed(2) + ' mm'
    const readout = el.querySelector('b')
    if (readout && readout.textContent !== label) readout.textContent = label
    el.style.setProperty('--measure', length.toFixed(1) + 'px')
    this.put('ruler', room.x + room.width / 2 - limit / 2 - 6, room.y + room.height / 2 - 27, limit / 2, 21, 1)
  }
  private rocks(l: Live, m: Mining, room: Room) {
    const heap = m.quarry.heap
    if (l.mode === 'weigh') {
      if (heapAt(l.walk) !== 0) { this.ruler(m, room); return }
      const last = m.bench.stops.length - 1
      const show = room.low ? [0, 3, last] : [0, 1, 3, 4, 6, last]
      show.forEach((i, index) => {
        const s = m.bench.stops[i]
        const p = this.project(this.w.copy(s.at).add(SLAB).setY(SLAB.y + s.tall * .84))
        const edge = room.tall ? (index % 2 ? 1 : -1) : (p.x > room.x ? 1 : -1)
        const x = room.x + edge * (room.width / 2 - 50)
        const y = clamp(p.y, room.y - room.height / 2 + 22, room.y + room.height / 2 - 22)
        if (p.valid && Math.abs(p.x - x) > 45 && p.y >= 0 && p.y < this.height) this.put('heap-' + s.id, x, y, 50, 23, 1, p)
      })
    } else if (l.rock === 'sort') {
      if (l.ore) { this.ruler(m, room); return }
      const t = m.quarry.table!
      t.at.forEach((a, i) => {
        const p = this.project(this.w.set(heap.position.x + a * 10, t.reach[i] * 7.4 + 1, heap.position.z))
        if (p.valid) this.put('ore-' + i, p.x, p.y - 31, 53, 23, ease(.78, 1, m.sort))
      })
    } else if (l.rock === 'old') {
      const old = m.old.group.position
      const a = this.project(this.w.set(heap.position.x, 24 * m.size, heap.position.z))
      const b = this.project(this.w.set(old.x, Math.ceil(l.phones / 8) + 1, old.z))
      if (a.valid) this.put('old-ore', clamp(a.x, 56, this.width - 56), a.y - 28, 54, 23, 1)
      if (b.valid) this.put('old-phones', b.x, b.y - 28, 50, 23, 1)
    }
  }
  /** The pins stay in reach as the lens turns. Leaders end on the actual
   * surfaces and disappear when zooming takes a part out of the frame. */
  private cameraPins(l: Live, room: Room, phone: Phone, anchors: Record<OpticPart, T.Vector3>) {
    const { x, y, width, height } = room
    const top = y - height / 2
    const wide = width > height * 1.32 && width > 360
    const tight = height < 140 || width < 225
    const span = Math.min(width / 2 - 41, height * .68)
    const parts = opticParts.map(id => ({ id, ...this.project(phone.group.localToWorld(this.w.copy(anchors[id]))) }))
    parts.sort((a, b) => a.x - b.x)
    for (const [i, p] of parts.entries()) {
      if (!p.valid) continue
      const point = inBox({ x: 0, y: 0, width: this.width, height: this.height }, p.x, p.y) ? p : undefined
      // Keep the space between the two lenses clear for the light rays.
      // On portrait screens tuck the outer labels beside the ribbon cables.
      const high = clamp(p.y - height * .19, top + 23, top + Math.max(23, height * .145))
      if (l.af === 'in') {
        if (p.id === 'magnet') this.put('af-weight', x, high, 94, 21, 1, point)
        continue
      }
      const side = i - 1
      let px = x, py = high
      if (tight) {
        px += side * width / 3
        py = top + 23
      } else if (!side) {
        px = clamp(p.x, x - width * .145, x + width * .145)
      } else if (wide) {
        px += side * (i === 0 ? span : Math.min(span, height * .54))
        py = clamp(p.y + height * (i === 0 ? .04 : .24), y - height * .10, y + height * .32)
      } else {
        px += side * (width / 2 - 41)
        py = y + Math.min(height * .31, width * .37)
      }
      this.put('af-' + p.id, px, py, Math.min(40, width / 6 - 2), 21, 1, point)
    }
  }
  draw(l: Live, room: Room, width: number, height: number, visible: boolean, apart: number, phone: Phone, faults: Faults, mine?: Mining, anchors?: Record<OpticPart, T.Vector3>, specimens?: Specimens) {
    this.active.clear()
    this.width = width; this.height = height
    this.occupied = [...room.blocked]
    if (visible && !room.full && !room.guide) {
      if (l.mode === 'open' && !l.part && !l.closing && apart > .6)
        this.parts(phone, room, ease(.61, .91, apart))
      if (l.part && specimens?.group.visible && specimens.out > .7) {
        const at = phone.group.localToWorld(this.w.copy(specimens.at)), reach = specimens.radius * height / (2 * LENS * Math.max(.1, this.camera.position.z - at.z))
        const p = this.project(at)
        // Upright, a lump that hangs over the part carries its name on top, so the name never covers the part.
        const above = room.tall && !beside.has(l.part)
        // A name wider than its lump grows away from the part.
        const aside = above ? 0 : Math.max(0, 58 - reach) * (p.x < room.x ? -1 : 1)
        if (p.valid) this.put('specimen', clamp(p.x + aside, 62, width - 62), above ? Math.max(p.y - reach - 26, room.y - room.height / 2 + 22) : Math.min(p.y + reach + 26, room.y + room.height / 2 - 22), 56, 22, ease(.7, .95, specimens.out))
      }
      if (l.af && anchors) this.cameraPins(l, room, phone, anchors)
      if (l.mode === 'pull' && l.pull === 'nd' && l.gone) {
        const anchor = this.project(phone.parts.camera.mesh.localToWorld(this.w.set(1.42, 5.95, .14)))
        if (anchor.valid) this.put('af-camera', room.x + room.width / 2 - 64, room.y - room.height / 2 + (room.low ? 36 : 24), 63, 22, 1, anchor)
      }
      if (l.mode === 'pull' && faults.out > .67) {
        const p = this.project(phone.group.localToWorld(this.w.copy(faults.lumpAt)))
        if (p.valid && (!room.tall || room.height > 370)) this.put('lump', p.x, p.y - 36, 71, 23, ease(.67, 1, faults.out))
      }
      if (mine && (l.mode === 'rock' || l.mode === 'weigh')) this.rocks(l, mine, room)
    }
    this.marks.forEach((el, id) => {
      if (!this.active.has(id) && el.style.visibility !== 'hidden') el.style.visibility = 'hidden'
    })
  }
}
