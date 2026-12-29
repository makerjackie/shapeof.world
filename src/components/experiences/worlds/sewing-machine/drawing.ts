import { clamp, mix, PITCH } from './model.ts'
export type Dot = [x: number, y: number]
export type Strokes = Dot[][]
export type Pattern = { lines: Strokes; ratio: number }
export type Darning = { pattern: Pattern; active: boolean; rotation: number; park: number; cursor?: Dot }

export function hoop(aspect: number) {
	const tall = aspect < 0.9
	const h = tall ? Math.max(169, 102 / aspect) : Math.max(152, 181 / aspect)
	return { h, w: tall ? h * aspect * 0.849 : Math.min(151, h * aspect * 0.611), d: h * (tall ? 0.465 : 0.581) }
}
// Store coordinates in the cloth. Keep the drawing's proportions when a
// landscape drawing is opened on a phone or when the browser is resized.
export function printSize(aspect: number, ratio: number) {
	const { w, d } = hoop(aspect)
	const width = Math.min(w, d * ratio)
	return { width, depth: width / ratio }
}
export const sizeOf = (a: Dot, b: Dot) => Math.hypot(b[0] - a[0], b[1] - a[1])
export const along = (a: Dot, b: Dot, t: number): Dot => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
export const onCloth = (p: Dot, w: number, d: number): Dot => [(p[0] - 0.5) * w, (p[1] - 0.5) * d]

// Walk by length, carrying the fractional remainder through every bend.
// A tiny or perfectly stationary motion cannot produce an extra stitch.
export function stitches(path: Dot[], pitch = PITCH) {
	if (!path.length) return []
	const samples = [path[0]]
	let rest = pitch
	for (let i = 1; i < path.length; i++) {
		const a = path[i - 1],
			b = path[i]
		const len = sizeOf(a, b)
		if (len < 1e-9) continue
		let walk = rest
		while (walk <= len + 1e-10) {
			samples.push(along(a, b, Math.min(1, walk / len)))
			walk += pitch
		}
		rest = walk - len
	}
	const end = path.at(-1)!
	if (sizeOf(end, samples.at(-1)!) > 0.02) samples.push(end)
	return samples
}

// Adaptive polyline simplification protects corners, pen lifts and endpoints.
function deviation(p: Dot, a: Dot, b: Dot) {
	const dx = b[0] - a[0],
		dy = b[1] - a[1]
	const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))
	return (p[0] - a[0] - dx * t) ** 2 + (p[1] - a[1] - dy * t) ** 2
}
export function simplify(path: Dot[], tol: number) {
	if (path.length < 3) return path
	const stack = [0, path.length - 1],
		keep = new Uint8Array(path.length)
	keep[0] = keep[path.length - 1] = 1
	while (stack.length) {
		const right = stack.pop()!,
			left = stack.pop()!
		let max = tol ** 2,
			choice = left
		for (let i = left + 1; i < right; i++) {
			const d = deviation(path[i], path[left], path[right])
			if (d > max) {
				max = d
				choice = i
			}
		}
		if (choice !== left) {
			keep[choice] = 1
			stack.push(left, choice, choice, right)
		}
	}
	return path.filter((_, i) => keep[i] === 1)
}
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
function encodeDot(p: Dot) {
	const pair = Math.round(clamp(p[0]) * 511) * 512 + Math.round(clamp(p[1]) * 511)
	return alphabet[pair >> 12] + alphabet[(pair >> 6) & 63] + alphabet[pair & 63]
}
export function pack(lines: Strokes) {
	// Simplify on the same lattice that the link restores. Otherwise a
	// recipient sharing a curve again could lose another set of corners.
	const snap = (n: number) => Math.round(clamp(n) * 511) / 511
	const used = lines
		.filter(p => p.length)
		.slice(-50)
		.map(line => line.map(([x, y]): Dot => [snap(x), snap(y)]))
	let tol = 0.0011,
		data = ''
	do {
		data = used.map(p => simplify(p, tol).map(encodeDot).join('')).join('.')
		tol *= 1.42
	} while (data.length > 510)
	const fields: Record<string, string> = {}
	for (let k = 0; k < data.length; k += 60) fields['p' + k / 60] = data.slice(k, k + 60)
	return fields
}
export function unpack(fields: Record<string, string>): Strokes {
	let data = ''
	for (let i = 0; i < 9; i++) data += fields['p' + i] ?? ''
	if (!/^[a-zA-Z0-9_.-]{3,510}$/.test(data)) return []
	const parts = data.split('.')
	if (parts.length > 50 || parts.some(s => !s.length || s.length % 3 !== 0)) return []
	const lines: Strokes = []
	let travel = 0
	for (const part of parts) {
		const dots: Dot[] = []
		for (let i = 0; i < part.length; i += 3) {
			const k = alphabet.indexOf(part[i]) * 4096 + alphabet.indexOf(part[i + 1]) * 64 + alphabet.indexOf(part[i + 2])
			const p: Dot = [(k >> 9) / 511, (k & 511) / 511]
			if (dots.length) travel += sizeOf(p, dots.at(-1)!)
			dots.push(p)
		}
		lines.push(dots)
	}
	return travel > 18 ? [] : lines
}

export function flourish(t: number): Dot[] {
	const out: Dot[] = []
	// A continuous double-loop flourish for the hands-free tour.
	const n = 168
	for (let i = 0; i <= Math.ceil(t * n); i++) {
		const u = Math.min(i / n, t)
		const a = u * Math.PI * 4
		out.push([0.1 + 0.8 * u + 0.151 * Math.sin(a), 0.544 + 0.212 * Math.cos(a) - 0.105 * Math.sin(a / 2)])
	}
	return out
}
