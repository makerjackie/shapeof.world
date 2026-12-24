import equalMassCatalog from './data/equal-mass-695.json'
import unequalMassCatalog from './data/unequal-mass-1349.json'
import spatialCatalog from './data/spatial-orbits.json'
import {
  EULER_PERIOD,
  LAGRANGE_PERIOD,
  collinearStars,
  eulerStars,
  figureEightStars,
  lagrangeStars,
  spatialStars,
  type Star,
} from './three-body-model'

type EqualRow = [cls: string, n: number, v1: number, v2: number, T: number, Tstar: number | null, Lf: number | null]
type UnequalRow = [cls: string, n: number, m3: number, v1: number, v2: number, T: number, Tstar: number | null, Lf: number | null]
type SpatialRow = [n: number, m3: number, z0: number, vx: number, vy: number, vz: number, T: number, stability: string, pianoTrio: number]

export type OrbitFamily = 'named' | 'equal' | 'unequal' | 'spatial'
export type OrbitKind = 'collinear' | 'lagrange' | 'euler' | 'choreography' | 'spatial'

export type PeriodicOrbit = {
  id: string
  family: OrbitFamily
  kind: OrbitKind
  cls?: string
  n?: number
  m3: number
  v1?: number
  v2?: number
  z0?: number
  vz?: number
  period: number
  Tstar?: number
  Lf?: number
  pianoTrio?: boolean
  stable?: boolean
  nameZh: string
  nameEn: string
  source: string
}

const EQUAL_ROWS = equalMassCatalog.orbits as Array<EqualRow>
const UNEQUAL_ROWS = unequalMassCatalog.orbits as Array<UnequalRow>

function clsToken(cls: string) {
  return cls.replaceAll('.', '')
}

export function equalId(cls: string, n: number) {
  return `eq-${clsToken(cls)}-${n}`
}

export function unequalId(cls: string, n: number, m3: number) {
  return `uneq-${clsToken(cls)}-${n}-m${m3}`
}

function catalogName(cls: string, n: number, m3?: number) {
  const body = `${cls}${n}`
  if (m3 === undefined) return { nameZh: body, nameEn: body }
  return { nameZh: `${body} · m₃=${m3}`, nameEn: `${body} · m₃=${m3}` }
}

const equalById = new Map<string, PeriodicOrbit>()
export const EQUAL_ORBITS: Array<PeriodicOrbit> = EQUAL_ROWS.map((row) => {
  const [cls, n, v1, v2, period, Tstar, Lf] = row
  const names = catalogName(cls, n)
  const orbit: PeriodicOrbit = {
    id: equalId(cls, n),
    family: 'equal',
    kind: 'collinear',
    cls,
    n,
    m3: 1,
    v1,
    v2,
    period,
    Tstar: Tstar ?? undefined,
    Lf: Lf ?? undefined,
    nameZh: names.nameZh,
    nameEn: names.nameEn,
    source: 'Li & Liao 2017',
  }
  equalById.set(orbit.id, orbit)
  return orbit
})

const unequalById = new Map<string, PeriodicOrbit>()
export const UNEQUAL_ORBITS: Array<PeriodicOrbit> = UNEQUAL_ROWS.map((row) => {
  const [cls, n, m3, v1, v2, period, Tstar, Lf] = row
  const names = catalogName(cls, n, m3)
  const orbit: PeriodicOrbit = {
    id: unequalId(cls, n, m3),
    family: 'unequal',
    kind: 'collinear',
    cls,
    n,
    m3,
    v1,
    v2,
    period,
    Tstar: Tstar ?? undefined,
    Lf: Lf ?? undefined,
    nameZh: names.nameZh,
    nameEn: names.nameEn,
    source: 'Li, Jing & Liao 2018',
  }
  unequalById.set(orbit.id, orbit)
  return orbit
})

export const UNEQUAL_MASSES = [0.5, 0.75, 2, 4, 5, 8, 10] as const

const SPATIAL_ROWS = spatialCatalog.orbits as Array<SpatialRow>
export const SPATIAL_ORBITS: Array<PeriodicOrbit> = SPATIAL_ROWS.map((row) => {
  const [n, m3, z0, vx, vy, vz, period, stability, pianoTrio] = row
  const piano = pianoTrio === 1
  const name = piano ? `O${n}(${m3}) 三重奏` : `O${n}(${m3})`
  const nameEn = piano ? `O${n}(${m3}) piano trio` : `O${n}(${m3})`
  return {
    id: `sp-O${n}-m${m3}`,
    family: 'spatial',
    kind: 'spatial',
    n,
    m3,
    v1: vx,
    v2: vy,
    z0,
    vz,
    period,
    pianoTrio: piano,
    stable: stability === 'S',
    nameZh: name,
    nameEn,
    source: 'Li & Liao 2025',
  }
})

export const SPATIAL_MASSES = [0.1, 0.5, 0.6, 1, 1.2, 2] as const

type NamedSpec = {
  id: string
  nameZh: string
  nameEn: string
  kind?: OrbitKind
  equalId?: string
  /** Šuvakov 2013 Table I, used when the family is not a Li–Liao singleton. */
  suvakov?: { v1: number; v2: number; period: number }
}

