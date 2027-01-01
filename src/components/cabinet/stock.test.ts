// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Box3, Euler, Raycaster, Mesh, Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeStock } from './stock'
import { balanceHz, openings } from './model'
import { bays, contents, pieces, specimen, type Piece } from '~/lib/cabinet'
import { Grower, type News } from '~/components/experiences/worlds/snowflake/grower'
import rooms from './setting'
import { seat, divisionsPerMm, tray, poses, margin, spanOf, trayTravel, napBelow } from './placement'
import { hinge } from './Furniture'
import { loupe } from './loupe'
import { imprint } from './traces'
import { Cells } from '~/components/experiences/worlds/snowflake/form'
import { fromCells } from './frost'

const root = 'src/components/cabinet/art/'
const open = (file: string) => decodeStock(gunzipSync(readFileSync(root + file + '.bin')))
const originals = [
  'key',
  'scissors',
  'watch',
  'coin',
  'bulb',
  'fork',
  'plug',
  'matches',
  'euro',
  'dial',
  'slide',
  'sonde',
  'tooth',
  'bee',
  'leaf',
  'reflector',
  'prism',
  'lapillus',
  'vial',
  'valve',
]
const ids = Object.fromEntries(pieces.map((id, i) => [id, originals[i]])) as Record<Piece, string>
const stock = Object.fromEntries(await Promise.all(originals.map(async (name) => [name, await open(name)] as const)))
const {
  key: { key },
  slide: { slides },
  watch: { balance, spring },
  coin: { coin },
  sonde: { sonde },
} = stock
const formats = ['wide', 'tall', 'maple', 'upright'] as const

// Measure the delivered vertices, after quantisation, compression and decoding.
function points(geometry: BufferGeometry, ...materials: number[]) {
  const { position, finish } = geometry.attributes
  const out: Vector3[] = []
  for (let i = 0; i < position.count; i++)
    if (!materials.length || materials.includes(finish.getX(i)))
      out.push(new Vector3().fromBufferAttribute(position, i))
  return out
}
const span = (p: Vector3[]) => new Box3().setFromPoints(p).getSize(new Vector3())

