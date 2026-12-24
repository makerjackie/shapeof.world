/**
 * record.mjs <seed>: runs one division from beginning to end and writes down where everything was, for the time slider.
 * File: length of the head (uint32), the head (JSON), then for every number a low byte and a high byte, frame by frame as differences; gzipped.
 */
import { gzipSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { Mitosis } from '../mitosis.ts'
const seed = Number(process.argv[2] ?? 13), m = new Mitosis(seed), QUANTUM = 0.025, times = [], frames = [], held = [], halves = [], waits = []
let next = m.time, last = NaN, few = NaN
const gap = () => m.since > 2400 ? 0 : m.since > 720 ? 60 : m.since > -5 ? 7 : m.time < -5 ? 40 : m.time < 480 ? 9 : 15
while (true) {
  if (m.time >= next) { times.push(m.time); frames.push(Float32Array.from(m.at)); held.push(m.hooks.flatMap(h => h.held)); halves.push(+m.half.toFixed(3)); waits.push(m.waiting); const g = gap(); if (!g) break; next = m.time + g }
  m.step(1); let n = 0, w = -1; if (Number.isNaN(m.tied)) { for (let c = 0; c < 46; c++) if (!m.settled(c)) { n++; w = c } if (n < 6 && Number.isNaN(few)) few = m.time; if (n) last = w }
}
const count = m.beads * 3, n = frames.length, soft = frames.map((f, i) => f.map((v, j) => { const a = frames[Math.max(0, i - 1)][j], b = frames[Math.min(n - 1, i + 1)][j]; return v * 0.5 + (a + b) * 0.25 }))
for (let k = 0; k < 2; k++) for (const [i, f] of soft.map(f => f.slice()).entries()) if (i && i < n - 1) soft[i].forEach((_, j) => { soft[i][j] = f[j] * 0.5 + ((k ? soft : soft)[i - 1][j] + soft[i + 1][j]) * 0.25 })
const whole = soft.map(f => Int16Array.from(f, v => Math.round(v / QUANTUM))), low = new Uint8Array(count * n), high = new Uint8Array(count * n)
// Each number is written as the change since the frame before, less the change before that; one coordinate at a time.
let at = 0; for (let j = 0; j < count; j++) for (let i = 0; i < n; i++, at++) { const guess = i > 1 ? 2 * whole[i - 1][j] - whole[i - 2][j] : i ? whole[i - 1][j] : 0, d = whole[i][j] - guess, z = d << 1 ^ d >> 31; low[at] = z & 255; high[at] = z >> 8 & 255 }
const ties = new Uint8Array(184 * n); at = 0; for (let j = 0; j < 184; j++) for (let i = 0; i < n; i++, at++) ties[at] = held[i][j]
const head = Buffer.from(JSON.stringify({ seed, quantum: QUANTUM, frames: n, beads: m.beads, times: times.map(t => Math.round(t)), halves, waits, few: Math.round(few), tied: Math.round(m.tied), released: Math.round(m.released), last, parts: [...m.parts].map(v => Math.round(v)) })), size = Buffer.alloc(4); size.writeUInt32LE(head.length)
const file = gzipSync(Buffer.concat([size, head, low, high, ties]), { level: 9 }); writeFileSync(new URL('../art/life.bin', import.meta.url), file)
let left = 0; for (const c of m.chains) if (m.sideOf(c) < 0) left++
console.log({ seed, frames: n, bytes: file.length, few: few / 60, tied: m.tied / 60, released: m.released / 60, last, left })
