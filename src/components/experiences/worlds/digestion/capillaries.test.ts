import { BackSide, type BufferGeometry, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { makeBreath } from './breath'
import { network } from './capillaries'
import { random } from './tissue'

describe('the pulmonary capillary mesh', () => {
  it.each([74,179])('connects the edges around %i sites with no loose ends', count=>{
    const pairs=network(count,random(1605))
    expect(pairs).toHaveLength(3*count-6)
    const degree=new Map<Vector3,number>()
    for(const [a,b] of pairs){
      expect(a.distanceTo(b)).toBeGreaterThan(.001)
      for(const point of [a,b]) degree.set(point,(degree.get(point)??0)+1)
    }
    expect(degree.size).toBe(2*count-4)
    expect([...degree.values()].every(n=>n===3)).toBe(true)
  })

  it('keeps blood outside the lining while the tracer crosses it and leaves through the duct', () => {
    const view = makeBreath()
    const sac = view.root.children[0].children.find(o => o.userData.inspect === 'alveolus')!
    const meshes = sac.children.filter((o): o is Mesh<BufferGeometry, MeshStandardMaterial> =>
      o instanceof Mesh && o.material instanceof MeshStandardMaterial)
    const lining = meshes.find(o => o.material.side === BackSide && o.material.transparent)!
    const bed = meshes.find(o => o.userData.inspect === 'capillary' && o.material.vertexColors)!
    const vessel = bed.geometry.getAttribute('position')
    const ray = new Raycaster(), point = new Vector3()
    const update = (age: number) => {
      view.frame({
        beat: 'breath', time: age, age, dt: 0, effort: 0, work: 0, hours: 0, cut: 0,
        nutrient: 'starch', reduced: false, focus: null,
      })
      view.root.updateMatrixWorld()
      ray.ray.origin.setFromMatrixPosition(sac.matrixWorld)
    }
    function relativeDepth() {
      ray.ray.direction.copy(point).sub(ray.ray.origin).normalize()
      const hit = ray.intersectObject(lining, false)[0]
      const depth = ray.ray.origin.distanceTo(point) - hit.distance
      const { clippingPlanes } = lining.material
      return { depth, opening: clippingPlanes!.some(plane => plane.distanceToPoint(hit.point) < 0) }
    }
    update(2.88)
    // Sample the triangles around the entire capillary bed at full inflation.
    for (let k = 0; k < vessel.count; k += 139) {
      point.fromBufferAttribute(vessel, k).applyMatrix4(bed.matrixWorld)
      expect(relativeDepth().depth).toBeGreaterThan(0)
    }
    const probe = (age: number) => {
      update(age)
      expect(view.marker!(point)).toBe(true)
      return relativeDepth()
    }
    const blood = probe(1.36), air = probe(2.3), exhaled = probe(4.11)
    expect(blood.depth).toBeGreaterThan(0)
    expect(blood.opening).toBe(false)
    expect(air.depth).toBeLessThan(0)
    expect(air.opening).toBe(false)
    expect(exhaled.depth).toBeGreaterThan(0)
    expect(exhaled.opening).toBe(true)
  })
})
