/**
 * Pictures arrive in strips. A 4K map handed to the graphics chip in one go
 * freezes a slow phone for most of a second; a strip a frame goes unnoticed.
 * The picture is unpacked off the main thread, its room is set aside first, and
 * each frame fills in a few rows until it is whole.
 */
import { useSyncExternalStore } from 'react'
import * as T from 'three'
import { BODIES, type BodyId } from './bodies'

const HOME = '/assets/solar-system/v2/'
/** Pixels sent in one frame. */
const PER_FRAME = 1 << 19

type Entry = { url: string; texture: T.Texture | null; state: 'waiting' | 'ready' | 'failed'; data: boolean }
type Job = { entry: Entry; bitmap: ImageBitmap; texture: T.Texture; row: number; strip: ImageBitmap | null; cutting: boolean }

const entries = new Map<string, Entry>()
const listeners = new Set<() => void>()
let version = 0
const tell = () => { version++; listeners.forEach(l => l()) }

const open = new Set<Pictures>()
export const retryPictures = () => open.forEach(p => p.retry())

/** One set per canvas: textures belong to the graphics context that made them. */
export class Pictures {
  private jobs: Job[] = []
  private textures = new Map<string, Entry>()
  private closed = false
  constructor(private renderer: T.WebGLRenderer) { open.add(this) }

  /** The picture if it is whole, otherwise null; asking for it starts it. */
  get(file: string, data = false): T.Texture | null {
    const url = file.startsWith('/') ? file : HOME + file
    let entry = this.textures.get(url)
    if (!entry) {
      entry = { url, texture: null, state: 'waiting', data }
      this.textures.set(url, entry); entries.set(url, entry); tell()
      void this.fetch(entry)
    }
    return entry.texture
  }

  private async fetch(entry: Entry) {
    try {
      const response = await fetch(entry.url)
      if (!response.ok) throw new Error(`${entry.url}: ${response.status}`)
      const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      if (this.closed) return bitmap.close()
      const texture = new T.DataTexture(null, bitmap.width, bitmap.height, T.RGBAFormat, T.UnsignedByteType)
      texture.colorSpace = entry.data ? T.NoColorSpace : T.SRGBColorSpace
      texture.wrapS = T.RepeatWrapping; texture.wrapT = T.ClampToEdgeWrapping
      texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter
      texture.generateMipmaps = true
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      texture.source.dataReady = false // only sets the room aside
      texture.needsUpdate = true
      this.jobs.push({ entry, bitmap, texture, row: 0, strip: null, cutting: false })
    } catch {
      entry.state = 'failed'; tell()
    }
  }

  /** Call once a frame. Small pictures go first, so something is always on screen early. */
  step() {
    if (!this.jobs.length) return
    this.jobs.sort((a, b) => Number(b.row > 0) - Number(a.row > 0) || a.bitmap.width - b.bitmap.width)
    const job = this.jobs[0], { bitmap, texture } = job, rows = Math.max(1, Math.floor(PER_FRAME / bitmap.width))
    if (!job.strip) {
      if (job.cutting) return
      job.cutting = true
      const height = Math.min(rows, bitmap.height - job.row)
      createImageBitmap(bitmap, 0, job.row, bitmap.width, height, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
        .then(strip => { job.strip = strip; job.cutting = false }, () => { job.entry.state = 'failed'; this.jobs = this.jobs.filter(j => j !== job); tell() })
      return
    }
    const renderer = this.renderer, gl = renderer.getContext() as WebGL2RenderingContext
    if (job.row === 0) renderer.initTexture(texture)
    const handle = (renderer.properties.get(texture) as { __webglTexture?: WebGLTexture }).__webglTexture
    if (!handle) return
    renderer.state.activeTexture(gl.TEXTURE0)
    renderer.state.bindTexture(gl.TEXTURE_2D, handle)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, job.row, job.strip.width, job.strip.height, gl.RGBA, gl.UNSIGNED_BYTE, job.strip)
    job.row += job.strip.height; job.strip.close(); job.strip = null
    if (job.row >= bitmap.height) {
      if (texture.generateMipmaps) gl.generateMipmap(gl.TEXTURE_2D)
      bitmap.close(); this.jobs.shift()
      job.entry.texture = texture; job.entry.state = 'ready'; tell()
    }
    renderer.state.unbindTexture()
  }

  retry() { for (const [url, e] of this.textures) if (e.state === 'failed') { this.textures.delete(url); this.get(url, e.data) } }
  dispose() {
    this.closed = true; open.delete(this)
    for (const job of this.jobs) { job.bitmap.close(); job.strip?.close(); job.texture.dispose() }
    for (const [url, entry] of this.textures) { entry.texture?.dispose(); if (entries.get(url) === entry) entries.delete(url) }
    this.jobs = []; this.textures.clear()
  }
}

const EARTH = ['/assets/solar-system/earth-bmng-4k.webp', '/assets/earth-spin-orbit/clouds-nasa-2k.webp', '/assets/solar-system/earth-night.webp']
/** Widest map worth having, in thousands of pixels: more than the screen can show is waste. */
export const widest = () => typeof window === 'undefined' ? 2 : Math.min(window.innerWidth, window.innerHeight * 1.4) * Math.min(window.devicePixelRatio, 2) > 1100 ? 3 : 2
export function mapOf(id: BodyId, near: boolean): string | null {
  const { maps } = BODIES[id]
  if (!maps.length) return null
  const sizes = maps.filter(k => k <= (near ? widest() : 1))
  return `${id}-${sizes.length ? Math.max(...sizes) : maps[0]}k.webp`
}
export const earthFiles = (near: boolean) => near ? EARTH : ['earth-1k.webp', 'earth-clouds-1k.webp', null]

/** Files the tour stop needs, for the loading note. */
function needed(id: BodyId, radar: boolean): string[] {
  if (id === 'earth') return EARTH
  if (id === 'venus') return radar ? [HOME + 'venus-radar-2k.webp'] : []
  const map = mapOf(id, true)
  return [...(map ? [HOME + map] : []), ...(id === 'saturn' ? [HOME + 'ring-lit.webp', HOME + 'ring-unlit.webp'] : [])]
}
export function usePictureState(id: BodyId, radar: boolean): 'waiting' | 'ready' | 'failed' {
  useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => version, () => 0)
  const states = needed(id, radar).map(url => entries.get(url)?.state ?? 'waiting')
  return states.includes('failed') ? 'failed' : states.includes('waiting') ? 'waiting' : 'ready'
}
