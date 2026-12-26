import { Link } from '@tanstack/react-router'
import { BrandMark } from '~/components/BrandMark'
import { LocaleToggle } from '~/components/LocaleToggle'
import { WechatId } from '~/components/WechatId'
import { CHINA_SITE_ICP, useChinaSite } from '~/lib/china-site'
import { AUTHOR_X_HANDLE, AUTHOR_X_URL } from '~/lib/contact'
import { SOURCE_REPOSITORY_URL } from '~/lib/site'
import { webBuild } from '~/lib/web-build'
import { useI18n } from '~/i18n'

export function SiteFooter() {
  const { t, locale } = useI18n()
  const inChina = useChinaSite()
  return (
    <footer className="site-footer">
      <div className="footer-brand">
        <Link to="/" className="footer-mark"><BrandMark /><span>{t('brand.name')}</span></Link>
        <p>{t('footer.tagline')}</p>
      </div>
      <nav className="footer-navigation" aria-label={t('nav.footer')}>
        <div className="footer-group">
          <h2>{t('footer.explore')}</h2>
          <Link to="/worlds">{t('nav.worlds')}</Link>
          <Link to="/routes">{t('nav.routes')}</Link>
          <Link to="/films">{t('nav.films')}</Link>
          <a href="https://music.shapeof.world">{t('nav.music')}</a>
        </div>
        <div className="footer-group">
          <h2>{t('footer.creation')}</h2>
          <Link to="/making">{t('nav.making')}</Link>
          <Link to="/changelog">{t('nav.changelog')}</Link>
          <Link to="/sources">{t('footer.sources')}</Link>
        </div>
        <div className="footer-group">
          <h2>{t('footer.contact')}</h2>
          <Link to="/about">{t('nav.about')}</Link>
          <Link to="/collaborate">{t('collaborate.navLabel')}</Link>
          <Link to="/feedback">{t('feedback.title')}</Link>
          {locale === 'zh' && <Link to="/about" hash="community">{t('nav.community')}</Link>}
          {locale === 'zh'
            ? <WechatId />
            : <a href={AUTHOR_X_URL} aria-label={t('nav.authorX')} target="_blank" rel="noreferrer">X {AUTHOR_X_HANDLE}</a>}
          <a href={SOURCE_REPOSITORY_URL} target="_blank" rel="noreferrer">GitHub</a>
        </div>
      </nav>
      <div className="footer-meta">
        <small>© {new Date().getFullYear()} {t('brand.name')}</small>
        <Link to="/privacy">{t('privacy.title')}</Link>
        <Link to="/terms">{t('terms.title')}</Link>
        <a href="/third-party-notices.txt">{t('footer.licenses')}</a>
        <Link to="/changelog" data-web-version={webBuild.version}>{t('footer.version')} {webBuild.version}</Link>
        {inChina && <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">{CHINA_SITE_ICP}</a>}
        <LocaleToggle compact />
      </div>
    </footer>
  )
}
