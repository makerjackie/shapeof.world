import * as T from 'three'
import {thermalPaint} from './thermal'
import {alloy, bright, copper, exposure, group, Machining, pbr, polar, shadow, steel, tau, turned} from './edrive-geometry'
import {MOTOR, POLE_PAIRS, SLOT_COUNT, electricalPhase, fieldGain, phaseCurrent, type DrivePose} from './edrive-kinematics'

const pi=Math.PI, poles=2*POLE_PAIRS
const step=tau/SLOT_COUNT
const smooth=T.MathUtils.smoothstep

function barrel(parent:T.Group) {
	const bed=new Machining(), section=new Machining(), lid=new Machining()
	const jacket = (m:Machining, start:number, end:number, count:number) => {
		m.turn([[135,-132],[144,-132],[147,-129],[147,127],[144,132],[135,132]],steel,count,0,0,start,end)
		for(let i=0;i<12;i++) {
			const z=-116+i*20.6
			m.turn([[146,z],[150,z],[152,z+1.2],[152,z+4],[149,z+5],[146,z+5]],alloy,count,0,0,start,end)
		}
		for (const z of [-133,121]) {
			m.turn([[131,z],[154,z],[157,z+2],[157,z+8],[154,z+10],[131,z+10]],bright,count,0,0,start,end)
		}
		for (let i=0; i<12; i++) {
			const a=(i+.5)*tau/12 - pi/6
			if (a<start || a>end) continue
			const [x,y]=polar(148,a,0)
			m.ring(0,9,-132,131,alloy,10,1,x,y)
			m.ring(0,5,131,132,shadow,8,0,x,y)
			m.socket(x,y,-132,6,-1)
		}
		for (const r of [134,140]) {
			m.turn([[r,130.8],[r+1.4,130.8],[r+1.4,131.6],[r,131.6]],shadow,count,0,0,start,end)
		}
		// Directly beneath the lip the casting sees less of the soft box.
		m.occlude((x,y,z)=>{
			const r=Math.hypot(x,y)
			if(r<137) return .36+.56*smooth(Math.abs(z),92,131)
			return .65+.35*smooth(r,146,151)
		})
	}
	jacket(bed,pi/2,11*pi/6,54)
	jacket(section,-pi/6,pi/2,42)
	bed.ring(16,142,-146,-133,steel,64,2)
	bed.ring(16,111,-154,-146,alloy,56,2)
	bed.ring(16,65,-176,-154,steel,40,3)
	bed.ring(15,42,-151,-126,shadow,32)
	// Ground sides of the two cut planes.
	for (const a of [-pi/6,pi/2]) {
		bed.box(...polar(141,a,0),12,.8,261,alloy,a)
		bed.box(...polar(137,a,0),2,1,261,copper,a)
	}
	const back=bed.mount(parent,'Fixed jacket and rear bearing carrier',turned(.7,.34))
	const side = section.mount(parent,'Water jacket cutaway',turned(.7,.34))
	lid.turn([[39,130],[153,130],[156,132],[156,140],[153,143],[131,143],
		[125,149],[67,149],[59,161],[39,161]],0x96a6b1,72)
	lid.ring(39,57,161,164,bright,48,1)
	lid.ring(16,39,145,164,shadow,48,1)
	lid.ring(0,29,164,166,steel,36,1)
	lid.ring(18,22,166,166.6,bright,36)
	lid.ring(124,127,149,150,bright,64)
	for(let i=0;i<12;i++){
		const a=(i+.5)*tau/12
		lid.box(...polar(93,a,151),68,5,7,alloy,a)
		lid.box(...polar(93,a,155),65,2,1,bright,a)
		const [x,y]=polar(148,a,0)
		lid.ring(0,7.7,143,144,steel,12,0,x,y)
		lid.socket(x,y,144,6.6)
		if (i%2===0) {
			const [x,y]=polar(49,a,0)
			lid.socket(x,y,164,4)
		}
	}
	return {side, back, cover:lid.mount(parent,'Ribbed drive-end cover',turned(.73,.28))}
}

