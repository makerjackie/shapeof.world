/**
 * The controls every world shares, so each new world looks and works like the
 * others and only has to build its own scene. See WORLDS.md.
 *
 * One title on the left, one bar at the bottom that leads through the world
 * (StepBar), and each chapter shows only its own controls. The kit places everything clear of the site header and
 * handles phones, phones held sideways, keyboards and the picture-only view.
 * Pass text that is already translated: tx('中文').
 */
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { CaretLeft, CaretRight, Pause, Play, X, type Icon } from '@phosphor-icons/react'

import { holdWorldAudio } from '~/lib/world-playback'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { touchWords } from '~/lib/app-bridge'
import { useRegisterExperienceCapabilities } from '../ExperienceCapabilities'
import { Action, Slider, WorldTitle } from '../world-ui'
import { useWorldCue } from './feedback'
import './world-kit.css'

export { Action, Slider, WorldTitle }
export { MoreSteps, StepBar } from './StepBar'
export type { Step } from './steps'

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

export type Mode<Id extends string> = { id: Id; label: string; icon: Icon }

/** What the visitor can do here: two to five modes, always in the same place. New worlds use StepBar, which has the same tabs and also leads the way. */
export function ModeBar<Id extends string>({ label, modes, value, onChange }: {
  label: string
  modes: readonly Mode<Id>[]
  value: Id
  onChange: (id: Id) => void
}) {
  const cue = useWorldCue()
  return (
    <nav className="wk-modes wk-glass" aria-label={label} data-experience-overlay="true">
      {modes.map(({ id, label: name, icon: Glyph }) => (
        <button key={id} type="button" aria-current={id === value ? 'page' : undefined} onClick={() => {
          if (id !== value) cue('next')
          onChange(id)
        }}>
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
  return <p className="wk-hint" data-experience-overlay="true">{typeof children === 'string' ? touchWords(children) : children}</p>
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

/** Only use a pause flag for a real hold, never for an idle scene. */
export function usePausedAudio(paused: boolean) {
  useEffect(() => paused ? holdWorldAudio() : undefined, [paused])
}

/** Pause audio only on an explicit pause. An idle slider, a completed
 * animation and scrubbing must still allow the visitor to trigger sounds. */
export function useAudioTransport(playing: boolean | undefined, scope?: string) {
  const held = useRef<(() => void) | undefined>(undefined)
  function release() {
    held.current?.()
    held.current = undefined
  }
  useEffect(() => release, [scope])
  useEffect(() => { if (playing !== false) release() }, [playing])
  return () => {
    if (playing) held.current ??= holdWorldAudio()
    else release()
  }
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
  const syncAudio = useAudioTransport(onPlay ? playing : undefined, label)
  return (
    <div className="wk-transport" data-experience-overlay="true">
      {note && <p>{note}</p>}
      <div className="wk-glass">
        {onPlay && (
          <button type="button" className="wk-round" aria-label={playLabel} title={playLabel} onClick={() => { syncAudio(); onPlay() }}>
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

/** A dot on the thing itself. Set `x` and `y` in pixels, or place it with drei's <Html center>. */
export function Pin({ label, x, y, always = false, onClick }: { label: string; x?: number; y?: number; always?: boolean; onClick: () => void }) {
  const placed = x === undefined || y === undefined ? undefined : { transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)` }
  return (
    <button type="button" className={placed ? 'wk-pin is-placed' : 'wk-pin'} data-always={always || undefined} data-experience-overlay="true"
      aria-label={label} style={placed} onClick={onClick}><span>{label}</span></button>
  )
}
