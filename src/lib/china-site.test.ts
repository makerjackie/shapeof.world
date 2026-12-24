import { describe, expect, it } from 'vitest'

import { CHINA_SITE_HOST, CHINA_SITE_ICP, isChinaSite } from './china-site'

describe('the copy of the site in mainland China', () => {
  it('is told apart from the main site', () => {
    expect(isChinaSite(CHINA_SITE_HOST)).toBe(true)
    for (const host of ['shapeof.world', 'music.shapeof.world', 'localhost', `${CHINA_SITE_HOST}.example.com`]) expect(isChinaSite(host)).toBe(false)
  })
  it('carries a registration number', () => expect(CHINA_SITE_ICP).toMatch(/^.ICP备\d{8,10}号-\d+$/u))
})
