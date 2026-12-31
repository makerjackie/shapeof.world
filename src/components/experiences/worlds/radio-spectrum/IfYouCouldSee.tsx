import { ArrowRight, ArrowsOutSimple, DeviceMobile, Door, DoorOpen, Eye as EyeIcon, Fish, FlipHorizontal, HandGrabbing, Oven, Package, Pause, WifiHigh } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Transport, useAudioTransport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { Dial } from './Dial'
import { EYES, nearest, PLACE, type Eye } from './eyes'
import facts from './facts.json'
import { bars, heard, leak, REAL_HOLE, ROUTER_WATTS, speed, WIFI_HIGH, WIFI_LOW } from './physics'
import { BOX_SPOT, dry, HOME_SPOT, type Things } from './plan'
import { MODES, PHONE_AT, ROOMS, Show, SPOTS, type Carried, type Mode, type Spot } from './Show'
import { Stage, type Player } from './Stage'
import './styles/radio-spectrum.css'

const BANDS = ['both', 'low', 'high'] as const, DOORS = ['open', 'shut'] as const, YES = ['no', 'yes'] as const
type Band = (typeof BANDS)[number]
const SHOW: Record<Band, readonly [number, number]> = { both: [1, 0.26], low: [1.1, 0], high: [0, 1.25] }
const TOUR: readonly Eye[] = EYES, STAY = 4300
/** What was last done to the waves, for the words beside the picture. */
type Deed = 'none' | 'moved' | 'door' | 'mirror' | 'tank' | 'box'

const WORDS: Record<Eye, readonly [kicker: string, title: string, text: string]> = {
  radio: ['广播和电视 · 波长 3 米', '墙像不存在', '一个波比沙发还长，整栋楼都泡在它的光里。远处的发射塔像一座灯塔。'],
  cell: ['手机信号 · 波长 9 到 37 厘米', '窗户成了灯笼口', '光从基站照过来，最爱走窗户。手机的 5G 是第五代，Wi-Fi 的 5G 是一秒振动 50 亿次，两回事。'],
  wifi: ['Wi-Fi · 波长 12 和 6 厘米', '路由器是屋里最亮的灯', '橙色是 2.4G，蓝色是 5G。它们离开路由器，穿过门和墙，一路变暗。人和猫是一团水，光过不去。'],
  mm: ['毫米波 · 波长 4 毫米', '布是透明的，钥匙藏不住', '机场让你举起双手的那台安检机，用的就是它。它穿过布料，碰到皮肤和金属就弹回来。'],
  heat: ['热 · 波长百分之一毫米', '谁刚坐过这里', '有温度的东西都在发光，人和猫自己就是灯。沙发上那块亮斑，是有人刚起身留下的。玻璃反而不透明。'],
  ir: ['近红外 · 就在红色外面', '有盏灯一直照着你', '屋里黑着，看猫的摄像头却亮得刺眼，它自带一盏你看不见的灯。手机正往她脸上打光点，靠这个认脸。'],
  light: ['可见光 · 你平时的眼睛', '你只看得见这一小截', '从广播到 X 光，振动快慢差了一千多亿倍。你的眼睛只用到彩色的那一条，两头差不到一倍。'],
  uv: ['紫外线 · 就在紫色外面', '花瓣上有个靶心', '灭蚊灯和美甲灯成了最亮的灯。蜜蜂看得见紫外线，花就在花瓣上给它画了靶心。白衣服反而发黑。'],
  xray: ['X 光 · 波长比原子还小', '墙里住着一只老鼠', '骨头和金属挡得住它，皮肉挡不住。家里没有 X 光，这是借一盏灯照出来的。'],
}
type Mark = { id: string; name: string; at: readonly number[]; look: readonly [number, number, number, number] }
const S = facts.spots, MARKS: Partial<Record<Eye, readonly Mark[]>> = {
  radio: [{ id: 'radio', name: '收音机', at: [S.radio[0], S.radio[1], S.radio[2] + 0.12], look: [4.4, 3, 0.95, 2] }],
  cell: [{ id: 'window', name: '光从窗户进来', at: [9.5, 1.5, 4.5], look: [8.1, 1.6, 3.9, 3.4] }],
  wifi: [{ id: 'cat', name: '猫的影子', at: [S.cat[0], S.cat[1], 0.42], look: [5, 1.6, 0.7, 2.3] }],
  mm: [{ id: 'keys', name: '口袋里的钥匙', at: [S.keys[0], S.keys[1], S.keys[2]], look: [1.98, 2.5, 0.98, 1.7] }],
  heat: [{ id: 'seat', name: '刚坐过', at: [6.77, 2.88, 0.62], look: [6.35, 2.8, 0.75, 2.1] }, { id: 'steps', name: '刚走过', at: [2.1, 1.75, 2.8], look: [1.75, 2, 3.4, 2.4] }],
  ir: [{ id: 'camera', name: '看猫的摄像头', at: [S.camera[0], S.camera[1], S.camera[2]], look: [4.1, 3, 1.6, 2.6] }, { id: 'face', name: '手机在认脸', at: [5.91, 2.8, 1.3], look: [5.9, 2.8, 1.02, 1.05] }],
  uv: [{ id: 'flower', name: '花瓣上的靶心', at: [S.flower[0], S.flower[1], 0.74], look: [6.55, 1.7, 0.55, 0.8] }, { id: 'lamp', name: '灭蚊灯', at: [S.uvlamp[0], S.uvlamp[1], S.uvlamp[2] + 0.16], look: [8, 2.5, 3.3, 2.2] }],
  xray: [{ id: 'mouse', name: '老鼠', at: [S.mouse[0], S.mouse[1], S.mouse[2] + 0.05], look: [3.085, 1.38, 0.672, 0.30] }, { id: 'gift', name: '藏起来的礼物', at: [S.gift[0], S.gift[1], S.gift[2] + 0.12], look: [8.7, 3.2, 3.1, 1.5] }],
}
type Seen = { ready: boolean; failed: boolean; intro: boolean; eye: Eye; levels: string; here: string; spread: number }

