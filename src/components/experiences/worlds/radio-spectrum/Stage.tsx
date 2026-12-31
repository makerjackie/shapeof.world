import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useRef, useState, type MutableRefObject } from 'react'
import * as T from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import type { Size } from './Paint'

export type Player = { id: string; camera: T.Camera; draw(gl: T.WebGLRenderer, size: Size, dt: number): void; /** The machine cannot keep up. */ slower(): void }
function Room({ player, onSlow }: { player: MutableRefObject<Player>; onSlow: (dpr: number) => void }) {
  const { gl, size, viewport } = useThree(), pace = useRef({ frames: 0, waited: 0 }), last = useRef<Size>({ width: 1, height: 1, dpr: 1, tall: false })
  useShareCapture(() => { player.current.draw(gl, last.current, 0); return gl.domElement.toDataURL('image/jpeg', 0.9) })
  useFrame((_, raw) => {
    const dt = isWorldPaused() || document.hidden ? 0 : Math.min(raw, 0.05), now = pace.current; now.frames++; now.waited += strain(raw)
    if (now.waited > 2.5) { // Someone filming it wants every picture sharp, however long it takes.
      if (now.frames / now.waited < 46 && !document.hidden && !('__film' in globalThis)) { if (viewport.dpr > 1.05) onSlow(Math.max(1, viewport.dpr * 0.86)); player.current.slower() } now.frames = now.waited = 0 }
    last.current = { width: size.width, height: size.height, dpr: viewport.dpr, tall: size.width / size.height < 0.9 }; player.current.draw(gl, last.current, dt); film({ place: player.current, id: player.current.id, camera: player.current.camera, delta: dt })
  }, 1)
  return null
}
export function Stage({ player }: { player: MutableRefObject<Player> }) {
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, 2, Math.max(1, Math.sqrt(3.2e6 / (window.innerWidth * window.innerHeight)))))
  return <Canvas flat dpr={dpr} gl={{ antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }} onCreated={({ gl }) => { gl.setClearColor('#03050a'); gl.toneMapping = T.NoToneMapping; gl.outputColorSpace = T.LinearSRGBColorSpace }}><Room player={player} onSlow={setDpr} /></Canvas>
}
