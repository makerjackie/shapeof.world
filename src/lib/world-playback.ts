export type WorldPlaybackListener = {
  onPause?: () => void
  onResume?: () => void
}

export type WorldPlaybackHost = {
  requestAnimationFrame: (callback: FrameRequestCallback) => number
  cancelAnimationFrame: (handle: number) => void
  AudioContext?: typeof AudioContext
  Audio?: typeof Audio
  dispatchEvent?: (event: Event) => boolean
  HTMLAudioElement?: typeof HTMLAudioElement
}

type PendingFrame = {
  callback: FrameRequestCallback
  nativeId: number | null
}

type AudioTransition = {
  target: 'running' | 'suspended'
  promise: Promise<void>
}

const pauseListeners = new Set<() => void>()
const resumeListeners = new Set<() => void>()
const pendingFrames = new Map<number, PendingFrame>()
const trackedAudioContexts = new Set<{ synchronizePlayback: () => Promise<void>; shutDoor: () => void }>()
const trackedMedia = new Set<WeakRef<HTMLMediaElement>>()
const collectedMedia = new FinalizationRegistry<WeakRef<HTMLMediaElement>>((reference) => {
  trackedMedia.delete(reference)
})
let mediaPlayback = new WeakMap<HTMLMediaElement, { suspend: () => void; resume: () => void }>()

/** Every world's sound leaves through one door, a gain in front of the loudspeaker (GuardedAudioContext). A wave that
 * breaks off ends with a knock, so before a world is paused, muted or left its door is shut, in this many seconds.
 * What the world itself stops, turns down or takes apart meanwhile waits until nobody can hear it any more. */
const SHUTTING = .12, OPENING = .03
/** A little later than that: the audio thread is ahead of the page's clock, never behind it by more than this. */
const SHUT_MS = 1000 * SHUTTING + 20
const waiting = new WeakMap<BaseAudioContext, (() => void)[]>()
const gainOf = new WeakMap<AudioParam, BaseAudioContext>()

/** A world is being left: shut every door first, then let it clear up as it always did. */
export function leaveWorldAudio() {
  for (const context of trackedAudioContexts) context.shutDoor()
}

