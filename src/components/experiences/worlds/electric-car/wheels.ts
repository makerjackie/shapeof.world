import {
	DataTexture, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
	Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping,
} from 'three'
import {thermalPaint} from './thermal'
import {ease, lerp, Skin, tau, type XYZ} from './shellMesh'

type RZ = [number, number]
const graphite = 0x252a31, alloy = 0xdbe1e4, edge = 0xa1abb2, black = 0x0e1318
const rubber = 0x1a1c20
const P = (a: number, r: number, z: number): XYZ => [r*Math.cos(a),r*Math.sin(a),z]

/** Revolve a section around local +Z. The same assembly is turned around on the far side. */
function turn(g: Skin, color: number, section: RZ[], samples = 64) {
	g.patch(color,samples,section.length-1,(u,v) => {
		const [r,z] = section[Math.round(v*(section.length-1))]
		return P(tau*u,r,z)
	},true)
}

/** One directional block pattern, repeated along the tread. A single channel drives both albedo and relief. */
function treadMap() {
	const w = 64, h = 256, data = new Uint8Array(w*h*4)
	for (let j=0; j<h; j++) {
		const v = 2*j/h-1, t = Math.abs(v)
		for (let i=0; i<w; i++) {
			const x = i/w + .49*t*t + .135*t + (v < 0 ? .39 : 0)
			const line = (phase: number) => Math.abs(x+phase-Math.round(x+phase))
			const groove = Math.min(Math.abs(t-.2)-.039,Math.abs(t-.603)-.045)
			const across = (line(t>.604 ? .208 : 0) - (t>.604 ? .064 : .031)) * .37
			const sipe = (line(.48+.074*Math.sin(v*31))-.013)*.37
			const c = Math.round(255*(.194+.806*ease(Math.min(groove,across,sipe),-.007,.009)))
			const k = (j*w+i)*4
			data[k] = data[k+1] = data[k+2] = c
			data[k+3] = 255
		}
	}
	const map = new DataTexture(data,w,h)
	map.wrapS = RepeatWrapping
	map.repeat.set(54,1)
	map.magFilter = LinearFilter
	map.minFilter = LinearMipmapLinearFilter
	map.anisotropy = 4
	map.generateMipmaps = true
	map.needsUpdate = true
	return map
}

function tire(tread: Skin, walls: Skin) {
	turn(tread,0x212328,[[.345,-.113],[.354,-.102],[.359,-.083],[.36,0],[.359,.083],[.354,.102],[.345,.113]],88)
	for (const s of [-1,1]) {
		turn(walls,rubber,[[.345,.113*s],[.331,.118*s],[.306,.12*s],[.281,.116*s],[.268,.112*s],[.255,.103*s]],88)
		turn(walls,0x303336,[[.337,.1164*s],[.334,.118*s],[.332,.1177*s]],72)
		turn(walls,0x24272c,[[.283,.1167*s],[.28,.118*s],[.276,.115*s]],72)
	}
	for (let i=0;i<96;i++) {
		walls.patch(0x2b2d31,1,1,(u,v) => P(tau*i/96+.023*u+.035*v,.321+v*.011,.1205-.002*v))
	}
	// Six moulded triangles on the shoulder point to the tread wear bars.
	for (let i=0;i<6;i++) {
		walls.patch(0x45474a,1,1,(u,v) => P(tau*i/6+(u-.5)*.033*(1-v),.303+.012*v,.121))
	}
}

function spoke(dark: Skin, cut: Skin, angle: number, dir: number) {
	// A swept split spoke with a recessed centre, milled leading bevel and cast rear wall.
	function at(t: number, v: number, depth: number): XYZ {
		const r = lerp(.061,.25,t), fan = ease(t,.07,1)
		const a = angle + .197*t + dir*(.164+.189*fan)
		const half = lerp(.019,.016,Math.sin(Math.PI*t)) + .009*ease(t,.65,1)
		const z = .113 - .017*t*t - .013*ease(t,.14,0)
		return P(a + half*v/r,r,z - depth - .004*v*v)
	}
	dark.patch(graphite,8,4,(u,v) => at(u,2*v-1,0))
	dark.patch(black,8,1,(u,v) => at(u,2*v-1,.025))
	for (const sign of [-1,1]) dark.patch(0x363e44,8,1,(u,v) => at(u,sign,.025*v))
	cut.patch(alloy,9,3,(u,v) => at(u,dir*lerp(-.53,.89,v),-.0014))
	cut.patch(edge,8,1,(u,v) => at(u,dir*lerp(.869,1,v),lerp(-.0014,.003,v)))
}

