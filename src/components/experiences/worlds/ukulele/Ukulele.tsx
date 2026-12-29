import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { ArrowCounterClockwise, FileArrowUp, HandPointing, MusicNotes, MusicNotesSimple, Palette, Playlist, Rows, SpeakerHigh, SpeakerSlash, Waveform, X } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'

import { STRING_NAMES } from './ukulele-arranger'
import { INITIAL_UI, STEPS, UkuleleController, savedLook, type Marks, type StepId, type UiState } from './ukulele-controller'
import { FRET_COUNT } from './ukulele-geometry'
import { LINE_WORDS, OCTAVE, OPEN_PLACES, PLACES, LINE, stringHz, stringLeft, LESSON_STRING } from './ukulele-lesson'
import type { ThemeId } from './ukulele-theme'

import './styles/Ukulele.css'

const WORLD_ID = 'ukulele'
type Chapter = 'pluck' | 'press' | 'song'

const clock = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function initialLook(): ThemeId {
  if (typeof window === 'undefined') return 'amber'
  const query = new URLSearchParams(window.location.search).get('look')
  return query === 'amber' || query === 'neon' ? query : (savedLook() ?? 'amber')
}

export function Ukulele({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const txRef = useRef(tx)
  txRef.current = tx
  const controlsRef = useRef(controls)
  controlsRef.current = controls

  const incoming = useIncomingShareState()
  const first = useRef({ step: readOption(incoming, 'step', STEPS, 'open'), fret: Math.round(readNumber(incoming, 'fret', 0, { min: 0, max: FRET_COUNT })) })

  const rootRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const traceRef = useRef<HTMLCanvasElement>(null)
  const handleRef = useRef<HTMLDivElement>(null)
  const rulerRef = useRef<SVGSVGElement>(null)
  const threadRef = useRef<SVGSVGElement>(null)
  const leftRef = useRef<HTMLSpanElement>(null)
  const restRef = useRef<HTMLSpanElement>(null)
  const placeRefs = useRef<Array<HTMLButtonElement | null>>([])
  const tabRef = useRef<HTMLCanvasElement>(null)
  const diagramRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const ctlRef = useRef<UkuleleController | null>(null)

  const [ui, setUi] = useState<UiState>(() => ({ ...INITIAL_UI, step: first.current.step }))
  const [menu, setMenu] = useState(false)
  const [dropping, setDropping] = useState(false)
  const patch = useCallback((p: Partial<UiState>) => setUi((prev) => ({ ...prev, ...p })), [])

  // ---- engine: created once on the client, torn down on unmount ---------------------------------
  useEffect(() => {
    const root = rootRef.current
    const host = hostRef.current
    if (!root || !host) return

    // The controller owns its canvas: tearing it down loses the GL context, and React may mount this effect
    // twice on one element (StrictMode), which would hand the second mount a context that is already lost.
    const canvas = document.createElement('canvas')
    canvas.className = 'uke-canvas'
    canvas.setAttribute('role', 'img')
    host.appendChild(canvas)
    canvasRef.current = canvas

    const marks = (): Marks => ({
      root, trace: traceRef.current, handle: handleRef.current, ruler: rulerRef.current, left: leftRef.current, rest: restRef.current,
      places: placeRefs.current, thread: threadRef.current, tab: tabRef.current, diagram: diagramRef.current,
    })
    let ctl: UkuleleController
    try {
      ctl = new UkuleleController({
        canvas, marks,
        tx: () => txRef.current,
        onUi: patch,
        registerInteraction: () => controlsRef.current.registerInteraction(),
        finish: () => controlsRef.current.finish(),
        look: initialLook(),
      })
    } catch (error) {
      console.error('[ukulele] could not start the scene', error)
      canvas.remove()
      canvasRef.current = null
      patch({ failure: 'webgl' })
      return
    }
    ctlRef.current = ctl
    // Review and poster hook (the repo's scripts call `window.__uke.poster()` for a deliberate frame).
    ;(window as unknown as { __uke?: unknown }).__uke = {
      poster: () => ctl.pose(),
      unfreeze: () => ctl.unpose(),
      setLook: (look: ThemeId) => ctl.setLook(look),
    }

    const resize = () => ctl.resize(root.clientWidth, root.clientHeight)
    const observer = new ResizeObserver(resize)
    observer.observe(root)
    resize()
    ctl.setStep(first.current.step, { fret: first.current.fret })

    // Browsers allow sound from a press, a lift or a key, each in their own way: try on all of them.
    const unlock = () => ctl.unlock()
    const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
    events.forEach((name) => root.addEventListener(name, unlock, { capture: true, passive: true }))

    const point = (event: PointerEvent): [number, number] => {
      const r = canvas.getBoundingClientRect()
      return [event.clientX - r.left, event.clientY - r.top]
    }
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return
      canvas.setPointerCapture?.(event.pointerId)
      ctl.pointerDown(...point(event))
    }
    const move = (event: PointerEvent) => ctl.pointerMove(...point(event))
    const up = () => ctl.pointerUp()
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)

    const stage = root.closest('.experience-stage')
    const onKey = (event: KeyboardEvent) => {
      if (!ownsExperienceStageInput(stage, event)) return
      if (ctl.handleKey(event)) {
        ctl.unlock()
        event.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)

    return () => {
      delete (window as unknown as { __uke?: unknown }).__uke
      window.removeEventListener('keydown', onKey)
      events.forEach((name) => root.removeEventListener(name, unlock, { capture: true }))
      observer.disconnect()
      ctl.dispose()
      ctlRef.current = null
      canvas.remove()
      canvasRef.current = null
    }
  }, [patch])

  const canvasLabel = tx('一把尤克里里，四根弦可以拨')
  useEffect(() => {
    canvasRef.current?.setAttribute('aria-label', canvasLabel)
  }, [canvasLabel])

  const { step, done, fret } = ui
  const player = ui.song >= 0 ? ui.songs[ui.song] : null
  const pressing = step === 'press' || step === 'half'
  const places = (step === 'four' || step === 'song') && !player
  const opened = ui.tried.filter((i) => i < OPEN_PLACES).length
  const shownPlaces = step === 'song' || opened === OPEN_PLACES ? PLACES.length : OPEN_PLACES
  const isHalf = fret === OCTAVE && (step === 'half' ? !!done.half : true), isAnswer = step === 'half' && !!done.half

  useShareableState({ state: { step, ...(pressing && fret > 0 ? { fret } : {}) } })

  // ---- the way through ----------------------------------------------------------------------------
  const go = useCallback((id: StepId) => {
    setMenu(false)
    ctlRef.current?.unlock()
    ctlRef.current?.setStep(id)
  }, [])
  const show = () => ctlRef.current?.show()
  const chapters = useMemo(() => [
    { id: 'pluck' as const, label: tx('拨'), icon: Waveform },
    { id: 'press' as const, label: tx('按'), icon: HandPointing },
    { id: 'song' as const, label: tx('连成歌'), icon: MusicNotes },
  ], [tx])
  const steps: Array<Step<Chapter>> = [
    { id: 'open', chapter: 'pluck', title: tx('四根弦，怎么弹出一首歌？'), enter: () => go('open') },
    { id: 'one', chapter: 'pluck', title: tx('一根弦，每秒抖 440 次'), enter: () => go('one') },
    { id: 'press', chapter: 'press', title: tx('按住，弦就短了'), enter: () => go('press'), show },
    { id: 'half', chapter: 'press', title: tx('按在哪，能抖得快一倍？'), enter: () => go('half'), show, seconds: 10 },
    { id: 'four', chapter: 'song', title: tx('四根弦，先有四个音'), enter: () => go('four'), show },
    { id: 'song', chapter: 'song', title: tx('连起来，就是《送别》'), enter: () => go('song'), seconds: 16 },
  ]

  // ---- words ----------------------------------------------------------------------------------------
  let title = steps.find((s) => s.id === step)!.title
  let text = tx('点一下弦，听听看。')
  if (step === 'one') text = tx('快得眼睛看不清，所以这里放慢了 100 倍。再拨一下试试。')
  if (step === 'press') {
    text = done.press
      ? tx('越短，抖得越快，声音越高。每往上按一格，弦短 5.6%，音高一个半音。')
      : tx('拖动弦上的手指。还能抖的，只剩手指到琴桥这一截。')
  }
  if (step === 'half') {
    if (done.half) title = tx('正好剩一半')
    text = done.half
      ? tx('第 12 格，弦只剩一半，每秒抖的次数正好翻倍。听着还是那个音，只是高了一层。这就是八度。')
      : tx('不按的时候，每秒 440 次。找一找每秒 880 次在第几格。')
  }
  if (step === 'four') {
    const all = ui.tried.length === PLACES.length
    if (all) title = tx('六个地方，六个音')
    else if (opened === OPEN_PLACES) title = tx('再按两处')
    text = all
      ? tx('够弹一句歌了。')
      : opened === OPEN_PLACES
        ? tx('手指一按，又多出两个音。')
        : tx('弦一样长，粗细和松紧不同，抖的快慢就不同。四个圈都点一下。')
  }
  if (step === 'song') {
    text = ui.finished
      ? tx('你刚弹完了一句歌。四根弦都不动，动的只是手指。')
      : ui.turn
        ? tx('轮到你了。跟着发亮的圈，一个一个点。')
        : tx('这句有十四个音，全在刚才那六个地方。')
  }

  // ---- files ------------------------------------------------------------------------------------------
  const onFiles = useCallback((files: FileList | null) => {
    const file = files?.[0]
    if (file) void ctlRef.current?.importFile(file).then(() => setMenu(true))
  }, [])
  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    setDropping(true)
  }
  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setDropping(false)
    onFiles(event.dataTransfer.files)
  }

  const onHandleKey = (event: ReactKeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -FRET_COUNT, End: FRET_COUNT }[event.key]
    if (!by) return
    event.preventDefault()
    event.stopPropagation()
    ctlRef.current?.nudge(by)
  }

  if (ui.failure) {
    return (
      <div className="uke-world uke-failure" data-uke-look={ui.look}>
        <p>{tx('这个浏览器没能启动 3D 画面。')}</p>
      </div>
    )
  }

  const left = Math.round(stringLeft(fret) * 100)
  const rate = Math.round(ui.hz || stringHz(LESSON_STRING, 0))
  const next = step === 'song' && ui.turn && !ui.finished ? LINE[ui.notes]?.place : step === 'four' ? PLACES.findIndex((_, i) => i < shownPlaces && !ui.tried.includes(i)) : -1
  let sung = 0
  const song = player && ui.songs[ui.song]

  return (
    <div className="uke-world" data-uke-look={ui.look} data-step={step} data-player={player ? true : undefined}
      onDragOver={onDragOver} onDragLeave={() => setDropping(false)} onDrop={onDrop}>
      <WorldStage id={WORLD_ID} label={tx('四根弦，怎么弹出一首歌？')} controls={controls} shade="none">
        <div ref={rootRef} className="uke-stage">
          <div ref={hostRef} className="uke-canvas-host" />
          <div className="uke-shade" aria-hidden="true" />

          {pressing && !player && (
            <div className="uke-marks" data-experience-overlay="true">
              <svg ref={rulerRef} className="uke-ruler" data-half={isHalf || undefined} aria-hidden="true">
                <line data-line="off" /><line data-line="on" /><line data-line="a" /><line data-line="b" /><line data-line="c" />
              </svg>
              <span ref={leftRef} className="uke-left" aria-hidden="true"><b>{left}%</b></span>
              <span ref={restRef} className="uke-left is-rest" aria-hidden="true" hidden={!isHalf}><b>50%</b></span>
              <div ref={handleRef} className="uke-handle" data-idle={fret === 0 || undefined} role="slider" tabIndex={0}
                aria-label={tx('手指按在第几格')} aria-valuemin={0} aria-valuemax={FRET_COUNT} aria-valuenow={fret} aria-orientation="horizontal"
                aria-valuetext={fret === 0 ? tx('没有按') : tx('第 {n} 格，弦剩 {left}%，每秒 {rate} 次').replace('{n}', String(fret)).replace('{left}', String(left)).replace('{rate}', String(rate))}
                onKeyDown={onHandleKey}>
                {/* While the open string answers the half one, nobody is asked to press. */}
                <i /><span hidden={fret === 0 && isAnswer}>{fret === 0 ? tx('往弦上按') : tx('第 {n} 格').replace('{n}', String(fret))}</span>
              </div>
            </div>
          )}

          {places && (
            <div className="uke-places" data-experience-overlay="true" role="group" aria-label={tx('这句歌用到的位置')}>
              {step === 'song' && (
                <svg ref={threadRef} className="uke-thread" aria-hidden="true">
                  {LINE.slice(1).map((_, i) => (
                    <path key={i} pathLength={1} data-on={ui.notes > i + 1 || undefined} style={{ '--age': Math.min(4, Math.max(0, ui.notes - i - 2)) } as CSSProperties} />
                  ))}
                </svg>
              )}
              {PLACES.map((p, i) => (
                <button key={i} type="button" ref={(node) => { placeRefs.current[i] = node }} className="uke-place" hidden={i >= shownPlaces}
                  data-tried={(step === 'song' ? true : ui.tried.includes(i)) || undefined} data-next={i === next || undefined} data-pressed={p.f > 0 || undefined}
                  aria-label={p.f === 0 ? tx('{s} 弦，不按').replace('{s}', STRING_NAMES[p.s]) : tx('{s} 弦，第 {n} 格').replace('{s}', STRING_NAMES[p.s]).replace('{n}', String(p.f))}
                  onPointerDown={(event) => { if (event.button === 0) ctlRef.current?.touch(i) }}
                  onClick={(event) => { if (event.detail === 0) ctlRef.current?.touch(i) }}><i /></button>
              ))}
            </div>
          )}

          {(step === 'one' || pressing || step === 'four') && !player && (
            <div className="uke-rate" data-experience-overlay="true">
              <p><small>{tx('每秒来回')}</small><strong>{rate}</strong><small>{tx('次')}</small></p>
              <figure><canvas ref={traceRef} aria-hidden="true" /><figcaption>{tx('百分之一秒里的弦')}</figcaption></figure>
            </div>
          )}

          {step === 'song' && !player && (
            <p className="uke-words" lang="zh" data-experience-overlay="true" aria-label={'长亭外，古道边，芳草碧连天'}>
              {LINE_WORDS.map(([word, notes], i) => {
                const from = sung
                sung += notes
                const lit = notes ? Math.max(0, Math.min(1, (ui.notes - from) / notes)) : ui.notes >= from ? 1 : 0
                return <span key={i} aria-hidden="true" style={{ '--lit': lit } as CSSProperties}>{word}</span>
              })}
            </p>
          )}

          {song ? (
            <WorldTitle key={song.id} title={tx(song.title)} text={`${tx(song.credit)} · ${tx('伴奏和指法由程序编排')}`}>
              <Action outline onClick={() => go('song')}>{tx('回到这一句')}</Action>
            </WorldTitle>
          ) : (
            <WorldTitle key={`${step}:${title}`} opening={step === 'open'} title={title} text={text}>
              {step === 'song' && (ui.turn || ui.finished) && (
                <>
                  <Action outline icon={ArrowCounterClockwise} onClick={() => ctlRef.current?.playLine()}>{tx('再听一遍')}</Action>
                  <Action outline icon={MusicNotesSimple} onClick={() => ctlRef.current?.openSong(ui.songs.findIndex((s) => s.id === 'songbie'))}>{tx('听整首')}</Action>
                </>
              )}
            </WorldTitle>
          )}

          {song && ui.tab && (
            <div className="uke-tabwrap" data-experience-overlay="true">
              <canvas ref={diagramRef} className="uke-diagram" width={176} height={208} aria-hidden="true" />
              <canvas ref={tabRef} className="uke-tab" aria-hidden="true" onClick={(event) => ctlRef.current?.tabPointer(event.clientX, event.clientY, event.currentTarget)} />
            </div>
          )}
          {song && (
            <Transport label={tx('播放位置')} value={Math.min(ui.time, ui.durations[ui.song] ?? 1)} max={ui.durations[ui.song] ?? 1} step={0.5}
              onChange={(t) => void ctlRef.current?.seek(t).catch(() => undefined)} playing={ui.playing} playLabel={ui.playing ? tx('暂停') : tx('播放')}
              onPlay={() => void ctlRef.current?.togglePlay().catch(() => undefined)} readout={`${clock(ui.time)} / ${clock(ui.durations[ui.song] ?? 0)}`} />
          )}

          {menu && (
            <Card title={tx('整首曲子')} closeLabel={tx('关上')} onClose={() => setMenu(false)}>
              <ul className="uke-songs">
                {ui.songs.map((s, i) => (
                  <li key={s.id}>
                    <button type="button" aria-pressed={i === ui.song} onClick={() => { setMenu(false); ctlRef.current?.openSong(i) }}>
                      <span>{tx(s.title)}</span><small>{tx(s.credit)} · {clock(ui.durations[i] ?? 0)}</small>
                    </button>
                    {s.imported && <button type="button" className="wk-round" aria-label={tx('删除')} title={tx('删除')} onClick={() => ctlRef.current?.removeImported(s.id)}><X aria-hidden="true" /></button>}
                  </li>
                ))}
              </ul>
              <div className="uke-extras">
                <button type="button" onClick={() => fileRef.current?.click()}><FileArrowUp aria-hidden="true" />{tx('导入 MIDI')}</button>
                <button type="button" aria-pressed={ui.tab} onClick={() => ctlRef.current?.toggleTab()}><Rows aria-hidden="true" />{tx('四线谱')}</button>
                <button type="button" aria-pressed={ui.look === 'neon'} onClick={() => ctlRef.current?.nextLook()}><Palette aria-hidden="true" />{tx('霓虹')}</button>
              </div>
            </Card>
          )}

          <Tools>
            <Tool icon={Playlist} label={tx('整首曲子')} pressed={menu} onClick={() => setMenu(!menu)} />
            <Tool icon={ui.muted ? SpeakerSlash : SpeakerHigh} label={ui.muted ? tx('打开声音') : tx('关闭声音')} onClick={() => ctlRef.current?.toggleMute()} />
          </Tools>
          <StepBar world={WORLD_ID} label={tx('选择看哪里')} chapters={chapters} steps={steps} now={step} shown={!!done[step] || step === 'song'} />

          <input ref={fileRef} type="file" accept=".mid,.midi,.kar,audio/midi,audio/x-midi" hidden onChange={(event) => {
            onFiles(event.target.files)
            event.target.value = ''
          }} />
          <div className={`uke-toast${ui.toast ? ' is-on' : ''}${ui.toast?.bad ? ' is-bad' : ''}`} role="status" data-experience-overlay="true">{ui.toast?.text}</div>
          <div className={`uke-drop${dropping ? ' is-on' : ''}`} aria-hidden="true" data-experience-overlay="true">{tx('松开，导入这个 MIDI')}</div>
        </div>
      </WorldStage>
    </div>
  )
}
