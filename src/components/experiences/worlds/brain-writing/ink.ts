/** Gold: the wire that leaves the arrays, and the letters it turns into. */
import * as T from 'three'
import type { Path, Point } from './mind'
import { room } from './studio'

const gold = /* glsl */`${room}
varying vec3 vN, vP; varying float vT, vThin; uniform float uPen, uShow, uGlow, uChalk, uLift;
void main() {
  if (vT > uPen) discard; if (uChalk > .5) { gl_FragColor = vec4(vec3(.92, .88, .80) * (.50 + .35 * normalize(vN).y), uShow * .9); return; } vec3 n = normalize(vN), v = normalize(-vP); float f = clamp(1. - dot(n, v), 0., 1.); vec3 tint = mix(vec3(1., .60, .20), vec3(1., .86, .62), f * f * f);
  vec3 r = reflect(-v, n); float lit = max(dot(n, KEY), 0.);
  // Polished metal: the dark room behind the eye in the middle, the window along one side, a lit body under both.
  vec3 c = tint * (around(r, .14) * 1.35 * (1. - .75 * smoothstep(.45, .97, r.z)) + around(n, .9) * .3) + vec3(.80, .40, .095) * (.05 + .95 * lit * lit + .25 * lit); float fresh = exp(-(uPen - vT) * uGlow); c += vec3(1., .62, .22) * fresh * 1.6; gl_FragColor = vec4(c * uLift * mix(1., .55, vThin), uShow);
}`
/** One letter, or a row of them, laid out in units of the letter's height and in seconds from the first touch of the pen. */
export type Stroke = { points: Point[]; /** Second at which the pen passes each point. */ at: number[]; lift: [number, number] | null; /** More than one, for lines with many strokes. */ lifts?: [number, number][] }
export const strokeOf = (p: Path, points = p.points, start = 0): Stroke => ({ points, at: points.map((_, i) => start + i / 100), lift: p.lift ? [p.lift[0] - p.from, p.lift[1] - p.from] : null })

