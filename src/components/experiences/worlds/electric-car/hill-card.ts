import { frameAt, initialWh, INPUT_HZ } from '~/lib/drive-compare'
import { initialCharge, type Trial } from './hill'

// Match the photo well in MomentCard. Its final 220 pixels fade to black.
const width = 1080, height = 918, scene = 600, margin = 76
const ink = '#29241f', muted = '#574f46', blue = '#145b87', amber = '#b94d18'

/** A screen-centred crop cuts off the nose on a phone in landscape.
 * Take a rectangle about the actual projection target, including during a
 * camera move. Never stretch a live car or change the inspection angle. */
export function hillCrop(w:number, h:number, centreX:number, centreY:number) {
  const sw = Math.min(w, h * 1.14), sh = sw * scene / width
  const x = Math.min(w-sw,Math.max(0,w*centreX - sw/2))
  const y = Math.min(h-sh,Math.max(0,h*centreY - sh*.45))
  return { x, y, sw, sh }
}

/** Only invoked by an explicit share. Compose the live renderer with the
 * two samples currently visible; this does not allocate another GL context. */
export function hillCard(
  canvas:HTMLCanvasElement, x:number, y:number, h:Trial, tx:(key:string)=>string,
) {
  if (!h.second || !h.first) return
  const photo = document.createElement('canvas')
  photo.width = width
  photo.height = height
  const g = photo.getContext('2d')
  if (!g) return
  const crop = hillCrop(canvas.width,canvas.height,x,y)
  g.fillStyle = '#eee7dd'
  g.fillRect(0,0,width,height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(canvas,crop.x,crop.y,crop.sw,crop.sh,0,0,width,scene)
  const shade = g.createLinearGradient(0,0,0,scene)
  shade.addColorStop(0,'#fff1deff')
  shade.addColorStop(.101,'#fff1decd')
  shade.addColorStop(.199,'#fff1de00')
  shade.addColorStop(.772,'#eee7dd00')
  shade.addColorStop(.915,'#eee7dd')
  g.fillStyle = shade
  g.fillRect(0,0,width,scene)
  const text = (value:string,x:number,y:number,size:number,color:string,right=false) => {
    g.textAlign = right ? 'right' : 'left'
    g.font = '600 '+size+'px system-ui, -apple-system, "PingFang SC", sans-serif'
    g.fillStyle = color
    g.fillText(value,x,y)
  }
  const f = h.frame
  const source = tx(h.source==='demo' ? '示范' : h.source==='link' ? '分享重放' :
    h.source==='held' ? '保持末次力度' : '亲手制动')
  text(tx('6% 下坡')+'  ·  '+source,margin,62,30,ink)
  text(tx('制动')+' '+Math.round(f.pedal*100)+'%  ·  '+f.time.toFixed(1)+' s',width-margin-84,62,30,ink,true)

  // Reuse the trace's step function and time cursor. Only inputs, never
  // calculated energy, will go into the corresponding QR payload.
  const plot = (t:number) => margin+(width-margin*2)*Math.min(1,t/h.first!.last.time)
  g.fillStyle = '#5c6a77'
  g.fillRect(margin,563,width-2*margin,2)
  g.beginPath()
  h.inputs.forEach((v,i) => {
    const y = 563-41*v
    g.lineTo(plot(i/INPUT_HZ),y)
    g.lineTo(i===h.inputs.length-1 ? width-margin : plot((i+1)/INPUT_HZ),y)
  })
  g.strokeStyle = amber
  g.lineWidth = 4
  g.stroke()
  g.fillStyle = ink
  g.fillRect(plot(f.time)-2,519,4,51)
  const columns = [margin,453,765,width-margin]
  const titles = [tx('起始'), tx('已回收'), tx('摩擦热'), tx('盘温')]
  titles.forEach((label,i) => text(label,columns[i],607,31,muted,i>0))
  const wh = (v:number) => (v>1e-7 && v<.05 ? '<0.1' : v.toFixed(1))+' Wh'
  const full = initialWh+f.gravityWh
  const span = (v:number) => v/full*(width-2*margin)
  for (const [i,run] of [h.first,h.second].entries()) {
    const p = frameAt(run, f.time), baseline = 657+i*77
    const active = Boolean(i) === h.near
    if (active) {
      g.fillStyle = blue
      g.fillRect(margin-25,baseline-32,6,33)
    }
    text(Math.round(100*initialCharge(h, Boolean(i)))+'%',columns[0],baseline,44,ink)
    text(wh(p.recoveredWh),columns[1],baseline,44,blue,true)
    text(wh(p.frictionWh),columns[2],baseline,44,amber,true)
    text(p.brakeC.toFixed(1)+' °C',columns[3],baseline,39,ink,true)
    g.fillStyle = '#b7afa3'
    g.fillRect(margin,baseline+18,width-2*margin,9)
    g.fillStyle = blue
    g.fillRect(margin,baseline+18,span(p.recoveredWh),9)
    g.fillStyle = amber
    g.fillRect(margin+span(p.recoveredWh),baseline+18,span(p.frictionWh),9)
  }
  return photo.toDataURL('image/jpeg',.97)
}
