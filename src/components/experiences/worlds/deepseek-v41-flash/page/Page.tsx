import { ArrowCounterClockwise, ArrowUUpLeft, Eye, Info, MagnifyingGlassPlus, PenNib, SpeakerHigh, SpeakerSlash, TextT, UsersThree } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useI18n } from '~/i18n'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { decodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import type { Lang } from '../contract'
import { WORLD } from '../model'
import { useSonifier, type Cue } from '../sound'
import { source as sources, tell, type Deed } from './copy'
import { Crowd } from './Crowd'
import { Facts } from './Facts'
import { postcard } from './postcard'
import { Sense } from './Sense'
import { enter, finish, finished, initial, isDeep, page, publish, restore, scenes, textOf, view, type Page, type Scene, type Unit } from './state'
import { weave, type Sight } from './threads'
import './page.css'
import { useWordsEnd } from './useWordsEnd'

const chapterOf = { two: 'read', same: 'read', look: 'look', ask: 'ask', write: 'write' } as const
type Chapter = typeof chapterOf[Scene]
const EASE = 'cubic-bezier(.22, .8, .3, 1)'

/** The address follows the page. A new step can be left with the browser's back button. */
function useAddress(p: Page, lang: Lang, open: (p: Page) => void) {
  const packed = useShareableState({ state: publish(p, lang) })
  const scene = useRef(p.at), restoring = useRef(true), latest = useRef(open)
  latest.current = open
  useEffect(() => {
    const path = location.pathname
    const back = () => {
      if (location.pathname !== path) return
      const data = decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))
      if (isDeep(data)) return
      restoring.current = true
      latest.current(restore(data, lang))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [lang])
  useEffect(() => {
    const moved = scene.current !== p.at
    scene.current = p.at
    if (restoring.current) { restoring.current = false; return }
    const url = withShareState(location.href, packed)
    if (url === location.href) return
    try { history[moved ? 'pushState' : 'replaceState'](history.state, '', url) } catch { /* Sharing still works without it. */ }
  }, [packed, p.at])
}

function Sentence({ lang, row, list, gaze, editable, typed, hint, onGrab, onTap }: {
  lang: Lang
  row: 'a' | 'b'
  list: readonly Unit[]
  gaze?: readonly number[]
  editable?: boolean
  /** How many words of the ending are on the page so far. */
  typed?: number
  hint: (u: Unit) => string
  onGrab?: (e: PointerEvent<HTMLButtonElement>, u: Unit) => void
  onTap?: (u: Unit) => void
}) {
  const one = (u: Unit, i: number) => {
    const fixed = !editable || u.kind === 'word' || u.kind === 'tail'
    return <span key={u.key} className="dsp-unit" data-kind={u.kind} data-key={u.key} data-gone={u.gone || undefined} data-lead={u.text.startsWith(' ') || (lang === 'en' && u.kind === 'verb' && u.gone) || undefined}
      data-hidden={u.kind === 'tail' && typed !== undefined && +u.key.slice(4) >= typed || undefined} style={gaze ? { '--gaze': Math.min(1, .16 + gaze[i] * 2.4) } as CSSProperties : undefined}>
      {fixed ? <span className="dsp-text">{u.text.trim()}</span>
        : <button type="button" className="dsp-text" aria-label={hint(u)} title={hint(u)} onPointerDown={e => { if (!u.gone) onGrab?.(e, u) }} onClick={() => onTap?.(u)}>{u.text.trim() || '？'}</button>}
      <small className="dsp-id" aria-hidden="true">{u.ids.join(' ')}</small>
    </span>
  }
  const front = list.filter(u => u.kind !== 'tail').length
  return <p className="dsp-line" data-row={row} lang={lang === 'zh' ? 'zh-CN' : 'en'}>
    <span className="dsp-front">{list.slice(0, 2).map(one)}<br className="dsp-fold" />{list.slice(2, front).map((u, i) => one(u, i + 2))}</span>
    <span className="dsp-tail">{list.slice(front).map((u, i) => one(u, i + front))}<i className="dsp-caret" /></span>
  </p>
}

/** The same word twice, printed one over the other. Pull them apart and they fall back into one. */
function Pair({ text, id, reduced, label, grab }: {
  text: string; id: number; reduced: boolean; label: string
  grab: (e: PointerEvent<HTMLElement>, drop: () => boolean) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (reduced || !host.current) return
    const root = host.current.closest('.dsp')!, runs = ['a', 'b'].map((row, i) => {
      const start = root.querySelector(`[data-row="${row}"] [data-key="word"] .dsp-text`)!.getBoundingClientRect()
      const copy = host.current!.children[i] as HTMLElement, end = copy.firstElementChild!.getBoundingClientRect()
      const x = start.left + start.width / 2 - end.left - end.width / 2, y = start.top + start.height / 2 - end.top - end.height / 2
      return copy.animate([
        { transform: `translate(${x}px, ${y}px) scale(${start.height / end.height})`, opacity: 0, easing: 'linear' },
        { transform: `translate(${x}px, ${y}px) scale(${start.height / end.height})`, opacity: 1, offset: .12, easing: 'cubic-bezier(.5, 0, .2, 1)' },
        { transform: `translate(${i ? 26 : -26}px, 0)`, opacity: 1, offset: .74, easing: 'cubic-bezier(.3, 0, .2, 1)' },
        { transform: 'none', opacity: 1 },
      ], { duration: 1900, delay: 500, fill: 'backwards' })
    })
    return () => runs.forEach(run => run.cancel())
  }, [reduced])
  return <div ref={host} className="dsp-pair">
    {[0, 1].map(i => <button key={i} type="button" aria-label={label} title={label} tabIndex={i ? 0 : -1} onPointerDown={e => grab(e, () => false)}>
      <span className="dsp-text">{text}</span><small>{id}</small>
    </button>)}
  </div>
}

