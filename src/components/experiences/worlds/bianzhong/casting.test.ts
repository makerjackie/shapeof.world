// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { ANCHOR, MOULD_BELL, RACK, SEATS } from './layout'
import { decode } from './load'
import { BELL, SWELL } from './model'

async function mesh(name: string,units=0) {
  const file = await readFile(import.meta.dirname+'/art/'+name+'.bin')
  return decode(new Uint8Array(file).buffer,units)
}

it('keeps the packed mesh below budget and all thirty-six bosses attached', async () => {
  const parts = await Promise.all(['front','back','inside','studs','handle','mallet'].map(name=>mesh(name)))
  expect(parts.reduce((n,g) => n+g.index!.count/3,0)).toBeLessThan(600000)
  expect(parts[3].getAttribute('bend').count).toBe(36*21*33)
  const post = parts[4]
  let top = 0
  for (let i=0; i<post.getAttribute('position').count; i++) {
    if (post.getAttribute('finish').getX(i)!==7) top=Math.max(top,post.getAttribute('position').getY(i))
  }
  expect(top*BELL.bodyMm).toBeCloseTo(BELL.totalMm,1)
  for (const g of parts) g.dispose()
})

it('actually renders two staggered sets of stationary points around the rim', async () => {
  const walls = await Promise.all(['front','back'].map(name=>mesh(name)))
  const counts = [0,0]
  // First row is the outer lip. Exclude each duplicate end vertex.
  for (const wall of walls) {
    const vectors = wall.getAttribute('bend')
    const points = wall.getAttribute('position')
    const rows = 156
    for (let i=0; i<rows; i++) {
      const a = Math.hypot(vectors.getX(i),vectors.getY(i))
      const b = Math.hypot(vectors.getZ(i),vectors.getW(i))
      expect(a*a+b*b).toBeCloseTo(1,5)
      if (a<1e-6) { counts[0]++; expect(b).toBeCloseTo(1,5) }
      if (b<1e-6) { counts[1]++; expect(a).toBeCloseTo(1,5) }
      for (const swing of [-SWELL,SWELL]) for (const mode of [0,2]) {
        const x = (j: number) => points.getX(j)+swing*vectors.getComponent(j,mode)
        const z = (j: number) => points.getZ(j)+swing*vectors.getComponent(j,mode+1)
        expect(z(i)*x(i+1)-x(i)*z(i+1)).toBeGreaterThan(0)
      }
    }
    wall.dispose()
  }
  expect(counts).toEqual([4,4])
})

it('turns the two packed half-shells into a single circular rim',async()=>{
  for(const name of ['front','back']){
    const wall=await mesh(name)
    const xyz=wall.getAttribute('position'), d=wall.getAttribute('circle')
    const r0=Math.hypot(xyz.getX(0)+d.getX(0),xyz.getZ(0)+d.getZ(0))
    for(let i=0;i<157;i++){
      const r=Math.hypot(xyz.getX(i)+d.getX(i),xyz.getZ(i)+d.getZ(i))
      expect(r).toBeCloseTo(r0,4)
      expect(xyz.getY(i)+d.getY(i)).toBeCloseTo(.1032,4)
    }
    wall.dispose()
  }
})

it('has 126 individually movable pieces including two cores and recessed decoration',async()=>{
  const g=await mesh('clay')
  const attr=g.getAttribute('finish'), parts=new Set<number>(), cores=new Set<number>()
  let imprint=0
  for(let i=0;i<attr.count;i++){
    const piece=attr.getX(i)-16
    parts.add(piece)
    if (Math.round(attr.getZ(i)*15)===4) cores.add(piece)
    if (attr.getW(i)>.5) imprint++
  }
  expect(parts.size).toBe(126)
  expect([...cores]).toEqual([124,125])
  expect(imprint).toBeGreaterThan(500)
  for(let i=0;i<g.index!.count;i+=3){
    const a=attr.getX(g.index!.getX(i))
    if (a!==attr.getX(g.index!.getX(i+1)) || a!==attr.getX(g.index!.getX(i+2))) throw Error('Mould pieces joined')
  }
  g.dispose()
})

it('retains the size of the largest bell, rack height and two distinct anchors in the packed wide set',async()=>{
  const [large,rails]=await Promise.all([mesh('large',15360),mesh('rails',8192)])
  large.computeBoundingBox()
  rails.computeBoundingBox()
  const length=large.boundingBox!.max.y-large.boundingBox!.min.y
  const biggest=SEATS.filter(s=>s.style==='large').map(s=>length*s.h)
  expect(Math.max(...biggest)).toBeCloseTo(1.534,3)
  expect(rails.boundingBox!.max.y).toBeCloseTo(RACK.height,3)
  const pos=rails.getAttribute('position'), finish=rails.getAttribute('finish')
  const ends=Array.from({length:pos.count},(_,i)=>i)
    .filter(i=>finish.getX(i)===11 && Math.abs(pos.getY(i)-RACK.middle)<.13)
    .map(i=>pos.getX(i))
  expect(Math.max(...ends)-Math.min(...ends)).toBeCloseTo(RACK.length,3)
  expect(MOULD_BELL).toMatchObject({row:43,style:'long'})
  expect(ANCHOR).toMatchObject({row:50,style:'long'})
  large.dispose()
  rails.dispose()
})
