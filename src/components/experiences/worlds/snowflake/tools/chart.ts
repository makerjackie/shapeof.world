// Grows one crystal for every place on the weather map and writes the cells for chart.py. Run with Node 24 from this folder:
// node --experimental-transform-types --import ./resolve.mjs chart.ts <folder>
import { writeFileSync } from 'node:fs'
import { ringStart } from '../grow'
import { LIFE, Life } from '../life'

export const TEMPS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 24, 27], WETS = [0.12, 0.38, 0.64, 0.9], R = 200
const facts: string[] = []
for (const wet of WETS) for (const t of TEMPS) {
  const life = new Life([{ temp: -t, wet }], R); while (life.age < LIFE - 1e-6) life.tick()
  const c = life.crystal, out = new Float32Array(ringStart(R + 1) * 2); for (let k = 0; k < c.cells; k++) { const on = c.born[k] < Infinity; out[k] = on ? c.ice[k] : 0; out[k + c.cells] = on ? c.born[k] : -1 }
  writeFileSync(`${process.argv[2]}/${wet}_${t}.bin`, out); const b = life.builds.at(-1)!; facts.push(`${wet}_${t} ${c.tip} ${b.long.toFixed(1)} ${b.stout.toFixed(1)}`)
}
writeFileSync(`${process.argv[2]}/facts.txt`, facts.join('\n')); console.log(facts.join(' | '))
