import {AdditiveBlending, BufferGeometry, CylinderGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Group, LinearFilter, Points, PointsMaterial, Vector3, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, type Material} from 'three'
import {interiorMirror} from './shellMirror'
import {Skin, ease, lerp, profile, tau, type XYZ} from './shellMesh'
import {belt, cap, capTop, deck, hatchAngle, HINGE, JOIN, NINETY, POS, quarter, railY, RIM, side, width} from './shellSections'

const COAT = 0xffffff, BLACK = 0x14191e, SEAL = 0x070a0d, LINER = 0x1b2026, EDGE = 0xb3bcc2
const DRL = 0xf0fbff, STOP = 0xff201a
const GLASS = 0x8ab7c4
const HATCH_SILL = .595
const makeLayers = () => ({
	coat: new Skin(), alloy: new Skin(), trim: new Skin(), light: new Skin(),
	glass: new Skin(), stop: new Skin(),
})
type Layers = ReturnType<typeof makeLayers>

const span = (start: number, end: number, count: number) =>
	Array.from({length: count + 1}, (_, i) => lerp(start, end, i / count))

// The arch is a real opening. The tire, shadowed liner, folded lip and outer skin never form a solid stack.
function flanks(l: Layers, s: number) {
	const stations: [number, number][] = []
	function plain(a: number, b: number, n: number) {
		for (const x of span(a, b, n).slice(stations.length ? 1 : 0)) stations.push([x, .16])
	}
	const toe = RIM + .026
	plain(-JOIN, -1.45 - toe, 8)
	for (const axle of [-1.45, 1.45]) {
		if (axle > 0) plain(-1.45 + toe, 1.45 - toe, 48)
		const arch = (t: number, grow: number): [number, number] => {
			const r = RIM + grow, k = lerp(-.16, 1.16, t)
			if (k < 0) return [axle - r + .026 * k / .16, .36 + .2 * k / .16]
			if (k > 1) return [axle + r + .026 * (k - 1) / .16, .36 - .2 * (k - 1) / .16]
			return [axle - r * Math.cos(Math.PI * k), .36 + r * Math.sin(Math.PI * k)]
		}
		for (let i = 1; i <= 50; i++) stations.push(arch(i / 50, 0))
		l.trim.patch(SEAL, 50, 2, (t, u) => {
			const [x, y] = arch(t, 0)
			return [x, y, s * lerp(.666, width(x, y), u)]
		})
		l.trim.patch(LINER, 32, 1, (t, u) => {
			const a = t * Math.PI, r = lerp(.114,RIM,u)
			return [axle-r*Math.cos(a),.36+r*Math.sin(a),.667*s]
		})
		l.trim.patch(BLACK, 50, 2, (t, u) => {
			const [x, y] = arch(t, lerp(0, .011, u))
			return side(x, y, s, .002 + .003 * Math.sin(u * Math.PI))
		})
		l.coat.patch(COAT, 50, 3, (t, u) => {
			const [x, y] = arch(t, lerp(.011, .044, u))
			return side(x, y, s, .0012 + .004 * (1 - u) ** 2)
		})
	}
	plain(1.45 + toe, JOIN, 8)
	// Sampling by distance from the upper swage keeps the specular line true over both arches.
	const shoulder = [0,.008,.014,.022,.032,.049,.065,.078,.091,.098,.104,.112,.121,.141,.163]
	const lower = [.09,.18,.263,.333,.39,.444,.493,.537,.58,.615,.65,.685,.72,.754,.788,.823,.865,.897,.934,.967,1]
	const rows = shoulder.length + lower.length - 1
	l.coat.patch(COAT, stations.length - 1, rows, (u, v) => {
		const [x, y0] = stations[Math.round(u * (stations.length - 1))]
		const h = belt(x), i = Math.round(rows*v)
		const y = i<shoulder.length ? h-shoulder[i] : lerp(h-.163,y0,lower[i-shoulder.length])
		return side(x,y,s)
	}, false, ([x,y]) => [
		s*(width(x+.002,y)-width(x-.002,y)), s*(width(x,y+.002)-width(x,y-.002)), -.004,
	])
	// The fender edge is independent of the bumper skin. A folded return seals the two patch boundaries.
	for (const d of POS) {
		l.coat.patch(COAT,2,26,(u,v) => {
			const x = d*JOIN, y = lerp(.16,belt(x),v)
			return [x+(u-.5)*.02,y,s*(width(x,y)-.005)]
		})
		l.trim.tube(BLACK,.002,18,t => {
			const x = d * lerp(1.817,JOIN,t)
			return side(x,.478+.036*t-.009*Math.sin(t*Math.PI),s,.0019)
		})
		l.trim.tube(BLACK,.002,15,t => {
			const a = lerp(NINETY,d<0?1.426:hatchAngle,t)
			return cap(d,s*a,.514+(d<0?.01:.081)*t,.002)
		})
	}
	for (const [a, b] of [[-JOIN,-1.868],[-1.031,1.031],[1.868,JOIN]]) {
		const n = Math.ceil((b - a) * 22)
		l.trim.patch(BLACK, n, 5, (u, v) => {
			const x = lerp(a, b, u), y = lerp(.151, .222 + .023 * ease(x, .31, 1.05), v)
			return side(x, y, s, .006 * v + .008 * Math.sin(v * Math.PI))
		})
		l.trim.patch(LINER, n, 1, (u, v) => {
			const x = lerp(a, b, u)
			return [x, .151, s * lerp(.747, width(x, .151), v)]
		})
	}
	l.alloy.patch(0x78828b, 36, 1, (u, v) => {
		const x = lerp(-1.021, 1.02, u)
		return side(x, .195 + .012 * v + .013 * u * u, s, .014)
	})
	const front = profile([[.232,-.942],[.44,-.985],[.742,-1.018],[.94,-1.07]])
	const mid = profile([[.232,.102],[.56,.104],[.98,.139]])
	const aft = profile([[.232,.874],[.373,.963],[.539,.99],[.732,1.12],[.877,1.239],[1.04,1.291]])
	for (const f of [front, mid, aft]) {
		l.trim.tube(SEAL,.0032,60, t => {
			const y = lerp(.239, belt(f(1)), t), x = f(y)
			return side(x, y, s, .0025)
		})
	}
	l.trim.tube(SEAL,.0028,48, t => side(lerp(-.941,.874,t),.239,s,.0012))
	for (const x of [-.036,1.071]) {
		// Two nested capsule reveals form each flush pull.
		const y = belt(x) - .098
		for (const k of [0,1]) {
			const lips = k ? l.coat : l.trim
			lips.patch(k ? COAT : SEAL, 20, 2, (t, v) => {
				const x1 = x + (.09 - k * .009) * Math.cos(t * Math.PI)
				const y1 = y + (.016 - k * .005) * (v * 2 - 1) * Math.min(1, Math.sin(t * Math.PI) * 2.4)
				return side(x1, y1, s, k ? .0048 : .0027)
			})
		}
	}
}

