import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { carFinish } from '~/components/experiences/automotive/finish'
import { ASSET_INSTALL } from '../asset-config'
import { coupePaint } from '../coupe-model'
import { bay } from './bay'
import { flange, liftPads, moulding, nut, positionNuts, studs } from './hardware'
import { corners, kind, pieces, type Corner, type Piece } from './layout'
import { covers, openHub, seats, seatStruts, sills } from './partition'

export type Part = {
	id: Piece
	root: T.Group
	home: T.Vector3
	flat: T.Quaternion
	half: T.Vector3
	outward: T.Vector3
	nuts?: T.InstancedMesh
}
export const sideOf = (id: Piece) => id.endsWith('L') ? -1 : 1

function attitude(id: Piece) {
	const side = sideOf(id)
	const outward = new T.Vector3()
	const flat = new T.Quaternion()
	switch (kind(id)) {
		case 'nuts':
		case 'wheel':
		case 'door':
			outward.z = side
			flat.setFromAxisAngle(new T.Vector3(1, 0, 0), -side * Math.PI / 2)
			break
		case 'seat':
			outward.z = side
			flat.setFromAxisAngle(new T.Vector3(0, 0, 1), .98)
			break
		case 'bumper':
			outward.x = id === 'front' ? 1 : -1
			flat.setFromAxisAngle(new T.Vector3(0, 0, 1), outward.x * Math.PI / 2)
			break
		case 'hood': outward.y = 1
	}
	return { flat, outward }
}

function pivot(id: Piece, shell: T.Group, nuts?: T.InstancedMesh): Part {
	const root = new T.Group()
	root.name = id
	root.userData.freePiece = id
	const { flat, outward } = attitude(id)
	// Centre the pivot on the true footprint with the panel face up.
	const frame = new T.Group()
	frame.quaternion.copy(flat)
	frame.add(shell)
	frame.updateMatrixWorld()
	if (nuts) positionNuts(nuts, 1)
	const bounds = new T.Box3().setFromObject(frame, true)
	const half = bounds.getSize(new T.Vector3()).multiplyScalar(.5)
	const home = bounds.getCenter(new T.Vector3()).applyQuaternion(flat.clone().invert())
	if (nuts) positionNuts(nuts, 0)
	shell.position.copy(home).negate()
	root.position.copy(home)
	root.add(shell)
	return { id, root, home, flat, half, outward, nuts }
}

function cornerName(corner: Corner) {
	return (corner.startsWith('F') ? 'Front' : 'Rear') + corner[1]
}

