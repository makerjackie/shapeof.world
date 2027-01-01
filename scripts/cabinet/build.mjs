// Node 24, from the project root: node scripts/cabinet/build.mjs
import settings from '../../src/components/cabinet/setting.json' with { type: 'json' }
import { desktop } from './desk.mjs'
import { joinery } from './joinery.mjs'
import { save } from './stock.mjs'
import { key } from './key.mjs'
import { balance } from './balance.mjs'
import { coin } from './coin.mjs'
import { sonde } from './sonde.mjs'
import { mounts, glass } from './mounts.mjs'

for (const [format, setting] of Object.entries(settings)) {
  await save(format, { ...joinery(setting), desk: desktop(setting), ...mounts(setting) })
}
await save('key', { key: key() })
await save('watch', balance())
await save('coin', { coin: coin() })
await save('sonde', { sonde: sonde() })
await save('slide', glass())
await import('./frost.mjs')
