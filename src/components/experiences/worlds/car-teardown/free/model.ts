import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { ASSET_INSTALL } from '../asset-config'
import { bay } from './bay'
import { accessories, foldedLoom, frameDetails, header, jacket, returnEdge, supply } from './details'
import { studioFinish } from './finish'
import { brakeHat, flange, liftPads, moulding, nut, positionNuts, studs } from './hardware'
import { corners, kind, pieces, type Corner, type Piece } from './inventory'
import { brakes, covers, mechanisms, openHub, seats, seatStruts, sides, sills } from './partition'

export type Part = {
	id: Piece
	root: T.Group
	home: T.Vector3
	flat: T.Quaternion
	half: T.Vector3
	outward: T.Vector3
	nuts?: T.InstancedMesh
	loom?: { fitted: T.Group; loose: T.Group }
}
export const sideOf = (id: Piece) => id.endsWith('L') ? -1 : 1
const sideAxis = new T.Vector3(0,0,1), lengthAxis = new T.Vector3(1,0,0)
const halfPi = Math.PI / 2

function attitude(id: Piece) {
	const side = sideOf(id)
	const outward = new T.Vector3(0,1,0)
	const flat = new T.Quaternion()
	switch (kind(id)) {
		case 'nuts': case 'wheel': case 'door': case 'flank':
		case 'caliper': case 'rotor': case 'liner': case 'strut':
			outward.set(0,0,side)
			flat.setFromAxisAngle(lengthAxis, -side * halfPi)
			break
		case 'lamp': case 'bumper': case 'cooler':
			outward.set(id === 'rear' || id.startsWith('lampR') ? -1 : 1,0,0)
			flat.setFromAxisAngle(sideAxis, outward.x * (kind(id) === 'lamp' ? 1.02 : halfPi))
			break
		case 'seat': outward.set(0,0,side); flat.setFromAxisAngle(sideAxis,.98); break
		case 'glass':
			if (id === 'screen' || id === 'backlight') flat.setFromAxisAngle(sideAxis, id === 'screen' ? .49 : -.31)
			else {
				outward.set(0,0,side)
				flat.setFromAxisAngle(lengthAxis, -side*1.22)
			}
			break
		case 'mirror': outward.set(0,0,side); flat.setFromAxisAngle(sideAxis,-halfPi); break
		case 'handwheel': flat.setFromAxisAngle(sideAxis,-1.31); break
		case 'wiper': flat.setFromAxisAngle(sideAxis,.41); break
		case 'gas': case 'pedal': flat.setFromAxisAngle(sideAxis,-halfPi); break
		case 'steering': flat.setFromAxisAngle(sideAxis,.399); break
	}
	return { flat, outward }
}

function pivot(id: Piece, fitted: T.Group, nuts?: T.InstancedMesh, fold?: T.Group): Part {
	const root = new T.Group()
	root.name = id
	root.userData.freePiece = id
	const { flat, outward } = attitude(id)
	const frame = new T.Group()
	frame.quaternion.copy(flat)
	frame.add(fitted)
	frame.updateMatrixWorld()
	const bounds = new T.Box3().setFromObject(frame, true)
	const home = bounds.getCenter(new T.Vector3()).applyQuaternion(flat.clone().invert())
	// Take the long sill harness by its exposed connector, so that its
	// folded form and the snap target stay under the hand.
	if (fold) home.set(1.059, .649, .4)
	if (nuts) {
		home.copy(nuts.position)
		positionNuts(nuts, 1)
		bounds.setFromObject(frame,true)
		positionNuts(nuts, 0)
	}
	fitted.position.copy(home).negate()
	root.position.copy(home)
	root.add(fitted)
	if (fold) {
		bounds.setFromObject(fold,true)
		fold.position.copy(bounds.getCenter(new T.Vector3())).negate()
		const holder = new T.Group()
		holder.add(fold)
		holder.visible = false
		root.add(holder)
		fold = holder
	}
	const half = bounds.getSize(new T.Vector3()).multiplyScalar(.5)
	if (nuts) half.y = .0115
	return { id, root, home, flat, half, outward, nuts, loom: fold && { fitted, loose: fold } }
}