/** While its door is shutting, a context keeps what is done to its nodes for afterwards. */
function installPatience() {
  if (typeof AudioNode === 'undefined' || typeof AudioParam === 'undefined' || typeof AudioScheduledSourceNode === 'undefined') return () => {}
  const undo: (() => void)[] = []
  const later = <T extends object>(on: T, name: keyof T & string, contextOf: (one: never) => BaseAudioContext | undefined) => {
    const own = Object.getOwnPropertyDescriptor(on, name)
    if (typeof own?.value !== 'function') return
    const run = own.value as (...all: unknown[]) => unknown
    Object.defineProperty(on, name, { ...own, value: function patient(this: unknown, ...all: unknown[]) {
      const context = contextOf(this as never), list = context && waiting.get(context)
      if (!list) return run.apply(this, all)
      list.push(() => { try { run.apply(this, all) } catch { /* It has ended by itself meanwhile. */ } })
      return name === 'stop' || name === 'disconnect' ? undefined : this
    } })
    undo.push(() => Object.defineProperty(on, name, own))
  }
  const node = (one: AudioNode) => one.context, param = (one: AudioParam) => gainOf.get(one)
  later(AudioScheduledSourceNode.prototype, 'stop', node)
  later(AudioNode.prototype, 'disconnect', node)
  for (const name of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'] as const) later(AudioParam.prototype, name, param)
  const value = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value')
  if (value?.set && value.configurable) {
    Object.defineProperty(AudioParam.prototype, 'value', { ...value, set(this: AudioParam, next: number) {
      const context = gainOf.get(this), list = context && waiting.get(context)
      if (list) list.push(() => value.set!.call(this, next))
      else value.set!.call(this, next)
    } })
    undo.push(() => Object.defineProperty(AudioParam.prototype, 'value', value))
  }
  return () => undo.forEach((one) => one())
}

let paused = false
let muted = false
const audioHolds = new Set<symbol>()
const localGates = new WeakMap<AudioContext, { muted: boolean; set: (value: boolean) => void }>()
let nextFrameId = 1
let nativeRequestAnimationFrame: WorldPlaybackHost['requestAnimationFrame'] | null = null
let nativeCancelAnimationFrame: WorldPlaybackHost['cancelAnimationFrame'] | null = null
let installedHost: WorldPlaybackHost | null = null
let restoreHost: (() => void) | null = null

function defaultHost(): WorldPlaybackHost | null {
  if (typeof globalThis.requestAnimationFrame !== 'function') return null
  return globalThis as unknown as WorldPlaybackHost
}

function activeHost(): WorldPlaybackHost {
  const host = installedHost ?? defaultHost()
  if (!host) {
    throw new Error('World playback has no animation-frame host')
  }
  return host
}

function ensureInstalled() {
  if (installedHost || nativeRequestAnimationFrame) return
  const host = defaultHost()
  if (host) installWorldPlaybackGuards(host)
}

function nativeRaf(): WorldPlaybackHost['requestAnimationFrame'] {
  ensureInstalled()
  if (nativeRequestAnimationFrame) return nativeRequestAnimationFrame
  const host = defaultHost()
  if (!host) {
    throw new Error('World playback has no animation-frame host')
  }
  return host.requestAnimationFrame.bind(host)
}

function nativeCancel(): WorldPlaybackHost['cancelAnimationFrame'] {
  if (nativeCancelAnimationFrame) return nativeCancelAnimationFrame
  const host = defaultHost()
  if (!host) return () => {}
  return host.cancelAnimationFrame.bind(host)
}

function arm(id: number) {
  const entry = pendingFrames.get(id)
  if (!entry || paused) return
  entry.nativeId = nativeRaf()((time) => {
    const current = pendingFrames.get(id)
    if (!current) return
    pendingFrames.delete(id)
    if (paused) {
      pendingFrames.set(id, { callback: current.callback, nativeId: null })
      return
    }
    current.callback(time)
  })
}

function dispatchWindowEvent(type: string) {
  const host = installedHost ?? defaultHost()
  if (typeof host?.dispatchEvent === 'function' && typeof Event === 'function') {
    host.dispatchEvent(new Event(type))
  }
}

export function isWorldAudioBlocked(): boolean {
  return paused || muted || audioHolds.size > 0
}

// A suspended Web Audio clock also freezes scheduled one-shots. Cancel
// those immediately so they cannot play on return from a pause or pagehide.
const audioListeners = new Set<(blocked: boolean) => void>()
export function subscribeWorldAudio(listener: (blocked: boolean) => void) {
  audioListeners.add(listener)
  listener(isWorldAudioBlocked())
  return () => { audioListeners.delete(listener) }
}

function synchronizeAudio() {
  // The doors first: listeners stop their voices, and nobody may hear them break off.
  for (const context of trackedAudioContexts) {
    void context.synchronizePlayback().catch(() => {})
  }
  for (const listener of audioListeners) listener(isWorldAudioBlocked())
  for (const reference of trackedMedia) {
    const media = reference.deref()
    if (!media) {
      trackedMedia.delete(reference)
      continue
    }
    const playback = mediaPlayback.get(media)
    if (isWorldAudioBlocked()) playback?.suspend()
    else playback?.resume()
  }
}

export function isWorldPaused(): boolean {
  return paused
}

export function isWorldAudioMuted(): boolean {
  return muted
}

export function setWorldAudioMuted(next: boolean): void {
  if (muted === next) return
  muted = next
  synchronizeAudio()
}

/**
 * For players whose transport uses the audio clock, mute the output without
 * freezing that clock. Hiding the page or pausing still suspends the context.
 * The gate must silence all voices, including those scheduled in advance.
 */
export function bindWorldMuteGate(context: AudioContext, set: (value: boolean) => void) {
  localGates.set(context, { muted, set })
  set(muted)
  if (muted) synchronizeAudio()
}

/** A local transport and pagehide can overlap. Neither should stop animation
 * frames, undo the visitor's mute or wake a context still held by the other. */
export function holdWorldAudio() {
  const token = Symbol()
  audioHolds.add(token)
  if (audioHolds.size === 1) synchronizeAudio()
  return () => {
    if (audioHolds.delete(token) && audioHolds.size === 0) synchronizeAudio()
  }
}

export function bindWorldAudio(
  page: EventTarget,
  settings: { isMuted(): boolean; subscribe(listener: () => void): () => void },
) {
  let release: (() => void) | undefined
  const hide = () => { release ??= holdWorldAudio() }
  const show = () => { release?.(); release = undefined }
  const sync = () => setWorldAudioMuted(settings.isMuted())
  const unsubscribe = settings.subscribe(sync)
  sync()
  page.addEventListener('pagehide', hide)
  page.addEventListener('pageshow', show)
  return () => {
    unsubscribe()
    page.removeEventListener('pagehide', hide)
    page.removeEventListener('pageshow', show)
    show()
    setWorldAudioMuted(false)
  }
}

export function requestWorldFrame(callback: FrameRequestCallback): number {
  ensureInstalled()
  const id = nextFrameId
  nextFrameId += 1
  pendingFrames.set(id, { callback, nativeId: null })
  if (!paused) arm(id)
  return id
}

export function cancelWorldFrame(handle: number): void {
  const entry = pendingFrames.get(handle)
  if (!entry) return
  if (entry.nativeId != null) nativeCancel()(entry.nativeId)
  pendingFrames.delete(handle)
}

export function subscribeWorldPlayback(listener: WorldPlaybackListener): () => void {
  const onPause = listener.onPause
  const onResume = listener.onResume
  if (onPause) pauseListeners.add(onPause)
  if (onResume) resumeListeners.add(onResume)
  return () => {
    if (onPause) pauseListeners.delete(onPause)
    if (onResume) resumeListeners.delete(onResume)
  }
}

export function setWorldPaused(next: boolean): void {
  ensureInstalled()
  if (paused === next) return
  paused = next
  if (next) {
    for (const entry of pendingFrames.values()) {
      if (entry.nativeId != null) {
        nativeCancel()(entry.nativeId)
        entry.nativeId = null
      }
    }
    synchronizeAudio()
    for (const listener of pauseListeners) listener()
    dispatchWindowEvent('shapeofworld:pause')
    return
  }
  synchronizeAudio()
  for (const listener of resumeListeners) listener()
  dispatchWindowEvent('shapeofworld:resume')
  for (const id of pendingFrames.keys()) arm(id)
}

function installAudioContextGuard(host: WorldPlaybackHost) {
  const NativeAudioContext = host.AudioContext
  if (!NativeAudioContext) return () => {}
  const restorePatience = installPatience()
  class GuardedAudioContext extends NativeAudioContext {
    #wantsPlayback: boolean
    #blocked = false
    #closing = false
    #transition: AudioTransition | null = null
    #door: GainNode | undefined
    #shutting: Promise<void> | undefined
    /** Known to be silent. `state` says "suspended" for a while after the first sound has left the loudspeaker. */
    #asleep = false

    constructor(options?: AudioContextOptions) {
      super(options)
      if (typeof super.createGain === 'function') {
        const door = this.#door = super.createGain()
        door.connect(super.destination)
        // The type says a loudspeaker; worlds only ever connect to it.
        Object.defineProperty(this, 'destination', { configurable: true, enumerable: true, get: () => door })
      }
      this.#wantsPlayback = this.state === 'running'
      trackedAudioContexts.add(this)
      // Some engines unlock a newly created context on the next gesture even
      // if it was already suspended when the mute arrived.
      this.addEventListener?.('statechange', () => {
        if (this.#blocked && this.state === 'running') void this.#reconcile().catch(() => {})
      })
      void this.synchronizePlayback().catch(() => {})
    }

    override createGain(): GainNode {
      const node = super.createGain()
      gainOf.set(node.gain, this)
      return node
    }

    #swing(open: boolean) {
      if (!this.#door) return
      const { gain } = this.#door, now = this.currentTime, from = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(from, now)
      gain.linearRampToValueAtTime(open ? 1 : 0, now + (open ? OPENING : SHUTTING))
    }

    /** Resolves when nothing can be heard. Without a sound, or without a door, that is at once. */
    #shut(): Promise<void> | undefined {
      if (this.#shutting) return this.#shutting
      if (!this.#door || this.#asleep || (this.state !== 'running' && !(this.currentTime > 0) && !this.#wantsPlayback)) return undefined
      this.#swing(false)
      const list: (() => void)[] = []
      waiting.set(this, list)
      return this.#shutting = new Promise((over) => {
        setTimeout(() => {
          waiting.delete(this)
          this.#shutting = undefined
          for (const one of list) one()
          over()
        }, SHUT_MS)
      })
    }

    /** Whoever leaves a world may keep its clock for the next one. Then the door opens again. */
    shutDoor() {
      void this.#shut()?.then(() => { if (!this.#closing && !this.#blocked && !this.#transition) this.#swing(true) })
    }

    synchronizePlayback(): Promise<void> {
      const gate = localGates.get(this)
      if (gate && gate.muted !== muted) {
        gate.muted = muted
        // Its clock goes on, so the door only covers the moment in which the world itself goes quiet.
        if (muted) this.shutDoor()
        gate.set(muted)
      }
      const nextBlocked = gate ? paused || audioHolds.size > 0 : isWorldAudioBlocked()
      if (nextBlocked && !this.#blocked && !this.#transition) {
        // Browser/autoplay suspension is not a request for the shell to resume it.
        this.#wantsPlayback = this.state === 'running'
      }
      this.#blocked = nextBlocked
      return this.#reconcile()
    }

    #reconcile(explicitResume = false): Promise<void> {
      if (this.#closing || this.state === 'closed') return Promise.resolve()
      const target = this.#wantsPlayback && !this.#blocked ? 'running' : 'suspended'
      if (this.#transition?.target === target && !(explicitResume && target === 'running')) {
        return this.#transition.promise
      }
      if (!this.#transition && this.state === target) return Promise.resolve()
      // An autoplay-blocked resume can remain pending until another user gesture.
      // Forward explicit resumes and changed targets without waiting for that promise.
      const shut = target === 'suspended' ? this.#shut() : undefined
      const transition: AudioTransition = { target, promise: Promise.resolve() }
      // Somebody may have changed their mind while the door was shutting.
      if (target === 'running') this.#asleep = false
      const operation = shut ? shut.then(() => this.#transition === transition ? super.suspend() : undefined)
        : target === 'running' ? super.resume() : super.suspend()
      transition.promise = operation.then(() => {
        if (target === 'suspended' && this.#transition === transition) this.#asleep = true
        if (this.#transition === transition) {
          this.#transition = null
          if (target === 'running') void (this.#shutting ?? Promise.resolve()).then(() => { if (!this.#blocked && !this.#transition) this.#swing(true) })
        }
        const desired = this.#wantsPlayback && !this.#blocked ? 'running' : 'suspended'
        if (target !== desired) void this.#reconcile().catch(() => {})
      }, (error: unknown) => {
        if (this.#transition === transition) this.#transition = null
        const desired = this.#wantsPlayback && !this.#blocked ? 'running' : 'suspended'
        if (target !== desired) void this.#reconcile().catch(() => {})
        throw error
      })
      this.#transition = transition
      return transition.promise
    }

    override resume(): Promise<void> {
      if (this.#closing || this.state === 'closed') return super.resume()
      this.#wantsPlayback = true
      return this.#reconcile(true)
    }

    override suspend(): Promise<void> {
      if (this.#closing || this.state === 'closed') return super.suspend()
      this.#wantsPlayback = false
      return this.#reconcile()
    }

    override close(): Promise<void> {
      this.#closing = true
      this.#wantsPlayback = false
      trackedAudioContexts.delete(this)
      const shut = this.#shut()
      return shut ? shut.then(() => super.close()) : super.close()
    }
  }
  host.AudioContext = GuardedAudioContext as typeof AudioContext
  return () => {
    host.AudioContext = NativeAudioContext
    restorePatience()
  }
}

function installMediaGuard(host: WorldPlaybackHost) {
  const NativeAudio = host.Audio
  if (!NativeAudio) return () => {}
  const GuardedAudio = function GuardedAudio(this: HTMLAudioElement, src?: string) {
    const element = src === undefined ? new NativeAudio() : new NativeAudio(src)
    const reference = new WeakRef(element)
    trackedMedia.add(reference)
    collectedMedia.register(element, reference)
    const nativePlay = element.play.bind(element)
    const nativePause = element.pause.bind(element)
    let resumeAfterBlock = false
    // A recording has no door, so it is turned down by hand. (An iPhone ignores this and stops as it always did.)
    let fading: { timer: ReturnType<typeof setInterval>; volume: number } | undefined
    const settle = () => {
      if (!fading) return
      clearInterval(fading.timer)
      element.volume = fading.volume
      fading = undefined
    }
    const softPause = () => {
      if (fading) return
      if (element.paused || element.muted || !(element.volume > 0)) return nativePause()
      const { volume } = element, began = performance.now()
      fading = { volume, timer: setInterval(() => {
        const left = 1 - (performance.now() - began) / (1000 * SHUTTING)
        if (left > 0) { element.volume = volume * left; return }
        nativePause()
        settle()
      }, 12) }
    }
    element.play = () => {
      if (isWorldAudioBlocked()) {
        resumeAfterBlock = true
        return Promise.resolve()
      }
      resumeAfterBlock = false
      settle()
      return nativePlay()
    }
    element.pause = () => {
      resumeAfterBlock = false
      softPause()
    }
    mediaPlayback.set(element, {
      suspend() {
        if (element.paused) return
        resumeAfterBlock = true
        softPause()
      },
      resume() {
        if (!resumeAfterBlock) return
        resumeAfterBlock = false
        void element.play()?.catch(() => {})
      },
    })
    if (isWorldAudioBlocked()) nativePause()
    return element
  } as unknown as typeof Audio
  GuardedAudio.prototype = NativeAudio.prototype
  host.Audio = GuardedAudio
  return () => {
    host.Audio = NativeAudio
  }
}

export function installWorldPlaybackGuards(host: WorldPlaybackHost = activeHost()): () => void {
  if (installedHost === host && restoreHost) return restoreHost
  restoreHost?.()
  installedHost = host
  nativeRequestAnimationFrame = host.requestAnimationFrame.bind(host)
  nativeCancelAnimationFrame = host.cancelAnimationFrame.bind(host)
  host.requestAnimationFrame = requestWorldFrame
  host.cancelAnimationFrame = cancelWorldFrame
  const restoreAudio = installAudioContextGuard(host)
  const restoreMedia = installMediaGuard(host)
  restoreHost = () => {
    host.requestAnimationFrame = nativeRequestAnimationFrame!
    host.cancelAnimationFrame = nativeCancelAnimationFrame!
    restoreAudio()
    restoreMedia()
    installedHost = null
    nativeRequestAnimationFrame = null
    nativeCancelAnimationFrame = null
    restoreHost = null
  }
  return restoreHost
}

export function resetWorldPlaybackForTests(): void {
  restoreHost?.()
  paused = false
  muted = false
  audioHolds.clear()
  audioListeners.clear()
  nextFrameId = 1
  pauseListeners.clear()
  resumeListeners.clear()
  pendingFrames.clear()
  trackedAudioContexts.clear()
  trackedMedia.clear()
  mediaPlayback = new WeakMap()
}
