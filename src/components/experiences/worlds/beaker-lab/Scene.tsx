import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { cancelWorldFrame, isWorldPaused, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { createGlass, createSound } from './glass'
import { createMicro } from './micro'
import { attachInput } from './input'
import { frameBudget, frameFor, upright, type Viewport } from './layout'
import type { LabFrame, Quality } from './frame'
import type { Reactor } from './atlas-runner'
import { drawReaction } from './micro/atlas'
import type { Runner } from './runner'

type Props = { lab: Runner | Reactor; label: string; locale: 'zh' | 'en'; onSize: (next: Viewport) => void; onUpdate: () => void }

function initialQuality(): Quality {
  const url = new URLSearchParams(location.search)
  const forced = url.get('qa') === '1' && url.get('quality')
  if (forced === 'low' || forced === 'high') return forced
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  return memory <= 3 || navigator.hardwareConcurrency <= 3 ? 'low' : 'high'
}

export function Scene({ lab, locale, label, onSize, onUpdate }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const reduced = useWorldReducedMotion(), { muted } = useSiteBgm()
  const [failed, setFailed] = useState(false)
  const sync = useRef<() => void>(() => {})
  const latest = useRef({ muted, reduced, locale })
  latest.current = { muted, reduced, locale }
  useShareCapture(useCallback(() => canvas.current?.toDataURL('image/jpeg', .92) ?? null, []))

  useLayoutEffect(() => {
    const target = canvas.current!
    const ctx = target.getContext('2d', { alpha: false })
    if (!ctx) { setFailed(true); return }
    const glass = createGlass(), micro = createMicro(), sound = createSound()
    let alive = true, unlocked = false, sleeping = false
    let size: Viewport, frame: LabFrame
    let pairKey = '', pairTitle = 0
    let job = 0, last = 0, lastPaint = 0, quality = initialQuality()
    let nextPaint = true, drawing = false, wasMoving = false
    const budget = frameBudget()
    let lighter = false
    const shell = target.closest('.experience-page')
    const silent = () => latest.current.muted || sleeping || document.hidden || isWorldPaused()
    const wake = () => {
      if (!alive || sleeping || job || document.hidden || isWorldPaused()) return
      job = requestWorldFrame(loop)
    }
    const request = () => { nextPaint = true; wake() }
    const unlock = () => {
      if (!silent()) {
        unlocked = true
        sound.mute(false)
        sound.unlock()
      }
    }
    const mute = () => {
      sound.mute(silent())
      if (unlocked && !silent()) sound.unlock()
    }
    lab.sound = event => { if (!silent()) sound.play(event) }
    lab.notify = () => {
      if (!alive) return
      onUpdate()
      if (!drawing) request()
    }
    const resize = () => {
      const width = target.clientWidth, height = target.clientHeight
      if (!width || !height) return
      const clean = shell?.getAttribute('data-overlays-hidden') === 'true' && shell.getAttribute('data-guide-autoplay') !== 'true'
      // Cap the backing store independently of CSS pixels. Large phones can exceed four million pixels.
      const dpr = Math.min(devicePixelRatio || 1, quality === 'low' ? 1.15 : 2.4,
        Math.sqrt((quality === 'low' ? 1_350_000 : 4_100_000) / (width * height)))
      const w = Math.round(width * dpr), h = Math.round(height * dpr)
      if (target.width !== w) target.width = w
      if (target.height !== h) target.height = h
      const box = target.getBoundingClientRect()
      const anchor = (selector: string, side: 'top' | 'bottom') => {
        const rect = target.parentElement?.querySelector<HTMLElement>(selector)?.getBoundingClientRect()
        return rect?.height ? rect[side] - box.top : undefined
      }
      const sourceButton = Array.from(shell?.querySelectorAll<HTMLElement>('.experience-sources-button') ?? [])
        .map(el => el.getBoundingClientRect()).find(rect => rect.width > 0)
      const cardTop = anchor('.wk-card', 'top')
      let titleBottom = anchor('.wk-title','bottom')
      // The frozen reference has a shorter caption. Reuse the same camera
      // on both sides of the switch, including after opening a fact sheet.
      const key = !('reactionId' in lab) && lab.bench.B && upright(width, height)
        ? [width, height, latest.current.locale, lab.bench.mode, lab.state.focus, lab.bench.comparison].join('/') : ''
      if (pairKey !== key) { pairKey = key; pairTitle = 0 }
      if (key && !cardTop && !clean && !lab.state.lens.open && titleBottom) {
        if (!pairTitle && lab.frozen) {
          // A direct link may open on B, before A has ever been measured.
          const focus = 'reactionId' in lab ? null : lab.state.focus
          pairTitle = !focus ? 0 : height <= 710 ? 248 :
            focus === 'dilute' ? 345 : focus === 'balance' ? 309 : 319
        }
        pairTitle = Math.max(pairTitle, titleBottom)
        titleBottom = pairTitle
      }
      size = { width, height, dpr, quality, locale: latest.current.locale, clean,
        toolbarLeft: sourceButton ? sourceButton.left - box.left : undefined,
        cardTop, titleBottom,
        lowerEdge: anchor('.wk-tools','top') }
      target.dataset.quality = quality
      onSize(size)
      request()
    }
    function paint(activeTime = 0) {
      if (!size) return
      if (lighter) {
        // Resizing clears a canvas. Repaint it in this very same callback.
        lighter = false
        quality = 'low'
        resize()
      }
      frame = 'reactionId' in lab ? lab.frame(size) : frameFor(lab, size)
      ctx!.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      const t = performance.now()
      if (frame.lens.zoom < .92) glass.draw(ctx!, frame)
      if (frame.lens.zoom > 0) {
        if (frame.active.reaction) {
          const { center, radius, zoom } = frame.lens
          const bg = ctx!.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius * 1.8)
          bg.addColorStop(0, '#123e56')
          bg.addColorStop(.53, '#09243b')
          bg.addColorStop(1, '#020813')
          ctx!.save()
          ctx!.globalAlpha = Math.min(1, zoom / .9)
          ctx!.fillStyle = bg
          ctx!.fillRect(0, 0, frame.width, frame.height)
          ctx!.translate(center.x, center.y)
          ctx!.scale(.64 + zoom * .36, .64 + zoom * .36)
          ctx!.translate(-center.x, -center.y)
          drawReaction(ctx!, frame)
          ctx!.restore()
        } else micro.draw(ctx!, frame)
      }
      if (quality === 'high' && activeTime) lighter = budget.sample(activeTime, performance.now() - t)
    }
    function loop(now: number) {
      job = 0
      if (!alive || sleeping || document.hidden || isWorldPaused() || !size) return
      const dt = last ? Math.min(.1, Math.max(0, (now - last) / 1000)) : 0
      last = now
      drawing = true
      lab.tick(dt)
      drawing = false
      const s = lab.state
      const lensMotion = s.lens.zoom !== Number(s.lens.open) || (s.lens.open && s.lens.playing)
      const idle = lab.quiet
      const moving = lensMotion || (!s.paused && !(lab.reduced && idle))
      const active = moving && (lensMotion || !idle)
      if (!active) budget.reset()
      const interval = quality === 'low' || (idle && !lensMotion) ? 30 : 14
      if (nextPaint || (!moving && wasMoving) || (moving && now - lastPaint >= interval)) {
        lastPaint = now
        nextPaint = false
        paint(active ? now : 0)
      }
      wasMoving = moving
      if (moving || lab.message) wake()
      else last = 0
    }
    const sleep = () => {
      sleeping = true
      budget.reset()
      if (job) cancelWorldFrame(job)
      job = 0
      last = 0
      sound.mute(true)
      if (lab.flowing) lab.stopFlow()
    }
    const resume = () => { sleeping = false; last = 0; mute(); request() }
    const visibility = () => { if (document.hidden) sleep(); else resume() }
    const unsubscribe = subscribeWorldPlayback({ onPause: sleep, onResume: resume })
    const observer = new ResizeObserver(resize)
    const measure = () => {
      observer.disconnect()
      observer.observe(target)
      target.parentElement?.querySelectorAll('.wk-card,.wk-title,.wk-tools').forEach(node => observer.observe(node))
      resize()
    }
    const panels = new MutationObserver(measure)
    if (target.parentElement) panels.observe(target.parentElement, { childList: true })
    measure()
    const chrome = new MutationObserver(resize)
    if (shell) chrome.observe(shell, { attributes: true, attributeFilter: ['data-overlays-hidden', 'data-guide-autoplay'] })
    const abort = new AbortController()
    const opts = { signal: abort.signal, capture: true }
    window.addEventListener('pointerdown', unlock, opts)
    window.addEventListener('pointerup', unlock, opts)
    window.addEventListener('keydown', unlock, opts)
    window.addEventListener('pageshow', resume, opts)
    window.addEventListener('pagehide', sleep, opts)
    document.addEventListener('visibilitychange', visibility, opts)
    sync.current = () => {
      lab.reduced = latest.current.reduced
      mute()
      resize()
    }
    sync.current()
    paint()
    const detach = attachInput(target, lab, () => frame, request)
    return () => {
      alive = false
      sync.current = () => {}
      lab.notify = () => {}
      lab.sound = () => {}
      sleep()
      unsubscribe()
      detach()
      observer.disconnect()
      panels.disconnect()
      chrome.disconnect()
      abort.abort()
      glass.dispose()
      micro.dispose()
      sound.dispose()
    }
  }, [lab, onSize, onUpdate])

  useLayoutEffect(() => { sync.current() }, [muted, reduced, locale])

  return <canvas ref={canvas} className="bl-stage" role="img" aria-label={label} data-error={failed || undefined} />
}
