import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowsClockwise, Circle, Cube, CubeTransparent, Eye, Package, SignIn, Vault } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import duckShape from './art/duck.bin?url'
import skin from './art/duck.webp'
import floor from './art/floor.webp'
import propsCandle from './art/props-candle.webp'
import colour from './art/props-colour.webp'
import propsRest from './art/props-rest.webp'
import propsSun from './art/props-sun.webp'
import shape from './art/room.bin?url'
import shellCandle from './art/shell-candle.webp'
import shellRest from './art/shell-rest.webp'
import shellSun from './art/shell-sun.webp'
import { POSES, type Pose } from './poses'
import { RoomSound } from './sound'
import { START, still, Theatre, type Live, type ModeId, type Place, type Report } from './theatre'
import { ballWords, bareWords, cubeWords, cutNames, foldWords, opening, reachWords, shadowWords, type Phase } from './words'
import './styles/FourthDimension.css'

const FILES = { shape, duckShape, colour, shellRest, shellSun, shellCandle, propsRest, propsSun, propsCandle, floor, skin }
const MODES = ['pass', 'reach', 'shadow', 'fold'] as const, PLACES = ['paper', 'room'] as const
const NOTHING: Report = { cut: { name: 'none', sides: 0, corners: 0 }, size: 0, edge: { real: 0, least: 0, most: 0 }, out: false, stuck: false, hits: 0 }

