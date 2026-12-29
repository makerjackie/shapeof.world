import * as T from 'three'

import { batchHardware, plate } from './hardware'
import { STATIONS, legFoot } from './rocket-geometry'

/** One member of the recovery crew, only after securing the stage. All dimensions in metres. */
export function recoveryCrew() {
	const group = new T.Group()
	group.name = 'recovery-crew'
	const items: Array<{ dispose: () => void }> = []
	const keep = <T extends { dispose: () => void }>(item: T) => (items.push(item), item)
	const cloth = keep(new T.MeshStandardMaterial({ color: '#27313b', roughness: 0.87 }))
	const jacket = keep(new T.MeshStandardMaterial({ color: '#eb772d', emissive: '#81340f', roughness: 0.68 }))
	const boot = keep(new T.MeshStandardMaterial({ color: '#15181a', roughness: 0.63 }))
	const tape = keep(new T.MeshStandardMaterial({ color: '#eee7cd', emissive: '#8f784f', roughness: 0.36 }))
	const visor = keep(new T.MeshStandardMaterial({ color: '#453027', roughness: 0.19, metalness: 0.35 }))
	type Point = [number, number, number]
	function part(material: T.Material, g: T.BufferGeometry, at: Point) {
		const m = new T.Mesh(keep(g), material)
		m.position.set(...at)
		m.castShadow = m.receiveShadow = true
		group.add(m)
		return m
	}
	function limb(material: T.Material, a: Point, b: Point, radius: number) {
		const start = new T.Vector3(...a),
			dir = new T.Vector3(...b).sub(start)
		const length = dir.length()
		const g = new T.CapsuleGeometry(radius, Math.max(0.005, length - radius * 1.1), 4, 10)
		const m = part(material, g, start.addScaledVector(dir, 0.5).toArray())
		m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
	}
	for (const s of [-1, 1]) {
		part(boot, plate(0.119, 0.129, 0.265, 0.039), [0.163 * s, 0.065, 0.03 + s * 0.062]).rotation.y = s * 0.17
		const knee: Point = [0.129 * s, 0.52, 0.049 + s * 0.045]
		limb(cloth, [0.17 * s, 0.121, 0.05 * s], knee, 0.076)
		limb(cloth, knee, [0.091 * s, 0.932, 0], 0.096)
		part(tape, new T.CylinderGeometry(0.08, 0.081, 0.028, 12), [0.156 * s, 0.25, 0.016 + 0.049 * s])
		const elbow: Point = [0.275 * s, 1.165, 0.033]
		limb(jacket, [s * 0.185, 1.39, -0.016], elbow, 0.075)
		limb(cloth, elbow, [s * 0.236, 0.916, 0.103], 0.059)
		limb(boot, [s * 0.236, 0.91, 0.106], [s * 0.224, 0.829, 0.126], 0.049)
	}
	part(jacket, new T.CylinderGeometry(0.228, 0.186, 0.47, 18).scale(1, 1, 0.66), [0, 1.195, -0.012]).rotation.x = -0.066
	part(tape, new T.CylinderGeometry(0.209, 0.208, 0.038, 18).scale(1, 1, 0.68), [0, 1.112, -0.007])
	part(boot, new T.CylinderGeometry(0.19, 0.185, 0.066, 18).scale(1, 1, 0.72), [0, 0.961, 0])
	part(cloth, new T.SphereGeometry(0.111, 16, 10).scale(1, 1.36, 1.1), [0, 1.555, -0.02])
	part(visor, new T.SphereGeometry(0.104, 12, 8).scale(1, 0.72, 0.88), [0, 1.61, 0.029])
	part(tape, new T.SphereGeometry(0.129, 20, 10, 0, Math.PI * 2, 0, 1.6).scale(1, 0.93, 1.1), [0, 1.629, -0.043]).rotation.x =
		-0.34
	part(tape, new T.CylinderGeometry(0.154, 0.155, 0.023, 20).scale(1, 1, 1.13), [0, 1.645, -0.021]).rotation.x = -0.34
	batchHardware(group, new Set(), keep)
	group.position.set(4.2, 0, 17.5)
	group.rotation.y = 3.38
	return { group, dispose: () => items.forEach((d) => d.dispose()) }
}

/** Narrow contact penumbrae survive even when the long shadows run off the deck. */
export function contactShadow() {
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = 512
	const ctx = canvas.getContext('2d')!
	ctx.translate(256, 256)
	ctx.scale(512 / 26, 512 / 26)
	const spot = (x: number, z: number, size: number, alpha: number) => {
		const falloff = ctx.createRadialGradient(x, z, 0, x, z, size)
		falloff.addColorStop(0, `rgba(0,0,0,${alpha})`)
		falloff.addColorStop(1, 'transparent')
		ctx.fillStyle = falloff
		ctx.fillRect(x - size, z - size, size * 2, size * 2)
	}
	spot(0, 0, 8, 0.75)
	const reach = legFoot(1).radial
	for (const a of STATIONS) {
		const x = Math.cos(a) * reach,
			z = Math.sin(a) * reach
		spot(x, z, 1.1, 0.99)
		spot(x, z, 3.1, 0.58)
	}
	const map = new T.CanvasTexture(canvas)
	const material = new T.MeshBasicMaterial({
		map,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -2,
	})
	const mesh = new T.Mesh(new T.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), material)
	mesh.position.y = 0.012
	return {
		mesh,
		dispose() {
			mesh.geometry.dispose()
			material.dispose()
			map.dispose()
		},
	}
}
