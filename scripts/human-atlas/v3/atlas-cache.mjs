// The male body as published (decoded v1) into the shared cache format, after the same re-sorting as pack.mjs.
import { decode } from '../decode.mjs'
import { save, weld, D } from './lib.mjs'
const a = await decode(new URL('../../../public/assets/human-atlas/models', import.meta.url).pathname)
save(D + '/cache/male.bin', a.parts.map(p => ({ id: p.id, name: p.name, concept: p.conceptId, system: p.system, ...weld(p.p, p.i) })))
console.log(a.parts.length, Object.keys(a), a.parts.filter(p => /integ/.test(p.system)).map(p => p.name + ' ' + p.indexCount / 3).join('; ')); const n = {}; a.parts.forEach(p => { n[p.system] = (n[p.system] ?? 0) + p.indexCount / 3 }); console.log(n)
