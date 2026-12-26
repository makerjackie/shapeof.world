import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Camera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { BODIES, type BodyId } from '../bodies'
import type { Frame } from '../frame'
import { kmToUnits } from '../scale-model'
import { bodyPosition, craftPosition, validateEphemeris, worldPosition } from './ephemeris'
import { encounterNormal, isLocal, orbitPose, restorePose, shot } from './framing'
import { chapterStart, makeJourney, sampleJourney } from './journey'
import { PASSAGES } from './passages'
import { PHOTOS } from './photos'
import { DETAILS, probeGeometry } from './probe'
import { buildTrail } from './trail'

const origin = new Vector3()
const rooms: Frame[] = [[890, 585], [267, 385], [280, 138]].map(([w, h]) => ({ x: .5, y: .5, w, h, clean: false, blocks: [] }))
const archive = resolve(import.meta.dirname, '../../../../../..', 'public/assets/solar-system/voyager')
const mission = (n: 1 | 2) => validateEphemeris(JSON.parse(readFileSync(resolve(archive, 'voyager-' + n + '.json'), 'utf8')), n)

describe('Voyager archive', () => {
  it('keeps every mission note and all nine credited images reachable in both languages', () => {
    const chapters = ([1, 2] as const).flatMap(id => makeJourney(mission(id)).chapters)
    const record: { file: string; credit: string }[] = JSON.parse(readFileSync(resolve(archive, 'image-sources.json'), 'utf8'))
    const used = new Set<string>()
    for (const chapter of chapters) {
      const { en, zh } = PASSAGES[chapter.note]
      for (const line of [en.text, en.detail]) {
        expect(line.length).toBeGreaterThan(10)
        expect(line).not.toMatch(/\p{Script=Han}/u)
      }
      for (const line of [zh.text, zh.detail]) expect(line).toMatch(/\p{Script=Han}/u)
      if (!chapter.photo) continue
      const p = PHOTOS[chapter.photo]
      expect(p.captionEn.length).toBeGreaterThan(20)
      expect(p.caption).toMatch(/\p{Script=Han}/u)
      expect(p.date).toMatch(/^19\d\d-\d\d/)
      expect(new URL(p.source).hostname).toMatch(/\.nasa\.gov$/)
      expect(p.credit).toBe(record.find(item => item.file === p.file)?.credit)
      expect(readFileSync(resolve(archive, p.file)).toString('ascii', 8, 12)).toBe('WEBP')
      used.add(p.file)
    }
    expect(used.size).toBe(9)
    expect(used).toEqual(new Set(record.map(row => row.file)))
  })
})

describe('Voyager viewing geometry', () => {
  it('batches the dish, bus, booms, power and optics with finite positions and normals', () => {
    const model = probeGeometry()
    expect(model.groups).toHaveLength(0)
    expect(model.index).not.toBeNull()
    for (const key of ['position', 'normal', 'finish']) {
      const attr = model.getAttribute(key)
      expect(attr.count).toBe(model.getAttribute('position').count)
      expect(attr.array.every(Number.isFinite)).toBe(true)
    }
    model.computeBoundingBox()
    const width = model.boundingBox!.getSize(new Vector3()).x
    expect(width).toBeGreaterThan(17)
    expect(width).toBeLessThan(22)
    expect(DETAILS.length).toBe(5)
    model.dispose()
  })
  it('round trips a visitor’s heading about a selected component', () => {
    const camera = new Camera(), centre = new Vector3(2, -.7, 0)
    camera.position.set(-3, -.45, .61)
    const pose = orbitPose(camera, centre, 5)
    expect(restorePose(new Vector3(), pose, 5).add(centre).distanceTo(camera.position)).toBeLessThan(1e-9)
  })
  for (const id of [1, 2] as const) {
    const data = mission(id), journey = makeJourney(data)
    it('rejects a truncated planet or flyby archive before mounting Voyager ' + id, () => {
      const missing = { ...data, planets: { ...data.planets, earth: undefined } }
      expect(() => validateEphemeris(missing, id)).toThrow()
      expect(() => validateEphemeris({ ...data, encounters: data.encounters.slice(1) }, id)).toThrow()
      const truncated = { ...data.craft, rows: data.craft.rows.slice(1) }
      expect(() => validateEphemeris({ ...data, craft: truncated }, id)).toThrow()
    })
    it('keeps every Voyager ' + id + ' cinema camera outside the target and shows the nearest limb', () => {
      for (const [index, chapter] of journey.chapters.entries()) {
        if (!isLocal(chapter)) continue
        const normal = encounterNormal(data, chapter)
        const radius = kmToUnits(BODIES[chapter.target as BodyId].km)
        for (const at of [.001, .2, .32, .5, .63, .78, .999]) {
          const sample = sampleJourney(journey, chapterStart(journey, index) + chapter.duration * at)
          const focus = new Vector3(...worldPosition(bodyPosition(data, chapter.target, sample.time)))
          const relative = new Vector3(...worldPosition(craftPosition(data, sample.time))).sub(focus)
          for (const room of rooms) {
            const lens = shot(), frame = lens.read(sample, focus, relative, normal, 'cinema', 0, room, 800)
            const eye = frame.target.clone().addScaledVector(frame.direction, frame.distance)
            expect(eye.length(), chapter.id).toBeGreaterThan(radius)
            expect(eye.toArray().every(Number.isFinite)).toBe(true)
            const view = lens.read(sample, focus, relative, normal, 'observer', 0, room, 800)
            const shift = view.target.clone().sub(relative).angleTo(relative.clone().negate())
            const apparent = Math.asin(Math.min(1, radius / relative.length()))
            const half = Math.atan2(Math.min(room.w, room.h) * .5, view.focal)
            expect(Math.abs(apparent - shift), chapter.id).toBeLessThan(half)
          }
        }
      }
    })
    it('rebuilds the same planet-relative arc when seeking backwards on Voyager ' + id, () => {
      const target = journey.chapters.find(c => c.id === 'jupiter')!, line = buildTrail(data, target)
      const geometry = line.line.geometry, attr = geometry.getAttribute('position')
      const before = attr.array.slice()
      const tip = new Vector3(.01, .02, .03)
      line.update(target.at!, tip)
      const count = geometry.drawRange.count
      expect(new Vector3().fromBufferAttribute(attr, count - 1).distanceTo(tip)).toBeLessThan(.000001)
      line.update(target.from + 40, origin)
      expect(attr.array[count * 3 - 3]).toBe(before[count * 3 - 3])
      line.update(target.at!, tip)
      expect(geometry.drawRange.count).toBe(count)
      expect(new Vector3().fromBufferAttribute(attr, count - 1).distanceTo(tip)).toBeLessThan(.000001)
      line.dispose()
    })
  }
})
