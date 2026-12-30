import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { recordings as ui } from './world-kit/recordings'
import type { SoundSet } from '~/lib/sound-bank'

type Item = {
  kind: 'bed' | 'action' | 'event'
  file: string
  bytes: number
  sha256?: string
  prompt: string[]
  cuts: [number, number][]
}
const { worlds }: { worlds: Record<string, Record<string, Item>> } =
  JSON.parse(readFileSync('scripts/sound/prompts.json', 'utf8'))
const packs = import.meta.glob<{ recordings: SoundSet }>('./worlds/*/recordings.ts', { eager: true })

// A clean checkout may not have the R2 payload. Check budgets and offsets
// against the manifest anyway. Check the actual media when present.
describe('local Sound packs', () => {
  it('has regeneration instructions for every pack', () => {
    expect([...Object.keys(packs).map(path => path.split('/')[2]), 'world-ui'].sort()).toEqual(Object.keys(worlds).sort())
  })
  for (const [id, items] of Object.entries(worlds)) {
    it(id + ' has complete prompts, playable cuts, one bed at most and fits the offline budget', () => {
      const entries = Object.entries(items)
      const shared = id === 'world-ui'
      const recordings: SoundSet = shared ? ui : packs['./worlds/' + id + '/recordings.ts'].recordings
      if (shared) expect(Object.keys(recordings).sort()).toEqual(['correct', 'enter', 'next'])
      expect(Object.keys(recordings)).toHaveLength(entries.length)
      for (const [kind, max] of [['bed', 1], ['action', 5], ['event', 1]] as const) {
        expect(entries.filter(([, item]) => item.kind === kind).length).toBeLessThanOrEqual(max)
      }
      expect(entries.reduce((n, [, item]) => n + item.bytes, 0)).toBeLessThanOrEqual(600000)
      for (const [name, item] of entries) {
        expect(item.prompt.length).toBeGreaterThan(0)
        for (const p of item.prompt) expect(p.trim().length).toBeGreaterThan(20)
        const key = name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
        const value = recordings[key], takes = Array.isArray(value) ? value : [value]
        if (name === 'thunder') expect(takes).toHaveLength(3)
        expect(item.cuts).toHaveLength(takes.length)
        expect([1, 3]).toContain(takes.length)
        const small = item.bytes < 300000
        if (small) expect(item.file).toBe(join('src/components/experiences', shared ? 'world-kit' : 'worlds/' + id, 'audio', name + '.m4a'))
        else expect(item.file).toMatch(new RegExp('^public/assets/' + id + '/v[1-9][0-9]*/audio/' + name + '[.]m4a$'))
        let previous = 0
        for (const [i, take] of takes.entries()) {
          expect(take.url).not.toMatch(/^(?:https?:|data:|\/\/)/)
          if (!small) expect(take.url).toBe(item.file.slice('public'.length))
          expect(take.cut).toEqual(item.cuts[i])
          const [from, to] = item.cuts[i]
          expect(from - previous).toBeGreaterThan(.04)
          expect(to).toBeGreaterThan(from)
          // Short pilot loops repeated a recognisable gust at rest.
          if (item.kind === 'bed') {
            expect(to - from).toBeGreaterThanOrEqual(20)
            // Retain the measured cut positions on the original 48 kHz clock.
            for (const edge of [from, to]) {
              expect(Math.abs(48000 * edge - Math.round(48000 * edge))).toBeLessThan(.025)
            }
          }
          previous = to
        }
        if (!small) expect(item.sha256).toMatch(/^[0-9a-f]{64}$/)
        if (!small && !existsSync(item.file)) continue
        const aac = readFileSync(item.file)
        expect(aac.length).toBe(item.bytes)
        if (!small) expect(createHash('sha256').update(aac).digest('hex')).toEqual(item.sha256)
        expect(aac.includes(Buffer.from('mp4a'))).toBe(true)
        const mvhd = aac.indexOf('mvhd')
        expect(mvhd).toBeGreaterThan(0)
        expect(aac[mvhd + 4]).toBe(0)
        const duration = aac.readUInt32BE(mvhd + 20) / aac.readUInt32BE(mvhd + 16)
        expect(duration - previous).toBeGreaterThan(.04)
      }
    })
  }
})

it('keeps gesture-loaded recordings out of the initial JavaScript, including MP3 and AAC globs', () => {
  const root = 'src/components/experiences'
  const sources = [
    'world-kit/recordings.ts', ...Object.keys(packs),
    'worlds/bee-swarm/sound.ts', 'worlds/tunnel-shield/sound.ts', 'worlds/wormhole/ambience.ts',
    'worlds/complex-mapping/sound.ts', 'worlds/flybody/buzz.ts', 'worlds/moon-voyage/MoonVoyage.tsx',
    'worlds/qingming-scroll/sound.ts',
  ]
  for (const file of sources) {
    const source = readFileSync(join(root, file), 'utf8')
    for (const line of source.split('\n')) {
      if (/\bimport\b.*\.(?:m4a|mp3)\b/.test(line)) expect(line, file).toContain('?url&no-inline')
    }
  }
})
