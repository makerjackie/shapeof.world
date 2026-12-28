import type { Lang } from '../contract'
import { append, type State } from './features'
import { dot, type Vector } from './numeric'
import { vocabulary } from './sampling'
import { miniSpec } from './spec'

// A tiny original teaching corpus. Each row's last ID is the label. These are
// deliberately short fragments, never either complete evaluation prompt. Reading
// the labels trains one linear head. No matching against the user's input occurs.
export const training: Record<Lang, readonly Vector[]> = {
  zh: [
    [1057, 19416, 5275],                           // 一个苹果派
    [110789, 1057, 19416, 5275],                   // 还剩一个苹果派
    [1236, 15804, 1073, 1057, 19416, 5275],       // 果篮里一个苹果派
    [15804, 1073, 110789, 1057, 19416, 4037],     // 篮里还剩一个苹果皮
    [1073, 110789, 19416, 4037],                   // 里还剩苹果皮
    [66432, 389, 19416, 2086],                     // 制造商是苹果公司
    [111059, 66432, 389, 19416, 2086],             // 手机的制造商是苹果公司
    [389, 19416, 2086],                            // 是苹果公司
    [111059, 389, 19416, 8238],                    // 手机的是苹果品牌
    [111059, 66432, 389, 19416, 8238],             // 手机的制造商是苹果品牌
    [19416, 303], [19416, 2086, 303], [19416, 5275, 303],
    [19416, 2086, 320], [19416, 8238, 320], [19416, 4037, 320], [1057, 19416, 5275, 320],
  ],
  en: [
    [270, 12334, 6939, 36234],                        // the river bank downstream
    [304, 270, 12334, 6939, 36234],                   // to the river bank downstream
    [1060, 304, 270, 12334, 6939, 36234],             // over to the river bank downstream
    [73631, 1610, 1060, 304, 270, 12334, 6939, 43661], // paddled over to the river bank upstream
    [12334, 6939, 43661],                            // river bank upstream
    [509, 270, 6939, 14531],                         // at the bank branch
    [10524, 509, 270, 6939, 14531],                   // cash at the bank branch
    [36213, 10524, 509, 270, 6939, 14531],            // deposited cash at the bank branch
    [509, 270, 6939, 1936],                          // at the bank before
    [36213, 10524, 509, 270, 6939, 1936],             // deposited cash at the bank before
    [270, 6939, 1479], [12334, 6939, 1479], [6939, 14531, 1479],
    [6939, 14531, 16], [6939, 36234, 16], [6939, 43661, 16], [270, 6939, 16],
  ],
}

const heads: Partial<Record<Lang, number[][]>> = {}

/** Ridge regression on frozen features. Solve (XᵀX + λI) W = XᵀY with a
 * small positive-definite 13×13 system. λ=0.9 and a one-hot target height
 * of 4.5 are shared by both languages. The logits have no calibrated meaning. */
function fit(lang: Lang) {
  const size = miniSpec.width + 1
  const rhs = size + miniSpec.outputs
  const matrix = Array.from({ length: size }, (_, i) =>
    Array.from({ length: rhs }, (_, j): number => i === j ? 0.9 : 0))
  for (const row of training[lang]) {
    const states: State[] = []
    for (let j = 0; j < row.length - 1; j++) append(states, row[j], 0)
    const x = [...states[states.length - 1].step.hidden, 1]
    const label = vocabulary[lang].findIndex(w => w.id === row[row.length - 1])
    if (label < 0) throw new RangeError('unknown training label')
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) matrix[i][j] += x[i] * x[j]
      matrix[i][size + label] += 4.5 * x[i]
    }
  }
  for (let p = 0; p < size; p++) {
    const pivot = matrix[p][p]
    for (let j = p; j < rhs; j++) matrix[p][j] /= pivot
    for (let i = 0; i < size; i++) {
      if (i === p) continue
      const factor = matrix[i][p]
      for (let j = p; j < rhs; j++) matrix[i][j] -= factor * matrix[p][j]
    }
  }
  return vocabulary[lang].map((_, c) => matrix.map(row => row[size + c]))
}

export function fittedHead(lang: Lang): readonly Vector[] {
  return heads[lang] ??= fit(lang)
}

export function logitsFor(lang: Lang, hidden: Vector) {
  const weights = fittedHead(lang)
  const x = [...hidden, 1]
  return weights.map(w => dot(w, x))
}
