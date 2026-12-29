import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { particleIds } from '../particle-data'
import { LICENCES, ORDER, PRINTS } from './prints'

describe('the wall', () => {
  it('hangs one print for each of the seventeen, once', () => {
    expect([...ORDER].sort()).toEqual([...particleIds].sort())
    expect(Object.keys(PRINTS).sort()).toEqual([...particleIds].sort())
    expect(new Set(Object.values(PRINTS).map(p => p.image)).size).toBe(17)
    for (const id of ORDER) expect(existsSync(join(dirname(fileURLToPath(import.meta.url)), 'prints', `${id}.webp`)), id).toBe(true)
  })
  it('says whose every photograph is, and says so when a picture is drawn', () => {
    for (const [id, p] of Object.entries(PRINTS)) {
      if (p.drawn) { expect(p.shows[0], id).toMatch(/^示意图/); expect(p.shows[1], id).toMatch(/^A drawing/); expect(p.page, id).toBeUndefined() }
      else { expect(p.page, id).toMatch(/^https:\/\//); expect(p.licence, id).toMatch(/^(Public domain|CC0|CC BY 4\.0|CC BY-SA 4\.0)$/); if (p.licence !== 'Public domain') expect(LICENCES[p.licence], id).toMatch(/^https:\/\/creativecommons\.org\//); expect(p.credit.length, id).toBeGreaterThan(3) }
    }
  })
  it('has complete English', () => {
    for (const p of Object.values(PRINTS)) for (const [zh, en] of [p.line, p.shows]) { expect(zh).toMatch(/\p{Script=Han}/u); expect(en).not.toMatch(/\p{Script=Han}/u); expect(zh).not.toMatch(/——|–/); expect(en.length).toBeGreaterThan(10) }
  })
})
