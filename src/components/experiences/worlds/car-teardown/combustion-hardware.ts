import * as T from 'three'
import { mergeOwned, radialGeometry } from './repeated-geometry'
import { VEHICLE_SPEC } from './vehicle-spec'
import { splitBigEnd } from './combustion-rod'
import { bearingShell, camSleeves, drillCamBores, oilSeal, pulleyAdapter, relievedLiner, steppedCrank } from './combustion-shaft'

const halfPi = Math.PI / 2

/** Cast I-beam relief on the flat CAD rod faces. Coordinates are relative
 * to the big-end pin. The CAD eyes, their bores and the centres are retained. */
function rodFlange(side: number) {
	const outline = new T.Shape()
	outline.moveTo(-0.011, 0.026)
	outline.quadraticCurveTo(-0.007, 0.044, -0.007, 0.082)
	outline.lineTo(-0.0065, 0.135)
	outline.quadraticCurveTo(-0.0065, 0.15, -0.01, 0.16)
	outline.lineTo(0.01, 0.16)
	outline.quadraticCurveTo(0.0065, 0.15, 0.0065, 0.135)
	outline.lineTo(0.007, 0.082)
	outline.quadraticCurveTo(0.007, 0.044, 0.011, 0.026)
	outline.closePath()
	const recess = new T.Path()
	recess.moveTo(-0.005, 0.036)
	recess.lineTo(-0.003, 0.145)
	recess.quadraticCurveTo(0, 0.152, 0.003, 0.145)
	recess.lineTo(0.005, 0.036)
	recess.quadraticCurveTo(0, 0.029, -0.005, 0.036)
	outline.holes.push(recess)
	return new T.ExtrudeGeometry(outline, {
		depth: 0.001,
		bevelSegments: 2,
		bevelSize: 0.00055,
		bevelThickness: 0.00042,
		curveSegments: 8,
	})
		.rotateY(side * halfPi)
		.translate(0.0082 * side, 0, 0)
}

function ring(radius: number, thickness: number, x: number, y = 0, z = 0) {
	return new T.TorusGeometry(radius, thickness, 6, 40).rotateY(halfPi).translate(x, y, z)
}
function bolt(radius: number, x: number, y: number, z: number) {
	return new T.CylinderGeometry(radius, radius, 0.0035, 6).rotateZ(halfPi).translate(x, y, z)
}
function boltPair() {
	const pieces: T.BufferGeometry[] = []
	for (const side of [-1, 1]) {
		const z = side * 0.0247
		pieces.push(new T.BoxGeometry(0.014, 0.013, 0.0074).translate(0, -0.0065, z))
		pieces.push(new T.CylinderGeometry(0.0033, 0.0033, 0.01, 12).translate(0, 0.002, z))
		pieces.push(new T.CylinderGeometry(0.0045, 0.0045, 0.0014, 16).translate(0, -0.0135, z))
		pieces.push(new T.CylinderGeometry(0.0039, 0.0039, 0.0042, 6).translate(0, -0.0162, z))
		pieces.push(new T.BoxGeometry(0.0008, 0.00056, 0.008).translate(0.008, -0.0003, z))
	}
	return mergeOwned(pieces)
}

function grooves() {
	const pieces = [0.016, 0.01815, 0.02095, 0.02315, 0.026, 0.02815].map((y) =>
		new T.TorusGeometry(0.04393, 0.00032, 5, 64).rotateX(halfPi).translate(0, y, 0),
	)
	// Lower oil-control ring. Both rails stay inside the 44.5 mm bore.
	pieces.push(new T.TorusGeometry(0.04416, 0.00021, 5, 80).rotateX(halfPi).translate(0, 0.0171, 0))
	for (const side of [-1, 1]) {
		const clip = new T.TorusGeometry(0.0105, 0.00065, 6, 44, 5.85)
		pieces.push(clip.rotateY(halfPi).translate(side * 0.0407, 0, 0))
		pieces.push(ring(0.0072, 0.00042, 0.0403 * side))
	}
	return mergeOwned(pieces)
}

/** Small rigid details are attached in the source part's local coordinates.
 * No second animation loop or independent poses, even during disassembly.
 * Only the machined copies and new details are owned here. */
