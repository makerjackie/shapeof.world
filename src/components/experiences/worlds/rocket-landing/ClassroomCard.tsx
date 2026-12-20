import { useExperienceI18n } from '~/i18n/experience'

import { CLASSROOM_NOTE, type ClassroomMoment, type ClassroomQuestion } from './classroom'
import { missionClock, templateParts } from './format'
import { usePilotText } from './pilot-copy'

/**
 * The classroom card (the 课堂 button): the three questions of the catalog entry, one at a time,
 * each with buttons that jump to the moments it is about (paused, the forces panel open). It
 * takes the heading's place, like the tour caption. The numbers in the questions are read off
 * the simulation (classroom.ts) and match what the jumps show.
 */
export function ClassroomCard({
  questions,
  active,
  time,
  onSelect,
  onMoment,
  onClose,
}: {
  questions: ReadonlyArray<ClassroomQuestion>
  active: ClassroomQuestion['id']
  time: number
  onSelect: (id: ClassroomQuestion['id']) => void
  onMoment: (moment: ClassroomMoment) => void
  onClose: () => void
}) {
  const tx = useExperienceI18n()
  const px = usePilotText()
  const question = questions.find((q) => q.id === active) ?? questions[0]
  return (
    <section className="rl-class" aria-label={tx('课堂讨论')}>
      <header className="rl-class-head">
        <h3>{tx('课堂讨论')}</h3>
        <div className="rl-class-tabs" role="group" aria-label={tx('第几题')}>
          {questions.map((q) => (
            <button key={q.id} type="button" aria-pressed={q.id === question.id} aria-label={`${q.id} · ${tx(q.title)}`} onClick={() => onSelect(q.id)}>
              {q.id}
            </button>
          ))}
        </div>
        <button type="button" className="rl-panel-close" aria-label={tx('关闭')} onClick={onClose}>
          ×
        </button>
      </header>
      <p className="rl-class-title">
        {question.id}. {tx(question.title)}
      </p>
      <p className="rl-class-text">
        {templateParts(tx(question.template), question.values).map((part, index) => (part.value ? <b key={index}>{part.text}</b> : part.text))}
      </p>
      <div className="rl-class-moments" role="group" aria-label={tx('跳到这一刻')}>
        {question.moments.map((moment) => (
          <button
            key={moment.label}
            type="button"
            aria-pressed={moment.play ? false : Math.abs(time - moment.t) < 0.05}
            onClick={() => onMoment(moment)}
          >
            <span aria-hidden="true">▸ </span>
            {tx(moment.label)} <small>{moment.play ? px('你来点火') : missionClock(moment.t, true)}</small>
          </button>
        ))}
      </div>
      <p className="rl-class-note">{tx(CLASSROOM_NOTE)}</p>
    </section>
  )
}
