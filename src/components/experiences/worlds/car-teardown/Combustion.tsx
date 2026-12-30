import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import { AnimationScope, useFrame } from './animation'
import { GAS_ROOF, GAS_NOISE, chamberFrame, gasNoiseRG } from './combustion-model'
import { plugCeramic, plugMetal } from './combustion-ignition'
import { mergeOwned } from './repeated-geometry'
import { VEHICLE_SPEC, type CylinderNumber } from './vehicle-spec'

const radius = VEHICLE_SPEC.engine.bore / 2
const skipPick = () => {}

const { size, sliceX, sliceY } = GAS_NOISE
function turbulence() {
	const map = new T.DataTexture(gasNoiseRG(), size, size, T.RGFormat)
	map.minFilter = map.magFilter = T.LinearFilter
	map.wrapS = map.wrapT = T.RepeatWrapping
	map.needsUpdate = true
	return map
}

// Ray-integrate only the exposed half bore. Working in units of bore radius
// keeps the close-up numerically stable as the piston approaches the head.
const gasVertex = `
	uniform vec4 gas;
	uniform float boreRadius;
	varying vec3 surface;
	varying vec3 eye;
	void main() {
		surface = vec3(2.0*position.x, gas.x*(position.y-0.5), position.z-0.5);
		eye = transpose(mat3(modelMatrix)) * (cameraPosition-modelMatrix[3].xyz) / boreRadius;
		gl_Position = projectionMatrix * modelViewMatrix * vec4(surface*boreRadius,1.0);
	}
`
const gasFragment = `
	uniform vec4 gas;   // normalized height, fresh charge, heat, flame-front radius
	uniform vec4 phase; // periodic noise drift and normalized intake/exhaust lifts
	uniform sampler2D grain;
	uniform vec2 ignition;
	varying vec3 surface;
	varying vec3 eye;

	float noise3(vec3 p) {
		vec3 a=floor(p);
		vec3 b=fract(p);
		b=b*b*(3.0-2.0*b);
		vec2 delta=vec2(${sliceX}.0,${sliceY}.0);
		vec2 uv=a.xy+b.xy+delta*a.z+0.5;
		vec2 slices=texture2D(grain,uv/${size}.0).rg;
		return mix(slices.r,slices.g,b.z);
	}

	void main() {
		vec3 ray=normalize(surface-eye);
		float a=max(1e-7,dot(ray.xz,ray.xz));
		float b=dot(ray.xz,surface.xz);
		float determinant=b*b-a*(dot(surface.xz,surface.xz)-1.0);
		if(determinant<=0.0) discard;
		float root=sqrt(determinant);
		float nearT=max(0.0,(-b-root)/a);
		float farT=(-b+root)/a;
		if(ray.y>0.00001) farT=min(farT,-surface.y/ray.y);
		if(ray.y<-.00001) farT=min(farT,(-gas.x-surface.y)/ray.y);
		if(ray.z>0.00001) farT=min(farT,-surface.z/ray.z);
		if(farT<=nearT) discard;

		float stepT=(farT-nearT)/8.0;
		vec4 result=vec4(0.0);
		float compressed=1.0-smoothstep(.24,1.95,gas.x);
		vec3 incoming=mix(vec3(.032,.31,.52),vec3(.20,.53,.73),compressed);
		vec3 residual=vec3(.32,.135,.064);
		vec3 base=mix(residual,incoming,gas.y);
		vec3 drift=vec3(phase.x,phase.y,phase.x*.5-phase.y);
		float valveOpen=max(phase.z,phase.w);
		for(int i=0;i<8;i++) {
			vec3 p=surface+ray*(nearT+(float(i)+.5)*stepT);
			float strata=-p.y/gas.x;
			vec3 q=vec3(p.x,p.y-.32*strata,p.z);
			q.x+=.21*phase.y*sin(strata*4.0+p.z);
			q.y+=.12*sin(q.x*7.+drift.x*8.-2.3*q.z+q.y*4.);
			q.z+=.13*cos(q.y*4.+drift.z*9.+q.x*5.);
			float bulk=noise3(q*4.3+drift*3.2);
			float eddies=noise3(q*13.0+drift*4.6+bulk*1.8);
			float plume=smoothstep(.16,.84,mix(bulk,eddies,.41));
			float jet=valveOpen*smoothstep(.0,.65,plume)*(1.0-smoothstep(.02,.9,strata));
			vec3 color=base*(.4+plume+jet);
			float extinction=.15+.56*plume+.16*compressed+.55*jet;
			vec3 fromSpark=p+vec3(0,.073,0);
			// Heat and discharge are independent and uniform across the bore.
			if(gas.z>0.) {
				float turbulence=(plume-.5)*(.34+.17*gas.z);
				float radial=length(fromSpark*vec3(1.0,.76,1.0));
				float front=radial+min(.95,radial*3.0)*turbulence-gas.w;
				float sheet=1.0-smoothstep(.003,.078,abs(front));
				float burned=1.0-smoothstep(-.12,.03,front);
				float core=pow(plume,2.4);
				vec3 hot=mix(vec3(.56,.018,.002),vec3(2.7,.56,.032),plume)+core*vec3(2.2,.97,.15);
				hot*=1.-.33*smoothstep(.5,1.,strata);
				hot+=vec3(6.,2.45,.62)*sheet;
				color=mix(color,hot,gas.z*max(burned,sheet));
				extinction+=2.1*gas.z*burned+3.1*sheet*gas.z;
			}
			if(ignition.x>0.) {
				float ion=ignition.x*exp(-9.0*length(fromSpark));
				color+=vec3(2.0,5.0,19.0)*ion;
				extinction+=7.0*ion;
			}
			// Feather the colour under the two bevels at the head seat.
			float shoulder=max(0.,abs(p.x)-.887)*.74;
			float seal=smoothstep(shoulder-.003,shoulder+.005,-p.y);
			float alpha=(1.0-exp(-stepT*extinction))*seal;
			result+=vec4(color,1.0)*alpha*(1.0-result.a);
		}
		gl_FragColor=vec4(result.rgb/max(.001,result.a),result.a);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`

