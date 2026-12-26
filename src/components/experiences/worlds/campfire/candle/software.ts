import { FRAME, flameShape } from './model'

/** Optical cross-section in local candle coordinates for browsers where a GL
 * context cannot be allocated. Uses the same shape, layer and tracer controls. */
export function paintCandle(ctx: CanvasRenderingContext2D, time: number, gravity: number,
  peel: number, focus: number, motion: number) {
  const { width, height } = ctx.canvas
  const d = height / FRAME.scale
  const { radius, height: size } = flameShape(gravity)
  const b = Math.sqrt(gravity)
  const room = ctx.createRadialGradient(width*.5,height*.50,0,width*.5,height*.50,d*1.67)
  room.addColorStop(0, b > .38 ? '#361b09' : '#102236')
  room.addColorStop(1,'#05070a')
  ctx.fillStyle = room
  ctx.fillRect(0,0,width,height)
  ctx.save()
  ctx.translate(width*.5,height*.5+d*FRAME.offset)
  ctx.scale(d,-d)
  const flame = (factor: number, amplitude: number) => {
    ctx.beginPath()
    for (const dir of [-1,1]) {
      for (let i=0; i<=50; i++) {
        const h = dir===1 ? 1-i/50 : i/50
        const r = radius * (b*Math.sin(Math.PI*h**.82)**.82*(1-.60*h)+(1-b)*Math.sqrt(1-h*h))
        const x = dir*r*factor + b*h**1.65*(.044*Math.sin(2.4*time-5*h)+.021*Math.sin(5.1*time-9*h))
        ctx.lineTo(x,.055+amplitude*size*h)
      }
    }
    ctx.closePath()
  }
  const wax = ctx.createLinearGradient(-.185,0,.185,0)
  wax.addColorStop(0,'#201b19')
  wax.addColorStop(.36,b>.3 ? '#947552' : '#596473')
  wax.addColorStop(.85,'#42342b')
  wax.addColorStop(1,'#251e19')
  ctx.fillStyle = wax
  ctx.fillRect(-.185,-.98,.37,.98)
  const shadow = ctx.createLinearGradient(0,0,0,-1)
  shadow.addColorStop(0,'rgba(8,9,14,.05)')
  shadow.addColorStop(1,'#05070a')
  ctx.fillStyle = shadow
  ctx.fillRect(-.185,-.98,.37,.98)
  ctx.fillStyle = b > .4 ? '#f8c078' : '#9abdd6'
  ctx.beginPath()
  ctx.ellipse(0,0,.185,.029,0,0,2*Math.PI)
  ctx.fill()
  const gradient = ctx.createLinearGradient(0,.055,0,size+.055)
  gradient.addColorStop(0,'rgba(41,114,245,.15)')
  gradient.addColorStop(.13,'#5392ea')
  gradient.addColorStop(.25,'#fa691b')
  gradient.addColorStop(.66,'#ffcd4c')
  gradient.addColorStop(1,'rgba(255,86,6,.09)')
  ctx.globalCompositeOperation = 'lighter'
  ctx.shadowBlur = d*.09
  ctx.shadowColor = b>.4 ? '#d34308' : '#104ac4'
  for (let j=1; j>=0; j-=.14) {
    flame(.48+.54*j,.92+.08*j)
    ctx.globalAlpha = .065+.158*b
    ctx.fillStyle = b>.4 ? gradient : '#2483dc'
    ctx.fill()
  }
  ctx.shadowBlur = 0
  ctx.globalCompositeOperation = 'source-over'
  if (peel > .02) {
    ctx.save()
    ctx.beginPath()
    ctx.rect((1-peel)*radius,0,2,2)
    ctx.clip()
    flame(1,1)
    ctx.globalAlpha = .76*peel
    ctx.fillStyle = '#c57b23'
    ctx.fill()
    ctx.strokeStyle = focus===3 ? '#9aeafe' : '#6599da'
    ctx.lineWidth = focus===3 ? .034 : .016
    ctx.stroke()
    ctx.restore()
  }
  if (b>.16) {
    flame(.50,.40)
    ctx.globalAlpha = b*.87
    ctx.fillStyle = '#201323'
    ctx.fill()
    if (focus === 1) { ctx.strokeStyle = '#ffbb6b'; ctx.lineWidth = .012; ctx.stroke() }
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = '#22120d'
  ctx.fillRect(-.009,-.004,.019,.11)
  ctx.fillStyle = '#fee493'
  ctx.fillRect(-.008,.098,.018,.018)
  for (let j=0; j<30 && motion>.01; j++) {
    const t = (time*.16+j/30)%1, side = j%2 ? 1 : -1
    const h = .053+size*(.10+((j%7)/7)*.82)
    const x = side*(radius*(1-t*.48)+.70*(1-t))
    ctx.fillStyle = '#a6d8ff'
    ctx.globalAlpha = Math.sin(Math.PI*t)*motion*.85
    ctx.beginPath();ctx.arc(x,h-.18*(1-t)*b,.010,0,2*Math.PI);ctx.fill()
  }
  ctx.restore()
}
