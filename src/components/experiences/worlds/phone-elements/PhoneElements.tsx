import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowClockwise, ArrowRight, ArrowUUpLeft, HandGrabbing, Info, Mountains, Scales, Stack } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import one from './art/ground-one.webp'
import row from './art/ground-row.webp'
import heaps from './art/heaps.bin?url'
import phone from './art/phone.bin?url'
import paint from './art/phone.webp'
import skin from './art/rock.webp'
import rocks from './art/rocks.bin?url'
import table from './art/rocks.json'
import { HEAPS, ORE, oreKg } from './numbers'
import { Knocks } from './sound'
import { still, Theatre, type Live, type ModeId } from './theatre'
import { leftOut, openWords, partIds, parts, pullIds, pulls, rockIds, rockWords, stuff, weighWords, type PartId, type PullId, type RockId } from './words'
import './styles/PhoneElements.css'

const FILES = { phone, paint, rocks, skin, one, row, heaps, table }, MODES = ['open', 'pull', 'weigh', 'rock'] as const, WALK = 34

export function PhoneElements({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption<ModeId>(incoming, 'mode', MODES, 'open'), first = mode === 'open' && !arrived
    live.current = { mode, opening: first, apart: readNumber(incoming, 'apart', first && !quiet ? 0 : 1, { min: 0, max: 1 }), intro: first && !quiet, part: null, pull: readOption<PullId>(incoming, 'pull', pullIds, 'nd'), gone: readBoolean(incoming, 'out', false), walk: readNumber(incoming, 'walk', 0, { min: 0, max: 1 }), playing: false, rock: readOption<RockId>(incoming, 'rock', rockIds, 'one'), hand: still(), still: quiet }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [more, setMore] = useState(false), [stop, setStop] = useState(0)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number) => Math.round(v * 1000) / 1000
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'open' ? { apart: round(ui.apart) } : ui.mode === 'pull' ? { pull: ui.pull, ...(ui.gone ? { out: true } : {}) } : ui.mode === 'weigh' ? { walk: round(ui.walk) } : { rock: ui.rock }) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>()), [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const face = useMemo(() => ({ caller: tx('妈妈'), calling: tx('来电……'), missed: tx('3 个未接来电'), lost: tx('无信号'), charging: tx('正在充电') }), [tx])

  // Small sounds: a ring, a knock on the glass, parts raining down. The speaker button in the top bar turns them off too.
  const { muted } = useSiteBgm(), sound = useRef<Knocks | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; sound.current?.setOn(!muted) }, [muted])
  useEffect(() => {
    const player = sound.current = new Knocks(), wake = () => { if (!quiet.current) player.start() }, sleep = () => player.setOn(!document.hidden && !quiet.current)
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake); document.addEventListener('visibilitychange', sleep)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); document.removeEventListener('visibilitychange', sleep); player.dispose(); sound.current = null }
  }, [])

  const told = useRef(0), clock = useRef(0), auto = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current; if (!t?.ready) return; clock.current += delta
    if (l.intro) { const s = clock.current - 1.1; l.apart = s <= 0 ? 0 : s >= 3 ? 1 : (k => k * k * (3 - 2 * k))(s / 3); if (s >= 3) l.intro = false }
    if (l.mode === 'pull' && auto.current > 0) { auto.current -= delta; if (auto.current <= 0) l.gone = true }
    if (l.mode === 'weigh' && l.playing) { l.walk = Math.min(1, l.walk + delta / WALK); if (l.walk >= 1) l.playing = false }
    if (t.faults) sound.current?.follow(t.faults.heard)
    told.current += delta; if (told.current > 0.08) { told.current = 0; setStop(t.stop); show(old => old.apart === l.apart && old.gone === l.gone && old.walk === l.walk && old.playing === l.playing && old.intro === l.intro ? old : { ...l }) }
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, FILES, live.current, marks.current) } catch { setBroken(true); return }
    t.onTick = tick; t.onPick = part => change({ part }); return () => { t.dispose(); theatre.current = null }
  }, [tick, change])
  useEffect(() => { theatre.current?.name(face) }, [face])

  const enter = (mode: ModeId) => { auto.current = mode === 'pull' && !calm ? 3.4 : 0; change({ mode, opening: false, intro: false, part: null, hand: still(), ...(mode === 'open' ? { apart: 1 } : mode === 'pull' ? { gone: calm } : mode === 'weigh' ? { walk: 0, playing: false } : { rock: 'one' }) }) }
  const take = (pull: PullId) => { auto.current = calm ? 0 : 2.4; change({ mode: 'pull', opening: false, intro: false, part: null, pull, gone: calm, hand: still() }) }
  const mark = (id: string, children: React.ReactNode, kind = '') => <div key={id} className={`pe-mark ${kind}`} ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}>{children}</div>
  const count = (v: number) => v >= 0.1 ? `${v >= 9.95 ? Math.round(v) : v.toFixed(1)} ${tx('克')}` : `${+(v * 1000).toPrecision(2)} ${tx('毫克')}`

  return (
    <WorldStage id="phone-elements" label={tx('你的手机是石头变的')} controls={controls} shade={ui.mode === 'open' && ui.opening ? 'side' : 'ends'}>
      <div ref={host} className="pe-stage" data-draw={ui.mode === 'pull' && ui.pull === 'in' || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="pe-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.mode === 'open' && openView()}
      {ui.mode === 'pull' && pullView()}
      {ui.mode === 'weigh' && weighView()}
      {ui.mode === 'rock' && rockView()}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'open', label: tx('拆开'), icon: Stack }, { id: 'pull', label: tx('抽走一种'), icon: HandGrabbing }, { id: 'weigh', label: tx('称一称'), icon: Scales }, { id: 'rock', label: tx('看石头'), icon: Mountains },
      ]} />
      <Hint>{ui.mode === 'pull' && ui.pull === 'in' ? tx('在屏幕上划划看') : tx('拖动，转着看')}</Hint>
      <Tools>
        <Tool icon={Info} label={tx('数字怎么来的')} onClick={() => setMore(true)} />
        <Tool icon={ArrowClockwise} label={tx('重来')} onClick={() => { const { mode, pull } = live.current; if (mode === 'pull') take(pull); else change({ hand: still(), part: null, ...(mode === 'open' ? { apart: 1 } : mode === 'weigh' ? { walk: 0, playing: false } : {}) }) }} />
      </Tools>
      {more && <Explain title={tx('数字怎么来的')} closeLabel={tx('关闭')} onClose={() => setMore(false)}>{leftOut.map(w => <section key={w.title}><h3>{tx(w.title)}</h3><p>{tx(w.text)}</p></section>)}</Explain>}
    </WorldStage>
  )

  function openView() {
    const p = ui.part ? parts[ui.part] : null, w = openWords[ui.apart > 0.4 ? 'apart' : 'whole']
    return (
      <>
        {ui.opening ? <WorldTitle opening kicker={tx('一部手机 · 40 公斤石头')} title={tx('你的手机是石头变的')} text={tx('为了造它，要挖开大约 40 公斤石头，和一个 12 岁的孩子差不多重。快一半，只为了一粒不到 1 毫米的金。')}><Action primary icon={HandGrabbing} onClick={() => take('nd')}>{tx('抽走一种元素试试')}</Action><Action icon={Stack} onClick={() => change({ opening: false, intro: false, apart: 1 })}>{tx('先看看里面')}</Action></WorldTitle>
          : <><WorldTitle title={tx(w.title)} text={tx(w.text)} /><Transport label={tx('拆开多少')} value={ui.apart} onChange={apart => change({ apart, intro: false })} start={tx('合上')} end={tx('拆开')} /></>}
        {partIds.filter(id => parts[id].symbol).map(id => mark(`tile-${id}`, <><i /><button type="button" className="pe-tile" aria-pressed={ui.part === id} aria-label={`${tx(parts[id].name)} · ${tx(parts[id].title)}`} onClick={() => change({ part: ui.part === id ? null : id, opening: false, intro: false, apart: 1 })}><small>{parts[id].number}</small><b>{parts[id].symbol}</b></button></>, 'is-tile'))}
        {p && !ui.opening && <Card kicker={p.symbol && `${p.symbol} · ${tx(p.name)}`} title={tx(p.title)} onClose={() => change({ part: null })} closeLabel={tx('关闭')}><p>{tx(p.text)}</p>{p.pull && <Action icon={HandGrabbing} onClick={() => take(p.pull!)}>{english ? `Take out the ${tx(p.name).toLowerCase()}` : `把${p.name}抽走`}</Action>}</Card>}
      </>
    )
  }
  function pullView() {
    const p = pulls[ui.pull], w = ui.gone ? p.gone : p.works, next = pullIds[(pullIds.indexOf(ui.pull) + 1) % pullIds.length]
    return (
      <>
        <Tabs label={tx('抽走哪一种')} value={ui.pull} onChange={take} tabs={pullIds.map(id => ({ id, label: english ? pulls[id].symbol : pulls[id].name }))} />
        <WorldTitle title={tx(w.title)} text={tx(w.text)}>
          {ui.gone ? <Action icon={ArrowUUpLeft} onClick={() => { auto.current = 0; change({ gone: false }) }}>{tx('放回去')}</Action> : <Action primary icon={HandGrabbing} onClick={() => { auto.current = 0; change({ gone: true }) }}>{english ? `Take out the ${tx(p.name).toLowerCase()}` : `抽走${p.name}`}</Action>}
          {ui.gone && <Action primary icon={ArrowRight} onClick={() => take(next)}>{english ? `Next: ${tx(pulls[next].name).toLowerCase()}` : `下一种：${pulls[next].name}`}</Action>}
        </WorldTitle>
        {mark('lump', <><b>{p.symbol}</b><span>{tx(p.name)}<small>{p.much ? tx(p.much) : tx('极少一点')}</small></span></>, 'is-lump')}
      </>
    )
  }
  function weighView() {
    const h = stop > 0 ? HEAPS[stop - 1] : null, last = h?.id === 'gold', s = h && stuff[h.id]
    return (
      <>
        <WorldTitle title={s ? tx(s.name) : tx(weighWords.all.title)} text={s ? tx(s.text || ' ') : tx(weighWords.all.text)}>
          {h && <p className="pe-big">{h.id === 'palladium' ? tx('不到 1 毫克') : <><small>{tx('大约')}</small>{count(h.grams)}</>}</p>}
          {last && <Action primary icon={Mountains} onClick={() => change({ mode: 'rock', rock: 'sort', hand: still() })}>{tx('看看为它挖了多少石头')}</Action>}
        </WorldTitle>
        {HEAPS.map(x => mark(`heap-${x.id}`, <>{tx(stuff[x.id].name)}</>, `is-heap${h?.id === x.id ? ' is-now' : ''}`))}
        <Transport label={tx('走到哪一堆')} value={ui.walk} onChange={walk => change({ walk, playing: false })} playing={ui.playing} onPlay={() => change(live.current.walk > 0.999 ? { walk: 0, playing: true } : { playing: !live.current.playing })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('全部')} end={tx('一粒金')} />
      </>
    )
  }
  function rockView() {
    const w = rockWords[ui.rock], names = ORE.map(id => stuff[id].name)
    return (
      <>
        <Tabs label={tx('怎么看这堆石头')} value={ui.rock} onChange={rock => change({ rock, hand: still() })} tabs={[{ id: 'one', label: tx('一整堆') }, { id: 'sort', label: tx('按金属分开') }, { id: 'old', label: tx('旧手机') }]} />
        <WorldTitle title={tx(w.title)} text={tx(w.text)}>
          {ui.rock === 'one' && <Action primary icon={ArrowRight} onClick={() => change({ rock: 'sort', hand: still() })}>{tx('都是为了哪些金属')}</Action>}
          {ui.rock === 'sort' && <Action primary icon={ArrowRight} onClick={() => change({ rock: 'old', hand: still() })}>{tx('有没有省事的办法')}</Action>}
        </WorldTitle>
        {oreKg.map((kg, i) => mark(`ore-${i}`, <>{names[i] ? tx(names[i]) : tx('其他')}<b>{Math.round(kg)}<small>{tx('公斤')}</small></b></>, `is-ore${i ? '' : ' is-now'}`))}
        {mark('old-ore', <>{tx('金矿石')}<b>330<small>{tx('公斤')}</small></b></>, 'is-ore')}{mark('old-phones', <>{tx('旧手机')}<b>159<small>{tx('部')}</small></b></>, 'is-ore is-now')}
      </>
    )
  }
}
export type { PartId }