function wheel(dark: Skin, cut: Skin) {
	turn(dark,graphite,[[.259,.111],[.248,.113],[.238,.104],[.236,.063],[.232,.021],[.239,-.084],[.25,-.111],[.26,-.113]],76)
	turn(cut,alloy,[[.264,.107],[.261,.111],[.256,.1115],[.253,.1095]],76)
	turn(cut,edge,[[.26,-.113],[.257,-.114],[.251,-.114]],68)
	// One valve per rim gives an asymmetric phase reference when scrubbing.
	const [vx,vy] = P(.192,.242,0)
	boss(dark,black,vx,vy,[[.0073,.093],[.0073,.106],[.0049,.108]],12)
	boss(cut,0xb5a38a,vx,vy,[[.0049,.108],[.0049,.116]],12)
	boss(dark,graphite,vx,vy,[[.0056,.116],[.0056,.122],[.0047,.123],[0,.123]],10)
	turn(dark,0x323940,[[.08,.073],[.083,.081],[.079,.098],[.063,.106],[.038,.104],[.032,.099],[0,.099]],52)
	turn(cut,edge,[[.039,.104],[.036,.107],[.034,.107]],40)
	turn(dark,black,[[.034,.105],[.03,.108],[0,.108]],40)
	for (let k=0;k<5;k++) {
		const a = k*tau/5
		for (const d of [-1,1]) spoke(dark,cut,a,d)
		dark.patch(0x30373d,6,3,(u,v) => {
			const w = .258-.027*Math.sin(v*Math.PI)
			return P(a+.143+v*.053+(2*u-1)*w,.182 + v*.061 + .032*Math.sin(u*Math.PI),.082 + v*.009)
		})
		const [x,y] = P(a + Math.PI/5,.056,0)
		for (const [skin,c,r,h,n] of [
			[dark,black,.013,.109,12], [cut,0x929da4,.009,.111,6], [dark,graphite,.004,.1115,6],
		] as const) {
			skin.patch(c,n,1,(u,v) => [x+Math.cos(u*tau)*r*v,y+Math.sin(u*tau)*r*v,h],true)
		}
	}
}

const radialRows = 18
const sweptInner = .102, sweptOuter = .185
const step = tau / radialRows
const boreAngle = (i: number) => .071 + i*.054
const boreRadius = (i: number) => .114 + i*.0205

/** Polar UVs repeat one 20° sector. The fourth channel cuts the drilling through the swept face.
 * The same luminance modulates reflected and false-colour light so machine marks survive heating.
 */
function sweptFinish() {
	const w = 128, h = 256, texels = new Uint8Array(w*h*4)
	let state = 203
	const noise = () => {
		state = (Math.imul(state,1664525) + 1013904223) >>> 0
		return state / 4294967296 - .5
	}
	for (let y=0; y<h; y++) {
		const v = (y+.5)/h, r = lerp(sweptInner,sweptOuter,v)
		const turn = 182 + noise()*42 + Math.sin(v*tau*23)*6 + Math.cos(v*tau*7)*8
		const score = [ .082,.251,.421,.613,.718,.913 ].some(a => Math.abs(a-v)<.0026)
		for (let x=0; x<w; x++) {
			const angle = step * (x+.5)/w
			let d = 1
			for (let j=0; j<4; j++) {
				const a = (angle-boreAngle(j))*r, b = r-boreRadius(j)
				d = Math.min(d,a*a+b*b)
			}
			d = Math.sqrt(d)
			const bevel = 1 - ease(d,.00376,.00504)
			const shade = (score ? 135 : turn) + noise()*19
			const gray = Math.round(lerp(shade,89,bevel))
			const k = (y*w+x)*4
			texels[k] = texels[k+1] = texels[k+2] = gray
			texels[k+3] = d<.00375 ? 0 : 255
		}
	}
	const texture = new DataTexture(texels,w,h)
	texture.wrapS = RepeatWrapping
	texture.repeat.set(radialRows,1)
	texture.magFilter = LinearFilter
	texture.minFilter = LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.anisotropy = 4
	texture.needsUpdate = true
	return texture
}

