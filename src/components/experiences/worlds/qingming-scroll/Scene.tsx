import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor, useTexture } from '@react-three/drei'
import { Suspense, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import { Pin } from '~/components/experiences/world-kit'
import { isWorldPaused } from '~/lib/world-playback'
import signs from './signs.webp'
import { World, type Shot } from './world'

export type Mark = { id: string; label: string; at: readonly [number, number, number]; always?: boolean }
type Handlers = { onReady: (w: World) => void; onTap: (x: number, y: number) => void; onFrame: () => void }

function Stage({ first, engine, marks, layer, near, handlers }: { first: Shot; engine: MutableRefObject<World | null>; marks: readonly Mark[]; layer: RefObject<HTMLDivElement | null>; near: number; handlers: MutableRefObject<Handlers> }) {
  const { gl, size, viewport } = useThree(), sheet = useTexture(signs), start = useRef(first)
  useEffect(() => {
    const touch = window.matchMedia('(pointer: coarse)').matches, w = new World(gl, sheet, touch ? { rich: 0.62, samples: 2, mirror: 0.3, shadow: 1024 } : { rich: 1, samples: 4, mirror: 0.5, shadow: 2048 }, start.current)
    engine.current = w; handlers.current.onReady(w)
    return () => { engine.current = null; w.dispose() }
  }, [gl, sheet, engine, handlers])
  const ratio = viewport.dpr
  useEffect(() => { engine.current?.resize(size.width, size.height, ratio) }, [size, ratio, engine, sheet])
  // Fingers and mouse: drag to look, pinch or wheel to come closer, tap to ask.
  useEffect(() => {
    const el = gl.domElement, held = new Map<number, { x: number; y: number }>(); let moved = 0, gap = 0, began = 0
    const down = (e: PointerEvent) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { el.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ } if (held.size === 1) { moved = 0; began = performance.now() } gap = 0 }
    const move = (e: PointerEvent) => {
      const p = held.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy)
      if (held.size === 1) engine.current?.turn(dx, dy, el.clientHeight); else { const [a, b] = [...held.values()], d = Math.hypot(a!.x - b!.x, a!.y - b!.y); if (gap) engine.current?.zoom(gap / d); gap = d }
    }
    const up = (e: PointerEvent) => { if (held.delete(e.pointerId) && !held.size && moved < 9 && performance.now() - began < 450) { const r = el.getBoundingClientRect(); handlers.current.onTap((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2) } gap = 0 }
    const wheel = (e: WheelEvent) => { e.preventDefault(); engine.current?.zoom(Math.exp(Math.max(-80, Math.min(80, e.deltaY)) * 0.0016)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel) }
  }, [gl, engine, handlers])
  useFrame((_, delta) => {
    const w = engine.current; if (!w || document.hidden) return
    if (!isWorldPaused()) w.update(Math.min(delta, 0.05)); w.render(); handlers.current.onFrame()
    const box = layer.current; if (!box) return
    for (const node of box.children as unknown as HTMLElement[]) {
      const m = marks.find(q => q.id === node.dataset.pin); if (!m) continue
      const p = w.screen(...m.at), show = p.front && p.d < near && p.x > 0.03 && p.x < 0.97 && p.y > 0.09 && p.y < 0.86
      node.style.visibility = show ? 'visible' : 'hidden'; if (show) node.style.transform = `translate(${Math.round(p.x * size.width)}px, ${Math.round(p.y * size.height)}px)`
    }
  }, 1)
  return null
}

/** Draws the town and keeps the dots on their places. All words come in already translated. */
export function Scene({ first, engine, marks, near = 1e9, onReady, onTap, onPin, onFrame }: { first: Shot; engine: MutableRefObject<World | null>; marks: readonly Mark[]; near?: number; onReady: (w: World) => void; onTap: (x: number, y: number) => void; onPin: (id: string) => void; onFrame: () => void }) {
  const layer = useRef<HTMLDivElement>(null), handlers = useRef<Handlers>({ onReady, onTap, onFrame }); handlers.current = { onReady, onTap, onFrame }
  const [sharp, setSharp] = useState(() => window.matchMedia('(pointer: coarse)').matches ? 1.5 : 1.75)
  return (
    <>
      <Canvas shadows="percentage" dpr={[1, sharp]} gl={{ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }} flat>
        <PerformanceMonitor flipflops={3} bounds={() => [33, 58]} onDecline={() => { if (sharp > 1) setSharp(d => Math.max(1, d - 0.25)); else engine.current?.relax() }} />
        <Suspense fallback={null}><Stage first={first} engine={engine} marks={marks} layer={layer} near={near} handlers={handlers} /></Suspense>
      </Canvas>
      <div ref={layer} className="qm-pins" data-experience-overlay="true">
        {marks.map(m => <div key={m.id} data-pin={m.id} className="qm-pin"><Pin label={m.label} always={m.always} onClick={() => onPin(m.id)} /></div>)}
      </div>
    </>
  )
}
