/**
 * The tiles, the animal on them, the knife, the dishes and the scale. The knife's column is the only thing
 * the visitor moves; what has left the wall, what lies in the dishes and what the scale says all follow from it,
 * so dragging back puts everything back.
 */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type Ref } from 'react'

import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { cuts, type CutId } from './cow-data'
import { GAP, layout, onPage, type Box, type Cow, type Place, type StepId } from './layout'
import { cutAt, isCut, KNIFE, LINES, meatIn, PIECES, PLATE, REGIONS, regionOf, TRIPE, type Region } from './regions'
import regionsUrl from './regions.png?url&no-inline'
import { openWall, type Wall } from './wall'
import { divisions, shareKg, SHARES, type Share } from './yield-model'

const FOLDER = '/assets/worlds/cow-anatomy/'
/** Proportions of the two rendered props. */
const BLADE = { w: .24, edge: .633, tip: .048 } as const
const FACE = { x: .5, y: .531, r: .273 } as const
const TOP_KG = 300, MEAT = shareKg().meat
const angle = (kg: number) => -135 + (kg / TOP_KG) * 270
const DIVISIONS = divisions()
const shareNames: Record<Share, string> = { offal: '内脏和头蹄', other: '水分和其他', hide: '皮', bone: '骨头', fat: '肥油', meat: '肉' }

export type TableHandle = { /** Draws the knife through by itself. */ cut: () => void; /** Puts the knife somewhere at once. */ set: (column: number) => void; column: () => number }

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))
const smooth = (from: number, to: number, value: number) => { const t = clamp((value - from) / (to - from)); return t * t * (3 - 2 * t) }
const glide = (t: number) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
const picture = (src: string) => { const image = new Image(); image.decoding = 'async'; image.src = src; return image.decode().then(() => image) }
/** One of the twelve plates on the sheet. */
const onSheet = (atlas: readonly [number, number]) => ({ backgroundPosition: `${atlas[0] / 3 * 100}% ${atlas[1] / 2 * 100}%` })

type Slab = { image: HTMLCanvasElement; x: number; y: number }
/** How much of a piece has reached its dish: it lies there before the scale has all of it. */
const landed = (at: number) => smooth(.8, 1, at)
/** Cuts the drawing of the muscles into the pieces, a little shadow included. */
function cutOut(muscle: HTMLImageElement, ids: Uint8ClampedArray, w: number, h: number) {
  return PIECES.map((piece): Slab | null => {
    if (!piece.of) return null
    const from = Math.floor(piece.x[0] / 2) - 1, wide = Math.ceil((piece.x[1] - piece.x[0]) / 2) + 3
    let top = h, end = 0
    const mask = new ImageData(wide, h)
    for (let y = 0; y < h; y++) for (let x = 0; x < wide; x++) if (ids[(y * w + x + from) * 4] === piece.id * 16) { mask.data[(y * wide + x) * 4 + 3] = 255; top = Math.min(top, y); end = Math.max(end, y) }
    const form = document.createElement('canvas'); form.width = wide; form.height = end - top + 1
    const pen = form.getContext('2d')!
    pen.putImageData(mask, 0, -top); pen.globalCompositeOperation = 'source-in'
    pen.drawImage(muscle, from / w * muscle.naturalWidth, top / h * muscle.naturalHeight, wide / w * muscle.naturalWidth, form.height / h * muscle.naturalHeight, 0, 0, wide, form.height)
    // The map reaches a little past the drawing: bare paper does not come along.
    const cut = pen.getImageData(0, 0, wide, form.height)
    for (let i = 0; i < cut.data.length; i += 4) { const paper = Math.min(cut.data[i], cut.data[i + 1], cut.data[i + 2]); if (paper > 232) cut.data[i + 3] *= Math.max(0, (248 - paper) / 16) }
    pen.putImageData(cut, 0, 0)
    const image = document.createElement('canvas'), pad = 14; image.width = wide + 2 * pad; image.height = form.height + 2 * pad
    const ink = image.getContext('2d')!
    ink.shadowColor = '#3d241055'; ink.shadowBlur = 9; ink.shadowOffsetY = 5; ink.drawImage(form, pad, pad)
    return { image, x: (from + wide / 2) * 2, y: (top + form.height / 2) * 2 }
  })
}

