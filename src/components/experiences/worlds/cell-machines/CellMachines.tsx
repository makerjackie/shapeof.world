import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowRight, Dna, Footprints, Gauge, Lightning, PersonSimpleWalk, Play, UsersFour, Wrench } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import crowd from './art/crowd.bin?url'
import ribosome from './art/ribosome.bin?url'
import road from './art/road.bin?url'
import { FOLDED, LETTERS, names, outcome, read, swap, WEAK, WEAK_WORD, wordAt, words } from './code'
import { FULL_RATE, STALL, STEP } from './gait'
import { modes, type Letter, type Live, type ModeId } from './place'
import { Theatre } from './theatre'
import { outcomes } from './words'
import './styles/cell-machines.css'

type Seen = { steps: number; eaten: number; pull: number; held: boolean; rate: number; falls: number; made: number; playing: boolean; halted: boolean }
const blank: Seen = { steps: 0, eaten: 0, pull: 0, held: false, rate: 0, falls: 0, made: 266, playing: true, halted: false }
/** The slider runs evenly from one step a second to a hundred. */
const paceAt = (k: number) => k <= 0.02 ? 0 : 10 ** ((k - 0.02) / 0.98 * 2), sliderAt = (rate: number) => rate ? 0.02 + 0.98 * Math.log10(rate) / 2 : 0

const every = LETTERS.flatMap(a => LETTERS.flatMap(b => LETTERS.map(c => a + b + c)))

