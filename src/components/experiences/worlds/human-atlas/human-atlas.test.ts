import {readFileSync} from 'node:fs'

import {describe, expect, it} from 'vitest'

import {FEATURED_CONCEPT_NAMES, SYSTEM_LABELS, SYSTEMS, structureNote, type SystemId} from './anatomy'
import {translateAnatomyName} from './anatomy-names'
import {normalsOf, unpack, type Atlas} from './atlas-file'
import {createExplosionLayout} from './explosion-layout'
import {handsAndFeet, SHOWN, SLICES, STAGES} from './shapes'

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
    expect(SYSTEMS).toHaveLength(15)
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

  it('never shows the reproductive system in the guided stages', () => {
    for (const stage of STAGES) expect(SHOWN[stage]).not.toContain('reproductive')
    expect(SLICES.flat()).not.toContain('reproductive')
  })

  it('works out normals that point away from the surface', () => {
    const up = normalsOf(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), new Uint32Array([0, 1, 2]))
    expect([...up.slice(0, 3)]).toEqual([0, 0, 127])
  })

  it('refuses a file that was cut short', async () => {
    await expect(unpack(new Uint8Array([200, 0, 0, 0, 123]).buffer)).rejects.toThrow('anatomy-file-incomplete')
  })
})
