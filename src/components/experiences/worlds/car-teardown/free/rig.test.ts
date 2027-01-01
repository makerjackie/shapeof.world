import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { arranged, blocker, corners, initial, kind, pieces, portrait, type Layout, type Piece } from './layout'
import type { FreeCar, Part } from './model'
import { position, supportHeight } from './motion'
import { Rig } from './rig'
import { collect, finale, returnTime, touchdown } from './choreography'

vi.mock('./sound', () => ({ workshopSounds: () => ({ click: vi.fn(), drop: vi.fn(), hold: vi.fn() }) }))

// Exercise the actual clock and input hand-off, without a WebGL context.
function fixture(layout: Layout = initial(), invite?: { current: boolean }) {
	const root = new T.Group()
	const parts = {} as Record<Piece, Part>
	for (const id of pieces) {
		const group = new T.Group()
		root.add(group)
		const part = parts[id] = {
			id, root: group, flat: new T.Quaternion(), home: new T.Vector3(0, .38, .816),
			half: new T.Vector3(.384, .12, .384), outward: new T.Vector3(0, 0, 1),
		}
		if (kind(id) === 'nuts') parts[id].nuts = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), 5)
		if (kind(id) === 'wheel') part.flat.setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)
	}
	const car = {
		root, parts, body: new T.Group(), motor: new T.Group(), pads: new T.Group(), dispose() {},
	}
	const rig = new Rig(car satisfies FreeCar, new T.PerspectiveCamera(), { width: 1440, height: 900, clean: false }, {
		layout, invite, invalidate: vi.fn(), save: vi.fn(), interact: vi.fn(), notify: vi.fn(),
	})
	const advance = (frames: number) => {
		for (let i = 0; i < frames; i++) rig.tick(1 / 60)
	}
	return { rig, parts, advance }
}

it('keeps a quick pull on the studs until the lift has engaged, then lowers only after refitting', () => {
	const { rig, parts, advance } = fixture()
	const id = 'nutsFR'
	rig.held = id
	rig.hold(id, position(parts[id], portrait[id], 0))
	rig.release(id, portrait[id])
	advance(11)
	expect(rig.lift).toBeLessThan(supportHeight)
	expect(rig.layout.floor).toEqual({})
	expect(parts[id].root.position.z).toBe(parts[id].home.z)
	advance(68)
	expect(rig.lift).toBe(supportHeight)
	expect(rig.layout.floor[id]).toEqual(portrait[id])
	rig.release(id)
	advance(15)
	expect(rig.lift).toBe(supportHeight)
	advance(40)
	expect(rig.lift).toBe(0)
	expect(rig.layout).toEqual(initial())
	expect(parts[id].root.position).toEqual(parts[id].home)
})

it('cancelling a partial turn restores all five nut transforms and the supports', () => {
	const { rig, parts, advance } = fixture()
	const id = 'nutsFR'
	const transforms = () => Array.from(parts[id].nuts!.instanceMatrix.array)
	const before = transforms()
	rig.held = id
	rig.hold(id, position(parts[id], portrait[id], 0))
	advance(6)
	expect(transforms()).not.toEqual(before)
	const height = rig.lift
	rig.cancel()
	advance(1)
	expect(rig.lift).toBeLessThan(height)
	advance(40)
	expect(transforms()).toEqual(before)
	expect(rig.layout).toEqual(initial())
	expect(rig.lift).toBe(0)
})

it('lets the last wheel land before the automatic photograph and stops invalidating after reassembly', () => {
	const layout = arranged()
	layout.arranged = false
	for (const p of ['wheelFR','rotorFR','strutFR','caliperFR','linerFR','flankR'] as const) delete layout.floor[p]
	const { rig, parts, advance } = fixture(layout)
	rig.release('wheelFR', portrait.wheelFR, .18)
	advance(42)
	expect(rig.sound.drop).toHaveBeenCalledTimes(2)
	expect(rig.layout.arranged).toBe(false)
	advance(14)
	for (const id of ['linerFR','caliperFR','rotorFR','strutFR','flankR'] as const) rig.release(id, portrait[id])
	advance(175)
	expect(rig.layout).toEqual(arranged())
	expect(rig.moving).toBeUndefined()
	rig.restore()
	advance(365)
	expect(rig.closing).toBeGreaterThan(0)
	expect(rig.lift).toBe(supportHeight)
	advance(78)
	expect(rig.layout).toEqual(initial())
	expect(rig.lift).toBe(0)
	for (const p of Object.values(parts)) expect(p.root.position).toEqual(p.home)
	vi.mocked(rig.options.invalidate).mockClear()
	advance(12)
	expect(rig.options.invalidate).not.toHaveBeenCalled()
})

