import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, Brain, PencilLine, Question, ShareNetwork } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Slider, Tool, Tools, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption, readPattern } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import decoder from './art/decoder.bin?url'
import { Cortex, type Region } from './cortex'
import { ELECTRODES, Mind, REPEATS, some } from './mind'
import { Ear } from './sound'
import { PACE, still, Theatre, type Live } from './theatre'
import { mindPages, regionWords, thinkWords, wordWords } from './words'
import './styles/brain-writing.css'

const MODES = ['think', 'word'] as const, FILES = '/assets/brain-writing/v1/', WORD = /^[a-z]{1,10}$/
const bytes = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer() }

export function BrainWriting({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  live.current ??= { mode: readOption(incoming, 'mode', MODES, 'think'), letter: 'e', word: readPattern(incoming, 'word', WORD, 'hello'), repeats: Math.round(readNumber(incoming, 'repeats', REPEATS, { min: 1, max: REPEATS })), heard: Math.round(readNumber(incoming, 'heard', ELECTRODES, { min: 1, max: ELECTRODES })), hand: still(), still: worldPrefersReducedMotion() }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(ui.mode === 'think' && !arrived), [broken, setBroken] = useState(false), [page, setPage] = useState(-1), [region, setRegion] = useState<Region | null>(null), [draft, setDraft] = useState(ui.word), [done, setDone] = useState(false)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'word' ? { word: ui.word, repeats: ui.repeats, heard: ui.heard } : {}) } })
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), pin = useRef<HTMLDivElement>(null), ear = useRef<Ear | null>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => { if (theatre.current) theatre.current.opening = opening }, [opening])

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) ear.current?.setOn(false); else ear.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => { const wake = () => { if (!quiet.current) ear.current?.start() }; window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake); return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake) } }, [])

  const say = useCallback(async (again: boolean) => {
    const t = theatre.current, l = live.current; if (!t || l.mode !== 'word') return
    const word = l.word; await Promise.all([...new Set(word)].map(c => load(t, c))); if (theatre.current !== t || l.mode !== 'word' || l.word !== word) return
    const which = Array.from({ length: l.repeats }, (_, i) => i); t.word([...word].map(c => t.mind.draw(t.letters.get(c)!, which, t.chips.on)), word, again)
  }, [])
  useEffect(() => {
    let gone = false, t: Theatre | null = null
    const brain = bytes(`${FILES}brain.bin`).then(b => Cortex.read(b)); let ticks = 0
    bytes(decoder).then(b => {
      if (gone) return; const mind = new Mind(b); t = theatre.current = new Theatre(canvas.current!, host.current!, live.current, mind); t.opening = live.current.mode === 'think' && !arrived; t.chips.on.set(some(live.current.heard))
      ear.current = new Ear(mind); if (!quiet.current && navigator.userActivation?.hasBeenActive) ear.current.start()
      t.wantLetter = name => void load(t!, name).catch(() => {}); t.onLetter = letter => change({ letter }); t.onSpikes = (counts, bins) => ear.current?.hear(counts, bins / 100 / PACE)
      t.onRegion = (r, spot) => { if (r || !spot) setRegion(r); const p = pin.current; if (p && spot) p.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)` }
      t.onElectrode = e => { t!.chips.on[e] ^= 1; let n = 0; for (const o of t!.chips.on) n += o; change({ heard: n }); void say(false) }
      t.onTick = () => { if (++ticks % 12 === 0) setDone(t!.clock >= t!.ink.length - 0.01) }
      void say(true).catch(() => {}); return brain.then(c => { if (gone) c.dispose(); else t!.place(c) })
    }).catch(error => { console.error(error); if (!gone) setBroken(true) })
    return () => { gone = true; t?.dispose(); theatre.current = null; ear.current?.dispose(); ear.current = null }
  }, [arrived, change, say])

  const enter = (mode: Live['mode']) => { setOpening(false); setPage(-1); if (mode === live.current.mode) return; theatre.current?.forget(); change({ mode, hand: still() }); void say(true) }
  const rewrite = (word: string) => { const w = word.toLowerCase().replace(/[^a-z]/g, '').slice(0, 10); setDraft(w); if (w && w !== live.current.word) { change({ word: w }); void say(true) } }
  const heard = (n: number) => { theatre.current?.chips.on.set(some(n)); change({ heard: n }); void say(false) }
  const share = () => host.current?.closest('.experience-page')?.querySelector<HTMLButtonElement>('.experience-share-button')?.click()

  return (
    <WorldStage id="brain-writing" label={tx('光靠想，能写字吗？')} controls={controls} shade="side">
      <div ref={host} className="bw-stage"><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="bw-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <div ref={pin} className="bw-pin" data-experience-overlay="true" hidden={!region || ui.mode !== 'think'}>{region && <span>{tx(region === 'none' ? '两片电极在这里，每片 4 毫米宽' : regionWords[region])}{region !== 'none' && <small>{tx(region === 'move' ? '电极只贴在管手的那一小段' : '电极听不到这里')}</small>}</span>}</div>
      {ui.mode === 'think' && thinkView()}
      {ui.mode === 'word' && wordView()}
      {page >= 0 && <Card kicker={`${page + 1} / ${mindPages.length}`} title={tx(mindPages[page].title)} onClose={() => setPage(-1)} closeLabel={tx('关闭')} onPrevious={() => setPage((page + mindPages.length - 1) % mindPages.length)} onNext={() => setPage((page + 1) % mindPages.length)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}><p>{tx(mindPages[page].text)}</p>{mindPages[page].url && <a href={mindPages[page].url} target="_blank" rel="noreferrer">{tx(mindPages[page].source!)}</a>}</Card>}
      <ModeBar label={tx('选择体验')} value={ui.mode as (typeof MODES)[number]} onChange={enter} modes={[{ id: 'think', label: tx('想一个字母'), icon: Brain }, { id: 'word', label: tx('写个词'), icon: PencilLine }]} />
      <Hint>{tx(ui.mode === 'word' ? '点电极上的金点，关掉它' : '拖动转一转 · 点大脑上任何地方')}</Hint>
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
          <div className="bw-dial"><span>{tx('听几遍')}</span><Slider label={tx('听几遍')} value={ui.repeats} min={1} max={REPEATS} step={1} readout={String(ui.repeats)} onChange={v => { change({ repeats: Math.round(v) }); void say(false) }} /><output>{ui.repeats}</output></div>
          <div className="bw-dial"><span>{tx('开着的电极')}</span><Slider label={tx('开着的电极')} value={ui.heard} min={1} max={ELECTRODES} step={1} readout={String(ui.heard)} onChange={v => heard(Math.round(v))} /><output>{ui.heard}</output></div>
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
