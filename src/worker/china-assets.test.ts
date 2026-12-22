import { describe, expect, it } from 'vitest'
import { CHINA_ASSET_HOST } from '~/lib/asset-host'
import { usesChinaAssets, withChinaAssets } from './china-assets'

const from = (country: string | undefined, url = 'https://shapeof.world/', headers?: HeadersInit) =>
  Object.assign(new Request(url, { headers }), { cf: { country } })
const page = (html: string, size = html.length) => {
  const bytes = new TextEncoder().encode(html)
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size))
      controller.close()
    },
  })
  return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } })
}

describe('assets for visitors in mainland China', () => {
  it('uses the copy only there, unless the page gave up on it', () => {
    expect(usesChinaAssets(from('CN'))).toBe(true)
    expect(usesChinaAssets(from('SG'))).toBe(false)
    expect(usesChinaAssets(from(undefined))).toBe(false)
    expect(usesChinaAssets(from('CN'), false)).toBe(false)
    expect(usesChinaAssets(from('CN', undefined, { cookie: 'a=1; sow.assets=origin' }))).toBe(false)
    expect(usesChinaAssets(from('US', 'https://shapeof.world/?assets=cn'))).toBe(true)
    expect(usesChinaAssets(from('CN', 'https://shapeof.world/?assets=origin'))).toBe(false)
  })

  it('points tags, picture sets and start data at the copy, however the page is cut up', async () => {
    const html = `<html><head><meta><link href="/assets/a.css"></head><body><p>看见 世界</p>
<img src='/assets/b.webp' srcset="/assets/b.webp 1x, /assets/c.webp 2x"><a href="/tiangong">x</a>
<img src="https://shapeof.world/assets/d.jpg"><script>import("/assets/e.js");s={poster:"/assets/f.webp"}</script></body></html>`
    const whole = await withChinaAssets(page(html)).text()
    expect(whole.match(new RegExp(`${CHINA_ASSET_HOST}/assets/`, 'gu'))).toHaveLength(6)
    expect(whole).toContain('src="https://shapeof.world/assets/d.jpg"')
    expect(whole).toContain('href="/tiangong"')
    expect(whole.indexOf('globalThis.__assets=')).toBeLessThan(whole.indexOf('<meta>'))
    for (const size of [1, 2, 3, 7, 50]) expect(await withChinaAssets(page(html, size)).text()).toBe(whole)
  })

  it('leaves everything that is not a page alone', () => {
    const json = Response.json({ poster: '/assets/a.webp' })
    expect(withChinaAssets(json)).toBe(json)
  })
})
