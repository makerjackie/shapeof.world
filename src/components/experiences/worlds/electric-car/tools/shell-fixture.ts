import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import type { Sedan } from '../sedan'
import { gauge } from './gauge'

// These are extrema of the actual Blender meshes, not another shell.
// CI can check the hinges and lens without downloading the R2 files.
export function shellFixture(): Sedan {
	const mesh = (points: readonly (readonly [number, number, number])[], name: string) => {
		const material = new MeshStandardMaterial()
		material.name = name
		const vertices = points.map(([x, y, z]) => new Vector3(x, y, z))
		return new Mesh(new BufferGeometry().setFromPoints(vertices), material)
	}
	return {
		Body: mesh(gauge.body, 'Paint'),
		Gate: mesh(gauge.lid, 'RedLed'),
		Socket: mesh([], 'Charge'),
		Flap: new Group(),
		BackGlass: new Group(),
		Windows: new Group(),
		Instruments: new Group(),
		Sliders: new Group(),
		Room: new Group(),
	}
}