export function Table({ ref, step, start: opensAt, cut, onCut, share, onShare, onDone, onHold, reduced }: {
  ref: Ref<TableHandle>
  step: StepId
  /** Where the knife is when the page opens. */
  start: number
  /** The region picked out in the last two steps. */
  cut: CutId
  onCut: (id: CutId) => void
  share: Share | null
  onShare: (share: Share | null) => void
  /** The knife has reached the tail. */
  onDone: () => void
  onHold: () => void
  reduced: boolean
}) {
  const tx = useExperienceI18n(), { locale } = useI18n(), name = locale === 'en' ? 32 : 22
  const root = useRef<HTMLDivElement>(null), air = useRef<HTMLCanvasElement>(null), knife = useRef<HTMLDivElement>(null), hand = useRef<SVGGElement>(null), reading = useRef<HTMLElement>(null)
  const food = useRef<Array<HTMLElement | null>>([]), probe = useRef<HTMLElement>(null)
  const [box, setBox] = useState<Box | null>(null), [ready, setReady] = useState(false), [flat, setFlat] = useState(false), [held, setHeld] = useState(false), [column, setColumn] = useState<number>(opensAt)
  const place = box && layout(step, box)

  const measure = () => {
    const at = probe.current, stage = root.current
    if (!at || !stage) return
    const title = stage.closest('.wk')?.querySelector<HTMLElement>('.wk-title')
    const next: Box = { w: stage.clientWidth, h: stage.clientHeight, top: at.offsetTop, floor: at.offsetTop + at.offsetHeight, edge: at.offsetLeft, text: title ? title.offsetTop + title.offsetHeight : at.offsetTop, name }
    if (next.w && next.h) setBox(was => was && (Object.keys(next) as Array<keyof Box>).every(key => was[key] === next[key]) ? was : next)
  }
  useLayoutEffect(measure)
  useEffect(() => {
    const watch = new ResizeObserver(measure), title = root.current!.closest('.wk')?.querySelector('.wk-title')
    watch.observe(root.current!); if (title) watch.observe(title)
    return () => watch.disconnect()
  }, [])

  /** Everything the drawing loop needs, kept out of React. */
  const scene = useRef({
    step, place: null as Place | null, reduced, pick: -1, from: null as Cow | null, cow: null as Cow | null, since: 0,
    goal: opensAt, k: opensAt, auto: null as null | { from: number; since: number; ms: number }, done: opensAt >= KNIFE.end,
    share: 0, map: 0, gap: 0, fade: 0, away: PIECES.map(piece => +isCut(piece, opensAt)), gone: new Float32Array(16), turn: angle(0), swing: 0, wake: () => {}, said: '', seen: 0, page: '',
  })
  const now = scene.current
  now.reduced = reduced
  now.pick = step === 'share' ? (share ? SHARES.indexOf(share) : -1) : REGIONS.findIndex(region => region.id === cut) + 1
  useEffect(() => { scene.current.fade = Math.min(scene.current.fade, .35); scene.current.wake() }, [cut, share, reduced])
  useLayoutEffect(() => {
    if (!place) return
    const s = scene.current, page = `${box.w}/${box.h}`
    // A new step slides there; a page that changes its size is simply laid out again.
    s.from = !s.cow || s.page !== page || s.reduced ? null : s.cow; s.page = page; s.since = performance.now(); s.step = step; s.place = place
    s.wake()
  }, [step, box])

  const done = useRef(onDone); done.current = onDone
  useImperativeHandle(ref, () => ({
    cut() {
      const s = scene.current, left = KNIFE.end - s.goal
      if (s.reduced) { s.goal = s.k = KNIFE.end; s.auto = null } else s.auto = { from: s.goal, since: performance.now(), ms: 900 + 4600 * left / (KNIFE.end - KNIFE.start) }
      s.wake()
    },
    set(to) { const s = scene.current; s.auto = null; s.goal = s.k = to; s.done = to >= KNIFE.end; s.away = PIECES.map(piece => +isCut(piece, to)); s.wake() },
    column: () => Math.round(scene.current.goal),
  }), [])

  useEffect(() => {
    const stage = root.current!, sky = air.current!.getContext('2d')!, canvas = document.createElement('canvas'), s = scene.current
    let wall: Wall | null = null, frame = 0, last = 0, gone = false, pieces: Array<Slab | null> = [], size = '', half = false, start = 0
    canvas.className = 'ca-wall'; canvas.setAttribute('aria-hidden', 'true'); stage.insertBefore(canvas, stage.firstChild)
    const lost = (event: Event) => { event.preventDefault(); wall = null; if (!gone) setFlat(true) }
    canvas.addEventListener('webglcontextlost', lost)
    const large = stage.clientWidth * Math.min(2, devicePixelRatio) > 1300 ? '' : '-s'
    const plates = (['hide', 'muscle', 'bone'] as const).map(name => `${FOLDER}plate-${name}${large}-v1.webp`)
    void Promise.all([picture(regionsUrl), picture(plates[0])]).then(([ids, hide]) => {
      if (gone) return
      wall = openWall(canvas, ids)
      if (!wall) { setFlat(true); setReady(true); return }
      wall.load(0, hide); start = performance.now(); size = ''; setReady(true); s.wake()
      return Promise.all(plates.slice(1).map(picture)).then(([muscle, bone]) => {
        if (gone || !wall) return
        wall.load(1, muscle); wall.load(2, bone)
        const read = document.createElement('canvas'); read.width = ids.naturalWidth; read.height = ids.naturalHeight
        const pen = read.getContext('2d', { willReadFrequently: true })!; pen.drawImage(ids, 0, 0)
        const data = pen.getImageData(0, 0, read.width, read.height).data
        map.current = data
        pieces = cutOut(muscle, data, read.width, read.height); s.wake()
      })
    }).catch(() => { if (!gone) { setFlat(true); setReady(true) } })

    const draw = (time: number) => {
      frame = 0
      if (gone) return
      const { place } = s, dt = Math.min(.05, (time - (last || time)) / 1000); last = time
      if (!place) return
      const W = stage.clientWidth, H = stage.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (W * H)))
      if (size !== `${W}/${H}/${dpr}`) { size = `${W}/${H}/${dpr}`; wall?.resize(W, H, dpr); air.current!.width = Math.round(W * dpr); air.current!.height = Math.round(H * dpr) }
      // Where the animal is: a slow slide from one step's place to the next.
      const t = s.from ? clamp((time - s.since) / 1100) : 1, e = glide(t), to = place.cow, from = s.from ?? to
      const cow = s.cow = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e }
      if (t === 1) s.from = null
      // The knife.
      if (s.auto) { const at = clamp((time - s.auto.since) / s.auto.ms); s.goal = s.auto.from + (KNIFE.end - s.auto.from) * (at < .5 ? 2 * at * at : 1 - (-2 * at + 2) ** 2 / 2); if (at === 1) s.auto = null }
      s.k = s.reduced ? s.goal : s.k + (s.goal - s.k) * (1 - Math.exp(-dt * 16)); if (Math.abs(s.k - s.goal) < .5) s.k = s.goal
      const go = (key: 'share' | 'map' | 'fade' | 'gap', goal: number, seconds: number) => { const by = s.reduced ? 1 : dt / seconds; s[key] = s[key] < goal ? Math.min(goal, s[key] + by) : Math.max(goal, s[key] - by) }
      go('share', s.step === 'share' ? 1 : 0, .7); go('map', s.step === 'parts' || s.step === 'neck' ? 1 : 0, .7)
      go('gap', s.step === 'share' && s.share > .55 ? 1 : 0, 1.1); go('fade', s.step === 'share' ? (s.pick >= 0 ? .85 : 0) : 1, .45)
      let moving = s.from !== null || s.auto !== null || s.k !== s.goal || (s.share % 1) + (s.map % 1) + (s.gap % 1) > 0 || (wall !== null && time - start < 2600)
      // Every piece that lies wholly behind the knife goes to its dish, one after the other.
      sky.setTransform(dpr, 0, 0, dpr, 0, 0); sky.clearRect(0, 0, W, H)
      const dishes = s.step === 'cut' ? place.dishes : [], full = new Map<CutId, number>()
      let queue = 0, weighed = 0, flying = 0
      PIECES.forEach((piece, i) => {
        const goal = s.step === 'cut' ? +isCut(piece, s.k) : s.away[i] > 0 ? 1 : 0, was = s.away[i], by = s.reduced ? 1 : dt / .9
        const at = s.away[i] = (was < goal ? Math.min(goal, was + by) : Math.max(goal, was - by)) - (was === 0 && goal && !s.reduced ? .1 * queue++ : 0)
        s.gone[piece.id] = smooth(0, .08, at)
        if (at !== goal) { moving = true; flying++ }
        const there = landed(at), slab = pieces[i], dish = dishes[cuts.findIndex(cut => cut.id === piece.cut)]
        weighed += meatIn(piece) * there; full.set(piece.cut, Math.max(full.get(piece.cut) ?? 0, there))
        if (!slab || !dish || at <= 0 || at >= 1) return
        // It lifts, shrinks to the size of the dish on the way, and lies still on it before the slices take its place.
        const p = glide(clamp(at / .8)), [x0, y0] = onPage(cow, slab.x, slab.y), large = cow.w / 1000, small = place.dish * .7 / Math.max(slab.image.width, slab.image.height)
        const scale = large * (small / large) ** (1 - (1 - p) ** 1.6) * (1 + .05 * Math.sin(Math.PI * clamp(at * 3)))
        sky.globalAlpha = smooth(0, .06, at) * (1 - there)
        sky.save(); sky.translate(x0 + (dish[0] - x0) * p, y0 + (dish[1] - y0) * p ** 1.25); sky.rotate(Math.sin(Math.PI * p) * (i % 2 ? .07 : -.07)); sky.scale(scale, scale)
        sky.drawImage(slab.image, -slab.image.width / 2, -slab.image.height / 2); sky.restore(); sky.globalAlpha = 1
      })
      cuts.forEach((item, i) => { const node = food.current[i], shown = full.get(item.id) ?? 0; if (node) { node.style.opacity = String(shown); node.style.transform = `scale(${.86 + .14 * shown})` } })
      if (!s.done && !flying && s.k >= KNIFE.end - 6 && s.step === 'cut') { s.done = true; done.current() }
      // The scale weighs what lies in the dishes. Its hand is a weight on a spring.
      const kg = MEAT * weighed, aim = angle(kg)
      if (s.reduced) { s.turn = aim; s.swing = 0 } else { s.swing += ((aim - s.turn) * 120 - s.swing * 13) * dt; s.turn += s.swing * dt }
      if (Math.abs(aim - s.turn) + Math.abs(s.swing) > .05) moving = true
      hand.current?.setAttribute('transform', `rotate(${s.turn.toFixed(2)})`)
      const word = String(Math.round(kg)); if (reading.current && s.said !== word) { reading.current.textContent = word; s.said = word }
      if (Math.abs(s.seen - s.goal) >= 20 || (s.goal !== s.seen && !s.auto)) { s.seen = s.goal; setColumn(Math.round(s.goal)) }
      const blade = knife.current
      if (blade) { const high = cow.w * PLATE.h / PLATE.w, long = place.shape === 'tall' ? Math.max(high * 1.02, Math.min(high * 1.22, place.dishes.length ? (place.dishes[0][1] - place.dish / 2 - 4 - cow.y) / (1 - BLADE.tip) : Infinity)) : high * 1.04; blade.style.height = `${long}px`; blade.style.width = `${long * BLADE.w}px`; blade.style.transform = `translate(${cow.x + s.k / PLATE.w * cow.w - long * BLADE.w * BLADE.edge}px, ${cow.y - long * BLADE.tip}px)` }
      stage.style.setProperty('--ca-knife', String(clamp(s.k / PLATE.w)))
      // The lamp hangs a little loose and leans towards the knife.
      const sway = s.reduced ? 0 : time / 1000, still = place.shape === 'tall' ? .5 : .62
      const lamp = [W * (still + .035 * Math.sin(sway * .8)) * (1 - .4 * (s.step === 'cut' ? 1 : 0)) + (cow.x + s.k / PLATE.w * cow.w) * .4 * (s.step === 'cut' ? 1 : 0), H * (.1 + .012 * Math.sin(sway * 1.27))] as const
      const lit = s.reduced ? 1 : smooth(0, 500, time - start) * .5 + smooth(620, 1500, time - start) * .5
      half = !half
      if (wall && (moving || half || s.reduced)) wall.draw({ cow, knife: s.k, gone: s.gone, share: s.share, map: s.map, gap: glide(s.gap) * GAP, cuts: DIVISIONS, pick: s.pick, fade: s.fade, lamp, lit })
      if (!s.reduced || moving) s.wake()
    }
    s.wake = () => { if (!frame && !gone && !document.hidden) frame = requestAnimationFrame(draw) }
    const back = () => { last = 0; s.wake() }
    document.addEventListener('visibilitychange', back); s.wake()
    return () => { gone = true; cancelAnimationFrame(frame); s.wake = () => {}; document.removeEventListener('visibilitychange', back); canvas.removeEventListener('webglcontextlost', lost); wall?.close(); canvas.remove() }
  }, [])

  const map = useRef<Uint8ClampedArray | null>(null), drag = useRef<{ x: number; from: number; id: number } | null>(null)
  const put = (to: number) => { const s = scene.current; s.auto = null; s.goal = clamp(to, KNIFE.start, KNIFE.end); s.wake(); onHold() }
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (step !== 'cut' || event.button || (event.target as Element).closest('button, a')) return
    drag.current = { x: event.clientX, from: scene.current.goal, id: event.pointerId }; scene.current.auto = null; setHeld(true)
    event.currentTarget.setPointerCapture(event.pointerId)
    // The arrows work after a drag as well, but the ring is for those who came by keyboard.
    knife.current?.setAttribute('data-byhand', ''); knife.current?.focus({ preventScroll: true })
  }
  const move = (event: PointerEvent) => {
    const at = drag.current, { cow } = scene.current
    if (at?.id === event.pointerId && cow) put(at.from + (event.clientX - at.x) / cow.w * PLATE.w)
  }
  const up = (event: PointerEvent) => { if (drag.current?.id === event.pointerId) { drag.current = null; setHeld(false) } }
  /** In the map of cuts the animal itself can be tapped. */
  const tap = (event: MouseEvent<HTMLDivElement>) => {
    const { cow } = scene.current, data = map.current
    if (step !== 'parts' || !cow || !data || (event.target as Element).closest('button, a')) return
    const at = root.current!.getBoundingClientRect(), x = (event.clientX - at.left - cow.x) / cow.w * PLATE.w, y = (event.clientY - at.top - cow.y) / cow.w * PLATE.w
    if (x < 0 || y < 0 || x >= PLATE.w || y >= PLATE.h) return
    const id = cutAt(data[(Math.floor(y / 2) * 1000 + Math.floor(x / 2)) * 4])
    if (id) onCut(id)
  }
  const keys = (event: KeyboardEvent) => {
    knife.current?.removeAttribute('data-byhand')
    const by = { ArrowRight: 45, ArrowUp: 45, ArrowLeft: -45, ArrowDown: -45, PageUp: 200, PageDown: -200 }[event.key], goal = scene.current.goal
    if (by) put(goal + by); else if (event.key === 'Home') put(KNIFE.start); else if (event.key === 'End') put(KNIFE.end); else return
    event.preventDefault()
  }

  const { shape = 'wide', cow = { x: 0, y: 0, w: 0 }, dial = null, dish = 0, dishes = [], plate = null } = place ?? {}
  const unit = cow.w / PLATE.w, tall = shape === 'tall', aside = (region: Region) => (shape === 'low' && region.small) || region.beside
  const labels = step === 'parts' && place
  const percent = Math.round(clamp((column - KNIFE.start) / (KNIFE.end - KNIFE.start)) * 100)
  return (
    <div ref={root} className="ca-world" data-step={step} data-shape={shape} data-latin={locale === 'en' || undefined} data-ready={ready || undefined} data-flat={flat || undefined} data-held={held || undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={tap}>
      <i ref={probe} className="ca-probe" aria-hidden="true" />
      {flat && <div className="ca-flat" aria-hidden="true" style={{ left: cow.x, top: cow.y, width: cow.w }}><img src={`${FOLDER}plate-muscle-s-v1.webp`} alt="" /><img src={`${FOLDER}plate-hide-s-v1.webp`} alt="" /></div>}
      {/* The lines between the cuts, printed on the animal. */}
      <svg className="ca-lines" aria-hidden="true" viewBox={`0 0 ${PLATE.w} ${PLATE.h}`} style={{ left: cow.x, top: cow.y, width: cow.w }}>
        {LINES.map(line => <path key={line} d={line} />)}
        <ellipse cx={TRIPE.x} cy={TRIPE.y} rx={TRIPE.rx} ry={TRIPE.ry} transform={`rotate(${TRIPE.turn} ${TRIPE.x} ${TRIPE.y})`} />
        {!tall && REGIONS.map(region => { const to = aside(region); return to && <path key={region.id} className="is-leader" d={`M${region.at.join(' ')}L${to.join(' ')}`} /> })}
      </svg>
      <canvas ref={air} className="ca-air" aria-hidden="true" />
      <div className="ca-dishes" aria-hidden="true">
        {cuts.map((item, i) => {
          const at = dishes[i] ?? [0, 0]
          return (
            <i key={item.id} className="ca-dish" data-on={dishes.length > 0 || undefined} data-picked={(labels && item.id === cut) || undefined} style={{ width: dish, height: dish, left: at[0] - dish / 2, top: at[1] - dish / 2 }}>
              <b style={onSheet([3, 2])} /><b ref={node => { food.current[i] = node }} style={onSheet(item.atlas)} />
            </i>
          )
        })}
      </div>
      {dial && (
        <div className="ca-dial" data-small={dial.s < 190 || undefined} style={{ left: dial.x, top: dial.y, width: dial.s, height: dial.s, '--s': `${dial.s}px` } as CSSProperties} role="img" aria-label={tx('称肉的秤')}>
          <img src={`${FOLDER}dial-v1.webp`} alt="" draggable={false} />
          <svg viewBox="-100 -100 200 200" aria-hidden="true" style={{ left: `${(FACE.x - FACE.r) * 100}%`, top: `${(FACE.y - FACE.r) * 100}%`, width: `${FACE.r * 200}%` }}>
            {Array.from({ length: 31 }, (_, i) => <path key={i} className={i % 5 ? '' : 'is-long'} d={`M0 ${i % 5 ? -84 : -78}V-91`} transform={`rotate(${angle(i * 10)})`} />)}
            {dial.s >= 190 && Array.from({ length: 7 }, (_, i) => { const a = angle(i * 50) * Math.PI / 180; return <text key={i} x={Math.sin(a) * 63} y={-Math.cos(a) * 63 + 4.4}>{i * 50}</text> })}
            <g ref={hand} className="ca-hand"><path d="M-2.6 20L-1.1 -74H1.1L2.6 20Z" /><circle r="6.5" /></g>
          </svg>
          <p><strong><span ref={reading as Ref<HTMLSpanElement>}>0</span></strong> <small>{tx('公斤肉')}</small></p>
        </div>
      )}
      <div ref={knife} className="ca-knife" role="slider" tabIndex={step === 'cut' ? 0 : -1} aria-hidden={step !== 'cut' || undefined} aria-label={tx('刀，从头推到尾')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent}%`} onKeyDown={keys} onBlur={event => event.currentTarget.removeAttribute('data-byhand')}>
        <img src={`${FOLDER}knife-v1.webp`} alt="" draggable={false} />
        <span className="ca-grip" aria-hidden="true"><svg viewBox="0 0 52 20"><path d="M12 3L5 10l7 7M40 3l7 7-7 7" /></svg></span>
      </div>
      {/* The six parts by weight. */}
      {step === 'share' && place && (
        <div className="ca-shares">
          {SHARES.map((name, i) => {
            const from = i ? DIVISIONS[i] : 30, to = i === SHARES.length - 1 ? 1965 : DIVISIONS[i + 1], x = cow.x + (from + GAP * i) * unit, meat = name === 'meat'
            return (
              <button key={name} type="button" className="ca-share" data-part={name} aria-pressed={share === name} style={{ left: x - GAP * unit / 2, width: (to - from + GAP) * unit, top: cow.y - 60, height: cow.w * PLATE.h / PLATE.w + 70 }} onClick={() => onShare(share === name ? null : name)}>
                <span>{tx(shareNames[name])}{meat && <strong>{MEAT}<small> {tx('公斤')}</small></strong>}</span>
              </button>
            )
          })}
        </div>
      )}
      {/* Names: on the animal where there is room, under the dishes on phones. */}
      <div className="ca-regions" role="group" aria-label={tx('牛身上的部位')} data-on={!!labels || undefined}>
        {cuts.map((item, i) => {
          const region = regionOf(item.id), at = tall ? dishes[i] ?? [0, 0] : onPage(cow, ...(aside(region) ?? region.at))
          return <button key={item.id} type="button" className="ca-region" tabIndex={labels ? 0 : -1} aria-pressed={item.id === cut} style={tall ? { left: at[0] - dish / 2 - 3, top: at[1] - dish / 2 - 3, width: dish + 6, height: dish + name + 6 } : { left: at[0], top: at[1] }} onClick={() => onCut(item.id)}><span>{tx(item.label)}</span></button>
        })}
      </div>
      {plate && <i className="ca-dish ca-plate" data-on="true" aria-hidden="true" style={{ width: plate.s, height: plate.s, left: plate.x, top: plate.y }}><b style={onSheet(cuts.find(item => item.id === cut)!.atlas)} /></i>}
    </div>
  )
}
