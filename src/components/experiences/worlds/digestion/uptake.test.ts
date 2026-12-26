import { Mesh, Raycaster, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { makeUptake } from './uptake'

describe('a cross section through GLUT4', () => {
  it('closes the mesh at each end of the binding pocket, including both at occlusion', () => {
    const view = makeUptake()
    const membrane = view.root.children[0]
    const primary = membrane.children.find(o => o.userData.inspect === 'glut')!
    const lobes = primary.children.filter(o => o instanceof Mesh)
    expect(lobes).toHaveLength(2)
    const ray = new Raycaster()
    const label = new Vector3()
    const probe = (age: number) => {
      view.frame({
        beat: 'uptake', time: age, age, work: 0, effort: 0, dt: 0, cut: 1, hours: 0,
        nutrient: 'starch', reduced: false, focus: null,
      })
      view.root.updateMatrixWorld()
      expect(view.marker!(label)).toBe(true)
      expect(label.toArray().every(Number.isFinite)).toBe(true)
      // Probe from the centre of the bound sugar along the normal to
      // the moving membrane. Evaluate actual morphed triangles in both lobes.
      ray.ray.origin.set(0,0,.307).applyMatrix4(primary.matrixWorld)
      return [1,-1].map(sign => {
        ray.ray.direction.set(0,sign,0).transformDirection(primary.matrixWorld)
        return ray.intersectObjects(lobes,false).length === 0
      })
    }
    expect(probe(1.1)).toEqual([true,false])
    expect(probe(3.24)).toEqual([false,false])
    expect(probe(5.41)).toEqual([false,true])
  })
})
