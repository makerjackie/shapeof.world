/** Trains the small reader and writes weights.ts. Plain JavaScript, one seed, no libraries:
 *   node train.mjs            about two minutes, then the test replays the result
 *   node train.mjs --probe    also prints what it does with the sentences on the page
 * The forward pass is the one in index.ts; the test there replays the numbers printed here. */
import { writeFileSync } from 'node:fs'
import { lexicon, senses, sentences } from './corpus.ts'

// Each of the 384 routed experts is a single gated channel. The one shared expert is wider and has 16 of them.
export const spec = { width: 16, places: 14, experts: 384, active: 6, sharedWidth: 16 }
const { width: d, places, experts: N, active: K, sharedWidth: S } = spec
const words = Object.values(lexicon).flatMap(o => Object.values(o))
const ids = [...new Set(words)], V = ids.length, index = new Map(ids.map((id, i) => [id, i]))
const row = Object.fromEntries(Object.entries(lexicon).map(([l, o]) => [l, Object.fromEntries(Object.entries(o).map(([w, id]) => [w, index.get(id)]))]))

let seed = 7
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let n = Math.imul(seed ^ (seed >>> 15), seed | 1); n ^= n + Math.imul(n ^ (n >>> 7), n | 61); return ((n ^ (n >>> 14)) >>> 0) / 4294967296 }
const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
const tensor = (size, scale) => Float64Array.from({ length: size }, () => gauss() * scale)
const w = {
  embed: tensor(V * d, .7), place: tensor(places * d, .25),
  q: tensor(d * d, .35), k: tensor(d * d, .35), v: tensor(d * d, .35),
  route: tensor(N * d, .3), gate: tensor(N * d, .3), write: tensor(N * d, .12),
  sGate: tensor(S * d, .3), sWrite: tensor(S * d, .12), read: tensor(V * d, .2),
}
const bias = new Float64Array(N) // evens out how often each expert is called, as in DeepSeek's own router
const names = Object.keys(w), grad = {}, m1 = {}, m2 = {}
for (const n of names) { grad[n] = new Float64Array(w[n].length); m1[n] = new Float64Array(w[n].length); m2[n] = new Float64Array(w[n].length) }

const mul = (M, x, rows) => { const y = new Float64Array(rows); for (let i = 0; i < rows; i++) { let s = 0; for (let j = 0; j < d; j++) s += M[i * d + j] * x[j]; y[i] = s } return y }
const back = (G, M, x, gy, gx) => { for (let i = 0; i < gy.length; i++) { const g = gy[i]; if (!g) continue; for (let j = 0; j < d; j++) { G[i * d + j] += g * x[j]; gx[j] += g * M[i * d + j] } } }
const norm = x => { let s = 1e-9; for (const v of x) s += v * v / d; const r = 1 / Math.sqrt(s); return { y: x.map(v => v * r), r } }
const backNorm = (n, gy) => { let s = 0; for (let i = 0; i < d; i++) s += gy[i] * n.y[i]; return gy.map((g, i) => n.r * (g - n.y[i] * s / d)) }
const sig = x => 1 / (1 + Math.exp(-x)), silu = x => x * sig(x), dSilu = x => { const s = sig(x); return s + x * s * (1 - s) }

