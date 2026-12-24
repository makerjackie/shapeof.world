import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, Brain, ChatCircleDots, Eraser, HandPalm, MagnifyingGlassPlus, PencilLine, Question, ScribbleLoop, ShareNetwork } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Slider, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption, readPattern } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import decoder from './art/decoder.bin?url'
import { Cortex, type Region } from './cortex'
import { ELECTRODES, Mind, REPEATS, some, talk } from './mind'
import { Ear } from './sound'
import { still, Theatre, type Live } from './theatre'
import { Tissue } from './tissue'
import { Scale, Trace, type TraceHandle } from './Trace'
import { diveWords, drawWords, mindPages, regionWords, talkWords, thinkWords, wordWords, type Drawn } from './words'
import './styles/brain-writing.css'

const MODES = ['think', 'word', 'draw', 'talk', 'dive'] as const, FILES = '/assets/brain-writing/v1/', WORD = /^[a-z]{1,10}$/
const bytes = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer() }

export function BrainWriting({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  live.current ??= { mode: readOption(incoming, 'mode', MODES, 'think'), letter: 'h', word: readPattern(incoming, 'word', WORD, 'hello'), repeats: Math.round(readNumber(incoming, 'repeats', REPEATS, { min: 1, max: REPEATS })), heard: Math.round(readNumber(incoming, 'heard', ELECTRODES, { min: 1, max: ELECTRODES })), deep: readNumber(incoming, 'deep', 1, { min: 0, max: 1 }), playing: false, resting: false, hand: still(), still: worldPrefersReducedMotion() }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(ui.mode === 'think' && !arrived), [broken, setBroken] = useState(false), [page, setPage] = useState(-1), [region, setRegion] = useState<Region | null>(null), [draft, setDraft] = useState(ui.word), [done, setDone] = useState(false), [drawn, setDrawn] = useState<Drawn>('empty'), [at, setAt] = useState(0)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'word' ? { word: ui.word, repeats: ui.repeats, heard: ui.heard } : ui.mode === 'dive' ? { deep: Math.round(ui.deep * 100) / 100 } : {}) } })
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), pin = useRef<HTMLDivElement>(null), ear = useRef<Ear | null>(null), trace = useRef<TraceHandle>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => { if (theatre.current) theatre.current.opening = opening }, [opening])

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) ear.current?.setOn(false); else ear.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => { const wake = () => { if (!quiet.current) ear.current?.start() }; window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake); return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake) } }, [])

  const write = useCallback(async (again: boolean) => {
    const t = theatre.current, l = live.current; if (!t) return
    if (l.mode === 'talk') { const said = talk(await bytes(`${FILES}talk.bin`)); if (theatre.current === t && l.mode === 'talk') { t.tell(said); change({ playing: !l.still }) } return }
    if (l.mode === 'draw') { if (!again) t.reread(false); return }
    if (l.mode !== 'word') return
    const word = l.word; await Promise.all([...new Set(word)].map(c => load(t, c))); if (theatre.current !== t || l.mode !== 'word' || l.word !== word) return
    const which = Array.from({ length: l.repeats }, (_, i) => i); t.word([...word].map(c => t.mind.draw(t.letters.get(c)!, which, t.chips.on)), word, again)
  }, [])
  /** A letter that does not arrive leaves the picture as it was. */
  const say = useCallback((again: boolean) => write(again).catch(error => console.warn(error)), [write])
  useEffect(() => {
    let gone = false, t: Theatre | null = null
    const brain = bytes(`${FILES}brain.bin`).then(b => Cortex.read(b)); let ticks = 0
    bytes(decoder).then(b => {
      if (gone) return; const mind = new Mind(b); t = theatre.current = new Theatre(canvas.current!, host.current!, live.current, mind); t.opening = live.current.mode === 'think' && !arrived; t.chips.on.set(some(live.current.heard))
      ear.current = new Ear(mind); if (!quiet.current && navigator.userActivation?.hasBeenActive) ear.current.start()
      t.onDrawn = setDrawn; t.wantLetter = name => void load(t!, name).catch(() => {}); t.onLetter = letter => change({ letter }); t.onSpikes = (counts, seconds, solo) => ear.current?.hear(counts, seconds, solo)
      t.onRegion = (r, spot) => { if (r || !spot) setRegion(r); const p = pin.current; if (p && spot) p.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)` }
      t.onElectrode = e => { t!.chips.on[e] ^= 1; let n = 0; for (const o of t!.chips.on) n += o; change({ heard: n }); void say(false) }
      t.onTick = delta => {
        const l = live.current; if (l.mode === 'dive') { trace.current?.draw(t!.heardAt, l.still ? (t!.stood ?? 0) : t!.seconds); if (l.playing) { l.deep = Math.min(1, l.deep + delta / 9); if (l.deep >= 1) l.playing = false; if (ticks % 4 === 0 || !l.playing) show({ ...l }) } }
        if (l.mode === 'talk' && ticks % 6 === 0) { const now = t!.clock; setAt(now); if (l.playing && now >= t!.talkLength) change({ playing: false }) }
        if (++ticks % 12 === 0) setDone(t!.clock >= t!.ink.length - 0.01)
      }
      void say(true); return brain.then(c => { if (gone) c.dispose(); else t!.place(c) })
    }).catch(error => { console.error(error); if (!gone) setBroken(true) })
    return () => { gone = true; t?.dispose(); theatre.current = null; ear.current?.dispose(); ear.current = null }
  }, [arrived, change, say])

  const enter = (mode: Live['mode']) => { setOpening(false); setPage(-1); if (mode === live.current.mode) return; theatre.current?.forget(); change({ mode, hand: still(), ...(mode === 'dive' ? { deep: calm ? 1 : 0, playing: !calm, resting: false } : { playing: false }) }); void say(true) }
  const rewrite = (word: string) => { const w = word.toLowerCase().replace(/[^a-z]/g, '').slice(0, 10); setDraft(w); if (w && w !== live.current.word) { change({ word: w }); void say(true) } }
  const heard = (n: number) => { theatre.current?.chips.on.set(some(n)); change({ heard: n }); void say(false) }
  const share = () => host.current?.closest('.experience-page')?.querySelector<HTMLButtonElement>('.experience-share-button')?.click()

  return (
    <WorldStage id="brain-writing" label={tx('光靠想，能写字吗？')} controls={controls} shade="side">
      <div ref={host} className={`bw-stage${ui.mode === 'draw' ? ' is-paper' : ''}`}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="bw-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <div ref={pin} className="bw-pin" data-experience-overlay="true" hidden={!region || ui.mode === 'word' || ui.mode === 'draw' || ui.mode === 'talk' || (ui.mode === 'dive' && ui.deep > 0.3)}>{region && <span>{tx(region === 'none' ? '两片电极在这里，每片 4 毫米宽' : regionWords[region])}{region !== 'none' && <small>{tx(region === 'move' ? '电极只贴在管手的那一小段' : '电极听不到这里')}</small>}</span>}</div>
      {ui.mode === 'think' && thinkView()}
      {ui.mode === 'word' && wordView()}
      {ui.mode === 'draw' && drawView()}
      {ui.mode === 'talk' && talkView()}
      {ui.mode === 'dive' && diveView()}
      {page >= 0 && <Card kicker={`${page + 1} / ${mindPages.length}`} title={tx(mindPages[page].title)} onClose={() => setPage(-1)} closeLabel={tx('关闭')} onPrevious={() => setPage((page + mindPages.length - 1) % mindPages.length)} onNext={() => setPage((page + 1) % mindPages.length)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}><p>{tx(mindPages[page].text)}</p>{mindPages[page].url && <a href={mindPages[page].url} target="_blank" rel="noreferrer">{tx(mindPages[page].source!)}</a>}</Card>}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[{ id: 'think', label: tx('想一个字母'), icon: Brain }, { id: 'word', label: tx('写个词'), icon: PencilLine }, { id: 'draw', label: tx('你来写'), icon: ScribbleLoop }, { id: 'talk', label: tx('他的话'), icon: ChatCircleDots }, { id: 'dive', label: tx('钻进去'), icon: MagnifyingGlassPlus }]} />
      <Hint>{tx(ui.mode === 'word' ? '点电极上的金点，关掉它' : ui.mode === 'draw' ? '写完停一下，它就开始读' : ui.mode === 'talk' ? '打开声音，听它们噼啪响' : ui.mode === 'dive' && ui.deep > 0.5 ? '点一下，让它们一起响' : '拖动转一转 · 点大脑上任何地方')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function thinkView() {
    if (opening) return (
      <WorldTitle opening kicker={tx('大脑和脑机接口')} title={tx('光靠想，能写字吗？')} text={tx('他的手动不了。两片比指甲盖还小的电极贴在大脑上，听他想写什么，电脑就把字画了出来。')}>
        <Action primary icon={PencilLine} onClick={() => enter('word')}>{tx('用他的笔迹写个词')}</Action>
        <Action icon={Question} onClick={() => { setOpening(false); setPage(0) }}>{tx('它能读心吗？')}</Action>
      </WorldTitle>
    )
    return (
      <WorldTitle title={tx(thinkWords.title)} text={tx(thinkWords.text)}>
        <Action icon={PencilLine} onClick={() => enter('word')}>{tx('用他的笔迹写个词')}</Action>
        <Action icon={Question} onClick={() => setPage(0)}>{tx('它能读心吗？')}</Action>
      </WorldTitle>
    )
  }
  function diveView() {
    const words = diveWords(ui.deep, ui.resting), near = ui.deep >= 0.8
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          {near && <Action icon={ui.resting ? PencilLine : HandPalm} onClick={() => change({ resting: !live.current.resting })}>{tx(ui.resting ? '让他接着写' : '让他歇一会儿')}</Action>}
        </WorldTitle>
        {near && <Trace ref={trace} label={tx('这根针听到的')} unit={tx('下/秒')} />}
        {ui.deep > 0.5 && <Scale wide={Tissue.wide(Math.max(0, (ui.deep - 0.4) / 0.6), ui.hand.zoom)} units={[tx('微米'), tx('毫米')]} />}
        <Transport label={tx('放大')} value={ui.deep} onChange={deep => change({ deep, playing: false })} playing={ui.playing} onPlay={() => change(live.current.deep >= 1 ? { deep: 0, playing: true } : { playing: !live.current.playing })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('整颗大脑')} end={tx('一根针尖')} />
      </>
    )
  }
  function drawView() {
    const words = drawWords(drawn, ui.repeats, ui.heard)
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          {drawn === 'done' && <Action icon={ArrowClockwise} onClick={() => theatre.current?.again()}>{tx('再听一次')}</Action>}
          {drawn !== 'empty' && <Action icon={Eraser} onClick={() => theatre.current?.wipe()}>{tx('擦掉重写')}</Action>}
        </WorldTitle>
        <div className="bw-panel wk-glass" data-experience-overlay="true">{dials()}</div>
      </>
    )
  }
  function talkView() {
    const t = theatre.current, end = t?.talkLength ?? 31.7, from = 6.6, words = talkWords(at, end)
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)} />
        <Transport label={tx('他的回答')} value={Math.min(1, Math.max(0, (at - from) / (end - from)))} onChange={v => { theatre.current?.seek(from + v * (end - from)); setAt(from + v * (end - from)); change({ playing: false }) }} playing={ui.playing} onPlay={() => { if (!live.current.playing && theatre.current && theatre.current.clock >= end - 0.05) theatre.current.replay(); change({ playing: !live.current.playing }) }} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('提问')} end={tx('写完')} />
      </>
    )
  }
  function dials() {
    return (
      <>
        <div className="bw-dial"><span>{tx('听几遍')}</span><Slider label={tx('听几遍')} value={ui.repeats} min={1} max={REPEATS} step={1} readout={String(ui.repeats)} onChange={v => { change({ repeats: Math.round(v) }); void say(false) }} /><output>{ui.repeats}</output></div>
        <div className="bw-dial"><span>{tx('开着的电极')}</span><Slider label={tx('开着的电极')} value={ui.heard} min={1} max={ELECTRODES} step={1} readout={String(ui.heard)} onChange={v => heard(Math.round(v))} /><output>{ui.heard}</output></div>
      </>
    )
  }
  function wordView() {
    const words = wordWords(ui.repeats, ui.heard, done)
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Action icon={ArrowClockwise} onClick={() => theatre.current?.replay()}>{tx('再写一遍')}</Action>
          <Action icon={ShareNetwork} onClick={share}>{tx('把这个词发给别人')}</Action>
        </WorldTitle>
        <div className="bw-panel wk-glass" data-experience-overlay="true">
          <label className="bw-word"><span>{tx('打几个英文字母')}</span><input value={draft} maxLength={10} autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={e => rewrite(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.currentTarget.blur(); theatre.current?.replay() } }} /></label>
          {dials()}
        </div>
      </>
    )
  }
}
const loading = new Map<string, Promise<ArrayBuffer>>()
/** His 27 attempts at one letter, fetched once. */
async function load(t: Theatre, name: string) {
  if (t.letters.has(name)) return
  let file = loading.get(name); if (!file) { file = bytes(`${FILES}letters/${name}.bin`); loading.set(name, file); file.catch(() => loading.delete(name)) }
  t.letters.set(name, Mind.letter(name, await file))
}
