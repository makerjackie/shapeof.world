/**
 * Handovers must not be visible: band edges, the sky ↔ 3D switch of the star clouds, the
 * k limit, and what the HUD names. These tests look at what would reach the screen
 * (weights, sprite positions, drawn sets), not at labels a classifier puts on events.
 */
import { describe, expect, it } from 'vitest'
import { cameraAt } from '../engine/camera'
import { buildFrame, type Frame } from '../engine/frame'
import { frameLabel } from '../engine/label'
import { mat3MulVec, type Vec3 } from '../engine/math'
import { nodeTransform } from '../engine/relative'
import { getNode, type NodeId } from '../engine/scale-graph'
import { createSpikeGraph, SPIKE_FOV_Y, SPIKE_S_MAX, SPIKE_S_MIN, SPIKE_VIEW_FRAME } from '../engine/spike-graph'
import { K_MAX, nearestContentU, projectedRadiusPx, SKY_DEPTH_U, type Viewport } from '../engine/visibility'
import { opaqueLayerOf, sinkFor } from './sink'
import { dorsalHeight, plateau, surfaceFrame } from './surface'
import { DIMMED, distanceDim, heliosphereWeights, luminousGain, type SizeContext } from './weights'

const graph = createSpikeGraph()
const VP: Viewport = { width: 3840, height: 2160, fovY: SPIKE_FOV_Y }
const VIEWS: [number, number][] = [
  [0, 0],
  [0.6, 0.9],
  [1, 1.39],
  [-2.2, 1.2],
]
/** Anything dimmer than this (linear, before the sRGB curve) rounds to black on an 8-bit screen. */
const INVISIBLE = 1 / 512

const frameAt = (s: number, yaw = 0, pitch = 0): Frame => buildFrame(graph, cameraAt(graph, s, yaw, pitch), VP, { viewFrame: SPIKE_VIEW_FRAME })

function sizeContext(f: Frame): SizeContext {
  return {
    view: f.view,
    vp: VP,
    pxOf: (id) => {
      const tr = nodeTransform(graph, f.view, id)
      return projectedRadiusPx(tr.radiusU, tr.dist, VP)
    },
    distOf: (id) => nodeTransform(graph, f.view, id).dist,
  }
}

/** Brightest thing a node can put on screen in this frame (1 = full), from the weights the visuals use. */
function visibleWeight(f: Frame, id: NodeId): number {
  const draws = [...f.draws.values(), ...f.sky].filter((d) => d.id === id)
  if (!draws.length) return 0
  const node = getNode(graph, id)
  // Solid geometry has no weight: it may only leave while it is below 1.5 px.
  if (!node.luminous && id !== 'heliosphere') return Math.max(...draws.map((d) => (d.px >= 1.5 ? 1 : 0)))
  return weightOf(f, id)
}

/** The weight formula itself (whether or not the node is in view: entering the view is spatially continuous). */
function weightOf(f: Frame, id: NodeId): number {
  const node = getNode(graph, id)
  const c = sizeContext(f)
  if (id === 'heliosphere') {
    const w = heliosphereWeights(c, node.radiusM, node.hole?.radiusM ?? 0)
    return Math.max(w.outer, w.inner, w.line, w.marker)
  }
  if (node.luminous) {
    let w = luminousGain(id, c)
    // The brightest point of a dimmed set is its nearest one (colours ≤ 0.2).
    if (DIMMED.includes(id)) w *= 0.2 * distanceDim(id, Math.max(1e-30, nearestContentU(graph, f.view, node, nodeTransform(graph, f.view, id))))
    return w
  }
  return 1
}