function bearing(parent:T.Group) {
	const races=new Machining(), balls=new Machining()
	races.ring(16,23,-8,8,bright,40,1)
	races.ring(31,38,-8,8,alloy,40,1)
	races.ring(25,29,-6,-5,0xbe8947,40)
	races.ring(25,29,5,6,0xbe8947,40)
	races.ring(17,18,8,8.3,steel,40)
	for(let k=0;k<12;k++) {
		balls.add(new T.SphereGeometry(4.7,8,6),bright,...polar(27,k*tau/12,0))
	}
	const unit=group(parent,'Drive-end ball bearing')
	races.mount(unit,'Inner and outer race',pbr(.86,.23))
	const cage=balls.mount(unit,'Rolling elements',pbr(.83,.17))
	return {unit,cage}
}

function rotor(parent:T.Group) {
	const shaft=new Machining(), laminations=new Machining(), magnets=new Machining()
	shaft.turn([[0,-146],[12,-146],[16,-142],[16,-114],[21,-109],[21,-82],
		[28,-79],[28,79],[22,84],[22,97],[16,98],[16,136],[14,138],[0,138]],alloy,48)
	shaft.ring(17,30,81,85,steel,44,1)
	shaft.ring(16,19,96,99,bright,36,1)
	shaft.ring(0,8,138,139,shadow,8)
	shaft.ring(8,12,138,139,bright,36)
	for (let i=0;i<14;i++) {
		const a=i*tau/14
		shaft.box(...polar(15.8,a,-128),2,2.2,23,bright,a)
	}
	shaft.box(16,0,115,3,4,24,steel)
	// The section end reveals V-shaped flux barriers and two magnet faces
	// per pole. Contrasting cobalt and coral show alternating polarity.
	const lamination=new T.Shape()
	lamination.absarc(0,0,76,0,tau,false)
	const hole=(x:number,y:number,r:number) => {
		const path=new T.Path()
		path.absarc(x,y,r,0,tau,true)
		lamination.holes.push(path)
	}
	hole(0,0,27)
	for (let k=0;k<poles;k++) {
		const [x,y]=polar(42,k*tau/poles,0)
		hole(x,y,8.2)
	}
	laminations.add(new T.ExtrudeGeometry(lamination,{
		depth:152,bevelSegments:1,bevelSize:.48,bevelThickness:.65,curveSegments:16,
	}),0x536679,0,0,-76)
	laminations.ring(75,77,-77,77,0x778796,108,.82)
	laminations.ring(74.3,74.85,76.4,76.96,shadow,96)
	laminations.ring(75.3,75.85,77,77.12,bright,96)
	laminations.ring(30,31.5,76.6,77.3,bright,48)
	laminations.ring(32,34,76.6,77,shadow,48)
	const key=new T.Shape([
		[-10,-3],[10,-3],[11,-2],[11,2],[10,3],[-10,3],[-11,2],[-11,-2],
	].map(([x,y])=>new T.Vector2(x,y)))
	const magnet=new T.ExtrudeGeometry(key,{depth:155.8,bevelSize:.44,bevelThickness:.5,bevelSegments:2})
	for (let i=0;i<poles;i++) {
		const a=i*tau/poles, odd=!!(i%2)
		const tint=odd ? 0x168cfa : 0xff3420
		for(const side of [-1,1]) {
			const [x,y]=polar(63.2,a+side*.206,0)
			const turn=a+side*1.03
			laminations.box(x,y,0,23.7,8,155,0x111d2c,turn)
			magnets.add(magnet.clone(),tint,x,y,-77.9,turn)
			magnets.box(x,y,0,19,.27,157.05,odd ? 0x68caff : 0xff9270,turn)
		}
		// A relieved ventilation bore with a narrow polished lead-in.
		const [x,y]=polar(42,a,0)
		laminations.turn([[7.1,76.3],[8.8,76.3],[8.6,77.25],[7.85,77.25]],alloy,32,x,y)
		laminations.ring(7.08,7.72,-76.5,76.4,0x101a23,28,0,x,y)
		const [bx,by]=polar(51,a+pi/poles,0)
		laminations.ring(0,5.2,76.4,77.2,shadow,24,0,bx,by)
		laminations.ring(0,4.48,77.1,79.8,alloy,20,.65,bx,by)
		laminations.ring(0,2.24,79.75,79.92,shadow,6,0,bx,by)
		laminations.turn([[66.2,76.5],[74.2,76.5],[74.2,77],[66.2,77]],shadow,10,0,0,a-.135,a+.135)
		magnets.turn([[67,76.6],[73.8,76.6],[73.8,77.1],[73.3,77.65],[67.4,77.65],[67,77.1]],tint,10,0,0,a-.128,a+.128)
		laminations.box(...polar(76.8,a,0),.6,2.3,131,shadow,a)
	}
	magnet.dispose()
	laminations.occlude((x,y,z,nz)=>{
		const r=Math.hypot(x,y)
		if (r<36) return .4+.6*smooth(r,27,36)
		return r>74 || Math.abs(nz)>.5 ? 1 : .36+.64*smooth(Math.abs(z),68,77)
	})
	const armature=group(parent,'Eight-pole permanent magnet rotor')
	const lacquer=pbr(.54,.24)
	lacquer.onBeforeCompile=shader=>{
		const header='varying vec2 evPlate;\n'
		shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',
			`#include <begin_vertex>
			evPlate = position.xy;`)
		shader.fragmentShader=header+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
			`#include <roughnessmap_fragment>
			float cut=length(evPlate);
			float stroke=sin(cut*11.)*(1.-smoothstep(.08,.4,fwidth(cut)));
			diffuseColor.rgb *= .86+.15*smoothstep(52.,72.,cut)+.052*stroke;
			roughnessFactor += .05*stroke;`).replace('#include <emissivemap_fragment>',
			`#include <emissivemap_fragment>
			totalEmissiveRadiance += .145*diffuseColor.rgb;`)
	}
	magnets.mount(armature,'Alternating magnetic pole faces',lacquer)
	laminations.mount(armature,'Rotor lamination stack and V magnets',turned(.73,.29,true))
	shaft.mount(armature,'Keyed, splined shaft',turned(.83,.21))
	return armature
}

