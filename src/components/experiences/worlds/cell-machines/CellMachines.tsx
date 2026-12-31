import { useWorldCue } from '~/components/experiences/world-kit/feedback'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowRight, Dna, Footprints, Gauge, HandTap, Lightning, PersonSimpleWalk, Play, UsersFour, Wrench } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import body from './art/body.bin?url'
import copier from './art/copier.bin?url'
import crowd from './art/crowd.bin?url'
import ribosome from './art/ribosome.bin?url'
import road from './art/road.bin?url'
import { FOLDED, LETTERS, names, outcome, read, swap, WEAK, WEAK_WORD, wordAt, words } from './code'
import { FULL_RATE, STALL, STEP } from './gait'
import { modes, type Letter, type Live, type ModeId } from './place'
import { Theatre } from './theatre'
import { now } from './whole'
import { outcomes } from './words'
import './styles/cell-machines.css'

type Seen = { steps: number; eaten: number; pull: number; held: boolean; rate: number; falls: number; made: number; playing: boolean; halted: boolean; copied: number; real: boolean; right: number; took: number; waits: string }
const blank: Seen = { steps: 0, eaten: 0, pull: 0, held: false, rate: 0, falls: 0, made: 266, playing: true, halted: false, copied: 0, real: false, right: 0, took: 0, waits: '' }
/** The slider runs evenly from one step a second to a hundred. */
const paceAt = (k: number) => k <= 0.02 ? 0 : 10 ** ((k - 0.02) / 0.98 * 2), sliderAt = (rate: number) => rate ? 0.02 + 0.98 * Math.log10(rate) / 2 : 0

const every = LETTERS.flatMap(a => LETTERS.flatMap(b => LETTERS.map(c => a + b + c)))

