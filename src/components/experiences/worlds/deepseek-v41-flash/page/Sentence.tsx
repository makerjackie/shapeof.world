import type { CSSProperties, PointerEvent } from 'react'
import type { Lang } from '../topic'
import { finish, view, type Page, type Unit } from './state'

export function Sentence({ lang, row, list, gaze, editable, typed, hint, onGrab, onTap }: {
  lang: Lang
  row: 'a' | 'b'
  list: readonly Unit[]
  gaze?: readonly number[]
  editable?: boolean
  /** How many words of the ending are on the page so far. */
  typed?: number
  hint?: (u: Unit) => string
  onGrab?: (e: PointerEvent<HTMLButtonElement>, u: Unit) => void
  onTap?: (u: Unit) => void
}) {
  const one = (u: Unit, i: number) => {
    const fixed = !editable || u.kind === 'word' || u.kind === 'tail'
    // While the ending types itself, the caret stands after the last word that is there.
    const writing = typed !== undefined && (typed ? u.key === 'tail' + (typed - 1) : u.kind === 'word')
    return <span key={u.key} className="dsp-unit" data-kind={u.kind} data-key={u.key} data-gone={u.gone || undefined} data-lead={u.text.startsWith(' ') || (lang === 'en' && u.kind === 'verb' && u.gone) || undefined}
      data-hidden={u.kind === 'tail' && typed !== undefined && +u.key.slice(4) >= typed || undefined} style={gaze ? { '--gaze': Math.min(1, .16 + gaze[i] * 2.4) } as CSSProperties : undefined}>
      {fixed ? <span className="dsp-text">{u.text.trim()}</span>
        : <button type="button" className="dsp-text" aria-label={hint?.(u)} title={hint?.(u)} onPointerDown={e => { if (!u.gone) onGrab?.(e, u) }} onClick={() => onTap?.(u)}>{u.text.trim() || '？'}</button>}
      <small className="dsp-id" aria-hidden="true">{u.ids.join(' ')}</small>
      {writing && <i className="dsp-caret" data-typing />}
    </span>
  }
  const front = list.filter(u => u.kind !== 'tail').length
  return <p className="dsp-line" data-row={row} lang={lang === 'zh' ? 'zh-CN' : 'en'}>
    <span className="dsp-front">{list.slice(0, 2).map(one)}<br className="dsp-fold" />{list.slice(2, front).map((u, i) => one(u, i + 2))}</span>
    <span className="dsp-tail">{list.slice(front).map((u, i) => one(u, i + front))}{typed === undefined && <i className="dsp-caret" />}</span>
  </p>
}

/** The page as it was left, words only: what is printed on the sheet that gets turned over. */
export function Print({ lang, p, words }: { lang: Lang; p: Page; words: string }) {
  const two = p.at === 'two' || p.at === 'same'
  const rows = two ? [0, 1].map(verb => { const base = { verb, gone: [], tail: [] }; return view(lang, { ...base, tail: p.at === 'two' ? finish(lang, base) : [] }).units }) : [view(lang, p).units]
  return <div className="dsp" data-at={p.at} data-lang={lang} data-done={p.at === 'write' && p.shown || undefined} style={words ? { '--words': words } as CSSProperties : undefined} aria-hidden="true">
    {rows.map((list, i) => <Sentence key={i} lang={lang} row={i ? 'b' : 'a'} list={list} />)}
  </div>
}
