/** The Milky Way behind the hole: two photographs without their bright stars, and 240 000 stars that are drawn one by one. See SOURCE.md for the names of the photographers. */
import { FULL, makeProgram, useProgram, type Program, type Target, type Values } from './gl'
import { Lens, SAMPLES } from './lens'
import { LOOK, skyFS, starFS, starVS } from './sky-shaders'

export type V3 = [number, number, number]
export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const norm = (a: ArrayLike<number>): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const sum = (...parts: [number, V3][]): V3 => { const o: V3 = [0, 0, 0]; for (const [k, v] of parts) for (let i = 0; i < 3; i++) o[i] += k * v[i]; return o }
/** Where the detailed picture of the centre sits. The sky's x points at the centre of the Milky Way, its z at the northern pole. */
const PATCH = { uPc: [.9823574395995557, -.11355185268810905, .14859285855822085], uPr: [-.18677361255678668, -.5555215100434794, .8102539537277803], uPu: [.009459308425714838, .8237122244024977, .5669291779878655], uPh: [.3066851700379009, .17490638603724037] }

type Cell = { from: number; to: number; c: V3; r: number }
type Stars = { list: Cell[]; flux: Float32Array; data: Uint8Array }
const GRID = 8
/** Undoes the packing (distances between neighbours on a 14-bit grid, then colour and brightness) and sorts the stars into 384 patches, brightest first, so only what can reach the screen is drawn. */
function sortStars(packed: ArrayBuffer): Stars {
  const b = new Uint8Array(packed), n = new DataView(packed).getUint32(0, true), x = new Uint16Array(n), y = new Uint16Array(n), rgbm = new Uint8Array(4 * n); let key = 0
  for (let i = 0; i < n; i++) { key += b[4 + i] | b[4 + n + i] << 8 | b[4 + 2 * n + i] << 16; x[i] = key & 16383; y[i] = key >>> 14; for (let k = 0; k < 4; k++) rgbm[4 * i + k] = b[4 + (3 + k) * n + i] }
  const D = new Float32Array(n * 3), id = new Uint16Array(n), count = new Uint32Array(6 * GRID * GRID + 1), byLight = new Uint32Array(n), tally = new Uint32Array(257), short = (v: number) => Math.round((v + .5) / 8192 * 32767 - 32767)
  const patch = (d: V3) => { const m = d.map(Math.abs), k = m[0] >= m[1] && m[0] >= m[2] ? 0 : m[1] >= m[2] ? 1 : 2, q = (v: number) => Math.min(GRID - 1, Math.floor((Math.atan(v / m[k]) * 4 / Math.PI + 1) / 2 * GRID)); return ((d[k] > 0 ? 0 : 3) + k) * GRID * GRID + q(d[(k + 1) % 3]) * GRID + q(d[(k + 2) % 3]) }
  for (let i = 0; i < n; i++) tally[256 - rgbm[4 * i + 3]]++
  for (let i = 1; i < 257; i++) tally[i] += tally[i - 1]
  for (let i = 0; i < n; i++) byLight[tally[255 - rgbm[4 * i + 3]]++] = i
  for (let i = 0; i < n; i++) { let X = short(x[i]) / 32767, Y = short(y[i]) / 32767; const z = 1 - Math.abs(X) - Math.abs(Y); if (z < 0) { const was = X; X = (1 - Math.abs(Y)) * (was >= 0 ? 1 : -1); Y = (1 - Math.abs(was)) * (Y >= 0 ? 1 : -1) } const d = norm([X, Y, z]); D.set(d, 3 * i); count[(id[i] = patch(d)) + 1]++ }
  for (let i = 1; i < count.length; i++) count[i] += count[i - 1]
  const at = count.slice(), data = new Uint8Array(n * 8), short16 = new Int16Array(data.buffer), flux = new Float32Array(n), mid = new Float64Array(count.length * 3), wide = new Float32Array(count.length)
  for (let o = 0; o < n; o++) { const i = byLight[o], j = at[id[i]]++; short16[4 * j] = short(x[i]); short16[4 * j + 1] = short(y[i]); data.set(rgbm.subarray(4 * i, 4 * i + 4), 8 * j + 4); flux[j] = 2 ** (rgbm[4 * i + 3] / 255 * 14 - 6); for (let k = 0; k < 3; k++) mid[3 * id[i] + k] += D[3 * i + k] }
  const middles = Array.from({ length: count.length - 1 }, (_, c) => norm([mid[3 * c], mid[3 * c + 1], mid[3 * c + 2]]))
  for (let i = 0; i < n; i++) wide[id[i]] = Math.max(wide[id[i]], Math.acos(Math.min(1, dot([D[3 * i], D[3 * i + 1], D[3 * i + 2]], middles[id[i]]))))
  return { list: middles.flatMap((c, i) => count[i + 1] > count[i] ? [{ from: count[i], to: count[i + 1], c, r: wide[i] + .002 }] : []), flux, data }
}

