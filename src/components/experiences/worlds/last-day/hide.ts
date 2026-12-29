import * as T from 'three'
import { random } from './noise'

/** Uneven polygonal scales on a repeating tile: which way each spot leans (r, g), how high it stands (b), how pale the scale is (a). */
export function scaleTile(size = 512, cells = 20) {
  const r = random(41), at = new Float32Array(cells * cells * 3); for (let i = 0; i < at.length; i++) at[i] = r()
  const high = new Float32Array(size * size), tone = new Float32Array(size * size), k = cells / size
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x * k, v = y * k, X = Math.floor(u), Y = Math.floor(v); let a = 9, b = 9, who = 0
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = ((Y + j + cells) % cells * cells + (X + i + cells) % cells) * 3, dx = X + i + .5 + (at[c] - .5) * .74 - u + ((Y + j) & 1 ? .22 : -.22), dy = Y + j + .5 + (at[c + 1] - .5) * .74 - v, d = Math.sqrt(dx * dx + dy * dy)
      if (d < a) { b = a; a = d; who = c } else if (d < b) b = d
    }
    const edge = Math.min(1, (b - a) / .36), dome = 1 - (1 - edge) ** 2.4
    high[y * size + x] = dome * (.72 + .28 * at[who + 2]); tone[y * size + x] = at[who + 2]
  }
  const data = new Uint8Array(size * size * 4), h = (x: number, y: number) => high[(y + size) % size * size + (x + size) % size]
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4, dx = (h(x - 1, y) - h(x + 1, y)) * 2.6, dy = (h(x, y - 1) - h(x, y + 1)) * 2.6, l = Math.hypot(dx, dy, 1)
    data[o] = 127.5 + 127.5 * dx / l; data[o + 1] = 127.5 + 127.5 * dy / l; data[o + 2] = 255 * h(x, y); data[o + 3] = 255 * tone[y * size + x]
  }
  const map = new T.DataTexture(data, size, size, T.RGBAFormat); map.wrapS = map.wrapT = T.RepeatWrapping; map.minFilter = T.LinearMipmapLinearFilter; map.magFilter = T.LinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true
  return map
}