/** Smooth, nested end turns. The tangent at both ends is axial. The
 * conductor changes radial layer fastest at the crown, leaving room for
 * the return from the next slot. Each end still spans exactly six slots. */
class EndTurn extends T.Curve<T.Vector3> {
	constructor(private inner:boolean,private sign:number) { super() }

	getPoint(t:number,out=new T.Vector3()) {
		const u=Math.PI*t, c=Math.cos(u)
		const bend=this.inner ? 3.15 : 1.95
		const radius=106-(this.inner ? 7 : 13)*Math.tanh(bend*c)/Math.tanh(bend)
		const angle=this.sign*pi/poles*(1-c)
		const height=(this.inner ? 32*(1-.44*c*c) : 43)*Math.sin(u)
		return out.set(radius*Math.cos(angle),radius*Math.sin(angle),this.sign*(78+height))
	}

	// Uniform angular steps place extra sections at the two tight shoulders.
	getUtoTmapping(u:number) { return u }
}

function windingGeometry(macro:boolean) {
	const coil=new Machining()
	for (const inner of [false,true]) {
		for (const r of inner ? [99,113] : [93,119]) coil.box(r,0,0,5,4.8,159,0xd7682d)
		for (const sign of [-1,1]) {
			const fine=macro&&sign>0
			coil.add(new T.TubeGeometry(new EndTurn(inner,sign),
				sign<0 ? 12 : fine ? 42 : 23,2.55,sign<0 ? 6 : fine ? 12 : 9),copper)
		}
	}
	coil.occlude((x,y,z)=>{
		const shoulder=smooth(Math.abs(z),75,114)
		const air=.78+.22*smooth(Math.hypot(x,y),94,112)
		return (.33+.67*shoulder)*air
	})
	return coil
}

