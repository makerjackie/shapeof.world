import raw1A3N from './data/1A3N.json'
import raw1KX5 from './data/1KX5.json'
import raw2HBS from './data/2HBS.json'
import raw3J8Y from './data/3J8Y.json'
import raw4V6X from './data/4V6X.json'
import raw5FLM from './data/5FLM.json'
import raw7PFO from './data/7PFO.json'

export type PdbChainMeta = {
  idx: number
  id: string
  entityId: string
  role: string
  label: string
  kind: string
  rawResidues: number
  sampledCount: number
  offset: number
}

export type PdbBindingSite = {
  id: string
  label: string
  pos: number[]
  radius_A: number
}

export type PdbLigand = {
  comp: string
  chain: string
  atom: string
  pos: number[]
}

export type PdbBackboneJson = {
  schema: string
  license: string
  licenseUrl: string
  pdbId: string
  title: string
  method: string
  resolution_A: number
  molecularWeight_kDa: number
  depositedAtomCount: number
  depositedMonomerCount: number
  rcsbUrl: string
  units: string
  scaleToNm: number
  centroidOriginal_A: number[]
  sampling: {
    method: string
    stride: number
    rawBackboneResidues: number
    sampledPoints: number
  }
  bounds_A: {
    min: number[]
    max: number[]
    span_A: number[]
  }
  chains: PdbChainMeta[]
  bindingSites: PdbBindingSite[]
  ligands: PdbLigand[]
  pos: number[]
  chainIdx: number[]
  kind: number[]
}

export const PDB_DATA = {
  '3J8Y': raw3J8Y as PdbBackboneJson,
  '7PFO': raw7PFO as PdbBackboneJson,
  '1KX5': raw1KX5 as PdbBackboneJson,
  '5FLM': raw5FLM as PdbBackboneJson,
  '4V6X': raw4V6X as PdbBackboneJson,
  '1A3N': raw1A3N as PdbBackboneJson,
  '2HBS': raw2HBS as PdbBackboneJson,
} as const

export type PdbId = keyof typeof PDB_DATA

export type FilteredCloud = {
  count: number
  positions: Float32Array
  roles: string[]
  chainIndices: Int16Array
  kinds: Uint8Array
}

export function extractFilteredCloud(
  pdb: PdbBackboneJson,
  options: {
    includeRoles?: string[]
    excludeRoles?: string[]
    scale?: number
    stride?: number
    centerOffset?: [number, number, number]
    rotateY90?: 'cw' | 'ccw'
  } = {},
): FilteredCloud {
  const scale = options.scale ?? 0.04
  const stride = Math.max(1, options.stride ?? 1)
  const include = options.includeRoles ? new Set(options.includeRoles) : null
  const exclude = options.excludeRoles ? new Set(options.excludeRoles) : null
  const ox = options.centerOffset?.[0] ?? 0
  const oy = options.centerOffset?.[1] ?? 0
  const oz = options.centerOffset?.[2] ?? 0

  const indices: number[] = []
  const total = pdb.chainIdx.length
  for (let i = 0; i < total; i += stride) {
    const ci = pdb.chainIdx[i]
    const role = pdb.chains[ci]?.role ?? 'other'
    if (include && !include.has(role)) continue
    if (exclude && exclude.has(role)) continue
    indices.push(i)
  }

  const count = indices.length
  const positions = new Float32Array(count * 3)
  const chainIndices = new Int16Array(count)
  const kinds = new Uint8Array(count)
  const roles: string[] = new Array(count)

  for (let j = 0; j < count; j += 1) {
    const i = indices[j]
    let x = pdb.pos[i * 3] - ox
    const y = pdb.pos[i * 3 + 1] - oy
    let z = pdb.pos[i * 3 + 2] - oz
    if (options.rotateY90 === 'cw') {
      const nx = z
      const nz = -x
      x = nx
      z = nz
    } else if (options.rotateY90 === 'ccw') {
      const nx = -z
      const nz = x
      x = nx
      z = nz
    }
    positions[j * 3] = x * scale
    positions[j * 3 + 1] = y * scale
    positions[j * 3 + 2] = z * scale
    const ci = pdb.chainIdx[i]
    chainIndices[j] = ci
    kinds[j] = pdb.kind[i]
    roles[j] = pdb.chains[ci]?.role ?? 'other'
  }

  return { count, positions, roles, chainIndices, kinds }
}

/** Curated Drew Berry dark-field scientific palette by molecular role. */
export const ROLE_COLORS: Record<string, string> = {
  // 3J8Y kinesin / microtubule
  'alpha-tubulin': '#537388',
  'beta-tubulin': '#7f99a8',
  'kinesin-motor': '#d8c298',
  // 7PFO replisome
  'cmg-mcm': '#4f8699',
  'cmg-cdc45': '#89aab5',
  'cmg-gins': '#a7b8bd',
  'pol-epsilon': '#d4ae6d',
  'and1-scaffold': '#5f6f85',
  'fork-protection': '#6c7c8e',
  'fork-dna': '#e3c485',
  'claspin': '#7aa3a8',
  // 1KX5 nucleosome
  'histone-h3': '#698fa3',
  'histone-h4': '#85a6b3',
  'histone-h2a': '#9aaea8',
  'histone-h2b': '#789896',
  'nucleosomal-dna': '#dfd1ad',
  // 5FLM RNA Pol II
  'rpb1': '#5e889b',
  'rpb2': '#84a2ae',
  'pol-ii-subunit': '#6b7e8e',
  'template-dna': '#d8c392',
  'nascent-rna': '#e8a258',
  // 4V6X human 80S ribosome
  '60s-rrna': '#4a6e82',
  '60s-protein': '#6e8c9c',
  '40s-rrna': '#8c9ba3',
  '40s-protein': '#aeb6b8',
  'ef2': '#d8b26a',
  'rrna-other': '#7c9aa4',
  // 1A3N / 2HBS hemoglobin
  'hb-alpha': '#6d92a3',
  'hb-beta': '#b9756a',
}

export function findSite(pdb: PdbBackboneJson, id: string): [number, number, number] {
  const p = pdb.bindingSites.find(s => s.id === id)?.pos
  return p && p.length >= 3 ? [p[0], p[1], p[2]] : [0, 0, 0]
}