const flowVertex = `
	varying vec2 st;
	varying float height;
	void main() {
		st=uv;
		height=position.y;
		gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
	}
`
const flowFragment = `
	uniform vec3 flow;
	uniform vec3 tint;
	varying vec2 st;
	varying float height;
	void main() {
		float speed=st.x*3.6-flow.y;
		float packet=fract(speed);
		float band=smoothstep(.05,.74,packet)*(1.-smoothstep(.74,.95,packet));
		float soft=smoothstep(.0,.12,st.x)*(1.-smoothstep(.83,1.,st.x));
		soft*=smoothstep(flow.z,flow.z+.01,height);
		float a=soft*flow.x*(.18+.82*band);
		gl_FragColor=vec4(tint*(.7+band),a);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`

// In the +X section, local right points toward the intake (-Z). Trace the
// port, turn around the valve head and fade inside the moving chamber.
function portGeometry(intake: boolean) {
	const side = intake ? 1 : -1
	const tubes = [-1, 0, 1].map((j) => {
		const line = [
			[0.117, 0.296 + 0.006 * j],
			[0.084, 0.296 + 0.006 * j],
			[0.057, 0.293 + 0.005 * j],
			[0.037, 0.288 + 0.004 * j],
			[0.03, 0.279 + 0.002 * j],
			[0.034 + 0.001 * j, 0.271],
			[0.038 + 0.001 * j, 0.265],
			[0.035 + 0.003 * j, 0.251],
			[0.024 + 0.004 * j, 0.235],
			[0.002 + 0.007 * j, 0.22],
			[-0.016 + 0.006 * j, 0.222],
		].map(([x, y], i) => new T.Vector3(side * x, y, -0.017 + j * 0.003 + 0.002 * Math.sin(i)))
		if (!intake) line.reverse()
		return new T.TubeGeometry(new T.CatmullRomCurve3(line), 48, 0.00105, 5, false)
	})
	return mergeOwned(tubes)
}

function PortFlow({ intake, frame }: { intake: boolean; frame: RefObject<ReturnType<typeof chamberFrame>> }) {
	const mesh = useRef<T.Mesh>(null)
	const geometry = useMemo(() => portGeometry(intake), [intake])
	const uniforms = useMemo(
		() => ({
			flow: { value: new T.Vector3() },
			tint: { value: new T.Color(intake ? '#2f6f9e' : '#8a5a3c') },
		}),
		[intake],
	)
	useEffect(() => () => geometry.dispose(), [geometry])
	useFrame(() => {
		const current = frame.current
		const lift = intake ? current.intake : current.exhaust
		if (mesh.current) mesh.current.visible = lift > 0
		if (lift > 0) uniforms.flow.value.set(Math.sqrt(lift), current.phase / 49, GAS_ROOF - current.height)
	})
	return (
		<mesh ref={mesh} geometry={geometry} raycast={skipPick} renderOrder={3}>
			<shaderMaterial
				uniforms={uniforms}
				vertexShader={flowVertex}
				fragmentShader={flowFragment}
				transparent
				depthWrite={false}
				blending={T.NormalBlending}
			/>
		</mesh>
	)
}

const flareVertex = `
	varying vec2 coord;
	void main() {
		coord=uv*2.-1.;
		gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
	}
`
const flareFragment = `
	uniform vec2 ignition;
	varying vec2 coord;
	void main() {
		float d=length(coord);
		float arc=exp(-abs(coord.x+.016*sin(coord.y*101.0))*130.)*(1.-smoothstep(.04,.09,abs(coord.y)));
		float streak=exp(-abs(coord.y)*76.-abs(coord.x)*4.);
		float halo=exp(-7.*d);
		vec3 color=vec3(.17,.48,1.)*halo*2.+vec3(.34,.71,1.)*streak+vec3(1.,1.,1.)*arc*5.;
		gl_FragColor=vec4(color,ignition.x);
		#include <colorspace_fragment>
	}
`