function stator(parent:T.Group) {
	const yoke=new Machining(), tooth=new Machining()
	yoke.ring(124,135,-78,78,steel,80,1)
	yoke.ring(126,134,78,79,bright,80)
	yoke.ring(127.5,128.5,79,79.4,shadow,80)
	for (let i=0;i<12;i++) {
		const a=i*tau/12
		const [x,y]=polar(131,a,0)
		yoke.socket(x,y,79,2.8)
	}
	yoke.mount(parent,'Stator back iron',turned(.73,.3,true))
	const shoe=new T.Shape([
		[81.2,-3.68],[81.88,-4.4],[84.8,-4.4],[87.2,-2.29],[124.4,-2.29],
		[124.4,2.29],[87.2,2.29],[84.8,4.4],[81.88,4.4],[81.2,3.68],
	].map(([x,y])=>new T.Vector2(x,y)))
	tooth.add(new T.ExtrudeGeometry(shoe,{
		depth:154,bevelSize:.19,bevelThickness:.36,bevelSegments:1,
	}),0x889aa9,0,0,-77)
	tooth.box(82.1,0,77.4,.18,6.12,.1,bright)
	// Light slot liners separate conductors from the lamination teeth.
	for(const s of [-1,1]) tooth.box(105,2.88*s,0,37,.8,161,0xd5cba9,-s*.021)
	tooth.occlude((x,_y,z)=>.46+.54*smooth(Math.abs(z),65,78)*(1-.35*smooth(x,86,91)))
	const teeth=tooth.repeat(parent,'48 insulated slots',SLOT_COUNT,turned(.72,.31,true))
	const offset=pi/(2*POLE_PAIRS)-step*.5
	const enamel=pbr(.77,.23)
	enamel.onBeforeCompile=shader=>{
		const shaderHeader='varying float evExcitation;\n'
		shader.vertexShader=shaderHeader+shader.vertexShader.replace('#include <begin_vertex>',
			`#include <begin_vertex>
			evExcitation = 0.;
			#ifdef USE_INSTANCING_COLOR
				evExcitation = max(0.,(instanceColor.g-.8)*.5)*smoothstep(78.,115.,abs(position.z));
			#endif`)
		shader.fragmentShader=shaderHeader+shader.fragmentShader.replace('#include <emissivemap_fragment>',
			`#include <emissivemap_fragment>
			totalEmissiveRadiance += vec3(.71,.18,.023)*evExcitation*evExcitation;`)
	}
	// One instanced draw in the ordinary view. Only the twenty turns facing
	// the upper macro lens use the denser sweep and a clear varnish layer.
	const turns=windingGeometry(false)
	const windings=turns.repeat(parent,'Two nested copper hairpins per slot',SLOT_COUNT,enamel,offset)
	const close=new T.Group()
	const lacquer=new T.MeshPhysicalMaterial({
		vertexColors:true,metalness:.78,roughness:.235,clearcoat:.38,clearcoatRoughness:.17,
	})
	lacquer.onBeforeCompile=enamel.onBeforeCompile
	const upper=new T.InstancedMesh(windingGeometry(true).geometry(),lacquer,20)
	const lower=new T.InstancedMesh(windings.geometry,enamel,SLOT_COUNT-20)
	const matrix=new T.Matrix4()
	for (let i=0;i<SLOT_COUNT;i++) {
		const k=(i+3)%SLOT_COUNT
		windings.getMatrixAt(i,matrix)
		if (k<20) upper.setMatrixAt(k,matrix)
		else lower.setMatrixAt(k-20,matrix)
	}
	close.add(upper,lower)
	const level=new T.LOD()
	level.addLevel(close,0).addLevel(windings,.33,.1)
	parent.add(level)
	const rgb=new T.Color()
	// U+, W−, V+, U−, W+, V−. Adjacent pairs form 60° electrical bands.
	const phases=[0,2,1,0,2,1]
	const phaseSamples=new Float32Array(3)
	let wasLive=true
	return (phase:number, strength:number, heat:number) => {
		const live = strength>.001 || heat>.001
		if (!live && !wasLive) return
		wasLive=live
		for (let k=0; k<3; k++) phaseSamples[k]=phaseCurrent(phase,k)
		for (let i=0; i<SLOT_COUNT; i++) {
			const band=Math.floor(i/2)%6
			const current=phaseSamples[phases[band]] * (band%2 ? -1 : 1)
			const pulse=strength*Math.abs(current)
			rgb.setRGB(.83+1.65*pulse+.46*heat,.8+(current>0 ? 2.54 : 1.57)*pulse,.84+.77*pulse)
			windings.setColorAt(i,rgb)
			const k=(i+3)%SLOT_COUNT
			if (k<20) upper.setColorAt(k,rgb)
			else lower.setColorAt(k-20,rgb)
			const radial=Math.cos(i*step*POLE_PAIRS-phase)
			const light=strength*radial*radial
			rgb.setRGB(.82,.84+.61*light,.88+1.2*light)
			teeth.setColorAt(i,rgb)
		}
		if (windings.instanceColor) windings.instanceColor.needsUpdate=true
		if (upper.instanceColor) upper.instanceColor.needsUpdate=true
		if (lower.instanceColor) lower.instanceColor.needsUpdate=true
		if (teeth.instanceColor) teeth.instanceColor.needsUpdate=true
	}
}

