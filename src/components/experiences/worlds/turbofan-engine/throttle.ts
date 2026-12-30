import * as T from 'three'
import { portrait, type Pose } from './framing'
import { Batch, finish } from './geometry'
import { shared, type Lighting } from './light'
import { detailed } from './macro'
import { mix, smooth } from './model'

export function leverPath(w: number, h: number) {
	const mobile = portrait(w, h),
		low = h <= 510 && !mobile
	const down = mobile ? Math.min(0.78 * h, h - 133) : Math.min(0.707 * h, h - 99)
	const travel = Math.min(mobile ? w * 0.261 : w * 0.145, h * (mobile ? 0.12 : low ? 0.2 : 0.184))
	return {
		x: w * (mobile ? 0.198 : low ? 0.196 : 0.226),
		up: down - travel,
		down,
		width: Math.min(mobile ? w * 0.242 : w * 0.108, h * (mobile ? 0.127 : low ? 0.19 : 0.164)),
	}
}

const leverShader = /* glsl */ `
 void main(){
 vec3 n=facing(),v=normalize(cameraPosition-wp);
 vec3 scratch=noise3((wp.xy+wp.z*.25)*vec2(871.,3386.));
 float worn=1.+.114*scratch.y+.1*scratch.z;
 vec3 c=alloy(n,v,tint.rgb*worn,tint.a+.071*scratch.r,surf.x,surf.z);
 c+=tint.rgb*vec3(.61,.44,.26)*sat(-dot(n,sun))*.72;
 c+=vec3(.06,.049,.04)*pow(1.-sat(dot(n,v)),3.);
 gl_FragColor=vec4(film(c)+grain(),1.);
 }
`

// A lever in the foreground, projected from the same perspective camera
// as the hangar. Geometry and the hit area share both detent positions.
function quadrant(lights: Lighting) {
	const housing = new Batch(),
		handle = new Batch()
	const black = finish('#242422', 0.42, 0.34)
	const rail = finish('#5d5952', 0.39, 0.62)
	const iron = finish('#c6c1b6', 0.273, 0.86)
	const boot = finish('#0d0c0b', 0.72, 0.04)
	const gold = finish('#ffb329', 0.3, 0.31)
	// Extend the test stand out of the lower edge of the picture.
	housing.block([0, -2.12, -0.51], [0.498, 3.77, 0.34], rail, 0.047)
	housing.block([0, -2.12, -0.324], [0.368, 3.63, 0.064], black, 0.02)
	housing.block([0, -1.005, -0.212], [0.731, 0.186, 0.363], rail, 0.042)
	housing.block([0, -1.067, -0.194], [0.762, 0.045, 0.391], black, 0.014)
	housing.block([0, 0, -0.26], [0.753, 2.08, 0.21], black, 0.112)
	housing.block([0, 0, -0.157], [0.668, 1.98, 0.072], rail, 0.067)
	housing.block([0, 0, -0.11], [0.461, 1.887, 0.054], black, 0.058)
	housing.block([0, 0, -0.079], [0.184, 1.79, 0.026], boot, 0.041)
	for (const side of [-1, 1]) {
		const x = 0.291 * side
		for (const end of [-0.905, 0.905]) {
			housing.rod([x, end, -0.127], [x, end, -0.094], 0.03, iron, 12)
			housing.rod([x, end, -0.094], [x, end, -0.09], 0.017, boot, 6)
		}
		for (let i = 0; i <= 12; i++) {
			const length = i % 3 === 0 ? 0.085 : 0.033
			housing.block(
				[side * (0.14 + length * 0.5), (i - 6) * 0.124, -0.077],
				[length, 0.012, 0.011],
				i === 12 || i === 0 ? gold : iron,
				0.002,
			)
		}
		housing.rod([side * 0.098, -0.855, -0.075], [side * 0.098, 0.855, -0.075], 0.011, iron, 12)
	}
	handle.block([0, -0.062, -0.023], [0.114, 0.268, 0.235], iron, 0.019)
	handle.block([0, -0.107, 0.018], [0.272, 0.223, 0.078], black, 0.034)
	handle.lathe(
		[
			[-0.497, 0.009],
			[-0.497, 0.113],
			[-0.486, 0.139],
			[-0.46, 0.154],
			[-0.389, 0.157],
			[-0.372, 0.14],
			[0.372, 0.14],
			[0.389, 0.157],
			[0.46, 0.154],
			[0.486, 0.139],
			[0.497, 0.113],
			[0.497, 0.009],
		],
		gold,
		48,
	)
	for (let i = -13; i <= 13; i++) handle.band(0.024 * i, 0.133, 0.019, 0.021, black, 36)
	handle.band(0, 0.133, 0.116, 0.029, gold, 40)
	for (const sign of [-1, 1]) {
		handle.band(0.36 * sign, 0.137, 0.018, 0.021, iron, 40)
		handle.rod([sign * 0.494, 0, 0], [sign * 0.508, 0, 0], 0.096, rail, 28)
		handle.rod([sign * 0.508, 0, 0], [sign * 0.513, 0, 0], 0.046, iron, 6)
	}
	const material = detailed(lights, leverShader)
	const group = new T.Group(),
		knob = new T.Mesh(handle.geometry(), material),
		slot = new T.Mesh(housing.geometry(), material)
	group.add(slot, knob)
	function update(camera: T.PerspectiveCamera, p: Pose, u: number, w: number, h: number) {
		const { width, up, down, x } = leverPath(w, h)
		const d = 0.86,
			scale = d / p.lens
		const y = (up + down) * 0.5 + (1 - smooth((p.throttle - 0.44) / 0.556)) * h * 0.58
		group.position.set((x - p.centerX * w) * scale, (p.centerY * h - y) * scale, -d).applyMatrix4(camera.matrixWorld)
		group.quaternion.copy(camera.quaternion)
		group.rotateY(0.209)
		group.rotateX(-0.124)
		group.scale.setScalar(width * scale)
		slot.scale.y = (down - up) / width / 1.49
		knob.position.y = ((u - 0.5) * (down - up)) / width
	}
	return { group, update }
}

