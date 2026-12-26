import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createScanner, createVolume, SLICE_COUNT, sliceIndex, sliceRange, sliceY } from './index'
import { LAYER_STEP } from './layers'
import { rasterLayer } from './sections'

function budget(root: THREE.Group) {
  let triangles = 0, meshes = 0
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    meshes++
    const geometry = node.geometry as THREE.BufferGeometry
    triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3
    expect(geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true)
  })
  expect(meshes).toBeLessThan(25)
  expect(triangles).toBeLessThan(110_000)
}

describe('axial imaging exhibit', () => {
  it('keeps the selected image and the requested number of neighbours, including at both ends', () => {
    const last = SLICE_COUNT - 1
    expect(sliceY(1)).toBeCloseTo(-sliceY(0))
    for (let i = 0; i <= last; i++) {
      const z = i / last
      expect(sliceIndex(z)).toBe(i)
      expect(sliceY(z)).toBeCloseTo(sliceY(0) + LAYER_STEP * i)
      for (const stack of [0, .11, .5, .84, 1]) {
        const [lo, hi] = sliceRange(stack, z)
        expect(lo >= 0 && lo <= i && hi >= i && hi <= last).toBe(true)
        expect(hi - lo + 1).toBe(1 + Math.round(stack * last))
      }
    }
  })

  it('keeps anterior and posterior contours intact and the larger right lung on image left', () => {
    let leftLung = 0, rightLung = 0, leftHeart = 0, rightHeart = 0
    const w = 160, h = 100
    for (let layer = 0; layer < SLICE_COUNT; layer++) {
      const pixels = rasterLayer(layer, w, h)
      expect(pixels[w * 50 + 80]).toBeGreaterThan(0)
      expect(pixels[w * 58 + 80]).toBeGreaterThan(0)
      expect(pixels[w * 42 + 80]).toBeGreaterThan(0)
      expect(pixels.subarray(0, w).some(Boolean)).toBe(false)
      expect(pixels.subarray((h - 1) * w).some(Boolean)).toBe(false)
      for (let i = 0; i < pixels.length; i++) {
        const patientLeft = i % w >= w / 2
        if (pixels[i] === 36) patientLeft ? leftLung++ : rightLung++
        if (pixels[i] === 168) patientLeft ? leftHeart++ : rightHeart++
      }
    }
    expect(leftHeart).toBeGreaterThan(rightHeart)
    expect(rightLung).toBeGreaterThan(leftLung)
    expect(leftLung).toBeGreaterThan(0)
  })

  it('keeps the fan and detector in phase while the table translates through the 70 cm bore', () => {
    const ct = createScanner()
    budget(ct.root)
    const top = ct.root.getObjectByName('Translating patient table')!
    const beam = ct.root.getObjectByName('Fan beam · explanatory overlay') as THREE.Mesh
    const fan = beam.geometry.getAttribute('position')
    const origin = new THREE.Vector3().fromBufferAttribute(fan, 0)
    const reach = origin.distanceTo(new THREE.Vector3().fromBufferAttribute(fan, 1))
    const detector = ct.root.getObjectByName('Drive · illumination') as THREE.Mesh
    const cells = detector.geometry.getAttribute('position')
    expect(beam.parent).toBe(detector.parent)
    const cell = new THREE.Vector3()
    for (let i = 1; i < fan.count; i += 3) {
      const end = new THREE.Vector3().fromBufferAttribute(fan, i)
      expect(origin.distanceTo(end)).toBeCloseTo(reach, 5)
      let gap = Infinity
      for (let j = 0; j < cells.count; j++) gap = Math.min(gap, end.distanceTo(cell.fromBufferAttribute(cells, j)))
      expect(gap).toBeLessThan(.01)
    }
    expect(beam.parent?.visible).toBe(false)
    const startZ = top.position.z
    ct.update(1, 1, 1)
    expect(beam.parent?.rotation.z).toBeCloseTo(Math.PI / 2)
    expect(beam.parent?.visible).toBe(true)
    expect(top.position.z).toBeLessThan(startZ)
    let radius = 0
    top.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      const p = object.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i++) radius = Math.max(radius, Math.hypot(p.getX(i), p.getY(i) - 1))
    })
    expect(radius).toBeLessThan(.35)
    ct.update(4, 0, 0)
    expect(top.position.z).toBeCloseTo(startZ)
    expect(beam.visible).toBe(false)
  })

  it('uses the same image for the active section and the moving layer of the 3-D stack', () => {
    const volume = createVolume()
    budget(volume.root)
    const planes = volume.root.getObjectByName('Axial image stack') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
    const { sections, activeSection, windowLevel } = planes.material.uniforms
    const atlas = sections.value as THREE.DataTexture
    const release = vi.fn()
    atlas.addEventListener('dispose', release)
    const high = activeSection.value as THREE.DataTexture
    high.addEventListener('dispose', release)
    for (const layer of [0, .31, .5, .96, 1]) {
      volume.update(0, .38, layer)
      const level = sliceIndex(layer)
      expect(windowLevel.value.toArray().slice(0, 3)).toEqual([...sliceRange(.38, layer), level])
      const actual = rasterLayer(level, 160, 100)
      const { data, width } = atlas.image
      const start = Math.floor(level / 12) * width * 100 + level % 12 * 160
      expect(actual.every((p, k) => p === data![start + Math.floor(k / 160) * width + k % 160])).toBe(true)
    }
    volume.dispose()
    expect(release).toHaveBeenCalledTimes(2)
  })
})
