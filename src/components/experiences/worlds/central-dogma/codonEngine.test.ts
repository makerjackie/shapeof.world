import { describe, expect, it } from 'vitest'
import {
  AMINO_ACIDS,
  HBB_NONSENSE_DNA,
  HBB_SICKLE_DNA,
  HBB_SILENT_DNA,
  HBB_WILD_TYPE_DNA,
  STANDARD_GENETIC_CODE,
  compareToReference,
  complementDnaBase,
  dnaAtMutatedIndex,
  sanitizeDnaSequence,
  templateStrandFromCoding,
  transcribeCodingToMrna,
  transcribeTemplateToMrna,
  translateCodingDna,
} from './codonEngine'
import { readUrlState, writeUrlState } from './kinetics'

describe('codonEngine genetics integrity', () => {
  it('defines all 64 RNA codons mapping to known amino acids or Stop', () => {
    const keys = Object.keys(STANDARD_GENETIC_CODE)
    expect(keys.length).toBe(64)
    for (const codon of keys) {
      expect(codon).toMatch(/^[AUCG]{3}$/)
      const aa = STANDARD_GENETIC_CODE[codon]
      expect(AMINO_ACIDS[aa]).toBeDefined()
    }
    expect(STANDARD_GENETIC_CODE.AUG).toBe('Met')
    expect(STANDARD_GENETIC_CODE.UAA).toBe('Stop')
    expect(STANDARD_GENETIC_CODE.UAG).toBe('Stop')
    expect(STANDARD_GENETIC_CODE.UGA).toBe('Stop')
  })

  it('computes antiparallel base pairing and transcription consistently', () => {
    expect(complementDnaBase('A')).toBe('T')
    expect(complementDnaBase('T')).toBe('A')
    expect(complementDnaBase('C')).toBe('G')
    expect(complementDnaBase('G')).toBe('C')

    const template = templateStrandFromCoding('ATGGTG')
    expect(template).toBe('TACCAC')
    expect(transcribeTemplateToMrna(template)).toBe('AUGGUG')
    expect(transcribeCodingToMrna('ATGGTG')).toBe('AUGGUG')
  })

  it('sanitizes mixed input and RNA U into clean DNA', () => {
    expect(sanitizeDnaSequence('aug-123 cgt!')).toBe('ATGCGT')
  })

  it('translates HBB wild-type peptide correctly (Met-Val-His-Leu-Thr-Pro-Glu-Glu-Lys-Ser)', () => {
    const wt = translateCodingDna(HBB_WILD_TYPE_DNA)
    expect(wt.codons.length).toBe(10)
    expect(wt.chain.map(c => c.amino3)).toEqual([
      'Met', 'Val', 'His', 'Leu', 'Thr', 'Pro', 'Glu', 'Glu', 'Lys', 'Ser',
    ])
    expect(wt.codons[6].dnaCodon).toBe('GAG')
    expect(wt.codons[6].mrnaCodon).toBe('GAG')
    expect(wt.codons[6].hgvsPos).toBe(7)
    expect(wt.hasPrematureStop).toBe(false)
  })

  it('detects sickle-cell HBB c.20A>T (GAG -> GTG, Glu -> Val)', () => {
    const mutated = dnaAtMutatedIndex(HBB_WILD_TYPE_DNA, 19, 'T')
    expect(mutated).toBe(HBB_SICKLE_DNA)

    const tr = translateCodingDna(mutated)
    expect(tr.codons[6].dnaCodon).toBe('GTG')
    expect(tr.codons[6].mrnaCodon).toBe('GUG')
    expect(tr.codons[6].amino3).toBe('Val')

    const cmp = compareToReference(mutated, HBB_WILD_TYPE_DNA)
    expect(cmp.kind).toBe('sickle')
    expect(cmp.isSickleCellVariant).toBe(true)
    expect(cmp.changedBaseIndices).toEqual([19])
    expect(cmp.changedCodonIndices).toEqual([6])
  })

  it('classifies silent, nonsense, and frameshift mutations accurately', () => {
    const silent = compareToReference(HBB_SILENT_DNA)
    expect(silent.kind).toBe('silent')
    expect(silent.changedCodonIndices).toEqual([])

    const nonsense = compareToReference(HBB_NONSENSE_DNA)
    expect(nonsense.kind).toBe('nonsense')
    const nsTr = translateCodingDna(HBB_NONSENSE_DNA)
    expect(nsTr.hasPrematureStop).toBe(true)
    expect(nsTr.chain.length).toBe(6)

    const frameshift = compareToReference(HBB_WILD_TYPE_DNA.slice(1))
    expect(frameshift.kind).toBe('frameshift')
  })

  it('round-trips URL share state cleanly', () => {
    const state = { stage: 'mutation' as const, dna: HBB_SICKLE_DNA, speed: 'slow' as const, jitter: true }
    const query = writeUrlState(state)
    expect(query).toContain('stage=mutation')
    expect(query).toContain(`dna=${HBB_SICKLE_DNA}`)
    expect(query).toContain('speed=slow')
    expect(query).toContain('jitter=1')
    expect(readUrlState(query)).toEqual(state)
  })
})
