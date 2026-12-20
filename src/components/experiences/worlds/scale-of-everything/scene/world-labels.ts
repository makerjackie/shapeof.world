/**
 * Names written into the picture (hub decision C1-6): a small label beside each landmark,
 * placed on its on-screen silhouette (lower right) and moved every frame with it. A label
 * shows while its object is a readable size on screen: it fades in as the object grows from a
 * dot and out as the object fills the frame (then the readout in the corner names it). Labels
 * are UI, not scene content: their fades follow on-screen size, never a band of s.
 *
 * The DOM is updated directly from the render loop (no React state per frame).
 */
import type { Frame } from '../engine/frame'
import { SINK_LAYER } from '../engine/label'
import { smoothstep } from '../engine/math'
import { nodeTransform, subFrameTransform } from '../engine/relative'
import { landmarks } from './landmarks'
import { getNode, type NodeId, type ScaleGraph } from '../engine/scale-graph'
import { focalLengthPx, projectedRadiusPx, type Viewport } from '../engine/visibility'

/**
 * Landmarks and the window of log10(projected radius / screen height) in which each is named
 * (0.3-wide fades at both ends). Points (the Sun, the Earth, the Moon) stay named for a few
 * decades after they shrink to a dot, so the viewer can follow where they are.
 */
export const WORLD_LABELS: Readonly<Record<NodeId, readonly [number, number]>> = {
  person: [-2.2, -0.5],
  earth: [-5.2, -0.2],
  moon: [-3.7, -0.6],
  sun: [-7.2, -0.6],
  'milky-way': [-2.6, -0.2],
  andromeda: [-2.8, -0.6],
  'living-cell': [-1.4, -0.35],
  nucleus: [-1.4, -0.35],
  nucleosome: [-1.3, -0.35],
  carbon: [-1.3, -0.35],
  c12: [-1.8, -0.35],
}

const FADE = 0.3

/** Label opacity for an object of this projected radius (px) on a screen this tall (px). */
export function labelAlpha(id: NodeId, radiusPx: number, heightPx: number): number {
  const w = WORLD_LABELS[id]
  if (!w || !(radiusPx > 0)) return 0
  const lr = Math.log10(radiusPx / heightPx)
  return smoothstep(w[0], w[0] + FADE, lr) * (1 - smoothstep(w[1] - FADE, w[1], lr))
}

export interface LabelPlacement {
  id: NodeId
  /** CSS px from the top left of the canvas. */
  x: number
  y: number
  alpha: number
}

