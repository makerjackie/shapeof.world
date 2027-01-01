import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { arranged, initial, kind, pieces, portrait, type Layout, type Piece } from './layout'
import type { FreeCar, Part } from './model'
import { position, supportHeight } from './motion'
import { Rig } from './rig'

vi.mock('./sound', () => ({ workshopSounds: () => ({ click: vi.fn(), drop: vi.fn() }) }))

// Exercise the actual clock and input hand-off, without a WebGL context.
function fixture(layout: Layout = initial()) {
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
		root, parts, body: new T.Group(), motor: new T.Group(), pads: new T.Group(), install() {}, dispose() {},
	}
	const rig = new Rig(car satisfies FreeCar, new T.PerspectiveCamera(), { width: 1440, height: 900, clean: false }, {
		layout, invalidate: vi.fn(), save: vi.fn(), interact: vi.fn(), notify: vi.fn(),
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
	delete layout.floor.wheelFR
	const { rig, parts, advance } = fixture(layout)
	rig.release('wheelFR', portrait.wheelFR, .18)
	advance(42)
	expect(rig.sound.drop).toHaveBeenCalledTimes(2)
	expect(rig.layout.arranged).toBe(false)
	advance(104)
	expect(rig.layout).toEqual(arranged())
	expect(rig.moving).toBeUndefined()
	rig.restore()
	advance(200)
	expect(rig.layout).toEqual(initial())
	expect(rig.lift).toBe(0)
	for (const p of Object.values(parts)) expect(p.root.position).toEqual(p.home)
	vi.mocked(rig.options.invalidate).mockClear()
	advance(12)
	expect(rig.options.invalidate).not.toHaveBeenCalled()
})
