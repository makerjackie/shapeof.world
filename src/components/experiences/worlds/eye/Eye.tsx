import { useEffect, useMemo, useRef, useState } from 'react'
import { Aperture, ArrowUUpLeft, Brain, CreditCard, Eye as EyeIcon, EyeSlash, Eyeglasses, MoonStars, Question, X } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, Pin, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { brightness, card, laser, lengthFor, look, pupilFor, refraction, rest, rodShare } from './optics'
import { flight, layout, places, sky, start, steps, type Control, type PinSpot, type PlaceId, type Settings, type Size, type StepId } from './places'
import { Scene } from './Scene'
import { duskPupil } from './section'
import { useStage } from './useStage'
import './styles/eye.css'

const longest = 28, strongest = 8, moon = 0.52
type Reading = { place: PlaceId; pins: PinSpot[]; size: Size | null }

export function Eye({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), abroad = tx('度') !== '度'
  // A shared link opens where the sender was.
  const [set, setSet] = useState<Settings>(() => {
    const place = readOption(incoming, 'place', ['', ...places] as const, '')
    return { ...start, place: place || 'pupil', opening: !place, light: readNumber(incoming, 'light', start.light, { min: 0, max: 1 }), signal: readBoolean(incoming, 'signal', false), filled: readBoolean(incoming, 'filled', false), step: readOption(incoming, 'step', steps, 'long'), length: readNumber(incoming, 'length', rest.length, { min: rest.length, max: longest }), near: readNumber(incoming, 'near', 0, { min: 0, max: 3 }), glasses: readNumber(incoming, 'glasses', 0, { min: -strongest, max: 0 }), cut: readNumber(incoming, 'cut', 0, { min: 0, max: strongest }), side: readOption(incoming, 'side', ['right', 'left'] as const, 'right') }
  })
  const control = useRef<Control>(null!); control.current ??= { set: { ...set }, paused: false, pointer: { x: 0, y: 0 }, pressed: false, flight: 0, turn() {}, zoom() {}, still() {} }
  const stage = useRef<HTMLDivElement>(null), [reading, setReading] = useState<Reading>({ place: set.place, pins: [], size: null }), [picked, setPicked] = useState<string | null>(null), [behind, setBehind] = useState(false), [why, setWhy] = useState(false)
  useStage(stage, control)
  const change = (part: Partial<Settings>) => { Object.assign(control.current.set, part); setSet(now => ({ ...now, ...part })) }
  const { place, opening, step } = set
  useShareableState({ state: opening ? {} : { place, ...(place === 'pupil' ? { light: round(set.light) } : place === 'retina' ? set.signal ? { signal: true, ...(set.filled ? { filled: true } : {}) } : {} : place === 'myopia' ? { step, length: round(set.length), ...(step === 'near' ? { near: round(set.near) } : step === 'glasses' ? { glasses: round(set.glasses) } : step === 'laser' ? { cut: round(set.cut) } : {}) } : { side: set.side }) } })
  const book = useMemo(() => ({ heading: tx('静夜思'), lines: [tx('床前明月光'), tx('疑是地上霜'), tx('举头望明月'), tx('低头思故乡')] }), [tx])

  const go = (id: PlaceId) => { setPicked(null); setWhy(false); setBehind(false); control.current.flight = 0; change({ place: id, opening: false, signal: false, filled: false, ...(id === 'blind' ? { found: false, moon: 0 } : {}) }) }
  const dive = () => { setPicked(null); control.current.flight = flight; change({ opening: false, signal: false }) }
  // The flight ends inside the eye without a click.
  const read = (next: Reading) => { setReading(next); const { place } = control.current.set; setSet(now => now.place === place ? now : { ...now, place }) }
  const turnBack = () => { control.current.turn(behind ? Math.PI : -Math.PI, 0); setBehind(!behind); setPicked(null) }
  const toStep = (id: StepId) => { rest_(); if (control.current.set.place !== 'myopia') go('myopia'); setWhy(false); change({ step: id, near: 0, glasses: 0, cut: 0, ...(id === 'long' ? { length: rest.length } : (id === 'glasses' || id === 'laser') && set.length < rest.length + 0.15 ? { length: lengthFor(-3) } : {}) }) }
  const toRetina = (signal: boolean) => { rest_(); const now = control.current.set; if (!signal && now.place === 'pupil' && control.current.flight <= 0) { dive(); return } if (now.place !== 'retina') go('retina'); setPicked(null); change({ signal, filled: false }) }
  /** Moves a slider for someone who would rather watch. */
  const moving = useRef(0), rest_ = () => cancelAnimationFrame(moving.current)
  useEffect(() => rest_, [])
  const slide = (key: 'light' | 'length' | 'near' | 'glasses' | 'cut', to: number) => {
    rest_(); if (worldPrefersReducedMotion()) { change({ [key]: to }); return }
    const from = control.current.set[key], began = performance.now()
    const run = (t: number) => { const k = Math.min(1, (t - began) / 1100), e = 1 - (1 - k) ** 3; change({ [key]: from + (to - from) * e }); if (k < 1) moving.current = requestAnimationFrame(run) }
    change({ [key]: from + (to - from) * 0.06 }); moving.current = requestAnimationFrame(run)
  }

  const degrees = (d: number) => abroad ? `${d > 0.04 ? '−' : ''}${Math.abs(d).toFixed(1)} D` : `${Math.round(d * 10) * 10} ${tx('度')}`
  const mm = (x: number) => `${x.toFixed(1)} ${tx('毫米')}`
  const level = brightness(set.light), pupil = pupilFor(level), rods = rodShare(level), now = look({ length: set.length, near: set.near, glasses: set.glasses, cornea: laser(set.cut).cornea, pupil: duskPupil }), short = -refraction(set.length), smear = now.blur * 180 / Math.PI
  const live = reading.place === place ? place : null, flying = control.current.flight > 0, size = reading.size, frame = size && live === 'myopia' ? layout(size, step === 'glasses') : null, night = size && live === 'blind' ? sky(size, set.side) : null
  const parts: Record<string, { label: string; title: string; text: string }> = {
    spot: { label: tx('黄斑'), title: tx('看清东西，全靠这一小块'), text: tx('最清楚的中心直径约 1.5 毫米，比一粒芝麻还小。你想看哪里，眼球就把哪里转到这上面。') },
    disc: { label: tx('盲点'), title: tx('这里是个洞'), text: tx('约一百万根神经在这里汇成一束，穿出眼球。这里没有感光细胞，落在上面的画面你永远看不到。') },
    vessel: { label: tx('血管'), title: tx('血管挡在前面'), text: tx('它们铺在感光细胞前面，影子一直落在你眼里。影子从来不动，脑子就当它不存在。') },
    lens: { label: tx('晶状体'), title: tx('一颗吊着的透镜'), text: tx('几百根细丝把它吊在正中间。细丝拉紧，它就扁，看得远；细丝放松，它自己鼓起来，看得近。') },
  }

  const here = opening ? 'open' : place === 'pupil' ? 'light' : place === 'retina' ? set.signal ? 'sent' : 'lands' : place === 'myopia' ? step : 'blind'
  const done = { open: false, light: Math.abs(set.light - start.light) > 0.04, lands: false, sent: set.filled, long: short >= 0.12, near: set.near > 0.2, glasses: set.glasses < -0.2, laser: set.cut > 0.2, blind: set.found }[here]
  const vanish = () => change({ found: true, moon: control.current.set.moon })
  const line: Step<PlaceId>[] = [
    { id: 'open', chapter: 'pupil', title: tx('近视，是眼睛哪里变了？'), enter: () => { rest_(); setPicked(null); setWhy(false); control.current.flight = 0; change({ place: 'pupil', opening: true, light: start.light }) } },
    { id: 'light', chapter: 'pupil', title: tx('亮了收，暗了放'), enter: () => { rest_(); go('pupil'); change({ light: start.light }) }, show: () => slide('light', 0.12) },
    { id: 'lands', chapter: 'retina', title: tx('世界是倒着落进来的'), enter: () => toRetina(false) },
    { id: 'sent', chapter: 'retina', title: tx('只有一小块清楚'), enter: () => toRetina(true), show: () => change({ filled: true }) },
    { id: 'long', chapter: 'myopia', title: tx('眼球变长'), enter: () => toStep('long'), show: () => slide('length', rest.length + card) },
    { id: 'near', chapter: 'myopia', title: tx('看近看远'), enter: () => toStep('near'), show: () => slide('near', 3) },
    { id: 'glasses', chapter: 'myopia', title: tx('戴眼镜'), enter: () => toStep('glasses'), show: () => { const need = refraction(control.current.set.length); slide('glasses', need / (1 + 0.012 * need)) } },
    { id: 'laser', chapter: 'myopia', title: tx('激光手术'), enter: () => toStep('laser'), show: () => slide('cut', -refraction(control.current.set.length)) },
    { id: 'blind', chapter: 'blind', title: tx('让月亮消失'), enter: () => { rest_(); go('blind') }, show: vanish, seconds: 14 },
  ]

  return (
    <WorldStage id="eye" label={tx('近视，是眼睛哪里变了？')} controls={controls} shade={opening ? 'side' : 'ends'}>
      <div ref={stage} className="ey-stage" data-place={place} data-signal={set.signal || undefined} data-why={why || undefined}><Scene control={control} book={book} onRead={read} /></div>

      {opening && <WorldTitle opening title={tx('近视，是眼睛哪里变了？')} text={tx('从瞳孔钻进去，看看世界落在眼底是什么样子。')} />}

      {!opening && live === 'pupil' && !flying && <>
        <WorldTitle title={rods >= 1 ? tx('太暗，颜色没了') : rods > 0 ? tx('颜色正在变淡') : tx('亮了收，暗了放')}
          text={rods >= 1 ? tx('这时只剩视杆细胞在看。它们很灵，但不认颜色，所以夜里的花是灰的。') : rods > 0 ? tx('认颜色的视锥细胞快看不见了，不认颜色的视杆细胞正在接班。') : tx('瞳孔开到最大，进来的光也只多十几倍。白天和黑夜差上亿倍，剩下的靠眼底的细胞换班。')} />
        <Readout rows={[[tx('瞳孔'), mm(pupil)], [tx('比正午多进光'), `${((pupil / pupilFor(brightness(1))) ** 2).toFixed(1)} ${tx('倍')}`], [tx('谁在看'), rods >= 1 ? tx('视杆') : rods > 0 ? tx('视锥和视杆') : tx('视锥')]]} />
        <Transport label={tx('亮度')} value={set.light} onChange={light => { rest_(); change({ light }) }} start={tx('星光')} end={tx('正午')} readout={level < 0.003 ? tx('星光') : level < 0.3 ? tx('月光') : level < 15 ? tx('路灯') : level < 400 ? tx('屋里') : level < 5000 ? tx('阴天') : tx('太阳下')} />
      </>}

      {!opening && live === 'retina' && <>
        {!set.signal ? <WorldTitle key="lands" title={tx('世界是倒着落进来的')} text={tx('月亮落在下面，马路跑到上面，还顺着眼球弯着。眼睛里的画面，一直是这样。')} />
          : <WorldTitle key={set.filled ? 'filled' : 'sent'} title={set.filled ? tx('你以为看到的') : tx('只有一小块清楚')} text={set.filled ? tx('眼睛一秒跳三次左右。脑子把零碎的画面拼起来，顺手把洞也填上，还从来不告诉你。') : tx('眼睛看向哪里，哪里才清楚。越往边上格子越大，旁边还有个洞。')}><Action outline icon={set.filled ? X : Brain} onClick={() => change({ filled: !set.filled })}>{set.filled ? tx('拿掉脑子补的') : tx('让脑子补上')}</Action></WorldTitle>}
        {!set.signal && reading.pins.map(p => parts[p.id] && p.id !== picked && <Pin key={p.id} label={parts[p.id]!.label} x={p.x} y={p.y} always onClick={() => setPicked(p.id)} />)}
        {picked && parts[picked] && <Card kicker={parts[picked]!.label} title={parts[picked]!.title} onClose={() => setPicked(null)} closeLabel={tx('关闭')}><p>{parts[picked]!.text}</p></Card>}
        <Tools>{!set.signal && <Tool icon={ArrowUUpLeft} label={behind ? tx('看眼底') : tx('回头看晶状体')} onClick={turnBack} />}</Tools>
      </>}

      {!opening && live === 'myopia' && <>
        {step === 'long' && <>
          {short < 0.12 ? <WorldTitle title={tx('眼睛没坏，是长长了')} text={tx('正常的眼睛，远处的光正好在眼底聚成一点。把眼球拉长一张银行卡的厚度，看看会怎样。')}><Action outline icon={CreditCard} onClick={() => slide('length', rest.length + card)}>{tx('拉长 0.76 毫米')}</Action></WorldTitle>
            : <WorldTitle title={tx('才长 {n} 毫米').replace('{n}', (set.length - rest.length).toFixed(2))} text={smear > moon ? tx('光还聚在老地方，眼底却退后了，一个点就散成一片。现在一盏远处的灯，看着有 {n} 个满月那么宽。').replace('{n}', (smear / moon).toFixed(1)) : tx('光还聚在老地方，眼底却退后了，一个点就散成一片。')}><Action outline icon={Question} onClick={() => setWhy(true)}>{tx('为什么会长长')}</Action></WorldTitle>}
          {!why && <Transport label={tx('眼球长度')} value={set.length} min={rest.length} max={longest} step={0.01} onChange={length => { rest_(); change({ length }) }} start={tx('正常')} end={tx('高度近视')} />}
        </>}
        {step === 'near' && <>
          <WorldTitle title={short > 0.5 ? tx('凑近了，反而省力') : tx('看近处，晶状体会鼓')} text={short > 0.5 ? tx('近视的眼睛本来就对着近处，所以看书很清楚，街上才是糊的。') : tx('小肌肉一收，晶状体鼓起来，书清楚了，街上就糊了。远近不能同时看清，脑子会帮你忘掉这件事。')} />
          <Transport label={tx('看多远')} value={set.near} max={3} step={0.01} onChange={near => { rest_(); change({ near }) }} start={tx('街上')} end={tx('书上')} readout={set.near < 0.2 ? tx('远处') : `${Math.round(100 / set.near)} ${tx('厘米')}`} note={tx('晶状体的变形画大了 2 倍')} />
        </>}
        {step === 'glasses' && <>
          <WorldTitle title={now.defocus > 0.12 ? tx('还差一点，再加') : now.effort > 0.25 ? tx('加过头了') : tx('聚点回到眼底')} text={now.defocus > 0.12 ? tx('凹透镜先把光推开一点，再让它进眼睛。推得越开，聚点越靠后。') : now.effort > 0.25 ? tx('看着还是清楚的，可晶状体得一直使劲往回拉。眼镜不是越重越好。') : tx('街上清楚了。眼球还是那么长，摘下眼镜，又会糊。')} />
          <Transport label={tx('镜片度数')} value={-set.glasses} max={strongest} step={0.05} onChange={x => { rest_(); change({ glasses: -x }) }} start={tx('不戴')} end={degrees(strongest)} note={tx('度数和治疗，问眼科医生')} />
        </>}
        {step === 'laser' && <>
          <WorldTitle title={now.defocus > 0.12 ? tx('削的是角膜') : now.effort > 0.25 ? tx('削多了，也不行') : tx('清楚了，眼球没变短')} text={now.defocus > 0.12 ? tx('激光把最前面这层透明的角膜削平一点，光就聚得靠后。') : now.effort > 0.25 ? tx('角膜太平，光聚到了眼底后面，晶状体得一直帮忙。削掉的长不回来。') : tx('只削掉 {n} 微米，一根头发丝粗 70 左右。可眼球还是那么长，高度近视的眼底风险还在，检查不能停。').replace('{n}', String(Math.round(laser(set.cut).depth)))} />
          <Transport label={tx('削掉多少')} value={set.cut} max={strongest} step={0.05} onChange={cut => { rest_(); change({ cut }) }} start={tx('不削')} end={`${Math.round(laser(strongest).depth)} ${tx('微米')}`} note={tx('只讲原理。能不能做，问眼科医生')} />
        </>}
        {!why && <Readout rows={[(step === 'long' || step === 'near') && [tx('眼球长'), mm(set.length)], [tx('近视'), short < 0.05 ? tx('没有') : degrees(short)], step === 'glasses' && [tx('镜片'), degrees(-set.glasses)], step === 'laser' && [tx('削掉'), `${Math.round(laser(set.cut).depth)} ${tx('微米')}`], step !== 'long' && [tx('晶状体出力'), now.effort < 0.05 ? tx('歇着') : degrees2(now.effort)]]} />}
        {frame && <>
          <span className="ey-tag is-view" data-side={size?.upright ? 'before' : undefined} style={size?.upright ? { left: frame.view.x - frame.view.r * 0.82, top: frame.view.y + frame.view.r * 0.57 } : { left: frame.view.x, top: frame.view.y + frame.view.r }}>{tx('你看到的')}</span>
          <span className="ey-tag" style={{ left: frame.loupe.x, top: frame.loupe.y + frame.loupe.r }}>{step === 'laser' ? tx('放大看角膜') : tx('放大看眼底')}</span>
        </>}
        {reading.pins.map(p => p.to && <i key={`${p.id}-line`} className="ey-line" data-experience-overlay="true" style={{ left: p.x, top: p.y, width: Math.hypot(p.to.x - p.x, p.to.y - p.y), transform: `rotate(${Math.atan2(p.to.y - p.y, p.to.x - p.x)}rad)` }} />)}
        {reading.pins.map(p => <span key={p.id} className="ey-part" data-side={p.side} style={{ left: p.x, top: p.y }}>{{ cornea: tx('角膜'), lens: tx('晶状体'), retina: tx('视网膜'), nerve: tx('视神经') }[p.id]}</span>)}
        {why && <Card kicker={tx('近视的原因')} title={tx('眼球为什么会长长')} onClose={() => setWhy(false)} closeLabel={tx('关闭')}>
          <p>{tx('遗传和环境都有份，没法只怪一件事。')}</p>
          <p>{tx('多去户外，证据最扎实。广州的小学每天加一节 40 分钟的户外课，三年里新近视的孩子占 30.4%，没加的学校是 39.5%。')}</p>
          <p>{tx('长时间盯着近处也有关系，但弱一些，而且不只是手机，看书写作业也算。')}</p>
          <p>{tx('2025 年全国学生近视率 49.9%，2018 年是 53.6%。')}</p>
          <p>{tx('孩子的度数和治疗，问眼科医生。')}</p>
        </Card>}
      </>}

      {!opening && live === 'blind' && <>
        <Tabs label={tx('用哪只眼')} value={set.side} onChange={side => change({ side, found: false, moon: 0 })} tabs={[{ id: 'right', label: tx('用右眼') }, { id: 'left', label: tx('用左眼') }]} />
        {!set.found ? <WorldTitle title={tx('让月亮消失')} text={(size?.upright ? tx('捂住{a}眼，手机举到眼前约 20 厘米。{b}眼盯住那盏灯，别去看月亮。飘着飘着，月亮会忽然没了。') : tx('捂住{a}眼，{b}眼一直盯着那盏灯，别去看月亮。飘着飘着，月亮会忽然没了。')).replace('{a}', set.side === 'right' ? tx('左') : tx('右')).replace('{b}', set.side === 'right' ? tx('右') : tx('左'))}><Action outline icon={EyeSlash} onClick={vanish}>{tx('它不见了')}</Action></WorldTitle>
          : <WorldTitle title={tx('你一直有这么大一个洞')} text={tx('横着能排下 10 个满月。平时没发现，是脑子拿周围的夜空把它补上了，连飞机云都接得好好的。')}><Action outline icon={MoonStars} onClick={() => change({ found: false })}>{tx('再来一次')}</Action></WorldTitle>}
        {night && !set.found && <span className="ey-tag is-star" style={{ left: night.star.x, top: night.star.y - night.r * 0.92 }}>{tx('盯着我')}</span>}
      </>}

      <StepBar world="eye" label={tx('去哪里看')} steps={line} now={here} shown={done} chapters={[{ id: 'pupil', label: tx('瞳孔'), icon: Aperture }, { id: 'retina', label: tx('眼底'), icon: EyeIcon }, { id: 'myopia', label: tx('近视'), icon: Eyeglasses }, { id: 'blind', label: tx('盲点'), icon: MoonStars }]} />
      <Hint>{live === 'blind' ? tx('月亮也可以拖着走') : live === 'retina' && set.signal ? tx('格子画大了 5 倍 · 滑一滑，换个地方看') : live === 'pupil' ? tx('它会跟着你看 · 滚轮或双指放大') : tx('拖动旋转 · 滚轮或双指放大')}</Hint>
    </WorldStage>
  )
  function degrees2(d: number) { return abroad ? `${d.toFixed(1)} D` : `${Math.round(d * 10) * 10} ${tx('度')}` }
}
const round = (x: number) => Math.round(x * 1000) / 1000
