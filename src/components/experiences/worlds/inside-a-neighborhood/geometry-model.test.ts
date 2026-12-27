import {describe,expect,it} from 'vitest'
import {Box3,BoxGeometry,Group,Line3,Mesh,MeshStandardMaterial,Ray,Raycaster,Texture,Vector3} from 'three'
import {bake,hitPart} from './batches'
import {bays,pillars,plugs} from './campus/layout'
import {carPose, rampY, run} from './campus/drive'
import {layout,channels,type Connection} from './links'
import {buildRide, names, travel} from './routes'
import {B1, floorY, hub, ROOF, type P} from './plan'
import {belowLiftPit,pileX,pileZ, rear, front,stairX} from './tower/mechanics'
import {Journey} from './journey'
import {select} from './selection'
import {layers,samplePosition} from './sections'

const vector=(q:P)=>new Vector3(...q)
const zone=(x:number,end:number,z:number,back:number,top=ROOF)=>new Box3(new Vector3(x,B1,z),new Vector3(end,top,back))
const obstacles=[
  zone(1.64,8.402,rear,front),
  ...stairX.map(x=>zone(x-1.55,x+1.55,rear,-4.55)),
  ...[-1.52,1.511,8.596,11.934,14.352].map(x=>zone(x-.20,x+.20,-10.73,-10.33)),
  ...pillars.map(({x,z})=>zone(x-.305,x+.305,z-.305,z+.305,-1.30)),
]
function spans(line:Connection){
  return line.points.slice(1).map((b,i)=>new Line3(vector(line.points[i]),vector(b)))
}
function intersects(box:Box3,segment:Line3) {
  if(box.containsPoint(segment.start)||box.containsPoint(segment.end))return true
  const ray=new Ray(segment.start,segment.delta(new Vector3()).normalize())
  const hit=ray.intersectBox(box,new Vector3())
  return hit&&hit.distanceToSquared(segment.start)<=segment.distanceSq()
}
function separation(a:Line3,b:Line3){
  const ray=new Ray(a.start,a.delta(new Vector3()).normalize())
  const u=new Vector3(),v=new Vector3()
  ray.distanceSqToSegment(b.start,b.end,u,v)
  if(a.start.distanceToSquared(u)>a.distanceSq()){
    b.closestPointToPoint(a.end,true,v);u.copy(a.end)
  }
  return u.distanceTo(v)
}

describe('compact static meshes',()=>{
  it('keeps the pick, dark paint, normals and mapped UVs on the same faces',()=>{
    const group=new Group(),shape=new BoxGeometry(.34,.78,.06)
    const matte=new MeshStandardMaterial({color:0x142331})
    const art=new MeshStandardMaterial({map:new Texture()})
    for(const [i,key] of ['first','second','label'].entries()){
      const item=new Mesh(shape,key==='label'?art:matte)
      item.userData.pick=key
      item.position.x=i
      item.rotation.y=.278
      group.add(item)
    }
    bake(group)
    group.updateMatrixWorld(true)
    expect(group.children.length).toBe(2)
    for(const [x,key] of ['first','second','label'].entries()){
      const ray=new Raycaster(new Vector3(x,.12,1),new Vector3(0,0,-1))
      const hit=ray.intersectObject(group,true)[0]
      expect(hitPart(hit)).toBe(key)
      const {normal,color}=(hit.object as Mesh).geometry.attributes
      expect(normal.array).toBeInstanceOf(Int16Array)
      expect(hit.normal?.x).toBeCloseTo(Math.sin(.278),4)
      if(key==='label'){
        expect(hit.uv?.y).toBeCloseTo(.5+.12/.78,5)
      }else{
        expect(hit.uv).toBeUndefined()
        expect(color.array).toBeInstanceOf(Uint16Array)
        expect(color.getX(0)).toBeCloseTo(matte.color.r,4)
      }
    }
  })
})

