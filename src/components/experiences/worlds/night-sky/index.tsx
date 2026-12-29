import { MoonStars, Spiral } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Hint, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { Scene } from './scene'
import { tonight } from './tonight'
import './styles/night-sky.css'

type StepId = 'tonight' | 'trails'

export function NightSky({ controls }: { controls: ExperienceControls }) {
  const [place] = useState(() => tonight())
  const [now, setNow] = useState<StepId>('tonight'), [minutes, setMinutes] = useState(0)
  const [failed, setFailed] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Scene | null>(null)
  const tx = useExperienceI18n(), english = useI18n().locale === 'en'
  const opening = now === 'tonight'
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))
  useEffect(() => { controls.completeOnboarding() }, [controls])
  useEffect(() => {
    const onError = (error: unknown) => { console.error(error); setFailed(true) }
    try {
      const sky = new Scene(canvas.current!, place, worldPrefersReducedMotion, setMinutes, onError)
      scene.current = sky
      return () => { sky.dispose(); scene.current = null }
    } catch (error) { onError(error) }
  }, [place])

  const enter = (id: StepId) => { setNow(id); scene.current?.enter(id === 'trails') }
  const title = tx('抬头，今晚的天'), trails = tx('转的是脚下的地球')
  const steps: Step<StepId>[] = [
    { id: 'tonight', chapter: 'tonight', title, enter: () => enter('tonight') },
    { id: 'trails', chapter: 'trails', title: trails, enter: () => enter('trails'), show: () => scene.current?.demonstrate(), seconds: 8 },
  ]
  const date = place.date.toLocaleDateString(english ? 'en-US' : 'zh-CN', { month: 'short', day: 'numeric' })
  const hour = Math.floor(minutes / 60), minute = String(minutes % 60).padStart(2, '0')
  const look = place.lat < 0 ? tx('面朝南，横着拖动星空。') : tx('面朝北，横着拖动星空。')
  const seen = place.lat > 10 ? tx('地轴指向圆心。北极星只绕一小圈。') : tx('星轨的圆心，就是地轴指向的地方。')
  return (
    <WorldStage id="night-sky" controls={controls} label={title} shade="none">
      <canvas ref={canvas} className="night-sky" data-step={now} aria-label={opening ? tx('拖动星空，换个方向看') : tx('横着拖，留下星轨')} />
      {failed && <p className="night-error">{tx('星空没能打开，请刷新重试。')}</p>}
      {opening ? (
        <WorldTitle key={now} opening title={title.replace('. ', '.\n')}
          kicker={<>{tx(place.name)} · {date} · 21:00</>}
          text={tx('假如全城熄灯，长曝光会拍到什么？')} />
      ) : (
        <WorldTitle key={now} title={trails} text={minutes > 0 ? seen : look}
          more={<p className="night-time">{minutes > 0 && <>{hour}{tx('小时')}{minute}{tx('分')} · </>}{tx('略去日光和月光')}</p>} />
      )}
      <StepBar world="night-sky" label={tx('看星空')} steps={steps} now={now} shown={minutes > 0} chapters={[
        { id: 'tonight', label: tx('今晚'), icon: MoonStars },
        { id: 'trails', label: tx('拖过一夜'), icon: Spiral },
      ]} />
      {(opening || minutes > 0) && <Hint>{opening ? tx('拖动星空，换个方向看') : tx('横着拖，留下星轨')}</Hint>}
    </WorldStage>
  )
}
export { NightSky as worldRenderer }
