/**
 * The public sample is also a numerical test input. Browser gradients and
 * path coverage vary slightly, so rasterize this one drawing on a fixed grid.
 * Its exact RGB values feed both the on-screen canvas and the area sampler.
 */
export const artWidth = 840, artHeight = 588

type Point = readonly [number, number]
type Segment = Point | readonly [number, number, number, number] |
  readonly [number, number, number, number, number, number]
type Ink = number | ((x: number, y: number) => number)

function gradient(stops: readonly Point[]) {
  const table = new Uint32Array(2049)
  let n = 1
  for (let i = 0; i < table.length; i++) {
    const t = i / 2048
    while (stops[n][0] < t) n++
    const [s, a] = stops[n - 1], [e, b] = stops[n]
    const f = (t - s) / (e - s)
    const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - f) + ((b >> shift) & 255) * f)
    table[i] = channel(16) << 16 | channel(8) << 8 | channel(0)
  }
  return (t: number) => table[Math.min(2048, Math.max(0, Math.round(t * 2048)))]
}

/** A pair of coordinates gives a line end. Two or three pairs give quadratic
 * or cubic control points followed by the end. Close the last edge implicitly. */
function outline(start: Point, segments: Segment[]) {
  const points: Point[] = [start]
  for (const s of segments) {
    if (s.length === 2) { points.push(s); continue }
    const [x, y] = points[points.length - 1]
    for (let i = 1; i <= 48; i++) {
      const t = i / 48, u = 1 - t
      points.push(s.length === 4
        ? [u*u*x + 2*u*t*s[0] + t*t*s[2], u*u*y + 2*u*t*s[1] + t*t*s[3]]
        : [u*u*u*x + 3*u*u*t*s[0] + 3*u*t*t*s[2] + t*t*t*s[4],
           u*u*u*y + 3*u*u*t*s[1] + 3*u*t*t*s[3] + t*t*t*s[5]])
    }
  }
  return points
}

export function paintStillLife(rgba: Uint8ClampedArray) {
  const w = artWidth, h = artHeight
  if (rgba.length !== w * h * 4) throw new RangeError('artwork size')
  const sunset = gradient([[0, 0xffe3aa], [.42, 0xeeab64], [1, 0x9f5047]])
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const rgb = sunset(((x + .5) * w + (y + .5) * h) / (w*w + h*h))
      rgba[i++] = rgb >> 16
      rgba[i++] = (rgb >> 8) & 255
      rgba[i++] = rgb & 255
      rgba[i++] = 255
    }
  }

  // Integrate edge coverage over four horizontal slices through each pixel.
  const coverage = new Float32Array(w)
  const order = (a: number, b: number) => a - b
  function fill(points: Point[], ink: Ink, opacity: number) {
    const scan: number[][] = []
    let lo = h, hi = 0
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length]
      const [p, q] = a[1] < b[1] ? [a, b] : [b, a]
      if (p[1] === q[1]) continue
      const start = Math.max(0, Math.ceil(p[1] * 4 - .5)), end = Math.min(4*h, Math.ceil(q[1] * 4 - .5))
      const slope = (q[0] - p[0]) / (q[1] - p[1])
      for (let r = start; r < end; r++) {
        const x = p[0] + ((r + .5) / 4 - p[1]) * slope
        const row = scan[r] ??= []
        row.push(Math.max(0, Math.min(w, x)))
      }
      lo = Math.min(lo, Math.floor(start / 4))
      hi = Math.max(hi, Math.ceil(end / 4))
    }
    for (let y = lo; y < hi; y++) {
      let left = w, right = 0
      for (let r = 4*y; r < 4*y + 4; r++) {
        const cuts = scan[r]
        if (!cuts) continue
        cuts.sort(order)
        for (let j = 0; j + 1 < cuts.length; j += 2) {
          const x0 = cuts[j], x1 = cuts[j+1]
          const start = Math.floor(x0), end = Math.ceil(x1)
          left = Math.min(left, start)
          right = Math.max(right, end)
          for (let x = start; x < end; x++) coverage[x] += Math.min(x + 1, x1) - Math.max(x, x0)
        }
      }
      for (let x = left, i = (y*w + left)*4; x < right; x++, i+=4) {
        const a = coverage[x] * .25 * opacity
        coverage[x] = 0
        if (!a) continue
        const rgb = typeof ink === 'number' ? ink : ink(x + .5, y + .5)
        rgba[i]   = (1-a) * rgba[i]   + a * (rgb >> 16)
        rgba[i+1] = (1-a) * rgba[i+1] + a * ((rgb >> 8) & 255)
        rgba[i+2] = (1-a) * rgba[i+2] + a * (rgb & 255)
      }
    }
  }
  function ellipse(x: number, y: number, a: number, b: number, colour: number, opacity = 1) {
    const points: Point[] = []
    for (let i = 0; i < 128; i++) {
      const t = i * Math.PI / 64
      points.push([x + Math.round(a * 256 * Math.cos(t)) / 256, y + Math.round(b * 256 * Math.sin(t)) / 256])
    }
    fill(points, colour, opacity)
  }
  const shape = (ink: Ink, start: Point, ...segments: Segment[]) => fill(outline(start, segments), ink, 1)

  ellipse(710, 122, 283, 283, 0xf9c982)
  shape(0x186473, [0,345], [840,305], [840,588], [0,588])
  shape(0x3e9491, [0,398], [550,354], [840,588], [0,588])
  for (let x = -460; x < w; x += 68) {
    fill([[x,399], [x+18,398], [x+268,588], [x+248,588]], 0x87c4a9, 110/255)
  }
  ellipse(472, 489, 293, 54, 0x16424b, 176/255)
  ellipse(410, 483, 185, 32, 0x181e33, 166/255)

  // Two-circle radial gradient, from (293,197,r=20) to (380,238,r=293).
  const red = gradient([[0,0xffac54], [.34,0xff5d35], [.67,0xd02131], [1,0x641833]])
  const apple = (x: number, y: number) => {
    const dx = x - 293, dy = y - 197
    const A = 273*273 - 87*87 - 41*41, B = dx*87 + dy*41 + 20*273
    return red((Math.sqrt(Math.max(0, B*B + A*(dx*dx + dy*dy - 400))) - B) / A)
  }
  shape(apple, [408,155], [294,95,177,173,199,313], [215,420,283,531,370,487],
    [404,473,436,487], [542,529,635,345,603,230], [581,150,497,113,408,155])
  fill(outline([220,320], [[247,427,320,474,415,444], [521,412,578,321,592,243],
    [611,323,551,503,458,482], [394,453,363,481], [297,500,244,412,220,320]]), 0x97132d, 112/255)
  fill(outline([330,200], [[271,205,243,256,248,313], [261,345,278,292],
    [283,239,340,219], [359,204,330,200]]), 0xfff3c2, 191/255)
  ellipse(302, 264, 8, 12, 0xfff6e4)
  shape(0x8c2428, [356,172], [402,204,464,168], [391,182,356,172])
  shape(0x633025, [411,183], [413,114,355,57], [383,46], [428,102,423,182])
  shape(0x0d5946, [413,127], [464,11,594,61], [535,157,413,127])
  shape(0x499041, [416,127], [504,74,594,61], [537,139,416,127])
  shape(0xc4ce64, [411,130], [499,67,579,65], [481,85,411,137])
}
