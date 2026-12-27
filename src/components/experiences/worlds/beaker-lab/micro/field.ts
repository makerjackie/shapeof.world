import type { CupFrame, LabFrame, Track } from '../frame'

export type Phase = 'solution' | 'approach' | 'solid' | 'bicarbonate' | 'co2' | 'escaped' |
  'acidic' | 'neutral' | 'basic' | 'dissolved'

/** A qualitative replay of one representative event already present in the sample.
 * Progress never changes the model, reaction extent, or beaker clock. */
export function microPhase(cup: CupFrame, progress: number): Phase {
  switch (cup.experiment) {
    case 'snow':
      return cup.solid <= 0 || progress < .32 ? 'solution' : progress < .70 ? 'approach' : 'solid'
    case 'gas':
      if (!(cup.gas > 0 || cup.escaped > 0) || progress < .40) return 'bicarbonate'
      return cup.escaped > 0 && progress >= .78 ? 'escaped' : 'co2'
    case 'ph':
      return cup.ph == null || Math.abs(cup.ph - 7) < .005 ? 'neutral' : cup.ph < 7 ? 'acidic' : 'basic'
    case 'blank': return 'dissolved'
  }
}

export function tracksFor(cup: CupFrame): Track[] {
  const { experiment, ions, solid, gas, escaped } = cup
  const options: Track[] = []
  if (experiment === 'snow') {
    if (ions.Ca > 0 || solid > 0) options.push('Ca')
    if (ions.CO3 > 0 || solid > 0) options.push('CO3')
  } else if (experiment === 'gas' && (ions.C > 0 || gas > 0 || escaped > 0)) {
    options.push('C')
  } else if (experiment === 'ph') {
    // Both remain present even in a very acidic or basic solution.
    if (ions.H > 0) options.push('H')
    if (ions.OH > 0) options.push('OH')
    if (ions.OH > ions.H) options.reverse()
  }
  if (ions.Na > 0) options.push('Na')
  if (ions.Cl > 0) options.push('Cl')
  return options
}

export type Vector = [x: number, y: number, z: number]
export type Element = 'Ca' | 'C' | 'O' | 'H' | 'Na' | 'Cl'
export type Atom = {
  id: string
  element: Element
  p: Vector
  r: number
  track?: Track
  alpha: number
}
export type Link = { a: Atom; b: Atom; type: 'single' | 'double' | 'contact'; alpha: number }
export type Marker = { atom: Atom; formula: string; track?: Track }
export type Field = ReturnType<typeof field>

export const tau = Math.PI * 2
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(start: number, end: number, t: number) {
  const f = Math.min(1, Math.max(0, (t - start) / (end - start)))
  return f * f * (3 - 2 * f)
}
export function shift([x, y, z]: Vector, dx: number, dy: number, dz = 0): Vector {
  return [x + dx, y + dy, z + dz]
}
export function radial(p: Vector, r: number, angle: number, dz = 0): Vector {
  return shift(p, r * Math.cos(angle), r * Math.sin(angle), dz)
}
export function lerp(a: Vector, b: Vector, t: number): Vector {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}
export function distance(a: Vector, b: Vector) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

export function field({ active: cup, lens, reduced }: LabFrame) {
  const atoms: Atom[] = []
  const links: Link[] = []
  const markers: Marker[] = []
  const path: Vector[] = []
  const valid = tracksFor(cup)
  const selected = valid.includes(lens.track) ? lens.track : valid[0]
  const p = Math.max(0, Math.min(1, lens.progress))
  const t = reduced ? 0 : lens.time
  const seed = (cup.seed % 997) / 997 * tau
  function atom(id: string, element: Element, position: Vector, r: number, track?: Track, alpha = 1) {
    const item: Atom = { id, element, p: position, r, track, alpha }
    atoms.push(item)
    return item
  }
  function link(a: Atom, b: Atom, type: Link['type'] = 'single', alpha = 1) {
    links.push({ a, b, type, alpha: Math.min(alpha, a.alpha, b.alpha) })
  }
  function label(anchor: Atom, formula: string, track?: Track) {
    markers.push({ atom: anchor, formula, track })
  }
  function drift(point: Vector, n: number, amount = 1) {
    const a = seed + n * 2.4 + p * 2.2
    return shift(point, .051 * amount * Math.cos(t * .45 + a), .045 * amount * Math.sin(t * .67 + a), .06 * amount * Math.sin(t * .33 + a))
  }
  function trace(track: Track, from: number, until: number, point: (progress: number) => Vector) {
    if (track !== selected || reduced || p < from || p >= 1 || p > until + .18) return
    for (let i = 0; i <= 9; i++) path.push(point(Math.max(from, p - (9 - i) * .023)))
  }
  return { cup, selected, atoms, links, markers, p, t, seed, drift, atom, link, label, path, trace }
}

/** Dissolved spectators never participate in the crystal or gas geometry. */
export function spectators(scene: Field, sodium: Vector, chloride: Vector, size = 1) {
  for (const track of ['Na', 'Cl'] as const) {
    if (!(scene.cup.ions[track] > 0)) continue
    const positive = track === 'Na'
    const ion = scene.atom(track, track, scene.drift(positive ? sodium : chloride, positive ? 2 : 5), (positive ? .082 : .099) * size, track)
    scene.label(ion, positive ? 'Na⁺' : 'Cl⁻', track)
  }
}
