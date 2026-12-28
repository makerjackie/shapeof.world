import {describe, expect, it} from 'vitest'
import {Vector3} from 'three'
import {bodySubject, inspectionLens, visibleInSection} from './cabin-view'
import {TEARDOWN_PARTS} from './teardown-registry'
import {PART_NOTES} from './part-notes'
import {engineGroupOf} from './mesh-parts'
import {conceptBodyGroupOf, CONCEPT_BODY_GROUPS} from './concept-body'
import {posterFraming, POSTER_FRAME} from './poster-framing'

// Node names as GLTFLoader exposes them (spaces sanitized to underscores), from engine.glb / car.glb.
const ENGINE_NODES: [string, string][] = [
	['000_Cylinder_block_and_hollow_crankcase', 'engine-block'],
	['003_Cylinder_liner_3', 'engine-block'],
	['005_Hollow_cast_oil_sump', 'oil-pan'],
	['012_Sump_flange_fastener_0_-118', 'oil-pan'],
	['021_Oil_drain_plug', 'oil-pan'],
	['025_Main_bearing_bridge_2', 'main-bearing-caps'],
	['026_Main_bearing_bolt_2_-72', 'main-bearing-caps'],
	['037_Crankshaft_journals_throws_and_counterweights', 'crankshaft'],
	['044_Connecting_rod_2_bored_big_and_small_ends', 'piston-assemblies'],
	['045_Piston_ring_2', 'piston-assemblies'],
	['048_Hollow_skirted_piston_2', 'piston-assemblies'],
	['049_Piston_wrist_pin_2', 'piston-assemblies'],
	['062_Cylinder_head_sealing_gasket', 'head-gasket'],
	['063_Ported_sixteen_valve_cylinder_head', 'cylinder-head'],
	['064_Poppet_valve_1_-17_-1', 'valves'],
	['066_Valve_spring_lower_seat_1_-17_-1', 'valve-springs'],
	['067_Valve_spring_retainer_1_-17_-1', 'valve-springs'],
	['130_Camshaft_bearing_bridge_-205', 'cylinder-head'],
	['131_Cam_bearing_fastener_-205_-42', 'cylinder-head'],
	['145_Hollow_twin_cam_valve_cover', 'cam-cover'],
	['146_Valve_cover_seated_fastener_-210_-108', 'cam-cover'],
	['157_Oil_filler_closed_cap', 'cam-cover'],
	['158_Closed_timing_or_rear_end_housing_-1', 'timing-cover'],
	['159_End_housing_bolt_-1_-100_134', 'timing-cover'],
	['165_Closed_timing_or_rear_end_housing_1', 'engine-block'],
	['166_End_housing_bolt_1_-100_134', 'engine-block'],
	['172_Flywheel_disc_and_starter_ring_teeth', 'flywheel'],
	['174_Flywheel_hub_fastener_0', 'flywheel'],
	['180_Grooved_crank_accessory_pulley', 'accessory-drive'],
	['183_Finned_alternator_closed_body', 'accessory-drive'],
	['187_Alternator_belt-plane_pulley', 'accessory-drive'],
	['188_Engine_mounting_ear_-181_-1', 'engine-block'],
	['192_Manifold_port_flange_-1_1', 'intake-manifold'],
	['194_Manifold_flange_bolt_-1_1_-23', 'intake-manifold'],
	['208_Intake_plenum_closed-end_barrel', 'intake-manifold'],
	['209_Throttle_inlet_neck', 'intake-manifold'],
	['210_Manifold_port_flange_1_1', 'exhaust-manifold'],
	['212_Manifold_flange_bolt_1_1_-23', 'exhaust-manifold'],
	['226_Exhaust_collector_closed-end_barrel', 'exhaust-manifold'],
	['229_Closed_oil_filter_canister', 'oil-filter'],
]
const BODY_NODES = [
	'BodyUnderside', 'BodyWindshield', 'BodyWindshieldGasket', 'BodyWindshieldWipers', 'BodyWindshieldWipersBase',
	'InteriorCage', 'InteriorDashMid', 'InteriorDashSides', 'InteriorFloor', 'InteriorFloormats', 'InteriorMid',
	'InteriorPedalAccel', 'InteriorPedalAccelArm', 'InteriorPedalBrake', 'InteriorPedalBrakeArm', 'InteriorPillar',
	'InteriorSeatsColor1', 'InteriorSeatsColor2', 'InteriorSeatsFrame1', 'InteriorSeatsFrame2', 'InteriorSteeringBase',
	'InteriorSteeringCylinder', 'InteriorSteeringWheel04', 'InteriorSteeringWheel01', 'InteriorSteeringWheel02',
	'InteriorSteeringWheel03', 'InteriorSteeringDash', 'InteriorSteeringDashColumn', 'InteriorSteeringHandleL',
	'InteriorSteeringHandleR', 'BodyRoofPanel', 'BodyRearPanelsColor1', 'InteriorRearHatch', 'InteriorRearPanels',
	'BodyWindowsRearSides', 'BodyTurnsignalsRear', 'BodyTaillightsPanels', 'BodyTaillights', 'BodyRearwindow',
	'BodyPillars', 'BodyPanelsColor2', 'BodyHood', 'BodyHoodInterior01', 'BodyHoodInterior02', 'BodyHoodTopgrill',
	'BodyHoodUnder', 'BodyHeadlights', 'BodyDoorRColor1', 'BodyDoorRColor2', 'BodyDoorRHandle01', 'BodyDoorRHandle02',
	'BodyDoorRMirror', 'BodyDoorRMirrorColor1', 'BodyDoorRMirrorColor2', 'BodyDoorRWindow', 'BodyDoorRWindowGasket',
	'InteriorDoorR01', 'InteriorDoorR02', 'InteriorDoorR03', 'InteriorDoorR04', 'InteriorDoorR05', 'InteriorDoorR06',
	'BodyDoorLColor1', 'InteriorDoorL04', 'InteriorDoorL01', 'InteriorDoorL02', 'InteriorDoorL03', 'InteriorDoorL05',
	'InteriorDoorL06', 'BodyDoorLColor2', 'BodyDoorLHandle01', 'BodyDoorLHandle02', 'BodyDoorLMirror',
	'BodyDoorLMirrorColor1', 'BodyDoorLWindowGasket', 'BodyDoorLWindow', 'BodyDoorLMirrorColor2',
]

