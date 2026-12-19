import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cameraAt, reanchor, viewOf } from './camera'
import { length3, mat3MaxDiff, mat3Mul, mat3Transpose, mat3Identity, sub3, type Vec3 } from './math'
import { convertPoint, nodeTransform, placementInAncestor, relativePlacement } from './relative'
import { ancestors, buildScaleGraph, descendants, getNode, lowestCommonAncestor, MAX_LINK_RATIO, validateScaleGraph } from './scale-graph'
import { AU_M, createSpikeGraph, GROUND_LAT_DEG, KPC_M, PARSEC_M, spikeNodeSpecs, SPIKE_HOME, SPIKE_VIEW_FRAME } from './spike-graph'
import { HEIGHT_ABOVE_HOME } from './inward-graph'

const graph = createSpikeGraph()
const sourcesMd = readFileSync(resolve('src/components/experiences/worlds/scale-of-everything/SOURCES.md'), 'utf8')

describe('spike scale graph', () => {
  it('passes validation: link ratios ≤ 1e6, sane units, labels, sources, ordered focus windows', () => {
    expect(validateScaleGraph(graph)).toEqual([])
    expect(validateScaleGraph(createSpikeGraph({ panToCentres: true }))).toEqual([])
    for (const n of graph.nodes.values()) {
      if (n.parent) expect(getNode(graph, n.parent).unitM / n.unitM).toBeLessThanOrEqual(MAX_LINK_RATIO)
    }
  })

  it('needs a frame node where a link would exceed 1e6 (Alpha Centauri A under the solar neighbourhood)', () => {
    const specs = spikeNodeSpecs().map((s) => (s.id === 'alpha-centauri-a' ? { ...s, parent: 'solar-neighbourhood' } : s))
    const problems = validateScaleGraph(buildScaleGraph(specs))
    expect(problems.some((p) => p.includes('alpha-centauri-a') && p.includes('link ratio'))).toBe(true)
    expect(getNode(graph, 'alpha-centauri-system').renderer).toBe('frame')
  })

  it('has the zoom axis from the observable universe to the carbon-12 nucleus', () => {
    expect(graph.axis).toEqual([
      'observable-universe', 'laniakea', 'local-group', 'milky-way', 'solar-neighbourhood', 'heliosphere',
      'sun', 'earth', 'ground', 'person', 'hand', 'skin', 'corneocytes', 'living-layer', 'living-cell', 'nucleus',
      'chromatin', 'nucleosome', 'atoms', 'carbon', 'c12',
    ])
    // Bounding radii shrink down the axis.
    for (let i = 1; i < graph.axis.length; i++) {
      const p = getNode(graph, graph.axis[i - 1])
      const c = getNode(graph, graph.axis[i])
      expect(c.radiusM, `${c.id} < ${p.id}`).toBeLessThan(p.radiusM)
    }
  })

  it('uses the real sizes', () => {
    const r = (id: string) => getNode(graph, id).radiusM
    expect(r('observable-universe')).toBe(4.4e26)
    expect(r('milky-way')).toBe(5e20)
    expect(r('sun')).toBe(6.957e8)
    expect(r('earth')).toBe(6.371e6)
    expect(getNode(graph, 'person').sizeM).toBe(1.7)
    expect(getNode(graph, 'nucleus').sizeM).toBe(7e-6)
    expect(getNode(graph, 'living-cell').sizeM).toBeGreaterThanOrEqual(10e-6)
    expect(getNode(graph, 'living-cell').sizeM).toBeLessThanOrEqual(15e-6)
    expect(getNode(graph, 'corneocytes').sizeM).toBeGreaterThanOrEqual(25e-6)
    expect(getNode(graph, 'corneocytes').sizeM).toBeLessThanOrEqual(50e-6)
    expect(r('heliosphere') / AU_M).toBeCloseTo(120, 6)
  })

  it('places things where they are, through awkward frames', () => {
    // Sun–galactic-centre distance and height above the plane.
    const sun = placementInAncestor(graph, 'sun', 'milky-way').posM
    expect(Math.hypot(sun[0], sun[1]) / KPC_M).toBeCloseTo(8.178, 9)
    expect(sun[2] / PARSEC_M).toBeCloseTo(20.8, 9)
    // Earth–Sun distance keeps its odd 0.37 m (to ~1e-5 m in doubles).
    const earth = relativePlacement(graph, 'sun', 'earth').posM
    expect(Math.abs(length3(earth) - (1.495978707e11 + 0.37))).toBeLessThan(1e-4)
    // Ground patch sits on the surface, its up axis radial, at the field's latitude (30.25°N).
    const g = relativePlacement(graph, 'earth', 'ground')
    expect(Math.abs(length3(g.posM) - 6.371e6)).toBeLessThan(1e-8)
    const up: Vec3 = [g.rot[2], g.rot[5], g.rot[8]]
    expect(Math.asin(up[2]) * (180 / Math.PI)).toBeCloseTo(GROUND_LAT_DEG, 9)
    // Living cell centre 15.5 µm under the skin surface (its top touches the dead layer).
    expect(relativePlacement(graph, 'corneocytes', 'living-cell').posM[2]).toBeCloseTo(-15.5e-6, 15)
    // HOME (the carbon-12 nucleus) sits on the chromatin, 12.9 µm under the skin surface.
    expect(relativePlacement(graph, 'corneocytes', 'c12').posM[2]).toBeCloseTo(-HEIGHT_ABOVE_HOME.skinSurface, 15)
    // The observable universe is centred on the observer.
    expect(length3(placementInAncestor(graph, 'earth', 'observable-universe').posM)).toBeLessThan(1e10)
  })

  it('rotations compose to orthonormal matrices across galactic/ecliptic/Earth/ground frames', () => {
    const R = relativePlacement(graph, 'milky-way', 'nucleus').rot
    expect(mat3MaxDiff(mat3Mul(R, mat3Transpose(R)), mat3Identity())).toBeLessThan(1e-12)
    // Galactic north pole is ~60° from the ecliptic pole.
    const eclPoleInGal = relativePlacement(graph, 'solar-neighbourhood', 'heliosphere').rot
    const z: Vec3 = [eclPoleInGal[2], eclPoleInGal[5], eclPoleInGal[8]]
    expect(Math.acos(z[2]) * (180 / Math.PI)).toBeCloseTo(60.19, 1)
  })

  it('every source key is documented in SOURCES.md', () => {
    const keys = new Set([...graph.nodes.values()].flatMap((n) => n.sources))
    for (const k of keys) expect(sourcesMd, `SOURCES.md lacks \`${k}\``).toContain(`\`${k}\``)
  })
})

