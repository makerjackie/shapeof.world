import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { ArrowRight, Shuffle } from '@phosphor-icons/react'

import { SiteHeader } from '~/components/SiteHeader'
import type { WorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { useChinaSite } from '~/lib/china-site'
import { HERO_TALL_MEDIA, heroNames, heroPoster } from '~/lib/home-hero'
import { worldThumbnail } from '~/lib/posters'
import { encodeShareState } from '~/lib/share-state'
import { safeSessionStorage } from '~/lib/storage'
import { worldIntentHandlers } from '~/lib/world-prefetch'
import { worldRoute } from '~/lib/world-urls'

import './HomeHero.css'

type ReleaseCounts = { newCount: number; updatedCount: number }

const PICK_KEY = 'oneworld.home.pick.v1'
// A same-origin language redirect can replace the router's state on the
// static mirror. The browser's entry key survives that replacement.
function homeEntry(routerKey?: string) {
  const browser = window as Window & { navigation?: { currentEntry?: { key?: string } } }
  return browser.navigation?.currentEntry?.key ?? routerKey
}

const storm = {
  zh: { hook: '清走落叶，看看水泵会不会立刻启动。', enter: '试一场暴雨' },
  en: { hook: 'Clear the leaves. Will the pump start right away?', enter: 'Run the storm' },
}

// A cached failure can finish before hydration attaches the error handler.
// Inspect the element on mount too, and unhide a successful CDN retry.
function inspectPoster(image: HTMLImageElement | null) {
  if (image?.complete) image.hidden = !image.naturalWidth
}

function syncPoster(event: SyntheticEvent<HTMLImageElement>) {
  inspectPoster(event.currentTarget)
}

/** Reuse the pick's small, real cover until the active poster arrives, even on a slow link. */
function HeroPicture({ world, first }: { world: WorldSummary; first: boolean }) {
  const [settled, setSettled] = useState(first)
  const [wideOnly, setWideOnly] = useState(false)
  const poster = heroPoster(world.id)
  const thumbnail = worldThumbnail(world)
  // The first picture is preloaded in the head. Don't request every full-size image as
  // someone presses the arrow keys or quickly taps through the other choices.
  useEffect(() => {
    if (first) return
    const timer = window.setTimeout(() => setSettled(true), 140)
    return () => window.clearTimeout(timer)
  }, [first])

  const retryWide = (image: HTMLImageElement | null) => {
    inspectPoster(image)
    if (!image?.hidden || wideOnly) return
    const source = image.currentSrc
    // A failed <source> does not fall through to <img>. Let the site's CDN
    // retry finish, then try the wide cover once if the portrait file failed.
    if (source && new URL(source).origin === window.location.origin && source.includes('/posters/mobile/')) setWideOnly(true)
  }

  if (!poster) return null
  return (
    <div className="home-hero-art" aria-hidden="true">
      {/* Give the small cover the same priority as the full preload. Otherwise
          a slow connection can spend the first paint waiting behind scripts. */}
      <img ref={inspectPoster} className="home-hero-preview" src={thumbnail} alt="" width={384} height={256}
        fetchPriority={first ? 'high' : 'auto'} decoding="async" onError={syncPoster} onLoad={syncPoster} />
      {poster !== thumbnail && (first || settled) && (
        <picture className="home-hero-picture" data-active="true">
          {!wideOnly && <source media={HERO_TALL_MEDIA} srcSet={heroPoster(world.id, true)} width={1170} height={2532} />}
          <img ref={retryWide} src={poster} alt="" width={2560} height={1600}
            fetchPriority="high" decoding="async" onError={(event) => retryWide(event.currentTarget)} onLoad={syncPoster} />
        </picture>
      )}
    </div>
  )
}

function ReleaseLink({ newCount, updatedCount }: ReleaseCounts) {
  const { locale } = useI18n()
  const zh = locale === 'zh'
  const counts = [
    newCount && (zh ? `${newCount} 个新作` : `${newCount} new`),
    updatedCount && (zh ? `${updatedCount} 个改版` : `${updatedCount} updated`),
  ].filter(Boolean)
  if (!counts.length) return null

  return (
    <Link to="/worlds" search={{ category: 'release' }} className="home-hero-release">
      <strong>{zh ? '本期' : 'This release'}</strong>
      <span>{counts.join(' · ')}</span>
      <ArrowRight aria-hidden="true" />
    </Link>
  )
}

/** One world fills the screen. Only the selected world has a large picture. */
export function HomeHero({ worlds, total, release, onRandom, randomBusy, resumeWorld }: {
  worlds: readonly WorldSummary[]
  total: number
  release?: ReleaseCounts
  onRandom: () => void
  randomBusy: boolean
  resumeWorld?: WorldSummary
}) {
  const { t, locale, worldText } = useI18n()
  const name = (item: WorldSummary) => (heroNames as Record<string, { zh: string; en: string }>)[item.id]?.[locale] ?? worldText(item, 'posterTitle')
  const inChina = useChinaSite()
  const [activeId, setActiveId] = useState<string>()
  const rail = useRef<HTMLDivElement>(null)
  const routerKey = useLocation({ select: (location) => location.state.__TSR_key })
  // Associate the selected pick with this history entry, not the next home visit.
  useEffect(() => {
    const entry = homeEntry(routerKey)
    const saved = safeSessionStorage.get(PICK_KEY)
    if (entry && saved?.startsWith(entry + ':')) setActiveId(saved.slice(entry.length + 1))
  }, [routerKey])
  const choose = (id: string) => {
    setActiveId(id)
    const entry = homeEntry(routerKey)
    if (entry) safeSessionStorage.set(PICK_KEY, entry + ':' + id)
  }
  useEffect(() => {
    const row = rail.current
    const item = row?.querySelector('button[aria-pressed=true]')
    if (!row || !(item instanceof HTMLElement) || row.scrollWidth <= row.clientWidth) return
    if (item.offsetLeft < row.scrollLeft || item.offsetLeft + item.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2
    }
  }, [activeId])
  const world = worlds.find((item) => item.id === activeId) ?? worlds[0]
  if (!world) return (
    <>
      <SiteHeader />
      <section className="home-section">
        <h1 className="page-title">{t('home.title')}</h1>
        {release && <ReleaseLink {...release} />}
        <Link to="/worlds" className="btn-secondary">{t('home.all', { value: total })}<ArrowRight aria-hidden="true" /></Link>
      </section>
    </>
  )

  const isStorm = world.id === 'city-cutaway'
  const hasRelease = Boolean(release?.newCount || release?.updatedCount)
  const chooseWithKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const last = worlds.length - 1
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = index === 0 ? last : index - 1; break
      case 'ArrowRight': next = index === last ? 0 : index + 1; break
      case 'Home': next = 0; break
      case 'End': next = last; break
      default: return
    }
    event.preventDefault()
    choose(worlds[next].id)
    event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
  }

  return (
    <section className="home-hero" aria-labelledby="home-hero-title" data-world={world.id}>
      <HeroPicture key={world.id} world={world} first={world === worlds[0]} />
      <SiteHeader />

      <div className="home-hero-copy">
        <h1 id="home-hero-title" className={hasRelease ? 'sr-only' : undefined}>
          {t('home.title')} <span>{t('home.hero.count', { value: total })}</span>
        </h1>
        {resumeWorld && (isStorm || resumeWorld.id !== world.id) && <Link to={worldRoute} params={{ worldId: resumeWorld.id }} className="home-resume"
          {...worldIntentHandlers(resumeWorld.id)}>
          {resumeWorld.id === world.id
            ? <strong>{locale === 'zh' ? '从头探索这座城市' : 'Start the city tour'}</strong>
            : <>{t('home.featured.resume')} · <strong>{worldText(resumeWorld, 'posterTitle')}</strong></>}
          <ArrowRight aria-hidden="true" />
        </Link>}
        {release && <ReleaseLink {...release} />}
        <div className="home-hero-world" aria-live="polite" aria-atomic="true">
          <h2>{name(world)}</h2>
          <p>{isStorm ? storm[locale].hook : worldText(world, 'posterHook')}</p>
        </div>
        <div className="home-hero-actions">
          <Link to={worldRoute} params={{ worldId: world.id }}
            search={isStorm ? { s: encodeShareState({ step: 'storm' }) } : inChina ? {} : { collection: 'featured' }}
            className="btn-primary home-hero-primary" {...worldIntentHandlers(world.id)}>
            {isStorm ? storm[locale].enter : t('home.hero.enter')} <ArrowRight aria-hidden="true" />
          </Link>
          <button type="button" className="home-hero-random" onClick={onRandom} disabled={randomBusy}>
            <Shuffle aria-hidden="true" /> {t('home.random')}
          </button>
        </div>
      </div>

      {worlds.length > 1 && <div ref={rail} className="home-hero-picks" role="group" aria-label={t('home.hero.fields')}>
        {worlds.map((item, index) => (
          <button key={item.id} type="button" aria-pressed={item.id === world.id}
            onKeyDown={(event) => chooseWithKey(event, index)} onClick={() => choose(item.id)}>
            <img ref={inspectPoster} src={worldThumbnail(item)} alt="" width={384} height={256} decoding="async"
              fetchPriority="low" onError={syncPoster} onLoad={syncPoster} />
            <span>{item.id === 'city-cutaway' ? worldText(item, 'posterTitle') : name(item)}</span>
          </button>
        ))}
      </div>}
    </section>
  )
}
