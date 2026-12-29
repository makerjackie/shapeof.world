// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Mesh, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { scan } from './scan'
import { makeCanal } from './canal'
import { chain, HANDLE, NECK, PLATE } from './middle-model'

// Use exactly the compressed data sent to the browser, including quantisation.
function packed(url: URL) {
  return 'data:application/octet-stream;base64,' + readFileSync(fileURLToPath(url)).toString('base64')
}

it('joins both sides of the canal mouth without a single quantisation gap', async () => {
  const [ear] = await scan(packed(new URL('./art/pinna.bin', import.meta.url)), 128)
  const canal = makeCanal({})
  canal.join(ear)
  const source = ear.getAttribute('position')
  const mouth = (canal.group.children[0] as Mesh).geometry.getAttribute('position')
  for (let j = 0; j < 144; j++) {
    const a = new Vector3().fromBufferAttribute(source, (144 - j) % 144)
    expect(a.toArray()).toEqual(new Vector3().fromBufferAttribute(mouth, j).toArray())
    expect(a.z).toBeCloseTo(-2.6, 2)
    expect(Math.hypot(a.x / 3.44, a.y / 4.202)).toBeCloseTo(1, 2)
  }
  const light = ear.getAttribute('illumination')
  expect(light.count).toBe(source.count)
  expect(light.normalized).toBe(true)
  expect(light.itemSize).toBe(4)
})

it('keeps the three registered bone meshes in the same millimetre frame as the handle and footplate', async () => {
  const bones = await scan(packed(new URL('./art/ossicles.bin', import.meta.url)), 2048, 3)
  const spans = bones.map((g) => {
    g.computeBoundingBox()
    return g.boundingBox!.getSize(new Vector3())
  })
  expect(spans[0].y).toBeGreaterThan(6)
  expect(spans[1].y).toBeGreaterThan(4)
  expect(spans[2].z).toBeGreaterThan(2.6)
  expect(spans[2].z).toBeLessThan(4.1)
  const [hammer, , stirrup] = bones
  expect(hammer.boundingBox!.distanceToPoint(NECK)).toBeLessThan(0.1)
  expect(hammer.boundingBox!.distanceToPoint(HANDLE)).toBeLessThan(0.27)
  expect(stirrup.boundingBox!.distanceToPoint(PLATE)).toBeLessThan(0.27)
  // Large illustrative motion must not make a rigid bone longer.
  for (const drive of [-1, -0.5, 0, 0.5, 1]) {
    const q = chain(drive)
    expect(q.foot.distanceTo(q.end)).toBeCloseTo(chain(0).foot.distanceTo(chain(0).end), 8)
  }
})
