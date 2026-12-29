import type { MouseEvent } from 'react'
import { Pin } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { comparison, distances, fieldFrame, portrait } from './framing'
import { ease } from './model'
import { degreesC, shieldHeat, type Moment } from './story'

const panelId = 'experience-intro-webb-telescope'

// Open the shared sources panel at the actual credit. The image URL stays
// usable for opening the original in a new tab and in an embedded view.
function photoSource(e: MouseEvent<HTMLAnchorElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const shell = e.currentTarget.closest('.experience-page')
  const opener = shell?.querySelector<HTMLButtonElement>('.experience-sources-button[aria-controls="' + panelId + '"]')
  const url = e.currentTarget.href
  const source = shell?.querySelector<HTMLAnchorElement>('#' + panelId + ' .experience-source-list a[href="' + url + '"]')
  if (!opener || !source) return
  e.preventDefault()
  if (opener.getAttribute('aria-expanded') !== 'true') opener.click()
  requestAnimationFrame(() => {
    source.focus({ preventScroll: true })
    source.scrollIntoView({ behavior: 'instant', block: 'center' })
  })
}

const license = (
  <a className="webb-license" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
    CC BY 4.0
  </a>
)

function PhotoCredit({ href }: { href: string }) {
  const tx = useExperienceI18n()
  const label = tx('照片署名与出处')
  const credit = tx('NASA、ESA、CSA、STScI')
  return (
    <div className="webb-credit webb-pair" data-experience-overlay="true">
      <a href={href} onClick={photoSource} aria-controls={panelId} title={label} aria-label={credit + ' · ' + label}>
        {credit}
      </a>
      {license}
    </div>
  )
}

export function Notes({ step, t, w, h, follow }: Moment & { w: number; h: number; follow: () => void }) {
  const tx = useExperienceI18n()
  if (step === 'focus')
    return (
      <div className="webb-credit" data-experience-overlay="true">
        <a
          href="https://science.nasa.gov/blogs/webb/2022/02/11/photons-received-webb-sees-its-first-star-18-times/"
          target="_blank"
          rel="noreferrer"
        >
          {tx('星像来自 NASA')} · {tx('间距、校准和星芒示意')}
        </a>
      </div>
    )
  if (step === 'heat')
    return (
      <div className="webb-heat" data-experience-overlay="true" aria-hidden={t < 0.18} style={{ opacity: ease(0.154, 0.2, t) }}>
        <div className="webb-chill" data-visible={t >= 0.94} aria-hidden={t < 0.94}>
          <span>{tx('背阴面最低')}</span>
          <b>−{Math.abs(degreesC(shieldHeat.cold))}°C</b>
        </div>
        <div className="webb-warm">
          <span>{tx('向阳面最高')}</span>
          <b>{degreesC(shieldHeat.hot)}°C</b>
        </div>
      </div>
    )
  if (step === 'infrared') {
    const { x } = comparison(w, h, t)
    const left = portrait(w, h) ? 0 : w * 0.22
    return (
      <>
        <div className="webb-bands" data-experience-overlay="true">
          <span style={{ left: (x + left) * 0.5, opacity: x - left < 130 ? 0 : 1 }}>{tx('哈勃 · 可见光')}</span>
          <span style={{ left: (w + x) * 0.5, opacity: w - x < 130 ? 0 : 1 }}>{tx('韦布 · 近红外')}</span>
        </div>
        <PhotoCredit href="https://esawebb.org/images/comparisons/weic2216/" />
      </>
    )
  }
  if (step === 'deep' && t < 0.57) {
    const dot = fieldFrame(w, h, 0)
    return (
      <>
        {t === 0 && !!w && <Pin x={dot.x} y={dot.y} label={tx('点亮红色星系')} onClick={follow} />}
        <PhotoCredit href="https://esawebb.org/images/weic2209a/" />
      </>
    )
  }
  if (step === 'deep' && t > 0.926 && w > 0) {
    const { earth, moon, webb, span, radius } = distances(w, h, ease(0.65, 1, t))
    const phone = portrait(w, h)
    return (
      <div className="webb-orbit" data-experience-overlay="true" style={{ opacity: ease(0.926, 0.986, t) }}>
        <span style={{ left: earth.x, top: earth.y + radius + 9 }}>{tx('地球')}</span>
        <span
          style={{
            left: phone ? moon.x + radius * 0.273 + 28 : moon.x,
            top: phone ? moon.y - 10 : moon.y + radius * 0.273 + 9,
          }}
        >
          {tx('月球')}
        </span>
        <span style={{ left: phone ? webb.x - span * 0.64 : webb.x, top: webb.y + (phone ? -10 : 0.5 * span + 6) }}>
          {tx('韦布')}
        </span>
      </div>
    )
  }
  return null
}
