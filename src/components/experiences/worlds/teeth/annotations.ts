import { Vector3, type PerspectiveCamera } from 'three'
import type { Layout } from './camera'
import { ENTRANCE, INTERIOR, MOLAR, ROOF, sectionZ, type Part, type Visit } from './model'

type Bounds = { left: number; top: number; right: number; bottom: number }
type Stroke = Bounds & { startY: number; endY: number }
type Marker = { element: HTMLElement; id: Part; width: number; lead: number }
type Ruler = { element: HTMLElement; width: number; height: number }
const hits = (a: Bounds, b: Bounds) =>
  a.right + 5 > b.left && b.right + 5 > a.left && a.bottom + 4 > b.top && b.bottom + 4 > a.top
// A sloping estimate may pass well below the opening label even when its
// far end reaches label height. Only test the part under the actual text.
function crossesLabel(rect: Bounds, line: Stroke) {
  if (!hits(rect, line)) return false
  const left = Math.max(line.left, rect.left - 5)
  const right = Math.min(line.right, rect.right + 5)
  const at = (x: number) => line.startY + (line.endY - line.startY) * (x - line.left) / (line.right - line.left)
  const a = at(left), b = at(right)
  // Five pixels for each end tick, plus the usual gap around the label.
  return Math.max(a, b) + 9 > rect.top && Math.min(a, b) - 9 < rect.bottom
}
const preferLeft: Part[] = [
  'fissure',
  'dentin',
  'cementum',
  'nerve',
  'canal',
  'ml',
  'mb',
  'ligament',
  'spot',
  'lesion',
  'porcelain',
  'fixture',
  'incisor',
]

/** The dots follow the actual section. Reserve the real, translated width of
 * each World Kit label, and never route one through the tools or a neighbour. */