function sideLights(l: Layers, s: number) {
	const a = -1.083, b = 1.625
	const low = (x: number) => (.014 + .011 * (1 - ease(x, a, a + .06)) + .021 * ease(x, b - .11, b)) / (railY(x) - belt(x))
	const high = (x: number) => 1 - (.046 + .011 * (1 - ease(x, a, a + .072)) + .032 * ease(x, 1.2, b)) / (railY(x) - belt(x))
	// The A and C pillars are continuous painted panels, with rubber seals inside an alloy reveal.
	for (const [x0, x1, n] of [[-JOIN, a, 28],[b, JOIN, 19]]) {
		l.coat.patch(COAT, n, 10, (u, v) => quarter(lerp(x0, x1, u), v, s))
	}
	const panes = [a, -.928, -.892, .103, .219, 1.183, 1.227, b]
	for (let i = 0; i < panes.length - 1; i++) {
		const x0 = panes[i], x1 = panes[i + 1], n = Math.max(3, Math.ceil((x1 - x0) * 32))
		const isPillar = i % 2 === 1
		const strip = (skin: Skin, color: number, from: (x: number) => number, to: (x: number) => number, ny: number) =>
			skin.patch(color, n, ny, (u, v) => {
				const x = lerp(x0, x1, u)
				return quarter(x, lerp(from(x), to(x), v), s)
			})
		strip(l.coat, COAT, () => 0, low, 2)
		strip(isPillar ? l.trim : l.glass, isPillar ? BLACK : GLASS, low, high, 7)
		strip(l.coat, COAT, high, () => 1, 3)
	}
	for (const f of [low, high]) {
		l.trim.tube(SEAL,.011,88,t => {
			const x = lerp(a,b,t)
			return quarter(x,f(x),s)
		},6)
		l.alloy.tube(EDGE,.005,88,t => {
			const x = lerp(a,b,t)
			return quarter(x,f(x),s,.0103)
		},5)
	}
	for (const x of panes) {
		const onEdge = x === a || x === b
		l.trim.tube(SEAL,onEdge ? .009 : .005,10,t => quarter(x,lerp(low(x),high(x),t),s,.002))
	}
	for (const x of [-1.07,.139,1.29]) {
		l.trim.tube(SEAL,.0034,8,t => quarter(x,low(x)*t,s,.001))
		l.trim.tube(SEAL,.0034,8,t => quarter(x,lerp(high(x),1,t),s,.001))
	}
	// Give the detached skin actual depth along the sill, bulkhead and pillar returns.
	for (const x of [a,.15,1.21]) {
		const back = (u: number,v: number,d: number) => {
			const p = quarter(x + (u - .5) * .044,v,s)
			p[2] -= .022 * s*d * ease(v,1,.71)
			p[1] -= .017 * d*v * ease(v,1,.71)
			return p
		}
		l.trim.patch(BLACK,2,8,(u,v) => back(u,v,1))
		for (const j of [0,1]) {
			l.trim.patch(LINER,2,8,(u,v) => back(j,v,u))
			l.trim.patch(BLACK,2,2,(u,v) => back(u,j,v))
		}
	}
}

