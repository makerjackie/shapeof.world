import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly, Frame, P } from '../plan'
import { bake, ball, box, group, mat, rod, softSpot } from '../kit'
import { body, led, live, tau } from '../communications/forms'
import { bead, radial, turned } from './turning'

/** The underside is cut away over the dark chamber. A ring of angled baffles
 * admits air while blocking a direct view of the outside from the sensor. */
function housing(g:T.Group) {
  const resin=mat('#fffaf1',.42), edge=mat('#deddd5',.46)
  const graphite='#202931', dark='#0f181f'
  turned(g,edge,[[0,21],[48.8,21],[49.6,21.5],[50,22.5],[50,28.7],[49.5,29.6],[48.8,30],[0,30]],96)
  turned(g,graphite,[[0,19],[48.3,19],[48.3,21.4],[0,21.4]],96)
  turned(g,resin,[[0,10],[42,10],[44,10.2],[46,10.9],[49.5,16],[49.9,18.9],[49.5,19.8],[48.8,20.1],[0,20.1]],96)
  // The sloped, moulded cover retains a thin section edge around the opening.
  turned(g,resin,[[25.4,-12],[31,-12],[33.6,-11.7],[35.7,-10.9],[39.2,-8.8],[40.5,-7.6],
    [41,-6.5],[41,-5],[39,-5],[38,-6.2],[32,-9.9],[25.4,-9.9],[25.4,-12]],96)
  bead(g,26.1,-12,.22,'#d2cfc6',96)
  turned(g,edge,[[40.3,1.4],[42.7,1.4],[43,2],[43,3],[42.7,3.4],[40.3,3.4],[40.3,1.4]],96)
  for(let i=0;i<38;i++) {
    const s=radial(g,i*tau/38,41.5,2.5)
    const fin=box(s,[0,0,0],[i%2?1.65:2.25,16.9,4.4],i%2?edge:resin,.52)
    fin.rotation.x=.32
  }
  rod(g,[0,8.6,0],[0,10.1,0],39,'#1b5b55',undefined,64)
  bead(g,37.7,8.6,.32,'#c49659')
  for(let i=0;i<24;i++){
    const a=tau*(i+.5)/24
    const s=radial(g,a,33,7.9)
    box(s,[0,0,0],[5.7,1.6,2.6],i%3?graphite:'#c6ab79',.28)
    for(const x of [-2.4,2.4])box(s,[x,0,0],[.9,1.86,2.74],'#9eacaf',.15)
    const l=radial(g,a,24.5,.38)
    for(const sign of [-1,1]){
      box(l,[sign*1.41,0,-sign*1.69],[1.27,16.25,6.2],graphite,.21).rotation.y=sign*.54
    }
  }
  rod(g,[0,6.2,0],[0,8.8,0],29,dark,undefined,64)
  for(const r of [17.8,19.3,20.8,22.3])bead(g,r,6.1,.32,graphite)
  turned(g,graphite,[[21.6,-9.4],[29.5,-9.4],[29.5,-7.46],[22,-7.46],[21.6,-7.9],[21.6,-9.4]])
  bead(g,21.8,-9.43,.19,'#65727b')
}

function instrument(g:T.Group,a:number,finish:T.Material) {
  const item=radial(g,a,16,0)
  box(item,[0,2,0],[8.9,9.5,8.6],'#2b3741',1)
  box(item,[0,-2.69,0],[6.7,1.04,6.4],'#52616b',.64)
  for(const x of [-2.44,2.44])box(item,[x,-3.29,1.1],[.95,.68,3.8],'#ddaf72',.22)
  rod(item,[0,0,-3.9],[0,0,-5.55],3.69,'#9d8565',undefined,26)
  rod(item,[0,0,-5.5],[0,0,-6.4],3.37,'#101922',undefined,26)
  ball(item,[0,0,-6.2],[5.45,5.45,2.54],finish,undefined,22)
}

/** Enlarged illustrative motes drift in through the outer slots and scatter
 * a small part of the (false-colour) beam towards the offset photodiode. */