export function addMachinedHardware(scene: T.Group) {
	const machined = new T.MeshStandardMaterial({ color: '#d4d2d0', roughness: 0.27, metalness: 0.79 })
	const graphite = new T.MeshStandardMaterial({ color: '#4a4845', roughness: 0.44, metalness: 0.56 })
	const bronze = new T.MeshStandardMaterial({ color: '#be915f', roughness: 0.35, metalness: 0.79 })
	const parts = {
		flanges: mergeOwned([rodFlange(1), rodFlange(-1)]),
		bolts: boltPair(),
		upper: bearingShell(true),
		lower: bearingShell(false),
		adapter: pulleyAdapter(),
		seal: oilSeal(),
		bushes: camSleeves(),
		sealSpring: ring(0.0259, 0.00042, 0.2368),
		noseTrim: mergeOwned([ring(0.0249, 0.00056, 0.207), ring(0.0249, 0.00045, 0.215)]),
		pin: grooves(),
		camRibs: mergeOwned([0.039, 0.053, 0.067, 0.081].map((z) => new T.BoxGeometry(0.309, 0.0042, 0.0048).translate(0.04, 0.416, z))),
		coverBolts: mergeOwned(
			[-2, -1, 0, 1, 2].flatMap((j) =>
				[-1, 1].map((side) => new T.TorusGeometry(0.0067, 0.0011, 5, 18).rotateX(halfPi).translate(j * 0.105, 0.416, side * 0.108)),
			),
		),
		oilKnurl: radialGeometry(new T.BoxGeometry(0.002, 0.0022, 0.011).rotateX(halfPi), 24, 0.0236, 'z')
			.rotateX(halfPi)
			.translate(-0.168, 0.433, 0.055),
		frontRibs: mergeOwned(
			[-1, 1].flatMap((side) => [
				new T.BoxGeometry(0.004, 0.357, 0.005).translate(0.244, 0.179, side * 0.064),
				new T.BoxGeometry(0.004, 0.321, 0.005).translate(0.244, 0.197, side * 0.078),
				new T.BoxGeometry(0.004, 0.063, 0.005).rotateX(-side * 0.34).translate(0.244, -0.028, side * 0.074),
			]),
		),
		cheeks: blockRibs(),
		bands: mergeOwned(
			[-1, 1].flatMap((side) => [ring(0.029, 0.00145, side * 0.181, 0.215, 0.233), ring(0.029, 0.00085, side * 0.169, 0.215, 0.233)]),
		),
		seals: mergeOwned(
			[-1, 1].flatMap((side) => [ring(0.036, 0.00135, side * 0.184, 0.35, -0.233), ring(0.036, 0.0011, side * 0.172, 0.35, -0.233)]),
		),
		neck: mergeOwned([-0.231, -0.225, -0.204].map((x) => ring(0.026, 0.00115, x, 0.215, 0.233))),
		pulley: mergeOwned([
			ring(0.073, 0.0015, 0.291),
			ring(0.038, 0.0012, 0.291),
			radialGeometry(new T.CylinderGeometry(0.009, 0.009, 0.0019, 16).rotateZ(halfPi), 6, 0.055, 'x').translate(0.291, 0, 0),
		]),
		alternator: mergeOwned([
			ring(0.032, 0.001, 0.279),
			bolt(0.008, 0.282, 0, 0),
			radialGeometry(new T.CylinderGeometry(0.005, 0.005, 0.002, 12).rotateZ(halfPi), 5, 0.021, 'x').translate(0.279, 0, 0),
		]),
		wheel: mergeOwned([ring(0.112, 0.0011, -0.256), ring(0.095, 0.0014, -0.256), ring(0.042, 0.0017, -0.256)]),
	}
	function attach(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material) {
		const mesh = new T.Mesh(geometry, material)
		mesh.name = 'machined-detail'
		parent.add(mesh)
	}
	const cuts: T.BufferGeometry[] = []
	for (const node of [...scene.children]) {
		const name = node.name
		if (/Cylinder.liner/i.test(name)) {
			const sleeve = node.children.find((o): o is T.Mesh => o instanceof T.Mesh)
			if (sleeve) {
				const liner = relievedLiner(sleeve.geometry)
				cuts.push(liner)
				sleeve.geometry = liner
			}
		}
		if (node.userData.teardownId === 'crankshaft') {
			const body = node.children.find((o): o is T.Mesh => o instanceof T.Mesh)
			if (body) {
				const shaft = steppedCrank(body.geometry)
				cuts.push(shaft)
				body.geometry = shaft
				// The crank is clipped in the single-cylinder view. Other graphite
				// trim stays visible and must not overwrite its clipping planes.
				attach(node, parts.noseTrim, graphite.clone())
			}
		}
		if (node.userData.kind === 'rod') {
			const forging = node.children.find((o): o is T.Mesh => o instanceof T.Mesh)
			if (forging) {
				const { upper, lower } = splitBigEnd(forging.geometry)
				cuts.push(upper, lower)
				forging.geometry = upper
				const cap = new T.Group()
				cap.name = 'rod-bearing-cap-' + node.userData.cylinder
				cap.userData = { ...node.userData, kind: 'rod-cap' }
				cap.position.copy(node.position)
				const underside = new T.Mesh(lower, forging.material)
				underside.castShadow = underside.receiveShadow = true
				cap.add(underside)
				attach(node, parts.upper, bronze)
				attach(cap, parts.lower, bronze)
				attach(cap, parts.bolts, graphite)
				scene.add(cap)
			}
			attach(node, parts.flanges, machined)
		}
		if (/Hollow.skirted.piston/i.test(name)) attach(node, parts.pin, graphite)
		if (/Hollow.twin.cam.valve.cover/i.test(name)) {
			attach(node, parts.camRibs, graphite)
			attach(node, parts.coverBolts, graphite)
		}
		if (/Oil.filler.closed.cap/i.test(name)) attach(node, parts.oilKnurl, graphite)
		if (/Closed.timing.or.rear.end.housing.-1$/i.test(name)) {
			const plate = node.children.find((o): o is T.Mesh => o instanceof T.Mesh)
			if (plate) {
				const panel = drillCamBores(plate.geometry)
				cuts.push(panel)
				plate.geometry = panel
				attach(node, parts.bushes, bronze)
			}
			attach(node, parts.frontRibs, graphite)
			attach(node, parts.seal, graphite)
			attach(node, parts.sealSpring, bronze)
		}
		if (/Cylinder.block.and.hollow.crankcase/i.test(name)) attach(node, parts.cheeks, graphite)
		if (/Exhaust.collector/i.test(name)) attach(node, parts.bands, bronze)
		if (/Exhaust.outlet/i.test(name)) attach(node, parts.neck, machined)
		if (/Intake.plenum/i.test(name)) attach(node, parts.seals, machined)
		if (/Grooved.crank.accessory/i.test(name)) {
			attach(node, parts.pulley, graphite)
			attach(node, parts.adapter, machined)
		}
		if (/Alternator.belt-plane/i.test(name)) attach(node, parts.alternator, graphite)
		if (/Flywheel.disc/i.test(name)) attach(node, parts.wheel, machined)
	}
	return () => {
		cuts.forEach((g) => g.dispose())
		Object.values(parts).forEach((g) => g.dispose())
		// Attached material disposal belongs to disposeAssetMaterials.
	}
}

