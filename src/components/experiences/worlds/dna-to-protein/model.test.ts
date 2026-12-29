import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { chromosome, EXONS, FLANK, GENE } from './chromosome'
import { FILM, madeAt, placeAt, sceneAt, scenes, wroteAt } from './film'
import { after, changed, LETTERS, letterAt, LONG, message, names, OPEN, outcome, protein, read, SICKLE, START, THE_ONE, wordAt, type Change } from './gene'
import { readPlace, savePlace } from './place'
import { loose, outcomes, shot, swap } from './words'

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

describe('the shot from the letter to the fibre', () => {
  const seconds = Array.from({ length: FILM * 20 + 1 }, (_, i) => i / 20)
  it('only ever goes forward, from the letter to the fibre', () => {
    for (const f of [placeAt, wroteAt, madeAt]) seconds.forEach((t, i) => { if (i) expect(f(t)).toBeGreaterThanOrEqual(f(seconds[i - 1]) - 1e-9) })
    expect(placeAt(0)).toBe(0); expect(placeAt(FILM)).toBe(3.7); expect([...new Set(seconds.map(sceneAt))]).toEqual([...scenes])
  })
  it('shows the exchanged letter being copied and the changed amino acid being joined while the page speaks of it', () => {
    const copied = seconds.find(t => wroteAt(t) >= START + THE_ONE + 1)!, joined = seconds.find(t => madeAt(t) >= THE_ONE / 3 + 1)!
    expect(sceneAt(copied)).toBe('copy'); expect(sceneAt(joined)).toBe('read')
    // The copy is let go only after the letter is in it, and the ribosome waits until the copy has arrived.
    expect(placeAt(copied)).toBeLessThan(1.04); expect(madeAt(seconds.find(t => placeAt(t) >= 1.95)!)).toBeLessThan(5)
  })
})

describe('links', () => {
  const open = (link: string, still = false) => readPlace(decodeShareState(link), still)
  it('bring back what was on the page', () => {
    for (const link of ['step:swap', 'step:swap,new:1', 'step:make,film:12.5', `step:make,film:${FILM}`, `step:make,film:${FILM},plain:1`, 'step:blood', 'step:blood,oxygen:0.3', 'step:one', 'step:one,copies:2', 'step:malaria', 'step:malaria,copies:1', 'step:free', 'step:free,at:3,to:T'])
      expect(encodeShareState(savePlace(open(link))), link).toBe(link)
    expect(savePlace(open(''))).toEqual({})
  })
  it('of the first version still open at the same thing', () => {
    expect(open('mode:letters').step).toBe('swap'); expect(open('mode:letters,letter:900').step).toBe('swap')
    expect(open('mode:copy')).toMatchObject({ step: 'make', run: false }); expect(sceneAt(open('mode:copy').film)).toBe('copy'); expect(sceneAt(open('mode:make,real:1').film)).toBe('read')
    expect(open('mode:change,at:19,to:T')).toMatchObject({ step: 'free', change: SICKLE }); expect(open('mode:change')).toMatchObject({ step: 'free', change: null })
    expect(open('mode:blood')).toMatchObject({ step: 'blood', copies: 2, oxygen: 0.3, change: SICKLE }); expect(open('mode:blood,copies:1')).toMatchObject({ step: 'one', copies: 1 })
    expect(open('mode:blood,copies:1,malaria:1')).toMatchObject({ step: 'malaria', copies: 1, malaria: true }); expect(open('mode:blood,inside:1')).toMatchObject({ step: 'make', film: FILM })
  })
  it('that make no sense lead to the start or to an unchanged gene', () => {
    expect(open('step:nowhere,film:abc').step).toBe('open'); expect(open('step:free,at:19,to:A').change).toBeNull(); expect(open('step:free,at:99,to:X').change).toBeNull()
  })
  it('start the shot only for those who like things to move', () => { expect(open('step:make').run).toBe(true); expect(open('step:make', true).run).toBe(false) })
})

describe('the words', () => {
  it('name what the letter does only together with the oxygen that is gone', () => {
    for (const s of [swap.before, swap.after, swap.back]) expect(s.text).toContain('交出氧气')
    expect(shot.fibre.text).toContain('没带氧'); expect(shot.read.text).toContain('GUG'); expect(read('GTG')).toBe('V'); expect(names.V).toBe('缬氨酸'); expect(names.E).toBe('谷氨酸')
    expect(outcomes.sickle.text).toContain('第 6 个'); expect(loose.text).not.toContain('黄色')
  })
})
