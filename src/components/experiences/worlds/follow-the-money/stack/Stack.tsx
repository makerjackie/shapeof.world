import { useEffect, useRef, useState } from 'react'
import { Transport, WorldTitle } from '~/components/experiences/world-kit'
import { cancelWorldFrame, requestWorldFrame } from '~/lib/world-playback'
import { NOTE_INK, rgba } from '../art/palette'
import { formatLength, formatMoney, lifetimeSpend, MOON_DISTANCE_KM, PROFILES, stackHeight, type Locale } from '../money-model'
import type { Land } from '../split'
import { drawGlobe, drawMountain, drawPerson, drawStation, drawTower } from './figures'

const INK = '#4a2f1c', PAPER = '#f6ecd8'
const SERIF = '"Songti SC", "Noto Serif SC", Georgia, serif', SANS = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
const MOON = MOON_DISTANCE_KM * 1e3
/** Height of the picture in metres, from beside a table to past the Moon. */
const NEAR = Math.log(3.7), FAR = Math.log(4.9e8)

/** Off the main road: one lifetime of spending as a pile of notes, then a year of GDP, measured on the same roll of bill paper. */
export function Stack({ land, locale, reduced }: { land: Land; locale: Locale; reduced: boolean }) {
  const line = (zh: string, en: string) => (locale === 'zh' ? zh : en), profile = PROFILES[land], life = lifetimeSpend(profile), gdp = profile.gdp
  const canvas = useRef<HTMLCanvasElement>(null), zoom = useRef({ now: 0, want: 0 }), [shown, show] = useState(0), [flying, fly] = useState(false)
  const flight = useRef(flying); flight.current = flying
  const data = useRef({ land, locale, reduced }); data.current = { land, locale, reduced }
  const move = (to: number) => { zoom.current.want = clamp(to); show(clamp(to)) }

  useEffect(() => {
    const el = canvas.current, c = el?.getContext('2d')
    if (!el || !c) return
    let frame = 0, last = 0, start = 0, told = 0
    const lifeH = stackHeight(life), gdpH = stackHeight(gdp)
    const draw = (now: number) => {
      frame = requestWorldFrame(draw)
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; start ||= now
      const z = zoom.current
      if (flight.current) { z.want = clamp(z.want + dt / 9); if (now - told > 90) { told = now; show(z.want) } if (z.want >= 1) fly(false) }
      z.now = data.current.reduced ? z.want : z.now + (z.want - z.now) * (1 - Math.exp(-dt * 7))
      const box = el.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = box.width, h = box.height
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      const view = Math.exp(NEAR + (FAR - NEAR) * z.now), low = h <= 510 && w > h, narrow = !low && (w <= 720 || w / h < .9)
      // A roll of bill paper on the table: the roll at the top, the paper running down out of sight.
      const l = narrow ? w * .05 : w * .42, r = narrow ? w * .95 : w * .94, roll = narrow ? h * .315 : low ? 62 : 92, thick = narrow ? 34 : low ? 24 : 48
      c.clearRect(0, 0, w, h); c.save(); c.shadowColor = 'rgba(30, 12, 2, .55)'; c.shadowBlur = 26 * dpr; c.shadowOffsetX = 10 * dpr; c.shadowOffsetY = 10 * dpr
      const paper = c.createLinearGradient(l, 0, r, 0); paper.addColorStop(0, '#fdf7ea'); paper.addColorStop(.6, PAPER); paper.addColorStop(1, '#eddfc3'); c.fillStyle = paper; c.fillRect(l, roll + thick / 2, r - l, h)
      const curl = c.createLinearGradient(0, roll, 0, roll + thick); curl.addColorStop(0, '#e2d0ab'); curl.addColorStop(.3, '#fffaf0'); curl.addColorStop(.62, '#efe1c4'); curl.addColorStop(1, '#bfa67a'); c.fillStyle = curl; c.fillRect(l - 7, roll, r - l + 14, thick); c.restore()
      const under = c.createLinearGradient(0, roll + thick, 0, roll + thick + 22); under.addColorStop(0, 'rgba(90, 55, 20, .34)'); under.addColorStop(1, 'rgba(90, 55, 20, 0)'); c.fillStyle = under; c.fillRect(l, roll + thick, r - l, 22)
      const top = roll + thick + (low ? 22 : 40), ground = h - (narrow ? 196 : low ? 118 : 216), s = (ground - top) / view, x = l + (r - l) * (narrow ? .38 : .36), py = (m: number) => ground - m * s
      c.save(); c.beginPath(); c.rect(l, roll + thick, r - l, h); c.clip()
      // The rule along the paper's edge: its marks are always a round number of metres.
      const step = 10 ** Math.floor(Math.log10(view / 3.2)), left = l + (narrow ? 62 : 76)
      c.strokeStyle = rgba(INK, .28); c.fillStyle = rgba(INK, .7); c.lineWidth = 1; c.font = `12px ${SANS}`; c.textAlign = 'right'; c.textBaseline = 'middle'
      c.beginPath(); c.moveTo(left, top - 14); c.lineTo(left, ground)
      for (let k = 0; k * step / 5 <= view * 1.02; k++) { const y = py(k * step / 5), big = k % 5 === 0; c.moveTo(left, y); c.lineTo(left + (big ? 14 : 7), y) }
      c.stroke()
      for (let k = 1; k * step <= view * 1.02; k++) if (Math.floor(view / step) < 7 || k % 2 === 0) c.fillText(formatLength(k * step, data.current.locale), left - 8, py(k * step))
      const seen = (m: number) => { const r = m / view; return smooth((r - .012) / .06) * (1 - smooth((r - 1.05) / .12)) }
      const label = (text: string, lx: number, ly: number, a: number, strong = false) => { if (a < .03) return; c.save(); c.globalAlpha = a; c.textAlign = 'left'; c.font = strong ? `700 ${narrow ? 17 : 20}px ${SERIF}` : `13px ${SANS}`; c.fillStyle = strong ? NOTE_INK[data.current.land].ink : rgba(INK, .86); c.fillText(text, lx, ly); c.restore() }
      const gap = narrow ? .17 : .085, zh = data.current.locale === 'zh', name = (a: string, b: string, m: number) => `${zh ? a : b} ${formatLength(m, data.current.locale)}`
      // Ground, or the whole Earth.
      const earth = 6371e3 * s
      if (earth < 4e5) drawGlobe(c, x, ground + Math.max(4, earth), Math.max(4, earth), rgba(INK, .7), 'rgba(120, 160, 180, .20)', 1, false, clamp(60e3 * s, 5, h * .05))
      else { c.strokeStyle = rgba(INK, .6); c.lineWidth = 1.5; c.beginPath(); c.moveTo(l, ground); c.lineTo(r, ground); c.stroke() }
      const person = 1.7 * s; drawPerson(c, x + Math.max(.62 * s, 18), ground, person, INK, smooth((person - 9) / 30))
      let a = seen(828); drawTower(c, x + w * gap, ground, 828 * s, INK, a); label(name('哈利法塔', 'Burj Khalifa', 828), x + w * gap + 828 * s * .07 + 8, py(828) + 6, a)
      if (earth > 2e3) { a = seen(8849); drawMountain(c, x + w * gap * 1.5, ground, 8849 * s, INK, a); label(name('珠穆朗玛峰', 'Mount Everest', 8849), x + w * gap * 1.5 + 14, py(8849) - 10, a) }
      a = seen(400e3); drawStation(c, x + w * gap, py(400e3), 8, INK, a); label(name('空间站', 'Space station', 400e3), x + w * gap + 18, py(400e3), a)
      a = seen(378e6); drawGlobe(c, x + w * gap, py(378e6), Math.max(7, 1737e3 * s), rgba(INK, .8), 'rgba(160, 130, 80, .16)', a, true); label(name('月球', 'The Moon', MOON), x + w * gap + 16, py(378e6), a)
      // The pile itself, then GDP growing out of it.
      const { ink, tint } = NOTE_INK[data.current.land], built = data.current.reduced ? 1 : smooth((now - start) / 2600), wide = Math.max(3, .155 * s), grown = Math.min(gdpH, Math.max(lifeH, view * .86)), rise = smooth((Math.log(view) - Math.log(9)) / .7)
      const tall = lifeH * built + (grown - lifeH) * rise
      c.fillStyle = ink; c.fillRect(x - wide / 2, py(tall), wide, tall * s)
      if (wide > 9) { c.fillStyle = tint; c.fillRect(x - wide / 2, py(lifeH * built), wide, lifeH * built * s); c.fillStyle = rgba(ink, .5); const gapPx = Math.max(2.4, .01 * s); for (let y = ground; y > py(lifeH * built); y -= gapPx) c.fillRect(x - wide / 2, y - 1, wide, 1); c.strokeStyle = ink; c.lineWidth = 1.4; c.strokeRect(x - wide / 2, py(lifeH * built), wide, lifeH * built * s) }
      const near = 1 - smooth((Math.log(view) - NEAR - .5) / .9), whole = smooth((gdpH / view < .87 ? 1 : 0))
      if (near > .02) label(name('一辈子', 'A lifetime', lifeH), x + wide / 2 + 10, py(lifeH * built) - 12, near * smooth((built - .6) / .4), true)
      if (whole) label(name('一年的 GDP', 'A year of GDP', gdpH), x + wide / 2 + 12, py(gdpH), 1, true)
      c.restore()
    }
    frame = requestWorldFrame(draw)
    return () => cancelWorldFrame(frame)
  }, [life, gdp])

  // Dragging down, like pulling the paper roll, shows more sky.
  const grab = useRef<{ id: number; y: number; from: number } | null>(null)
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const wheel = (e: WheelEvent) => { e.preventDefault(); fly(false); zoom.current.want = clamp(zoom.current.want + e.deltaY * .0006); show(zoom.current.want) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const far = shown > .86, gdpKm = formatLength(stackHeight(gdp), locale), toMoon = stackHeight(gdp) / MOON
  return <>
    <canvas ref={canvas} className="ftm-roll" role="img" aria-label={line(`一辈子的钱叠起来 ${formatLength(stackHeight(life), 'zh')}，一年的 GDP 叠起来 ${gdpKm}。`, `A lifetime of spending stacks to ${formatLength(stackHeight(life), 'en')}; a year of GDP to ${gdpKm}.`)}
      onPointerDown={(e) => { grab.current = { id: e.pointerId, y: e.clientY, from: zoom.current.want }; e.currentTarget.setPointerCapture(e.pointerId); fly(false) }}
      onPointerMove={(e) => { const g = grab.current; if (g?.id === e.pointerId) move(g.from + (e.clientY - g.y) / 520) }}
      onPointerUp={() => { grab.current = null }} onPointerCancel={() => { grab.current = null }} />
    <WorldTitle key={String(far)} title={far ? line(`全国一年的 GDP，${gdpKm}`, `A year of GDP: ${gdpKm}`) : line(`一辈子的钱，叠起来 ${formatLength(stackHeight(life), locale)}`, `A lifetime of money: ${formatLength(stackHeight(life), locale)}`)}
      text={far ? (toMoon > .2 ? line(`去月球的路，走了${toMoon > .33 ? '三分之一还多' : '五分之一'}。`, `More than a third of the way to the Moon.`) : line('快到地球同步卫星的高度了。', 'Almost as high as the satellites that hang over one spot on Earth.'))
        : land === 'cn' ? line(`照 2025 年城里人的平均，一年花 3.6 万元，活到 79 岁，约 ${formatMoney(life, profile, 'zh')}。全换成百元一张的。`, `City residents spent about ¥36,000 each in 2025. Over 79 years that is ${formatMoney(life, profile, 'en')}, in 100-yuan notes.`)
          : line(`照 2024 年美国人的平均，一年花 2.8 万美元，活到 79 岁，约 ${formatMoney(life, profile, 'zh')}。全换成百元一张的。`, `Americans spent about $28,000 each in 2024. Over 79 years that is ${formatMoney(life, profile, 'en')}, in $100 bills.`)} />
    <Transport label={line('往上看', 'Look up')} value={shown} onChange={(v) => { fly(false); move(v) }} playing={flying} onPlay={() => { if (!flying && zoom.current.want >= .999) move(0); fly(!flying) }} playLabel={flying ? line('停下', 'Pause') : line('一直往上', 'Keep going up')} start={line('桌边', 'Table')} end={line('月球', 'Moon')} note={line('一张按 0.1 毫米厚算', 'Each note taken as 0.1 mm thick')} />
  </>
}
