export type OrbitalElements = { a: number; e: number; i: number; L: number; lp: number; node: number }
function degToRad(deg: number) {
	return (deg * Math.PI) / 180
}

function solveKepler(M: number, e: number) {
	// Monotone bracketed solve remains stable for near-parabolic comets.
	let lo = 0,
		hi = Math.PI * 2
	let E = e < 0.8 ? M : Math.PI
	for (let iteration = 0; iteration < 64; iteration++) {
		const f = E - e * Math.sin(E) - M
		if (Math.abs(f) < 1e-13) break
		if (f > 0) hi = E
		else lo = E
		const next = E - f / (1 - e * Math.cos(E))
		E = next > lo && next < hi ? next : (lo + hi) / 2
	}
	return E
}

export function orbitalPeriodDays(elements: OrbitalElements) {
	return Math.pow(elements.a, 1.5) * 365.25
}

export function orbitalPosition(
	elements: OrbitalElements,
	simDays: number,
	periodDays = orbitalPeriodDays(elements),
): [number, number, number] {
	const { a, e, i, L, lp, node } = elements
	const inc = degToRad(i)
	const Lr = degToRad(L)
	const lpRad = degToRad(lp)
	const nodeRad = degToRad(node)
	const M = ((((Lr - lpRad) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) + ((2 * Math.PI) / periodDays) * simDays
	const E = solveKepler(((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), e)
	const x = a * (Math.cos(E) - e)
	const y = a * Math.sqrt(1 - e * e) * Math.sin(E)
	const arg = lpRad - nodeRad
	const cosArg = Math.cos(arg)
	const sinArg = Math.sin(arg)
	const cosNode = Math.cos(nodeRad)
	const sinNode = Math.sin(nodeRad)
	const cosInc = Math.cos(inc)
	const sinInc = Math.sin(inc)
	const X = (cosNode * cosArg - sinNode * sinArg * cosInc) * x + (-cosNode * sinArg - sinNode * cosArg * cosInc) * y
	const Y = sinArg * sinInc * x + cosArg * sinInc * y
	const Z = (sinNode * cosArg + cosNode * sinArg * cosInc) * x + (-sinNode * sinArg + cosNode * cosArg * cosInc) * y
	// Right-handed Y-up mapping of ecliptic (X, Y, Z): (X, Z, -Y).
	return [X, Y, -Z]
}

export function orbitPathPoints(elements: OrbitalElements, segments = 420): Float32Array {
	const pts = new Float32Array(segments * 3)
	const { a, e, i, node, lp } = elements
	const inc = degToRad(i)
	const nodeRad = degToRad(node)
	const arg = degToRad(lp - node)
	const cosArg = Math.cos(arg)
	const sinArg = Math.sin(arg)
	const cosNode = Math.cos(nodeRad)
	const sinNode = Math.sin(nodeRad)
	const cosInc = Math.cos(inc)
	const sinInc = Math.sin(inc)
	for (let s = 0; s < segments; s++) {
		const M = (s / segments) * 2 * Math.PI
		const x = a * (Math.cos(M) - e)
		const y = a * Math.sqrt(1 - e * e) * Math.sin(M)
		pts[s * 3] = (cosNode * cosArg - sinNode * sinArg * cosInc) * x + (-cosNode * sinArg - sinNode * cosArg * cosInc) * y
		pts[s * 3 + 1] = sinArg * sinInc * x + cosArg * sinInc * y
		pts[s * 3 + 2] = -((sinNode * cosArg + cosNode * sinArg * cosInc) * x + (-sinNode * sinArg + cosNode * cosArg * cosInc) * y)
	}
	return pts
}