/** Off-axis lathe, with optional hexagonal flats. Facing Z is outboard. */
function boss(g: Skin, finish: number, x: number, y: number, path: RZ[], n=16) {
	g.patch(finish,n,path.length-1,(u,v) => {
		const [r,z] = path[Math.round(v*(path.length-1))]
		return [x+Math.cos(tau*u)*r,y+Math.sin(tau*u)*r,z]
	},true)
}

/** Each flank is an actual helical strip. The thread relief is restricted to the inspection view. */
function thread(g: Skin,x: number,y: number,r: number,z: number,length: number,turns: number) {
	const pitch = length/(turns+1)
	g.patch(0xa9b3bb,turns*12,2,(u,v) => {
		const a = tau*u*turns, crest = r + (1-Math.abs(v*2-1))*.00078
		return [x+Math.cos(a)*crest,y+Math.sin(a)*crest,z+pitch*(turns*u+v)]
	})
}

function hub(hat: Skin, fine: Skin) {
	// A continuous neck into the bearing, a stepped bell, then a separate flat wheel seat.
	// Hard breaks between strips preserve the change of turning angle at the shoulders.
	turn(hat,0x484f56,[[.054,-.048],[.067,-.048],[.071,-.028],[.082,.006],[.102,.015]],40)
	turn(hat,0x50565d,[[.102,.015],[.101,.044],[.099,.047],[.086,.047]],64)
	turn(hat,0xbfc4c6,[[.101,.044],[.1002,.0453],[.0989,.0458]],68)
	turn(hat,0x626b73,[[.086,.047],[.083,.049],[.079,.057],[.077,.0585]],56)
	turn(hat,0xc2c7c9,[[.077,.0585],[.075,.060],[.073,.060]],64)
	turn(hat,0x92989e,[[.073,.060],[.035,.060]],64)
	turn(hat,0x282f38,[[.038,.0602],[.035,.0602],[.034,.063]],50)
	turn(hat,0xc8cdd1,[[.035,.062],[.034,.069],[.032,.071],[.028,.071]],48)
	turn(hat,0x20252b,[[.028,.071],[.027,.067],[.022,.067]],44)
	turn(hat,0x848e96,[[.025,.068],[.024,.072],[.018,.072]],44)
	// Drive flange washer, hex nut, threaded axle tip and a recessed socket.
	turn(hat,0xadb2b3,[[.021,.072],[.022,.074],[.022,.083],[.02,.085],[.012,.085]],6)
	turn(hat,0x39424a,[[.0125,.084],[.0125,.089],[.011,.090],[0,.090]],20)
	turn(fine,0x10161d,[[.007,.09015],[0,.09015]],6)
	turn(fine,0xc4ced2,[[.012,.09],[.0115,.0903],[.0075,.0903]],28)
	thread(fine,0,0,.0125,.084,.005,3)
	for (const r of [.039,.041,.0685,.072]) {
		turn(fine,0x48535d,[[r,.06015],[r+.00065,.06015]],68)
	}
	for (let i=0;i<5;i++) {
		// Same 112 mm bolt circle as the corresponding holes in each removable rim.
		const a = (i+.5)*tau/5
		const [x,y] = P(a,.056,0)
		boss(hat,0x1b2025,x,y,[[.012,.06035],[.008,.06035]],14)
		boss(hat,0x808993,x,y,[[.009,.0604],[.0085,.063],[.006,.064]],12)
		boss(hat,0x545c61,x,y,[[.0061,.063],[.0061,.097],[.005,.098],[0,.098]],12)
		thread(fine,x,y,.0061,.066,.031,14)
		boss(fine,0xd6d8d8,x,y,[[.0062,.097],[.0051,.0982],[.004,.0982]],14)
		boss(fine,0x727d86,x,y,[[.004,.0982],[0,.0982]],12)
	}
	// Retaining fasteners sit in a cooler, darker ring between the bell and the swept area.
	for (let i=0;i<10;i++) {
		const [x,y] = P(i*tau/10,.092,0)
		boss(fine,0x171d21,x,y,[[.0056,.04725],[.004,.04725]],12)
		boss(fine,0xb9b6ad,x,y,[[.0043,.0473],[.0043,.0492],[.0038,.05],[0,.05]],10)
		boss(fine,0x121922,x,y,[[.0022,.0502],[0,.0502]],6)
	}
}

