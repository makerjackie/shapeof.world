import './styles/ink-landscape.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowCounterClockwise, DownloadSimple, Drop, Info, Mountains, PaintBrush, Stamp, Wind } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption } from '~/lib/share-state'
import { worldPrefersReducedMotion } from '~/lib/world-motion'

import brushClean from './art/brush-clean.webp?url'
import brushInk from './art/brush.webp?url'
import cloudyMountains from './art/cloudy-mountains.webp?url'
import { makeSheet, TICK, type Sheet } from './ink'
import { drawSeal } from './seal'
import { boat, birds, isTall, kindOf, lookOf, mountain, opening, packDeed, pine, ridgeOf, ridgePiece, rock, stroke, unitOf, unpackDeed, type Deed, type Kind, type Pt } from './shanshui'

const WORLD_ID = 'ink-landscape'
const STEPS = ['look', 'wet', 'dry', 'mist', 'old', 'own'] as const
type StepId = (typeof STEPS)[number]
type Chapter = 'look' | 'water' | 'blank' | 'own'
const WET = .95, DRY = .05

/** A link carries this many strokes of the visitor's picture, one letter each. */
const SHARED = 'abcdefghijkl'
/** Where the point of the brush is in its picture, as a share of the side. */
const TIP = { x: .1519, y: .8926 }
type Live = Deed & { kind: Kind | null; laid: number; pointer: number }

