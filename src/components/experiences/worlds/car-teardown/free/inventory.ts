// Entries are in service order. The first 17 keys also identify the v1
// saved floor. A unit is an operation, not a count of all the car's screws.
export const corners = ['FL', 'FR', 'RL', 'RR'] as const
export type Corner = typeof corners[number]
export const pieces = [
	'nutsFL', 'nutsFR', 'nutsRL', 'nutsRR', 'wheelFL', 'wheelFR', 'wheelRL', 'wheelRR',
	'hood', 'doorL', 'doorR', 'front', 'rear', 'seatL', 'seatR', 'driver', 'back',
	'glassL', 'glassR', 'mirrorL', 'mirrorR', 'hatch', 'lampFL', 'lampFR', 'lampRL', 'lampRR',
	'wiperL', 'wiperR', 'screen', 'backlight', 'quarterL', 'quarterR',
	'linerFL', 'linerFR', 'linerRL', 'linerRR', 'caliperFL', 'caliperFR', 'caliperRL', 'caliperRR',
	'rotorFL', 'rotorFR', 'rotorRL', 'rotorRR', 'strutFL', 'strutFR', 'strutRL', 'strutRR',
	'handwheel', 'dash', 'gas', 'pedal', 'steering', 'battery', 'airbox', 'cooler', 'loom',
	'roof', 'flankL', 'flankR', 'tub', 'shaft', 'diff', 'gearbox', 'engine',
] as const
export type Piece = typeof pieces[number]
export type Spot = readonly [x: number, z: number, turn?: number]
export type Floor = Partial<Record<Piece, Spot>>
export type Layout = { floor: Floor; arranged: boolean; tall?: boolean }
export const initial = (): Layout => ({ floor: {}, arranged: false })

const families = ['nuts', 'wheel', 'door', 'mirror', 'lamp', 'wiper', 'liner', 'caliper', 'rotor', 'strut', 'flank'] as const
export function kind(id: Piece) {
	if (id === 'front' || id === 'rear') return 'bumper'
	if (id === 'driver' || id === 'back' || id.startsWith('seat')) return 'seat'
	if (id === 'screen' || id === 'backlight' || id.startsWith('quarter') || id.startsWith('glass')) return 'glass'
	return families.find(group => id.startsWith(group)) ?? id
}
export function heavy(id: Piece) {
	return id === 'engine' || id === 'gearbox' || id === 'diff'
}
export function carriedBy(id: Piece): Piece | undefined {
	if (id.startsWith('glass') || id.startsWith('mirror')) return id.endsWith('L') ? 'doorL' : 'doorR'
}

// All the members of a row must be off the car. Only the two central
// seats admit a choice of exits. See SOURCES for the model-specific cuts.
type Rules = Partial<Record<Piece, readonly Piece[]>>
export const required: Rules = {
	seatL: ['doorL'], seatR: ['doorR'],
	glassL: ['doorL'], mirrorL: ['doorL'], glassR: ['doorR'], mirrorR: ['doorR'],
	lampFL: ['front'], lampFR: ['front'], lampRL: ['hatch'], lampRR: ['hatch'],
	screen: ['wiperL', 'wiperR'],
	handwheel: ['screen'], dash: ['handwheel'], gas: ['dash'], pedal: ['dash'],
	steering: ['dash'], battery: ['hood'], airbox: ['hood'], cooler: ['front'],
	loom: ['battery'], roof: ['screen', 'backlight', 'quarterL', 'quarterR', 'doorL', 'doorR'],
	flankL: ['doorL', 'hood', 'lampFL', 'lampRL', 'rear', 'linerFL', 'linerRL'],
	flankR: ['doorR', 'hood', 'lampFR', 'lampRR', 'rear', 'linerFR', 'linerRR'],
	tub: ['driver', 'back', 'seatL', 'seatR', 'gas', 'pedal', 'steering', 'roof'],
	shaft: ['tub'], diff: ['shaft'], gearbox: ['shaft'], engine: ['airbox', 'loom', 'cooler'],
}
for (const c of corners) {
	required[`wheel${c}`] = [`nuts${c}`]
	required[`liner${c}`] = [`wheel${c}`]
	required[`caliper${c}`] = [`wheel${c}`]
	required[`rotor${c}`] = [`caliper${c}`]
	required[`strut${c}`] = [`rotor${c}`, `liner${c}`]
}
const exits: readonly Piece[] = ['seatR', 'seatL']
export const either: Rules = { driver: exits, back: exits }
export function clear(id: Piece, gone: (p: Piece) => boolean) {
	return (required[id]?.every(gone) ?? true) && (either[id]?.some(gone) ?? true)
}
const dependants = new Map(pieces.map(id => [id, pieces.filter(p =>
	required[p]?.includes(id) || either[p]?.includes(id))]))
const groups: Piece[][] = [
	['doorL', 'glassL', 'mirrorL'], ['doorR', 'glassR', 'mirrorR'],
	['front', 'lampFL', 'lampFR', 'cooler'], ['rear', 'lampRL', 'lampRR'],
	['hatch', 'backlight'], ['roof', 'wiperL', 'wiperR', 'screen', 'quarterL', 'quarterR'],
	['dash', 'handwheel', 'gas', 'pedal'], ['battery', 'loom'], ['shaft', 'diff'],
]
for (const c of corners) groups.push([`rotor${c}`, `liner${c}`, `caliper${c}`, `strut${c}`])
const bundles = new Map(pieces.map(p => [p, groups.find(row => row.includes(p)) ?? [p]]))

/** A link from a large screen can leave a touch group half assembled.
 * Only take members still on the car. Only return members on the floor. */
export function bundle(floor: Floor, id: Piece, compact = false) {
	return compact ? bundles.get(id)!.filter(p => !!floor[p] === !!floor[id]) : [id]
}

/** Return one reachable part, including when several layers cover a joint.
 * Check only the prerequisites of the proposed removal or the dependants
 * it would strand. The same rules serve the full and folded graphs. */
export function blocker(floor: Floor, id: Piece, side = 1, compact = false): Piece | undefined {
	const fitting = !!floor[id]
	const visit = (p: Piece, path: Piece[]): Piece => {
		const group = bundle(floor, p, compact)
		const gone = (q: Piece) => group.includes(q) ? !fitting : !!floor[q]
		let next: Piece | undefined
		if (fitting) {
			for (const member of group) {
				next = dependants.get(member)!.find(q => gone(q) && !clear(q, gone))
				if (next) break
			}
		} else {
			for (const q of group) {
				next = required[q]?.find(n => !gone(n))
				if (!next && either[q] && !either[q]!.some(gone)) next = side < 0 ? 'seatL' : 'seatR'
				if (next) break
			}
		}
		return next && !path.includes(next) ? visit(next, [...path, p]) : p
	}
	const target = visit(id, [])
	return target === id ? undefined : target
}
