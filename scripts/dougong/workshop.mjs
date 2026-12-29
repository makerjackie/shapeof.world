/** Original out-of-focus set behind the live workbench. Draw the glazing,
 * joiner's rack, planes, stored timber and the dust-lit air in depth order.
 * Sharp ships with the site's existing image tools. */
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const sharp = require(require.resolve('sharp', { paths: [process.cwd() + '/node_modules/.pnpm'] }))
let seed = 275381
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const width = 1800,
	height = 1120
const defs = []
function shade(id, a, b, x = 0, y = 1) {
	defs.push(
		'<linearGradient id="' +
			id +
			'" x2="' +
			x +
			'" y2="' +
			y +
			'"><stop stop-color="' +
			a +
			'"/><stop offset="1" stop-color="' +
			b +
			'"/></linearGradient>',
	)
	return 'url(#' + id + ')'
}
function glow(id, a, b) {
	defs.push(
		'<radialGradient id="' +
			id +
			'"><stop stop-color="' +
			a +
			'"/><stop offset="1" stop-color="' +
			b +
			'" stop-opacity="0"/></radialGradient>',
	)
	return 'url(#' + id + ')'
}
let drawing = ''
const rect = (x, y, w, h, c, o = 1, r = 0) =>
	(drawing +=
		'<rect x="' +
		x +
		'" y="' +
		y +
		'" width="' +
		w +
		'" height="' +
		h +
		'" rx="' +
		r +
		'" fill="' +
		c +
		'" opacity="' +
		o +
		'"/>')
const spot = (x, y, w, h, c, o = 1) =>
	(drawing +=
		'<ellipse cx="' + x + '" cy="' + y + '" rx="' + w + '" ry="' + h + '" fill="' + c + '" opacity="' + o + '"/>')
