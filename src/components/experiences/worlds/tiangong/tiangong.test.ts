import { describe, expect, it } from 'vitest'
import { Box3, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three'
import { bayCentre, externalPlatforms, freight, phases, stowed, transfer } from './cargo.js'
import copy from './copy.json'
import english from './content.en.json'
import html from './stage.html?raw'
import runtime from './runtime.js?raw'
import { armTarget, cargoDrive, coreAft, evaDiameters, foldedArm, modules, nodeFace, stops, visitingWings, wings } from './dimensions.js'
import { flexibleWings, vehicleWings } from './solar.js'
import { evaHatch } from './eva.js'
import { lockCount, passageDiameter, port } from './docking.js'
import { wentianSites } from './wentian.js'
import { cropProjection, referenceViews } from './reference-views.js'
import { landmarks } from './landmarks.js'

const chinese = /[一-鿿]/
const materials = {
  silver: 1, socket: 2, gray: 3, lacquer: 4, sheet: new MeshBasicMaterial(),
  edge: 5, foil: 6, white: 7, pvStrip: 8, pvTape: 9, copper: 10, rail: 11,
  glass: 12, rim: 13, black: 14, ink: 15,
}

describe('Tiangong', () => {
  it('keeps the published dimensions', () => {
    expect(modules.map(module => [module.id, module.length, module.diameter])).toEqual([
      ['tianhe', 16.6, 4.2], ['wentian', 17.9, 4.2], ['mengtian', 17.88, 4.2],
    ])
    expect(coreAft + nodeFace).toBeCloseTo(modules[0].length)
    expect(wings.span).toBeGreaterThan(55)
  })

  it('keeps the two visiting vehicles aligned with independent photo landmarks', () => {
    // Last image in CCTV's 28 Nov 2023 set, 1778 x 1280. The station
    // blankets set the scale. The ships were not used in that fit.
    // Broad pixel tolerances allow for tilt, segmentation and perspective.
    const pxPerMetre = 18.37
    const nodeX = 1154
    const { tianzhou, shenzhou } = visitingWings
    const cargoX = nodeX - pxPerMetre * (coreAft + tianzhou.axis)
    const crewX = nodeX + pxPerMetre * (nodeFace + shenzhou.axis)
    expect(Math.abs(cargoX - 735)).toBeLessThan(6)
    expect(Math.abs(crewX - 1310)).toBeLessThan(6)
    expect(Math.abs(tianzhou.chord * pxPerMetre - 56)).toBeLessThan(4)
    expect(Math.abs(shenzhou.chord * pxPerMetre - 37)).toBeLessThan(4)
    // Lei et al. fig. 1 and pp. 2, 7. Baseline Tianzhou dimensions.
    expect(tianzhou).toMatchObject({ span: 14.919, panel: 1.67, thickness: .025, chord: 3 })
    expect(cargoDrive.end - tianzhou.axis).toBeCloseTo(1.8)
    expect(cargoDrive.diameter).toBe(2.8)
    expect(cargoDrive.length).toBe(3.2)
    expect(shenzhou.span).toBeCloseTo(17, 1)
    expect([tianzhou.panels, shenzhou.panels]).toEqual([3, 4])
  })

  it('separates the visiting spacecraft arrays at the observed fraction of span', () => {
    const fixedPanel = new MeshBasicMaterial()
    for (const [vehicle, gap] of [
      [visitingWings.tianzhou, .316], [visitingWings.shenzhou, .257],
    ] as const) {
      const ship = new Group()
      vehicleWings(ship, { ...materials, fixedPanel }, vehicle)
      ship.updateMatrixWorld(true)
      const boards: Box3[] = []
      ship.traverse(obj => {
        if (obj instanceof Mesh && obj.material === fixedPanel) boards.push(new Box3().setFromObject(obj))
      })
      boards.sort((a, b) => a.min.x - b.min.x)
      const n = vehicle.panels
      expect(boards).toHaveLength(n * 2)
      // Inset between the laminate and its edge frame.
      const rim = .016
      const gapSize = boards[n].min.x - boards[n - 1].max.x - 2 * rim
      const width = boards[n * 2 - 1].max.x - boards[0].min.x + 2 * rim
      expect(width).toBeCloseTo(vehicle.span)
      expect(Math.abs(gapSize / width - gap)).toBeLessThan(.003)
      for (const b of boards) expect(b.getCenter(new Vector3()).z).toBeCloseTo(vehicle.axis)
    }
  })

  it('keeps both blankets on the same sun-facing side through the mirrored mount', () => {
    const pv = new MeshBasicMaterial()
    for (const core of [false, true]) {
      const root = new Group()
      const tilt = .19
      flexibleWings(root, { ...materials, pv }, core, tilt)
      root.updateMatrixWorld(true)
      const quadrants = new Set<string>()
      let minFacing = 1
      const face = new Vector3(0, Math.cos(tilt), Math.sin(tilt))
      root.traverse(obj => {
        if (!(obj instanceof Mesh) || obj.material !== pv) return
        const p = obj.getWorldPosition(new Vector3())
        const side = Math.sign(p.z - (core ? wings.coreAxis : 0))
        quadrants.add([Math.sign(p.x), side].join(','))
        const normal = new Vector3(0, 0, 1).transformDirection(obj.matrixWorld)
        minFacing = Math.min(minFacing, normal.dot(face))
      })
      expect(quadrants.size).toBe(4)
      expect(minFacing).toBeCloseTo(1, 6)
    }
  })

  it('places the two EVA seals on opposite faces with distinct clear diameters', () => {
    const socket = new MeshBasicMaterial()
    for (const [id, up, diameter] of [['tianhe', 1, .85], ['wentian', -1, 1]] as const) {
      const frame: Group = evaHatch(new Group(), { ...materials, socket }, id)
      const seal = frame.children.find(o => o instanceof Mesh && o.material === socket)
      if (!(seal instanceof Mesh && seal.geometry instanceof TorusGeometry)) throw Error('Missing hatch seal')
      const { radius, tube } = seal.geometry.parameters
      expect(2 * (radius - tube)).toBeCloseTo(diameter)
      expect(evaDiameters[id]).toBe(diameter)
      expect(frame.getWorldDirection(new Vector3()).y).toBeCloseTo(up)
    }
  })

  it('mates the retracted seals and the passive face on the same plane', () => {
    expect([passageDiameter, lockCount]).toEqual([.8, 12])
    for (const active of [false, true]) {
      const socket = new MeshBasicMaterial()
      const face = port(new Group(), { ...materials, socket }, 0, active)
      const bounds = new Box3().setFromObject(face, true)
      expect(bounds.min.z).toBeCloseTo(0, 6)
      let bore = Infinity
      const seals: number[] = []
      face.traverse(obj => {
        if (!(obj instanceof Mesh)) return
        if (obj.geometry instanceof ExtrudeGeometry) {
          const p = obj.geometry.getAttribute('position')
          for (let i = 0; i < p.count; i++) bore = Math.min(bore, Math.hypot(p.getX(i), p.getY(i)))
        }
        if (obj.material === socket && obj.geometry instanceof TorusGeometry) {
          expect(new Box3().setFromObject(obj, true).min.z).toBeCloseTo(0, 6)
          seals.push(obj.geometry.parameters.radius)
        }
      })
      expect(bore * 2).toBeCloseTo(passageDiameter, 5)
      expect(seals).toHaveLength(active ? 2 : 0)
    }
  })

  it('groups the 22 Wentian interfaces according to the 2019 design', () => {
    const { top, ram, zenith, nadir } = wentianSites
    expect(top.length + ram.length).toBe(14)
    expect([zenith.length, nadir.length]).toEqual([1, 7])
    for (const points of [top, ram, zenith, nadir]) {
      expect(new Set(points.map(point => point.join(','))).size).toBe(points.length)
    }
  })

  it('zooms and pans the model using the same contain fit as the photograph', () => {
    for (const { aspect, fov } of Object.values(referenceViews)) {
      for (const [width, height] of [[390, 218], [480, 420], [960, 277]]) {
        const zoom = 2.4
        const dx = -139, dy = -82
        const lens = cropProjection(fov, aspect, width, height, zoom, dx, dy)
        const fit = Math.min(width / aspect, height)
        const mag = height * Math.tan(fov * Math.PI / 360) / Math.tan(lens.fov * Math.PI / 360)
        const x = width * (1 + lens.shift) / 2 + .17 * aspect * mag
        const y = height * (1 - lens.rise) / 2 - .21 * mag
        expect(x).toBeCloseTo((width / 2 + .17 * fit * aspect) * zoom + dx)
        expect(y).toBeCloseTo((height / 2 - .21 * fit) * zoom + dy)
      }
    }
  })

  it('folds the long links over Wentian and keeps the camera on them', () => {
    const length = foldedArm.slice(1).reduce((sum, point, i) =>
      sum + Math.hypot(...point.map((value, k) => value - foldedArm[i][k])), 0)
    expect(Math.abs(length - 10.2)).toBeLessThan(.25)
    const [x, y, z] = armTarget
    // Midpoint of the two long links near pixel (1149, 759) in the third
    // photo. Allow for parallax above the solar array plane.
    expect(Math.abs(x - 6.5)).toBeLessThan(.3)
    expect(Math.abs(z - .5)).toBeLessThan(.3)
    const radius = modules[1].diameter / 2
    expect(y).toBeGreaterThan(radius)
    for (const [u, v] of [foldedArm[0], foldedArm[foldedArm.length - 1]]) {
      expect(Math.abs(Math.hypot(u, v) - radius)).toBeLessThan(.03)
    }
    expect(foldedArm[3][2] - foldedArm[2][2]).toBeGreaterThan(3.5)
    expect(foldedArm[4][2] - foldedArm[5][2]).toBeGreaterThan(3.5)
  })

  it('extends both platforms away from Tianhe and leaves the cargo path clear', () => {
    const mesh: Group = externalPlatforms(new Group(), {
      edge: 1, silver: 2, foil: 3, gray: 4, white: 5, lacquer: 6,
    })
    const bounds = new Box3().setFromObject(mesh)
    expect(bounds.min.x).toBeLessThan(-3.3)
    expect(bounds.max.x).toBeLessThan(-.6) // port half-width
    expect(bounds.min.y).toBeLessThan(-2)
    expect(bounds.max.y).toBeGreaterThan(2)
    expect(bounds.min.z).toBeGreaterThan(8.42)
    expect(bounds.max.z).toBeLessThan(12.02)
    // The curved door and its guides sweep the lower hull. A centre
    // brace here can clip the moving door even if the carriage clears it.
    let minRadius = Infinity
    mesh.traverse(object => {
      if (!(object instanceof Mesh)) return
      const p = object.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) < 0 && Math.abs(p.getZ(i) - bayCentre) < .76) {
          minRadius = Math.min(minRadius, Math.hypot(p.getX(i), p.getY(i)))
        }
      }
    })
    expect(Number.isFinite(minRadius)).toBe(true)
    expect(minRadius).toBeGreaterThan(2.12)
    expect(phases.slice(0, -1).map(t => transfer(t).stage)).toEqual([0, 1, 2, 3, 4])
    expect(transfer(0)).toMatchObject({ home: 1, innerOpen: 1, turn: 0, extend: 0 })
    expect(transfer(stowed)).toMatchObject({ home: 0, innerOpen: 0, turn: 1, outerOpen: 0, extend: 0 })
    expect(transfer(1)).toMatchObject({ outerOpen: 1, turn: 1, extend: 1 })
    for (let i = 0; i <= 100; i++) {
      const { innerOpen, outerOpen, extend, turn, home } = transfer(i / 100)
      expect(innerOpen * outerOpen).toBe(0)
      if (home > 0) expect(innerOpen).toBe(1)
      if (turn > 0) expect(innerOpen + home).toBe(0)
      if (outerOpen > 0) expect(turn).toBe(1)
      if (extend > 0) expect(outerOpen).toBe(1)
    }
  })

  it('moves the carrier from the work section to the Earth-facing port', () => {
    const bay = new Group()
    const instrument = new MeshBasicMaterial()
    const move = freight(bay, { ...materials, socket: instrument })
    const at = (time: number) => {
      move(-bayCentre, time, true)
      bay.updateMatrixWorld(true)
      const bounds = new Box3()
      bay.traverse(obj => {
        if (obj instanceof Mesh && obj.material === instrument && obj.parent) bounds.expandByObject(obj.parent, true)
      })
      return bounds
    }
    // The socket is on the moving platform. Check the full welded assembly,
    // including the grapple fixture. The platform turns after clearing the bulkhead.
    const inside = at(0)
    expect(inside.isEmpty()).toBe(false)
    expect(inside.max.z).toBeLessThan(-1.6)
    for (let i = 0; i <= 40; i++) {
      const b = at(i / 40)
      expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(.6)
      if (b.min.z < -1.4) expect(Math.max(-b.min.y, b.max.y)).toBeLessThan(.63)
      if (b.min.y < -1.65) expect(Math.max(-b.min.z, b.max.z)).toBeLessThan(.62)
    }
    expect(at(1).max.y).toBeLessThan(-2.1)
  })

  it('tells the assembly in date order', () => {
    const dates = stops.map(([date]) => date)
    expect(dates).toEqual([...dates].sort())
  })

  it('binds every static control to a unique element in the stage', () => {
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])
    const controls = [...runtime.matchAll(/\$\('([^']+)'\)/g)].map(match => match[1])
    expect(new Set(ids).size).toBe(ids.length)
    expect(controls).toContain('compareArray')
    expect(controls.filter(id => !ids.includes(id))).toEqual([])
  })

  it('has English for every word in the interface', () => {
    const written = [
      ...[...html.matchAll(/>([^<>]+)</g)].map(match => match[1].trim()),
      ...[...html.matchAll(/(?:aria-label|title|alt)="([^"]+)"/g)].map(match => match[1]),
    ].filter(text => chinese.test(text))
    written.push(...copy.items.flatMap(item => [item.name, item.text, item.stat]).filter(s => chinese.test(s)))
    for (const clue of [...landmarks.array, ...landmarks.freight]) {
      written.push(clue.title, clue.seen, clue.limit)
    }
    const dictionary: Record<string, string> = english
    expect(written.filter(text => !dictionary[text])).toEqual([])
    expect(Object.values(dictionary).filter(text => chinese.test(text))).toEqual([])
  })
})
