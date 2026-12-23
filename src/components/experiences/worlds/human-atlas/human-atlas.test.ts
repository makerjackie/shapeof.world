import {readFileSync} from 'node:fs'

import {describe, expect, it} from 'vitest'

import {FEATURED_CONCEPT_NAMES, SYSTEM_LABELS, SYSTEMS, structureNote, type SystemId} from './anatomy'
import {translateAnatomyName} from './anatomy-names'
import {normalsOf, unpack, type Atlas, type Piece, type Surface} from './atlas-file'
import {organPlane} from './Body'
import {CREDIT, LEVELS, NAMES, ORGAN, ORGANS} from './content'
import {ENGLISH} from './english'
import {createExplosionLayout} from './explosion-layout'
import {axesOf, crosses, fill, outlines, shrink, stack, type Plane} from './section'
import {handsAndFeet, SHOWN, STAGES} from './shapes'

const part = (id: string, width: number, height: number) => ({id, system: 'skeletal' as SystemId, bounds: [[0, 0, 0], [width, height, 0.01]] as [number[], number[]]})

describe('human-atlas explosion layout', () => {
  it('gives every visible mesh its own non-overlapping cell', () => {
    const parts = [part('a', 0.2, 0.3), part('b', 0.15, 0.4), part('c', 0.25, 0.2), part('d', 0.1, 0.1)]
    const {cells, width, height} = createExplosionLayout(parts, 1)
    expect(cells.size).toBe(4)
    expect(width).toBeGreaterThan(0)
    expect(height).toBeGreaterThan(0)
    const boxes = [...cells.values()].map((cell) => ({
      left: cell.x - cell.width / 2,
      right: cell.x + cell.width / 2,
      top: cell.y + cell.height / 2,
      bottom: cell.y - cell.height / 2,
    }))
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const overlapX = Math.min(boxes[i].right, boxes[j].right) - Math.max(boxes[i].left, boxes[j].left)
        const overlapY = Math.min(boxes[i].top, boxes[j].top) - Math.max(boxes[i].bottom, boxes[j].bottom)
        expect(overlapX < 1e-9 || overlapY < 1e-9).toBe(true)
      }
    }
  })
})

describe('human-atlas names', () => {
  it('translates featured organs into Chinese', () => {
    expect(translateAnatomyName('heart')).toBe('心脏')
    expect(translateAnatomyName('liver')).toBe('肝')
    expect(translateAnatomyName('brain')).toBe('脑')
    expect(translateAnatomyName('urinary bladder')).toBe('膀胱')
    expect(translateAnatomyName('Left femur')).toBe('左股骨')
    expect(translateAnatomyName('Abdominal aorta')).toBe('腹主动脉')
    expect(translateAnatomyName('Left flexor digitorum longus')).toBe('左趾长屈肌')
    expect(translateAnatomyName('Long head of left biceps brachii')).toBe('左肱二头肌的长头')
    expect(translateAnatomyName('Distal phalanx of right index finger')).toBe('右示指远节指骨')
    expect(translateAnatomyName('Left lower first secondary molar tooth')).toBe('左下颌第一磨牙')
    expect(translateAnatomyName('Intervertebral disk of fifth lumbar vertebra')).toBe('第五腰椎的椎间盘')
  })

  it('keeps a note for every system and featured organ', () => {
    expect(SYSTEMS).toHaveLength(16)
    for (const system of SYSTEMS) {
      expect(SYSTEM_LABELS[system.id]).toBeTruthy()
      expect(structureNote('unknown structure', system.id)).toBeTruthy()
    }
    for (const name of FEATURED_CONCEPT_NAMES) {
      expect(structureNote(name, 'digestive') || structureNote(name, 'cardiac')).toBeTruthy()
    }
  })
})

