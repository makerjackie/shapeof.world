import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight } from '@phosphor-icons/react'

import { WorldCard } from '~/components/WorldCard'
import { shortNames } from '~/data/short-names'
import type { HomeSubject, HomeWorld } from '~/data/world-artifacts'
import { useI18n, type Locale } from '~/i18n'
import { shelfPoster } from '~/lib/home-hero'
import { worldThumbnail } from '~/lib/posters'
import { useScrollReveal } from '~/lib/useScrollReveal'
import { worldPath, worldRoute } from '~/lib/world-urls'

import './HomeShelf.css'

type ShelfProps = {
  worldById: ReadonlyMap<string, HomeWorld>
  visited: ReadonlySet<string>
}

// A shelf shares one router hook. Native, localised links keep new tabs and the
// static mirror working without a router subscription or a preload per picture.
function useShelfLink(locale: Locale) {
  const navigate = useNavigate()
  return (worldId: string) => ({
    href: worldPath(worldId, locale),
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      void navigate({ to: worldRoute, params: { worldId } })
    },
  })
}

/** The last cell takes whatever is left of its row, so no count of worlds leaves two tiles stranded. */
const lastRow = (count: number) => Object.fromEntries(
  [['--rest-11', 11], ['--rest-8', 8], ['--rest-4', 4]].map(([name, columns]) => [name, Number(columns) - count % Number(columns)]),
) as CSSProperties

export function NewArrivals({ ids, strip, worldById, visited }: ShelfProps & { ids: readonly string[]; strip?: string }) {
  const { locale } = useI18n()
  const link = useShelfLink(locale)
  return (
    <div className="home-new-row" id="home-arrivals">
      {ids.map((id, index) => {
        const world = worldById.get(id)!
        return (
          <WorldCard key={id} world={world} size="small" {...link(id)} title={shortNames[id]?.[locale]} viewed={visited.has(id)}
            image={strip ? (
              <picture style={{ '--frame': index } as CSSProperties}>
                <source media="(min-width: 901px)" srcSet={strip} />
                <img src={worldThumbnail(world)} alt="" width={384} height={240}
                  loading="lazy" decoding="async" fetchPriority="low" />
              </picture>
            ) : undefined} />
        )
      })}
    </div>
  )
}

/** Render every link and name on the server, but save the picture elements, their
 * layout and their requests for when the reader approaches this part of the page. */
function useNearViewport<T extends HTMLElement>(rootMargin: string) {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return setNear(true)
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      setNear(true)
    }, { rootMargin })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [rootMargin])
  return [ref, near] as const
}

export function HomeShelf({ field, reverse, worldById, visited }: ShelfProps & { field: HomeSubject; reverse: boolean }) {
  const { t, locale } = useI18n()
  const link = useShelfLink(locale)
  const [grid, near] = useNearViewport<HTMLDivElement>('64px 0px')
  const { id, count, worldIds, hasLead } = field
  const title = field.title[locale]
  const all = t('home.field.all', { value: count })
  const [lead, ...rest] = worldIds
  return (
    <section className="home-section home-shelf" id={`home-${id}`} aria-labelledby={`home-${id}-title`}>
      <header className="home-section-head">
        <h2 id={`home-${id}-title`}>{title}</h2>
        <Link to="/worlds" search={{ category: id }} className="home-section-more" aria-label={`${title} · ${all}`}>
          {all}<ArrowRight aria-hidden="true" />
        </Link>
      </header>
      <div ref={grid} className="home-shelf-grid" data-reverse={reverse}>
        {lead && (
          <WorldCard world={worldById.get(lead)!} size="large" {...link(lead)} className="home-shelf-lead"
            title={shortNames[lead]?.[locale]} image={near ? (hasLead ? shelfPoster(lead) : undefined) : null}
            viewed={visited.has(lead)}
          />
        )}
        <div className="home-shelf-rest">
          {rest.map((worldId) => (
            <WorldCard key={worldId} world={worldById.get(worldId)!} size="small" {...link(worldId)} image={near ? undefined : null}
              title={shortNames[worldId]?.[locale]}
              viewed={visited.has(worldId)} />
          ))}
        </div>
      </div>
    </section>
  )
}

/** The link stays still under the pointer. Only the photograph grows, so brushing across the
 * wall never opens a neighbour or asks the router to prefetch a row of experiences. */
export const HomeWall = memo(function HomeWall({ worlds }: { worlds: readonly HomeWorld[] }) {
  const { t, locale } = useI18n()
  const link = useShelfLink(locale)
  const [wall, near] = useNearViewport<HTMLElement>('600px 0px')
  const reveal = useScrollReveal<HTMLDivElement>('.home-tile')
  const showing = useRef<HTMLElement | null>(null)
  const show = (next: Element | null) => {
    const tile = next?.closest<HTMLElement>('.home-tile') ?? null
    if (showing.current === tile) return
    showing.current?.removeAttribute('data-preview')
    showing.current = tile
    if (!tile) return
    const rect = tile.getBoundingClientRect()
    // Let the caption sit over the neighbours, but not beyond either edge of the screen.
    const centre = rect.left + rect.width / 2
    const caption = tile.querySelector('span')!
    const half = caption.offsetWidth / 2 + 10
    const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0
    const first = tile.parentElement!.firstElementChild as HTMLElement
    const below = tile.offsetTop === first.offsetTop || rect.top < header + caption.offsetHeight + 24
    tile.toggleAttribute('data-below', below && rect.bottom + caption.offsetHeight + 24 <= innerHeight)
    const shift = Math.max(half - centre, Math.min(0, innerWidth - half - centre))
    tile.style.setProperty('--caption-shift', shift + 'px')
    tile.setAttribute('data-preview', '')
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.key === 'Escape') return show(null)
    if (!event.key.startsWith('Arrow')) return
    const grid = event.currentTarget
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key]
    if (!delta) return
    const index = Array.prototype.indexOf.call(grid.children, event.target)
    event.preventDefault()
    const next = grid.children[index + delta] as HTMLElement | undefined
    next?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    next?.focus({ preventScroll: true })
  }
  return (
    <section ref={wall} id="home-wall" className="home-section home-wall" aria-labelledby="home-wall-title">
      <header className="home-section-head">
        <h2 id="home-wall-title">{t('home.wall', { value: worlds.length })}</h2>
      </header>
      <div ref={near ? reveal : undefined} className="home-wall-grid" onKeyDown={onKeyDown}
        onPointerOver={(event) => show(event.target as Element)} onPointerLeave={() => show(null)}
        onFocus={(event) => show(event.target)} onBlur={() => show(null)}
        onTouchMove={({ touches }) => show(touches.length === 1 ? document.elementFromPoint(touches[0].clientX, touches[0].clientY) : null)}
        onTouchEnd={() => show(null)} onTouchCancel={() => show(null)}>
        {worlds.map((world) => (
          <a key={world.id} className="home-tile" {...link(world.id)}>
            {near && <picture>
              <img src={world.id === 'eye' ? worldThumbnail(world) : `/assets/posters/orb/${world.id}.webp`}
                srcSet={`${worldThumbnail(world)} 2x`}
                alt="" width={128} height={86} loading="lazy" decoding="async" fetchPriority="low" />
            </picture>}
            <span>{locale === 'zh' ? world.posterTitle : world.translations.en.posterTitle}</span>
          </a>
        ))}
        <Link to="/worlds" className="home-wall-all" preload={false} style={lastRow(worlds.length)}>{t('nav.worlds')}<ArrowRight aria-hidden="true" /></Link>
      </div>
    </section>
  )
})
