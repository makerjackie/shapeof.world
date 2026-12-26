import type { Arc, Ink, Scene } from './journey'
import type { Airport, Network } from './model'
import { nameOf } from './search'
import { clamp, greatCircle, mapRuler, unit, type Vector } from './sphere'
import { project, type Frame, type Pixel } from './view'

type Paint = { rgb: string; width: number; alpha: number; pulse: number }
const paint: Record<Ink, Paint> = {
  air:    { rgb: '#65caff', width: .74, alpha: .28, pulse: .74 },
  glow:   { rgb: '#ffba6f', width: .96, alpha: .67, pulse: 1 },
  near:   { rgb: '#ffbe78', width: .91, alpha: .55, pulse: 1 },
  far:    { rgb: '#70e0ff', width: .97, alpha: .58, pulse: 1.1 },
  choice: { rgb: '#88c4dd', width: 1, alpha: .47, pulse: .5 },
  ruler:  { rgb: '#c6f1ff', width: 1.65, alpha: .9, pulse: 0 },
  lost:   { rgb: '#ff998e', width: 1.9, alpha: .74, pulse: 0 },
  feeder: { rgb: '#ffd491', width: 2.9, alpha: 1, pulse: 2.5 },
  leg:    { rgb: '#ffbf67', width: 2.5, alpha: 1, pulse: 2.8 },
}

type Track = {
  arc: Arc
  samples: Vector[]
  lift: number[]
  phase: number
  duration: number
  points: Pixel[]
  visible: boolean
}
type Mark = { x: number; y: number; port: Airport }
export type Rect = { left: number; top: number; right: number; bottom: number }
export type Pick = { port: Airport; via?: Airport }

function makeTrack(arc: Arc): Track {
  const { a, b, ink } = arc
  const circle = greatCircle(a.point, b.point)
  const ruler = ink === 'ruler' ? mapRuler(a, b) : null
  const minor = ink === 'air' || ink === 'glow'
  const n = minor ? Math.ceil(9 + 13 * circle.radians) : Math.ceil(25 + 26 * circle.radians)
  const samples: Vector[] = [], lift: number[] = []
  // Height is strictly a visual offset. All measurements use the surface.
  const height = ink === 'ruler' ? 0 : Math.min(.193, circle.radians * .115)
  for (let j = 0; j <= n; j++) {
    samples.push(ruler ? unit(ruler.at(j/n)) : circle.at(j/n))
    lift.push(Math.sin(Math.PI * j/n) * height)
  }
  const seed = Math.imul(a.index+1, 71417361) ^ Math.imul(b.index+1, 1597334677)
  return { arc, samples, lift, phase: (seed >>> 0) / 4294967296, duration: 2.7 + 2.6 * circle.radians, points: [], visible: false }
}

function distanceToSegment(x: number, y: number, a: Pixel, b: Pixel) {
  const dx = b.x - a.x, dy = b.y - a.y
  const u = clamp(((x-a.x)*dx + (y-a.y)*dy) / (dx*dx + dy*dy || 1), 0, 1)
  return Math.hypot(x - a.x - dx*u, y - a.y - dy*u)
}

const inside = (p: Pixel, view: Frame, margin = 0) => p.visible && p.x > -margin && p.x < view.width+margin
  && p.y > -margin && p.y < view.height+margin
const breaks = (a: Pixel, b: Pixel, view: Frame) => !a.visible || !b.visible ||
  (view.flat && Math.abs(a.x-b.x) > Math.PI * view.radius)

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string) {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI*2); ctx.fillStyle = fill; ctx.fill()
}

function stamp(rgb: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const glow = ctx.createRadialGradient(32,32,0,32,32,32)
  glow.addColorStop(0,'white'); glow.addColorStop(.08, '#fffde5')
  glow.addColorStop(.17,rgb); glow.addColorStop(.33,rgb+'74')
  glow.addColorStop(.64,rgb+'22'); glow.addColorStop(1,rgb+'00')
  ctx.fillStyle = glow; ctx.fillRect(0,0,64,64)
  return canvas
}

/** Keep the place names clear of each other and the controls, even when an
 * itinerary crosses the antimeridian or the site header changes language. */