const NAMED_SPECS: Array<NamedSpec> = [
  { id: 'named-euler', nameZh: '欧拉直线', nameEn: 'Euler collinear', kind: 'euler' },
  { id: 'named-lagrange', nameZh: '拉格朗日正三角', nameEn: 'Lagrange triangle', kind: 'lagrange' },
  { id: 'named-figure-eight', nameZh: '8 字舞', nameEn: 'Figure-eight', kind: 'choreography' },
  { id: 'named-butterfly-i', nameZh: '蝴蝶 I', nameEn: 'Butterfly I', equalId: equalId('I.A', 2) },
  { id: 'named-butterfly-ii', nameZh: '蝴蝶 II', nameEn: 'Butterfly II', suvakov: { v1: 0.39295, v2: 0.09758, period: 7.0039 } },
  { id: 'named-bumblebee', nameZh: '熊蜂', nameEn: 'Bumblebee', equalId: equalId('I.A', 17) },
  { id: 'named-moth-i', nameZh: '蛾 I', nameEn: 'Moth I', equalId: equalId('I.B', 1) },
  { id: 'named-moth-ii', nameZh: '蛾 II', nameEn: 'Moth II', equalId: equalId('I.B', 5) },
  { id: 'named-moth-iii', nameZh: '蛾 III', nameEn: 'Moth III', equalId: equalId('I.B', 6) },
  { id: 'named-butterfly-iii', nameZh: '蝴蝶 III', nameEn: 'Butterfly III', equalId: equalId('I.B', 2) },
  { id: 'named-goggles', nameZh: '护目镜', nameEn: 'Goggles', equalId: equalId('I.B', 3) },
  { id: 'named-dragonfly', nameZh: '蜻蜓', nameEn: 'Dragonfly', equalId: equalId('I.B', 4) },
  { id: 'named-butterfly-iv', nameZh: '蝴蝶 IV', nameEn: 'Butterfly IV', equalId: equalId('I.B', 49) },
  { id: 'named-yarn', nameZh: '毛线', nameEn: 'Yarn', suvakov: { v1: 0.55906, v2: 0.34919, period: 55.5018 } },
  { id: 'named-yin-yang-i', nameZh: '阴阳 I', nameEn: 'Yin-yang I', equalId: equalId('II.C', 1) },
  { id: 'named-yin-yang-ii', nameZh: '阴阳 II', nameEn: 'Yin-yang II', equalId: equalId('II.C', 27) },
]

function namedFromSpec(spec: NamedSpec): PeriodicOrbit {
  if (spec.kind === 'euler') {
    return {
      id: spec.id,
      family: 'named',
      kind: 'euler',
      m3: 1,
      period: EULER_PERIOD,
      nameZh: spec.nameZh,
      nameEn: spec.nameEn,
      source: 'Euler 1767',
    }
  }
  if (spec.kind === 'lagrange') {
    return {
      id: spec.id,
      family: 'named',
      kind: 'lagrange',
      m3: 1,
      period: LAGRANGE_PERIOD,
      nameZh: spec.nameZh,
      nameEn: spec.nameEn,
      source: 'Lagrange 1772',
    }
  }
  if (spec.kind === 'choreography') {
    return {
      id: spec.id,
      family: 'named',
      kind: 'choreography',
      m3: 1,
      period: 6.3259,
      nameZh: spec.nameZh,
      nameEn: spec.nameEn,
      source: 'Moore 1993; Chenciner & Montgomery 2000',
    }
  }
  if (spec.suvakov) {
    return {
      id: spec.id,
      family: 'named',
      kind: 'collinear',
      m3: 1,
      v1: spec.suvakov.v1,
      v2: spec.suvakov.v2,
      period: spec.suvakov.period,
      nameZh: spec.nameZh,
      nameEn: spec.nameEn,
      source: 'Šuvakov & Dmitrašinović 2013',
    }
  }
  const base = spec.equalId ? equalById.get(spec.equalId) : undefined
  if (!base) throw new Error(`Missing equal-mass orbit for ${spec.id}`)
  return {
    ...base,
    id: spec.id,
    family: 'named',
    nameZh: spec.nameZh,
    nameEn: spec.nameEn,
    source: `${base.source}; Šuvakov & Dmitrašinović 2013`,
  }
}

export const NAMED_ORBITS: Array<PeriodicOrbit> = NAMED_SPECS.map(namedFromSpec)

const byId = new Map<string, PeriodicOrbit>()
for (const orbit of [...NAMED_ORBITS, ...EQUAL_ORBITS, ...UNEQUAL_ORBITS, ...SPATIAL_ORBITS]) byId.set(orbit.id, orbit)

export function getOrbit(id: string): PeriodicOrbit {
  return byId.get(id) ?? NAMED_ORBITS[2]
}

export function starsForOrbit(orbit: PeriodicOrbit): Array<Star> {
  if (orbit.kind === 'euler') return eulerStars()
  if (orbit.kind === 'lagrange') return lagrangeStars()
  if (orbit.kind === 'choreography') return figureEightStars()
  if (orbit.kind === 'spatial') return spatialStars(orbit.z0 ?? 0.5, orbit.v1 ?? 0, orbit.v2 ?? 0, orbit.vz ?? 0, orbit.m3)
  return collinearStars(orbit.v1 ?? 0, orbit.v2 ?? 0, orbit.m3)
}
