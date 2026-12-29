import { useRef, useState } from 'react'
import { ChartPieSlice, Cow, Info, Knife, MapPinArea } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { copy } from './copy'
import { cutOf, cuts, primals, type CutId } from './cow-data'
import { STEPS, type StepId } from './layout'
import { KNIFE } from './regions'
import { Table, type TableHandle } from './Table'
import { SHARES, type Share } from './yield-model'
import './styles/CowAnatomy.css'

type Chapter = 'whole' | 'cut' | 'share' | 'parts'
const cutIds = cuts.map(cut => cut.id) as [CutId, ...CutId[]]

export function CowAnatomy({ controls, worldId = 'cow-anatomy' }: { controls: ExperienceControls; worldId?: string }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), l = locale === 'en' ? 'en' : 'zh', reduced = useWorldReducedMotion()
  const incoming = useIncomingShareState(), table = useRef<TableHandle>(null)
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'whole'))
  const [cut, setCut] = useState<CutId>(() => step === 'neck' ? 'neck' : readOption(incoming, 'cut', cutIds, 'loin'))
  const [share, setShare] = useState<Share | null>(() => { const name = readOption(incoming, 'part', [...SHARES, 'none'] as const, 'none'); return name === 'none' ? null : name })
  const [done, setDone] = useState(false), /** The button is drawing the knife through. */ [sent, setSent] = useState(false), [column, setColumn] = useState(() => step === 'cut' ? readNumber(incoming, 'knife', KNIFE.start, { min: KNIFE.start, max: KNIFE.end }) : KNIFE.start)
  const [asking, setAsking] = useState(false)
  useShareableState({ state: { step, ...(step === 'cut' && column > KNIFE.start ? { knife: column } : {}), ...(step === 'parts' ? { cut } : {}), ...(step === 'share' && share ? { part: share } : {}) } })

  function enter(next: StepId) {
    controls.registerInteraction()
    setAsking(false); setDone(false); setSent(false); setShare(null); setCut(next === 'neck' ? 'neck' : 'loin')
    if (next === 'whole' || next === 'cut') { table.current?.set(KNIFE.start); setColumn(KNIFE.start) }
    setStep(next)
  }
  const steps: Step<Chapter>[] = [
    { id: 'whole', chapter: 'whole', title: tx('一头牛，能变成多少肉？'), enter: () => enter('whole') },
    { id: 'cut', chapter: 'cut', title: tx('把刀往右推'), enter: () => enter('cut'), show: () => { setSent(true); table.current?.cut(); setColumn(KNIFE.end) }, seconds: 9 },
    { id: 'share', chapter: 'share', title: tx('不到一半是肉'), enter: () => enter('share') },
    { id: 'parts', chapter: 'parts', title: tx('哪块肉，长在哪里？'), enter: () => enter('parts') },
    { id: 'neck', chapter: 'parts', title: tx('一头牛，脖仁只有一两斤'), enter: () => enter('neck') },
  ]
  const item = cutOf(cut), primal = primals[item.primal]
  const words = {
    whole: { title: <>{tx('一头牛，')}<br />{tx('能变成多少肉？')}</>, text: copy.opening(l) },
    cut: done ? { title: copy.cutDone(l), text: copy.meals(l) } : { title: tx('把刀往右推'), text: tx('每切下一块，秤就往上走。牛舌和百叶是内脏，不称。') },
    share: { title: tx('不到一半是肉'), text: share ? copy.share(l, share) : tx('按重量，把牛分成六份。点一份，看它去了哪里。') },
    parts: { title: tx('哪块肉，长在哪里？'), text: tx('点一块看看。名字是潮汕牛肉火锅店的叫法。') },
    neck: { title: tx('一头牛，脖仁只有一两斤'), text: copy.neck(l) },
  }[step]
  return (
    <WorldStage id={worldId} label={tx('一头牛，能变成多少肉？')} controls={controls} shade="none">
      <Table ref={table} step={step} cut={cut} share={share} reduced={reduced} start={step === 'cut' ? column : step === 'whole' ? KNIFE.start : KNIFE.end}
        onCut={id => { controls.registerInteraction(); setCut(id) }} onShare={setShare} onDone={() => setDone(true)}
        onHold={() => { controls.registerInteraction(); setColumn(table.current!.column()) }} />
      <WorldTitle opening={step === 'whole'} className={`ca-title is-${step}`} title={words.title} text={words.text}
        more={step === 'parts' ? (
          <div className="ca-pick" aria-live="polite">
            <i className="ca-food" aria-hidden="true" style={{ backgroundPosition: `${item.atlas[0] / 3 * 100}% ${item.atlas[1] / 2 * 100}%` }} />
            <h3>{tx(item.label)}</h3>
            <p>{tx(item.texture)}{l === 'zh' ? '，' : ', '}{tx('涮')} {tx(item.time)}</p>
            <p>{primal.share === null ? <>{tx(item.where)}{l === 'zh' ? '。' : '. '}{tx('算内脏，不算在肉里。')}</> : copy.primal(l, tx(item.where), tx(primal.label), primal.share)}</p>
          </div>
        ) : step === 'neck' ? <p className="ca-small">{tx('这是行业里的说法，不是统计数字。')}</p> : undefined} />
      <Tools><Tool icon={Info} label={tx('这些数字从哪来')} pressed={asking} onClick={() => setAsking(true)} /></Tools>
      <StepBar world={worldId} label={tx('一头牛的去向')} now={step} shown={done || sent}
        chapters={[{ id: 'whole', label: tx('看牛'), icon: Cow }, { id: 'cut', label: tx('动刀'), icon: Knife }, { id: 'share', label: tx('分份'), icon: ChartPieSlice }, { id: 'parts', label: tx('部位'), icon: MapPinArea }]} steps={steps} />
      {asking && (
        <Explain title={tx('这些数字从哪来')} closeLabel={tx('关闭')} onClose={() => setAsking(false)}>
          <p>{tx('按美国育肥肉牛的典型值，换算到 600 公斤。牛的肥瘦、修得多干净，都能让肉差出几十公斤。中国的本地黄牛个头小，出肉也少一些。')}</p>
          <p>{copy.table(l)}</p>
          <p>{tx('画出自一百多年前的德国解剖挂图，画的是一头奶牛，颜色是后来上的。部位照潮州的牛肉火锅标准来画，分界是示意，不是每块肌肉的边。')}</p>
          <p>{tx('盘子里的肉片是 AI 画的。涮几秒说的是口感，吃之前要确认熟透。')}</p>
        </Explain>
      )}
    </WorldStage>
  )
}
