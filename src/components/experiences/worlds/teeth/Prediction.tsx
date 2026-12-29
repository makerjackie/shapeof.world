import { ArrowCounterClockwise } from '@phosphor-icons/react'
import { Action, Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { ENTRANCE, INTERIOR, compareWidth, type Visit } from './model'

export const mm = (value: number) => value.toFixed(1) + ' mm'

/** annotations.ts projects both ends of each rule, including during zoom. */
export function PitRulers({ value, done, guess }: Visit) {
  const tx = useExperienceI18n()
  return (
    <div className="teeth-rulers" aria-hidden="true">
      <div className="teeth-width" data-width="entrance" hidden>
        <span>{tx('洞口')} {mm(ENTRANCE.mm)}</span>
      </div>
      {(!done || guess !== null) && (
        <div className="teeth-width" data-width="guess" hidden>
          {!done && <span>{tx('预测')} {mm(guess ?? ENTRANCE.mm)}</span>}
        </div>
      )}
      {done && value >= 0.999 && (
        <div className="teeth-width" data-width="interior" hidden>
          <span>{tx('洞内')} {mm(INTERIOR.mm)}</span>
        </div>
      )}
    </div>
  )
}

export function WidthResult({ guess, retry }: { guess: number | null; retry: () => void }) {
  const tx = useExperienceI18n()
  const delta = compareWidth(guess)
  const result = delta === null
    ? tx('洞口小，里面却更宽')
    : delta === 0
      ? tx('与预测一样宽')
      : tx(delta > 0 ? '比预测宽 {d}' : '比预测窄 {d}').replace('{d}', mm(Math.abs(delta)))
  return (
    <Card title={result} kicker={tx('模型里的洞宽')}>
      <div className="teeth-verdict" role="status">
        <p>
          {tx('洞口')} {ENTRANCE.mm.toFixed(1)} → {tx('洞内')} {mm(INTERIOR.mm)}
        </p>
        {guess !== null && <p>{tx('预测')} {mm(guess)}</p>}
        <p>{tx('这个洞在牙釉质下变宽了。只看洞口，猜不准里面的范围。')}</p>
      </div>
      <Action outline icon={ArrowCounterClockwise} onClick={retry}>
        {tx(guess === null ? '我来预测' : '再猜一次')}
      </Action>
    </Card>
  )
}