export function forward(seq, upto = 0) {
  const n = seq.length, X = [], Q = [], Ky = [], Va = [], out = []
  for (let t = 0; t < n; t++) {
    const x = new Float64Array(d)
    for (let j = 0; j < d; j++) x[j] = w.embed[seq[t] * d + j] + w.place[t * d + j]
    X.push(x); Q.push(mul(w.q, x, d)); Ky.push(mul(w.k, x, d)); Va.push(mul(w.v, x, d))
  }
  for (let t = upto; t < n; t++) {
    const score = []; let top = -Infinity
    for (let j = 0; j <= t; j++) { let s = 0; for (let c = 0; c < d; c++) s += Q[t][c] * Ky[j][c]; s /= Math.sqrt(d); score.push(s); top = Math.max(top, s) }
    const e = score.map(s => Math.exp(s - top)), z = e.reduce((a, b) => a + b, 0), a = e.map(v => v / z)
    const sum = Float64Array.from(X[t])
    for (let j = 0; j <= t; j++) for (let c = 0; c < d; c++) sum[c] += a[j] * Va[j][c]
    const h = norm(sum), lin = mul(w.route, h.y, N)
    const s = lin.map(v => Math.sqrt(Math.log1p(Math.exp(-Math.abs(v))) + Math.max(v, 0)))
    const pick = Array.from(s, (_, i) => i).sort((p, q) => s[q] + bias[q] - s[p] - bias[p] || p - q).slice(0, K)
    const total = pick.reduce((q, i) => q + s[i], 0), weight = pick.map(i => 1.5 * s[i] / total)
    const y = Float64Array.from(h.y), g = []
    pick.forEach((i, r) => { let u = 0; for (let c = 0; c < d; c++) u += w.gate[i * d + c] * h.y[c]; g.push(u); const f = weight[r] * silu(u); for (let c = 0; c < d; c++) y[c] += f * w.write[i * d + c] })
    const sg = mul(w.sGate, h.y, S)
    for (let i = 0; i < S; i++) { const f = silu(sg[i]); for (let c = 0; c < d; c++) y[c] += f * w.sWrite[i * d + c] }
    const o = norm(y), logits = mul(w.read, o.y, V), peak = Math.max(...logits)
    const ex = logits.map(l => Math.exp(l - peak)), zz = ex.reduce((p, q) => p + q, 0)
    out.push({ t, a, h, s, lin, pick, total, weight, g, sg, o, logits, p: ex.map(v => v / zz) })
  }
  return { X, Q, Ky, Va, out }
}

function learn(seq, from, scale) {
  const f = forward(seq, from), n = seq.length
  const gX = seq.map(() => new Float64Array(d)), gQ = gX.map(() => new Float64Array(d)), gK = gX.map(() => new Float64Array(d)), gV = gX.map(() => new Float64Array(d))
  let loss = 0
  for (const r of f.out) {
    if (r.t === n - 1) break
    const goal = seq[r.t + 1]
    loss -= scale * Math.log(r.p[goal])
    const gl = r.p.map((p, i) => scale * (p - (i === goal ? 1 : 0)))
    const gy = new Float64Array(d); back(grad.read, w.read, r.o.y, gl, gy)
    const gs = backNorm(r.o, gy), gh = Float64Array.from(gs)
    const sgG = r.sg.map((u, i) => { let s = 0; const fi = silu(u); for (let c = 0; c < d; c++) { s += gs[c] * w.sWrite[i * d + c]; grad.sWrite[i * d + c] += gs[c] * fi } return s * dSilu(u) })
    back(grad.sGate, w.sGate, r.h.y, sgG, gh)
    const gw = r.pick.map((i, k) => { let s = 0; const act = silu(r.g[k]); for (let c = 0; c < d; c++) { s += gs[c] * w.write[i * d + c]; grad.write[i * d + c] += gs[c] * r.weight[k] * act } 
      const gu = s * r.weight[k] * dSilu(r.g[k]); for (let c = 0; c < d; c++) { grad.gate[i * d + c] += gu * r.h.y[c]; gh[c] += gu * w.gate[i * d + c] } return s * act })
    const mean = gw.reduce((q, g, k) => q + g * r.weight[k], 0) / r.total
    r.pick.forEach((i, k) => { const gsI = 1.5 * gw[k] / r.total - mean, gl2 = gsI * sig(r.lin[i]) / (2 * r.s[i]); for (let c = 0; c < d; c++) { grad.route[i * d + c] += gl2 * r.h.y[c]; gh[c] += gl2 * w.route[i * d + c] } })
    const gsum = backNorm(r.h, gh)
    for (let c = 0; c < d; c++) gX[r.t][c] += gsum[c]
    const ga = r.a.map((_, j) => { let s = 0; for (let c = 0; c < d; c++) { s += gsum[c] * f.Va[j][c]; gV[j][c] += r.a[j] * gsum[c] } return s })
    const mid = ga.reduce((q, g, j) => q + g * r.a[j], 0)
    r.a.forEach((a, j) => { const g = a * (ga[j] - mid) / Math.sqrt(d); for (let c = 0; c < d; c++) { gQ[r.t][c] += g * f.Ky[j][c]; gK[j][c] += g * f.Q[r.t][c] } })
  }
  for (let t = 0; t < n; t++) {
    back(grad.q, w.q, f.X[t], gQ[t], gX[t]); back(grad.k, w.k, f.X[t], gK[t], gX[t]); back(grad.v, w.v, f.X[t], gV[t], gX[t])
    for (let c = 0; c < d; c++) { grad.embed[seq[t] * d + c] += gX[t][c]; grad.place[t * d + c] += gX[t][c] }
  }
  return { loss, f }
}