describe('millimetres in the packed cabinet', () => {
  it('puts a 310 mm case with a short pencil and a teacup on the desk', async () => {
    const { case: carcass, desk } = await open('wide')
    const extent = span(points(carcass)).divideScalar(divisionsPerMm)
    expect(extent.x).toBeCloseTo(310, 1)
    expect(extent.y).toBeCloseTo(217.5, 1)
    const lid = span(points(carcass, 1).filter((p) => p.y > rooms.wide.top + 20))
    expect(lid.z / divisionsPerMm).toBeCloseTo(61, 1)
    const pencil = points(desk, 61, 62, 63, 64, 65).map((p) =>
      p.applyAxisAngle(new Vector3(0, 1, 0), -rooms.wide.pencil[2]),
    )
    expect(span(pencil).x / divisionsPerMm).toBeCloseTo(122, 1)
    expect(span(points(desk, 66)).x / divisionsPerMm).toBeCloseTo(79.55, 1)
    for (const parts of [pencil, points(desk, 66)]) {
      expect(new Box3().setFromPoints(parts).min.y).toBeCloseTo(0, 1)
    }
  })

  it.each(formats)('runs each lined %s tray on its rails and turns each door about a fixed pin', async (format) => {
    const all = await open(format)
    for (const [index, [l, r, b, t]] of rooms[format].drawers.entries()) {
      const name = ('drawer' + index) as 'drawer0' | 'drawer1'
      const drawer = new Mesh(all[name])
      const latch = hinge(format, name)
      const insert = new Mesh(all['insert' + index])
      drawer.add(insert)
      const lining = new Box3().setFromPoints(points(insert.geometry, 16))
      expect(lining.min.x > l && lining.max.x < r && lining.min.y > b && lining.max.y < t).toBe(true)
      latch.place(drawer, 0.6, insert)
      expect(insert.rotation.x).toBe(0)
      latch.place(drawer, 1, insert)
      expect(insert.rotation.x).toBeGreaterThan(0.2)
      expect(drawer.position.z).toEqual(trayTravel)
      expect(lining.max.z + drawer.position.z).toBeGreaterThan(100)
      expect(lining.min.z + drawer.position.z).toBeLessThan(0)
      latch.place(drawer, 0, insert)
      expect(insert.visible).toBe(false)
      expect(drawer.position.z).toEqual(0)
    }
    for (const name of ['leftDoor', 'rightDoor'] as const) {
      const frame = hinge(format, name)
      const door = new Mesh(all[name])
      const pin = new Vector3((frame.side > 0 ? frame.right : frame.left) - frame.side * 2.9, frame.b, 1.42)
      const catchPoint = new Vector3((frame.left + frame.right) * 0.5, frame.b, 1.42)
      for (const part of [0.5, 1, 0.1]) {
        frame.place(door, part)
        expect(pin.clone().applyMatrix4(door.matrix).distanceTo(pin)).toBeLessThan(0.001)
        expect(catchPoint.clone().applyMatrix4(door.matrix).z).toBeGreaterThan(1.42)
      }
    }
  })

  it.each(formats)('keeps the full-size marks at the same scale as the %s contents', (format) => {
    const setup = rooms[format]
    for (const id of bays[setup.chest]) {
      const mark = imprint(id, setup.places[id])
      expect((mark.z * 2) / margin).toBeCloseTo(spanOf(id), 5)
      expect(mark.w > 0).toBe(tray(id))
    }
    expect(spanOf('teeth') / 4).toBeCloseTo(14.55)
    expect(spanOf('power-grid') / 4).toBe(24)
    expect(spanOf('bee-swarm') / 4).toBe(21)
  })
  it.each(formats)('leaves original-size detail outside each %s lens and its brass rim', (format) => {
    const setup = rooms[format],
      eye = new Vector3(...setup.eye)
    for (const id of setup.chest === 'craft' ? (['power-grid'] as const) : (['teeth', 'bee-swarm'] as const)) {
      const dim = setup.places[id]
      const { centre, axis, r, gap } = loupe(id, dim, setup.eye)
      const { x, y, z, scale, turn, tilt, roll } = seat(id, dim)
      const depth = centre.clone().sub(eye).dot(axis),
        offset = new Vector3(x, y, z).sub(eye)
      const rot = new Euler(tilt, turn, roll, 'YXZ')
      const cloud = Object.values(stock[ids[id]]).flatMap((g) => points(g))
      let outer = -Infinity,
        inner = Infinity
      for (const p of cloud) {
        const line = p.applyEuler(rot).multiplyScalar(scale).add(offset)
        const d = line
          .multiplyScalar(depth / line.dot(axis))
          .add(eye)
          .distanceTo(centre)
        outer = Math.max(outer, d - r - 5.9)
        inner = Math.min(inner, d)
      }
      // At least 1.5 mm outside, with detail visible in the centre too.
      expect(outer / divisionsPerMm, id).toBeGreaterThan(1.5)
      expect(inner / r, id).toBeLessThan(0.57)
      expect(gap).toBeLessThan(181 / (2 * (1.517 - 1)))
    }
  })
  it('keeps the chosen museum, specimen and product dimensions in the packed objects', () => {
    const size = (name: string) => {
      const all = Object.entries(stock[name]).filter(([k]) => !['spark', 'ash', 'style'].includes(k))
      return span(all.flatMap(([, g]) => points(g))).toArray()
    }
    for (const [name, axis, length, tolerance] of [
      ['scissors', 1, 90, 0.04],
      ['tooth', 1, 14.55, 0.01],
      ['bulb', 1, 24, 0.01],
      ['bulb', 0, 11.5, 0.02],
      ['fork', 1, 104, 0.01],
      ['fork', 0, 12, 0.01],
      ['plug', 1, 78, 0.01],
      ['plug', 0, 27, 0.18],
      ['reflector', 0, 38, 0.02],
      ['prism', 2, 25, 0.01],
      ['lapillus', 0, 22, 0.01],
      ['vial', 1, 57, 0.01],
      ['matches', 0, 50, 0.01],
      ['matches', 1, 71, 0.01],
      ['matches', 2, 25, 0.05],
      ['euro', 0, 23.25, 0.01],
      ['euro', 2, 2.33, 0.01],
      ['valve', 0, 35, 0.25],
      ['valve', 1, 32, 0.05],
      ['dial', 0, 60, 0.05],
    ] as const)
      expect(Math.abs(size(name)[axis] - length), name).toBeLessThan(tolerance)
    expect(size('leaf')[1]).toBeGreaterThanOrEqual(51)
    expect(size('leaf')[1]).toBeLessThanOrEqual(76)
    expect(size('bee')[1]).toBeGreaterThanOrEqual(12)
    expect(size('bee')[1]).toBeLessThanOrEqual(15)
  })
  it('retains the five cuts in the matching key, from shoulder to tip', () => {
    const blade = points(key)
    const inch = 25.4
    expect(span(blade).z).toBeCloseTo(2.05, 3)
    expect(span(blade).x).toBeCloseTo(60, 3)
    for (const [i, cut] of [2, 8, 3, 7, 4].entries()) {
      const centre = 3.2 + (0.231 + i * 0.1562) * inch
      const flat = blade.filter((p) => Math.abs(p.x - centre) < 0.395)
      expect(Math.max(...flat.map((p) => p.y))).toBeCloseTo((0.335 - 0.015 * cut - 0.25) * inch, 3)
    }
  })
  it('separates two 76 by 26 mm slides with ice between them', () => {
    const glass = points(slides)
    for (const side of [-1, 1]) {
      const layer = span(glass.filter((p) => p.z * side > 0))
      expect(layer.x).toBe(76)
      expect(layer.y).toBe(26)
      expect(layer.z).toBeCloseTo(1, 3)
    }
    expect(Math.min(...glass.map((p) => Math.abs(p.z)))).toBeGreaterThan(0.12)
  })
  it('grows the same ice as the packed preview from its minute-by-minute weather', () => {
    const messages: News[] = []
    const worker = new Grower((news) => messages.push(news))
    worker.take({ kind: 'grow', id: 1, skies: [specimen], radius: 360, until: 30, once: true })
    while (worker.busy) worker.work(32)
    expect(messages).toHaveLength(1)
    expect(messages[0].done).toBe(true)
    const { cells, ice } = messages[0].parts[0]
    const packed = gunzipSync(readFileSync(root + 'sample.bin'))
    expect(cells.length).toBeGreaterThan(0)
    expect(packed.filter(Boolean)).toHaveLength(cells.length)
    const differences = cells.filter(
      (cell, i) => packed[cell] !== Math.max(1, Math.round((255 * ice[i]) / (ice[i] + 1.2))),
    )
    expect(differences).toHaveLength(0)
    const live = new Cells(360)
    live.add(cells, ice, messages[0].parts[0].born)
    const airborne = fromCells({ thickness: live.texture.image.data!, wide: live.wide })
    expect(Buffer.from(airborne).equals(packed)).toBe(true)
    live.dispose()
  }, 10000)
  it('leaves a real square opening and a blank reverse in the 35 mm casting', () => {
    const rim = span(points(coin, 30))
    expect(rim.x).toBeCloseTo(35, 2)
    expect(rim.y).toBeCloseTo(35, 2)
    expect(Math.min(...points(coin, 31).map((p) => p.z))).toBeGreaterThan(0)
    const mesh = new Mesh(coin)
    const hits = (x: number, y: number) =>
      new Raycaster(new Vector3(x, y, 4), new Vector3(0, 0, -1)).intersectObject(mesh).length
    expect(hits(0, 0)).toBe(0)
    expect(hits(3.7, 3.7)).toBe(0)
    expect(hits(4.4, 0.2)).toBeGreaterThan(0)
  })
  it('keeps the stud fixed and the inner coil on the balance staff', () => {
    const rim = span(points(balance, 22))
    expect(rim.x).toBeCloseTo(9.1, 3)
    expect(rim.z).toBeCloseTo(0.5, 3)
    const { position, finish, wear } = spring.attributes
    const radii = (t: number) => {
      const r = []
      for (let i = 0; i < wear.count; i++)
        if (finish.getX(i) === 25 && wear.getX(i) === t) r.push(Math.hypot(position.getX(i), position.getY(i)))
      return (Math.max(...r) + Math.min(...r)) / 2
    }
    expect(radii(0)).toBeCloseTo(0.52, 3)
    expect(radii(1)).toBeCloseTo(2.95, 3)
    expect(balanceHz * 2 * 3600).toBe(28800)
  })
  it('matches the paper tube, cap and square canopy of the NRD41', () => {
    expect(span(points(sonde, 40)).x).toBeCloseTo(45, 1)
    expect(span(points(sonde, 40, 41)).y).toBeCloseTo(305, 1)
    const cloth = points(sonde, 43)
    const hem = cloth.filter((p) => Math.abs(p.y - 342) < 0.006)
    // Each fabric panel retains its own normal at a stitched edge.
    const corners = hem
      .filter((p) => Math.abs(Math.hypot(p.x, p.z) - Math.SQRT2 * 100) < 0.015)
      .filter((p, i, rows) => rows.findIndex((q) => q.equals(p)) === i)
      .sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z))
    expect(corners).toHaveLength(4)
    expect(corners[0].distanceTo(corners[1])).toBeCloseTo(200, 1)
    expect(corners[0].y - Math.min(...cloth.map((p) => p.y))).toBeCloseTo(6 * 25.4, 1)
  })
  it.each(formats)('fits every object between the %s shelves, clear of the back panel', (format) => {
    const boxes = openings(format)
    const setup = rooms[format]
    for (const [i, id] of contents[setup.chest].entries()) {
      const { x, y, z, scale, tilt, turn, roll } = seat(id, setup.places[id])
      if (id === 'watch-movement') expect(scale).toBeGreaterThan(divisionsPerMm)
      else if (id === 'typhoon-eye') expect(scale).toBeLessThan(divisionsPerMm)
      else expect(scale).toBe(divisionsPerMm)
      const euler = new Euler(tilt, turn, roll, 'YXZ'),
        centre = new Vector3(x, y, z)
      const [cx, cy, w, h] = boxes[i]
      const bounds = new Box3(
        new Vector3(cx - w, tray(id) ? cy + h - napBelow : cy - h, tray(id) ? -206 : -153),
        new Vector3(cx + w, cy + h, 0),
      )
      const vertices = Object.entries(stock[ids[id]])
        .filter(([part]) => !['ash', 'style', 'spark'].includes(part))
        .flatMap(([, g]) => points(g))
      const box = new Box3().setFromPoints(vertices.map((p) => p.multiplyScalar(scale).applyEuler(euler).add(centre)))
      expect(bounds.containsBox(box), id).toBe(true)
      if (tray(id) || ['rainbow', 'heartbeat', 'campfire', 'deep-dive', 'volcano'].includes(id))
        expect(box.min.y - bounds.min.y, id).toBeLessThan(0.46)
    }
  })
  it('stays within the transfer and draw budgets, including a shadow pass', async () => {
    const files = readdirSync(root)
    for (const shape of formats) {
      const chest = rooms[shape].chest
      const batch = [
        shape,
        ...contents[chest].map((id) => (files.includes('small-' + ids[id] + '.bin') ? 'small-' + ids[id] : ids[id])),
      ]
      const transfer = [
        ...batch.map((f) => f + '.bin'),
        chest + '.webp',
        'sample.bin',
        'case.webp',
        'square.webp',
        'upright.webp',
      ]
      const sizes = transfer.map((f) => statSync(root + f).size)
      // Leave ample space for JS, the page, CSS and the decoder.
      expect(sizes.reduce((s, x) => s + x, 0)).toBeLessThan(640000)
      const geometry = (await Promise.all(batch.map(open))).flatMap((group) => Object.values(group))
      const triangles = geometry.reduce((n, g) => n + g.index!.count / 3, 0)
      expect(triangles * 2 + 10).toBeLessThan(600000)
      expect(geometry.length * 2 + 5).toBeLessThan(150)
    }
    expect(Object.keys(poses)).toHaveLength(20)
  })
})
