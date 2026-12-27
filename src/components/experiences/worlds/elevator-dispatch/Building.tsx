import { useLayoutEffect, useRef, useState } from 'react'
import { CAPACITY, DECISION, FLOORS, MARKED, type Car, type Frame, type Person } from '~/lib/elevator-dispatch'
import { useDispatchGestures } from './gestures'
import './styles/building.css'

type Props = {
  frame: Frame
  options: readonly number[]
  chosen?: number | null
  selectedCar?: number | null
  onFloor: (floor: number) => void
  onCar: (id: number) => void
  en: boolean
  reduced?: boolean
  readOnly?: boolean
}

const floors = Array.from({ length: FLOORS }, (_, i) => FLOORS - i)
const gold = '#ffcf50', mint = '#67f7df', coral = '#ff9875'
const coats = ['#ec8b74', '#85c9f6', '#dabdfd', '#52bea7', '#e8eef5', '#74dce2', '#dea38b']
const shafts = 372, bay = 194, right = shafts + bay * 3
const levels = FLOORS + 1.04
const row = (floor: number) => FLOORS - floor + .71
const left = (car: number) => shafts + car * bay
const center = (car: number) => left(car) + bay / 2
const letter = (car: number) => 'ABC'[car]
const pct = (n: number) => n / levels * 100 + '%'

type Paint = string | CanvasGradient
type Surface = ReturnType<typeof painter>

