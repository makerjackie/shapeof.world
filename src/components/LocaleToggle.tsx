import { useEffect, useId, useRef, useState } from 'react'
import { CaretDown, Check } from '@phosphor-icons/react'

import { useI18n, type Locale } from '~/i18n'

const LOCALES: Array<{ id: Locale; label: string; short: string; lang: string }> = [
  { id: 'zh', label: '简体中文', short: '中文', lang: 'zh-CN' },
  { id: 'en', label: 'English', short: 'EN', lang: 'en' },
]

export function LocaleToggle({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n()
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const rootRef = useRef<HTMLSpanElement>(null)
  const current = LOCALES.find((item) => item.id === locale)?.short

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        rootRef.current?.querySelector('button')?.focus()
      }
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <span className="locale-toggle-wrap" ref={rootRef} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
    }}>
      <button
        type="button"
        className={compact ? 'locale-toggle locale-toggle--compact' : 'locale-toggle'}
        onClick={() => setOpen((value) => !value)}
        aria-label={`${t('header.language')} (${current})`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title={t('header.language')}
      >
        <span>{current}</span>
        <CaretDown aria-hidden="true" weight="bold" />
      </button>
      {open && (
        <span id={menuId} className="locale-menu" role="menu" aria-label={t('header.language')}>
          {LOCALES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitemradio"
              aria-checked={locale === item.id}
              className={locale === item.id ? 'locale-menu-item is-active' : 'locale-menu-item'}
              onClick={() => {
                setLocale(item.id)
                setOpen(false)
              }}
            >
              <span lang={item.lang}>{item.label}</span>
              {locale === item.id && <Check aria-hidden="true" weight="bold" />}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}
