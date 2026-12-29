import { BellRinging, Waveform } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Pin, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { loadCasting } from './load'
import { FACE, HZ, SIDE, STRIKES, type Strike } from './model'
import { BellScene, type Act, type Selection } from './scene'
import { BronzeVoice } from './sound'
import './styles/bianzhong.css'

type Turn = Selection & { heard: number }
const opening: Turn = { act: 'hear', struck: null, when: 0, heard: 0 }
const mark = (mode: Strike) => mode === FACE ? 1 : 2

export function Bianzhong({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { muted } = useSiteBgm()
  const reduced = useWorldReducedMotion()
  const [turn, setTurn] = useState(opening)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const middle = useRef<HTMLDivElement>(null)
  const right = useRef<HTMLDivElement>(null)
  const scene = useRef<BellScene | null>(null)
  const voice = useRef<BronzeVoice | null>(null)
  const encore = useRef(0)
  const { act, struck, heard } = turn
  const both = heard === 3
  const seeing = act === 'see'

  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))
  useEffect(() => {
    const abort = new AbortController()
    const hush = () => {
      if (document.hidden) {
        window.clearTimeout(encore.current)
        voice.current?.stop()
      }
    }
    document.addEventListener('visibilitychange', hush)
    loadCasting(abort.signal).then(art => {
      if (abort.signal.aborted) { art.dispose(); return }
      scene.current = new BellScene(canvas.current!, art, { face: middle.current!, side: right.current! })
      setReady(true)
    }).catch(error => {
      if (!abort.signal.aborted) {
        console.error(error)
        setFailed(true)
      }
    })
    return () => {
      document.removeEventListener('visibilitychange', hush)
      window.clearTimeout(encore.current)
      abort.abort()
      voice.current?.dispose()
      voice.current = null
      scene.current?.dispose()
      scene.current = null
    }
  }, [])

  useLayoutEffect(() => { if (ready) scene.current?.select(turn, reduced) }, [turn, ready, reduced])
  useEffect(() => { if (muted) voice.current?.stop() }, [muted])

  function strike(mode: Strike, enter = false) {
    window.clearTimeout(encore.current)
    const when = performance.now()
    setTurn(prev => ({
      act: enter ? 'see' : prev.act, struck: mode, when,
      heard: (enter ? 0 : prev.heard) | mark(mode),
    }))
    if (getSiteBgmController().isMuted()) return
    voice.current ??= new BronzeVoice()
    voice.current.hit(mode)
  }

  function again() {
    window.clearTimeout(encore.current)
    voice.current?.stop()
    setTurn(opening)
  }

  function demonstrate() {
    strike(heard === 1 ? SIDE : FACE)
    if (!heard) encore.current = window.setTimeout(() => strike(SIDE), 1340)
  }

  const question = tx('一口钟，怎么有两个音？')
  const answer = tx('扁扁的钟口，有两种抖法')
  const chapters = [
    { id: 'hear', label: tx('敲两下'), icon: BellRinging },
    { id: 'see', label: tx('看它抖'), icon: Waveform },
  ] as const
  const steps: Step<Act>[] = [
    { id: 'hear', chapter: 'hear', title: question, enter: again, show: demonstrate },
    { id: 'see', chapter: 'see', title: answer, enter: () => strike(FACE,true), show: demonstrate },
  ]
  const names = { face: tx('正中'), side: tx('旁边') }
  const hearing = !struck ? tx('敲敲曾侯乙编钟上的两个金点。开声音更好。')
    : both ? tx('旁边的音，比正中高了近一个小三度。')
    : struck === FACE ? tx('再敲旁边，听听音有多高。') : tx('再敲正中，听听音有多低。')
  const watching = !both ? tx('金砂处几乎不动。再敲旁边试试。')
    : struck === SIDE ? tx('金砂移到正中。旁边抖得更快，音就更高。')
    : tx('金砂移到旁边。正中抖得更慢，音就更低。')
  const note = seeing
    ? <div className="bianzhong-rate">{reduced ? tx('振幅放大示意，定格在起伏最大时') : tx('振动放慢 1000 倍，振幅放大示意')}</div>
    : struck && <div className="bianzhong-pitches" aria-live="polite">
        {STRIKES.map(mode => (heard & mark(mode)) !== 0 && (
          <span key={mode} data-place={mode} data-lit={struck === mode}>{names[mode]} <b>{HZ[mode]}</b> {tx('赫兹')}</span>
        ))}
      </div>

  return (
    <WorldStage id="bianzhong" label={question} controls={controls} shade="none">
      <canvas className="bianzhong-hall" ref={canvas} aria-label={tx('悬在木厅中的曾侯乙编钟')} onClick={event => {
        const { left, top } = event.currentTarget.getBoundingClientRect()
        const mode = scene.current?.pick(event.clientX-left, event.clientY-top)
        if (mode) strike(mode)
      }}/>
      <WorldTitle key={act} className="bianzhong-title" opening={!seeing}
        title={seeing ? answer : question.replace('，','，\n')} text={failed ? tx('三维画面加载失败，请刷新。') : seeing ? watching : hearing}
        more={note}/>
      {STRIKES.map(mode => <div key={mode} ref={mode === FACE ? middle : right}
        className="bianzhong-mark" data-ready={ready} data-active={mode === struck} data-place={mode} data-study={seeing}>
        <Pin label={mode === FACE ? tx('敲正中') : tx('敲旁边')} onClick={() => strike(mode)}/>
      </div>)}
      <StepBar world="bianzhong" label={tx('一钟双音')} chapters={chapters} steps={steps} now={act} shown={both}/>
    </WorldStage>
  )
}

