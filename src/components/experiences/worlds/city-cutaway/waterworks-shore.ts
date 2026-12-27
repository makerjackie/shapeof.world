import * as T from 'three'
import { seeded, TAU, type Workshop, type XYZ } from './workshop'
import { grove } from './waterworks-finish'
import type { WetWorks } from './waterworks-water'

const waterline = 10.14
function land(x: number, z: number) {
  const rise = Math.hypot((x + 109.62) / 8.31, (z + 15.81) / 15.38)
  const fold = .22 * Math.sin(z*.57 + x*.19) + .19 * Math.sin(x*1.1 + .6*z) + .087 * Math.sin(z*1.72 - x*2.41)
  const shore = (rise - .947) * 10.63 + fold * 2.22
  const wall = T.MathUtils.smoothstep(x, -104.5, -101.4) * (1 - T.MathUtils.smoothstep(Math.abs(z+17.8), 3.96, 6))
  const ridge = Math.max(0,-x-114)*.43 + Math.max(0,Math.abs(z+15.81)-13.4)*.206
  const crest = 3.73 + 1.35*Math.sin(z*.57-.12*x) + .88*Math.sin(x*1.17) + ridge*.52
  return waterline + T.MathUtils.lerp(Math.min(crest + fold*1.7,Math.max(-2.21,shore)), -2.34, wall)
}

/** Retain the irregular shore in one gridded mesh and close its cut edges down to the plinth. */
function banks(parent: T.Group, mobile: boolean) {
  const nx = mobile ? 34 : 52, nz = nx * 2
  const coords: number[] = [], colors: number[] = [], indices: number[] = []
  const color = new T.Color(), grass = new T.Color(0x364b3b)
  const rng = seeded(1643)
  const append = (x:number, y:number, z:number) => {
    coords.push(x,y,z)
    color.setHex(0x877b67).lerp(grass,T.MathUtils.smoothstep(y,waterline+.3,waterline+1.5))
    color.multiplyScalar(.69 + rng() * .42)
    colors.push(color.r, color.g, color.b)
  }
  for (let j = 0; j <= nz; j++) {
    const z = -35.86 + 40.78*j/nz
    for (let i = 0; i <= nx; i++) {
      const x = -119.9 + 21.08*i/nx
      append(x,land(x,z),z)
      if (!i || !j) continue
      const p = j*(nx+1) + i
      indices.push(p-nx-2,p-1,p,p-nx-2,p,p-nx-1)
    }
  }
  const edge: number[] = []
  for (let i=0; i<nx; i++) edge.push(i)
  for (let j=0; j<nz; j++) edge.push(j*(nx+1)+nx)
  for (let i=nx; i>0; i--) edge.push(nz*(nx+1)+i)
  for (let j=nz; j>0; j--) edge.push(j*(nx+1))
  // Continue the strata through adjacent faces without stretching the grass.
  const strata=[0x23352e,0x3a3833,0x554937,0x4d4339,0x364047,0x303c45,0x24313f,0x192b39]
  for (let i=0; i<edge.length; i++) {
    const k=coords.length/3
    for (const n of [3*edge[i],3*edge[(i+1)%edge.length]]) {
      const x=coords[n],y=coords[n+1],z=coords[n+2]
      const ripple=.38*Math.sin(x*.81+z*.42)+.11*Math.sin(z*2.35-x*.81)
      const levels=[y,y-.21,y-.49,.57*y+2.37+ripple*.27,6.46+ripple,6.25+ripple,3.86+ripple*.46,1.92]
      for(let j=0;j<levels.length;j++) {
        const c=color.setHex(strata[j]).multiplyScalar(1+.12*ripple)
        coords.push(x,levels[j],z)
        colors.push(c.r,c.g,c.b)
      }
    }
    for(let j=0;j<strata.length-1;j++) {
      const a=k+j, b=a+strata.length
      indices.push(a,a+1,b,a+1,b+1,b)
    }
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  const mesh = new T.Mesh(geom,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.96}))
  mesh.name = 'Rocky inlet'
  parent.add(mesh)
}