const steel = { color: '#cbcac8', roughness: 0.22, metalness: 0.84 }
const insulator = { color: '#ece4d5', roughness: 0.27, metalness: 0.035 }
const copper = { color: '#c6864b', roughness: 0.38, metalness: 0.78 }

function SparkPlug({ pulse }: { pulse: { value: T.Vector2 } }) {
	const flare = useRef<T.Mesh>(null)
	useFrame(() => { if (flare.current) flare.current.visible = pulse.value.x > 0 })
	const metal = useMemo(plugMetal, [])
	const ceramic = useMemo(plugCeramic, [])
	const uniforms = useMemo(() => ({ ignition: pulse }), [pulse])
	useEffect(
		() => () => {
			metal.dispose()
			ceramic.dispose()
		},
		[metal, ceramic],
	)
	return (
		<group userData={{ teardownId: 'ignition-coils' }} position-y={GAS_ROOF}>
			<mesh geometry={metal}>
				<meshStandardMaterial {...steel} />
			</mesh>
			<mesh geometry={ceramic}>
				<meshStandardMaterial {...insulator} />
			</mesh>
			<mesh position-y={0.01475}>
				<cylinderGeometry args={[0.0074, 0.0074, 0.0015, 32]} />
				<meshStandardMaterial {...copper} />
			</mesh>
			<mesh ref={flare} position={[0, -0.00347, 0.0055]} raycast={skipPick} renderOrder={4}>
				<planeGeometry args={[0.025, 0.025]} />
				<shaderMaterial
					uniforms={uniforms}
					vertexShader={flareVertex}
					fragmentShader={flareFragment}
					transparent
					depthWrite={false}
					blending={T.AdditiveBlending}
					toneMapped={false}
				/>
			</mesh>
		</group>
	)
}

type ChamberProps = {
	angleRef: RefObject<number>
	unwrappedAngleRef?: RefObject<number>
	pausedRef?: RefObject<boolean>
	rpm: number
	cylinder: CylinderNumber
	single: boolean
	flash?: T.PointLight
}

/** Local +Z faces out of the half bore. The casting and the gas rotate
 * together between the single-cylinder and four-cylinder inspection cuts. */
export function Combustion({ angleRef, unwrappedAngleRef, pausedRef, rpm, cylinder, single, flash }: ChamberProps) {
	const active = useContext(AnimationScope)
	const map = useMemo(turbulence, [])
	const uniforms = useMemo(
		() => ({
			gas: { value: new T.Vector4() },
			phase: { value: new T.Vector4() },
			grain: { value: map },
			boreRadius: { value: radius },
			ignition: { value: new T.Vector2() },
		}),
		[map],
	)
	const chamber = useRef<T.Group>(null)
	const previous = useRef<number | undefined>(undefined)
	const frame = useRef(chamberFrame(angleRef.current, cylinder, rpm))
	useEffect(() => () => map.dispose(), [map])
	// A parked bank can wake up with the same cut and light. Only bridge
	// sparks missed between consecutive visible frames of a running bore.
	useLayoutEffect(() => {
		previous.current = undefined
	}, [active, flash, single])
	useFrame(() => {
		const angle = angleRef.current
		const time = unwrappedAngleRef?.current ?? angle
		const delta = previous.current == null || pausedRef?.current || isWorldPaused() ? 0 : time - previous.current
		previous.current = time
		const state = (frame.current = chamberFrame(angle, cylinder, rpm, delta))
		const turn = (state.phase * Math.PI) / 360
		uniforms.gas.value.set(state.height / radius, state.fresh, state.heat, state.front)
		uniforms.phase.value.set(Math.cos(turn), Math.sin(turn), state.intake, state.exhaust)
		uniforms.ignition.value.x = state.flash
		if (flash && chamber.current) {
			chamber.current.localToWorld(flash.position.set(0, GAS_ROOF - state.height * 0.44, 0.004))
			flash.intensity = 0.013 * state.heat + 0.005 * state.flash
			flash.color.setRGB(1, 0.155 + 0.5 * state.flash, 0.018 + 0.9 * state.flash)
		}
		if (chamber.current) {
			chamber.current.userData.height = state.height
			chamber.current.userData.phase = state.phase
			chamber.current.userData.flash = state.flash
			chamber.current.userData.heat = state.heat
		}
	}, -1)
	return (
		<group ref={chamber} name={`combustion-${cylinder}`}>
			<SparkPlug pulse={uniforms.ignition} />
			<mesh position-y={GAS_ROOF} raycast={skipPick} renderOrder={2}>
				<boxGeometry args={[1, 1, 1]} />
				<shaderMaterial uniforms={uniforms} vertexShader={gasVertex} fragmentShader={gasFragment} transparent depthWrite={false} />
			</mesh>
			{single && (
				<>
					<PortFlow intake frame={frame} />
					<PortFlow intake={false} frame={frame} />
				</>
			)}
		</group>
	)
}
