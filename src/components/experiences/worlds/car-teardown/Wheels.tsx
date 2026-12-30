import { useCarAsset, ConceptWheel } from './ConceptCar'
import type { RefObject } from 'react'
import * as THREE from 'three'
import {VEHICLE_SPEC as V, WHEEL_GEOMETRY as W} from './vehicle-spec'

/** Rubber for the stationary cutaway of the loaded contact patch. */
export function createRubber() {
	const material = new THREE.MeshStandardMaterial(V.materials.rubber)
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = 'varying vec3 vTyrePoint;\n' + shader.vertexShader
		shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTyrePoint = position;')
		shader.fragmentShader = 'varying vec3 vTyrePoint;\n' + shader.fragmentShader
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_maps>',
			`
      #include <normal_fragment_maps>
      float radius = length(vTyrePoint.xy);
      float axial = vTyrePoint.z / ${V.wheels.width.toFixed(6)};
      float around = atan(vTyrePoint.y, vTyrePoint.x) / 6.28318530718;
      float treadMask = smoothstep(${(V.wheels.radius * 0.94).toFixed(6)}, ${(V.wheels.radius * 0.985).toFixed(6)}, radius);
      float channels = min(min(abs(axial - 0.29), abs(axial + 0.29)), min(abs(axial - 0.10), abs(axial + 0.10)));
      float continuousGroove = 1.0 - smoothstep(${(W.treadGrooveWidth / V.wheels.width / 2).toFixed(6)}, ${((W.treadGrooveWidth / V.wheels.width) * 0.75).toFixed(6)}, channels);
      float diagonal = abs(fract(around * ${W.treadRepeats.toFixed(1)} + abs(axial) * 2.1) - 0.5);
      float diagonalGroove = (1.0 - smoothstep(0.008, 0.024, diagonal)) * smoothstep(0.08, 0.22, abs(axial));
      float height = -(${W.treadGrooveDepth.toFixed(6)} * continuousGroove + ${W.sipeDepth.toFixed(6)} * diagonalGroove) * treadMask;
      vec3 sigmaX = dFdx(-vViewPosition);
      vec3 sigmaY = dFdy(-vViewPosition);
      vec3 r1 = cross(sigmaY, normal);
      vec3 r2 = cross(normal, sigmaX);
      float det = dot(sigmaX, r1);
      vec3 gradient = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
      // At a silhouette the screen-space derivatives can become degenerate.
      // Keep the geometric normal instead of propagating a NaN into bloom/AO.
      vec3 treadNormal = abs(det) * normal - gradient;
      float treadNormalLength2 = dot(treadNormal, treadNormal);
      if (treadNormalLength2 > 1e-16) normal = treadNormal * inversesqrt(treadNormalLength2);
      diffuseColor.rgb *= 1.0 - (continuousGroove * 0.17 + diagonalGroove * 0.035) * treadMask;
    `,
		)
	}
	material.customProgramCacheKey = () => 'car-road-tyre-round2'
	return material
}

export type WheelPose = {steer: number; heave: number}

export function Wheel(props: {
	axle: 'front' | 'rear'
	side: -1 | 1
	explode?: number
	rearSpinRef?: RefObject<number>
	poseRef?: RefObject<WheelPose>
	spinRef?: RefObject<number>
	driven?: boolean
	walkRef?: RefObject<number>
}) {
	const asset = useCarAsset()
	return asset ? <ConceptWheel asset={asset} inspectFinish {...props} /> : null
}

export function Wheels({
	explode = 0,
	rearSpinRef,
	axle: axleFilter,
	driven,
	walkRef,
}: {
	explode?: number
	driven?: boolean
	walkRef?: RefObject<number>
	rearSpinRef?: RefObject<number>
	axle?: 'front' | 'rear'
}) {
	return (
		<group name="Wheels">
			{(['front', 'rear'] as const)
				.filter((axle) => !axleFilter || axle === axleFilter)
				.flatMap((axle) =>
					([-1, 1] as const).map((side) => (
						<Wheel key={`${axle}-${side}`} axle={axle} side={side} explode={explode} rearSpinRef={rearSpinRef} driven={driven} walkRef={walkRef} />
					)),
				)}
		</group>
	)
}
