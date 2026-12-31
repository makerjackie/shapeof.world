import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowCounterClockwise, ArrowLeft, ArrowRight, Archive, Circle, DotsNine, DownloadSimple,
  Info, MagnifyingGlassPlus, SlidersHorizontal, Sparkle, Stack, Sun, Wind,
} from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { CLASSIC, DIALS, emptyScore, settle, turn, type Knob, type Rules, type Side } from './model'
import { letters, scales, standard, type Shape } from './collection'
import { packed, personal, start, type View, type Visit } from './story'
import { observatory } from './observatory'
import { Dials, digit } from './Dials'
import { Cabinet, useLabels, useSpecimenName } from './Cabinet'
import { Notes } from './Notes'
import { useObservatorySound } from './sound'
import './styles/StrangeAttractors.css'
import './styles/Collection.css'

const ID = 'strange-attractors'
type Chapter = 'grain' | 'dust' | 'slice' | 'dial' | 'drawers' | 'own'

export function StrangeAttractors({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [initial] = useState(() => start(incoming))
  const [visit, setVisit] = useState<Visit>(initial)
  const { view, shape, rules, open, z, zoom } = visit
  const [score, setScore] = useState(emptyScore), [held, setHeld] = useState(false)
  const [shown, setShown] = useState(initial.open || initial.zoom > 0 ||
    (initial.view === 'dial' && initial.rules.rho !== CLASSIC.rho))
  const [reformed, markReformed] = useState(false), [active, setActive] = useState<Knob>('rho')
  const [broken, setBroken] = useState(false), [info, explain] = useState(false)
  const [moved, setMoved] = useState(initial.z !== 12 || initial.zoom > 0), [limit, setLimit] = useState(false)
  const [power, setPower] = useState(0)
  const [saving, setSaving] = useState<'ready' | 'busy' | 'saved' | 'failed'>('ready')
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<ReturnType<typeof observatory> | null>(null)
  const sounds = useObservatorySound(), pending = useRef<number[]>([])
  const stopDemo = useCallback(() => { for (const handle of pending.current) window.clearTimeout(handle); pending.current = [] }, [])
  const labels = useLabels()
  const name = useSpecimenName(shape, personal(view) ? rules : standard(shape))
  const latest = useRef(visit)
  latest.current = visit
  const brighten = useCallback(() => {
    const next = { ...latest.current, view: 'own' as const }
    scene.current?.go(next)
    setVisit(next)
  }, [])

  useEffect(() => { controls.completeOnboarding() }, [controls])
  useEffect(() => {
    // A StrictMode probe can unmount before the GPU finishes linking.
    // Wait one microtask so only the retained canvas creates a context.
    let mounted = true
    queueMicrotask(() => {
      if (!mounted) return
      try {
        scene.current = observatory(canvas.current!, initial, {
          failed() { setBroken(true) },
          grip(value) {
            setHeld(value)
            if (!value) return
            scene.current?.lift()
            setVisit(s => ({ ...s, view: 'one' }))
            setScore(s => ({ ...s, prediction: null, result: null }))
          },
          stirred(back) { setShown(true); markReformed(back) },
          circle(wing) { setScore(s => settle(s, wing)) },
          crossing(side) {
            const left = side === 'left'
            sounds.play('brass', .091, left ? .81 : 1.12, 0, 'event', { pan: left ? -.54 : .54, hz: 5300 })
          },
          section(cut, magnification) {
            setPower(magnification)
            setVisit(s => s.view === 'slice' ? { ...s, z: cut.z, zoom: cut.zoom } : s)
            setMoved(cut.moved); setLimit(cut.failed)
            if (cut.zoom) setShown(true)
          },
          tapGlass() { sounds.play('sand', .058, .84, 0, 'event', { pan: .24, hz: 7700 }) },
          light: brighten,
        })
      } catch (error) {
        console.error(error); setBroken(true)
      }
    })
    return () => { mounted = false; stopDemo(); scene.current?.dispose(); scene.current = null }
  }, [sounds, initial, stopDemo, brighten])
  useEffect(() => {
    scene.current?.pause(info)
    if (!info) return
    // Only the close button takes focus inside this explanatory card.
    const dialog = canvas.current?.parentElement?.querySelector<HTMLElement>('.wk-explain')
    function contain(e: KeyboardEvent) {
      if (e.key === 'Tab') e.preventDefault()
    }
    dialog?.addEventListener('keydown', contain)
    return () => dialog?.removeEventListener('keydown', contain)
  }, [info])
  function closeNotes() {
    explain(false)
    canvas.current?.parentElement?.querySelector<HTMLButtonElement>('.wk-tools button')?.focus({ preventScroll: true })
  }
  useShareableState({ state: packed(visit), summary: personal(view) ? name : view === 'drawers' && open ? labels[shape][0] : undefined })
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))

  function go(to: View, reset = false) {
    stopDemo()
    setScore(emptyScore); markReformed(false); setActive('rho'); setSaving('ready')
    setMoved(false); setLimit(false); setPower(0); explain(false)
    const next = start({ room: '1', scene: to })
    if (to === 'night' || (to === 'own' && view === 'night')) {
      next.shape = shape; next.rules = rules
    } else if ((to === 'own' || (to === 'drawers' && personal(view) && !reset))) {
      next.shape = shape; next.rules = standard(shape); next.open = to === 'drawers'
    }
    setShown(next.open); setVisit(next)
    scene.current?.go(next)
  }
  function predict(prediction: Side) {
    if (score.prediction) return
    setScore({ ...score, prediction, result: null })
    scene.current?.predict()
  }
  function change(next: Rules, knob: Knob) {
    setActive(knob); setVisit(v => ({ ...v, rules: next })); setShown(true); setSaving('ready')
    scene.current?.setRules(next)
  }
  function adjust(knob: Knob, index: number) {
    stopDemo()
    const next = turn(rules, knob, index, view === 'own' ? scales[shape] : DIALS)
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
  function pull(id: Shape) {
    const box = canvas.current?.getBoundingClientRect()
    const item = canvas.current?.parentElement?.querySelector(`[data-shape="${id}"]`)?.getBoundingClientRect()
    const origin: [number, number] | undefined = box && item
      ? [item.x + item.width * .5 - box.x, item.y + .216 * item.height - box.y] : undefined
    sounds.play('runner', .27, .88, 0, 'action', { pan: -.36, hz: 3150 })
    sounds.play('wood', .155, .76, .305, 'event', { pan: -.33, hz: 2100 })
    const next = standard(id)
    setVisit(v => ({ ...v, shape: id, rules: next, open: true }))
    setShown(true)
    scene.current?.choose(id, next, origin)
  }
  async function save() {
    if (saving === 'busy') return
    setSaving('busy')
    try {
      const blob = await scene.current?.wallpaper()
      if (latest.current.view !== 'own' || latest.current.rules !== rules) return
      if (!blob) { setSaving('failed'); return }
      const anchor = document.createElement('a')
      anchor.download = name + '.jpg'
      anchor.href = URL.createObjectURL(blob)
      document.body.appendChild(anchor); anchor.click(); anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(anchor.href), 10000)
      setSaving('saved')
    } catch { setSaving('failed') }
  }
  const opening = view === 'opening'
  const chapters = [
    { id: 'grain', label: tx('一粒'), icon: Circle },
    { id: 'dust', label: tx('几十万粒'), icon: DotsNine },
    { id: 'slice', label: tx('切一刀'), icon: Stack },
    { id: 'dial', label: tx('拧一下'), icon: SlidersHorizontal },
    { id: 'drawers', label: tx('抽屉'), icon: Archive },
    { id: 'own', label: tx('你的那只'), icon: Sparkle },
  ] as const
  const steps: Step<Chapter>[] = [
    { id: 'opening', chapter: 'grain', title: tx('它有规矩吗？'), enter: () => go('opening') },
    { id: 'one', chapter: 'grain', title: tx('下一圈，左还是右？'), enter: () => go('one'), seconds: 11 },
    { id: 'dust', chapter: 'dust', title: tx('把蝴蝶搅散'), enter: () => go('dust'), show: () => scene.current?.blow() },
    { id: 'slice', chapter: 'slice', title: tx('切开蝴蝶'), enter: () => go('slice'),
      show: () => { setShown(true); scene.current?.scope.show() }, seconds: 8 },
    { id: 'dial', chapter: 'dial', title: tx('拧一下，蝴蝶还在吗？'), enter: () => go('dial'), show: demo, seconds: 13 },
    { id: 'drawers', chapter: 'drawers', title: tx('抽屉里藏着什么？'), enter: () => go('drawers'), show: () => pull('thomas') },
    { id: 'own', chapter: 'own', title: tx('你的那一只'), enter: () => go('own'), seconds: 12 },
    { id: 'night', chapter: 'own', title: tx('它还在走'), enter: () => go('night') },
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
  const sliceCaption = limit || zoom >= 1.995 ? tx('再往下，这台设备算不清了')
    : zoom >= .89 ? tx('再放大下面这条，里面还有线。')
    : moved ? tx('只留向上穿过的点。捏开或滚轮放大。') : tx('往上推玻璃，看看灰在哪里穿过去。')
  const playable = opening || view === 'one' || view === 'dust' || view === 'slice' || view === 'night'
  const action = view === 'slice' ? tx('上下移动玻璃，加减键缩放') : view === 'dust' ? tx('搅动灰尘')
    : view === 'night' ? tx('让光回来') : tx('回车捏起灰，方向键移动，再按回车松手')
  const readout = <p className="sa-scale" aria-live="polite">{letters[shape][active]} = {digit(rules[active])}
    <span>{view === 'own' ? labels[shape][0] : tx('画面随形状缩放')}</span></p>

  return (
    <WorldStage id={ID} label={tx('永远不走老路的一粒灰')} controls={controls} shade="none">
      <canvas ref={canvas} className="sa-room" data-view={view} tabIndex={playable ? 0 : -1}
        role={playable ? 'button' : 'img'} aria-label={playable ? action : labels[shape][0]}
        aria-pressed={opening || view === 'one' ? held : undefined}
        aria-keyshortcuts={view === 'slice' ? 'ArrowUp ArrowDown Plus -' : playable ? 'Enter Space' : undefined} />
      {broken && <p className="sa-error" role="alert">{tx('这间圆屋需要支持 WebGL 2 的浏览器。')}</p>}
      {opening && <WorldTitle key={view} opening title={tx('它有规矩吗？')} text={tx('捏起这粒灰，再松手。看它往哪边绕。')} />}
      {view === 'one' && (
        <WorldTitle key={view} className="sa-ask" title={tx('下一圈，左还是右？')}
          text={score.tries ? tx('它一直照着同样的三行算式走。') : tx('猜猜它在哪边绕到最高点。')}
          more={<p className={score.tries ? 'sa-score' : 'sr-only'} role="status" aria-atomic="true">
            {score.result && <span>{answer} · </span>}{score.tries ? tally : null}
          </p>}>
          <div className="sa-choice" data-pick={score.prediction ?? undefined}>
            <Action outline icon={ArrowLeft} onClick={() => predict('left')}>{tx('左边')}</Action>
            <Action outline icon={ArrowRight} onClick={() => predict('right')}>{tx('右边')}</Action>
          </div>
        </WorldTitle>
      )}
      {view === 'dust' && (
        <WorldTitle key={view} title={<span aria-live="polite">{reformed ? tx('它又长回来了') : tx('把蝴蝶搅散')}</span>}
          text={reformed ? tx('猜不准一粒灰，却能猜中一屋子灰的形状。') : tx('每一粒都守着同样的规矩。伸手搅一搅。')}>
          <Action outline icon={Wind} onClick={() => scene.current?.blow()}>{tx('吹一口气')}</Action>
        </WorldTitle>
      )}
      {view === 'slice' && (
        <WorldTitle key={view} className="sa-slice" title={zoom < .89 ? tx('切开蝴蝶') : zoom < 1.12 ? tx('一条变成两条') : zoom < 1.85 ? tx('再看下面这条') : tx('又分开了')}
          text={<span aria-live="polite">{sliceCaption}</span>}
          more={<>
            <span className="sr-only" aria-live="polite">{tx('玻璃高度')} {z.toFixed(1)}</span>
            {power > 0 && <p className="sa-scale" aria-live="polite">{tx('约 {n} 倍').replace('{n}',
              Number(power.toPrecision(2)).toLocaleString('en-US', {maximumFractionDigits: 0}))}</p>}
          </>}>
          <Action outline icon={!moved ? Stack : zoom >= 1.94 || limit ? ArrowCounterClockwise : MagnifyingGlassPlus}
            onClick={() => scene.current?.scope.step()}>
            {limit || zoom >= 1.94 ? tx('回到玻璃') : zoom >= .92 ? tx('再放大') : moved ? tx('放大这条线') : tx('推到中间')}
          </Action>
        </WorldTitle>
      )}
      {view === 'dial' && <>
        <WorldTitle key={view} title={tx('拧一下，蝴蝶还在吗？')} text={<span aria-live="polite">{dialWords()}</span>} more={readout} />
        <Dials rules={rules} adjust={adjust} />
      </>}
      {view === 'drawers' && <>
        <WorldTitle key={view} title={tx('抽屉里藏着什么？')} text={tx('拉开一格，给这屋灰换一套规矩。')} />
        <Cabinet shape={shape} open={open} pull={pull} />
      </>}
      {view === 'own' && <>
        <WorldTitle key={view} className="sa-own" title={<span aria-live="polite">{name}</span>}
          text={tx('拧出你的那只。点右上角分享。')} more={readout}>
          <Action outline icon={DownloadSimple} onClick={save}>
            <span aria-live="polite">{saving === 'failed' ? tx('再试一次') : saving === 'busy' ? tx('正在存图') :
              saving === 'saved' ? tx('再存一张') : tx('存作壁纸')}</span>
          </Action>
        </WorldTitle>
        <Dials rules={rules} shape={shape} adjust={adjust} />
      </>}
      {view === 'night' && <WorldTitle key={view} title={tx('它还在走')} text={tx('碰一下，让光回来。')}>
        <Action outline icon={Sun} onClick={brighten}>{tx('让光回来')}</Action>
      </WorldTitle>}
      <StepBar world={ID} label={tx('选择看哪一步')} chapters={chapters} steps={steps} now={view} shown={shown} />
      <Tools>
        <Tool icon={Info} label={tx('三行算式')} onClick={() => { stopDemo(); explain(true) }} />
        {!opening && view !== 'night' && <Tool icon={ArrowCounterClockwise} label={tx('重来这一步')} onClick={() => go(view, true)} />}
      </Tools>
      {info && (
        <Explain title={tx('三行算式')} onClose={closeNotes} closeLabel={tx('关闭')}>
          <Notes visit={visit} />
        </Explain>
      )}
    </WorldStage>
  )
}
