import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { PILOT_EN } from './pilot-copy'

const hasHan = (text: string) => /\p{Script=Han}/u.test(text)

/** Every Chinese string literal of a file (quoted with ' or "), comments left out. */
function chineseLiterals(file: string): Array<string> {
  const source = readFileSync(resolve(import.meta.dirname, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"\\])\/\/.*$/gm, '$1')
  const found = new Set<string>()
  for (const match of source.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) if (hasHan(match[1])) found.add(match[1])
  return [...found]
}

describe('the game’s copy', () => {
  it('has English for every Chinese phrase of the game’s files', () => {
    for (const file of ['PilotPanel.tsx', 'PilotChart.tsx']) {
      for (const phrase of chineseLiterals(file)) expect(PILOT_EN[phrase], `${file}: ${phrase}`).toBeTruthy()
    }
  })

  it('leaves no Chinese in the English, and keeps every placeholder', () => {
    for (const [zh, en] of Object.entries(PILOT_EN)) {
      expect(hasHan(en), en).toBe(false)
      const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
      expect(holes(en), zh).toEqual(holes(zh))
    }
  })
})
