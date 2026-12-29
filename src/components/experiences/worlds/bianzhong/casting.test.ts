// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { decode } from './load'
import { BELL, SWELL } from './model'

async function mesh(name: string) {
  const file = await readFile(import.meta.dirname+'/art/'+name+'.bin')
  return decode(new Uint8Array(file).buffer)
}

it('keeps the packed mesh below budget and all thirty-six bosses attached', async () => {
  const parts = await Promise.all(['front','back','inside','studs','handle','mallet'].map(mesh))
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
  const walls = await Promise.all(['front','back'].map(mesh))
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

