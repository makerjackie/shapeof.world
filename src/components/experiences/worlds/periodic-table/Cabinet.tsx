import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { elements, sameFamily, type Element } from './element-model'
import { ember, isLit, measureOf, phase, ROOM, shades, short, valueOf, type Look } from './looks'
import { Piece } from './picture'
import { tableSeries } from './table-series'

// Only tint the wood and the reflections when a colour shift is visible.
// Phase changes always use the unrounded temperature.
const lightLevels = [4700, 3750, 2760, 2170, 1780, 1450, 1210, 1000, 820, 665, 540, 20]

type CellProps = {
  e: Element; name: string; label: string; value?: string; en: boolean
  dim: boolean; here: boolean; out: boolean; shade?: number
  onClick: (e: Element, node: HTMLButtonElement) => void
  onFocus: (e: Element) => void
}
const Cell = memo(function Cell({ e, name, label, value, en, dim, here, out, shade, onClick, onFocus }: CellProps) {
  return <button type="button" className="pm-cell" data-element={e.symbol} data-dim={dim || undefined} data-here={here || undefined}
    data-out={out || undefined} data-shaded={shade !== undefined || undefined} data-air={phase(e.symbol, ROOM) === 'gas' || undefined} tabIndex={here ? 0 : -1} aria-label={label}
    style={{ gridColumn: e.layoutColumn, gridRow: e.layoutRow, '--n': e.layoutColumn * 2 + e.layoutRow, '--shade': shade } as CSSProperties}
    onClick={ev => onClick(e, ev.currentTarget)} onFocus={() => onFocus(e)}>
    <span className="pm-nook"><Piece e={e}/></span>
    <span className="pm-tag"><b>{e.symbol}</b>{(value ?? !en) && <i>{value ?? name}</i>}</span>
  </button>
})

/**
 * Keep all 118 cases in their columns. On a phone the shelves move
 * under the fixed preview, so even the end cases have a full touch target.
 */
