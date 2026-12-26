import { DX, NX, NY, NZ, X0, Y0, Z0, makeVolume } from './anatomy'

/**
 * A dual vertex in every cell crossed by an isosurface. A shared quad around
 * each crossing grid edge seals the mesh, including the gap between the roots.
 * Only two cross-sections of vertex indices need to survive at once.
 */
export function contours(field: Uint8Array, channel: 0 | 2) {
  const stride = NX * NY
  const pos: number[] = [],
    index: number[] = []
  const ids = new Int32Array(2 * stride),
    samples = new Int16Array(8)
  const offsets = [0, 1, NX, NX + 1, stride, stride + 1, stride + NX, stride + NX + 1].map((n) => n * 4)
  const edges = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7]
  function quad(a: number, b: number, c: number, d: number, positive: boolean) {
    if (positive) index.push(a, b, c, a, c, d)
    else index.push(a, d, c, a, c, b)
  }
  for (let k = 0; k < NZ - 1; k++) {
    const plane = (k & 1) * stride,
      behind = plane === 0 ? stride : -stride
    for (let j = 0; j < NY - 1; j++) {
      const row = k * stride + j * NX
      for (let i = 0; i < NX - 1; i++) {
        const n = (i + row) * 4 + channel,
          start = field[n] < 128
        // Skip uniform cells without touching a second array.
        if (
          start === field[n + 4] < 128 &&
          start === field[n + NX * 4] < 128 &&
          start === field[n + (NX + 1) * 4] < 128 &&
          start === field[n + stride * 4] < 128 &&
          start === field[n + (stride + 1) * 4] < 128 &&
          start === field[n + (stride + NX) * 4] < 128 &&
          start === field[n + (stride + NX + 1) * 4] < 128
        )
          continue
        for (let c = 0; c < 8; c++) samples[c] = field[n + offsets[c]] * 2 - 255
        let x = 0,
          y = 0,
          z = 0,
          count = 0
        for (let e = 0; e < edges.length; e += 2) {
          const a = edges[e],
            b = edges[e + 1]
          if (samples[a] < 0 === samples[b] < 0) continue
          const t = samples[a] / (samples[a] - samples[b])
          x += (a & 1) + (e < 8 ? t : 0)
          y += ((a >> 1) & 1) + (e >= 8 && e < 16 ? t : 0)
          z += (a >> 2) + (e >= 16 ? t : 0)
          count++
        }
        const p = plane + j * NX + i,
          v = pos.length / 3
        ids[p] = v
        pos.push(X0 + (i + x / count) * DX, Y0 + (j + y / count) * DX, Z0 + (k + z / count) * DX)
        if (j && k && start !== samples[1] < 0) quad(v, ids[p - NX], ids[p - NX + behind], ids[p + behind], start)
        if (i && k && start !== samples[2] < 0) quad(v, ids[p + behind], ids[p + behind - 1], ids[p - 1], start)
        if (i && j && start !== samples[4] < 0) quad(v, ids[p - 1], ids[p - NX - 1], ids[p - NX], start)
      }
    }
  }
  // Relax the quantised edge averages while keeping the occlusal grooves.
  const xyz = new Float32Array(pos),
    sums = new Float32Array(xyz.length),
    counts = new Uint8Array(xyz.length / 3)
  function add(a: number, b: number) {
    counts[a]++
    for (let c = 0; c < 3; c++) sums[3 * a + c] += xyz[3 * b + c]
  }
  for (let pass = 0; pass < 3; pass++) {
    sums.fill(0)
    counts.fill(0)
    for (let i = 0; i < index.length; i += 3) {
      add(index[i], index[i + 1])
      add(index[i + 1], index[i + 2])
      add(index[i + 2], index[i])
    }
    for (let i = 0; i < xyz.length; i++) xyz[i] += (sums[i] / counts[Math.floor(i / 3)] - xyz[i]) * 0.55
  }
  // The smaller pulp fits in a 16-bit index. The exterior needs 32 bits.
  const indices = xyz.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index)
  return { xyz, indices }
}

export type Contour = ReturnType<typeof contours>
export function buildAnatomy() {
  const field = makeVolume()
  return { field, exterior: contours(field, 0), pulp: contours(field, 2) }
}
export type PreparedAnatomy = ReturnType<typeof buildAnatomy>