describe('part inspection', () => {
	it('explains how every registered part group works with its neighbours, in both languages', () => {
		for (const [system, groups] of Object.entries(TEARDOWN_PARTS)) {
			const ids = new Set(groups.map(({id}) => id))
			for (const group of groups) {
				const note = PART_NOTES[group.id]
				expect(note, `${system}/${group.id}`).toBeDefined()
				expect(note.works.zh.trim().length).toBeGreaterThan(8)
				expect(note.works.en.trim().length).toBeGreaterThan(16)
				expect(note.works.en).not.toMatch(/[㐀-鿿]/)
				if (note.limit) expect(note.limit.en).not.toMatch(/[㐀-鿿]/)
				for (const mate of note.mates) expect(ids.has(mate), `${group.id} → ${mate}`).toBe(true)
			}
		}
		const registered = new Set(Object.values(TEARDOWN_PARTS).flat().map(({id}) => id))
		for (const id of Object.keys(PART_NOTES)) expect(registered.has(id), `note without part: ${id}`).toBe(true)
	})

	it('maps the installed CAD engine nodes to their engine groups', () => {
		const engine = new Set(TEARDOWN_PARTS.powertrain.map(({id}) => id))
		for (const [name, group] of ENGINE_NODES) {
			expect(engineGroupOf(name), name).toBe(group)
			expect(engine.has(group)).toBe(true)
		}
	})

	it('assigns every CarConcept body node to exactly one body group', () => {
		for (const name of BODY_NODES) {
			const matches = CONCEPT_BODY_GROUPS.filter((group) => group.nodes.test(name))
			expect(matches.map(({id}) => id), name).toHaveLength(1)
			expect(conceptBodyGroupOf(name)).toBe(matches[0].id)
		}
		for (const group of CONCEPT_BODY_GROUPS) expect(BODY_NODES.some((name) => group.nodes.test(name)), group.id).toBe(true)
	})

	it('keeps the actual selected interior nodes visible through each reversible cut', () => {
		for (const {id} of CONCEPT_BODY_GROUPS) {
			const subject = bodySubject(id)
			if (!subject) continue
			if (subject.node) {
				expect(BODY_NODES).toContain(subject.node)
				expect(conceptBodyGroupOf(subject.node)).toBe(id)
			}
			for (const name of BODY_NODES) {
				const part = conceptBodyGroupOf(name)!
				const kind = name.startsWith('Interior') ? 'interior' : 'body'
				expect(visibleInSection('', part, name, kind)).toBe(true)
				if (part === id) expect(visibleInSection(id, part, name, kind)).toBe(true)
			}
		}
		expect(visibleInSection('body-pedals', 'body-dashboard', 'InteriorDashMid', 'interior')).toBe(false)
		expect(visibleInSection('body-pedals', 'body-steering-wheel', 'InteriorSteeringBase', 'interior')).toBe(true)
		for (const card of ['body-pedals', 'body-steering-wheel', 'body-dashboard']) {
			for (const name of ['InteriorFloor', 'InteriorFloormats']) {
				expect(visibleInSection(card, 'body-cabin', name, 'interior')).toBe(true)
			}
		}
		const seats = CONCEPT_BODY_GROUPS.find(({id}) => id === 'body-seats')!
		expect(seats.count).toBe(4)
		expect(seats.partIds).toHaveLength(seats.count)
		expect(visibleInSection('body-dashboard', 'body-steering-wheel', 'InteriorSteeringWheel02', 'interior')).toBe(true)
		expect(visibleInSection('body-seats', 'body-roof', 'BodyRoofPanel', 'body')).toBe(false)
		expect(visibleInSection('body-glazing', 'body-roof', 'BodyRoofPanel', 'body')).toBe(true)
	})

	it('frames the measured cockpit after lifting the interior and honours the side actually picked', () => {
		const lens = {offset: new Vector3(6, 4, 7), target: new Vector3(), cx: .61, cy: .45}
		for (const aspect of [390/844, 844/390, 1440/900]) {
			const anchor = new Vector3(.365, .65 + 1.26, 0)
			const wheel = inspectionLens('body-steering-wheel', anchor, lens, aspect, aspect < 1 ? .34 : undefined)!
			expect(wheel.target).toEqual(anchor)
			expect(wheel.target).not.toBe(anchor)
			expect(wheel.offset.x).toBeLessThan(0)
			expect(wheel.offset.length()).toBeLessThan(lens.offset.length() * .425)
			for (const side of [-1, 1]) {
				const door = inspectionLens('body-doors', new Vector3(0, .6, side), lens, aspect)!
				expect(Math.sign(door.offset.z)).toBe(side)
			}
		}
	})

	it('reproduces the poster crop so the poster dissolves into the live first frame', () => {
		// The capture viewport itself needs no correction.
		expect(posterFraming(1600, 1000, false)).toEqual({cx: 800, cy: 500, scale: 1})
		expect(posterFraming(390, 844, true)).toEqual({cx: 195, cy: 422, scale: 1})
		// A centred cover stays centred across viewports.
		const laptop = posterFraming(1440, 900, false)
		expect(laptop.scale).toBe(1)
		expect(laptop.cx).toBeCloseTo(720, 6)
		// Wider than the poster: cover scales by width, so the subject grows by aspect / 1.6.
		const wide = posterFraming(1920, 1080, false)
		expect(wide.scale).toBeCloseTo(1920 / 1080 / (POSTER_FRAME.desktop.width / POSTER_FRAME.desktop.height), 6)
		expect(wide.cy).toBeCloseTo(540, 6)
		// Taller than the poster: cover scales by height, like the vertical field of view.
		expect(posterFraming(1280, 1024, false).scale).toBe(1)
	})
})
