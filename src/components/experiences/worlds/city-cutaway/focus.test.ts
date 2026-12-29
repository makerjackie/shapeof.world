import { Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { Director, observe, start } from './director'
import { dimming, layers } from './focus'
import { initialDrainage } from './model'
import { describe as share, restore } from './share'
import { floorAt, floors, type StepId } from './story'
import { sewer, storm } from './mains'
import { pointsFor } from './points'
import { aim, descent, journey, opening, viewFor } from './view'
import { Workshop } from './workshop'

describe('daylight in the city section', () => {
  it('leaves the model intact on the table, then keeps only the selected stratum in full light', () => {
    for (const stage of ['street', 'return'] as const)
      for (const id of layers) expect(dimming(stage, id, undefined, 1)).toBe(0)
    for (const { layer } of floors) {
      const full = layers.filter(id => dimming('slice', id, layer, 1) === 0)
      expect(full).toEqual([layer])
    }
  })

  it('keeps both ends of an explanation visible and separates the two power supplies', () => {
    const lit = (step: StepId, live = 1) => layers.filter(id => dimming(step, id, undefined, live) === 0)
    expect(lit('tap')).toEqual(['water', 'sewer'])
    expect(lit('pile')).toEqual(['rock', 'office', 'pile'])
    expect(lit('lamp')).toContain('power')
    expect(lit('lamp', 0)).toContain('metro')
    expect(lit('lamp', 0)).not.toContain('power')
    expect(lit('metro')).toContain('metro')
    expect(lit('outfall')).toEqual(expect.arrayContaining(['storm', 'river', 'road']))
  })

  it('follows a change of vantage point during the recorded storm, even when paused', () => {
    const p = restore(decodeShareState('step:storm,t:435,c:280,act:1'))
    const d = new Director(p, true)
    for (const [at, main] of [['storm', 'storm'], ['tide', 'river'], ['metro', 'metro']] as const) {
      const { f } = d.tick(observe(p, at), 0, true)
      expect(f.watching).toBe(at)
      expect(f.stage).toBe('storm')
      expect(dimming(f.stage, main, f.layer, f.live, f.watching)).toBe(0)
      expect(dimming(f.stage, 'gas', f.layer, f.live, f.watching)).toBeGreaterThan(.5)
    }
  })

  it('opens old fibre and gas links on their own layer and retains explicit depths', () => {
    for (const name of ['fiber', 'gas']) {
      const state = restore(decodeShareState('step:' + name))
      const recovered = restore(decodeShareState(encodeShareState(share(state, initialDrainage()))))
      for (const p of [state, recovered]) {
        expect(p.step).toBe('slice')
        expect(p.running).toBe(false)
        expect(floorAt(p.depth).layer).toBe(name)
      }
      expect(restore(decodeShareState('step:' + name + ',down:0.82')).depth).toBe(.82)
    }
  })

  it('keeps the inlet, outlet and piles between the controls on upright screens', () => {
    const camera = new PerspectiveCamera(26, 1, .02, 1000)
    for (const [w, h] of [[360, 640], [390, 844]]) {
      const aspect = w / h
      const start = opening(11, aspect, false)
      expect(opening(60, aspect, false)).toEqual(start)
      for (const [step, x, y, z] of [
        ['storm', 2.62, 9.6, 6.09], ['tide', 61.2, 3.5, 8.8], ['pile', -53, -21.4, 10],
      ] as const) {
        const shot = viewFor({ step, detail: false, acted: false }, aspect)
        expect(journey(start, shot).seconds).toBeLessThanOrEqual(1.6)
        aim(camera, shot, w, h)
        const point = new Vector3(x, y, z).project(camera)
        const py = h * (1 - point.y) / 2
        expect(Math.abs(point.x)).toBeLessThan(.9)
        expect(py).toBeGreaterThan(211)
        expect(py).toBeLessThan(h - (step === 'pile' ? 144 : 193))
      }
    }
  })

  it('labels the physical drain and a real pile, even where a phone sees only part of the section', () => {
    const camera = new PerspectiveCamera(26, 1, .02, 1000)
    for (const [w, h] of [[360, 640], [390, 844], [667, 375], [844, 390], [1440, 900]]) {
      for (let index = 0; index <= 200; index++) {
        const depth = index / 200
        aim(camera, descent(depth, w / h), w, h)
        const [[,,at]] = pointsFor({ ...start('slice'), depth }, w < h)
        const { layer } = floorAt(depth)
        const pin = new Vector3(...at).project(camera)
        expect(Math.abs(pin.x), layer + ' at ' + depth).toBeLessThan(.91)
        if (layer === 'storm' || layer === 'sewer') {
          const pipe = layer === 'storm' ? storm : sewer
          expect(at[0]).toBeGreaterThan(pipe.from)
          expect(at[0]).toBeLessThan(pipe.to)
        }
        if (layer === 'pile') expect([-57.2, -52.5, -47.7, -43]).toContain(at[0])
        if (depth === 1) expect(h * (1 - pin.y) / 2).toBeLessThan(h - (h <= 510 ? 105 : 154))
      }
    }
  })

  it('keeps different metal and concrete finishes in one opaque draw and lights in their own draw', () => {
    const parent = new Group(), kit = new Workshop()
    kit.box(0, 0, 0, 1, 1, 1, 0xddddee, 'steel')
    kit.box(1, 0, 0, 1, 1, 1, 0xcccbbb, 'wall')
    kit.box(2, 0, 0, 1, 1, 1, 0xfffbec, 'light')
    kit.finish(parent)
    expect(parent.children).toHaveLength(2)
    const body = parent.children.find(o => o instanceof Mesh && o.material instanceof MeshStandardMaterial) as Mesh
    const coating = body.geometry.getAttribute('coating')
    expect(coating.count).toBe(body.geometry.getAttribute('position').count)
    expect(coating.getX(0)).toBeCloseTo(.26, 2)
    expect(coating.getY(0)).toBeCloseTo(.81, 2)
    expect(coating.getX(coating.count - 1)).toBeCloseTo(.92, 2)
    expect(coating.getY(coating.count - 1)).toBeCloseTo(.03, 2)
  })
})
