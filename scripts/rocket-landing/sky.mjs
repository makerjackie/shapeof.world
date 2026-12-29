/**
 * node scripts/rocket-landing/sky.mjs <the_sky_is_on_fire_8k.hdr>
 * Source and licence in rocket-landing/SOURCES.md. Only the western cloud bank,
 * no shore, buildings or horizon. Texture coordinates are angular in sky.ts.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { FloatType } from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'

const hdr = readFileSync(process.argv[2])
const { data, width, height } = new HDRLoader()
	.setDataType(FloatType)
	.parse(hdr.buffer.slice(hdr.byteOffset, hdr.byteOffset + hdr.byteLength))
if (width !== 8192 || height !== 4096) throw Error('Expected 8K equirectangular source')

const w = 3072,
	h = 1152
const out = Buffer.alloc(w * h * 3)
for (let i = 0; i < w * h; i++) {
	const start = ((875 + Math.floor(i / w)) * width + 4096 + (i % w)) * 4
	for (let c = 0; c < 3; c++) {
		const v = data[start + c]
		out[3 * i + c] = Math.min(255, Math.round((255 * Math.log2(1 + 2 * v)) / 4))
	}
}
const input = Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), out])
execFileSync(
	'cwebp',
	[
		'-quiet',
		'-m',
		'6',
		'-q',
		'90',
		'-sharp_yuv',
		'-o',
		'src/components/experiences/worlds/rocket-landing/art/dawn.webp',
		'--',
		'-',
	],
	{ input },
)