function blockRibs() {
	const pieces: T.BufferGeometry[] = []
	for (const side of [-1, 1]) {
		for (const y of [-0.025, 0.035, 0.152, 0.24]) pieces.push(new T.BoxGeometry(0.445, 0.006, 0.012).translate(0, y, side * 0.121))
		for (let j = -2; j <= 2; j++) {
			const x = j * VEHICLE_SPEC.engine.cylinderSpacing
			pieces.push(new T.BoxGeometry(0.007, 0.308, 0.014).translate(x, 0.088, side * 0.122))
			for (const y of [0.035, 0.152]) {
				pieces.push(new T.CylinderGeometry(0.012, 0.012, 0.018, 20).rotateX(halfPi).translate(x, y, side * 0.123))
				pieces.push(new T.CylinderGeometry(0.0065, 0.0065, 0.005, 6).rotateX(halfPi).translate(x, y, side * 0.134))
			}
		}
	}
	return mergeOwned(pieces)
}

type Finish = [string, number, number]
function partFinish(node: T.Object3D): Finish | undefined {
	const { kind, teardownId: id, side } = node.userData
	if (/fastener|bolt|retainer/i.test(node.name)) return ['#b5b3b0', 0.71, 0.29]
	if (/filler/i.test(node.name)) return ['#2a2826', 0.36, 0.47]
	if (kind === 'rod') return ['#908c88', 0.72, 0.37]
	if (kind === 'crank') return ['#9b9793', 0.79, 0.31]
	if (kind === 'piston') return /ring/i.test(node.name) ? ['#98826a', 0.82, 0.26] : ['#cdccca', 0.72, 0.29]
	if (id === 'valves') return [side < 0 ? '#97bbd1' : '#bc906d', 0.76, 0.32]
	if (id === 'cam-cover') return ['#3b3936', 0.56, 0.36]
	if (id === 'engine-block') return ['#6f6b67', 0.69, 0.5]
	if (id === 'cylinder-head') return ['#adaaa7', 0.76, 0.48]
	if (id === 'head-gasket') return ['#8b775b', 0.72, 0.42]
	if (id === 'oil-filter') return /canister/i.test(node.name) ? ['#3c3936', 0.54, 0.41] : ['#77736e', 0.73, 0.38]
	if (id === 'main-bearing-caps') return ['#726f6b', 0.69, 0.44]
	if (id === 'oil-pan') return ['#585552', 0.67, 0.47]
	if (id === 'timing-cover') return ['#898581', 0.62, 0.43]
	if (id === 'exhaust-manifold') return ['#9f7759', 0.84, 0.41]
	if (id === 'intake-manifold') return ['#555350', 0.4, 0.38]
	if (id === 'accessory-drive') return ['#86827e', 0.73, 0.4]
	return undefined
}