it('seats the engine first and the doors last, keeping every joint accessible in the timed return', () => {
	const floor = arranged().floor
	const times = collect.map(({ id, delay }) => ({ id, time: delay + returnTime(id) })).sort((a, b) => a.time - b.time)
	expect(times[0].id).toBe('engine')
	expect(times.slice(-2).map(p => p.id)).toEqual(['doorL', 'doorR'])
	expect(times.at(-1)?.time).toBe(touchdown)
	expect(finale).toBeGreaterThanOrEqual(6)
	expect(finale).toBeLessThanOrEqual(8)
	for (const { id } of times) {
		expect(blocker(floor, id), id).toBeUndefined()
		delete floor[id]
	}
	expect(floor).toEqual({})
})

it('keeps the outer fasteners on screen until the last wheel is fastened', () => {
	for (const format of [
		{ width: 390, height: 844, clean: false, top: 168, bottom: 728 },
		{ width: 390, height: 844, clean: true },
		{ width: 1440, height: 900, clean: true },
	]) {
		const { rig, parts, advance } = fixture(arranged(format.width < format.height))
		rig.resize(format)
		advance(60)
		rig.restore()
		const point = new T.Vector3()
		let limit = 0
		for (let i = 0; i < 6 * 60; i++) {
			advance(1)
			for (const c of corners) {
				const id = `nuts${c}` as const
				if (!rig.flying.has(id)) continue
				point.copy(parts[id].root.position).project(rig.camera)
				limit = Math.max(limit, Math.abs(point.x), Math.abs(point.y))
			}
		}
		expect(limit).toBeLessThan(.98)
	}
})

it('invites once with a six-degree hinge swing, and stops moving after contact', () => {
	const invite = { current: true }
	const { rig, parts, advance } = fixture(initial(), invite)
	advance(58)
	expect(parts.doorR.root.quaternion.angleTo(new T.Quaternion())).toBeCloseTo(Math.PI / 30)
	expect(parts.glassR.root.position).toEqual(parts.doorR.root.position)
	expect(invite.current).toBe(false)
	rig.touch()
	advance(40)
	expect(parts.doorR.root.position).toEqual(parts.doorR.home)
	vi.mocked(rig.options.invalidate).mockClear()
	advance(30)
	expect(rig.options.invalidate).not.toHaveBeenCalled()
})
it('settles into the open pose even if reduced motion is enabled during the invitation', () => {
	const invite = { current: true, seen: vi.fn() }
	const { rig, parts, advance } = fixture(initial(), invite)
	advance(18)
	rig.calm = true
	advance(3)
	expect(parts.doorR.root.quaternion.angleTo(new T.Quaternion())).toBeCloseTo(Math.PI / 30)
	rig.touch()
	advance(1)
	expect(invite.seen).toHaveBeenCalledTimes(1)
})

it('holds the open pose without redrawing under reduced motion', () => {
	const { rig, parts, advance } = fixture(initial(), { current:true })
	rig.calm = true
	advance(2)
	expect(parts.doorR.root.quaternion.angleTo(new T.Quaternion())).toBeCloseTo(Math.PI / 30)
	expect(rig.options.invalidate).not.toHaveBeenCalled()
	rig.touch()
	advance(1)
	expect(parts.doorR.root.position).toEqual(parts.doorR.home)
})
it('refits glass to its loose door and cancels the return sequence on a single tap', () => {
	const { rig, parts, advance } = fixture()
	rig.release('doorR',[0,3])
	advance(55)
	expect(parts.glassR.root.position).toEqual(parts.doorR.root.position)
	rig.release('glassR',[0,5])
	advance(55)
	expect(parts.glassR.root.position.z).toBe(5)
	rig.release('glassR')
	advance(35)
	expect(parts.glassR.root.position).toEqual(parts.doorR.root.position)
	rig.arrange()
	advance(104)
	rig.restore()
	advance(102)
	rig.skip()
	expect(rig.busy).toBe(false)
	expect(rig.lift).toBe(0)
	for (const p of Object.values(parts)) expect(p.root.position).toEqual(p.home)
})

it('flashes the hardware again but suppresses duplicate advice even after another hint', () => {
	const { rig, parts, advance } = fixture()
	const original = new T.MeshStandardMaterial()
	const nut = new T.Mesh(new T.BoxGeometry(), original)
	parts.nutsFR.root.add(nut)
	const notices = vi.mocked(rig.options.notify)
	rig.highlight('nutsFL', true)
	rig.highlight('hood', true)
	rig.highlight('nutsFR', true)
	advance(4)
	expect(nut.material.emissiveIntensity).toBeGreaterThan(1)
	expect(notices.mock.calls.map(([tip]) => tip?.id).filter(Boolean)).toEqual(['nutsFL', 'hood'])
	advance(100)
	expect(nut.material).toBe(original)
	expect(original.emissiveIntensity).toBe(1)
	nut.geometry.dispose()
	original.dispose()
})
