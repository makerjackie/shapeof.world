export type DnaBase = 'A' | 'T' | 'C' | 'G'
export type RnaBase = 'A' | 'U' | 'C' | 'G'

export type AminoChemistry = 'hydrophobic' | 'polar' | 'acidic' | 'basic' | 'special' | 'stop'

export type AminoAcidInfo = {
  code3: string
  code1: string
  nameZh: string
  nameEn: string
  chemistry: AminoChemistry
  color: string
  /** Relative Kyte-Doolittle hydropathy index (for hydrophobic patch readout). */
  hydropathy: number
}

export const AMINO_ACIDS: Record<string, AminoAcidInfo> = {
  Met: { code3: 'Met', code1: 'M', nameZh: '甲硫氨酸', nameEn: 'Methionine', chemistry: 'hydrophobic', color: '#d9a468', hydropathy: 1.9 },
  Val: { code3: 'Val', code1: 'V', nameZh: '缬氨酸', nameEn: 'Valine', chemistry: 'hydrophobic', color: '#e8a848', hydropathy: 4.2 },
  His: { code3: 'His', code1: 'H', nameZh: '组氨酸', nameEn: 'Histidine', chemistry: 'basic', color: '#6b9ec2', hydropathy: -3.2 },
  Leu: { code3: 'Leu', code1: 'L', nameZh: '亮氨酸', nameEn: 'Leucine', chemistry: 'hydrophobic', color: '#c89b62', hydropathy: 3.8 },
  Thr: { code3: 'Thr', code1: 'T', nameZh: '苏氨酸', nameEn: 'Threonine', chemistry: 'polar', color: '#68b4aa', hydropathy: -0.7 },
  Pro: { code3: 'Pro', code1: 'P', nameZh: '脯氨酸', nameEn: 'Proline', chemistry: 'special', color: '#a89f91', hydropathy: -1.6 },
  Glu: { code3: 'Glu', code1: 'E', nameZh: '谷氨酸', nameEn: 'Glutamic acid', chemistry: 'acidic', color: '#d66b63', hydropathy: -3.5 },
  Lys: { code3: 'Lys', code1: 'K', nameZh: '赖氨酸', nameEn: 'Lysine', chemistry: 'basic', color: '#5c93c4', hydropathy: -3.9 },
  Ala: { code3: 'Ala', code1: 'A', nameZh: '丙氨酸', nameEn: 'Alanine', chemistry: 'hydrophobic', color: '#bfa074', hydropathy: 1.8 },
  Ser: { code3: 'Ser', code1: 'S', nameZh: '丝氨酸', nameEn: 'Serine', chemistry: 'polar', color: '#72b8b0', hydropathy: -0.8 },
  Asp: { code3: 'Asp', code1: 'D', nameZh: '天冬氨酸', nameEn: 'Aspartic acid', chemistry: 'acidic', color: '#cf645c', hydropathy: -3.5 },
  Asn: { code3: 'Asn', code1: 'N', nameZh: '天冬酰胺', nameEn: 'Asparagine', chemistry: 'polar', color: '#6aaea8', hydropathy: -3.5 },
  Gln: { code3: 'Gln', code1: 'Q', nameZh: '谷氨酰胺', nameEn: 'Glutamine', chemistry: 'polar', color: '#5da6a0', hydropathy: -3.5 },
  Arg: { code3: 'Arg', code1: 'R', nameZh: '精氨酸', nameEn: 'Arginine', chemistry: 'basic', color: '#4d87ba', hydropathy: -4.5 },
  Gly: { code3: 'Gly', code1: 'G', nameZh: '甘氨酸', nameEn: 'Glycine', chemistry: 'special', color: '#b4afa4', hydropathy: -0.4 },
  Ile: { code3: 'Ile', code1: 'I', nameZh: '异亮氨酸', nameEn: 'Isoleucine', chemistry: 'hydrophobic', color: '#d49d56', hydropathy: 4.5 },
  Phe: { code3: 'Phe', code1: 'F', nameZh: '苯丙氨酸', nameEn: 'Phenylalanine', chemistry: 'hydrophobic', color: '#c48f5a', hydropathy: 2.8 },
  Trp: { code3: 'Trp', code1: 'W', nameZh: '色氨酸', nameEn: 'Tryptophan', chemistry: 'hydrophobic', color: '#b88558', hydropathy: -0.9 },
  Tyr: { code3: 'Tyr', code1: 'Y', nameZh: '酪氨酸', nameEn: 'Tyrosine', chemistry: 'polar', color: '#77ada8', hydropathy: -1.3 },
  Cys: { code3: 'Cys', code1: 'C', nameZh: '半胱氨酸', nameEn: 'Cysteine', chemistry: 'special', color: '#c2b97e', hydropathy: 2.5 },
  Stop: { code3: 'Stop', code1: '*', nameZh: '终止', nameEn: 'Stop', chemistry: 'stop', color: '#c85a53', hydropathy: 0 },
}

