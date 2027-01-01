// Pre-grow only the development preview, to avoid waiting for thirty
// simulated minutes on every review. In the cabinet the visitor's own
// weather always goes back through the snowflake worker.
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { specimen } from '../../src/lib/cabinet.ts'

const hook = registerHooks({
  resolve(s, c, next) {
    if (s.startsWith('./') && c.parentURL?.includes('/worlds/snowflake/') && !s.endsWith('.ts')) s += '.ts'
    return next(s, c)
  },
  load(url, context, next) {
    if (url.includes('/worlds/snowflake/') && url.endsWith('.ts'))
      return {
        source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform' }),
        format: 'module',
        shortCircuit: true,
      }
    return next(url, context)
  },
})
const { Life, decodeSky, LIFE } = await import('../../src/components/experiences/worlds/snowflake/life.ts')
hook.deregister()
const life = new Life(decodeSky(specimen))
while (life.age < LIFE) life.tick()
const { ice, born } = life.crystal
const mask = Uint8Array.from(ice, (v, i) => (Number.isFinite(born[i]) ? Math.max(1, Math.round((255 * v) / (v + 1.2))) : 0))
const bytes = gzipSync(mask, { level: 9 })
console.log('frost', life.crystal.tip, 'cells to tip', bytes.length, 'bytes')
writeFileSync(new URL('../../src/components/cabinet/art/sample.bin', import.meta.url), bytes)