function aerosol(root:T.Group){
  const count=74
  const specks=new T.InstancedMesh(new T.SphereGeometry(1,6,4),
    new T.MeshBasicMaterial({color:'#ffdfb9',transparent:true,opacity:.74,depthWrite:false}),count)
  const haze=new T.InstancedMesh(new T.PlaneGeometry(),
    new T.MeshBasicMaterial({map:softSpot(),color:'#c8dfed',transparent:true,opacity:.077,depthWrite:false}),count)
  for(const m of [haze,specks]){
    root.add(m);m.frustumCulled=false;m.userData.pass=true
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  const pose=new T.Matrix4(),scale=new T.Matrix4(),up=new T.Vector3(0,1,0),eye=new T.Vector3()
  const size=new T.Vector3(),zero=new T.Vector3()
  return (v:Frame)=>{
    eye.fromArray(v.camera).sub(size.fromArray(v.target))
    pose.lookAt(eye,zero,up)
    const t=v.time
    for(let i=0;i<count;i++){
      const q=(i*.618+t*(.229+.054*Math.sin(17*i)))%1
      const k=Math.min(1,q*2.1)
      const x=-64+78*q+1.8*Math.sin(14*q+i)
      const y=-31*(1-k)**2+2.2*Math.cos(q*12+i)+1.35*Math.cos(i*144.8)
      const z=7.6*(1-q)+4.39*Math.cos(10.4*i+q*5.4)+4*Math.sin(q*4.7+i)
      const r=Math.min(1,q*5,(1-q)*7)
      const vsize=r*(.21+.117*Math.sin(18*i))
      specks.setMatrixAt(i,scale.makeScale(vsize,vsize,vsize).setPosition(x,y,z))
      const smoke=r*(q<.42?17:8)*(1+.31*Math.sin(5*i))
      haze.setMatrixAt(i,scale.copy(pose).scale(size.set(smoke,smoke,1)).setPosition(x,y,z))
    }
    haze.instanceMatrix.needsUpdate=specks.instanceMatrix.needsUpdate=true
  }
}

export function alarm(j:Journey):Assembly {
  const root=body('alarm'),g=group(root)
  housing(g)
  const source=live(),sensor=live(),signal=live()
  const a=-1.39,b=2.72
  instrument(g,a,source);instrument(g,b,sensor)
  const marker=radial(g,-.32,31,-11.6)
  const bezel=ball(marker,[0,0,0],[10.69,4.63,5.85],'#8c8981',undefined,22)
  bezel.rotation.x=-.08
  ball(marker,[0,-.87,0],[9.46,4.13,4.74],signal,undefined,22)
  bake(g)
  const main=new T.MeshBasicMaterial({color:'#ffb370',transparent:true,opacity:.8,depthWrite:false})
  const side=main.clone()
  const light=group(root),scattered=group(root)
  const p=(a:number,d:number):P=>[d*Math.sin(a),0,d*Math.cos(a)]
  rod(light,p(a,9.5),p(a,-21.9),.3,main)
  rod(scattered,[0,0,0],p(b,9.4),.32,side)
  ball(scattered,[0,0,0],[1.74,1.74,1.74],side)
  // The moving highlights make the two directions legible in the cutaway.
  const flash=new T.MeshBasicMaterial({color:'#fff7c9',depthWrite:false,transparent:true})
  const direct=ball(light,[0,0,0],[1.62,1.62,1.62],flash)
  const bounce=ball(scattered,[0,0,0],[1.35,1.35,1.35],flash)
  const smoke=group(root)
  const drift=aerosol(smoke)
  return {root,update(v){
    const active=j.o.alarmSignal, powered=v.emergency
    const phase=v.time%1, pulse=.5+.5*Math.sin(tau*phase)
    const d=9.4-31*phase
    direct.position.set(d*Math.sin(a),0,d*Math.cos(a))
    bounce.visible=d<0&&d>-9.4
    bounce.position.set(-d*Math.sin(b),0,-d*Math.cos(b))
    led(source,powered,'#ff8045',1+pulse)
    led(sensor,powered&&active,'#ffad48',.8+1.46*pulse)
    led(signal,powered&&active,'#fb1206',.95+1.85*pulse)
    main.opacity=.54+.45*pulse
    side.opacity=.62+.35*pulse
    light.visible=powered;scattered.visible=powered&&active
    smoke.visible=active
    if(active)drift(v)
  }}
}