const group = (t) => (drawing += '<g transform="' + t + '">')
const end = () => (drawing += '</g>')
const layers = []
async function layer(blur) {
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" width="' +
		width +
		'" height="' +
		height +
		'"><defs>' +
		defs.join('') +
		'</defs>' +
		drawing +
		'</svg>'
	const input = await sharp(Buffer.from(svg)).blur(blur).png().toBuffer()
	layers.push({ input })
	drawing = ''
}
const browns = ['#958a78', '#3d4347', '#c0a78b', '#9f907e', '#655e54', '#554d44']
const oak = () => browns[Math.floor(rnd() * browns.length)]
const wall = shade('wall', '#9ca5a8', '#595c5b')
const rack = shade('rack', '#bfaa92', '#5e5952', 1, 0.14)
const beam = shade('beam', '#635e59', '#353437', 0.04, 1)
const sun = glow('sun', '#ebf5ff', '#e0eeff')
rect(0, 0, width, height, wall)
spot(865, 332, 921, 877, sun, 0.46)
for (let i = 0; i < 350; i++) rect(rnd() * width, rnd() * height, 50 + rnd() * 165, 1 + rnd() * 18, oak(), rnd() * 0.15)
for (let x = -16; x < 1300; x += 54) {
	rect(x, 0, 3, height, '#363b40', 0.65)
	rect(x + 3, 0, 4, height, '#aca293', 0.45)
}
group('translate(-20 -18) skewY(3)')
for (let i = 0; i < 4; i++) {
	const y = 35 + 177 * i
	rect(0, y, 510, 176, '#292e33')
	rect(0, y, 515, 28, beam)
	for (let j = 0; j < 60; j++) {
		const x = 96 * rnd() + Math.floor(rnd() * 4) * 108
		const h = rnd() * 94 + 12
		rect(x, y + 173 - h, 10 + rnd() * 76, h, oak(), 0.35, 4)
		rect(x, y + 172 - h, 9 + rnd() * 69, 6, '#cac1b2', 0.52)
	}
	rect(0, y + 162, 520, 8, '#8a8278')
	rect(0, y + 171, 520, 26, beam)
}
for (const x of [55, 353, 496]) rect(x, 0, 46, 840, beam)
end()
group('translate(478 111) skewY(-3)')
rect(40, 25, 703, 476, beam)
rect(60, 66, 731, 399, '#989d9f')
rect(78, 176, 632, 39, rack)
for (let i = 0; i < 12; i++) {
	const x = 95 + i * 53,
		y = 68 + rnd() * 59
	group('translate(' + x + ' ' + y + ') rotate(' + (rnd() - 0.5) * 11 + ')')
	rect(-7, 14, 15, 155 + rnd() * 120, '#4c5052', 0.65)
	rect(-18, 0, 32, 100, oak(), 1, 13)
	rect(-17, 0, 11, 93, '#1d242c', 0.6, 8)
	rect(8, 7, 7, 71, '#c8b9a3', 0.8, 5)
	rect(-16, 87, 32, 14, i % 4 ? '#574739' : '#978f82', 1, 5)
	spot(9, 92, 5, 8, '#f5f4eb', 0.76)
	end()
}
rect(70, 223, 661, 27, beam)
rect(59, 221, 687, 5, '#b5a58e')
end()
group('translate(1290 58) skewY(-10) skewX(-2)')
rect(-56, -90, 754, 618, '#46494e')
rect(-27, -48, 784, 534, shade('glass', '#b9cfdf', '#f9ffff', 0.2, 1))
for (let i = 0; i < 220; i++) {
	const r = rnd() * 53 + 5
	spot(rnd() * 625, rnd() * 450, r, r, rnd() > 0.45 ? '#ffffff' : '#819693', rnd() * 0.44)
}
for (const x of [-20, 108, 250, 410, 570]) {
	rect(x, -50, x === -20 ? 38 : 23, 600, beam)
	rect(x - 2, -50, 5, 542, '#ced5d2')
}
for (const y of [115, 292, 461]) {
	rect(0, y, 780, 25, '#666662')
	rect(0, y, 780, 6, '#e0e6de')
}
rect(-54, 481, 745, 80, beam)
rect(-55, 475, 700, 9, '#ebe6de')
end()
for (const x of [489, 1208, 1296]) {
	rect(x, -20, 68, 920, beam)
	rect(x + 58, -20, 12, 920, '#d5d1c5', 0.6)
}
await layer(12.5)
group('translate(10 563) skewY(-3)')
for (let y = 0; y < 4; y++) {
	const x = rnd() * 105 + 5
	rect(x, 13 + y * 50, 700, 42, oak(), 0.86)
	rect(x, 13 + y * 50, 680, 8, '#d7cfc0', 0.8)
	rect(x + 669, 13 + y * 50, 40, 42, '#c3b8ac', 0.6)
}
for (const x of [98, 302, 478]) {
	group('translate(' + x + ' ' + (18 - rnd() * 8) + ') scale(' + (rnd() * 0.5 + 0.6) + ')')
	rect(0, -48, 208, 48, beam, 1, 7)
	rect(0, -48, 205, 6, '#9c9184')
	group('translate(96,-42) rotate(-26)')
	rect(0, -84, 17, 91, '#343a3b')
	rect(-17, -69, 17, 73, oak())
	end()
	spot(38, -67, 20, 25, '#403d39')
	spot(48, -79, 5, 9, '#b7a48b')
	end()
}
rect(-40, 185, 2310, 40, beam)
rect(-40, 181, 2310, 7, '#bcb3a6')
end()
for (let i = 0; i < 7; i++) {
	group('translate(' + (1460 + i * 57) + ' ' + (104 + rnd() * 340) + ') rotate(' + (rnd() * 17 - 13) + ')')
	rect(0, 0, 78, 800, shade('stock' + i, oak(), '#373d3f', 0.85, 0.2))
	rect(-7, 0, 12, 800, '#585752')
	rect(58, 0, 10, 800, '#cfcbbe', 0.85)
	rect(0, 0, 65, 9, '#f3f4e9', 0.85)
	end()
}
await layer(8)
spot(1490, 227, 748, 710, sun, 0.52)
group('translate(1520 -90) rotate(54)')
for (let i = 0; i < 12; i++)
	rect(rnd() * 334, 0, rnd() * 106, 1603, shade('ray' + i, '#eff7ff', '#a2b3bc'), rnd() * 0.05)
end()
rect(0, 0, width, height, shade('deep', '#596571', '#30393e'), 0.19)
rect(0, 0, 1130, height, glow('shade', '#141d25', '#25282f'), 0.47)
await layer(18)
const out = 'src/components/experiences/worlds/dougong/art'
mkdirSync(out, { recursive: true })
await sharp({ create: { width, height, channels: 3, background: '#373938' } })
	.composite(layers)
	.webp({ quality: 88, effort: 6 })
	.toFile(out + '/shop.webp')