function label(ctx: CanvasRenderingContext2D, mark: Mark, view: Frame, occupied: Rect[], en: boolean, color: string) {
  const { x, y, port } = mark
  const small = view.width < 660 || view.height < 440
  const gap = small ? 11 : 15, h = small ? 23 : 28
  ctx.font = '600 '+(small ? 11 : 13)+'px system-ui, sans-serif'
  for (const name of [nameOf(port, en) + '  ' + port.code, port.code]) {
    const w = ctx.measureText(name).width + (small ? 14 : 18)
    const side = x > view.cx ? -1 : 1, vertical = y < view.cy ? 1 : -1
    for (const [u, v] of [[side,vertical],[side,0],[0,vertical],[side,-vertical],[0,-vertical],[-side,vertical],[-side,0],[-side,-vertical]]) {
      const left = Math.round(x + u*(gap+w*.5) - w*.5), top = Math.round(y + v*(gap+h*.5) - h*.5)
      const right = left + w, bottom = top + h
      if (left < 6 || right > view.width-6 || top < 6 || bottom > view.height-6) continue
      if (occupied.some(r => r.left < right+3 && left < r.right+3 && top < r.bottom+3 && r.top < bottom+3)) continue
      occupied.push({ left, top, right, bottom })
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(left+w/2,top+h/2)
      ctx.strokeStyle = color+'89'; ctx.lineWidth = 1; ctx.stroke()
      ctx.fillStyle = '#03111fee'; ctx.beginPath(); ctx.roundRect(left,top,w,h,h/2); ctx.fill()
      ctx.strokeStyle = color+'55'; ctx.stroke()
      ctx.fillStyle = '#f2f9ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(name, left+w/2,top+h/2+.5)
      return
    }
  }
}

