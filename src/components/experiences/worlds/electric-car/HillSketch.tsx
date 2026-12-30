import { useLayoutEffect, useRef } from 'react'
import { HILL, type DriveFrame } from '~/lib/drive-compare'
import { temperatureColor } from './thermal'
import { sectionProfile } from './section-profile'

const width = 660, height = 274
const cx = width / 2, cy = 176, angle = Math.atan(-HILL.grade / 100)
const hubX = 489, hubY = 175
/** The same rigid transform as the canvas, in fractions of its CSS box. */
function pinAt(x:number,y:number) {
  const u = x - cx, v = y - cy
  return {
    left: (cx + u*Math.cos(angle) - v*Math.sin(angle)) * 100/width + '%',
    top: (cy + u*Math.sin(angle) + v*Math.cos(angle)) * 100/height + '%',
  }
}
export const sketchPins = { pack:pinAt(321,173), wheel:pinAt(hubX,hubY) }

// Keep the lightweight hill view aligned to the actual fastback even
// when the GPU is unavailable. X points rearward in the model. Both
// hub centres are fixed by the road diagram (319 units per 2.9 metres).
const [hood, windscreen, roof, backlight, deck, nose, tail] = sectionProfile
const contour = [...nose,...hood,...windscreen,...roof,...backlight,...deck,...tail.slice().reverse()]
  .map(([x,y]) => (329.5-x*110).toFixed(1)+' '+(hubY+(.36-y)*110).toFixed(1))
const shell = 'M'+contour.join('L')+'H122V175A48 48 0 0 1 218 175V193H441V175A48 48 0 0 1 537 175V193Z'
const windowStrip = 'M158 100Q184 79 216 66Q260 48 320 54C368 60 421 88 443 105Q446 109 439 109L233 106L163 104Q154 104 158 100Z'

const paths = new Map<string,Path2D>()
function shape(d:string) {
  let path = paths.get(d)
  if (!path) { path = new Path2D(d); paths.set(d,path) }
  return path
}

/** A live, lightweight section, also used for the share card if WebGL is
 * unavailable. One metre is 110 drawing units. No independent animation
 * clock, image request or off-screen 3D scene is needed. */
function drawSection(g:CanvasRenderingContext2D, f:DriveFrame) {
  const force = Math.min(1,f.frictionKW/95)
  const charge = Math.min(1,f.regenKW/68)
  const heat = temperatureColor(f.brakeC).getStyle()
  const inZone = f.metres >= HILL.from && f.metres <= HILL.to
  function line(d:string, color:string, size:number) {
    g.strokeStyle = color
    g.lineWidth = size
    g.stroke(shape(d))
  }
  function paint(d:string, color:string|CanvasGradient) {
    g.fillStyle = color
    g.fill(shape(d))
  }
  function ring(r:number, color:string, edge?:string, size=2) {
    g.beginPath()
    g.arc(0,0,r,0,Math.PI*2)
    g.fillStyle = color
    g.fill()
    if (edge) { g.lineWidth = size; g.strokeStyle = edge; g.stroke() }
  }
  const wheel = (x:number) => {
    g.save()
    g.translate(x,hubY)
    ring(40,'#0b131e','#65768a')
    ring(30,'#182738','#bbd1de',3)
    ring(21,heat)
    g.save()
    g.rotate(f.car.wheelAngle)
    g.setLineDash([1.6,3.1])
    ring(15,'transparent','#131e2d')
    g.setLineDash([])
    for (let i=0;i<5;i++) {
      line('M0 -6L-8 -27M0 -8L3 -28','#d3dee4',4)
      g.rotate(2*Math.PI/5)
    }
    ring(7,'#142330','#d3dee4',3)
    g.restore()
    g.globalAlpha = .4+force*.6
    paint('M-16 -15Q-27 -6 -22 10L-13 8L-10 -9Z','#f69a65')
    g.restore()
  }
  g.save()
  g.translate(cx,cy)
  g.rotate(angle)
  g.translate(-cx,-cy)
  line('M0 222H660','#425265',10)
  line('M0 217H660',inZone?'#85eac8':'#93afbe',3)
  g.save()
  g.setLineDash([72,38])
  g.lineDashOffset = 110*(f.metres%1)
  line('M0 240H660','#648295',2)
  g.restore()

  const coat = g.createLinearGradient(0,44,0,194)
  coat.addColorStop(0,'#688fae')
  coat.addColorStop(.42,'#6a96b6')
  coat.addColorStop(.47,'#87b5d6')
  coat.addColorStop(.68,'#1a3e5c')
  coat.addColorStop(1,'#52789c')
  paint(shell,coat)
  line(shell,'#9cbad2',2)
  paint(windowStrip,'#0e2134')
  line(windowStrip,'#c6d9e7',2)
  line('M320 106L327 54M188 105L199 74','#49647c',6)
  line('M325 107L325 157M190 105L197 133M443 110L439 157','#163953',1.6)
  line('M218 121H236M337 122H354','#d8e4ed',3)
  paint('M66 116L113 117L121 126L107 122L67 123Z',f.pedal>0?'#ff845e':'#733c42')
  paint('M527 134L587 136L583 142L539 140Z','#e7fbff')
  const pack = 'M225 158H434Q439 158 439 163V183Q439 188 434 188H225Q220 188 220 183V163Q220 158 225 158Z'
  paint(pack,'#112937')
  line(pack,'#a7c8d4',2)
  g.fillStyle = '#78ddca'
  g.fillRect(225,163,209*f.soc,20)
  line('M241 161V185M258 161V185M276 161V185M294 161V185M312 161V185M330 161V185M348 161V185M366 161V185M384 161V185M402 161V185M420 161V185','#0c2538',3)
  if (charge > 0) {
    g.save()
    g.globalAlpha = .6+charge*.4
    g.setLineDash([12,8])
    g.lineDashOffset = -f.time*48
    line('M189 146H345','#a1fdec',3+charge*4)
    paint('M344 138L360 146L344 154Z','#a1fdec')
    g.restore()
  }
  wheel(170)
  wheel(hubX)
  g.restore()
}

export function HillSketch({ f }: { f:DriveFrame }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const surface = canvas.current!
    const g = surface.getContext('2d')
    if (!g) return
    g.setTransform(1.5,0,0,1.5,0,0)
    g.clearRect(0,0,width,height)
    drawSection(g,f)
  },[f])
  return <canvas ref={canvas} aria-hidden="true" width={width*1.5} height={height*1.5}/>
}

/** The publisher asks for a synchronous photograph, even during a context
 * loss. Draw the exact published sample, never the last working GL frame. */
export function sectionPhoto(frame:DriveFrame) {
  const photo = document.createElement('canvas')
  photo.width = 1080
  photo.height = 1000
  const g = photo.getContext('2d')
  if (!g) return null
  const sky = g.createRadialGradient(570,450,0,570,450,625)
  sky.addColorStop(0,'#273f56')
  sky.addColorStop(1,'#040b14')
  g.fillStyle = sky
  g.fillRect(0,0,photo.width,photo.height)
  g.translate(540,480)
  g.scale(1.45,1.45)
  g.translate(-width/2,-height/2)
  drawSection(g,frame)
  return photo
}