export const STANDARD_GENETIC_CODE: Record<string, string> = {
  UUU: 'Phe', UUC: 'Phe', UUA: 'Leu', UUG: 'Leu',
  CUU: 'Leu', CUC: 'Leu', CUA: 'Leu', CUG: 'Leu',
  AUU: 'Ile', AUC: 'Ile', AUA: 'Ile', AUG: 'Met',
  GUU: 'Val', GUC: 'Val', GUA: 'Val', GUG: 'Val',
  UCU: 'Ser', UCC: 'Ser', UCA: 'Ser', UCG: 'Ser',
  CCU: 'Pro', CCC: 'Pro', CCA: 'Pro', CCG: 'Pro',
  ACU: 'Thr', ACC: 'Thr', ACA: 'Thr', ACG: 'Thr',
  GCU: 'Ala', GCC: 'Ala', GCA: 'Ala', GCG: 'Ala',
  UAU: 'Tyr', UAC: 'Tyr', UAA: 'Stop', UAG: 'Stop',
  CAU: 'His', CAC: 'His', CAA: 'Gln', CAG: 'Gln',
  AAU: 'Asn', AAC: 'Asn', AAA: 'Lys', AAG: 'Lys',
  GAU: 'Asp', GAC: 'Asp', GAA: 'Glu', GAG: 'Glu',
  UGU: 'Cys', UGC: 'Cys', UGA: 'Stop', UGG: 'Trp',
  CGU: 'Arg', CGC: 'Arg', CGA: 'Arg', CGG: 'Arg',
  AGU: 'Ser', AGC: 'Ser', AGA: 'Arg', AGG: 'Arg',
  GGU: 'Gly', GGC: 'Gly', GGA: 'Gly', GGG: 'Gly',
}

/**
 * HBB (human beta-globin) first 10 codons, coding (non-template) strand 5' -> 3'.
 * Initiator Met (HGVS codon 1, p.Glu7Val) is cleaved in mature Hb beta chain,
 * making GAG (Glu) mature residue #6 (classic p.Glu6Val; c.20A>T).
 */
export const HBB_WILD_TYPE_DNA = 'ATGGTGCACCTGACTCCTGAGGAGAAGTCT'
export const HBB_SICKLE_DNA = 'ATGGTGCACCTGACTCCTGTGGAGAAGTCT'
export const HBB_SILENT_DNA = 'ATGGTGCACCTGACTCCTGAAGAGAAGTCT'
export const HBB_NONSENSE_DNA = 'ATGGTGCACCTGACTCCTTAGGAGAAGTCT'

export const HBB_MUTATION_INDEX = 19 // 0-based nucleotide index of c.20A>T (codon 7: GAG -> GTG; mature Glu6Val)
export const MAX_SEQUENCE_LENGTH = 60