describe('graph helpers', () => {
  it('ancestors, descendants and LCA', () => {
    expect(ancestors(graph, 'hand').slice(0, 3)).toEqual(['hand', 'person', 'ground'])
    expect(lowestCommonAncestor(graph, 'moon', 'ground')).toBe('earth')
    expect(lowestCommonAncestor(graph, 'andromeda', 'nucleus')).toBe('local-group')
    expect(lowestCommonAncestor(graph, 'nucleus', 'nucleus')).toBe('nucleus')
    expect(lowestCommonAncestor(graph, 'alpha-centauri-a', 'earth')).toBe('solar-neighbourhood')
    expect(descendants(graph, 'earth')).toEqual(expect.arrayContaining(['earth', 'moon', 'ground', 'nucleus']))
  })

  it('throws on structural errors', () => {
    const base = spikeNodeSpecs()
    expect(() => buildScaleGraph([...base, { ...base[0], id: 'x', parent: 'nope' }])).toThrow(/missing parent/)
    expect(() => buildScaleGraph([...base, base[3]])).toThrow(/duplicate/)
    expect(() => buildScaleGraph(base.map((s) => (s.id === 'sun' ? { ...s, axisChild: 'moon' } : s)))).toThrow(/axisChild/)
  })

  it('converts points between frames and back, losing only ~ε64 of the distance between the frames', () => {
    const p: Vec3 = [0.123, -0.456, 0.789]
    for (const [a, b] of [['nucleus', 'earth'], ['hand', 'moon'], ['ground', 'skin'], ['alpha-centauri-a', 'heliosphere']]) {
      const q = convertPoint(graph, convertPoint(graph, p, a, b), b, a)
      const d = length3(relativePlacement(graph, a, b).posM) + getNode(graph, b).unitM
      const tol = (16 * 2.2e-16 * d) / getNode(graph, a).unitM + 16 * 2.2e-16 * length3(p)
      expect(length3(sub3(q, p))).toBeLessThan(tol)
    }
  })

  it('reanchor is a pure change of coordinates: the eye does not move', () => {
    const cam = cameraAt(graph, -1.3)
    const other = reanchor(graph, cam, 'person')
    expect(other.anchor).toBe('person')
    const a = nodeTransform(graph, viewOf(graph, cam, SPIKE_VIEW_FRAME), 'hand')
    const b = nodeTransform(graph, viewOf(graph, other, SPIKE_VIEW_FRAME), 'hand')
    expect(length3(sub3(a.t, b.t))).toBeLessThan(1e-9)
    expect(mat3MaxDiff(a.R, b.R)).toBeLessThan(1e-12)
  })

  it('the focus is HOME at every scale when pinned, at distance 1 straight ahead', () => {
    const pinned = createSpikeGraph({ panToCentres: false })
    for (const s of [-14, -12, -9.5, -8, -6.6, -5.2, -2, 0.23, 4, 9, 13, 17, 21, 24, 27]) {
      const cam = cameraAt(pinned, s)
      const tr = nodeTransform(pinned, viewOf(pinned, cam, SPIKE_VIEW_FRAME), SPIKE_HOME)
      expect(Math.hypot(tr.t[0], tr.t[1])).toBeLessThan(1e-9)
      expect(tr.depth).toBeCloseTo(1, 9)
    }
  })
})
