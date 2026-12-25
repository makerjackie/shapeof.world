import { describe, expect, it } from 'vitest'

import { resolveLegacyEntryHref, settledHref } from './legacy-entry-paths'

describe('legacy entry paths', () => {
  it('maps old-site sections onto the current homepage', () => {
    expect(resolveLegacyEntryHref('/t')).toBe('/')
    expect(resolveLegacyEntryHref('/lab/')).toBe('/')
    expect(resolveLegacyEntryHref('/history')).toBe('/')
    expect(resolveLegacyEntryHref('/index.html')).toBe('/')
    expect(resolveLegacyEntryHref('/zh/lab')).toBe('/zh')
  })

  it('drops the former /en prefix, whatever follows it', () => {
    expect(resolveLegacyEntryHref('/en')).toBe('/')
    expect(resolveLegacyEntryHref('/en/')).toBe('/')
    expect(resolveLegacyEntryHref('/en/about')).toBe('/about')
    expect(resolveLegacyEntryHref('/en/does-not-exist')).toBe('/does-not-exist')
    expect(resolveLegacyEntryHref('/en/films', '?utm_source=x&utm_campaign=a%20b')).toBe('/films?utm_source=x&utm_campaign=a%20b')
    expect(resolveLegacyEntryHref('/en/explore/rainbow', '?utm_source=x')).toBe('/rainbow?utm_source=x')
  })

  it('never turns an address into another site', () => {
    expect(resolveLegacyEntryHref('/en//example.com')).toBe('/example.com')
    expect(settledHref('//example.com')).toBe('/example.com')
  })

  it('leaves live Chinese pages alone and corrects the spelling of the prefix', () => {
    for (const path of ['/zh', '/zh/', '/zh/about', '/zh/rainbow', '/zh/explore/rainbow', '/zh/category/space', '/zh/bookshelf', '/zh/does-not-exist']) {
      expect(resolveLegacyEntryHref(path), path).toBeNull()
    }
    expect(resolveLegacyEntryHref('/ZH/about')).toBe('/zh/about')
  })

  it('rewrites the old /w/:id world shortcut', () => {
    expect(resolveLegacyEntryHref('/w/living-earth')).toBe('/global-flight-network')
    expect(resolveLegacyEntryHref('/zh/w/living-earth')).toBe('/zh/global-flight-network')
    expect(resolveLegacyEntryHref('/w/does-not-exist')).toBeNull()
  })

  it('leaves current routes and unknown junk alone', () => {
    expect(resolveLegacyEntryHref('/')).toBeNull()
    expect(resolveLegacyEntryHref('/explore/ferrofluid')).toBeNull()
    expect(resolveLegacyEntryHref('/reset/private@example.com')).toBeNull()
  })

  it('never points at the v1 host', () => {
    expect(resolveLegacyEntryHref('/t')).not.toContain('v1.')
    expect(resolveLegacyEntryHref('/zh/lab')).not.toContain('v1.')
  })

  it('settles every known move at once for a redirect that happens anyway', () => {
    expect(settledHref('/explore/rainbow', '?utm_source=xhs')).toBe('/rainbow?utm_source=xhs')
    expect(settledHref('/living-earth')).toBe('/global-flight-network')
    expect(settledHref('/explore/fire-gravity')).toBe('/campfire?scene=candle')
    expect(settledHref('/explore/does-not-exist')).toBe('/explore/does-not-exist')
    expect(settledHref('/about')).toBe('/about')
  })
})

// Scene merges preserve locale and campaign attribution without promoting a making world.
describe('campfire candle scene merge', () => {
  it('resolves both languages and old explore links into the candle scene', () => {
    expect(resolveLegacyEntryHref('/fire-gravity')).toBe('/campfire?scene=candle')
    expect(resolveLegacyEntryHref('/zh/fire-gravity')).toBe('/zh/campfire?scene=candle')
    expect(resolveLegacyEntryHref('/en/explore/fire-gravity')).toBe('/campfire?scene=candle')
    expect(resolveLegacyEntryHref('/w/fire-gravity')).toBe('/campfire?scene=candle')
    expect(resolveLegacyEntryHref('/fire-gravity', '?utm_source=old&scene=wrong')).toBe('/campfire?utm_source=old&scene=candle')
  })
})