function brakeDisc(rotor: Skin, hat: Skin, fine: Skin) {
	hub(hat,fine)
	for (const z of [.044,.015]) {
		const s = z > .02 ? 1 : -1
		turn(rotor,0xbfc5ca,[[sweptInner,z],[sweptOuter,z]],108)
		turn(hat,0xbac1c5,[[.185,z],[.187,z],[.188,z-s*.001]],90)
		turn(hat,0x6e7980,[[.188,z-s*.001],[.188,z-s*.007]],90)
		turn(hat,0x30363b,[[.101,z],[.102,z]],72)
		turn(hat,0x0d1216,[[.101,z-s*.006],[.188,z-s*.006]],72)
	}
	turn(hat,0x13171c,[[.173,.021],[.173,.038]],64)
	for (let i=0; i<54; i++) {
		hat.patch(0x8b939a,1,1,(u,v) => P(i*tau/54+.049*u,.187,.022+v*.015))
		hat.patch(0x4b5459,1,1,(u,v) => P(i*tau/54-.027*u,.187-.015*u,.022+v*.015))
	}
	// In the close view front-facing countersinks catch a highlight. Their bores end in the vent cavity.
	for (let i=0; i<radialRows; i++) {
		for (let j=0; j<4; j++) {
			const [x,y] = P(i*step+boreAngle(j),boreRadius(j),0)
			boss(fine,0x7b8791,x,y,[[.00443,.04413],[.00356,.04413],[.00307,.04343]],10)
			boss(fine,0x1c2022,x,y,[[.00307,.04343],[.00307,.0379]],10)
		}
	}
}

