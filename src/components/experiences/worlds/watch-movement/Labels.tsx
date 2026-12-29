import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Vector3, type Group } from 'three'
import { Pin } from '~/components/experiences/world-kit'
import type { Mark, PieceId } from './content'
import { gripFor, useDrag, type Adjust } from './drag'
import { around, caption, nearest, upright, type Position, type Rect, type Size } from './layout'
import type { Press } from './repair'
import type { Stage } from './stages'
import { follow, type Parts, type View } from './Watch'

type Tag = {
  mark: Mark
  node: HTMLElement
  button: HTMLButtonElement
  title: HTMLElement
  line: HTMLElement
  size: Size
  projected?: Position
  dot?: Position
  optional: boolean
}
type Board = { taken: Rect[]; tags: Tag[]; size?: Size; pivot?: Position }
type Sheet = RefObject<Board>
export type Margins = { top: number; bottom: number }
const EMPTY: Margins = { top: 0, bottom: 1 }

/** Read translated copy, type metrics and controls only when their layout changes. */
export function useLabels() {
  const board = useRef<Board>({ tags: [], taken: [] })
  const [tall, makeTall] = useState(false)
  const [margins, update] = useState(EMPTY)
  const measure = useMemo(() => (size: Size, next: Margins) => {
    makeTall(upright(size))
    update(prev => prev.top === next.top && prev.bottom === next.bottom ? prev : next)
  }, [])
  return { board, tall, margins, measure }
}

