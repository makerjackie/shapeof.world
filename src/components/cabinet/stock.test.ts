// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Box3, Euler, Raycaster, Mesh, Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeStock } from './stock'
import { balanceHz, openings } from './model'
import { pieces, specimen } from '~/lib/cabinet'
import { Grower, type News } from '~/components/experiences/worlds/snowflake/grower'
import rooms from './setting.json'
import { seat, divisionsPerMm } from './placement'
import { hinge } from './Furniture'
import { traceSize } from './traces'
import { Cells } from '~/components/experiences/worlds/snowflake/form'
import { fromCells } from './frost'

const root = 'src/components/cabinet/art/'
const open = (file: string) => decodeStock(gunzipSync(readFileSync(root + file + '.bin')))
const stock = await Promise.all(['key', 'slide', 'watch', 'coin', 'sonde'].map(open))
const [{ key }, { slides }, { balance, spring }, { coin }, { sonde }] = stock

// Measure the delivered vertices, after quantisation, compression and decoding.
function points(geometry: BufferGeometry, ...materials: number[]) {
  const { position, finish } = geometry.attributes
  const out: Vector3[] = []
  for (let i = 0; i < position.count; i++)
    if (!materials.length || materials.includes(finish.getX(i))) out.push(new Vector3().fromBufferAttribute(position, i))
  return out
}
const span = (p: Vector3[]) => new Box3().setFromPoints(p).getSize(new Vector3())

