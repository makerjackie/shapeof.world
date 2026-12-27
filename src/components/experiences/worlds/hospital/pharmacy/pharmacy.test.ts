import { describe, expect, it } from 'vitest'
import { Box3, Group, InstancedMesh, Mesh } from 'three'
import { createCart, createPharmacy } from './index'
import { dispense, PICK } from './motion'

function geometryBudget(group: Group) {
  let triangles = 0, batches = 0
  group.traverse(object => {
    if (!(object instanceof Mesh)) return
    const g = object.geometry
    triangles += (g.index?.count ?? g.attributes.position.count) / 3 * (object instanceof InstancedMesh ? object.count : 1)
    batches++
  })
  return { triangles, batches }
}

describe('Hospital pharmacy', () => {
  it('keeps the gripper and carton together until it is resting on the belt', () => {
    for (let i = 22; i <= 53; i++) {
      const p = dispense(i / 100)
      expect(p.claw).toBeCloseTo(p.z)
      expect(p.mast).toBeCloseTo(p.x)
      expect(p.carriage).toBeCloseTo(p.y)
      expect(p.gap).toBeCloseTo(PICK.width / 2)
    }
    const placed = dispense(PICK.placed)
    expect(placed.y).toBeCloseTo(PICK.beltY)
    expect(placed.z).toBeCloseTo(PICK.beltZ)
    expect(placed.x).toBeCloseTo(PICK.beltX)
  })

  it('waits through the reader and verification phase before opening the tray', () => {
    const wait = dispense(0.8)
    expect(wait.checking).toBe(true)
    expect(wait.checked).toBe(false)
    expect(wait.z).toBeCloseTo(PICK.windowZ)
    expect(wait.x).toBeCloseTo(PICK.windowX)
    expect(dispense(PICK.checked).deliver).toBe(0)
    expect(dispense(PICK.handoff).checked).toBe(true)
    expect(dispense(1).z).toBeCloseTo(PICK.handedZ)
  })

  it('returns the same carton to its original bay on rewind and respects the room budget', () => {
    const { root, update, parcel } = createPharmacy()
    const bay = parcel.position.clone()
    update(5, 1)
    expect(parcel.position.z).toBeCloseTo(PICK.handedZ)
    update(7, 0)
    expect(parcel.position.distanceTo(bay)).toBeLessThan(1e-6)
    const budget = geometryBudget(root)
    expect(budget.triangles).toBeLessThanOrEqual(75000)
    expect(budget.batches).toBeLessThanOrEqual(30)
    const bounds = new Box3().setFromObject(root)
    expect(bounds.min.x).toBeGreaterThanOrEqual(-3.9)
    expect(bounds.max.x).toBeLessThanOrEqual(3.9)
    expect(bounds.max.y).toBeLessThanOrEqual(3)
    expect(bounds.min.z).toBeGreaterThanOrEqual(-1.9)
    expect(bounds.max.z).toBeLessThanOrEqual(1.9)
  })

  it('fits the service lift with ground contact', () => {
    const cart = createCart()
    const budget = geometryBudget(cart)
    expect(budget.triangles).toBeLessThanOrEqual(6000)
    expect(budget.batches).toBeLessThanOrEqual(5)
    const bounds = new Box3().setFromObject(cart)
    expect(bounds.min.y).toBeCloseTo(0)
    expect(bounds.max.y).toBeCloseTo(1.25, 1)
    expect(bounds.max.x - bounds.min.x).toBeLessThan(0.66)
    expect(bounds.max.z - bounds.min.z).toBeLessThan(0.88)
  })
})