export type SequencePresetId = 'hbb-wt' | 'hbb-sickle' | 'hbb-silent' | 'hbb-nonsense' | 'custom'

export const SEQUENCE_PRESETS: Array<{
  id: Exclude<SequencePresetId, 'custom'>
  dna: string
  labelZh: string
  labelEn: string
  summaryZh: string
  summaryEn: string
}> = [
  {
    id: 'hbb-wt',
    dna: HBB_WILD_TYPE_DNA,
    labelZh: '正常血红蛋白 (HbA)',
    labelEn: 'Wild-type HBB (HbA)',
    summaryZh: 'GAG → 谷氨酸 Glu（亲水，可溶）',
    summaryEn: 'GAG -> Glu (hydrophilic, soluble)',
  },
  {
    id: 'hbb-sickle',
    dna: HBB_SICKLE_DNA,
    labelZh: '镰状突变 (HbS)',
    labelEn: 'Sickle mutation (HbS)',
    summaryZh: 'c.20A>T：GAG → GTG，Glu → Val（疏水粘连）',
    summaryEn: 'c.20A>T: GAG -> GTG, Glu -> Val (hydrophobic patch)',
  },
  {
    id: 'hbb-silent',
    dna: HBB_SILENT_DNA,
    labelZh: '同义突变',
    labelEn: 'Silent mutation',
    summaryZh: 'GAG → GAA，仍编码谷氨酸 Glu',
    summaryEn: 'GAG -> GAA, still encodes Glu',
  },
  {
    id: 'hbb-nonsense',
    dna: HBB_NONSENSE_DNA,
    labelZh: '无义突变',
    labelEn: 'Nonsense mutation',
    summaryZh: 'GAG → TAG，产生 UAG 提前终止',
    summaryEn: 'GAG -> TAG, creates premature UAG stop',
  },
]

export function sanitizeDnaSequence(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/U/g, 'T')
    .replace(/[^ATCG]/g, '')
    .slice(0, MAX_SEQUENCE_LENGTH)
}

export function complementDnaBase(base: DnaBase): DnaBase {
  if (base === 'A') return 'T'
  if (base === 'T') return 'A'
  if (base === 'C') return 'G'
  return 'C'
}

/** Given coding strand 5'->3', return antiparallel template strand aligned 3'->5'. */
export function templateStrandFromCoding(coding5to3: string): string {
  const clean = sanitizeDnaSequence(coding5to3)
  let out = ''
  for (let i = 0; i < clean.length; i += 1) {
    out += complementDnaBase(clean[i] as DnaBase)
  }
  return out
}

/** Transcribe from template strand (3'->5') into mRNA (5'->3'). */
export function transcribeTemplateToMrna(template3to5: string): string {
  const clean = sanitizeDnaSequence(template3to5)
  let out = ''
  for (let i = 0; i < clean.length; i += 1) {
    const b = clean[i] as DnaBase
    if (b === 'A') out += 'U'
    else if (b === 'T') out += 'A'
    else if (b === 'C') out += 'G'
    else out += 'C'
  }
  return out
}

/** Transcribe coding strand (5'->3') via its template complement (equals T->U). */
export function transcribeCodingToMrna(coding5to3: string): string {
  return transcribeTemplateToMrna(templateStrandFromCoding(coding5to3))
}

export function cycleDnaBase(base: DnaBase): DnaBase {
  if (base === 'A') return 'T'
  if (base === 'T') return 'G'
  if (base === 'G') return 'C'
  return 'A'
}

export type CodonTranslation = {
  /** 0-based codon index in reading frame. */
  index: number
  /** 1-based HGVS protein position (including initiator Met at 1; mature Glu6/Val6 is hgvsPos 7). */
  hgvsPos: number
  dnaCodon: string
  templateCodon: string
  mrnaCodon: string
  amino3: string
  info: AminoAcidInfo
  isStop: boolean
  isTruncatedAfterStop: boolean
}

