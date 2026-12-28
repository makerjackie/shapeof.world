import type { ReactNode } from 'react'
import { Slider, Tabs } from '~/components/experiences/world-kit'
import type { Source } from './contract'
import { pretty } from './model'
import type { Session } from './session'

type WithUI = { ui: Session }
export function Evidence({ type, children }: { type: Source; children: ReactNode }) {
  return <span className="ds-proof" data-evidence={type}>{children}</span>
}

export function Range({ name, value, min, max, show, step = 1, set }: {
  name: string; value: number; min: number; max: number; show?: string; step?: number; set: (value: number) => void
}) {
  const text = show ?? pretty(value)
  return <label className="ds-range">
    <span>{name}</span>
    <Slider label={name} min={min} max={max} value={value} step={step} readout={text} onChange={set} />
    <output>{text}</output>
  </label>
}

export function ContextTabs({ ui }: WithUI) {
  const { lab: { s }, w, alter } = ui
  return <Tabs label={w.scene} value={s.scene ? '1' : '0'}
    tabs={[{id:'0', label:w.fruit}, {id:'1', label:w.phone}]}
    onChange={value => {
      const scene = value === '1' ? 1 : 0
      if (s.scene === scene) return
      // Switching the scene after picking the common ending is itself the experiment.
      const at = s.at === 'tokens' && s.shown ? 'context' : s.at
      alter({ scene, at, shown: at !== 'tokens', focus: at==='context' || at!=='tokens' && s.focus })
    }} />
}
