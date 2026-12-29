import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
mkdirSync('out/tmp', { recursive: true })
const dir = mkdtempSync('out/tmp/horizon-')
try {
	execFileSync('clang++', ['-std=c++17', '-O3', 'scripts/dougong/horizon.cpp', '-o', dir + '/horizon'])
	const sky = execFileSync(dir + '/horizon', [], { maxBuffer: 16e6 })
	writeFileSync(dir + '/horizon.ppm', sky)
	execFileSync('cwebp', [
		'-quiet',
		'-q',
		'91',
		'-m',
		'6',
		dir + '/horizon.ppm',
		'-o',
		'src/components/experiences/worlds/dougong/art/horizon.webp',
	])
} finally {
	rmSync(dir, { recursive: true, force: true })
}
