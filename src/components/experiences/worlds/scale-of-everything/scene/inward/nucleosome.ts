/**
 * One nucleosome (PDB 1KX5) at four levels of detail, nested so that each level grows out of
 * its parent without a pop: an element of level L sits, at morph t = 0, exactly on its parent
 * element (same centre, same radius, same colour), and moves to its own place as t → 1.
 *
 *   L0 sprite    1 soft sphere (the whole particle, its average colour)
 *   L1 parts     82 spheres: DNA every 2 bp (r 1.05 nm) and one blob per histone chain
 *   L2 residues  1268 beads (radius from each residue's radius of gyration)
 *   L3 atoms     13 607 heavy atoms at their van der Waals radii (Bondi 1964)
 *
 * Linker DNA uses two base-pair templates from 1BNA: one sphere per bp (r 1.0 nm), then its
 * 41 atoms. Colours follow the Goodsell convention used by RCSB PDB-101 (one flat, warm colour
 * per kind of molecule); they are a convention, not the colour of molecules (which have none at
 * this size). Everything here is in nm, in the nucleosome's frame (x superhelix axis, z dyad).
 */
import type { NucleosomeAsset } from './assets'

/** Bondi (1964) van der Waals radii, nm: C, N, O, P, S. */
export const VDW_NM = [0.17, 0.155, 0.152, 0.18, 0.18]
// One flat colour per molecule (Goodsell): no per-element shade, which speckled each chain into beads.
const ELEMENT_SHADE = [1.0, 1.0, 1.0, 1.0, 1.0]

const srgb = (hex: number): [number, number, number] =>
  [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]

/** Group colours: DNA backbone, DNA bases, H3, H4, H2A, H2B (sRGB hex → linear). The backbone is
 * ochre and the bases pale cream (Goodsell's DNA), so the two grooves of the helix read at a glance. */
export const GROUP_COLOURS = [0xc99466, 0xeee2c8, 0xc79a8a, 0xb38a7e, 0xcfa894, 0xbc9a8f].map(srgb)
/** Nucleoplasm behind the chromatin: a warm mid tone (the world's warmth; not a black "space"). */
export const NUCLEOPLASM = srgb(0x5b4036)

/** Atoms closer than this to HOME are drawn by the carbon node below s = −8 (soft electron density). */
export const LOCAL_RADIUS_NM = 2.0
export const SPRITE_RADIUS_NM = 4.8
export const LINKER_BP_RADIUS_NM = 1.0

/** Texels per element in the template texture. */
export const TEXELS = 4

export interface Templates {
  /** Elements × 16 floats: [pos.xyz, r], [parentPos.xyz, parentR], [rgb, flags], [parentRgb, 0]. */
  data: Float32Array
  count: number
  base: { sprite: number; parts: number; residues: number; atoms: number; linkSphere: number; linkAtoms: number }
  n: { sprite: number; parts: number; residues: number; atoms: number; linkSphere: number; linkAtoms: number }
  /** Average colour of the whole particle (the sprite). */
  average: [number, number, number]
}

interface El {
  p: [number, number, number]
  r: number
  c: [number, number, number]
  parent: number
  flags: number
}

