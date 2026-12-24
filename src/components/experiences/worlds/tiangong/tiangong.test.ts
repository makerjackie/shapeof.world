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
import { deckStudy, payloadSize, payloadUnits, technologyRack } from './technology-rack.js'
import { album } from './album.js'
import { equipment, photoRole } from './equipment.js'
import { bounds, classroom, visit } from './cabin-poses.js'
import { transitBounds, pointInStation } from './transit.js'
import { panoramaFrame } from './panorama.js'
import { evidence, license, sources } from './record.js'
import { records } from './library.js'
import { cite } from './source-links.js'
import { mediaPath } from './host.js'
import { decodeUV, fitsAtlas } from './irradiance.js'
import panoramas from './panorama.json'
import { guide } from './rack-guide.js'

const chinese = /[一-鿿]/
const materials = {
  silver: 1, socket: 2, gray: 3, lacquer: 4, sheet: new MeshBasicMaterial(),
  edge: 5, foil: 6, white: 7, pvStrip: 8, pvTape: 9, copper: 10, rail: 11,
  glass: 12, rim: 13, black: 14, ink: 15,
}

describe('Tiangong', () => {
  it('publishes the original source links on the website', () => {
    const list = records()
    for (const [, entries] of sources) {
      for (const [, url, cc] of entries) {
        expect(list).toContain(`href="${url}"`)
        if (cc) expect(list).toContain(`href="${license[cc as keyof typeof license]}"`)
      }
    }
    const ref = { href: '', target: '', rel: '', textContent: '' }
    cite(ref, evidence.classWT[1], '看央视原片')
    expect(ref).toEqual({
      href: evidence.classWT[1], target: '_blank', rel: 'noopener noreferrer', textContent: '看央视原片 ↗',
    })
  })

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

  it('uses the handbook payload dimensions and the photographed drawer combination', () => {
    expect(payloadSize).toEqual({ width: .44, depth: .6, heights: [.16, .331, .502] })
    for (const side of [-1, 1]) {
      const column = payloadUnits.filter(p => p.x * side > 0)
      expect(column.map(p => p.size)).toEqual(side < 0 ? [1, 1, 2, 1, 2] : [1, 2, 2, 1, 1])
      expect(column.reduce((s, p) => s + p.size, 0)).toBe(7)
      for (const [i, p] of column.entries()) {
        expect(p.height).toBeCloseTo(payloadSize.heights[p.size - 1])
        if (i > 0) {
          const prev = column[i - 1]
          expect(prev.y - p.y - (prev.height + p.height) / 2).toBeCloseTo(.011)
        }
      }
    }
    const stirling = payloadUnits.filter(p => p.stirling)
    expect(stirling).toHaveLength(1)
    expect(stirling[0].x).toBeLessThan(0)
    expect(stirling[0].y).toBeLessThan(-.42)
    expect(stirling[0].draw).toBe(0)
  })

  it('leaves older share links intact and reveals the test rack only on the node end of the deck', () => {
    const item = equipment[2][9]
    expect(equipment[2][8].type).toBe('freight')
    expect(item.type).toBe('technology')
    expect(album[item.album][0]).toBe('fig17')
    expect(guide.technology.page).toBe(46)
    const m = { ...materials, ivory: [16, 17], frame: 18, shell: 19, brass: 20, mat: 21, line: 22 }
    const panel = deckStudy(new Group(), m, () => {}, item)
    const b = new Box3().setFromObject(panel, true)
    expect(b.min.z).toBeCloseTo(item.pin[2] - .4925, 3)
    expect(b.max.z).toBeCloseTo(item.pin[2] + .4925, 3)
    expect(b.min.y).toBeGreaterThan(-1.082)
    expect(b.max.y).toBeLessThan(-.85)
    expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(.85)
    expect(panel.children[0].getWorldDirection(new Vector3()).y).toBeCloseTo(1, 6)

    const scene = technologyRack(new Group(), m, () => {}, item.name, true)
    if (!('stage' in scene)) throw Error('Missing test-rack study')
    for (const f of [0, .2, .5, .8, 1, 0]) {
      scene.stage(f)
      const [frame, single, double] = scene.pieces
      const a = new Box3().setFromObject(single, true)
      const b = new Box3().setFromObject(double, true)
      for (const [index, part] of [a, b].entries()) {
        expect(part.max.x - part.min.x).toBeCloseTo(.44, 5)
        expect(part.max.y - part.min.y).toBeCloseTo(index ? .331 : .16, 5)
        expect(part.min.z).toBeCloseTo(scene.pieces[index + 1].position.z - .6, 5)
        const marks = scene.guides[index]
        expect(marks.visible).toBe(part.min.z - frame.position.z > .002)
        if (marks.visible) {
          const bounds = new Box3().setFromObject(marks, true)
          expect(bounds.min.z).toBeGreaterThan(frame.position.z)
          expect(bounds.max.z).toBeLessThan(part.min.z)
        }
        if (f === 1) expect(part.min.z).toBeGreaterThan(frame.position.z)
        if (f === 0) expect(part.min.z).toBeCloseTo(-.6, 5)
      }
      expect(a.intersectsBox(b)).toBe(false)
    }
  })

  it('keeps the classroom stops and the 360-degree views within the walkable passage', () => {
    expect(classroom.map(group => group.views.length)).toEqual([3, 4, 5])
    for (const [i, group] of classroom.entries()) {
      const source = evidence[group.ref as keyof typeof evidence]
      expect(source[1]).toMatch(/^https:\/\/tv\.cctv\.com\//)
      for (const { time } of group.views) expect(time).toMatch(/^(?:\d:)?\d\d:\d\d$/)
      const poses = [...group.views, ...equipment[i].flatMap(s => [visit(s), visit(s, true)])]
      for (const { eye, yaw, pitch } of poses) {
        expect([yaw, pitch, ...eye].every(Number.isFinite)).toBe(true)
        expect(transitBounds(i, eye[0], eye[1], eye[2], bounds)).toEqual(eye)
      }
    }
    for (const [i, { eye }] of panoramas.entries()) {
      expect(transitBounds(i, eye[0], eye[1], eye[2], bounds)).toEqual(eye)
    }
  })

  it('keeps the live and panoramic viewing rays aligned in the two rotated labs', () => {
    for (const [i, { eye }] of panoramas.entries()) {
      const [x, y, z] = eye
      const origin = new Vector3().fromArray(pointInStation(i, [x, y, z]))
      for (const xyz of [[1, 0, 0], [0, 1, 0], [0, 0, -1], [-.6, .7, .5]]) {
        const point = pointInStation(i, [x + xyz[0], y + xyz[1], z + xyz[2]])
        const ray = new Vector3().fromArray(point).sub(origin).applyMatrix3(panoramaFrame[i])
        expect(ray.distanceTo(new Vector3().fromArray(xyz))).toBeLessThan(1e-6)
      }
    }
  })

  it('keeps all six arrival clues near their photographed locations', () => {
    for (const id of ['room0', 'room1', 'room2'] as const) {
      const { axes, eye, fov, aspect } = referenceViews[id]
      const scale = .5 / Math.tan(fov * Math.PI / 360)
      for (const { xyz, uv } of landmarks[id]) {
        const p = new Vector3().fromArray(xyz).sub(new Vector3().fromArray(eye)).applyMatrix4(axes.clone().invert())
        expect(p.z).toBeLessThan(0)
        const u = .5 - p.x / p.z * scale / aspect
        const v = .5 + p.y / p.z * scale
        expect(Math.hypot(u - uv[0], v - uv[1])).toBeLessThan(.04)
      }
    }
  })

  it('rejects a light map for a different room, a moved surface or a corrupt triangle range', () => {
    const buf = new ArrayBuffer(136)
    new Uint32Array(buf, 0, 5).set([0x334c4754, 2, 41, 3, 1])
    new Uint32Array(buf, 116, 2).set([0, 3])
    new Uint16Array(buf, 124, 6).set([1, 2, 3, 4, 5, 6])
    const [shape] = decodeUV(buf, 2)
    expect(shape.ordinal).toBe(41)
    expect(Array.from(shape.uv)).toEqual([1, 2, 3, 4, 5, 6])
    const surface = { count: 3, array: new Float32Array(9) }
    expect(fitsAtlas(surface, shape)).toBe(true)
    surface.array[7] = .003
    expect(fitsAtlas(surface, shape)).toBe(false)
    expect(() => decodeUV(buf, 3)).toThrow()
    new Uint32Array(buf, 116, 2)[1] = 4
    expect(() => decodeUV(buf, 2)).toThrow()
  })

  it('versions all cabin references together and distinguishes context from an equipment photo', () => {
    for (let i = 0; i < 7; i++) {
      const names = ['room' + i + '.webp', 'room' + i + '.uv.gz']
      if (i < 4) names.push('look' + i + '.webp', 'detail' + i + '.webp')
      for (const name of names) expect(mediaPath(name)).toBe('/assets/tiangong/v3/' + name)
    }
    for (const [file] of album) expect(mediaPath(file + '.webp')).toContain('/v2/')
    expect(photoRole(equipment[2][8], album[23][3])).toBe('资料画面')
    expect(photoRole(equipment[2][0], '在轨实拍')).toBe('环境参考')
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
    for (const group of classroom) written.push(group.source, ...group.views.map(view => view.title))
    for (const item of equipment.flat()) written.push(item.name, item.fact, item.limit, item.proof, item.label)
    for (const clue of Object.values(landmarks).flat()) {
      written.push(clue.title, clue.seen, clue.limit)
    }
    const unit = guide.technology
    written.push(unit.upper, unit.lower, unit.description)
    const dictionary: Record<string, string> = english
    expect(written.filter(text => !dictionary[text])).toEqual([])
    expect(Object.values(dictionary).filter(text => chinese.test(text))).toEqual([])
  })
})
