#!/usr/bin/env node
/**
 * Per-frame checks on a rendered clip (the gate a stills sweep cannot be).
 *
 *   node clip-metrics.mjs clip.mp4 clip-s.json [--rows]
 *
 * Every frame is decoded at 320×180 grey. Per frame:
 *   ydif   mean |frame − previous frame|
 *   pop    ydif against the median ydif of the 14 neighbouring frames (a one-frame jump)
 *   luma   mean; spread = p90 − p10 (black or flat when luma < 6 and spread ≤ 8)
 *   edge   mean |Laplacian| (no readable structure when < 0.35)
 * Prints the pops (ydif > 4 and > 4× the neighbours' median), the dark runs and the flat runs,
 * each with its s from clip-s.json.
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'

const [clip, sjson] = process.argv.slice(2)
const W = 320
const H = 180
const N = W * H
const sd = JSON.parse(readFileSync(sjson, 'utf8'))
const S = Array.isArray(sd) ? sd : sd.s
const ff = spawn('/opt/homebrew/bin/ffmpeg', ['-loglevel', 'error', '-i', clip, '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { stdio: ['ignore', 'pipe', 'inherit'] })
const rows = []
let prev = null
let buf = Buffer.alloc(0)
const hist = new Uint32Array(256)
function frame(f) {
  let d = 0
  let sum = 0
  hist.fill(0)
  for (let i = 0; i < N; i++) {
    const v = f[i]
    sum += v
    hist[v]++
    if (prev) d += Math.abs(v - prev[i])
  }
  const pct = (p) => {
    let c = 0
    for (let v = 0; v < 256; v++) if ((c += hist[v]) >= p * N) return v
    return 255
  }
  let lap = 0
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x
    lap += Math.abs(4 * f[i] - f[i - 1] - f[i + 1] - f[i - W] - f[i + W])
  }
  rows.push({ ydif: prev ? d / N : 0, luma: sum / N, spread: pct(0.9) - pct(0.1), edge: lap / ((W - 2) * (H - 2)) })
  prev = Uint8Array.from(f)
}
ff.stdout.on('data', (c) => {
  buf = Buffer.concat([buf, c])
  while (buf.length >= N) {
    frame(buf.subarray(0, N))
    buf = buf.subarray(N)
  }
})
ff.on('close', () => {
  const sv = (i) => (S[i] == null ? '?' : S[i].toFixed(3))
  const med = (a) => {
    const b = [...a].sort((x, y) => x - y)
    return b.length ? b[b.length >> 1] : 0
  }
  console.log(`frames ${rows.length}  s entries ${S.length}`)
  const pops = []
  for (let i = 1; i < rows.length; i++) {
    const nb = []
    for (let j = Math.max(1, i - 7); j < Math.min(rows.length, i + 8); j++) if (j !== i) nb.push(rows[j].ydif)
    const m = med(nb)
    if (rows[i].ydif > 4 && rows[i].ydif / Math.max(m, 0.25) > 4) pops.push([i, rows[i].ydif, m])
  }
  console.log(`pops (${pops.length}):`)
  for (const [i, y, m] of pops) console.log(`  f${i}  s ${sv(i)}  ydif ${y.toFixed(1)}  median ${m.toFixed(1)}`)
  const runs = (pred, label, minLen = 3) => {
    const out = []
    for (let i = 0; i < rows.length; ) {
      if (!pred(rows[i])) { i++; continue }
      let j = i
      while (j < rows.length && pred(rows[j])) j++
      if (j - i >= minLen) out.push(`  f${i}-${j - 1}  s ${sv(i)} .. ${sv(j - 1)}`)
      i = j
    }
    console.log(`${label} (${out.length}):`)
    for (const l of out) console.log(l)
  }
  runs((r) => r.luma < 6 && r.spread <= 8, 'dark runs (luma < 6, p90-p10 <= 8)')
  runs((r) => r.edge < 0.35, 'flat runs (edge < 0.35)')
  if (process.argv.includes('--rows')) for (let i = 0; i < rows.length; i++) console.log(`${i}\t${sv(i)}\t${rows[i].ydif.toFixed(2)}\t${rows[i].luma.toFixed(1)}\t${rows[i].spread}\t${rows[i].edge.toFixed(2)}`)
})
