import { useCallback, useEffect, useRef, useState } from 'react'
import { useIncomingShareState, useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { clamp, ease, lerp } from './model'
import { ratchet } from './sound'
import {
  controlsChanged,
  COUNT,
  incomingMoment,
  initial,
  needsDissolve,
  pose,
  sharedMoment,
  transition,
  wingCatch,
  type Moment,
  type StepId,
} from './story'
import { theatre } from './theatre'

const duration = { pack: 1220, unfold: 16400, heat: 2900, wings: 1880, focus: 5380, infrared: 1570, deep: 6100 }

export function useWebb() {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [moment, show] = useState(() => incomingMoment(incoming))
  const [playing, playingNow] = useState(false)
  const [broken, setBroken] = useState(false)
  const [bounds, resize] = useState({ w: 0, h: 0 })
  const canvas = useRef<HTMLCanvasElement>(null),
    plate = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ReturnType<typeof theatre> | null>(null)
  const sound = useRef<ReturnType<typeof ratchet> | null>(null)
  const live = useRef(moment),
    picture = useRef(pose(moment))
  const motion = useRef(0),
    end = useRef<(() => void) | null>(null)
  const entering = useRef(false),
    adjusting = useRef(false)
  const target = useRef<0 | 1>(1)
  const seekEnd = useCallback(() => {
    end.current?.()
  }, [])

  useEffect(() => {
    const surface = canvas.current!
    const measure = () => resize({ w: surface.clientWidth, h: surface.clientHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(surface)
    measure()
    sound.current = ratchet()
    try {
      stage.current = theatre(surface, plate.current!, () => picture.current)
    } catch (error) {
      console.error(error)
      setBroken(true)
    }
    const off = observeWorldReducedMotion(() => {
      if (worldPrefersReducedMotion()) seekEnd()
    })
    return () => {
      off()
      observer.disconnect()
      cancelAnimationFrame(motion.current)
      end.current = null
      stage.current?.dispose()
      stage.current = null
      sound.current?.dispose()
      sound.current = null
    }
  }, [seekEnd])
  const published = useRef(moment)
  published.current = sharedMoment(moment)
  useShareCapture(useCallback(() => stage.current?.capture(tx, published.current) ?? null, [tx]))

  const stop = () => {
    cancelAnimationFrame(motion.current)
    stage.current?.fade(0)
    motion.current = 0
    end.current = null
    playingNow(false)
    entering.current = false
    adjusting.current = false
    show(live.current)
  }
  const paint = (value: number, playingFrame = false, byHand = !playingFrame) => {
    const previous = live.current
    const { step, t } = previous
    const next = { step, t: clamp(value) }
    live.current = next
    picture.current = pose(next)
    stage.current?.invalidate()
    if (step === 'focus') {
      if (byHand && Math.floor(t * COUNT) !== Math.floor(next.t * COUNT)) sound.current?.click(next.t === 1)
    } else if (step === 'wings') {
      const latch = wingCatch(t, next.t)
      if (byHand && latch === 'first') sound.current?.click(true)
      if (latch === 'lock') {
        if (byHand) sound.current?.lock()
        stage.current?.catchLight()
      }
    }
    if (byHand && step === 'pack' && next.t === 1 && t < 1) sound.current?.click(true)
    if (!playingFrame || controlsChanged(previous, next.t)) show(next)
  }

  // The animation and manual paths write the same pose. A pointer always
  // interrupts a demonstration at the very frame that can be seen.
  const animate = (ms: number, update: (u: number) => void, finish: () => void) => {
    let elapsed = 0,
      previous = 0
    const complete = () => {
      cancelAnimationFrame(motion.current)
      motion.current = 0
      end.current = null
      entering.current = false
      adjusting.current = false
      playingNow(false)
      finish()
    }
    if (worldPrefersReducedMotion() || ms <= 0) return complete()
    end.current = complete
    const step = (now: number) => {
      if (previous) elapsed += clamp(now - previous, 0, 64)
      previous = now
      if (elapsed >= ms) return complete()
      update(elapsed / ms)
      motion.current = requestAnimationFrame(step)
    }
    motion.current = requestAnimationFrame(step)
  }
  const enter = (step: StepId) => {
    stop()
    const from = picture.current
    const destination = initial(step)
    live.current = destination
    show(destination)
    target.current = 1
    const to = pose(destination)
    entering.current = true
    if (needsDissolve(from, to) && !worldPrefersReducedMotion()) {
      stage.current?.hold()
      picture.current = to
      return animate(
        960,
        (u) => stage.current?.fade(1 - ease(0, 1, u)),
        () => stage.current?.fade(0),
      )
    }
    animate(
      step === 'wings' ? 1560 : step === 'pack' || step === 'unfold' ? 1450 : 1130,
      (u) => {
        picture.current = transition(from, to, u)
        stage.current?.invalidate()
      },
      () => {
        picture.current = to
        stage.current?.invalidate()
      },
    )
  }
  const move = (value: number, ms: number, tour = false) => {
    if (entering.current) seekEnd()
    stop()
    const start = live.current.t
    playingNow(tour)
    adjusting.current = !tour
    animate(
      start === value ? 0 : ms,
      (u) => paint(lerp(start, value, tour ? u : ease(0, 1, u)), tour),
      () => paint(value, false, !tour),
    )
  }
  const seek = (t: number) => {
    stop()
    target.current = t === 1 ? 0 : 1
    paint(t)
  }
  const arm = () => sound.current?.arm()
  const play = (to: 0 | 1 = 1) => {
    const { step, t } = live.current
    if (step === 'focus' || step === 'wings' || step === 'pack') arm()
    target.current = to
    const fast = motion.current && !entering.current && playing
    const ms = fast ? 1010 : Math.max(820, duration[step] * Math.abs(to - t))
    move(to, ms, true)
  }
  return {
    canvas,
    plate,
    bounds,
    broken,
    moment,
    shared: published.current,
    live,
    playing,
    entering,
    adjusting,
    arm,
    direction: moment.t === 1 ? 0 : moment.t === 0 ? 1 : target.current,
    stop,
    move,
    seek,
    play,
    enter,
    seekEnd,
  }
}
export type Instrument = ReturnType<typeof useWebb>