function cornerName(corner: Corner) {
	return (corner.startsWith('F') ? 'Front' : 'Rear') + corner[1]
}
const direct: Record<string,Piece> = {
	Hood: 'hood', Hatch: 'hatch', Pillars: 'roof', Canopy: 'roof', Backlight: 'backlight', Windshield: 'screen',
	MirrorL:'mirrorL', MirrorR:'mirrorR', DoorGlassL:'glassL', DoorGlassR:'glassR', DoorL:'doorL', DoorR:'doorR',
	HeadlampL:'lampFL', HeadlampR:'lampFR', TaillampL:'lampRL', TaillampR:'lampRR', WiperL:'wiperL', WiperR:'wiperR',
	FloorMats:'tub', Cabin:'tub', Underpan:'tub', Accelerator:'gas', BrakePedal:'pedal', Handwheel:'handwheel',
	Steering:'steering', Dashboard:'dash',
}

/** The loader owns v4. Separate indexed surfaces and add hardware to this
 * copy only. Yield between castings so earlier chapters can remain live. */
export function* assemble(asset: GLTF, engine: GLTF) {
	const body = new T.Group(), root = new T.Group()
	body.name = 'load-bearing-cell'
	root.name = 'free-teardown'
	root.add(body)
	const panels = Object.fromEntries(pieces.map(id => [id, new T.Group()])) as Record<Piece, T.Group>
	const fasteners: Partial<Record<Piece, T.InstancedMesh>> = {}
	const owned = new Set<{ dispose(): void }>()
	function own<A extends { dispose(): void }>(resource: A) {
		owned.add(resource)
		return resource
	}
	const dispose = () => { for (const item of owned) item.dispose() }
	const materials = new Map<string, T.MeshStandardMaterial>()
	function mount(parent: T.Object3D, g: T.BufferGeometry, name: string) {
		const key = name + (g.attributes.color ? '-ao' : '')
		let material = materials.get(key)
		if (!material) materials.set(key,material=own(studioFinish(name,!!g.attributes.color)))
		const mesh = new T.Mesh(g, material)
		mesh.name = name
		mesh.castShadow = mesh.receiveShadow = !material.transparent
		parent.add(mesh)
		return mesh
	}
	function panel(parent: T.Object3D, g: T.BufferGeometry, finish: string) {
		mount(parent, g, finish)
		if (finish === 'Glass' || finish === 'Paint') {
			const edge = returnEdge(g, finish === 'Glass')
			if (edge) mount(parent, own(edge), finish === 'Glass' ? 'Edge' : 'Hem')
		}
	}
	function rigid(source: T.Object3D, parent: T.Group) {
		const group = new T.Group()
		group.name = source.name
		group.position.copy(source.position)
		group.quaternion.copy(source.quaternion)
		group.scale.copy(source.scale)
		parent.add(group)
		return group
	}
	const rings = own(flange())
	yield
	const bolts = own(studs()), fastener = own(nut())
	yield
	const hat = own(brakeHat())
	const socket = own(studioFinish('Shaft',false))
	socket.color.set('#88857f')
	socket.envMapIntensity = .44
	socket.metalness = .83
	socket.roughness = .255
	const open = new Map<T.BufferGeometry, T.BufferGeometry>()
	yield
	for (const source of asset.scene.children) {
		const name = source.name
		const corner = corners.find(c => name === 'Wheel' + cornerName(c))
		const disc = corners.find(c => name === 'Disc' + cornerName(c))
		const group = rigid(source, corner ? panels[`wheel${corner}`] : panels[direct[name]] ?? body)
		const local = new Map<Piece, T.Group>()
		const sub = (id: Piece) => {
			let g = local.get(id)
			if (!g) local.set(id,g=rigid(source,panels[id]))
			return g
		}
		const meshes: T.Mesh[] = []
		source.traverse(o => { if (o instanceof T.Mesh) meshes.push(o) })
		for (const o of meshes) {
			const mat = (o.material as T.Material).name
			const g: T.BufferGeometry = o.geometry
			// v4's thin black outline ran around each piece of glass and
			// every painted shut line. Keep the actual window channels only.
			if (mat === 'Seal' && !['Canopy','WiperL','WiperR'].includes(name)) continue
			if (name === 'Shell') {
				// The outer paint is the largest v4 primitive. Yield between cuts
				// and again between the two hem sweeps, even on a single panel.
				const sections = covers(g, mat)
				for (const [key, part] of Object.entries(sections)) {
					if (mat === 'Paint') yield
					if (key === 'body') {
						const flanks = sides(part)
						part.dispose()
						for (const [k, side] of Object.entries(flanks)) {
							if (mat === 'Paint') yield
							panel(panels[k as Piece], own(side), mat)
						}
					} else {
						const dest = panels[key as 'rear' | 'front']
						panel(dest, own(part), mat)
						if (mat === 'Paint') {
							yield
							mount(dest, own(moulding(part, key === 'front' ? 1 : -1)), 'Graphite')
						}
					}
				}
			} else if (name === 'Seats' || name === 'Canopy' && ['Paint','Seal','Panel'].includes(mat)) {
				const splits = name === 'Seats' ? seats(g) : sills(g)
				for (const [key,part] of Object.entries(splits)) {
					panel(key === 'body' ? panels.roof : panels[key as Piece],own(part),mat)
				}
			} else if (corner && (mat === 'Machined' || mat === 'Rim')) {
				if (!open.has(g)) open.set(g, own(openHub(g, mat)))
				mount(group, open.get(g)!, mat)
			} else if (disc) {
				for (const [id,part] of Object.entries(brakes(g,mat,disc))) mount(sub(id as Piece),part === g ? g : own(part),mat)
			} else if (['Suspension','Transmission','Mounts','Liners','QuarterGlass','Electrical'].includes(name)) {
				const original = name === 'Suspension' ? seatStruts(g) : g
				for (const [id,part] of Object.entries(mechanisms(name,original,mat))) {
					if (id === 'battery') part.translate(-.68, .098, -.206)
					panel(id === 'body' ? body : panels[id as Piece],own(part),mat)
				}
				if (original !== g) original.dispose()
			} else panel(group,g,mat)
			if (g.attributes.position.count > 1200) yield
		}
		if (corner) {
			mount(group,rings,'Rim')
			const id = `nuts${corner}` as const, side = sideOf(id)
			const row = own(new T.InstancedMesh(fastener,socket,5))
			row.position.copy(source.position)
			row.position.z += side * .075
			row.scale.z = side
			row.castShadow = row.receiveShadow = true
			row.frustumCulled = false
			row.name = id + '-five'
			positionNuts(row,0)
			panels[id].add(row)
			fasteners[id] = row
		}
		if (disc) {
			mount(sub(`strut${disc}`),bolts,'Machined')
			mount(sub(`rotor${disc}`),hat,'Iron')
		}
		if (!group.children.length) group.removeFromParent()
		yield
	}
	supply((g, mat) => mount(body, own(g), mat), (g, mat) => mount(panels.loom, own(g), mat))
	yield
	const folded = new T.Group()
	foldedLoom((g,mat)=>mount(folded,own(g),mat))
	yield
	frameDetails((g,mat)=>mount(body,own(g),mat))
	yield
	header((g,mat)=>mount(panels.roof,own(g),mat))
	jacket((g,mat)=>mount(panels.steering,own(g),mat))
	yield
	accessories((g,mat)=>mount(panels.engine,own(g),mat))
	yield
	const pads = new T.Group()
	pads.name = 'lift-pads'
	const support = liftPads()
	mount(pads, own(support.feet), 'Graphite')
	mount(pads, own(support.stems), 'Machined')
	mount(pads, own(support.plates), 'Rubber')
	root.add(pads)
	pads.visible = false
	const motor = new T.Group()
	motor.name = 'installed-engine'
	motor.position.set(ASSET_INSTALL.engineCenterX, ASSET_INSTALL.crankY, 0)
	panels.engine.add(motor)
	const finishes: Record<string, string> = { steel: 'Bright', aluminum: 'Aluminium', iron: 'Iron', plastic: 'Panel', rubber: 'Rubber' }
	for (const n of engine.scene.children) {
		if (!['static', 'alternator'].includes(n.userData.kind) && !/pulley|flywheel/i.test(n.name)) continue
		if (/liner|bearing|spring/i.test(n.name)) continue
		n.traverse(o => {
			if (!(o instanceof T.Mesh)) return
			const finish = /valve.cover|closed.cap/i.test(n.name) ? 'Graphite'
				: /Curved.exhaust.runner|Exhaust.collector/i.test(n.name) ? 'Copper'
				: finishes[n.userData.material]
			const mesh = mount(motor,o.geometry,finish ?? 'Iron')
			mesh.position.copy(n.position)
			mesh.quaternion.copy(n.quaternion)
		})
	}
	yield
	bay((g,finish,id) => mount(id === 'body' ? body : panels[id],own(g),finish))
	yield
	const parts = {} as Record<Piece, Part>
	for (const id of pieces) {
		const part = pivot(id, panels[id], fasteners[id], id === 'loom' ? folded : undefined)
		root.add(part.root)
		parts[id] = part
		yield
	}
	return { root, body, parts, pads, motor, dispose }
}

export type FreeCar = ReturnType<typeof assemble> extends Generator<void,infer C,unknown> ? C : never
