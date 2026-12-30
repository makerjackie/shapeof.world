import * as T from 'three'
import { alloy, Bench, CURRENT, clamp, energyTrace, fade, light, surface, tracer, up, v, type Point } from './fabrication'
import { chargePercent, type CarState } from './model'

/** Socket-centred CCS-like silhouette, deliberately without a market-specific
 * pin-out. The lead follows the moving strain relief, including during reversal. */
export function createCharger() {
  const f=alloy(), root=new T.Group()
  const body=new Bench(), gun=new Bench()
  const enamel=surface(0xdbdbd4,.38,.25), panel=surface(0x23242a,.35,.17)
  const ready=light(0x468ac0)
  body.box(f.black,[0,.055,0],[.607,.108,.426],.041)
  body.box(f.graphite,[0,.123,0],[.545,.073,.392],.036)
  body.box(enamel,[0,.956,0],[.484,1.674,.335],.074,undefined,3)
  body.box(panel,[0,.988,.103],[.433,1.567,.155],.061,undefined,3)
  body.box(panel,[0,1.205,.178],[.343,.395,.027],.013)
  for(const s of [-1,1]) {
    body.box(ready,[.183*s,1.368,.177],[.009,.449,.009],.004)
    for(let i=0;i<14;i++) body.box(f.black,[.241*s,.333+.021*i,0],[.005,.009,.196],.002)
    for(const a of [-1,1]) body.drum(f.steel,[.262*a,.113,.16*s],.016,.012,undefined,6)
  }
  body.box(ready,[0,1.553,.181],[.163,.011,.004],.002)
  body.drum(f.signal,[.096,.9,.194],.029,.033,up)
  body.drum(f.red,[.096,.9,.221],.021,.025,up)
  body.box(f.graphite,[-.071,.902,.196],[.102,.064,.017],.008)
  for(let i=0;i<3;i++) body.box(f.steel,[-.07,.913-i*.011,.206],[.068-i*.013,.003,.003])
  body.box(f.structure,[-.248,1.302,.112],[.168,.175,.168],.029)
  body.drum(f.black,[-.293,1.304,.2],.072,.031,up,24)
  body.drum(ready,[-.293,1.304,.216],.058,.004,up,24)
  body.box(f.graphite,[-.235,.504,.096],[.067,.078,.077],.018)
  const post=body.finish('pedestal','fixed')
  post.position.set(2.963,0,1.486)
  const face=document.createElement('canvas')
  face.width=384;face.height=418
  const g=face.getContext('2d')!, tex=new T.CanvasTexture(face)
  tex.colorSpace=T.SRGBColorSpace
  const screen=new T.Mesh(new T.PlaneGeometry(.309,.336),new T.MeshBasicMaterial({map:tex,toneMapped:false}))
  screen.position.set(0,1.204,.194)
  post.add(screen)
  gun.drum(f.graphite,[0,0,.065],.046,.135,up,28)
  gun.drum(enamel,[0,0,.127],.053,.122,up,28,.88)
  gun.drum(f.black,[0,0,.067],.054,.007,up,28)
  gun.drum(ready,[0,0,.078],.054,.006,up,28)
  gun.box(enamel,[0,-.015,.18],[.095,.108,.081],.034,[.2,0,0],2)
  gun.box(f.black,[0,.046,.143],[.035,.023,.068],.008)
  gun.bar(f.black,[0,-.019,.184],[0,-.16,.247],.033,20)
  gun.bar(f.graphite,[0,-.139,.24],[0,-.203,.263],.026,20)
  for(let j=0;j<5;j++) gun.drum(f.black,[0,-.16-j*.009,.248+j*.003],.028,.005,[-.334,0,0])
  const plug=gun.finish('plug','fixed')
  const sheath=surface(0x1e272c,.17,.38)
  function route(t:number) {
    // Lift out of the holder first, cross to the car, then insert straight.
    const d=1-fade(t,.16,.8)
    const z=.757+.147*fade(t,.0,.16)-.649*fade(t,.16,.8)-.255*fade(t,.8,1)
    const shift=new T.Vector3(.85*d,.454*d+.046*Math.sin(Math.PI*t),z)
    plug.position.copy(shift).add(new T.Vector3(1.82,.85,.945))
    const local=(y:number,z:number):Point=>[1.82+shift.x,y+shift.y,z+shift.z]
    return [[2.733,.504,1.582],[2.478,.413,1.763],[2.23,.114,1.923],
      [1.993+.11*d,.065,1.718+.502*d],[1.884+.524*d,.146,1.465+.783*d],
      local(.378,1.341),local(.65,1.21)] as Point[]
  }
  const cable=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(route(0).map(v)),40,.021,10),sheath)
  const sleeves=tracer(route(1),.026,CURRENT,9)
  // The socket remains on its bracket when the outer quarter panel is
  // removed. Fast-charge cables terminate at the pack, bypassing the inverter.
  const inlet=new Bench()
  inlet.drum(f.structure,[1.82,.85,.912],.079,.081,up,32)
  inlet.drum(f.black,[1.82,.85,.954],.064,.008,up,32)
  // Route the two DC conductors inside the rear arch and over the shock
  // tower to the outer pair of pack contactors, clear of the e-axle.
  const feed:Point[]=[
    [1.82,.85,.887],[1.826,.826,.769],[1.747,.776,.627],[1.56,.753,.511],
    [1.38,.702,.492],[1.203,.536,.497],[1.089,.383,.489],[.997,.302,.45],
  ]
  for(const sign of [-1,1]) {
    inlet.drum(f.steel,[1.82+sign*.02,.863,.957],.009,.011,up,18)
    inlet.wire(f.signal,feed.map(([x,y,z],i)=>[x,y+(1-i/7)*sign*.018,z+i/7*sign*.018]),.0135,50,10)
    inlet.bar(f.steel,[1.82+sign*.061,.866,.896],[1.953,.379,.433+sign*.059],.013)
    inlet.drum(f.black,[1.003,.303,.45+.018*sign],.017,.028,undefined,12)
  }
  const harness=inlet.finish('DC inlet and contactors','fixed')
  // The first bend is inside the connector. Start the moving arrows
  // after it so the socket cannot cut an arrowhead in half.
  const chargingPath=feed.slice(1).map(([x,y,z])=>[x,y+.038,z+.014] as Point).reverse()
  const returnFlow=energyTrace([[-.75,.361,.46],[.49,.361,.46],[.846,.361,.46],...chargingPath],.058,8)
  // A thin light on the car, distinct from the light on the pedestal.
  const bezel=light(0x3978a9)
  const ring=new T.Mesh(new T.TorusGeometry(.073,.0065,7,48),bezel)
  ring.position.set(1.82,.85,.962)
  ring.rotation.y=.068
  root.add(ring)

  harness.add(returnFlow.mesh)
  root.add(post,plug,cable,sleeves.mesh,harness)
  root.userData.evPart='charge'
  let last=-1,stamp=''
  function update(s:CarState,amount:number,time:number,exposed:boolean) {
    const t=clamp(amount)
    if(Math.abs(last-t)>.002 || (last!==t && (t===0 || t===1))) {
      const next=new T.TubeGeometry(new T.CatmullRomCurve3(route(t).map(v)),40,.021,10)
      cable.geometry.dispose()
      cable.geometry=next
      last=t
    }
    harness.visible=exposed
    bezel.color.setHex(s.charging?0xe75b16:0xa2c4e4)
    sleeves.set(time*3.2,s.charging && t>.997 ? .9 : 0)
    returnFlow.set(-time*2.24,s.charging&&exposed?1:0,true,CURRENT)
    ready.color.setHex(s.charging?0x3c86c2:0xa0b4c7)
    const percent=chargePercent(s.soc)
    const key=[percent,Math.round(s.chargeKW)].join()
    if(stamp===key) return
    stamp=key
    g.fillStyle='#f2efe9';g.fillRect(0,0,384,418)
    g.lineWidth=14;g.lineCap='round'
    for(const p of [1,s.soc]) {
      g.strokeStyle=p===1&&s.soc<1?'#c3c1bf':'#145b87'
      g.beginPath();g.arc(192,169,126,-Math.PI/2,(p*2-.5)*Math.PI);g.stroke()
    }
    g.fillStyle='#25252a';g.textAlign='center'
    g.font='600 70px system-ui';g.fillText(percent+'%',192,193)
    g.font='500 39px system-ui';g.fillText(Math.round(s.chargeKW)+' kW',192,381)
    tex.needsUpdate=true
  }
  return {root,update,grip:()=>plug.localToWorld(new T.Vector3(0,-.035,.15))}
}
