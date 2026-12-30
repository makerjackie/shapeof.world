import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { BackSide, type Group, type ShaderMaterial } from 'three'
import { ASSET_INSTALL } from './asset-config'
import { coupeOffset } from './coupe-layout'
import { VEHICLE_SPEC as S } from './vehicle-spec'

// The paper curves into a seamless wall. Compute the part under the wheels
// from the real floor intercept, including the thin contact patch that the
// low-resolution general contact pass misses.
const vertexShader = `
varying vec3 world;
varying vec2 stage;
void main() {
	world = (modelMatrix * vec4(position,1.)).xyz;
	stage = modelMatrix[3].xz;
	gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
}
`
const fragmentShader = `
uniform vec4 hub;
uniform float opening;
uniform float motor;
uniform float grounded;
varying vec3 world;
varying vec2 stage;
float hash(vec2 st) {
	vec3 p = fract(st.xyx*vec3(.1031,.103,.0973));
	p += dot(p,p.yzx+33.33);
	return fract((p.x+p.y)*p.z);
}
float noise(vec2 p) {
	vec2 f = fract(p);
	f *= f*(3.-2.*f);
	p = floor(p);
	return mix(mix(hash(p),hash(p+vec2(1.,0.)),f.x),
	           mix(hash(p+vec2(0.,1.)),hash(p+1.),f.x),f.y);
}
float footprint(vec2 p, vec2 size) {
	vec2 q = abs(p)/size;
	q *= q;
	return dot(q,q);
}
float shade(vec2 p) {
	vec2 q = p - vec2(.07,0.);
	float h = (1. - smoothstep(.0,1.,opening))*grounded;
	float under = 1. - smoothstep(.27,2.2,footprint(q,vec2(2.14,.974)));
	float castShade = 1. - smoothstep(.18,1.92,footprint(q+vec2(.22,.39),vec2(2.44,1.18)));
	float soft = exp(-dot(p*.47,p*.47));
	float contact = 1. - (.654*h+.138)*under;
	vec2 bottom = p - vec2(motor,.0);
	float stand = exp(-dot(bottom/vec2(.43,.35),bottom/vec2(.43,.35)));

	contact *= 1. - (.47*h+.081)*castShade;
	contact *= 1. - (.14*h+.07)*soft;
	vec2 a = abs(p) - vec2(hub.x,p.x>0. ? hub.y : hub.z);
	a.y -= hub.w;
	float broad = dot(a/vec2(.28,.255),a/vec2(.28,.255));
	contact *= 1. - .83 * exp(-broad);
	contact *= .033+.967 * smoothstep(.015,1.44,footprint(a,vec2(.097,.142)));
	return mix(1.,contact,grounded) * (1. - .58*stand*(1.-h));
}
void main() {
	vec3 ray = normalize(world-cameraPosition);
	vec2 p = cameraPosition.xz + ray.xz*max(cameraPosition.y,.001)/max(.008,-ray.y) - stage;
	float distanceToWall = length(p);
	// The main source is a broad, swept bank above camera left.
	float key = .5+.5*dot(normalize(ray.xz+vec2(.00001)),vec2(-.925,.38));
	float wallLight = smoothstep(.07,.90,key);
	float top = smoothstep(-.45,.38,ray.y);
	vec3 wall = mix(vec3(.304,.294,.272),vec3(.87,.84,.775),wallLight);
	wall *= 1.072 - .33*top;
	float sweep = smoothstep(2.,10.,distanceToWall);
	vec3 floorLight = mix(vec3(.739,.703,.651),vec3(.456,.435,.4),sweep);
	float across = dot(p,vec2(-.73,.68))+.25;
	float beam = smoothstep(-4.,.7,across)*(.65+.35*(1.-smoothstep(.8,4.,length(p))));
	floorLight += .092*beam - .082*(1.-beam);
	float tooth = noise(p*27.) * .55 + noise(p*135.) * .45 - .5;
	floorLight *= 1.+.038*tooth + .021*(noise(p*4.)-.5);
	floorLight *= shade(p);
	vec3 col = mix(floorLight,wall,smoothstep(3.8,11.5,distanceToWall));
	col += (hash(gl_FragCoord.xy)-.5)*.006;
	gl_FragColor = vec4(col,1.);
	#include <colorspace_fragment>
}
`
export function PhotoSweep({ amount, lift }: { amount: number; lift: RefObject<Group | null> }) {
	const paper = useRef<ShaderMaterial>(null)
	const uniforms = useMemo(
		() => ({
			hub: { value: [S.dimensions.frontAxleX, S.wheels.frontTrack / 2, S.wheels.rearTrack / 2, 0] },
			opening: { value: 0 },
			motor: { value: ASSET_INSTALL.engineCenterX },
			grounded: { value: 1 },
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
