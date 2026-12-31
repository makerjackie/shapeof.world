import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowLeft, ArrowRight, Circle, DotsNine, Info, SlidersHorizontal, Wind } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { CLASSIC, DIALS, emptyScore, KNOBS, settle, turn, type Knob, type Rules, type Side } from './model'
import { observatory, VIEWS, type View } from './observatory'
import { Dials, digit, symbols } from './Dials'
import { useObservatorySound } from './sound'
import './styles/StrangeAttractors.css'

const ID = 'strange-attractors'
type Chapter = 'grain' | 'dust' | 'dial'

function start(link: Record<string, string>) {
  // Older links describe the previous six-shape viewer. All open on the grain.
  const view = link.room === '1' ? readOption(link, 'scene', VIEWS, 'opening') : 'opening'
  const rules = { ...CLASSIC }
  if (view === 'dial') for (const k of KNOBS) {
    const v = readNumber(link, k, rules[k])
    rules[k] = DIALS[k].find(x => Math.abs(v - x) < .00001) ?? rules[k]
  }
  return { view, rules }
}

export function StrangeAttractors({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [initial] = useState(() => start(incoming))
  const [view, setView] = useState<View>(initial.view)
  const [score, setScore] = useState(emptyScore), [shown, setShown] = useState(false)
  const [reformed, markReformed] = useState(false)
  const [rules, setRules] = useState(initial.rules), [active, setActive] = useState<Knob>('rho')
  const [broken, setBroken] = useState(false), [info, explain] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<ReturnType<typeof observatory> | null>(null)
  const sounds = useObservatorySound(), pending = useRef<number[]>([])
  const stopDemo = useCallback(() => { for (const handle of pending.current) window.clearTimeout(handle); pending.current = [] }, [])

  useEffect(() => { controls.completeOnboarding() }, [controls])
  useEffect(() => {
    try {
      scene.current = observatory(canvas.current!, initial.view, initial.rules, {
        failed() { setBroken(true) },
        pinch() {
          scene.current?.lift()
          setView('one')
          setScore(s => ({ ...s, prediction: null, result: null }))
        },
        stirred(back) { setShown(true); markReformed(back) },
        circle(wing) { setScore(s => settle(s, wing)) },
        crossing(side) {
          const left = side === 'left'
          sounds.play('brass', .091, left ? .81 : 1.12, 0, 'event', { pan: left ? -.54 : .54, hz: 5300 })
        },
      })
    } catch (error) {
      console.error(error); setBroken(true)
    }
    return () => { stopDemo(); scene.current?.dispose(); scene.current = null }
  }, [sounds, initial, stopDemo])
  useEffect(() => { scene.current?.pause(info) }, [info])
  useShareableState({ state: { room: 1, scene: view, ...(view === 'dial' ? rules : {}) } })
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))

  function go(next: View) {
    stopDemo()
    setScore(emptyScore); setShown(false); markReformed(false); setActive('rho'); setRules(CLASSIC)
    setView(next); explain(false)
    scene.current?.go(next)
  }
  function predict(prediction: Side) {
    if (score.prediction) return
    setScore({ ...score, prediction, result: null })
    scene.current?.predict()
  }
  function change(next: Rules, knob: Knob) {
    setActive(knob); setRules(next); setShown(true)
    scene.current?.setRules(next)
  }
  function adjust(knob: Knob, index: number) {
    stopDemo()
    const next = turn(rules, knob, index)
    if (rules[knob] !== next[knob]) change(next, knob)
    else setActive(knob)
  }
  function demo() {
    stopDemo()
    change(turn(CLASSIC, 'rho', 0), 'rho')
    pending.current = [3, 5, 6, 2].map((index, i) => window.setTimeout(() => {
      change(turn(CLASSIC, 'rho', index), 'rho')
    }, [1900, 4600, 7100, 10200][i]))
  }
  const opening = view === 'opening'
  const chapters = [
    { id: 'grain', label: tx('一粒'), icon: Circle },
    { id: 'dust', label: tx('几十万粒'), icon: DotsNine },
    { id: 'dial', label: tx('拧一下'), icon: SlidersHorizontal },
  ] as const
  const steps: Step<Chapter>[] = [
    { id: 'opening', chapter: 'grain', title: tx('它有规矩吗？'), enter: () => go('opening') },
    { id: 'one', chapter: 'grain', title: tx('下一圈，左还是右？'), enter: () => go('one'), seconds: 11 },
    { id: 'dust', chapter: 'dust', title: tx('把蝴蝶搅散'), enter: () => go('dust'), show: () => scene.current?.blow() },
    { id: 'dial', chapter: 'dial', title: tx('拧一下，蝴蝶还在吗？'), enter: () => go('dial'), show: demo, seconds: 13 },
  ]
  const answer = score.result === 'left' ? tx('左边') : tx('右边')
  const tally = tx('猜了 {n} 次，猜对 {hit} 次').replace('{n}', String(score.tries)).replace('{hit}', String(score.hits))
  const same = rules.sigma === CLASSIC.sigma && rules.beta === CLASSIC.beta
  function dialWords() {
    if (!shown) return tx('把中间的旋钮拧到最左，再一格格拧回来。')
    if (rules.rho < 1) return tx('所有的灰都停在同一个点。')
    if (!same) return tx('三只旋钮各管一个数。看灰往哪里聚。')
    if (rules.rho === 12) return tx('这次，灰分两处停下来。')
    if (rules.rho === 28) return tx('还是那只蝴蝶。再往右拧一格呢？')
    if (rules.rho <= 166) return tx('灰还在走，一圈圈都走老路。再拧一格。')
    if (rules.rho === 166.1) return tx('有时还走老路，忽然又散开了。')
    return tx('每一圈都难猜，合在一起却有形状。')
  }

  return (
    <WorldStage id={ID} label={tx('永远不走老路的一粒灰')} controls={controls} shade="none">
      <canvas ref={canvas} className="sa-room" data-view={view} aria-label={tx('光束里的灰尘，按洛伦兹方程运动')} />
      {broken && <p className="sa-error" role="alert">{tx('这间圆屋需要支持 WebGL 2 的浏览器。')}</p>}
      {opening && <WorldTitle key={view} opening title={tx('它有规矩吗？')} text={tx('捏起这粒灰，再松手。看它往哪边绕。')} />}
      {view === 'one' && (
        <WorldTitle key={view} className="sa-ask" title={tx('下一圈，左还是右？')}
          text={score.tries ? tx('它一直照着同样的三行算式走。') : tx('猜猜它在哪边绕到最高点。')}
          more={score.tries > 0 && <p className="sa-score" aria-live="polite">{score.result && <span>{answer} · </span>}{tally}</p>}>
          <div className="sa-choice" data-pick={score.prediction ?? undefined}>
            <Action outline icon={ArrowLeft} onClick={() => predict('left')}>{tx('左边')}</Action>
            <Action outline icon={ArrowRight} onClick={() => predict('right')}>{tx('右边')}</Action>
          </div>
        </WorldTitle>
      )}
      {view === 'dust' && (
        <WorldTitle key={view} title={reformed ? tx('它又长回来了') : tx('把蝴蝶搅散')}
          text={reformed ? tx('猜不准一粒灰，却能猜中一屋子灰的形状。') : tx('每一粒都守着同样的规矩。伸手搅一搅。')}>
          <Action outline icon={Wind} onClick={() => scene.current?.blow()}>{tx('吹一口气')}</Action>
        </WorldTitle>
      )}
      {view === 'dial' && <>
        <WorldTitle key={view} title={tx('拧一下，蝴蝶还在吗？')} text={dialWords()}
          more={<p className="sa-scale" aria-live="polite">{symbols[active]} = {digit(rules[active])}<span>{tx('画面随形状缩放')}</span></p>} />
        <Dials rules={rules} adjust={adjust} />
      </>}
      <StepBar world={ID} label={tx('选择看哪一步')} chapters={chapters} steps={steps} now={view} shown={shown} />
      <Tools>
        <Tool icon={Info} label={tx('三行算式')} onClick={() => { stopDemo(); explain(true) }} />
        {!opening && <Tool icon={ArrowCounterClockwise} label={tx('重来这一步')} onClick={() => go(view)} />}
      </Tools>
      {info && (
        <Explain title={tx('三行算式')} onClose={() => explain(false)} closeLabel={tx('关闭')}>
          <p>{tx('1963 年，洛伦兹用三个数描述受热流体的翻滚。一粒灰的位置，代表这三个数此刻的值。')}</p>
          <code>ẋ = σ(y − x)</code><code>ẏ = x(ρ − z) − y</code><code>ż = xy − βz</code>
          <p>{tx('按开场的设定，许多不同的起点都会靠近同一只蝴蝶。它叫奇异吸引子。')}</p>
          {view === 'one' && <p>{tx('每当 z 升到顶点，就看 x 在左还是在右。只记录你猜过的圈。')}</p>}
          {view === 'dial' && <p>{tx('左、中、右分别调 σ、ρ、β，刻度不等距。拧动时重新放开灰，先快进，再放慢。')}</p>}
          <small>{tx('圆屋、光和放大的灰都是示意。轨迹现场计算，显示的粒数随设备而变。')}</small>
        </Explain>
      )}
    </WorldStage>
  )
}
