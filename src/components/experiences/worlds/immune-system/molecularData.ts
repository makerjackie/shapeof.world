/**
 * Loader for `sow-pdb-backbone-v1` JSON assets produced from real RCSB PDB
 * mmCIF files (CC0 1.0: https://www.rcsb.org/pages/usage-policy).
 */

export interface PdbBindingSite {
  id: string
  label: string
  pos: [number, number, number]
  radiusA: number
}

export interface PdbChainMeta {
  idx: number
  id: string
  role: string
  label: string
  sampledCount: number
}

export interface PdbStructureAsset {
  pdbId: string
  title: string
  method?: string
  resolutionA?: number
  depositedAtomCount?: number
  sampledCount: number
  license: string
  sourceUrl: string
  /** Flat [x, y, z, ...] coordinates in Å centered at origin. */
  pos: Float32Array
  chainIdx: Uint8Array
  domainIdx: Uint8Array
  domains: string[]
  chains: PdbChainMeta[]
  bindingSites: PdbBindingSite[]
  boundsRadiusA: number
}

export interface LoadedMolecularBundle {
  igg1Hzh: PdbStructureAsset | null
  rbd7Knb: PdbStructureAsset | null
  isRealPdb: boolean
}

function parseBackboneV1(raw: unknown, fallbackId: string): PdbStructureAsset | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (!Array.isArray(o.pos) || o.pos.length < 60) return null

  const rawPos = o.pos as number[]
  const count = Math.floor(rawPos.length / 3)
  const pos = new Float32Array(count * 3)
  let maxR = 1e-4
  for (let i = 0; i < count; i++) {
    const x = Number(rawPos[i * 3]) || 0
    const y = Number(rawPos[i * 3 + 1]) || 0
    const z = Number(rawPos[i * 3 + 2]) || 0
    pos[i * 3] = x
    pos[i * 3 + 1] = y
    pos[i * 3 + 2] = z
    const r = Math.hypot(x, y, z)
    if (r > maxR) maxR = r
  }

  const rawChainIdx = Array.isArray(o.chainIdx) ? (o.chainIdx as number[]) : []
  const rawDomainIdx = Array.isArray(o.domainIdx) ? (o.domainIdx as number[]) : []
  const chainIdx = new Uint8Array(count)
  const domainIdx = new Uint8Array(count)
  for (let i = 0; i < count; i++) {
    chainIdx[i] = Number(rawChainIdx[i]) || 0
    domainIdx[i] = Number(rawDomainIdx[i]) || 0
  }

  const domains = Array.isArray(o.domains) ? o.domains.map((d) => String(d)) : []
  const chains: PdbChainMeta[] = Array.isArray(o.chains)
    ? (o.chains as Array<Record<string, unknown>>).map((c, idx) => ({
        idx: typeof c.idx === 'number' ? c.idx : idx,
        id: String(c.id ?? idx),
        role: String(c.role ?? ''),
        label: String(c.label ?? c.id ?? ''),
        sampledCount: typeof c.sampledCount === 'number' ? c.sampledCount : 0,
      }))
    : []

  const bindingSites: PdbBindingSite[] = Array.isArray(o.bindingSites)
    ? (o.bindingSites as Array<Record<string, unknown>>)
        .filter((s) => Array.isArray(s.pos) && s.pos.length === 3)
        .map((s) => {
          const p = s.pos as number[]
          return {
            id: String(s.id ?? ''),
            label: String(s.label ?? ''),
            pos: [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0],
            radiusA: typeof s.radius_A === 'number' ? s.radius_A : 10,
          }
        })
    : []

  return {
    pdbId: String(o.pdbId ?? fallbackId),
    title: String(o.title ?? fallbackId),
    method: typeof o.method === 'string' ? o.method : undefined,
    resolutionA: typeof o.resolution_A === 'number' ? o.resolution_A : undefined,
    depositedAtomCount: typeof o.depositedAtomCount === 'number' ? o.depositedAtomCount : undefined,
    sampledCount: count,
    license: String(o.license ?? 'CC0 1.0'),
    sourceUrl: String(o.rcsbUrl ?? `https://www.rcsb.org/structure/${fallbackId}`),
    pos,
    chainIdx,
    domainIdx,
    domains,
    chains,
    bindingSites,
    boundsRadiusA: maxR,
  }
}

export function scalePositions(asset: PdbStructureAsset, targetRadius: number): {
  positions: Float32Array
  scale: number
} {
  const scale = targetRadius / Math.max(1e-4, asset.boundsRadiusA)
  const positions = new Float32Array(asset.pos.length)
  for (let i = 0; i < asset.pos.length; i++) {
    positions[i] = asset.pos[i] * scale
  }
  return { positions, scale }
}

const localPdbModules = import.meta.glob('./data/*.json')

export async function loadMolecularBundle(): Promise<LoadedMolecularBundle> {
  const findKey = (pdbId: string) =>
    Object.keys(localPdbModules).find((k) => k.toLowerCase().includes(pdbId.toLowerCase()))

  let igg1Hzh: PdbStructureAsset | null = null
  let rbd7Knb: PdbStructureAsset | null = null

  const k1 = findKey('1hzh')
  if (k1) {
    try {
      const mod = (await localPdbModules[k1]()) as { default?: unknown }
      igg1Hzh = parseBackboneV1(mod?.default ?? mod, '1HZH')
    } catch {
      igg1Hzh = null
    }
  }
  const k2 = findKey('7knb')
  if (k2) {
    try {
      const mod = (await localPdbModules[k2]()) as { default?: unknown }
      rbd7Knb = parseBackboneV1(mod?.default ?? mod, '7KNB')
    } catch {
      rbd7Knb = null
    }
  }

  return {
    igg1Hzh,
    rbd7Knb,
    isRealPdb: Boolean(igg1Hzh && rbd7Knb),
  }
}
