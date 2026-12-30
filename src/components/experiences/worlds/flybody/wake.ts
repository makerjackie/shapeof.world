import * as T from 'three'
import { clamp, ease, mix, wingAngles } from './model'

const x = new T.Vector3(1, 0, 0),
	y = new T.Vector3(0, 1, 0),
	z = new T.Vector3(0, 0, 1)
export const reversal = 0.548
// At this playback rate the renderer switches to a full-beat exposure.
export const EXPOSURE_HZ = 15

export function stroke(phase: number, deploy = 1, resting = 0, spread = 0, fold = 0) {
	const beat = wingAngles(phase)
	const q = new T.Quaternion().setFromAxisAngle(z, mix(resting, 0.785, deploy))
	q.multiply(new T.Quaternion().setFromAxisAngle(y, mix(spread, beat.sweep, deploy)))
	q.multiply(new T.Quaternion().setFromAxisAngle(x, -beat.deviation * deploy))
	// The mesh chord points aft. The paper's zero is leading edge up.
	q.multiply(new T.Quaternion().setFromAxisAngle(z, mix(fold, beat.rotation - Math.PI / 2, deploy)))
	return q
}

// Find points on the actual cambered edge, ordered from tip back to hinge.
// At each span station the furthest point aft is the trailing edge.
export function trailingEdge(membrane: T.BufferAttribute | T.InterleavedBufferAttribute, hinge: T.Vector3) {
	const p = new T.Vector3()
	const samples = Array.from({ length: 18 }, () => new T.Vector3(-Infinity, 0, 0))
	let span = 0
	for (let i = 0; i < membrane.count; i++) span = Math.max(span, membrane.getZ(i) - hinge.z)
	for (let i = 0; i < membrane.count; i++) {
		p.fromBufferAttribute(membrane, i).sub(hinge)
		const station = Math.min(samples.length - 1, Math.floor((p.z / span) * samples.length))
		const sample = samples[station]
		if (sample && sample.x < p.x) sample.copy(p)
	}
	return samples.reverse().filter((v) => Number.isFinite(v.x))
}

const sweepSamples = 112
const arc = 48
const bridge = 7
const history = 3

// The symmetric cubic weights have zero slope at the centre and at the
// cutoff. Precompute both falloffs once for all three circulating rings.
function falloff(radius: number) {
	return Array.from({ length: radius }, (_, d) => ease(radius, 0, d))
}
const kernel = falloff(11)
const shoulder = falloff(17)

/** Each downstroke draws two halves of one loop. The free end is carried
 * by the moving tip and the adjacent trailing edge until ventral reversal.
 * The measured paths are in body space. The lobes, drift and fading after
 * release are a visual explanation of the wake, not a computed flow field. */
