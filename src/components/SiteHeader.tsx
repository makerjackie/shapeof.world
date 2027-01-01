import { useEffect, useId, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, CaretDown, DotsThree, GithubLogo, List, Translate, UsersThree, X, XLogo } from '@phosphor-icons/react'

import { BrandMark } from '~/components/BrandMark'
import { LocaleToggle } from '~/components/LocaleToggle'
import { SiteSearchButton } from '~/components/SiteSearch'
import { WechatId } from '~/components/WechatId'
import { AUTHOR_X_HANDLE, AUTHOR_X_URL, WECHAT_GROUP_QR } from '~/lib/contact'
import { SOURCE_REPOSITORY_URL } from '~/lib/site'
import { useI18n } from '~/i18n'
import './SiteHeader.css'

/** Where to go stays on the left beside the name; tools stay on the right. */
export function SiteHeader() {
  const { t, locale, setLocale } = useI18n()
  const [menuOpen, setMenuOpen] = useState(false)
  const [groupOpen, setGroupOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const menuId = useId()
  const groupId = useId()
  const menuRef = useRef<HTMLDivElement>(null)
  const menuAreaRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const closeMenu = () => {
    setMenuOpen(false)
    setGroupOpen(false)
  }

  // Over the big picture the bar is clear; once the page moves it gets a ground of its own.
  useEffect(() => {
    const read = () => setScrolled(window.scrollY > 24)
    read()
    window.addEventListener('scroll', read, { passive: true })
    return () => window.removeEventListener('scroll', read)
  }, [])

  useEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    if (!menuOpen) {
      menu.hidePopover()
      return
    }
    const header = triggerRef.current?.closest('header')
    menu.style.top = `${header?.getBoundingClientRect().bottom ?? 72}px`
    menu.showPopover()
    const width = window.innerWidth
    // Phones fire resize when their address bar folds; only a new width closes the menu.
    const onResize = () => { if (window.innerWidth !== width) closeMenu() }
    const onPointer = (event: PointerEvent) => {
      if (!menuAreaRef.current?.contains(event.target as Node)) closeMenu()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      closeMenu()
      triggerRef.current?.focus()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', closeMenu)
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', closeMenu)
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const places = (
    <>
      <Link to="/worlds" onClick={closeMenu}>{t('nav.worlds')}</Link>
      <Link to="/routes" onClick={closeMenu}>{t('nav.routes')}</Link>
      <Link to="/films" onClick={closeMenu}>{t('nav.films')}</Link>
      <a href="https://music.shapeof.world">{t('nav.music')}</a>
    </>
  )
  const otherLocale = locale === 'zh' ? 'en' : 'zh'

  return (
    <header className="site-header" data-scrolled={scrolled}>
      <a className="skip-link" href="#content" onClick={(event) => {
        event.preventDefault()
        const title = document.querySelector<HTMLElement>('main h1')
        if (!title) return
        title.tabIndex = -1
        title.focus()
      }}>{t('nav.skip')}</a>
      <Link to="/" className="wordmark" aria-label={t('nav.home')}>
        <BrandMark />
        <span>{t('brand.name')}</span>
      </Link>
      <nav className="site-nav" aria-label={t('nav.primary')}>{places}</nav>
      <div className="site-tools">
        <SiteSearchButton />
        <LocaleToggle compact />
        <a className="site-tool site-tool-github" href={SOURCE_REPOSITORY_URL}
          target="_blank" rel="noreferrer" aria-label={t('nav.github')} title={t('nav.github')}>
          <GithubLogo aria-hidden="true" />
        </a>
        <div className="site-menu-area" ref={menuAreaRef}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) closeMenu()
          }}>
          <button
            type="button"
            className="site-tool site-menu-trigger"
            ref={triggerRef}
            aria-label={t('nav.more')}
            title={t('nav.more')}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => { setMenuOpen((open) => !open); setGroupOpen(false) }}
          >
            <DotsThree className="site-menu-dots" aria-hidden="true" weight="bold" />
            {menuOpen
              ? <X className="site-menu-lines" aria-hidden="true" />
              : <List className="site-menu-lines" aria-hidden="true" />}
          </button>
          <div id={menuId} ref={menuRef} popover="manual" className="site-menu" data-open={menuOpen}>
            <div className="site-menu-places">{places}</div>
            <div>
              <Link to="/cabinet" onClick={closeMenu}>{t('nav.cabinet')}</Link>
              <Link to="/about" onClick={closeMenu}>{t('nav.about')}</Link>
              <Link to="/collaborate" onClick={closeMenu}>{t('collaborate.navLabel')}</Link>
              <Link to="/feedback" onClick={closeMenu}>{t('feedback.nav')}</Link>
            </div>
            <div>
              <a className="site-menu-github" href={SOURCE_REPOSITORY_URL} target="_blank" rel="noreferrer">
                <GithubLogo aria-hidden="true" /><span>GitHub</span><ArrowUpRight className="site-menu-out" aria-hidden="true" />
              </a>
              {/* Chinese pages offer the WeChat group and ID; English pages link to X. */}
              {locale === 'zh' ? (
                <>
                  <button type="button" aria-expanded={groupOpen} aria-controls={groupId} onClick={() => setGroupOpen((open) => !open)}>
                    <UsersThree aria-hidden="true" /><span>{t('nav.community')}</span><CaretDown className="site-menu-out" aria-hidden="true" />
                  </button>
                  {groupOpen && (
                    <div id={groupId} className="site-menu-group">
                      <p>{t('community.body')}</p>
                      <img src={WECHAT_GROUP_QR} alt={t('community.qrAlt')} width={220} height={262} decoding="async" />
                    </div>
                  )}
                  <WechatId />
                </>
              ) : (
                <a href={AUTHOR_X_URL} target="_blank" rel="noreferrer" aria-label={`${t('nav.authorX')} ${AUTHOR_X_HANDLE}`}>
                  <XLogo aria-hidden="true" /><span>{AUTHOR_X_HANDLE}</span><ArrowUpRight className="site-menu-out" aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="site-menu-locale">
              <button type="button" lang={otherLocale === 'zh' ? 'zh-CN' : 'en'} onClick={() => { closeMenu(); setLocale(otherLocale) }}>
                <Translate aria-hidden="true" /><span>{otherLocale === 'zh' ? '简体中文' : 'English'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