export type TranslationResult = {
  codingDna: string
  templateDna: string
  mrna: string
  codons: CodonTranslation[]
  chain: CodonTranslation[]
  hasPrematureStop: boolean
  trailingIncompleteBases: number
}

export function translateCodingDna(rawDna: string): TranslationResult {
  const codingDna = sanitizeDnaSequence(rawDna)
  const templateDna = templateStrandFromCoding(codingDna)
  const mrna = transcribeTemplateToMrna(templateDna)
  const codonCount = Math.floor(mrna.length / 3)
  const trailingIncompleteBases = mrna.length % 3

  const codons: CodonTranslation[] = []
  const chain: CodonTranslation[] = []
  let stopped = false

  for (let i = 0; i < codonCount; i += 1) {
    const start = i * 3
    const dnaCodon = codingDna.slice(start, start + 3)
    const templateCodon = templateDna.slice(start, start + 3)
    const mrnaCodon = mrna.slice(start, start + 3)
    const amino3 = STANDARD_GENETIC_CODE[mrnaCodon] ?? 'Stop'
    const info = AMINO_ACIDS[amino3] ?? AMINO_ACIDS.Stop
    const isStop = amino3 === 'Stop'
    const entry: CodonTranslation = {
      index: i,
      hgvsPos: i + 1,
      dnaCodon,
      templateCodon,
      mrnaCodon,
      amino3,
      info,
      isStop,
      isTruncatedAfterStop: stopped,
    }
    codons.push(entry)
    if (!stopped) {
      if (isStop) stopped = true
      else chain.push(entry)
    }
  }

  return {
    codingDna,
    templateDna,
    mrna,
    codons,
    chain,
    hasPrematureStop: stopped && codons.findIndex(c => c.isStop) < codons.length - 1,
    trailingIncompleteBases,
  }
}

export type MutationKind =
  | 'none'
  | 'sickle'
  | 'silent'
  | 'missense'
  | 'nonsense'
  | 'frameshift'

export type MutationComparison = {
  kind: MutationKind
  changedBaseIndices: number[]
  changedCodonIndices: number[]
  isSickleCellVariant: boolean
  labelZh: string
  labelEn: string
  detailZh: string
  detailEn: string
}

export function detectPresetId(dna: string): SequencePresetId {
  const clean = sanitizeDnaSequence(dna)
  const hit = SEQUENCE_PRESETS.find(p => p.dna === clean)
  return hit ? hit.id : 'custom'
}

