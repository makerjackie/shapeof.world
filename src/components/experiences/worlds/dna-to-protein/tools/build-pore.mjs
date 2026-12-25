/**
 * The gate in the wall of the nucleus through which RNA leaves, as a small file of points.
 *
 *   node src/components/experiences/worlds/dna-to-protein/tools/build-pore.mjs <folder for the downloads> <target>
 *
 * 7R5J  the human nuclear pore complex, wide open: one of its eight equal spokes
 *
 * x runs through the pore from the nucleus out into the cell, the origin is the middle.
 */
import { resolve } from 'node:path'
import { Pack, read } from './pdb.mjs'

const [cache, target] = process.argv.slice(2).map(p => resolve(p)), c = Object.values(await read(cache, '7R5J')), centre = [99.36, 99.36], pack = new Pack(); pack.quantum = 0.12
const kinds = { gp210: /^1\d$/, outer: /^[KLMNOPQRST]\d$/, inner: /^[ABCDEF4]\d$/, channel: /^[HIJ]\d$/, tail: /^([UVW0])\d$/ }, all = c.flatMap(q => q.residues.map(r => r.mark)), middle = (Math.min(...all.map(p => p[2])) + Math.max(...all.map(p => p[2]))) / 2, tones = { inner: 0, outer: 1, channel: 2, tail: 3, gp210: 4 }
const go = ([x, y, z]) => [z - middle, x - centre[0], y - centre[1]], turn = k => ({ q: [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8), 0, 0], move: [0, 0, 0] })
for (const [name, like] of Object.entries(kinds)) { const own = c.filter(q => like.test(q.name)), points = own.flatMap(q => q.residues.filter((_, i) => i % 5 === 2).map(r => go(r.mark))); pack.add('pore', name, points, { tone: tones[name], copies: [1, 2, 3, 4, 5, 6, 7].map(turn) }); const r = points.map(p => Math.hypot(p[1], p[2])); console.log(name.padEnd(8), own.length, points.length, 'along', Math.min(...points.map(p => p[0])).toFixed(0), Math.max(...points.map(p => p[0])).toFixed(0), 'from the axis', Math.min(...r).toFixed(0), Math.max(...r).toFixed(0)) }
pack.write(target)