/** Face projection of the rotating air-gap fundamental. The stator field
 * crosses the gap outward at each positive peak and inward at the adjacent
 * negative peak. The arrows are anchored to the 3D end face, so neither they
 * nor their penumbra show through a cover or a conductor in front of them. */
function rotatingField(parent:T.Group) {
	const strength={value:0}
	const tint={value:new T.Color()}
	const material=new T.ShaderMaterial({
		transparent:true,depthWrite:false,toneMapped:false,
		uniforms:{strength,tint,pairs:{value:POLE_PAIRS}},
		vertexShader:`
			varying vec2 face;
			void main(){
				face=position.xy;
				gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
			}`,
		fragmentShader:`
			varying vec2 face;
			uniform float strength, pairs;
			uniform vec3 tint;
			void main(){
				// Work in millimetres. Neighbouring poles have opposite signs.
				float r=length(face);
				float a=pairs*atan(face.y,face.x);
				float x=abs(atan(sin(2.*a),cos(2.*a)))*r/(2.*pairs);
				float y=(r-78.)*sign(cos(a));
				float stem=max(x-1.06,abs(y+3.1)-7.2);
				float tip=max(x-.62*(10.8-y),abs(y-7.3)-3.5);
				float arrow=min(stem,tip);
				// Pair of shorter contours following the local field curvature.
				float q=78./r;
				float side=max(abs(x-6.4*q*q*q)-.48,abs(r-78.)-8.4);
				float pen=max(.12,.55*fwidth(r));
				float core=1.-smoothstep(-pen,pen,arrow);
				float trace=1.-smoothstep(-pen,pen,side);
				float halo=exp(-.47*abs(arrow))+.58*exp(-.8*abs(side));
				float edge=smoothstep(0.,.9,arrow)*(1.-smoothstep(1.,2.,arrow));
				float alpha=clamp((core+.57*trace+.31*halo+.38*edge)*strength,0.,.98);
				vec3 color=mix(tint*.58,tint,core+.55*trace);
				color=mix(color,vec3(.005,.026,.046),edge*.79);
				gl_FragColor=vec4(color,alpha);
				#include <colorspace_fragment>
			}`,
	})
	const flux=new T.Mesh(new T.RingGeometry(59,96,96),material)
	flux.name='Stator field · fundamental only'
	flux.position.z=82
	flux.raycast=()=>{}
	flux.renderOrder=3
	parent.add(flux)
	return (phase:number, load:number, power:number) => {
		flux.visible=load>.002
		if (!flux.visible) return
		flux.rotation.z=phase/POLE_PAIRS
		tint.value.setHex(power<0 ? 0x69ffcb : 0x89efff)
		strength.value=load
	}
}

