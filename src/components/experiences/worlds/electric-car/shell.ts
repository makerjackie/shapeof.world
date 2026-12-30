import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { interiorMirror } from './shellMirror'
import { Skin } from './shellMesh'
import type { Sedan } from './sedan'
import { gatePivot, flapPivot } from './section-profile'

const POS = [-1, 1] as const

function liftSupports(root: Group, hinge: Vector3) {
	const body = new CylinderGeometry(0.014, 0.014, 0.467, 10)
	const stem = new CylinderGeometry(0.008, 0.008, 1, 10)
	const plastic = new MeshStandardMaterial({ color: 0x1d2329, roughness: 0.36, metalness: 0.21 })
	const chrome = new MeshStandardMaterial({ color: 0xb0b7bf, roughness: 0.246, metalness: 0.88 })
	const axis = new Vector3(0, 0, 1),
		up = new Vector3(0, 1, 0),
		t = new Vector3()
	const pins = POS.map((s) => {
		const lower = new Mesh(body, plastic),
			upper = new Mesh(stem, chrome)
		lower.name = upper.name = 'tailgate stay'
		root.add(lower, upper)
		const base = new Vector3(1.754, 0.845, s * 0.667)
		const tip = new Vector3(1.344, 1.292, s * 0.655).sub(hinge)
		return { base, tip, lower, upper }
	})
	let last = NaN
	return (angle: number) => {
		if (last === angle) return
		last = angle
		for (const { base, tip, lower, upper } of pins) {
			t.copy(tip).applyAxisAngle(axis, angle).add(hinge).sub(base)
			const length = t.length()
			t.normalize()
			lower.position.copy(base).addScaledVector(t, 0.2335)
			lower.quaternion.setFromUnitVectors(up, t)
			upper.position.copy(base).addScaledVector(t, (length + 0.464) * 0.5)
			upper.scale.y = length - 0.464
			upper.quaternion.copy(lower.quaternion)
		}
	}
}

/** Keep the three different rotation centres out of the compressed mesh.
 * A moving pane must have exactly the same local pose as its metal frame. */
function hinge(parent: Group, part: Sedan[keyof Sedan], name: string, centre: readonly [number, number, number]) {
	const group = new Group()
	group.name = name
	group.position.set(...centre)
	part.position.sub(group.position)
	group.add(part)
	parent.add(group)
	return group
}

export function createShell(model: Sedan) {
	const root = new Group(),
		glass = new Group()
	root.name = 'coachwork'
	glass.name = 'glazing'
	root.add(model.Body, glass, model.Socket)
	glass.add(model.Windows)
	const hatch = hinge(root, model.Gate, 'liftgate', gatePivot)
	const rearGlass = hinge(glass, model.BackGlass, 'rear screen', gatePivot)
	const flap = hinge(root, model.Flap, 'charge door', flapPivot)
	const port = model.Socket
	port.name = 'charge inlet'
	hatch.userData.evPart = rearGlass.userData.evPart = 'cargo'
	flap.userData.evPart = port.userData.evPart = 'charge'
	const supports = liftSupports(root, hatch.position)
	const trim = new Skin(),
		alloy = new Skin(),
		led = new Skin()
	const mirror = interiorMirror(trim, alloy, led)
	const edge = new MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.32 })
	const wall = new MeshStandardMaterial({ vertexColors: true, metalness: 0.12, roughness: 0.52 })
	root.add(mirror, new Mesh(trim.geometry(), wall), new Mesh(alloy.geometry(), edge), new Mesh(led.geometry(), edge))
	const lamps = new Set<MeshStandardMaterial>()
	root.traverse((o) => {
		if (!(o instanceof Mesh)) return
		const m = o.material
		if (m.name === 'RedLed' || m.name === 'Charge') lamps.add(m)
	})
	function update(braking: number, plugged: number, open: number) {
		hatch.rotation.z = rearGlass.rotation.z = 1.23 * open
		supports(hatch.rotation.z)
		flap.rotation.y = -1.95 * plugged
		port.visible = plugged > 0.037
		for (const light of lamps) light.emissiveIntensity = light.name === 'Charge' ? 0.067 + 0.933 * plugged : 0.89 + 3.7 * braking
	}
	update(0, 0, 0)
	return { root, glass, update }
}
