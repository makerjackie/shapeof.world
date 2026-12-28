import { useEffect, useMemo, useRef } from 'react'
import { Slider, Transport } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { SLICE_COUNT, sliceIndex } from './imaging/layers'
import { lightCount, visibleLightCount } from './operating'
import { ANGLES } from './tomography'
import { caseClock, durations, followCase, isExperiment, replayReceipt, reportReceipt, simulate, stations, type Story } from './model'
import { wallClock } from './case-clock'

export type Update = (patch: Partial<Story>) => void

function trackName(s: Story) {
  const p = s.p
  switch (s.step) {
    case 'network': {
      const { step } = followCase(s.p * durations.network!)
      return step === 'fork' ? '分头前进' : step === 'lab' ? '检验科' : s.p >= replayReceipt ? '诊室已收到' : '电子传输'
    }
    case 'fork': return p < .29 ? '装入传送筒' : p < .784 ? '分头前进' : p < .972 ? '到达检验科' : '等待结果'
    case 'lab': return p < .195 ? '接收' : p < .306 ? '读取条码' : p < .55 ? '送入分析仪'
      : p < .72 ? '分析' : p < .86 ? '样本留存' : p < .96 ? '核验' : '核验通过'
    case 'report': return p < .11 ? '报告就绪' : p < reportReceipt ? '电子传输' : '诊室已收到'
    case 'pharmacy': return p < .22 ? '定位' : p < .53 ? '拣选' : p < .757 ? '输送' : p < .9 ? '药师核对' : '交付'
    default: return p < .27 ? '库房出发' : p < .332 ? '进入货梯' : p < .673 ? '前往三楼' : p < .928 ? '送往病区' : '物资送达'
  }
}

export function Ruler({ state: s, update }: { state: Story; update: Update }) {
  const tx = useExperienceI18n()
  const replay = () => update({ running: !s.running, p: s.p >= .999 ? 0 : s.p })
  const pause = tx(s.running ? '暂停' : s.p === 1 ? '重播' : '继续播放')
  const set = (p: number) => update({ p, running: false, demonstrated: true })
  const pct = (v: number) => Math.round(v * 100) + '%'
  if (durations[s.step]) {
    const title = tx(trackName(s))
    return <Transport label={tx('拖动进度')} start={title} value={s.p} readout={pct(s.p)}
      onChange={set} playing={s.running} playLabel={pause} onPlay={replay} />
  }
  if (s.step === 'ct') {
    return <Transport label={tx('打开机壳')} value={s.p} start={tx('机壳')} readout={pct(s.p)}
      note={tx('转动慢放 8 倍 · 射线颜色为示意')} onChange={set} />
  }
  if (s.step === 'projections') {
    const n = 1 + Math.round((ANGLES - 1) * s.p)
    return <Transport label={tx('投影方向数')} min={1} max={ANGLES} step={1} value={n}
      start={tx('投影方向')} note={tx('平行束演示 · 计算同一截面的投影，再重建')}
      readout={n + ' / ' + ANGLES} onChange={n => set((n - 1) / (ANGLES - 1))} />
  }
  if (s.step === 'stack') {
    const n = sliceIndex(s.p) + 1
    return <Transport label={tx('堆叠层数')} start={tx('堆叠')} value={n} min={1} max={SLICE_COUNT} step={1}
      onChange={value => set((value - 1) / (SLICE_COUNT - 1))} readout={n + ' / ' + SLICE_COUNT}
      note={tx('合成胸腔 · 颜色和间距为示意')} />
  }
  if (s.step === 'theatre') {
    const n = visibleLightCount(s.p)
    return <Transport label={tx('移动遮光片')} value={s.p} start={tx('直达光束')}
      readout={n + ' / ' + lightCount} note={tx('拖动圆片挡光 · 光路示意，条数不代表照度')} onChange={set} />
  }
  if (isExperiment(s.step)) {
    const hourly = s.arrivals + ' ' + tx('人/时')
    return (
      <div className="wk-transport hospital-adjust" data-experience-overlay="true">
        <div className="wk-glass">
          <label><span>{tx('来院')}</span>
            <Slider label={tx('每小时来院人数')} min={24} max={132} step={6} value={s.arrivals}
              readout={hourly} onChange={arrivals => update({ arrivals, demonstrated: true })} />
            <output>{hourly}</output>
          </label>
          <label><span>{tx('CT 已占用')}</span>
            <Slider label={tx('CT 被其他预约占用的时间')} min={0} max={65} step={5} value={s.booked}
              readout={s.booked + '%'} onChange={booked => update({ booked, demonstrated: true })} />
            <output>{s.booked}%</output>
          </label>
        </div>
      </div>
    )
  }
  return null
}

/** Queue delay in minutes is comparable even when one lane counts people and
 * another counts tubes. The chart never compares a person count to a tube count. */
export function Waiting({ state }: { state: Story }) {
  const tx = useExperienceI18n()
  const report = useMemo(() => simulate(state.arrivals, state.booked), [state.arrivals, state.booked])
  const names = { desk: tx('挂号'), analysis: tx('检验'), scanner: 'CT', dispense: tx('取药') }
  const max = Math.max(8, report.rows[report.worst].mean)
  const visible = caseClock(state.arrivals).total
  const minutes = (visible - caseClock(48).total) / 60
  return (
    <section className="hospital-queues" aria-label={tx('模拟等待时间')}>
      <small>{tx('模拟 · 平均排队时间（分钟）')}</small>
      <ol>
        {stations.map(k => {
          const row = report.rows[k]
          const highest = k === report.worst && row.mean >= .05
          return <li key={k} data-high={highest || undefined}>
            <span>{names[k]}</span>
            <i><em style={{ width: row.mean / max * 100 + '%' }} /></i>
            <b>{row.mean.toFixed(1)}</b>
          </li>
        })}
      </ol>
      <small className="hospital-receipt">A17 · {tx('诊室可见')} <b>{wallClock(visible)}</b>
        {minutes !== 0 && <span> +{minutes} {tx('分钟')}</span>}
      </small>
    </section>
  )
}

export function Slice({ state, update }: { state: Story; update: Update }) {
  const tx = useExperienceI18n()
  const ref = useRef<HTMLCanvasElement>(null)
  const index = sliceIndex(state.layer) + 1
  useEffect(() => {
    let active = true
    void import('./imaging/sections').then(({ drawSlice }) => {
      if (active && ref.current) drawSlice(ref.current, (index - 1) / (SLICE_COUNT - 1))
    })
    return () => { active = false }
  }, [index])
  return (
    <div className="hospital-slice" data-experience-overlay="true">
      <canvas ref={ref} width="384" height="384" role="img" aria-label={tx('当前高度的横断面')} />
      <label>
        <span>{tx('截面')} <output>{index}</output></span>
        <Slider label={tx('截面位置')} min={1} max={SLICE_COUNT} step={1} value={index}
          readout={index + ' / ' + SLICE_COUNT} onChange={v => update({ layer: (v - 1) / (SLICE_COUNT - 1) })} />
      </label>
    </div>
  )
}
