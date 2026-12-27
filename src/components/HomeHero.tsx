import { useEffect, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Shuffle } from '@phosphor-icons/react'

import { SiteHeader } from '~/components/SiteHeader'
import type { WorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { HERO_TALL_MEDIA, heroNames, heroPoster } from '~/lib/home-hero'
import { worldThumbnail } from '~/lib/posters'
import { encodeShareState } from '~/lib/share-state'
import { worldIntentHandlers } from '~/lib/world-prefetch'
import { worldRoute } from '~/lib/world-urls'

import './HomeHero.css'

type ReleaseCounts = { newCount: number; updatedCount: number }

const storm = {
  zh: { hook: '清走落叶，看看水泵会不会立刻启动。', enter: '试一场暴雨' },
  en: { hook: 'Clear the leaves. Will the pump start right away?', enter: 'Run the storm' },
}

// The mainland asset fallback retries on the same element. Leave a successful retry visible.
function syncPoster(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.hidden = event.type === 'error'
}

/** Reuse the pick's small, real cover until the active poster arrives, even on a slow link. */
function HeroPicture({ world, first }: { world: WorldSummary; first: boolean }) {
  const [settled, setSettled] = useState(first)
  // The first picture is preloaded in the head. Don't request every full-size image as
  // someone presses the arrow keys or quickly taps through the other choices.
  useEffect(() => {
    if (first) return
    const timer = window.setTimeout(() => setSettled(true), 140)
    return () => window.clearTimeout(timer)
  }, [first])

  return (
    <div className="home-hero-art" aria-hidden="true">
      <img className="home-hero-preview" src={worldThumbnail(world)} alt="" width={384} height={256}
        decoding="async" onError={syncPoster} onLoad={syncPoster} />
      {(first || settled) && (
        <picture className="home-hero-picture" data-active="true">
          <source media={HERO_TALL_MEDIA} srcSet={heroPoster(world.id, true)} width={1170} height={2532} />
          <img src={heroPoster(world.id)} alt="" width={2560} height={1600}
            fetchPriority="high" decoding="async" onError={syncPoster} onLoad={syncPoster} />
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
  const [activeId, setActiveId] = useState<string>()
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
    setActiveId(worlds[next].id)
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
        {release && <ReleaseLink {...release} />}
        <div className="home-hero-world" aria-live="polite" aria-atomic="true">
          <h2>{name(world)}</h2>
          <p>{isStorm ? storm[locale].hook : worldText(world, 'posterHook')}</p>
        </div>
        <div className="home-hero-actions">
          <Link to={worldRoute} params={{ worldId: world.id }}
            search={isStorm ? { s: encodeShareState({ step: 'storm' }) } : { collection: 'featured' }}
            className="btn-primary home-hero-primary" {...worldIntentHandlers(world.id)}>
            {isStorm ? storm[locale].enter : t('home.hero.enter')} <ArrowRight aria-hidden="true" />
          </Link>
          <button type="button" className="home-hero-random" onClick={onRandom} disabled={randomBusy}>
            <Shuffle aria-hidden="true" /> {t('home.random')}
          </button>
        </div>
        {resumeWorld && (isStorm || resumeWorld.id !== world.id) && <Link to={worldRoute} params={{ worldId: resumeWorld.id }} className="home-resume"
          {...worldIntentHandlers(resumeWorld.id)}>
          {resumeWorld.id === world.id
            ? <strong>{locale === 'zh' ? '从头探索' : 'Start from the beginning'}</strong>
            : <>{t('home.featured.resume')} · <strong>{worldText(resumeWorld, 'posterTitle')}</strong></>}
          <ArrowRight aria-hidden="true" />
        </Link>}
      </div>

      {worlds.length > 1 && <div className="home-hero-picks" role="group" aria-label={t('home.hero.fields')}>
        {worlds.map((item, index) => (
          <button key={item.id} type="button" aria-pressed={item.id === world.id}
            onKeyDown={(event) => chooseWithKey(event, index)} onClick={() => setActiveId(item.id)}>
            <img src={worldThumbnail(item)} alt="" width={384} height={256} decoding="async"
              fetchPriority="low" onError={syncPoster} onLoad={syncPoster} />
            <span>{item.id === 'city-cutaway' ? worldText(item, 'posterTitle') : name(item)}</span>
          </button>
        ))}
      </div>}
    </section>
  )
}
