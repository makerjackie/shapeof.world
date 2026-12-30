import { describe, expect, it } from 'vitest'
import { mantle } from './cluster'
import { framing, GROUP_MM, macroScale, oak } from './layout'
import { along, dance, DEG, FAR, NEAR, timing } from './model'
import { wingMesh } from './wing'
import { workerMesh } from './worker'

const sizes = [[1440,900], [390,844], [360,640], [844,390], [667,375]]

describe('worker and mantle at their modelled scale', () => {
  it('keeps the clothed body, antennae, wings and layered mesh inside the drawing budget', () => {
    const meshes = [workerMesh('scout'),wingMesh(true),workerMesh('neighbour'),wingMesh(false)]
    const [body,wing] = meshes
    body.computeBoundingBox()
    wing.computeBoundingBox()
    expect(body.boundingBox!.min.y).toBeCloseTo(-7,0)
    expect(body.boundingBox!.max.y).toBeGreaterThan(8)
    expect(wing.boundingBox!.max.y - wing.boundingBox!.min.y).toBeCloseTo(9.2,0)
    const [scout,film,worker,membrane] = meshes.map(m=>m.index!.count / 3)
    expect(scout + film + 45 * (worker + membrane) + 2 * (mantle(false).length + 7100) + 200).toBeLessThan(600000)
    for (const mesh of meshes) mesh.dispose()
  })
  it('keeps two lower layers and substantially the same outline with fewer workers on a phone', () => {
    const [full,light] = [mantle(false),mantle(true)]
    expect(light.length).toBeLessThan(full.length)
    for (const bees of [full,light]) {
      expect(new Set(bees.map(b=>b.layer))).toEqual(new Set([0,1,2]))
      const outside = bees.filter(b=>b.layer === 0 && b.y < 0)
      expect(outside.filter(b=>Math.abs(b.turn) < Math.PI/2).length / outside.length).toBeGreaterThan(.8)
      expect(-Math.min(...outside.map(b=>b.y))).toBeGreaterThan(GROUP_MM*.967)
    }
    for (let i=0;i<8;i++) {
      const band = (bees: typeof full) => bees.filter(b=>Math.floor(-8*b.y/GROUP_MM) === i).map(b=>b.x)
      expect(Math.abs(Math.max(...band(full))-Math.max(...band(light)))).toBeLessThan(12)
      expect(Math.abs(Math.min(...band(full))-Math.min(...band(light)))).toBeLessThan(12)
    }
  })
})

describe('sun, tree and scout in the five review frames', () => {
  it('never covers the disc, loses the grab point or crosses a screen edge in a full turn', () => {
    for (const [w,h] of sizes) {
      const frame=framing(w,h)
      let gap=Infinity
      for (const metres of [NEAR,410,1010,FAR]) for (let deg=-180;deg<180;deg+=6) {
        const tree=oak(frame,{metres,bearing:deg*DEG})
        gap=Math.min(gap,tree.x-tree.side*.5,w-tree.x-tree.side*.5,tree.y-tree.side*.94-frame.sunY,
          (frame.portrait ? h*.465 : h*.859)-tree.y)
      }
      expect(gap).toBeGreaterThan(4)
    }
  })
  it('keeps the complete sweep, including the antennae on turns, away from the step bar', () => {
    // Rotating the trajectory preserves the enclosing radius.
    for(const metres of [NEAR,220,410,890,1310,FAR]) {
      const { circuit } = timing(metres)
      let radius=0
      for(let i=0;i<1800;i++) {
        const p=dance({metres,bearing:0},i/1800*circuit*8)
        for(const [x,y] of [[2.65,8.6],[5.1,2.5],[4.38,-6.8],[0,-7.2]]) for(const sign of [-1,1]) {
          const tip=along(p.angle,y,x*sign)
          radius=Math.max(radius,Math.hypot(p.x+tip.x,p.y+tip.y))
        }
      }
      for(const [w,h] of sizes) {
        const frame=framing(w,h)
        const r=radius*macroScale(frame,metres)
        expect(frame.focusX+r).toBeLessThan(w-5)
        expect(frame.focusY+r).toBeLessThan(h-(frame.portrait?112:frame.low?56:86))
        expect(frame.focusY-r).toBeGreaterThan(frame.portrait?h*.416:46)
      }
    }
  })
})