/** Reads a .gz file, whether or not the server has already unpacked it on the way. */
async function unpack(answer: Response) {
  const data = await answer.arrayBuffer(), start = new Uint8Array(data, 0, 2)
  return start[0] === 0x1f && start[1] === 0x8b ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
}

export class Sky {
  /** 0 to 1: the pictures fade in as they arrive. */
  light = 0
  ready = false
  readonly lens = new Lens()
  private readonly P: Record<'sky' | 'dot' | 'arc', Program>
  private readonly forward: WebGLTexture
  private readonly back: WebGLTexture
  private pictures: WebGLTexture[] = []
  private stars: Stars | null = null
  private dust: WebGLBuffer | null = null
  private vaoDot: WebGLVertexArrayObject | null = null
  private vaoArc: WebGLVertexArrayObject | null = null
  private readonly stop = new AbortController()

  constructor(private readonly gl: WebGL2RenderingContext, private readonly bare: WebGLVertexArrayObject, private readonly small: boolean) {
    this.P = { sky: makeProgram(gl, 'sky', FULL, skyFS), dot: makeProgram(gl, 'dot', starVS(0), starFS(0)), arc: makeProgram(gl, 'arc', starVS(1), starFS(1)) }
    const table = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, SAMPLES, 1); return t }
    this.forward = table(); this.back = table()
  }
  get programs() { return Object.values(this.P) }

  async load(folder: string) {
    const gl = this.gl, { signal } = this.stop, get = async (name: string) => { const answer = await fetch(folder + name, { signal }); if (!answer.ok) throw new Error(`${name}: ${answer.status}`); return answer }
    const picture = async (name: string) => { const b = await createImageBitmap(await (await get(name)).blob(), { colorSpaceConversion: 'none' }), max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, this.small ? 4096 : 16384); return b.width > max ? createImageBitmap(b, { resizeWidth: max, resizeHeight: Math.round(b.height * max / b.width), resizeQuality: 'high' }) : b }
    const [a, b, c, packed] = await Promise.all([picture('sky.webp'), picture('centre.webp'), picture('grain.webp'), get('stars.gz').then(unpack)])
    if (signal.aborted || gl.isContextLost()) return
    const wide = gl.getExtension('EXT_texture_filter_anisotropic')
    const send = (image: ImageBitmap, format: number, wrap: number, wrapT: number) => {
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT)
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(image.width, image.height))) + 1, format, image.width, image.height); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D)
      if (wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(wide.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)); image.close(); return t
    }
    this.pictures = [send(a, gl.SRGB8_ALPHA8, gl.REPEAT, gl.CLAMP_TO_EDGE), send(b, gl.SRGB8_ALPHA8, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE), send(c, gl.RGBA8, gl.REPEAT, gl.REPEAT)]
    const stars = this.stars = sortStars(packed); this.dust = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.dust); gl.bufferData(gl.ARRAY_BUFFER, stars.data, gl.STATIC_DRAW)
    const layout = (each: number) => { const v = gl.createVertexArray()!; gl.bindVertexArray(v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.SHORT, true, 8, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 8, 4); gl.vertexAttribDivisor(0, each); gl.vertexAttribDivisor(1, each); return v }
    this.vaoDot = layout(0); this.vaoArc = layout(1); gl.bindVertexArray(this.bare); this.ready = true
  }

  /** The table of bending for an eye at r (in radii of the hole). */
  update(r: number) { const gl = this.gl; if (this.lens.update(r)) for (const [t, data] of [[this.forward, this.lens.forward], [this.back, this.lens.back]] as const) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SAMPLES, 1, gl.RGBA, gl.FLOAT, data) } }

  /** cam: the eye's right, up and forward in the frame of the sky; hole: the way to the hole there; tan: tangents of a quarter of the view; dpr: pixels drawn for each pixel of the page. */
  draw(target: Target, cam: number[], hole: V3, tan: [number, number], dpr: number) {
    const gl = this.gl, { width: W, height: H } = target; target.bind(); gl.disable(gl.BLEND); if (!this.ready || this.light <= 0) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return }
    const common: Values = { uForward: this.forward, uBack: this.back, uShadow: this.lens.shadow, uLmax: this.lens.span, uCam: cam, uTan: tan, uHole: hole, uRes: [W, H] }
    useProgram(gl, this.P.sky, { ...common, uSky: this.pictures[0], uCore: this.pictures[1], uFine: this.pictures[2], uWob: LOOK.wobble / 360, uGrain: LOOK.grain, uPx: 2 * tan[1] / H, uExposure: LOOK.exposure * this.light, ...PATCH }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    const stars = this.stars!, { lens } = this, f: V3 = [cam[6], cam[7], cam[8]], focal = H / 4 / tan[1], size = LOOK.starSize * Math.PI / 180, point = LOOK.point * Math.max(1, dpr * .8), half = 2 * Math.atan(Math.hypot(...tan)) + .02
    const faintest = .004 * 6.2832 * point * point / ((focal / 2005) ** 2 * LOOK.stars), runs: [number, number][][] = [[], []], arcs: Cell[] = [], table = lens.back, at = (th: number) => { const x = Math.min(SAMPLES - 1.001, Math.max(0, (th + Math.PI) / (2 * Math.PI) * (SAMPLES - 1))), i = x | 0, t = x - i; return [table[4 * i] + (table[4 * i + 4] - table[4 * i]) * t, table[4 * i + 1] + (table[4 * i + 5] - table[4 * i + 1]) * t] }
    const brighter = (c: Cell, least: number) => { let a = c.from, b = c.to; while (a < b) { const m = (a + b) >> 1; if (stars.flux[m] > least) a = m + 1; else b = m } return a - c.from }, aside = Math.acos(Math.max(-1, Math.min(1, dot(hole, f))))
    for (const c of stars.list) {
      const ct = Math.max(-1, Math.min(1, dot(c.c, hole))), th = Math.acos(ct), near = Math.max(.004, th - c.r), sn = Math.sin(Math.min(near, 1.57)), A = at(th)[0], e = norm(sum([1, c.c], [-ct, hole])), image = sum([Math.cos(A), hole], [Math.sin(A), e]), [a1, m1] = at(near), wide = Math.max(1, Math.sin(a1) / sn)
      if (th < c.r + .35 || Math.acos(Math.max(-1, Math.min(1, dot(image, f)))) < half + c.r * wide) { const n = brighter(c, faintest / Math.max(1, m1 * wide)); if (n) runs[0].push([c.from, n]) }
      // The second image, on the far side of the hole, inside the ring.
      if (aside < half + lens.ring) { const [a2, m2] = at(-near), n = brighter(c, faintest / (m2 * Math.sin(a2) / sn)); if (n) runs[1].push([c.from, n]) }
      if (th < c.r + .05) arcs.push(c)
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dust) // The arcs move their pointers, and the lines drawn elsewhere leave their own buffer here.
    for (const kind of ['dot', 'arc'] as const) for (const image of [0, 1]) {
      useProgram(gl, this.P[kind], { ...common, uFocal: focal, uGain: LOOK.stars * this.light, uSize: size, uPsf: point, uImg: image ? -1 : 1 }); gl.bindVertexArray(kind === 'dot' ? this.vaoDot : this.vaoArc)
      if (kind === 'dot') for (const [i, n] of runs[image]) gl.drawArrays(gl.POINTS, i, n)
      else for (const c of arcs) { gl.vertexAttribPointer(0, 2, gl.SHORT, true, 8, 8 * c.from); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 8, 8 * c.from + 4); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.to - c.from) }
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.bare)
  }
  dispose() { this.stop.abort() }
}
