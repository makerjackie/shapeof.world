/**
 * Default world-music bed.
 *
 * This is not a site-wide loop. It plays only while a world without its own
 * music is open. Entering a world that owns sound, or leaving explore,
 * yields the channel. The shell also suspends output while muted.
 * Unmuting continues mid-track without a restart.
 */

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'

import { createSafeStorage, type SafeStorage } from './storage'

export const SITE_BGM_SRC = '/assets/audio/hidden-shapes.mp3'
export const SITE_BGM_MUTE_KEY = 'oneworld.site-bgm.muted.v1'
/** Quiet enough to sit under narration and world SFX without competing. */
export const SITE_BGM_VOLUME = 0.28
const SOUNDTRACK_START_TIMEOUT_MS = 8_000
/** One piece gives way to the next this quickly. A wave that breaks off is heard as a knock. */
const GIVE_WAY_MS = 120

export type SiteBgmController = {
  isMuted: () => boolean
  isActive: () => boolean
  setMuted: (muted: boolean) => void
  toggleMuted: () => boolean
  /** Begin (or resume) the default bed for a world that has no music of its own. */
  requestPlay: (src?: string) => void
  /** Stop the default bed so a world or a non-world page can own the sound. */
  yieldPlayback: () => void
  subscribe: (listener: () => void) => () => void
  /** Test / teardown only. */
  dispose: () => void
}

type SiteBgmOptions = {
  storage?: SafeStorage
  createAudio?: () => HTMLAudioElement
  documentRef?: Document
}

function defaultCreateAudio(): HTMLAudioElement {
  const audio = new Audio()
  audio.loop = true
  audio.preload = 'auto'
  audio.crossOrigin = 'anonymous'
  return audio
}

