import { afterAll, expect, it } from 'vitest'
import * as T from 'three'
import { bus } from './bus'
import { frame } from './camera'
import { fairing } from './fairing'
import { FAIRING, flight, mirrorLayout, OPTICS, primary, SUN, vertex } from './model'
import { optics } from './optics'
import { shield } from './shield'
import { initial, opticsView, pose as attitude, sectionAt, transition, wingsReady } from './story'

const basic = new T.MeshBasicMaterial(), gold = new T.MeshBasicMaterial(), foil = new T.MeshBasicMaterial()
const payload = new T.Group(), rocket = new T.Group()
const pose = [optics(payload,basic,gold),bus(payload,basic),shield(payload,basic,foil)]
const housing=fairing(rocket,basic)

function set(t: number) {
  const f=flight(t)
  for(const apply of pose) apply(f)
  payload.updateMatrixWorld(true)
}

function vertices(group: T.Object3D, include: (m:T.Mesh)=>boolean, visit: (p:T.Vector3)=>void) {
  const p=new T.Vector3()
  group.traverseVisible(o => {
    if (!(o instanceof T.Mesh) || !include(o)) return
    const v=o.geometry.getAttribute('position')
    for(let j=0;j<v.count;j++) visit(p.fromBufferAttribute(v,j).applyMatrix4(o.matrixWorld))
  })
}

afterAll(() => {
  for (const g of [payload,rocket]) g.traverse(o => {
    if(o instanceof T.Mesh || o instanceof T.LineSegments) { o.geometry.dispose(); o.material.dispose() }
  })
})

it('fits the actual folded mesh inside the 4.57 m launcher envelope throughout closure and jettison', () => {
  set(0)
  const bounds = new T.Box3().setFromObject(payload,true)
  let radius=0, inner=Infinity, stage=-Infinity
  vertices(payload,()=>true,p=>{radius=Math.max(radius,Math.hypot(p.x,p.z))})
  expect(radius*2).toBeLessThan(4.57)
  expect(bounds.min.y).toBeGreaterThan(FAIRING.floor)
  expect(bounds.max.y-FAIRING.floor).toBeLessThan(16.19)
  for(let i=0;i<=96;i++) {
    housing(Math.min(1,i/64),Math.max(0,(i-64)/32))
    rocket.updateMatrixWorld(true)
    vertices(rocket,m=>m.name==='Fairing half',p=>{
      if (p.y>bounds.min.y-.1 && p.y<bounds.max.y+.1) inner=Math.min(inner,Math.hypot(p.x,p.z))
    })
    vertices(rocket,m=>m.name==='Launch adapter',p=>{ stage=Math.max(stage,p.y) })
  }
  expect(inner).toBeGreaterThan(FAIRING.payload/2)
  expect(stage).toBeLessThan(bounds.min.y)
})

const support = (m:T.Mesh) => m.name.endsWith('spar') || m.name.includes('lower legs')

it('keeps all secondary support triangles outside the actual stowed cover boxes', () => {
  set(0)
  const covers:T.Box3[]=[]
  payload.traverseVisible(m=>{
    if(m.name==='Membrane cover') covers.push(new T.Box3().setFromObject(m,true))
  })
  expect(covers).toHaveLength(4)
  const tri=new T.Triangle()
  payload.traverseVisible(m=>{
    if(!(m instanceof T.Mesh) || !support(m)) return
    const pos=m.geometry.attributes.position, index=m.geometry.index!
    const point=(p:T.Vector3,i:number) => p.fromBufferAttribute(pos,index.getX(i)).applyMatrix4(m.matrixWorld)
    for(let j=0;j<index.count;j+=3) {
      point(tri.a,j)
      point(tri.b,j+1)
      point(tri.c,j+2)
      if(covers.some(box=>box.intersectsTriangle(tri))) throw new Error(m.name+' touches the cover')
    }
  })
})

it('keeps all secondary links clear of the reflecting surface', () => {
  const centres=mirrorLayout().filter(m=>!m.wing)
  let gap=Infinity
  for(let i=0;i<=120;i++) {
    const t=.779+.082*i/120
    set(t)
    vertices(payload,support,p=>{
      const y=p.y-vertex.y-OPTICS.lift
      for (const c of centres) {
        const u=Math.abs(c.x-p.x),v=Math.abs(c.y-y)
        if (v>.661 || u*Math.sqrt(3)/2+v/2>.665) continue
        gap=Math.min(gap,Math.abs(p.z-vertex.z-primary(p.x,y)[2]))
      }
    })
  }
  expect(gap).toBeGreaterThan(.04)
})