export function buildCar(asset: GLTF) {
	const body = new T.Group(), root = new T.Group()
	body.name = 'rolling-body'
	root.name = 'free-teardown'
	root.add(body)
	const panels = Object.fromEntries(pieces.map(id => [id, new T.Group()])) as Record<Piece, T.Group>
	const fasteners: Partial<Record<Piece, T.InstancedMesh>> = {}
	const owned = new Set<{ dispose(): void }>()
	function own<A extends { dispose(): void }>(resource: A) {
		owned.add(resource)
		return resource
	}
	const materials = new Map<string, T.MeshStandardMaterial>()
	function finish(id: string, colored: boolean) {
		const key = id + (colored ? '-ao' : '')
		if (!materials.has(key)) {
			const m = own(carFinish(id, coupePaint))
			m.name = id
			m.vertexColors = colored
			// Closed panels cast deep indirect shade over the floor pan and
			// jamb returns. Use the darker e-coat under the upholstery.
			if (id === 'Hide') m.color.set('#935432')
			if (id === 'Glass') m.opacity = .575
			if (id === 'Leather') m.color.set('#372928')
			if (id === 'Zinc') m.color.set('#4b4040')
			if (id === 'Stamp') m.color.set('#383438')
			if (id === 'Zinc' || id === 'Stamp') {
				m.roughness = .51
				m.envMapIntensity = .38
			}
			if (id === 'Aluminium') m.color.set('#858480')
			if (id === 'Bright') m.color.set('#bbb9b5')
			if (id === 'Paint') {
				m.color.multiplyScalar(.73)
				const paint = m.onBeforeCompile
				m.onBeforeCompile = (shader, renderer) => {
					paint.call(m, shader, renderer)
					shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
						// A broad off-axis reflection falls across the deck. A dark
						// flag on its front edge makes the slight crown readable.
						float up = smoothstep(.08, .73, r.y);
						vec3 lightAt = p + (3.7 - p.y) * r / max(.06, r.y);
						float key = 1. - smoothstep(.1, 1.4, abs(lightAt.z + .93 - .2 * lightAt.x));
						float flagEdge = smoothstep(-.4, 2.2, lightAt.z - .18 * lightAt.x);
						outgoingLight *= 1. - .28 * up * flagEdge;
						outgoingLight += vec3(1.,.952,.9) * .067 * key * up;
						outgoingLight *= 1. - .19 * smoothstep(.85, .982, r.y) * smoothstep(2.62, 3.6, p.x);
						#include <opaque_fragment>
					`)
				}
				m.customProgramCacheKey = () => 'free-studio-paint'
			}
			materials.set(key, m)
		}
		return materials.get(key)!
	}
	function mount(parent: T.Object3D, g: T.BufferGeometry, name: string) {
		const material = finish(name, !!g.attributes.color)
		const m = new T.Mesh(g, material)
		m.name = name
		m.castShadow = m.receiveShadow = !material.transparent
		parent.add(m)
		return m
	}

	// Only the free step owns the split geometry. Each original node appears
	// exactly once, either in the rolling body or in a movable assembly.
	const rings = own(flange()), bolts = own(studs()), fastener = own(nut())
	const socket = own(carFinish('Shaft', coupePaint))
	socket.color.set('#b1afac')
	socket.envMapIntensity = .39
	socket.metalness = .86
	socket.roughness = .275
	const open = new Map<T.BufferGeometry, T.BufferGeometry>()
	for (const source of asset.scene.children) {
		const name = source.name
		const door = /^(Door|DoorGlass|Mirror)(L|R)$/.exec(name)
		const corner = corners.find(c => name === 'Wheel' + cornerName(c))
		const group = new T.Group()
		group.name = name
		group.position.copy(source.position)
		group.quaternion.copy(source.quaternion)
		group.scale.copy(source.scale)
		const parent = name === 'Hood' ? panels.hood : door ? panels[door[2] === 'L' ? 'doorL' : 'doorR'] : corner ? panels[`wheel${corner}`] : body
		if (name !== 'Shell' && name !== 'Seats') parent.add(group)
		source.traverse(o => {
			if (!(o instanceof T.Mesh)) return
			const mat: string = o.material.name
			const g: T.BufferGeometry = o.geometry
			if (name === 'Shell' || name === 'Seats' || (name === 'Canopy' && ['Paint','Seal','Panel'].includes(mat))) {
				const splits = name === 'Shell' ? covers(g, mat) : name === 'Seats' ? seats(g) : sills(g)
				for (const [section, part] of Object.entries(splits)) {
					const dest = section === 'body' ? body : panels[section as Piece]
					mount(dest, own(part), mat)
					if (mat === 'Paint' && (section === 'front' || section === 'rear')) {
						mount(dest, own(moulding(part, section === 'front' ? 1 : -1)), 'Graphite')
					}
				}
			} else if (corner && (mat === 'Machined' || mat === 'Rim')) {
				if (!open.has(g)) open.set(g, own(openHub(g, mat)))
				mount(group, open.get(g)!, mat)
			} else if (name === 'Suspension') {
				mount(group, own(seatStruts(g)), mat)
			} else mount(group, g, mat)
		})
		if (corner) {
			mount(group, rings, 'Rim')
			const id = `nuts${corner}` as const, side = sideOf(id)
			const row = own(new T.InstancedMesh(fastener, socket, 5))
			row.position.copy(source.position)
			row.position.z += side * .075
			row.scale.z = side
			row.castShadow = row.receiveShadow = true
			row.frustumCulled = false
			row.name = id + '-five'
			panels[id].add(row)
			fasteners[id] = row
		}
		if (name.startsWith('Disc')) mount(group, bolts, 'Machined')
	}
	const parts = Object.fromEntries(pieces.map(id => [id, pivot(id, panels[id], fasteners[id])])) as Record<Piece, Part>
	for (const part of Object.values(parts)) root.add(part.root)

	const pads = new T.Group()
	pads.name = 'lift-pads'
	const support = liftPads()
	mount(pads, own(support.feet), 'Graphite')
	mount(pads, own(support.stems), 'Machined')
	mount(pads, own(support.plates), 'Rubber')
	root.add(pads)
	pads.visible = false

	// Fixed in this view. The shell already carries the air box, impact
	// beams and loom. Reuse only the visible castings of the original CAD.
	const motor = new T.Group()
	motor.name = 'installed-engine'
	motor.position.set(ASSET_INSTALL.engineCenterX, ASSET_INSTALL.crankY, 0)
	body.add(motor)
	function install(engine: GLTF) {
		if (motor.children.length) return
		const finishes: Record<string, string> = { steel: 'Bright', aluminum: 'Aluminium', iron: 'Iron', plastic: 'Panel', rubber: 'Rubber' }
		for (const n of engine.scene.children) {
			if (!['static', 'alternator'].includes(n.userData.kind) && !/pulley|flywheel/i.test(n.name)) continue
			if (/liner|bearing|spring/i.test(n.name)) continue
			n.traverse(o => {
				if (!(o instanceof T.Mesh)) return
				const finish = /valve.cover|closed.cap/i.test(n.name) ? 'Graphite' : finishes[n.userData.material]
				const mesh = mount(motor, o.geometry, finish ?? 'Iron')
				mesh.position.copy(n.position)
				mesh.quaternion.copy(n.quaternion)
			})
		}
		bay((g, finish) => mount(motor, own(g), finish))
	}

	return {
		root, body, parts, pads, motor, install,
		dispose() { for (const item of owned) item.dispose() },
	}
}

export type FreeCar = ReturnType<typeof buildCar>
