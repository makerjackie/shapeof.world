import { Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { distanceAt, occlusal, onSection } from './anatomy'
import { buildAnatomy, type PreparedAnatomy } from './contours'
import { CANALS, ENTRANCE, INTERIOR, MOLAR, ROOF, SHOTS, arrive, canalAt, sectionZ, toothState, type Visit } from './model'
import { cutGeometry, shellGeometry } from './surface'
import { createExhibit, landmarks } from './exhibit'

let field: Uint8Array
let model: PreparedAnatomy
beforeAll(() => {
  model = buildAnatomy()
  field = model.field
}, 15000)

describe('the section and the shell come from one anatomical field', () => {
  it('reuses transferred geometry and preserves every surface index', () => {
    for (const [channel, shape] of [
      [0, model.exterior],
      [2, model.pulp],
    ] as const) {
      const g = shellGeometry(field, channel, shape)
      expect(g.getAttribute('position').array).toBe(shape.xyz)
      expect(g.index!.array).toBe(shape.indices)
      const count = shape.xyz.length / 3
      expect(shape.indices.BYTES_PER_ELEMENT).toBe(count > 65535 ? 4 : 2)
      expect(shape.indices.every((index) => index < count)).toBe(true)
      g.dispose()
    }
  })
  it('has a thin floor of enamel under the pit and thicker cusps', () => {
    const pit = occlusal(-0.46, 0.1)
    expect(pit.height).toBeCloseTo(MOLAR.fossa, 1)
    expect(pit.height - pit.junction).toBeGreaterThan(0.86)
    expect(pit.height - pit.junction).toBeLessThan(1.18)
    for (const [x, z] of MOLAR.cusps.slice(0, 2)) {
      const top = occlusal(x, z)
      expect(top.height - top.junction).toBeGreaterThan(1.48)
    }
  })
  it('measures the roof beneath the central fossa on the visible section', () => {
    const x = -0.46
    let roof = 0,
      top = 0
    for (let y = 0; y < 7; y += 0.005) {
      const z = sectionZ(x, y, 1)
      if (distanceAt(field, x, y, z, 2) < 0) roof = y
      if (distanceAt(field, x, y, z, 0) < 0) top = y
    }
    expect(Math.abs(roof - ROOF)).toBeLessThan(0.2)
    expect(Math.abs(top - roof - MOLAR.roofDepth)).toBeLessThan(0.2)
  })

  it('measures the rendered walls of one unchanged cavity while moving the cut or revising the prediction', () => {
    const exhibit = createExhibit(field, model)
    const inspect = (value: number, guess: number) => {
      const v = { ...arrive('predict'), value, guess, done: value > 0 }
      exhibit.update(v, 0, toothState(v).cut, 0, 0, 0, null, 900)
      exhibit.scene.updateMatrixWorld(true)
      const walls: Mesh[] = []
      exhibit.scene.traverseVisible((object) => {
        if (object instanceof Mesh && object.userData.part === 'lesion') walls.push(object)
      })
      expect(walls.length).toBe(1)
      return walls[0]
    }
    try {
      const before = inspect(0, 1.2)
      const initial = before.geometry.getAttribute('position').array.slice()
      for (const [value, guess] of [[0.75, 1.2], [1, 1.2], [0, 3.5], [1, 3.5]]) {
        const wall = inspect(value, guess)
        expect(wall).toBe(before)
        expect(wall.geometry.getAttribute('position').array.every((v, i) => v === initial[i])).toBe(true)
      }
      // This checks the actual triangulated wall, independently of pitSpan's
      // analytic intersection. Allow less than half a displayed tenth of a mm.
      for (const { left, right, y, z } of [ENTRANCE, INTERIOR]) {
        const ray = new Raycaster(new Vector3(-5, y, z), new Vector3(1, 0, 0))
        const hits = ray.intersectObject(before, false)
        expect(hits.length).toBeGreaterThanOrEqual(2)
        expect(Math.abs(hits[0].point.x - left)).toBeLessThan(0.05)
        expect(Math.abs(hits[hits.length - 1].point.x - right)).toBeLessThan(0.05)
      }
      expect(distanceAt(field, INTERIOR.left, INTERIOR.y, INTERIOR.z, 1)).toBeLessThan(0)
      expect(distanceAt(field, INTERIOR.right, INTERIOR.y, INTERIOR.z, 1)).toBeLessThan(0)
    } finally {
      exhibit.dispose()
    }
  })

  it('seals the cut against the irregular enamel around the intact central groove', () => {
    const shell = shellGeometry(field, 0)
    const point = shell.getAttribute('position')
    const ix = shell.index!.array
    for (const id of ['slice', 'mineral'] as const) {
      const z = sectionZ(-0.46, 5.3, toothState(arrive(id)).cut)
      let checked = 0
      for (let i = 0; i < ix.length; i += 3) {
        const a = ix[i]
        if (point.getY(a) < 4.7 || Math.abs(point.getX(a) + 0.46) > 1 || Math.abs(point.getZ(a) - z) > 0.25) continue
        const line: Vector3[] = []
        for (let k = 0; k < 3; k++) {
          const b = ix[i + k],
            c = ix[i + ((k + 1) % 3)]
          const u = point.getZ(b),
            v = point.getZ(c)
          if (u < z === v < z) continue
          line.push(
            new Vector3().fromBufferAttribute(point, b).lerp(new Vector3().fromBufferAttribute(point, c), (z - u) / (v - u)),
          )
        }
        if (line.length !== 2) continue
        for (let k = 0; k <= 6; k++) {
          const p = line[0].clone().lerp(line[1], k / 6)
          expect(
            onSection(field, p.x, p.y, z),
            `${id} gap at (${p.x}, ${p.y}, ${p.z}), distance ${distanceAt(field, p.x, p.y, z)} mm`,
          ).toBe(true)
          checked++
        }
      }
      expect(checked).toBeGreaterThan(100)
    }
    shell.dispose()
  })

  it('keeps picking on the same curved section even during an oblique view', () => {
    const plane = cutGeometry()
    const position = plane.getAttribute('position')
    let largest = 0
    for (let i = 0; i < position.count; i++) {
      const z = sectionZ(position.getX(i), position.getY(i), 1)
      largest = Math.max(largest, Math.abs(position.getZ(i) - z))
    }
    plane.dispose()
    expect(largest).toBeLessThan(1e-5)
    const exhibit = createExhibit(field, model)
    const update = (v: Visit) => {
      const s = toothState(v)
      exhibit.update(v, 1.5, s.cut, s.xray, Number(s.arch), Number(s.support && !s.implant), null, 900)
      exhibit.scene.updateMatrixWorld(true)
    }
    try {
      for (const id of SHOTS)
        for (const value of [0, 0.23, 0.51, 0.89, 1]) {
          const v = { ...arrive(id), value }
          update(v)
          for (const part of landmarks(v)) {
            const anchor = exhibit.anchor(part)
            expect(anchor?.toArray().every(Number.isFinite), id + ' / ' + part).toBe(true)
          }
        }
      const camera = new PerspectiveCamera(35, 1, 0.18, 1200)
      for (const angle of [-0.57, 0.35, 0.69]) {
        camera.position.set(39 * Math.sin(angle), 6, 39 * Math.cos(angle))
        camera.lookAt(0, 0, 0)
        camera.updateMatrixWorld()
        const sample = (x: number, y: number) => {
          const point = new Vector3(x, y, sectionZ(x, y, 1)).project(camera)
          return exhibit.pick(camera, point.x, point.y)
        }
        update(arrive('slice'))
        expect(sample(-3.2, 2.5)).toBe('dentin')
        expect(sample(0.26, 5.18)).toBe('enamel')
        update({ ...arrive('endo'), value: 1 })
        expect(sample(canalAt('d', -6.16).x, -6.16)).toBe('seal')
      }
      camera.position.set(-39, 12, 26)
      camera.lookAt(0, -2, 0)
      camera.updateMatrixWorld()
      for (const v of [
        { ...arrive('canals'), value: 1 },
        { ...arrive('endo'), value: 1, through: true },
      ]) {
        update(v)
        for (const part of CANALS) {
          const dot = exhibit.anchor(part)!.project(camera)
          expect(exhibit.pick(camera, dot.x, dot.y)).toBe(part)
        }
      }
      update(arrive('slice'))
      for (const id of ['enamel', 'dentin'] as const) {
        for (let level = 0; level < (id === 'enamel' ? 3 : 4); level++) {
          const a = exhibit.anchor(id, level)!
          const t = distanceAt(field, a.x, a.y, a.z, 1)
          expect(distanceAt(field, a.x, a.y, a.z)).toBeLessThan(0)
          expect(t < 0 ? 'dentin' : 'enamel', id + ' ' + level).toBe(id)
          expect(distanceAt(field, a.x, a.y, a.z, 2)).toBeGreaterThan(0)
        }
      }
    } finally {
      exhibit.dispose()
    }
  }, 10000)

  it('connects every canal to the chamber, within the dentin', () => {
    for (const id of CANALS)
      for (let y = -0.68; y >= -12; y -= 0.25) {
        const { x, z } = canalAt(id, y)
        expect(distanceAt(field, x, y, z, 2)).toBeLessThan(0)
        expect(distanceAt(field, x, y, z, 1)).toBeLessThan(0)
        expect(distanceAt(field, x, y, z)).toBeLessThan(0)
      }
    expect(distanceAt(field, 0, -6, 0)).toBeGreaterThan(0)
    expect(distanceAt(field, 0, 0, 0, 2)).toBeLessThan(0)
    expect(distanceAt(field, 0, 4, 0, 1)).toBeLessThan(0)
  })
  for (const channel of [0, 2] as const)
    it(
      'has two opposite faces at every edge of shell ' + channel,
      () => {
        const mesh = shellGeometry(field, channel)
        mesh.computeBoundingBox()
        const bb = mesh.boundingBox!
        if (channel === 0) {
          expect(bb.max.y - bb.min.y).toBeCloseTo(21.5, 0)
          expect(bb.max.x - bb.min.x).toBeCloseTo(11, 0)
          expect(bb.max.z - bb.min.z).toBeCloseTo(10.5, 0)
        }
        const n = mesh.getAttribute('position').count
        const index = mesh.index!.array
        const edges = new Map<number, number>()
        let invalid = 0
        for (let i = 0; i < index.length; i += 3)
          for (let j = 0; j < 3; j++) {
            const a = index[i + j],
              b = index[i + ((j + 1) % 3)]
            const code = Math.min(a, b) * n + Math.max(a, b)
            const direction = a < b ? 1 : -1
            const prev = edges.get(code)
            if (a === b || (prev !== undefined && prev !== -direction)) invalid++
            edges.set(code, (prev ?? 0) + direction)
          }
        for (const balance of edges.values()) if (balance !== 0) invalid++
        expect(invalid).toBe(0)
        expect(Array.from(mesh.getAttribute('normal').array).every(Number.isFinite)).toBe(true)
        mesh.dispose()
      },
      12000,
    )
})
