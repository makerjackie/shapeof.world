/**
 * Pictures of the Earth, handed to the graphics chip a strip at a time: a whole
 * 4K map in one go freezes a slow phone for most of a second.
 */
import * as T from 'three'

const month = import.meta.glob<string>('./assets/month-*.webp', { eager: true, query: '?url', import: 'default' })
/** 0 is the average year; 1 to 12 are the months. */
export const monthFile = (n: number) => month[`./assets/month-${String(n).padStart(2, '0')}.webp`]
export const FILES = {
  day: '/assets/solar-system/earth-bmng-4k.webp', night: '/assets/solar-system/earth-night.webp', clouds: '/assets/earth-spin-orbit/clouds-nasa-2k.webp',
  milkyWay: '/assets/solar-system/v2/milky-way-2k.webp', stars: '/assets/solar-system/v2/stars.bin',
} as const
const PER_FRAME = 1 << 19

type Entry = { texture: T.Texture | null; failed: boolean; data: boolean }
type Job = { entry: Entry; bitmap: ImageBitmap; texture: T.Texture; row: number; strip: ImageBitmap | null; cutting: boolean }

export class Pictures {
  private jobs: Job[] = []
  private entries = new Map<string, Entry>()
  private closed = false
  constructor(private renderer: T.WebGLRenderer, private onChange: () => void) {}

  /** The picture once it is whole, otherwise null. Asking for it starts it. */
  get(url: string, data = false): T.Texture | null {
    let entry = this.entries.get(url)
    if (!entry) { entry = { texture: null, failed: false, data }; this.entries.set(url, entry); void this.fetch(url, entry) }
    return entry.texture
  }
  get failed() { return [...this.entries.values()].some(e => e.failed) }
  retry() { for (const [url, e] of [...this.entries]) if (e.failed) { this.entries.delete(url); this.get(url, e.data) } this.onChange() }

  private async fetch(url: string, entry: Entry) {
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`${url}: ${response.status}`)
      const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      if (this.closed) return bitmap.close()
      const texture = new T.DataTexture(null, bitmap.width, bitmap.height, T.RGBAFormat, T.UnsignedByteType)
      texture.colorSpace = entry.data ? T.NoColorSpace : T.SRGBColorSpace
      texture.wrapS = T.RepeatWrapping; texture.wrapT = T.ClampToEdgeWrapping
      texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter; texture.generateMipmaps = true
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      texture.source.dataReady = false // only sets the room aside
      texture.needsUpdate = true
      this.jobs.push({ entry, bitmap, texture, row: 0, strip: null, cutting: false })
    } catch { if (!this.closed) { entry.failed = true; this.onChange() } }
  }

  /** Call once a frame. Small pictures go first, so something is on screen early. */
  step() {
    if (!this.jobs.length) return
    this.jobs.sort((a, b) => Number(b.row > 0) - Number(a.row > 0) || a.bitmap.width - b.bitmap.width)
    const job = this.jobs[0], { bitmap, texture } = job
    if (!job.strip) {
      if (job.cutting) return
      job.cutting = true
      createImageBitmap(bitmap, 0, job.row, bitmap.width, Math.min(Math.max(1, Math.floor(PER_FRAME / bitmap.width)), bitmap.height - job.row), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
        .then(strip => { job.strip = strip; job.cutting = false }, () => { job.entry.failed = true; this.jobs = this.jobs.filter(j => j !== job); this.onChange() })
      return
    }
    const renderer = this.renderer, gl = renderer.getContext() as WebGL2RenderingContext
    if (job.row === 0) renderer.initTexture(texture)
    const handle = (renderer.properties.get(texture) as { __webglTexture?: WebGLTexture }).__webglTexture
    if (!handle) return
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, handle)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, job.row, job.strip.width, job.strip.height, gl.RGBA, gl.UNSIGNED_BYTE, job.strip)
    job.row += job.strip.height; job.strip.close(); job.strip = null
    if (job.row >= bitmap.height) {
      gl.generateMipmap(gl.TEXTURE_2D); bitmap.close(); this.jobs.shift()
      job.entry.texture = texture; this.onChange()
    }
    renderer.state.unbindTexture()
  }
  dispose() {
    this.closed = true
    for (const job of this.jobs) { job.bitmap.close(); job.strip?.close(); job.texture.dispose() }
    for (const entry of this.entries.values()) entry.texture?.dispose()
    this.jobs = []; this.entries.clear()
  }
}
