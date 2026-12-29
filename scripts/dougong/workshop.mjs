/** Bake all three plates at the same exposure. Premultiply before reducing
 * the remaining lens noise so the silhouettes never pick up black fringes. */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const sharp = require(require.resolve('sharp', { paths: [process.cwd() + '/node_modules/.pnpm'] }))
const output = 'src/components/experiences/worlds/dougong/art'
const width = 1152,
	height = 744,
	length = width * height * 4

mkdirSync(output, { recursive: true })
mkdirSync('out/tmp', { recursive: true })
const dir = mkdtempSync('out/tmp/window-')
try {
	const bin = dir + '/workshop'
	execFileSync('clang++', ['-std=c++17', '-O3', 'scripts/dougong/workshop.cpp', '-o', bin])
	const data = execFileSync(bin, [], { maxBuffer: 3 * length + 1024 })
	if (data.length !== 3 * length) throw Error('Incomplete workshop')
	const layers = []
	for (let i = 0; i < 3; i++) {
		const raw = { width, height, channels: 4 }
		const pixels = data.subarray(i * length, (i + 1) * length)
		const input = await sharp(pixels, { raw }).blur([5.8, 4.6, 3.3][i]).raw().toBuffer()
		layers.push({ input, raw, left: 0, top: i * height })
	}
	await sharp({ create: { width, height: 3 * height, channels: 4, background: '#0000' } })
		.composite(layers)
		.webp({ quality: 88, alphaQuality: 82, effort: 6 })
		.toFile(output + '/shop.webp')
} finally {
	rmSync(dir, { recursive: true, force: true })
}
