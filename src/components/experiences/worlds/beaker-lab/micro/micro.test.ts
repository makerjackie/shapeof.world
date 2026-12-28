import { describe, expect, it } from 'vitest'
import type { CupFrame, Experiment, LabFrame, Reagent, Track } from '../frame'
import { add, advance, createSample, emptySample, inspect, type Sample } from '../model'
import { createMicro, hitMicro, microPhase, tracksFor } from './index'
import { groups, sites } from './calcite'
import { distance, type Vector } from './field'
import { sampleField, surfaceY } from './molecules'
import { camera, project } from './view'

const primary: Record<Experiment, Reagent> = {
  snow: 'carbonate', gas: 'acid', ph: 'base', blank: 'water',
}
function loaded(mode: Experiment) {
  return advance(add(createSample(mode), primary[mode], 1), 2)
}
function frame(sample: Sample, progress = 1, track?: Track, radius = 166): LabFrame {
  const a = inspect(sample)
  const active: CupFrame = {
    id: 'A', active: true, frozen: false, cx: 202, width: 198, height: 220, bottom: 521, surface: 346,
    tip: { x: 160, y: 133 }, focus: { x: 167, y: 394 }, aim: 0, fall: null,
    experiment: sample.experiment, reagent: primary[sample.experiment], seed: 11027, capacity: 100,
    time: a.time, volume: a.volume, ions: a.ions, ph: a.ph, color: a.color, solid: a.solid, gas: a.gas,
    escaped: a.escaped, acetic: a.species.HAc, acetate: a.species.Ac, impacts: [], stir: 0, stirAge: Infinity,
  }
  return {
    active, cups: [active], width: 390, height: 844, dpr: 2, quality: 'high', reduced: false, paused: true, locale: 'zh',
    lens: { center: { x: 195, y: 405 }, radius, zoom: 1, progress, track: track ?? tracksFor(active)[0] ?? 'Na', time: progress * 5.6 },
  }
}

describe('one illustrative precipitation event', () => {
  it('shows only available species and cannot nucleate a lattice from an undersaturated sample', () => {
    expect(tracksFor(frame(createSample('snow')).active)).toEqual(['Ca', 'Cl'])
    const sample = add(createSample('snow'), 'carbonate', .00001)
    const f = frame(sample)
    expect(f.active.solid).toBe(0)
    expect(microPhase(f.active, 1)).toBe('solution')
    expect(sampleField(f).links.some(link => link.type === 'contact')).toBe(false)
    expect(sampleField(frame(emptySample('snow'))).atoms).toEqual([])
  })

  it('lets a selected ion enter the lattice without ever incorporating Na or Cl', () => {
    const sample = loaded('snow')
    const before = sampleField(frame(sample, 0))
    const after = sampleField(frame(sample, 1))
    expect([0, .43, .7, 1].map(p => microPhase(before.cup, p))).toEqual(['solution', 'approach', 'solid', 'solid'])
    expect(tracksFor(after.cup)).toEqual(['Ca', 'CO3', 'Na', 'Cl'])
    for (const track of tracksFor(after.cup)) {
      const initial = before.markers.find(m => m.track === track)!.atom
      const final = after.markers.find(m => m.track === track)!.atom
      expect(final.id).toBe(initial.id)
      expect(after.links.some(link => link.a === final || link.b === final)).toBe(track === 'Ca' || track === 'CO3')
    }
    expect(before.links.some(l => l.type === 'contact')).toBe(false)
    expect(after.links.filter(l => l.type === 'contact' && l.a.id === 'ca0')).toHaveLength(6)
    expect(after.atoms.filter(atom => atom.element === 'Ca')).toHaveLength(6)
    expect(after.atoms.filter(atom => atom.element === 'C')).toHaveLength(6)
    expect(after.atoms.filter(atom => atom.element === 'O')).toHaveLength(18)
  })

  it('uses a trigonal carbonate and the six nearest oxygen neighbours around Ca', () => {
    for (const group of groups) {
      const [a, b, c] = group.oxygens
      expect(distance(a, group.center)).toBeCloseTo(1.286, 2)
      expect(distance(a, b)).toBeCloseTo(distance(b, c), 10)
      expect(distance(b, c)).toBeCloseTo(distance(c, a), 10)
      expect([a, b, c].filter(o => distance(sites[0], o) < 2.4)).toHaveLength(1)
      expect(Math.min(...group.oxygens.map(o => distance(sites[0], o)))).toBeCloseTo(2.36, 2)
    }
  })
})

