import * as T from 'three'

// Three windows of the photographic studio, expressed in metres so their
// reflections travel across the panels with the observer. In addition to
// the rough environment lobe, the top coat sees their sharper edges.
const strip = `
float strip(vec2 q,vec2 size,float softness) {
	vec2 r = abs(q) - size;
	float w = max(softness, .65 * fwidth(max(r.x, r.y)));
	return 1. - smoothstep(-w,w,max(r.x,r.y));
}
float studioRay(vec3 p, vec3 R) {
	vec3 top = p + (3.9-p.y) * R/max(.025,R.y);
	vec3 side = p + (4.3-p.z) * R/max(.025,R.z);
	vec3 back = p + (-4.6-p.z) * R/min(-.025,R.z);
	float softbox = strip(top.xz - vec2(-.25,-1.13),vec2(4.2,.155),.14);
	float bounce = strip(side.xy - vec2(-.72,2.86),vec2(4.65,.137),.19);
	float rim = strip(back.xy - vec2(-.43,2.04),vec2(3.8,.076),.132);
	float waist = strip(side.xy - vec2(-1.,.34),vec2(4.4,.1),.145);
	return softbox * 1.85 + bounce * 3.0 + rim * 1.47 + waist * 1.4;
}
`
function coated(color: string, glass = false) {
	const material = new T.MeshPhysicalMaterial({
		color,
		metalness: glass ? 0.13 : 0.61,
		roughness: glass ? 0.106 : 0.324,
		side: T.DoubleSide,
		clearcoat: 1,
		clearcoatRoughness: glass ? 0.084 : 0.125,
		...(glass ? { transparent: true, opacity: 0.58, depthWrite: false } : {}),
	})
	material.forceSinglePass = true
	material.customProgramCacheKey = () => (glass ? 'coupe-windscreen' : 'coupe-basecoat')
	material.onBeforeCompile = (shader) => {
		const varying = 'varying vec3 panelPosition;\n'
		shader.vertexShader =
			varying + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanelPosition = position;')
		shader.fragmentShader =
			varying +
			strip +
			shader.fragmentShader
				.replace(
					'#include <roughnessmap_fragment>',
					`
				#include <roughnessmap_fragment>
				${
					glass
						? ''
						: `
				// Micron-scale inclusions resolve into a satin lobe at a distance.
				vec3 flake = fract(floor(panelPosition*1250.) * vec3(.1031,.1030,.0973));
				flake += dot(flake,flake.yzx+33.33);
				float micro = (fract((flake.x+flake.y)*flake.z)-.5) *
					(1.-smoothstep(.0005,.0035,length(fwidth(panelPosition))));
				roughnessFactor += .094 * micro;
				diffuseColor.rgb *= 1. + .17*micro;`
				}
			`,
				)
				.replace(
					'#include <lights_fragment_maps>',
					`
				#include <lights_fragment_maps>
				#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
					radiance *= ${glass ? '.71' : '.43'};
					#ifdef USE_CLEARCOAT
						clearcoatRadiance *= ${glass ? '.44' : '.139'};
					#endif
				#endif
			`,
				)
				.replace(
					'#include <opaque_fragment>',
					`
				vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
				float VdotN = clamp(dot(normalize(vViewPosition),normal),0.,1.);
				vec3 p = cameraPosition - inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition);
				float fresnel = .038 + .962*pow(1.-VdotN,5.);
				float band = studioRay(p,r);
				${
					glass
						? `diffuseColor.a = min(.91, .695 + .31*fresnel+.058*band);
				outgoingLight += vec3(.93,.964,1.) * min(.37,band * fresnel*.61);`
						: `float sky = smoothstep(-.51,.58,r.y);
				// Roll off the broad overhead source without flattening the
				// narrow light reflected in the varnish on top of it.
				float excess = max(0., outgoingLight.r-.437);
				outgoingLight *= 1./(1.+.74*excess*excess/(.119+excess));
				float flag = smoothstep(-.22,.12,r.y)*(1.-smoothstep(.12,.45,r.y));
				outgoingLight *= vec3(1.,.97,.985)*(.54 + .737*sky - .46*flag);
				outgoingLight += vec3(.159,.003,.005)*smoothstep(.02,.74,r.y)*(1.-fresnel);
				outgoingLight += vec3(1.,.976,.937) * min(.57,band * fresnel*1.13); `
				}
				#include <opaque_fragment>
			`,
				)
	}
	return material
}

