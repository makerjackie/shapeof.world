import { Box3, InstancedMesh, Mesh, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createLab, createTube } from './index'
import { LAB, sampleX } from './path'

describe('A17 specimen line', () => {
  it('holds the label at the reader, docks at the analyzer and sends only data onwards', () => {
    for (const [p, x] of [
      [-1, -3.02], [LAB.reader, -1.86], [LAB.read, -1.86], [LAB.depart, -1.86],
      [LAB.dock, 0.12], [LAB.transfer, 0.12], [LAB.parked, 1.64], [LAB.checked, 1.64], [2, 1.64],
    ]) expect(sampleX(p)).toBeCloseTo(x, 6)
    for (let i = 1; i <= 200; i++) expect(sampleX(i / 200)).toBeGreaterThanOrEqual(sampleX((i - 1) / 200))
  })

  it('uses a bottom pivot and a threefold 75 mm display length outside the carrier', () => {
    const tube = createTube()
    const bounds = new Box3().setFromObject(tube, true)
    expect(bounds.min.y).toBeCloseTo(0, 5)
    expect(bounds.max.y).toBeCloseTo(3 * 0.075, 5)
    expect(tube.name).toBe('A17')
  })

  it('keeps one tagged sample while scrubbing in either direction, and resets the report', () => {
    const { root, sample, update } = createLab()
    const check = root.getObjectByName('Record / checked')
    const scan = root.getObjectByName('Tag reader / optical sector')
    const messages = root.getObjectByName('Record / messages') as Mesh
    const position = new Vector3()
    for (const p of [1, 0.23, 0.91, 0.57, 0, 0.96]) {
      update(12, p)
      expect(root.getObjectByName('A17')).toBe(sample)
      sample.getWorldPosition(position)
      expect(position.x).toBeCloseTo(sampleX(p), 6)
      expect(position.y).toBeCloseTo(LAB.tubeY, 6)
      expect(position.z).toBeCloseTo(LAB.laneZ, 6)
      expect(check?.visible).toBe(p >= LAB.checked)
      if (p <= LAB.parked) expect(messages.visible).toBe(false)
      if (p >= LAB.checked) expect(messages.geometry.drawRange.count).toBe(48)
      if (p === 0.91) expect(messages.geometry.drawRange.count).toBe(24)
      expect(scan?.visible).toBe(p > LAB.reader && p < LAB.read)
    }
  })

  it('keeps an empty carrier on the conveyor before the travelling tube arrives', () => {
    const { sample, carrier, root, update } = createLab()
    sample.visible = false
    const spring = root.getObjectByName('Carrier / spring cuff')!
    const visible: string[] = []
    root.traverseVisible(object => visible.push(object.name))
    expect(visible).toContain(spring.name)
    expect(visible).not.toContain('A17')
    expect(sample.parent).toBe(carrier)
    // Box3 updates the measured mesh, but the belt frame is its parent.
    root.updateMatrixWorld(true)
    const bounds = new Box3().setFromObject(spring, true)
    expect(bounds.min.y).toBeCloseTo(.917, 5)
    sample.visible = true
    for (const p of [0, .85, .17, 1, 0]) {
      update(2, p)
      expect(sample.getWorldPosition(new Vector3()).distanceTo(spring.getWorldPosition(new Vector3()))).toBeLessThan(1e-6)
    }
  })

  it('adds only unmarked tubes ahead of A17, reusing a single draw and clearing it on exit', () => {
    const { root, update, sample } = createLab()
    const name = 'Other orders ahead of A17'
    expect(root.getObjectByName(name)).toBeUndefined()
    update(0, LAB.depart, 4)
    const queue = root.getObjectByName(name) as InstancedMesh
    expect(queue.isInstancedMesh).toBe(true)
    expect(queue.count).toBe(4)
    update(0, LAB.depart, 13)
    expect(queue.count).toBe(13)
    expect(root.getObjectByName(name)).toBe(queue)
    expect(root.getObjectByName('A17')).toBe(sample)
    update(0, LAB.parked)
    expect(queue.visible).toBe(false)
  })

  it('fits the allocated bench and batches details into a bounded number of draws', () => {
    const { root } = createLab()
    let draws = 0, triangles = 0
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      draws++
      const geometry = obj.geometry
      expect(Number.isFinite(geometry.boundingSphere?.radius)).toBe(true)
      triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3
    })
    const bounds = new Box3().setFromObject(root, true)
    expect(bounds.min.y).toBeCloseTo(0, 5)
    expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThanOrEqual(3.7)
    expect(Math.max(-bounds.min.z, bounds.max.z)).toBeLessThanOrEqual(1.5)
    expect(draws).toBeLessThanOrEqual(25)
    expect(triangles).toBeLessThanOrEqual(55_000)
  })
})
