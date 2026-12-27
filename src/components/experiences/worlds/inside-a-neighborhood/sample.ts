import * as T from 'three'
import { bake, ball, box, group, mat, mesh, rod } from './kit'
import { random, TAU } from './flat/forms'
import { oakFinish } from './flat/floors'
import type { Assembly, P } from './plan'
import type { Sample } from './tour'
import type { Journey } from './journey'
import { layerStart, layers, samplePosition } from './sections'

/** A 1 × 1 m core from the active storey. Each part's local origin is the top of its own layer. */
function ported(g:T.Group,d:number,ink:string,pick:string,r=.044){
  const s=new T.Shape()
  s.moveTo(-.5,-.5);s.lineTo(.5,-.5);s.lineTo(.5,.5);s.lineTo(-.5,.5);s.closePath()
  const hole=new T.Path()
  hole.absarc(0,0,r,0,TAU,true)
  s.holes.push(hole)
  const shape=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:32})
  shape.rotateX(-Math.PI/2);shape.translate(0,-d,0)
  return mesh(g,shape,ink,undefined,pick)
}
function diamond(g:T.Group,x:number,y:number,z:number,r:number,h:number,ink:string){
  const a=mat(ink,.29,.52)
  const ring=new T.RingGeometry(r-.006,r,40)
  ring.rotateX(-Math.PI/2)
  mesh(g,ring,a,[x,y,z],'drain')
  const tube=new T.CylinderGeometry(r,r,h,40,1,true)
  a.side=T.DoubleSide
  mesh(g,tube,a,[x,y-h*.5,z],'drain')
}
function stone(g:T.Group,d:number,color:string,key:string,n:number,opening:boolean) {
  if(opening)ported(g,d,color,key)
  else box(g,[0,-d/2,0],[1,d,1],color,.002,key)
  const r=random(172+n)
  const grain=new T.Color(color)
  const choices=[.64,.82,1.17,1.34].map(k=>grain.clone().multiplyScalar(k))
  // Broken aggregate visible along the vertical saw cuts.
  const grains=new T.BufferGeometry(),points:number[]=[],normals:number[]=[],cols:number[]=[]
  const v=new T.Vector3()
  for(let side=0;side<4;side++){
    const turn=side*Math.PI/2,dx=Math.cos(turn),dz=Math.sin(turn)
    for(let i=0;i<Math.min(1000,Math.ceil(d*1900));i++){
      const centre=(r()-.5)*.98, depth=-d*(.12+.76*r()),radius=Math.min(d*.10,.002+r()*.008)
      const c=choices[Math.floor(r()*4)]
      const vertex=(a:number,y:number)=>{
        v.set(dx*a-dz*.50021,y,dz*a+dx*.50021)
        points.push(v.x,v.y,v.z);normals.push(-dz,0,dx);cols.push(c.r,c.g,c.b)
      }
      vertex(centre-radius,depth-radius*.23);vertex(centre+.68*radius,depth-radius*.56)
      vertex(centre+.31*radius,depth+radius*.69)
    }
  }
  grains.setAttribute('position',new T.Float32BufferAttribute(points,3))
  grains.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  grains.setAttribute('color',new T.Float32BufferAttribute(cols,3))
  mesh(g,grains,mat(0xffffff,.85,0,{vertexColors:true}),undefined,key)
}
function reinforcing(g:T.Group,d:number,massive:boolean) {
  const r=massive?.010:.005, steel=mat('#785846',.45,.67)
  const cover=massive?.055:.024
  for(let k=0;k<6;k++)for(const y of [-cover,-d+cover]){
    const a=(k-2.5)*.171,inward=y>-d/2?y-2*r:y+2*r
    rod(g,[a,y,-.501],[a,y,.501],r,steel,'rebar',12)
    rod(g,[-.501,inward,a],[.501,inward,a],r,steel,'rebar',12)
  }
}
function oak(g:T.Group){
  const surface=oakFinish()
  for(let row=0;row<6;row++){
    const geo=new T.BoxGeometry(1,.014,1/6-.0008)
    const z=-.5+(row+.5)/6,p=geo.attributes.position
    for(let i=0;i<p.count;i++)geo.attributes.uv.setXY(i,(p.getX(i)+.24)/3.72,(p.getZ(i)+3.88+z)/2.88)
    mesh(g,geo,surface,[0,-.007,z],'corner')
    for(const side of [-1,1])for(let s=0;s<3;s++){
      box(g,[side*.50012,-.004-.003*s,z],[.0004,.00068,1/6-.001],s%2?'#a4794c':'#e6b783',0,'corner')
    }
  }
}
function finish(g:T.Group){
  // Open a strip of screed to reveal the original three conduits.
  for(const [a,b] of [[-.50,-.335],[-.057,.177],[.31,.50]]){
    box(g,[0,-.022,(a+b)/2],[1,.044,b-a],'#c3b9a8',.001,'screed')
  }
  for(const [i,z] of [-.24,-.13,.25].entries()){
    const data=i===2, name=data?'dataRun':'outletRun',fill=data?'#8664a9':'#d96b2b'
    rod(g,[-.498,-.021,z],[.498,-.021,z],.011,fill,name,24)
    for(const x of [-.47,-.235,.24,.47]){
      rod(g,[x-.012,-.021,z],[x+.012,-.021,z],.013,'#6d6861',name,16)
      box(g,[x,-.036,z],[.036,.008,.067],'#676862',.002,name)
    }
    for(const s of [-1,1]){
      rod(g,[s*.498,-.021,z],[s*.502,-.021,z],.0098,'#382d28',name,16)
      if(data){
        const pairs=['#e39948','#4077bc','#379a72','#8f6550']
        for(let k=0;k<4;k++)for(const side of [-1,1]){
          const a=k*TAU/4+side*.381
          const y=-.021+Math.cos(a)*.0058,w=z+Math.sin(a)*.0058
          rod(g,[s*.501,y,w],[s*.503,y,w],.00191,side<0?pairs[k]:'#f5efe3',name,8)
        }
      }else for(let k=0;k<3;k++){
        const y=-.021+Math.cos(k*TAU/3)*.005,w=z+Math.sin(k*TAU/3)*.005
        rod(g,[s*.501,y,w],[s*.503,y,w],.0037,['#b87443','#5278a0','#b29850'][k],name,8)
      }
    }
  }
}
function wet(g:T.Group,i:number,d:number,color:string,key:string) {
  if(i===0){
    // Split a tile grid about the grate, with an inward fall of 1.4%.
    const slots=[-.5,-.28,-.06,.06,.28,.5]
    const y=(x:number,z:number)=>-.013+.014*Math.hypot(x,z)
    for(let a=0;a<5;a++)for(let b=0;b<5;b++){
      if(a===2&&b===2)continue
      const x0=slots[a]+.0006,x1=slots[a+1]-.0006,z0=slots[b]+.0006,z1=slots[b+1]-.0006
      const tile=new T.BoxGeometry(x1-x0,.010,z1-z0,3,1,3).translate((x1+x0)/2,-.005,(z1+z0)/2)
      const p=tile.attributes.position
      for(let n=0;n<p.count;n++)p.setY(n,p.getY(n)+y(p.getX(n),p.getZ(n)))
      tile.computeVertexNormals()
      mesh(g,tile,mat((a+b)%3===0?'#b3c4bb':'#ccd9cd',.27,.09),undefined,'tiles')
    }
    const steel=mat('#b7bbba',.22,.74)
    box(g,[0,-.019,0],[.119,.012,.119],steel,.003,'drain')
    box(g,[0,-.0125,0],[.103,.001,.103],'#16242a',.001,'drain')
    for(let n=-6;n<=6;n++)box(g,[n*.0079,-.011,0],[.004,.002,.101],steel,.001,'drain')
    diamond(g,0,-.024,0,.042,.063,'#b3b5bc')
    return
  }
  if(i===1){
    const item=ported(g,d,color,key)
    const p=item.geometry.attributes.position
    for(let n=0;n<p.count;n++)if(p.getY(n)>-.0001)p.setY(n,-.013+.014*Math.hypot(p.getX(n),p.getZ(n)))
    item.geometry.computeVertexNormals()
    return
  }
  if(i===2){
    ported(g,d,color,key)
    box(g,[0,.048,-.499],[1,.1,.002],color,0,key)
    box(g,[-.499,.048,0],[.002,.1,1],color,0,key)
    diamond(g,0,.001,0,.057,.005,'#23655f')
  }else {
    stone(g,d,color,key,i,true)
    if(i===4){
      reinforcing(g,d,false)
      diamond(g,0,-d,0,.031,.114,'#d9dedb')
    }
  }
}
function planting(g:T.Group,depth:number) {
  stone(g,depth,'#76513b','plantSoil',5,false)
  const rnd=random(18837)
  for(let i=0;i<52;i++){
    const x=(rnd()-.5)*.93,z=(rnd()-.5)*.92
    const h=.022+.077*rnd()
    ball(g,[x,0,z],[h*1.8,h*.85,h*1.6],['#896645','#9d734d','#74482d'][i%3],'plantSoil',7)
    if(i%2)continue
    const stalk=group(g,[x,0,z],'plantSoil')
    stalk.rotation.y=rnd()*TAU
    for(let f=0;f<11;f++){
      const phi=2.4*f, w=.01+.02*rnd(),a=.056+rnd()*.071, u=Math.cos(phi),v=Math.sin(phi)
      const leaf=ball(stalk,[a*.6*u,.065+rnd()*.095,.6*a*v],[w,.167,.055],['#44734d','#7f984b','#6e823c','#a9b667'][f%4],'plantSoil',7)
      leaf.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(a*u,.08,a*v).normalize())
    }
    if(i%6===0)for(let p=0;p<4;p++){
      const a=(rnd()-.5)*.155,b=(rnd()-.5)*.155
      rod(stalk,[a,.122,b],[a*1.3,.25,b*1.3],.003,'#64743d')
      for(let n=0;n<6;n++)ball(stalk,[a*1.3+.018*Math.cos(n*TAU/6),.255,b*1.3+.018*Math.sin(n*TAU/6)],[.027,.022,.019],
        i%4===0?'#fce6b6':'#b6acd8','plantSoil',6)
      ball(stalk,[a*1.3,.259,b*1.3],[.021,.021,.021],'#ca8530','plantSoil',7)
    }
  }
}
function populate(root:T.Group,region:Sample) {
  return layers[region].map(([key,,,mm,color],i)=>{
    const g=group(root,undefined,key),d=mm/1000
    if(region==='living'&&i===0)oak(g)
    else if(region==='living'&&i===2)finish(g)
    else if(region==='bath')wet(g,i,d,color,key)
    else if(region==='garden'&&i===0)planting(g,d)
    else if(region==='garden'&&i===1){
      const chips=['#bdaf98','#a39183','#726758','#f0dfce']
      const rnd=random(39)
      for(let k=0;k<18;k++)for(let x=0;x<18;x++){
        const r=.05+.027*rnd()
        ball(g,[(x+.5)/18-.5,-.044,(k+.5)/18-.5],[r,.077,r],chips[Math.floor(rnd()*4)],key,6)
      }
      box(g,[0,-.002,0],[1,.004,1],'#ece9d2',0,key)
    }
    else if(region==='tower'&&i===2){
      rod(g,[0,-d,0],[0,0,0],.45,color,'pile',48)
      for(let n=0;n<16;n++){
        const x=Math.sin(n*TAU/16)*.386,z=Math.cos(n*TAU/16)*.386
        rod(g,[x,-d-.002,z],[x,.06,z],.013,'#754834','rebar')
      }
    }else{
      if(mm>26)stone(g,d,color,key,i,false)
      else box(g,[0,-d*.5,0],[1,d,1],color,.0008,key)
      if(key==='raft'||key==='slab'||key==='roofSlab'||key==='baseSlab')reinforcing(g,d,mm>315)
      if(region==='parking'&&i===0){
        box(g,[.346,.0012,0],[.132,.0024,.997],'#f2e6c1',0,key)
        for(let k=0;k<21;k++)box(g,[-.12,.00061,(k-10)*.046],[.23,.001,.018],'#5b7175',0,key)
      }
      if(region==='tower'&&i===0){
        box(g,[0,.184,0],[.2,.368,1],'#ccc7be',.002,'shear')
        for(let n=0;n<6;n++)for(const s of [-.063,.063]){
          const z=(n-2.5)*.174
          rod(g,[s,.368,z],[s,.49,z],.008,'#87543c','rebar')
        }
      }
      if(key==='roofSlab'){
        for(const z of [-.23,-.06]){
          rod(g,[-.5,-.528,z],[.5,-.528,z],.05,z<-.2?'#a34e42':'#9eb7c0',z<-.2?'sprinkler':'grate',26)
          for(const x of [-.32,.32])rod(g,[x,-.35,z],[x,-.533,z],.009,'#797465','tray')
        }
      }
    }
    bake(g)
    return g
  })
}
export function createSections(j:Journey):Assembly{
  const root=new T.Group()
  const types=new Map<Sample,T.Group[]>()
  let visible:Sample|undefined
  return {root,update(v){
    if(visible!==j.sample){
      if(visible)types.get(visible)?.forEach(g=>g.visible=false)
      visible=j.sample
      if(!types.has(visible))types.set(visible,populate(root,visible))
      types.get(visible)!.forEach(g=>g.visible=true)
    }
    root.position.fromArray(samplePosition(j))
    types.get(visible)!.forEach((g,i)=>{g.position.y=layerStart(visible!,i,v.progress)})
  }}
}
