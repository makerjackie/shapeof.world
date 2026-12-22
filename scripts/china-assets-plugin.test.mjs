import assert from 'node:assert/strict'
import test from 'node:test'
import { builtUrl, pointAssets } from './lib/china-assets-plugin.mjs'

const run = (code, host) => {
  globalThis.__assets = host
  try { return new Function(`${pointAssets(code) ?? code};return out`)() } finally { delete globalThis.__assets }
}

test('written paths follow the page, and stay the same without a copy', () => {
  const code = 'const n="a";const out=["/assets/x.webp",`/assets/${n}.glb`,true?"/assets/y":"/assets/z",{"/assets/k":"/assets/v"}]'
  assert.deepEqual(run(code), ['/assets/x.webp', '/assets/a.glb', '/assets/y', { '/assets/k': '/assets/v' }])
  assert.deepEqual(run(code, 'https://c'), ['https://c/assets/x.webp', 'https://c/assets/a.glb', 'https://c/assets/y', { '/assets/k': 'https://c/assets/v' }])
})

test('comparisons, other paths and joined strings', () => {
  assert.equal(pointAssets('const out=p.startsWith("/assets/")||p==="/assets/a"'), null)
  assert.equal(pointAssets('const out="/vendor/a"'), null)
  assert.equal(run('const out="/assets/"+"a.webp"', 'https://c'), 'https://c/assets/a.webp')
})

test('built files follow the page, except workers and the server build', () => {
  assert.match(builtUrl('assets/a-1.js', { hostType: 'js', ssr: false }).runtime, /__assets/)
  assert.match(builtUrl('assets/traffic.worker-Ab1.js', { hostType: 'js', ssr: false }).runtime, /location\.origin/)
  assert.equal(builtUrl('assets/a.webp', { hostType: 'js', ssr: true }), undefined)
  assert.equal(builtUrl('assets/a.woff2', { hostType: 'css', ssr: false }), undefined)
})