function brakes(caliper: Skin, pads: Skin, hardware: Skin) {
	const red = 0xd43222
	const section: RZ[] = [
		[.148,.051],[.144,.056],[.144,.063],[.148,.068],[.153,.071],[.161,.072],[.181,.072],
		[.187,.070],[.192,.066],[.199,.066],[.207,.060],[.210,.054],
		[.21,.004],[.207,-.002],[.197,-.009],[.156,-.009],[.148,-.003],[.148,.007],
	]
	const azimuth = .23
	const point = (u: number, v: number): XYZ => {
		const t = Math.abs(u*2-1), [r,z] = section[Math.round(v*(section.length-1))]
		const end = ease(t,.745,1)
		const waist = ease(t,.29,.08)
		const radius = lerp(r,.185,.59*end) + .002*waist*ease(r,.168,.143)
		return P(azimuth + lerp(-.524,.524,u), radius, z-.005*end-.003*waist)
	}
	caliper.patch(red,24,section.length-1,point)
	for (const i of [0,1]) {
		caliper.patch(0xac2118,1,section.length-1,(u,v) => u ? point(i,v) : P(azimuth + lerp(-.524,.524,i),.19,.03))
	}
	// Piston castings, a bridge recess and retaining spring. All of these stay fixed on the knuckle.
	for (const s of [-1,1]) {
		const [x,y] = P(azimuth+s*.258,.165,0)
		boss(caliper,0xe03b2f,x,y,[[.022,.065],[.021,.07],[.019,.075],[.016,.076],[0,.076]],20)
		boss(hardware,0xa3221b,x,y,[[.016,.0761],[.015,.0761]],20)
		boss(hardware,0xc92c20,x,y,[[.0148,.0763],[0,.0763]],20)
		const [bx,by] = P(azimuth+s*.368,.188,0)
		boss(hardware,0x221e1d,bx,by,[[.0075,.068],[.007,.072],[.005,.072]],16)
		boss(hardware,0xc4c6c4,bx,by,[[.005,.071],[.005,.074],[.004,.075],[0,.075]],12)
		boss(hardware,0x24292b,bx,by,[[.00255,.0752],[0,.0752]],6)
		caliper.patch(0x9e241c,9,1,(u,v) => P(azimuth+s*(.144+.21*u),.1945+.002*v,.0666))
		caliper.patch(0xb3231a,10,1,(u,v) => P(azimuth+s*(.095+.3*u),.2102,.027+.002*v))
	}
	caliper.patch(0x501511,8,3,(u,v) => P(azimuth+lerp(-.112,.112,u),.15+.04*v,.0712))
	caliper.patch(0x16191c,8,3,(u,v) => P(azimuth+lerp(-.095,.095,u),.153+.034*v,.0716))
	for (const s of [-1,1]) {
		hardware.tube(0xa5a99e,.00165,8,t=>P(azimuth+s*(.084-.043*Math.sin(Math.PI*t)),.15+.04*t,.0728+.003*Math.sin(Math.PI*t)),7)
		hardware.tube(0x4f5457,.0017,7,t=>P(azimuth+lerp(-.105,.105,t),.17+.009*s,.0738),7)
	}
	// Thin friction lining against the disk and a scalloped steel backing plate behind it.
	const pad = (u: number,v: number,z: number) => {
		const chamfer = ease(Math.abs(2*u-1),.75,1)
		return P(azimuth+lerp(-.393,.393,u),lerp(.108+.012*chamfer,.181-.009*chamfer,v),z)
	}
	caliper.patch(0x171617,16,1,(u,v) => pad(u,v,.011))
	pads.patch(0x443c35,16,1,(u,v) => pad(u,v,.049))
	pads.patch(0x1d2126,16,1,(u,v) => pad(u,0,.045+.004*v))
	pads.patch(0x595d5f,16,1,(u,v) => pad(u,.06+.94*v,.051))
	pads.patch(0x292f34,16,1,(u,v) => pad(u,.083+.91*v,.0513))
	pads.patch(0x737876,12,1,(u,v) => pad(.17+.66*u,.127+.024*v,.0516))
	for (const i of [0,1]) {
		pads.patch(0x332e29,1,1,(u,v) => pad(i,u,.045+.006*v))
		pads.patch(0x1b2024,2,1,(u,v) => pad(.12+.76*i+.017*u,.09+.82*v,.0518))
	}
	// Knuckle-side mounting ear and hydraulic connector.
	caliper.patch(0x781e17,6,2,(u,v) => P(azimuth+.264*u-.132,.182+.009*v,-.011))
	// In the inspection pose the flexible line returns to the upright's fixed union at (-1.31,.442,.736).
	const hose = (t: number): XYZ => [
		.178+.032*Math.sin(Math.PI*t)-.038*ease(t,.32,1), .044+.038*ease(t,.04,.95), -.006-.145*t,
	]
	hardware.tube(0x171a1c,.007,16,hose,8)
	hardware.tube(0xb1b7ba,.009,4,t => hose(.008+.12*t),8)
	hardware.tube(0x8f9ca4,.009,4,t => hose(.927+.083*t),8)
}

