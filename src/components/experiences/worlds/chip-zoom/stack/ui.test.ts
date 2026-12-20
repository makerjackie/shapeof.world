import { afterEach, describe, expect, it } from 'vitest'
import type { StackFile } from './czs'
import { isNoHit, pickScene, pickStack, topOf, traceRay } from './pick'
import { STACK } from './sky130'
import { CONDUCTOR_TOTAL, HOLE_TOTAL, STACK_TOP } from './StackRuler'
import { keepTogether } from './copy'

/** The scene's own answer to "where does the tap's ray cross this height": world y = height × exag,
 * layout y = −world z (as the picker in StackScene computes it). */
function rayAt(origin: [number, number, number], direction: [number, number, number], exag: number) {
  return (id: string): [number, number] | null => {
    const z = topOf(id)
    if (Math.abs(direction[1]) < 1e-9) return null
    const t = (z * exag - origin[1]) / direction[1]
    return t > 0 ? [origin[0] + direction[0] * t, -(origin[2] + direction[2] * t)] : null
  }
}
const corner: StackFile = {
  unitNm: 5, origin: [2948, 0], size: [640, 640],
  // One met1 line, x 100–110, y 100–101 (window frame).
  sections: [{ layer: 'met1', kind: 'trap', axis: 'h', count: 1, data: new Float32Array([100, 101, 100, 110, 100, 110]) }],
}
const cells: StackFile = {
  unitNm: 5, origin: [3148, 460], size: [124, 130],
  sections: [
    // Active area under everything, and one contact post (0.17 µm) at x 250, y 510 (window frame).
    { layer: 'diff', kind: 'trap', axis: 'h', count: 1, data: new Float32Array([40, 60, 40, 60, 40, 60]) },
    { layer: 'licon', kind: 'post', count: 1, size: 0.17, data: new Float32Array([50, 50]) },
  ],
}
const files = { corner, cells }
const all = () => true

afterEach(() => { Object.assign(pickScene, { shot: 'die', exag: 10, phase: null, layer: null, slit: 1e9, coarse: false }) })

describe('tap to identify', () => {
  it('recovers the ray from the heights the scene answers for', () => {
    const ray = traceRay(rayAt([10, 50, -20], [0.6, -0.8, 0], 1))!
    expect(ray.o[2]).toBeCloseTo(50, 4)
    expect(ray.o[0]).toBeCloseTo(10, 4)
    expect(ray.o[1]).toBeCloseTo(20, 4)
    // One µm of descent moves 0.75 µm along x.
    expect(ray.d[0]).toBeCloseTo(0.75, 6)
  })
  it('names a contact hit on its side, not the active area below it', () => {
    Object.assign(pickScene, { shot: 'cells', exag: 1 })
    // Almost level, toward the post's west wall at a height between its foot and its top.
    const hit = pickStack(files, rayAt([249, 0.75, -510.085], [1, -0.05, 0], 1), all)
    expect(hit.id).toBe('licon')
    expect(hit.note).toContain('0.936 µm')
  })
  it('finds nothing when the ray goes into empty space', () => {
    Object.assign(pickScene, { shot: 'corner', exag: 5 })
    expect(isNoHit(pickStack(files, rayAt([300, 40, -300], [0, 0.4, -1], 5), all))).toBe(true)
  })
  it('names the die block beyond the window', () => {
    Object.assign(pickScene, { shot: 'corner', exag: 5 })
    // Straight down at x −1000, y 3000: the user project area of the die picture.
    expect(pickStack(files, rayAt([-1000, 400, -3000], [0, -1, 0], 5), all).id).toBe('user')
  })
  it('in the scan, the resist being spun on comes first; outside the field is for reference', () => {
    Object.assign(pickScene, { shot: 'scan', exag: 3, phase: 'coat', layer: 'met1', slit: 0 })
    expect(pickStack(files, rayAt([260, 60, -520], [0, -1, 0], 3), all).id).toBe('resist')
    Object.assign(pickScene, { phase: 'card' })
    expect(pickStack(files, rayAt([105, 60, -100.5], [0, -1, 0], 3), all).id).toBe('outside')
  })
  it('a tap on the mask strip also says what is seen through it (the latent image under the slit)', () => {
    // Straight down 2 µm behind the slit at x 250: through the mask strip onto exposed resist.
    Object.assign(pickScene, { shot: 'scan', exag: 3, phase: 'sweep', layer: 'met1', slit: 250 })
    const hit = pickStack(files, rayAt([248, 60, -520], [0, -1, 0], 3), all)
    expect(hit.id).toBe('mask')
    expect(hit.note).toContain('潜像')
    expect(hit.en?.note).toContain('latent image')
  })
  it('a contact on active area names both heights, each with its source', () => {
    Object.assign(pickScene, { shot: 'cells', exag: 1 })
    const hit = pickStack(files, rayAt([249, 0.75, -510.085], [1, -0.05, 0], 1), all)
    expect(hit.note).toContain('0.61 µm')
    expect(hit.note).toContain('0.936 µm')
    expect(hit.en?.note).toContain('extraction model')
  })
})

describe('height ruler and text', () => {
  it('stands 6.63 µm from the silicon to the top of metal 5: 3.77 µm of wires, 2.86 µm of contacts and vias', () => {
    expect(STACK_TOP).toBeCloseTo(6.6311, 4)
    expect(CONDUCTOR_TOTAL).toBeCloseTo(3.77, 6)
    expect(HOLE_TOTAL).toBeCloseTo(2.8611, 4)
    expect(Math.round(3600 / STACK_TOP / 10) * 10).toBe(540)
    const conductors = (['li1', 'met1', 'met2', 'met3', 'met4', 'met5'] as const).reduce((sum, id) => sum + STACK[id].z1 - STACK[id].z0, 0)
    expect(conductors).toBeCloseTo(3.77, 6)
  })
  it('keeps a number with its unit and the times sign', () => {
    expect(keepTogether('用户项目区 · 2.92 × 3.52 mm')).toBe('用户项目区 · 2.92\u00a0×\u00a03.52\u00a0mm')
    expect(keepTogether('厚 1.26 µm，最厚')).toBe('厚 1.26\u00a0µm，最厚')
  })
})