function doorCards(l: Layers, s: number) {
	for (const [a,b] of [[-1.028,.117],[.13,1.047]]) {
		// Inner armrest contour, upper pad, inlaid pull and illuminated piping.
		const lining = (t: number, y: number, lift = 0): XYZ => {
			const x = lerp(a,b,t)
			const r = ease(t,0,.17) * ease(t,1,.84)
			const z = .831 - r * (.041 * Math.exp(-(((y - .615) / .046) ** 2)) + .013 * ease(y,.706,.825))
			return [x,y,s * (z - lift)]
		}
		l.trim.patch(0x242932,20,18,(u,v) => lining(u,lerp(.288,belt(lerp(a,b,u)),v)))
		l.trim.patch(BLACK,20,2,(u,v) => {
			const x = lerp(a,b,u), h = belt(x)
			return [x,h,s*lerp(width(x,h),.817,v)]
		})
		for (const t of [0,1]) {
			l.trim.patch(LINER,3,12,(u,v) => {
				const x = lerp(a,b,t), y = lerp(.288,belt(x),v)
				return [x,y,s*lerp(.831,width(x,y)-.013,u)]
			})
		}
		l.trim.patch(0x574f4a, 20,4,(u,v) => lining(u,lerp(.697,.778,v) + .037 * u,.009))
		l.alloy.tube(EDGE,.0055,20,u => lining(u,.775+.037*u,.014))
		l.light.tube(0x5eccdf,.002,20,u => lining(u,.767+.037*u,.015))
		l.trim.patch(SEAL,12,2,(u,v) => lining(lerp(.142,.373,u),.705+.042*v+.015*u,.018))
		l.alloy.tube(EDGE,.009,14,u => lining(lerp(.169,.342,u),.722+.019*u,.03))
		const pull = (u: number, h: number, d: number) => {
			const edge = ease(u,0,.13) * ease(u,1,.868)
			return lining(lerp(.235,.738,u),.627 + .068 * (1 - ease(u,0,.4)) + h, .008 + d*edge)
		}
		l.trim.tube(0x46413c,.022,22,u => pull(u,0,.042),10)
		l.alloy.tube(0x8c989e,.0028,20,u => pull(u,.016,.056))
		l.trim.patch(0x403835,18,4,(u,v) => pull(u,-.026*ease(u,.2,.48),.054*v))
		l.trim.patch(SEAL,14,2,(u,v) => lining(.404+.18*u,.642+.009*v,.032))
		for (let i=0;i<3;i++) {
			l.trim.patch(0x8a9499,2,1,(u,v) => lining(.414+.052*i+.037*u,.644+.006*v,.035))
		}
	}
}

/** Parked tandem blades follow the bowed lower windscreen. Keeping the
 * pivots on the cowl leaves the seals and the swept edge visible in a macro. */
function wipers(l: Layers) {
	for (const [u0,u1,x] of [[.87,-.056,-1.063],[.042,-.857,-1.103]]) {
		const blade = (t:number, lift:number) => deck(x+.018*t-.007*Math.sin(t*Math.PI),lerp(u0,u1,t),lift)
		l.trim.tube(SEAL,.005,22,t=>blade(t,.006),6)
		l.trim.tube(0x252f39,.006,22,t=>blade(t,.013),6)
		l.trim.tube(0x0d1318,.008,12,t=>deck(lerp(-1.145,x+.002,t),lerp(u0,.5*(u0+u1),t),.014+.009*t),6)
		l.trim.tube(BLACK,.011,6,t=>blade(.46+.08*t,.019),6)
		l.trim.tube(0x222a31,.012,3,t=>deck(-1.145,u0,.001+.021*t),10)
		l.alloy.tube(0x5c6873,.005,2,t=>deck(-1.145,u0,.022+.002*t),6)
	}
}

function roof(l: Layers, gate: Layers) {
	// Soft-touch cowl between the instrument panel and the base of the laminated windscreen.
	l.trim.patch(0x171d24,32,4,(u,v) => {
		const p = deck(-1.134,2*u-1)
		return [lerp(p[0],-1.092,v),p[1]-.005-.091*v,p[2]*(1+.067*v)]
	})
	l.trim.tube(0x272e35,.006,32,t => deck(-1.134,t*2-1,-.002))
	for (const s of POS) {
		l.trim.patch(0x181c22,8,3,(u,v) => {
			const p = quarter(lerp(-1.2,-1.073,u),.04,s)
			return [p[0],lerp(p[1]-.005,.872,v),lerp(p[2],s*.721,v)]
		})
	}

	// Bonnet, panoramic windscreen, glass canopy, spoiler and rear screen use matching edge samples.
	for (const [a,b,n,glazed] of [
		[-JOIN,-1.134,26,0], [-1.134,-.338,21,1], [-.338,-.274,3,0], [-.274,.9,24,1],
		[.9,HINGE,3,0], [HINGE,1.032,3,0], [1.032,1.854,23,1], [1.854,JOIN,10,0],
	]) {
		const parts = a >= HINGE ? gate : l
		const skin = glazed ? parts.glass : parts.coat
		skin.patch(glazed ? GLASS : COAT,36,n,(u,v) => deck(lerp(a,b,v), 2*u-1))
		if (glazed) {
			for (const x of [a,b]) {
				parts.trim.patch(BLACK,36,2,(u,v) => deck(x + (x === a ? 1 : -1) * .026 * v, 2*u-1, .001))
			}
			for (const s of POS) {
				parts.trim.patch(BLACK,2,n,(u,v) => deck(lerp(a,b,v),s * (1 - .042 * u),.001))
			}
		}
	}
	for (const s of POS) {
		for (const [a,b] of [[-JOIN,-1.134],[-1.134,HINGE],[HINGE,JOIN]]) {
			const hood = b <= -1.134, isGate = a >= HINGE
			const parts = isGate ? gate : l
			parts.trim.tube(hood ? SEAL : BLACK, hood ? .0038 : .0075,46,u => deck(lerp(a,b,u),s,.0008))
		}
		l.trim.patch(BLACK,32,2,(u,v) => {
			const p = deck(lerp(HINGE,JOIN,u),s)
			p[1] -= .041*v
			p[2] += .022*s*v
			return p
		})
		gate.trim.patch(LINER,32,2,(u,v) => {
			const p = deck(lerp(HINGE,JOIN,u),s)
			p[1] -= .038*v
			p[2] -= .048*s*v
			return p
		})
	}
	l.trim.tube(SEAL,.005,36,t => deck(HINGE,2*t - 1))
	// Separate spoiler with a high-mounted brake light on its trailing edge.
	gate.coat.patch(COAT,30,4,(u,v) => {
		const p = deck(lerp(HINGE,1.025,v),lerp(-.988,.988,u))
		p[0] += .069 * v
		p[1] += v * (.021 + .013 * (1 - v))
		return p
	})
	gate.stop.patch(STOP,18,1,(u,v) => {
		const p = deck(1.025,lerp(-.529,.529,u))
		return [p[0]+.0695,p[1]+.01+.01*v,p[2]]
	})
}