export function createWheels() {
	const root = new Group()
	root.name = 'wheels'
	const tread = new Skin(), sidewall = new Skin(), dark = new Skin(), cut = new Skin()
	const rotor = new Skin(), hat = new Skin(), caliper = new Skin(), pads = new Skin()
	const fine = new Skin(), hardware = new Skin()
	tire(tread,sidewall)
	wheel(dark,cut)
	brakeDisc(rotor,hat,fine)
	brakes(caliper,pads,hardware)
	const map = treadMap(), tracks = sweptFinish()
	function batch(label: string, g: Skin, metalness: number, roughness: number, texture = false) {
		const base = {vertexColors:true,side:DoubleSide,metalness,roughness} as const
		const material = label==='rotors' ? new MeshPhysicalMaterial({
			...base,map:tracks,emissiveMap:tracks,alphaTest:.5,anisotropy:.66,
		}) : label==='calipers' ? new MeshPhysicalMaterial({
			...base,clearcoat:.38,clearcoatRoughness:.192,
		}) : new MeshStandardMaterial({
			...base,...(texture ? {map,bumpMap:map,bumpScale:.0017} : {}),
		})
		const m = new InstancedMesh(g.geometry(),material,4)
		m.name = label
		m.instanceMatrix.setUsage(DynamicDrawUsage)
		m.frustumCulled = false
		root.add(m)
		return m
	}
	const rims = [
		batch('tread',tread,.01,.76,true),batch('sidewalls',sidewall,.018,.616),
		batch('castings',dark,.564,.302),batch('milled edges',cut,.847,.219),
	]
	const discs = [batch('rotors',rotor,.76,.316),batch('hubs',hat,.71,.305)]
	const colorDisc = thermalPaint(discs[0].material)
	const fixed = batch('calipers',caliper,.36,.293), friction = batch('pads',pads,.36,.51)
	// Only one front brake is brought up to the lens. All four share the swept finish.
	const relief = new Mesh(fine.geometry(),new MeshStandardMaterial({
		vertexColors:true,side:DoubleSide,metalness:.73,roughness:.298,
	}))
	const clip = new Mesh(hardware.geometry(),new MeshStandardMaterial({
		vertexColors:true,side:DoubleSide,metalness:.58,roughness:.313,
	}))
	relief.name = 'countersinks and threads'
	clip.name = 'retainer and fasteners'
	root.add(relief,clip)
	const all = [...rims,...discs,fixed,friction]
	const m = new Matrix4(), flipped = new Matrix4().makeRotationY(Math.PI)
	let angle = NaN, gap = NaN, pressure = NaN, focus = NaN, lensSide = 1
	function update(angleRad: number, brake01: number, explode01: number, close = 0, brakeC = 23, side = 1, map = close) {
		colorDisc(brakeC, map)
		const moving = angleRad !== angle || gap !== explode01 || focus !== close || lensSide !== side
		const braking = pressure !== brake01 || gap !== explode01
		if (!moving && !braking) return
		angle = angleRad
		gap = explode01
		focus = close
		pressure = brake01
		relief.visible = clip.visible = close>.01
		lensSide = side
		if (relief.visible) {
			// Use precisely the same transforms as the selected disc and
			// caliper below, even on the opposite side of the car.
			clip.position.set(-1.45,.36,side*(.812+.075*gap))
			relief.position.copy(clip.position)
			const flip = side < 0 ? Math.PI : 0
			clip.rotation.set(0,flip,side < 0 ? .46-Math.PI : 0,'ZYX')
			relief.rotation.set(0,flip,angle,'ZYX')
		}
		for (let i=0;i<4;i++) {
			const x = i < 2 ? -1.45 : 1.45, s = i%2 ? -1 : 1
			const z = .812 + .075*gap
			if (moving) {
				m.makeRotationZ(angle)
				if (s < 0) m.multiply(flipped)
				m.setPosition(x,.36,s*(.812+.45*gap+(i<2 && s===side ? 1.42*focus : 0)))
				for (const g of rims) g.setMatrixAt(i,m)
				m.setPosition(x,.36,s*z)
				for (const g of discs) g.setMatrixAt(i,m)
			}
			if (braking) {
				// The caliper stays on its bracket while the disk rotates. Show pad take-up in a slow close-up.
				m.makeRotationZ(s*x<0 ? 0 : s*(Math.PI-.46))
				if (s<0) m.multiply(flipped)
				m.setPosition(x,.36,s*z)
				fixed.setMatrixAt(i,m)
				m.setPosition(x,.36,s*(z-.001*brake01))
				friction.setMatrixAt(i,m)
			}
		}
		for (const g of all) if (g===fixed || g===friction ? braking : moving) g.instanceMatrix.needsUpdate = true
	}
	update(0,0,0)
	return {root,update}
}
