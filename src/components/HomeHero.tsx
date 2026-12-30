import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type SyntheticEvent, type TouchEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Shuffle } from '@phosphor-icons/react'

import { SiteHeader } from '~/components/SiteHeader'
import type { HeroPick } from '~/data/home-curation'
import type { HomeWorld } from '~/data/world-artifacts'
import { useI18n } from '~/i18n'
import { useChinaSite } from '~/lib/china-site'
import { HERO_TALL_MEDIA, heroPoster, heroWorlds, returningCoverId } from '~/lib/home-hero'
import { worldThumbnail } from '~/lib/posters'
import { worldIntentHandlers } from '~/lib/world-prefetch'
import { worldRoute } from '~/lib/world-urls'

import './HomeHero.css'

// A cached failure can finish before hydration attaches the error handler.
// Inspect the element on mount too, and unhide a successful CDN retry.
function inspectPoster(image: HTMLImageElement | null) {
  if (image?.complete) image.hidden = !image.naturalWidth
}

function syncPoster(event: SyntheticEvent<HTMLImageElement>) {
  inspectPoster(event.currentTarget)
}

/** One picture. A later one waits until it can appear whole, then fades in over the last. */
function HeroPicture({ pick, first, onCovered }: { pick: HeroPick; first: boolean; onCovered: () => void }) {
  const [asked, setAsked] = useState(first)
  const [shown, setShown] = useState(first)
  const [wideOnly, setWideOnly] = useState(false)
  // Don't request every full-size picture as someone holds an arrow key. On a slow
  // link the small cover steps in rather than leaving the old picture under a new title.
  useEffect(() => {
    if (first) return
    const ask = window.setTimeout(() => setAsked(true), 120)
    const show = window.setTimeout(() => setShown(true), 700)
    return () => { window.clearTimeout(ask); window.clearTimeout(show) }
  }, [first])
  const covered = useRef(onCovered)
  covered.current = onCovered
  useEffect(() => {
    if (!shown || first) return
    const timer = window.setTimeout(() => covered.current(), 900)
    return () => window.clearTimeout(timer)
  }, [shown, first])

  const settle = (image: HTMLImageElement | null) => {
    inspectPoster(image)
    if (image?.complete && image.naturalWidth) setShown(true)
    if (!image?.hidden || wideOnly) return
    const source = image.currentSrc
    // A failed <source> does not fall through to <img>. Let the site's CDN
    // retry finish, then try the wide cover once if the portrait file failed.
    if (source && new URL(source).origin === window.location.origin && source.includes('/posters/mobile/')) setWideOnly(true)
  }

  return (
    <div className="home-hero-art" data-art={pick.id} data-shown={shown} aria-hidden="true"
      style={{ '--hero-tint': pick.tint, '--hero-veil': pick.veil, '--hero-shift': pick.shift, '--hero-tall-y': pick.tallY } as CSSProperties}>
      {/* Give the small cover the same priority as the full preload. Otherwise
          a slow connection can spend the first paint waiting behind scripts. */}
      <img ref={inspectPoster} className="home-hero-preview" src={worldThumbnail(pick)} alt="" width={384} height={256}
        fetchPriority={first ? 'high' : 'auto'} decoding="async" onError={syncPoster} onLoad={syncPoster} />
      {asked && (
        <picture className="home-hero-picture">
          {!wideOnly && <source media={HERO_TALL_MEDIA} srcSet={heroPoster(pick.id, true)} width={1170} height={2532} />}
          <img ref={settle} src={heroPoster(pick.id)} alt="" width={2560} height={1600}
            fetchPriority="high" decoding="async" onError={(event) => settle(event.currentTarget)}
            onLoad={(event) => settle(event.currentTarget)} />
        </picture>
      )}
    </div>
  )
}

