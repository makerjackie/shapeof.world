/** 224 fractional bits leave over 100 guard bits beyond a pixel at 10^32. */
const BITS = 224n
const UNIT = 1n << BITS
const SCALE = Number(UNIT)
const RADIUS_SQUARED = 4n * UNIT * UNIT

export type Site = { re: bigint; im: bigint }
export const fixed = (n: number) => BigInt(Math.round(n * SCALE))
export const real = (n: bigint) => Number(n) / SCALE
export const shift = (c: Site, x: number, y: number): Site => ({ re: c.re + fixed(x), im: c.im + fixed(y) })

function decimal(s: string) {
  const [whole, part = ''] = s.split('.')
  return BigInt(whole + part) * UNIT / 10n ** BigInt(part.length)
}
export function site(x: string, y: string): Site {
  return { re: decimal(x), im: decimal(y) }
}

/** Format the fixed-point coordinate directly. Converting the centre to
 * Number would discard most of the address after the 15th decade. */
export function coordinate(n: bigint, places: number) {
  const units = 10n ** BigInt(places)
  const a = ((n < 0n ? -n : n) * units + UNIT / 2n) / UNIT
  const decimal = (a % units).toString().padStart(places, '0')
  return (a && n < 0n ? '-' : '') + (a / units).toString() + '.' + decimal
}

export const LIMIT = 2048
export type Reference = {
  at: Site
  end: number
  /** Interleaved real and imaginary parts, including Z[0]. */
  orbit: Float64Array
}

/** Made once per reference in a worker. Round only the copy sent to the GPU. */
export function reference(at: Site, count = LIMIT): Reference {
  const orbit = new Float64Array((count + 1) * 2)
  let x = 0n, y = 0n, end = 0
  while (end < count) {
    const u = ((x * x - y * y) >> BITS) + at.re
    y = ((x * y) >> (BITS - 1n)) + at.im
    x = u
    ++end
    orbit[2 * end] = real(x)
    orbit[2 * end + 1] = real(y)
    if (x * x + y * y > RADIUS_SQUARED) break
  }
  return { at, end, orbit }
}

/** Linear part of one full return from a critical neighbourhood.
 * P_(C+d)^p(z) = Z[p] + U z² + V d + O((|z|² + |d|)²).
 * This is also the change of coordinates for registering the two islands. */
export function returnMap(ref: Reference, period: number) {
  let ux = 1, uy = 0, vx = 0, vy = 0
  for (let j = 0; j < period; j++) {
    const x = 2 * ref.orbit[2*j], y = 2 * ref.orbit[2*j+1]
    const v = x*vx - y*vy + 1
    vy = x*vy + y*vx
    vx = v
    if (!j) continue
    const u = x*ux - y*uy
    uy = x*uy + y*ux
    ux = u
  }
  return { ux, uy, vx, vy }
}

/**
 * Skip the common prefix of a whole viewport. For t = (c-C)/scale,
 * d = A t + B t² + D t³ + ... . Squaring Z+d gives the recursion below.
 * Accept a prefix only while the omitted powers at its widest corner
 * are tiny and no pixel can have crossed the escape circle.
 */
export function prefix(ref: Reference, scale: number, radius: number) {
  let ax = 0, ay = 0, bx = 0, by = 0, dx = 0, dy = 0, n = 0
  const r2 = radius * radius, r3 = r2 * radius
  for (; n + 1 < ref.end; n++) {
    const x = 2 * ref.orbit[2 * n], y = 2 * ref.orbit[2 * n + 1]
    const a = x * ax - y * ay + scale, b = x * ay + y * ax
    const p = x * bx - y * by + ax * ax - ay * ay, q = x * by + y * bx + 2 * ax * ay
    const u = x * dx - y * dy + 2 * (ax * bx - ay * by), v = x * dy + y * dx + 2 * (ax * by + ay * bx)
    const first = (Math.abs(a) + Math.abs(b)) * radius
    const second = (Math.abs(p) + Math.abs(q)) * r2
    const third = (Math.abs(u) + Math.abs(v)) * r3
    const bound = first + second + third
    const zx = ref.orbit[2 * n + 2], zy = ref.orbit[2 * n + 3]
    if (second > first * .0001 || third > first * .00000001 ||
      bound > .0001 * Math.max(Math.abs(zx), Math.abs(zy)) || zx * zx + zy * zy >= (2 - bound) ** 2) break
    ax = a; ay = b; bx = p; by = q; dx = u; dy = v
  }
  return { n, ax, ay, bx, by, dx, dy }
}
