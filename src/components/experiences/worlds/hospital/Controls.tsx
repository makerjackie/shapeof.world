import { useEffect, useRef } from 'react'
import { Slider, Transport } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { SLICE_COUNT, sliceIndex } from './imaging/layers'
import { lightCount, visibleLightCount } from './operating'
import { ANGLES } from './tomography'
import { durations, type Story } from './model'

export type Update = (patch: Partial<Story>) => void
const phaseOf = ({ step, p }: Story) => step === 'lab'
  ? p < .195 ? '接收' : p < .306 ? '读取条码' : p < .55 ? '送入分析仪' : p < .72 ? '分析' : p < .86 ? '样本留存' : p < .96 ? '核验' : '核验通过'
  : p < .22 ? '定位' : p < .53 ? '拣选' : p < .757 ? '输送' : p < .9 ? '药师核对' : '交付'

export function Ruler({ state: s, update }: { state: Story; update: Update }) {
  const tx = useExperienceI18n(), pct = (v: number) => Math.round(v * 100) + '%'
  const set = (p: number) => update({ p, running: false, demonstrated: true })
  if (durations[s.step]) return <Transport label={tx('拖动进度')} start={tx(phaseOf(s))} value={s.p} readout={pct(s.p)} onChange={set}
    playing={s.running} playLabel={tx(s.running ? '暂停' : s.p === 1 ? '重播' : '继续播放')} onPlay={() => update({ running: !s.running, p: s.p >= .999 ? 0 : s.p })} />
  if (s.step === 'ct') return <Transport label={tx('打开机壳')} value={s.p} start={tx('机壳')} readout={pct(s.p)}
    note={tx('转动慢放 8 倍 · 射线颜色为示意')} onChange={set} />
  if (s.step === 'projections') {
    const n = 1 + Math.round((ANGLES - 1) * s.p)
    return <Transport label={tx('投影方向数')} min={1} max={ANGLES} step={1} value={n} start={tx('投影方向')}
      note={tx('平行束演示 · 计算同一截面的投影，再重建')} readout={n + ' / ' + ANGLES} onChange={v => set((v - 1) / (ANGLES - 1))} />
  }
  if (s.step === 'stack') {
    const n = sliceIndex(s.p) + 1
    return <Transport label={tx('堆叠层数')} start={tx('堆叠')} value={n} min={1} max={SLICE_COUNT} step={1}
      onChange={v => set((v - 1) / (SLICE_COUNT - 1))} readout={n + ' / ' + SLICE_COUNT} note={tx('合成胸腔 · 颜色和间距为示意')} />
  }
  if (s.step === 'theatre') return <Transport label={tx('移动遮光片')} value={s.p} start={tx('直达光束')} readout={visibleLightCount(s.p) + ' / ' + lightCount}
    note={tx('拖动圆片挡光 · 光路示意，条数不代表照度')} onChange={set} />
  return null
}

export function Slice({ state, update }: { state: Story; update: Update }) {
  const tx = useExperienceI18n(), ref = useRef<HTMLCanvasElement>(null), index = sliceIndex(state.layer) + 1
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
