import * as T from 'three'
import { fanPoint } from './blades'
import { exposure, turnsPerExposure } from './exposure'
import { TAU } from './geometry'
import { shared, type Lighting } from './light'
import { clamp, ROWS } from './model'

// Project the same swept and twisted loft as the stationary blades onto
// the plane of the intake. Widths are fractions of one blade spacing.
// The neighbouring blade hides anything beyond the first full pitch.
export function fanBands(span: number) {
	const front = fanPoint(span, 0, 1)
	const pitch = TAU / ROWS.fanBlades
	const lead = Math.atan2(front[2], front[1]) / pitch
	const fraction = (u: number) => {
		const p = fanPoint(span, u, 1)
		return clamp(Math.atan2(p[2], p[1]) / pitch - lead)
	}
	const seam = 0.058 + 0.024 * span + 0.012 * Math.exp(-(((span - 0.086) / 0.22) ** 2))
	return {
		x: front[0],
		r: Math.hypot(front[1], front[2]),
		lead,
		cap: fraction(seam),
		face: fraction(0.31),
		solid: fraction(1),
	}
}

export function shutter(lights: Lighting) {
	const rows = 48,
		steps = 128
	const ring = new T.PlaneGeometry(1, 1, steps, rows)
	ring.deleteAttribute('normal')
	ring.deleteAttribute('uv')
	const position = ring.getAttribute('position')
	const bands = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
	for (let j = 0; j <= rows; j++) {
		const { x, r, lead, cap, face, solid } = fanBands(j / rows)
		for (let k = 0; k <= steps; k++) {
			const theta = (k / steps) * TAU,
				i = j * (steps + 1) + k
			position.setXYZ(i, x - 0.024, r * Math.cos(theta), r * Math.sin(theta))
			bands.setXYZW(i, lead, cap, face, solid)
		}
	}
	ring.setAttribute('bands', bands)
	const material = new T.ShaderMaterial({
		uniforms: { ...lights, opacity: { value: 0 }, angle: { value: 0 } },
		side: T.DoubleSide,
		transparent: true,
		forceSinglePass: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
 attribute vec4 bands;
 varying vec2 p;
 varying vec4 profile;
 void main(){
   p=position.yz;
   profile=bands;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
 `,
		fragmentShader:
			shared +
			exposure +
			/* glsl */ `
 varying vec2 p;
 varying vec4 profile;
 uniform float opacity,angle;
 void main(){
   float r=length(p);
   vec2 dir=p/r;
   float phase=(atan(p.y,p.x)-angle)*${ROWS.fanBlades / TAU}-profile.x;
   vec3 f=swept(phase,profile.yzw,air*${turnsPerExposure * ROWS.fanBlades});
   // The window and the hangar don't rotate with the blades.
   float window=sat(dot(dir,vec2(.801,-.599)));
   float sky=.5+.5*dir.x;
   float occ=(.23+.77*smoothstep(.45,.95,r))*(1.-.68*smoothstep(1.32,1.64,r));
   vec3 titanium=vec3(.133,.147,.162)*(.49+.32*sky)
      +vec3(.261,.242,.211)*window*window*bell((r-1.14)/.273)
      +vec3(.087,.068,.047)*(.2+.8*sky)*bell((r-1.542)/.046);
   vec3 carbon=vec3(.023,.026,.033)*(.54+.24*sky+.27*window);
   vec3 c=titanium*f.x+carbon*(f.y-f.x)+vec3(.005,.005,.006)*(f.z-f.y);
   gl_FragColor=vec4(film(c*occ/max(f.z,.001))+grain(),opacity*f.z);
 }
 `,
	})
	return new T.Mesh(ring, material)
}
