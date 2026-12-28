import { describe, expect, it } from 'vitest'
import { scaleReadout } from '../mini/network'
import { networkOps } from '../mini/network-types'
import { assemble } from './assemble'
import { lensFixture, maskFixture } from './lens-fixture'
import { nodeKey, resolveFocus } from './select'
import { fit, project, rayPick } from './space'

describe('miniature circuit', () => {
  it('binds every visible neuron and wire to an existing local record', () => {
    for (const op of networkOps) {
      const props = lensFixture('neurons', op)
      const net = props.explore!.net!
      const m = assemble(props, 1.34)
      const pins = m.blocks.filter(b => b.surface === 'orb')
      expect(pins.map(b => b.pick?.[1]), op).toEqual(net.columns.flatMap((c, k) => c.values.map((_, i) => nodeKey(k, i))))
      const all = new Map(pins.map(b => [b.pick![1], b.at]))
      const wires = m.paths.filter(p => p.pick?.[0] === 'edge')
      expect(wires, op).toHaveLength(net.edges.length)
      for (let k = 0; k < wires.length; k++) {
        const wire = wires[k], edge = net.edges[k]
        expect(wire.pick![1]).toBe(k)
        const a = all.get(nodeKey(edge.from, edge.i))!, b = all.get(nodeKey(edge.to, edge.j))!
        for (let c = 0; c < 3; c++) {
          expect(wire.points[0][c]).toBeCloseTo(a[c], 12)
          expect(wire.points.at(-1)![c]).toBeCloseTo(b[c], 12)
        }
        if (edge.term === 0) expect(wire.moving).toBe(false)
      }
    }
  })
  it('highlights the leading logit in original vocabulary order, including its fitted constant input', () => {
    for (const lang of ['zh', 'en'] as const) {
      const p = lensFixture('neurons', 'head', lang)
      const net = p.explore!.net!
      const { node } = resolveFocus(net)
      expect(net.columns[1].ids![node % 1000]).toBe(p.candidates[0].id)
      const into = net.edges.filter(e => nodeKey(e.to, e.j) === node)
      expect(into).toHaveLength(13)
      expect(into.at(-1)!.term).toBe(into.at(-1)!.weight)
      expect(into.reduce((sum, e) => sum + e.term, 0)).toBeCloseTo(net.columns[1].values[node % 1000], 12)
    }
  })
  it('follows the selected node or wire, including a stale index after an operation change', () => {
    const net = lensFixture('neurons', 'encQ').explore!.net!
    const natural = resolveFocus(net)
    expect(Math.floor(natural.node / 1000)).toBe(1)
    expect(resolveFocus(net, 5).node).toBe(5)
    expect(net.edges[resolveFocus(net, 5).edge].i).toBe(5)
    const input = resolveFocus(net, 5)
    expect(resolveFocus(net, input.node, input.edge)).toEqual(input)
    const chosen = resolveFocus(net, natural.node, 9)
    expect(chosen).toEqual({ node: nodeKey(1, 0), edge: 9 })
    expect(resolveFocus(net, 4005, 888)).toEqual(natural)
  })
  it('keeps the inspector’s original input and wire when a readout contribution is turned off', () => {
    const p = lensFixture('neurons', 'head')
    const net = p.explore!.net!
    const focus = resolveFocus(net, 5)
    const revised = scaleReadout(net, focus.edge, 0)
    const m = assemble({ ...p, explore: { ...p.explore!, ...focus, net: revised } }, 1.3)
    expect(m.blocks.find(b => b.surface === 'orb' && b.hot)?.pick).toEqual(['node', focus.node])
    const line = m.paths.find(p => p.pick?.[0] === 'edge' && p.pick[1] === focus.edge)
    expect(line?.opacity).toBe(1)
    expect(line?.moving).toBe(false)
  })
  it('picks spherical contacts and all signed terms on the same projected geometry', () => {
    for (const [w,h] of [[900,700],[390,365],[375,200]]) {
      const m = assemble(lensFixture('neurons', 'head'), w / h)
      const frame = fit(m, w, h)
      for (const b of m.blocks.filter(b => b.surface === 'orb')) {
        const [x,y] = project(frame, b.at)
        expect(rayPick(frame, m.blocks, x, y, m.paths)).toEqual(b.pick)
      }
      for (const line of m.paths.filter(line => line.pick)) {
        const [x,y] = project(frame, line.points[5])
        expect(rayPick(frame, [], x, y, [line])).toEqual(line.pick)
      }
    }
  })
})

describe('post-SiLU mask', () => {
  it('keeps the muted coordinate readable and still across expert, sum and readout', () => {
    for (const shared of [false,true]) for (const coordinate of [1,-1]) {
      const {props,cut} = maskFixture(coordinate,shared)
      const { expert,mix,head } = cut.after
      const index = expert.columns.findIndex(c=>c.id==='silu'), row=expert.facts.channel
      const muted = nodeKey(index,row)
      expect(expert.columns[index].tag).toBe('M·SiLU')
      expect(resolveFocus(expert).node).toBe(muted)
      for (const net of [expert,mix,head]) {
        const focus = resolveFocus(net)
        const model = assemble({...props,explore:{ module:0,modules:[],net,...focus }},390/575)
        const orbs = model.blocks.filter(b=>b.surface==='orb')
        expect(orbs.every(b=>[...b.at,...b.size,b.energy].every(Number.isFinite))).toBe(true)
        expect(orbs.find(b=>b.hot)?.pick).toEqual(['node',focus.node])
        net.columns.forEach((col,c)=>col.values.forEach((v,i)=>{
          if (col.active?.[i]!==false) return
          expect(v).toBe(0)
          const pin = orbs.find(b=>b.pick?.[1]===nodeKey(c,i))!
          expect(pin.energy).toBe(0)
          expect(pin.phase).toBeUndefined()
        }))
        for (const line of model.paths.filter(p=>p.pick?.[0]==='edge')) {
          if (net.edges[line.pick![1]].term===0) expect(line.moving).toBe(false)
        }
        expect(model.blocks.some(b=>/NaN|Infinity/.test(b.mark?.title ?? ''))).toBe(false)
        if (net===expert) {
          const stamp=model.blocks.find(b=>b.mark && b.pick?.[0]==='node' && b.pick[1]===muted)
          expect(stamp?.mark?.title).toBe('0')
        }
      }
    }
  })
})