export function annotations(
  stage: HTMLElement,
  camera: PerspectiveCamera,
  anchor: (id: Part, alternative?: number) => Vector3 | undefined,
) {
  let markers: Marker[] = [],
    rulers: Ruler[] = [],
    reserved: Bounds[] = [],
    gauge: HTMLElement | null = null
  let gaugeHalf = 39,
    gaugeTall = 13
  const update = () => {
    const rect = stage.getBoundingClientRect()
    const controls = stage.querySelectorAll<HTMLElement>('.wk-tools,.wk-title,.wk-card,.wk-transport,.wk-steps,.wk-hint')
    reserved = Array.from(controls, (a) => {
      const r = a.getBoundingClientRect()
      return { left: r.left - rect.left, top: r.top - rect.top, right: r.right - rect.left, bottom: r.bottom - rect.top }
    }).filter((b) => b.right > b.left)
    gauge = stage.querySelector<HTMLElement>('.teeth-gauge')
    rulers = Array.from(stage.querySelectorAll<HTMLElement>('.teeth-width'), (element) => {
      element.hidden = false
      const label = element.querySelector('span')
      return { element, width: label?.offsetWidth ?? 0, height: label?.offsetHeight ?? 0 }
    })
    if (gauge) {
      gauge.hidden = false
      const metric = gauge.querySelector('span')!
      gaugeHalf = Math.ceil(metric.offsetWidth / 2)
      gaugeTall = Math.ceil(metric.offsetHeight / 2)
    }
    const pins = stage.querySelectorAll<HTMLElement>('[data-tooth-pin]')
    for (const el of pins) el.hidden = false
    markers = Array.from(pins, (element) => {
      const span = element.querySelector('span')!
      return {
        element,
        id: element.dataset.toothPin as Part,
        width: span.offsetWidth,
        lead: Math.abs(span.offsetLeft - 20 + (element.dataset.left === 'true' ? span.offsetWidth : 0)),
      }
    })
  }
  function draw(l: Layout, visit: Visit, settled: boolean, cut: number) {
    if (!markers.length && !gauge && !rulers.length) return
    const { width, height } = l
    const screen = (p: Vector3) => {
      p.project(camera)
      return {
        x: Math.round((0.5 + p.x * 0.5) * width),
        y: Math.round((0.5 - p.y * 0.5) * height),
        visible: p.z < 1 && p.z > 0,
      }
    }
    const used = [...reserved]
    const clear = (rect: Bounds) =>
      rect.left >= 5 &&
      rect.right < width - 5 &&
      rect.top > 16 &&
      rect.bottom < height - 5 &&
      !used.some((b) => hits(rect, b))
    const turned = camera.position.z < 1
    const lines: Stroke[] = []
    const labels: Array<{ el: HTMLElement; line: Stroke; choices: { side: string; rect: Bounds }[] }> = []
    for (const { element: el, width: w, height: h } of rulers) {
      const guessing = el.dataset.width === 'guess'
      const upper = el.dataset.width === 'entrance'
      // Keep the prediction beside the measured span, never on top of it.
      // Omit hidden measurements while the plane is still crossing the tooth.
      if (!settled || turned || (cut > 0.001 && cut < 0.999) || (!upper && visit.done && cut < 0.999)) {
        el.hidden = true
        continue
      }
      const { left, right, y, z } = upper || !visit.done ? ENTRANCE : INTERIOR
      const center = (left + right) / 2
      const radius = (guessing ? visit.guess ?? ENTRANCE.mm : right - left) / 2
      const a = screen(new Vector3(center - radius, y, z))
      const b = screen(new Vector3(center + radius, y, z))
      const dx = b.x - a.x,
        dy = b.y - a.y
      const shift = guessing ? (visit.done ? -10 : 24) : 0
      const midX = (a.x + b.x) * 0.5,
        midY = (a.y + b.y) * 0.5 + shift
      const line = {
        left: a.x, right: b.x,
        startY: a.y + shift, endY: b.y + shift,
        top: Math.min(a.y, b.y) + shift - 5,
        bottom: Math.max(a.y, b.y) + shift + 5,
      }
      el.hidden = !a.visible || !b.visible || dx < 7 || Math.abs(dy) > dx * 0.56 || !clear(line)
      if (el.hidden) continue
      lines.push(line)
      if (w) {
        // Keep the hole visible. Side labels sit clear of both walls and
        // move above or below only when the screen edge or a tool intervenes.
        const bounds = (x: number, y: number) => ({ left: x, top: y, right: x + w, bottom: y + h })
        const left = { side: 'left', rect: bounds(a.x - 12 - w, a.y + shift - h / 2) }
        const right = { side: 'right', rect: bounds(b.x + 12, b.y + shift - h / 2) }
        const middle = { side: 'middle', rect: bounds(midX - w / 2, midY + (upper ? -12 - h : 11)) }
        labels.push({ el, line, choices: upper ? [left, right, middle] : [right, middle, left] })
      }
      const rad = Math.atan2(dy, dx)
      el.style.width = Math.hypot(dx, dy) + 'px'
      el.style.transform = 'translate3d(' + a.x + 'px,' + (a.y + shift) + 'px,0) rotate(' + rad + 'rad)'
      el.style.setProperty('--level', -rad + 'rad')
    }
    // All projected strokes must be known before asking whether the first
    // label fits. Otherwise a wide guess can disappear behind that label.
    for (const { el, line, choices } of labels) {
      const target = choices.find(({ rect }) =>
        clear(rect) && !lines.some((other) => other !== line && crossesLabel(rect, other)),
      )
      if (!target) {
        el.hidden = true
        continue
      }
      if (el.dataset.side !== target.side) el.dataset.side = target.side
      used.push(target.rect)
    }
    if (gauge) {
      const tip = (y: number) => screen(new Vector3(-0.46, y, sectionZ(-0.46, y, cut)))
      const a = tip(MOLAR.fossa),
        b = tip(ROOF)
      const line = Math.hypot(b.x - a.x, b.y - a.y),
        x = (b.x + a.x) / 2,
        y = (b.y + a.y) / 2
      const bounds = { left: x - gaugeHalf, right: x + gaugeHalf, top: y - gaugeTall, bottom: y + gaugeTall }
      // Keep room for a short line and both end ticks above and below the
      // real translated label, including on a 320 × 568 portrait screen.
      const fits = line >= 2 * gaugeTall + 11
      gauge.hidden =
        !settled ||
        turned ||
        cut < 0.978 ||
        !fits ||
        b.y <= a.y ||
        !clear(bounds) ||
        !a.visible ||
        !b.visible ||
        a.y < 22 ||
        b.y > height - 24
      if (!gauge.hidden) {
        used.push(bounds)
        const rad = Math.atan2(a.x - b.x, b.y - a.y)
        gauge.style.height = line + 'px'
        gauge.style.transform = 'translate3d(' + a.x + 'px,' + a.y + 'px,0) rotate(' + rad + 'rad)'
        gauge.style.setProperty('--level', -rad + 'rad')
      }
    }
    for (const { element, id, width: w, lead } of markers) {
      const behind =
        turned &&
        ((cut > 0.35 && !visit.through && (visit.shot !== 'canals' || visit.value < 0.5)) ||
          visit.shot === 'contact' ||
          visit.shot === 'arches')
      if (behind || !settled) {
        element.hidden = true
        continue
      }
      // Labels on one canal can otherwise hide a neighbouring canal when the
      // projection is foreshortened. Try a second point on the same anatomy.
      const attempts =
        id === 'mb' || id === 'ml' || id === 'd'
          ? 6
          : visit.shot === 'slice' && id === 'dentin'
            ? 4
            : visit.shot === 'slice' && id === 'enamel'
              ? 3
              : 1
      let placed = false
      for (let attempt = 0; attempt < attempts; attempt++) {
        const point = anchor(id, attempt)
        if (!point) break
        const { x, y, visible } = screen(point)
        const dot = { left: x - 9, right: x + 9, top: y - 9, bottom: y + 9 }
        if (!visible || !clear(dot) || y < Math.max(27, l.py - l.safeHeight * 0.55) || y > l.py + l.safeHeight * 0.55)
          continue
        const side = Math.abs(x - l.px) < width * 0.057 ? preferLeft.includes(id) : x < l.px
        const candidates = [side, !side].map((left) => ({
          left,
          bounds: {
            top: y - 15,
            bottom: y + 15,
            left: left ? x - w - lead : x + lead,
            right: left ? x - lead : x + w + lead,
          },
        }))
        const choice = candidates.find(
          (c) =>
            clear(c.bounds) &&
            clear({
              top: y - 2,
              bottom: y + 2,
              left: c.left ? x - lead : x,
              right: c.left ? x : x + lead,
            }),
        )
        if (!choice) continue
        used.push(choice.bounds, dot, {
          top: y - 2,
          bottom: y + 2,
          left: choice.left ? x - lead : x,
          right: choice.left ? x : x + lead,
        })
        const left = String(choice.left)
        if (element.dataset.left !== left) element.dataset.left = left
        element.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
        placed = true
        break
      }
      element.hidden = !placed
    }
  }
  return { update, draw }
}
