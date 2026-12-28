import { ArrowCounterClockwise, ArrowUp, ArrowUUpLeft, Eye, Info, Path, SpeakerHigh, SpeakerSlash, Stack, TextAa } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useI18n } from '~/i18n'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareCapture } from '~/components/experiences/useShareableState'
import { Slider, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { useAddress } from '../page/address'
import { Print } from '../page/Sentence'
import type { Page } from '../page/state'
import { useWordsEnd } from '../page/useWordsEnd'
import { useSonifier, type Cue } from '../sound'
import { WORLD, type Lang } from '../topic'
import { chapterNames, scored, source, tell } from './copy'
import { far, looked, wordsAt } from './far'
import { PAPER, setType, type Room } from './ink'
import { Leaf } from './Leaf'
import type { Find, Scene } from './painter'
import { path } from './path'
import { pick } from './pick'
import { Size } from './Size'
import { stack } from './stack'
import { depths, isUnder, LAYERS, LONGEST, open, publish, restore, SHORTEST, told, top, verbs, type Depth, type Under as State } from './state'
import './under.css'

const icons = { stack: Stack, far: Eye, path: Path, pick: TextAa }
const number = (n: number) => n.toLocaleString('en-US')

interface Props {
  controls: ExperienceControls
  /** Someone just turned the page, so show it turning. */
  turned: boolean
  /** The page as it was left, and where its words ended, to print it on the sheet that turns. */
  page: Page
  words: string
  onBack: () => void
}

export default function Under(props: Props) {
  const { locale } = useI18n(), lang = locale === 'en' ? 'en' : 'zh'
  return <Sheets key={lang} lang={lang} {...props} />
}

function Sheets({ lang, controls, turned, page, words: ended, onBack }: Props & { lang: Lang }) {
  const line = useCallback((zh: string, en: string) => lang === 'zh' ? zh : en, [lang])
  const incoming = useIncomingShareState(), reduced = useWorldReducedMotion()
  const [p, assign] = useState<State>(() => turned ? { ...top, verb: Math.max(0, page.verb) } : restore(incoming))
  const [before, remember] = useState<number | null>(null)
  const [facts, inspect] = useState(false), [sound, hear] = useState(false)
  const [leaf, turn] = useState<'over' | 'back' | null>(turned && !reduced ? 'over' : null)
  const past = useRef<State[]>([])
  const { muted, toggle, cues } = useSonifier()
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), ghost = useRef<HTMLCanvasElement>(null), space = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLParagraphElement>(null), long = useRef<HTMLElement>(null), seen = useRef<HTMLElement>(null), slider = useRef<HTMLDivElement>(null)
  const scene = useRef<Scene | null>(null), wake = useRef(() => {}), latest = useRef(p)
  const [length, stretch] = useState(p.long)
  latest.current = p
  const now = told(lang, p.verb), { title, text } = tell(lang, line, p.at === 'far' ? { ...p, long: length } : p, before)

  useAddress(publish(p), p.at, data => { if (!isUnder(data)) return; past.current = []; inspect(false); remember(null); assign(restore(data)) })
  useWordsEnd(root, p.at)
  const play = (cue: Cue, value = .5) => { if (sound && !muted) cues.play(cue, value) }
  function change(next: State, cue: Cue = 'pick') {
    past.current.push(p)
    if (past.current.length > 60) past.current.shift()
    remember(p.at === 'path' && next.at === 'path' ? p.verb : null)
    assign(next); play(cue)
  }
  function go(at: Depth) { inspect(false); change(open(p, at), 'gather') }
  function undo() { const old = past.current.pop(); if (!old) return; remember(null); assign(old); play('back') }
  function restart() { inspect(false); past.current = []; remember(null); assign({ ...top, verb: p.verb }); play('back') }
  const swap = (verb: number) => { if (verb !== p.verb) change({ ...p, verb }, 'gather') }
  const show = () => {
    scene.current?.play?.()
    if (p.at === 'stack') change({ ...p, layer: LAYERS }, 'gather')
    if (p.at === 'far') change({ ...p, long: LONGEST }, 'gather')
    if (p.at === 'pick') change({ ...p, picked: true }, 'draw')
    if (p.at === 'path') swap(p.verb === 1 ? 0 : 1)
  }
  const back = () => { if (leaf) return; if (reduced) onBack(); else { inspect(false); play('back'); turn('back') } }

  // One drawing at a time. It is only redrawn while something moves.
  useLayoutEffect(() => {
    const node = canvas.current!, g = node.getContext('2d')!, host = root.current!
    const find: Find = selector => {
      const r = host.querySelector(selector)?.getBoundingClientRect(), o = host.getBoundingClientRect()
      return r ? { left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, bottom: r.bottom - o.top, x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top } : null
    }
    const settle = (fields: Partial<State>) => { const old = latest.current; if (Object.entries(fields).some(([k, v]) => old[k as keyof State] !== v)) assign({ ...old, ...fields }) }
    const made = p.at === 'stack' ? stack({
      pass(layer, x, y, size) {
        const tag = label.current
        if (!tag) return
        tag.dataset.through = layer > LAYERS ? 'true' : 'false'
        tag.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px'; tag.style.setProperty('--sheet', Math.round(size) + 'px')
        tag.querySelector('b')!.textContent = String(Math.min(LAYERS, layer))
        space.current?.setAttribute('aria-valuenow', String(Math.min(LAYERS, layer)))
      },
      rest: layer => settle({ layer }),
    }) : p.at === 'far' ? far({
      length(at) {
        const n = wordsAt(at, told(lang, latest.current.verb).words.length)
        stretch(at)
        if (long.current) long.current.textContent = number(n)
        if (seen.current) seen.current.textContent = number(looked(n))
      },
      rest: at => settle({ long: at }),
    }) : p.at === 'path' ? path(find) : pick({
      read(word) { space.current?.setAttribute('aria-valuenow', String(word.id)); space.current?.setAttribute('aria-valuetext', word.text.trim() + ', ' + word.id) },
    })
    scene.current = made
    let frame = 0, last = 0, w = 0, h = 0, dpr = 1, room: Room = { x: 0, y: 0, w: 1, h: 1 }
    const fit = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1); w = host.clientWidth; h = host.clientHeight
      const px = Math.round(w * dpr), py = Math.round(h * dpr)
      if (node.width !== px || node.height !== py) { node.width = px; node.height = py }
      const r = find('.dsu-room')!
      room = { x: r.left, y: r.top, w: Math.max(1, r.right - r.left), h: Math.max(1, r.bottom - r.top) }
    }
    const tick = (time: number) => {
      frame = 0
      const dt = Math.min(.05, Math.max(0, time - last) / 1000)
      last = time
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.globalAlpha = 1
      if (made.draw(g, room, time, dt)) frame = requestAnimationFrame(tick)
    }
    wake.current = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick) } }
    const resize = () => { fit(); wake.current() }, size = new ResizeObserver(resize)
    made.set(told(lang, latest.current.verb), latest.current, reduced)
    size.observe(host); size.observe(space.current!)
    resize()
    void document.fonts?.load('900 40px "Shape Heavy"', '苹果 bank').then(() => { setType(); wake.current() })
    if (!reduced) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' })
    const old = ghost.current!
    return () => {
      size.disconnect(); cancelAnimationFrame(frame); scene.current = null; wake.current = () => {}
      // The drawing that leaves fades over the one that comes.
      if (reduced || !node.width) return
      old.width = node.width; old.height = node.height
      old.getContext('2d')?.drawImage(node, 0, 0)
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' })
    }
  }, [p.at, lang, reduced])
  useLayoutEffect(() => { scene.current?.set(now, p, reduced); wake.current() }, [now, p, reduced])

  // The picture can be handled: leaf through the sheets, move the glass.
  const spot = (e: PointerEvent) => { const r = root.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  const press = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || !scene.current?.grab?.(...spot(e))) return
    e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.dataset.held = ''; wake.current()
  }
  const move = (e: PointerEvent<HTMLDivElement>) => { if ('held' in e.currentTarget.dataset) { scene.current?.drag?.(...spot(e)); wake.current() } }
  const lift = (e: PointerEvent<HTMLDivElement>) => { if ('held' in e.currentTarget.dataset) { delete e.currentTarget.dataset.held; scene.current?.drop?.(); wake.current() } }
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key]
    if (!by || !scene.current?.nudge) return
    e.preventDefault(); scene.current.nudge(by, e.key.startsWith('Page')); wake.current()
  }
  const held = p.at === 'stack' ? { label: line('翻到第几层', 'Leaf through the layers'), min: 1, max: LAYERS } : p.at === 'pick' ? { label: line('放大镜，移动看词表', 'Magnifying glass over the vocabulary'), min: 0, max: 129279 } : null

  // A card to share: the drawing as it stands, on the same paper.
  const capture = useCallback(() => {
    const node = canvas.current, r = space.current?.getBoundingClientRect(), o = root.current?.getBoundingClientRect()
    if (!node || !r || !o) return null
    const card = document.createElement('canvas'), g = card.getContext('2d'), k = node.width / o.width
    if (!g) return null
    card.width = 1200; card.height = 900
    g.fillStyle = PAPER; g.fillRect(0, 0, 1200, 900)
    const top = Math.max(0, r.top - o.top - 60), high = Math.min(o.height - top, r.height + 90), s = Math.min(1080 / r.width, 760 / high)
    g.drawImage(node, (r.left - o.left) * k, top * k, r.width * k, high * k, (1200 - r.width * s) / 2, (840 - high * s) / 2, r.width * s, high * s)
    return card.toDataURL('image/jpeg', .88)
  }, [])
  useShareCapture(capture)

  // After the last sheet the same button goes back up to the sentence.
  const steps: Step<Depth>[] = useMemo(() => [...depths.map(at => ({
    id: at as string, chapter: at, title: tell(lang, line, open(top, at), null).title, enter: () => hands.current.go(at), show: () => hands.current.show(), seconds: 9,
  })), { id: 'up', chapter: 'pick', title: line('回到这句话', 'Back to the sentence'), enter: () => hands.current.back() }], [lang, line])
  const hands = useRef({ go, show, back })
  hands.current = { go, show, back }
  const shown = { stack: p.layer === LAYERS, far: p.long > LONGEST - .05, path: before !== null, pick: p.picked }[p.at]
  const from = p.at === 'pick' && p.picked ? scored : source[p.at]
  const words = <span className="dsu-words" lang={lang === 'zh' ? 'zh-CN' : 'en'}>{now.words.map((word, i) => <span key={i} data-from={i === now.words.length - 1 || undefined}>{word}</span>)}</span>

  return <WorldStage id={WORLD} label={line('拆开 DeepSeek-V4.1-Flash', 'Inside DeepSeek-V4.1-Flash')} controls={controls} shade="none">
    <div ref={root} className="dsp dsu" data-at={p.at} data-lang={lang} data-leaf={leaf ?? undefined}>
      <canvas ref={canvas} className="dsu-ink" aria-hidden="true" /><canvas ref={ghost} className="dsu-ink" aria-hidden="true" />
      <div ref={space} key={'room-' + p.at} className="dsu-room" data-solid="图" {...held && { role: 'slider', tabIndex: 0, 'aria-label': held.label, 'aria-valuemin': held.min, 'aria-valuemax': held.max, 'aria-valuenow': held.min }}
        onPointerDown={press} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift} onKeyDown={keys} />
      {p.at === 'stack' && <p ref={label} className="dsu-layer" aria-hidden="true">{lang === 'zh' ? <>第 <b>1</b> 层</> : <>Layer <b>1</b></>}</p>}
      {(p.at === 'path' || p.at === 'pick') && <p className="dsu-line">{words}{p.at === 'pick' && p.picked && <b key={now.next.id} className="dsu-got">{now.next.text}</b>}</p>}
      {p.at === 'path' && <>
        <p className="dsu-end"><b key={now.next.id} data-to>{now.next.text}</b></p>
        <div className="dsp-tray" role="group" aria-label={line('换一个词', 'Swap the word')} data-experience-overlay="true">
          <span>{line('换个词', 'Swap in')}</span>
          {verbs(lang).map((word, i) => <button key={word} type="button" aria-pressed={i === p.verb} onClick={() => swap(i)}>{word}</button>)}
        </div>
      </>}
      {p.at === 'far' && <div ref={slider} className="dsu-long" data-experience-overlay="true">
        <p><span>{line('文章', 'Text')} <b ref={long}>{number(wordsAt(p.long, now.words.length))}</b> {line('个词', 'words')}</span><span className="dsu-red">{line('细看', 'Studied')} <b ref={seen}>{number(looked(wordsAt(p.long, now.words.length)))}</b> {line('处', 'spots')}</span></p>
        <Slider label={line('文章有多长', 'Length of the text')} value={length} min={SHORTEST} max={LONGEST} step={.01} readout={number(wordsAt(length, now.words.length)) + line(' 个词', ' words')}
          onChange={value => { stretch(value); assign({ ...p, long: value }) }} />
      </div>}
      <WorldTitle key={p.at} title={lang === 'zh' ? title.split(/(?<=，)/).map(bit => <span key={bit} className="dsp-bit">{bit}</span>) : title}
        kicker={<button type="button" className="dsu-up" aria-label={line('回到这句话', 'Back to the sentence')} title={line('回到这句话', 'Back to the sentence')} onClick={back}><ArrowUp weight="bold" aria-hidden="true" />{now.words.slice(0, -1).join(lang === 'en' ? ' ' : '')}{lang === 'en' && ' '}<em>{now.words.at(-1)}</em></button>}
        text={<span key={text} className="dsp-said" aria-live="polite">{text}</span>} />
      <button type="button" className="dsp-source" data-experience-overlay="true" aria-haspopup="dialog" onClick={() => inspect(on => !on)}>{line(from[0], from[1])}</button>
      {facts && <Size lang={lang} line={line} onClose={() => inspect(false)} />}
      {leaf && <Leaf back={leaf === 'back'} done={() => { if (leaf === 'back') onBack(); else turn(null) }}><Print lang={lang} p={page} words={ended} /></Leaf>}
    </div>
    <Tools>
      <Tool icon={Info} label={line('真模型有多大，哪些是示意', 'Size of the real model, and what is a sketch')} pressed={facts} onClick={() => inspect(on => !on)} />
      {past.current.length > 0 && <Tool icon={ArrowUUpLeft} label={line('撤销', 'Undo')} onClick={undo} />}
      <Tool icon={ArrowCounterClockwise} label={line('重来', 'Start over')} onClick={restart} />
      <Tool icon={sound && !muted ? SpeakerHigh : SpeakerSlash} label={sound && !muted ? line('关闭提示音', 'Turn sounds off') : line('打开提示音', 'Turn sounds on')} pressed={sound && !muted}
        onClick={() => { if (sound && !muted) hear(false); else { hear(true); if (muted) toggle(); else { cues.unlock(); cues.play('pick') } } }} />
    </Tools>
    <StepBar world={WORLD} label={line('一层一层往下看', 'Look underneath')} steps={steps} now={p.at} shown={shown}
      chapters={depths.map(id => ({ id, icon: icons[id], label: line(chapterNames[id][0], chapterNames[id][1]) }))} />
  </WorldStage>
}
