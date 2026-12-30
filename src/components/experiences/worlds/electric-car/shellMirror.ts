import {Mesh, ShaderMaterial} from 'three'
import {Skin, tau, type XYZ} from './shellMesh'
import { mirrorFoot } from './section-profile'

/** Approximate the reflection in the cabin mirror with analytic headrests and a window aperture.
 * View direction is transformed into the car's coordinates. No second camera pass is needed.
 */
export function interiorMirror(trim: Skin, metal: Skin, led: Skin) {
	trim.patch(0x161b20,8,8,(u,v) => {
		const [x,y] = mirrorFoot[Math.round(v*8)]
		return [x,y-.009,(u-.5)*(.096+.079*v)]
	})
	trim.tube(0x172127,.014,8,t => [-.566 - t*.055,1.325-.047*t,t*.035],8)
	const p = (z: number, y: number, thick: number): XYZ =>
		[-.601-.339*z+.098*y-thick,1.257+y,z+.035]
	const pow = (x: number) => Math.sign(x)*Math.abs(x)**.33
	const edge = (t: number, r: number, d: number) => p(.123*pow(Math.cos(t*tau))*r,.036*pow(Math.sin(t*tau))*r,d)
	trim.patch(0x121518,40,4,(u,v) => edge(u,1-.136*v*v,.024*v),true)
	trim.patch(0x1c2229,40,4,(u,v) => edge(u,.864*v,.024+.008*(1-v)),true)
	trim.patch(0x121518,40,2,(u,v) => edge(u,v,.0006),true)
	metal.patch(0x555f66,40,1,(u,v) => edge(u,.993+v*.006,.003*v),true)
	led.patch(0x7caeda,10,1,(u,v) => p(.08+.0013*v*Math.cos(u*tau),-.032+.0013*v*Math.sin(u*tau),-.001))
	const film = new Skin()
	film.patch(0xffffff,40,5,(u,v) => {
		const z = (.5-u)*.23
		const h = .031 * Math.pow(Math.max(0,1-Math.abs(z/.115)**6),1/6)
		return p(z,h*(v*2-1),-.0005)
	})
	const lens = new Mesh(film.geometry(),new ShaderMaterial({
		clipping:true,
		vertexShader:`
			#include <clipping_planes_pars_vertex>
			varying vec3 origin, eye;
			void main() {
				vec4 mvPosition = modelViewMatrix * vec4(position,1.);
				origin = position;
				eye = (vec4(-mvPosition.xyz,0.) * modelViewMatrix).xyz;
				gl_Position = projectionMatrix * mvPosition;
				#include <clipping_planes_vertex>
			}`,
		fragmentShader:`
			#include <clipping_planes_pars_fragment>
			varying vec3 origin, eye;
			float block(vec2 p, vec2 a, float radius) {
				vec2 d = abs(p)-a+radius;
				return 1.-smoothstep(radius-.006,radius+.006,length(max(d,0.)));
			}
			void main() {
				#include <clipping_planes_fragment>
				vec3 reflected = reflect(-normalize(eye),normalize(vec3(1.,-.098,.339)));
				vec2 ray = reflected.zy/max(reflected.x,.09);
				vec2 glass = origin.zy + ray*(1.66-origin.x);
				vec2 head = origin.zy + ray*(1.08-origin.x);
				float aperture = block(glass-vec2(0.,1.186),vec2(.57,.186),.082);
				float hills = .026 + .009*sin(25.*ray.x)+.006*cos(52.*ray.x)+.004*sin(181.*ray.x)+.002*cos(251.*ray.x);
				vec3 sky = mix(vec3(.29,.41,.52),vec3(.81,.78,.67),smoothstep(hills-.004,hills+.004,ray.y));
				vec3 road = vec3(.125,.175,.203)+.139*smoothstep(-.15,0.,ray.y);
				road += .21*(1.-smoothstep(.001,.004,abs(abs(ray.x) + 1.65*ray.y)));
				vec3 c = mix(vec3(.066,.094,.113),mix(road,sky,smoothstep(-.009,.009,ray.y)),aperture);
				float rests = max(block(vec2(abs(head.x)-.478,head.y-1.184),vec2(.117,.086),.045),
					block(head-vec2(0.,1.14),vec2(.113,.077),.038));
				c = mix(c,vec3(.143,.12,.112)+max(0.,head.y-1.11),max(rests,1.-smoothstep(1.024,1.046,head.y)));
				gl_FragColor = vec4(c * vec3(.88,.986,1.) + .026,1.);
			}`,
	}))
	lens.name = 'interior mirror'
	lens.userData.evPart = 'front'
	return lens
}