describe('handovers', () => {
  it('every band edge inside the zoom range is invisible (weight or size), straight down and orbited', () => {
    const bad: string[] = []
    let checked = 0
    for (const node of graph.nodes.values()) {
      for (const edge of node.band) {
        if (edge <= SPIKE_S_MIN || edge >= SPIKE_S_MAX) continue
        const inside = edge === node.band[0] ? edge + 1e-4 : edge - 1e-4
        for (const [yaw, pitch] of VIEWS) {
          const f = frameAt(inside, yaw, pitch)
          const w = visibleWeight(f, node.id)
          checked++
          if (w > INVISIBLE) bad.push(`${node.id} band edge ${edge} (yaw ${yaw}, pitch ${pitch}): weight ${w.toExponential(2)}`)
        }
      }
    }
    console.log(`band edges checked: ${checked}`)
    expect(checked).toBeGreaterThan(20)
    expect(bad).toEqual([])
  })

  it('size-driven weights change smoothly with s (no step > 0.02 per 0.001 decade)', () => {
    let worst = 0
    let where = ''
    const ids: NodeId[] = ['sun', 'alpha-centauri-a', 'solar-neighbourhood', 'milky-way', 'andromeda', 'heliosphere', 'observable-universe']
    let prev = new Map<NodeId, number>()
    for (let i = Math.ceil(SPIKE_S_MIN * 1000); i <= Math.floor(SPIKE_S_MAX * 1000); i += 1) {
      if (i % 7 !== 0) continue // a 0.007-decade comb keeps this fast; steps are scaled to 0.001
      const s = i / 1000
      const f = frameAt(s)
      const cur = new Map<NodeId, number>()
      for (const id of ids) {
        const band = getNode(graph, id).band
        cur.set(id, s >= band[0] && s <= band[1] ? weightOf(f, id) : 0)
      }
      for (const id of ids) {
        const a = prev.get(id)
        const b = cur.get(id)!
        if (a === undefined) continue
        const step = Math.abs(b - a) / 7
        if (step > worst) {
          worst = step
          where = `${id} at s=${s.toFixed(3)}: ${a.toFixed(4)} → ${b.toFixed(4)}`
        }
      }
      prev = cur
    }
    console.log(`largest weight change per 0.001 decade: ${worst.toFixed(4)} (${where})`)
    expect(worst).toBeLessThan(0.02)
  })

  it('the night sky and the 3D star clouds put the same points at the same pixels when they swap (≤ 0.15 px at 4K)', () => {
    for (const id of ['milky-way', 'solar-neighbourhood'] as const) {
      const node = getNode(graph, id)
      // Find the switch: the last s drawn as sky.
      let sSky = NaN
      for (let i = 0; i < 4000; i++) {
        const s = 8 + i * 0.002
        const f = frameAt(s)
        if (!f.sky.some((d) => d.id === id)) break
        sSky = s
      }
      expect(Number.isFinite(sSky), `${id} is drawn as sky at small s`).toBe(true)
      const f = frameAt(sSky)
      const tr = nodeTransform(graph, f.view, id)
      expect(nearestContentU(graph, f.view, node, tr)).toBeGreaterThan(SKY_DEPTH_U)
      // A sample of real directions: points on a shell just outside the hole (the nearest ones,
      // the worst parallax) seen from the Sun (sky) and from the eye (3D).
      const origin = node.hole?.centre ?? ([0, 0, 0] as Vec3)
      const r = (node.hole?.radiusM ?? node.radiusM) / node.unitM
      const f0 = VP.height / (2 * Math.tan(VP.fovY / 2))
      let worst = 0
      let onScreen = 0
      for (let k = 0; k < 4000; k++) {
        const z = 1 - (2 * (k + 0.5)) / 4000
        const a = k * 2.399963
        const u: Vec3 = [Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z]
        const p: Vec3 = [origin[0] + u[0] * r * 1.0001, origin[1] + u[1] * r * 1.0001, origin[2] + u[2] * r * 1.0001]
        const sky = mat3MulVec(tr.R, u)
        const w = mat3MulVec(tr.R, p)
        const v3: Vec3 = [tr.t[0] + w[0] * tr.scale, tr.t[1] + w[1] * tr.scale, tr.t[2] + w[2] * tr.scale]
        if (sky[2] >= -0.2 || v3[2] >= 0) continue
        const ps = [(f0 * sky[0]) / -sky[2], (f0 * sky[1]) / -sky[2]]
        const p3 = [(f0 * v3[0]) / -v3[2], (f0 * v3[1]) / -v3[2]]
        if (Math.abs(ps[0]) > VP.width / 2 || Math.abs(ps[1]) > VP.height / 2) continue
        onScreen++
        worst = Math.max(worst, Math.hypot(ps[0] - p3[0], ps[1] - p3[1]))
      }
      console.log(`${id}: sky → 3D at s=${sSky.toFixed(3)}, ${onScreen} nearest-shell points on screen, max shift ${worst.toFixed(4)} px`)
      expect(onScreen).toBeGreaterThan(50)
      expect(worst).toBeLessThan(0.15)
    }
  })

  it('the k limit never removes surface: every over-limit node is still drawn (straight and orbited views)', () => {
    let worstK = 0
    let where = ''
    let overCount = 0
    for (const [yaw, pitch] of VIEWS) {
      for (let i = Math.ceil(SPIKE_S_MIN * 50); i <= Math.floor(SPIKE_S_MAX * 50); i++) {
        const s = i / 50
        const f = frameAt(s, yaw, pitch)
        for (const o of f.overLimit) {
          overCount++
          expect([...f.draws.values()].some((d) => d.id === o.id), `${o.id} over the limit at s=${s} is drawn`).toBe(true)
          if (Number.isFinite(o.kEff) && o.kEff > worstK) {
            worstK = o.kEff
            where = `${o.id} s=${s} yaw=${yaw} pitch=${pitch}`
          }
        }
      }
    }
    console.log(`over-limit draws: ${overCount} (drawn anyway); worst kEff ${worstK.toFixed(0)} = ${(worstK / K_MAX).toFixed(2)}× K_MAX at ${where}`)
    // Precision degrades gracefully with k (precision.test.ts: ~4.4e-4 px per unit k at 4K).
    expect(worstK * 4.4e-4).toBeLessThan(1.5)
  })

  it('the HUD names what dominates the frame at the landmark stops', () => {
    const want: [number, NodeId[]][] = [
      [-13.5, ['c12']],
      [-11, ['carbon']],
      [-9.2, ['carbon']],
      [-7.8, ['chromatin']],
      [-6.6, ['chromatin']],
      [-5.0, ['nucleus']],
      [-4.6, ['nucleus', 'living-cell', 'living-layer']],
      [-3.5, ['corneocytes']],
      [-2.3, ['corneocytes', 'skin']],
      [-1.5, ['skin']],
      [-0.7, ['hand']],
      [0.25, ['person']],
      [7.3, ['earth']],
      [7.7, ['earth']],
      [12.5, ['heliosphere']],
      [16, ['solar-neighbourhood']],
      [21.8, ['milky-way', 'local-group']],
      [27, ['observable-universe']],
    ]
    const got: string[] = []
    for (const [s, ok] of want) {
      const f = frameAt(s)
      const label = frameLabel(graph, VP, {
        view: f.view,
        drawn: new Set([...f.draws.values(), ...f.sky].map((d) => d.id)),
        opaqueLayer: opaqueLayerOf(sinkFor(10 ** s, 900, SPIKE_FOV_Y)),
      })
      got.push(`${s}: ${label}`)
      expect(ok, `s=${s} named ${label}`).toContain(label)
    }
    console.log(`labels: ${got.join(', ')}`)
  })

  it('the back of the hand is exactly the skin patch surface over the whole patch (no seam, no inset)', () => {
    const f = surfaceFrame(graph)
    let worst = 0
    for (let i = 0; i <= 40; i++) {
      for (let j = 0; j <= 40; j++) {
        const x = f.skin[0] - f.skinHalf + (2 * f.skinHalf * i) / 40
        const y = f.skin[1] - f.skinHalf + (2 * f.skinHalf * j) / 40
        worst = Math.max(worst, Math.abs(dorsalHeight(f, x, y) - plateau(f, x, y)))
      }
    }
    expect(worst).toBeLessThan(1e-12)
  })
})
