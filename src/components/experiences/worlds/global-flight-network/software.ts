import type { Pictures, Surface } from './earth'
import { EYE, FOCUS } from './view'
import { DEG } from './sphere'

/** Small sphere rasterizer for devices without WebGL. Surface changes are
 * cached between gestures so moving lights do not rerasterize the globe. */
export function softwareSurface(canvas: HTMLCanvasElement): Surface {
  const ctx = canvas.getContext('2d', { alpha: false })!
  const width = 1536, height = width / 2
  let raster: ImageData | null = null, count = -1
  const maps: (Uint8ClampedArray | null)[] = [null, null, null]
  return {
    load(pictures: Pictures) {
      const n = pictures.filter(Boolean).length
      if (n === count) return
      const temp = document.createElement('canvas')
      temp.width = width; temp.height = height
      const pen = temp.getContext('2d', { willReadFrequently: true })!
      pictures.forEach((image, i) => {
        if (!image || maps[i]) return
        try {
          pen.drawImage(image, 0, 0, width, height)
          maps[i] = pen.getImageData(0, 0, width, height).data
        } catch { /* keep other channels */ }
      })
      count = n
    },
    draw(view, scale) {
      const w = canvas.width, h = canvas.height
      if (raster?.width !== w || raster.height !== h) raster = ctx.createImageData(w, h)
      const data = raster.data
      const cx = view.cx * scale, cy = view.cy * scale, radius = view.radius * scale
      const [day, night, sky] = maps
      const c = Math.cos(view.lat * DEG), s = Math.sin(view.lat * DEG)
      const offset = .5 + view.lon / 360
      let j = 0
      for (let py = 0; py < h; py++) {
        const y = (cy - py - .5) / radius
        for (let px = 0; px < w; px++) {
          const x = (px + .5 - cx) / radius
          const square = x*x + y*y
          let u = x, v = view.lat * DEG + y, rim = 0, shade = .36
          const visible = view.flat ? Math.abs(x) <= Math.PI && Math.abs(v) <= Math.PI/2 : square < 1
          if (visible) {
            if (!view.flat) {
              const cosine = Math.sqrt(1 - square), t = FOCUS / (EYE + cosine), z = EYE - t * FOCUS
              u = Math.atan2(x*t, c*z - s*y*t)
              v = Math.asin(Math.min(1, Math.max(-1, s*z + c*y*t)))
              rim = (1 - cosine) ** 3
              shade = Math.max(.15, .36 + t*(x*.44 + y*.72) - .18*z)
            }
            const col = (width*(1 + offset + u/(Math.PI*2)) | 0) % width
            const row = Math.min(height-1, Math.max(0, height*(.5 - v/Math.PI) | 0))
            const i = (row*width + col)*4
            const lights = night ? Math.max(0, night[i] - 8)*1.3 : 0
            const fog = (sky?.[i] ?? 0) * (.055 + shade*.25)
            data[j++] = 3 + (day?.[i] ?? 8)*shade*.61 + lights + 35*rim + fog
            data[j++] = 9 + (day?.[i+1] ?? 30)*shade*.94 + lights*.61 + 94*rim + fog
            data[j++] = 21 + (day?.[i+2] ?? 65)*shade + lights*.34 + 165*rim + fog
          } else {
            const halo = view.flat ? 0 : Math.max(0, 1 - (square - 1)*3) ** 4
            data[j++] = 3 + halo*14
            data[j++] = 7 + halo*55
            data[j++] = 16 + halo*138
          }
          data[j++] = 255
        }
      }
      ctx.putImageData(raster, 0, 0)
    },
    dispose() { maps.fill(null); raster = null },
  }
}