/** The nose is a closed, grille-free volume. Inlets, lamp recesses and trim follow its changing rake. */
function front(l: Layers) {
	const face = (angle: number, y: number, d: number) => cap(-1, angle, y, d)
	const top = (angle: number) => capTop(-1, angle)
	l.coat.patch(COAT,68,24,(u,v) => {
		const angle = lerp(-NINETY,NINETY,u)
		return face(angle,lerp(.16,top(angle),1-(1-v)**1.5),0)
	})
	l.trim.tube(SEAL,.0037,68,u => {
		const a = lerp(-NINETY,NINETY,u)
		return face(a,top(a),.001)
	})
	// Recessed central active shutter flanked by separate brake ducts.
	l.trim.patch(BLACK,48,4,(u,v) => {
		const a = (2*u - 1) * lerp(.918,.739,v)
		return face(a,.211+v*(.165-.026*a*a),.006)
	})
	for (let i = 0; i < 5; i++) {
		l.trim.patch(i ? 0x292e33 : 0x444b51,32,2,(u,v) => {
			const a = (2*u - 1) * (.85-i*.031)
			return face(a,.226+.026*i+.009*v,.013-.004*v)
		})
	}
	for (let i = -8; i <= 8; i++) {
		l.trim.patch(SEAL,1,4,(u,v) => face(.079*i + .008*u,.223+.126*v,.012))
	}
	l.trim.patch(BLACK,64,5,(u,v) => {
		const a = lerp(-NINETY,NINETY,u)
		return face(a,lerp(.153,.218+.014*Math.cos(a),v),.007 + .018*Math.sin(v*Math.PI))
	})
	l.alloy.patch(0x828f9b,54,2,(u,v) => face(lerp(-1.273,1.273,u),.181+.011*v,.027))
	for (const s of POS) {
		const duct = (u: number,v: number,d: number) => {
			const a = lerp(.985,1.373,u) + .112*v - .033*Math.sin(v * Math.PI)
			return face(a*s,.227 + v * (.302 + .062*u) + .033*u,d)
		}
		l.trim.patch(SEAL,9,12,(u,v) => duct(u,v,.006))
		l.alloy.patch(0x4a535b,1,13,(u,v) => duct(.04*u,v,.012))
		l.trim.patch(0x343b43,2,10,(u,v) => duct(.16+.065*u,.043+.914*v,.017))
		for (let i = 0; i < 7; i++) {
			l.trim.patch(0x252b31,5,1,(u,v) => duct(.265+.694*u,.098+.12*i+.018*v,.014))
		}
		// Dark blue lamp bins, suspended light blades and individual matrix projectors.
		const lamp = (a: number, v: number, d: number) => {
			const envelope = ease(a,.436,.722)*ease(a,1.462,.986)
			return face(a*s,top(a) - .035 - .012*ease(a,.305,.88) - v*(.038+.069*envelope),d)
		}
		l.trim.patch(0x0c1721,48,7,(u,v) => lamp(NINETY*u,v,.005))
		l.alloy.patch(0x7294aa,44,2,(u,v) => lamp(NINETY*u,.012+v*.39,.011))
		for (const [color,start,width,d] of [[0x85bfde,.008,.515,.012],[DRL,.055,.366,.014]]) {
			l.light.patch(color,46,2,(u,v) => lamp(NINETY*u,start + v * width*lerp(1,.415,ease(u,.25,.44)),d))
		}
		l.light.patch(0xb8eeff,24,1,(u,v) => lamp(lerp(.633,1.366,u),.807+v*.109-.393*u*u,.014))
		const wrap = (u: number, v: number, d: number) => {
			const x = lerp(-JOIN,-1.823,u)
			return side(x,belt(x)-.047-.031*u-.038*v*(1-u*u),s,d)
		}
		l.trim.patch(0x0c1721,9,3,(u,v) => wrap(u,v,.004))
		l.light.patch(0x85bfde,9,2,(u,v) => wrap(u,.012+.508*v,.007))
		l.light.patch(DRL,9,1,(u,v) => wrap(u,.055+.366*v,.009))
		l.trim.tube(0x11171b,.003,9,t => wrap(t,1,.002))
		l.alloy.patch(0x72818d,10,3,(u,v) => duct(.859+.023*u,.09+.791*v,.013))
		for (let i = 0; i < 5; i++) {
			const a = .652 + i*.089
			l.alloy.patch(0x677684,4,2,(u,v) => lamp(a + .078*u + .011*v,.25 + v*.484,.013))
			l.trim.patch(0x203343,4,2,(u,v) => lamp(a + .008+.062*u + .011*v,.298 + v*.375,.017))
			l.light.patch(i < 3 ? 0xd4f4ff : 0x92c3d3,3,2,(u,v) => lamp(a+.016+.043*u+.009*v,.345+.184*v,.019))
		}
		l.light.patch(0xe6fbff,3,5,(u,v) => lamp(.594 + .021*u+.057*v,.164 + .684*v,.015))
		// Micro-prisms that carry the DRL around the front corner.
		for (let j = 0; j < 8; j++) {
			l.light.patch(0x95c7d5,1,2,(u,v) => lamp(1.119+j*.022+.008*u+.012*v,.247+.221*v,.011))
		}
	}
	// Front vision unit sits in an aperture in the belt of the bumper.
	l.trim.patch(BLACK,14,3,(u,v) => face((u-.5)*(.093+.035*v),.616+.036*v,.012))
	l.alloy.patch(0x395061,16,1,(u,v) => face(.012*Math.cos(u*tau)*v,.632+.011*Math.sin(u*tau)*v,.014))
	for (const s of POS) {
		l.alloy.patch(0xb5c1c6,5,2,(u,v) => face(s*(.055*u+.003),.537+.025*u+.008*v,.008))
		l.trim.patch(0x394552,5,2,(u,v) => face(s*(.055*u+.003),.532+.025*u+.005*v,.008))
	}
}

