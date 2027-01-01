import { readBoolean, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { arranged, clear, initial, inside, obstacles, overlaps, pieces, rect, type Floor, type Layout, type Spot } from './layout'

// Eleven bits per axis (centimetres), two for a quarter turn. Sparse
// floors send the ids, crowded ones a presence mask instead. No floats.
const digits = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_'
const fields = ['p', 'p1', 'p2', 'p3', 'p4'] as const
const stripe = (n: number) => digits[(n >> 6) & 63] + digits[n & 63]
function check(text: string) {
	let sum = 91
	for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) & 4095
	return stripe(sum)
}
function pack(floor: Floor) {
	const ids = pieces.filter(p => floor[p])
	let body = ''
	if (ids.length <= 9) {
		body += digits[ids.length]
		let value = 0, bits = 0
		for (const id of ids) {
			value |= pieces.indexOf(id) << bits
			bits += 7
			body += digits[value & 63]
			value >>= 6
			bits -= 6
			if (bits >= 6) {
				body += digits[value & 63]
				value >>= 6
				bits -= 6
			}
		}
		if (bits) body += digits[value]
	} else {
		body = 'm'
		for (let i = 0; i < pieces.length; i += 6) {
			let bits = 0
			for (let j = 0; j < 6 && i+j < pieces.length; j++) if (floor[pieces[i+j]]) bits |= 1 << j
			body += digits[bits]
		}
	}
	for (const id of ids) {
		const [x, z, turn = 0] = floor[id]!
		const n = (Math.round(x * 100) + 1024) | ((Math.round(z * 100) + 1024) << 11) | (turn << 22)
		body += stripe(n >> 12) + stripe(n)
	}
	return body + check(body)
}
export function publish(layout: Layout): ShareState {
	if (layout.arranged) return { step: 'free', laid: true }
	const text = pack(layout.floor)
	const state: ShareState = { step: 'free' }
	for (const [i,k] of fields.entries()) if (i * 64 < text.length) state[k] = text.slice(i*64,i*64+64)
	return state
}
function safe(floor: Floor) {
	return pieces.every(p => {
		const point = floor[p]
		if (!point) return true
		const box = rect(p, point, floor)
		return clear(p, q => !!floor[q]) && inside(box) && !obstacles(floor,p).some(b => overlaps(box,b))
	})
}
function unpack(raw: string): Floor | undefined {
	if (raw.length < 3 || check(raw.slice(0,-2)) !== raw.slice(-2)) return
	const d = (i: number) => digits.indexOf(raw[i])
	const ids: number[] = []
	let at = 1
	if (raw[0] === 'm') {
		for (let i = 0; i < pieces.length; i++) if (d(1+Math.floor(i/6)) & (1 << (i%6))) ids.push(i)
		at += Math.ceil(pieces.length/6)
	} else {
		const count = d(0)
		if (count > 9) return
		let value = 0, bits = 0
		for (let i = 0; i < count; i++) {
			while (bits < 7) { value |= d(at++) << bits; bits += 6 }
			ids.push(value & 127)
			value >>= 7
			bits -= 7
		}
	}
	if (raw.length !== at + ids.length * 4 + 2) return
	const floor: Floor = {}
	for (const i of ids) {
		const id = pieces[i]
		if (!id || floor[id]) return
		const n = (d(at) << 18) | (d(at+1) << 12) | (d(at+2) << 6) | d(at+3)
		const x = ((n & 2047) - 1024) / 100, z = (((n >> 11) & 2047) - 1024) / 100
		at += 4
		floor[id] = n >> 22 ? [x,z,n >> 22] : [x,z]
	}
	return pack(floor) === raw && safe(floor) ? floor : undefined
}

const present = (source: Record<string,string>, key: string) => Object.hasOwn(source, key)
export function hasLayout(source: Record<string, string>) {
	return ['laid', 'loose', 'more', ...fields].some(key => present(source,key))
}
function legacy(source: Record<string, string>): Floor | undefined {
	if (readOption(source, 'loose', ['none'], '') === 'none') return {}
	const field = (key: string) => readPattern(source, key, /^(?:[0-9a-z]{5}){1,12}$/, '')
	const first = field('loose'), last = field('more')
	if (!first || present(source, 'more') && (first.length !== 60 || !last)) return
	const text = first + last
	if (text.length > 85) return
	const floor: Floor = {}
	for (let i = 0; i < text.length; i += 5) {
		const index = parseInt(text[i],36)
		if (index > 16 || floor[pieces[index]]) return
		const coord = (j: number) => (parseInt(text.slice(i+j,i+j+2),36)-600)/100
		const point: Spot = [coord(1), coord(3)]
		floor[pieces[index]] = point
	}
	return safe(floor) ? floor : undefined
}
export function readLayout(source: Record<string, string>, vertical = false): Layout {
	const packed = fields.some(k => present(source,k))
	const old = present(source, 'loose') || present(source, 'more')
	if (present(source, 'laid')) {
		return !packed && !old && readBoolean(source, 'laid', false) ? arranged(vertical) : initial()
	}
	if (!packed) return { floor: legacy(source) ?? {}, arranged: false }
	if (old) return initial()
	let text = ''
	for (const [i,k] of fields.entries()) {
		if (!present(source,k)) continue
		const chunk = readPattern(source, k, /^[0-9a-zA-Z_-]{1,64}$/, '')
		if (!chunk || text.length !== i * 64) return initial()
		text += chunk
	}
	return { floor: unpack(text) ?? {}, arranged: false }
}
