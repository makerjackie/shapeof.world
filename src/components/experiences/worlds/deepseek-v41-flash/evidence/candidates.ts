import type { Lang } from '../contract'

/** Verified one-token suffixes, preserving the two prefixes per language.
 * Vocabulary entries only. The mini model computes scores independently. */
export const candidateTokens: Record<Lang, readonly { id: number; text: string }[]> = {
  zh: [
    { id: 5275, text: '派' }, { id: 4037, text: '皮' },
    { id: 2086, text: '公司' }, { id: 8238, text: '品牌' },
    { id: 303, text: '，' }, { id: 320, text: '。' },
  ],
  en: [
    { id: 36234, text: ' downstream' }, { id: 43661, text: ' upstream' },
    { id: 14531, text: ' branch' }, { id: 1936, text: ' before' },
    { id: 1479, text: ' where' }, { id: 16, text: '.' },
  ],
}
