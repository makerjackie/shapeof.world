import {
  ArrowsLeftRight,
  Buildings,
  Compass,
  GlobeHemisphereEast,
  MoonStars,
  Planet,
  Spiral,
  SunHorizon,
} from '@phosphor-icons/react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { GUIDE_AUTOPLAY_STATE_EVENT, GUIDE_LAST_STEP_EVENT } from '~/components/experiences/guide-events'
import { Action, Hint, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n, type ExperienceTextTranslator } from '~/i18n/experience'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { useAmbience } from './ambience'
import { poleStar } from './precession'
import { calendarLabel, civil, hhmm, historical, local } from './calendar'
import { Scene } from './scene'
import { initial, pack, type Session } from './state'
import { chapters, seasonTime, type Chapter } from './tour'
import './styles/night-sky.css'

const Free = lazy(() => import('./Free'))
const OrbitModel = lazy(() => import('./OrbitModel'))

function latitude(lat: number, tx: ExperienceTextTranslator, en: boolean) {
  const d = Math.round(Math.abs(lat))
  const angle = !d
    ? tx('赤道')
    : en
      ? d + '° ' + (lat > 0 ? 'N' : 'S')
      : (lat > 0 ? tx('北纬') : tx('南纬')) + ' ' + d + '°'
  const place =
    d === 90
      ? lat > 0
        ? tx('北极')
        : tx('南极')
      : Math.abs(lat - 31.23) < 1.35
        ? tx('上海附近')
        : Math.abs(lat - 14.6) < 1.25
          ? tx('马尼拉附近')
          : Math.abs(lat + 31.95) < 1.5
            ? tx('西澳大利亚')
            : lat < -66.5
              ? tx('南极圈内')
              : lat < -35
                ? tx('南大洋方向')
                : lat > 66.5
                  ? tx('北极圈内')
                  : ''
  return place ? angle + ' · ' + place : angle
}

function Caption({
  s,
  tx,
  en,
  title,
  switchSky,
}: {
  s: Session
  tx: ExperienceTextTranslator
  en: boolean
  title: string
  switchSky: () => void
}) {
  const { site, ms } = s.origin,
    date = local(site, ms),
    year = civil(date.day).year
  const today = local(site, Date.now()).day === date.day
  const city = site.zh ? tx(site.zh) : site.en || site.lat.toFixed(1) + '°, ' + site.lon.toFixed(1) + '°'
  const time = today ? tx('今晚') : calendarLabel(date.day, en)
  if (s.step === 'tonight')
    return (
      <WorldTitle
        opening
        title={title.replace('. ', '.\n')}
        kicker={
          <>
            {city} · {time} {hhmm(date.minute)}
          </>
        }
        text={tx('把城里的灯全关掉，你头顶就是这样。')}
      />
    )
  if (s.step === 'lights')
    return (
      <WorldTitle
        title={title}
        text={
          <span className="night-count">
            {s.count.toLocaleString(en ? 'en-US' : 'zh-CN')}
            {tx(' 颗')}
          </span>
        }
        more={<p className="night-note">{tx('无月晴夜，数整片天空')}</p>}
      />
    )
  if (s.step === 'trails')
    return (
      <WorldTitle
        title={title}
        text={
          site.lat > 3
            ? tx('所有的星都绕着一个点转。那是地轴指的方向，北极星就在旁边。')
            : tx('所有的星都绕着一个点转。那是地轴指的方向。')
        }
        more={<p className="night-time">{tx('转满一圈 23 小时 56 分，这里略去了白天')}</p>}
      />
    )
  if (s.step === 'south')
    return (
      <WorldTitle
        title={title}
        text={s.lat < -0.5 ? tx('北极星落下去了。转过身，看看南边的天。') : tx('往南走，北极星就往地平线上落。')}
        more={<p className="night-time">{latitude(s.lat, tx, en)}</p>}
      />
    )
  if (s.step === 'seasons') {
    const date = new Date(seasonTime(year, s.day))
    const month = date.toLocaleDateString(en ? 'en-US' : 'zh-CN', { month: 'long', timeZone: 'UTC' })
    return (
      <WorldTitle
        title={title}
        text={!s.options.western && s.day >= 170 && s.day < 225
          ? tx('地球绕着太阳走。夏夜，东方苍龙横过南天。')
          : tx('地球绕着太阳走，夜里就朝向了不同的星星。')}
        more={
          <>
            <p className="night-time night-season">
              {tx('上海')} · {month} · 21:00
              <Action icon={ArrowsLeftRight} onClick={switchSky}>
                {s.options.western ? tx('中国星官') : tx('西方星座')}
              </Action>
            </p>
            <Suspense fallback={null}>
              <OrbitModel ms={+date} day={s.day} />
            </Suspense>
          </>
        }
      />
    )
  }
  const near = poleStar(s.year)
  const star =
    near?.hip === 68756
      ? tx('那时，地轴指向右枢附近。')
      : near?.hip === 11767
        ? tx('地轴指向勾陈一附近。')
        : near?.hip === 91262
          ? tx('地轴向织女一靠近，仍差着一段距离。')
          : tx('地轴慢慢摆动，北天极在星空里绕了一个大圈。')
  return (
    <WorldTitle
      title={title}
      text={star}
      more={
        <>
          <p className="night-time">
            {en
              ? historical(s.year) + (s.year <= 0 ? ' BCE' : ' CE')
              : (s.year <= 0 ? tx('公元前') : tx('公元')) + ' ' + historical(s.year) + ' ' + tx('年')}
          </p>
          <p className="night-note">{tx('远年代星位为估算')}</p>
        </>
      }
    />
  )
}

