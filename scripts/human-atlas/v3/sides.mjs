// Which pieces are called left but lie on the right, or the other way round?
import { gunzipSync } from 'node:zlib'; import { readFileSync, readdirSync } from 'node:fs'
const d = process.argv[2]
for (const f of readdirSync(d).filter(f => /^(her|him|ch-\w+)\.bin$/.test(f))) {
  const b = gunzipSync(readFileSync(`${d}/${f}`)), h = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()), p = h.parts, mid = f.startsWith('ch') ? -h.low[0] : -h.low[0]
  const wrong = p.name.map((n, i) => { const at = (p.box[i][0] + p.box[i][3]) / 2e5, s = /^left|\bleft /.test(n) ? 1 : /^right|\bright /.test(n) ? -1 : 0; return s && at * s < -.004 ? `${n} ${(at * 1000).toFixed(0)}` : '' }).filter(Boolean)
  console.log(f, wrong.length, wrong.slice(0, 60).join(' | '))
}
