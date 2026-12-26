/** A small parallel-beam Radon transform and filtered backprojection.
 * This 2-D illustration teaches why angles matter. It does not simulate a helical
 * CT acquisition, patient dose or calibrated Hounsfield units. See SOURCE.md. */
export const ANGLES = 180
export const RESOLUTION = 128

export function project(density: Float32Array, n: number, angles: number) {
  const center = (n - 1) / 2
  const bins = 2 * n
  const data = new Float32Array(angles * bins)
  const cos = new Float64Array(angles), sin = new Float64Array(angles)
  for (let a = 0; a < angles; a++) {
    const c = cos[a] = Math.cos(Math.PI * a / angles)
    const s = sin[a] = Math.sin(Math.PI * a / angles)
    const offset = a * bins
    for (let y = 0; y < n; y++) {
      const start = n + s * (y - center) - center * c
      for (let x = 0; x < n; x++) {
        const v = density[y * n + x]
        if (!v) continue
        const u = start + x * c
        const left = Math.floor(u), f = u - left
        data[offset + left] += v * (1 - f)
        data[offset + left + 1] += v * f
      }
    }
  }
  return { n, angles, bins, data, cos, sin }
}

export function rampFilter(sino: ReturnType<typeof project>) {
  const { data, bins, angles } = sino
  const weights = new Float32Array(bins)
  for (let k = 1; k < bins; k += 2) weights[k] = -1 / ((Math.PI * k) ** 2)
  const filtered = new Float32Array(data.length)
  for (let a = 0; a < angles; a++) {
    const offset = a * bins
    for (let i = 0; i < bins; i++) {
      let v = .25 * data[offset + i]
      for (let j = 1 - i % 2; j < bins; j += 2) v += data[offset + j] * weights[Math.abs(i - j)]
      filtered[offset + i] = v
    }
  }
  return filtered
}

/** Use evenly distributed directions over 180 degrees at every slider position.
 * A single view smears its measurement along the ray. More directions cancel the streaks. */
export function reconstruct(sino: ReturnType<typeof project>, filtered: Float32Array, count: number) {
  const { n, angles, bins, cos, sin } = sino
  const k = Math.min(angles, Math.max(1, Math.round(count)))
  const center = (n - 1) / 2
  const output = new Float32Array(n * n)
  for (let i = 0; i < k; i++) {
    const a = Math.floor(i * angles / k)
    const offset = a * bins
    const c = cos[a], s = sin[a]
    for (let y = 0; y < n; y++) {
      const start = n + s * (y - center) - center * c
      for (let x = 0; x < n; x++) {
        const u = start + x * c
        const left = Math.floor(u), f = u - left
        const v = filtered[offset + left] * (1 - f) + filtered[offset + left + 1] * f
        output[y * n + x] += v * Math.PI / k
      }
    }
  }
  return output
}

export function createReconstruction(draw: (canvas: HTMLCanvasElement, layer: number) => void) {
  const n = RESOLUTION
  const phantom = document.createElement('canvas')
  phantom.width = phantom.height = n
  draw(phantom, .51)
  const source = phantom.getContext('2d')!.getImageData(0, 0, n, n)
  const density = Float32Array.from({ length: n * n }, (_, i) => source.data[i * 4] / 255)
  const sino = project(density, n, ANGLES)
  const filtered = rampFilter(sino)
  const tile = document.createElement('canvas')
  tile.width = tile.height = n
  const tc = tile.getContext('2d')!
  const result = tc.createImageData(n, n)
  let last = -1
  const render = (ctx: CanvasRenderingContext2D, count: number) => {
    if (last !== count) {
      last = count
      const data = reconstruct(sino, filtered, count)
      const scale = count < 7 ? .72 : 1.08
      for (let i = 0; i < data.length; i++) {
        const v = Math.max(0, data[i] * scale * 255)
        result.data[4 * i] = v * .94
        result.data[4 * i + 1] = v * .99
        result.data[4 * i + 2] = v
        result.data[4 * i + 3] = 255
      }
      tc.putImageData(result, 0, 0)
    }
    const w = ctx.canvas.width
    ctx.clearRect(0, 0, w, w)
    ctx.save()
    ctx.beginPath(); ctx.arc(w / 2, w / 2, w * .483, 0, Math.PI * 2); ctx.clip()
    ctx.drawImage(tile, 0, 0, w, w)
    ctx.restore()
  }
  // Draw the same projection used by the reconstruction as a profile along the
  // receiver. Height measures the integrated synthetic density on each ray.
  return Object.assign(render, {
    profile(angle: number, sample: number) {
      const i = Math.round(n + (sample - .5) * (n - 1))
      return sino.data[angle * sino.bins + i] / n
    },
  })
}
