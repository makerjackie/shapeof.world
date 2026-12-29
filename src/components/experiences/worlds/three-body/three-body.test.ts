import { readFileSync } from 'node:fs'
import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { Course, PLANET, gap, masses, moved, suns } from './course'
import { ROUNDS, danceOf, shelf } from './dances'
import { CROWD, Crowd, YEAR, YEARS, ellipse, realTriple } from './fate'
import { DIRECTIONS, RINGS, openHeights, openThings, skyline } from './files'
import { AU_KM, G, Integrator, energy, spin as turning } from './gravity'
import { frameAt, type Moment, type Vec } from './moment'
import { oneMetre, readStart } from './opening'
import { Shades } from './shade'
import { START, chapters, crowdCourse, eraAt, firstDayOf, mainSky, nudges, partingOf, partings, strangers, strangersOf, spin, tellingAt, twin } from './story'
import { visibleGrid } from './visible-grid'
import { EQUAL_ORBITS, NAMED_ORBITS, SPATIAL_ORBITS, UNEQUAL_ORBITS, getOrbit } from './three-body-orbits'

const RAD = Math.PI / 180, sky = mainSky(), { course } = sky
const far = (a: ArrayLike<number>, b: ArrayLike<number>, i: number) => Math.hypot(a[i * 3] - b[i * 3], a[i * 3 + 1] - b[i * 3 + 1], a[i * 3 + 2] - b[i * 3 + 2])
const bytes = (name: string) => { const b = readFileSync(`src/components/experiences/worlds/three-body/art/${name}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }

/** A plain fourth-order method with small steps that shares no code with the machine on the page. */
function plain(start: ArrayLike<number>, weights: readonly number[], days: number, step: number) {
  const half = start.length / 2, bodies = half / 3, rate = (s: number[]) => {
    const d = [...s.slice(half), ...new Array<number>(half).fill(0)]
    for (let i = 0; i < bodies; i++) for (let j = 0; j < weights.length; j++) if (i !== j) { const x = s[j * 3] - s[i * 3], y = s[j * 3 + 1] - s[i * 3 + 1], z = s[j * 3 + 2] - s[i * 3 + 2], k = (G * weights[j]) / (x * x + y * y + z * z) ** 1.5; d[half + i * 3] += k * x; d[half + i * 3 + 1] += k * y; d[half + i * 3 + 2] += k * z }
    return d
  }
  let s = Array.from(start); const n = Math.round(days / step), add = (k: number[], h: number) => s.map((v, i) => v + k[i] * h)
  for (let i = 0; i < n; i++) { const a = rate(s), b = rate(add(a, step / 2)), c = rate(add(b, step / 2)), d = rate(add(c, step)); s = s.map((v, q) => v + (step / 6) * (a[q] + 2 * b[q] + 2 * c[q] + d[q])) }
  return s
}

describe('gravity', () => {
  it('brings a long thin orbit back to its start', () => {
    const near = 0.1, speed = Math.sqrt((G * 1.9) / near), state = Float64Array.from([near, 0, 0, 0, speed, 0].flatMap((v, i, all) => (i % 3 === 0 ? [0, 0, 0, ...all.slice(i, i + 3)] : []))), start = state.slice(), machine = new Integrator([1], 2)
    const round = 2 * Math.PI * Math.sqrt(1 / G); for (let i = 0; i < 10; i++) machine.advance(state, round)
    expect(far(state, start, 1)).toBeLessThan(1e-7)
  })
  it('agrees with a plain fourth-order method on the suns of this page', () => {
    const state = Float64Array.from(START), machine = new Integrator(masses, 4); machine.advance(state, 20); const other = plain(START, masses, 20, 0.002)
    for (let i = 0; i < 4; i++) expect(far(state, other, i) * AU_KM).toBeLessThan(5)
  })
  it('keeps energy and turning momentum of the suns through the whole course', () => {
    const e = energy(course.states[0], masses), l = turning(course.states[0], masses); let worst = 0, twist = 0
    for (const s of course.states) { worst = Math.max(worst, Math.abs(energy(s, masses) / e - 1)); twist = Math.max(twist, Math.hypot(...turning(s, masses).map((v, i) => v - l[i])) / Math.hypot(...l)) }
    expect(worst).toBeLessThan(1e-10); expect(twist).toBeLessThan(1e-11)
  })
})

describe('the course everyone sees', () => {
  it('ends in the white sun after 1038.8 days, also when it is worked out more loosely', () => {
    expect(course.end).toBe('fell'); expect(suns[course.into].id).toBe('white'); expect(course.endsAt).toBeCloseTo(1038.8, 0)
    const loose = new Course(START, 1200, 0, 1e-12); expect(loose.end).toBe('fell'); expect(loose.into).toBe(course.into); expect(Math.abs(loose.endsAt - course.endsAt)).toBeLessThan(0.3)
  })
  it('moves smoothly between the states that were kept', () => {
    const out = new Float64Array(24), exact = Float64Array.from(START), machine = new Integrator(masses, 4)
    let day = 0; for (const next of [26.03, 84.41, 200.77, 371.13]) { machine.advance(exact, next - day); day = next; course.at(day, out); for (let i = 0; i < 4; i++) expect(far(out, exact, i) * AU_KM).toBeLessThan(200) }
  })
  it('shows the close pass above the horizon on a still screen and plays from sunrise', () => {
    const { suns } = sky.at(firstDayOf('near', true))
    expect(suns.some(s => s.lift > s.wide && s.wide > 12)).toBe(true)
    expect(tellingAt(firstDayOf('near', false))).toBe('near')
    expect(sky.at(firstDayOf('near', false) + 0.2).suns[0].lift).toBeGreaterThan(5)
    expect(readStart({ mode: 'look', day: '888' }).day).toBe(888)
  })
  it('tells its story in order', () => {
    const list = chapters(); expect(list.map(c => c.id)).toEqual(['three', 'cold', 'near', 'last']); expect(sky.at(0).suns.every(s => s.lift > 5)).toBe(true)
    expect(tellingAt(list[1].day)).toBe('cold'); expect(tellingAt(list[1].day + 10)).toBe('cold'); expect(sky.at(list[1].day).suns.every(s => s.lift > 15 && s.lift < 40 && s.wide < 1)).toBe(true); expect(Math.max(...sky.at(26).suns.map(s => s.wide))).toBeGreaterThan(15); expect(eraAt(26).id).toBe('near')
  })
})

describe('what the page says about a day', () => {
  it('matches the light and the air of that day', () => {
    const sky = mainSky(); for (let day = 0; day < sky.course.endsAt - 1; day++) {
      const m = sky.at(day), said = tellingAt(day)
      if (said === 'mild') { expect(m.air).toBeGreaterThan(-20); expect(m.air).toBeLessThanOrEqual(45) }
      if (said === 'hot') { expect(m.light).toBeGreaterThanOrEqual(2); expect(m.air).toBeGreaterThan(45) }
      if (said === 'cold') { expect(m.air).toBeLessThan(0); expect(m.light).toBeLessThanOrEqual(0.9) }
      if (said === 'cooling') { expect(m.air).toBeGreaterThan(45); expect(m.light).toBeLessThan(2.5) }
    }
  })
})

describe('sky, shadows, warmth and the view from space', () => {
  const days = Array.from({ length: 60 }, (_, i) => i * 17.3)
  const inSpace = (m: Moment, w: Vec) => [0, 1, 2].map(i => w[0] * m.frame.east[i] + w[1] * m.frame.north[i] + w[2] * m.frame.up[i])
  it('puts every sun in the sky exactly where it is in space', () => {
    for (const day of days) { const m = sky.at(day), home = m.places[PLANET]; m.suns.forEach((s, k) => { const back = inSpace(m, s.way); for (let i = 0; i < 3; i++) expect(home[i] + back[i] * s.away).toBeCloseTo(m.places[k][i], 9); expect(Math.sin(s.lift * RAD)).toBeCloseTo(s.way[2], 9); expect(Math.sin(s.azimuth * RAD) * Math.cos(s.lift * RAD)).toBeCloseTo(s.way[0], 9) }) }
  })
  it('makes a sun wider and brighter the nearer it is', () => {
    for (const day of days) sky.at(day).suns.forEach((s, k) => { expect(Math.sin((s.wide / 2) * RAD) * s.away).toBeCloseTo(suns[k].radius, 9); expect((s.light * s.away ** 2) / suns[k].light).toBeCloseTo(1361, 5) })
  })
  it('lets the sky turn once in the time the planet turns once', () => {
    const a = frameAt(spin, 3), b = frameAt(spin, 3 + spin.days), half = frameAt(spin, 3 + spin.days / 2)
    for (let i = 0; i < 3; i++) expect(a.up[i]).toBeCloseTo(b.up[i], 9); expect(a.up.reduce((s, v, i) => s + v * half.up[i], 0)).toBeCloseTo(-Math.cos(2 * spin.latitude * RAD), 6)
  })
  it('throws the shadow of a thing straight away from each sun, one for every sun that is up', () => {
    const shades = new Shades(64, 4), nothing = () => {}, gl = { setRenderTarget: nothing, clear: nothing, render: nothing } as unknown as T.WebGLRenderer, middle = new T.Vector3(0, 0, -15)
    for (const day of [0, 2, 26, 300, 400]) {
      // Exactly what the ground view does with the directions: east, up, south.
      const m = sky.at(day), ways = m.suns.map(s => new T.Vector3(s.way[0], s.way[2], -s.way[1])); shades.draw(gl, ways, middle)
      m.suns.forEach((s, k) => {
        if (s.lift < 8) return
        const top = new T.Vector3(1, 1.8, -14), foot = top.clone().addScaledVector(ways[k], -top.y / ways[k].y), a = top.clone().applyMatrix4(shades.uniforms.uShadeAt.value[k]), b = foot.clone().applyMatrix4(shades.uniforms.uShadeAt.value[k])
        expect(foot.y).toBeCloseTo(0, 6); expect(a.x).toBeCloseTo(b.x, 5); expect(a.y).toBeCloseTo(b.y, 5); expect(a.z).toBeLessThan(b.z)
        // The shadow points away from where the sun stands.
        expect(((Math.atan2(foot.x - top.x, -(foot.z - top.z)) / RAD + 540) % 360)).toBeCloseTo(s.azimuth, 5)
      })
    }
  })
  it('warms the air when more light comes in than heat goes out, and cools it otherwise', () => {
    let checked = 0
    for (let day = 5; day < 1030; day += 7.3) { const m = sky.at(day), gain = (0.7 * m.light * 1361) / 4, loss = 0.61 * 5.670374e-8 * (m.air + 273.15) ** 4; if (Math.abs(gain / loss - 1) < 0.25) continue; expect(Math.sign(sky.at(day + 0.2).air - sky.at(day - 0.2).air)).toBe(Math.sign(gain - loss)); checked++ }
    expect(checked).toBeGreaterThan(60)
  })
  it('freezes when the suns are far and dries out when one is close', () => {
    const cold = sky.at(800), hot = sky.at(892); expect(cold.air).toBeLessThan(-40); expect(cold.frost).toBe(1); expect(cold.light).toBeLessThan(0.4); expect(hot.air).toBeGreaterThan(200); expect(hot.dry).toBe(1); expect(hot.frost).toBe(0)
  })
})

describe('two worlds that differ by a hair', () => {
  it('changes one number and nothing else', () => {
    nudges.forEach(km => { const s = moved(START, 2, km); s.forEach((v, i) => (i === 6 ? expect((v - START[i]) * AU_KM).toBeCloseTo(km, 5) : expect(v).toBe(START[i]))) })
  })
  it('parts later the smaller the change, about a year for each thousand times', () => {
    nudges.forEach((_, i) => { expect(partingOf(sky, twin(i).sky)).toBe(partings[i]); expect(strangersOf(sky, twin(i).sky)).toBe(strangers[i]); expect(twin(i).parts).toBe(partings[i]) }); expect([...partings].sort((a, b) => b - a)).toEqual([...partings])
  })
  it('looks the same on the ground until then', () => {
    const t = twin(0); for (const day of [0, 100, 500, 900]) { const a = sky.at(day), b = t.sky.at(day); a.suns.forEach((s, k) => expect(Math.abs(s.lift - b.suns[k].lift)).toBeLessThan(0.5)); expect(Math.abs(a.air - b.air)).toBeLessThan(1) }
  })
  it('saves the planet by one metre', () => {
    const t = twin(0); expect(t.until).toBeGreaterThan(course.last + 20); expect(t.sky.course.last).toBeGreaterThan(course.last + 24)
    const s = new Float64Array(24); let near = Infinity; for (let day = 1036; day < 1042; day += 0.01) { t.sky.course.at(day, s); near = Math.min(near, gap(s, course.into, PLANET) / suns[course.into].radius) } expect(near).toBeGreaterThan(3)
  })
  it('begins a few days before the skies part, when they still look the same', () => {
    nudges.forEach((_, k) => {
      const t = twin(k); expect(t.film[0][0]).toBe(t.from); expect(t.parts - t.from).toBeGreaterThan(2); expect(t.parts - t.from).toBeLessThan(8); expect(t.film.at(-1)![1]).toBe(t.until); t.film.forEach(([from, to], i) => { expect(to).toBeGreaterThan(from); if (i) expect(from).toBeGreaterThan(t.film[i - 1][1]) })
      const a = sky.at(t.from), b = t.sky.at(t.from); a.suns.forEach((s, i) => { if (s.lift > 0) expect(Math.abs(s.lift - b.suns[i].lift)).toBeLessThan(8) })
    })
  })
  it('puts day beside night where the page says so', () => {
    for (const k of [1, 2]) { const t = twin(k), [from, to] = t.film[1]; for (let day = from; day <= to; day += 0.5) { expect(Math.max(...sky.at(day).suns.map(s => s.lift))).toBeGreaterThan(0); expect(Math.max(...t.sky.at(day).suns.map(s => s.lift))).toBeLessThan(0) } }
  })
})

describe('how long planets last', () => {
  it('loses half of the crowd in three and a half years when the suns are mixed up', () => {
    const crowd = new Crowd(crowdCourse('jumble')); crowd.runTo(YEARS * YEAR); expect(crowd.half! / YEAR).toBeGreaterThan(3); expect(crowd.half! / YEAR).toBeLessThan(4.2)
    const thrown = crowd.lot.filter(x => x === 1).length, fell = crowd.lot.filter(x => x === 2).length; expect(crowd.alive + thrown + fell).toBe(CROWD); expect(crowd.alive).toBeLessThan(110); expect(thrown).toBeGreaterThan(fell * 5); expect(fell).toBeGreaterThan(5)
  }, 20_000)
  it('keeps all of them when two suns stay close together and the third far away', () => {
    const crowd = new Crowd(crowdCourse('pair'), undefined, 4, 'pair'); crowd.runTo(YEARS * YEAR); expect(crowd.alive).toBe(CROWD)
  }, 20_000)
  it('draws Alpha Centauri to its measured size', () => {
    const { masses: [a, b, c], size, years, shape, farSize, farYears } = realTriple; expect(Math.sqrt(size ** 3 / (a + b))).toBeCloseTo(years, 0); expect(Math.abs(Math.sqrt(farSize ** 3 / (a + b + c)) / farYears - 1)).toBeLessThan(0.03)
    expect(ellipse(size, shape, 0)[0]).toBeCloseTo(size * (1 - shape), 9); expect(ellipse(size, shape, 0.5)[0]).toBeCloseTo(-size * (1 + shape), 9)
  })
})

describe('dances', () => {
  it('loads all published orbits', () => { expect(EQUAL_ORBITS).toHaveLength(695); expect(UNEQUAL_ORBITS).toHaveLength(1349); expect(SPATIAL_ORBITS.length).toBeGreaterThan(2000); expect(new Set(NAMED_ORBITS.map(o => o.id)).size).toBe(16) })
  it.each([...shelf])('%s closes', id => { expect(getOrbit(id).id).toBe(id); expect(danceOf(id).miss).toBeLessThan(1e-3) })
  it('tells a dance that holds after a push from one that falls apart', () => {
    const steady = danceOf('named-figure-eight'), weak = danceOf('uneq-IA-1-m0.75'); for (const d of [steady, weak]) d.pushedAt(ROUNDS)
    expect(steady.holds).toBe(true); expect(steady.brokenAt).toBeNull(); expect(weak.holds).toBe(false); expect(weak.brokenAt).toBeGreaterThan(1); expect(weak.brokenAt).toBeLessThan(5)
    steady.forget(); expect(steady.holds).toBe(false); weak.forget()
  })
})

describe('files', () => {
  it('opens the land and the things standing on it', async () => {
    const land = await openHeights(bytes('land.bin')); expect(land).toHaveLength(DIRECTIONS * RINGS); const line = skyline(land, 1.7); expect(Math.max(...line)).toBeLessThan(25); expect(Math.max(...line)).toBeGreaterThan(5)
    const things = await openThings(bytes('things.bin')); expect([...things.keys()]).toContain('figure'); for (const t of things.values()) expect(Math.max(...t.corners)).toBeLessThan(t.points.length / 3)
  })
})

describe('the first morning and its one-metre preview', () => {
  it('puts the handle on the largest apparent disc at the start', () => {
    const { day, opening } = readStart({})
    const now = sky.at(day)
    expect(opening).toBe(true)
    expect(now.suns.every(s => s.lift > 0)).toBe(true)
    expect(suns[2].id).toBe('red')
    expect(now.suns[2].wide).toBe(Math.max(...now.suns.map(s => s.wide)))
  })
  it('compares both worlds at contact, without skipping the first stop', () => {
    const start = oneMetre()
    expect(readStart({ mode: 'look', preview: '1' })).toEqual(start)
    expect(start.opening).toBe(true)
    expect(nudges[start.nudge] * 1000).toBe(1)
    expect(start.apart).toEqual(course.endsAt)
    expect(start.apart).toBeGreaterThan(1000)
    const second = twin(start.nudge).sky.course, at = new Float64Array(24)
    expect(course.into).toBe(0)
    expect(second.last).toBeGreaterThan(start.apart)
    expect(gap(course.at(start.apart, at), 0, PLANET)).toBeLessThan(suns[0].radius)
    expect(gap(second.at(start.apart, at), 0, PLANET)).toBeGreaterThan(suns[0].radius)
  })
  it('keeps old day, orbit and comparison links distinct from the preview', () => {
    expect(readStart({ mode: 'look', day: '26', preview: '1' })).toMatchObject({ mode: 'look', day: 26, opening: false })
    expect(readStart({ mode: 'space', day: '118' })).toMatchObject({ mode: 'space', day: 118, opening: false })
    expect(readStart({ mode: 'nudge', nudge: '2', apart: '777', paths: '1', preview: '1' }))
      .toMatchObject({ mode: 'nudge', nudge: 2, apart: 777, paths: true, opening: false })
    for (const mode of ['fate', 'dance']) expect(readStart({ mode, preview: '1' })).toMatchObject({ mode, opening: false })
    expect(readStart({ mode: 'look', preview: 'no' })).toEqual(readStart({}))
  })
})

describe('keeping the shore and the mirror image intact', () => {
  it('keeps whole cells, including partial blocks and the reflection outside the direct view', () => {
    const grid = new T.BufferGeometry(), points: number[] = [], faces: number[] = []
    const columns = 23, rows = 11
    for (let x = 0; x <= columns; x++) for (let z = 0; z <= rows; z++) {
      points.push(x - 11, 3 + 0.2 * x, -z - 4)
      if (x === columns || z === rows) continue
      const i = x * (rows + 1) + z, j = i + rows + 1
      faces.push(i, i + 1, j, i + 1, j + 1, j)
    }
    grid.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    grid.setIndex(faces)
    const select = visibleGrid(grid, columns, rows, 4, 5, true)
    const cells = (indices: number[]) => Array.from({ length: indices.length / 6 }, (_, i) => indices.slice(i * 6, i * 6 + 6).join('/')).sort()
    const ordered = [...grid.getIndex()!.array]
    expect(cells(ordered)).toEqual(cells(faces))

    const cam = new T.PerspectiveCamera(42, 1.5, 0.1, 30)
    for (const pitch of [-0.87, -0.4, 0, 0.5, 0.81]) {
      cam.rotation.x = pitch
      cam.updateMatrixWorld()
      select(cam)
      const visible = new Set(grid.groups.flatMap(g => ordered.slice(g.start, g.start + g.count)))
      const required = Array.from({ length: points.length / 3 }, (_, i) => i).filter(i =>
        [1, -1].some(sign => {
          const p = new T.Vector3(points[i * 3], sign * points[i * 3 + 1], points[i * 3 + 2]).project(cam)
          return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1
        }))
      expect(required.length).toBeGreaterThan(0)
      expect(required.every(i => visible.has(i))).toBe(true)
      expect(visible.size).toBeLessThan(points.length / 3)
    }
    grid.dispose()
  })
})