it('does not let the moving optical faces sweep across a fixed segment', () => {
  const fixed=mirrorLayout().filter(m=>!m.wing)
  let nearest=Infinity
  for(let i=0;i<=90;i++) {
    set(.895+.105*i/90)
    vertices(payload,m=>m.material===gold && m.parent!.position.x!==0,p=>{
      const x=p.x, y=p.y-vertex.y-OPTICS.lift
      const offset=Math.abs(p.z-vertex.z-primary(x,y)[2])
      if(offset>.019) return
      // Projected hexagons shrink slightly near the rim.
      const scale=1-(x*x+y*y)/(6*OPTICS.radius**2)
      for(const c of fixed) {
        const a=Math.abs(x/scale-c.x), b=Math.abs(y/scale-c.y)
        nearest=Math.min(nearest,Math.max(b,Math.sqrt(3)*a/2+b/2)-OPTICS.flat/2)
      }
    })
  }
  expect(nearest).toBeGreaterThan(.002)
})

it('keeps both turning wings behind the same solar shadow throughout the two locks', () => {
  set(wingsReady)
  const light = new T.Vector3(...SUN).normalize()
  const axis = new T.Vector3(), footprint = new T.Box3()
  const wings = payload.getObjectsByProperty('name','Mirror mount').filter(g => g.position.x !== 0)
  expect(wings).toHaveLength(2)
  // Project each vertex's entire circle around its vertical hinge onto y=0.
  // This bounds even the intermediate angles that a discrete scrub skips.
  for (const wing of wings) {
    wing.getWorldPosition(axis)
    vertices(wing,()=>true,p=>{
      const r = Math.hypot(p.x-axis.x, p.z-axis.z)
      p.set(axis.x,p.y,axis.z).addScaledVector(light,-p.y/light.y)
      footprint.expandByPoint(p.addScalar(-r))
      footprint.expandByPoint(p.addScalar(2*r))
    })
  }
  const { min, max } = footprint
  expect(min.x).toBeGreaterThan(-4.5)
  expect(max.x).toBeLessThan(2.6)
  expect(min.z).toBeGreaterThan(-.8)
  expect(max.z).toBeLessThan(2.9)
  // Probe the margins of that larger rectangle and the central aperture.
  // The platform blocks rays that pass through the cutout for the tower.
  const blockers = ['Service platform','Five Kapton membranes'].map(s=>payload.getObjectByName(s) as T.Mesh)
  const ray = new T.Raycaster()
  ray.ray.direction.copy(light)
  for (const x of [-4.5,-.62,0,.62,2.6]) for (const z of [-.8,0,.8,2.9]) {
    ray.ray.origin.set(x,0,z).addScaledVector(light,-2)
    expect(ray.intersectObjects(blockers,false).length, x+','+z).toBeGreaterThan(0)
  }
})

it('draws both full outer faces and all five rims before exposing the folded stack', () => {
  const mesh=payload.getObjectByName('Five Kapton membranes') as T.Mesh
  const {index,attributes,drawRange}=mesh.geometry
  const stride=attributes.position.count/5
  const count=index!.count
  set(.215)
  const folded=drawRange.count
  expect(folded).toBeLessThan(count)
  const layers=[0,0,0,0,0]
  let hiddenEdge=false
  for (let i=0;i<count;i++) {
    const v=index!.getX(i)
    if (i<folded) layers[Math.floor(v/stride)]++
    else if (Math.abs(attributes.uv.getX(v))===1 || Math.abs(attributes.uv.getY(v))===1) hiddenEdge=true
  }
  expect(layers[0]).toBe(count/5)
  expect(layers[4]).toBe(count/5)
  expect(layers.every(n=>n>0)).toBe(true)
  expect(hiddenEdge).toBe(false)
  for (const t of [.412,.525,.722,1]) {
    set(t)
    expect(drawRange.count).toBeGreaterThanOrEqual(count)
  }
  set(.29)
  expect(drawRange.count).toBe(folded)
})

it('reproduces both the moving meshes and the fold lines on a backwards seek', () => {
  const snapshot=() => {
    const state:number[]=[]
    payload.traverse(o=>{
      if(o instanceof T.Mesh || o instanceof T.LineSegments) {
        state.push(...o.matrixWorld.elements,Number(o.visible))
        if(o.material===foil || o instanceof T.LineSegments) {
          const a=o.geometry.attributes.position.array
          for(let k=0;k<a.length;k+=19) state.push(a[k])
        }
      }
    })
    return state
  }
  set(.487)
  const before=snapshot()
  for(const t of [.803,1,.736,.445,0,.487]) set(t)
  expect(snapshot()).toEqual(before)
})

