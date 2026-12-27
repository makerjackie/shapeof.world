import { describe, expect, it } from 'vitest'

import { filmKeywords, worldKeywords } from '~/data/search-keywords'
import bilibiliVideos from '~/data/bilibili-videos.json'
import films from '~/data/films.json'
import { worldSummaries } from '~/data/world-summaries'
import youtubeVideos from '~/data/youtube-videos.json'
import { messages } from '~/i18n'
import { searchWorlds } from './world-search'

const documents = worldSummaries.map((world) => ({ text: (worldKeywords[world.id] ?? '').toLowerCase(), world }))
const find = (query: string) => {
  const { items, near } = searchWorlds(documents, query)
  return near ? [] : items.map(({ world }) => world.id)
}

describe('world search', () => {
  it('has other words for every public world, and only for those', () => {
    expect(Object.keys(worldKeywords).sort()).toEqual(worldSummaries.map(({ id }) => id).sort())
    const filmIds = new Set([...bilibiliVideos.map(({ bvid }) => bvid), ...youtubeVideos.map(({ videoId }) => videoId), ...films.map(({ slug }) => slug)])
    expect(Object.keys(filmKeywords).filter((id) => !filmIds.has(id))).toEqual([])
  })

  it.each([
    ['月亮', 'moon-voyage'], ['心脏', 'heartbeat'], ['黑洞', 'black-hole-flyby'], ['地震', 'last-day'], ['骨头', 'human-atlas'],
    ['引力', 'black-hole-flyby'], ['化学', 'periodic-table'], ['手表', 'watch-movement'], ['人工智能', 'neural-playground'], ['初中物理', 'rainbow'],
    ['moon', 'moon-voyage'], ['heart', 'heartbeat'], ['black hole', 'black-hole-flyby'], ['earthquake', 'last-day'], ['bones', 'human-atlas'],
    ['hurricane', 'typhoon-eye'], ['chemistry', 'periodic-table'], ['iss', 'tiangong'],
    ['房屋结构', 'inside-a-neighborhood'], ['地下管网', 'city-cutaway'], ['行李分拣', 'airport'],
    ['冷链', 'supermarket'], ['发动机', 'car-teardown'], ['再生制动', 'electric-car'],
    ['抽血', 'hospital'], ['蛀牙', 'teeth'], ['消化系统', 'digestion'],
    ['plumbing', 'inside-a-neighborhood'], ['stormwater', 'city-cutaway'], ['luggage', 'airport'],
    ['grocery store', 'supermarket'], ['gearbox', 'car-teardown'], ['regenerative braking', 'electric-car'],
    ['blood sample', 'hospital'], ['cavities', 'teeth'], ['intestine', 'digestion'],
  ])('finds %s', (query, id) => expect(find(query)).toContain(id))

  it('puts the world named after the query first', () => {
    expect(find('心脏')[0]).toBe('heartbeat')
    expect(find('黑洞')[0]).toBe('black-hole-flyby')
    expect(find('black hole')[0]).toBe('black-hole-flyby')
    expect(find('彩虹')[0]).toBe('rainbow')
  })

  it('understands questions', () => {
    expect(find('为什么有四季')).toContain('earth-spin-orbit')
    expect(find('心脏怎么跳')).toEqual(['heartbeat'])
    expect(find('how does the heart work')).toContain('heartbeat')
  })

  it('matches short words whole, so "ai" does not find "chain"', () => {
    expect(find('ai').sort()).toEqual(['cnn-vision', 'llm-inside', 'neural-playground'])
    expect(find('rain')).not.toContain('flybody')
  })

  it('accepts names, spacing and pasted addresses', () => {
    for (const query of ['black-hole-flyby', 'blackholeflyby', 'blackhole', '/explore/black-hole-flyby', 'https://shapeof.world/en/black-hole-flyby?shared=1', '  ＢＬＡＣＫ ＨＯＬＥ ']) {
      expect(find(query)[0], query).toBe('black-hole-flyby')
    }
  })

  it('offers something close when nothing matches, and nothing when nothing is close', () => {
    const close = searchWorlds(documents, '地震云')
    expect(close.near).toBe(true)
    expect(close.items.map(({ world }) => world.id)).toContain('last-day')
    expect(searchWorlds(documents, 'zzqx').items).toEqual([])
    expect(searchWorlds(documents, '  ').items).toEqual([])
  })

  it('only suggests searches that find something', () => {
    for (const locale of ['zh', 'en'] as const) {
      for (const query of messages[locale]['search.try.words'].split('|')) expect(find(query).length, query).toBeGreaterThan(0)
    }
  })
})