export function FourthDimension({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'pass'), num = (k: string, d: number, min = 0, max = 1) => readNumber(incoming, k, d, { min, max })
    live.current = {
      mode, place: readOption(incoming, 'place', PLACES, 'room'), opening: !arrived, shape: readOption(incoming, 'shape', ['cube', 'ball'] as const, 'cube'), pose: readOption(incoming, 'pose', POSES, arrived ? 'corner' : 'tumble'), push: num('push', quiet || arrived ? 0 : -0.2, -1, 1), bare: readBoolean(incoming, 'bare', false),
      turn: num('turn', 0.04), tip: num('tip', 0, -1.55, 1.55), fold: num('fold', 0), away: num('away', 0), duck: { paper: [...START.paper], room: [...START.room] }, hand: still(), playing: !quiet && !arrived, still: quiet,
    }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [facts, tell] = useState<Report>(NOTHING)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number) => Math.round(v * 200) / 200
  useShareableState({ state: { mode: ui.mode, place: ui.place, ...(ui.mode === 'pass' ? { shape: ui.shape, pose: ui.pose, push: round(ui.push), ...(ui.bare ? { bare: true } : {}) } : ui.mode === 'shadow' ? { turn: round(ui.turn), tip: round(ui.tip) } : ui.mode === 'fold' ? { fold: round(ui.fold) } : {}) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null)
  const [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<RoomSound | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => {
    const player = sound.current = new RoomSound(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const told = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, r = theatre.current?.report ?? NOTHING
    const here = l.mode === 'pass' ? (r.cut.name === 'none' ? 0 : 0.35 + 0.65 * (1 - Math.abs(l.push))) : l.mode === 'reach' ? 0 : l.mode === 'shadow' ? 0.4 : 0.35 + 0.3 * l.fold
    sound.current?.update({ here, pitch: l.mode === 'pass' ? 1 - Math.abs(l.push) : l.mode === 'shadow' ? Math.abs(1 - 2 * l.turn) : l.fold, night: l.mode === 'shadow' && l.place === 'paper' ? 1 : 0 })
    told.current += delta; if (told.current < 0.1) return; told.current = 0
    show(old => old.push === l.push && old.turn === l.turn && old.tip === l.tip && old.fold === l.fold && old.away === l.away && old.playing === l.playing && old.pose === l.pose && old.duck === l.duck ? old : { ...l })
    tell(old => old.cut.name === r.cut.name && old.cut.sides === r.cut.sides && old.cut.corners === r.cut.corners && old.size === r.size && old.edge.least === r.edge.least && old.edge.most === r.edge.most && old.out === r.out && old.stuck === r.stuck && old.hits === r.hits ? old : { ...r })
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, FILES, live.current) } catch { setBroken(true); return }
    t.onTick = tick; t.failed = () => setBroken(true); t.onHand = () => { if (live.current.opening) return; show({ ...live.current }) }
    t.onSound = (what, steel) => { const s = sound.current; if (!s) return; if (what === 'knock' || what === 'drop') s.knock(steel); else if (what === 'quack') s.quack(); else s.slip(what === 'slip') }
    return () => { t.dispose(); theatre.current = null }
  }, [tick])

  const reset = () => { theatre.current?.lock(); return { opening: false, hand: still(), bare: false, playing: !calm } }
  const begin = (mode: ModeId): Partial<Live> => mode === 'pass' ? { shape: live.current.mode === 'pass' && !live.current.opening ? live.current.shape : 'ball', pose: 'corner', push: calm ? 0 : -1 } : mode === 'reach' ? { away: 0, playing: false } : mode === 'shadow' ? { turn: 0.02, tip: 0 } : { fold: calm ? 0.5 : 0 }
  /** Every act is told twice: once on the sheet, where we can see the trick, and once in the room, where we cannot. */
  const go = (mode: ModeId, place: Place) => change({ ...reset(), mode, place, ...begin(mode) })
  const fetch = () => { theatre.current?.lock(); change({ playing: true, away: 0 }) }
  const line: Step<ModeId>[] = [
    { id: 'open', chapter: 'pass', title: tx(opening.title), enter: () => change({ ...reset(), mode: 'pass', place: 'room', opening: true, shape: 'cube', pose: 'tumble', push: calm ? 0 : -0.2 }) },
    { id: 'pass-paper', chapter: 'pass', title: tx(ballWords.paper.before.title), enter: () => go('pass', 'paper'), seconds: 15 },
    { id: 'pass-room', chapter: 'pass', title: tx(ballWords.room.growing.title), enter: () => go('pass', 'room'), seconds: 15 },
    { id: 'reach-paper', chapter: 'reach', title: tx(reachWords.paper.locked.title), enter: () => go('reach', 'paper'), show: fetch },
    { id: 'reach-room', chapter: 'reach', title: tx(reachWords.room.locked.title), enter: () => go('reach', 'room'), show: fetch },
    { id: 'shadow-paper', chapter: 'shadow', title: tx(shadowWords.paper.start.title), enter: () => go('shadow', 'paper'), seconds: 15 },
    { id: 'shadow-room', chapter: 'shadow', title: tx(shadowWords.room.start.title), enter: () => go('shadow', 'room'), seconds: 15 },
    { id: 'fold-paper', chapter: 'fold', title: tx(foldWords.paper.flat.title), enter: () => go('fold', 'paper'), seconds: 13 },
    { id: 'fold-room', chapter: 'fold', title: tx(foldWords.room.flat.title), enter: () => go('fold', 'room'), seconds: 13 },
  ]
  const play = tx(ui.playing ? '暂停' : '播放'), here = ui.opening ? 'open' : `${ui.mode}-${ui.place}`, world = tx(ui.place === 'paper' ? '纸上的世界' : '我们的世界')
  const done = ui.mode !== 'reach' || ui.playing || facts.out || ui.away > 0.08

  return (
    <WorldStage id="fourth-dimension" label={tx('四维空间')} controls={controls} shade="side">
      <div ref={host} className="fd-stage"><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="fd-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.opening ? openingView() : ui.mode === 'pass' ? passView() : ui.mode === 'reach' ? reachView() : ui.mode === 'shadow' ? shadowView() : foldView()}
      <StepBar world="fourth-dimension" label={tx('选择体验')} steps={line} now={here} shown={done} chapters={[{ id: 'pass', label: tx('穿过'), icon: SignIn }, { id: 'reach', label: tx('隔墙取物'), icon: Vault }, { id: 'shadow', label: tx('影子'), icon: CubeTransparent }, { id: 'fold', label: tx('折起来'), icon: Package }]} />
      <Hint>{tx(ui.mode === 'reach' ? '拖动鸭子 · 拖动空白处换角度' : ui.mode === 'shadow' ? '拖动方块转它 · 拖动空白处换角度' : '拖动换角度 · 滚轮或双指缩放')}</Hint>
      <Tools>
        <Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} />
      </Tools>
    </WorldStage>
  )

  function openingView() {
    return (
      <WorldTitle opening kicker={tx(opening.kicker)} title={tx(opening.title)} text={tx(opening.text)} />
    )
  }

  function passView() {
    const ball = ui.shape === 'ball', here = facts.cut.name !== 'none', phase: Phase = here ? (ui.push < 0.04 ? 'growing' : 'shrinking') : ui.push < 0 ? 'before' : 'after'
    const words = ui.bare && here ? bareWords : ball ? ballWords[ui.place][phase] : !here ? cubeWords[ui.place][phase === 'before' ? 'before' : 'after'] : cubeWords[ui.place][ui.pose]
    const next: Record<Pose, Pose> = { corner: 'edge', edge: 'flat', flat: 'tumble', tumble: 'corner' }
    return (
      <>
        <WorldTitle key={words.title} kicker={world} title={tx(words.title)} text={tx(words.text)}>
          {!ball && here && <p className="fd-now">{tx('现在是')}<b>{tx(cutNames[facts.cut.name])}</b></p>}
          <Action outline icon={ball ? Cube : Circle} onClick={() => change({ shape: ball ? 'cube' : 'ball', pose: 'corner', push: calm ? 0 : -1, playing: !calm })}>{tx(ball ? '换成方块' : '换成球')}</Action>
          {!ball && <Action icon={ArrowsClockwise} onClick={() => change({ pose: next[live.current.pose], ...(here ? {} : { push: 0 }) })}>{tx('换个姿势')}</Action>}
          {ui.place === 'paper' && <Action icon={Eye} onClick={() => change({ bare: !live.current.bare, playing: false, ...(here ? {} : { push: 0 }) })}>{tx(ui.bare ? '你的眼睛' : '小人的眼睛')}</Action>}
        </WorldTitle>
        <Transport label={tx('推到哪里')} value={ui.push} min={-1} max={1} onChange={push => change({ push, playing: false })} playing={ui.playing} onPlay={() => change(live.current.push >= 0.999 ? { push: -1, playing: true } : { playing: !live.current.playing })} playLabel={play} start={tx('还没到')} end={tx('过去了')} note={tx(ui.place === 'paper' ? '沿着纸外面的方向推' : '这第四个方向，和上下、左右、前后都垂直。它不是时间')} />
      </>
    )
  }

  function reachView() {
    const set = reachWords[ui.place], state = facts.stuck ? 'stuck' : ui.away > 0.08 ? 'away' : facts.out ? 'out' : facts.hits > 0 ? 'bumped' : 'locked', words = set[state], paper = ui.place === 'paper'
    return (
      <>
        <WorldTitle key={words.title} kicker={world} title={tx(words.title)} text={tx(words.text)}>
          {(state === 'out' || ui.playing) && <Action outline icon={Vault} onClick={() => { theatre.current?.lock(); change({ playing: false, away: 0 }) }}>{tx('放回去')}</Action>}
        </WorldTitle>
        <Transport label={tx(paper ? '离纸面多远' : '往第四个方向多远')} value={ui.away} onChange={away => change({ away, playing: false })} start={tx(paper ? '贴着纸' : '在屋里')} end={tx(paper ? '抬起来' : '挪开')} note={tx(paper ? '先抬起来，再拖过墙，然后放下' : '先往第四个方向挪开，再拖过钢板，然后放回来')} />
      </>
    )
  }

  function shadowView() {
    const turned = Math.abs(ui.turn - 0.5) < 0.2, words = shadowWords[ui.place][turned ? 'turned' : 'start']
    return (
      <>
        <WorldTitle key={words.title} kicker={world} title={tx(words.title)} text={tx(words.text)} />
        <Transport label={tx('转了多少')} value={ui.turn} onChange={turn => change({ turn, playing: false })} playing={ui.playing} onPlay={() => change({ playing: !live.current.playing })} playLabel={play} note={tx(ui.place === 'paper' ? '方块在转，烛光把它的影子投在纸上' : '四维的方块在转，这是它落在屋里的影子')} />
      </>
    )
  }

  function foldView() {
    const words = foldWords[ui.place][ui.fold < 0.03 ? 'flat' : ui.fold > 0.985 ? 'shut' : 'way']
    return (
      <>
        <WorldTitle key={words.title} kicker={world} title={tx(words.title)} text={tx(words.text)} />
        <Transport label={tx('折了多少')} value={ui.fold} onChange={fold => change({ fold, playing: false })} playing={ui.playing} onPlay={() => change(live.current.fold >= 0.999 ? { fold: 0, playing: true } : { playing: !live.current.playing })} playLabel={play} start={tx('摊开')} end={tx('合上')} note={ui.place === 'room' ? tx('折的时候看到的是影子，所以大小不一') : undefined} />
      </>
    )
  }
}
