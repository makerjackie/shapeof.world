import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
mkdirSync('out/tmp', { recursive: true })
const dir = mkdtempSync('out/tmp/grove-')
try {
	execFileSync('clang++', ['-std=c++17', '-O3', 'scripts/dougong/grove.cpp', '-o', dir + '/grove'])
	const sky = execFileSync(dir + '/grove', [], { maxBuffer: 16e6 })
	writeFileSync(dir + '/grove.pam', sky)
	execFileSync('cwebp', [
		'-quiet',
		'-q',
		'78',
		'-m',
		'6',
		dir + '/grove.pam',
		'-o',
		'src/components/experiences/worlds/dougong/art/grove.webp',
	])
} finally {
	rmSync(dir, { recursive: true, force: true })
}