function rear(l: Layers, gate: Layers) {
	const top = (a: number) => capTop(1,a)
	l.coat.patch(COAT,64,13,(u,v) => cap(1,lerp(-NINETY,NINETY,u),lerp(.16,HATCH_SILL,v)))
	for (const [a,b,moving] of [[-NINETY,-hatchAngle,0],[-hatchAngle,hatchAngle,1],[hatchAngle,NINETY,0]]) {
		const g = moving ? gate : l
		g.coat.patch(COAT,38,17,(u,v) => {
			const t = lerp(a,b,u)
			return cap(1,t,lerp(HATCH_SILL,top(t),1-(1-v)**1.33))
		})
		g.trim.patch(0x220c12,32,6,(u,v) => {
			const t = lerp(a,b,u), h = top(t)
			return cap(1,t,h - .054 - v * (.065 + .021 * Math.sin(t)**2),.006)
		})
		g.stop.patch(0x8f171e,32,2,(u,v) => {
			const t = lerp(a,b,u)
			return cap(1,t,top(t)-.062-.034*v,.012)
		})
		g.stop.patch(STOP,32,2,(u,v) => {
			const t = lerp(a,b,u)
			return cap(1,t,top(t)-.069-.018*v,.014)
		})
		g.stop.patch(0xff7169,32,1,(u,v) => {
			const t = lerp(a,b,u)
			return cap(1,t,top(t)-.072-.006*v,.015)
		})
		g.stop.patch(0xa41118,32,1,(u,v) => {
			const t = lerp(a,b,u)
			return cap(1,t,top(t)-.104-.006*v,.012)
		})
	}
	for (const s of POS) {
		const wing = (u: number,v: number,d: number) => {
			const x = lerp(JOIN,1.766,u)
			return side(x,belt(x)-.054+.007*u-.086*(1-u)*v,s,d)
		}
		l.trim.patch(0x220c12,14,4,(u,v) => wing(u,v,.005))
		l.stop.patch(STOP,14,1,(u,v) => wing(u,.174+.209*v,.011))
		l.stop.patch(0xff7169,14,1,(u,v) => wing(u,.21+.068*v,.012))
		l.stop.patch(0xaa1117,14,1,(u,v) => wing(u,.59+.089*v,.011))
		l.trim.tube(BLACK,.0065,20,t => cap(1,s*hatchAngle,lerp(HATCH_SILL,top(hatchAngle),t),.004))
		l.trim.patch(LINER,2,14,(u,v) => {
			const p = cap(1,s*hatchAngle,lerp(HATCH_SILL,top(hatchAngle),v))
			p[0] -= .07*u
			p[2] += .026*u*s
			return p
		})
		for (let i=0;i<11;i++) {
			l.stop.patch(STOP,1,2,(u,v) => {
				const t = s * (hatchAngle+.048+i*.046+.016*u+.024*v)
				return cap(1,t,top(t)-.091-.036*v,.014)
			})
		}
		l.trim.patch(SEAL,16,3,(u,v) => cap(1,s*(.854+.503*u),.295+.098*u+.052*v,.006))
		l.stop.patch(0x8e1a1d,16,1,(u,v) => cap(1,s*(.887+.444*u),.318+.089*u+.012*v,.012))
	}
	l.trim.patch(BLACK,44,4,(u,v) => {
		const p = cap(1,lerp(-hatchAngle,hatchAngle,u),HATCH_SILL)
		p[0] -= .122*v
		return p
	})
	gate.trim.patch(LINER,32,10,(u,v) => {
		const a = lerp(-hatchAngle,hatchAngle,u)
		const p = cap(1,a,lerp(HATCH_SILL,top(a),v))
		p[0] -= .043 * Math.sin(v*Math.PI)
		p[2] *= .996
		return p
	})
	gate.trim.tube(SEAL,.005,34,u => cap(1,lerp(-hatchAngle,hatchAngle,u),HATCH_SILL,.002))
	gate.trim.patch(BLACK,16,2,(u,v) => cap(1,lerp(-.184,.184,u),.636+.026*v,.006))
	l.trim.patch(BLACK,54,6,(u,v) => {
		const a = lerp(-NINETY,NINETY,u)
		return cap(1,a,.15 + v*(.089+.128*Math.cos(a)**2),.006)
	})
	for (let i=-3; i<=3; i++) {
		l.trim.patch(0x303941,3,4,(u,v) => cap(1,.177*i + .012*u,.166+.145*v,.008+.027*Math.sin(v*Math.PI)))
	}
}

