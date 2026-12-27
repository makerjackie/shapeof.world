import * as T from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { bake, group, mat, mesh, rod, roundPath, tubeGeometry } from './kit'
import { CH, floorY, type Appliance, type Frame, type P } from './plan'
import { channels, ink, sample, visibleLink, type Connection, type Kind } from './links'
import type { Journey } from './journey'
import { bound, probeHeight, signal, smooth, zoneOf } from './model'
import { release } from './resources'
import { serviceEnds } from './street'
import { has } from './tour'

const activeColours = new Map(Object.keys(ink).map(k=>[k,new T.Color(ink[k as Kind])]))
const upstreamColour=new T.Color(0xffffff)
const colour=(k:Kind)=>activeColours.get(k)!
function on(line:Connection,j:Journey,v:Frame){
  const {kind:k,from:a,to:b}=line,f=v.flows
  if(k==='fire')return j.spraying
  if(k==='alarm')return j.alarmOn
  if(k==='rain'){
    if(has(a,'sump','pumpOutlet','break'))return v.pumping
    if(a==='trench')return (v.rain>0||v.flood>0)&&j.o.drain>0&&v.sump<1
    if(a==='stormMain')return j.o.drain>0&&(v.rain>0||v.street>0)||v.pumping
    return v.rain>0
  }
  if(k==='wireless')return j.net.wifi && (v.video || j.track==='packet')
  if(k==='data'){
    if(j.wholeEvening)return v.video&&has(b,'optical','fiberBase','fibre','media','ont','router','switch','patch','dataRun','livingPort','tv')
    if(has(a,'security','camera','bell','comms','entryBus'))return j.net.lan && (j.track==='call'||j.track==='answer'||j.track==='gate'||j.track==='broadcast'||v.step==='free')
    if(has(a,'isp','optical','fiberBase','fibre'))return j.net.fiber&&j.net.ont
    if(b==='roomPort'||b==='bedPort')return false
    if(has(b,'livingPort','tv','dataRun'))return j.net.wired&&v.powered.tv
    if(b==='patch'||b==='switch'||b==='desk')return j.net.router&&j.e.switchPowered
    return j.net.router && (b!=='router'||j.net.ont)
  }
  if(k==='power'){
    if(b==='transfer')return a==='genset'?v.backup:v.grid
    if(b==='emergencyBus')return a==='cells'?v.emergency&&!v.grid&&!v.backup:v.grid||v.backup
    if(b==='safeLight')return v.emergency
    if(b==='sumpPower')return j.e.feed.drainPower
    if(!v.grid)return false
    if(b==='light')return j.parkLights
    if(b==='pumpMotor')return j.boosterRunning
    if(b==='ev')return v.evs>0
    if(b==='lamp')return v.powered.lights
    if(b==='socket'||b==='outletRun')return v.powered.tv
    if(b==='outletJunction')return v.powered.tv||v.powered.router||j.e.switchPowered||j.e.ontPowered
    if(b==='split')return j.e.watts>j.e.wattsBy.cool+j.e.wattsBy.general
    if(has(b,'panel','transformer'))return v.emergency||j.parkLights||j.boosterRunning||j.e.watts>0||j.e.evKW>0
    if(b==='acRun')return v.powered.ac
    if(b==='dryer')return v.powered.hair
    if(b==='media')return j.e.switchPowered||j.e.ontPowered
    if(b in v.powered)return v.powered[b as Appliance]
    return j.e.watts>0
  }
  if(k==='vent')return j.w.total>0 || v.drainLps>0
  if(k==='air')return has(a,'hood','flue','hob')?v.powered.hob:a==='ac'?v.powered.ac:v.fan
  if(k==='waste') {
    if(has(a,'tub','plug'))return v.drainLps>0
    const wet=(f.shower>0||j.d.pond>0)&&v.clog<1
    if(a==='drain')return wet
    if(a==='trap')return wet&&v.seal>=.99999
    if(has(a,'washer','balconyStack','balconyFoot'))return f.washer>0
    if(has(a,'sink','kitchenStack','kitchenFoot'))return f.sink>0
    if(a==='basin')return f.basin>0
    if(a==='toilet')return j.d.flush>0
    return f.basin>0||v.drainLps>0 || wet && v.seal>=.99999||j.d.flush>0||a==='cleanout'&&(f.sink+f.washer>0)
  }
  if(has(b,'toilet','washer','sink','shower'))return f[b as 'toilet'|'washer'|'sink'|'shower']>0
  if(b==='basin')return f.basin>0
  if(has(b,'tub','bathTap'))return f.tub>0
  if(a==='shower')return f.shower>0
  if(b==='mixer')return f.shower+f.tub>0 && (k!=='fresh'||j.d.hot>39)
  if(k==='hot'||b==='heater')return f.sink+f.shower+f.tub>0
  const charging=v.pump&&j.d.reserve<j.o.reserve
  if(a==='vessel')return charging||j.w.fromVessel&&j.w.total>0
  if(j.w.boosted&&has(a,'inlet','waterMain','supplyTank','pump'))return v.pump&&(j.w.total>0||charging)
  return j.w.total>0
}

