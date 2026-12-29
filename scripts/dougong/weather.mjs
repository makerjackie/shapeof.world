// A second view of the same courtyard on an overcast day. Keep
// back buildings and trees beyond the depth of field of the section.
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const sharp = require(require.resolve('sharp', { paths: [process.cwd() + '/node_modules/.pnpm'] }))
const dir = 'src/components/experiences/worlds/dougong/art/'
const width = 1344,
	height = 864
const svg = (content) =>
	Buffer.from(
		'<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' + content + '</svg>',
	)
const sky = svg(`<defs><linearGradient id="weather" x2="0" y2="1">
<stop stop-color="#899aa6"/><stop offset=".37" stop-color="#d2dee2"/>
<stop offset=".76" stop-color="#7e898d"/><stop offset="1" stop-color="#39424a"/>
</linearGradient></defs><rect width="100%" height="100%" fill="url(#weather)"/>`)
let seed = 9992
const sample = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const layers = [{ input: sky }]
for (let i = 0; i < 44; i++) {
	const n = Math.floor(sample() * 6)
	const h = Math.floor(131 + sample() * 283),
		w = Math.round(h * (n < 3 ? 0.57 : 1.3))
	const input = await sharp(dir + 'grove.webp')
		.extract({ left: (n % 3) * 384, top: n < 3 ? 0 : 384, width: 384, height: 384 })
		.resize(w, h, { fit: 'fill' })
		.modulate({ saturation: 0.28, brightness: 1.66 })
		.linear([1.08, 1.08, 1.08, 1], [28, 39, 47, 0])
		.png()
		.toBuffer()
	layers.push({ input, left: Math.round(sample() * (width - w)), top: Math.round(566 - h + 106 * sample()) })
}
let railing = ''
for (let x = 420; x < 1355; x += 92) railing += '<rect x="' + x + '" y="495" width="14" height="141" fill="#353f43"/>'
layers.push({
	input: svg(`<path d="M440 493H1360V675H440" fill="#716958"/>
<path d="M441 518H1360V565H441" fill="#243039"/>
${railing}
<path d="M445 487L773 468L1360 465V500H432Z" fill="#2b3335"/>
<path d="M370 465 Q730 434 765 379L1298 373Q1299 402 1375 444V483H442Z" fill="#475256"/>
<path d="M369 458Q662 441 761 373H1302L1291 386H781 Q645 445 380 468Z" fill="#aebac0"/>
<rect y="639" width="1344" height="260" fill="#414748"/>`),
})
const rough = await sharp({ create: { width, height, channels: 3, background: '#667582' } })
	.composite(layers)
	.png()
	.toBuffer()
const haze = svg(`<defs><linearGradient id="wash" x2="0" y2="1">
<stop stop-color="#7f919c" stop-opacity=".42"/><stop offset=".40" stop-color="#aebec3" stop-opacity=".38"/>
<stop offset=".76" stop-color="#b2c5cc" stop-opacity=".31"/><stop offset=".87" stop-color="#3a4650" stop-opacity=".91"/>
<stop offset="1" stop-color="#324457" stop-opacity=".95"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#wash)"/>`)
await sharp(rough)
	.blur(9.8)
	.composite([{ input: haze }])
	.webp({ quality: 85, effort: 6 })
	.toFile(dir + 'shower.webp')