/** One soft sprite batch for the actual projectors. Clipped by the car and the depth buffer. */
function headlightGlare() {
	const data = new Uint8Array(48 * 48 * 4), positions: number[] = []
	for (let i=0;i<48*48;i++) {
		const x = (i%48 - 23.5)/24, y = (Math.floor(i/48)-23.5)/24
		const r = x*x+y*y
		data.set([169,226,255,Math.round(255 * (.6*Math.exp(-23*r)+.38*Math.exp(-5*r)))],i*4)
	}
	for (const s of POS) {
		for (const a of [.672,.812,.945,1.079]) {
			positions.push(...cap(-1,s*a,capTop(-1,a)-.086,.035))
		}
	}
	const map = new DataTexture(data,48,48)
	map.minFilter = map.magFilter = LinearFilter
	map.needsUpdate = true
	const geometry = new BufferGeometry()
	geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
	const points = new Points(geometry,new PointsMaterial({
		transparent:true,opacity:.565,toneMapped:false,size:.432,map,depthWrite:false,blending:AdditiveBlending,
	}))
	points.name = 'projectors'
	return points
}

function mirror(l: Layers,s: number) {
	const arm = (t: number): XYZ => [-.962+.119*t,.936+.081*t,s*(.864+.112*t)]
	l.trim.tube(BLACK,.025,6,arm,9)
	const surface = (u: number,v: number,d: number): XYZ => {
		const a = tau*u, r = Math.sin(v * NINETY), z = .139*Math.cos(a)*r
		return [-.859 - (.132+d)*Math.cos(v*NINETY) - .31*z, 1.035 + (.058+d)*Math.sin(a)*r + .055*z, s*(1.019+z)]
	}
	l.trim.patch(BLACK,26,7,(u,v) => surface(u,v,0),true)
	l.coat.patch(COAT,14,7,(u,v) => surface(.5*u,v*.897,.003))
	l.alloy.patch(0x91a5b0,26,3,(u,v) => {
		const [x,y,z] = surface(u,1,0)
		return [lerp(-.86,x,v*.899)+.002,y*v*.866+1.035*(1-v*.866),lerp(s*1.019,z,.889*v)]
	},true)
	l.light.patch(0xa4bbc2,12,1,(u,v) => surface(.015+.152*u,.338+.054*v,.006))
}

const PORT: XYZ = [1.82,.85,.95]
function socket(l: Layers, lid: Layers, status: Skin, body: Layers) {
	const [x,y,z] = PORT
	const ring = (skin: Skin, color: number, r0: number, r1: number, z0: number, z1: number) =>
		skin.patch(color,36,2,(u,v) => [x + Math.cos(tau*u)*lerp(r0,r1,v), y + Math.sin(tau*u)*lerp(r0,r1,v), z+lerp(z0,z1,v) - .068 * Math.cos(tau*u)*lerp(r0,r1,v)],true)
	ring(l.trim,BLACK,.081,.077,-.041,-.001)
	ring(l.trim,SEAL,.077,0,-.001,-.001)
	ring(l.alloy,0x646f75,.061,.058,-.0003,.001)
	ring(status,0x46f3db,.068,.065,.0005,.0005)
	for (const [dx,dy,r] of [[0,.036,.006],[-.025,.018,.01],[.025,.018,.01],[-.019,-.018,.014],[.019,-.018,.014]]) {
		for (const [skin, color, size, d] of [[l.alloy, EDGE, r, .001], [l.trim, SEAL, r*.74, .0016]] as const) {
			skin.patch(color,14,1,(u,v) => [x+dx+Math.sin(tau*u)*size*v,y+dy+Math.cos(tau*u)*size*v,z+d-.068*dx],true)
		}
	}
	const surround = (u: number,v: number,r0: number,r1: number,d: number) => {
		const r = lerp(r0,r1,v)
		return side(x+Math.cos(tau*u)*r,y+Math.sin(tau*u)*r,1,d)
	}
	body.trim.patch(BLACK,42,2,(u,v) => surround(u,v,.076,.082,.0025),true)
	lid.trim.patch(BLACK,42,3,(u,v) => surround(u,v,0,.077,.001),true)
	lid.coat.patch(COAT,42,4,(u,v) => surround(u,v,0,.077,.0035),true)
	lid.trim.patch(BLACK,42,2,(u,v) => surround(u,v,.076,.077,.001+v*.0022),true)
	lid.trim.tube(BLACK,.006,4,t => [x-.081+.031*t,y,z-.012],8)
	ring(lid.trim,0x2b3540,.061,.055,-.013,-.012)
	ring(lid.trim,0x22292f,.055,.052,-.012,-.009)
}

