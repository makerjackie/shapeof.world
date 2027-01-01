import { carriedBy, corners, heavy, kind, pieces, type Piece } from './inventory'

// Seconds from the first movement of the engine. Windows and mirrors seat
// on their own loose door before the hinges carry the whole assembly in.
const cue: Partial<Record<Piece, number>> = {
	engine: 0, gearbox: .36, diff: .48, shaft: .72, tub: 1.13,
	steering: 1.38, gas: 1.63, pedal: 1.7, airbox: 1, cooler: 1.15, loom: 1.24, battery: 1.43,
	dash: 1.85, handwheel: 2.16, flankL: 1.73, flankR: 1.86, roof: 2.14,
	quarterL: 2.66, quarterR: 2.72, screen: 2.75, backlight: 2.85, wiperL: 3.29, wiperR: 3.38,
	front: 3.32, rear: 3.29, hatch: 3.6, hood: 4.36,
	driver: 2.5, back: 2.66, seatL: 3.16, seatR: 3.27,
	glassL: 3.77, glassR: 3.87, mirrorL: 4.06, mirrorR: 4.15, doorL: 5.04, doorR: 5.23,
}
for (const [i, c] of corners.entries()) {
	cue[`strut${c}`] = .92 + i * .099
	cue[`liner${c}`] = 2.37 + i * .083
	cue[`rotor${c}`] = 2.22 + i * .083
	cue[`caliper${c}`] = 2.68 + i * .083
	cue[`lamp${c}`] = 2.91 + i * .083
	cue[`wheel${c}`] = 4.12 + i * .165
	cue[`nuts${c}`] = 4.96 + i * .159
}

export function returnTime(id: Piece) {
	if (carriedBy(id)) return .79
	switch (kind(id)) {
		case 'door': return 1.38
		case 'wheel': return 1.04
		case 'seat': return 1.21
		case 'nuts': return .72
		default: return heavy(id) ? 1.08 : .94
	}
}
export const collect = [...pieces].sort((a, b) => cue[a]! - cue[b]!).map(id => ({ id, delay: cue[id]! }))
export const touchdown = Math.max(...collect.map(({ id, delay }) => delay + returnTime(id)))
export const finale = touchdown + .57

export function peel(id: Piece) {
	if (carriedBy(id)) return .11
	if (heavy(id) || id === 'shaft' || id === 'steering') return .47
	switch (kind(id)) {
		case 'seat': return id === 'driver' || id === 'back' ? .42 : .27
		case 'flank': case 'rotor': case 'dash': return .29
		case 'wheel': case 'lamp': case 'liner': case 'glass': return .14
		case 'strut': case 'tub': return .37
		default: return .04
	}
}
