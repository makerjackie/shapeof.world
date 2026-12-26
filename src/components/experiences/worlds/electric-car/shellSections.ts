import {ease, lerp, profile, type XYZ} from './shellMesh'

// Symmetric transverse body stations, in metres. Longitudinal X increases towards the tail.
// The bumper, fender and deck surfaces share the same closing section at ±JOIN.
export const JOIN = 2.055
export const HINGE = .974
export const RIM = .393
export const POS = [-1, 1] as const
export const NINETY = Math.PI * .5

export const belt = profile([
	[-JOIN, .769], [-1.85, .855], [-1.55, .936], [-1.34, .943], [-1.09, .933],
	[-.64, .923], [-.21, .927], [.38, .942], [.79, .969], [1.2, 1.014],
	[1.52, 1.041], [1.8, 1.029], [JOIN, .982],
])
const beam = profile([
	[-JOIN, .907], [-1.84, .934], [-1.48, .96], [-1.16, .948], [-.68, .928],
	[.1, .921], [.71, .933], [1.15, .951], [1.49, .96], [1.91, .937], [JOIN, .916],
])
const lower = profile([
	[.15, .076], [.19, .041], [.225, .026], [.259, .021], [.282, .023],
	[.331, .034], [.451, .018], [.625, .002], [.734, 0], [1.1, .001],
])
const endDrop = (s: number) => s < 0 ? .054 : .029
const endDepth = (s: number) => s < 0 ? .281 : .302
const shoulder = profile([
	[0, .065], [.014, .033], [.033, .018], [.065, .009],
	[.091, .004], [.104, .001], [.117, .002], [.158, .004], [.227, 0],
])
export function width(x: number, y: number) {
	const d = belt(x) - y
	const door = ease(Math.abs(x), 1.38, .68)
	const cut = (y - .355 - (x + .98) * .039) / .084
	return beam(x) - lower(y) - shoulder(d) - .028 * Math.exp(-cut * cut) * door
}
export const side = (x: number, y: number, sign: number, extra = 0): XYZ => [x, y, sign * (width(x, y) + extra)]
const railZ = profile([
	[-JOIN, .684], [-1.71, .707], [-1.35, .737], [-1.11, .755],
	[-.65, .702], [-.19, .661], [.46, .658], [.94, .67], [1.37, .691], [1.78, .702], [JOIN, .672],
])
const deckEnd = (s: number) => belt(s * JOIN) - endDrop(s)
function railEnd(s: number) {
	const x = s * JOIN
	return deckEnd(s) + endDrop(s) * Math.pow(railZ(x) / width(x, belt(x)), 2)
}
export const railY = profile([
	[-JOIN, railEnd(-1)], [-1.92, .797], [-1.68, .848], [-1.44, .898],
	[-1.24, .941], [-1.125, .991], [-.985, 1.09], [-.748, 1.244], [-.49, 1.377],
	[-.21, 1.453], [.19, 1.482], [.52, 1.475], [.86, 1.438], [1.15, 1.365],
	[1.46, 1.237], [1.72, 1.11], [1.958, 1.018], [JOIN, railEnd(1)],
])
const crownY = profile([
	[-JOIN, deckEnd(-1)], [-1.946, .759], [-1.71, .836], [-1.49, .878],
	[-1.303, .914], [-1.134, .941], [-1.016, 1.034], [-.792, 1.221], [-.54, 1.388],
	[-.34, 1.469], [-.11, 1.518], [.29, 1.54], [.61, 1.528], [.96, 1.475],
	[1.28, 1.363], [1.54, 1.238], [1.829, 1.088], [JOIN, deckEnd(1)],
])
const archBlend = (x: number) => ease(Math.abs(x), 1.79, JOIN)
function wrap(x: number, z: number) {
	const s = Math.sign(x), w = width(x, belt(x))
	return x + s * archBlend(x) * endDepth(s) * Math.sqrt(Math.max(0, 1 - (z / w) ** 2))
}

/** Lower belt → roof rail. Windows and their seals are clipped parametrically on this surface. */
export function quarter(x: number, v: number, sign: number, extra = 0): XYZ {
	const y0 = belt(x), w0 = width(x, y0), w1 = railZ(x)
	const c = ease(x, -1.24, -.96) * ease(x, 1.94, 1.34)
	const z = lerp(w0, w1, v * (1 - .29 * c * (1 - v)))
	const y = lerp(y0, railY(x), v) + (1 - archBlend(x)) * v * (1 - v) * (.038 + .016 * c)
	const edge = endDrop(x) * ((z / w0) ** 2 - lerp(1, (w1 / w0) ** 2, v))
	return [wrap(x, z), y + edge * archBlend(x) + extra * (1 - .74 * c), sign * (z + extra * c)]
}

/** Mirrored upper skin. The lower windscreen has a bowed cowl and the hood has two power creases. */
export function deck(x: number, u: number, extra = 0): XYZ {
	const z = railZ(x) * u, center = 1 - u * u
	const cowl = .143 * ease(x, -1.62, -1.13) * ease(x, -.24, -1.13)
	const crease = Math.exp(-(((Math.abs(u) - .782) / .133) ** 2))
	const power = .018 * crease * center * 2.5 * ease(x, -JOIN, -1.79) * ease(x, -1.114, -1.27)
	const y = lerp(railY(x), crownY(x), center) + power
	return [wrap(x, z) - cowl * center, y + extra, z]
}

const nose = profile([
	[.15, .269], [.193, .297], [.212, .298], [.244, .277],
	[.319, .289], [.379, .301], [.453, .32], [.546, .338], [.61, .334],
	[.682, .317], [.735, .296], [belt(-JOIN), endDepth(-1)],
])
const tail = profile([
	[.15, .195], [.222, .219], [.317, .288], [.395, .302], [.459, .319],
	[.552, .345], [.627, .311], [.817, .277], [.914, .282], [belt(JOIN), endDepth(1)],
])
export const capTop = (s: number, angle: number) => belt(s * JOIN) - endDrop(s) * Math.cos(angle) ** 2
export const hatchAngle = Math.asin(railZ(JOIN) / width(JOIN, belt(JOIN)))

/** Angle is zero on the vehicle centreline. At ±90° the surfaces meet the side tangentially. */
export function cap(s: number, angle: number, y: number, extra = 0): XYZ {
	const c = Math.cos(angle), station = s * JOIN
	const h = y + endDrop(s) * c * c * ease(y, .32, .662)
	return [s * (JOIN + ((s < 0 ? nose(h) : tail(h)) + extra) * c), y, (width(station, h) + extra) * Math.sin(angle)]
}
