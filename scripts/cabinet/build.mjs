// Node 24 and cwebp. From the project root: node scripts/cabinet/build.mjs
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import settings from '../../src/components/cabinet/setting.ts'
import { desktop } from './desk.mjs'
import { joinery } from './joinery.mjs'
import { Work, save } from './stock.mjs'
import { key } from './key.mjs'
import { balance } from './balance.mjs'
import { coin } from './coin.mjs'
import { sonde } from './sonde.mjs'
import { mounts, glass } from './mounts.mjs'
import { scissors } from './scissors.mjs'
import { fork, bulb, plug } from './steel.mjs'
import { matches } from './matchbox.mjs'
import { euro, dial } from './pocket.mjs'
import { prism, reflector } from './prisms.mjs'
import { tooth } from './sculpt.mjs'
import { valve } from './cage.mjs'
import { leaf } from './leaf.mjs'
import { bee } from './bee.mjs'
import { lapillus } from './scoria.mjs'
import { vial } from './vial.mjs'
import { outlines } from './outlines.mjs'

for (const [format, setting] of Object.entries(settings)) {
  await save(format, { ...joinery(setting), desk: desktop(setting), ...mounts(setting) })
}
if (process.argv.includes('--wood')) process.exit(0)
await MeshoptSimplifier.ready
const stock = {
  lock: ['key', { key: key() }],
  snowflake: ['slide', glass()],
  'watch-movement': ['watch', balance()],
  'qingming-scroll': ['coin', { coin: coin() }],
  'typhoon-eye': ['sonde', { sonde: sonde() }],
  'sewing-machine': ['scissors', scissors()],
  'power-grid': ['bulb', bulb()],
  'car-teardown': ['plug', plug()],
  ear: ['fork', fork()],
  campfire: ['matches', matches()],
  'tshirt-world': ['euro', euro()],
  'earth-spin-orbit': ['dial', dial()],
  'moon-voyage': ['reflector', reflector()],
  rainbow: ['prism', prism()],
  teeth: ['tooth', tooth()],
  heartbeat: ['valve', valve()],
  'vegetation-atlas': ['leaf', leaf()],
  'bee-swarm': ['bee', bee()],
  volcano: ['lapillus', lapillus()],
  'deep-dive': ['vial', vial()],
}
const models = Object.fromEntries(Object.entries(stock).map(([id, [, parts]]) => [id, parts]))
for (const id of ['craft', 'nature']) outlines(id, models)

// Small copies keep both the shadow pass and the first download light.
// Fragment materials, pivot positions and sections remain identical.
function reduce(part, target) {
  if (part.index.length <= target * 3) return part
  const out = new Work(part.precision)
  out.vertices = part.vertices
  const positions = Float32Array.from(part.vertices.flatMap((v) => v.slice(0, 3)))
  ;[out.index] = MeshoptSimplifier.simplify(Uint32Array.from(part.index), positions, 3, target * 3, 0.012, [
    'Prune',
    'Permissive',
  ])
  return out
}
const distant = {
  watch: { balance: 5300, spring: 4900 },
  coin: { coin: 10600 },
  bee: { cuticle: 5350, foreL: 630, foreR: 630, hindL: 590, hindR: 590 },
  scissors: { left: 3560, right: 3560, screw: 520 },
  tooth: { front: 2800, rear: 2800 },
  lapillus: { rock: 6100 },
  bulb: { base: 3000, glass: 1700, filament: 480 },
  sonde: { sonde: 8700 },
  valve: { rim: 4100, ball: 1536 },
  plug: { shell: 6300 },
}
for (const [name, parts] of Object.values(stock)) {
  await save(name, parts)
  if (!distant[name]) continue
  const reduced = {}
  for (const [key, value] of Object.entries(parts)) {
    if (key === 'fuzz') continue
    reduced[key] = reduce(value, distant[name][key] ?? Infinity)
  }
  await save('small-' + name, reduced)
}
await import('./frost.mjs')
