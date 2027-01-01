import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CornersIn, CornersOut, X } from '@phosphor-icons/react'
import { BrandMark } from '~/components/BrandMark'
import { SiteBgmToggle } from '~/components/SiteBgmToggle'
import { Tool } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { clearView, type ClearView } from '~/lib/clear-view'
import { safeSessionStorage } from '~/lib/storage'
import { requestMobileBrowserFullscreen, exitMobileBrowserFullscreen } from '~/lib/mobile-browser-fullscreen'

const CLEAR = 'sow.clear'

export function Header({ put }: { put?: () => void }) {
  const { t, locale } = useI18n()
  const ref = useRef<HTMLElement>(null)
  const view = useRef<ClearView | null>(null)
  const requested = useRef(false),
    owns = useRef(false)
  const [on, setOn] = useState(false)
  const label = t(on ? 'experience.overlays.show' : 'experience.overlays.hide')
  function choose(next: boolean) {
    requested.current = next
    setOn(next)
    if (next) safeSessionStorage.set(CLEAR, '1')
    else safeSessionStorage.remove(CLEAR)
    view.current?.clear(next)
    if (next)
      void requestMobileBrowserFullscreen().then(ok => {
        if (!ok) return
        if (requested.current) owns.current = true
        else void exitMobileBrowserFullscreen()
      })
    else if (owns.current) {
      owns.current = false
      void exitMobileBrowserFullscreen()
    }
  }
  useEffect(() => {
    const page = ref.current!.closest('main')!
    const touch = matchMedia('(hover: none) and (pointer: coarse)').matches
    const ui = clearView(
      page,
      {
        around: () => {},
        bare: bare => {
          page.dataset.overlaysHidden = String(bare)
        },
      },
      touch ? '.experience-header' : '',
    )
    view.current = ui
    ui.alive()
    const start = touch && safeSessionStorage.get(CLEAR) === '1'
    ui.clear(start)
    setOn(start)
    function escape(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        page.dataset.clear === 'true' &&
        !page.querySelector('[data-holding]')
      )
        choose(false)
    }
    document.addEventListener('keydown', escape)
    return () => {
      ui.stop()
      view.current = null
      document.removeEventListener('keydown', escape)
      requested.current = false
      if (owns.current) void exitMobileBrowserFullscreen()
    }
  }, [])
  useEffect(() => {
    ref.current!.closest('main')!.dataset.clear = String(on)
  }, [on])
  return (
    <header ref={ref} className="experience-header">
      <Link
        to="/"
        className="experience-brand"
        aria-label={t('experience.back')}
        title={t('experience.back')}
        viewTransition
      >
        <BrandMark />
        <span>{t('brand.name')}</span>
      </Link>
      <div className="experience-header-actions">
        {put && <Tool label={locale === 'zh' ? '放回去' : 'Put back'} icon={X} onClick={put} />}
        <SiteBgmToggle />
        <button
          type="button"
          className="experience-header-icon experience-overlay-toggle"
          onClick={() => choose(!on)}
          aria-pressed={on}
          title={label}
          aria-label={label}
        >
          {on ? <CornersIn aria-hidden="true" weight="regular" /> : <CornersOut aria-hidden="true" weight="regular" />}
        </button>
      </div>
    </header>
  )
}