type Finish = [color: string, metalness: number, roughness: number, emission?: number]
const finishes: Record<string, Finish> = {
	Jamb: ['#711717', 0.48, 0.38],
	Seal: ['#141314', 0.04, 0.72],
	Carbon: ['#25262a', 0.54, 0.35],
	Grille: ['#25272b', 0.48, 0.446],
	Cavity: ['#07070a', 0.03, 0.78],
	Liner: ['#111114', 0.02, 0.99],
	Graphite: ['#302e30', 0.48, 0.39],
	Chrome: ['#dfe1e3', 0.98, 0.116],
	Trim: ['#b6b2a7', 0.91, 0.249],
	Mirror: ['#d5e4e5', 0.98, 0.065],
	Projector: ['#364357', 0.68, 0.061],
	Led: ['#fff7df', 0.23, 0.18, 1.1],
	Tail: ['#a81c12', 0.48, 0.25],
	RedLed: ['#fa1a0c', 0.41, 0.195, 1.42],
	Tyre: ['#303033', 0.083, 0.615],
	Tread: ['#1c1c1e', 0.067, 0.763],
	Rubber: ['#0e0e10', 0.024, 0.824],
	Rim: ['#414348', 0.885, 0.278],
	Machined: ['#b9b5b3', 0.92, 0.238],
	Rotor: ['#9a9792', 0.83, 0.356],
	Caliper: ['#d9230b', 0.355, 0.262],
	Zinc: ['#b1b4b7', 0.69, 0.365],
	Stamp: ['#797d82', 0.65, 0.39],
	Panel: ['#28262a', 0.067, 0.61],
	Leather: ['#3a3230', 0.03, 0.54],
	Hide: ['#855338', 0.04, 0.64],
	Piping: ['#b58962', 0.01, 0.56],
	Iron: ['#48494d', 0.73, 0.42],
	Aluminium: ['#adafaf', 0.72, 0.364],
	Bright: ['#d7d8d9', 0.9, 0.25],
	Spring: ['#a32b16', 0.56, 0.295],
	Damper: ['#524d49', 0.68, 0.34],
	Shaft: ['#77787a', 0.81, 0.313],
	Braid: ['#292628', 0.07, 0.66],
	Copper: ['#a26a42', 0.64, 0.324],
}

export function coupeFinish(name: string): T.MeshStandardMaterial {
	if (name === 'Paint') return coated('#a90812')
	if (name === 'Glass') return coated('#182328', true)
	if (name === 'Cover' || name === 'Smoke') {
		const tail = name === 'Smoke'
		const lens = new T.MeshStandardMaterial({
			color: tail ? '#68040a' : '#7c969e',
			roughness: 0.067,
			metalness: 0.45,
			transparent: true,
			opacity: tail ? 0.395 : 0.214,
			depthWrite: false,
			side: T.DoubleSide,
		})
		lens.forceSinglePass = true
		return lens
	}
	const [color, metalness, roughness, glow] = finishes[name]
	const m = new T.MeshStandardMaterial({
		color,
		metalness,
		roughness,
		side: T.DoubleSide,
		...(glow ? { emissive: color, emissiveIntensity: glow } : {}),
	})
	if (name === 'Tyre' || name === 'Rotor' || name === 'Tread') turnedSurface(m, name)
	return m
}

