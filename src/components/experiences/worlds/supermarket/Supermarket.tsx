import './styles/supermarket.css'

import { useCallback, useReducer, useRef, useState, type ReactNode } from 'react'
import { ArrowsClockwise, Eye, Info, Pause, Play, SquaresFour, Storefront, Truck } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useAudioTransport, Action, Hint, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { BARE, DAY, EVERY_STEP, LONGEST, SHORTEST, clock } from './model'
import { Scene } from './Scene'
import { useMarketSound } from './sound'
import { STEPS, openShop, type StepId } from './story'

const CHAPTERS = [
  { id: 'gap', icon: SquaresFour, label: '空位' },
  { id: 'refill', icon: Truck, label: '补货' },
  { id: 'watch', icon: Eye, label: '看空位' },
  { id: 'store', icon: Storefront, label: '整座店' },
] as const
type Chapter = (typeof CHAPTERS)[number]['id']
const CHAPTER: Record<StepId, Chapter> = { open: 'gap', behind: 'gap', day: 'refill', often: 'refill', watch: 'watch', store: 'store' }
const TITLE: Record<StepId, string> = {
  open: '冷库里有奶，货架为什么空了？',
  behind: '墙后面，还有 {n} 盒',
  day: '一小时补一趟',
  often: '多久补一趟，你来定',
  watch: '别看钟，看空位',
  store: '整座店，都是这样的空位',
}