export function Cabinet({ look, preview, out, celsius, en, nameOf, matches, opening, inert, onPreview, onChoose, onTouched, children }: {
  look: Look; preview: Element; out?: string; celsius: number; en: boolean; nameOf: (e: Element) => string
  /** Symbols that fit the current search, or null when nobody is searching. */
  matches: ReadonlySet<string> | null
  opening: boolean; inert: boolean
  onPreview: (e: Element) => void; onChoose: (e: Element, node: HTMLElement) => void; onTouched: () => void
  children: ReactNode
}) {
  const grid = useRef<HTMLDivElement>(null)
  const shelves = useRef<HTMLDivElement>(null)
  /** On a phone the first tap previews, the second takes the element out. */
  const [slim, setSlim] = useState(false)
  const before = useRef<string | null>(null), wait = useRef(0), pressed = useRef('')
  const latest = useRef({ slim, preview, onPreview, onChoose })
  latest.current = { slim, preview, onPreview, onChoose }

  useLayoutEffect(() => {
    const shelf = shelves.current, node = shelf?.querySelector<HTMLElement>('.pm-cell')
    if (!shelf || !node || typeof ResizeObserver === 'undefined') return
    // The shelf has no box when the whole table fits. Reveal a new lesson
    // or a returned piece, without following the automatic preview carousel.
    const read = () => {
      if (!node.offsetWidth) return
      setSlim(shelf.clientWidth > 0 || Math.min(node.offsetWidth, node.offsetHeight) < 38)
      if (inert || !shelf.clientWidth) return
      const here = shelf.querySelector<HTMLElement>('.pm-cell[data-here]')
      if (!here) return
      const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = here
      if (x < shelf.scrollLeft || x + w > shelf.scrollLeft + shelf.clientWidth) {
        shelf.scrollLeft = x - (shelf.clientWidth - w) / 2
      }
      if (y < shelf.scrollTop || y + h > shelf.scrollTop + shelf.clientHeight) {
        shelf.scrollTop = y - (shelf.clientHeight - h) / 2
      }
    }
    read()
    const watch = new ResizeObserver(read)
    watch.observe(node)
    watch.observe(shelf)
    return () => watch.disconnect()
  }, [look, inert])
  useEffect(() => {
    // A menu that closes leaves the mouse resting on some case. That is not a visitor pointing at it.
    const down = (event: globalThis.PointerEvent) => { pressed.current = `${event.clientX},${event.clientY}` }
    window.addEventListener('pointerdown', down, true)
    return () => { clearTimeout(wait.current); window.removeEventListener('pointerdown', down, true) }
  }, [])

  const under = (x: number, y: number) => {
    const symbol = document.elementFromPoint(x, y)?.closest<HTMLElement>('.pm-cell')?.dataset.element
    return symbol ? elements.find(e => e.symbol === symbol) : undefined
  }
  const slide = (event: PointerEvent) => {
    // Native pans can deliver a few pointermoves before pointercancel.
    if (event.pointerType === 'touch' && shelves.current?.clientWidth) return
    const e = under(event.clientX, event.clientY)
    if (e && e.symbol !== latest.current.preview.symbol) onPreview(e)
  }
  const [press] = useState(() => (e: Element, node: HTMLButtonElement) => {
    const { slim, preview, onPreview, onChoose } = latest.current
    const already = (before.current ?? preview.symbol) === e.symbol
    before.current = null
    if (slim && !already) onPreview(e)
    else onChoose(e, node)
  })
  const [focus] = useState(() => (e: Element) => { if (e.symbol !== latest.current.preview.symbol) latest.current.onPreview(e) })
  const arrows = (event: KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!way || !(event.target as HTMLElement).classList.contains('pm-cell')) return
    // The arrows walk through the cases here; elsewhere they belong to the step bar.
    event.preventDefault()
    const from = preview, along = (e: Element) => (e.layoutColumn - from.layoutColumn) * way[0] + (e.layoutRow - from.layoutRow) * way[1]
    const aside = (e: Element) => Math.abs((e.layoutColumn - from.layoutColumn) * way[1]) + Math.abs((e.layoutRow - from.layoutRow) * way[0])
    const next = elements.filter(e => along(e) > 0 && aside(e) === 0).sort((a, b) => along(a) - along(b))[0]
    if (next) grid.current?.querySelector<HTMLButtonElement>(`.pm-cell[data-element="${next.symbol}"]`)?.focus()
  }

  const warmth = lightLevels.find(level => celsius >= level) ?? -230
  const glow = Math.round(Math.max(0, Math.min(1, (warmth - 480) / 1120)) * 20) / 20
  const measure = measureOf(look)
  // A slider tick changes only which phase a case is in. Keep the other
  // props, pictures and translated labels out of the frame loop.
  const cases = useMemo(() => {
    const shade = measure ? shades(measure.id) : null
    return elements.map(e => {
      const value = measure && valueOf(e, measure.id)
      const name = nameOf(e)
      return <Cell key={e.symbol} e={e} en={en} name={name} here={preview.symbol === e.symbol && !(matches && !matches.has(e.symbol))} out={out === e.symbol}
        label={`${e.atomicNumber} ${e.symbol} ${name}${typeof value === 'number' ? ` · ${en ? measure!.en : measure!.zh} ${short(value)} ${measure!.unit}` : ''}`}
        value={measure ? (typeof value === 'number' ? short(value) : '—') : undefined}
        dim={matches ? !matches.has(e.symbol) : !isLit(e, look, sameFamily, preview)}
        shade={shade?.get(e.symbol)}
        onClick={press} onFocus={focus}/>
    })
  }, [en, focus, look, matches, measure, nameOf, out, press, preview])

  const heated = useRef<HTMLButtonElement[]>([])
  useLayoutEffect(() => {
    if (look !== 'heat') return
    const buttons = Array.from(grid.current!.querySelectorAll<HTMLButtonElement>('.pm-cell'))
    heated.current = buttons
    return () => {
      for (const b of buttons) delete b.dataset.phase
      heated.current = []
    }
  }, [look])
  useLayoutEffect(() => {
    for (const b of heated.current) {
      const state = phase(b.dataset.element!, celsius)
      if (state !== b.dataset.phase) b.dataset.phase = state
    }
  }, [look, celsius])

  return <div className="pm-room" inert={inert} data-look={measure ? 'measure' : look} data-opening={opening || undefined}
    style={look === 'heat' ? { '--ember': ember(warmth), '--glow': glow } as CSSProperties : undefined}>
    <div ref={grid} className="pm-cabinet" data-slim={slim || undefined} role="group" aria-label={en ? 'The 118 elements' : '118 种元素'}
      onKeyDown={arrows}
      onPointerDownCapture={ev => {
        before.current = latest.current.preview.symbol
        if (slim && ev.isPrimary && (ev.target as HTMLElement).closest('.pm-cell')) {
          onTouched()
          slide(ev)
        }
      }}
      onPointerCancel={() => { before.current = null }}
      onPointerMove={ev => { if (slim && ev.isPrimary && ev.buttons && (ev.target as HTMLElement).closest('.pm-cell')) slide(ev) }}
      onPointerOver={ev => {
        if (slim || ev.pointerType !== 'mouse' || pressed.current === `${ev.clientX},${ev.clientY}`) return
        clearTimeout(wait.current)
        const e = under(ev.clientX, ev.clientY)
        if (e && !(matches && !matches.has(e.symbol))) wait.current = window.setTimeout(() => { onTouched(); onPreview(e) }, 60)
      }}
      onPointerLeave={() => clearTimeout(wait.current)}>
      <div className="pm-bay">{children}</div>
      <div ref={shelves} className="pm-shelves">
        <div className="pm-wood" aria-hidden="true"><i/><i/></div>
        {tableSeries.map(row => <div key={row.name} className="pm-row-note" style={{ gridColumn: '1 / 4', gridRow: row.row }}>
          <b>{en ? (row.name === '镧系' ? 'Lanthanides' : 'Actinides') : row.name}</b><span>{row.first}–{row.last}</span>
        </div>)}
        {tableSeries.map(row => <div key={row.first} className="pm-gap" style={{ gridColumn: 3, gridRow: row.period }} aria-hidden="true"><span>{row.first}<br/>{row.last}</span></div>)}
        {cases}
      </div>
      <div className="pm-dusk" aria-hidden="true"/>
    </div>
  </div>
}
