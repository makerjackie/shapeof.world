import { addAfterEffect, useFrame, useThree } from '@react-three/fiber'
import { type ReactNode, useEffect, useReducer, useRef, useState } from 'react'

import { Fine } from '~/lib/fine-screen'

/**
 * `dpr` for a React scene that fills the page, and the watch that keeps it in step with the computer (see `~/lib/fine-screen`):
 *
 *   const [dpr, watch] = useFine([1, 1.5])
 *   <Canvas dpr={dpr}>{watch}…</Canvas>
 *
 * `begin` below 1 is for heavy scenes (see `Fine`). `usual` is what the scene gave its canvas before; phones and sharp screens still get exactly that. The third value is
 * true while more than that is drawn: a scene that lowers its own size when frames are late leaves it alone until then.
 * Set `onlyOnRender` when the frame loop can skip a render. The browser may
 * have already discarded the back buffer of the last frame presented.
 */
export function useFine(usual: number | readonly [number, number], begin = 1, onlyOnRender = false): readonly [dpr: number, watch: ReactNode, finer: boolean] {
  const [fine] = useState(() => new Fine(begin)), [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => { window.addEventListener('resize', again); return () => window.removeEventListener('resize', again) }, [])
  const here = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, plain = typeof usual === 'number' ? usual : Math.min(Math.max(usual[0], here), usual[1])
  const dpr = typeof window === 'undefined' ? plain : fine.ratio(window.innerWidth, window.innerHeight, plain)
  return [dpr, <Watch key="fine" fine={fine} onChange={again} onlyOnRender={onlyOnRender} />, fine.on]
}

function Watch({ fine, onChange, onlyOnRender }: { fine: Fine; onChange: () => void; onlyOnRender: boolean }) {
  const dpr = useThree(s => s.viewport.dpr), size = useThree(s => s.size), setSize = useThree(s => s.setSize), gl = useThree(s => s.gl), last = useRef(dpr)
  const rendered = useRef(true)
  useFrame((_, delta) => { if (rendered.current && !document.hidden && fine.tick(delta)) onChange() })
  useEffect(() => {
    let previous = gl.info.render.frame
    return addAfterEffect(() => {
      rendered.current = !onlyOnRender || gl.info.render.frame !== previous
      previous = gl.info.render.frame
      if (rendered.current) fine.show(gl)
    })
  }, [fine, gl, onlyOnRender])
  // Effect passes only look at the size of the page. Without this they would go on drawing at the old number of pixels.
  useEffect(() => { if (last.current === dpr) return; last.current = dpr; setSize(size.width, size.height, size.top, size.left) }, [dpr, size, setSize])
  return null
}
