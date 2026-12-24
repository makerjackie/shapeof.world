import type { SyntheticEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { Play } from '@phosphor-icons/react'

import { filmCopy, type BilibiliVideo, type FilmCatalogItem, type FilmSummary, type YoutubeVideo } from '~/data/films'
import { useI18n } from '~/i18n'

/** Bilibili resizes covers on request: about 20 KB instead of the 300 KB original. */
function cardPoster(poster: string) {
  return /^https:\/\/i\d\.hdslb\.com\/[^@]+$/u.test(poster) ? `${poster}@800w_450h_1c.webp` : poster
}

/** YouTube covers do not load everywhere; leave the plain dark box, not a broken-picture mark. */
const hideBrokenPicture = (event: SyntheticEvent<HTMLImageElement>) => { event.currentTarget.style.visibility = 'hidden' }

function FilmCardContent({
  poster, duration, title, subtitle, eager,
}: Pick<FilmSummary, 'poster'> & { duration?: string; title: string; subtitle: string; eager: boolean }) {
  return (
    <>
      <span className="work-card-media">
        <img src={cardPoster(poster)} alt="" width={1920} height={1080} loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={hideBrokenPicture} />
        {duration && <span className="film-card-duration"><Play aria-hidden="true" weight="fill" />{duration}</span>}
      </span>
      <span className="work-card-body">
        <strong className="work-card-title">{title}</strong>
        <span className="work-card-label">{subtitle}</span>
      </span>
    </>
  )
}

export function FilmCard({ film, eager = false }: { film: FilmSummary; eager?: boolean }) {
  const { locale } = useI18n()
  const { title, subtitle } = filmCopy(film, locale)
  return (
    <Link to="/films/$slug" params={{ slug: film.slug }} className="work-card work-card--film">
      <FilmCardContent poster={film.poster} duration={film.duration} title={title} subtitle={subtitle} eager={eager} />
    </Link>
  )
}

const platformUrl = (video: BilibiliVideo | YoutubeVideo) => 'bvid' in video
  ? `https://www.bilibili.com/video/${video.bvid}/`
  : `https://www.youtube.com/watch?v=${video.videoId}`

function PlatformFilmCard({ video, eager = false }: { video: BilibiliVideo | YoutubeVideo; eager?: boolean }) {
  const { locale, t } = useI18n()
  const isBilibili = 'bvid' in video
  const seconds = video.durationSeconds
  const duration = seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : undefined
  return (
    <a href={platformUrl(video)} className="work-card work-card--film">
      <FilmCardContent
        poster={video.poster}
        duration={duration}
        title={isBilibili && locale === 'en' ? video.titleEn : video.title}
        subtitle={t(isBilibili ? 'films.watchBilibili' : 'films.watchYoutube')}
        eager={eager}
      />
    </a>
  )
}

/** One film in the search box, laid out like the worlds above it. */
export function FilmSearchResult({ item, onClick }: { item: FilmCatalogItem; onClick: () => void }) {
  const { locale, t } = useI18n()
  const title = item.kind === 'site' ? filmCopy(item.film, locale).title : item.kind === 'bilibili' && locale === 'en' ? item.film.titleEn : item.film.title
  const content = (
    <>
      <img src={cardPoster(item.film.poster)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={hideBrokenPicture} />
      <span>
        <strong>{title}</strong>
        <small>{t('nav.films')} · {item.kind === 'site' ? filmCopy(item.film, locale).subtitle : t(item.kind === 'bilibili' ? 'films.watchBilibili' : 'films.watchYoutube')}</small>
      </span>
    </>
  )
  return item.kind === 'site'
    ? <Link to="/films/$slug" params={{ slug: item.film.slug }} onClick={onClick}>{content}</Link>
    : <a href={platformUrl(item.film)} onClick={onClick}>{content}</a>
}

export function FilmCatalogCard({ item, eager }: { item: FilmCatalogItem; eager?: boolean }) {
  return item.kind === 'site'
    ? <FilmCard film={item.film} eager={eager} />
    : <PlatformFilmCard video={item.film} eager={eager} />
}
