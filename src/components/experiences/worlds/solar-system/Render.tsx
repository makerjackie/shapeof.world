import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ACESFilmicToneMapping } from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useFine } from '~/components/experiences/world-kit/fine'
import { Action } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { FOV } from './layout'
import { snapshot } from './photo'
import { smallDevice } from './textures'
import { strain } from '~/lib/frame-pace'

// The site shell also accepts first-generation WebGL. Three's current renderer
// needs WebGL 2. Failing inside Canvas's async setup bypasses React boundaries.
// Probe once, free that context immediately, and allow another try on failure.
let supported = false
function webgl2() {
  if (supported) return true
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance' })
    supported = !!gl && !gl.isContextLost()
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return supported
  } catch { return false }
}

class GraphicsBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Guard({ setLost, recover, ease }: { setLost: (v: boolean) => void; recover: () => void; ease: () => void }) {
  const { gl, camera, scene } = useThree(), canvas = gl.domElement
  useShareCapture(useCallback(() => {
    if (gl.getContext().isContextLost() || !canvas.width) return null
    gl.render(scene, camera)
    return snapshot(canvas, camera)
  }, [gl, camera, scene, canvas]))
  const slow = useRef(0), warmup = useRef(40)
  useEffect(() => {
    const lost = (e: Event) => { e.preventDefault(); setLost(true) }
    // Strip uploads intentionally discard their CPU copies. Start from fresh texture objects on restore.
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', recover)
    return () => { canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', recover) }
  }, [canvas, recover, setLost])
  useFrame((_, dt) => {
    if (document.hidden || dt > .3 || warmup.current-- > 0) return
    slow.current = Math.max(0, slow.current + (strain(dt) > .037 ? 1 : -1))
    if (slow.current < 17) return
    warmup.current = 30; slow.current = 0; ease()
  })
  return null
}

export function Render({ children, voyager = false }: { children: ReactNode; voyager?: boolean }) {
  const tx = useExperienceI18n(), [epoch, setEpoch] = useState(0), [lost, setLost] = useState(false)
  const [available, setAvailable] = useState(webgl2)
  const [limit, setLimit] = useState(() => smallDevice() ? 1.3 : window.innerWidth <= 720 ? 2 : 1.75)
  const [dpr, watch, fine] = useFine([1, limit])
  const recover = useCallback(() => { setLost(false); setAvailable(webgl2()); setEpoch(g => g + 1) }, [])
  const ease = useCallback(() => { if (!fine) setLimit(r => Math.max(1, r - .25)) }, [fine])
  const fallback = (
    <div className="ss-fallback" role="status">
      <img src="/assets/posters/desktop/solar-system.webp" alt="" />
      <div>{tx('三维画面暂时中断')}<Action outline onClick={recover}>{tx('重试')}</Action></div>
    </div>
  )
  if (!available) return fallback
  return (
    <GraphicsBoundary key={epoch} fallback={fallback}>
      <Canvas dpr={dpr} fallback={fallback}
        camera={voyager ? { position: [0, .003, .004], fov: 46, near: 1e-10, far: 10000 } : { position: [0, 0, 0], fov: FOV, near: .01, far: 6400 }}
        gl={{ antialias: !smallDevice(), alpha: false, logarithmicDepthBuffer: voyager, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => { gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1 }}>
        {watch}
        <Guard setLost={setLost} recover={recover} ease={ease} />
        {/* Dispose the old uploads while the old context is still lost. */}
        {!lost && children}
      </Canvas>
      {lost && fallback}
    </GraphicsBoundary>
  )
}