it('frames the physical extremities between the phone title and transport, including during the swing', () => {
  const camera = new T.PerspectiveCamera(29,1,.4,240)
  const projection = new T.Matrix4(), p = new T.Vector3()
  const bounds = new T.Box3()
  // The short portrait layout moves the instruction next to the day,
  // leaving a single title line above the moving payload.
  for (const t of [0,.026,.032,.082,.156,.227,.31,.433,.44,.573,.604,.65,.719,.779]) {
    set(t)
    for (const [width,height,top,bottom] of [[390,844,155,680],[360,780,102,641],[360,640,102,501],[320,568,80,447],[320,518,80,397]]) {
      frame(camera,{ close:1,release:1,time:t },width,height)
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      bounds.makeEmpty()
      vertices(payload,()=>true,v=>bounds.expandByPoint(p.copy(v).applyMatrix4(projection)))
      expect(bounds.min.x).toBeGreaterThan(-.97)
      expect(bounds.max.x).toBeLessThan(.97)
      expect((1-bounds.max.y)*height/2).toBeGreaterThan(top)
      expect((1-bounds.min.y)*height/2).toBeLessThan(bottom)
      if (t===0) expect((bounds.max.y-bounds.min.y)/2).toBeGreaterThan(.6)
      if (t===.779) expect((bounds.max.x-bounds.min.x)/2).toBeGreaterThan(.9)
    }
  }
})

it('keeps the entire telescope on screen during array deployment, the tray swing and the mirror close', () => {
  const camera=new T.PerspectiveCamera(29,1,.4,240)
  const projection=new T.Matrix4(), p=new T.Vector3(), bounds=new T.Box3()
  const sizes=[[1440,900],[1280,720],[1024,768],[844,390],[667,375]]
  const moments=[0,.024,.054,.067,.082,.107,.132,.19,.227,.234,.31,.44,.518,.532,.57,.646,.719,.779,.825,.843,.877,.918,.945,.991,1]
  for(const t of moments) {
    set(t)
    for(const [w,h] of sizes) {
      frame(camera,{close:1,release:1,time:t},w,h)
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      bounds.makeEmpty()
      vertices(payload,()=>true,v=>bounds.expandByPoint(p.copy(v).applyMatrix4(projection)))
      const context=w+'x'+h+' / '+t
      expect(bounds.min.x,context).toBeGreaterThan(-.97)
      expect(bounds.max.x,context).toBeLessThan(.97)
      expect(bounds.max.y,context).toBeLessThan(.925)
      expect(bounds.min.y,context).toBeGreaterThan(-.77)
      expect(bounds.min.z,context).toBeGreaterThan(-1)
      expect(bounds.max.z,context).toBeLessThan(1)
    }
  }
})

it('keeps the strut clear of the sound button and the closed wings above the rail in landscape', () => {
  const camera = new T.PerspectiveCamera(29,1,.4,240)
  const projection = new T.Matrix4()
  const telescope = payload.getObjectByName('Optical telescope')!
  for (const t of [0,.25,.51429,.76,.9,1]) {
    const view = opticsView(attitude({step:'wings', t}))
    set(view.time)
    for (const [w,h] of [[844,390],[667,375]]) {
      frame(camera,view,w,h)
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const bounds = new T.Box3()
      vertices(t === 1 ? payload : telescope,()=>true,p=>bounds.expandByPoint(p.applyMatrix4(projection)))
      expect((1-bounds.max.y)*h/2, w+' / '+t).toBeGreaterThan(50)
      if (t === 1) expect((1+bounds.min.y)*h/2).toBeGreaterThan(55)
    }
  }
})

it('follows the upper secondary joint out of the thermal cutaway without clipping it', () => {
  const camera = new T.PerspectiveCamera(29,1,.4,240)
  const projection = new T.Matrix4()
  const telescope = payload.getObjectByName('Optical telescope')!
  const target = attitude(initial('wings'))
  for (const t of [0,1]) for (const u of [0,.18,.19,.2,.31,.44,.52,.56,.58,.59,.6,.61,.63,.7,.8,.89,.96,1]) {
    const state = transition(attitude({step:'heat',t}),target,u)
    if (sectionAt(state.heat,state.layers).isolated === 1) continue
    const view = opticsView(state)
    set(view.time)
    for (const [w,h,top] of [[1440,900,64],[390,844,205],[360,640,179],[844,390,39],[667,375,39]]) {
      frame(camera,view,w,h)
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const bounds = new T.Box3()
      vertices(telescope,()=>true,p=>bounds.expandByPoint(p.applyMatrix4(projection)))
      expect((1-bounds.max.y)*h/2, w+' / '+u).toBeGreaterThan(top)
      expect(bounds.min.x).toBeGreaterThan(-1)
      expect(bounds.max.x).toBeLessThan(1)
    }
  }
})