export function NightSky({ controls }: { controls: ExperienceControls }) {
  const incoming = useIncomingShareState()
  const tx = useExperienceI18n(),
    en = useI18n().locale === 'en'
  const [first] = useState(() => initial(incoming, en))
  const [s, set] = useState(first),
    [failed, setFailed] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    marks = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Scene | null>(null)
  useAmbience(s.step !== 'free' || s.sunAlt < 0, s.step === 'lights' ? s.fraction === 0 : null)
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))
  const birthday = s.step === 'free' && s.free.visit === 'birth'
  const birthPlace = birthday ? (en ? s.free.site.en || tx(s.free.site.zh) : s.free.site.zh) : ''
  useShareableState({
    state: pack(s),
    question: birthday ? tx('我出生那晚的星空') : undefined,
    summary: birthday
      ? [calendarLabel(local(s.free.site, s.free.ms).day, en), birthPlace, '21:00'].filter(Boolean).join(' · ')
      : undefined,
  })
  useEffect(() => {
    controls.completeOnboarding()
  }, [controls])
  // A link can mount Explore immediately. Its effects measure the title
  // and restore place names, so the scene ref must be ready before them.
  useLayoutEffect(() => {
    const onError = (e: unknown) => {
      console.error(e)
      setFailed(true)
    }
    try {
      const sky = new Scene(canvas.current!, marks.current!, first, en, worldPrefersReducedMotion, set, onError)
      scene.current = sky
      return () => {
        sky.dispose()
        scene.current = null
      }
    } catch (e) {
      onError(e)
    }
  }, [first, en])
  useEffect(() => {
    if (s.step !== 'free') return scene.current?.watchCaption()
  }, [s.step, en])
  const titles: Record<Chapter, string> = {
    tonight: tx('抬头，今晚的天'),
    lights:
      s.fraction === 0
        ? tx('原来有几千颗')
        : s.fraction === 1
          ? s.count >= 10 && s.count < 20
            ? tx('城里只看得见十几颗')
            : tx('城里只看得见这么几颗')
          : tx('灯暗下去，星星就亮了'),
    trails: tx('转的是脚下的地球'),
    south: tx('北极星有多高，你就在多北'),
    seasons: tx('同样是晚上九点，天换了一片'),
    ages: tx('五千年前，北极星不是这一颗'),
    free: tx('自由看'),
  }
  const hints: Record<Chapter, string> = {
    tonight: tx('拖动星空，换个方向看'),
    lights: s.fraction > 0 ? tx('抹过天际线，把灯关掉') : tx('灯都关了'),
    trails: tx('横着拖'),
    south: tx('推着地平线，往上拖'),
    seasons: tx('横着拖，换个月份'),
    ages: tx('横着拖，换个年代'),
    free: tx('拖动看天，轻点一颗星'),
  }
  const steps: Step<Chapter>[] = chapters.map(id => ({
    id,
    chapter: id,
    title: titles[id],
    enter: () => scene.current?.enter(id),
    show: id === 'tonight' || id === 'ages' || id === 'free' ? undefined : () => scene.current?.demonstrate(),
    seconds: 7,
  }))
  const free = s.step === 'free'
  // Free view replaces the step strip. Notify the shell when the tour
  // reaches it, without claiming a complete story for a direct share.
  const guided = useRef(!free),
    reported = useRef(false)
  useEffect(() => {
    if (!free) {
      guided.current = true
      return
    }
    if (!guided.current) return
    const worldId = 'night-sky'
    window.dispatchEvent(
      new CustomEvent(GUIDE_AUTOPLAY_STATE_EVENT, { detail: { worldId, playing: false, active: false } }),
    )
    if (!reported.current) {
      reported.current = true
      window.dispatchEvent(new CustomEvent(GUIDE_LAST_STEP_EVENT, { detail: { worldId, stepCount: chapters.length } }))
    }
  }, [free])
  return (
    <WorldStage id="night-sky" controls={controls} label={titles.tonight} shade="none">
      <canvas
        ref={canvas}
        className="night-sky"
        data-step={s.step}
        aria-label={hints[s.step]}
        aria-description={
          s.step === 'free'
            ? tx('用方向键转动，按加减号缩放。回车选星，退出键关闭星卡。')
            : s.step === 'tonight'
              ? tx('用方向键转动，按加减号缩放。')
              : tx('用方向键拖动，回车看演示。')
        }
        tabIndex={0}
        data-red={(free && s.options.red) || undefined}
      />
      <canvas ref={marks} className="night-marks" aria-hidden="true" />
      {failed && <p className="night-error">{tx('星空没能打开，请刷新重试。')}</p>}
      {free ? (
        <Suspense fallback={null}>
          <Free s={s} scene={scene} tx={tx} en={en} />
        </Suspense>
      ) : (
        <>
          <Caption
            key={s.step}
            s={s}
            tx={tx}
            en={en}
            title={titles[s.step]}
            switchSky={() => scene.current?.settings({ ...s.options, western: !s.options.western })}
          />
          <StepBar
            world="night-sky"
            label={tx('看星空')}
            steps={steps}
            now={s.step}
            shown={s.shown}
            chapters={[
              { id: 'tonight', label: tx('今晚'), icon: MoonStars },
              { id: 'lights', label: tx('关灯'), icon: Buildings },
              { id: 'trails', label: tx('一夜'), icon: Spiral },
              { id: 'south', label: tx('南行'), icon: GlobeHemisphereEast },
              { id: 'seasons', label: tx('四季'), icon: SunHorizon },
              { id: 'ages', label: tx('千年'), icon: Planet },
              { id: 'free', label: tx('自由看'), icon: Compass },
            ]}
          />
          {!s.previewing && <Hint>{hints[s.step]}</Hint>}
        </>
      )}
    </WorldStage>
  )
}
export { NightSky as worldRenderer }
