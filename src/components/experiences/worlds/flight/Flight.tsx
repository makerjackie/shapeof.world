import { useCallback, useEffect, useRef, useState } from 'react'
import { AirplaneInFlight, AirplaneTakeoff, ArrowClockwise, ArrowLeft, ArrowUp, ArrowDown, Bird, HandPalm, Question, Wind } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption, readPattern } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import handUrl from './hand.bin?url'
import { kilosPerMetre, LIFTOFF, liftTonnes, PLANE, STALL, TOP_SPEED, upsideLift, wingLift } from './model'
import { CLAY, decodeOwn, encodeOwn, OWN_CODE } from './shapes'
import { Sound } from './sound'
import { ahead, PASS_TIME, Theatre, VIEWS, type Live, type News, type View, type Wing } from './theatre'
import { behindWords, handWords, overWords, runwayWords, tunnelWords, whyPages } from './words'
import './styles/flight.css'

const SHAPES = ['wing', 'plate', 'upside', 'bird', 'own'] as const satisfies readonly Wing[]
type Fact = [name: string, value: string | number, unit: string]

export function Flight({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const code = readPattern(incoming, 'own', OWN_CODE, ''), speed = readNumber(incoming, 'speed', 0, { min: 0, max: TOP_SPEED })
    live.current = { view: readOption(incoming, 'view', VIEWS, 'over'), behind: readBoolean(incoming, 'behind', false), hand: readNumber(incoming, 'hand', 0, { min: -30, max: 85 }), angle: readNumber(incoming, 'angle', 6, { min: -12, max: 22 }), shape: readOption(incoming, 'shape', SHAPES, code ? 'own' : 'wing'), own: code ? decodeOwn(code) : CLAY, speed, nose: readBoolean(incoming, 'nose', false), turn: ahead(), calm: worldPrefersReducedMotion() }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(ui.view === 'over' && !ui.behind && !arrived), [news, tell] = useState<News>({ grams: 0, carried: 0, speed: 0, height: 0, share: 1 }), [sheet, setSheet] = useState(-1), [broken, setBroken] = useState(false), [settled, setSettled] = useState(false)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.calm = calm }, [calm])
  useShareableState({ state: { view: ui.view, ...(ui.view === 'over' ? (ui.behind ? { behind: true } : {}) : ui.view === 'hand' ? { hand: Math.round(ui.hand) } : ui.view === 'tunnel' ? { shape: ui.shape, angle: Math.round(ui.angle * 2) / 2, ...(ui.shape === 'own' ? { own: encodeOwn(ui.own) } : {}) } : { speed: Math.round(ui.speed), nose: ui.nose }) } })

  const host = useRef<HTMLDivElement>(null), theatre = useRef<Theatre | null>(null), overTag = useRef<HTMLSpanElement>(null), underTag = useRef<HTMLSpanElement>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Sound | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => {
    const player = sound.current = new Sound(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const told = useRef(0)
  const tick = useCallback((delta: number, now: News) => {
    const l = live.current; told.current += delta; if (told.current < 0.1) return
    told.current = 0; tell(old => (Math.abs(old.grams - now.grams) < 4 && Math.abs(old.speed - now.speed) < 0.5 && Math.abs(old.carried - now.carried) < 0.003 && Math.abs(old.height - now.height) < 0.2 && Math.abs(old.share - now.share) < 0.01 ? old : { ...now }))
    sound.current?.update(l.view === 'over' ? { wind: 0.22, torn: 0, engine: 0.5, turning: 0.45 } : l.view === 'hand' ? { wind: 0.62 + Math.abs(l.hand) * 0.003, torn: l.hand > 40 ? 0.8 : 0.2, engine: 0.12, turning: 0 } : l.view === 'tunnel' ? { wind: 0.4, torn: l.angle >= STALL ? 1 : 0, engine: 0, turning: 0 } : { wind: (now.speed / 320) * 0.5, torn: 0, engine: 0.25 + 0.75 * Math.min(1, l.speed / 200), turning: 0.2 + 0.8 * Math.min(1, l.speed / 240) })
  }, [])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(host.current!, live.current, handUrl) } catch (error) { console.error(error); setBroken(true); return }
    t.onTick = tick; t.onMove = change; t.onReady = () => { setSettled(true); if (live.current.view === 'over' && !live.current.behind && !arrived && !live.current.calm) t.opening = 0 }
    t.onAway = () => change({ view: 'over', behind: false, speed: 0, nose: false, turn: ahead() })
    const put = (e: HTMLElement | null, at: [number, number] | null) => { if (!e) return; e.style.visibility = at ? 'visible' : 'hidden'; if (at) e.style.transform = `translate(${at[0].toFixed(1)}px, ${Math.max(at[1], e.dataset.side === 'over' && window.innerHeight <= 510 ? 152 : 0).toFixed(1)}px)` }
    t.onTags = (over, under) => { put(overTag.current, over); put(underTag.current, under) }
    return () => { t.dispose(); theatre.current = null }
  }, [tick, change, arrived])

  const enter = (view: View) => { setSheet(-1); setOpening(false); if (view !== live.current.view) change({ view, turn: ahead(), behind: false, ...(view === 'runway' ? { speed: 0, nose: false } : {}), ...(view === 'hand' ? { hand: 0 } : {}) }); else if (live.current.behind) change({ behind: false, turn: ahead() }) }
  const count = (v: number) => Math.round(v).toLocaleString(english ? 'en-US' : 'zh-CN')

  return (
    <WorldStage id="flight" label={tx('几百吨的飞机，为什么能飞？')} controls={controls} shade="none">
      <div ref={host} className="fl-stage" data-view={ui.view} data-opening={opening || undefined} data-ready={settled || undefined} />
      {broken && <p className="fl-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.view === 'over' && overView()}
      {ui.view === 'hand' && handView()}
      {ui.view === 'tunnel' && tunnelView()}
      {ui.view === 'runway' && runwayView()}
      {sheet >= 0 && sheetView()}
      <ModeBar label={tx('选择体验')} value={ui.view} onChange={enter} modes={[
        { id: 'over', label: tx('云上'), icon: AirplaneInFlight }, { id: 'hand', label: tx('伸手'), icon: HandPalm }, { id: 'tunnel', label: tx('风洞'), icon: Wind }, { id: 'runway', label: tx('起飞'), icon: AirplaneTakeoff },
      ]} />
      <Hint>{tx(ui.view === 'hand' ? '上下拖，手掌就斜起来' : ui.view === 'tunnel' ? (ui.shape === 'own' ? '拖橙色的点，捏它的形状' : '拖动翅膀，换一个角度') : '拖动转一转 · 滚轮或双指拉近')}</Hint>
      {(ui.view === 'over' || ui.view === 'runway') && <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ turn: ahead() })} /></Tools>}
    </WorldStage>
  )

  function overView() {
    if (opening) return (
      <WorldTitle opening kicker={tx('每一秒，推下去 300 吨空气')} title={tx('几百吨的飞机，为什么能飞？')} text={tx('因为它一直在把空气往下推。看它身后，云被压出了一道沟。')}>
        <Action primary icon={HandPalm} onClick={() => enter('hand')}>{tx('伸手试试风')}</Action>
        <Action icon={ArrowUp} onClick={() => { setOpening(false); if (theatre.current) theatre.current.opening = PASS_TIME; change({ behind: true }) }}>{tx('钻到它身后')}</Action>
      </WorldTitle>
    )
    const words = ui.behind ? behindWords : overWords
    return (
      <WorldTitle title={tx(words.title)} text={tx(words.text)}>
        <Facts items={ui.behind ? [[tx('小飞机降落，要离它'), 11, tx('公里')]] : [[tx('飞机有多重'), PLANE.tonnes, tx('吨')], [tx('每一秒往下推的空气'), tx('约 300'), tx('吨')]]} />
        <Action icon={ui.behind ? ArrowLeft : ArrowUp} onClick={() => change({ behind: !live.current.behind, turn: ahead() })}>{tx(ui.behind ? '回到它旁边' : '钻到它身后')}</Action>
        {!ui.behind && <Action icon={Question} onClick={() => setSheet(0)}>{tx('不是压力差吗？')}</Action>}
      </WorldTitle>
    )
  }
  function handView() {
    const words = handWords(ui.hand), grams = Math.round(news.grams / 20) * 20
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('车速'), 100, tx('公里/时')], [tx(grams < 0 ? '风按着你的手' : '风托着你的手'), count(Math.abs(grams)), tx('克')]]} />
          {ui.hand > 12 && <Action icon={Wind} onClick={() => enter('tunnel')}>{tx('换成翅膀看看')}</Action>}
        </WorldTitle>
        <Transport label={tx('手掌的角度')} value={ui.hand} min={-30} max={85} step={1} onChange={hand => change({ hand })} start={tx('放平')} end={tx('竖起来')} readout={`${Math.round(ui.hand)}°`} />
      </>
    )
  }
  function tunnelView() {
    const words = tunnelWords(ui.shape, ui.angle), measured = ui.shape === 'wing' ? wingLift(ui.angle) : ui.shape === 'upside' ? upsideLift(ui.angle) : null
    const fact: Fact = measured !== null ? [tx(measured < 0 ? '每平方米往下按' : '每平方米托起'), count(Math.round(Math.abs(kilosPerMetre(measured)) / 5) * 5), tx('公斤')] : [tx('和真机翼比，托力是'), `${Math.max(-300, Math.min(400, Math.round(news.share * 20) * 5))}%`, '']
    return (
      <>
        <Tabs label={tx('选一条翅膀')} value={ui.shape} onChange={shape => change({ shape })} tabs={[{ id: 'wing', label: tx('机翼') }, { id: 'plate', label: tx('平板') }, { id: 'upside', label: tx('倒过来') }, { id: 'bird', label: tx('海鸥') }, { id: 'own', label: tx('自己捏') }]} />
        <span ref={overTag} className="fl-tag" data-side="over" data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{tx('上面')}</b></span>
        <span ref={underTag} className="fl-tag" data-side="under" data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{tx('下面')}</b></span>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[fact]} />
          {ui.shape === 'own' ? <Action icon={ArrowClockwise} onClick={() => change({ own: CLAY })}>{tx('捏坏了，重来')}</Action> : ui.shape === 'wing' ? <Action icon={Question} onClick={() => setSheet(1)}>{tx('书上错在哪')}</Action> : ui.shape === 'bird' ? <Action icon={Bird} onClick={() => change({ shape: 'own', own: CLAY })}>{tx('我也捏一条')}</Action> : null}
        </WorldTitle>
        <Transport label={tx('翅膀的角度')} value={ui.angle} min={-12} max={22} step={0.5} onChange={angle => change({ angle })} start={tx('低头')} end={tx('抬头')} readout={`${Math.round(ui.angle)}°`} note={tx(measured !== null ? '公斤数按实测的翼型算，风速 250 公里/时' : '百分比来自这个平面模拟，只能互相比')} />
      </>
    )
  }
  function runwayView() {
    const words = runwayWords(news.speed, ui.nose, news.height, LIFTOFF), left = Math.max(0, PLANE.tonnes - liftTonnes(news.speed, 0) - (news.carried * PLANE.tonnes - liftTonnes(news.speed, 0))), up = news.height > 0.4
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('速度'), count(news.speed), tx('公里/时')], up ? [tx('离地'), count(news.height), tx('米')] : [tx('轮子还扛着'), count(left), tx('吨')]]} />
          {!up && <Action primary={news.speed >= LIFTOFF - 2 && !ui.nose} icon={ui.nose ? ArrowDown : ArrowUp} onClick={() => change({ nose: !live.current.nose })}>{tx(ui.nose ? '放下机头' : '抬机头')}</Action>}
        </WorldTitle>
        <Transport label={tx('速度')} value={ui.speed} min={0} max={TOP_SPEED} step={5} onChange={speed => change({ speed })} start={tx('停着')} end={tx('全速')} readout={`${Math.round(ui.speed)}`} />
      </>
    )
  }
  function sheetView() {
    const page = whyPages[sheet], turn = (by: number) => setSheet((sheet + by + whyPages.length) % whyPages.length)
    return (
      <Card kicker={`${sheet + 1} / ${whyPages.length}`} title={tx(page.title)} onClose={() => setSheet(-1)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
        <p>{tx(page.text)}</p>{page.url && <a href={page.url} target="_blank" rel="noreferrer">{tx(page.source!)}</a>}
      </Card>
    )
  }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="fl-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}