export function compareToReference(currentDna: string, refDna: string = HBB_WILD_TYPE_DNA): MutationComparison {
  const cur = translateCodingDna(currentDna)
  const ref = translateCodingDna(refDna)

  const changedBaseIndices: number[] = []
  const maxLen = Math.max(cur.codingDna.length, ref.codingDna.length)
  for (let i = 0; i < maxLen; i += 1) {
    if (cur.codingDna[i] !== ref.codingDna[i]) changedBaseIndices.push(i)
  }

  if (changedBaseIndices.length === 0) {
    return {
      kind: 'none',
      changedBaseIndices,
      changedCodonIndices: [],
      isSickleCellVariant: false,
      labelZh: '野生型序列',
      labelEn: 'Wild-type reference',
      detailZh: '与正常 HBB 参考片段一致（第 6 个成熟残基为亲水谷氨酸 Glu）。',
      detailEn: 'Matches the normal HBB reference fragment (mature residue 6 is hydrophilic Glu).',
    }
  }

  if (cur.codingDna.length !== ref.codingDna.length && Math.abs(cur.codingDna.length - ref.codingDna.length) % 3 !== 0) {
    const changedCodonIndices: number[] = []
    for (let i = 0; i < Math.max(cur.codons.length, ref.codons.length); i += 1) {
      if (cur.codons[i]?.amino3 !== ref.codons[i]?.amino3) changedCodonIndices.push(i)
    }
    return {
      kind: 'frameshift',
      changedBaseIndices,
      changedCodonIndices,
      isSickleCellVariant: false,
      labelZh: '移码突变',
      labelEn: 'Frameshift mutation',
      detailZh: '增删非 3 倍数碱基，下游所有密码子读框错位。',
      detailEn: 'Non-multiple-of-3 length change shifts every downstream reading frame.',
    }
  }

  const changedCodonIndices: number[] = []
  let becameStop = false
  for (let i = 0; i < Math.max(cur.codons.length, ref.codons.length); i += 1) {
    if (cur.codons[i]?.amino3 !== ref.codons[i]?.amino3) {
      changedCodonIndices.push(i)
      if (cur.codons[i]?.isStop && !ref.codons[i]?.isStop) becameStop = true
    }
  }

  const codon6 = cur.codons[6]
  const refCodon6 = ref.codons[6]
  const isSickleCellVariant = Boolean(
    codon6 && refCodon6 && refCodon6.dnaCodon === 'GAG' && codon6.dnaCodon === 'GTG' && codon6.amino3 === 'Val',
  )

  if (isSickleCellVariant && changedCodonIndices.length === 1) {
    return {
      kind: 'sickle',
      changedBaseIndices,
      changedCodonIndices,
      isSickleCellVariant: true,
      labelZh: '错义突变 · 镰状细胞贫血',
      labelEn: 'Missense · Sickle-cell variant',
      detailZh: 'c.20A>T（GAG→GTG）：Glu 变为疏水 Val（成熟链 p.Glu6Val / HGVS p.Glu7Val），脱氧状态下疏水斑块粘连成纤维。',
      detailEn: 'c.20A>T (GAG->GTG): hydrophilic Glu becomes hydrophobic Val (mature p.Glu6Val / HGVS p.Glu7Val), driving deoxy-HbS fiber polymerization.',
    }
  }

  if (becameStop) {
    return {
      kind: 'nonsense',
      changedBaseIndices,
      changedCodonIndices,
      isSickleCellVariant: false,
      labelZh: '无义突变 · 提前终止',
      labelEn: 'Nonsense · Premature stop',
      detailZh: '突变引入终止密码子，肽链提前截断。',
      detailEn: 'Introduces a stop codon, truncating the polypeptide prematurely.',
    }
  }

  if (changedCodonIndices.length === 0) {
    return {
      kind: 'silent',
      changedBaseIndices,
      changedCodonIndices,
      isSickleCellVariant: false,
      labelZh: '同义突变 · 氨基酸不变',
      labelEn: 'Silent · Synonymous',
      detailZh: '密码子简并性缓冲了碱基替换，翻译出的氨基酸序列未变。',
      detailEn: 'Genetic-code degeneracy absorbs the substitution; amino acid sequence is unchanged.',
    }
  }

  const firstIdx = changedCodonIndices[0]
  const fromA = ref.codons[firstIdx]?.amino3 ?? '—'
  const toA = cur.codons[firstIdx]?.amino3 ?? '—'
  return {
    kind: 'missense',
    changedBaseIndices,
    changedCodonIndices,
    isSickleCellVariant,
    labelZh: `错义突变 · ${fromA} → ${toA}`,
    labelEn: `Missense · ${fromA} -> ${toA}`,
    detailZh: `共有 ${changedCodonIndices.length} 个密码子改变所编码的氨基酸，可能影响折叠或表面性质。`,
    detailEn: `${changedCodonIndices.length} codon(s) altered the encoded amino acid, potentially affecting folding or surface chemistry.`,
  }
}

export function dnaAtMutatedIndex(dna: string, index: number, nextBase: DnaBase): string {
  const clean = sanitizeDnaSequence(dna)
  if (index < 0 || index >= clean.length) return clean
  return clean.slice(0, index) + nextBase + clean.slice(index + 1)
}
