import { useLayoutEffect, useMemo, type RefObject } from 'react'
import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { ASSET_INSTALL } from './asset-config'
import { coupeOffset, coupeSystem } from './coupe-layout'
import type { Point3 } from './parts'
import { coupeFinish } from './coupe-finishes'
import { useOwnedGroup } from './resource-lifetime'
import { guardHiddenGroup } from './visibility'

function prepare(asset: GLTF) {
	const root = asset.scene.clone(true)
	root.name = 'Coupe'
	const finishes: Record<string, T.MeshStandardMaterial> = {}
	const assemblies = root.children.map((node) => {
		const name = node.name
		node.userData.coupeSystem = coupeSystem(name)
		if (node instanceof T.Group) guardHiddenGroup(node)
		node.traverse((m) => {
			if (!(m instanceof T.Mesh)) return
			const id = m.material.name
			const material = (finishes[id] ??= coupeFinish(id))
			material.name = id
			material.vertexColors = !!m.geometry.getAttribute('color')
			m.material = material
			m.castShadow = !material.transparent
			m.receiveShadow = !material.transparent
		})
		return { node, name, origin: node.position.clone() }
	})
	// The air box and cradle leave with the casting. Hoisting the shell
	// for the camera must never detach those pieces from the engine.
	const mounts = root.getObjectByName('Mounts')!
	mounts.removeFromParent()
	return { root, mounts, assemblies, finishes }
}

/** A single copy of each rigid part throughout the entire pull. The wheel
 * and brake meshes share buffers between left and right corners. */
type CoupeProps = {
	asset: GLTF
	amount: number
	detailed: boolean
	lift: RefObject<T.Group | null>
	bank: Point3
	leaving: boolean
}
export function Coupe({ asset, amount, detailed, lift, bank, leaving }: CoupeProps) {
	const { root, mounts, assemblies, finishes } = useMemo(() => prepare(asset), [asset])
	useOwnedGroup(finishes)
	useLayoutEffect(() => {
		for (const { node, name, origin } of assemblies) {
			if (node !== mounts) node.position.set(...coupeOffset(name, amount)).add(origin)
			node.visible = detailed || !['Cell', 'Transmission', 'Suspension', 'Electrical', 'Mounts'].includes(name)
		}
	}, [assemblies, amount, detailed, mounts])
	const length = Math.max(0, bank[0] - 0.27)
	return (
		<>
			<primitive object={root} ref={lift} dispose={null} />
			<primitive object={mounts} position={bank} dispose={null} />
			{/* Keep the guide mounted so its two programs are ready before the engine moves. */}
			<group name="engine-install-axis" visible={!leaving && length > 0.025} position={[ASSET_INSTALL.engineCenterX, ASSET_INSTALL.crankY, 0]}>
				<mesh position-x={length / 2} rotation-z={Math.PI / 2} scale-y={length || 1} raycast={() => {}}>
					<cylinderGeometry args={[0.005, 0.005, 1, 8]} />
					<meshBasicMaterial color="#554d44" transparent opacity={0.6} depthWrite={false} />
				</mesh>
				<mesh raycast={() => {}}>
					<sphereGeometry args={[0.016, 12, 8]} />
					<meshBasicMaterial color="#796c59" />
				</mesh>
			</group>
		</>
	)
}
