/**
 * What the worlds weigh, from the last `pnpm runtime`: the part all of them share, each world on its own, and how
 * large the app would be if only the light worlds came with it. The numbers in docs/PACKS.md are from here.
 *
 *   node scripts/sizes.mjs [megabytes a world may weigh to stay in the app, 2]
 */
import path from 'node:path'
import { app, readJson } from './lib/pack.mjs'

const limit = Number(process.argv[2] ?? 2) * 1048576, needs = readJson(path.join(app, 'runtime-dist/needs.json'))
const files = new Map(readJson(path.join(app, 'runtime-dist/www/manifest.json')).files.map(({ path: name, bytes }) => [name, bytes]))
const weigh = (names) => [...names].reduce((sum, name) => sum + (files.get(name) ?? 0), 0), mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`
const users = new Map()
for (const [id, names] of Object.entries(needs)) for (const name of names) users.set(name, [...users.get(name) ?? [], id])
/** Wanted by no single world, or by so many that it belongs to the app itself. */
const base = new Set([...files.keys()].filter((name) => !users.has(name) || users.get(name).length > 4))
const own = Object.entries(needs).map(([id, names]) => ({ id, bytes: weigh(names.filter((name) => !base.has(name))), alone: weigh(names.filter((name) => users.get(name).length === 1)) })).sort((a, b) => b.bytes - a.bytes)
const all = weigh(files.keys()), light = own.filter(({ bytes }) => bytes <= limit), inside = weigh(new Set([...base, ...light.flatMap(({ id }) => needs[id])]))
const kinds = Object.entries(Object.groupBy(files.keys(), (name) => (name.startsWith('assets/posters/') ? 'covers' : name.split('.').at(-1)))).map(([kind, names]) => [kind, weigh(names)]).sort((a, b) => b[1] - a[1])

console.log(`all ${own.length} worlds: ${mb(all)} in ${files.size} files; shared by many: ${mb(weigh(base))}`)
console.log(`by kind: ${kinds.slice(0, 9).map(([kind, bytes]) => `${kind} ${mb(bytes)}`).join(', ')}`)
console.log(`a world: middle ${mb(own[own.length >> 1].bytes)}; ${[1, 2, 5, 10, Infinity].map((top, index, tops) => `${own.filter(({ bytes }) => bytes / 1048576 <= top && bytes / 1048576 > (tops[index - 1] ?? -1)).length} ${top === Infinity ? 'above 10' : `up to ${top}`}`).join(', ')} MB`)
console.log(`with the ${light.length} worlds of up to ${mb(limit)} inside: ${mb(inside)}; the other ${own.length - light.length} would be fetched one by one, ${mb(all - inside)} in all`)
console.log(own.slice(0, 24).map(({ id, bytes, alone }) => `  ${id.padEnd(24)} ${mb(bytes).padStart(8)}  only here ${mb(alone)}`).join('\n'))