const data = ['zh', 'en'].map(lang => { const all = sentences(lang); let sum = 0; const cum = all.map(s => (sum += s.p)); return { lang, all, cum, sum } })
/** Words before the last one go missing now and then, so taking a word out on the page is nothing new to it. */
function example() {
  const { lang, all, cum, sum } = data[rand() < .5 ? 0 : 1], at = rand() * sum, s = all[cum.findIndex(c => c >= at)] ?? all.at(-1)
  let { tail } = s
  const verb = rand() >= .14
  if (!verb) { const any = all.filter(o => o.kind === (rand() < .5 ? 'a' : 'b')); tail = any[Math.floor(rand() * any.length)].tail }
  const front = [...(rand() < .16 ? [] : s.who), ...(verb ? [s.verb] : []), ...s.link.filter(() => rand() >= .1)]
  const seq = [...front, s.word, ...tail].map(x => row[lang][x])
  return { seq, from: front.length }
}

function check() { // finite differences on every kind of weight, before anything is learnt
  const { seq, from } = example(); learn(seq, from, 1)
  for (const n of names) { let i = 0; for (let j = 0; j < grad[n].length; j++) if (Math.abs(grad[n][j]) > Math.abs(grad[n][i])) i = j
    const eps = 1e-5, old = w[n][i], L = () => { let l = 0; for (const r of forward(seq, from).out) if (r.t < seq.length - 1) l -= Math.log(r.p[seq[r.t + 1]]); return l }
    w[n][i] = old + eps; const up = L(); w[n][i] = old - eps; const down = L(); w[n][i] = old
    const num = (up - down) / 2 / eps; if (Math.abs(num - grad[n][i]) > 1e-4 * Math.max(1, Math.abs(num))) throw Error(n + ' gradient ' + num + ' vs ' + grad[n][i]) }
  for (const n of names) grad[n].fill(0)
}

const steps = +(process.env.STEPS ?? 5000), batch = 32
check()
let ema = 0
const load = new Float64Array(N)
for (let step = 1; step <= steps; step++) {
  let loss = 0, seen = 0
  for (let b = 0; b < batch; b++) { const { seq, from } = example(), r = learn(seq, from, 1 / batch); loss += r.loss; for (const o of r.f.out) { seen++; for (const i of o.pick) load[i]++ } }
  ema = step === 1 ? loss : ema * .98 + loss * .02
  const lr = .004 * Math.min(1, step / 200) * (.5 + .5 * Math.cos(Math.PI * step / steps)) + 1e-5
  for (const n of names) for (let i = 0, g = grad[n], a = m1[n], b = m2[n], x = w[n]; i < g.length; i++) {
    a[i] = .9 * a[i] + .1 * g[i]; b[i] = .999 * b[i] + .001 * g[i] * g[i]
    x[i] -= lr * (a[i] / (1 - .9 ** step) / (Math.sqrt(b[i] / (1 - .999 ** step)) + 1e-8) + (n === 'read' || n === 'embed' ? .004 : .002) * x[i]); g[i] = 0
  }
  for (let i = 0; i < N; i++) { bias[i] += .002 * Math.sign(seen * K / N - load[i]); load[i] = 0 }
  if (step % 500 === 0) console.log(step, ema.toFixed(4))
}