function woodland(parent: T.Group, mobile: boolean, c: Workshop) {
  const rng = seeded(8664)
  const geom = new T.IcosahedronGeometry(1,1)
  const attribute = geom.getAttribute('position')
  const vertexColors: number[] = []
  const p = new T.Vector3()
  for (let i = 0; i < attribute.count; i++) {
    p.fromBufferAttribute(attribute,i)
    const facet = Math.sin(p.x*15.93 + p.y*19.72 + p.z*7.32)
    const tint = .47 + .47*(p.y*.5+.5) + .12*facet
    vertexColors.push(tint,tint,tint)
    p.multiplyScalar(1 + .13 * facet)
    attribute.setXYZ(i,p.x,p.y,p.z)
  }
  geom.setAttribute('color',new T.Float32BufferAttribute(vertexColors,3))
  geom.computeVertexNormals()
  const count = mobile ? 390 : 780
  const rocks = new T.InstancedMesh(geom,new T.MeshLambertMaterial({vertexColors:true}),count)
  const crowns = grove(count)
  rocks.count = crowns.count = 0
  const matrix = new T.Matrix4(), shade = new T.Color(), scale = new T.Vector3()
  const plant = (x:number,y:number,z:number,w:number,h:number,d:number,col:number,stone=false) => {
    const woodland = stone ? rocks : crowns
    matrix.makeRotationY(rng()*TAU).scale(scale.set(w,h,d)).setPosition(x,y,z)
    woodland.setMatrixAt(woodland.count,matrix)
    woodland.setColorAt(woodland.count++,shade.setHex(col).multiplyScalar(.78+rng()*.34))
  }
  const leaves = [0x578d7d,0x679891,0x759d81,0x63846e,0x97ad71,0x639599]
  const stone = [0x858478,0x526167,0x7a7467,0x817963]
  for (let i=0; i < count*2 && rocks.count+crowns.count < count-4; i++) {
    const x = -118.59 + rng()*18.56, z = -34.48 + rng()*38.12
    const y = land(x,z)
    if (y < waterline - .35) continue
    if (x > -102 && Math.abs(z + 17.8) < 6) continue
    if (y < waterline + .8 || rng() < .16) {
      const b = .26+.58*rng()
      plant(x,y-.063,z,b*1.19,b*.89,b*.84,stone[i%stone.length],true)
      continue
    }
    const r = .38 + rng()*.49
    const h = .42 + rng()*1.5
    c.rod([x,y-1.24,z],[x,y+h,z],.056,0x392b23,'wall',5)
    plant(x,y+h,z,r,1.24*r,.9*r,leaves[i%leaves.length])
    plant(x+.48*r,y+h+.54*r,z-.21,r*.61,r*.93,r*.67,leaves[(i+2)%leaves.length])
    if (rng() < .61) plant(x-.54*r,y+h*.811,z+.3,r*.81,r*.95,r*.72,leaves[(i+4)%leaves.length])
  }
  rocks.name = 'Shoreline boulders'
  crowns.name = 'Trees above the water mark'
  parent.add(rocks,crowns)
}

export function reservoir(parent:T.Group, c:Workshop, water:WetWorks, mobile:boolean) {
  banks(parent,mobile)
  woodland(parent,mobile,c)
  water.rect(-109.67,waterline,-15.92,19.92,39.26,0x226e78,0)
  // An intake well and a service footbridge separate from the dam crest.
  c.box(-99.28,8.27,-17.8,1.04,5.88,11.97,0x9b9c92,'wall')
  c.box(-99.29,11.24,-17.8,1.34,.25,12.4,0xcbd0c5,'wall')
  for (let i=0; i<7; i++) {
    const z=-23.47 + i*1.89
    c.box(-98.53,8.034,z,.622,5.81,.418,0x838f8c,'wall',-.17)
    c.rod([-98.8,11.32,z],[-98.8,12.17,z],.044,0xd3a254)
  }
  c.rod([-98.8,12.17,-23.47],[-98.8,12.17,-12.14],.04,0xd3a254)
  c.rod([-102.54,8.18,-17.8],[-102.54,11.45,-17.8],1.2,0xb0b9b4,'wall',28)
  c.rod([-102.54,11.45,-17.8],[-102.54,11.68,-17.8],1.32,0x526779,'paint',28)
  c.box(-102.54,12.41,-17.8,1.56,1.54,1.54,0x889d9d,'wall')
  c.box(-102.54,12.51,-17,1.28,.485,.055,0xffcc79,'light')
  c.box(-102.54,13.24,-17.8,1.97,.172,1.98,0x345368)
  c.box(-100.74,11.326,-17.8,2.41,.194,1.04,0x8fa3ae,'steel')
  for (const z of [-18.29,-17.31]) c.rail(-101.48,-99.72,11.42,z,0xedba6b)
  const raw:XYZ[] = [[-102.54,9.36,-17.8],[-97.57,9.36,-17.8],[-97.57,9.36,-22.71],[-95.89,9.36,-22.71],[-95.89,8.17,-22.71]]
  c.bend(raw,.315,0x317990)
  water.trace(raw,0x85f4e5,.315,0)
  c.flange(-98.39,9.36,-17.8,.318,0x83989b,true)
  for (const z of [-18.63,-21.64]) c.box(-97.56,7.09,z,.592,3.918,.484,0x889899,'wall')
}