/** Where each landmark's label goes this frame (device px viewport, dpr to convert). */
export function placeLabels(graph: ScaleGraph, frame: Frame, vp: Viewport, dpr: number, opaqueLayer: number): LabelPlacement[] {
  const drawn = new Set<NodeId>()
  for (const d of frame.draws.values()) drawn.add(d.id)
  for (const d of frame.sky) drawn.add(d.id)
  const f = focalLengthPx(vp)
  const out: LabelPlacement[] = []
  for (const id of Object.keys(WORLD_LABELS)) {
    const node = graph.nodes.get(id)
    if (!node) continue
    if (node.renderer !== 'frame' && !drawn.has(id)) continue
    if ((SINK_LAYER[id] ?? -1) > opaqueLayer) continue
    const tr = nodeTransform(graph, frame.view, id)
    const z = -tr.t[2]
    if (z <= tr.radiusU) continue
    const r = projectedRadiusPx(tr.radiusU, tr.dist, vp)
    // Against the screen's shorter side, so a portrait phone names what it frames the same way.
    const alpha = labelAlpha(id, r, Math.min(vp.width, vp.height))
    if (alpha < 0.01) continue
    const cx = vp.width / 2 + (f * tr.t[0]) / z
    const cy = vp.height / 2 - (f * tr.t[1]) / z
    // On the silhouette, lower right; a dot gets a small fixed gap.
    const k = Math.max(r, 5 * dpr) * Math.SQRT1_2 + 6 * dpr
    const x = (cx + k) / dpr
    const y = (cy + k) / dpr
    const W = vp.width / dpr
    const H = vp.height / dpr
    if (x < 8 || y < 8 || x > W - 40 || y > H - 20) continue
    out.push({ id, x, y, alpha })
  }
  // Named places that are not nodes (landmarks.ts): same windows, same placement.
  for (const lm of landmarks()) {
    const node = graph.nodes.get(lm.node)
    if (!node) continue
    if (node.renderer !== 'frame' && !drawn.has(lm.node)) continue
    if ((SINK_LAYER[lm.node] ?? -1) > opaqueLayer) continue
    const base = nodeTransform(graph, frame.view, lm.node)
    const tr = subFrameTransform(base, [lm.at[0] / node.unitM, lm.at[1] / node.unitM, lm.at[2] / node.unitM], lm.sizeM / frame.view.U)
    const z = -tr.t[2]
    if (z <= tr.radiusU) continue
    const r = projectedRadiusPx(tr.radiusU, tr.dist, vp)
    const w = lm.window
    const lr = Math.log10(r / Math.min(vp.width, vp.height))
    const alpha = r > 0 ? smoothstep(w[0], w[0] + FADE, lr) * (1 - smoothstep(w[1] - FADE, w[1], lr)) : 0
    if (alpha < 0.01) continue
    const cx = vp.width / 2 + (f * tr.t[0]) / z
    const cy = vp.height / 2 - (f * tr.t[1]) / z
    // A place with an outline (lake, ring, orbit) is named on its rim; a point gets a small gap.
    // Galaxies name their drawn disc (rimM), not the larger size that times the name (C1 review round 2).
    const rimPx = lm.key.startsWith('planet-') || lm.key === 'alpha-cen' || lm.key === 'sirius' || lm.key === 'dna' ? 0 : lm.rimM !== undefined ? (r * lm.rimM) / lm.sizeM : r
    const k = Math.max(rimPx, 5 * dpr) * Math.SQRT1_2 + 6 * dpr
    const x = (cx + k) / dpr
    const y = (cy + k) / dpr
    if (x < 8 || y < 8 || x > vp.width / dpr - 40 || y > vp.height / dpr - 20) continue
    out.push({ id: `lm:${lm.key}`, x, y, alpha })
  }
  return out
}

/** Keeps one span per landmark inside `layer` and moves them (no allocation per frame). */
export class LabelLayer {
  private spans = new Map<NodeId, HTMLSpanElement>()
  private text = ''

  constructor(
    private graph: ScaleGraph,
    private layer: HTMLDivElement,
  ) {}

  update(list: readonly LabelPlacement[], locale: string) {
    if (locale !== this.text) {
      this.text = locale
      for (const [id, el] of this.spans) el.textContent = this.name(id, locale)
    }
    const seen = new Set<NodeId>()
    for (const p of list) {
      let el = this.spans.get(p.id)
      if (!el) {
        el = document.createElement('span')
        el.className = 'soe-label'
        el.textContent = this.name(p.id, locale)
        this.layer.appendChild(el)
        this.spans.set(p.id, el)
      }
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`
      el.style.opacity = p.alpha.toFixed(3)
      el.style.visibility = 'visible'
      seen.add(p.id)
    }
    for (const [id, el] of this.spans) if (!seen.has(id)) el.style.visibility = 'hidden'
  }

  private name(id: NodeId, locale: string): string {
    const zh = locale === 'zh'
    if (id.startsWith('lm:')) {
      const lm = landmarks().find((l) => `lm:${l.key}` === id)
      return lm ? (zh ? lm.zh : lm.en) : ''
    }
    const n = getNode(this.graph, id)
    const base = zh ? n.label.zh : n.label.en
    // Schematic things say so where they are named (hub decision C1-6).
    const schematic = id === 'andromeda' || id === 'c12'
    return schematic ? `${base}${zh ? '（示意）' : ' (schematic)'}` : base
  }

  dispose() {
    for (const el of this.spans.values()) el.remove()
    this.spans.clear()
  }
}
