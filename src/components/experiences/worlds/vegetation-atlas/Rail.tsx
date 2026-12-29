/** The mountain's own ruler at the right edge: its belts, and a handle at the height of the camera. */
import { useCallback, useRef, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { BELTS, FOOT, METRES_PER_DEGREE, TOP } from './model'

const share = (height: number) => Math.min(1, Math.max(0, (height - FOOT) / (TOP - FOOT))) * 100
const edges = (warming: number) => [FOOT, ...[BELTS.conifer, BELTS.birch, BELTS.tundra].map(h => h + warming * METRES_PER_DEGREE), TOP].map(share)

/** Moves the ruler without asking React to draw the page again on every frame. */
export function moveRail(rail: HTMLElement | null, height: number, warming: number, words: { height: string; note: string; belt: number }) {
  if (!rail) return
  rail.style.setProperty('--at', `${share(height).toFixed(2)}%`)
  const at = edges(warming)
  for (let i = 0; i < 4; i++) { rail.style.setProperty(`--b${i}`, `${at[i].toFixed(2)}%`); rail.style.setProperty(`--t${i}`, `${(at[i + 1] - at[i]).toFixed(2)}%`) }
  const [big, small] = rail.querySelectorAll<HTMLElement>('.va-at > *')
  if (big && big.textContent !== words.height) big.textContent = words.height
  if (small && small.textContent !== words.note) small.textContent = words.note
  if (rail.dataset.belt !== String(words.belt)) rail.dataset.belt = String(words.belt)
  rail.setAttribute('aria-valuenow', String(Math.round(height))); rail.setAttribute('aria-valuetext', `${words.height}, ${words.note}`)
}

export function Rail({ ref, label, names, quiet, onHeight }: { ref: Ref<HTMLDivElement>; label: string; names: readonly string[]; quiet: boolean; onHeight: (height: number, by?: number) => void }) {
  const track = useRef<HTMLDivElement>(null), held = useRef(false)
  const to = useCallback((event: PointerEvent) => {
    const box = track.current!.getBoundingClientRect()
    onHeight(FOOT + (TOP - FOOT) * Math.min(1, Math.max(0, (box.bottom - event.clientY) / box.height)))
  }, [onHeight])
  const key = (event: KeyboardEvent) => {
    const by = { ArrowUp: 50, ArrowRight: 50, ArrowDown: -50, ArrowLeft: -50, PageUp: 300, PageDown: -300 }[event.key]
    if (event.key === 'Home') onHeight(FOOT)
    else if (event.key === 'End') onHeight(TOP)
    else if (by) onHeight(0, by)
    else return
    event.preventDefault()
  }
  return (
    <div ref={ref} className="va-rail" data-quiet={quiet || undefined} data-experience-overlay="true" role="slider" tabIndex={0} aria-orientation="vertical" aria-label={label} aria-valuemin={FOOT} aria-valuemax={TOP} aria-valuenow={FOOT}
      onKeyDown={key}
      onPointerDown={event => { held.current = true; event.currentTarget.setPointerCapture(event.pointerId); to(event) }}
      onPointerMove={event => { if (held.current) to(event) }}
      onPointerUp={() => { held.current = false }} onPointerCancel={() => { held.current = false }}>
      <div ref={track} className="va-track">
        {names.map((name, i) => <i key={i} data-belt={i} style={{ bottom: `var(--b${i})`, height: `var(--t${i})` }}><span>{name}</span></i>)}
        <div className="va-at"><b /><small /></div>
      </div>
    </div>
  )
}
