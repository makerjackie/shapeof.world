// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { handleWorldAsset } from './world-assets'

function bucketWith(object: Partial<R2ObjectBody> | null) {
  return { get: vi.fn().mockResolvedValue(object) }
}
const stored = {
  size: 4, httpEtag: '"car"', body: new Response('glb!').body!,
  writeHttpMetadata: (headers: Headers) => headers.set('content-type', 'model/gltf-binary'),
}

describe('world assets from R2', () => {
  it('serves versioned files of a registered world with long-lived caching', async () => {
    const bucket = bucketWith(stored)
    const result = await handleWorldAsset(new Request('https://shapeof.world/assets/car-teardown/v2/car.glb'), bucket)
    expect(bucket.get.mock.calls[0][0]).toBe('car-teardown/v2/car.glb')
    expect(result.status).toBe(200)
    expect(result.headers.get('content-type')).toBe('model/gltf-binary')
    expect(result.headers.get('cache-control')).toContain('immutable')
    expect(await result.text()).toBe('glb!')
  })
  it.each(['/assets/not-a-world/v2/a.json', '/assets/constructor/v1/a.json', '/assets/car-teardown/car.glb', '/assets/car-teardown/v2/../secret', '/assets/posters/x.png'])(
    'rejects anything but versioned files of a registered world: %s', async path => {
      const bucket = bucketWith(stored)
      expect((await handleWorldAsset(new Request(`https://shapeof.world${path}`), bucket)).status).toBe(404)
      expect(bucket.get).not.toHaveBeenCalled()
    },
  )
  it('serves the calm room of the app, which is no world', async () => {
    const bucket = bucketWith({ ...stored, body: new Response('song').body! })
    expect((await handleWorldAsset(new Request('https://shapeof.world/assets/calm/v1/harp-rest.m4a'), bucket)).status).toBe(200)
  })
  it('answers 304 when the precondition fails and 404 for missing keys', async () => {
    const { body: _body, ...metadataOnly } = stored
    expect((await handleWorldAsset(new Request('https://shapeof.world/assets/car-teardown/v2/car.glb'), bucketWith(metadataOnly))).status).toBe(304)
    expect((await handleWorldAsset(new Request('https://shapeof.world/assets/car-teardown/v2/none.glb'), bucketWith(null))).status).toBe(404)
  })
  it('sends part of a file, as sound and video players ask for', async () => {
    const bucket = bucketWith({ ...stored, body: new Response('lb').body!, range: { offset: 1, length: 2 } })
    const result = await handleWorldAsset(new Request('https://shapeof.world/assets/tiangong/v1/a.mp3', { headers: { range: 'bytes=1-2' } }), bucket)
    expect(result.status).toBe(206)
    expect(result.headers.get('content-range')).toBe('bytes 1-2/4')
    expect(result.headers.get('content-length')).toBe('2')
  })
  it('refuses writes', async () => {
    expect((await handleWorldAsset(new Request('https://shapeof.world/assets/car-teardown/v2/car.glb', { method: 'PUT' }), bucketWith(stored))).status).toBe(405)
  })
})
