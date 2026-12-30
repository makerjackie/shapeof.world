/**
 * The page inside the phone and tablet app. It stays open for as long as the app does and shows one world at a time,
 * with the website's own components, styles and words. The app draws everything around it: the shelves, the way in
 * and out, the settings. What the two say to each other: apps/mobile/docs/RUNTIME.md.
 */
import '~/styles/app.css'
import '~/styles/shell-overrides.css'
import '~/components/experiences/styles/OpenSourceAdapters.css'
import './runtime.css'

import { Component, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { worlds } from 'virtual:app-worlds'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { ExperienceOpeningPoster } from '~/components/experiences/ExperienceOpeningPoster'
import { WorldFeedback } from '~/components/experiences/world-kit/feedback'
import { NextWorldContext, type NextWorld } from '~/components/experiences/next-world'
import type { WorldExperience } from '~/data/worlds/types'
import { I18nProvider, type Locale } from '~/i18n'
import { ExperienceI18nProvider } from '~/i18n/experience'
import { tellApp } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { detectWebglSupport } from '~/lib/webgl'
import { setAppReducedMotion } from '~/lib/world-motion'
import { bindWorldAudio, installWorldPlaybackGuards, setWorldPaused } from '~/lib/world-playback'
import { installSharpness, watchFrames, type Tier } from './sharpness'

type Insets = { top?: number; left?: number; right?: number }
type Command = { version: number; type: string; payload?: Record<string, unknown> }
type Shown = { worldId: string; next?: string }

declare global {
  interface Window { ShapeOfWorldRuntime?: { command: (message: Command) => void } }
}

const waiting: Command[] = []
let receive: ((message: Command) => void) | undefined
window.ShapeOfWorldRuntime = { command(message) { if (receive) receive(message); else waiting.push(message) } }

installWorldPlaybackGuards(window)
bindWorldAudio(window, getSiteBgmController())
// Returning to the foreground must not undo a pause requested by the app.
let appPaused = false
const syncPause = () => setWorldPaused(appPaused || document.hidden)
document.addEventListener('visibilitychange', syncPause)
syncPause()
installSharpness()

function setInsets({ top = 0, left = 0, right = 0 }: Insets) {
  const { style } = document.documentElement
  for (const [side, size] of Object.entries({ top, left, right })) style.setProperty(`--app-${side}`, `${Math.max(0, Number(size) || 0)}px`)
}

function applySettings(payload: Record<string, unknown>) {
  if (typeof payload.muted === 'boolean') getSiteBgmController().setMuted(payload.muted)
  if (typeof payload.reducedMotion === 'boolean') setAppReducedMotion(payload.reducedMotion)
  if (payload.insets) setInsets(payload.insets as Insets)
}

class Boundary extends Component<{ worldId: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { report(this.props.worldId, error) }
  render() { return this.state.failed ? null : this.props.children }
}

function report(worldId: string, error: unknown) {
  console.error(error)
  tellApp('error', { worldId, message: (error instanceof Error ? error.message : String(error)).slice(0, 240) })
}

type Loaded = Awaited<ReturnType<(typeof worlds)[string]['load']>>

function World({ worldId, controls }: { worldId: string; controls: ExperienceControls }) {
  const [world, setWorld] = useState<Loaded>()
  useEffect(() => {
    let current = true
    worlds[worldId].load().then((loaded) => { if (current) setWorld(loaded) }, (error: unknown) => report(worldId, error))
    return () => { current = false }
  }, [worldId])
  // The opening picture waits for this note to go, exactly as on the website. The app itself says that it is working.
  if (!world) return <div data-opening-note="" hidden />
  return <ExperienceI18nProvider dictionary={world.dictionary}><world.Renderer controls={controls} /></ExperienceI18nProvider>
}

function Stage({ worldId, next, locale }: Shown & { locale: Locale }) {
  const world = worlds[worldId], stage = useRef<HTMLDivElement>(null)
  const controls = useMemo<ExperienceControls>(() => {
    let touched = false
    return {
      interacted: false,
      complete: false,
      registerInteraction() { if (!touched) { touched = true; tellApp('interaction', { worldId }) } },
      completeOnboarding() {},
      finish() { tellApp('finished', { worldId }) },
    }
  }, [worldId])
  const following = next ? worlds[next] : undefined
  const upNext = useMemo<NextWorld | null>(() => following ? {
    title: locale === 'zh' ? following.posterTitle ?? following.title : following.titleEn,
    image: `/assets/posters/thumb/${following.id}.webp`,
    follow: () => tellApp('openWorld', { worldId: following.id }),
  } : null, [following, locale])

  useEffect(() => {
    const root = stage.current!, started = performance.now()
    let stopFrames: (() => void) | undefined
    const say = (type: string) => tellApp(type, { worldId, ms: Math.round(performance.now() - started) })
    const poster = root.querySelector<HTMLImageElement>('.canvas-loading--poster img')
    // The app shows the same picture on top of the page; it steps aside once this one is really on the screen.
    const shown = () => requestAnimationFrame(() => requestAnimationFrame(() => say('poster')))
    if (poster) void poster.decode().then(shown, shown)
    else shown()
    const ready = () => {
      if (root.querySelector('.canvas-loading--poster[data-phase="hold"]')) return
      watcher.disconnect()
      say('ready')
      stopFrames = watchFrames(worldId, root)
    }
    const watcher = new MutationObserver(ready)
    watcher.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-phase'] })
    ready()
    return () => { watcher.disconnect(); stopFrames?.() }
  }, [worldId])

  return (
    <main className="experience-page" data-world-id={worldId} data-shell-mode="minimal" style={{ '--world-accent': world.accent } as CSSProperties}>
      <section className="experience-layout is-started">
        <div ref={stage} className="experience-stage" tabIndex={-1}>
          <ExperienceOpeningPoster world={world as unknown as WorldExperience} />
          <WorldFeedback world={worldId} stage={stage}>
            <NextWorldContext.Provider value={upNext}>
              <Boundary worldId={worldId}>
                <Suspense fallback={<div data-opening-note="" hidden />}>
                  <World worldId={worldId} controls={controls} />
                </Suspense>
              </Boundary>
            </NextWorldContext.Provider>
          </WorldFeedback>
        </div>
      </section>
    </main>
  )
}

function Runtime() {
  const [shown, setShown] = useState<Shown | null>(null)
  const [locale, setLocale] = useState<Locale>('zh')

  useEffect(() => {
    receive = ({ type, payload = {} }) => {
      if (payload.locale === 'zh' || payload.locale === 'en') setLocale(payload.locale)
      applySettings(payload)
      if (type === 'open') {
        const worldId = String(payload.worldId)
        if (!Object.hasOwn(worlds, worldId)) return report(worldId, new Error('This world is not in the app'))
        if (detectWebglSupport() === 'unavailable') return void tellApp('error', { worldId, message: 'webgl' })
        installSharpness(payload.tier as Tier | undefined, worldId)
        appPaused = false
        syncPause()
        const next = typeof payload.next === 'string' && Object.hasOwn(worlds, payload.next) ? payload.next : undefined
        setShown({ worldId, next })
      } else if (type === 'pause' || type === 'resume') {
        appPaused = type === 'pause'
        syncPause()
      } else if (type === 'close') { setShown(null); tellApp('closed') }
    }
    for (const message of waiting.splice(0)) receive(message)
    tellApp('runtimeReady', { worlds: Object.keys(worlds) })
    return () => { receive = undefined }
  }, [])

  return <I18nProvider initialLocale={locale}>{shown && <Stage key={shown.worldId} {...shown} locale={locale} />}</I18nProvider>
}

/** Another world opens in the app. Any other address is handed to the app, which asks before it opens the browser. */
function follow(address: string) {
  const url = new URL(address, location.href)
  if (url.protocol !== location.protocol || url.host !== location.host) {
    if (/^https?:$/u.test(url.protocol)) tellApp('openLink', { url: url.href })
    return
  }
  const id = url.pathname.replace(/^\/(?:zh|en)(?=\/)/u, '').split('/')[1] ?? ''
  if (Object.hasOwn(worlds, id)) tellApp('openWorld', { worldId: id })
}
window.open = (address) => { if (address) follow(String(address)); return null }
// After the world's own handlers, which may have done with the click what they wanted.
window.addEventListener('click', (event) => {
  const link = event.composedPath().find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement && node.hasAttribute('href'))
  if (!link || event.defaultPrevented) return
  event.preventDefault()
  const href = link.getAttribute('href')!
  if (href.startsWith('#')) {
    // Set by hand: WebKit asks the app before it follows one, and the app allows no address but the page itself.
    history.pushState(null, '', href)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else if (!link.hasAttribute('download')) follow(link.href)
})
document.addEventListener('contextmenu', (event) => event.preventDefault())

createRoot(document.getElementById('root')!).render(<Runtime />)