const curtainVertex = /*glsl*/ `
 uniform float air,clockTime;
 uniform vec3 rail;
 varying vec3 wp;
 varying vec2 st;
 void main(){
 float t=clockTime;
 float u=uv.x,s=1.-uv.y;
 st=vec2(u,s);
 float a=u*30.+sin(s*4.+t*1.6)*s*air;
 float pull=air*s*s;
 float flutter=sin(7.*u+8.*s-6.*t)*.62+.44*sin(19.*u+5.*s-9.*t);
 float pleat=(sin(a)+.28*sin(a*2.))*(.104+.079*s);
 vec3 p=vec3(-2.07+pleat+.62*pull+.171*flutter*pull,
    3.71-s*5.798+(.64+1.48*u)*pull+.35*pull*flutter+.049*sin(a*2.),
    -3.562+1.538*u+pull*(1.236+.184*flutter));
 wp=(modelMatrix*vec4(p,1.)).xyz;
 vec4 clip=projectionMatrix*viewMatrix*vec4(wp,1.);
 // Keep the hanging end on the far side of the text. Release the
 // constraint smoothly below it so the free hem can still swing in.
 vec2 screen=.5+vec2(.5,-.5)*clip.xy/max(.01,clip.w);
 float d=rail.z*(rail.x-screen.x);
 float bend=.5*(d+sqrt(d*d+.0009))*(1.-smoothstep(rail.y+.035,rail.y+.31,screen.y));
 float dx=2.*rail.z*bend*clip.w;
 wp+=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x)*dx/projectionMatrix[0][0];
 clip.x+=dx;
 gl_Position=clip;
 }
`

const drape =
	shared +
	/* glsl */ `
 varying vec3 wp;
 varying vec2 st;
 void main(){
 vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
 vec3 weave=noise3(st*vec2(390.,1444.));
 float edge=min(st.x,1.-st.x);
 float fold=line(edge-.022,.012)+line(st.y-.985,.008)+line(st.x-.585,.006);
 float stitch=line(edge-.034,.0023)*step(.42,fract(st.y*156.));
 vec3 canvas=mix(vec3(.31,.25,.179),vec3(.172,.105,.068),sat(fold+stitch));
 float key=sat(dot(n,sun));
 vec3 light=canvas*(.144+key*keyColor*.686)*(1.+.29*weave.y+.12*weave.z);
 light*=.64+.36*smoothstep(.0,.09,edge);
 gl_FragColor=vec4(film(light)+grain(),1.);
 }
`

export function throttle(lights: Lighting) {
	const lever = quadrant(lights)
	const title = new T.Vector2(),
		rail = new T.Vector3()
	const canvas = new T.Mesh(
		new T.PlaneGeometry(1, 1, 74, 38),
		new T.ShaderMaterial({
			uniforms: { ...lights, rail: { value: rail } },
			side: T.DoubleSide,
			vertexShader: curtainVertex,
			fragmentShader: drape,
		}),
	)
	canvas.frustumCulled = false
	const group = new T.Group()
	group.add(canvas, lever.group)
	function update(camera: T.PerspectiveCamera, p: Pose, value: number, w: number, h: number) {
		group.visible = p.throttle > 0.31
		if (!group.visible) return
		const mobile = portrait(w, h)
		rail.set(mobile ? -0.017 : (title.x + Math.max(18, w * 0.023)) / w, (title.y + 12) / h, mobile ? -1 : 1)
		canvas.position.z = mix(-6, mobile ? 0.728 : 0, smooth((p.throttle - 0.31) / 0.67))
		lever.update(camera, p, value, w, h)
	}
	return { group, title, update }
}