describe('other fluids', () => {
  it('tracks precisely the bicarbonate carbon, accounting for each atom of the example event', () => {
    const sample = loaded('gas')
    const before = sampleField(frame(sample, 0))
    const after = sampleField(frame(sample, 1))
    expect([.2, .5, .95].map(p => microPhase(after.cup, p))).toEqual(['bicarbonate', 'co2', 'escaped'])
    const ids = (s: typeof before) => s.atoms.map(a => a.id + a.element).sort()
    expect(ids(before)).toEqual(ids(after))
    expect(before.markers.find(m => m.track === 'C')?.formula).toBe('HCO₃⁻')
    const carbon = after.markers.find(m => m.track === 'C')!.atom
    expect(carbon.id).toBe('tracked-carbon')
    expect(carbon.p[1]).toBeLessThan(surfaceY)
    expect(after.path).toEqual([])
    const atSurface = sampleField(frame(sample, .78)).atoms.find(atom => atom.id === carbon.id)
    expect(atSurface!.p[1]).toBeCloseTo(surfaceY, 8)
    const neighbours = after.links.filter(l => l.a === carbon).map(l => l.b)
    expect(neighbours.map(o => o.element)).toEqual(['O', 'O'])
    expect(distance(neighbours[0].p, neighbours[1].p)).toBeCloseTo(.45)
    expect(after.links.some(l => l.a.id === 'water-oxygen' && l.b.id === 'acid-proton')).toBe(true)
  })

  it('prevents a carbon from leaving before any gas has escaped in the snapshot', () => {
    const s = add(createSample('gas'), 'acid', 1)
    const f = frame(s, 1)
    expect(microPhase(f.active, 1)).toBe('co2')
    expect(sampleField(f).markers.find(m => m.track === 'C')!.atom.p[1]).toBeGreaterThan(surfaceY)
    expect(microPhase(frame(createSample('gas')).active, 1)).toBe('bicarbonate')
    expect(tracksFor(frame(add(s, 'salt', 1)).active)).toContain('Cl')
  })

  it('reads pH and acetate species from the sample and keeps spectators separate in water', () => {
    const acid = frame(createSample('ph'))
    const base = frame(add(createSample('ph'), 'base', 11))
    expect(microPhase(acid.active, 1)).toBe('acidic')
    expect(microPhase(base.active, 1)).toBe('basic')
    expect(tracksFor(acid.active)).toEqual(['H', 'OH'])
    expect(tracksFor(base.active)).toEqual(['OH', 'H', 'Na'])
    expect(sampleField(base).markers.map(m => m.formula)).toEqual(expect.arrayContaining(['CH₃COO⁻', 'CH₃COOH']))
    const water = sampleField(frame(loaded('blank')))
    expect(microPhase(water.cup, 1)).toBe('dissolved')
    expect(tracksFor(water.cup)).toEqual(['Na', 'Cl'])
    expect(water.links.every(link => link.a.element === 'O' && link.b.element === 'H')).toBe(true)
  })
})