describe('human-atlas body', () => {
  it('finds 27 bones in each hand and 26 in each foot', () => {
    const {parts} = JSON.parse(readFileSync('public/assets/human-atlas/models/atlas.json', 'utf8')) as {parts: {name: string; system: SystemId; bounds: number[][]}[]}
    const pieces = parts.map((p, index) => ({...p, index})), set = handsAndFeet({pieces} as unknown as Atlas).map((i) => pieces[i])
    const foot = set.filter((p) => p.bounds[0][1] < 0.2)
    expect(set).toHaveLength(106)
    expect(foot).toHaveLength(52)
  })

  it('shows the reproductive organs with the other organs, and clothes on the skin only', () => {
    expect(SHOWN.organs).toContain('reproductive')
    for (const stage of STAGES) expect(SHOWN[stage].includes('clothing')).toBe(stage === 'skin')
  })

  it('keeps the clothes out of shared links', () => {
    const page = readFileSync('src/components/experiences/worlds/human-atlas/HumanAtlas.tsx', 'utf8')
    const shared = /useShareableState\(\{ state: (.+)\n/.exec(page)?.[1]
    expect(shared).toContain('mode')
    expect(shared).not.toMatch(/dressed|clothes/)
    expect(page).toContain('useState(true)')
  })

  it('still knows every organ and stage an older link can ask for', () => {
    for (const id of ['heart', 'brain', 'eye', 'lungs', 'liver', 'gut', 'kidneys', 'hand', 'foot', 'spine', 'skull']) expect(ORGANS).toContain(id)
    expect(STAGES).toEqual(['skin', 'muscle', 'vessels', 'organs', 'bones'])
  })

  it('works out normals that point away from the surface', () => {
    const up = normalsOf(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), new Uint32Array([0, 1, 2]))
    expect([...up.slice(0, 3)]).toEqual([0, 0, 127])
  })

  it('refuses a file that was cut short', async () => {
    await expect(unpack(new Uint8Array([200, 0, 0, 0, 123]).buffer)).rejects.toThrow('anatomy-file-incomplete')
  })
})

/** A box as one closed mesh; `out` false turns it inside out, as the inner wall of a bag. */
const box = (low: number[], high: number[], out = true) => {
  const corners = Array.from({length: 8}, (_, i) => [i & 1 ? high[0] : low[0], i & 2 ? high[1] : low[1], i & 4 ? high[2] : low[2]])
  const sides = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]
  const triangles = sides.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]).map(([a, b, c]) => out ? [a, b, c] : [a, c, b])
  return {corners, triangles}
}
const surface = (...boxes: ReturnType<typeof box>[]): Surface => {
  const positions: number[] = [], index: number[] = []
  for (const b of boxes) { const at = positions.length / 3; positions.push(...b.corners.flat()); index.push(...b.triangles.flat().map((i) => i + at)) }
  return {positions: new Float32Array(positions), index: new Uint32Array(index), firstPart: 0, firstTriangle: new Uint32Array([0, index.length / 3])} as unknown as Surface
}
const level: Plane = {normal: [0, 1, 0], distance: 0.05}
const areaOf = (r: {points: Float32Array; triangles: number[][]}) => r.triangles.reduce((sum, [a, b, c]) => { const p = (i: number) => [r.points[i * 2], r.points[i * 2 + 1]], [u, v, w] = [p(a), p(b), p(c)]; return sum + Math.abs((v[0] - u[0]) * (w[1] - u[1]) - (w[0] - u[0]) * (v[1] - u[1])) / 2 }, 0)