// Rotor scoring and the tiny ribs on a tyre are too fine to tessellate.
// Keep both in local radial coordinates so they stay registered in a close-up.
function turnedSurface(m: T.MeshStandardMaterial, finish: 'Rotor' | 'Tyre' | 'Tread') {
	m.customProgramCacheKey = () => 'coupe-' + finish
	m.onBeforeCompile = (shader) => {
		const varying = 'varying vec3 turned;\n'
		shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nturned = position;')
		shader.fragmentShader =
			varying +
			shader.fragmentShader.replace(
				'#include <roughnessmap_fragment>',
				`
			#include <roughnessmap_fragment>
			float r = length(turned.xy);
			float turn = atan(turned.y,turned.x)*.159154943;
			float edge = max(fwidth(r),.0001);
			${
				finish === 'Tread'
					? `
				// The four circumferential channels are turned geometry. Cut
				// finer chevrons across the lands on the same 60-block pitch
				// as the shoulder mould, blending the grooves out at distance.
				float z = abs(turned.z);
				float surface = smoothstep(.376,.383,r);
				float ribs = 1. - smoothstep(.017,.022,z);
				float along = turn*60. - sign(turned.z)*.27 - 1.63*(1.-smoothstep(.0,.112,z));
				along = mix(along,turn*60.-turned.z*25.+.14,ribs);
				float groove = abs(fract(along+.5)-.5);
				float blur = min(.48,22.*length(fwidth(turned)));
				float width = .052 + .017*smoothstep(.033,.08,z);
				float cut = (1.-smoothstep(width-blur,width+blur,groove))*surface;
				float lip = (1.-smoothstep(.0,.056+blur,abs(groove-width)))*surface;
				diffuseColor.rgb *= (.47+.53*surface)*(1.-.69*cut+.18*lip);
				roughnessFactor += .12*cut-.19*lip;
			`
					: finish === 'Rotor'
						? `
				float ground = sin(r*3493.)*.6 + sin(r*7216.)*.33;
				float away = 1.-smoothstep(.0003,.0021,edge);
				// The face, like the close-up rotor, has 14 annular scores.
				float gap = (abs(turned.z+.031)>.007 ? .082 : .072)/15.;
				float ring = (r-.078)/gap;
				float score = 1.-smoothstep(.00014-edge,.00033+edge,abs(fract(ring+.5)-.5)*gap);
				score *= smoothstep(.5,1.,ring)*(1.-smoothstep(14.,14.5,ring));
				float swept = smoothstep(.099,.106,r)*(1.-smoothstep(13.55,14.35,ring));
				diffuseColor.rgb *= (1.-.25*score*away)*(1.+.15*ground*away) *
					(.72+.31*swept+.085*cos(12.56637*turn));
				roughnessFactor += .14*ground*away+.082*score-.067*swept;
			`
						: `
				float tool = (1.-smoothstep(.0001,.0028,edge));
				float band = smoothstep(.308,.311,r)*(1.-smoothstep(.342,.347,r));
				float p = turn*366.+r*48.;
				float rib = .5+.5*sin(6.2831853*p);
				float ring = abs(r-.318);
				float rim = smoothstep(.0005,.0016,abs(ring-.0116));
				float arc = smoothstep(.04,.17,abs(fract(turn*4.+.283)-.5));
				float grain = fract(sin(dot(floor(turned*1444.),vec3(91.13,42.35,16.54)))*2318.);
				float relief = mix(1.,.594+.38*rib,band*arc*tool);
				float z = abs(turned.z);
				float phase = turn*60. - sign(turned.z)*.27 - 1.63*(1.-smoothstep(.0,.112,z));
				float blur = min(.48,23.*length(fwidth(turned)));
				float groove = abs(fract(phase+.5)-.5);
				float cut = (1.-smoothstep(.045-blur,.045+blur,groove))*smoothstep(.353,.359,r);
				diffuseColor.rgb *= (.73+.27*rim) * relief * (.96+.21*tool*(grain-.5)) * (1.-.81*cut);
				roughnessFactor += .19*cut;
				roughnessFactor += .10*tool*(grain-.5)+.12*band*arc*tool*rib;
			`
			}
		`,
			)
	}
}
