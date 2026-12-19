import { describe, expect, it } from 'vitest'
import { anchorEdges, anchorFor, cameraAt, focusWeights, viewOf, type CameraState } from './camera'
import { buildFrame } from './frame'
import { referenceScreen } from './gpu-emulation'
import type { Vec3 } from './math'
import { modelViewElements, nodeTransform } from './relative'
import { boundsDistanceU } from './visibility'
import { getNode, isAncestorOrSelf, type ScaleGraph } from './scale-graph'
import { createSpikeGraph, SPIKE_FOV_Y, SPIKE_HOME, SPIKE_S_MAX, SPIKE_S_MIN, SPIKE_VIEW_FRAME } from './spike-graph'
import { NEAR_FLOOR_U, type Viewport } from './visibility'
import { perspectiveElements } from './frame'

const VP: Viewport = { width: 3840, height: 2160, fovY: SPIKE_FOV_Y }
const PROJ = perspectiveElements(VP.fovY, VP.width / VP.height, 1, 2)
const DS = 0.001

/** Fixed probe points: every node's origin and six points at half its radius on its axes. */
function probeSet(graph: ScaleGraph): { id: string; v: Vec3 }[] {
  const out: { id: string; v: Vec3 }[] = []
  for (const n of graph.nodes.values()) {
    if (n.renderer === 'sky') continue
    const r = (0.5 * n.radiusM) / n.unitM
    out.push({ id: n.id, v: [0, 0, 0] })
    for (const v of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]] as Vec3[]) out.push({ id: n.id, v })
  }
  return out
}

/**
 * Screen positions (doubles) of the probe set for a camera state; null if the node is out
 * of its band (never drawn there, so no precision is promised), off-screen, or nearer than
 * the clip. Bands are taken at `bandS` so both ends of one step use the same probe set
 * (NaN: ignore bands).
 */
function screens(graph: ScaleGraph, cam: CameraState, probes: { id: string; v: Vec3 }[], bandS = cam.s): ([number, number] | null)[] {
  const view = viewOf(graph, cam, SPIKE_VIEW_FRAME)
  const cache = new Map<string, number[]>()
  return probes.map((p) => {
    const band = getNode(graph, p.id).band
    if (Number.isFinite(bandS) && (bandS < band[0] || bandS > band[1])) return null
    let m = cache.get(p.id)
    if (!m) {
      m = modelViewElements(nodeTransform(graph, view, p.id))
      cache.set(p.id, m)
    }
    const z = m[2] * p.v[0] + m[6] * p.v[1] + m[10] * p.v[2] + m[14]
    if (-z < NEAR_FLOOR_U) return null
    const sp = referenceScreen(m, PROJ, p.v, VP)
    if (!sp || sp[0] < 0 || sp[0] > VP.width || sp[1] < 0 || sp[1] > VP.height) return null
    return sp
  })
}

/** s values where anything discrete happens: anchor changes, band edges, focus windows. */
function edges(graph: ScaleGraph): number[] {
  const out = new Set<number>(anchorEdges(graph))
  for (const n of graph.nodes.values()) {
    out.add(n.band[0])
    out.add(n.band[1])
    if (n.focusWindow) {
      out.add(n.focusWindow[0])
      out.add(n.focusWindow[1])
    }
  }
  return [...out].filter((s) => s > SPIKE_S_MIN + 0.05 && s < SPIKE_S_MAX - 0.05).sort((a, b) => a - b)
}