function trunkLining(l: Layers, gate: Layers, s: number) {
	l.trim.tube(BLACK,.023,6,t => [1.754,.845,s*(.66+t*.092)],9)
	l.alloy.tube(0x637281,.012,4,t => [1.754,.845,s*(.648+t*.02)],9)
	// The molded inner quarter runs from the loading sill to the window reveal, with a return at the D-pillar.
	const inner = (x: number,v: number,d: number): XYZ => {
		const h = belt(x)-.024
		const z = lerp(.691,width(x,belt(x))-.023,ease(v,.34,1))
		return [x,lerp(.542,h,v),s*(z-d)]
	}
	l.trim.patch(0x181d24,25,10,(u,v) => inner(lerp(1.034,JOIN,u),v,0))
	l.trim.tube(BLACK,.005,24,t => inner(lerp(1.069,JOIN,t),.893,.003))
	l.trim.patch(BLACK,9,3,(u,v) => inner(lerp(1.817,1.966,u),lerp(.689,.817,v),.006))
	l.light.patch(0xfddeb6,8,2,(u,v) => inner(lerp(1.843,1.949,u),lerp(.727,.779,v),.009))
	for (let i=0;i<5;i++) {
		l.trim.patch(BLACK,8,1,(u,v) => inner(lerp(1.235,1.453,u),.474+i*.044+v*.017,.006))
	}
	l.trim.patch(LINER,6,2,(u,v) => [1.746+.048*(u-.5),.82+.052*v,s*.734])
	l.alloy.tube(0x899399,.006,12,t => [2.26,.595+.024*Math.sin(t*Math.PI*.5),s*.036*(1-t*t)],8)
	l.trim.patch(BLACK,24,2,(u,v) => {
		const x = lerp(1.034,JOIN,u)
		return [x,belt(x) - .024*(1-v),s*(width(x,belt(x))-.023*(1-v))]
	})
	l.trim.patch(LINER,18,5,(u,v) => {
		const p = quarter(lerp(1.625,JOIN,u),v,s)
		p[1] -= .021
		p[2] -= s*.019
		return p
	})
	l.trim.patch(0x1c2128,12,10,(u,v) => {
		const a = lerp(hatchAngle,NINETY,u), h = capTop(1,a)
		const p = cap(1,s*a,lerp(.558,h,v))
		p[0] -= .065*Math.cos(a)
		p[1] -= .022*v
		p[2] = s*lerp(.689,Math.abs(p[2])-.02,ease(v,.36,1))
		return p
	})
	// Join the lower jamb to the curved hatch return.
	l.trim.patch(LINER,3,12,(u,v) => {
		const p = cap(1,s*hatchAngle,lerp(.558,capTop(1,hatchAngle),v))
		p[0] -= .067*u
		p[2] = s*lerp(Math.abs(p[2]),.685,u)
		return p
	})
	l.trim.tube(0x090d10,.011,32,t => {
		const p = deck(lerp(HINGE,JOIN,t),s)
		p[2] += s*.011
		p[1] -= .018
		return p
	},7)
	gate.trim.patch(BLACK,20,4,(u,v) => {
		const p = deck(lerp(HINGE,JOIN,u),s*(1-.084*v))
		p[1] -= .017 + .018*Math.sin(Math.PI*v)
		return p
	})
	// Broad return under the spoiler, preventing the trailing lip from floating over the glass.
	gate.trim.patch(BLACK,16,2,(u,v) => {
		const p = deck(1.025,lerp(0,.989,u)*s)
		p[0] += .069
		p[1] += .02-.037*v
		return p
	})
	gate.trim.patch(BLACK,14,3,(u,v) => {
		const p = deck(lerp(.978,1.09,v),s*u)
		p[1] -= .012
		return p
	})
	gate.trim.patch(LINER,20,4,(u,v) => {
		const p = deck(lerp(1.799,JOIN,v),s*u)
		p[1] -= .033
		return p
	})
	gate.trim.patch(BLACK,16,2,(u,v) => {
		const p = deck(1.799,s*u)
		p[1] -= .033*v
		return p
	})
	gate.trim.tube(BLACK,.014,14,t => {
		const p = deck(1.926,s*(.432+.259*t))
		p[1] -= .026+.048*Math.sin(Math.PI*t)
		return p
	},8)
}

