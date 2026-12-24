import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Shuffle } from '@phosphor-icons/react'

import { SiteHeader } from '~/components/SiteHeader'
import type { WorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { HERO_TALL_MEDIA, heroNames, heroPoster } from '~/lib/home-hero'
import { worldThumbnail } from '~/lib/posters'
import { worldIntentHandlers } from '~/lib/world-prefetch'
import { worldRoute } from '~/lib/world-urls'

/** One world fills the screen; the row along the bottom swaps it for another. */
export function HomeHero({ worlds, total, onRandom, randomBusy, resumeWorld }: {
  worlds: readonly WorldSummary[]
  total: number
  onRandom: () => void
  randomBusy: boolean
  resumeWorld?: WorldSummary
}) {
  const { t, locale, worldText } = useI18n()
  const name = (item: WorldSummary) => (heroNames as Record<string, { zh: string; en: string }>)[item.id]?.[locale] ?? worldText(item, 'posterTitle')
  const [active, setActive] = useState(0)
  // Pictures join the page the first time they are asked for, and then stay.
  const [shown, setShown] = useState<readonly number[]>([0])
  const world = worlds[active]

  const prepare = (index: number) => setShown((current) => current.includes(index) ? current : [...current, index])
  const show = (index: number) => { prepare(index); setActive(index) }

  // The remaining pictures arrive once the page itself has finished loading.
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) return
    let timer = 0
    const start = () => { timer = window.setTimeout(() => setShown(worlds.map((_, index) => index)), 2500) }
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true })
    return () => { window.removeEventListener('load', start); window.clearTimeout(timer) }
  }, [worlds])

  if (!world) return null
  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      {worlds.map((item, index) => shown.includes(index) && (
        <picture key={item.id} className="home-hero-picture" data-active={index === active}>
          <source media={HERO_TALL_MEDIA} srcSet={heroPoster(item.id, true)} width={1170} height={2532} />
          <img src={heroPoster(item.id)} alt="" width={2560} height={1600}
            fetchPriority={index === 0 ? 'high' : 'low'} decoding="async" />
        </picture>
      ))}
      <SiteHeader />

      <div className="home-hero-copy">
        <h1 id="home-hero-title">{t('home.title')}<span>{t('home.hero.count', { value: total })}</span></h1>
        <div key={world.id} className="home-hero-world" aria-live="polite">
          <h2>{name(world)}</h2>
          <p>{worldText(world, 'posterHook')}</p>
        </div>
        <div className="home-hero-actions">
          <Link to={worldRoute} params={{ worldId: world.id }} search={{ collection: 'featured' }}
            className="btn-primary home-hero-primary" {...worldIntentHandlers(world.id)}>
            {t('home.hero.enter')} <ArrowRight aria-hidden="true" />
          </Link>
          <button type="button" className="home-hero-random" onClick={onRandom} disabled={randomBusy}>
            <Shuffle aria-hidden="true" /> {t('home.random')}
          </button>
        </div>
        {resumeWorld && <Link to={worldRoute} params={{ worldId: resumeWorld.id }} className="home-resume"
          {...worldIntentHandlers(resumeWorld.id)}>
          {t('home.featured.resume')} · <strong>{worldText(resumeWorld, 'posterTitle')}</strong> <ArrowRight aria-hidden="true" />
        </Link>}
      </div>

      <div className="home-hero-picks" role="group" aria-label={t('home.hero.fields')}>
        {worlds.map((item, index) => (
          <button key={item.id} type="button" aria-pressed={index === active}
            onPointerEnter={() => prepare(index)} onFocus={() => prepare(index)} onClick={() => show(index)}>
            <img src={worldThumbnail(item)} alt="" width={384} height={256} decoding="async" fetchPriority="low" />
            <span>{name(item)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
