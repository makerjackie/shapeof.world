/** The gene for the beta chain of human haemoglobin, the genetic code, and what is known about changing one of its first letters. */
export type Letter = 'A' | 'T' | 'G' | 'C'
/** Exchanging a letter goes round in this order, so the first exchange of the famous one is the famous one. */
export const LETTERS: Letter[] = ['A', 'T', 'G', 'C']
/** Messenger RNA of HBB, written with T (NCBI NM_000518.5). */
export const message =
  'ACATTTGCTTCTGACACAACTGTGTTCACTAGCAACCTCAAACAGACACCATGGTGCATCTGACTCCTGAGGAGAAGTCTGCCGTTACTGCCCTGTGGGGCAAGGTGAACGTGGATGAAGTTGGTGGTGAGGCCCTGGGCAGGCTGCTGG' +
  'TGGTCTACCCTTGGACCCAGAGGTTCTTTGAGTCCTTTGGGGATCTGTCCACTCCTGATGCTGTTATGGGCAACCCTAAGGTGAAGGCTCATGGCAAGAAAGTGCTCGGTGCCTTTAGTGATGGCCTGGCTCACCTGGACAACCTCAAGG' +
  'GCACCTTTGCCACACTGAGTGAGCTGCACTGTGACAAGCTGCACGTGGATCCTGAGAACTTCAGGCTCCTGGGCAACGTGCTGGTCTGTGTGCTGGCCCATCACTTTGGCAAAGAATTCACCCCACCAGTGCAGGCTGCCTATCAGAAAG' +
  'TGGTGGCTGGTGTGGCTAATGCCCTGGCCCACAAGTATCACTAAGCTCGCTTTCTTGCTGTCCAATTTCTATTAAAGGTTCCTTTGTTCCCTAAGTCCAACTACTAAACTGGGGGATATTATGAAGGGCCTTGAGCATCTGGATTCTGCC' +
  'TAATAAAAAACATTTATTTTCATTGCAA'
/** Where the first word begins, and how many amino acids follow from it (the stop not counted). */
export const START = 50, LONG = 147
const order = 'TCAG', table = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG'
/** Three letters to one amino acid; `*` ends the chain (NCBI table 1). */
export const read = (word: string) => table[order.indexOf(word[0]) * 16 + order.indexOf(word[1]) * 4 + order.indexOf(word[2])] ?? '?'
/** The word for amino acid `n`, counted from 1 with the first methionine. */
export const wordAt = (n: number) => message.slice(START + (n - 1) * 3, START + n * 3)
export const protein = Array.from({ length: LONG }, (_, i) => read(wordAt(i + 1))).join('')
/** Letters of the gene that can be exchanged, and the one that makes the sickle (from 0). */
export const OPEN = 27, THE_ONE = 19
export type Change = { at: number; letter: Letter } | null
/** The famous exchange: GAG becomes GTG. */
export const SICKLE: Change = { at: THE_ONE, letter: 'T' }
/** Letter `i` of the words, counted from the start, with the change in place. */
export const letterAt = (i: number, change: Change) => (change && change.at === i ? change.letter : message[START + i]) as Letter
export const changed = (n: number, change: Change) => [0, 1, 2].map(k => letterAt((n - 1) * 3 + k, change)).join('')
export const after = (letter: Letter) => LETTERS[(LETTERS.indexOf(letter) + 1) % 4]

/**
 * What comes of it. Only what is known for certain gets a name of its own:
 * same: another word for the same amino acid. start: without its first word the chain is not made. stub: a stop far too
 * early. sickle, c, makassar: the three known exchanges of amino acid 6. unsure: another amino acid, and nothing said.
 */
export type Outcome = 'none' | 'same' | 'start' | 'stub' | 'sickle' | 'c' | 'makassar' | 'unsure'
export function outcome(change: Change): Outcome {
  if (!change || message[START + change.at] === change.letter) return 'none'
  const n = Math.floor(change.at / 3) + 1, was = read(wordAt(n)), now = read(changed(n, change))
  if (now === was) return 'same'
  if (n === 1) return 'start'
  if (now === '*') return 'stub'
  if (n === 7) { if (now === 'V') return 'sickle'; if (now === 'K') return 'c'; if (now === 'A') return 'makassar' }
  return 'unsure'
}
export const names: Record<string, string> = { A: '丙氨酸', R: '精氨酸', N: '天冬酰胺', D: '天冬氨酸', C: '半胱氨酸', Q: '谷氨酰胺', E: '谷氨酸', G: '甘氨酸', H: '组氨酸', I: '异亮氨酸', L: '亮氨酸', K: '赖氨酸', M: '甲硫氨酸', F: '苯丙氨酸', P: '脯氨酸', S: '丝氨酸', T: '苏氨酸', W: '色氨酸', Y: '酪氨酸', V: '缬氨酸', '*': '停' }
/** Amino acids a second in mammalian cells (5.6 in mouse stem cells), letters a second for the machine that writes RNA (about 2 thousand a minute). */
export const BUILD_RATE = 5.6, WRITE_RATE = 33