export function Supermarket({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n()
  const incoming = useIncomingShareState()
  const [shop] = useState(() => openShop(incoming))
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const [note, setNote] = useState<'model' | 'toyota' | null>(null)
  const { audio } = useMarketSound()
  const trips = useRef<HTMLParagraphElement>(null), missed = useRef<HTMLParagraphElement>(null), slot = useRef<HTMLParagraphElement>(null), face = useRef('')
  const { step, plan } = shop, tally = shop.tally
  const syncAudio = useAudioTransport(shop.playing, step)
  // The scene reports many times a second; React only follows when a word on screen would change.
  const notify = useCallback(() => {
    const now = shop.tally
    const next = [shop.step, clock(shop.t), shop.plan.every, shop.plan.watch, now?.trips, now?.missed, shop.playing, shop.shown].join()
    if (next !== face.current) {
      face.current = next
      bump()
    }
  }, [shop])
  const act = (change: () => void) => () => {
    change()
    audio.play('tick', 0.7)
    bump()
  }
  const enter = (id: StepId) => () => {
    setNote(null)
    shop.enter(id)
    audio.play(id === 'behind' || step === 'behind' ? 'cut' : 'tick', 0.8)
    bump()
  }
  const title = (id: StepId) => tx(TITLE[id]).replace('{n}', String(BARE.cold))
  const show = act(() => shop.perform())
  const steps: Step<Chapter>[] = STEPS.map(id => ({
    id, chapter: CHAPTER[id], title: title(id), enter: enter(id),
    show: id === 'often' || id === 'watch' ? show : undefined,
    seconds: id === 'day' ? 24 : 8,
  }))
  const day = shop.day.end
  const each = Math.max(1, Math.round(day.sold / Math.max(1, day.trips)))
  const line = (): ReactNode => {
    if (step === 'open') return tx('奶一盒一盒被拿走。最后一盒没了，下一盒什么时候来？')
    if (step === 'behind') return tx('只隔一面墙。可奶不会自己走过去，要等人推一车来。')
    if (step === 'day') return tx('人少的时候够卖。傍晚人一多，二十分钟就拿空。每空手走一个人，就多一张清单。')
    if (step === 'watch') return plan.watch
      ? tx('还是没人空手走，跑的趟数少了一半。空位不是坏事，它在喊人：该补了。')
      : tx('按钟点补，每 20 分钟就得跑一趟，哪怕只少了几盒。换个办法：快空了再去。')
    if (step === 'store') return tx('一家大超市约有三万种货。全球平均，每 100 样里有 8 样在架上找不到，其中四分之一就在店里，只是没人搬过来。')
    if (!shop.shown) return tx('拖一拖。右边两叠纸，一叠是跑的趟数，一叠是空手走的人。')
    if (!tally?.missed) return tx('没人空手走了。可店员一天要跑 {a} 趟，一趟平均只补 {b} 盒。').replace('{a}', String(day.trips)).replace('{b}', String(each))
    return tx(plan.every > 60 ? '店员是轻松了，可空手走的人越堆越高。' : '跑得勤一点，空手走的人就少一截。再拖，看能不能一个都不剩。')
  }
  const time = step === 'day' || step === 'often' || step === 'watch'
  const every = (
    <Transport label={tx('多久补一趟')} value={LONGEST + SHORTEST - plan.every} min={SHORTEST} max={LONGEST} step={EVERY_STEP}
      onChange={value => {
        shop.setEvery(LONGEST + SHORTEST - value)
        audio.play('tick', 0.5)
        bump()
      }}
      start={tx('少跑')} end={tx('勤跑')} readout={tx('{n} 分钟一趟').replace('{n}', String(plan.every))} />
  )
  useShareableState({ state: shop.shared, summary: title(step) })
  return (
    <WorldStage id="supermarket" label={title('open')} controls={controls} shade="none">
      <div className="sm" data-step={step} data-en={locale === 'en' || undefined}>
        <Scene shop={shop} en={locale === 'en'} audio={audio} notify={notify} trips={trips} missed={missed} slot={slot} />
        <i className="sm-veil" key={step === 'store' ? 'veil-store' : 'veil-shelf'} />
        <p className="sm-mark" ref={trips} data-kind="trips" aria-hidden={!tally}><b>{tally?.trips ?? 0}</b> {tx('趟补货').replace(/s$/, tally?.trips === 1 ? '' : 's')}</p>
        <p className="sm-mark" ref={missed} data-kind="missed" aria-hidden={!tally}><b>{tally?.missed ?? 0}</b> {tx('人空手走')}</p>
        <p className="sm-mark" ref={slot} data-kind="slot" aria-hidden={step !== 'store'}>{tx('刚才那格奶')}</p>
        <WorldTitle key={step} opening={step === 'open'} kicker={time ? <>{tx('模拟的一天')} · {clock(shop.t)}</> : undefined} title={title(step)} text={line()}>
          {step === 'watch' && plan.watch && <Action outline icon={Info} onClick={() => setNote('toyota')}>{tx('丰田也学过这一招')}</Action>}
        </WorldTitle>
        {step === 'day' && (
          <Transport label={tx('营业时间')} value={shop.t} max={DAY} step={1} onChange={t => { shop.seek(t); bump() }}
            playing={shop.playing} onPlay={act(() => shop.toggle())} playLabel={tx(shop.playing ? '暂停' : '播放')} readout={clock(shop.t)} />
        )}
        {(step === 'often' || step === 'store') && every}
        {step === 'watch' && (
          <Tabs label={tx('什么时候去补')} value={plan.watch ? 'eye' : 'clock'} onChange={id => act(() => shop.setWatch(id === 'eye'))()}
            tabs={[{ id: 'clock', label: tx('看钟，20 分钟一趟') }, { id: 'eye', label: tx('看空位，剩 5 盒就去') }]} />
        )}
        {step === 'open' && <Hint>{tx('点一盒，拿走它')}</Hint>}
        <Tools>
          <Tool icon={Info} label={tx('这是怎么算的')} onClick={() => setNote('model')} />
          {step !== 'day' && <Tool icon={shop.playing ? Pause : Play} label={tx(shop.playing ? '暂停' : '播放')} onClick={act(() => { syncAudio(); shop.toggle() })} />}
          <Tool icon={ArrowsClockwise} label={tx('重来')} onClick={enter(step)} />
        </Tools>
        <StepBar world="supermarket" label={tx('选择看哪里')} chapters={CHAPTERS.map(c => ({ ...c, label: tx(c.label) }))} steps={steps} now={step} shown={shop.shown} />
        {note === 'model' && (
          <Explain title={tx('这是怎么算的')} closeLabel={tx('关闭')} onClose={() => setNote(null)}>
            <p>{tx('店是虚构的，数字是教学假设：一天 840 位客人，其中 360 人想买一盒奶，傍晚最多。货架放 24 盒，一趟补满。')}</p>
            <p>{tx('不管怎么拖，来的都是同样这些人、同样的时刻。变的只有补货的时间，所以多出来、少下去的，都是它造成的。')}</p>
            <p>{tx('纸比真的厚十来倍，好让一个人也看得见。整座店里的空位是示意。')}</p>
            <p>{tx('缺货的比例来自')} <a href="https://www.nacds.org/pdfs/membership/out_of_stock.pdf" target="_blank" rel="noreferrer">Gruen, Corsten</a>{tx('，三万种货来自美国食品工业协会')} <a href="https://www.fmi.org/our-research/food-industry-facts" target="_blank" rel="noreferrer">FMI</a>{tx('。')}</p>
          </Explain>
        )}
        {note === 'toyota' && (
          <Explain title={tx('丰田也学过这一招')} closeLabel={tx('关闭')} onClose={() => setNote(null)}>
            <p>{tx('1954 年，丰田读到一篇报道，说美国有工厂照着超市的办法备零件：架上被拿走多少，再补多少。那时日本几乎没有超市，他们是照着文章琢磨出来的。')}</p>
            <p>{tx('后来加上一张小卡片，写明该补什么、补多少，就成了“看板”。')} <a href="https://www.toyota-global.com/company/history_of_toyota/75years/text/taking_on_the_automotive_business/chapter2/section7/item4.html" target="_blank" rel="noreferrer">{tx('丰田 75 年史')}</a></p>
          </Explain>
        )}
      </div>
    </WorldStage>
  )
}