// One byte a number, with one scale for each table.
const parts = [...names, 'bias'], scales = {}, bytes = []
for (const n of parts) { const x = n === 'bias' ? bias : w[n]; const top = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0); scales[n] = +(top / 127).toPrecision(6); for (let i = 0; i < x.length; i++) { const q = Math.round(x[i] / scales[n]); bytes.push(q & 255); x[i] = q * scales[n] } }
const text = Buffer.from(Uint8Array.from(bytes)).toString('base64')
writeFileSync(process.env.OUT ?? new URL('./weights.ts', import.meta.url), `// Written by train.mjs. Learnt from the sentences in corpus.ts, never from DeepSeek's own weights.
export const spec = ${JSON.stringify(spec)} as const
export const ids: readonly number[] = ${JSON.stringify(ids)}
export const scales = ${JSON.stringify(scales)} as const
export const bytes = '${text}'
`)
console.log('numbers', bytes.length, 'base64', text.length)

if (process.argv.includes('--probe')) {
  const show = (lang, front, A, B) => {
    const seq = front.map(x => row[lang][x]), r = forward(seq, seq.length - 1).out[0], sum = l => l.reduce((s, x) => s + r.p[row[lang][x]], 0)
    const best = Array.from(r.p, (p, i) => [p, i]).sort((x, y) => y[0] - x[0]).slice(0, 4).map(([p, i]) => Object.keys(row[lang]).find(k => row[lang][k] === i) + ' ' + (100 * p).toFixed(0)).join(' ')
    console.log(front.join('|').padEnd(30), 'A', (100 * sum(A)).toFixed(1), 'B', (100 * sum(B)).toFixed(1), 'look', r.a.map(v => (100 * v).toFixed(0)).join(' '), '|', best, '|', r.pick.join(' '))
  }
  const { zh: { a: zA, b: zB }, en: { a: eA, b: eB } } = senses
  for (const v of ['种的', '吃的', '切的', '买的', '选的', '用的', '修的', '玩的', '']) { show('zh', ['奶奶', ...(v ? [v] : []), '苹果'], zA, zB); show('zh', [...(v ? [v] : []), '苹果'], zA, zB) }
  for (const v of [' swam', ' sailed', ' ran', ' walked', ' wrote', ' lied', ' talked', '']) { show('en', ['Grand', 'ma', ...(v ? [v] : []), ' to', ' the', ' bank'], eA, eB); show('en', [...(v ? [v] : []), ' to', ' the', ' bank'], eA, eB) }
  for (const [lang, start] of [['zh', ['奶奶', '种的', '苹果']], ['zh', ['奶奶', '用的', '苹果']], ['zh', ['奶奶', '买的', '苹果']], ['en', ['Grand', 'ma', ' swam', ' to', ' the', ' bank']], ['en', ['Grand', 'ma', ' wrote', ' to', ' the', ' bank']], ['en', ['Grand', 'ma', ' ran', ' to', ' the', ' bank']]]) {
    const seq = [...start]
    for (let i = 0; i < 6; i++) { const r = forward(seq.map(x => row[lang][x]), seq.length - 1).out[0], next = r.p.indexOf(Math.max(...r.p)), word = Object.keys(row[lang]).find(k => row[lang][k] === next); seq.push(word); if (word === '。' || word === '.') break }
    console.log(seq.join('|'))
  }
  const used = new Set(); for (const { lang, all } of data) for (const s of all) for (const r of forward([...s.who, s.verb, ...s.link, s.word, ...s.tail].map(x => row[lang][x])).out) r.pick.forEach(i => used.add(i)); console.log('experts ever called', used.size)
}