/** One world leads the page, with four more a tap, a swipe or an arrow key away. */
export function HomeHero({ worldById, total, resumeWorld, onRandom, randomBusy, randomError }: {
  worldById: ReadonlyMap<string, HomeWorld>
  total: number
  resumeWorld?: HomeWorld
  onRandom: () => void
  randomBusy: boolean
  randomError: boolean
}) {
  const { t, locale } = useI18n()
  const titleOf = (world: HomeWorld) => locale === 'zh' ? world.posterTitle : world.translations.en.posterTitle
  const inChina = useChinaSite()
  const [layers, setLayers] = useState([{ key: 0, pick: heroWorlds[0] }])
  const swipe = useRef<{ x: number; y: number }>(undefined)
  const pick = layers[layers.length - 1].pick
  const world = pick && worldById.get(pick.id)

  useLayoutEffect(() => {
    const id = returningCoverId()
    const last = id && heroWorlds.find((item) => item.id === id)
    if (last && last !== heroWorlds[0]) setLayers([{ key: 0, pick: last }])
  }, [])
  const choose = (index: number) => {
    const next = heroWorlds[(index + heroWorlds.length) % heroWorlds.length]
    setLayers((old) => {
      const last = old[old.length - 1]
      return last.pick === next ? old : [last, { key: last.key + 1, pick: next }]
    })
  }

  if (!world) return (
    <>
      <SiteHeader />
      <section className="home-section">
        <h1 className="page-title">{t('home.title')}</h1>
        <Link to="/worlds" className="btn-secondary">{t('home.all', { value: total })}<ArrowRight aria-hidden="true" /></Link>
      </section>
    </>
  )

  const active = heroWorlds.indexOf(pick)
  const chooseWithKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: heroWorlds.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    choose(next)
    const buttons = event.currentTarget.parentElement!.querySelectorAll('button')
    buttons[(next + buttons.length) % buttons.length].focus()
  }
  // Leave the edges of the screen to the browser's own back and forward gestures.
  const startSwipe = ({ touches }: TouchEvent) => {
    const { clientX: x, clientY: y } = touches[0]
    swipe.current = touches.length === 1 && x > 28 && x < window.innerWidth - 28 ? { x, y } : undefined
  }
  const endSwipe = ({ changedTouches }: TouchEvent) => {
    if (!swipe.current) return
    const touch = changedTouches[0]
    const x = touch.clientX - swipe.current.x
    const y = touch.clientY - swipe.current.y
    if (Math.abs(x) > 48 && Math.abs(x) > 2 * Math.abs(y)) choose(active + (x < 0 ? 1 : -1))
    swipe.current = undefined
  }

  return (
    <section id="home-cover" className="home-hero" aria-labelledby="home-hero-title" data-world={world.id}
      style={{ '--hero-tint': pick.tint } as CSSProperties} onTouchStart={startSwipe} onTouchEnd={endSwipe}>
      {layers.map((layer) => (
        <HeroPicture key={layer.key} pick={layer.pick} first={layer.key === 0}
          onCovered={() => setLayers((old) => old.filter((item) => item.key >= layer.key))} />
      ))}
      <SiteHeader />

      <div className="home-hero-copy">
        <div>
          <h1 id="home-hero-title">{t('home.title')} <span>{t('home.hero.count', { value: total })}</span></h1>
          <div aria-live="polite" aria-atomic="true">
            <div className="home-hero-world" key={world.id}>
              <h2 id="home-cover-title">{titleOf(world).split(/(?<=,) /u).map((clause, index) => <Fragment key={clause}>{index > 0 && ' '}<span>{clause}</span></Fragment>)}</h2>
              <p>{pick.line[locale]}</p>
            </div>
          </div>
        </div>
        <div className="home-hero-actions">
          <Link to={worldRoute} params={{ worldId: world.id }} search={inChina ? {} : { collection: 'featured' }}
            className="btn-primary home-hero-primary" aria-describedby="home-cover-title" {...worldIntentHandlers(world.id)}>
            {t('home.hero.enter')} <ArrowRight aria-hidden="true" />
          </Link>
          <button className="home-random" type="button" onClick={onRandom} disabled={randomBusy}>
            <Shuffle aria-hidden="true" />{t('home.random')}
          </button>
          {randomError && <p role="alert">{t('exploration.loadError')}</p>}
          {resumeWorld && resumeWorld.id !== world.id && (
            <Link to={worldRoute} params={{ worldId: resumeWorld.id }} className="home-resume" {...worldIntentHandlers(resumeWorld.id)}>
              {t('home.featured.resume')} <strong>{titleOf(resumeWorld)}</strong>
            </Link>
          )}
        </div>
      </div>
      {pick.credit && <small className="home-hero-credit">{pick.credit[locale]}</small>}

      {heroWorlds.length > 1 && <div className="home-hero-picks" role="group" aria-label={t('home.hero.fields')}>
        {heroWorlds.map((item, index) => {
          const title = titleOf(worldById.get(item.id)!)
          const name = item.name[locale]
          return (
            <button key={item.id} type="button" aria-label={title.toLowerCase().includes(name.toLowerCase()) ? title : `${name} · ${title}`} aria-pressed={index === active}
              onKeyDown={(event) => chooseWithKey(event, index)} onClick={() => choose(index)}>
              <img ref={inspectPoster} src={worldThumbnail(item)} alt="" width={384} height={256} decoding="async"
                fetchPriority="low" onError={syncPoster} onLoad={syncPoster} />
              <span>{name}</span>
            </button>
          )
        })}
      </div>}
    </section>
  )
}
