import { Link } from '@tanstack/react-router'

import { useI18n } from '~/i18n'

/** Searches that work, for someone who has not typed anything yet or found nothing. */
export function SearchTries({ onPick }: { onPick: (query: string) => void }) {
  const { t } = useI18n()
  return (
    <div className="search-tries" role="group" aria-label={t('search.try')}>
      <span aria-hidden="true">{t('search.try')}</span>
      {t('search.try.words').split('|').map((word) => (
        <button key={word} type="button" onClick={() => onPick(word)}>{word}</button>
      ))}
    </div>
  )
}

/** Turns a search that found nothing into a request for that world. */
export function SearchWish({ query, onClick }: { query: string; onClick?: () => void }) {
  const { t } = useI18n()
  return (
    <Link className="search-wish btn-text" to="/feedback" search={{ kind: 'topic', about: query.trim().slice(0, 40) }} onClick={onClick}>
      {t('search.wish', { value: query.trim().slice(0, 40) })}
    </Link>
  )
}
