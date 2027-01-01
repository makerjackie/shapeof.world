import { useCallback, useEffect, useRef } from 'react'
import { useCollector } from './collect'

// In the ignition view the crank, not the throttle, is under the hand.
// Measure the actual pulse computed by the engine. It can straddle zero.
export function useIgnition(enabled: boolean, angle: { current: number }) {
  const collector = useCollector()
  const armed = useRef(false)
  const frame = useRef(0)
  const reset = useCallback(() => {
    cancelAnimationFrame(frame.current)
    armed.current = false
  }, [])
  useEffect(() => reset, [enabled, reset])
  return useCallback(
    (patch: { crank?: number; paused?: boolean; slow?: number }, flash: number) => {
      if (!enabled || !collector.manual || patch.slow !== undefined) return reset()
      const down = (degrees: number) => {
        if (!armed.current || degrees < 12 || degrees > 154) return false
        reset()
        void collector.give({ id: 'car-teardown' })
        return true
      }
      if (patch.crank !== undefined) {
        cancelAnimationFrame(frame.current)
        if (flash > 0.025) armed.current = true
        else if (!down(patch.crank) && patch.crank >= 155 && patch.crank < 685) reset()
      } else if (armed.current && patch.paused === false) {
        const start = performance.now()
        const follow = (now: number) => {
          if (!armed.current || now - start > 4600 || document.hidden) return reset()
          if (!down(angle.current)) frame.current = requestAnimationFrame(follow)
        }
        frame.current = requestAnimationFrame(follow)
      } else reset()
    },
    [enabled, angle, collector, reset],
  )
}