describe('coordinated routes and sections',()=>{
  it('keeps the surveyed runs out of the garage columns, lift cores and stairs',()=>{
    for(const floor of [1,12,24])for(const zoning of [true,false])for(const position of ['entry','living','study'] as const){
      const map=layout(floor,position,'bedroom',zoning)
      for(const line of map.lines){
        if(!line.radius)continue
        for(const s of spans(line))for(const box of obstacles){
          if(intersects(box.clone().expandByScalar(line.radius),s))
            throw Error('Service in reserved space: '+line.from+' to '+line.to)
        }
      }
      expect(map.p.socket[1]).toBeCloseTo(floorY(floor)+.33)
    }
  })
  it('separates unrelated service families, and gives gravity outlets a continuous fall',()=>{
    for(const selected of ['living','entry','study'] as const){
    const runs=layout(12,selected).lines.filter(a=>a.radius>0)
    for(const [i,a] of runs.entries()){
      if(a.kind==='waste'||a.kind==='rain'&&a.from!=='sump'){
        for(const s of spans(a))if(s.start.distanceTo(s.end)>.25)expect(s.end.y,a.from).toBeLessThan(s.start.y)
      }
      for(const b of runs.slice(i+1)){
        if(channels[a.kind]===channels[b.kind]&&a.kind!=='vent'&&b.kind!=='vent')continue
        if([a.from,a.to].some(k=>k===b.from||k===b.to))continue
        for(const pa of spans(a))for(const pb of spans(b)){
          if(separation(pa,pb)<.95*(a.radius+b.radius))
            throw Error(a.from+' → '+a.to+' intersects '+b.from+' → '+b.to)
        }
      }
    }
    }
  })
  it('reserves space for both emergency plinths and the second-source feeders',()=>{
    // Values are plan footprints, not required maintenance clearances.
    const bases:[P,number,number][]=[[hub.genset,4.58,1.916],[hub.emergencyBus,3.051,1.046]]
    for(const [[x,,z],w,d] of bases){
      expect(x+w/2).toBeLessThan(-17.875)
      expect(z+d/2).toBeLessThan(-25.635)
      for(const p of pillars)expect(Math.abs(p.x-x)>w/2+.305||Math.abs(p.z-z)>d/2+.305).toBe(true)
    }
    const map=layout(12)
    for(const mode of ['cells','genset','grid'] as const){
      const source={source:mode,vessel:false,hotOnly:false}
      const light=buildRide('standby',map,source)
      const sump=buildRide('dewatering',map,source)
      expect(light.ids[0]).toBe(mode)
      expect(sump.ids).not.toContain('cells')
      expect(sump.ids).not.toContain('emergencyBus')
      expect(travel(sump,1).point).toEqual(hub.sumpPower)
      expect(travel(light,1).point).toEqual(hub.safeLight)
    }
  })
  it('keeps the AC home run independent of the socket branch in both the graph and the simulation',()=>{
    const j=new Journey()
    j.enter('power')
    j.o.on.tv=true;j.o.on.ac=true;j.read()
    expect(j.e.powered.tv).toBe(true)
    j.change('sockets',false)
    expect(j.e.powered.tv).toBe(false)
    expect(j.e.powered.ac).toBe(true)
    expect(j.layout.lines.filter(l=>l.to==='acRun').map(l=>l.from)).toEqual(['main'])
    expect(j.layout.lines.filter(l=>l.to==='outletRun').map(l=>l.from)).toEqual(['outletJunction'])
  })
  it('joins every guided path, including both directions at the internet boundary',()=>{
    for(const floor of [1,5,6,14,15,24]){
      const map=layout(floor)
      for(const name of names){
        const ride=buildRide(name,map)
        for(const [i,l] of ride.legs.entries()){
          expect(l.end).toBeGreaterThan(l.start)
          expect(l.arrive).toBeGreaterThan(l.depart)
          expect(l.depart).toBeGreaterThanOrEqual(l.start)
          expect(l.arrive).toBeLessThanOrEqual(l.end+1e-10)
          if(l.before){
            const close=travel(ride,(l.start+l.depart)/2)
            expect(close.focus).toBe(l.node)
            expect(vector(close.point).distanceTo(vector(map.p[l.node]))).toBeLessThan(1e-5)
          }
          expect(l.start).toBeCloseTo(ride.legs[i-1]?.end??0)
          const p=travel(ride,l.start).point
          expect(vector(p).distanceTo(vector(map.p[l.node]))).toBeLessThan(1e-5)
        }
        expect(travel(ride,1).active).toBe(ride.ids.at(-1))
      }
      expect(buildRide('water',map).ids.includes('pump')).toBe(floor>5)
    }
  })
  it('keeps the vehicle footprint clear of pillars and aligns it with its own charger',()=>{
    expect(bays).toHaveLength(186)
    expect(plugs.map(b=>b.ev)).toEqual(Array.from({length:24},(_,i)=>i+1))
    expect(rampY(0)).toBe(0);expect(rampY(run)).toBe(B1)
    // Leave a clear 0.3 m beside the gate cabinet at the entrance.
    const lane=carPose(.02).x
    expect(hub.gate[0]-.176-lane-.99).toBeGreaterThan(.3)
    expect(lane-.99+40.75).toBeGreaterThan(.5)
    let clearance=Infinity
    for(let i=0;i<=2500;i++){
      const c=carPose(i/2500),cs=Math.cos(c.yaw),sn=Math.sin(c.yaw)
      const pad=.305*(Math.abs(cs)+Math.abs(sn))
      for(const p of pillars){
        const dx=p.x-c.x,dz=p.z-c.z
        clearance=Math.min(clearance,Math.max(Math.abs(cs*dx-sn*dz)-.99-pad,Math.abs(sn*dx+cs*dz)-2.345-pad))
      }
    }
    expect(clearance).toBeGreaterThan(.90)
    const end=carPose(1)
    expect(vector([end.x,end.y,end.z]).distanceTo(vector(hub.parking))).toBeLessThan(1e-10)
    expect(plugs[0].x).toBeCloseTo(end.x,10);expect(plugs[0].z).toBeCloseTo(end.z,10)
  })
  it('samples real pile centres and parking bays, or snaps to the demonstration detail',()=>{
    const j=new Journey()
    const choose=(place:'garage'|'site'|'flat',p:P)=>{
      j.visit(place);j.choosing=true;select(j,'',p)
      return samplePosition(j)
    }
    for(const place of ['garage','site'] as const){
      const [x,,z]=choose(place,[3,-4.24,-1.4])
      expect(j.sample).toBe('tower');expect(pileX).toContain(x);expect(pileZ).toContain(z)
    }
    for(const x of [1.5,4.5,7.5]){
      const [x1,y1,z1]=choose('garage',[x,-4.2,-9.3])
      expect(belowLiftPit(x1,z1)).toBe(false)
      expect(Math.hypot(x1-x,z1+9.3)).toBeCloseTo(3)
      expect(y1).toBe(B1)
    }
    const [x,,z]=choose('garage',[-9.5,-5.2,30])
    expect(j.sample).toBe('parking')
    expect(bays.some(b=>b.x===x&&b.z===z)).toBe(true)
    choose('flat',[3.8,34.55,-2.1]);expect(j.sample).toBe('bath')
    expect(choose('flat',[-4.3,34.55,-3])[2]).toBe(3.66)
    for(const list of Object.values(layers)){
      expect(new Set(list.map(([key])=>key)).size).toBe(list.length)
    }
    expect(layers.parking.reduce((s,l)=>s+l[3],0)).toBe(810)
    expect(layers.tower.reduce((s,l)=>s+l[3],0)).toBe(3050)
    expect(layers.living.reduce((s,l)=>s+l[3],0)).toBe(180)
    expect(layers.bath.reduce((s,l)=>s+l[3],0)).toBe(180)
    expect(layers.garden.reduce((s,l)=>s+l[3],0)).toBe(1300)
  })
})