export function makeWake(hinge: T.Vector3, tip: T.Vector3, edge: T.Vector3[]) {
	const samples = bridge + arc + edge.length + 1
	const count = 2 * (sweepSamples + 1) + history * samples * 2
	const position = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage)
	const tangent = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage)
	const info = new T.BufferAttribute(new Float32Array(count * 8), 4).setUsage(T.DynamicDrawUsage)
	const indices: number[] = []
	function join(i: number) {
		const k = i * 2
		indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
	}
	// An integrated, translucent exposure replaces the wings at high speed.
	for (const sign of [1, -1]) {
		const start = sign === 1 ? 0 : sweepSamples + 1
		for (let j = 0; j <= sweepSamples; j++) {
			const i = start + j
			const p = tip.clone().applyQuaternion(stroke(j / sweepSamples))
			for (const k of [0, 1]) {
				const v = p.clone().multiplyScalar(k ? 1 : 0.038).add(hinge)
				position.setXYZ(i * 2 + k, v.x, v.y, sign * v.z)
				info.setXYZW(i * 2 + k, k * 2 - 1, j / sweepSamples, -1, 1)
			}
			if (j) join(i)
		}
	}
	const ringStart = 2 * (sweepSamples + 1)
	const ringSize = samples * 2
	for (let beat = 0; beat < history; beat++) {
		const start = ringStart + beat * ringSize
		for (let i = 1; i < ringSize; i++) join(start + i)
		const a = start * 2,
			b = a + ringSize * 2 - 2
		indices.push(b, b + 1, a, a, b + 1, a + 1)
	}
	const g = new T.BufferGeometry()
	g.setIndex(indices)
	g.setAttribute('position', position)
	g.setAttribute('direction', tangent)
	g.setAttribute('info', info)
	const emitted = Array.from({ length: history }, () => new T.Quaternion())
	const counterTurn = emitted.map((q) => q.clone())
	const uniforms = {
		strength: { value: 0 },
		blur: { value: 0 },
		pixels: { value: new T.Vector2(1, 1) },
	}
	const material = new T.ShaderMaterial({
		uniforms,
		transparent: true,
		depthWrite: false,
		side: T.DoubleSide,
		forceSinglePass: true,
		vertexShader: /* glsl */ `
   attribute vec4 info;
   attribute vec3 direction;
   uniform float strength, blur;
   uniform vec2 pixels;
   varying float across, alpha, exposure;
   varying vec3 colour;
   void main() {
     vec4 q = projectionMatrix*modelViewMatrix*vec4(position,1.);
     across=info.x;
     exposure=step(info.z,-.5);
     if (exposure>.5) {
       float angle=info.y*6.283185;
       alpha=blur*(.19+.082*cos(angle*2.))*smoothstep(.02,.22,info.y)*(1.-smoothstep(.83,1.,info.y));
       colour=vec3(1.,.79,.52)+.19*cos(angle*5.+vec3(0.,2.,4.));
     } else {
       vec4 u = projectionMatrix*modelViewMatrix*vec4(position+direction,1.);
       vec2 delta=normalize((u.xy/u.w-q.xy/q.w)*pixels+vec2(.00001));
       float radius=info.z*clamp(min(pixels.x,pixels.y)/746.,1.,2.1);
       q.xy+=vec2(-delta.y,delta.x)*radius*across*2.*q.w/pixels;
       colour=mix(vec3(1.,.66,.36),vec3(1.,.94,.77),info.w);
       alpha=info.y;
     }
     gl_Position=q;
     alpha*=strength;
   }`,
		fragmentShader: /* glsl */ `
   varying float across,alpha,exposure;
   varying vec3 colour;
   void main(){
     float r=abs(across);
     float core=exp(-r*r*20.);
     float roll=.58*core+.42*exp(-r*r*4.);
     float shape=mix(roll,1.,exposure)*(1.-smoothstep(.81,1.,r));
     gl_FragColor=vec4(mix(colour,vec3(1.,.98,.85),core*.35*(1.-exposure)),alpha*shape);
   }`,
	})
	const mesh = new T.Mesh(g, material)
	mesh.renderOrder = 3
	mesh.frustumCulled = false
	mesh.visible = false

	// Ring geometry is recirculated every beat. Reuse the arrays and vectors.
	const knots = Array.from({ length: ringSize }, () => new T.Vector3())
	const widths = new Float32Array(ringSize)
	const alphas = new Float32Array(ringSize)
	const highlights = new Float32Array(ringSize)
	const attached = tip.clone(),
		relaxed = tip.clone(),
		dir = tip.clone()
	const rest = new T.Quaternion().setFromAxisAngle(z, 0.57)
	const inverse = new T.Quaternion()
	const drop = new T.Vector3()
	const landing = stroke(reversal)
	const trail = Array.from({ length: 4 * arc + 1 }, (_, i) =>
		tip.clone().applyQuaternion(stroke((i / (4 * arc)) * reversal)).add(hinge),
	)
	const start = trail[0]
	const thetaAt = (p: T.Vector3) => Math.atan2(p.z, p.x * Math.cos(0.57) + p.y * Math.sin(0.57))
	const startTheta = thetaAt(start),
		endTheta = thetaAt(trail[4 * arc])
	const smooth = knots.map(() => new T.Vector3())
	const radial = new T.Vector3()
	const slope = new T.Vector3()
	const correction = new T.Vector3()
	function round(t: number) {
		// Filter the strip on a closed curve. Keep contact with the tip
		// exact while the wing is carrying the moving end of the loop.
		for (let i = 0; i < ringSize; i++) {
			const f = smooth[i].copy(knots[i])
			for (let d = 1; d < kernel.length; d++) {
				const w = kernel[d]
				f.addScaledVector(knots[(i + d) % ringSize], w)
				f.addScaledVector(knots[(i + ringSize - d) % ringSize], w)
			}
			f.multiplyScalar(1 / kernel.length)
		}
		// A single pinned knot kinks the strip near reversal. Spread its
		// correction over the shoulders on both sides of each wing tip.
		const pin = 1 - ease(reversal, reversal + 0.135, t)
		if (!pin) return
		// The line leaves the outermost tip tangentially. Correct its slope
		// as well as its position to avoid a small overshoot past the wing.
		const rolled = ease(0.22, 0.4, t)
		for (const i of [bridge + arc, ringSize - bridge - arc]) {
			dir.subVectors(knots[i], smooth[i])
			radial.subVectors(knots[i], drop).normalize()
			slope.subVectors(smooth[i + 1], smooth[i - 1]).multiplyScalar(0.5)
			correction.copy(slope).projectOnPlane(radial).setLength(slope.length() * 1.25).sub(slope)
			for (let d = 1 - shoulder.length; d < shoulder.length; d++) {
				const weight = pin * shoulder[Math.abs(d)]
				smooth[i + d].addScaledVector(dir, weight).addScaledVector(correction, rolled * d * weight)
			}
		}
	}
	let prior = -1

	function loop(beat: number, clock: number, blur: number, opacity: number) {
		const t = clock + beat
		const age = t - reversal
		const time = Math.min(reversal, t)
		const rotate = time === reversal ? landing : stroke(time)
		const shed = Math.max(0, age)
		const drift = drop.set(0, (-1.25 * shed) / (1 + 0.18 * shed), 0).applyQuaternion(inverse)
		const fade = (1 - 0.46 * ease(0.12, 1.15, shed)) * (1 - ease(1.05, 2.02, shed))
		const visibility = ease(0.16, 0.28, t) * fade * opacity
		const shrink = 1 - 0.15 * ease(0.05, 1.57, shed)
		const free = ease(0, 0.224, shed)
		for (let j = 0; j <= samples; j++) {
			let theta: number, since: number
			if (j < bridge) {
				const f = j / bridge
				attached.copy(start)
				attached.z *= f
				theta = startTheta * f
				since = time
			} else if (j <= bridge + arc) {
				const phase = ((j - bridge) / arc) * time
				if (j === bridge + arc) attached.copy(tip).applyQuaternion(rotate).add(hinge)
				else {
					const u = (j - bridge) * 4 * (time / reversal)
					const k = Math.floor(u)
					attached.lerpVectors(trail[k], trail[k + 1], u - k)
				}
				// Travel slows near both reversals. Use a monotone angle as the
				// trail rolls up so the flip cannot kink an older part of the loop.
				theta = mix(startTheta, endTheta, mix(ease(0, reversal, phase), phase / reversal, 0.22))
				since = time - phase
			} else {
				const k = j - bridge - arc - 1
				if (k < edge.length) attached.copy(edge[k]).applyQuaternion(rotate).add(hinge)
				else attached.copy(hinge).setZ(0)
				theta = mix(endTheta, Math.PI, (k + 1) / (edge.length + 1))
				since = 0
			}
			// Brightest where the membrane peels away. The tips leave a
			// diminishing trace rather than a line across the entire stroke.
			const root = ease(bridge + arc, samples - 5, j) * (1 - free)
			const growing = mix(ease(0.09, 0, since), 1, ease(0.263, 0.458, time))
			const lift = mix(ease(0, 0.324, since), 1, free)
			const a = Math.cos(theta),
				b = Math.sin(theta)
			const notch = Math.exp(-(((Math.PI - theta) / 0.4) ** 2))
			// A slight notch where the two filaments meet under the body.
			relaxed
				.set(
					shrink * (1.91 * a + 0.43 * notch) + 0.13 + 0.58 * shed,
					0.203 * a - 0.263 - 0.056 * notch,
					shrink * 2.17 * b * (1 - 0.12 * a),
				)
				.applyQuaternion(rest)
			for (const sign of [1, -1]) {
				const i = sign > 0 || j === 0 ? j : ringSize - j
				const p = knots[i].lerpVectors(attached, relaxed, lift)
				p.z *= sign
				p.applyQuaternion(counterTurn[beat]).add(drift)
				const glint = clamp(0.52 - 0.28 * a + 0.31 * b * sign)
				alphas[i] = visibility * (0.66 + glint * 0.36) * (1 - 0.98 * root) * growing
				widths[i] = (3.33 + 2.21 * glint + 2.06 * shed + blur * 6) * (1 - 0.49 * root)
				highlights[i] = glint
			}
		}
		round(t)
		for (let i = 0; i < ringSize; i++) {
			const p = smooth[i]
			dir.subVectors(smooth[(i + 1) % ringSize], smooth[(i + ringSize - 1) % ringSize])
			const a = (ringStart + beat * ringSize + i) * 2
			for (let k = a; k <= a + 1; k++) {
				position.setXYZ(k, p.x, p.y, p.z)
				tangent.setXYZ(k, dir.x, dir.y, dir.z)
				info.setXYZW(k, k === a ? -1 : 1, alphas[i], widths[i], highlights[i])
			}
		}
	}

	return {
		mesh,
		uniforms,
		counterTurn,
		ringStart,
		ringSize,
		wingTip: bridge + arc,
		update(phase: number, amount: number, hz: number, attitude: T.Quaternion) {
			mesh.visible = amount > 0.72
			if (!mesh.visible) {
				prior = -1
				return
			}
			const cycle = phase % 1
			if (amount < 0.999 || hz >= EXPOSURE_HZ || prior < 0 || (hz === 0 && prior !== cycle)) {
				for (const q of emitted) q.copy(attitude)
			} else {
				if (cycle < prior) {
					emitted[2].copy(emitted[1])
					emitted[1].copy(emitted[0])
				}
				if (cycle <= reversal || prior < reversal || cycle < prior) emitted[0].copy(attitude)
			}
			inverse.copy(attitude).invert()
			for (let i = 0; i < emitted.length; i++) counterTurn[i].copy(inverse).multiply(emitted[i])
			prior = cycle
			uniforms.strength.value = ease(0.72, 1, amount)
			const blur = (uniforms.blur.value = ease(7, EXPOSURE_HZ, hz))
			// While an individual wing is visible the ring must use its exact
			// phase. Fade to a diffuse exposure instead of aliasing fast strokes.
			const resolved = hz < EXPOSURE_HZ
			const opacity = resolved ? 1 - blur : 0.22 * ease(EXPOSURE_HZ, 22, hz)
			for (let beat = 0; beat < history; beat++) loop(beat, resolved ? cycle : 0.92, blur, opacity)
			position.needsUpdate = tangent.needsUpdate = info.needsUpdate = true
		},
	}
}
