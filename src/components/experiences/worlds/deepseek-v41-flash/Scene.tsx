import { useLayoutEffect, useRef } from 'react'
import type { SceneProps } from './contract'
import { mountScene } from './scene/viewer'

type CaptureRef = { current: (() => string | null) | null }

/** A persistent 3D viewport. The parent supplies the unobstructed area and all text alternatives. */
export function Scene(props: SceneProps & { captureRef?: CaptureRef }) {
  const { captureRef } = props
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<ReturnType<typeof mountScene> | null>(null)

  useLayoutEffect(() => {
    const view = mountScene(host.current!, props)
    scene.current = view
    return () => {
      view.dispose()
      scene.current = null
    }
  }, [])
  useLayoutEffect(() => { scene.current?.update(props) })
  useLayoutEffect(() => {
    // The host grants this capability for public scenes only. Invalidate copies of the
    // function too, so even an older share button cannot read a newly supplied image.
    if (!captureRef) return
    let active = true
    const capture = () => active ? scene.current?.capture() ?? null : null
    captureRef.current = capture
    return () => {
      active = false
      if (captureRef.current === capture) captureRef.current = null
    }
  }, [captureRef])

  return <div ref={host} role="img" tabIndex={0} style={{ position: 'absolute', inset: 0 }}
    aria-label={props.lang === 'zh'
      ? '模型剖面。拖动或用 WASD 旋转，双指或加减键缩放，Home 复位。'
      : 'Model cutaway. Drag or use WASD to rotate. Pinch or use plus and minus to zoom. Home resets the view.'} />
}