export function IfYouCouldSee({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [mode, setMode] = useState<Mode>(() => readOption(incoming, 'mode', MODES, 'eyes')), [eye, setEye] = useState<Eye>(() => readOption(incoming, 'eye', EYES, 'wifi')), [band, setBand] = useState<Band>(() => readOption(incoming, 'band', BANDS, 'both')), [spot, setSpot] = useState<Spot>(() => readOption(incoming, 'spot', SPOTS, 'same')), [hole, setHole] = useState(() => readNumber(incoming, 'hole', 0, { min: 0, max: 1 }))
  const [things, setThings] = useState<Things>(() => { const mirror = readNumber(incoming, 'mirror', 0, { min: 0, max: 9.1 }), tank = readNumber(incoming, 'tank', S.tank[0], { min: 3.6, max: 8.95 }), boxed = readOption(incoming, 'box', YES, 'no') === 'yes'; return { router: boxed ? BOX_SPOT : dry([readNumber(incoming, 'x', HOME_SPOT[0], { min: 0.36, max: 9.24 }), readNumber(incoming, 'z', HOME_SPOT[1], { min: 0.2, max: 6.7 })], tank), door: readOption(incoming, 'door', DOORS, 'open') === 'shut', mirror: mirror > 3.3 ? mirror : null, tank, boxed } })
  const [first, setFirst] = useState(() => mode === 'eyes' && eye === 'wifi'), [tour, setTour] = useState(false), [deed, setDeed] = useState<Deed>(() => things.boxed ? 'box' : 'none'), [close, setClose] = useState<string | null>(null), [held, setHeld] = useState<Carried | null>(null)
  const stopTourAudio = useAudioTransport(tour, mode + eye)
  const [show] = useState(() => { const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, s = new Show(window.innerWidth <= 720 || (navigator.hardwareConcurrency || 8) <= 4, still); s.want = s.at = PLACE[eye]; s.mode = mode; s.things = things; s.show = SHOW[mode === 'router' ? band : 'both']; s.hole = holeAt(hole); s.phone = [readNumber(incoming, 'px', PHONE_AT[spot][0], { min: 0.35, max: 9.25 }), readNumber(incoming, 'pz', PHONE_AT[spot][1], { min: 0.15, max: 6.6 })]; if (first && !still) s.intro = 0; return s })
  const [seen, setSeen] = useState<Seen>({ ready: false, failed: false, intro: show.intro < 1, eye, levels: '', here: '', spread: 1 }), [settledAt, setSettledAt] = useState<readonly [number, number]>(() => show.phone), [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const player = useRef<Player>(show), draw = useRef<() => void>(() => {}), marks = useRef(new Map<string, HTMLElement | null>()), rooms = useRef<(HTMLElement | null)[]>([]), phone = useRef<HTMLDivElement>(null), handle = useRef<HTMLSpanElement>(null), clock = useRef(0), board = useRef<HTMLDivElement>(null)
  useEffect(() => () => show.dispose(), [show])
  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { __wifi: unknown }).__wifi = show }, [show])
  useShareableState({ state: mode === 'eyes' ? { mode, eye } : mode === 'router' ? { mode, band, x: round(things.router[0]), z: round(things.router[1]), door: things.door ? 'shut' : 'open', mirror: things.mirror === null ? 0 : round(things.mirror), tank: round(things.tank), box: things.boxed ? 'yes' : 'no' } : mode === 'phone' ? { mode, spot, px: round(settledAt[0]), pz: round(settledAt[1]) } : { mode, hole: round(hole) } })

  show.onDraw = dt => {
    clock.current += dt || 0.016; draw.current(); const put = (el: HTMLElement | null | undefined, p: ArrayLike<number>) => { if (el) { const q = show.where(p); el.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)` } }
    if (mode === 'eyes') for (const m of MARKS[eye] ?? []) { const el = marks.current.get(m.id), x = show.where(m.at).x, half = (el?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 90, wide = board.current?.clientWidth ?? 1440; put(el, m.at); el?.style.setProperty('--nudge', `${Math.round(Math.max(half / 2 + 10 - x, Math.min(0, wide - 10 - half / 2 - x)))}px`) }
    if (mode === 'router') { ROOMS.forEach((r, i) => put(rooms.current[i], [r[1], 2.6, r[2]])); put(handle.current, [show.things.router[0], 3.24, show.things.router[1]]) }
    if (mode === 'phone' && phone.current) { put(phone.current, [show.phone[0], 0, show.phone[1]]); phone.current.style.setProperty('--tall', `${(show.scale * 0.152).toFixed(1)}px`) }
    if (clock.current < 0.12) return; clock.current = 0; const f = show.paint?.felt, use: readonly [boolean, boolean] = [band !== 'high', band !== 'low']
    const levels = mode === 'router' && f ? f.rooms.map(([lo, hi]) => Math.max(use[0] ? bars(heard(lo, WIFI_LOW)) : 0, use[1] ? bars(heard(hi, WIFI_HIGH)) : 0)).join('') : '', here = mode === 'phone' && f ? [f.here[0], f.here[1]].map((l, i) => { const h = heard(l, i ? WIFI_HIGH : WIFI_LOW); return `${bars(h)} ${Math.round(speed(h, i ? WIFI_HIGH : WIFI_LOW))}` }).join('|') : ''
    const spread = mode === 'phone' && f ? Math.round(Math.min(999, f.spread[0])) : 1, next: Seen = { ready: show.ready, failed: show.failed, intro: show.intro < 1, eye: nearest(show.want), levels, here, spread }; setSeen(old => (Object.keys(next) as (keyof Seen)[]).every(k => old[k] === next[k]) ? old : next)
  }

  // ---------- eyes
  const rest = useCallback((e: Eye, rate = 5) => { show.turnTo(e, rate); show.closeTo = null; setClose(null); setEye(e); setFirst(false) }, [show])
  const turn = (v: number) => { if (show.intro < 1) show.intro = 1; setTour(false); show.leap = null; show.want = v; show.rate = 16; const e = nearest(v); if (e !== eye) { setEye(e); show.closeTo = null; setClose(null) } if (Math.abs(v - PLACE.wifi) > 0.1) setFirst(false) }
  useEffect(() => { if (!tour) return; const i = TOUR.indexOf(eye), t = window.setTimeout(() => { if (i >= TOUR.length - 1) { setTour(false); rest('wifi', 3) } else rest(TOUR[i + 1], 3) }, STAY); return () => window.clearTimeout(t) }, [tour, eye, rest])
  const start = () => { show.intro = 1; show.level(); setTour(true); rest('radio', 2.6) }
  const visit = (m: Mark) => { setTour(false); if (close === m.id) { show.level(); setClose(null) } else { show.level(); show.closeTo = m.look; setClose(m.id) } }
  // ---------- places
  const enter = (next: Mode) => {
    if (next === mode) return; setTour(false); setClose(null); setFirst(false); show.intro = 1; if (next !== 'eyes') { show.turnTo('wifi', 5); setEye('wifi') }
    show.show = SHOW[next === 'router' ? band : 'both']; if (next === 'phone') { show.phone = [...PHONE_AT[spot]]; setSettledAt(PHONE_AT[spot]) } if (next === 'oven') { setHole(0); show.hole = REAL_HOLE } show.enter(next); setMode(next)
  }
  const change = (t: Things, d: Deed) => { show.furnish(t); setThings(t); setDeed(d) }
  const tune = (b: Band) => { setBand(b); show.show = SHOW[b] }
  const go = (s: Spot) => { setSpot(s); show.phone = [...PHONE_AT[s]]; setSettledAt(PHONE_AT[s]) }
  const drill = (k: number) => { setHole(k); show.drill(holeAt(k)) }

  // ---------- hands
  const fingers = useRef(new Map<number, { x: number; y: number }>()), spread = useRef(0), grip = useRef<{ id: Carried; dx: number; dy: number } | null>(null)
  const down = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top; fingers.current.set(e.pointerId, { x, y }); e.currentTarget.setPointerCapture(e.pointerId); if (tour) setTour(false)
    if (fingers.current.size === 2) { const [a, b] = [...fingers.current.values()]; spread.current = Math.hypot(a.x - b.x, a.y - b.y); grip.current = null; setHeld(null); return }
    const id = show.near(x, y, touch ? 74 : 56); if (id) { const at = show.where(id === 'router' ? [show.things.router[0], 3, show.things.router[1]] : id === 'tank' ? [show.things.tank, 3, 0.93] : [show.things.mirror ?? 0, 1.35, 1]); grip.current = { id, dx: at.x - x, dy: at.y - y }; setHeld(id) }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, p = fingers.current.get(e.pointerId); if (!p) { if (mode === 'router' && e.pointerType === 'mouse' && board.current) board.current.dataset.over = show.near(x, y, 56) ?? ''; return }
    const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y
    if (fingers.current.size === 2) { const [a, b] = [...fingers.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y), by = Math.log(d / Math.max(1, spread.current)); spread.current = d; show.closer(by, (a.x + b.x) / 2, (a.y + b.y) / 2); show.pan(dx / 2, dy / 2); return }
    const g = grip.current; if (g) { const t = show.carry(g.id, x + g.dx, y + g.dy); show.furnish(t); if (deed !== (g.id === 'router' ? 'moved' : g.id)) setDeed(g.id === 'router' ? 'moved' : g.id); return }
    if (mode === 'phone') show.slide(dx, dy); else if (show.zoom > 1.6) show.pan(dx, dy); else show.rotate(dx, dy)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => { fingers.current.delete(e.pointerId); if (grip.current) { grip.current = null; setHeld(null); setThings(show.things) } if (mode === 'phone') setSettledAt([...show.phone]) }
  useEffect(() => { const el = board.current; if (!el) return; const wheel = (e: WheelEvent) => { e.preventDefault(); const box = el.getBoundingClientRect(); show.closer(-e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0016), e.clientX - box.left, e.clientY - box.top) }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel) }, [show])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,button,a,textarea,[role=dialog],[role=slider]')) return; const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dz = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (!dx && !dz) return; e.preventDefault()
      if (mode === 'eyes' && dx) { setTour(false); rest(EYES[Math.max(0, Math.min(8, EYES.indexOf(eye) + dx))]) }
      if (mode === 'router') { const t = show.things, r: [number, number] = [Math.max(0.36, Math.min(9.24, t.router[0] + dx * 0.15)), Math.max(0.2, Math.min(6.7, t.router[1] + dz * 0.15))]; change({ ...t, boxed: false, router: dry(r, t.tank) }, 'moved') }
      if (mode === 'phone') { show.slide(dx * 8, -dz * 8); setSettledAt([...show.phone]) }
      if (mode === 'oven' && dx) drill(Math.max(0, Math.min(1, hole + dx * 0.02)))
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  })

  const words = WORDS[eye], [low, high] = seen.here ? seen.here.split('|').map(q => q.split(' ').map(Number)) : [[0, 0], [0, 0]], watts = leak(holeAt(hole)), upstairs = things.router[1] > 2.75, attic = things.router[1] > 5.42
  const story: readonly [string, string, string] = deed === 'box' && things.boxed ? ['铁皮做的弱电箱', '一关进去，全屋都暗了', '金属会把波弹回去。很多人家的路由器就装在这种箱子里，信号差多半不怪路由器。']
    : deed === 'door' && things.door ? ['4 厘米厚的木门', '关上门，几乎没变', '木头对它来说像磨砂玻璃：2.4G 能过去八成多，5G 能过去七成。']
    : deed === 'mirror' && things.mirror !== null ? ['镜子背后有一层金属', '镜子后面，只剩一成', '光被弹了回去，把另一边照得更亮。拖着镜子走，看影子跟着转。']
    : deed === 'tank' ? ['一缸水', '鱼缸后面，只剩两成', '水把光吞掉了。人也一样：人身上六成是水，挤满人的房间信号会变差。']
    : band === 'low' ? ['2.4G · 波长 12 厘米', '暗一点，但走得远', '15 厘米厚的混凝土楼板，它能过去 7%。楼上还看得见路。']
    : band === 'high' ? ['5G · 波长 6 厘米', '亮在一层，上不了楼', '同一块楼板，它只能过去 1%。振动得越快，混凝土吞得越多。']
    : deed === 'moved' ? attic ? ['阁楼', '越高越好吗？', '光从上往下照，隔着两层楼板，厨房就暗了。放在屋子中间，才照得匀。'] : upstairs ? ['二楼', '这回换楼下变暗', '楼板拦下的比砖墙多得多。放在大家常待的那一层。'] : things.router[0] < 3 ? ['厨房', '冰箱后面有道黑影', '冰箱是一整块铁。把路由器往外挪一挪，影子就换地方。'] : ['客厅', '哪间屋子暗了？', '挪到高一点、空一点的地方，看光能不能多翻过几道墙。']
    : ['路由器就是一盏灯', '拿着它，满屋走走', '拖动那团光，看哪间屋子亮起来，哪间暗下去。']
  const where: Record<Spot, readonly [string, string, string]> = {
    same: ['和路由器同一间屋', '挪 3 厘米，信号就变', '波撞到墙会弹回来，跟自己叠在一起，有的地方加倍，有的地方抵消。蓝色的波短，花纹也更细。'],
    wall: ['隔着一堵砖墙', '蓝色还是更快', '12 厘米的砖墙，两种光都能过去四成。5G 的路有四条车道，2.4G 只有一条。'],
    floor: ['隔着两层混凝土', '橙色赢了', '每过一层楼板，2.4G 剩 7%，5G 只剩 1%。到了这里，5G 的路再宽也没有车能跑。'],
  }
  return (
    <WorldStage id="radio-spectrum" label={tx('如果你能看见 Wi-Fi')} controls={controls} shade="side">
      <div ref={board} className="wf-board" data-mode={mode} data-held={held ?? undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><Stage player={player} /></div>

      {mode === 'eyes' && (first ? (
        <WorldTitle opening kicker={tx('夜里十一点，你家')} title={tx('如果你能看见 Wi-Fi')} text={tx('Wi-Fi 也是光，只是你的眼睛看不见这种颜色。在它眼里，路由器是屋里最亮的灯，墙是半透明的。')}>
          <Action primary icon={EyeIcon} onClick={start}>{tx('换一双眼睛')}</Action><Action icon={HandGrabbing} onClick={() => enter('router')}>{tx('搬动路由器')}</Action>
        </WorldTitle>
      ) : (
        <WorldTitle key={eye} kicker={tx(words[0])} title={tx(words[1])} text={tx(words[2])}>
          {tour ? <Action icon={Pause} onClick={() => { stopTourAudio(); setTour(false) }}>{tx('停在这里')}</Action> : eye === 'wifi' ? <Action primary icon={HandGrabbing} onClick={() => enter('router')}>{tx('搬动路由器')}</Action> : <Action icon={ArrowRight} onClick={() => rest(EYES[(EYES.indexOf(eye) + 1) % 9])}>{tx('下一双眼睛')}</Action>}
          {close && <Action icon={ArrowsOutSimple} onClick={() => { show.level(); setClose(null) }}>{tx('看整栋楼')}</Action>}
        </WorldTitle>
      ))}
      {mode === 'eyes' && !first && seen.ready && (MARKS[eye] ?? []).map(m => <button key={m.id} type="button" className="wf-mark" data-experience-overlay="true" data-on={close === m.id || undefined} ref={el => { marks.current.set(m.id, el) }} onClick={() => visit(m)}><span>{tx(m.name)}</span></button>)}
      {mode === 'eyes' && <Dial at={() => show.intro < 1 ? PLACE.light + (PLACE.wifi - PLACE.light) * introTurn(show.intro) : show.at} want={PLACE[eye]} onTurn={turn} onRest={e => { setTour(false); show.intro = 1; rest(e) }} draw={draw} />}
      {mode === 'eyes' && <p className="wf-note" data-experience-overlay="true">{tx(eye === 'light' ? '拖动刻度，换一种光来看' : '看不见的光没有颜色，这里的颜色是我们给的')}</p>}

      {mode === 'router' && (
        <>
          <Tabs label={tx('看哪种 Wi-Fi')} value={band} onChange={tune} tabs={[{ id: 'both', label: tx('一起看') }, { id: 'low', label: '2.4G' }, { id: 'high', label: '5G' }]} />
          <WorldTitle kicker={tx(story[0])} title={tx(story[1])} text={tx(story[2])} />
          {ROOMS.map(([id], i) => <span key={id} className="wf-bars" data-experience-overlay="true" ref={el => { rooms.current[i] = el }}><b data-n={seen.levels[i] ?? 0} aria-label={`${tx(ROOM_NAMES[i])} ${seen.levels[i] ?? 0}/4`}><i /><i /><i /><i /></b></span>)}
          {deed === 'none' && !things.boxed && seen.ready && <span ref={handle} className="wf-grab" data-experience-overlay="true" aria-hidden="true"><HandGrabbing /></span>}
          <div className="wf-props wk-glass" role="group" aria-label={tx('挡一挡它')} data-experience-overlay="true">
            <button type="button" aria-pressed={things.door} onClick={() => change({ ...things, door: !things.door }, 'door')}>{things.door ? <Door /> : <DoorOpen />}<span>{tx(things.door ? '开门' : '关门')}</span></button>
            <button type="button" aria-pressed={things.mirror !== null} onClick={() => change({ ...things, mirror: things.mirror === null ? 5.05 : null }, 'mirror')}><FlipHorizontal /><span>{tx('镜子')}</span></button>
            <button type="button" aria-pressed={Math.abs(things.tank - 4.75) < 0.1} onClick={() => { const tank = Math.abs(things.tank - 4.75) < 0.1 ? S.tank[0] : 4.75; change({ ...things, tank, router: things.boxed ? things.router : dry(things.router, tank) }, 'tank') }}><Fish /><span>{tx('鱼缸')}</span></button>
            <button type="button" aria-pressed={things.boxed} onClick={() => change({ ...things, boxed: !things.boxed, router: things.boxed ? HOME_SPOT : BOX_SPOT }, things.boxed ? 'moved' : 'box')}><Package /><span>{tx('弱电箱')}</span></button>
          </div>
        </>
      )}

      {mode === 'phone' && (
        <>
          <Tabs label={tx('手机在哪里')} value={spot} onChange={go} tabs={[{ id: 'same', label: tx('同一间屋') }, { id: 'wall', label: tx('隔一堵墙') }, { id: 'floor', label: tx('阁楼上') }]} />
          <WorldTitle kicker={tx(where[spot][0])} title={tx(where[spot][1])} text={tx(where[spot][2])} />
          <div ref={phone} className="wf-phone" data-experience-overlay="true" aria-hidden="true"><div><em data-band="low"><small>2.4G</small><Level n={low[0]} /><b>{low[1]}</b></em><em data-band="high"><small>5G</small><Level n={high[0]} /><b>{high[1]}</b></em></div></div>
          <div className="wf-race wk-glass" data-experience-overlay="true"><span>{tx('下载一部 4 GB 的电影')}</span><p data-band="low"><small>2.4G</small><b>{tx(took(low[1])[0])}{took(low[1])[1]}</b></p><p data-band="high"><small>5G</small><b>{tx(took(high[1])[0])}{took(high[1])[1]}</b></p>{seen.spread > 3 && <small>{tx('巴掌大的地方，最亮和最暗差')} {seen.spread >= 999 ? '1000+' : seen.spread} {tx('倍')}</small>}</div>
        </>
      )}

      {mode === 'oven' && (
        <>
          {watts < 1 ? <WorldTitle kicker={tx('微波炉和 Wi-Fi 是同一种颜色')} title={tx('亮一万倍，关在铁网后面')} text={tx('微波炉 1000 瓦，路由器 0.1 瓦，都是 2.4G 附近的光。门上的网眼只有 1.5 毫米，光的波长有 12 厘米，钻不出来。炉里亮的地方烤得最热，所以盘子要转。')} />
            : <WorldTitle kicker={tx('网眼变大了')} title={tx('光冲出来了')} text={tx('网眼越接近半个波长，漏得越多。真的炉门离这一步很远，开门的一瞬间它也会自动停。')} />}
          <div className="wf-leak wk-glass" data-experience-overlay="true"><span>{tx('漏出来的光')}</span><b>{watts < 0.095 ? watts.toFixed(2) : watts < 10 ? watts.toFixed(1) : Math.round(watts)} W</b><small>{watts < ROUTER_WATTS * 0.95 ? `${tx('路由器的')} ${fraction(watts / ROUTER_WATTS)}` : `${tx('路由器的')} ${amount(watts / ROUTER_WATTS)} ${tx('倍')}`}</small></div>
          <Transport label={tx('网眼大小')} value={hole} step={0.002} start={tx('真的门')} end={tx('大洞')} onChange={drill} readout={`${(holeAt(hole) * 1000).toFixed(holeAt(hole) < 0.01 ? 1 : 0)} mm`} note={tx('漏多少按公式估算，炉里的花纹为示意。')} />
        </>
      )}

      {!seen.ready && <p className="wf-wait" role="status">{tx(seen.failed ? '网络不太顺，正在重试' : '马上就好')}</p>}
      <ModeBar label={tx('选择玩什么')} value={mode} onChange={enter} modes={[{ id: 'eyes', label: tx('眼睛'), icon: EyeIcon }, { id: 'router', label: tx('路由器'), icon: WifiHigh }, { id: 'phone', label: tx('手机'), icon: DeviceMobile }, { id: 'oven', label: tx('微波炉'), icon: Oven }]} />
      <Hint>{tx(mode === 'router' ? '拖动路由器、鱼缸和镜子' : mode === 'phone' ? '拖动手机' : '拖动画面转一转 · 滚轮或双指放大')}</Hint>
    </WorldStage>
  )
}
const ROOM_NAMES = ['厨房', '客厅', '浴室', '小孩房', '卧室'] as const
const Level = ({ n }: { n: number }) => <s data-n={n}><i /><i /><i /><i /></s>
const round = (x: number) => Math.round(x * 100) / 100
/** The slider goes from the real door to holes half a wave wide, in equal ratios. */
const holeAt = (k: number) => REAL_HOLE * (0.06 / REAL_HOLE) ** k
const introTurn = (t: number) => { const q = Math.max(0, Math.min(1, (t - 0.32) / 0.68)); return q * q * (3 - 2 * q) }
/** Four thousand million bytes at this many megabits a second, of which about half gets through in practice. */
function took(rate: number): readonly [string, string] { if (rate < 1) return ['太弱', '']; const s = 32000 / (rate * 0.5); return ['', s < 90 ? `${Math.round(s)}″` : s < 5400 ? `${Math.floor(s / 60)}′${String(Math.round(s % 60)).padStart(2, '0')}″` : `${(s / 3600).toFixed(1)} h`] }
const fraction = (x: number) => `1/${Math.round(1 / x)}`
const amount = (x: number) => x < 10 ? x.toFixed(1) : `${Math.round(x / 10 ** Math.floor(Math.log10(x) - 1)) * 10 ** Math.floor(Math.log10(x) - 1)}`