/** Places where the pen turns back on itself within the width of its own line. */
export function turns(P: Point[], along: number[], reach: number) {
  const n = P.length, bend = new Float32Array(n).fill(1), out: number[] = []; let a = 0, b = 0
  for (let i = 1; i < n - 1; i++) { while (a < i && along[i] - along[a + 1] > reach) a++; while (b < n - 1 && along[b] - along[i] < reach) b++; if (along[i] - along[a] < reach * 0.3 || along[b] - along[i] < reach * 0.3) continue; const x0 = P[i][0] - P[a][0], y0 = P[i][1] - P[a][1], x1 = P[b][0] - P[i][0], y1 = P[b][1] - P[i][1]; bend[i] = (x0 * x1 + y0 * y1) / ((Math.hypot(x0, y0) * Math.hypot(x1, y1)) || 1) }
  for (let i = 1; i < n - 1; i++) { if (bend[i] > -0.2) continue; let best = true; for (let j = i - 1; j > 0 && along[i] - along[j] < reach; j--) if (bend[j] <= bend[i]) { best = false; break } for (let j = i + 1; best && j < n && along[j] - along[i] < reach; j++) if (bend[j] < bend[i]) best = false; if (best) out.push(i) }
  return out
}
export class Ink {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly uniforms: Record<string, T.IUniform> = { uPen: { value: 0 }, uShow: { value: 1 }, uGlow: { value: 5 }, uAmber: { value: 0 }, uChalk: { value: 0 }, uLift: { value: 1 } }
  strokes: Stroke[] = []
  constructor(private sides = 10) {
    this.mesh = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, vertexShader: 'attribute float aT, aThin; varying vec3 vN, vP; varying float vT, vThin; void main() { vT = aT; vThin = aThin; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: gold }))
    this.mesh.frustumCulled = false
  }
  /** Thick is the pen's width as a share of the letter's height. */
  write(strokes: Stroke[], thick = 0.034) {
    this.strokes = strokes; const S = this.sides, pos: number[] = [], nor: number[] = [], t: number[] = [], thin: number[] = [], ix: number[] = []
    for (const s of strokes) {
      const P = s.points, n = P.length; if (n < 3) continue; const speed = P.map((_, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(n - 1, i + 2)]; return Math.hypot(b[0] - a[0], b[1] - a[1]) }), mean = speed.reduce((a, b) => a + b, 0) / n || 1, along = [0]; for (let i = 1; i < n; i++) along.push(along[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
      const lifts = s.lifts ?? (s.lift ? [s.lift] : []), cuts = [0, ...turns(P, along, thick * 1.3), n - 1]
      // Where the pen turns back on itself the line is made of two pieces, each with round ends; a single tube would crumple.
      for (let c = 1; c < cuts.length; c++) {
        const s0 = along[cuts[c - 1]], s1 = along[cuts[c]], long = s1 - s0; if (long < thick * 1.4 && cuts.length > 2) continue
        let at = cuts[c - 1]; const seek = (v: number) => { v = Math.min(s1, Math.max(s0, v)); while (at < cuts[c] - 1 && along[at + 1] < v) at++; while (at > cuts[c - 1] && along[at] > v) at--; return at + Math.min(1, Math.max(0, (v - along[at]) / (along[at + 1] - along[at] || 1))) }
        const spot = (i: number): Point => { const k = Math.min(n - 2, Math.floor(i)), f = i - k; return [P[k][0] + (P[k + 1][0] - P[k][0]) * f, P[k][1] + (P[k + 1][1] - P[k][1]) * f] }
        // Rings at even distances along the line, closer together in the round ends.
        const cap = Math.min(thick * 1.1, long / 2), rings: number[] = [], bow = [0.004, 0.06, 0.2, 0.42, 0.7, 1]; for (const k of bow) rings.push(s0 + k * cap); const steps = Math.max(1, Math.ceil((long - 2 * cap) / (thick * 0.4))); for (let k = 1; k < steps; k++) rings.push(s0 + cap + (k / steps) * (long - 2 * cap)); for (const k of [...bow].reverse()) rings.push(s1 - k * cap)
        const base = pos.length / 3
        rings.forEach((v, ring) => {
          const i = seek(v), p = spot(i), a = spot(seek(v - thick * 0.6)), b = spot(seek(v + thick * 0.6)), x = (p[0] * 2 + a[0] + b[0]) / 4, y = (p[1] * 2 + a[1] + b[1]) / 4; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l
          let up = 0; for (const [a0, b0] of lifts) if (i > a0 && i < b0) up = Math.max(up, Math.min(1, s.lifts ? 1 : (i - a0) / 4, s.lifts ? 1 : (b0 - i) / 4)); const k0 = Math.min(n - 1, Math.round(i)), left = cap > 0 ? Math.min(1, Math.min(v - s0, s1 - v) / cap) : 1, round = Math.sqrt(Math.max(0, 1 - (1 - left) ** 2)), r = thick * (1.28 - 0.4 * Math.min(1.7, speed[k0] / mean)) * (1 - 0.8 * up) * round, slant = (1 - left) * (v - s0 < s1 - v ? -1 : 1), time = s.at[Math.floor(i)] + ((s.at[Math.min(n - 1, Math.floor(i) + 1)] ?? 0) - s.at[Math.floor(i)]) * (i - Math.floor(i))
          // Later strokes lie on top of earlier ones.
          const lift = thick * 1.5 * (i / n - 0.5)
          for (let k = 0; k < S; k++) { const q = (k / S) * Math.PI * 2, c = Math.cos(q), z = Math.sin(q); pos.push(x - ty * c * r, y + tx * c * r, z * r * 0.8 + lift); nor.push(-ty * c * 0.8 * round + tx * slant, tx * c * 0.8 * round + ty * slant, z * round); t.push(time); thin.push(up) }
          if (ring) for (let k = 0; k < S; k++) { const a0 = base + (ring - 1) * S + k, a1 = base + (ring - 1) * S + ((k + 1) % S), b0 = a0 + S, b1 = a1 + S; ix.push(a0, b0, a1, a1, b0, b1) }
        })
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(t, 1)); g.setAttribute('aThin', new T.Float32BufferAttribute(thin, 1)); g.setIndex(ix); this.mesh.geometry.dispose(); this.mesh.geometry = g
  }
  get length() { const s = this.strokes[this.strokes.length - 1]; return s ? s.at[s.at.length - 1] : 0 }
  /** Where the pen is at a moment, gliding from the end of one letter to the start of the next. */
  tip(time: number): Point {
    let last: Point = this.strokes[0]?.points[0] ?? [0, 0], when = 0
    for (const s of this.strokes) { const n = s.at.length; if (time < s.at[0]) { const f = Math.min(1, Math.max(0, (time - when) / Math.max(0.01, s.at[0] - when))), e = f * f * (3 - 2 * f); return [last[0] + (s.points[0][0] - last[0]) * e, last[1] + (s.points[0][1] - last[1]) * e] } if (time <= s.at[n - 1]) { const x = ((time - s.at[0]) / (s.at[n - 1] - s.at[0])) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i; return [s.points[i][0] + (s.points[i + 1][0] - s.points[i][0]) * f, s.points[i][1] + (s.points[i + 1][1] - s.points[i][1]) * f] } last = s.points[n - 1]; when = s.at[n - 1] }
    return last
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

const RINGS = 72, AROUND = 7, BEADS = 46
/** The bundle of hair-thin gold wires: from both arrays into one, through the air and to the pen. Spikes run along it as bright grains. */
export class Wire {
  readonly group = new T.Group()
  readonly uniforms: Record<string, T.IUniform> = { uPen: { value: 9 }, uShow: { value: 1 }, uGlow: { value: 60 }, uAmber: { value: 0 }, uChalk: { value: 0 }, uLift: { value: 1 } }
  private tubes: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = []
  private beads: T.InstancedMesh<T.SphereGeometry, T.ShaderMaterial>
  private grains: { on: number; u: number }[] = Array.from({ length: BEADS }, () => ({ on: 0, u: 2 }))
  private curves: T.CatmullRomCurve3[] = []
  constructor() {
    const ix: number[] = []; for (let i = 1; i < RINGS; i++) for (let k = 0; k < AROUND; k++) { const a = (i - 1) * AROUND + k, b = (i - 1) * AROUND + ((k + 1) % AROUND); ix.push(a, a + AROUND, b, b, a + AROUND, b + AROUND) }
    const m = new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, vertexShader: 'varying vec3 vN, vP; varying float vT, vThin; void main() { vT = 0.; vThin = 0.; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: gold })
    for (let c = 0; c < 2; c++) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(RINGS * AROUND * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(RINGS * AROUND * 3), 3).setUsage(T.DynamicDrawUsage)); g.setIndex(ix); const t = new T.Mesh(g, m); t.frustumCulled = false; this.tubes.push(t); this.group.add(t); this.curves.push(new T.CatmullRomCurve3([], false, 'centripetal')) }
    this.beads = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uShow; void main() { gl_FragColor = vec4(vec3(4.2, 2.7, 1.1), uShow); }' }), BEADS); this.beads.frustumCulled = false; this.group.add(this.beads)
  }
  /** Lays the wires through these places. Everything is in the camera's own space. */
  lay(paths: T.Vector3[][], radius: number) {
    const o = new T.Vector3(), p = new T.Vector3(), t = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0.2, 0.9, 0.38).normalize()
    paths.forEach((path, c) => {
      const curve = this.curves[c]; curve.points = path; const pos = this.tubes[c].geometry.getAttribute('position') as T.BufferAttribute, nor = this.tubes[c].geometry.getAttribute('normal') as T.BufferAttribute
      for (let i = 0; i < RINGS; i++) { const u = i / (RINGS - 1); curve.getPoint(u, p); curve.getPoint(Math.min(1, u + 0.01), t); if (u > 0.99) { curve.getPoint(u - 0.01, o); t.copy(p).sub(o) } else t.sub(p); t.normalize(); a.crossVectors(t, up).normalize(); b.crossVectors(t, a); const r = radius * (0.72 + 0.28 * Math.min(1, u * 5)) * (0.55 + 0.45 * Math.min(1, (1 - u) * 8)); for (let k = 0; k < AROUND; k++) { const q = (k / AROUND) * Math.PI * 2, x = Math.cos(q), y = Math.sin(q), j = i * AROUND + k; nor.setXYZ(j, a.x * x + b.x * y, a.y * x + b.y * y, a.z * x + b.z * y); pos.setXYZ(j, p.x + nor.getX(j) * r, p.y + nor.getY(j) * r, p.z + nor.getZ(j) * r) } }
      pos.needsUpdate = nor.needsUpdate = true
    })
  }
  spike(chip: number) { const g = this.grains.find(g => g.u > 1); if (g) { g.u = 0; g.on = chip } }
  run(delta: number, radius: number, quick = 1.15) {
    const m = new T.Matrix4(), p = new T.Vector3()
    this.grains.forEach((g, i) => { if (g.u <= 1) { g.u += delta * quick; if (this.curves[g.on].points.length) this.curves[g.on].getPoint(Math.min(1, g.u), p); const s = g.u > 1 ? 0 : radius * 1.75 * Math.min(1, g.u * 9, (1.04 - g.u) * 9); m.makeScale(s, s, s).setPosition(p) } else m.makeScale(0, 0, 0); this.beads.setMatrixAt(i, m) }); this.beads.instanceMatrix.needsUpdate = true
  }
  dispose() { this.tubes.forEach(t => t.geometry.dispose()); this.tubes[0].material.dispose(); this.beads.geometry.dispose(); this.beads.material.dispose() }
}

/** Heights in handwriting: where a letter's top and bottom stand, with the small letters half as high as the tall ones. */
const HIGH: Record<string, [number, number]> = { b: [0, 1], d: [0, 1], f: [0, 1], h: [0, 1], k: [0, 1], l: [0, 1], t: [0, 0.86], i: [0, 0.78], g: [-0.42, 0.55], j: [-0.42, 0.78], p: [-0.42, 0.55], q: [-0.42, 0.55], y: [-0.42, 0.55] }
/** A sentence in rows, every letter finished at the moment the computer recognised it. */
export function layTalk(chars: readonly [number, string][], path: (name: string) => Path, perRow: number): { strokes: Stroke[]; width: number; height: number } {
  const words: [number, string][][] = [[]]; for (const [t, c] of chars) { if (c === '>') words.push([]); else words[words.length - 1].push([t, c]) }
  const rows: [number, string][][][] = [[]]; let n = 0; for (const w of words) { if (!w.length) continue; if (n && n + 1 + w.length > perRow) { rows.push([]); n = 0 } rows[rows.length - 1].push(w); n += (n ? 1 : 0) + w.length }
  const strokes: Stroke[] = []; let width = 0, last = -1e9; const tall = 1.56, height = rows.length * tall
  rows.forEach((row, r) => { let x = 0; const base = height / 2 - 1.02 - r * tall, made: Stroke[] = []
    for (const w of row) { const { strokes: s, width: wide } = layWord(w.map(([, c]) => path(c)), w.map(([, c]) => c).join(''), 0.13); s.forEach((k, i) => { const end = w[i][0], long = Math.min(0.62, Math.max(0.2, (end - last) * 0.9)), m = k.points.length; last = end; made.push({ ...k, points: k.points.map(([a, b]) => [a + wide / 2 + x, b + base]), at: k.points.map((_, j) => end - long * (1 - j / (m - 1))) }) }); x += wide + 0.5 }
    x -= 0.5; width = Math.max(width, x); strokes.push(...made) })
  for (const s of strokes) for (const p of s.points) p[0] -= width / 2
  return { strokes, width, height }
}
export function layWord(paths: Path[], names: string, gap = 0.17): { strokes: Stroke[]; width: number; starts: number[] } {
  let x = 0, time = 0; const starts: number[] = [], strokes = paths.map((p, i) => {
    const [lo, hi] = HIGH[names[i]] ?? [0, 0.55]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [a, b] of p.points) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b) }
    const k = Math.min((hi - lo) / Math.max(0.05, y1 - y0), 0.95 / Math.max(0.05, x1 - x0)), mid = (lo + hi) / 2 - ((y0 + y1) / 2) * k, s = strokeOf(p, p.points.map(([a, b]) => [x + (a - x0) * k, b * k + mid]), time); starts.push(time); x += (x1 - x0) * k + gap; time = s.at[s.at.length - 1] + 0.22; return s
  }), width = Math.max(0.1, x - gap)
  for (const s of strokes) for (const p of s.points) p[0] -= width / 2
  return { strokes, width, starts }
}
