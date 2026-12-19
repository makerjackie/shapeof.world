/**
 * The inward molecular assets (built offline by tools/build-inward.mjs from PDB 1KX5 and 1BNA,
 * CC0). Loaded lazily: the nucleus visual starts the fetch about three decades before the
 * first nucleosome can be resolved, so the first open of the world does not pay for them.
 */
import binUrl from '../../assets/inward/nucleosome.bin?url'
import metaUrl from '../../assets/inward/nucleosome.json?url'

export interface EndFrame {
  seq: number
  /** Origin (nm) and rotation (rows) of the end base pair's helix frame in the nucleosome frame. */
  origin: [number, number, number]
  R: [[number, number, number], [number, number, number], [number, number, number]]
  /** +1 when the frame's z axis points out of the particle along the DNA, −1 when it points in. */
  outward: number
}

export interface NucleosomeMeta {
  atoms: number
  residues: number
  home: { index: number; p: [number, number, number]; up: [number, number, number] }
  ends: [EndFrame, EndFrame]
  rise: number
  twistRad: number
  /** Base-pair templates: atoms as [x, y, z (nm), element, group] in a helix frame (z = axis). */
  templates: { bp: string; atoms: [number, number, number, number, number][] }[]
  resPart: number[]
}

export interface NucleosomeAsset {
  meta: NucleosomeMeta
  /** Atom positions (nm), xyz interleaved. */
  pos: Float32Array
  element: Uint8Array
  group: Uint8Array
  residue: Uint16Array
}

/** Parse the binary layout written by tools/build-inward.mjs. */
export function parseNucleosome(bin: ArrayBuffer, meta: NucleosomeMeta): NucleosomeAsset {
  const n = meta.atoms
  const dv = new DataView(bin)
  const pos = new Float32Array(n * 3)
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) pos[i * 3 + k] = dv.getInt16((k * n + i) * 2, true) / 1000
  let o = 6 * n
  const element = new Uint8Array(bin.slice(o, o + n))
  o += n
  const group = new Uint8Array(bin.slice(o, o + n))
  o += n
  const residue = new Uint16Array(n)
  for (let i = 0; i < n; i++) residue[i] = dv.getUint16(o + i * 2, true)
  return { meta, pos, element, group, residue }
}

let pending: Promise<NucleosomeAsset> | null = null
let ready: NucleosomeAsset | null = null

export function loadNucleosome(): Promise<NucleosomeAsset> {
  pending ??= Promise.all([fetch(binUrl).then((r) => r.arrayBuffer()), fetch(metaUrl).then((r) => r.json() as Promise<NucleosomeMeta>)]).then(([b, m]) => (ready = parseNucleosome(b, m)))
  return pending
}

/** The asset if it has arrived (visuals poll this from their per-frame update). */
export function nucleosomeNow(): NucleosomeAsset | null {
  return ready
}
