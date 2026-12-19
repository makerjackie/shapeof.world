import { describe, expect, it } from 'vitest'
import { cameraAt } from './camera'
import { buildFrame, type Frame } from './frame'
import { gpuScreen, referenceScreen, toF32 } from './gpu-emulation'
import { probesForDraw } from './probes'
import { placementInAncestor, relativePlacement } from './relative'
import { createSpikeGraph, SPIKE_FOV_Y, SPIKE_VIEW_FRAME } from './spike-graph'
import { K_MAX, type Viewport } from './visibility'

const VP: Viewport = { width: 3840, height: 2160, fovY: SPIKE_FOV_Y }
const THRESHOLD_PX = 0.25
const graph = createSpikeGraph()

interface Measure {
  maxErr: number
  probes: number
  worst: { key: string; err: number; kEff: number; depth: number } | null
  maxKEff: number
}

/** Screen error of every probe of every non-sky draw: float32 replay vs double reference (worse of FMA / no-FMA). */
function measure(frame: Frame, only?: (key: string) => boolean): Measure {
  const m: Measure = { maxErr: 0, probes: 0, worst: null, maxKEff: 0 }
  const done = new Set<string>()
  for (const slice of frame.slices) {
    const p32 = toF32(slice.projection)
    for (const key of slice.keys) {
      if (done.has(key) || (only && !only(key))) continue
      done.add(key)
      const draw = frame.draws.get(key)!
      m.maxKEff = Math.max(m.maxKEff, draw.kEff)
      const mv32 = toF32(draw.matrix)
      for (const probe of probesForDraw(graph, draw, VP)) {
        const ref = referenceScreen(draw.matrix, slice.projection, probe.v, VP)
        if (!ref) continue
        m.probes++
        for (const fma of [false, true]) {
          const g = gpuScreen(mv32, p32, probe.v, VP, fma)
          const err = g ? Math.hypot(g[0] - ref[0], g[1] - ref[1]) : Infinity
          if (err > m.maxErr) {
            m.maxErr = err
            m.worst = { key, err, kEff: draw.kEff, depth: probe.depth }
          }
        }
      }
    }
  }
  return m
}

function frameAt(s: number, force?: string[]): Frame {
  return buildFrame(graph, cameraAt(graph, s), VP, { viewFrame: SPIKE_VIEW_FRAME, force })
}

describe('float32 precision of the full pipeline at 3840×2160', () => {
  it(`keeps every probe of every drawn node within ${THRESHOLD_PX} px from s = −5.2 to 21 (0.01 steps) and on to 27.1`, () => {
    const perDecade = new Map<number, { maxErr: number; probes: number; steps: number; maxKEff: number; worst: string }>()
    const empty: number[] = []
    const failures: string[] = []
    const sweep: number[] = []
    for (let i = -520; i <= 2100; i++) sweep.push(i / 100)
    for (let i = 2105; i <= 2710; i += 5) sweep.push(i / 100)
    for (const s of sweep) {
      const m = measure(frameAt(s))
      if (m.probes === 0) empty.push(s)
      const d = Math.floor(s)
      const row = perDecade.get(d) ?? { maxErr: 0, probes: 0, steps: 0, maxKEff: 0, worst: '' }
      row.steps++
      row.probes += m.probes
      row.maxKEff = Math.max(row.maxKEff, m.maxKEff)
      if (m.maxErr > row.maxErr) {
        row.maxErr = m.maxErr
        row.worst = m.worst ? `${m.worst.key} s=${s.toFixed(2)} kEff=${m.worst.kEff.toFixed(1)} z=${m.worst.depth.toPrecision(3)}` : ''
      }
      perDecade.set(d, row)
      if (m.maxErr >= THRESHOLD_PX) failures.push(`s=${s}: ${m.maxErr.toFixed(4)} px at ${m.worst?.key}`)
    }
    const table = [...perDecade.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([d, r]) => `  [${d}, ${d + 1})  max ${r.maxErr.toFixed(4)} px  probes ${r.probes}  steps ${r.steps}  max kEff ${r.maxKEff.toFixed(1)}  worst ${r.worst}`)
      .join('\n')
    console.log(`precision sweep (K_MAX=${K_MAX}, 3840×2160, fov 40°):\n${table}`)
    expect(empty, 'steps with no probe on screen (the test would pass vacuously there)').toEqual([])
    expect(failures.slice(0, 20)).toEqual([])
  })

  it('bigmesh control: the whole Earth sphere drawn at person scale (k ≈ 4e6) FAILS the same check', () => {
    const rows: string[] = []
    for (const s of [0, 0.23, 0.5, 1]) {
      const normal = frameAt(s)
      // The real pipeline refuses to draw it…
      expect([...normal.draws.values()].some((d) => d.id === 'earth')).toBe(false)
      // …and forcing it in shows why.
      const forced = frameAt(s, ['earth'])
      const m = measure(forced, (key) => key === 'earth')
      rows.push(`  s=${s}: earth k=${(6.371e6 / 10 ** s).toExponential(2)}  max ${m.maxErr.toFixed(1)} px over ${m.probes} probes`)
      expect(m.probes).toBeGreaterThan(0)
      expect(m.maxErr).toBeGreaterThan(THRESHOLD_PX)
    }
    console.log(`bigmesh control:\n${rows.join('\n')}`)
  })

  it('naive control: positions summed in the root (observable-universe) frame lose metres at person scale; the LCA path does not', () => {
    // Person relative to the ground via the root frame, vs directly (LCA = ground).
    const viaRootPerson = placementInAncestor(graph, 'person', 'observable-universe').posM
    const viaRootGround = placementInAncestor(graph, 'ground', 'observable-universe').posM
    const naive = Math.hypot(viaRootPerson[0] - viaRootGround[0], viaRootPerson[1] - viaRootGround[1], viaRootPerson[2] - viaRootGround[2])
    const lca = relativePlacement(graph, 'ground', 'person').posM
    const exact = Math.hypot(lca[0], lca[1], lca[2])
    const naiveErr = Math.abs(naive - exact)
    console.log(`naive control: |person − ground| via root = ${naive.toExponential(6)} m, via LCA = ${exact.toFixed(6)} m, error ${naiveErr.toExponential(2)} m`)
    expect(naiveErr).toBeGreaterThan(1) // metres of error: unusable at person scale
    expect(Math.abs(exact - Math.hypot(12.345, -6.789, 0.85))).toBeLessThan(1e-9)
  })
})
