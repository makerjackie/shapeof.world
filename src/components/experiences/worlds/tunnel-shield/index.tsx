import { ArrowsHorizontal, Buildings, CircleHalf, Info, Scales } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Tool, Tools, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { balance, clamp, TRIM } from './model'
import { Stage, VIEWS, type StepId } from './stage'
import './styles/tunnel-shield.css'

const ID = 'tunnel-shield'
const snap = (speed: number) => (Math.abs(speed) < 0.055 ? 0 : Math.round(clamp(speed) * 100) / 100)

function TunnelShield({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    calm = useWorldReducedMotion(),
    incoming = useIncomingShareState()
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', VIEWS, 'street'))
  const [speed, setSpeed] = useState(() => (step !== 'through' ? snap(readNumber(incoming, 'speed', 0)) : 0))
  const [pull, setPull] = useState<number | null>(null)
  const [tried, setTried] = useState(speed !== 0)
  const [why, setWhy] = useState(false),
    [failed, setFailed] = useState(false)
  const host = useRef<HTMLDivElement>(null),
    stage = useRef<Stage | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; at: number } | null>(null)
  const demo = useRef(0)
  const initial = useRef({ step, speed, pull, calm })

  useShareableState({ state: { step, ...(speed ? { speed } : {}) } })
  useEffect(() => {
    try {
      stage.current = new Stage(host.current!, initial.current, () => setFailed(true))
    } catch {
      setFailed(true)
    }
    return () => {
      cancelAnimationFrame(demo.current)
      stage.current?.dispose()
      stage.current = null
    }
  }, [])
  useEffect(() => {
    stage.current?.set({ step, speed, pull, calm })
  }, [step, speed, pull, calm])

  function go(id: StepId) {
    cancelAnimationFrame(demo.current)
    drag.current = null
    setPull(null)
    // Return to the same bowl on the same street to inspect its tilt.
    if (id === 'through' || step === 'through') {
      setSpeed(0)
      setTried(false)
    } else setTried(speed !== 0)
    setWhy(false)
    setStep(id)
  }
  function adjust(value: number) {
    cancelAnimationFrame(demo.current)
    setTried(true)
    setSpeed(snap(value))
  }
  function show() {
    setTried(true)
    if (calm) {
      setSpeed(0.9)
      return
    }
    const start = performance.now()
    const run = (time: number) => {
      const t = Math.max(0, Math.min(1, (time - start) / 4300))
      setSpeed(snap(Math.sin(2 * Math.PI * t)))
      if (t < 1) demo.current = requestAnimationFrame(run)
    }
    demo.current = requestAnimationFrame(run)
  }

  function grab(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current || step === 'through') return
    cancelAnimationFrame(demo.current)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: speed }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const w = e.currentTarget.clientWidth,
      h = e.currentTarget.clientHeight
    if (step === 'street') setPull(clamp((e.clientY - d.y) / Math.min(360, h * 0.42), 0, 1))
    if (step === 'balance') {
      const delta = e.clientX - d.x
      if (Math.abs(delta) > 2 || tried) adjust(d.at + delta / Math.min(w * 0.32, 325))
    }
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return
    const amount = e.clientY - drag.current.y
    drag.current = null
    if (step === 'street') {
      if (e.type !== 'pointercancel' && amount > Math.min(86, e.currentTarget.clientHeight * 0.118)) go('balance')
      else setPull(null)
    }
  }
  const title = tx('地底下在挖地铁，楼为什么不塌？')
  const steps: Step<StepId>[] = [
    { id: 'street', chapter: 'street', title, enter: () => go('street') },
    { id: 'balance', chapter: 'balance', title: tx('拿土顶住土'), enter: () => go('balance'), show, seconds: 9 },
    { id: 'through', chapter: 'through', title: tx('挖通了'), enter: () => go('through') },
  ]
  const mm = Math.abs(balance(speed).peak * 1000).toFixed(1)
  const percentage = Math.round(100 * (1 + speed * TRIM))
  return (
    <WorldStage id={ID} label={title} controls={controls} shade="none">
      <div
        ref={host}
        className="ts-stage"
        data-step={step}
        onPointerDown={grab}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        {step === 'balance' && (
          <div
            className="ts-screw"
            role="slider"
            tabIndex={0}
            aria-label={tx('螺旋出土速度')}
            aria-valuemin={100 - 100 * TRIM}
            aria-valuemax={100 + 100 * TRIM}
            aria-valuenow={percentage}
            aria-valuetext={speed === 0 ? tx('正好') : percentage + '% ' + tx(speed > 0 ? '快了' : '慢了')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') adjust(speed + 0.1)
              else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') adjust(speed - 0.1)
              else if (e.key === 'Home') adjust(-1)
              else if (e.key === 'End') adjust(1)
              else if (e.key === '0') adjust(0)
              else return
              e.preventDefault()
              e.stopPropagation()
            }}
          />
        )}
      </div>
      {failed && (
        <p className="ts-error" role="status">
          {tx('没能载入这条街，请刷新试试。')}
        </p>
      )}
      {step === 'street' && (
        <WorldTitle
          key={step}
          opening
          title={title}
          text={tx(speed ? '桌子斜了，豆浆面还是平的。往下拉，调回平衡。' : '往下拉，看看这碗豆浆底下。')}
        />
      )}
      {step === 'balance' && (
        <>
          <WorldTitle
            key={step}
            title={tx(speed > 0 ? '土运得太快了' : speed < 0 ? '土运得太慢了' : tried ? '街面稳住了' : '拿土顶住土')}
            text={tx(
              speed > 0
                ? '土仓压力小了，前面的土往里挤。'
                : speed < 0
                  ? '土仓压力大了，把地面顶起来了。'
                  : tried
                    ? '挖进来多少，就运走多少。'
                    : '土仓里装满挖下来的土，顶住前方。',
            )}
            more={
              <div className="ts-result">
                {tried && (
                  <strong>
                    {speed === 0 ? (
                      tx('不升不降')
                    ) : (
                      <>
                        {tx(speed > 0 ? '最多下沉' : '最多隆起')} {mm} {tx('毫米')}
                      </>
                    )}
                  </strong>
                )}
                <span>{tx('地表起伏放大 100 倍，覆土画薄了')}</span>
              </div>
            }
          />
          <p className="ts-gesture" data-experience-overlay="true">
            <ArrowsHorizontal aria-hidden="true" />
            {tx(speed ? '拖回平衡，或回街上看看豆浆' : '左右拖动螺旋，调节出土快慢')}
          </p>
        </>
      )}
      {step === 'through' && <WorldTitle key={step} title={tx('挖通了')} text={tx('站在接收井里，最先见到的是刀盘。')} />}
      <StepBar
        world={ID}
        label={tx('选择看哪里')}
        steps={steps}
        now={step}
        shown={tried}
        chapters={[
          { id: 'street', label: tx('街上'), icon: Buildings },
          { id: 'balance', label: tx('顶住'), icon: Scales },
          { id: 'through', label: tx('通了'), icon: CircleHalf },
        ]}
      />
      {step === 'balance' && (
        <Tools>
          <Tool icon={Info} label={tx('地面起伏是怎么算的')} onClick={() => setWhy(true)} />
        </Tools>
      )}
      {why && (
        <Explain title={tx('地面起伏是怎么算的')} closeLabel={tx('关闭')} onClose={() => setWhy(false)}>
          <p>{tx('这是软土里的土压平衡盾构。泥水盾构靠泥浆稳住前方，硬岩掘进机又有别的做法。')}</p>
          <p>{tx('以杭州地铁的盾构为参照，直径约 6.5 米。刀盘每分钟转 1.3 圈，速度取自哈尔滨地铁的施工记录。')}</p>
          <p>
            {tx(
              '每次拖动，都在比较同一环里改变一分钟出土速度的结果。按多运走的土量，用佩克沉降槽估算最大下沉。隆起只作示意。',
            )}
          </p>
          <p>{tx('这里只看出土快慢的影响。实际地面还会受注浆和土层变化影响，调回原速也不会把沉降抹去。')}</p>
        </Explain>
      )}
    </WorldStage>
  )
}
export { TunnelShield as worldRenderer }