/** A short dimension mark in the plane of the exposed end face. The
 * two lines follow the actual model edges. Keep the centre transparent
 * so you can see that the steel faces never make mechanical contact. */
function gapGauge(parent:T.Group) {
	const material=new T.ShaderMaterial({
		depthWrite:false,transparent:true,toneMapped:false,
		vertexShader:`
			varying vec2 face;
			void main(){
				face=position.xy;
				gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
			}`,
		fragmentShader:`
			varying vec2 face;
			void main(){
				float r=length(face);
				float x=abs(atan(face.x,face.y))*79.;
				float w=max(.09,fwidth(r)*.62);
				float lines=max(abs(abs(r-79.)-2.)-.18,x-25.);
				float ticks=max(abs(x-24.6)-.21,abs(r-79.)-3.62);
				float d=min(lines,ticks);
				float ink=1.-smoothstep(-w,w,d);
				float fill=(1.-smoothstep(24.,25.,x))*(1.-smoothstep(1.5,2.,abs(r-79.)));
				float shadow=1.-smoothstep(.1,.67,d);
				gl_FragColor=vec4(mix(vec3(.06,.029,.01),vec3(1.,.755,.278),ink),
					min(.98,ink+.56*shadow+.17*fill));
				#include <colorspace_fragment>
			}`,
	})
	const gauge=new T.Mesh(new T.RingGeometry(74,84,64,1,pi/2-.35,.7),material)
	gauge.name='Air gap · section gauge'
	gauge.position.z=77.62
	gauge.raycast=()=>{}
	gauge.renderOrder=2
	parent.add(gauge)
	return gauge
}

export function motor(parent:T.Group) {
	const assembly=group(parent,'Permanent magnet synchronous motor',MOTOR.x,MOTOR.y,MOTOR.z)
	assembly.userData.evPart='motor'
	const {side,back,cover}=barrel(assembly)
	const colorDrive=thermalPaint(back.material,side.material,cover.material)
	const internals=group(assembly,'Section')
	const armature=rotor(internals), coils=stator(internals), rolling=bearing(internals)
	const flux=rotatingField(internals), gauge=gapGauge(internals)
	return ({motorAngle,torque,power,heat,field,cut,split,motorC=23,temperatureMap=0,measureGap=false}:DrivePose) => {
		colorDrive(motorC,temperatureMap)
		const section=Math.max(cut,smooth(split,0,.24))
		internals.visible=section>.001
		gauge.visible=measureGap&&cut>.96&&split<.01
		exposure(side,1-section)
		const drawCover=Math.max(1-cut,smooth(split,.32,.7))
		cover.position.z=473*smooth(split,0,.92)+35*cut*(1-smooth(split,0,.3))
		exposure(cover,drawCover)
		armature.position.z=335*smooth(split,.18,1)
		armature.rotation.z=motorAngle
		rolling.unit.visible=split>.04
		rolling.unit.position.z=122+393*smooth(split,.04,.97)
		rolling.cage.rotation.z=motorAngle*.41
		if (!internals.visible) return
		const phase=electricalPhase(motorAngle,torque)
		const active=field*fieldGain(torque)
		coils(phase,active,heat)
		flux(phase,active*(1-smooth(split,.03,.51)),power)
	}
}
