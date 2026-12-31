import { PerformanceMonitor } from '@react-three/drei'
import { useFine } from '~/components/experiences/world-kit/fine'
import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useState, type MutableRefObject } from 'react'
import { isWorldPaused } from '~/lib/world-playback'
import { Crater, type CraterLabels } from './Crater'
import { Globe } from './Globe'
import { Ground } from './Ground'
import { Impact } from './Impact'
import type { PlaceId } from './model'
import type { LayerId } from './timeline'
import { unhurried } from '~/lib/frame-pace'

export type ModeId = 'fall' | 'hole' | 'globe' | 'stand' | 'after'
/** What the scenes read every frame: the slider position and what it stands for (seconds, minutes or years). */
export type Now = { progress: MutableRefObject<number>; value: MutableRefObject<number> }

function Clock({ onTick }: { onTick: (delta: number) => void }) {
  useFrame((_, delta) => { if (!document.hidden && !isWorldPaused()) onTick(Math.min(delta, .05)) }, -5)
  return null
}
/** Everything drawn in 3D. Text and buttons stay in the world component. */
export function Scene({ mode, opening, layer, place, clear, now, onTick, tags, crater, labels, onPick, reset, still }: {
  mode: ModeId; opening: boolean; layer: LayerId; place: PlaceId; clear: boolean; now: Now; onTick: (delta: number) => void
  tags: Record<PlaceId, string>; crater: string; labels: CraterLabels; onPick: (p: PlaceId) => void; reset: number; still: boolean
}) {
  const [usual, setUsual] = useState(() => typeof window === 'undefined' ? 1 : Math.min(window.matchMedia('(pointer: coarse)').matches ? 2 : 1.5, window.devicePixelRatio)), [dpr, watching, finer] = useFine(usual)
  return (
    <Canvas flat dpr={dpr} camera={{ fov: 38, near: .05, far: 6000 }} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}>
      {watching}
      <PerformanceMonitor bounds={() => [38, 58]} flipflops={3} onDecline={() => { if (!finer && !unhurried()) setUsual(d => Math.max(.75, d * .8)) }} />
      <color attach="background" args={['#05070a']} />
      <Clock onTick={onTick} />
      <Suspense fallback={null}>
        {mode === 'fall' && <Impact seconds={now.value} opening={opening} resetKey={reset} />}
        {mode === 'hole' && <Crater seconds={now.value} labels={labels} resetKey={reset} />}
        {mode === 'globe' && <Globe layer={layer} minutes={now.value} progress={now.progress} tags={tags} crater={crater} onPick={onPick} resetKey={reset} />}
        {mode === 'stand' && <Ground key={place} place={place} moment={{ kind: 'day', minutes: now.value }} resetKey={`${place}${reset}`} still={still} />}
        {mode === 'after' && <Ground key="after" place="tanis" moment={{ kind: 'years', years: now.value, clear }} resetKey={`after${reset}`} still={still} />}
      </Suspense>
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur intensity={.62} luminanceThreshold={.95} luminanceSmoothing={.35} radius={.78} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={.24} darkness={.52} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  )
}
