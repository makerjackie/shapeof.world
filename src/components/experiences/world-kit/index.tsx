/**
 * The controls every world shares, so each new world looks and works like the
 * others and only has to build its own scene. See WORLDS.md.
 *
 * One title on the left, one row of modes at the bottom, and each mode shows
 * only its own controls. The kit places everything clear of the site header and
 * handles phones, phones held sideways, keyboards and the picture-only view.
 * Pass text that is already translated: tx('中文').
 */
import { useId, type CSSProperties, type ReactNode } from 'react'
import { CaretLeft, CaretRight, Pause, Play, X, type Icon } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useRegisterExperienceCapabilities } from '../ExperienceCapabilities'
import './world-kit.css'

type Overlay = { children?: ReactNode; className?: string }

/** Fills the page. Put the canvas first, then the controls. */
export function WorldStage({ id, label, controls, shade = 'side', children }: {
  id: string
  label: string
  controls: ExperienceControls
  /** Darkens the picture behind the text: at the side, at top and bottom only, or not at all. */
  shade?: 'side' | 'ends' | 'none'
  children: ReactNode
}) {
  useRegisterExperienceCapabilities(id, { supportsImmersive: true, hasFreeControls: true })
  return (
    <div className="wk-frame">
      <section className="wk" data-shade={shade} aria-label={label}
        onPointerDown={() => controls.registerInteraction()} onKeyDown={() => controls.registerInteraction()}>
        {children}
      </section>
    </div>
  )
}

/**
 * The one title on screen. `opening` is the large first view with its actions;
 * inside a mode leave it off and the title moves to the top left.
 */
export function WorldTitle({ kicker, title, text, opening = false, children }: Overlay & {
  kicker?: string
  title: string
  text?: ReactNode
  opening?: boolean
}) {
  return (
    <header className={opening ? 'wk-title is-opening' : 'wk-title'} data-experience-overlay="true">
      {kicker && <p className="wk-kicker">{kicker}</p>}
      {opening ? <h1>{title}</h1> : <h2>{title}</h2>}
      {text && <p>{text}</p>}
      {children && <div className="wk-actions">{children}</div>}
    </header>
  )
}

/** `primary` is the single filled button of a screen. */
export function Action({ icon: Glyph, primary = false, onClick, children }: {
  icon?: Icon
  primary?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className={primary ? 'wk-action is-primary' : 'wk-action'} onClick={onClick}>
      {Glyph && <Glyph aria-hidden="true" />}{children}
    </button>
  )
}

export type Mode<Id extends string> = { id: Id; label: string; icon: Icon }

/** What the visitor can do here: two to five modes, always in the same place. */
export function ModeBar<Id extends string>({ label, modes, value, onChange }: {
  label: string
  modes: readonly Mode<Id>[]
  value: Id
  onChange: (id: Id) => void
}) {
  return (
    <nav className="wk-modes wk-glass" aria-label={label} data-experience-overlay="true">
      {modes.map(({ id, label: name, icon: Glyph }) => (
        <button key={id} type="button" aria-current={id === value ? 'page' : undefined} onClick={() => onChange(id)}>
          <Glyph aria-hidden="true" /><span>{name}</span>
        </button>
      ))}
    </nav>
  )
}

/** Choices inside a mode, such as which part or which place. */
export function Tabs<Id extends string>({ label, tabs, value, onChange }: {
  label: string
  tabs: readonly { id: Id; label: string }[]
  value: Id
  onChange: (id: Id) => void
}) {
  return (
    <div className="wk-tabs wk-glass" role="group" aria-label={label} data-experience-overlay="true">
      {tabs.map(tab => (
        <button key={tab.id} type="button" aria-pressed={tab.id === value} onClick={() => onChange(tab.id)}>{tab.label}</button>
      ))}
    </div>
  )
}

/** Small round buttons at the bottom right: reset, labels, light. */
export function Tools({ children }: Overlay) {
  return <div className="wk-tools" data-experience-overlay="true">{children}</div>
}

export function Tool({ icon: Glyph, label, pressed, onClick }: { icon: Icon; label: string; pressed?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="wk-round" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}>
      <Glyph aria-hidden="true" />
    </button>
  )
}

/** How to move, bottom left, for example 拖动旋转 · 滚轮缩放. */
export function Hint({ children }: Overlay) {
  return <p className="wk-hint" data-experience-overlay="true">{children}</p>
}

/** Explains the one thing the visitor picked. */
export function Card({ kicker, title, onClose, closeLabel, onPrevious, onNext, previousLabel, nextLabel, children }: Overlay & {
  kicker?: string
  title: string
  onClose?: () => void
  closeLabel?: string
  onPrevious?: () => void
  onNext?: () => void
  previousLabel?: string
  nextLabel?: string
}) {
  const heading = useId()
  return (
    <aside className="wk-card wk-glass" aria-labelledby={heading} data-experience-overlay="true">
      <div className="wk-card-head">
        <span>{kicker}</span>
        {onClose && <button type="button" className="wk-round" aria-label={closeLabel} title={closeLabel} onClick={onClose}><X aria-hidden="true" /></button>}
      </div>
      <h3 id={heading}>{title}</h3>
      <div className="wk-card-body">{children}</div>
      {(onPrevious || onNext) && (
        <div className="wk-card-foot">
          <button type="button" className="wk-round" aria-label={previousLabel} title={previousLabel} onClick={onPrevious}><CaretLeft aria-hidden="true" /></button>
          <button type="button" className="wk-round" aria-label={nextLabel} title={nextLabel} onClick={onNext}><CaretRight aria-hidden="true" /></button>
        </div>
      )}
    </aside>
  )
}

/** Play button and slider above the modes: time, scale, how far something is taken apart. */
export function Transport({ label, value, min = 0, max = 1, step = 0.001, onChange, playing, onPlay, playLabel, start, end, readout, note }: {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  onChange: (value: number) => void
  playing?: boolean
  onPlay?: () => void
  playLabel?: string
  start?: string
  end?: string
  readout?: string
  /** One line above the bar, for limits of the model. */
  note?: string
}) {
  return (
    <div className="wk-transport" data-experience-overlay="true">
      {note && <p>{note}</p>}
      <div className="wk-glass">
        {onPlay && (
          <button type="button" className="wk-round" aria-label={playLabel} title={playLabel} onClick={onPlay}>
            {playing ? <Pause aria-hidden="true" weight="fill" /> : <Play aria-hidden="true" weight="fill" />}
          </button>
        )}
        {start && <span>{start}</span>}
        <Slider label={label} value={value} min={min} max={max} step={step} readout={readout} onChange={onChange} />
        {end && <span>{end}</span>}
        {readout && <output>{readout}</output>}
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

/** A dot on the thing itself. Set `x` and `y` in pixels, or place it with drei's <Html center>. */
export function Pin({ label, x, y, always = false, onClick }: { label: string; x?: number; y?: number; always?: boolean; onClick: () => void }) {
  const placed = x === undefined || y === undefined ? undefined : { transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)` }
  return (
    <button type="button" className={placed ? 'wk-pin is-placed' : 'wk-pin'} data-always={always || undefined} data-experience-overlay="true"
      aria-label={label} style={placed} onClick={onClick}><span>{label}</span></button>
  )
}
