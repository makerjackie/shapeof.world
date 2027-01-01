import * as T from 'three'
import { mergeOwned } from '../repeated-geometry'
import { CHASSIS_GEOMETRY as chassis, VEHICLE_SPEC as spec } from '../vehicle-spec'
import { ASSET_INSTALL as mount } from '../asset-config'
import { box } from './hardware'

type Vec = [number, number, number]

/** Static fittings visible through the open bonnet. Their datum is the same
 * crank axis as the CAD. Keep the six finishes in a handful of draw calls. */
export function bay(attach: (geometry: T.BufferGeometry, finish: string) => void) {
	const bins = new Map<string, T.BufferGeometry[]>()
	function add(finish: string, g: T.BufferGeometry) {
		const bin = bins.get(finish) ?? []
		bin.push(g.index ? g.toNonIndexed() : g)
		if (g.index) g.dispose()
		bins.set(finish, bin)
	}
	function block(finish: string, centre: Vec, size: Vec, radius: number) {
		add(finish, box(...size, radius).translate(...centre))
	}
	function cover(finish: string, x: number, y: number, z: number, r: number, h: number) {
		add(finish, new T.CylinderGeometry(r, 1.04 * r, h, 12).translate(x, y, z))
	}
	function hose(radius: number, points: Vec[]) {
		const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
		add('Rubber', new T.TubeGeometry(curve, 21, radius, 10))
	}

	// Undertray and the continuation of the driveline tunnel, seen between
	// the bulkhead and the head casting when the outer panel is taken away.
	block('Liner', [1.407, .071, 0], [1.41, .016, 1.13], .006)
	block('Panel', [.94, .535, 0], [.52, .027, .43], .013)
	for (const z of [-.2, .2]) {
		block('Panel', [.941, .419, z], [.516, .244, .023], .011)
		for (const x of [.748, .977, 1.166]) cover('Stamp', x, .55, z, .013, .01)
	}

	for (let i = 0; i < 5; i++) {
		block('Graphite', [.804 + i * .074, .551, 0], [.027, .016, .335], .007)
	}
	// Cooler, fin ends, fan shroud and seals. The v4 upper cross tie limits
	// the front face of the radiator and the rolled edge of the hood its top.
	const [x, y] = spec.engine.radiatorPosition, [w, h, d] = chassis.radiatorSize
	const rx = x - .035, ry = y - .037
	block('Graphite', [rx, ry, 0], [w, h, d], .012)
	for (let i = 0; i < chassis.radiatorFins; i++) {
		const level = ry - h / 2 + (i + .5) / chassis.radiatorFins * h
		block('Iron', [rx + w / 2, level, 0], [.009, .006, d - .06], .002)
	}
	add('Rubber', new T.TorusGeometry(chassis.fanRadius, .012, 8, 48).rotateY(Math.PI / 2).translate(rx - .05, ry, 0))
	block('Panel', [rx, ry + h / 2, 0], [w + .011, .025, d + .035], .01)
	for (const sign of [-1, 1]) {
		block('Graphite', [rx, ry, sign * (d / 2 + .026)], [.093, h, .056], .014)
		block('Liner', [2.025, .54, sign * .572], [.408, .029, .26], .013)
		block('Liner', [2.098, .571, sign * .454], [.09, .157, .07], .019)
		block('Graphite', [2.036, .553, sign * .642], [.356, .023, .051], .009)
		for (const a of [1.975, 2.172]) cover('Shaft', a, .568, sign * .642, .009, .009)
		cover('Shaft', rx, .773, sign * .339, .014, .009)
	}
	hose(.022, [[rx, .69, .397], [1.853, .702, .372], [1.809, .713, .225], [1.746, .632, .111]])
	hose(.025, [[rx, .423, -.397], [1.82, .46, -.401], [1.765, .457, -.28], [1.75, .42, -.22]])
	// The four plug boots and the loom follow the actual cylinder spacing.
	for (let i = 0; i < 4; i++) {
		const a = spec.engine.cylinder1X - i * mount.cylinderSpacing
		block('Panel', [a, .73, 0], [.065, .022, .05], .007)
		block('Rubber', [a, .729, -.046], [.034, .015, .051], .006)
		cover('Shaft', a + .021, .742, 0, .005, .004)
	}
	hose(.009, [[1.731, .732, -.068], [1.565, .732, -.068], [1.324, .73, -.068], [1.24, .565, -.08], [1.021, .53, -.25]])
	for (const [finish, group] of bins) {
		const g = mergeOwned(group).translate(-mount.engineCenterX, -mount.crankY, 0)
		attach(g, finish)
	}
}
