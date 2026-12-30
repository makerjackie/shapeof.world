import { useAudioTransport } from '~/components/experiences/world-kit'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowsClockwise, Pause, Play, Wind } from '@phosphor-icons/react'
import { useExperienceI18n } from '~/i18n/experience'
import { LIFE, settle, type Sky, type Weather } from './life'
import chart from './art/chart.webp'

/** Coldest weather on the map. */
export const COLD = 30
/**
 * Where each crystal of chart.webp was grown: thirteen temperatures across, four humidities down. The map shows every
 * other one, so that each is large enough to make out.
 */
const TEMPS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 24, 27], WETS = [0.12, 0.38, 0.64, 0.9], SHOWN = [0, 2, 5, 7, 9, 11]
const SPOTS = WETS.flatMap((wet, y) => TEMPS.flatMap((t, x) => !SHOWN.includes(x) ? [] : [{ left: `${(t / COLD) * 100}%`, top: `${(1 - wet) * 100}%`, backgroundPosition: `${(x / 12) * 100}% ${(y / 3) * 100}%`, backgroundImage: `url(${chart})` }]))
const across = (w: Weather) => (-w.temp / COLD) * 100, down = (w: Weather) => (1 - w.wet) * 100

/** The weather as a map: warm to cold from left to right, dry to wet from bottom to top. Behind it, what the model grows in each place. */
export function SkyPad({ value, trail, age, playing, blowing, asking, done, onChange, onPlay, onWind }: {
  value: Weather; trail: Sky; age: number; playing: boolean; blowing: boolean; /** Nobody has touched it yet: say what to do. */ asking: boolean; /** It has landed: the button starts another. */ done: boolean; onChange: (w: Weather) => void; onPlay: () => void; onWind: () => void
}) {
  const tx = useExperienceI18n(), box = useRef<HTMLDivElement>(null), [used, setUsed] = useState(false)
  const syncAudio = useAudioTransport(!done && playing)
  const read = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(); setUsed(true); onChange({ temp: -Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * COLD, wet: 1 - Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) }) }
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [0.5, 0], ArrowRight: [-0.5, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key]; if (!step) return
    e.preventDefault(); e.stopPropagation(); setUsed(true); onChange({ temp: Math.min(0, Math.max(-COLD, value.temp + step[0])), wet: Math.min(1, Math.max(0, value.wet + step[1])) })
  }
  const w = settle(value), says = `${tx('零下')} ${Math.round(-w.temp)} ${tx('度')}, ${tx('湿度')} ${Math.round(w.wet * 100)}%`
  return (
    <div className="sf-pad wk-glass" data-experience-overlay="true">
      <div className="sf-field">
      <span className="sf-wet" aria-hidden="true">{tx('湿')}</span><span className="sf-dry" aria-hidden="true">{tx('干')}</span>
      <div ref={box} className="sf-map" role="slider" tabIndex={0} aria-label={tx('拖动，换天气')} aria-valuemin={-COLD} aria-valuemax={0} aria-valuenow={Math.round(w.temp)} aria-valuetext={says} onKeyDown={key}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); read(e) }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) read(e) }}>
        {SPOTS.map((s, k) => <b key={k} style={s} />)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={trail.map(p => `${across(p).toFixed(2)},${down(p).toFixed(2)}`).join(' ')} /></svg>
        <i style={{ left: `${across(value)}%`, top: `${down(value)}%` }} />
        {asking && !used && !blowing && <em aria-hidden="true" style={{ left: `${across(value)}%`, top: `${down(value)}%` }}>{tx('拖我')}</em>}
      </div>
      </div>
      <div className="sf-scale" aria-hidden="true">{[0, 5, 10, 15, 20, 25].map(t => <span key={t} style={{ left: `${(t / COLD) * 100}%` }}>{t === 0 ? '0°' : `−${t}°`}</span>)}</div>
      <div className="sf-bar">
        <button type="button" className="wk-round" aria-label={tx(done ? '再养一片' : playing ? '停一停' : '接着飘')} title={tx(done ? '再养一片' : playing ? '停一停' : '接着飘')} onClick={() => { syncAudio(); onPlay() }}>{done ? <ArrowsClockwise aria-hidden="true" weight="bold" /> : playing ? <Pause aria-hidden="true" weight="fill" /> : <Play aria-hidden="true" weight="fill" />}</button>
        <div className="sf-life" role="progressbar" aria-label={tx('离落地还有')} aria-valuemin={0} aria-valuemax={LIFE} aria-valuenow={Math.round(age)}><b style={{ width: `${(age / LIFE) * 100}%` }} /></div>
        <output>{Math.floor(age)} / {LIFE} {tx('分钟')}</output>
        <button type="button" className="sf-wind" aria-pressed={blowing} onClick={onWind}><Wind aria-hidden="true" /><span>{tx('让风来选')}</span></button>
      </div>
    </div>
  )
}