export function buildTemplates(a: NucleosomeAsset): Templates {
  const N = a.meta.atoms
  const R = a.meta.residues
  const home = a.meta.home.p
  // Atom colours.
  const atomCol = (i: number): [number, number, number] => {
    const g = GROUP_COLOURS[a.group[i]]
    const s = ELEMENT_SHADE[a.element[i]]
    return [g[0] * s, g[1] * s, g[2] * s]
  }
  // Residue beads.
  const rs = Array.from({ length: R }, () => ({ s: [0, 0, 0], s2: 0, n: 0, c: [0, 0, 0] }))
  for (let i = 0; i < N; i++) {
    const r = rs[a.residue[i]]
    const c = atomCol(i)
    for (let k = 0; k < 3; k++) {
      r.s[k] += a.pos[i * 3 + k]
      r.c[k] += c[k]
    }
    r.n++
  }
  const resCentre = rs.map((r) => r.s.map((v) => v / r.n) as [number, number, number])
  for (let i = 0; i < N; i++) {
    const c = resCentre[a.residue[i]]
    const d2 = (a.pos[i * 3] - c[0]) ** 2 + (a.pos[i * 3 + 1] - c[1]) ** 2 + (a.pos[i * 3 + 2] - c[2]) ** 2
    rs[a.residue[i]].s2 += d2
  }
  const resRadius = rs.map((r) => Math.max(0.3, Math.sqrt((5 / 3) * (r.s2 / r.n)) + 0.15))
  const resColour = rs.map((r) => r.c.map((v) => v / r.n) as [number, number, number])
  // Parts.
  const P = 82
  const ps = Array.from({ length: P }, () => ({ s: [0, 0, 0], n: 0, c: [0, 0, 0], s2: 0 }))
  for (let r = 0; r < R; r++) {
    const p = ps[a.meta.resPart[r]]
    for (let k = 0; k < 3; k++) {
      p.s[k] += resCentre[r][k] * rs[r].n
      p.c[k] += resColour[r][k] * rs[r].n
    }
    p.n += rs[r].n
  }
  const partCentre = ps.map((p) => p.s.map((v) => v / Math.max(1, p.n)) as [number, number, number])
  for (let i = 0; i < N; i++) {
    const pc = partCentre[a.meta.resPart[a.residue[i]]]
    ps[a.meta.resPart[a.residue[i]]].s2 += (a.pos[i * 3] - pc[0]) ** 2 + (a.pos[i * 3 + 1] - pc[1]) ** 2 + (a.pos[i * 3 + 2] - pc[2]) ** 2
  }
  const partRadius = ps.map((p, i) => (i < 74 ? 1.05 : Math.sqrt((5 / 3) * (p.s2 / Math.max(1, p.n))) + 0.1))
  const partColour = ps.map((p) => p.c.map((v) => v / Math.max(1, p.n)) as [number, number, number])
  // Sprite: centroid and the atom-count-weighted average colour.
  const all = [0, 0, 0]
  const avg = [0, 0, 0]
  for (let i = 0; i < N; i++) {
    const c = atomCol(i)
    for (let k = 0; k < 3; k++) {
      all[k] += a.pos[i * 3 + k] / N
      avg[k] += c[k] / N
    }
  }

  const els: El[] = []
  const base = { sprite: 0, parts: 1, residues: 1 + P, atoms: 1 + P + R, linkSphere: 1 + P + R + N, linkAtoms: 0 }
  els.push({ p: all as [number, number, number], r: SPRITE_RADIUS_NM, c: avg as [number, number, number], parent: 0, flags: 0 })
  for (let i = 0; i < P; i++) els.push({ p: partCentre[i], r: partRadius[i], c: partColour[i], parent: base.sprite, flags: 0 })
  for (let r = 0; r < R; r++) els.push({ p: resCentre[r], r: resRadius[r], c: resColour[r], parent: base.parts + a.meta.resPart[r], flags: 0 })
  for (let i = 0; i < N; i++) {
    const p: [number, number, number] = [a.pos[i * 3], a.pos[i * 3 + 1], a.pos[i * 3 + 2]]
    const local = Math.hypot(p[0] - home[0], p[1] - home[1], p[2] - home[2]) < LOCAL_RADIUS_NM ? 1 : 0
    els.push({ p, r: VDW_NM[a.element[i]], c: atomCol(i), parent: base.residues + a.residue[i], flags: local })
  }
  // Linker base pairs: a sphere on the helix axis per template, then the template's atoms.
  const tmpl = a.meta.templates
  for (const t of tmpl) {
    const c = [0, 0, 0]
    for (const at of t.atoms) for (let k = 0; k < 3; k++) c[k] += GROUP_COLOURS[at[4]][k] * ELEMENT_SHADE[at[3]] / t.atoms.length
    els.push({ p: [0, 0, 0], r: LINKER_BP_RADIUS_NM, c: c as [number, number, number], parent: -1, flags: 0 })
  }
  base.linkAtoms = els.length
  tmpl.forEach((t, ti) => {
    for (const at of t.atoms) {
      const g = GROUP_COLOURS[at[4]]
      const s = ELEMENT_SHADE[at[3]]
      els.push({ p: [at[0], at[1], at[2]], r: VDW_NM[at[3]], c: [g[0] * s, g[1] * s, g[2] * s], parent: base.linkSphere + ti, flags: 0 })
    }
  })

  const data = new Float32Array(els.length * 16)
  els.forEach((e, i) => {
    const par = e.parent >= 0 ? els[e.parent] : { ...e, r: 0 }
    data.set([e.p[0], e.p[1], e.p[2], e.r, par.p[0], par.p[1], par.p[2], par.r, e.c[0], e.c[1], e.c[2], e.flags, par.c[0], par.c[1], par.c[2], 0], i * 16)
  })
  return {
    data,
    count: els.length,
    base,
    n: { sprite: 1, parts: P, residues: R, atoms: N, linkSphere: 1, linkAtoms: tmpl[0].atoms.length },
    average: avg as [number, number, number],
  }
}

/** Level of detail from a nucleosome's projected radius (CSS px): level and morph t toward it. */
export const LOD = {
  /** sprite → parts morph, parts → residues, residues → atoms (projected radius, css px). */
  parts: [4, 8],
  residues: [25, 50],
  atoms: [120, 240],
} as const

/** Nucleosome sprites fade in over this projected radius (css px): below, the floor's coverage map. */
export const LOD_SPRITE_PX: readonly [number, number] = [2.4, 3.6]

export type Level = 0 | 1 | 2 | 3

export function lodFor(px: number): { level: Level; t: number } {
  const ramp = (r: readonly [number, number]) => Math.min(1, Math.max(0, (px - r[0]) / (r[1] - r[0])))
  if (px >= LOD.atoms[0]) return { level: 3, t: ramp(LOD.atoms) }
  if (px >= LOD.residues[0]) return { level: 2, t: ramp(LOD.residues) }
  if (px >= LOD.parts[0]) return { level: 1, t: ramp(LOD.parts) }
  return { level: 0, t: 1 }
}