describe('millimetres in the packed cabinet', () => {
  it('puts a 310 mm case with a short pencil and a teacup on the desk', async () => {
    const { case: carcass, desk } = await open('wide')
    const extent = span(points(carcass)).divideScalar(divisionsPerMm)
    expect(extent.x).toBeCloseTo(310, 1)
    expect(extent.y).toBeCloseTo(200, 1)
    const lid = span(points(carcass, 1).filter(p => p.y > rooms.wide.top + 20))
    expect(lid.z / divisionsPerMm).toBeCloseTo(43.25, 1)
    const pencil = points(desk, 61, 62, 63, 64, 65).map(p =>
      p.applyAxisAngle(new Vector3(0, 1, 0), -rooms.wide.pencil[2]),
    )
    expect(span(pencil).x / divisionsPerMm).toBeCloseTo(122, 1)
    expect(span(points(desk, 66)).x / divisionsPerMm).toBeCloseTo(79.55, 1)
    for (const parts of [pencil, points(desk, 66)]) {
      expect(new Box3().setFromPoints(parts).min.y).toBeCloseTo(0, 1)
    }
  })

  it.each(['wide', 'tall'] as const)(
    'runs each lined %s tray on its rails and turns each door about a fixed pin',
    async format => {
      const all = await open(format)
      for (const [index, [l, r, b, t]] of rooms[format].drawers.entries()) {
        const name = ('drawer' + index) as 'drawer0' | 'drawer1' | 'drawer2'
        const drawer = new Mesh(all[name])
        const latch = hinge(format, name)
        const lining = new Box3().setFromPoints(points(all[name], 16))
        expect(lining.min.x > l && lining.max.x < r && lining.min.y > b && lining.max.y < t).toBe(true)
        latch.place(drawer, 1)
        expect(drawer.position.z).toEqual(128)
        expect(lining.max.z + drawer.position.z).toBeGreaterThan(100)
        expect(lining.min.z + drawer.position.z).toBeLessThan(0)
        latch.place(drawer, 0)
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
    },
  )

  it.each(['wide', 'tall'] as const)('keeps the full-size marks at the same scale as the %s contents', format => {
    // Extents in traces.ts, before rotating the path on its tile.
    const extents = { lock: 190 - 15, snowflake: 180, 'qingming-scroll': 2 * 81 }
    for (const id of Object.keys(extents) as (keyof typeof extents)[]) {
      const axes = traceSize(id, rooms[format].places[id][3])
      const half = Math.max(axes.x, axes.y)
      const millimetres = (half * extents[id]) / 100 / divisionsPerMm
      expect(millimetres).toBeCloseTo({ lock: 60, snowflake: 76, 'qingming-scroll': 35 }[id], 5)
    }
  })
  it('retains the five cuts in the matching key, from shoulder to tip', () => {
    const blade = points(key)
    const inch = 25.4
    expect(span(blade).z).toBeCloseTo(2.05, 3)
    expect(span(blade).x).toBeCloseTo(60, 3)
    for (const [i, cut] of [2, 8, 3, 7, 4].entries()) {
      const centre = 3.2 + (0.231 + i * 0.1562) * inch
      const flat = blade.filter(p => Math.abs(p.x - centre) < 0.395)
      expect(Math.max(...flat.map(p => p.y))).toBeCloseTo((0.335 - 0.015 * cut - 0.25) * inch, 3)
    }
  })
  it('separates two 76 by 26 mm slides with ice between them', () => {
    const glass = points(slides)
    for (const side of [-1, 1]) {
      const layer = span(glass.filter(p => p.z * side > 0))
      expect(layer.x).toBe(76)
      expect(layer.y).toBe(26)
      expect(layer.z).toBeCloseTo(1, 3)
    }
    expect(Math.min(...glass.map(p => Math.abs(p.z)))).toBeGreaterThan(0.12)
  })
  it('grows the same ice as the packed preview from its minute-by-minute weather', () => {
    const messages: News[] = []
    const worker = new Grower(news => messages.push(news))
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
    expect(Math.min(...points(coin, 31).map(p => p.z))).toBeGreaterThan(0)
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
    const hem = cloth.filter(p => Math.abs(p.y - 342) < 0.006)
    // Each fabric panel retains its own normal at a stitched edge.
    const corners = hem
      .filter(p => Math.abs(Math.hypot(p.x, p.z) - Math.SQRT2 * 100) < 0.015)
      .filter((p, i, rows) => rows.findIndex(q => q.equals(p)) === i)
      .sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z))
    expect(corners).toHaveLength(4)
    expect(corners[0].distanceTo(corners[1])).toBeCloseTo(200, 1)
    expect(corners[0].y - Math.min(...cloth.map(p => p.y))).toBeCloseTo(6 * 25.4, 1)
  })
  it.each(['wide', 'tall'] as const)('fits every object between the %s shelves, clear of the back panel', format => {
    const boxes = openings(format)
    for (const [i, id] of pieces.entries()) {
      const { x, y, z, scale, tilt, turn, roll } = seat(id, rooms[format].places[id])
      if (id === 'lock' || id === 'snowflake' || id === 'qingming-scroll') expect(scale).toEqual(divisionsPerMm)
      else if (id === 'watch-movement') expect(scale).toBeGreaterThan(divisionsPerMm)
      else expect(scale).toBeLessThan(divisionsPerMm)
      const orientation = new Euler(tilt, turn, roll, 'YXZ'),
        centre = new Vector3(x, y, z)
      const [cx, cy, w, h] = boxes[i]
      const bounds = new Box3(new Vector3(cx - w, cy - h, -153), new Vector3(cx + w, cy + h, 0))
      const vertices = Object.values(stock[i]).flatMap(g => points(g))
      const box = new Box3().setFromPoints(vertices.map(p => p.multiplyScalar(scale).applyEuler(orientation).add(centre)))
      expect(bounds.containsBox(box), id).toBe(true)
    }
  })
  it('stays within the transfer and draw budgets, including a shadow pass', async () => {
    const size = readdirSync(root).reduce((n, name) => n + statSync(root + name).size, 0)
    expect(size).toBeLessThan(1.5e6)
    for (const shape of ['wide', 'tall']) {
      const geometry = [...stock, await open(shape)].flatMap(group => Object.values(group))
      const triangles = geometry.reduce((n, g) => n + g.index!.count / 3, 0)
      expect(triangles * 2 + 10).toBeLessThan(600000)
      expect(geometry.length * 2 + 5).toBeLessThan(150)
    }
  })
})
