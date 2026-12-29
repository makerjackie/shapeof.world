import { ArrowsIn, ArrowsOut, Aperture, Sparkle, Umbrella } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Hint, StepBar, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { caption } from './captions'
import { focusLayout } from './focus'
import { comparison, portrait } from './framing'
import { cardWords } from './share'
import { Notes } from './Notes'
import { COUNT, steps, type Moment } from './story'
import { useWebb } from './useWebb'
import { useGrip } from './useGrip'
import './styles/webb.css'

const groups = {
  pack: 'pack',
  unfold: 'unfold',
  heat: 'heat',
  wings: 'focus',
  focus: 'focus',
  infrared: 'sky',
  deep: 'sky',
} as const
type Chapter = (typeof groups)[keyof typeof groups]
// Bounds of the actual part operated with the keyboard. Pointer users can
// also drag the surrounding image without having to hit the part precisely.
function handle({ step, t }: Moment, w: number, h: number) {
  const phone = portrait(w, h)
  const box = (x: number, y: number, width: number, height = width) => ({
    left: x - width / 2,
    top: y - height / 2,
    width,
    height,
  })
  if (step === 'focus') {
    const { dial } = focusLayout(w, h)
    return box(dial.x, dial.y, 2 * dial.r)
  }
  if (step === 'infrared') {
    const { x, y } = comparison(w, h, t)
    return box(x, y, 46)
  }
  if (step === 'heat')
    return box(
      w * (phone ? 0.5 : 0.615),
      h * (phone ? 0.54 : 0.47),
      Math.min(w * 0.73, h * 0.87),
      Math.min(h * 0.156, w * 0.168),
    )
  if (step === 'wings') return box(w * (phone ? 0.5 : 0.646), h * (phone ? 0.54 : 0.43), Math.min(w * 0.618, h * 0.45))
  return box(w * (phone ? 0.5 : 0.67), h * (phone ? 0.59 : 0.44), Math.min(w * 0.27, h * 0.25), h * 0.352)
}

export function WebbTelescope({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const view = useWebb()
  const grip = useGrip(view)
  const { moment, playing, direction, bounds, broken } = view
  const { step, t } = moment
  const { title, text, hint, note, action, status } = caption(tx, moment)
  const tabs = [
    { id: 'pack', label: tx('装进去'), icon: ArrowsIn },
    { id: 'unfold', label: tx('拆开'), icon: ArrowsOut },
    { id: 'heat', label: tx('撑伞'), icon: Umbrella },
    { id: 'focus', label: tx('对焦'), icon: Aperture },
    { id: 'sky', label: tx('看星空'), icon: Sparkle },
  ] as const
  const names = {
    pack: tx('装进去'),
    unfold: tx('展开韦布'),
    heat: tx('撑伞'),
    wings: tx('合镜'),
    focus: tx('对焦'),
    infrared: tx('换双眼睛'),
    deep: tx('最远的光'),
  }
  const series: Step<Chapter>[] = steps.map((id) => ({
    id,
    chapter: groups[id],
    title: names[id],
    enter: () => view.enter(id),
    show: () => view.play(),
    seconds: id === 'deep' ? 7 : id === 'focus' || id === 'heat' ? 6 : 4,
  }))
  const done = step === 'infrared' ? t > 0.917 : t === 1
  const focus = step === 'focus',
    deep = step === 'deep'
  const compact = step === 'unfold' && portrait(bounds.w, bounds.h) && bounds.w <= 720 && bounds.h <= 815
  const limit = focus ? COUNT : 100
  useShareableState({ state: view.shared, ...cardWords(tx, view.shared) })

  return (
    <WorldStage id="webb-telescope" label={tx('折起来的望远镜')} controls={controls} shade="none">
      <canvas ref={view.plate} className="webb-space" data-chapter={step} role="img" aria-label={title} {...grip} />
      <canvas ref={view.canvas} className="webb-rig" aria-hidden="true" />
      {!deep && step !== 'unfold' && (
        <div
          className="webb-grip"
          style={handle(moment, bounds.w, bounds.h)}
          role="slider"
          tabIndex={0}
          aria-label={action}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={focus ? Math.floor(t * COUNT) : Math.round(t * limit)}
          aria-valuetext={status || Math.round(t * limit) + '%'}
          aria-orientation={step === 'heat' ? 'vertical' : undefined}
          {...grip}
        />
      )}
      {broken && (
        <p className="webb-error" role="status">
          {tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}
        </p>
      )}
      <WorldTitle
        key={step}
        className={'webb-caption-' + step}
        opening={step === 'pack'}
        title={title}
        text={compact ? undefined : text}
        more={hint && <Hint>{hint}</Hint>}
      />
      {step === 'unfold' && (
        <Transport
          label={action}
          value={t}
          playing={playing}
          playLabel={playing ? tx('暂停') : direction === 0 ? tx('折回去') : tx('展开韦布')}
          onPlay={() => (playing ? view.stop() : view.play(direction))}
          onChange={view.seek}
          note={note + ' · ' + (compact ? tx('左右拖动 · 时间压缩，暗部提亮') : tx('时间压缩，暗部提亮'))}
        />
      )}
      <Notes {...moment} {...bounds} follow={() => view.play()} />
      <StepBar world="webb-telescope" label={tx('折起来的望远镜')} chapters={tabs} steps={series} now={step} shown={done} />
    </WorldStage>
  )
}
export { WebbTelescope as worldRenderer }