/** Stroke follows hinge geometry. The lower cylinder stays pinned; the polished piston follows the lid. */
function liftSupports(root: Group, hinge: Vector3) {
	const body = new CylinderGeometry(.014,.014,.467,10)
	const stem = new CylinderGeometry(.008,.008,1,10)
	const plastic = new MeshStandardMaterial({color:0x1d2329,roughness:.36,metalness:.21})
	const chrome = new MeshStandardMaterial({color:0xb0b7bf,roughness:.246,metalness:.88})
	const axis = new Vector3(0,0,1), up = new Vector3(0,1,0), t = new Vector3()
	const pins = POS.map(s => {
		const lower = new Mesh(body,plastic), upper = new Mesh(stem,chrome)
		lower.name = upper.name = 'tailgate stay'
		root.add(lower,upper)
		const base = new Vector3(1.754,.845,s*.667)
		const tip = new Vector3(1.344,1.292,s*.655).sub(hinge)
		return {base,tip,lower,upper}
	})
	let last = NaN
	return (angle: number) => {
		if (last===angle) return
		last = angle
		for (const {base,tip,lower,upper} of pins) {
			t.copy(tip).applyAxisAngle(axis,angle).add(hinge).sub(base)
			const length = t.length()
			t.normalize()
			lower.position.copy(base).addScaledVector(t,.2335)
			lower.quaternion.setFromUnitVectors(up,t)
			upper.position.copy(base).addScaledVector(t,(length+.464)*.5)
			upper.scale.y = length-.464
			upper.quaternion.copy(lower.quaternion)
		}
	}
}

export function createShell() {
	const root = new Group(), glass = new Group(), hatch = new Group(), rearGlass = new Group(), flap = new Group(), port = new Group()
	root.name = 'coachwork'
	hatch.userData.evPart = rearGlass.userData.evPart = 'cargo'
	flap.userData.evPart = port.userData.evPart = 'charge'
	glass.name = 'glazing'
	rearGlass.name = 'rear screen'
	hatch.name = 'liftgate'
	flap.name = 'charge door'
	port.name = 'charge inlet'
	root.add(glass,hatch,flap,port,headlightGlare())
	glass.add(rearGlass)
	hatch.position.set(HINGE,deck(HINGE,0)[1],0)
	rearGlass.position.copy(hatch.position)
	flap.position.set(PORT[0]-.081,PORT[1],PORT[2]+.001)
	const fixed = makeLayers(), gate = makeLayers(), lid = makeLayers(), socketParts = makeLayers(), status = new Skin()
	for (const s of POS) {
		flanks(fixed,s)
		sideLights(fixed,s)
		doorCards(fixed,s)
		mirror(fixed,s)
		trunkLining(fixed,gate,s)
	}
	const supports = liftSupports(root,hatch.position)
	root.add(interiorMirror(fixed.trim,fixed.alloy,fixed.light))
	roof(fixed,gate)
	wipers(fixed)
	front(fixed)
	rear(fixed,gate)
	socket(socketParts,lid,status,fixed)
	const common = {vertexColors:true,side:DoubleSide} as const
	const paint = new MeshPhysicalMaterial({
		...common,color:0x7193ab,metalness:.795,roughness:.238,clearcoat:.81,clearcoatRoughness:.126,
	})
	const metal = new MeshStandardMaterial({...common,metalness:.81,roughness:.232})
	const trim = new MeshStandardMaterial({...common,metalness:.22,roughness:.368})
	const window = new MeshPhysicalMaterial({
		...common,color:0x132939,metalness:.69,roughness:.075,clearcoat:.20,clearcoatRoughness:.086,
		transparent:true,opacity:.912,depthWrite:false,envMapIntensity:.68,
	})
	window.forceSinglePass = true
	const lamp = new MeshBasicMaterial({...common,toneMapped:false})
	const brake = new MeshBasicMaterial({...common,toneMapped:false})
	const charging = new MeshBasicMaterial({...common,toneMapped:false})
	const place = (parent: Group, name: string, skin: Skin, finish: Material) => {
		const g = skin.geometry()
		g.translate(-parent.position.x,-parent.position.y,-parent.position.z)
		const mesh = new Mesh(g,finish)
		mesh.name = name
		parent.add(mesh)
	}
	for (const [parent, glazing, parts] of [[root,glass,fixed],[hatch,rearGlass,gate]] as const) {
		place(parent,'paint',parts.coat,paint)
		place(parent,'trim',parts.trim,trim)
		place(parent,'lamps',parts.stop,brake)
		place(glazing,'glass',parts.glass,window)
	}
	place(root,'brightwork',fixed.alloy,metal)
	place(root,'headlamps',fixed.light,lamp)
	place(port,'charge ring',status,charging)
	place(port,'socket',socketParts.trim,trim)
	place(port,'contacts',socketParts.alloy,metal)
	place(flap,'cover',lid.coat,paint)
	place(flap,'cover return',lid.trim,trim)
	function update(braking: number, plugged: number, open: number) {
		hatch.rotation.z = rearGlass.rotation.z = 1.23*open
		supports(hatch.rotation.z)
		flap.rotation.y = -1.95*plugged
		port.visible = plugged>.037
		brake.color.setScalar(.51 + .49*braking)
		charging.color.setScalar(.067+.933*plugged)
	}
	update(0,0,0)
	return {root,glass,update}
}
