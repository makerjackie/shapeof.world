import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, HandGrabbing, Play } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, Tool, Tools, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { MOMENTS, Theatre, type Live, type News } from './theatre'
import { tearWords } from './words'
import './styles/tidal-disruption.css'

export function TidalDisruption({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) live.current = { moment: readOption(incoming, 'at', MOMENTS, 'none'), calm: worldPrefersReducedMotion() }
  const [opening, setOpening] = useState(!arrived && live.current.moment === 'none'), [news, tell] = useState({ mass: 1, far: 2.2, moved: false }), [moment, setMoment] = useState(live.current.moment), [settled, setSettled] = useState(false), [broken, setBroken] = useState(false)
  useEffect(() => { live.current.calm = calm }, [calm])
  useShareableState({ state: moment === 'none' ? {} : { at: moment } })

  const host = useRef<HTMLDivElement>(null), hand = useRef<HTMLSpanElement>(null), theatre = useRef<Theatre | null>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => {
    let t: Theatre, told = 0
    try { t = theatre.current = new Theatre(host.current!, live.current) } catch (error) { console.error(error); setBroken(true); return }
    t.onReady = () => setSettled(true)
    t.onNews = (now: News) => {
      if (hand.current) hand.current.style.transform = `translate(${now.at[0].toFixed(1)}px, ${now.at[1].toFixed(1)}px)`
      if (now.held) { setOpening(false); setMoment('none') }
      if (++told % 6 === 0) tell(old => (Math.abs(old.mass - now.mass) < 0.004 && Math.abs(old.far - now.far) < 0.05 && old.moved === now.moved ? old : { mass: now.mass, far: now.far, moved: now.moved }))
    }
    return () => { t.dispose(); theatre.current = null }
  }, [])

  const again = () => { theatre.current?.again(); setMoment('none') }, watch = () => { setOpening(false); setMoment('none'); theatre.current?.play() }, words = tearWords(news.mass, news.far), gone = news.mass <= 0.02
  return (
    <WorldStage id="tidal-disruption" label={tx('黑洞怎么撕碎一颗星？')} controls={controls} shade="none">
      <div ref={host} className="td-stage" data-ready={settled || undefined} data-opening={opening || undefined} data-moment={moment === 'none' ? undefined : moment} />
      {broken && <p className="td-broken" role="status">{tx('这台设备画不出这个画面，换一个新一点的浏览器试试。')}</p>}
      {opening && settled && <span ref={hand} className="td-hand" data-experience-overlay="true" aria-hidden="true"><i><HandGrabbing weight="fill" /></i></span>}
      {opening ? (
        <WorldTitle opening kicker={tx('潮汐撕裂')} title={tx('黑洞怎么撕碎一颗星？').replace('怎么', '怎么\u200b')} text={tx('抓住黑洞，拖过去。')}>
          <Action primary icon={Play} onClick={watch}>{tx('替我拖一次')}</Action>
        </WorldTitle>
      ) : moment === 'none' && (
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          {gone && <Action primary icon={ArrowClockwise} onClick={again}>{tx('再来一颗')}</Action>}
        </WorldTitle>
      )}
      <Hint>{tx('抓住黑洞拖 · 拖空处转一转')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('换一颗新的星')} onClick={again} /></Tools>
    </WorldStage>
  )
}
