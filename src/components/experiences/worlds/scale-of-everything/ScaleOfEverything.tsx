import './styles/ScaleOfEverything.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { useI18n } from '~/i18n'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { Controller, OPENING_HOLD_S, PERSON_S, personSFor, TOUR, TOUR_SPEED, TOUR_SPEED_FAST } from './controller'
import { pinchToS, sampleVelocity, wheelToDecades } from './engine/input'
import { createSpikeGraph, SPIKE_FOV_Y, SPIKE_S_MAX, SPIKE_S_MIN } from './engine/spike-graph'
import { getNode } from './engine/scale-graph'
import { readoutName } from './engine/readout'
import { fieldHeightM, humanLength, powerOfTen } from './format'
import { SpikeCanvas, type DebugMode, type Hud } from './scene/SpikeCanvas'
import { humanAssets, preloadHumanAssets } from './scene/human/assets'
import { useWorldLoadProgress } from '~/components/experiences/WorldLoadProgress'

const DEBUG_MODES: DebugMode[] = ['none', 'naive', 'bigmesh', 'k']
/** Poster frame: HERO A, the student on the grass seen from straight above. */
const POSTER_S = PERSON_S
/** The site's poster capture marks its browser with this cookie: hold a still, real frame. */
const isPosterCapture = () => typeof document !== 'undefined' && /(?:^|;\s*)oneworld-poster-capture=1/.test(document.cookie)
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d

