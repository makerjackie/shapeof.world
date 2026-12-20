import { useEffect, useState } from 'react'
import { HandPointing, MouseScroll } from '@phosphor-icons/react'
import { useBilingual } from './copy'
import type { Shot } from './shots'

const KEY = 'cz.hint.v5'
function seen() {
  if (typeof window === 'undefined') return true
  const query = new URLSearchParams(window.location.search)
  // Poster renders and deep links that ask for no demonstration.
  if (query.get('ghost') === '0' || query.has('czstill')) return true
  try { return window.localStorage.getItem(KEY) === 'done' } catch { return false }
}
function remember() {
  try { window.localStorage.setItem(KEY, 'done') } catch { /* private mode */ }
}

/** How to move around, in words: shown a few seconds after the scene is up and kept until the
 * first touch, click, wheel or key (then never again on this browser). It sits with the other
 * text plates, never over the chip. */
export function StackHint({ shot, ready, coarse, delay = 2600 }: { shot: Shot; ready: boolean; coarse: boolean; delay?: number }) {
  const bi = useBilingual()
  const [shown, setShown] = useState(false)
  const [done, setDone] = useState(seen)
  useEffect(() => {
    if (!ready || done) return
    const timer = window.setTimeout(() => setShown(true), delay)
    const stop = () => { setDone(true); remember() }
    const options = { capture: true, passive: true } as const
    window.addEventListener('pointerdown', stop, options)
    window.addEventListener('wheel', stop, options)
    window.addEventListener('keydown', stop, options)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', stop, options)
      window.removeEventListener('wheel', stop, options)
      window.removeEventListener('keydown', stop, options)
    }
  }, [ready, done, delay])
  if (!shown || done) return null
  const zoom = coarse
    ? shot === 'corner' ? bi('两指捏小看整颗芯片，张开看晶体管', 'Pinch in for the whole chip, spread for the transistors')
      : shot === 'die' ? bi('两指张开，推近到那一角', 'Spread two fingers to push in on the corner')
        : bi('两指捏合缩放', 'Pinch to zoom')
    : shot === 'corner' ? bi('滚轮拉远看整颗芯片，推近看晶体管', 'Scroll out for the whole chip, in for the transistors')
      : shot === 'die' ? bi('滚轮推近，回到那一角', 'Scroll in to push in on the corner')
        : bi('滚轮推近、拉远', 'Scroll to zoom')
  const turn = coarse ? bi('拖动转动 · 点一下看名字', 'Drag to turn · tap for names') : bi('拖动转一转 · 点一下看是什么', 'Drag to turn · click to see what it is')
  return <p className="cz-stack-hint" role="status">
    <span>{coarse ? <HandPointing size={18} weight="duotone" aria-hidden="true" /> : <MouseScroll size={18} weight="duotone" aria-hidden="true" />}<b>{zoom}</b></span>
    <small>{turn}</small>
  </p>
}
