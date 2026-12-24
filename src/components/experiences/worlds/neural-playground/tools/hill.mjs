// Makes art/hill.bin: three networks that learned the same painting from three throws of the dice, the flat cut through
// the space of all 8707 numbers that contains all three, and the error at 224 x 224 places on that cut.
//   magick art/girl.webp -resize 189x224! -depth 8 rgb:girl.rgb && node hill.mjs ../art/net.wasm girl.rgb ../art/hill.bin
import { readFileSync, writeFileSync } from 'node:fs'
const [wasm, raw, out, scout] = process.argv.slice(2), W = 189, H = 224, N = 224, M = 1024, P = 8707, REACH = 1.3, FINEST = 7, SEEDS = [1, 2, 3], STEPS = 3000
const rgb = readFileSync(raw), e = (await WebAssembly.instantiate(readFileSync(wasm), {})).instance.exports, view = (at, n, T = Float32Array) => new T(e.memory.buffer, at, n)
{ const p = view(e.picture(), W * H * 3); for (let i = 0; i < p.length; i++) p[i] = rgb[i] / 127.5 - 1; const s = view(e.shown(), W * H, Uint32Array); for (let i = 0; i < s.length; i++) s[i] = i; e.look(W, H, W * H) }
const learned = SEEDS.map(seed => { e.begin(64, seed, FINEST); for (let k = 0; k < STEPS; k++) e.learn(1024, .01 * (.05 + .95 * .5 * (1 + Math.cos(Math.PI * k / STEPS)))); return view(e.numbers(), P).slice() })

// Two bytes a number, with one scale for each part of the network. The hill is measured on these rounded numbers.
const w = 64, cuts = [0, 2 * w, 3 * w, 3 * w + w * w, 4 * w + w * w, 4 * w + 2 * w * w, 5 * w + 2 * w * w, 8 * w + 2 * w * w, P], scales = new Float32Array(24), small = new Int16Array(3 * P), nets = []
learned.forEach((n, k) => { const back = new Float32Array(P); for (let c = 0; c < 8; c++) { let most = 0; for (let i = cuts[c]; i < cuts[c + 1]; i++) most = Math.max(most, Math.abs(n[i])); scales[8 * k + c] = most / 32767; for (let i = cuts[c]; i < cuts[c + 1]; i++) { small[k * P + i] = Math.round(n[i] / scales[8 * k + c]); back[i] = small[k * P + i] * scales[8 * k + c] } } nets.push(back) })

// The same thousand places of the painting for every measurement, spread evenly.
const colours = new Uint8Array(M * 3), x = view(e.places(), 2 * M), t = view(e.truths(), 3 * M)
for (let i = 0; i < M; i++) { const u = Math.floor(.7548776662 * i % 1 * W), v = Math.floor(.569840291 * i % 1 * H); x[2 * i] = (u + .5 - W / 2) * 2 / H; x[2 * i + 1] = (v + .5) * 2 / H - 1; for (let j = 0; j < 3; j++) { colours[3 * i + j] = rgb[3 * (v * W + u) + j]; t[3 * i + j] = colours[3 * i + j] / 127.5 - 1 } }

const dot = (a, b) => { let s = 0; for (let i = 0; i < P; i++) s += a[i] * b[i]; return s }
// One axis from the first network to the second; the other at a right angle to it, just as long, towards the third.
const o = nets[0], u = nets[1].map((v, i) => v - o[i]), l = dot(u, u), to = nets[2].map((v, i) => v - o[i]), a3 = dot(u, to) / l, side = to.map((v, i) => v - a3 * u[i]), b3 = Math.sqrt(dot(side, side) / l), v = side.map(y => y / b3)
const now = view(e.numbers(), P), g = view(e.slopes(), P), error = (a, b, slopes = 0) => { for (let i = 0; i < P; i++) now[i] = o[i] + a * u[i] + b * v[i]; return e.measure(M, slopes) }
const cx = .5, cy = b3 / 2, heights = new Uint16Array(N * N)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = Math.min(65535, Math.round(Math.sqrt(error(cx + (2 * i / (N - 1) - 1) * REACH, cy + (2 * j / (N - 1) - 1) * REACH)) / 2 * 65535))
const head = new Float32Array([N, REACH, cx, cy, a3, b3, Math.sqrt(l), 0]), all = [head, scales, small, colours, new Uint8Array(3 * P * 2 + M * 3 & 1), heights].map(b => Buffer.from(b.buffer, b.byteOffset, b.byteLength))
writeFileSync(out, Buffer.concat(all)); console.log('bytes', Buffer.concat(all).length, 'far apart', Math.sqrt(l).toFixed(1), 'third at', a3.toFixed(3), b3.toFixed(3), 'low', Math.min(...heights) / 65535, 'high', Math.max(...heights) / 65535, 'valleys', nets.map((_, k) => (Math.sqrt(error(...[[0, 0], [1, 0], [a3, b3]][k])) / 2).toFixed(4)).join(' '))

if (scout) { // where to set off from: high up, a good step arrives, a small one does not, a large one is thrown out
  const walk = (s, r, n = 60) => { let [a, b] = s, first = 99, line = [], out = 99; for (let k = 0; k <= n; k++) { const h = Math.sqrt(error(a, b, 1)) / 2; line.push(h); if (h < .045 && first === 99) first = k; if (Math.abs(a - cx) > REACH || Math.abs(b - cy) > REACH) { out = k; break } a -= r * dot(g, u); b -= r * dot(g, v) } return { first, out, end: line.at(-1), line } }
  const list = []; for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) { const s = [cx + (i / 39 * 2 - 1) * .8, cy + (j / 39 * 2 - 1) * .8], h = Math.sqrt(error(...s)) / 2; if (h < .27) continue
    const good = walk(s, .012, 40); if (good.first < 10 || good.first > 34 || good.end > .045) continue; const tiny = walk(s, .001, 50), big = walk(s, .1, 40), huge = walk(s, .4, 40); list.push([s, h, good, tiny, big, huge]) }
  list.sort((p, q) => (q[1] - p[1])); for (const [s, h, good, tiny, big, huge] of list.slice(0, 30)) console.log(s.map(v => v.toFixed(3)).join(' '), 'from', h.toFixed(3), 'good@', good.first, 'tiny', tiny.end.toFixed(3), 'big', big.end.toFixed(3), big.first, 'out', big.out, '| huge out', huge.out, huge.end.toFixed(2)); console.log(list.length)
}