export function createSiteBgmController(options: SiteBgmOptions = {}): SiteBgmController {
  const storage = options.storage ?? createSafeStorage(() => {
    if (typeof window === 'undefined') return
    return window.localStorage
  })
  const createAudio = options.createAudio ?? defaultCreateAudio
  const documentRef = options.documentRef

  let muted = storage.get(SITE_BGM_MUTE_KEY) === '1'
  let active = false
  let audio: HTMLAudioElement | null = null
  let disposed = false
  let gestureBound = false
  let visibilityDocument: Document | null = null
  let startupTimer: ReturnType<typeof setTimeout> | null = null
  let givingWay: ReturnType<typeof setInterval> | null = null
  const listeners = new Set<() => void>()

  function notify() {
    for (const listener of listeners) listener()
  }

  function clearStartupTimer() {
    if (startupTimer === null) return
    clearTimeout(startupTimer)
    startupTimer = null
  }

  function stopGivingWay() {
    if (givingWay === null) return
    clearInterval(givingWay)
    givingWay = null
  }

  /** What plays now fades before `then`; silence has nothing to fade. */
  function giveWay(el: HTMLAudioElement, then: () => void) {
    stopGivingWay()
    if (el.paused || el.muted || !(el.readyState > 0)) { then(); return }
    const steps = 8, from = el.volume
    let step = 0
    givingWay = setInterval(() => {
      if (disposed || audio !== el) { stopGivingWay(); return }
      el.volume = Math.max(0, from * (1 - ++step / steps))
      if (step < steps) return
      stopGivingWay()
      then()
    }, GIVE_WAY_MS / steps)
  }

  /** A missing or undecodable theme must not silence the entire visit. */
  function useBundledTrack(el: HTMLAudioElement) {
    if (disposed || !active || audio !== el || el.src.endsWith(SITE_BGM_SRC)) return false
    clearStartupTimer()
    el.src = SITE_BGM_SRC
    el.load?.()
    bindGestureUnlock()
    void tryPlay()
    return true
  }

  function handleMediaError() {
    const el = audio
    if (!el?.error || el.error.code === 1) return // MEDIA_ERR_ABORTED
    if (el.currentSrc && el.currentSrc !== el.src) return
    useBundledTrack(el)
  }

  function watchStartup(el: HTMLAudioElement, src: string) {
    clearStartupTimer()
    if (src === SITE_BGM_SRC) return
    startupTimer = setTimeout(() => {
      startupTimer = null
      if (disposed || !active || audio !== el || el.readyState > 0) return
      if (el.src !== src && !el.src.endsWith(src)) return
      // The remote stream can return headers without delivering playable data.
      // Use the bundled soundtrack so the world does not remain silent.
      useBundledTrack(el)
    }, SOUNDTRACK_START_TIMEOUT_MS)
  }

  function ensureAudio(): HTMLAudioElement | null {
    if (disposed) return null
    if (typeof window === 'undefined' && !options.createAudio) return null
    if (audio) return audio
    audio = createAudio()
    audio.addEventListener?.('stalled', handleStalled)
    audio.addEventListener?.('error', handleMediaError)
    audio.loop = true
    audio.volume = SITE_BGM_VOLUME
    audio.muted = muted
    bindVisibility()
    return audio
  }

  function bindVisibility() {
    if (visibilityDocument) return
    const doc = documentRef ?? (typeof document !== 'undefined' ? document : undefined)
    if (!doc) return
    visibilityDocument = doc
    doc.addEventListener('visibilitychange', handleVisibility)
  }

  function isDocumentHidden() {
    return visibilityDocument?.visibilityState === 'hidden'
  }

  function handleVisibility() {
    if (!audio || !active) return
    if (isDocumentHidden()) {
      audio.pause()
      return
    }
    void tryPlay()
  }

  function unbindGesture() {
    if (!gestureBound || typeof window === 'undefined') return
    window.removeEventListener('pointerdown', unlockFromGesture, true)
    window.removeEventListener('keydown', unlockFromGesture, true)
    gestureBound = false
  }

  function unlockFromGesture() {
    unbindGesture()
    // A play() promise can stay pending while the first media request stalls.
    // Restart loading inside the gesture so the pending request cannot strand
    // an apparently unmuted world with no audible soundtrack.
    if (audio?.readyState === 0) audio.load?.()
    void tryPlay()
  }

  function handleStalled() {
    if (active && audio?.readyState === 0) bindGestureUnlock()
  }

  function bindGestureUnlock() {
    if (gestureBound || typeof window === 'undefined') return
    gestureBound = true
    window.addEventListener('pointerdown', unlockFromGesture, true)
    window.addEventListener('keydown', unlockFromGesture, true)
  }

  async function tryPlay() {
    const el = ensureAudio()
    if (!el || !active || isDocumentHidden()) return
    el.muted = muted
    el.volume = SITE_BGM_VOLUME
    if (!el.paused) {
      if (el.readyState > 0) unbindGesture()
      return
    }
    // Requests for different worlds reuse this element. An old promise
    // settling late must not replace the newer world's music or its unlock.
    const requested = el.src
    try {
      await el.play()
      if (disposed || audio !== el || !active || isDocumentHidden()) {
        el.pause()
        return
      }
      if (requested === el.src) unbindGesture()
    } catch (error) {
      if (disposed || audio !== el || !active || requested !== el.src) return
      const name = typeof error === 'object' && error !== null && 'name' in error ? error.name : undefined
      if (name === 'NotAllowedError') {
        bindGestureUnlock()
      } else if (name !== 'AbortError') {
        if (useBundledTrack(el)) return
        // The local track also failed. Repeated clicks cannot fix its codec.
        unbindGesture()
        console.warn('World music playback failed', error)
      }
    }
  }

  return {
    isMuted: () => muted,
    isActive: () => active,
    setMuted(next) {
      if (muted === next) return
      muted = next
      storage.set(SITE_BGM_MUTE_KEY, next ? '1' : '0')
      if (audio) {
        audio.muted = muted
        audio.volume = SITE_BGM_VOLUME
      }
      notify()
    },
    toggleMuted() {
      muted = !muted
      storage.set(SITE_BGM_MUTE_KEY, muted ? '1' : '0')
      if (audio) {
        audio.muted = muted
        audio.volume = SITE_BGM_VOLUME
      }
      notify()
      return muted
    },
    requestPlay(src = SITE_BGM_SRC) {
      if (disposed) return
      active = true
      const el = ensureAudio()
      if (!el) { notify(); return }
      const begin = () => {
        watchStartup(el, src)
        // Keep a gesture fallback while the initial play promise is pending.
        // Some browsers stall before they can reject autoplay or decode media.
        bindGestureUnlock()
        void tryPlay()
      }
      if (el.src !== src && !el.src.endsWith(src)) {
        giveWay(el, () => {
          el.src = src
          el.loop = true
          begin()
        })
      } else {
        // The piece that was about to give way is wanted after all.
        if (givingWay !== null) { stopGivingWay(); el.volume = SITE_BGM_VOLUME }
        begin()
      }
      notify()
    },
    yieldPlayback() {
      if (!active && (!audio || audio.paused)) return
      active = false
      stopGivingWay()
      clearStartupTimer()
      unbindGesture()
      audio?.pause()
      notify()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    dispose() {
      disposed = true
      clearStartupTimer()
      stopGivingWay()
      unbindGesture()
      visibilityDocument?.removeEventListener('visibilitychange', handleVisibility)
      visibilityDocument = null
      listeners.clear()
      if (audio) {
        audio.removeEventListener?.('stalled', handleStalled)
        audio.removeEventListener?.('error', handleMediaError)
        audio.pause()
        audio.src = ''
        audio = null
      }
      active = false
    },
  }
}

let sharedController: SiteBgmController | null = null

export function getSiteBgmController(): SiteBgmController {
  if (!sharedController) sharedController = createSiteBgmController()
  return sharedController
}

/** Reset the shared singleton — tests only. */
export function resetSiteBgmControllerForTests() {
  sharedController?.dispose()
  sharedController = null
}

/**
 * Every world shares one speaker button, in the shell's bar or in the app's. `begin` runs while the visitor's finger
 * is still on it, the only moment a browser lets a world start its own clock.
 */
export function useSoundTurnedOn(begin: () => void) {
  const latest = useRef(begin)
  latest.current = begin
  useEffect(() => {
    const controller = getSiteBgmController()
    let was = controller.isMuted()
    return controller.subscribe(() => {
      const muted = controller.isMuted(), turnedOn = was && !muted
      was = muted
      if (turnedOn) latest.current()
    })
  }, [])
}

export function useSiteBgm() {
  const controller = getSiteBgmController()
  const muted = useSyncExternalStore(
    controller.subscribe,
    controller.isMuted,
    () => true,
  )
  const active = useSyncExternalStore(
    controller.subscribe,
    controller.isActive,
    () => false,
  )
  const setMuted = useCallback((next: boolean) => {
    controller.setMuted(next)
  }, [controller])
  const toggleMuted = useCallback(() => controller.toggleMuted(), [controller])
  const requestPlay = useCallback(() => {
    controller.requestPlay()
  }, [controller])
  const yieldPlayback = useCallback(() => {
    controller.yieldPlayback()
  }, [controller])

  return { muted, active, setMuted, toggleMuted, requestPlay, yieldPlayback }
}
