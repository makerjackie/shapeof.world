import { vertexShader, fragmentShader } from '~/components/experiences/automotive/sweep'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { BackSide, type Group, type ShaderMaterial } from 'three'
import { ASSET_INSTALL } from './asset-config'
import { coupeOffset, track } from './coupe-layout'
import { VEHICLE_SPEC as S } from './vehicle-spec'

export function PhotoSweep({ amount, lift }: { amount: number; lift: RefObject<Group | null> }) {
	const paper = useRef<ShaderMaterial>(null)
	const uniforms = useMemo(
		() => ({
			hub: { value: [S.dimensions.frontAxleX, track.front / 2, track.rear / 2, 0] },
			opening: { value: 0 },
			motor: { value: ASSET_INSTALL.engineCenterX },
			grounded: { value: 1 },
			coverage: { value: 1 },
			direction: { value: 1 },
		}),
		[],
	)
	useLayoutEffect(() => {
		const u = paper.current!.uniforms
		u.hub.value[3] = coupeOffset('WheelFrontR', amount)[2]
		u.opening.value = Math.min(1, coupeOffset('DoorR', amount)[1])
		u.motor.value = ASSET_INSTALL.engineCenterX + coupeOffset('Mounts', amount)[0]
	}, [amount])
	useFrame(() => {
		const y = lift.current?.position.y ?? 0
		paper.current!.uniforms.grounded.value = Math.exp(-6 * y)
	})
	return (
		<mesh onUpdate={(mesh) => mesh.layers.set(2)}>
			<sphereGeometry args={[80, 24, 14]} />
			<shaderMaterial
				ref={paper}
				uniforms={uniforms}
				vertexShader={vertexShader}
				fragmentShader={fragmentShader}
				toneMapped={false}
				depthWrite={false}
				side={BackSide}
			/>
		</mesh>
	)
}
