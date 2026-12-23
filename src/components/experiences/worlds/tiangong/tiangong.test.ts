import { describe, expect, it } from 'vitest'
import { Box3, Group, Mesh } from 'three'
import { bayCentre, externalPlatforms, transfer } from './cargo.js'
import copy from './copy.json'
import english from './content.en.json'
import html from './stage.html?raw'
import { armTarget, coreAft, foldedArm, modules, nodeFace, stops, visitingWings, wings } from './dimensions.js'

const chinese = /[一-鿿]/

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
    const cargoX = nodeX - pxPerMetre * (coreAft + .03 + tianzhou.axis)
    const crewX = nodeX + pxPerMetre * (nodeFace + .03 + shenzhou.axis)
    expect(Math.abs(cargoX - 735)).toBeLessThan(6)
    expect(Math.abs(crewX - 1310)).toBeLessThan(6)
    expect(Math.abs(tianzhou.chord * pxPerMetre - 56)).toBeLessThan(4)
    expect(Math.abs(shenzhou.chord * pxPerMetre - 37)).toBeLessThan(4)
    expect(tianzhou.span).toBeCloseTo(14.9, 1)
    expect(shenzhou.span).toBeCloseTo(17, 1)
    expect([tianzhou.panels, shenzhou.panels]).toEqual([3, 4])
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
    for (let i = 0; i <= 100; i++) {
      const { innerOpen, outerOpen, extend } = transfer(i / 100)
      expect(innerOpen * outerOpen).toBe(0)
      if (extend > 0) expect(outerOpen).toBe(1)
    }
  })

  it('tells the assembly in date order', () => {
    const dates = stops.map(([date]) => date)
    expect(dates).toEqual([...dates].sort())
  })

  it('has English for every word in the interface', () => {
    const written = [
      ...[...html.matchAll(/>([^<>]+)</g)].map(match => match[1].trim()),
      ...[...html.matchAll(/(?:aria-label|title|alt)="([^"]+)"/g)].map(match => match[1]),
    ].filter(text => chinese.test(text))
    written.push(...copy.items.flatMap(item => [item.name, item.text, item.stat]).filter(s => chinese.test(s)))
    const dictionary: Record<string, string> = english
    expect(written.filter(text => !dictionary[text])).toEqual([])
    expect(Object.values(dictionary).filter(text => chinese.test(text))).toEqual([])
  })
})
