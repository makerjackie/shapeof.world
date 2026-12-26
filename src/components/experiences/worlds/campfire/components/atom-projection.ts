import type { Vec3 } from '../fields'
import type { Atom, Bond, MolecularScene, MolecularStation } from '../molecules'

export function atomAt(atom: Atom, index: number, t: number) {
  const w = Math.max(0,Math.min(1,(t-.18)/.64))
  const f = w*w*(3-2*w)
  const p = atom.from.map((x,i) => x + f*(atom.to[i]-x)) as Vec3
  p[2] += Math.sin(Math.PI*w)*((index%3)-1)*.65
  return p
}

/** Project the exact same atom paths and bond order when 3D contexts
 * are unavailable. The indices are assigned before the painter's sort. */
export function projectAtoms(host: HTMLElement, label: string, station: MolecularStation,
  model: MolecularScene, progress: { current: number }) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-label',label)
  canvas.tabIndex = 0
  host.appendChild(canvas)
  const ctx = canvas.getContext('2d')!
  const abort = new AbortController(), opts = { signal:abort.signal }
  let yaw = 0, pitch = .04, zoom = 1, request = 0, changed = true, previous = -1
  const count = { C:0, O:0, H:0 }
  const ids = model.atoms.map(a => a.element + (++count[a.element]))
  const colors = { C:['#c3cfde','#515d70','#151d28'], O:['#ffb69a','#c64631','#410e19'], H:['#fff','#f2eee9','#938f88'] }
  const resize = new ResizeObserver(() => { changed = true })
  resize.observe(host)
  const draw = () => {
    request = requestAnimationFrame(draw)
    const t = progress.current
    if ((previous === t && !changed) || document.hidden) return
    previous = t
    changed = false
    const dpr = Math.min(devicePixelRatio,2)
    const w = Math.max(1,Math.round(host.clientWidth*dpr)), h = Math.max(1,Math.round(host.clientHeight*dpr))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    ctx.clearRect(0,0,w,h)
    const unit = Math.min(w/8.5,h/4.68)*zoom
    const points = model.atoms.map((atom,i) => {
      const [a,b,c] = atomAt(atom,i,t)
      const x = a*Math.cos(yaw) + c*Math.sin(yaw), v = c*Math.cos(yaw)-a*Math.sin(yaw)
      const y = b*Math.cos(pitch)-v*Math.sin(pitch), z = v*Math.cos(pitch)+b*Math.sin(pitch)
      const scale = unit*9/Math.max(4,9-z)
      return { i, x:w*.5+scale*x, y:h*.5-scale*y, z, r:(atom.element === 'H' ? .20 : .3)*scale, element:atom.element }
    })
    const links = (bonds: Bond[], opacity: number) => {
      if (!opacity) return
      ctx.globalAlpha = opacity
      ctx.lineWidth = unit*.075
      ctx.strokeStyle = '#94a9ba'
      ctx.lineCap = 'round'
      for (const [a,b,n=1] of bonds) {
        const start = points[a], end = points[b]
        const theta = Math.atan2(end.y-start.y,end.x-start.x)
        for (let i=0;i<n;i++) {
          const d = (i-(n-1)/2)*.15*unit
          const x = Math.sin(theta)*d, y = -Math.cos(theta)*d
          ctx.beginPath(); ctx.moveTo(start.x+x,start.y+y); ctx.lineTo(end.x+x,end.y+y); ctx.stroke()
        }
      }
    }
    const persistent = station === 'soot' || station === 'exhaust'
    links(model.before,persistent ? 1 : 1-Math.min(1,t/.24))
    links(model.after,persistent ? 0 : Math.max(0,(t-.76)/.24))
    ctx.globalAlpha = 1
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const p of points.sort((a,b) => a.z-b.z)) {
      const { x, y, r, element } = p
      const ink = ctx.createRadialGradient(x-.3*r,y-.44*r,0,x,y,r)
      const stops = colors[element]
      ink.addColorStop(0,stops[0]); ink.addColorStop(.55,stops[1]); ink.addColorStop(1,stops[2])
      ctx.fillStyle = ink
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill()
      ctx.font = '600 '+Math.round(Math.max(8*dpr,r*.71))+'px system-ui'
      ctx.fillStyle = element === 'H' ? '#273447' : 'white'
      ctx.fillText(ids[p.i],x,y,r*1.77)
    }
  }
  draw()
  let last: PointerEvent | null = null
  canvas.addEventListener('pointerdown',e => { last = e; canvas.setPointerCapture(e.pointerId) },opts)
  canvas.addEventListener('pointermove',e => {
    if (!last || last.pointerId !== e.pointerId) return
    yaw += (e.clientX-last.clientX)*.012
    pitch += (e.clientY-last.clientY)*.012
    last = e
    changed = true
  },opts)
  canvas.addEventListener('lostpointercapture',() => { last = null },opts)
  canvas.addEventListener('wheel',e => {
    e.preventDefault()
    zoom = Math.max(.55,Math.min(2.4,zoom*Math.exp(-e.deltaY*.002)))
    changed = true
  },{ ...opts,passive:false })
  canvas.addEventListener('keydown',e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') yaw += e.key === 'ArrowRight' ? .14 : -.14
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') pitch += e.key === 'ArrowUp' ? .14 : -.14
    else return
    e.preventDefault()
    changed = true
  },opts)
  return () => {
    cancelAnimationFrame(request)
    resize.disconnect()
    abort.abort()
    canvas.remove()
  }
}
