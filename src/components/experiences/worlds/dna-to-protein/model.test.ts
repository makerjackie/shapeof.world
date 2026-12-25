import { describe, expect, it } from 'vitest'
import { chromosome, EXONS, FLANK, GENE } from './chromosome'
import { after, changed, LETTERS, letterAt, LONG, message, names, OPEN, outcome, protein, read, START, THE_ONE, wordAt, type Change } from './gene'

/** The standard genetic code written out by amino acid, on its own, to hold the compact table against. */
const code: Record<string, string> = {
  F: 'TTT TTC', L: 'TTA TTG CTT CTC CTA CTG', I: 'ATT ATC ATA', M: 'ATG', V: 'GTT GTC GTA GTG', S: 'TCT TCC TCA TCG AGT AGC', P: 'CCT CCC CCA CCG', T: 'ACT ACC ACA ACG', A: 'GCT GCC GCA GCG',
  Y: 'TAT TAC', '*': 'TAA TAG TGA', H: 'CAT CAC', Q: 'CAA CAG', N: 'AAT AAC', K: 'AAA AAG', D: 'GAT GAC', E: 'GAA GAG', C: 'TGT TGC', W: 'TGG', R: 'CGT CGC CGA CGG AGA AGG', G: 'GGT GGC GGA GGG',
}
const means = Object.fromEntries(Object.entries(code).flatMap(([a, words]) => words.split(' ').map(w => [w, a])))
/** Human beta-globin, UniProt P68871, with its first methionine. */
const beta = 'MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSDGLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH'

describe('the gene', () => {
  it('reads all sixty-four words as the genetic code does', () => {
    expect(Object.keys(means)).toHaveLength(64)
    for (const [word, amino] of Object.entries(means)) expect(read(word), word).toBe(amino)
  })
  it('makes human beta-globin and stops there', () => {
    expect(protein).toBe(beta); expect(protein).toHaveLength(LONG); expect(read(wordAt(LONG + 1))).toBe('*'); expect(message).toHaveLength(628)
  })
  it('is what is left of the chromosome once the two stretches are cut out', () => {
    const gene = chromosome.slice(FLANK, FLANK + GENE)
    expect(chromosome).toHaveLength(GENE + 2 * FLANK); expect(EXONS.map(([a, b]) => gene.slice(a - 1, b)).join('')).toBe(message)
    // Both stretches begin with GT and end with AG, as nearly all of them do.
    for (let i = 1; i < EXONS.length; i++) { const cut = gene.slice(EXONS[i - 1][1], EXONS[i][0] - 1); expect(cut.slice(0, 2)).toBe('GT'); expect(cut.slice(-2)).toBe('AG') }
  })
})

describe('changing a letter', () => {
  const all: NonNullable<Change>[] = Array.from({ length: OPEN }, (_, at) => LETTERS.filter(l => l !== message[START + at]).map(letter => ({ at, letter }))).flat()
  it('covers every possible change of the first nine words, each checked against the code', () => {
    expect(all).toHaveLength(81); const count: Record<string, number> = {}
    for (const c of all) {
      const n = Math.floor(c.at / 3) + 1, word = [...wordAt(n)].map((l, i) => (n - 1) * 3 + i === c.at ? c.letter : l).join(''), was = beta[n - 1], now = means[word], what = outcome(c)
      expect(changed(n, c)).toBe(word); expect(read(word)).toBe(now); expect(names[now]).toBeTruthy(); count[what] = (count[what] ?? 0) + 1
      if (n === 1) expect(what).toBe('start')
      else if (now === was) expect(what).toBe('same')
      else if (now === '*') expect(what).toBe('stub')
      else if (n === 7 && now === 'V') expect(what).toBe('sickle')
      else if (n === 7 && now === 'K') expect(what).toBe('c')
      else if (n === 7 && now === 'A') expect(what).toBe('makassar')
      else expect(what).toBe('unsure')
      // Every other word stays as it was.
      for (let m = 1; m <= OPEN / 3; m++) if (m !== n) expect(changed(m, c)).toBe(wordAt(m))
    }
    expect(count).toMatchObject({ sickle: 1, c: 1, makassar: 1, start: 9, stub: 3 })
  })
  it('makes the sickle with one tap on the famous letter', () => {
    expect(letterAt(THE_ONE, null)).toBe('A'); const letter = after('A'); expect(letter).toBe('T')
    expect(wordAt(7)).toBe('GAG'); expect(changed(7, { at: THE_ONE, letter })).toBe('GTG'); expect(outcome({ at: THE_ONE, letter })).toBe('sickle')
  })
  it('comes back to the letter it started from after four taps, and then nothing is changed', () => {
    for (const l of LETTERS) expect(after(after(after(after(l))))).toBe(l)
    expect(outcome(null)).toBe('none'); expect(outcome({ at: THE_ONE, letter: 'A' })).toBe('none')
  })
})