export function flightPaths(canvas: HTMLCanvasElement, net: Network) {
  const ctx = canvas.getContext('2d')!
  const fixed = document.createElement('canvas')
  const ink = fixed.getContext('2d')!
  const cool = stamp('#79e6ff'), warm = stamp('#ffbc63')
  const memo = new WeakMap<Arc[], Track[]>()
  let scene: Scene, view: Frame, scale = 1, tracks: Track[] = [], ports: Airport[] = [], targets: Mark[] = []
  let active: Airport | null = null
  return {
    change(next: Scene, highlight: Airport | null = null) {
      scene = next
      active = highlight
      tracks = memo.get(scene.arcs) ?? scene.arcs.map(makeTrack)
      memo.set(scene.arcs, tracks)
      ports = scene.overview ? net.ranked : [...new Set([...scene.pins, ...scene.arcs.flatMap(a => [a.a, a.b])])]
    },
    layout(frame: Frame, ratio: number, reserved: Rect[] = [], en = false, clean = false) {
      view = frame; scale = ratio
      const width = Math.round(frame.width * scale), height = Math.round(frame.height * scale)
      if (fixed.width !== width) fixed.width = canvas.width = width
      if (fixed.height !== height) fixed.height = canvas.height = height
      ink.setTransform(scale,0,0,scale,0,0)
      ink.clearRect(0,0,view.width,view.height)
      const paths = new Map<Ink, Path2D>()
      for (const track of tracks) {
        const kind = track.arc.ink
        const path = paths.get(kind) ?? new Path2D()
        if (!paths.has(kind)) paths.set(kind, path)
        track.visible = false
        let previous: Pixel | undefined
        for (let j = 0; j < track.samples.length; j++) {
          const p = project(frame, track.samples[j], scene.curve ? 0 : track.lift[j])
          track.points[j] = p
          if (p.visible) {
            if (!previous || breaks(previous, p, view)) path.moveTo(p.x, p.y)
            else path.lineTo(p.x, p.y)
            if (inside(p, view, 30)) track.visible = true
          }
          previous = p
        }
      }
      ink.lineCap = 'round'; ink.lineJoin = 'round'
      for (const [kind, path] of paths) {
        const style = paint[kind]
        const slim = scene.overview && view.width < 630
        ink.strokeStyle = style.rgb
        ink.globalCompositeOperation = 'lighter'
        const dashed = kind === 'ruler' || kind === 'lost'
        ink.setLineDash(dashed ? [5,5] : [])
        ink.globalAlpha = style.alpha * (kind === 'leg' || kind === 'feeder' ? .16 : .085)
        ink.lineWidth = style.width * 3.7
        ink.stroke(path)
        ink.globalAlpha = style.alpha * (slim ? .8 : 1)
        ink.lineWidth = style.width * (slim ? .91 : 1)
        ink.stroke(path)
      }
      ink.setLineDash([])
      ink.globalAlpha = 1
      targets = []
      if (!scene.overview) ink.globalCompositeOperation = 'source-over'
      const size = clamp(Math.sqrt(view.radius/390),.58,1)
      for (const port of ports) {
        const p = project(frame, port.point)
        if (!inside(p, frame, 2)) continue
        targets.push({ port, x: p.x, y: p.y })
        if (scene.overview) {
          const rank = clamp(Math.sqrt(port.out.length / 205), .1, 1)
          const radius = (.41+rank) * clamp(Math.sqrt(view.zoom),.85,1.5)
          dot(ink,p.x,p.y,radius,rank > .63 ? '#ffe2a9cc' : '#ffdfa263')
          if (rank > .6) ink.drawImage(warm,p.x-6,p.y-6,12,12)
        } else {
          const local = port.region === scene.origin.region && scene.pins.length === 1
          const extent = 4.4 * size
          ink.globalAlpha = .67
          ink.drawImage(local ? warm : cool,p.x-extent,p.y-extent,2*extent,2*extent)
          ink.globalAlpha = 1
          dot(ink,p.x,p.y,1.13*size,local ? '#ffd297cf' : '#91e4ffcc')
        }
      }
      ink.globalCompositeOperation = 'source-over'
      const picks = new Set([...scene.pins, ...(active ? [active] : [])])
      const special = targets.filter(mark => picks.has(mark.port))
      const reservedPoints = special.map(({x,y}) => ({ left:x-5,top:y-5,right:x+5,bottom:y+5 }))
      const occupied = [...reserved, ...reservedPoints]
      for (const mark of special) {
        const { x, y, port } = mark
        const cut = scene.closed === port
        const color = cut ? '#ff9e93' : port === scene.origin || port === active ? '#ffcc7f' : '#90e9ff'
        if (!clean) label(ink, mark, view, occupied, en, color)
        dot(ink,x,y,7,'#03111fcf')
        ink.strokeStyle = color; ink.lineWidth = 1.25; ink.stroke()
        if (cut) {
          ink.beginPath(); ink.moveTo(x-3,y-3); ink.lineTo(x+3,y+3)
          ink.moveTo(x-3,y+3); ink.lineTo(x+3,y-3); ink.lineWidth = 2; ink.stroke()
        } else {
          dot(ink,x,y,3.35,color)
        }
      }
    },
    animate(seconds: number, still: boolean) {
      ctx.setTransform(1,0,0,1,0,0)
      ctx.globalCompositeOperation = 'copy'
      ctx.drawImage(fixed,0,0)
      ctx.globalCompositeOperation = 'lighter'
      ctx.setTransform(scale,0,0,scale,0,0)
      // One pulse travels along each leg in sequence. Network lights have
      // individual phases so they cannot look like a live timetable.
      const n = Math.max(1, (scene.route?.stops.length ?? 2) - 1)
      const phase = (seconds / (n === 1 ? 4.2 : 2.27)) % (n + .32)
      for (const { arc, points, duration, phase: start, visible } of tracks) {
        const style = paint[arc.ink]
        if (!visible || !style.pulse) continue
        const focus = arc.ink === 'leg' || arc.ink === 'feeder'
        const hot = focus || arc.ink === 'near' || arc.ink === 'glow'
        const position = focus ? (still ? .54 : phase - (arc.slot ?? 0)) : (start + seconds / duration) % 1
        if (position < 0 || position >= 1) continue
        if (!focus && start < (scene.overview ? .46 : .11)) continue
        const time = position*(points.length-1), i = Math.floor(time)
        const a = points[i], b = points[i+1]
        if (!a || !b || breaks(a,b,view)) continue
        const dx = b.x-a.x, dy = b.y-a.y
        const x = a.x+dx*(time-i), y = a.y+dy*(time-i)
        if (x < -16 || x > view.width+16 || y < -16 || y > view.height+16) continue
        const dense = !scene.overview && !focus && scene.arcs.length > 55
        const size = style.pulse*(scene.overview && view.width < 600 ? 4.2 : 5.4)
          * (dense ? clamp(Math.sqrt(view.radius/560),.47,.88) : 1)
        ctx.globalAlpha = focus ? 1 : dense ? .47 : .7
        ctx.drawImage(hot ? warm : cool,x-size,y-size,2*size,2*size)
        if (focus) {
          const theta = Math.atan2(dy,dx)
          ctx.save()
          ctx.translate(x,y); ctx.rotate(theta)
          ctx.fillStyle = '#fff5d6'
          ctx.beginPath(); ctx.moveTo(7,0); ctx.lineTo(-5,-4); ctx.lineTo(-3,0); ctx.lineTo(-5,4); ctx.closePath(); ctx.fill()
          ctx.restore()
        }
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
    pick(x: number, y: number, tolerance: number): Pick | null {
      // Prefer an airport to the lines that converge there.
      let distance = tolerance, selection: Pick | null = null
      for (const target of targets) {
        const d = Math.hypot(x-target.x,y-target.y)
        if (d <= distance) { distance = d; selection = { port: target.port } }
      }
      if (selection) return selection
      distance = tolerance * .47
      for (const { points, arc, visible } of tracks) {
        if (!visible || arc.ink === 'ruler') continue
        for (let i = 1; i < points.length; i++) {
          const a = points[i-1], b = points[i]
          if (breaks(a,b,view)) continue
          const d = distanceToSegment(x,y,a,b)
          if (d < distance) { selection = { port: arc.b, via: arc.a }; distance = d }
        }
      }
      return selection
    },
  }
}
