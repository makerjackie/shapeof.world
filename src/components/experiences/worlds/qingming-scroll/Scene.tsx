import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useFine } from '~/components/experiences/world-kit/fine'
import { PerformanceMonitor, useTexture } from '@react-three/drei'
import { Suspense, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import { Pin } from '~/components/experiences/world-kit'
import { isWorldPaused } from '~/lib/world-playback'
import signs from './signs.webp'
import { listen, type Taps } from './hands'
import { World, type Shot } from './world'
import { film } from '~/components/experiences/world-kit/film'
import { unhurried } from '~/lib/frame-pace'

export type Mark = { id: string; label: string; at: readonly [number, number, number]; always?: boolean }
type Handlers = Taps & { onReady: (w: World) => void; onFrame: () => void }

function Stage({ first, engine, marks, layer, near, handlers }: { first: Shot; engine: MutableRefObject<World | null>; marks: readonly Mark[]; layer: RefObject<HTMLDivElement | null>; near: number; handlers: MutableRefObject<Handlers> }) {
  const { gl, size, viewport } = useThree(), sheet = useTexture(signs), start = useRef(first)
  useEffect(() => {
    const touch = window.matchMedia('(pointer: coarse)').matches, w = new World(gl, sheet, touch ? { rich: 0.62, samples: 2, mirror: 0.3, shadow: 1024 } : { rich: 1, samples: 4, mirror: 0.5, shadow: 2048 }, start.current)
    engine.current = w; handlers.current.onReady(w)
    return () => { engine.current = null; w.dispose() }
  }, [gl, sheet, engine, handlers])
  const ratio = viewport.dpr, words = useRef({ tick: 0, right: 0, bottom: 0 })
  useEffect(() => { engine.current?.resize(size.width, size.height, ratio) }, [size, ratio, engine, sheet])
  useEffect(() => listen(gl.domElement, () => engine.current?.eye, () => handlers.current), [gl, engine, handlers])
  useFrame((_, delta) => {
    const w = engine.current; if (!w || document.hidden) return
    if (!isWorldPaused()) w.update(Math.min(delta, 0.05)); film({ world: w, camera: w.camera, delta }); w.render(); handlers.current.onFrame()
    const box = layer.current; if (!box) return
    const to = w.eye.goingTo, flag = box.lastElementChild as HTMLElement, spot = to && w.screen(to.x, w.eye.ground.floor(to.x, to.z), to.z); flag.style.opacity = spot?.front ? '1' : '0'; if (spot?.front) flag.style.transform = `translate(${Math.round(spot.x * size.width)}px, ${Math.round(spot.y * size.height)}px)`
    // A dot never sits on the words. Where they end is looked up a few times a second.
    const said = words.current; if (said.tick++ % 12 === 0) { const t = box.closest('.wk')?.querySelector('.wk-title')?.getBoundingClientRect(), b = box.getBoundingClientRect(); said.right = t ? (t.right - b.left + 14) / size.width : 0; said.bottom = t ? (t.bottom - b.top + 14) / size.height : 0 }
    for (const node of box.children as unknown as HTMLElement[]) {
      const m = marks.find(q => q.id === node.dataset.pin); if (!m) continue
      const p = w.screen(...m.at), show = p.front && p.d < near && p.x > 0.03 && p.x < 0.97 && p.y > 0.09 && p.y < 0.86 && !(p.x < said.right && p.y < said.bottom)
      node.style.visibility = show ? 'visible' : 'hidden'; if (show) node.style.transform = `translate(${Math.round(p.x * size.width)}px, ${Math.round(p.y * size.height)}px)`
    }
  }, 1)
  return null
}

/** Draws the town and keeps the dots on their places. All words come in already translated. */
export function Scene({ first, engine, marks, near = 1e9, onReady, onTap, onTwice, onMoved, onPin, onFrame }: { first: Shot; engine: MutableRefObject<World | null>; marks: readonly Mark[]; near?: number; onReady: (w: World) => void; onTap: Taps['tap']; onTwice: Taps['twice']; onMoved: Taps['moved']; onPin: (id: string) => void; onFrame: () => void }) {
  const layer = useRef<HTMLDivElement>(null), handlers = useRef<Handlers>(null!); handlers.current = { onReady, onFrame, tap: onTap, twice: onTwice, moved: onMoved }
  const [sharp, setSharp] = useState(() => window.matchMedia('(pointer: coarse)').matches ? 2.25 : 1.75), [dpr, watching, finer] = useFine([1, sharp])
  return (
    <>
      <Canvas shadows="percentage" dpr={dpr} gl={{ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }} flat>
        {watching}
        <PerformanceMonitor flipflops={3} bounds={() => [33, 58]} onDecline={() => { if (finer || unhurried()) return; if (sharp > 1) setSharp(d => Math.max(1, d - 0.25)); else engine.current?.relax() }} />
        <Suspense fallback={null}><Stage first={first} engine={engine} marks={marks} layer={layer} near={near} handlers={handlers} /></Suspense>
      </Canvas>
      <div ref={layer} className="qm-pins" data-experience-overlay="true">
        {marks.map(m => <div key={m.id} data-pin={m.id} className="qm-pin"><Pin label={m.label} always={m.always} onClick={() => onPin(m.id)} /></div>)}
        <i className="qm-goal" aria-hidden="true" />
      </div>
    </>
  )
}