function ribbon(host:T.Group,lines:Connection[],width:number,opacity:number,z:number,reply=false) {
  if(!lines.length)return
  const points:number[]=[],colours:number[]=[],ids:string[]=[]
  for(const l of lines) {
    const c=colour(reply?'reply':l.kind)
    const path=roundPath(l.points,l.radius*2)
    for(const run of path.curves){
      const pts=run.getPoints(run instanceof T.LineCurve3?1:5)
      for(let n=1;n<pts.length;n++){
        points.push(...pts[n-1].toArray(),...pts[n].toArray())
        colours.push(c.r,c.g,c.b,c.r,c.g,c.b)
        ids.push(l.to)
      }
    }
  }
  const buffer=new LineSegmentsGeometry().setPositions(points).setColors(colours)
  const material=new LineMaterial({color:0xffffff,linewidth:width,vertexColors:true,transparent:true,depthTest:false,depthWrite:false,opacity,toneMapped:false})
  const path=new LineSegments2(buffer,material)
  path.renderOrder=z;path.userData.service=true
  path.userData.segmentNames=ids
  if(opacity<.3)path.raycast=()=>{}
  host.add(path)
}
/** Edges have one true metric centreline. Only their halos and markers get a minimum pixel width. */
function runs(host:T.Group,lines:Connection[],glass:boolean) {
  const bundle=group(host)
  const paint=new Map<Kind,T.MeshStandardMaterial>()
  for(const l of lines){
    if(!l.radius)continue
    let inkTube=paint.get(l.kind)
    if(!inkTube){
      inkTube=mat(ink[l.kind],.31,.29,{emissive:ink[l.kind],emissiveIntensity:.12})
      paint.set(l.kind,inkTube)
    }
    const path=roundPath(l.points,l.radius*2.2)
    const piece=mesh(bundle,tubeGeometry(path,l.radius,10),inkTube,undefined,l.to)
    piece.castShadow=false
    if(l.reach==='room' && l.radius>=.013 && l.length>.27){
      const a=sample(l,.033/l.length),b=sample(l,.067/l.length)
      rod(bundle,a,b,l.radius*1.22,0xc5ba96,l.to)
    }
  }
  bake(bundle)
  bundle.traverse(o=>{if(o instanceof T.Mesh)o.userData.service=glass})
}

