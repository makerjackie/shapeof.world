/** Illustrative point spread function. Fraunhofer propagation of an in-phase
 * segmented pupil. No camera optics, wavefront errors or detector model. */
import { mirrorLayout, OPTICS } from '../../src/components/experiences/worlds/webb-telescope/model.ts'

// Radix-2 transform in place on one row or column.
function transform(re, im, start, stride, size) {
  for (let i = 1, j = 0; i < size; i++) {
    let b = size >> 1
    while (j & b) {
      j ^= b
      b >>= 1
    }
    j |= b
    if (j <= i) continue
    const a = start + i * stride,
      k = start + j * stride
    const x = re[a],
      y = im[a]
    re[a] = re[k]
    im[a] = im[k]
    re[k] = x
    im[k] = y
  }
  for (let half = 1; half < size; half *= 2) {
    for (let i = 0; i < half; i++) {
      const a = (-Math.PI * i) / half,
        c = Math.cos(a),
        s = Math.sin(a)
      for (let j = i; j < size; j += half * 2) {
        const k = start + j * stride,
          h = k + half * stride
        const x = re[h] * c - im[h] * s,
          y = re[h] * s + im[h] * c
        re[h] = re[k] - x
        im[h] = im[k] - y
        re[k] += x
        im[k] += y
      }
    }
  }
}

export function diffraction() {
  const n = 2048
  const re = new Float64Array(n * n),
    im = new Float64Array(n * n)
  const centres = mirrorLayout(),
    r3 = Math.sqrt(3)
  // 160 samples/metre. Integrate subpixels to represent the small gaps.
  for (let i = -540; i <= 540; i++)
    for (let j = -540; j <= 540; j++) {
      let sum = 0
      for (let u = -3; u <= 3; u += 2)
        for (let v = -3; v <= 3; v += 2) {
          const x = Math.abs((i + u / 8) / 160),
            y = (j + v / 8) / 160
          if ((y < 0 && x < 0.011) || (y >= 0 && Math.abs(x * r3 - y) < 0.044)) continue
          for (const p of centres) {
            const dx = Math.abs(x - p.x),
              dy = Math.abs(y - p.y)
            if (dy < OPTICS.flat / 2 && dx * r3 + dy < OPTICS.flat) {
              sum++
              break
            }
          }
        }
      re[(j + n / 2) * n + i + n / 2] = sum / 16
    }
  for (let i = 0; i < n; i++) transform(re, im, i * n, 1, n)
  for (let i = 0; i < n; i++) transform(re, im, i, n, n)
  const flux = re[0] ** 2
  for (let i = 0; i < re.length; i++) re[i] = (re[i] ** 2 + im[i] ** 2) / flux

  // Integrate a continuous band at different scales, then compress the
  // dynamic range of the PSF. The resulting colours are illustrative.
  const size = 944,
    data = Buffer.alloc(size * size * 3)
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++) {
      const x = i - size / 2,
        y = j - size / 2,
        r = Math.hypot(x, y)
      const fade = Math.max(0, Math.min(1, (size * 0.495 - r) / 82))
      for (let c = 0; c < 3; c++) {
        let light = 0
        for (let l = 0; l < 17; l++) {
          const scale = 0.759 + c * 0.085 + l * 0.0201
          const a = (x * scale + n) % n,
            b = (y * scale + n) % n
          const ix = Math.floor(a),
            iy = Math.floor(b),
            u = a - ix,
            v = b - iy
          const h = ((iy + 1) % n) * n,
            k = iy * n,
            next = (ix + 1) % n
          light += (re[k + ix] * (1 - u) + re[k + next] * u) * (1 - v) + (re[h + ix] * (1 - u) + re[h + next] * u) * v
        }
        const level = 1 - Math.exp(-Math.pow((light / 17) * 105000, 0.893))
        data[(j * size + i) * 3 + c] = Math.round(255 * fade * level)
      }
    }
  return { data, size }
}
