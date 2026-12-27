import { Vector3, type PerspectiveCamera } from 'three'
import type { Layout } from './camera'
import { ENTRANCE, INTERIOR, MOLAR, ROOF, sectionZ, type Part, type Visit } from './model'

type Bounds = { left: number; top: number; right: number; bottom: number }
type Marker = { element: HTMLElement; id: Part; width: number; lead: number }
const hits = (a: Bounds, b: Bounds) =>
  a.right + 5 > b.left && b.right + 5 > a.left && a.bottom + 4 > b.top && b.bottom + 4 > a.top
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
    rulers: HTMLElement[] = [],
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
    rulers = [...stage.querySelectorAll<HTMLElement>('.teeth-width')]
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
    for (const el of rulers) {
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
      const shift = guessing ? (visit.done ? -10 : 21) : 0
      const midX = (a.x + b.x) * 0.5,
        midY = (a.y + b.y) * 0.5 + shift
      const half = guessing && visit.done ? 0 : 57
      const area = {
        left: Math.min(a.x, midX - half),
        right: Math.max(b.x, midX + half),
        top: Math.min(a.y, b.y) + shift - (upper ? 35 : 7),
        bottom: Math.max(a.y, b.y) + shift + (upper || !half ? 7 : 35),
      }
      el.hidden = !a.visible || !b.visible || dx < 7 || Math.abs(dy) > dx * 0.56 || !clear(area)
      if (el.hidden) continue
      const rad = Math.atan2(dy, dx)
      el.style.width = Math.hypot(dx, dy) + 'px'
      el.style.transform = 'translate3d(' + a.x + 'px,' + (a.y + shift) + 'px,0) rotate(' + rad + 'rad)'
      el.style.setProperty('--level', -rad + 'rad')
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