export function Labels({ board, stage, marks, measure, picked, hover, names, onPick, onAdjust }: {
  board: Sheet; stage: Stage; marks: Mark[]; measure: (size: Size, space: Margins) => void
  picked: PieceId | null; hover: PieceId | null; names: (mark: Mark) => string; onPick: (piece: PieceId, mark: Mark, point?: Press) => void; onAdjust: Adjust
}) {
  const host = useRef<HTMLDivElement>(null), drag = useDrag(stage)
  useLayoutEffect(() => {
    const layer = host.current!, root = layer.parentElement!
    const tags: Tag[] = marks.map((mark, i) => {
      const node = layer.children[1].children[i] as HTMLElement, button = node.querySelector('button')!
      return { mark, node, button, title: node.querySelector('span')!, line: layer.children[0].children[i] as HTMLElement, size: { width: 0, height: 0 }, optional: false }
    })
    const header = root.closest('.experience-page')?.querySelector('.experience-header')
    const bounds = () => {
      const page = root.getBoundingClientRect()
      if (!page.width || !page.height) return
      let top = 0, bottom = page.height
      const taken: Rect[] = [
        { left: 0, top: 0, right: 6, bottom: page.height },
        { left: page.width - 6, top: 0, right: page.width, bottom: page.height },
      ]
      function add(element: Element) {
        const b = element.getBoundingClientRect()
        if (!b.width || !b.height || b.top >= page.bottom || b.bottom <= page.top) return
        const rect = { left: Math.floor(b.left - page.left), top: Math.floor(b.top - page.top), right: Math.ceil(b.right - page.left), bottom: Math.ceil(b.bottom - page.top) }
        // The shared title rises by eight pixels. Reserve its complete path,
        // including both narrow side gutters on an upright screen.
        if (element instanceof HTMLElement && element.matches('.wk-title:not(.is-opening), .wm-clue')) {
          rect.top = element.offsetTop
          rect.bottom = rect.top + element.offsetHeight + 8
          if (upright(page)) { rect.left = 0; rect.right = page.width }
          else rect.right += 8
        }
        taken.push(rect)
        if (element === header || (element.matches('.wk-title, .wm-clue') && upright(page))) top = Math.max(top, rect.bottom)
        if (element.matches('.wk-transport, .wk-steps, .wk-hint')) bottom = Math.min(bottom, rect.top)
        // In portrait the tools sit above the rail. Keep the bottom of the
        // balance clear of those four touch targets on the open movement.
        if (upright(page) && element.matches('.wk-tools') && root.querySelector('.wm-meter')) bottom = Math.min(bottom, rect.top)
      }
      if (header) add(header)
      root.querySelectorAll('.wk-title, .wm-clue, .wk-tools, .wk-steps, .wk-transport, .wk-transport > p, .wk-hint').forEach(add)
      for (const t of tags) t.size = { width: t.title.offsetWidth, height: t.title.offsetHeight }
      board.current = { tags, taken, size: page, pivot: board.current.pivot }
      // During a rotation the DOM can resize a frame ahead of the WebGL
      // surface. Refit its last normalized projections before that paint.
      arrange(board.current)
      measure(page, { top: top / page.height, bottom: bottom / page.height })
    }
    const resize = new ResizeObserver(bounds)
    const observe = () => {
      resize.disconnect()
      resize.observe(root)
      if (header) resize.observe(header)
      root.querySelectorAll('.wk-title, .wm-clue, .wk-tools, .wk-steps, .wk-transport, .wk-hint').forEach(el => resize.observe(el))
      for (const t of tags) resize.observe(t.title)
      bounds()
    }
    const changes = new MutationObserver(observe)
    changes.observe(root, { childList: true })
    observe()
    window.addEventListener('resize', bounds)
    return () => {
      window.removeEventListener('resize', bounds)
      changes.disconnect(); resize.disconnect(); board.current = { tags: [], taken: [] }
    }
  }, [board, marks, measure])

  const adjustment = (m: Mark) => gripFor(stage === 'held' && m.part === 'crown' ? 'spring' : stage, m.part)
  return <div ref={host} className="wm-labels" data-experience-overlay="true">
    <div aria-hidden="true">{marks.map(m => <i key={m.part + m.piece} />)}</div>
    <div>{marks.map(m => <div key={stage + m.part + m.piece} className="wm-mark" data-part={m.part}
      data-adjust={adjustment(m)}
      onPointerDown={e => {
        const grip = adjustment(m)
        if (grip && e.isPrimary && e.button === 0) drag.adjust(e.nativeEvent, grip, onAdjust)
      }}
      onClickCapture={e => {
        if (e.detail && adjustment(m) && drag.moved.current) e.stopPropagation()
      }}
      data-hand={m.piece === 'hands' && (stage === 'hours' || stage === 'hands') || undefined}>
      <Pin label={names(m)} always={picked ? picked === m.piece : m.always || hover === m.piece} onClick={(event?: React.MouseEvent) => {
        const point = event?.detail ? { clientX: event.clientX, clientY: event.clientY, timeStamp: event.timeStamp } : undefined
        onPick(m.piece, m, point)
      }} />
    </div>)}</div>
  </div>
}

const translate = (x: number, y: number) => 'translate(' + x + 'px,' + y + 'px)'

function placeName(tag: Tag, center: Position, size: Size, taken: Rect[], spread: boolean) {
  const { dot, title, line, size: label } = tag
  if (!dot) return false
  const x = Math.ceil(label.width / 2), y = Math.ceil(label.height / 2)
  const wanted = caption(dot, center, label, size.width < 760 || size.height < 520)
  if (tag.mark.part === 'stop') {
    // Preserve the whole handle as a physical target. At maximum zoom the
    // caption can always find space above or below even on a narrow phone.
    const r = Math.min(size.width * .115, size.height * .118)
    taken.push(around(dot, r, r))
    wanted.x = dot.x - r - x - 24
    wanted.y = dot.y + (dot.y < center.y ? -.4 : .4) * r
  }
  // The open watch is a column or a row. Keep the words either side of it.
  if (spread) {
    if (upright(size)) {
      wanted.x = center.x + (dot.x < center.x ? -1 : 1) * (Math.min(size.width * .22, 124) + x)
      wanted.y = dot.y
    } else {
      wanted.x = dot.x
      wanted.y = center.y + (dot.y < center.y ? -1 : 1) * (Math.min(size.height * .19, 175) + y)
    }
  }
  const spot = nearest(size, taken, wanted, x + 3, y + 3)
  if (!spot) return false
  taken.push(around(spot, x + 2, y + 2))
  const dx = spot.x - dot.x, dy = spot.y - dot.y
  title.style.transform = translate(dx - x, dy - y)
  // Only the line up to the near edge of the caption is visible.
  const length = Math.hypot(dx, dy)
  const end = Math.min(x / Math.abs(dx), y / Math.abs(dy))
  line.style.transform = translate(dot.x, dot.y) + ' rotate(' + Math.atan2(dy, dx) + 'rad) translateX(9px) scaleX(' + Math.max(0, length * (1 - end) - 9) + ')'
  return true
}