export function PaperPage({ controls, onDeep }: { controls: ExperienceControls; onDeep: () => void }) {
  const { locale } = useI18n()
  const lang = locale === 'en' ? 'en' : 'zh'
  return <Sheet key={lang} lang={lang} controls={controls} onDeep={onDeep} />
}

function Sheet({ lang, controls, onDeep }: { lang: Lang; controls: ExperienceControls; onDeep: () => void }) {
  const line = useCallback((zh: string, en: string) => lang === 'zh' ? zh : en, [lang])
  const incoming = useIncomingShareState()
  const [p, assign] = useState(() => restore(incoming, lang))
  const [last, remember] = useState<{ before: Page | null; deed: Deed }>({ before: null, deed: null })
  const [facts, inspect] = useState(false)
  const [sound, hear] = useState(false)
  const [typed, type] = useState(0)
  const past = useRef<Page[]>([])
  const reduced = useWorldReducedMotion()
  const { muted, toggle, cues } = useSonifier()
  const root = useRef<HTMLDivElement>(null), web = useRef<SVGSVGElement>(null)
  const threads = useRef<ReturnType<typeof weave> | null>(null)
  const flight = useRef<{ from: DOMRect; key: string }[]>([])
  const writing = useRef(0)
  const { verbs } = page[lang]

  useAddress(p, lang, next => { stop(); past.current = []; inspect(false); remember({ before: null, deed: null }); assign(next) })
  useWordsEnd(root, p.at)
  const capture = useCallback(() => postcard(lang, latest.current), [lang])
  const latest = useRef(p)
  latest.current = p
  useShareCapture(capture)

  function stop() { window.clearTimeout(writing.current); writing.current = 0 }
  useEffect(() => stop, [])
  const play = (cue: Cue, value = .5) => { if (sound && !muted) cues.play(cue, value) }
  function change(next: Page, deed: Deed = null, cue: Cue = 'pick') {
    past.current.push(p)
    if (past.current.length > 60) past.current.shift()
    remember({ before: p.at === next.at ? p : null, deed })
    assign(next)
    play(cue, view(lang, next).lean)
  }
  const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector) ?? null
  const place = (selector: string, key: string) => {
    const from = find(selector)?.getBoundingClientRect()
    if (from) flight.current.push({ from, key })
  }

  /** A word goes into the hole, the old one goes home. */
  function put(verb: number): void {
    stop()
    if (verb === p.verb) return take('verb')
    place(`[data-chip="${verb}"]`, '[data-row="a"] [data-key="verb"] .dsp-text')
    if (p.verb >= 0) place('[data-row="a"] [data-key="verb"] .dsp-text', `[data-chip="${p.verb}"]`)
    change({ ...p, verb, tail: [], shown: p.at !== 'write' }, { kind: p.verb < 0 ? 'back' : 'swap', what: verbs[verb].trim() }, 'gather')
  }
  /** Take a word out, or put it back. */
  function take(key: string): void {
    if (key === 'verb') {
      if (p.at !== 'look') return
      if (p.verb < 0) return put(past.current.filter(old => old.verb >= 0).pop()?.verb ?? 0)
      place('[data-row="a"] [data-key="verb"] .dsp-text', `[data-chip="${p.verb}"]`)
      return change({ ...p, verb: -1, shown: true }, { kind: 'out', what: verbs[p.verb].trim() }, 'back')
    }
    const at = key === 'who' ? 0 : +key.slice(4) + 2, gone = p.gone.includes(at)
    change({ ...p, gone: gone ? p.gone.filter(i => i !== at) : [...p.gone, at], shown: true },
      { kind: gone ? 'back' : 'out', what: now.units.find(u => u.key === key)!.text.trim() }, gone ? 'pick' : 'back')
  }
  function pick(id: number, from: string) {
    stop()
    const tail = [...p.tail, id]
    place(from, `[data-row="a"] [data-key="tail${p.tail.length}"] .dsp-text`)
    change({ ...p, tail, shown: finished(lang, tail) }, null, 'draw')
  }
  /** It writes the rest by itself, one word at a time. A second press skips to the end. */
  function write() {
    const whole = finish(lang, p)
    if (writing.current || reduced) { stop(); return change({ ...p, tail: whole, shown: true }, null, 'gather') }
    past.current.push(p)
    const next = () => {
      const now = latest.current, tail = whole.slice(0, now.tail.length + 1), done = tail.length === whole.length
      place('[data-choice="0"]', `[data-row="a"] [data-key="tail${now.tail.length}"] .dsp-text`)
      assign({ ...now, tail, shown: done })
      play('draw', .6)
      writing.current = done ? 0 : window.setTimeout(next, 1150)
    }
    next()
  }
  const demonstrate = () => {
    if (p.at === 'write') return write()
    put(p.verb === 1 ? 0 : 1)
  }
  function go(at: Scene) { stop(); inspect(false); change(enter(p, at), null, at === 'two' ? 'back' : 'gather') }
  function undo() {
    stop()
    const old = past.current.pop()
    if (!old) return
    remember({ before: null, deed: null }); assign(old); play('back')
  }
  function restart() { stop(); inspect(false); past.current = []; remember({ before: null, deed: null }); assign({ ...initial }); play('back') }

  /** Drag a word. `drop` says whether the place it was let go of takes it; otherwise it glides home. */
  const grab = useCallback((e: PointerEvent<HTMLElement>, drop: (x: number, y: number, far: number) => boolean) => {
    if (e.button) return
    const node = e.currentTarget, x = e.clientX, y = e.clientY, pointer = e.pointerId
    let held = false
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointer) return
      const dx = ev.clientX - x, dy = ev.clientY - y
      if (!held && Math.hypot(dx, dy) < 7) return
      if (!held) { held = true; node.dataset.held = ''; if (node.dataset.chip) root.current!.dataset.carrying = '' }
      node.style.translate = `${dx}px ${dy}px`
      threads.current?.wake()
    }
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointer) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (!held) return
      const swallow = (click: Event) => { click.preventDefault(); click.stopPropagation() }
      node.addEventListener('click', swallow, { capture: true, once: true })
      window.setTimeout(() => node.removeEventListener('click', swallow, true), 60)
      const dx = ev.clientX - x, dy = ev.clientY - y
      const taken = ev.type === 'pointerup' && drop(ev.clientX, ev.clientY, Math.hypot(dx, dy) / Math.max(30, node.offsetHeight))
      delete node.dataset.held
      delete root.current?.dataset.carrying
      node.style.translate = ''
      if (!taken) node.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.3, 1.4, .5, 1)' })
      threads.current?.wake()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }, [])
  const overHole = (x: number, y: number) => {
    const hole = find('[data-row="a"] [data-key="verb"]')?.getBoundingClientRect()
    return !!hole && x > hole.left - 28 && x < hole.right + 28 && y > hole.top - 34 && y < hole.bottom + 34
  }

  // The two endings of the opening write themselves, again and again.
  const endings = useMemo(() => [0, 1].map(verb => finish(lang, { verb, gone: [], tail: [] })), [lang])
  const most = Math.max(...endings.map(tail => tail.length))
  useEffect(() => {
    if (p.at !== 'two') return
    if (reduced) { type(most); return }
    type(0)
    let timer = 0
    const tick = (n: number) => { timer = window.setTimeout(() => { type(n); tick(n === most ? 0 : n + 1) }, n === 0 ? 5200 : n === 1 ? 1100 : 300) }
    tick(1)
    return () => window.clearTimeout(timer)
  }, [p.at, most, reduced])

  const now = view(lang, p), deal = p.at === 'two' || p.at === 'same'
  const done = p.at === 'write' && finished(lang, p.tail)
  const { title, text } = tell(lang, line, p, last.before, last.deed)
  const before = p.at === 'ask' && last.before && last.before.verb !== p.verb ? view(lang, last.before).experts : null
  const choices = now.next.filter(n => n.p > .012).slice(0, 3)

  useLayoutEffect(() => {
    const engine = threads.current = weave(web.current!)
    const wake = () => engine.wake(), size = new ResizeObserver(wake)
    size.observe(root.current!)
    void document.fonts?.ready.then(wake)
    return () => { size.disconnect(); engine.dispose(); threads.current = null }
  }, [])
  useLayoutEffect(() => {
    const list: Sight[] = [], unit = (key: string) => find(`[data-row="a"] [data-key="${key}"] .dsp-text`)
    const heavy = Math.min(30, Math.max(17, root.current!.clientWidth * .021))
    if (p.at === 'look' || (p.at === 'write' && !done)) {
      now.units.slice(0, -1).forEach((u, i) => { if (!u.gone) list.push({ key: u.key, kind: 'word', to: unit(u.key), width: 1.1 + now.gaze[i] * heavy }) })
    }
    if (p.at === 'look') [now.lean, 1 - now.lean].forEach((w, i) => list.push({ key: 'sense' + i, kind: 'vessel', to: find(`[data-key="sense${i}"] svg`), width: .4 + w * heavy * .6 }))
    if (p.at === 'ask') {
      now.experts.forEach(id => list.push({ key: 'seat' + id, kind: 'seat', to: find(`[data-seat="${id}"]`), width: 1.7 }))
      list.push({ key: 'always', kind: 'seat', to: find('.dsp-always svg'), width: 1.7 })
    }
    threads.current?.set(unit(now.units[now.units.length - 1].key), list, reduced)
  }, [now, p.at, done, reduced])
  useLayoutEffect(() => {
    for (const { from, key } of flight.current.splice(0)) {
      const node = find(key), to = node?.getBoundingClientRect()
      if (!node || !to || !to.width || reduced) continue
      node.animate([
        { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.height / to.height})`, opacity: .5 },
        { transform: 'none', opacity: 1 },
      ], { duration: 460, easing: EASE })
    }
  }, [p, reduced])

  const steps: Step<Chapter>[] = scenes.map(at => ({
    id: at, chapter: chapterOf[at], enter: () => go(at), seconds: at === 'two' ? 6 : 7,
    title: at === 'two' ? line('同一个「苹果」', 'Same word, two meanings') : tell(lang, line, enter(initial, at), null, null).title,
    show: at === 'look' || at === 'ask' || at === 'write' ? demonstrate : undefined,
  }))
  const hint = (u: Unit) => u.gone ? line('放回这个词', 'Put a word back') : line('拿走「' + u.text.trim() + '」', 'Take out “' + u.text.trim() + '”')
  const tray = p.at === 'look' || p.at === 'ask' || done

  return <WorldStage id={WORLD} label={line('拆开 DeepSeek-V4.1-Flash', 'Inside DeepSeek-V4.1-Flash')} controls={controls} shade="none">
    <div ref={root} className="dsp" data-at={p.at} data-lang={lang} data-done={done || undefined}>
      <svg ref={web} className="dsp-threads" aria-hidden="true" />
      <Sentence lang={lang} row="a" list={deal ? view(lang, { verb: 0, gone: [], tail: endings[0] }).units : now.units} gaze={p.at === 'look' ? now.gaze : undefined}
        editable={p.at === 'look' || p.at === 'ask'} typed={deal ? p.at === 'two' ? typed : 0 : undefined} hint={hint}
        onTap={u => { if (p.at === 'look') take(u.key) }}
        onGrab={(e, u) => { if (p.at === 'look') grab(e, (_x, _y, far) => { if (far < .8) return false; take(u.key); return true }) }} />
      {deal && <Sentence lang={lang} row="b" list={view(lang, { verb: 1, gone: [], tail: endings[1] }).units} typed={p.at === 'two' ? typed : 0} hint={hint} />}
      {p.at === 'same' && <Pair text={page[lang].word.trim()} id={now.units.at(-1)!.ids[0]} reduced={reduced} label={line('拖开再放手', 'Pull apart and let go')} grab={grab} />}
      {p.at === 'look' && <Sense lang={lang} lean={now.lean} reduced={reduced} line={line} />}
      {p.at === 'ask' && <Crowd experts={now.experts} before={before} always={line('常驻', 'Always on')}
        label={line('384 位专家里请了 6 位，另有 1 位常驻', 'Six of 384 experts called, plus one always on duty')} />}
      {tray && <div className="dsp-tray" role="group" aria-label={line('换一个词', 'Swap the word')} data-experience-overlay="true">
        <span>{line('换个词', 'Swap in')}</span>
        {verbs.map((word, i) => <button key={word} type="button" data-chip={i} aria-pressed={i === p.verb}
          onPointerDown={e => { if (i !== p.verb) grab(e, (x, y) => { if (!overHole(x, y)) return false; put(i); return true }) }}
          onClick={() => { if (i !== p.verb || p.at === 'look') put(i) }}>{word.trim()}</button>)}
      </div>}
      {p.at === 'write' && !done && <div className="dsp-next" role="group" aria-label={line('下一个词', 'Next word')}>
        {choices.map((c, i) => <button key={p.tail.length + '/' + c.id} type="button" data-choice={i} style={{ '--p': c.p } as CSSProperties} onClick={() => pick(c.id, `[data-choice="${i}"]`)}>
          <b>{textOf(lang, c.id).trim()}</b><i />{i === 0 && <small>{Math.min(99, Math.round(c.p * 100))}%</small>}
        </button>)}
      </div>}
      <WorldTitle key={p.at} opening={p.at === 'two'} kicker={p.at === 'two' ? 'DeepSeek-V4.1-Flash' : line(chapterNames[chapterOf[p.at]][0], chapterNames[chapterOf[p.at]][1])}
        title={p.at === 'two' ? lang === 'zh' ? <><span className="dsp-bit">同一个<em>「苹果」</em>，</span><span className="dsp-bit">AI 怎么知道</span><span className="dsp-bit">说的是哪个？</span></> : <><span className="dsp-bit">Same word, <em>bank</em>.</span> <span className="dsp-bit">How can AI tell?</span></> : lang === 'zh' ? title.split(/(?<=，)/).map(bit => <span key={bit} className="dsp-bit">{bit}</span>) : title}
        text={<span key={text} className="dsp-said" aria-live="polite">{text}</span>}>
        {done && <Action outline icon={MagnifyingGlassPlus} onClick={onDeep}>{line('再往里看', 'Look deeper')}</Action>}
      </WorldTitle>
      <button type="button" className="dsp-source" data-experience-overlay="true" aria-haspopup="dialog" onClick={() => inspect(open => !open)}>{line(sources[p.at][0], sources[p.at][1])}</button>
      {facts && <Facts lang={lang} line={line} onClose={() => inspect(false)} onDeep={onDeep} />}
    </div>
    <Tools>
      <Tool icon={Info} label={line('哪些是真的，哪些是小模型算的', 'What is real and what is the tiny model')} pressed={facts} onClick={() => inspect(open => !open)} />
      {past.current.length > 0 && <Tool icon={ArrowUUpLeft} label={line('撤销', 'Undo')} onClick={undo} />}
      <Tool icon={ArrowCounterClockwise} label={line('重来', 'Start over')} onClick={restart} />
      <Tool icon={sound && !muted ? SpeakerHigh : SpeakerSlash} label={sound && !muted ? line('关闭提示音', 'Turn sounds off') : line('打开提示音', 'Turn sounds on')} pressed={sound && !muted}
        onClick={() => { if (sound && !muted) hear(false); else { hear(true); if (muted) toggle(); else { cues.unlock(); cues.play('pick') } } }} />
    </Tools>
    <StepBar world={WORLD} label={line('跟着一个词走完', 'Follow one word')} steps={steps} now={p.at} shown={p.shown}
      chapters={(['read', 'look', 'ask', 'write'] as const).map(id => ({ id, icon: icons[id], label: line(chapterNames[id][0], chapterNames[id][1]) }))} />
  </WorldStage>
}

const icons = { read: TextT, look: Eye, ask: UsersThree, write: PenNib }
const chapterNames = {
  read: ['认字', 'Read'], look: ['回头看', 'Look back'], ask: ['请专家', 'Ask'], write: ['接着写', 'Write'],
} as const
