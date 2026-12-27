/**
 * Prefilter a fixed studio panorama into the CubeUV layout used by Three.
 * This small environment is independent of the store, camera and time.
 * Construct it in one pass, without compiling a 256-tap reflection shader
 * or allocating intermediate half-float targets on the first WebGL frame.
 */
const FULL = 128
const ROW = 3 * FULL
const HEIGHT = FULL * 4
const roughness = [0, 0.1078, 0.1524, 0.21, 0.305, 0.4, 0.5333, 0.6667, 0.8, 1]
const count = [1, 3, 6, 12, 24, 32, 38, 48, 52, 64]

/** For V=N, reflect around GGX half-vectors. In local coordinates
 * tan(thetaH) = alpha sqrt(u/(1-u)); thetaL = 2 thetaH.
 * Weight each reflected sample by max(0, N dot L). */
function cone(layer: number) {
  const samples = count[layer]
  const result: number[] = []
  let sum = 0
  for (let i = 0; i < samples; i++) {
    const u = (i + 0.5) / samples
    const slope = roughness[layer] ** 2 * Math.sqrt(u / (1 - u))
    const inv = 1 / (1 + slope * slope),
      c = (1 - slope * slope) * inv
    if (c <= 0) break
    const s = 2 * slope * inv,
      phi = i * 2.3999632297
    result.push(s * Math.cos(phi), s * Math.sin(phi), c)
    sum += c
  }
  return { result, scale: 255 / sum }
}

/** The six orientations and the one-texel borders match CubeUVReflectionMapping.
 * Levels below 16 pixels share a strip of progressively softer 16 px faces. */
export function studioPixels(source: Uint8ClampedArray, w: number, h: number) {
  const image = new Uint8Array(ROW * HEIGHT * 4)
  const lut = Float32Array.from({ length: 256 }, (_, i) => {
    const x = i / 255
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
  })
  for (let layer = 0; layer < roughness.length; layer++) {
    const n = Math.max(16, FULL >> layer)
    const dx = 3 * 16 * Math.max(0, layer - 3),
      dy = 4 * (FULL - n)
    const { result: rays, scale } = cone(layer)
    for (let face = 0; face < 6; face++) {
      const base = dx + (face % 3) * n + (dy + (face > 2 ? n : 0)) * ROW
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const u = (2 * (x - 0.5)) / (n - 2) - 1,
            v = (2 * (y - 0.5)) / (n - 2) - 1
          const norm = 1 / Math.sqrt(1 + u * u + v * v)
          const nx = norm * (face === 0 ? 1 : face === 3 ? -1 : face === 5 ? u : -u)
          const ny = norm * (face === 1 ? 1 : face === 4 ? -1 : v)
          const nz = norm * (face === 0 ? u : face === 3 ? -u : face === 1 ? -v : face === 4 ? v : face === 2 ? 1 : -1)
          // A tangent circling the up axis. Even-sized faces never sample the pole exactly.
          const radius = Math.sqrt(nx * nx + nz * nz)
          const tx = -nz / radius,
            tz = nx / radius
          let red = 0,
            green = 0,
            blue = 0
          for (let j = 0; j < rays.length; j += 3) {
            const a = rays[j],
              b = rays[j + 1],
              c = rays[j + 2]
            const vx = nx * c + tx * a + ny * tz * b,
              vy = ny * c - radius * b,
              vz = nz * c + tz * a - ny * tx * b
            const col = Math.min(w - 1, Math.floor((Math.atan2(vz, vx) / (2 * Math.PI) + 0.5) * w))
            const row = Math.min(h - 1, Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, vy))) / Math.PI) * h))
            const start = (row * w + col) * 4
            red += lut[source[start]] * c
            green += lut[source[start + 1]] * c
            blue += lut[source[start + 2]] * c
          }
          const pixel = (base + y * ROW + x) * 4
          image[pixel] = Math.round(red * scale)
          image[pixel + 1] = Math.round(green * scale)
          image[pixel + 2] = Math.round(blue * scale)
          image[pixel + 3] = 255
        }
    }
  }
  return { image, width: ROW, height: HEIGHT }
}
