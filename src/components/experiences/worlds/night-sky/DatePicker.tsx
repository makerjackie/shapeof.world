import { CaretLeft, CaretRight, MapPin } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { Action, Tabs } from '~/components/experiences/world-kit'
import type { ExperienceTextTranslator } from '~/i18n/experience'
import {
  calendarLabel,
  civil,
  dayNumber,
  historical,
  instant,
  lastDay,
  local,
  MAX_YEAR,
  MIN_YEAR,
  type Site,
} from './calendar'
import { clamp } from './model'

type Props = {
  ms: number
  site: Site
  tx: ExperienceTextTranslator
  en: boolean
  apply: (ms: number) => void
  birth?: { title: string; change: () => void }
}
export default function DatePicker({ ms, site, tx, en, apply, birth }: Props) {
  const form = useRef<HTMLFormElement>(null)
  const current = local(site, ms),
    date = civil(current.day)
  const [bce, era] = useState(!birth && date.year <= 0),
    [value, setYear] = useState(birth ? '' : String(historical(date.year)))
  const [month, setMonth] = useState(date.month),
    [day, setDay] = useState(date.day)
  const max = bce ? 3000 : MAX_YEAR
  const year = bce ? 1 - Number(value) : Number(value)
  const valid = Number.isInteger(+value) && +value >= 1 && +value <= max
  const d = Math.min(day, lastDay(year, month))
  const number = dayNumber({ year, month, day: d })
  const choose = () => {
    if (valid) apply(instant(site, number, birth ? 21 * 60 : current.minute))
  }
  const step = (delta: number) => {
    const next = civil(number + delta)
    if (next.year < MIN_YEAR || next.year > MAX_YEAR) return
    era(next.year <= 0)
    setYear(String(historical(next.year)))
    setMonth(next.month)
    setDay(next.day)
  }
  return (
    <form
      ref={form}
      className="night-date"
      onSubmit={e => {
        e.preventDefault()
        choose()
      }}
    >
      {!birth && <Tabs
        label={tx('纪年')}
        value={bce ? 'bce' : 'ce'}
        tabs={[
          { id: 'bce', label: tx('公元前') },
          { id: 'ce', label: tx('公元') },
        ]}
        onChange={k => {
          era(k === 'bce')
          setYear(String(clamp(+value, 1, k === 'bce' ? 3000 : 5000)))
        }}
      />}
      <div className="night-fields">
        <label>
          {tx('年')}
          <input
            type="number"
            min="1"
            max={max}
            step="1"
            inputMode="numeric"
            placeholder={birth ? tx('出生年') : undefined}
            required
            value={value}
            onChange={e => setYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
          />
        </label>
        <label>
          {tx('月')}
          <select value={month} onChange={e => setMonth(+e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => (
              <option value={i + 1} key={i}>
                {en ? new Date(2020, i, 1).toLocaleString('en-US', { month: 'short' }) : i + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx('日')}
          <select value={d} onChange={e => setDay(+e.target.value)}>
            {Array.from({ length: lastDay(year, month) }, (_, i) => (
              <option value={i + 1} key={i}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      {birth ? (
        <button type="button" className="night-birth-place" onClick={birth.change}>
          <MapPin aria-hidden="true" />
          <small>{tx('出生地')}</small>
          <span>{birth.title}</span>
          <CaretRight aria-hidden="true" />
        </button>
      ) : <div className="night-date-step">
        <button
          type="button"
          disabled={!valid || (year === MIN_YEAR && month === 1 && d === 1)}
          aria-label={tx('前一天')}
          onClick={() => step(-1)}
        >
          <CaretLeft />
        </button>
        <span>{valid ? calendarLabel(number, en) : tx('年份超出范围')}</span>
        <button
          type="button"
          disabled={!valid || (year === MAX_YEAR && month === 12 && d === 31)}
          aria-label={tx('后一天')}
          onClick={() => step(1)}
        >
          <CaretRight />
        </button>
      </div>}
      <div className="night-date-info">
        {birth ? (
          <small>{tx('当地晚上九点。分享时会带上日期和地点。')}</small>
        ) : <>
          <small>{tx('公元前 3000 年到公元 5000 年，按公历推算。')}</small>
          <small>{tx('远年代的地球自转和恒星位置有误差。1900 到 2100 年之外，采用现代标准时区。')}</small>
        </>}
      </div>
      <Action primary onClick={() => form.current?.requestSubmit()}>
        {birth ? tx('回到那一晚') : tx('看这一天')}
      </Action>
    </form>
  )
}
