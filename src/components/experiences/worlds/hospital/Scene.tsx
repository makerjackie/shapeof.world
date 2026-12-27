import { useCallback, useEffect, useRef, useState } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Pin } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useI18n } from '~/i18n'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { bindOrbit } from './framing'
import { captions, notes } from './content'
import { type Exhibit, type Stop, type Story, type View, wide, isExperiment, sequence } from './model'
import type { HospitalSound } from './sound'
import { createHospital, type Hotspot } from './world'

type Props = {
  audio: HospitalSound
  tick: (dt: number, reduced: boolean) => Story
  onView: (camera: View) => void
  onPick: (item: Exhibit | Stop) => void
  onReset: () => void
  onStage: boolean
  label: string
}
const offsetPins = new Set<Exhibit | Stop>(['tube', 'carrier', 'read', 'dispenser', 'vitals', 'data'])

function describe(item: Exhibit | Stop) {
  return sequence.includes(item as Stop) ? captions[item as Stop].title : notes[item as Exhibit].title
}

export function Scene(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof createHospital> | null>(null)
  const hud = useRef<HTMLDivElement>(null)
  const reduced = useWorldReducedMotion()
  const { locale } = useI18n(), tx = useExperienceI18n()
  const [generation, setGeneration] = useState(0)
  const [active, setActive] = useState<Hotspot[]>([])
  const [failure, setFailure] = useState<Error | null>(null)
  const current = useRef({ ...props, reduced })
  current.current = { ...props, reduced }
  const capture = useCallback(() => {
    if (!canvasRef.current || !engine.current) return null
    const state = current.current.tick(0, current.current.reduced)
    engine.current.render(state, 0, current.current.reduced, false, true)
    return canvasRef.current.toDataURL('image/jpeg', .9)
  }, [])
  useShareCapture(capture)

  useEffect(() => {
    const canvas = canvasRef.current!
    const page = canvas.closest('.experience-page')
    let renderer: ReturnType<typeof createHospital>
    try {
      renderer = createHospital(canvas, locale === 'zh', current.current.audio)
      engine.current = renderer
    } catch (e) {
      setFailure(e instanceof Error ? e : new Error(String(e)))
      return
    }
    let frame = 0, prev = 0, suspended = false, pins = ''
    let story = current.current.tick(0, current.current.reduced)
    const pointer = bindOrbit(canvas, () => current.current.tick(0, current.current.reduced), v => {
      renderer.steer(true); current.current.onView(v)
    }, (x, y) => {
      if (page?.getAttribute('data-overlays-hidden') === 'true') return
      const limit = wide(story.step) ? Math.min(107, .098 * canvas.clientWidth) : 38
      const rank = renderer.hotspots().map(p => ({ ...p, d: Math.hypot(p.x - x, p.y - y) })).sort((a, b) => a.d - b.d)
      if (rank[0]?.d < limit) current.current.onPick(rank[0].item)
    }, () => current.current.onReset())
    const animate = (at: number) => {
      frame = 0
      if (document.hidden || suspended) return
      const dt = prev ? Math.min((at - prev) / 1000, .083) : 0
      prev = at
      try {
        const { tick, reduced, onStage } = current.current
        story = tick(dt, reduced)
        const hidden = page?.getAttribute('data-overlays-hidden') === 'true'
        renderer.render(story, dt, reduced, hidden)
        const points = onStage && !hidden && !isExperiment(story.step) && !story.exhibit ? renderer.hotspots() : []
        const key = points.map(point => point.item).join('/')
        if (pins !== key) {
          pins = key; setActive(points)
        }
        if (hud.current) {
          const children = hud.current.children
          for (let i = 0; i < points.length; i++) {
            const child = children[i] as HTMLElement | undefined
            const pt = points[i]
            if (!child) continue
            // Small objects (especially the vial) need an unobstructed centre.
            const raised = offsetPins.has(pt.item) && pt.y > 91 && pt.x < canvas.clientWidth - 51
            child.toggleAttribute('data-leader', raised)
            const x = Math.round(pt.x) + (raised ? 27 : 0)
            const y = Math.round(pt.y) - (raised ? 30 : 0)
            child.style.transform = 'translate(' + x + 'px,' + y + 'px)'
            child.style.setProperty('--hospital-pin-x', Math.min(Math.max(86 - x, 0), canvas.clientWidth - x - 86) + 'px')
          }
        }
      } catch (e) {
        setFailure(e instanceof Error ? e : new Error(String(e)))
        return
      }
      frame = requestWorldFrame(animate)
    }
    const resume = () => {
      prev = 0
      if (document.hidden || suspended) {
        if (frame) cancelWorldFrame(frame)
        frame = 0
      } else if (!frame) frame = requestWorldFrame(animate)
    }
    const lost = (e: Event) => {
      e.preventDefault()
      suspended = true
      resume()
      // Tear down in the lost context. After restoration, the old GPU handles
      // do not belong to the new context, even on the very same canvas.
      engine.current = null
      renderer.dispose()
    }
    const restored = () => setGeneration(g => g + 1)
    const off = subscribeWorldPlayback({ onResume: resume, onPause: () => { prev = 0 } })
    document.addEventListener('visibilitychange', resume)
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    resume()
    return () => {
      off(); pointer()
      if (frame) cancelWorldFrame(frame)
      document.removeEventListener('visibilitychange', resume)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      if (!suspended) renderer.dispose()
      engine.current = null
    }
  }, [generation, locale])
  if (failure) throw failure
  return (
    <>
      <canvas ref={canvasRef} className="hospital-view" role="img" aria-label={props.label} />
      <div className="hospital-points" ref={hud} data-experience-overlay="true">
        {active.map(({ item, x, y }) => (
          <span className="hospital-target" key={item} data-part={item} style={{ transform: 'translate(' + x + 'px,' + y + 'px)' }}>
            <Pin label={tx(describe(item))} onClick={() => props.onPick(item)} />
          </span>
        ))}
      </div>
    </>
  )
}