describe('human-atlas knife', () => {
  it('fills the cut through a solid piece', () => {
    const [region] = fill(3, outlines(surface(box([0, 0, 0], [0.1, 0.1, 0.2])), 0, level))
    expect(region.owner).toBe(3)
    expect(areaOf(region)).toBeCloseTo(0.02, 6)
  })

  it('leaves a wall around the inside of a bag, and paints the inside if asked', () => {
    const bag = surface(box([0, 0, 0], [0.1, 0.1, 0.1]), box([0.02, 0.02, 0.02], [0.08, 0.08, 0.08], false)), loops = outlines(bag, 0, level)
    expect(fill(1, loops)).toHaveLength(1)
    expect(areaOf(fill(1, loops)[0])).toBeCloseTo(0.01 - 0.0036, 6)
    expect(fill(1, loops, 9).map((r) => r.owner)).toEqual([1, 9])
  })

  it('puts what lies inside on top, on the plane, with a spot for its name', () => {
    const big = fill(1, outlines(surface(box([0, 0, 0], [0.1, 0.1, 0.1])), 0, level)), small = fill(2, outlines(surface(box([0.04, 0, 0.04], [0.06, 0.1, 0.06])), 0, level)), face = stack([...small, ...big], level)
    expect([...new Set(face.owner)]).toEqual([1, 2])
    for (let i = 1; i < face.positions.length; i += 3) expect(face.positions[i]).toBeCloseTo(0.05, 6)
    const spot = face.spots.get(2)!
    expect(spot[0]).toBeGreaterThan(0.04)
    expect(spot[0]).toBeLessThan(0.06)
  })

  it('never points a name at a place where another piece lies on top', () => {
    // A core that leaves only a thin rim of the piece around it.
    const shell = fill(1, outlines(surface(box([0, 0, 0], [0.1, 0.1, 0.1])), 0, level)), core = fill(2, outlines(surface(box([0.004, 0, 0.004], [0.096, 0.1, 0.096])), 0, level)), [x, , z] = stack([...core, ...shell], level).spots.get(1)!
    expect(Math.min(x, z, 0.1 - x, 0.1 - z)).toBeGreaterThan(0)
    expect(Math.min(x, z, 0.1 - x, 0.1 - z)).toBeLessThan(0.004)
  })

  it('draws the skin in by the same amount all around', () => {
    const [inner] = shrink(outlines(surface(box([0, 0, 0], [0.1, 0.1, 0.1])), 0, level), 0.01), xs = inner.points.map((p) => p.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.1)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.075)
  })

  it('has axes that lie in the plane, and knows which pieces it meets', () => {
    for (const n of [[0, 1, 0], [1, 0, 0], [0, 0, 1]] as [number, number, number][]) for (const a of axesOf(n)) expect(a[0] * n[0] + a[1] * n[1] + a[2] * n[2]).toBeCloseTo(0, 9)
    const piece = {center: [0, 0.05, 0], low: [-1, 0, -1], high: [1, 0.1, 1]} as unknown as Piece
    expect(crosses(piece, level)).toBe(true)
    expect(crosses(piece, {normal: [0, 1, 0], distance: 0.2})).toBe(false)
  })

  it('opens an organ from outside its surface to the depth that was set', () => {
    const atlas = {pieces: [{name: 'a', center: [0, 0, 0], low: [-0.1, -0.1, -0.1], high: [0.1, 0.1, 0.1]}]} as unknown as Atlas, organ = {...ORGAN.brain, cut: {normal: [1, 0, 0] as [number, number, number], to: 0.5}}
    expect(organPlane(atlas, organ, 0, new Map()).distance).toBeGreaterThan(0.1)
    expect(organPlane(atlas, organ, 1, new Map()).distance).toBeCloseTo(0, 6)
  })
})

describe('human-atlas words', () => {
  it('has English for every name, chapter and level', () => {
    const texts = [...ORGANS.flatMap((id) => [ORGAN[id].name, ORGAN[id].title, ORGAN[id].text, CREDIT[ORGAN[id].source]]), ...LEVELS.flatMap((l) => [l.title, l.text]), ...[...Object.values(NAMES), ...LEVELS, ...ORGANS.map((id) => ({her: ORGAN[id].labels, him: []}))].flatMap((s) => [...s.her, ...s.him].map((l) => l.text))]
    const shared = JSON.parse(readFileSync('src/i18n/experience-en/human-atlas.json', 'utf8')) as Record<string, string>
    expect(texts.filter((t) => !(ENGLISH[t] ?? shared[t]))).toEqual([])
    expect(Object.values(ENGLISH).filter((t) => /[\u3400-\u9fff]/u.test(t))).toEqual([])
  })

  it('names nothing twice in one picture, and says whose shape every organ is', () => {
    const sets = [...ORGANS.map((id) => ORGAN[id].labels), ...[...Object.values(NAMES), ...LEVELS].flatMap((s) => [s.her, s.him])]
    for (const set of sets) expect(new Set(set.map((l) => l.text)).size).toBe(set.length)
    for (const id of ORGANS) expect(CREDIT[ORGAN[id].source]).toBeTruthy()
    expect(LEVELS.map((l) => l.above)).toEqual([...LEVELS.map((l) => l.above)].sort((a, b) => b - a))
  })
})