export function ScaleOfEverything({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const incoming = useIncomingShareState()
  const graph = useMemo(() => createSpikeGraph(), [])
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const mobile = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 720px), (pointer: coarse)').matches, [])
  const [debug] = useState<DebugMode>(() => readOption(incoming, 'dbg', DEBUG_MODES, 'none'))
  const [probe] = useState(() => readBoolean(incoming, 'probe', false))
  // Decade rings are a measuring aid for scripts only (rings:1); visitors never see them.
  const [rings] = useState(() => readBoolean(incoming, 'rings', false))
  // hud:0 hides the world's own readout, buttons and in-world labels (clean stills).
  // The site's poster capture gets the clean frame too.
  const [showHud] = useState(() => readBoolean(incoming, 'hud', !('z' in incoming) && isPosterCapture() ? false : true))
  // dpr:N raises the canvas pixel-ratio cap (stills at a higher resolution).
  const [maxDpr] = useState(() => ('dpr' in incoming ? readNumber(incoming, 'dpr', 1.5, { min: 1, max: 3 }) : undefined))
  const [fast, setFast] = useState(false)
  const labelsRef = useRef<HTMLDivElement>(null)
  const [controller] = useState(() => {
    const shared = 'z' in incoming
    const poster = !shared && isPosterCapture()
    const personS = typeof window === 'undefined' ? PERSON_S : personSFor(window.innerWidth, window.innerHeight)
    const c = new Controller(
      readNumber(incoming, 'z', poster ? Math.max(POSTER_S, personS) : personS, { min: SPIKE_S_MIN, max: SPIKE_S_MAX }),
      reduced,
      readNumber(incoming, 'y', 0, { min: -Math.PI * 4, max: Math.PI * 4 }),
      readNumber(incoming, 'p', 0, { min: -1.39, max: 1.39 }),
    )
    // Opening: already moving (the tour), unless the link pins a view or motion is reduced.
    c.personS = personS
    // The opening holds on the student for a few seconds before the tour leaves him.
    if (!shared && !poster && !probe && !reduced) c.play([{ s: PERSON_S, dwell: OPENING_HOLD_S }, ...TOUR])
    return c
  })
  const [hud, setHud] = useState<Hud | null>(null)
  // The student, his hand and the grass's light maps load before the first frame (nothing pops in).
  const progress = useWorldLoadProgress()
  const txRef = useRef(tx)
  txRef.current = tx
  const [assetsReady, setAssetsReady] = useState(() => humanAssets() !== null)
  useEffect(() => {
    if (assetsReady) return
    // The download is shared and kept (a remount, e.g. React's dev double effect, reuses it).
    let live = true
    preloadHumanAssets((loaded, total) => {
      if (live) progress.report({ loaded, total, label: txRef.current('正在读取人物与草地') })
    })
      .catch((e) => console.error('[scale-of-everything] human assets', e))
      .finally(() => {
        if (!live) return
        progress.finish()
        setAssetsReady(true)
      })
    return () => {
      live = false
      progress.finish()
    }
  }, [assetsReady, progress])
  const stage = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const captureRef = useRef<(() => string | null) | null>(null)
  const interacted = useRef(false)
  // The shell passes a new `controls` object on every render (and re-renders on the first
  // interaction). Keep it in a ref so `interact` is stable and the input effects below are
  // never torn down mid-gesture (that dropped the first drag/pinch on a fresh page).
  const controlsRef = useRef(controls)
  controlsRef.current = controls

  const interact = useCallback(() => {
    if (interacted.current) return
    interacted.current = true
    controlsRef.current.registerInteraction()
  }, [])

  useShareCapture(useCallback(() => captureRef.current?.() ?? null, []))

  const s = hud?.s ?? controller.s
  const level = hud ? getNode(graph, hud.level) : null
  const field = fieldHeightM(s, SPIKE_FOV_Y)
  // The readout names what the frame actually holds (engine/readout.ts), not just the node.
  const named = level ? readoutName(level.id, field, { label: level.label, note: level.note }) : null
  const label = named ? (locale === 'zh' ? named.label.zh : named.label.en) : ''
  const note = named?.note ? (locale === 'zh' ? named.note.zh : named.note.en) : ''
  const pow = powerOfTen(field)

  const shareState: Record<string, number | string | boolean> = { z: round(s, 3) }
  if (hud && (Math.abs(hud.yaw) > 1e-3 || Math.abs(hud.pitch) > 1e-3)) {
    shareState.y = round(hud.yaw, 3)
    shareState.p = round(hud.pitch, 3)
  }
  if (debug !== 'none') shareState.dbg = debug
  if (probe) shareState.probe = true
  if (rings) shareState.rings = true
  if (!showHud) shareState.hud = false
  if (maxDpr !== undefined) shareState.dpr = maxDpr
  useShareableState({ state: shareState, summary: `${label} · ${humanLength(field, locale)}` })

  // Wheel, drag-to-orbit, pinch.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const pointers = new Map<number, { x: number; y: number }>()
    let pinch: { d0: number; s0: number; samples: { t: number; s: number }[] } | null = null
    const dist = () => {
      const [a, b] = [...pointers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      interact()
      controller.wheel(wheelToDecades(e.deltaY, e.deltaMode, e.ctrlKey, el.clientHeight))
    }
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button, input, a')) return
      interact()
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) pinch = { d0: dist(), s0: controller.s, samples: [] }
    }
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const next = { x: e.clientX, y: e.clientY }
      pointers.set(e.pointerId, next)
      if (pointers.size === 2 && pinch) {
        const sNow = pinchToS(pinch.s0, pinch.d0, Math.max(1, dist()))
        controller.pinch(sNow)
        pinch.samples.push({ t: performance.now(), s: sNow })
        if (pinch.samples.length > 12) pinch.samples.shift()
      } else if (pointers.size === 1) {
        controller.drag(next.x - prev.x, next.y - prev.y, el.clientHeight)
      }
    }
    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return
      if (pinch && pointers.size < 2) {
        controller.pinchEnd(sampleVelocity(pinch.samples))
        pinch = null
      }
    }
    // Wheel anywhere on the world zooms (over the readout and the buttons too).
    const wheelEl = root.current ?? el
    wheelEl.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    return () => {
      wheelEl.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
    }
  }, [controller, interact])

  // Keyboard: +/− zoom, arrows orbit, Home back to the person. Capture phase so the
  // shell's ArrowDown "next world" never sees an arrow we used, but only when the stage owns
  // the key (the shared rule: no open panel or dialog, no focused control, no scrollable
  // ancestor, no IME composition).
  useEffect(() => {
    const map: Record<string, keyof Controller['keys']> = {
      '+': 'zoomIn',
      '=': 'zoomIn',
      '-': 'zoomOut',
      _: 'zoomOut',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
    }
    const owns = (e: KeyboardEvent) => {
      const shellStage = stage.current?.closest('.experience-stage') ?? stage.current
      // '+' and '_' need Shift on most layouts; the shared helper refuses any Shift chord,
      // so judge those two keys as if Shift were up (everything else unchanged).
      const ev = e.shiftKey && (e.key === '+' || e.key === '_')
        ? ({ type: e.type, key: e.key, defaultPrevented: e.defaultPrevented, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: false, isComposing: e.isComposing, repeat: e.repeat, composedPath: () => e.composedPath() } as unknown as KeyboardEvent)
        : e
      return ownsExperienceStageInput(shellStage, ev)
    }
    const down = (e: KeyboardEvent) => {
      const k = map[e.key]
      // Auto-repeat of a key we already hold: keep it from scrolling or reaching the shell.
      if (e.repeat && k && controller.keys[k]) {
        e.preventDefault()
        return
      }
      if (!(k || e.key === 'Home') || !owns(e)) return
      if (k) {
        e.preventDefault()
        interact()
        controller.inputs++
        controller.keys[k] = true
      } else if (e.key === 'Home') {
        e.preventDefault()
        interact()
        controller.flyTo(controller.personS)
      }
    }
    const up = (e: KeyboardEvent) => {
      const k = map[e.key]
      if (k) controller.keys[k] = false
    }
    const blur = () => {
      for (const k of Object.keys(controller.keys) as (keyof Controller['keys'])[]) controller.keys[k] = false
    }
    window.addEventListener('keydown', down, { capture: true })
    window.addEventListener('keyup', up, { capture: true })
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down, { capture: true })
      window.removeEventListener('keyup', up, { capture: true })
      window.removeEventListener('blur', blur)
    }
  }, [controller, interact])

  const playing = hud?.playing ?? controller.playing
  const tilted = !!hud && (Math.abs(hud.yaw) > 1e-3 || Math.abs(hud.pitch) > 1e-3)

  return (
    <div ref={root} className="soe-world" data-ready={hud ? 'true' : 'false'} data-s={s.toFixed(3)}>
      <div ref={stage} className="soe-stage" aria-label={tx('沿一条轴连续缩放的场景：滚轮或双指缩放，拖动旋转')}>
        {assetsReady && (
          <SpikeCanvas
            controller={controller}
            debug={debug}
            probe={probe}
            rings={rings}
            mobile={mobile}
            maxDpr={maxDpr}
            labels={showHud ? labelsRef : undefined}
            locale={locale}
            onHud={setHud}
            captureRef={captureRef}
          />
        )}
      </div>
      {showHud ? <div ref={labelsRef} className="soe-labels" aria-hidden="true" /> : null}

      {showHud ? (
        <>
          <div className="soe-readout" aria-live="off">
            <div className="soe-readout-row">
              <span className="soe-caption">{tx('画面高度')}</span>
              <span className="soe-power">
                {pow.mantissa}
                <sup>{pow.exponent}</sup>
                <small> m</small>
              </span>
              <span className="soe-human">{humanLength(field, locale)}</span>
            </div>
            <div className="soe-object">
              <b>{label}</b>
              {note ? <small>{note}</small> : null}
            </div>
            <div className="soe-track" aria-hidden="true">
              <i style={{ left: `${((s - SPIKE_S_MIN) / (SPIKE_S_MAX - SPIKE_S_MIN)) * 100}%` }} />
            </div>
          </div>

          <div className="soe-tools">
            <button type="button" aria-pressed={playing} onClick={() => (interact(), playing ? controller.stop() : controller.play())}>
              {playing ? tx('暂停') : tx('自动缩放')}
            </button>
            <button type="button" onClick={() => (interact(), controller.flyTo(controller.personS))}>
              {tx('回到人')}
            </button>
            <button type="button" disabled={!tilted} onClick={() => (interact(), controller.resetView())}>
              {tx('复位视角')}
            </button>
            <button
              type="button"
              aria-pressed={fast}
              title={tx('自动缩放的速度：每个数量级约 5 秒，或快三倍')}
              onClick={() => {
                interact()
                const next = !fast
                setFast(next)
                controller.setSpeed(next ? TOUR_SPEED_FAST : TOUR_SPEED)
              }}
            >
              {fast ? tx('快速 ×3') : tx('常速')}
            </button>
          </div>

          <p className="soe-badge">{tx('制作中 · 标“示意”的部分为示意')}</p>
        </>
      ) : null}

      {debug !== 'none' || probe ? (
        <pre className="soe-debug">
          {`dbg ${debug}${probe ? ' · probe' : ''}\ns ${s.toFixed(3)}  anchor ${hud?.anchor ?? ''}\nslices ${hud?.slices ?? 0}  draws ${hud?.draws ?? 0}  calls ${hud?.calls ?? 0}  tris ${hud?.triangles ?? 0}\nsink ${hud?.sink.active ? hud.sink.layers.map((l, i) => `L${i} ${l.blurPx.toFixed(0)}px α ${l.alpha.toFixed(2)}`).join("  ") : 'off'}\n${(hud?.overLimit ?? []).map((o) => `over k (drawn): ${o.id} ${Number.isFinite(o.kEff) ? Math.round(o.kEff) : 'tiles'}`).join('\n')}`}
        </pre>
      ) : null}
    </div>
  )
}
