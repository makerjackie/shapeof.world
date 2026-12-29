import * as T from 'three'
import { AXIS } from './airway'
import { Batch, finish } from './geometry'
import { DESIGN } from './model'
import { shared, type Lighting } from './light'

// A composition study: project the two jets into separate lanes on
// the floor. Equal bolts of canvas, with the leading hems clamped down.
// Their relative lift conveys momentum, not a calibrated force sensor.
export const SHEETS = [
	{ x: 5.7, z: 1.54, share: DESIGN.fanThrust / DESIGN.thrust },
	{ x: 6.42, z: -0.765, share: DESIGN.coreThrust / DESIGN.thrust },
]
const M = 58,
	N = 28,
	length = 2.36,
	width = 1.01

const vertex = /* glsl */ `
  varying vec3 wp, normalWorld;
  varying vec2 st;
  uniform vec3 sun;
  void main(){
    wp=position;
    st=uv;
    normalWorld=normal;
    vec3 p=wp;
    #ifdef SHADOW
      p-=sun*((p.y+${AXIS})/sun.y);
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`

const fragment =
	shared +
	/* glsl */ `
  varying vec3 wp, normalWorld;
  varying vec2 st;
  void main(){
    vec3 n=normalize(normalWorld);
    if(n.y<0.)n=-n;
    float edge=min(st.y,1.-st.y);
    vec2 thread=st*vec2(760.,301.);
    float weave=.14*sin(TAU*thread.x)*sin(TAU*thread.y)*max(0.,1.-fwidth(thread.x));
    float stitch=line(edge-.021,.0024)*step(.42,fract(97.*st.x));
    float border=line(edge-.045,.009)+line(edge-.068,.004);
    float hem=line(st.x-.971,.012);
    vec3 linen=mix(vec3(.415,.358,.273),vec3(.119,.071,.042),.72*border);
    linen*=.95+weave-.32*stitch-.14*hem-.34*(1.-smoothstep(.0,.025,edge))+.086*noise(st*vec2(240.,96.));
    float ao=.32+.68*smoothstep(.015,.29,wp.y+axisY);
    float shade=.29+.71*smoothstep(-.42,.57,dot(n,sun));
    float edgeLight=smoothstep(.02,.33,wp.y+axisY);
    float relief=1.+.143*noise(st*vec2(75.,333.))+.09*noise(st*vec2(30.,80.));
    vec3 color=linen*relief*(vec3(.22,.224,.275)+keyColor*(shade*.091+sat(dot(n,sun))*.55))*ao;
    color+=edgeLight*vec3(.042,.025,.009)*(1.-abs(dot(n,normalize(cameraPosition-wp))));
    gl_FragColor=vec4(film(color)+grain(),smoothstep(.17,.92,air));
  }
`

// The cloth is the only object casting a moving shadow on the floor.
// Project it along the door light instead of redrawing the engine map.
const shadowFragment =
	shared +
	/* glsl */ `
  varying vec3 wp, normalWorld;
  varying vec2 st;
  void main(){
    float h=wp.y+axisY;
    vec3 p=wp-sun*h/sun.y;
    float direct=door(p)*sunlight(p,vec3(0.,1.,0.),1.9);
    vec2 d=min(st,1.-st)*vec2(2.36,1.);
    float rim=smoothstep(.0,.012+.051*h,min(d.x,d.y));
    gl_FragColor=vec4(.082,.076,.065,rim*direct*air*(.48-.18*h));
  }
`

export function wake(lights: Lighting, fixtures: T.ShaderMaterial) {
	const group = new T.Group()
	const bed = new Batch()
	const steel = finish('#54524e', 0.37, 0.8),
		metal = finish('#bcbab4', 0.265, 0.82)
	const fabric = new T.ShaderMaterial({
		uniforms: lights,
		vertexShader: vertex,
		fragmentShader: fragment,
		side: T.DoubleSide,
		transparent: true,
	})
	fabric.forceSinglePass = true
	const shadow = new T.ShaderMaterial({
		uniforms: lights,
		defines: { SHADOW: 1 },
		vertexShader: vertex,
		fragmentShader: shadowFragment,
		transparent: true,
		depthWrite: false,
		side: T.DoubleSide,
	})
	shadow.forceSinglePass = true
	const meshes = SHEETS.map(({ x, z }) => {
		bed.block([x, -AXIS + 0.024, z], [0.09, 0.048, 1.125], steel, 0.01)
		for (const s of [-1, 1]) {
			const zz = z + s * 0.521
			bed.rod([x, -AXIS + 0.047, zz], [x, -AXIS + 0.069, zz], 0.024, metal, 6)
		}
		const plane = new T.PlaneGeometry(1, 1, M, N)
		for (const attr of [plane.attributes.position, plane.attributes.normal]) {
			if (attr instanceof T.BufferAttribute) attr.setUsage(T.DynamicDrawUsage)
		}
		const mesh = new T.Mesh(plane, fabric)
		const shade = new T.Mesh(plane, shadow)
		shade.frustumCulled = mesh.frustumCulled = false
		shade.renderOrder = -1
		group.add(mesh, shade)
		return plane
	})
	group.add(new T.Mesh(bed.geometry(), fixtures))
	function update(time: number, t: number) {
		group.visible = t > 0.001
		if (!group.visible) return
		group.position.y = (t - 1) * 0.09
		for (let k = 0; k < 2; k++) {
			const { x, z, share } = SHEETS[k]
			const plane = meshes[k],
				positions = plane.attributes.position
			const load = share * t
			for (let j = 0; j <= N; j++) {
				const v = j / N - 0.5,
					phase = time * (1.9 + share * 3.04) + 1.6 * k
				let xp = x,
					height = 0.021
				for (let i = 0; i <= M; i++) {
					const u = i / M
					// Integrate the angle, so raising a fold does not stretch the cloth.
					const ripple = Math.sin(u * 12.4 - phase + v * 0.76) + 0.26 * Math.sin(25 * u - 1.67 * phase - 2 * v)
					const tilt =
						load * (0.47 * (1 - Math.exp(-u * 10)) + 0.65 * u * ripple + 0.17 * Math.sin(v * 7.8 - 6.8 * u + phase))
					if (i > 0) {
						xp += (length / M) * Math.cos(tilt)
						height += (length / M) * Math.sin(tilt)
					}
					const fold = u * (0.027 + 0.046 * load) * Math.sin(21.4 * v + phase * 0.71 + 4 * u + 2.1 * v * v)
					const windward = height + fold + u * 0.018 * Math.cos(v * 32 - 2 * phase + 3 * u)
					positions.setXYZ(
						j * (M + 1) + i,
						xp,
						-AXIS + Math.max(0.016, windward),
						z + v * width + load * u * 0.08 * Math.sin(phase - u * 5),
					)
				}
			}
			positions.needsUpdate = true
			plane.computeVertexNormals()
		}
	}
	return { group, update }
}