export function InkLandscape({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), canvas = useRef<HTMLCanvasElement>(null), incoming = useIncomingShareState()
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'look'))
  const [done, setDone] = useState(false), [water, setWater] = useState(WET), [why, setWhy] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading'), [count, setCount] = useState(() => [...SHARED].filter(key => unpackDeed(incoming[key])).length)
  const brush = useRef<HTMLDivElement>(null)
  const deeds = useRef<Deed[] | null>(null)
  deeds.current ??= [...SHARED].map(key => unpackDeed(incoming[key])).filter(deed => deed !== null)
  const now = useRef({ step, water }); now.current = { step, water }
  const act = useRef<{ enter: (step: StepId, fresh?: boolean) => void; show: () => void; undo: () => void; seal: () => void; picture: () => string | null } | null>(null)

  useEffect(() => { controls.completeOnboarding() }, [controls])
  useShareableState({ state: { step, ...(step === 'own' ? Object.fromEntries((deeds.current ?? []).slice(-SHARED.length).map((deed, i) => [SHARED[i], packDeed(deed)])) : {}) } })
  useShareCapture(useCallback(() => act.current?.picture() ?? null, []))

  const go = useCallback((next: StepId) => { setDone(false); setWhy(false); setStep(next); setWater(next === 'dry' ? DRY : next === 'own' ? .4 : WET); act.current?.enter(next) }, [])
  const show = useCallback(() => { act.current?.show(); setDone(true) }, [])

  useEffect(() => {
    const node = canvas.current
    if (!node) return
    const touch = matchMedia('(pointer: coarse)').matches, still = worldPrefersReducedMotion() || new URLSearchParams(location.search).has('capture')
    let sheet: Sheet | null = null, size = { width: 1, height: 1 }, raf = 0, last = performance.now(), debt = 0
    let sealAt: Pt | null = null, live: Live | null = null, wiping: { id: number; at: Pt; far: number } | null = null
    /** A stroke the page paints by itself, through the same code as a finger. */
    let ghost: { path: Pt[]; at: number; pace: number } | null = null
    /** The brush lies over the paper: where it is, where the mouse is, and whether anyone has painted yet. */
    let hand: Pt | null = null, hover: Pt | null = null, idle = 0, touched = false, shownBrush = -1

    const measure = () => { const box = node.getBoundingClientRect(); return { width: Math.max(1, Math.round(box.width)), height: Math.max(1, Math.round(box.height)) } }
    const px = (p: Pt): Pt => ({ x: p.x * size.width, y: p.y * size.height })
    const unpx = (p: Pt): Pt => ({ x: p.x / size.width, y: p.y / size.height })
    const seedOf = () => 1 + Math.floor(Math.random() * 1294)

    /** Where the page's own stroke goes; the waiting brush shows the same way. */
    const way = (id: StepId): Pt[] | null => {
      const tall = isTall(size), on = (...points: [number, number][]) => points.map(([x, y]) => ({ x: x * size.width, y: y * size.height }))
      if (id === 'wet') return tall ? on([.08, .5], [.5, .49], [.92, .5]) : on([.36, .47], [.62, .45], [.92, .46])
      if (id === 'dry') return tall ? on([.2, .69], [.65, .64], [1.02, .62]) : on([.46, .72], [.7, .62], [1.02, .58])
      if (id === 'mist') return tall ? on([.06, .67], [.5, .64], [.95, .67]) : on([.36, .67], [.64, .64], [.95, .67])
      return null
    }
    const deedMarks = (deed: Deed, kind = kindOf(deed.path.map(px), size)) => {
      const u = unitOf(size), path = deed.path.map(px), first = path[0], end = path[path.length - 1]
      if (kind === 'mountain') return mountain(path, deed.water, u, deed.seed, 0)
      if (kind === 'birds') return birds(first.x, first.y, 13 * u, deed.water, deed.seed, 0)
      if (kind === 'boat') return boat(first.x, first.y, 105 * u, Math.min(.5, deed.water), deed.seed, 0, first.x > size.width / 2 ? -1 : 1)
      const low = first.y > end.y ? first : end, top = first.y > end.y ? end : first
      return pine(low.x, low.y, Math.max(90 * u, low.y - top.y), deed.water, deed.seed, 0, (top.x - low.x) / Math.max(1, low.y - top.y) || .3)
    }
    const setup = (id: StepId) => {
      if (!sheet) return
      const u = unitOf(size), { width: w, height: h } = size, tall = isTall(size)
      sheet.clear(); live = null; ghost = null; wiping = null; touched = false; idle = 0
      if (id === 'look') { sheet.lay(opening(size)); sheet.skip(still ? 12 : 1.6) }
      if (id === 'dry') { sheet.lay(mountain([{ x: w * (tall ? .1 : .34), y: h * (tall ? .47 : .42) }, { x: w * (tall ? .9 : .86), y: h * (tall ? .46 : .4) }], WET, u, 14, 0)); sheet.skip(4) }
      if (id === 'mist') { sheet.lay(mountain([{ x: w * (tall ? .08 : .38), y: h * .74 }, { x: w * (tall ? .5 : .62), y: h * (tall ? .5 : .38) }, { x: w * (tall ? .92 : .9), y: h * .74 }], .34, u, 31, 0, 1100, h * .46, h * .77)); sheet.skip(still ? 7 : 5) }
      if (id === 'own') { for (const deed of deeds.current ?? []) { sheet.lay(deedMarks(deed)); sheet.skip(4) } if (sealAt) sheet.seal(sealAt.x * w, sealAt.y * h, 62 * u) }
    }
    const build = () => {
      size = measure(); sheet?.dispose(); sheet = makeSheet(node, size, null, touch)
      if (!sheet) { setStatus('failed'); return }
      setup(now.current.step); setStatus('ready')
    }

    const press = (p: Pt, pointer: number) => {
      const id = now.current.step
      if (id === 'look' || id === 'old') return
      if (id === 'mist') { wiping = { id: pointer, at: p, far: 0 }; return }
      live = { path: [unpx(p)], water: now.current.water, seed: seedOf(), kind: id === 'own' ? null : 'mountain', laid: 1, pointer }
    }
    const drag = (p: Pt) => {
      if (!sheet) return
      const u = unitOf(size)
      if (wiping) {
        const d = Math.hypot(p.x - wiping.at.x, p.y - wiping.at.y)
        if (d < 1) return
        sheet.rinse(wiping.at, p, 62 * u); wiping.far += d; wiping.at = p
        if (wiping.far > size.width * .16) setDone(true)
        return
      }
      if (!live) return
      const before = px(live.path[live.path.length - 1])
      if (Math.hypot(p.x - before.x, p.y - before.y) < 1.5) return
      live.path.push(unpx(p))
      const path = live.path.map(px)
      if (!live.kind && Math.hypot(p.x - path[0].x, p.y - path[0].y) > 26) live.kind = kindOf(path, size)
      if (live.kind === 'mountain') {
        const ridge = ridgeOf(path, live.water, u, live.seed, false), depth = lookOf(live.water).depth * u
        for (; live.laid < ridge.length; live.laid++) sheet.lay(ridgePiece(ridge[live.laid - 1], ridge[live.laid], live.water, depth, u, live.seed, 0))
      } else if (live.kind === 'pine') sheet.lay({ dabs: stroke(path.slice(-2), () => 1.4 * u, { ink: lookOf(live.water).ink * .5, water: .1, dry: .4, seed: live.seed, at: 0, pace: 1e6 }), falls: [] })
    }
    const release = () => {
      wiping = null
      const it = live; live = null
      if (!it || !sheet) return
      const u = unitOf(size), path = it.path.map(px), kind = it.kind ?? kindOf(path, size)
      if (now.current.step !== 'own' && Math.abs(path[path.length - 1].x - path[0].x) < size.width * .1) return
      if (kind === 'mountain') {
        const ridge = ridgeOf(path, it.water, u, it.seed), depth = lookOf(it.water).depth * u
        for (let i = Math.max(1, it.laid); i < ridge.length; i++) sheet.lay(ridgePiece(ridge[i - 1], ridge[i], it.water, depth, u, it.seed, (i - it.laid) * .012))
        sheet.lay(rock(ridge, it.water, depth, u, it.seed, .1, 1.7))
      } else sheet.lay(deedMarks(it, kind))
      if (now.current.step === 'own') { const list = deeds.current ??= []; list.push({ path: it.path, water: it.water, seed: it.seed }); setCount(list.length) }
      setDone(true)
    }

    act.current = {
      enter: id => setup(id),
      show: () => { const path = way(now.current.step); if (path) ghost = { path, at: 0, pace: 850 * unitOf(size) } },
      undo: () => { deeds.current?.pop(); setCount(deeds.current?.length ?? 0); setup('own') },
      seal: () => { const p = { x: .9, y: .7 }; sealAt = p; sheet?.setStamp(drawSeal()); sheet?.seal(p.x * size.width, p.y * size.height, 62 * unitOf(size)) },
      picture: () => { if (!sheet) return null; sheet.draw(); return node.toDataURL('image/jpeg', .94) },
    }

    const along = (path: Pt[], far: number) => { let left = far; for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], d = Math.hypot(b.x - a.x, b.y - a.y); if (left <= d) return { x: a.x + (b.x - a.x) * left / d, y: a.y + (b.y - a.y) * left / d }; left -= d } return null }
    const carry = (dt: number) => {
      const node = brush.current
      if (!node) return
      const id = now.current.step, path = way(id), down = !!(live || wiping)
      let at = down ? hand : hover, seen = at ? 1 : 0
      if (!at && path && !touched) {
        // Nobody has painted: the brush goes over the way by itself, without touching the paper.
        idle += dt; const all = path.reduce((sum, p, i) => i ? sum + Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) : 0, 0), k = worldPrefersReducedMotion() ? 0 : Math.min(1, (idle % 4.4) / 2.6)
        at = along(path, all * k * k * (3 - 2 * k) * .999); seen = worldPrefersReducedMotion() ? 1 : Math.min(1, (idle % 4.4) / .4, Math.max(0, 4.1 - idle % 4.4) / .5)
      }
      if (id === 'look' || id === 'old') seen = 0
      if (at) { const side = 300 * Math.pow(unitOf(size), .7), up = down ? 0 : 7; node.style.width = node.style.height = `${side}px`; node.style.transform = `translate3d(${at.x - TIP.x * side + up}px, ${at.y - TIP.y * side - up}px, 0)` }
      if (seen !== shownBrush) { node.style.opacity = String(seen); shownBrush = seen }
    }
    const frame = (time: number) => {
      raf = requestAnimationFrame(frame)
      if (!sheet) return
      const dt = Math.min(.05, Math.max(0, (time - last) / 1000)); last = time
      if (ghost) {
        if (ghost.at === 0) press(ghost.path[0], -1)
        ghost.at += dt * ghost.pace
        const p = along(ghost.path, ghost.at)
        if (p) { drag(p); hand = p } else { ghost = null; release() }
      }
      carry(dt)
      if (sheet.still) return
      debt = Math.min(debt + dt, .05)
      while (debt >= TICK) { sheet.tick(); debt -= TICK }
      sheet.draw()
    }
    const spot = (e: PointerEvent): Pt => { const box = node.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top } }
    const down = (e: PointerEvent) => { if (!e.isPrimary || e.button) return; ghost = null; live = null; touched = true; hand = spot(e); node.setPointerCapture?.(e.pointerId); press(hand, e.pointerId) }
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') hover = spot(e); if (e.pointerId !== (live?.pointer ?? wiping?.id)) return; hand = spot(e); for (const one of e.getCoalescedEvents?.() ?? [e]) drag(spot(one)) }
    const leave = () => { hover = null }
    const up = (e: PointerEvent) => { if (e.pointerId === (live?.pointer ?? wiping?.id)) release() }
    node.addEventListener('pointerdown', down); node.addEventListener('pointermove', move); node.addEventListener('pointerleave', leave); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true)
    build(); raf = requestAnimationFrame(frame)
    let wait = 0
    const observer = new ResizeObserver(() => { const box = measure(); if (Math.abs(box.width - size.width) < 2 && Math.abs(box.height - size.height) < size.height * .16) return; clearTimeout(wait); wait = window.setTimeout(build, 180) })
    observer.observe(node)
    return () => { cancelAnimationFrame(raf); clearTimeout(wait); observer.disconnect(); node.removeEventListener('pointerdown', down); node.removeEventListener('pointermove', move); node.removeEventListener('pointerleave', leave); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); sheet?.dispose(); act.current = null }
  }, [])

  const save = () => { const url = act.current?.picture(); if (!url) return; const a = document.createElement('a'); a.href = url; a.download = 'shapeof-world-ink.jpg'; a.click() }

  const words: Record<StepId, [string, string]> = {
    look: [tx('山有多远，水说了算'), tx('一支笔，一碟墨。远山和近石，差的只是笔里的水。')],
    wet: done ? [tx('山退到了远处'), tx('水带着墨往外跑，边化开了，颜色也淡了。')] : [tx('多蘸点水'), tx('在纸上横着划一道。')],
    dry: done ? [tx('山到了眼前'), tx('墨跑不动，笔毛蹭到哪里就停在哪里，留下一道道干痕。')] : [tx('这回少蘸水'), tx('还是横着划一道，画低一点。')],
    mist: done ? [tx('山腰一白，山就高了'), tx('这片云没有用墨，它就是纸。九百多年前的画家郭熙写过：“烟霞锁其腰，则高矣。”')] : [tx('画满了，反而矮'), tx('蘸清水，在山腰横着抹一道。')],
    old: [tx('八百多年前的《云山图》'), tx('远山是湿墨，近树才用浓墨。云和水，是留出来的纸。')],
    own: [tx('你来画一张'), tx('横着划是山，竖着划是松。轻点一下，上面飞鸟，下面来船。')],
  }
  const chapters = [
    { id: 'look' as const, label: tx('看画'), icon: Mountains }, { id: 'water' as const, label: tx('蘸水'), icon: Drop },
    { id: 'blank' as const, label: tx('留白'), icon: Wind }, { id: 'own' as const, label: tx('你来画'), icon: PaintBrush },
  ]
  const chapterOf: Record<StepId, Chapter> = { look: 'look', wet: 'water', dry: 'water', mist: 'blank', old: 'blank', own: 'own' }
  const titles: Record<StepId, string> = { look: tx('山有多远，水说了算'), wet: tx('多蘸点水'), dry: tx('这回少蘸水'), mist: tx('画满了，反而矮'), old: tx('八百多年前的《云山图》'), own: tx('你来画一张') }
  const steps: Step<Chapter>[] = STEPS.map(id => ({ id, chapter: chapterOf[id], title: titles[id], enter: () => go(id), seconds: 9, ...(id === 'wet' || id === 'dry' || id === 'mist' ? { show } : {}) }))

  return (
    <WorldStage id={WORLD_ID} label={tx('一张宣纸')} controls={controls} shade="none">
      <div className={`ink-paper${status === 'ready' ? ' is-ready' : ''}`} data-step={step}>
        <canvas ref={canvas} aria-label={tx('一张湿润的宣纸，用手指或鼠标在上面作画。')} />
        <div ref={brush} className="ink-brush" data-clean={step === 'mist' || undefined} aria-hidden="true"><img src={brushInk} alt="" /><img src={brushClean} alt="" /></div>
      </div>
      {step === 'old' && (
        <figure className="ink-old">
          <div>
            <img src={cloudyMountains} width={1800} height={861} alt={tx('米友仁《云山图》：湿墨画的远山，山脚化进云里，前面几丛深色的树。')} />
            <span style={{ left: '71%', top: '13%' }}>{tx('湿墨')}</span>
            <span style={{ left: '56%', top: '61%' }}>{tx('浓墨')}</span>
            <span style={{ left: '34%', top: '47%' }}>{tx('没有墨')}</span>
          </div>
          <figcaption>{tx('米友仁《云山图》，1200 年以前，纸本。')}<a href="https://www.metmuseum.org/art/collection/search/40007" target="_blank" rel="noreferrer">{tx('大都会艺术博物馆')}</a></figcaption>
        </figure>
      )}
      {status === 'failed' && <p className="ink-fallback" role="note">{tx('这台设备打不开 WebGL，墨洇不开。')}</p>}
      <WorldTitle key={step + String(done && step !== 'own')} opening={step === 'look'} title={words[step][0]} text={words[step][1]}>
        {step === 'own' && <>
          <Action outline icon={Stamp} onClick={() => act.current?.seal()}>{tx('盖章')}</Action>
          <Action outline icon={DownloadSimple} onClick={save}>{tx('存成图')}</Action>
          {count > 0 && <Action outline icon={ArrowCounterClockwise} onClick={() => act.current?.undo()}>{tx('撤销')}</Action>}
        </>}
      </WorldTitle>
      {(step === 'wet' || step === 'dry' || step === 'own') && <Transport label={tx('笔里的水')} value={water} onChange={setWater} start={tx('水少')} end={tx('水多')} />}
      <Tools>
        <Tool icon={Info} label={tx('水怎么把山推远')} pressed={why} onClick={() => setWhy(true)} />
        <Tool icon={ArrowClockwise} label={tx('换一张纸')} onClick={() => go(step)} />
      </Tools>
      <StepBar world={WORLD_ID} label={tx('选择看哪里')} chapters={chapters} steps={steps} now={step} shown={done} />
      {why && <Explain title={tx('水怎么把山推远')} closeLabel={tx('关闭')} onClose={() => setWhy(false)}>
        <p>{tx('墨是烟灰和胶做的，磨进水里，烟灰就浮在水中。生宣没有上矾，像一张细密的灯芯，水一落下就顺着纤维往外走，也把烟灰带走。')}</p>
        <p>{tx('水多，墨走得远，也被冲得淡，边界是软的。空气会让远山也变淡、变软，所以湿墨看着就远。')}</p>
        <p>{tx('水少，墨来不及走就干了。笔毛分了叉，中间露出纸的白，叫“飞白”。一道道干笔擦出石头的纹路，叫“皴”。看得清纹路的山，自然就近。')}</p>
        <p>{tx('郭熙把这叫“远山无皴，远水无波，远人无目”：不是没有，是太远，看不见。')}</p>
        <p>{tx('纸上的洇墨是实时算的：水在纤维里扩散，纸越干水走得越慢，墨跟着水走，水干了就留下。山的轮廓跟着你的手，山石、松针和小船由程序按古画的笔法补上。真画画时，干笔更常用上过矾的熟纸，云也多半是一开始就留出来的。')}</p>
        <small>
          <a href="https://zh.wikisource.org/wiki/%E6%9E%97%E6%B3%89%E9%AB%98%E8%87%B4%E9%9B%86" target="_blank" rel="noreferrer">{tx('郭熙《林泉高致》')}</a>{' · '}
          <a href="https://education.asianart.org/wp-content/uploads/sites/6/2019/09/Brushstrokes.pdf" target="_blank" rel="noreferrer">{tx('旧金山亚洲艺术博物馆：中国画的笔法')}</a>{' · '}
          <a href="https://grail.cs.washington.edu/projects/watercolor/paper_small.pdf" target="_blank" rel="noreferrer">Curtis et al., Computer-Generated Watercolor (1997)</a>
        </small>
      </Explain>}
    </WorldStage>
  )
}