export function CellMachines({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const mode = readOption(incoming, 'mode', ['', ...modes] as const, ''), rate = readNumber(incoming, 'rate', 0, { min: 0, max: FULL_RATE })
    live.current = { mode: mode || 'walk', started: mode !== '', still: worldPrefersReducedMotion(), rate, real: readBoolean(incoming, 'real', false), letters: readOption(incoming, 'letters', every, WEAK_WORD), copy: 'short', out: readNumber(incoming, 'out', 0, { min: 0, max: 1 }) }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [seen, look] = useState<Seen>(blank), [broken, setBroken] = useState(false)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), told = useRef(0), from = useRef(0)
  useShareableState({ state: !ui.started ? {} : ui.mode === 'walk' ? { mode: 'walk', ...(ui.rate ? { rate: Math.round(ui.rate * 10) / 10 } : {}), ...(ui.real ? { real: true } : {}) } : ui.mode === 'whole' ? { mode: 'whole', out: Math.round(ui.out * 100) / 100 } : { mode: ui.mode, ...(ui.mode === 'make' && ui.letters !== WEAK_WORD ? { letters: ui.letters } : {}) } })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const tick = useCallback((dt: number) => {
    told.current += dt; if (told.current < 0.1) return
    told.current = 0; const s = theatre.current?.street, f = theatre.current?.factory
    look(old => {
      const next: Seen = { ...old }
      if (s) Object.assign(next, { steps: Math.floor(s.walk.walked + 1e-6) - from.current, eaten: s.walk.eaten, pull: Math.round(s.pull * 10) / 10, held: s.held, rate: Math.round(s.walk.rate * 10) / 10, falls: s.falls })
      if (f) Object.assign(next, { made: Math.floor(f.made), playing: f.playing, halted: f.halted })
      return (Object.keys(next) as (keyof Seen)[]).every(k => next[k] === old[k]) ? old : next
    })
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { road, crowd, ribosome, copier: '' }, live.current) } catch (e) { console.error(e); setBroken(true); return }
    t.onTick = tick; return () => { t.dispose(); theatre.current = null }
  }, [tick])
  const feed = useCallback(() => { const walk = theatre.current?.street?.walk; if (!walk) return; if (live.current.rate) change({ rate: 0 }); walk.feed() }, [change])
  const start = () => { const walk = theatre.current?.street?.walk; if (walk) { from.current = Math.ceil(walk.walked); walk.eaten = 0 } change({ started: true, mode: 'walk', rate: 0 }) }
  useEffect(() => { const s = theatre.current?.street; if (s) { const weak = outcome(ui.letters) === 'ill'; if (s.weak !== weak) { s.weak = weak; s.falls = 0; s.since = s.walk.walked } } }, [ui.letters, ui.mode])
  const enter = (mode: ModeId) => { if (mode === 'walk' && !live.current.started) return start(); change({ mode, started: true }) }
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
      <ModeBar label={tx('选择体验')} value={ui.started ? ui.mode : ('' as ModeId)} onChange={enter} modes={[{ id: 'walk', label: tx('走路'), icon: Footprints }, { id: 'make', label: tx('造一个'), icon: Wrench }, { id: 'copy', label: tx('抄图纸'), icon: Dna }, { id: 'whole', label: tx('拉远看'), icon: PersonSimpleWalk }]} />
      {(!ui.started || ui.mode === 'walk') && <>
        <Hint>{tx(ui.started ? '往回拽包裹试试 · 拖动空处转视角' : '拖动旋转 · 滚轮缩放')}</Hint>
        <Tools><Tool icon={UsersFour} label={tx(ui.real ? '清空一些，看清楚' : '真实的样子')} pressed={ui.real} onClick={() => change({ real: !live.current.real })} /></Tools>
      </>}
    </WorldStage>
  )

  /** Changing a letter runs that stretch again, so that the new amino acid is seen going in. */
  function put(at: number, letter: Letter) { change({ letters: swap(ui.letters, at, letter) }); const f = theatre.current?.factory; if (f) { f.jump(Math.min(f.made, WEAK - 2)); f.playing = true } }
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

  function walkView() {
    const { rate, real } = ui, weak = outcome(ui.letters) === 'ill', pulling = seen.held && seen.pull > 0.4, far = Math.max(0, seen.steps) * STEP, now = Math.abs(seen.rate) * STEP
    const say = pulling ? (seen.pull < STALL - 0.6 ? { title: '越往回拽，它走得越慢', text: '它一次只使几皮牛的劲，一皮牛是一牛的一万亿分之一。听着很小，却是它自己体重的十亿倍。' } : { title: '拽住了', text: '约 7 皮牛，就是它的极限。再使劲，它会一步步往后退，脚却不松开。' })
      : weak && seen.falls > 0 ? { title: '走几步，就掉了', text: '只差图纸上一个字母，脚就抓不牢路。正常的能一口气走上百步。真的有人这样：腿最先出毛病，因为通到脚尖的神经最长。' }
      : real ? { title: '真实的细胞，就是这么挤', text: '蛋白质一个挨一个，水分子不停地撞它们。真实的抖动比这里还快几万倍，画面平时把它们清走、按住，你才看得清。' }
        : rate >= 60 ? { title: '这才是它真正的速度', text: '一秒约一百步，走出 0.8 微米，是它自己身长的十几倍。按个头比，博尔特一秒只跑出五个多身长。' }
          : rate ? { title: '左脚，右脚', text: '两只脚轮流往前迈，总有一只踩着路。每一步 8 纳米，每一步吃掉一颗 ATP。往右推，推到真实的速度。' }
            : seen.steps < 1 ? { title: '喂它一口，它走一步', text: '黄色的小东西叫 ATP，细胞里干什么活都拿它付账。没有它，这双脚就停在原地。' }
              : { title: '一口，一步', text: '一步 8 纳米。一颗 ATP 停进前脚，后脚就被甩到前面去，换它当前脚。' }
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}>
          <Action primary icon={Lightning} onClick={feed}>{tx('喂一口 ATP')}</Action>
          {!rate && seen.steps >= 2 && <Action icon={Play} onClick={() => change({ rate: 1.2 })}>{tx('让它自己走')}</Action>}
          {weak && seen.falls > 0 && <Action icon={ArrowCounterClockwise} onClick={() => change({ letters: WEAK_WORD, mode: 'make' })}>{tx('把字母改回来')}</Action>}
          {rate >= 60 && !weak && <Action icon={ArrowRight} onClick={() => enter('make')}>{tx('它是谁造的？')}</Action>}
        </WorldTitle>
        <Readout className="cm-count" rows={[[tx('走了'), `${seen.steps.toLocaleString('en-US')} ${tx('步')}`], [tx('远近'), far < 1000 ? `${Math.round(far)} ${tx('纳米')}` : `${(far / 1000).toFixed(1)} ${tx('微米')}`], pulling ? [tx('你的拉力'), `${seen.pull.toFixed(1)} ${tx('皮牛')}`] : rate > 0 && [tx('速度'), `${Math.round(now).toLocaleString('en-US')} ${tx('纳米/秒')}`]]} />
        <Transport label={tx('一秒走几步')} value={sliderAt(rate)} min={0} max={1} step={0.005} onChange={k => change({ rate: paceAt(k) })} start={tx('等你喂')} end={tx('真实速度')} readout={rate ? `${rate < 10 ? rate.toFixed(1) : Math.round(rate)} ${tx('步/秒')}` : ''} />
      </>
    )
  }
  void english
}
