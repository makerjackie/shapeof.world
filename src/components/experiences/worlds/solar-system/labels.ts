import { PerspectiveCamera, Vector3 } from 'three'
import { BODY_IDS, type BodyId } from './bodies'
import { uprightIn, type Box, type Frame } from './frame'
import { inRow, type Slots, type View } from './layout'

type Label = {
  holder: HTMLElement
  note: HTMLElement | null
  last?: number
  rulerVertical?: boolean
  width: number
}
export type Names = Map<BodyId, Label>
type Mark = { id: BodyId; x: number; y: number; r: number; distance: number }
const a = new Vector3()
const overlap = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
const dirs = [[0, 1], [0, -1], [-1, 0], [1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [0, -1]] as const
/** The outer edge of Saturn's rings, in radii of the planet. The last two places above are beyond it. */
const RINGS = 2.38
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
const blocksMark = (b: Box, p: Mark) => {
  const x = clamp(p.x, b.left, b.right), y = clamp(p.y, b.top, b.bottom)
  return (x - p.x) ** 2 + (y - p.y) ** 2 < (Math.min(p.r, 2000) + 3) ** 2
}

/** Lay out labels in screen pixels. Keep the previous choice if still clear of controls, other labels and bodies. */
export function labelBodies(names: Names, slots: Slots, view: View, frame: Frame, camera: PerspectiveCamera,
  width: number, height: number, fade: number, focus: BodyId | null, onDistance: (id: BodyId, units: number) => void) {
  if (frame.clean || !names.size) return
  const marks: Mark[] = []
  const scale = camera.projectionMatrix.elements[5] * height / 2
  for (const id of BODY_IDS) {
    const slot = slots[id]
    if (!slot.on || slot.p.z > -.001 || (id === 'sun' && view.mode !== 'time' && !names.has(id))) continue
    a.copy(slot.p).applyMatrix4(camera.projectionMatrix)
    const x = (a.x + 1) / 2 * width, y = (1 - a.y) / 2 * height
    if (x < -2 || x > width + 2 || y < 0 || y > height) continue
    const distance = slot.p.length()
    const r = slot.r * scale / Math.sqrt(Math.max(slot.p.z ** 2 - slot.r ** 2, .0001))
    marks.push({ id, x, y, r, distance })
  }
  const occupied = [...frame.blocks]
  const labels = [...names]
  // The two ends of the row choose their places first.
  if (inRow(view)) labels.sort(([a], [b]) => Number(b === 'earth' || b === 'moon') - Number(a === 'earth' || a === 'moon'))
  if (focus) labels.sort(([a], [b]) => Number(b === focus) - Number(a === focus))
  for (const [id, entry] of labels) {
    const { holder, note } = entry, p = marks.find(mark => mark.id === id)
    const hide = () => { if (holder.style.visibility !== 'hidden') holder.style.visibility = 'hidden' }
    const selected = view.mode === 'time' && id === focus
    const inner = view.mode === 'time' && (view.centre === 'jupiter' || view.centre === 'neptune')
      && (id === 'mercury' || id === 'venus' || id === 'earth' || id === 'mars')
    if (!p || fade < .05 || !selected && (inner || marks.some(o => o.distance < p.distance && Math.hypot(o.x - p.x, o.y - p.y) < o.r * .98))) {
      hide(); continue
    }
    const { x, y, r } = p
    const measuring = view.mode === 'real' && view.step === 'signal'
    const row = inRow(view)
    const w = Math.min(150, Math.max(note ? 90 : 44, entry.width)) * .5 + 2, h = note ? 20 : measuring ? 22 : 19
    const wide = row ? uprightIn(frame) : measuring && frame.w < frame.h
    // Keep the Moon's tap area off the draggable ruler, particularly in portrait.
    const end = row && (id === 'earth' || id === 'moon')
    const side = measuring ? Number(id === 'moon') : row ? BODY_IDS.indexOf(id) % 2 : 0
    const preferred = (wide ? 2 : 0) + side
    // Retain the chosen side during a size change. Reconsider it if the
    // device rotates or a previous chapter supplied a different placement.
    // The rings of Saturn cross its sides, so its name goes beyond them, or to a corner when they lie across a phone.
    const ringed = row && id === 'saturn'
    const previous = (!measuring || entry.rulerVertical === wide) && !(ringed && Number(entry.last) < 4) ? entry.last : undefined
    const sides = wide ? [2, 3, 0, 1] : [0, 1, 2, 3]
    const aroundRings = wide ? [5, 4, 6, 7] : [8, 9, 4, 5]
    const choices = ringed ? [previous, ...aroundRings, 6, 7]
      : [previous, ...(end ? [2, 3] : [preferred]), ...sides, 4, 5, 6, 7]
    let placed = false
    for (const i of choices) {
      if (i === undefined) continue
      const [dx, dy] = dirs[i]
      // With seven planets touching, leave room for the *next* disc as well.
      const acrossRow = wide ? dx !== 0 : dy !== 0
      const gap = Math.max(r, end && acrossRow ? 26 : selected && inner ? 18 : row ? 5 : 3) * (i >= 8 ? RINGS : i >= 4 ? .76 : 1)
      let cx = x + dx * (gap + w + 3), cy = y + dy * (gap + h + 3)
      // The Earth and Moon can be only a few pixels from the edges of a short phone.
      // Move their names clear of the neighbouring discs, keeping the marker on the body.
      if (end && !dx) cx = clamp(cx, w + 3, width - w - 3)
      if (end && !dy) cy = clamp(cy, h + 3, height - h - 3)
      const b = { left: cx - w, top: cy - h, right: cx + w, bottom: cy + h }
      if (b.left < 2 || b.right > width - 2 || b.bottom > height || b.top < 0 || occupied.some(block => overlap(b, block))) continue
      if (marks.some(mark => mark.id !== id && blocksMark(b, mark))) continue
      entry.last = i; entry.rulerVertical = measuring ? wide : undefined; occupied.push(b)
      holder.style.visibility = 'visible'
      holder.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`
      holder.style.setProperty('--sx', `${(x - cx).toFixed(1)}px`)
      holder.style.setProperty('--sy', `${(y - cy).toFixed(1)}px`)
      holder.style.opacity = fade < .999 ? fade.toFixed(2) : '1'
      holder.toggleAttribute('data-dot', r < 3.4 || selected && inner)
      holder.toggleAttribute('data-aim', id === focus)
      if (note) {
        const fromEarth = view.mode === 'real' && view.step === 'apart'
        if (fromEarth && id === 'earth') note.textContent = ''
        else onDistance(id, fromEarth ? slots.earth.p.distanceTo(slots[id].p) : p.distance)
      }
      placed = true; break
    }
    if (!placed) hide()
  }
}