class Dots{
  readonly count=1800
  readonly vertex=new Float32Array(this.count*3)
  readonly rgba=new Float32Array(this.count*4)
  readonly geo=new T.BufferGeometry()
  readonly mat=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,transparent:true,uniforms:{density:{value:1}},
    vertexShader:`attribute vec4 tint; varying vec3 c; uniform float density;
      void main(){ c=tint.rgb; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=tint.a*density; }`,
    fragmentShader:`varying vec3 c;
      void main(){float r=length(gl_PointCoord-vec2(.5))*2.;if(r>1.)discard;
        float spot=1.-smoothstep(.15,.43,r);
        float glow=pow(1.-r,2.);
        gl_FragColor=vec4(mix(c*2.45,vec3(3.4),spot*.78),min(1.,spot+.8*glow));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  readonly cloud=new T.Points(this.geo,this.mat)
  cursor=0
  constructor(parent:T.Group) {
    this.geo.setAttribute('position',new T.BufferAttribute(this.vertex,3).setUsage(T.DynamicDrawUsage))
    this.geo.setAttribute('tint',new T.BufferAttribute(this.rgba,4).setUsage(T.DynamicDrawUsage))
    this.cloud.frustumCulled=false;this.cloud.renderOrder=58
    this.cloud.raycast=()=>{}
    parent.add(this.cloud)
  }
  add(p:P,c:T.Color,s:number){
    if(this.cursor>=this.count)return
    this.vertex.set(p,3*this.cursor); c.toArray(this.rgba,4*this.cursor)
    this.rgba[4*this.cursor+3]=s;this.cursor++
  }
  show(density:number){
    this.mat.uniforms.density.value=density
    this.geo.setDrawRange(0,this.cursor)
    this.geo.attributes.position.needsUpdate=true;this.geo.attributes.tint.needsUpdate=true
    this.cursor=0
  }
}

/** Field sampled at a constant height, including the balcony behind the glazing. */
function coverage(parent:T.Group,j:Journey) {
  if(!j.net.router||!j.o.radio)return
  const lime=new T.Color('#7dfff1'),amber=new T.Color('#f4ba60'),poor=new T.Color('#e86468')
  const sampleColour=new T.Color()
  const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide})
  for(const [width,depth,x0,z0] of [[11.68,8.68,.05,-.05],[4.12,1.31,.3,5.2]]){
    const g=new T.PlaneGeometry(width,depth,Math.ceil(8*width),Math.ceil(8*depth))
    g.rotateX(-Math.PI/2)
    const p=g.attributes.position,col=new Float32Array(p.count*4)
    for(let i=0;i<p.count;i++){
      const x=x0+p.getX(i),z=z0+p.getZ(i)
      const rf=signal([x,probeHeight,z],j.o.router,j.o.wall,j.o.fillOpenings)
      const quality=bound((rf.dbm+82)/43)
      if(quality>.38)sampleColour.copy(amber).lerp(lime,(quality-.38)/.62)
      else sampleColour.copy(poor).lerp(amber,quality/.38)
      sampleColour.toArray(col,4*i)
      col[4*i+3]=.29+.1*(1-quality)+.26*Number(Math.abs((rf.dbm+150)%10)<.77)
    }
    g.setAttribute('color',new T.BufferAttribute(col,4))
    const layer=mesh(parent,g,m,[x0,floorY(j.o.floor)+probeHeight,z0])
    layer.castShadow=false;layer.renderOrder=8;layer.raycast=()=>{}
  }
}

function risers(j:Journey):Connection[]{
  const tracks:Connection[]=[]
  for(let i=0;i<3;i++){
    if((!j.o.zone&&i!==0)||j.layout.zone===i)continue
    const x=2.06+.09*i,z=-5.08, top=floorY([5,14,24][i])+1.14
    tracks.push({from:'waterBase',to:'water',kind:'fresh',reach:'shaft',points:[[x,-1.77,z],[x,top,z]],radius:.04,length:top+1.77,lengths:[0,top+1.77]})
  }
  return tracks
}

export function createFlows(j:Journey,gl:T.WebGLRenderer){
  const root=new T.Group()
  const dots=new Dots(root)
  const lines=group(root),trace=group(root),field=group(root)
  let fieldKey=''
  let previous='',travelled='',single:Connection[]=[]
  let showing:Connection[]=[]
  let visible=true
  const demandColour=new T.Color(0xffd277)
  function reset(g:T.Group){release(g);g.clear()}
  function update(v:Frame) {
    const {riding:ride}=j
    const reveal=v.mask&(CH.water|CH.power|CH.data|CH.rain|CH.air)
    const guided=j.ridingNow
    visible=Boolean(reveal||v.focus==='floor'||v.focus==='home')
    root.visible=visible
    if(!visible)return
    field.visible=v.focus==='wifi'&&!!(v.mask&CH.data)&&j.net.router&&j.o.radio
    if(field.visible){
      const key=[v.y,j.o.router,j.o.wall,j.o.fillOpenings].join(':')
      if(fieldKey!==key){fieldKey=key;reset(field);coverage(field,j)}
    }
    const key=[v.mask,j.topology,v.place,v.focus,v.ghost,j.track||'',guided?ride?.leg.line.reach:'',j.traceId,j.o.wall,j.o.fillOpenings,j.net.router,j.o.radio,j.net.wifi,j.net.connected].join(':')
    if(previous!==key){
      previous=key;travelled='';reset(lines);reset(trace)
      showing=j.layout.lines.filter(l=>visibleLink(v,l))
      if(has(v.focus,'trap','drain'))showing=showing.filter(l=>has(l.to,'trap','drain','branch','stack'))
      if(has(v.focus,'socket'))showing=showing.filter(l=>has(l.to,'socket','tv'))
      if(v.focus==='wifi'){
        showing=showing.filter(l=>l.kind==='wireless'||has(l.to,'media','ont','router','livingPort','bedPort','desk','roomPort'))
      }
      if(has(v.focus,'weight','foundation'))showing=[]
      if(guided && j.ride && ride){
        const chain=j.ride.legs.map(l=>l.line)
        showing=showing.filter(l=>chain.includes(l))
        for(const l of chain) if(l.reach===ride.leg.line.reach&&!showing.includes(l)) showing.push(l)
      }
      if(v.focus==='pressure'&&v.place==='tower'&&!guided){
        showing=showing.filter(l=>channels[l.kind]!=='water'||l.kind==='fresh'&&has(l.to,'water','meter','valve','coldTee','mixer','shower'))
        if(v.mask&CH.water)showing.push(...risers(j))
      }
      runs(lines,showing,v.ghost)
      if(v.place==='garage'||v.place==='site')serviceEnds(lines,showing,j.layout.p)
      if(!has(v.focus,'trap','drain','socket')&&reveal) {
        const access=showing.filter(l=>l.radius>0||l.kind==='wireless'&&j.o.radio&&j.net.router)
        ribbon(lines,access,v.mobile?6:7,.086,10)
        ribbon(lines,access,v.mobile?1.5:2.45,guided?.38:v.ghost?.79:.56,11)
      }
      if(j.traceId){
        const [a,b]=j.traceId.split('-')
        const active=showing.filter(l=>l.from===a&&l.to===b || l.from===b&&l.to===a)
        ribbon(lines,active,5,.96,15)
      }
    }
    const zoom=bound(12/Math.max(.5,v.distance),.22,2)
    // In a campus overview many short indoor links occupy the same few
    // pixels. Show the trunks in motion and reveal smaller runs on approach.
    const overview=smooth(v.span??0,35,144)
    for(const l of showing){
      if(!on(l,j,v)||!l.radius && l.kind!=='wireless'||v.focus==='pressure'&&l.to==='water'&&l!==j.layout.byId['waterBase-water'])continue
      if(guided||l.length<overview*2.9)continue
      const count=bound(Math.round(l.length/(v.place==='flat'?.93:4.8+overview*6.5)),1,12)
      const speed=channels[l.kind]==='power'?1.65:l.kind==='data'?1.1:.72
      for(let k=0;k<count;k++){
        const f=(v.time*speed+k)/count%1
        dots.add(sample(l,l.from==='vessel'&&v.pump?1-f:f),colour(l.kind),(v.mobile?8:8.5+zoom*1.4)*(1-overview*.25))
      }
    }
    if(guided&&ride){
      const key=ride.index+'-'+v.place+'-'+ride.leg.returning
      if(travelled!==key){
        reset(trace);travelled=key
        single=[ride.leg.line]
        ribbon(trace,single,v.mobile?8:12,.18,21,ride.leg.returning)
        ribbon(trace,single,v.mobile?3:4.25,.94,22,ride.leg.returning)
      }
      const upstream=j.track==='homeCable'&&ride.leg.reverse
      const c=upstream?upstreamColour:colour(ride.leg.returning?'reply':ride.leg.line.kind)
      const end=j.journeyLimit()
      const motion=end>ride.progress || end===1&&ride.progress===1
      for(let n=1;!upstream&&n<=6;n++){
        const t=ride.part+(ride.leg.reverse?1:-1)*n*.013
        if(t>0&&t<1&&motion)dots.add(sample(ride.leg.line,t),c,17-n*2)
      }
      dots.add(ride.point,motion?c:demandColour,33+Math.sin(v.time*5)*3)
    }
    if((v.focus==='home'||v.focus==='floor')&&v.corner>.22&&v.peel===0){
      for(const [k,z] of [3.42,3.53,3.91].entries()){
        if(k===0&&!v.powered.tv||k===1&&!v.powered.ac||k===2&&!j.net.wired)continue
        const f=(v.time*.37+k*.32)%1
        dots.add([-.25+f*.98,v.y-.026,z],colour(k===2?'data':'power'),v.focus==='home'?10:14)
      }
    }
    if(field.visible){
      dots.add(j.layout.p.phone,colour('wireless'),21)
      dots.add(j.layout.p.router,colour('reply'),17)
    }
    dots.show(gl.getPixelRatio())
  }
  return {root,update}
}
