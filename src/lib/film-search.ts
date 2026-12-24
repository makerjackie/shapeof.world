import { useEffect, useState } from 'react'
import { createServerFn } from '@tanstack/react-start'

import type { FilmCatalogItem } from '~/data/films'
import type { Locale } from '~/i18n'
import { normalizeWorldSearch, searchItems } from './world-search'

export type SearchableFilm = { item: FilmCatalogItem; words: string }

const getSearchableFilms = createServerFn({ method: 'GET' }).validator((locale: Locale) => locale).handler(async ({ data }): Promise<SearchableFilm[]> => {
  const [{ loadFilmCatalog }, { filmKeywords }] = await Promise.all([import('~/data/films.server'), import('~/data/search-keywords')])
  return loadFilmCatalog(data).map((item) => ({ item, words: filmKeywords[item.id] ?? '' }))
})

const requests = new Map<Locale, Promise<SearchableFilm[]>>()

/** Films are an extra under the worlds: while they load, or if they cannot, the list is empty. */
export function useSearchableFilms(locale: Locale, enabled: boolean): readonly SearchableFilm[] {
  const [films, setFilms] = useState<{ locale: Locale; list: readonly SearchableFilm[] }>({ locale, list: [] })
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const request = requests.get(locale) ?? getSearchableFilms({ data: locale })
    requests.set(locale, request)
    request.then((list) => { if (!cancelled) setFilms({ locale, list }) }, () => requests.delete(locale))
    return () => { cancelled = true }
  }, [enabled, locale])
  return films.locale === locale ? films.list : []
}

export function searchFilms(films: readonly SearchableFilm[], query: string): FilmCatalogItem[] {
  const { items, near } = searchItems(films, ({ item, words }) => {
    if (item.kind === 'site') {
      const { zh, en } = item.film
      return [normalizeWorldSearch(`${zh.title} ${zh.subtitle} ${en.title} ${en.subtitle}`), normalizeWorldSearch(words), normalizeWorldSearch(`${zh.summary} ${en.summary}`)]
    }
    return [normalizeWorldSearch(`${item.film.title} ${'titleEn' in item.film ? item.film.titleEn : ''}`), normalizeWorldSearch(words), '']
  }, query)
  return near ? [] : items.map(({ item }) => item)
}
