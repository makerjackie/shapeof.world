import { useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react'
import { FACE, SIDE, intensity } from './model'
import { keyOf, type Act } from './performance'
import type { Mark } from './scene'
import type { Chimes } from './useChimes'

type Touch = {
  mark: Mark | 'rail'
  act: Act
  x: number
  y: number
  moved: number
  pressure: number
  since: number
}

export function useGestures(c: Chimes) {
  const down = useRef(new Map<number,Touch>())
  const latest = useRef(c)
  latest.current = c

  // A pressed pin can unmount when another finger or key changes the step.
  // Its capture then ends on document, so the pin never sees the release.
  useLayoutEffect(()=>{ down.current.clear() },[c.turn.act])

  useEffect(()=>{
    const onKey = (event: KeyboardEvent) => {
      const kit = latest.current
      if (!kit.ready || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable], [role=dialog], [role=menu]') ||
        kit.canvas.current?.closest('[inert],[data-panel-open=true]') || document.querySelector('dialog[open]')) return
      const {act,round,cents} = kit.current.current
      const code = event.code
      let mark: Mark | null = null
      if (act==='play' && keyOf(code)>=0) mark = `key${keyOf(code)}`
      if (['hear','see','round'].includes(act)) {
        if (code==='KeyA') mark = FACE
        if (code==='KeyS') mark = SIDE
      }
      if (act==='round' && (code==='ArrowDown' || code==='ArrowUp')) {
        const increment = code==='ArrowUp' ? .1 : -.1
        event.preventDefault()
        kit.touch()
        kit.bend(Math.round((round+increment)*10)/10)
        return
      }
      if (act==='tune' && ['ArrowUp','ArrowDown'].includes(code)) mark = 'stone'
      if (act==='cast' && code==='KeyD') mark = 'cast'
      if (!mark) return
      event.preventDefault()
      if (event.repeat && (mark!=='stone' || cents<=0)) return
      kit.tap(mark,event.shiftKey ? .37 : .88,!down.current.size)
    }
    const reset = ()=>down.current.clear()
    window.addEventListener('blur',reset)
    // Claim the vertical controls before the site's ArrowDown navigation.
    window.addEventListener('keydown',onKey,true)
    return ()=>{
      window.removeEventListener('keydown',onKey,true)
      window.removeEventListener('blur',reset)
    }
  },[])

  function begin(e: PointerEvent<HTMLElement>, id?: Mark) {
    if (e.button!==0 || !c.ready) return
    const rect = c.canvas.current!.getBoundingClientRect()
    const mark = id ?? c.scene.current?.pick(e.clientX-rect.left,e.clientY-rect.top)
      ?? (c.turn.act==='play' ? 'rail' : null)
    if (!mark) return
    e.currentTarget.setPointerCapture(e.pointerId)
    c.touch()
    down.current.set(e.pointerId,{
      mark,act:c.turn.act,x:e.clientX,y:e.clientY,moved:0,pressure:e.pressure,since:performance.now(),
    })
  }

  function move(e: PointerEvent<HTMLElement>) {
    const hit = down.current.get(e.pointerId), scene = c.scene.current
    if (!hit || !scene || hit.act!==c.turn.act) return
    const dx = e.clientX-hit.x, dy = e.clientY-hit.y
    hit.x = e.clientX
    hit.y = e.clientY
    hit.moved += Math.hypot(dx,dy)
    hit.pressure = Math.max(e.pressure,hit.pressure)
    if (hit.moved<3) return
    const t = c.current.current
    if (t.act==='play') {
      scene.slide(dx)
    } else if (hit.mark==='stone') {
      const distance = -dy/scene.strokeDistance
      const pos = Math.max(0,Math.min(1,t.stone+distance))
      c.grindBy(pos,Math.abs(pos-t.stone))
    } else if (hit.mark==='left' || hit.mark==='right') {
      c.bend(t.round+(hit.mark==='left' ? dx : -dx)/scene.pushDistance)
    }
  }

  function end(e: PointerEvent<HTMLElement>) {
    const hit = down.current.get(e.pointerId)
    if (!hit || hit.act!==c.turn.act) return
    down.current.delete(e.pointerId)
    if (hit.moved>=3 && ['stone','left','right'].includes(hit.mark)) {
      if (hit.mark==='stone') {
        if (c.current.current.cents>0) c.ring(FACE,.7)
      } else {
        const {round} = c.current.current
        if (round>.95 || round<.05) c.bend(Math.round(round))
      }
      return
    }
    if (hit.mark==='rail' || hit.moved>=(hit.act==='play'?13:42)) {
      if (hit.act==='play' && !down.current.size) c.awaitPause()
      return
    }
    // Some touch drivers use 1 for every contact instead of the usual .5.
    const pressure = e.pointerType==='touch' && hit.pressure===1 ? .5 : hit.pressure
    c.tap(hit.mark,intensity(pressure,performance.now()-hit.since),!down.current.size)
  }

  function abandon(e: PointerEvent<HTMLElement>) {
    if (down.current.delete(e.pointerId) && !down.current.size && c.current.current.act==='play') c.awaitPause()
  }

  return (id?: Mark)=>({
    onPointerDown:(e: PointerEvent<HTMLElement>)=>begin(e,id),
    onPointerMove:move, onPointerUp:end,
    onLostPointerCapture:abandon, onPointerCancel:abandon,
  })
}