/** Project after both the watch and the orbit rig have moved. Reserve the dots
 * before any words, so a long English label can never cover a neighbouring part. */
export function ProjectLabels({ board, watch, parts, view }: { view: RefObject<View>; board: Sheet; watch: RefObject<Group | null>; parts: RefObject<Parts> }) {
  const p = useMemo(() => new Vector3(), [])
  useFrame(({ camera, controls }) => {
    const group = watch.current, sheet = board.current
    if (!group || !sheet.tags.length) return
    group.updateWorldMatrix(true, false)
    camera.updateMatrixWorld()
    for (const t of sheet.tags) {
      const m = t.mark
      if (m.part === 'stop' && !view.current.stopReady) { t.projected = undefined; continue }
      const v = follow(parts.current, m.part, m.at, !!m.turns, p).applyMatrix4(group.matrixWorld).project(camera)
      // A part outside the lens has no screen point to identify.
      t.projected = Math.abs(v.z) > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1
        ? undefined : { x: (v.x + 1) * .5, y: (1 - v.y) * .5 }
    }
    if (controls && 'target' in controls && controls.target instanceof Vector3) {
      p.copy(controls.target).project(camera)
      sheet.pivot = { x: (p.x + 1) * .5, y: (1 - p.y) * .5 }
    }
    arrange(sheet)
  })
  return null
}

function arrange({ tags, taken: obstacles, size, pivot }: Board) {
  if (!size || !tags.length) return
  const taken = obstacles.slice()
  let sx = 0, sy = 0, count = 0
  for (const t of tags) {
    const { projected, node, button } = t
    t.dot = undefined
    if (!projected) { node.style.visibility = 'hidden'; t.line.hidden = true; continue }
    const x = Math.round(projected.x * size.width), y = Math.round(projected.y * size.height)
    const dot = nearest(size, taken, { x, y }, 20, 20)
    if (!dot) { node.style.visibility = 'hidden'; t.line.hidden = true; continue }
    taken.push(around(dot, 20, 20))
    sx += dot.x; sy += dot.y; count++
    t.dot = dot
    t.optional = !button.hasAttribute('data-always')
    node.style.transform = translate(dot.x, dot.y)
    node.style.visibility = 'visible'
  }
  if (!count) return
  const center = { x: sx / count, y: sy / count }
  if (count === 1 && pivot) {
    center.x = pivot.x * size.width
    center.y = pivot.y * size.height
  }
  const spread = tags.length > 8, named = tags.slice()
  if (spread) {
    const axis = upright(size) ? 'y' : 'x'
    const extent = (t: Tag) => t.dot ? Math.abs(t.dot[axis] - center[axis]) : 0
    named.sort((a, b) => extent(b) - extent(a))
  }
  for (const t of named) {
    const show = (!t.optional || t.button.matches(':hover, :focus-visible')) && placeName(t, center, size, taken, spread)
    t.node.toggleAttribute('data-caption', show)
    if (t.line.hidden === show) t.line.hidden = !show
  }
}
