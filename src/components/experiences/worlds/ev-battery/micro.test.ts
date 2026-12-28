import { BufferGeometry, type InstancedBufferGeometry, type Mesh } from 'three'
import { expect, it } from 'vitest'
import { Micro } from './micro'

/** The instance buffers driving the actual drawing are testable without
 * a WebGL context. Check them before and after the first animated frame. */
it('shows the charge at the electrodes, including a still frame at zero current', () => {
  const m = new Micro(true,new BufferGeometry())
  try {
    const electrons = m.scene.getObjectByName('electrons')!
    const ions = (m.scene.getObjectByName('lithium') as Mesh<InstancedBufferGeometry>).geometry
    const read = (soc:number, amperes:number) => {
      m.captureRecovery(soc,amperes)
      m.tick(0,0)
      const coords = ions.getAttribute('aAt')
      const bound = ions.instanceCount-m.swimming
      let graphite = 0
      for (let k=0;k<bound;k++) if (coords.getX(k)<0) graphite++
      return { graphite, bound, moving:m.swimming }
    }
    const normal = read(.62,163)
    expect(normal.moving).toBeGreaterThan(0)
    expect(electrons.visible).toBe(true)
    const full = read(.98,27)
    expect(full.moving).toBeGreaterThan(0)
    expect(full.moving).toBeLessThan(normal.moving)
    expect(full.bound).toBe(normal.bound)
    expect(full.graphite).toBeGreaterThan(normal.graphite)
    expect(read(.62,163)).toEqual(normal)
    m.tick(.05,0)
    const phase = m.u.uRun.value
    m.stuck = m.metal = 1
    const cold = read(.62,0)
    expect(cold.graphite).toBe(normal.graphite)
    expect(cold.moving).toBe(0)
    expect(m.metal).toBe(0)
    for (let i=0;i<120;i++) m.tick(.05,0)
    expect(m.swimming).toBe(0)
    expect(m.blocked+m.arrived).toBe(0)
    expect(electrons.visible).toBe(false)
    expect(m.u.uRun.value).toBe(phase)
    expect(m.u.uSpark.value).toBe(0)
    m.brakeShare.value = 1
    m.restart(1)
    expect(m.brakeShare.value).toBe(0)
    expect(m.way).toBe(1)
  } finally {
    m.dispose()
  }
})