describe('a reversible lens', () => {
  it('follows the macro focus and restores all particle positions regardless of seek order', () => {
    const f = frame(loaded('snow'), .29)
    const collect = () => project(f).discs.map(({ x, y, r }): Vector => [x, y, r])
    const saved = collect()
    const copy = JSON.stringify(f.active)
    for (const zoom of [0, .2, .5, .8, 1]) {
      f.lens.zoom = zoom
      f.lens.progress = 1 - zoom
      expect(camera(f).x).toBeCloseTo(167 + 28 * zoom)
      expect(camera(f).y).toBeCloseTo(394 + 11 * zoom)
      if (zoom < .92) expect(hitMicro(f, 195, 405)).toBeNull()
    }
    f.lens.progress = .29
    expect(collect()).toEqual(saved)
    f.quality = 'low'
    expect(collect()).toEqual(saved)
    expect(JSON.stringify(f.active)).toBe(copy)
  })

  it.each(['snow', 'gas', 'ph', 'blank'] as const)('keeps %s markers hittable on a phone and a large display', experiment => {
    const sample = loaded(experiment)
    for (const p of [0, .35, .6, .78, 1]) for (const radius of [100, 166, 294]) {
      const f = frame(sample, p, undefined, radius)
      const view = project(f)
      for (const label of view.labels) {
        if (!label.marker.track) continue
        const { x, y } = label.anchor
        expect(hitMicro(f, x, y), [experiment, p, radius, label.marker.track].join(' / ')).toBe(label.marker.track)
        expect(hitMicro(f, label.x, label.y)).toBe(label.marker.track)
      }
    }
  })

  it('registers the last point on each tracking path to the moving atom and freezes motion on request', () => {
    for (const [mode, progress] of [['snow', .46], ['gas', .67]] as const) {
      const f = frame(loaded(mode), progress)
      const scene = sampleField(f)
      const picked = scene.markers.find(m => m.track === scene.selected)!
      expect(scene.path.at(-1)).toEqual(picked.atom.p)
      f.reduced = true
      const still = sampleField(f)
      expect(still.path).toEqual([])
      f.lens.time += 100
      expect(sampleField(f).atoms).toEqual(still.atoms)
    }
  })

  it('keeps the inactive ions off the projected calcite fragment during growth', () => {
    const sample = loaded('snow')
    for (let i = 0; i <= 30; i++) {
      const { discs } = project(frame(sample, i / 30))
      for (const spectator of discs.filter(d => d.atom.track === 'Na' || d.atom.track === 'Cl')) {
        for (const atom of discs.filter(d => d.atom.alpha > .35 && (d.atom.track === 'Ca' || d.atom.track === 'CO3'))) {
          expect(Math.hypot(spectator.x - atom.x, spectator.y - atom.y)).toBeGreaterThan(atom.r + spectator.r)
        }
      }
    }
  })

  it('keeps water orientation opposite around the two ions of the blank', () => {
    const { atoms, links } = sampleField(frame(loaded('blank')))
    for (const ion of atoms.filter(atom => atom.track === 'Na' || atom.track === 'Cl')) {
      for (const link of links.filter(l => l.a.id.startsWith(ion.id))) {
        const dO = distance(ion.p, link.a.p)
        const dH = distance(ion.p, link.b.p)
        expect(dH > dO).toBe(ion.track === 'Na')
      }
    }
  })

  it('renders the same sample in either language and ignores impossible selections', () => {
    const f = frame(createSample('snow'), .75, 'C')
    const zh = project(f)
    f.locale = 'en'
    const en = project(f)
    expect(zh.target?.marker.track).toBe('Ca')
    expect(zh.labels).toEqual(en.labels)
    expect(zh.discs).toEqual(en.discs)
  })

  it('balances the canvas save/restore stack and can be disposed twice', () => {
    let depth = 0
    const gradient = { addColorStop() {} }
    const ctx = new Proxy({
      globalAlpha: 1, save: () => { depth++ }, restore: () => { depth-- },
      createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    }, { get: (obj, key) => Reflect.get(obj, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D
    const renderer = createMicro()
    for (const mode of ['snow', 'ph', 'gas', 'blank'] as const) {
      const f = frame(loaded(mode))
      for (const zoom of [0, .18, .58, .89, 1]) {
        f.lens.zoom = zoom
        renderer.draw(ctx, f)
        expect(depth).toBe(0)
      }
    }
    renderer.dispose()
    renderer.dispose()
  })
})
