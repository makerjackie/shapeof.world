import registered from '../data/generated/world-soundtrack.json'

type AssetBucket = Pick<R2Bucket, 'get'>

/** Rooms of the app that are no worlds and keep their files in the same place. */
const ROOMS: readonly string[] = ['calm', 'lead']

/**
 * Serves `/assets/<world-id>/v<n>/…` from R2 for paths that are not static files:
 * models, textures, sound. Every world in the catalogue may keep files there.
 * Uploads are immutable, so a new version gets a new directory.
 */
export async function handleWorldAsset(request: Request, bucket: AssetBucket | undefined): Promise<Response> {
  const fail = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', 'cache-control': 'no-store' } })
  }
  const key = new URL(request.url).pathname.slice('/assets/'.length)
  const world = key.match(/^([a-z0-9-]+)\/v\d+\/[A-Za-z0-9/._-]+$/)?.[1]
  if (!world || key.includes('..') || !(Object.hasOwn(registered.worlds, world) || ROOMS.includes(world))) return fail(404)
  if (!bucket) return fail(503)
  const partial = request.headers.has('range')
  const object = await bucket.get(key, { onlyIf: request.headers, ...(partial ? { range: request.headers } : {}) })
  if (object === null) return fail(404)
  const headers = new Headers({ 'x-content-type-options': 'nosniff' })
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('accept-ranges', 'bytes')
  // A failed precondition comes back without a body.
  if (!('body' in object)) return new Response(null, { status: 304, headers })
  const range = partial ? object.range as { offset?: number; length?: number; suffix?: number } | undefined : undefined
  const offset = range?.suffix !== undefined ? object.size - range.suffix : range?.offset ?? 0
  const length = range?.suffix ?? range?.length ?? object.size - offset
  headers.set('content-length', String(length))
  if (range) headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${object.size}`)
  return new Response(request.method === 'HEAD' ? null : object.body, { status: range ? 206 : 200, headers })
}