export function CellMachines({ controls }: { controls: ExperienceControls }) {
  const cue = useWorldCue()
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const mode = readOption(incoming, 'mode', ['', ...modes] as const, ''), rate = readNumber(incoming, 'rate', 0, { min: 0, max: FULL_RATE })
    live.current = { mode: mode || 'walk', started: mode !== '', still: worldPrefersReducedMotion(), rate, real: readBoolean(incoming, 'real', false), letters: readOption(incoming, 'letters', every, WEAK_WORD), copy: readOption(incoming, 'copy', ['short', 'all'] as const, 'short'), far: readOption(incoming, 'far', ['cell', 'nerve', 'you'] as const, 'cell'), hour: readNumber(incoming, 'hour', -1, { min: -1, max: 24 }) }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [seen, look] = useState<Seen>(blank), [broken, setBroken] = useState(false), [by, setBy] = useState(false), [slip, setSlip] = useState('')
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), told = useRef(0), from = useRef(0)
  useShareableState({ state: !ui.started ? {} : ui.mode === 'walk' ? { mode: 'walk', ...(ui.rate ? { rate: Math.round(ui.rate * 10) / 10 } : {}), ...(ui.real ? { real: true } : {}) } : ui.mode === 'whole' ? { mode: 'whole', ...(ui.far !== 'cell' ? { far: ui.far } : {}), ...(ui.far === 'you' && ui.hour >= 0 ? { hour: Math.round(ui.hour * 4) / 4 } : {}) } : { mode: ui.mode, ...(ui.mode === 'copy' && ui.copy === 'all' ? { copy: 'all' } : {}), ...(ui.mode === 'make' && ui.letters !== WEAK_WORD ? { letters: ui.letters } : {}) } })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const tick = useCallback((dt: number) => {
    told.current += dt; if (told.current < 0.1) return
    told.current = 0; const s = theatre.current?.street, f = theatre.current?.factory, c = theatre.current?.copier
    look(old => {
      const next: Seen = { ...old }
      if (s) Object.assign(next, { steps: Math.floor(s.walk.walked + 1e-6) - from.current, eaten: s.walk.eaten, pull: Math.round(s.pull * 10) / 10, held: s.held, rate: Math.round(s.walk.rate * 10) / 10, falls: s.falls })
      if (f) Object.assign(next, { made: Math.floor(f.made), playing: f.playing, halted: f.halted })
      if (c) Object.assign(next, { copied: Math.floor(live.current.copy === 'all' ? c.opened - 220 : c.wrote - 260), real: c.real, right: c.right, took: Math.round(c.took * 10) / 10, waits: c.hand ? c.waiting : '' })
      return (Object.keys(next) as (keyof Seen)[]).every(k => next[k] === old[k]) ? old : next
    })
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { road, crowd, ribosome, copier, body }, live.current) } catch (e) { console.error(e); setBroken(true); return }
    t.onTick = tick; return () => { t.dispose(); theatre.current = null }
  }, [tick])
  const feed = useCallback(() => { const walk = theatre.current?.street?.walk; if (!walk) return; if (live.current.rate) change({ rate: 0 }); walk.feed() }, [change])
  const start = () => { const walk = theatre.current?.street?.walk; if (walk) { from.current = Math.ceil(walk.walked); walk.eaten = 0 } change({ started: true, mode: 'walk', rate: 0 }) }
  useEffect(() => { const s = theatre.current?.street; if (s) { const weak = outcome(ui.letters) === 'ill'; if (s.weak !== weak) { s.weak = weak; s.falls = 0; s.since = s.walk.walked } } }, [ui.letters, ui.mode])
  const enter = (mode: ModeId) => { if (mode === 'walk' && !live.current.started) return start(); if (by) { const c = theatre.current?.copier; if (c) c.hand = false; setBy(false); setSlip('') } change({ mode, started: true }) }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code !== 'Space' || e.repeat || live.current.mode !== 'walk' || !live.current.started || (e.target as HTMLElement)?.closest?.('button, input, a, [role="dialog"]')) return; e.preventDefault(); feed() }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [feed])

  return (
    <WorldStage id="cell-machines" label={tx('谁在你身体里走路？')} controls={controls} shade={ui.started ? 'ends' : 'side'}>
      <div ref={host} className="cm-stage" data-mode={ui.mode} data-started={ui.started || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="cm-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {!ui.started && <WorldTitle opening title={tx('谁在你身体里走路？').replace('身体里', '\n身体里')} text={tx('这个小家伙叫驱动蛋白，正扛着一个比自己重几百倍的包裹，左脚、右脚地往前走。此刻，你的细胞里到处都是它们。')}><Action primary icon={Footprints} onClick={start}>{tx('带它走一走')}</Action></WorldTitle>}
      {ui.started && ui.mode === 'walk' && walkView()}
      {ui.started && ui.mode === 'make' && makeView()}
      {ui.started && ui.mode === 'copy' && copyView()}
      {ui.started && ui.mode === 'whole' && wholeView()}
      <ModeBar label={tx('选择体验')} value={ui.started ? ui.mode : ('' as ModeId)} onChange={enter} modes={[{ id: 'walk', label: tx('走路'), icon: Footprints }, { id: 'make', label: tx('造一个'), icon: Wrench }, { id: 'copy', label: tx('抄图纸'), icon: Dna }, { id: 'whole', label: tx('拉远看'), icon: PersonSimpleWalk }]} />
      {(!ui.started || ui.mode === 'walk') && <>
        <Hint>{tx(ui.started ? '往回拽包裹试试 · 拖动空处转视角' : '拖动旋转 · 滚轮缩放')}</Hint>
        <Tools><Tool icon={UsersFour} label={tx(ui.real ? '清空一些，看清楚' : '真实的样子')} pressed={ui.real} onClick={() => change({ real: !live.current.real })} /></Tools>
      </>}
    </WorldStage>
  )

  /** Changing a letter runs that stretch again, so that the new amino acid is seen going in. */
  function put(at: number, letter: Letter) { change({ letters: swap(ui.letters, at, letter) }); const f = theatre.current?.factory; if (f) { f.jump(WEAK - 2); f.playing = true } }
  function makeView() {
    const { letters } = ui, what = outcome(letters), original = letters === WEAK_WORD, passed = seen.made >= WEAK, folded = seen.made >= FOLDED - 2, amino = tx(names[read(letters)]), now = wordAt(seen.made + 1), f = theatre.current?.factory
    const say = !original && (passed || seen.halted) ? outcomes[what] : folded ? { title: '折好了，就是那只脚', text: '没人来捏它，链子自己碰来碰去就折成了这样。后面还有七百颗，是脖子和长绳。整条 1,032 颗，三分钟造好。' } : { title: '读三个字母，接一颗', text: '彩带是信使 RNA，图纸的抄本。机器每读三个字母，就接上一颗氨基酸。红链子从隧道里钻出来，自己团成那只脚。' }
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}>
          {!original && passed && what === 'ill' && <Action primary icon={Footprints} onClick={() => { from.current = Math.ceil(theatre.current?.street?.walk.walked ?? 0); change({ mode: 'walk', rate: 1.2 }) }}>{tx('放到路上走走看')}</Action>}
          {!original && (passed || seen.halted) && <Action primary={what !== 'ill'} icon={ArrowCounterClockwise} onClick={() => { change({ letters: WEAK_WORD }); f?.jump(WEAK - 2); if (f) f.playing = true }}>{tx('改回去')}</Action>}
          {original && folded && <Action primary icon={ArrowRight} onClick={() => enter('copy')}>{tx('图纸在哪里？')}</Action>}
        </WorldTitle>
        <Readout className="cm-count" rows={[[tx('接上了'), `${seen.made} ${tx('颗')}`], seen.halted ? [tx('正在读'), `${letters} · ${tx('停')}`] : [tx('正在读'), `${seen.made + 1 === WEAK ? letters : now} · ${tx(names[read(seen.made + 1 === WEAK ? letters : now)])}`]]} />
        <div className="cm-word wk-glass" role="group" aria-label={tx('改一个字母')} data-experience-overlay="true">
          <p>{tx('改一个字母试试')}<small>{tx('第 280 个字组')}</small></p>
          {[0, 1, 2].map(at => <div key={at} className="cm-letters">{LETTERS.map(l => <button key={l} type="button" data-letter={l} aria-pressed={letters[at] === l} aria-label={`${at + 1} ${l}`} onClick={() => put(at, l)}>{l}</button>)}</div>)}
          <output><b>{letters}</b> {amino}</output>
        </div>
        <Transport label={tx('接到第几颗')} value={seen.made} min={1} max={words - 1} step={1} onChange={n => { f?.jump(n); if (f) f.playing = false }} playing={seen.playing && !seen.halted} onPlay={() => { if (!f) return; if (f.made >= FOLDED - 1) f.jump(WEAK - 14); f.playing = !f.playing }} playLabel={tx(seen.playing ? '暂停' : '播放')} />
        <Tools><Tool icon={Gauge} label={tx('真实速度：一秒接五六颗')} pressed={f?.real} onClick={() => { if (f) { f.real = !f.real; f.playing = true } }} /></Tools>
      </>
    )
  }

  function pair(letter: Letter) {
    const ok = theatre.current?.copier?.match(letter)
    if (ok) cue('correct')
    if (ok !== null && ok !== undefined) setSlip(ok ? '' : letter === 'U' ? 'T' : letter)
  }
  function hand(on: boolean) { const c = theatre.current?.copier; if (!c) return; setSlip(''); if (on) c.begin(); else { c.hand = false; c.real = true; c.playing = true } setBy(on) }
  function copyView() {
    const c = theatre.current?.copier, all = ui.copy === 'all', own = seen.took > 0 && seen.right > 1 ? (seen.right - 1) / seen.took : 0
    const say = !all ? { title: '图纸锁在细胞核里', text: '图纸就是 DNA，两条链绞在一起。要造哪个零件，就拆开哪一小段，抄成一条红边的带子送出去。核糖体读的就是它。' }
      : by ? (slip ? { title: '塞不进去', text: '形状对不上。机器偶尔也会放错，它摸得出来，会倒回去剪掉重放。' }
        : seen.right >= 6 ? { title: '你一秒 {n} 个，它一秒二十五个', text: '六十多亿个字母抄一遍，最后平均只留下一两个错字。你身上每个细胞，都是这样抄出来的。' }
          : { title: '它在等谁？', text: 'A 只跟 T 配，G 只跟 C 配。给亮着的那个字母找到搭档。' })
        : seen.real ? { title: '一秒二十五个字母', text: '这么快，只靠一台也要抄八年。所以细胞在几万个地方同时开工，八小时左右就抄完了。' }
          : { title: '分成两个之前，先整本抄一遍', text: '紫色的机器把双链拆开，后面各跟一台抄写机。A 只配 T，G 只配 C，所以半条链就够补回一整条。' }
    return (
      <>
        <WorldTitle title={tx(say.title).replace('{n}', own.toFixed(1))} text={tx(say.text)}>
          {!all && <Action primary icon={ArrowRight} onClick={() => change({ copy: 'all' })}>{tx('整本怎么抄？')}</Action>}
          {all && !by && <Action primary={!seen.real} icon={HandTap} onClick={() => hand(true)}>{tx('你来配几个')}</Action>}
          {all && by && seen.right >= 6 && <Action primary icon={Play} onClick={() => hand(false)}>{tx('还是交给它')}</Action>}
          {all && !by && seen.real && <Action primary icon={ArrowRight} onClick={() => enter('whole')}>{tx('一共有多少台？')}</Action>}
        </WorldTitle>
        <Readout className="cm-count" rows={[by ? [tx('配对了'), `${seen.right} ${tx('个')}`] : [tx('抄好了'), `${seen.copied.toLocaleString('en-US')} ${tx('个字母')}`]]} />
        {by ? <div className="cm-pick wk-glass" role="group" aria-label={tx('选一个字母')} data-experience-overlay="true">
          <p><b data-letter={seen.waits}>{seen.waits}</b>{tx('的搭档是')}</p>
          {(['A', 'T', 'G', 'C'] as const).map(l => <button key={l} type="button" data-letter={l} data-no={slip === l || undefined} onClick={() => pair(l === 'T' ? 'U' : l)}>{l}</button>)}
        </div> : <Tabs label={tx('抄多少')} value={ui.copy} onChange={copy => change({ copy })} tabs={[{ id: 'short', label: tx('抄一小段') }, { id: 'all', label: tx('整本抄一遍') }]} />}
        {!by && <Tools><Tool icon={Gauge} label={tx('真实速度')} pressed={seen.real} onClick={() => { if (c) { c.real = !c.real; c.playing = true } }} /></Tools>}
      </>
    )
  }

  function wholeView() {
    const { far, hour } = ui, at = hour < 0 ? now() : hour, clock = `${Math.floor(at)}:${String(Math.floor(at % 1 * 60)).padStart(2, '0')}`
    const say = far === 'cell' ? { title: '一个细胞，大约一百亿个蛋白质', text: '每个金色小点都是一个包裹，顺着轨道两头跑，快慢是真的。扛包裹的那双脚太小，在这里已经看不见了。' }
      : far === 'nerve' ? { title: '从腰到脚趾，要走一亿多步', text: '你最长的神经细胞有一米来长，脚趾要用的零件，都得从腰那头送过去。一台走上百步就松脚，旁边的接着拉，快的几天就到。' }
        : { title: '你，和你一天用掉的 ATP', text: '约三十万亿个细胞里的机器都靠它干活，一天用掉的加起来，差不多和你一样重。其实你身上只有几十克，每一颗一天要用掉、再充好上千次。' }
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}>
          {far !== 'you' && <Action primary icon={ArrowRight} onClick={() => change({ far: far === 'cell' ? 'nerve' : 'you', hour: -1 })}>{tx(far === 'cell' ? '再拉远，到你' : '它们一天吃多少？')}</Action>}
          {far === 'you' && <Action icon={Footprints} onClick={() => enter('walk')}>{tx('回去看它走路')}</Action>}
        </WorldTitle>
        <Tabs label={tx('拉到多远')} value={far} onChange={to => change({ far: to })} tabs={[{ id: 'cell', label: tx('一个细胞') }, { id: 'nerve', label: tx('一根神经') }, { id: 'you', label: tx('你') }]} />
        {far === 'you' && <Transport label={tx('一天里的时刻')} value={at} min={0} max={24} step={0.25} onChange={h => change({ hour: h })} start={tx(hour < 0 ? '现在' : '到')} end={clock} readout={`${tx('体重的')} ${Math.round(at / 24 * 100)}%`} />}
      </>
    )
  }

  function walkView() {
    const { rate, real } = ui, weak = outcome(ui.letters) === 'ill', pulling = seen.held && seen.pull > 0.4, far = Math.max(0, seen.steps) * STEP, now = Math.abs(seen.rate) * STEP
    const say = pulling ? (seen.pull < STALL - 0.6 ? { title: '越往回拽，它走得越慢', text: '它一次只使几皮牛的劲，一皮牛是一牛的一万亿分之一。听着很小，却是它自己体重的十亿倍。' } : { title: '拽住了', text: '约 7 皮牛，就是它的极限。再使劲，它会一步步往后退，脚却不松开。' })
      : weak && seen.falls > 0 ? { title: '走几步，就掉了', text: '只差图纸上一个字母，脚就抓不牢路。正常的能一口气走上百步。真的有人这样：腿最先出毛病，因为通到脚尖的神经最长。' }
      : real ? { title: '真实的细胞，就是这么挤', text: '蛋白质一个挨一个，水分子不停地撞它们。真实的抖动比这里还快几万倍，画面平时把它们清走、按住，你才看得清。' }
        : rate >= 60 ? { title: '这才是它真正的速度', text: '一秒约一百步，走出 0.8 微米，是它自己身长的十几倍。按个头比，博尔特一秒只跑出五个多身长。' }
          : rate ? { title: '左脚，右脚', text: '两只脚轮流往前迈，总有一只踩着路。每一步 8 纳米，吃掉一颗 ATP。拽住包裹往回拉，看它还走不走。' }
            : seen.steps < 1 ? { title: '喂它一口，它走一步', text: '黄色的小东西叫 ATP，细胞里干什么活都拿它付账。没有它，这双脚就停在原地。' }
              : { title: '一口，一步', text: '一步 8 纳米。一颗 ATP 停进前脚，后脚就被甩到前面去，换它当前脚。' }
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}>
          <Action primary icon={Lightning} onClick={feed}>{tx('喂一口 ATP')}</Action>
          {!rate && seen.steps >= 2 && <Action icon={Play} onClick={() => change({ rate: 1.2 })}>{tx('让它自己走')}</Action>}
          {weak && seen.falls > 0 && <Action icon={ArrowCounterClockwise} onClick={() => change({ letters: WEAK_WORD, mode: 'make' })}>{tx('把字母改回来')}</Action>}
          {rate > 0 && rate < 60 && !weak && !pulling && seen.steps >= 3 && <Action icon={Gauge} onClick={() => change({ rate: FULL_RATE })}>{tx('真实速度')}</Action>}
          {rate >= 60 && !weak && <Action icon={ArrowRight} onClick={() => enter('make')}>{tx('它是谁造的？')}</Action>}
        </WorldTitle>
        <Readout className="cm-count" rows={[[tx('走了'), `${seen.steps.toLocaleString('en-US')} ${tx('步')}`], [tx('远近'), far < 1000 ? `${Math.round(far)} ${tx('纳米')}` : `${(far / 1000).toFixed(1)} ${tx('微米')}`], pulling ? [tx('你的拉力'), `${seen.pull.toFixed(1)} ${tx('皮牛')}`] : rate > 0 && [tx('速度'), `${Math.round(now).toLocaleString('en-US')} ${tx('纳米/秒')}`]]} />
        <Transport label={tx('一秒走几步')} value={sliderAt(rate)} min={0} max={1} step={0.005} onChange={k => change({ rate: paceAt(k) })} start={tx('等你喂')} end={tx('真实速度')} readout={rate ? `${rate < 10 ? rate.toFixed(1) : Math.round(rate)} ${tx('步/秒')}` : ''} />
      </>
    )
  }
}
