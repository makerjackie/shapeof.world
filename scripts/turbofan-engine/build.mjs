// From the repo root, run node scripts/turbofan-engine/build.mjs
// Optional arguments are image width and diffuse samples per pixel.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const require = createRequire(import.meta.url)
const sharp = require(require.resolve('sharp', { paths: [root, join(root, 'node_modules/.pnpm')] }))
const dest = join(root, 'src/components/experiences/worlds/turbofan-engine/art')
const width = +(process.argv[2] ?? 3200)
const samples = +(process.argv[3] ?? 96)
if (!Number.isInteger(width) || width < 2 || width % 2 || !Number.isInteger(samples) || samples < 1) {
	throw Error('Expected an even image width and a positive sample count.')
}
mkdirSync(join(root, 'out'), { recursive: true })
mkdirSync(dest, { recursive: true })
const out = mkdtempSync(join(root, 'out/turbofan-room-'))
try {
	execFileSync(process.env.CXX || 'c++', [
		'-O3',
		'-std=c++17',
		'-ffast-math',
		'-pthread',
		join(import.meta.dirname, 'hangar.cpp'),
		'-o',
		join(out, 'room'),
	])
	execFileSync(join(out, 'room'), [String(width), String(samples), join(out, 'room.rgb')], { stdio: 'inherit' })
	const raw = { width, height: width / 2, channels: 3 }
	// Log-encoded RGB in a normal 8-bit WebP. A little defocus suppresses
	// Monte Carlo noise. The horizon is at half height.
	const info = await sharp(readFileSync(join(out, 'room.rgb')), { raw })
		.blur(Math.max(0.65, width / 2350))
		.webp({ quality: 81, effort: 6 })
		.toFile(join(dest, 'dawn-data.webp'))
	console.log(info.size, 'bytes')
} finally {
	rmSync(out, { recursive: true, force: true })
}
