import { CalendarBlank, CaretLeft, DeviceMobile, DotsThree, MapPin } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Explain } from '~/components/experiences/world-ui'
import { Tabs, Tool } from '~/components/experiences/world-kit'
import type { ExperienceTextTranslator } from '~/i18n/experience'
import { calendarLabel, civil, local, offsetAt } from './calendar'
import DatePicker from './DatePicker'
import { readDistances } from './guideStar'
import { ObjectCard } from './ObjectCard'
import { supported, watchSky } from './orientation'
import { PlacePicker } from './PlacePicker'
import { coordinateLabel, resolveSite } from './places'
import type { Scene } from './scene'
import type { Session } from './state'
import { TimeBand } from './TimeBand'
import type { Options } from './tour'
import './styles/free.css'

type FreeProps = { s: Session; scene: RefObject<Scene | null>; tx: ExperienceTextTranslator; en: boolean }
type Panel = 'date' | 'place' | 'more'
type OptionProps = { options: Options; change: (options: Options) => void; tx: ExperienceTextTranslator }
function Settings({ options, change, tx }: OptionProps) {
  return (
    <div className="night-options">
      {(
        [
          ['lines', tx('星官和星座')],
          ['galaxy', tx('银河')],
          ['city', tx('城市灯光')],
          ['red', tx('红光夜视')],
        ] as const
      ).map(([key, label]) => (
        <div key={key}>
          <button
            type="button"
            role="switch"
            aria-checked={options[key]}
            onClick={() => change({ ...options, [key]: !options[key] })}
          >
            {label}
            <i aria-hidden="true" />
          </button>
          {key === 'lines' && options.lines && (
            <Tabs
              label={tx('连线方式')}
              tabs={[
                { id: 'cn', label: tx('中国星官') },
                { id: 'west', label: tx('西方星座') },
              ]}
              value={options.western ? 'west' : 'cn'}
              onChange={v => change({ ...options, western: v === 'west' })}
            />
          )}
        </div>
      ))}
    </div>
  )
}

export default function Free({ scene, s, tx, en }: FreeProps) {
  const [panel, open] = useState<Panel>()
  const [data, load] = useState<DataView>()
  const [canAim, available] = useState(supported),
    [tracking, track] = useState(false)
  const watcher = useRef<AbortController | undefined>(undefined)
  const previous = useRef<HTMLElement | null>(null)
  const dock = useRef<HTMLDivElement>(null)
  const { ms, site } = s.free
  const place = resolveSite(site)
  const title = place.zh ? (en ? place.en || tx(place.zh) : place.zh) : coordinateLabel(place)
  const { day } = local(site, ms),
    { year } = civil(day)
  const labels = { date: tx('日期'), place: tx('地点'), more: tx('更多') }
  const close = () => {
    open(undefined)
    previous.current?.focus({ preventScroll: true })
  }
  const show = (name: Panel) => {
    scene.current?.clearTarget()
    previous.current = document.activeElement as HTMLElement
    open(name)
  }
  const stop = () => {
    watcher.current?.abort()
    watcher.current = undefined
    track(false)
  }
  const orient = () => {
    if (tracking) return stop()
    const controller = new AbortController()
    watcher.current = controller
    track(true)
    void watchSky(
      controller.signal,
      (az, alt) => scene.current?.aim(az, alt),
      () => {
        stop()
        available(false)
      },
    )
  }
  useEffect(() => {
    let active = true
    readDistances()
      .then(d => {
        if (active) load(d)
      })
      .catch(() => {})
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) scene.current?.clearTarget()
    }
    const manual = () => stop()
    const sky = dock.current?.parentElement?.querySelector('.night-sky')
    sky?.addEventListener('pointerdown', manual)
    window.addEventListener('keydown', esc)
    return () => {
      active = false
      watcher.current?.abort()
      window.removeEventListener('keydown', esc)
      sky?.removeEventListener('pointerdown', manual)
    }
  }, [scene])
  useEffect(() => {
    if (!panel) return
    const modal = dock.current?.parentElement?.querySelector<HTMLElement>('.wk-explain')
    if (!modal) return
    const tab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const items = Array.from(
        modal.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,canvas[tabindex]'),
      ).filter(v => v.offsetWidth && v.offsetHeight)
      const i = items.indexOf(document.activeElement as HTMLElement)
      if (event.shiftKey && i <= 0) {
        event.preventDefault()
        items.at(-1)?.focus()
      } else if (!event.shiftKey && (i === -1 || i === items.length - 1)) {
        event.preventDefault()
        items[0]?.focus()
      }
    }
    modal.addEventListener('keydown', tab)
    return () => modal.removeEventListener('keydown', tab)
  }, [panel])
  const message =
    year < -1000
      ? tx('远古星位是推算的，时刻可能相差几小时。')
      : year < 1900 || year > 2100
        ? tx('远年代的天体位置和时刻为估算')
        : s.sunAlt > 1
          ? tx('星星还在，只是天太亮。')
          : ''
  const offset = offsetAt(site, ms) / 60
  return (
    <>
      <svg className="night-filter" aria-hidden="true" width="0" height="0">
        <defs>
          <filter id="night-ruby" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values=".25 .57 .11 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
          </filter>
        </defs>
      </svg>
      {s.selected && !panel && (
        <ObjectCard
          point={s.selected}
          ms={ms}
          en={en}
          data={data}
          label={tx('关闭')}
          close={() => scene.current?.clearTarget()}
        />
      )}
      {message && !s.selected && !panel && (
        <p className="night-day-message" data-experience-overlay="true">
          {message}
        </p>
      )}
      <div className="night-dock" ref={dock} data-experience-overlay="true">
        <div className="night-toolbar" data-compact={!place.zh || year <= 0 || undefined}>
          <Tool icon={CaretLeft} label={tx('回到千年')} onClick={() => scene.current?.enter('ages')} />
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={labels.date + ' ' + calendarLabel(day, en)}
            onClick={() => show('date')}
          >
            <CalendarBlank aria-hidden="true" />
            <span>{calendarLabel(day, en)}</span>
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            title={title}
            aria-label={labels.place + ' ' + title}
            onClick={() => show('place')}
          >
            <MapPin aria-hidden="true" />
            <span>{title}</span>
          </button>
          {canAim && <Tool icon={DeviceMobile} label={tx('举起来看')} pressed={tracking} onClick={orient} />}
          <Tool icon={DotsThree} label={tx('更多')} onClick={() => show('more')} />
        </div>
        {!site.zone && (
          <small className="night-zone">
            {tx('按经度估算')} UTC{offset >= 0 ? '+' : ''}
            {offset}
          </small>
        )}
        <TimeBand
          site={site}
          ms={ms}
          tx={tx}
          change={(value, reset) => scene.current?.changeMoment(value, undefined, reset)}
        />
      </div>
      {panel && (
        <Explain title={labels[panel]} closeLabel={tx('关闭')} onClose={close}>
          {panel === 'place' && (
            <PlacePicker
              tx={tx}
              en={en}
              site={site}
              apply={value => {
                scene.current?.chooseSite(value)
                close()
              }}
            />
          )}
          {panel === 'date' && (
            <DatePicker
              tx={tx}
              en={en}
              site={site}
              ms={ms}
              apply={value => {
                scene.current?.changeMoment(value)
                close()
              }}
            />
          )}
          {panel === 'more' && <Settings options={s.options} change={v => scene.current?.settings(v)} tx={tx} />}
        </Explain>
      )}
    </>
  )
}
