/**
 * The words around a world's picture, for new and older worlds alike: the title and its
 * buttons, the readings, a longer explanation, and the bar of a story that plays as a film.
 * Styles are in world-kit/shared.css. The title has the same place and type as the story
 * text (GuideTour), so leaving the story moves nothing.
 * Pass text that is already translated: tx('中文').
 */
import { useWorldCue } from './world-kit/feedback'
import { Fragment, useEffect, useId, useRef, type CSSProperties, type ReactNode, type Ref } from 'react'
import { ArrowCounterClockwise, ArrowRight, Pause, Play, X, type Icon } from '@phosphor-icons/react'

/**
 * The one title on screen. `opening` is the large first view with its actions;
 * inside a mode leave it off and the title moves to the top left.
 */
export function WorldTitle({ kicker, title, text, opening = false, className = '', more, children }: {
  kicker?: ReactNode
  title: ReactNode
  text?: ReactNode
  opening?: boolean
  className?: string
  /** A formula or figure that belongs to the text. */
  more?: ReactNode
  /** Buttons. */
  children?: ReactNode
}) {
  return (
    <header className={`wk-title ${opening ? 'is-opening' : ''} ${className}`.trim()} data-experience-overlay="true">
      {kicker && <p className="wk-kicker">{kicker}</p>}
      {opening ? <h1>{wordBreaks(title, 5)}</h1> : <h2>{wordBreaks(title)}</h2>}
      {text && <p>{text}</p>}
      {more}
      {children && <div className="wk-actions">{children}</div>}
    </header>
  )
}

/** Chinese titles break at their punctuation. A stretch wider than the column may also break between two words. */
const wordBreaks = (title: ReactNode, longest = 10): ReactNode => {
  if (typeof title !== 'string' || typeof Intl.Segmenter !== 'function' || !title.split(/[，。？！：；、\s]/).some(part => /[\u4e00-\u9fff]/.test(part) && part.length > longest)) return title
  const words = [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(title)].map(word => word.segment)
  return words.map((word, at) => {
    const before = words[at - 1]
    const apart = before && !/^[\s，。？！：；、」』）的了吗呢吧着]/.test(word) && !/[「『（\s]$/.test(before) && word.length + before.length > 2
    return <Fragment key={at}>{apart && <wbr />}{word}</Fragment>
  })
}

/** `primary` is the single filled button of a screen; `outline` is the thing to try where StepBar has that button. */
export function Action({ icon: Glyph, primary = false, outline = false, onClick, children }: {
  icon?: Icon
  primary?: boolean
  outline?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className={`wk-action ${primary ? 'is-primary' : outline ? 'is-outline' : ''}`.trim()} onClick={onClick}>
      {Glyph && <Glyph aria-hidden="true" />}{children}
    </button>
  )
}

/** Readings beside the picture, one name and value per line, clear of the control bar. */
export function Readout({ ref, rows = [], note, line = false, className = '', children }: {
  ref?: Ref<HTMLElement>
  rows?: ReadonlyArray<readonly [name: string, value: ReactNode] | false | null | undefined | ''>
  note?: ReactNode
  /** Side by side under a picture that needs the full height. Phones always do this. */
  line?: boolean
  className?: string
  children?: ReactNode
}) {
  return (
    <aside ref={ref} className={`wk-readout ${line ? 'is-line' : ''} ${className}`.trim()} data-experience-overlay="true">
      {rows.map(row => row && <div key={row[0]}><small>{row[0]}</small><strong>{row[1]}</strong></div>)}
      {children}
      {note && <p>{note}</p>}
    </aside>
  )
}

/** A longer explanation over the picture. Esc, the cross and a click beside it close it. */
export function Explain({ title, closeLabel, onClose, children }: {
  title: string
  closeLabel: string
  onClose: () => void
  children: ReactNode
}) {
  const heading = useId()
  return (
    <div className="wk-explain" role="dialog" aria-modal="true" aria-labelledby={heading} data-experience-overlay="true"
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }}>
      <div className="wk-explain-card wk-glass">
        <button type="button" className="wk-round" autoFocus aria-label={closeLabel} onClick={onClose}><X aria-hidden="true" /></button>
        <h2 id={heading}>{title}</h2>
        {children}
      </div>
    </div>
  )
}

export function Slider({ label, value, min = 0, max = 1, step = 0.001, readout, onChange }: {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  readout?: string
  onChange: (value: number) => void
}) {
  const filled = `${((value - min) / (max - min || 1)) * 100}%`
  return <input className="wk-slider" type="range" aria-label={label} aria-valuetext={readout} min={min} max={max} step={step} value={value}
    style={{ '--filled': filled } as CSSProperties} onChange={event => onChange(Number(event.currentTarget.value))} />
}

/** The bar of a story that plays as one film: chapters above, play and position below. */
export function FilmBar({ label, chapters, chapter, onChapter, playing, ended = false, playLabel, onPlay, seekLabel, value, max, step = 0.05, valueText, onSeek, leaveLabel, onLeave, children }: {
  label: string
  chapters: ReadonlyArray<string>
  chapter: number
  onChapter: (index: number) => void
  playing: boolean
  ended?: boolean
  playLabel: string
  onPlay: () => void
  seekLabel: string
  value: number
  max: number
  step?: number
  valueText: string
  onSeek: (value: number) => void
  /** The one filled button: on to free play. */
  leaveLabel: string
  onLeave: () => void
  /** Small extras after the position, such as the speed. */
  children?: ReactNode
}) {
  const cue = useWorldCue()
  const row = useRef<HTMLDivElement>(null)
  // Chapters that do not fit slide sideways; keep the current one in sight.
  useEffect(() => {
    const box = row.current, now = box?.children[chapter] as HTMLElement | undefined
    if (box && now) box.scrollTo({ left: now.offsetLeft - (box.clientWidth - now.offsetWidth) / 2, behavior: 'smooth' })
  }, [chapter])
  return (
    <nav className="wk-film wk-glass" aria-label={label} data-experience-overlay="true">
      <div className="wk-film-chapters" ref={row}>
        {chapters.map((name, i) => <button type="button" key={i} aria-current={i === chapter ? 'step' : undefined} onClick={() => { if (i !== chapter) cue('next'); onChapter(i) }}>{name}</button>)}
      </div>
      <div>
        <button type="button" className="wk-round" aria-label={playLabel} title={playLabel} onClick={onPlay}>
          {ended ? <ArrowCounterClockwise weight="bold" /> : playing ? <Pause weight="fill" /> : <Play weight="fill" />}
        </button>
        <Slider label={seekLabel} max={max} step={step} value={value} readout={valueText} onChange={onSeek} />
        {children}
        <button type="button" className="wk-action is-primary" onClick={onLeave}>{leaveLabel}<ArrowRight weight="bold" aria-hidden="true" /></button>
      </div>
    </nav>
  )
}