for (const pan of [false, true]) {
  const graph = createSpikeGraph({ panToCentres: pan })
  const probes = probeSet(graph)
  describe(`continuity (${pan ? 'focus pans to Sun and galactic centre' : 'focus pinned to HOME'})`, () => {
    it('re-anchoring changes nothing: the same view from neighbouring anchors agrees to < 1e-3 px', () => {
      let worst = 0
      let where = ''
      for (const e of anchorEdges(graph)) {
        for (const ds of [-0.2, -0.01, 0.01, 0.2]) {
          const s = e + ds
          const auto = cameraAt(graph, s)
          const i = graph.axisIndex.get(auto.anchor)!
          for (const j of [i - 1, i + 1]) {
            if (j < 0 || j >= graph.axis.length) continue
            const forced = cameraAt(graph, s, 0, 0, graph.axis[j])
            const a = screens(graph, auto, probes)
            const b = screens(graph, forced, probes)
            a.forEach((p, k) => {
              const q = b[k]
              if (!p || !q) return
              const d = Math.hypot(p[0] - q[0], p[1] - q[1])
              if (d > worst) {
                worst = d
                where = `${probes[k].id} v=${probes[k].v.map((x) => x.toPrecision(3))} s=${s.toFixed(3)} ${auto.anchor}→${graph.axis[j]} p=${p.map((x) => x.toFixed(2))} q=${q.map((x) => x.toFixed(2))}`
              }
            })
          }
        }
      }
      console.log(`anchor independence (pan=${pan}): max ${worst.toExponential(2)} px ${where}`)
      expect(worst).toBeLessThan(1e-3)
    })

    it('probes move continuously across every anchor change, band edge and focus window (ds = 0.001)', () => {
      let worstJump = 0
      let where = ''
      let checked = 0
      for (const e of edges(graph)) {
        let prev: ([number, number] | null)[] = []
        for (let i = -29; i <= 30; i++) {
          const s = e + i * DS
          const cam = cameraAt(graph, s)
          const cur = screens(graph, cam, probes)
          prev = screens(graph, cameraAt(graph, s - DS), probes, s)
          // Expected motion: same step with the anchor held fixed (no re-anchor inside the step).
          const held = screens(graph, cameraAt(graph, s, 0, 0, cameraAt(graph, s - DS).anchor), probes)
          const before = screens(graph, cameraAt(graph, s - DS, 0, 0, cameraAt(graph, s - DS).anchor), probes, s)
          cur.forEach((p, k) => {
            const q = prev[k]
            const h = held[k]
            const b = before[k]
            if (!p || !q || !h || !b) return
            checked++
            const moved = Math.hypot(p[0] - q[0], p[1] - q[1])
            const expected = Math.hypot(h[0] - b[0], h[1] - b[1])
            const jump = moved - expected
            if (jump > worstJump) {
              worstJump = jump
              where = `${probes[k].id} v=${probes[k].v.map((x) => x.toPrecision(3))} at s=${s.toFixed(3)} moved ${moved.toFixed(3)} expected ${expected.toFixed(3)} anchors ${cameraAt(graph, s - DS).anchor}→${cam.anchor}`
            }
          })
        }
      }
      console.log(`edge continuity (pan=${pan}): ${checked} probe-steps, worst excess motion ${worstJump.toExponential(2)} px ${where}`)
      expect(checked).toBeGreaterThan(1000)
      expect(worstJump).toBeLessThanOrEqual(0.1)
    })

    it('probe motion is smooth: second differences across every edge ≤ 0.1 px (model-free)', () => {
      let worst = 0
      let where = ''
      let checked = 0
      for (const e of edges(graph)) {
        for (let i = -29; i <= 29; i++) {
          const s = e + i * DS
          const a = screens(graph, cameraAt(graph, s - DS), probes, s)
          const b = screens(graph, cameraAt(graph, s), probes, s)
          const c = screens(graph, cameraAt(graph, s + DS), probes, s)
          b.forEach((p, k) => {
            const q = a[k]
            const r = c[k]
            if (!p || !q || !r) return
            checked++
            const d2 = Math.hypot(r[0] - 2 * p[0] + q[0], r[1] - 2 * p[1] + q[1])
            if (d2 > worst) {
              worst = d2
              where = `${probes[k].id} at s=${s.toFixed(3)}`
            }
          })
        }
      }
      console.log(`second differences (pan=${pan}): ${checked} probe-steps, max ${worst.toExponential(2)} px ${where}`)
      expect(checked).toBeGreaterThan(1000)
      expect(worst).toBeLessThanOrEqual(0.1)
    })

    it('HOME stays centred, or the focus pan stays bounded (px per decade)', () => {
      let maxOffset = 0
      let maxRate = 0
      let rateAt = 0
      let prev: [number, number] | null = null
      const home = [{ id: SPIKE_HOME, v: [0, 0, 0] as Vec3 }]
      for (let i = Math.ceil(SPIKE_S_MIN * 100); i <= Math.floor(SPIKE_S_MAX * 100); i++) {
        const s = i / 100
        const p = screens(graph, cameraAt(graph, s), home, NaN)[0]
        if (p) maxOffset = Math.max(maxOffset, Math.hypot(p[0] - VP.width / 2, p[1] - VP.height / 2))
        if (p && prev) {
          const rate = Math.hypot(p[0] - prev[0], p[1] - prev[1]) / 0.01
          if (rate > maxRate) {
            maxRate = rate
            rateAt = s
          }
        }
        prev = p
      }
      const windows = focusWeights(graph, 0).map((w) => `${w.id} [${w.window.map((x) => x.toFixed(2)).join(', ')}]`)
      console.log(`HOME (pan=${pan}): max offset from centre ${maxOffset.toFixed(3)} px, max drift ${maxRate.toFixed(1)} px/decade at s=${rateAt.toFixed(2)}; windows: ${windows.join('; ') || 'none'}`)
      if (!pan) expect(maxOffset).toBeLessThan(1e-3)
      else expect(maxRate).toBeLessThan(VP.height * 2) // well under two screen heights per decade
    })

    for (const [yaw, pitch] of [[0, 0], [0.6, 0.9]] as const) {
    const tilted = pitch !== 0
    it(`classifies every draw-set event (size, off-screen, focus-sink upper layer, backdrop, or an axis node filling the screen) — yaw ${yaw}, pitch ${pitch}${tilted ? ' (report only)' : ''}`, () => {
      type Status = string
      const statusOf = (s: number) => {
        const f = buildFrame(graph, cameraAt(graph, s, yaw, pitch), VP, { viewFrame: SPIKE_VIEW_FRAME })
        const st = new Map<string, Status>()
        const px = new Map<string, number>()
        for (const d of [...f.draws.values(), ...f.sky]) {
          const prev = st.get(d.id)
          st.set(d.id, prev && prev !== d.rep ? `${prev}+${d.rep}` : d.rep)
          px.set(d.id, Math.max(px.get(d.id) ?? 0, d.px))
        }
        for (const id of f.merged) st.set(id, 'merged')
        for (const id of f.culled) st.set(id, 'culled')
        for (const o of f.overLimit) if (!st.has(o.id)) st.set(o.id, 'over')
        return { st, px, f }
      }
      const isDrawn = (x?: Status) => !!x && x !== 'merged' && x !== 'culled' && x !== 'over'
      const unexplained: string[] = []
      const partial: string[] = []
      const events: string[] = []
      let prev = statusOf(SPIKE_S_MIN)
      for (let i = Math.ceil(SPIKE_S_MIN * 500) + 1; i <= Math.floor(SPIKE_S_MAX * 500); i++) {
        const s = i / 500
        const cur = statusOf(s)
        if (cur.f.overLimit.some((o) => o.kEff === Infinity)) partial.push(`s=${s.toFixed(3)} ${cur.f.overLimit.map((o) => o.id).join(',')}`)
        for (const id of graph.nodes.keys()) {
          const a = prev.st.get(id)
          const b = cur.st.get(id)
          if (isDrawn(a) === isDrawn(b)) continue
          const drawnSide = isDrawn(a) ? prev : cur
          const px = drawnSide.px.get(id) ?? 0
          const other = isDrawn(a) ? b : a
          const node = getNode(graph, id)
          let why = ''
          const drawnFrame = drawnSide.f
          const tr = nodeTransform(graph, drawnFrame.view, id)
          if (other === 'merged' || px < 1.5) why = 'size'
          else if (other === 'culled') why = 'off-screen'
          else if (node.bounds && boundsDistanceU(node, tr) < 0.25) why = 'upper layer at the eye (focus sink)'
          else if ((node.renderer === 'points' || node.renderer === 'procedural' || node.renderer === 'sky') && tr.dist < tr.radiusU) why = 'backdrop around the eye'
          else {
            // Covered: an axis relative (ancestor or descendant) drawn on both sides whose
            // bounding sphere reaches past the screen edge around the focus.
            const U = 10 ** s
            const cover = [...cur.f.draws.values()].find(
              (d) =>
                d.id !== id &&
                graph.axisIndex.has(d.id) &&
                (isAncestorOrSelf(graph, d.id, id) || isAncestorOrSelf(graph, id, d.id)) &&
                isDrawn(prev.st.get(d.id)) &&
                getNode(graph, d.id).radiusM >= 0.74 * U, // screen half-diagonal at the focus (fov 40°, 16:9)
            )
            if (cover) why = `covered by ${cover.id}`
          }
          const line = `s=${s.toFixed(3)} ${id}: ${a ?? 'out-of-band'} → ${b ?? 'out-of-band'} (px ${px === Infinity ? '∞' : px.toFixed(1)}) ${why || 'UNEXPLAINED'}${node.renderer === 'frame' ? ' [frame]' : ''}`
          if (why !== 'size' && why !== 'off-screen') events.push(line)
          if (!why) unexplained.push(line)
        }
        prev = cur
      }
      console.log(`draw-set events needing a content handover (pan=${pan}, yaw=${yaw}, pitch=${pitch}):\n  ${events.join('\n  ')}`)
      // No tile or chunk is ever dropped for precision (that would punch a hole in a drawn node).
      expect([...new Set(partial)].slice(0, 10)).toEqual([])
      // "Covered" is a classification (an axis node at least a screen wide is drawn on both
      // sides), not a proof that the covering surface is in front: the listed events are
      // open content handovers for C1. Straight down, none may be unexplained.
      if (!tilted) expect(unexplained).toEqual([])
    })
    }
  })
}

describe('anchor choice', () => {
  const graph = createSpikeGraph()
  it('is the deepest axis node with U ≤ 1e3 units, and the root at the top', () => {
    expect(anchorFor(graph, -5.2)).toBe('nucleus')
    expect(anchorFor(graph, 0.23)).toBe('skin')
    expect(anchorFor(graph, 27)).toBe('laniakea')
    expect(anchorFor(graph, 27.05)).toBe('observable-universe')
    for (let s = SPIKE_S_MIN; s <= SPIKE_S_MAX; s += 0.05) {
      const a = getNode(graph, anchorFor(graph, s))
      if (a.parent !== null) expect(10 ** s / a.unitM).toBeLessThanOrEqual(1e3 * (1 + 1e-12))
    }
  })
})
