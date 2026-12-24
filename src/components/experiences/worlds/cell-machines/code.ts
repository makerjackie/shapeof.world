/** The genetic code, and the piece of a real message that this ribosome reads. */
import type { Letter } from './place'

export const LETTERS: Letter[] = ['A', 'U', 'G', 'C']
/** The first 400 words of the message for human KIF5A, the kinesin of nerve cells (NM_004984.4). */
export const message =
  'AUGGCGGAGACCAACAACGAAUGUAGCAUCAAGGUGCUCUGCCGAUUCCGGCCCCUGAACCAGGCUGAGAUUCUGCGGGGAGACAAGUUCAUCCCCAUUUUCCAAGGGGACGACAGCGUCGUUAUUGGGGGGAAGCCAUAUGUUUUUGAC' +
  'CGUGUAUUCCCCCCAAACACGACUCAAGAGCAAGUUUAUCAUGCAUGUGCCAUGCAGAUUGUCAAAGAUGUCCUUGCUGGCUACAAUGGCACCAUUUUUGCUUAUGGACAGACAUCCUCAGGGAAAACACAUACCAUGGAGGGAAAGCUG' +
  'CACGACCCUCAGCUGAUGGGAAUCAUUCCUCGAAUUGCCCGAGACAUCUUCAACCACAUCUACUCCAUGGAUGAGAACCUUGAGUUCCACAUCAAGGUUUCUUACUUUGAAAUUUACCUGGACAAAAUUCGUGACCUUCUGGAUGUGACC' +
  'AAGACAAAUCUGUCCGUGCACGAGGACAAGAACCGGGUGCCAUUUGUCAAGGGUUGUACUGAACGCUUUGUGUCCAGCCCGGAGGAGAUUCUGGAUGUGAUUGAUGAAGGGAAAUCAAAUCGUCAUGUGGCUGUCACCAACAUGAAUGAA' +
  'CACAGCUCUCGGAGCCACAGCAUCUUCCUCAUCAACAUCAAGCAGGAGAACAUGGAAACGGAGCAGAAGCUCAGUGGGAAGCUGUAUCUGGUGGACCUGGCAGGGAGUGAGAAGGUCAGCAAGACUGGAGCAGAGGGAGCCGUGCUGGAC' +
  'GAGGCAAAGAAUAUCAACAAGUCACUGUCAGCUCUGGGCAAUGUGAUCUCCGCACUGGCUGAGGGCACUAAAAGCUAUGUUCCAUAUCGUGACAGCAAAAUGACAAGGAUUCUCCAGGACUCUCUCGGGGGAAACUGCCGGACGACUAUG' +
  'UUCAUCUGUUGCUCACCAUCCAGUUAUAAUGAUGCAGAGACCAAGUCCACCCUGAUGUUUGGGCAGCGGGCAAAGACCAUUAAGAACACUGCCUCAGUAAAUUUGGAGUUGACUGCUGAGCAGUGGAAGAAGAAAUAUGAGAAGGAGAAG' +
  'GAGAAGACAAAGGCCCAGAAGGAGACGAUUGCGAAGCUGGAGGCUGAGCUGAGCCGGUGGCGCAAUGGAGAGAAUGUGCCUGAGACAGAGCGCCUGGCUGGGGAGGAGGCAGCCCUGGGAGCCGAGCUCUGUGAGGAGACCCCUGUGAAU'
const order = 'UCAG', table = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG'
/** Three letters to one amino acid; `*` ends the chain (NCBI table 1). */
export const read = (word: string) => table[order.indexOf(word[0]) * 16 + order.indexOf(word[1]) * 4 + order.indexOf(word[2])] ?? '*'
export const words = message.length / 3
export const wordAt = (n: number) => message.slice((n - 1) * 3, n * 3)
export const names: Record<string, string> = { A: '丙氨酸', R: '精氨酸', N: '天冬酰胺', D: '天冬氨酸', C: '半胱氨酸', Q: '谷氨酰胺', E: '谷氨酸', G: '甘氨酸', H: '组氨酸', I: '异亮氨酸', L: '亮氨酸', K: '赖氨酸', M: '甲硫氨酸', F: '苯丙氨酸', P: '脯氨酸', S: '丝氨酸', T: '苏氨酸', W: '色氨酸', Y: '酪氨酸', V: '缬氨酸', '*': '停' }

/** The word that can be changed: it holds the foot to the road. */
export const WEAK = 280, WEAK_WORD = wordAt(WEAK)
/** Where the foot ends and the neck begins. */
export const HEAD_ENDS = 323, FOLDED = 362
export type Outcome = 'same' | 'ill' | 'unknown' | 'stub'
/** What comes of a changed word 280. Cysteine, histidine and leucine there have each been found in families with SPG10 (UniProt Q12840). */
export function outcome(word: string): Outcome { const made = read(word); return made === read(WEAK_WORD) ? 'same' : made === '*' ? 'stub' : 'CHL'.includes(made) ? 'ill' : 'unknown' }
export const swap = (word: string, at: number, letter: Letter) => word.slice(0, at) + letter + word.slice(at + 1)
/** Amino acids a second in mammalian cells (5.6 in mouse stem cells). */
export const BUILD_RATE = 5.6