function painter(canvas: HTMLCanvasElement) {
  // 1000 drawing units across. Change floor height with aspect ratio so faces stay round.
  const c = canvas.getContext('2d')!, unit = canvas.width / 1000
  const h = canvas.height / unit / levels
  c.setTransform(unit, 0, 0, unit, 0, 0)
  c.clearRect(0, 0, 1000, h * levels)
  function box(x: number, y: number, w: number, height: number, color: Paint) {
    c.fillStyle = color
    c.fillRect(x, y, w, height)
  }
  function poly(color: Paint, ...xy: number[]) {
    c.beginPath()
    for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1])
    c.fillStyle = color
    c.fill()
  }
  function disc(x: number, y: number, rx: number, ry: number, color: Paint) {
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function light(x: number, y: number, rx: number, ry: number, color: string) {
    c.save()
    c.translate(x, y)
    c.scale(rx, ry)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    box(-1, -1, 2, 2, g)
    c.restore()
  }
  function grad(x: number, y: number, dx: number, dy: number, ...colors: string[]) {
    const g = c.createLinearGradient(x, y, x + dx, y + dy)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  function text(label: string, x: number, y: number, size: number, color: string) {
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '650 ' + size + 'px system-ui, sans-serif'
    c.fillText(label, x, y)
  }
  return { c, h, box, poly, disc, grad, light, text }
}

// Only rebuilt on resize. Each storey has a glazed lobby, a slab and a recessed call station.
function shell({ h, box, poly, grad, light, disc }: Surface) {
  const top = row(FLOORS) * h, bottom = row(0) * h
  const metal = grad(0, top - .44 * h, 0, .44 * h, '#6387a3', '#2c4865', '#142a45')
  box(23, top - .44 * h, right - 23, bottom - top + .5 * h, '#0b1525')
  box(23, top - .44 * h, right - 23, .44 * h, metal)
  poly('#496682', 23, top - .44 * h, 52, top - .62 * h, right + 29, top - .62 * h, right, top - .44 * h)
  poly('#152a43', right, top - .44 * h, right + 29, top - .62 * h, right + 29, bottom - .1 * h, right, bottom + .08 * h)
  box(23, top - .44 * h, right - 23, 2, '#bbd3e3')
  box(31, top - .36 * h, 316, h * .25, '#0a1727')
  for (let x = 34; x < 346; x += 9) box(x, top - .34 * h, 4, h * .22, '#38516d')
  for (let i = 0; i < 3; i++) {
    const x = center(i)
    box(x - 83, top - h * .58, 166, h * .115, '#263f5a')
    for (let v = x - 72; v < x + 78; v += 6) box(v, top - h * .58, 2, h * .115, '#101d33')
    box(x - 86, top - h * .43, 172, h * .425, '#040e1e')
    box(x - 86, top - h * .018, 172, h * .018, '#527190')
    box(x - 94, top, 188, bottom - top, grad(x - 94, 0, 188, 0, '#040c19', '#183048', '#0c1e33', '#050d18'))
    for (let j = -2; j <= 2; j++) box(x + j * 7, top, 2.5, bottom - top, '#09101b')
    for (const sign of [-1, 1]) {
      box(x + sign * 76, top, 7, bottom - top, '#020814')
      box(x + sign * 76, top, 2, bottom - top, '#45637f')
      box(x + sign * 90, top, 1, bottom - top, '#6591ac')
    }
  }
  for (const floor of floors) {
    const y = row(floor) * h, base = y + h * .88
    const warm = floor === 1 || floor === 5 || floor === 7
    const lightColor = warm ? '#ffcc92' : '#b3d4fd'
    box(31, y, 338, h, grad(0, y, 0, h, '#0f2033', warm ? '#835d49' : '#405a76', '#203047'))
    // Distant windows seen through each lobby.
    box(92, y + h * .14, 218, h * .65, grad(0, y, 0, h, '#213249', warm ? '#b58469' : '#69829c'))
    for (let j = 0; j < 12; j++) {
      const level = (j * 31 + floor * 71) % 19, x = 92 + j * 18
      const roof = y + h * (.32 + level * .021)
      box(x, roof, 18, base - roof, '#0c203b8c')
      if (j % 3) box(x + 3, roof + 4, 6, 2, '#ffcf9199')
    }
    for (let x = 92; x <= 310; x += 54) box(x, y + h * .12, 5, h * .72, '#132539')
    box(88, y + h * .75, 227, h * .075, '#182636')
    poly('#9cb7be1a', 192, y + h * .14, 218, y + h * .14, 172, base, 146, base)
    box(31, y + h * .82, 338, h * .1, grad(0, base - h * .06, 0, h * .1, '#61728a', '#293c50'))
    light(207, y + h * .12, 165, h * .68, lightColor + '59')
    light(207, base, 128, h * .06, lightColor + '9a')
    box(132, y + h * .09, 150, h * .025, lightColor)
    box(32, y, 57, h * .91, grad(32, 0, 57, 0, '#13263d', '#233a56', '#1a2e43'))
    box(321, y, 43, h * .91, '#0c1a2a')
    box(365, y, 4, h, '#617996')
    box(23, base + h * .016, 347, h * .095, grad(0, base, 0, h * .1, '#728fa2', '#395273', '#081527'))
    box(23, base, 347, 1.4, '#b9ccdc')
    if (floor % 3 !== 0) {
      // Small plants beside the windows.
      const x = 108
      for (let j = -2; j <= 2; j++) {
        const dx = j * 8, tip = base - h * (.47 - Math.abs(j) * .065)
        poly(j % 2 ? '#34635c' : '#204745', x - 3, base - 6, x + dx, tip, x + dx + 3, tip + 10, x + 4, base - 6)
      }
      poly('#192638', x - 11, base - h * .15, x + 12, base - h * .15, x + 8, base, x - 8, base)
      box(x - 11, base - h * .15, 23, 2, '#92a0a7')
    }
    for (let i = 0; i < 3; i++) {
      const x = center(i)
      box(x - 94, base, 188, h * .09, '#0a1422')
      box(x - 94, base, 188, 1.3, '#304a62')
      for (const s of [-1, 1]) {
        const p = x + s * 80
        box(p - 9, base - 6, 18, 14, '#1d3651')
        disc(p, base, 2.4, 2.4, '#496780')
      }
    }
    poly('#30485e', right, base, right + 29, base - h * .18, right + 29, base - h * .12, right, base + h * .06)
  }
  // The lower façade falls into shadow under the street-level steps.
  box(10, bottom, right - 4, h * .33, '#08111d')
  light(right * .5, bottom + h * .27, 505, h * .1, '#030811de')
  for (let i = 0; i < 3; i++) {
    const x = 22 - i * 7, y = bottom + i * h * .082
    box(x, y, right - x + i * 8, h * .09, grad(0, y, 0, h * .09, '#5c7894', '#0a1627'))
    box(x, y, right - x + i * 8, 1.3, grad(x, y, right - x, 0, '#3f5470', '#7b8faa', '#efbc8c'))
    poly('#11213b', right + i * 8, y, right + 30, y - .12 * h, right + 30, y, right + i * 8, y + .09 * h)
  }
}

function rider({ c, box, disc, poly, light, h }: Surface, p: Person, x: number, feet: number, height: number, reaching = false) {
  const marked = p.id === MARKED
  const coat = marked ? gold : coats[p.id % coats.length]
  const skin = ['#ffce9f', '#ca8f6d', '#ffdfbe'][p.id % 3]
  c.save()
  c.translate(x, feet)
  c.scale(Math.max(44, height) / 60, height / 60)
  disc(0, 0, 16, 3.4, '#03091499')
  if (marked) {
    light(0, -32, 32, 48, '#ffe247ad')
    disc(0, -1, 17, 2.4, gold)
    poly('#553217', -14, -77, 14, -77, 0, -60)
    poly(gold, -11, -76, 11, -76, 0, -63)
  }
  const pants = p.id % 2 ? '#101e31' : '#1b2d45'
  poly(pants, -8, -28, 7, -28, 9, -3, 12, 0, 4, 0, 0, -20, -4, 0, -11, 0, -8, -4)
  box(-3, -48, 7, 8, skin)
  disc(1, -51, 7, 8, skin)
  disc(-1.5, -54, 7.1, 6.6, '#231d28')
  poly('#231d28', -7, -51, -6, -59, 6, -59, 9, -54, 1, -55, -2, -48, -6, -46)
  if (p.id % 3 === 2) disc(-7, -48, 4.5, 9, '#231d28')
  poly(coat, -12, -24, -9, -41, -4, -44, 4, -44, 9, -40, 11, -25, 6, -25, 5, -35, 8, -21, -8, -21, -7, -34, -8, -24)
  poly('#0c174441', -8, -37, -4, -42, -4, -24, 5, -21, -9, -21)
  if (p.id % 2 === 0) box(-15, -24, 10, 12, marked ? '#91422a' : '#503537')
  if (reaching) {
    // Reach towards the upper call light regardless of screen proportions.
    const hand = Math.max(-62, -.54 * h * 60 / height)
    poly(coat, 5, -40, 16, -39, 27, hand - 1, 30, hand + 3, 19, -34, 6, -35)
    disc(29, hand, 3, 3, skin)
  }
  c.restore()
}

function triangle({ poly }: Surface, x: number, y: number, radius: number, dir: number, color: string) {
  const dy = radius * .72 * dir
  poly(color, x - radius, y + dy, x, y - dy, x + radius, y + dy)
}

function lobby(s: Surface, frame: Frame, floor: number, option: boolean, active: boolean, reduced: boolean) {
  const { h, c, box, grad, light, text } = s
  const y = row(floor) * h
  const line = frame.waiting.filter(p => p.from === floor)
  const waiting = line.length > 0
  if (option || active) {
    box(27, y, 339, h * .9, grad(27, 0, 339, 0, active ? '#27d6c694' : '#24c4be45', '#13b0aa1f'))
    c.strokeStyle = active ? '#f1fffc' : mint
    c.lineWidth = active ? 4 : 2.4
    c.strokeRect(27, y + 1, 339, h * .9 - 2)
    light(59, y + h * .46, 49, h * .42, '#45ffe977')
  }
  text(String(floor), 60, y + h * .46, Math.min(39, h * .52), option ? mint : waiting ? '#fff6dd' : '#9ab5ce')
  for (const dir of [-1, 1]) {
    const lit = line.some(p => Math.sign(p.to - p.from) === dir)
    const indicator = y + h * (.46 - dir * .13)
    if (lit) light(342, indicator, 23, h * .32, '#6bfbe687')
    triangle(s, 342, indicator, Math.min(h * .113, 11), dir, lit ? mint : '#374962')
  }
  if (!waiting) return
  const seconds = Math.floor(frame.time - Math.min(...line.map(person => person.at)))
  const count = Math.min(4, line.length), extra = line.length - count
  const size = Math.min(extra ? 28 : 31, h * .48), cy = y + h * .47
  const width = extra ? 71 : 83
  box(94, cy - size * .73, width, size * 1.46, '#071224d9')
  text(seconds + 's', 94 + width / 2, cy, size, '#fdf5e1')
  if (extra) {
    box(166, cy - 16, 48, 32, '#071224bf')
    text('+' + extra, 190, cy, extra < 10 ? 24 : 21, '#ffffff')
  }
  for (let i = count - 1; i >= 0; i--) {
    const p = line[i], marked = p.id === MARKED
    const height = marked ? Math.min(78, h * .63) : Math.min(extra ? 54 : 62, h * .59)
    rider(s, p, 303 - i * (extra ? 24 : 31), y + h * .87, height, marked && !reduced && frame.time < .95)
  }
}

function cabin(s: Surface, car: Car, target: boolean, selected: boolean) {
  const { h, box, grad, text, poly, disc, light, c } = s
  const x = center(car.id), y = row(car.floor) * h, load = car.riders.length
  const full = load === CAPACITY
  const color = full ? coral : mint
  const marked = car.riders.some(p => p.id === MARKED)
  const lamp = marked ? gold : target || selected ? mint : full ? coral : '#a1dffc'
  const sign = (row(FLOORS) - .21) * h
  const size = Math.min(35, h * .445)
  // The overhead display stays visible as the cabin moves.
  text(letter(car.id), x - 47, sign, size, '#e2efff')
  if (car.dir) triangle(s, x + 2, sign, Math.min(11, h * .1), car.dir, color)
  else box(x - 6, sign - 2, 16, 4, color)
  text(String(Math.round(car.floor)), x + 47, sign, size, color)
  light(x, sign, 72, h * .21, color + '21')

  c.save()
  c.translate(x, y)
  // Short cross-sections keep the load readout beside the doors so nobody is squeezed under it.
  const compact = h < 82
  const roof = compact ? h * .1 : Math.max(h * .25, Math.min(h * .34, 34)), deck = h * .87
  if (marked) light(0, h * .49, bay * .91, h, '#ffce4fd9')
  else if (target || selected) light(0, h * .42, bay * .91, h, '#70ffefa6')
  for (let j = -2; j <= 2; j++) box(j * 7, row(FLOORS) * h - y, 2, y - row(FLOORS) * h, '#708daa')
  // Chassis, brushed metal bevels, illuminated compartment, then the sliding glass panels.
  box(-84, 0, 168, h * .97, '#040f21')
  box(-81, h * .016, 162, h * .93, grad(-81, 0, 162, 0, '#7195b6', '#d8ebf4', '#6689ac', '#436484', '#b9d4e1'))
  box(-74, h * .03, 148, h * .875, '#102238')
  c.save()
  if (compact) {
    c.translate(24, 0)
    c.scale(.68, 1)
  }
  box(-68, roof, 136, deck - roof, grad(0, roof, 0, deck - roof, '#e4f9f9', '#a1c4da', '#526e88'))
  poly('#10243d62', -68, roof, -57, roof + 5, -57, deck - 4, -68, deck)
  poly('#10243d62', 68, roof, 57, roof + 5, 57, deck - 4, 68, deck)
  box(-46, roof, 92, 2.5, '#f9ffff')
  box(-66, h * .64, 132, 2, '#2f4e66')
  box(-66, h * .78, 132, h * .09, '#8ea5b4')
  // Stagger odd loads around the meeting point of the glass doors.
  for (let i = 0; i < load; i++) {
    const offset = (i - (load - 1) / 2) * 30 - (load % 2) * 14
    const height = (deck - roof) * (car.riders[i].id === MARKED ? .78 : .87)
    rider(s, car.riders[i], offset, deck - 1, Math.min(59, height))
  }
  const panel = 68 * (1 - car.door)
  if (panel > .1) {
    for (const side of [-1, 1]) {
      const rail = side * 68, edge = rail - side * panel
      box(rail, roof, edge - rail, deck - roof, grad(rail, 0, edge - rail, 0, '#03173177', '#32567911', '#285d8222'))
      poly('#e1fbff25', rail, roof, rail - side * panel * .55, roof, rail, deck)
      box(edge, roof, side * 2, deck - roof, '#36546b')
    }
  }
  box(-68, deck, 136, 2.5, lamp)
  light(0, deck, 110, h * .09, lamp + '99')
  c.restore()
  const labelSize = compact ? Math.min(27, h * .5) : Math.min(29, roof * .94)
  text(load + '/' + CAPACITY, compact ? -48 : 0, compact ? h * .39 : roof * .56, labelSize, color)
  for (let i = 0; i < CAPACITY; i++) {
    const u = compact ? -66 + 12 * i : (i < 2 ? -1 : 1) * (41 + (i % 2) * 13)
    disc(u, compact ? h * .75 : roof * .56, 4, 4, i < load ? color : '#405166')
  }
  if (target || selected || full || marked) {
    c.lineWidth = target || marked ? 5 : 2
    c.strokeStyle = selected ? '#fff6e0' : lamp
    c.strokeRect(-84, 0, 168, h * .96)
  }
  c.restore()
}

function route({ c, h, poly }: Surface, car: Car, floor: number) {
  const start = (row(car.floor) + .46) * h, end = (row(floor) + .46) * h
  c.save()
  c.setLineDash([8, 8])
  c.strokeStyle = mint
  c.lineWidth = 3.5
  c.beginPath()
  c.moveTo(center(car.id), start)
  c.lineTo(center(car.id), end)
  c.lineTo(385, end)
  c.stroke()
  poly(mint, 370, end, 387, end - 9, 387, end + 9)
  c.restore()
}

function floorLabel(frame: Frame, floor: number, option: boolean, en: boolean) {
  const line = frame.waiting.filter(p => p.from === floor)
  const wait = Math.floor(frame.time - Math.min(...line.map(p => p.at)))
  const age = !line.length ? '' : en ? ', longest wait ' + wait + ' s' : '，等得最久的已等 ' + wait + ' 秒'
  return en
    ? (option ? 'Send B to floor ' : 'Floor ') + floor + ' · ' + line.length + ' waiting' + age
    : (option ? '派 B 梯到 ' : '') + floor + ' 层 · ' + line.length + ' 人在等' + age
}

/** The drawing and its native keyboard targets share the same floor and car coordinates. */
export function Building({ frame, options, chosen, selectedCar, onFloor, onCar, en, reduced = false, readOnly = false }: Props) {
  const base = useRef<HTMLCanvasElement>(null), front = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 1, height: 1 })
  const enabled = !readOnly && options.length > 0
  const { floorProps, carProps, hoverFloor, dragging } = useDispatchGestures({ enabled, onFloor, onCar, allowed: options })

  useLayoutEffect(() => {
    const node = base.current!
    function measure() {
      const { clientWidth: w, clientHeight: h } = node
      if (!w || !h) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2_000_000 / (w * h)))
      const width = Math.round(w * dpr), height = Math.round(h * dpr)
      setSize(prev => prev.width === width && prev.height === height ? prev : { width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (size.width > 1) shell(painter(base.current!))
  }, [size])

  useLayoutEffect(() => {
    if (size.width <= 1) return
    const surface = painter(front.current!)
    const b = frame.cars[1]
    // Later automatic calls to the same floor are independent of the player's one reservation.
    const reserved = chosen && b?.target === chosen && !b.riders.length &&
      !frame.done.some(p => p.car === b.id && p.board >= DECISION)
    const target = enabled ? hoverFloor : reserved ? chosen : null
    for (const floor of floors) lobby(surface, frame, floor, options.includes(floor), target === floor, reduced)
    if (target && b) route(surface, b, target)
    for (const car of frame.cars) cabin(surface, car, enabled && car.id === 1, selectedCar === car.id)
  }, [size, frame, enabled, hoverFloor, options, chosen, selectedCar, reduced])

  return (
    <div className="lift-cutaway" data-lift-building="" data-choosing={enabled || undefined}
      data-dragging={dragging || undefined} role="group" aria-label={en ? 'Lift lobby' : '电梯厅'}>
      <canvas ref={base} {...size} aria-hidden="true" />
      <canvas ref={front} {...size} aria-hidden="true" />
      {floors.map(floor => {
        const option = options.includes(floor)
        return (
          <button key={floor} {...floorProps(floor)} disabled={readOnly} data-eligible={option || undefined}
            aria-label={floorLabel(frame, floor, option, en)} tabIndex={option || (!enabled && frame.waiting.some(p => p.from === floor)) ? 0 : -1}
            style={{ top: pct(row(floor)), height: pct(1) }} />
        )
      })}
      {frame.cars.map(car => {
        const label = letter(car.id), load = car.riders.length + '/' + CAPACITY
        const level = Math.round(car.floor)
        return (
          <button key={car.id} {...carProps(car.id)} disabled={readOnly} aria-pressed={selectedCar === car.id}
            aria-label={en ? `Lift ${label}, floor ${level} · ${load} aboard` : `${label} 梯，${level} 层 · ${load} 人`}
            style={{ left: left(car.id) / 10 + '%', width: bay / 10 + '%', top: pct(row(car.floor)), height: pct(1) }} />
        )
      })}
    </div>
  )
}
