import * as T from 'three'

/** Spring bar: distance from the watch's centre line, and height above the middle of the movement. */
const PIN = [20.5, -1.3] as const
/**
 * Direction of the strap every three millimetres from the spring bar outwards; 0 points away
 * from the case, minus is down. The worn line follows the section of the wrist (arm_fit.py).
 */
const EVERY = 3
const WORN = {
  six: [-1.158, -1.158, -1.158, -1.158, -1.159, -1.218, -1.322, -1.41, -1.486, -1.668, -1.908, -2.097, -2.18, -2.227, -2.251, -2.287, -2.369, -2.504, -2.625, -2.707, -2.773, -2.861, -3.001, -3.12, -3.173, -3.2, -3.311, -3.462, -3.585, -3.718, -3.859, -4.017, -4.188, -4.327, -4.438, -4.541, -4.618, -4.695, -4.736],
  twelve: [-1.085, -1.085, -1.085, -1.085, -1.109, -1.217, -1.392, -1.512, -1.544, -1.568, -1.637, -1.712, -1.808, -1.914, -2.046, -2.2, -2.373, -2.515, -2.653, -2.776, -2.923, -3.05, -3.11, -3.133, -3.235, -3.38, -3.483, -3.554, -3.625, -3.734, -3.872, -3.974, -4.024, -4.048, -4.081, -4.147, -4.303, -4.528, -4.732],
}
const loose = (s: number) => -(34 + 52 * (1 - Math.exp(-s / 46))) * Math.PI / 180

/** One half of the strap. It is stored flat and bent here, so it can leave the wrist and open up. */
export class Strap {
  private readonly flat: Float32Array
  private readonly flatNormal: Float32Array
  private readonly geometry: T.BufferGeometry
  private shown = -1
  constructor(mesh: T.Mesh, private readonly half: 'six' | 'twelve') {
    const g = mesh.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal')
    this.flat = new Float32Array(p.count * 3); this.flatNormal = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) { this.flat.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); this.flatNormal.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3) }
    this.geometry = new T.BufferGeometry()
    this.geometry.setIndex(g.getIndex())
    this.geometry.setAttribute('position', new T.BufferAttribute(this.flat.slice(), 3)); this.geometry.setAttribute('normal', new T.BufferAttribute(this.flatNormal.slice(), 3))
    mesh.geometry = this.geometry; mesh.frustumCulled = false
  }
  /** 0 round the wrist, 1 lying open. */
  bend(open: number) {
    if (Math.abs(open - this.shown) < 5e-4) return
    this.shown = open
    const worn = WORN[this.half], N = 116, turn = new Float32Array(N + 1), out = new Float32Array(N + 1), up = new Float32Array(N + 1)
    out[0] = PIN[0]; up[0] = PIN[1]
    for (let s = 0; s <= N; s++) {
      const k = Math.min(worn.length - 1.0001, s / EVERY), i = Math.floor(k), a = worn[i] + (worn[i + 1] - worn[i]) * (k - i)
      turn[s] = a + (loose(s) - a) * open
      if (s) { const m = (turn[s] + turn[s - 1]) / 2; out[s] = out[s - 1] + Math.cos(m); up[s] = up[s - 1] + Math.sin(m) }
    }
    // Seen from the back the two halves are each other turned round, so six o'clock swaps left and right.
    const side = this.half === 'six' ? 1 : -1, P = this.geometry.getAttribute('position') as T.BufferAttribute, M = this.geometry.getAttribute('normal') as T.BufferAttribute
    const p = P.array as Float32Array, n = M.array as Float32Array, f = this.flat, g = this.flatNormal
    for (let i = 0; i < f.length; i += 3) {
      const s = Math.max(0, Math.min(N - .001, f[i + 1])), k = Math.floor(s), t = s - k, over = f[i + 1] - s
      const a = turn[k] + (turn[k + 1] - turn[k]) * t, c = Math.cos(a), z = Math.sin(a), h = f[i + 2]
      p[i] = -f[i] * side; p[i + 1] = (out[k] + (out[k + 1] - out[k]) * t + over * c - h * z) * side; p[i + 2] = -(up[k] + (up[k + 1] - up[k]) * t + over * z + h * c)
      n[i] = -g[i] * side; n[i + 1] = (g[i + 1] * c - g[i + 2] * z) * side; n[i + 2] = -(g[i + 1] * z + g[i + 2] * c)
    }
    P.needsUpdate = true; M.needsUpdate = true
  }
  dispose() { this.geometry.dispose() }
}
