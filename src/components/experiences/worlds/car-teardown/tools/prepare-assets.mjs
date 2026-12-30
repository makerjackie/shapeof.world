import fs from 'node:fs'
import path from 'node:path'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {draco, prune, dedup} from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import * as T from 'three'
const out = path.resolve('.local/car-assets/v2')
fs.mkdirSync(out, {recursive: true})
const io = new NodeIO()
	.registerExtensions(ALL_EXTENSIONS)
	.registerDependencies({'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule()})
const point = new T.Vector3()
function bake(doc, mesh, matrix) {
	const result = doc.createMesh(mesh.getName())
	for (const primitive of mesh.listPrimitives()) {
		const p = primitive.clone(),
			pos = primitive.getAttribute('POSITION').clone()
		pos.setArray(new Float32Array(pos.getArray()))
		for (let i = 0; i < pos.getCount(); i++) {
			const v = []
			pos.getElement(i, v)
			point.fromArray(v).applyMatrix4(matrix)
			pos.setElement(i, point.toArray())
		}
		p.setAttribute('POSITION', pos)
		const old = primitive.getAttribute('NORMAL')
		if (old) {
			const n = old.clone().setArray(new Float32Array(old.getArray())),
				normal = new T.Matrix3().getNormalMatrix(matrix)
			for (let i = 0; i < n.getCount(); i++) {
				const v = []
				n.getElement(i, v)
				point.fromArray(v).applyMatrix3(normal).normalize()
				n.setElement(i, point.toArray())
			}
			p.setAttribute('NORMAL', n)
		}
		if (p.getAttribute('TANGENT')) p.setAttribute('TANGENT', null)
		result.addPrimitive(p)
	}
	return result
}
function ancestors(n) {
	const a = []
	for (let p = n; p; p = p.getParentNode()) a.push(p.getName())
	return a
}
async function engine() {
	const doc = await io.read(path.join(out, 'engine-beveled.glb')),
		oldNodes = doc.getRoot().listNodes(),
		oldScenes = doc.getRoot().listScenes(),
		scene = doc.createScene('CAD I4, motion-ready groups')
	// Blender exports Y-up. Restore original CAD X/Y/Z before converting to engine coordinates.
	const cad = new T.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, -0.225, 0, 1, 0, 0, 0, 0, 0, 1)
	const groups = new Map(),
		palette = {}
	const materials = {
		aluminum: [0.44, 0.47, 0.49, 1],
		iron: [0.16, 0.18, 0.19, 1],
		steel: [0.53, 0.56, 0.57, 1],
		rubber: [0.016, 0.021, 0.025, 1],
		plastic: [0.035, 0.053, 0.061, 1],
		bronze: [0.32, 0.23, 0.14, 1],
	}
	for (const [key, color] of Object.entries(materials))
		palette[key] = doc
			.createMaterial(key)
			.setBaseColorFactor(color)
			.setMetallicFactor(key === 'rubber' || key === 'plastic' ? 0 : 0.76)
			.setRoughnessFactor(key === 'steel' ? 0.26 : key === 'rubber' ? 0.79 : 0.48)
			.setDoubleSided(true)
	const metadata = []
	for (const n of oldNodes) {
		if (!n.getMesh()) continue
		const name = (ancestors(n).find((s) => /^\d{3}_/.test(s)) ?? n.getName()).replace(/\.\d{3}$/, '')
		if (!name) continue
		// Accurate cam profiles, helical valve springs and routed hoses are generated at runtime.
		if (/Overhead.camshaft|helical.valve.spring|Accessory.drive.tangent.belt/.test(name)) continue
		let kind = 'static',
			cylinder = 0,
			side = 0,
			pivot = [0, 0, 0],
			neutral = 0
		const cyl = /Connecting.rod.(\d)|Piston.ring.(\d)|Hollow.skirted.piston.(\d)|Piston.wrist.pin.(\d)/.exec(name)
		if (cyl) {
			cylinder = Number(cyl.slice(1).find(Boolean))
			const x = 0.144 - (cylinder - 1) * 0.096
			const phase = cylinder === 1 || cylinder === 4 ? Math.PI / 4 : (Math.PI * 5) / 4
			const y = 0.05 * Math.cos(phase),
				z = 0.05 * Math.sin(phase)
			if (/Connecting.rod/.test(name)) {
				kind = 'rod'
				pivot = [x, y, z]
				neutral = -Math.asin(z / 0.175)
			} else {
				kind = 'piston'
				pivot = [x, 0.175 * Math.cos(Math.asin(z / 0.175)) + y, 0]
			}
		}
		if (/Crankshaft.journals/.test(name)) {
			kind = 'crank'
			pivot = [0, 0, 0]
			neutral = Math.PI / 4
		}
		if (/Flywheel|Grooved.crank|Crank.pulley/.test(name)) {
			kind = 'crank'
			pivot = [0, 0, 0]
		}
		if (/Alternator.shaft|Alternator.belt-plane.pulley/.test(name)) {
			kind = 'alternator'
			pivot = [0, 0.115, -0.17]
		}
		const valve = /(Poppet.valve|Valve.spring.retainer|Valve.spring.lower.seat).(\d).(-?17).(-?1)$/.exec(name)
		if (valve) {
			kind = /lower.seat/.test(name) ? 'static' : 'valve'
			cylinder = Number(valve[2])
			side = Number(valve[4])
		}
		const cover = /valve.cover|Valve.cover|Oil.filler/.test(name)
		const head = /cylinder.head|head.sealing|Camshaft.bearing|Cam.bearing/.test(name)
		let mat = /Cylinder.block/.test(name)
			? 'iron'
			: /Piston|Crankshaft|Flywheel|piston|valve|bolt|fastener/i.test(name)
				? 'steel'
				: /belt|boot|filter/i.test(name)
					? 'rubber'
					: /cover|Intake.plenum|Throttle/i.test(name)
						? 'plastic'
						: 'aluminum'
		if (kind === 'rod') mat = 'steel'
		const matrix = new T.Matrix4()
			.makeRotationX(-neutral)
			.multiply(new T.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]))
			.multiply(cad)
			.multiply(new T.Matrix4().fromArray(n.getWorldMatrix()))
		const mesh = bake(doc, n.getMesh(), matrix)
		for (const p of mesh.listPrimitives()) p.setMaterial(palette[mat])
		let group = groups.get(name)
		if (!group) {
			group = doc
				.createNode(name)
				.setTranslation(pivot)
				.setExtras({kind, cylinder, side, bindOrigin: pivot, neutral, cover, head, material: mat})
			groups.set(name, group)
			scene.addChild(group)
			metadata.push({name, kind, cylinder, side, bindOrigin: pivot, neutral, cover, head})
		}
		group.addChild(doc.createNode(n.getName()).setMesh(mesh))
	}
	for (const n of oldNodes) n.dispose()
	for (const s of oldScenes) s.dispose()
	await doc.transform(prune(), dedup(), draco({quantizePosition: 15, quantizeNormal: 10}))
	await io.write(path.join(out, 'engine.glb'), doc)
	return metadata
}
const parts = await engine()
const type = 'draco/gltf'
const dest = path.join(out, 'decoders', type)
fs.mkdirSync(dest, {recursive: true})
for (const f of ['draco_decoder.wasm','draco_wasm_wrapper.js'])
	fs.copyFileSync(path.join('node_modules/three/examples/jsm/libs', type, f), path.join(dest, f))
const manifest = {
	parts,
	files: {'engine.glb': fs.statSync(path.join(out, 'engine.glb')).size},
}
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log(manifest.files)