export function finishCadPart(node: T.Object3D) {
	const finish = partFinish(node)
	if (!finish) return
	const piston = /Hollow.skirted.piston/i.test(node.name)
	const header = /Curved.exhaust.runner/i.test(node.name)
	const wells = /Hollow.twin.cam.valve.cover|Ported.sixteen/i.test(node.name)
	const cast = /Cylinder.block|Ported.sixteen|Closed.timing|cast.oil.sump/i.test(node.name)
	node.traverse((o) => {
		if (!(o instanceof T.Mesh)) return
		let [color, metalness, roughness] = finish
		if (node.userData.kind === 'piston' && /ring/i.test(node.name)) {
			// Respect the actual CAD land heights, independent of node order.
			if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
			const y = o.geometry.boundingBox.min.y
			if (y < 0.02) {
				color = '#8b7862'
				roughness = 0.34
			} else if (y < 0.025) {
				color = '#716d69'
				roughness = 0.3
			} else {
				color = '#b8b6b3'
				metalness = 0.86
				roughness = 0.235
			}
		}
		for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
			if (!(m instanceof T.MeshStandardMaterial)) continue
			m.color.set(color)
			m.metalness = metalness
			m.roughness = roughness
			if (!(piston || header || cast || wells)) continue
			m.onBeforeCompile = (shader) => {
				shader.vertexShader =
					'varying vec3 partPoint;\n' +
					shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npartPoint = position;')
				if (wells) {
					// Open the well mouths through the CAD roof. The matching turned
					// sleeves have steel walls and a shoulder for the plug washer.
					shader.fragmentShader = shader.fragmentShader.replace(
						'#include <clipping_planes_fragment>',
						`#include <clipping_planes_fragment>
						float plugDx = mod(partPoint.x, .096)-.048;
						if (length(vec2(plugDx,partPoint.z)) < .0102) discard;
						float camDistance = length(vec2(partPoint.y-.355,abs(partPoint.z)-.023));
						if (partPoint.x>.2129 && camDistance < .0071) discard;`,
					)
				}
				if (piston) {
					// The imported skirt uses long, narrow triangles around its
					// wrist-pin cutout. Recover its radial normal per fragment.
					// Leave the bored interior, ring lands and crown bevels alone.
					shader.vertexShader =
						'varying vec3 skirtAxis;\n' +
						shader.vertexShader.replace(
							'#include <begin_vertex>',
							'#include <begin_vertex>\nskirtAxis = normalMatrix * vec3(position.x,0.,position.z);',
						)
					shader.fragmentShader =
						'varying vec3 skirtAxis;\n' +
						shader.fragmentShader.replace(
							'#include <normal_fragment_maps>',
							`#include <normal_fragment_maps>
						float flank = smoothstep(.04333,.04374,length(partPoint.xz));
						flank *= smoothstep(.0120,.01225,length(partPoint.yz));
						flank *= smoothstep(-.024,-.0237,partPoint.y)*(1.-smoothstep(.016,.0162,partPoint.y));
						if (flank>0.) {
							normal = normalize(mix(normal,normalize(skirtAxis),flank));
							nonPerturbedNormal = normal;
						}`,
						)
				}
				const finishShader = piston
					? `
					float marks = partPoint.y * 7800.;
					roughnessFactor += .08*cos(marks)*(1.-smoothstep(.65,3.,fwidth(marks)));
					float edge = smoothstep(.029,.030,partPoint.y);
					float eye = 1. - smoothstep(.012,.016,length(partPoint.yz));
					float skirtOil = smoothstep(.010,.024,-partPoint.y);
					diffuseColor.rgb *= mix(vec3(1.),vec3(.60,.52,.41),edge);
					diffuseColor.rgb *= mix(vec3(1.),vec3(.56,.48,.37),.60*eye);
					diffuseColor.rgb *= mix(vec3(1.),vec3(.76,.79,.78),skirtOil);
					roughnessFactor += .052*eye - .04*skirtOil;
				`
					: header
						? `
					float weld = 1. - smoothstep(.124,.182,partPoint.z);
					diffuseColor.rgb *= mix(vec3(1.), vec3(.47,.69,1.13), weld);
					roughnessFactor += weld * .09;
				`
						: `
					vec3 tool = partPoint*1750.;
					vec3 cell = floor(tool);
					float grain = fract(dot(fract(cell*.1031),fract(cell.yzx*.11369)+33.33));
					float trace = (grain-.5) * (1.-smoothstep(.4,1.8,length(fwidth(tool))));
					roughnessFactor += trace*.09;
					diffuseColor.rgb *= 1.+.085*trace;
				`
				shader.fragmentShader =
					'varying vec3 partPoint;\n' +
					shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + finishShader)
			}
			m.customProgramCacheKey = () => (piston ? 'machined-skirt' : header ? 'exhaust-heat-tint' : wells ? 'plug-wells' : 'cast-iron')
		}
	})
}
