import * as T from 'three'
import {Machining, alloy, bright, copper, exposure, group, pbr, polar, shadow, steel, tau, turned} from './edrive-geometry'
import {
	AXLE, COUNTER, FINAL, FINAL_LINE, FIRST, FIRST_LINE, MOTOR, gearProfile, toothPhase,
	type DrivePose, type Stage,
} from './edrive-kinematics'

/** An involute strip swept through the face width. Both members use the same
 * normal module and opposite hands, so phase is correct at every axial slice. */
function gear(m: Machining, stage: Stage, line: number, pinion: boolean) {
	const g = gearProfile(stage, pinion)
	const phase = toothPhase(line, stage, pinion)
	const {z, width} = stage
	const start = Math.max(g.base, g.root)
	const outline: [number, number][] = []
	for (let tooth=0; tooth<g.teeth; tooth++) {
		const a = phase + tooth*tau/g.teeth
		outline.push([g.root, a-Math.PI/g.teeth])
		for (const direction of [-1, 1]) {
			if (direction < 0 && g.root < g.base) outline.push([g.root, a-g.halfAngle(start)])
			for (let i=0; i<=4; i++) {
				const r = start + (g.tip-start) * (direction < 0 ? i : 4-i) / 4
				outline.push([r, a+direction*g.halfAngle(r)])
			}
			if (direction > 0 && g.root < g.base) outline.push([g.root, a+g.halfAngle(start)])
		}
	}
	const rim = g.root - (pinion ? 5 : 9)
	const positions: number[] = [], indices: number[] = []
	const points = outline.length
	const stations = [-width/2,-width/2+.48,-width/4,0,width/4,width/2-.48,width/2]
	const slices = stations.length-1
	for (let row=0; row<=slices; row++) {
		const w = stations[row]
		const bevel = row===0 || row===slices ? .42 : 0
		for (let i=0; i<points; i++) {
			const [r,a] = outline[i]
			positions.push(...polar(r-bevel,a+g.twist(w),w))
			if (row === slices) continue
			const u = row*points+i, v = row*points+(i+1)%points
			indices.push(u,v,u+points, v,v+points,u+points)
		}
	}
	// Split the side faces at the edge of the teeth for a clean specular break.
	for (const face of [-1,1]) {
		const shift = positions.length/3, w = face*width/2
		for (let i=0; i<points; i++) {
			const [r,a] = outline[i]
			positions.push(...polar(rim,a+g.twist(w),w), ...polar(r-.42,a+g.twist(w),w))
			const u = shift+2*i, v = shift+2*((i+1)%points)
			if (face > 0) indices.push(u,u+1,v, u+1,v+1,v)
			else indices.push(u,v,u+1, u+1,v,v+1)
		}
	}
	const geometry = new T.BufferGeometry()
	geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3))
	geometry.setIndex(indices)
	geometry.computeVertexNormals()
	m.add(geometry, pinion ? 0xc18d58 : 0xbac9d5, 0,0,z)
	if (pinion) {
		m.ring(15, rim+.15, z-width/2+1, z+width/2-1, steel,40,1.6)
		m.ring(14, rim-4, z-width/2-1, z+width/2+1, alloy,40,1)
		// Enamel witness marks share the shaft transform, never the housing.
		m.box(0,21,z-width/2-1.6,5,10,1.8,stage===FIRST?0xffa238:0x2468a1)
		return
	}
	const big = stage === FINAL
	const hub = big ? 57 : 32
	const bore = big ? 51 : 17
	const web = new T.Shape()
	web.absarc(0,0,rim+.25,0,tau,false)
	const hole = (x: number, y: number, r: number) => {
		const p = new T.Path()
		p.absarc(x,y,r,0,tau,true)
		web.holes.push(p)
	}
	hole(0,0,bore)
	const count = big ? 9 : 7
	const radius = (hub+rim)/2
	for (let i=0; i<count; i++) {
		const a = i*tau/count
		hole(radius*Math.cos(a),radius*Math.sin(a),big ? 11 : 17)
		m.socket(radius*Math.cos(a+Math.PI/count),radius*Math.sin(a+Math.PI/count),z-8.5,4.4,-1)
	}
	m.add(new T.ExtrudeGeometry(web, {depth:16, bevelEnabled:true, bevelSegments:1, bevelSize:.55, bevelThickness:.55, curveSegments:10}), 0x52677d,0,0,z-8)
	m.ring(bore,hub,z-width/2-2,z+width/2+2,alloy,48,1.4)
	m.ring(rim-4,rim+.4,z-width/2+.6,z+width/2-.6,0x99a9b6,64,.9)
	m.ring(rim-10,rim-7,z-9,z-8,bright,64)
	m.ring(rim-2,rim-.2,z-width/2+.2,z-width/2+1.8,shadow,64)
	m.ring(hub-3,hub-1,z-width/2-2.3,z-width/2-2,steel,48)
	m.ring(hub,hub+2,z-9,z-8,bright,64)
	m.box(hub+5,-1.25,z-9.5,8,2.5,2,copper)
	m.box(0,rim-5,z-width/2-1.25,8,14,2.7,big?0xe87523:0x2468a1)
}

// Darken the valleys between teeth and the recess behind each boss. The
// highlights stay coupled to the metal while the tooth faces turn.
function toothShade(m:Machining, stage:Stage, pinion:boolean) {
	const {tip,root}=gearProfile(stage,pinion)
	m.occlude((x,y,z,nz)=>{
		const axial=Math.abs(z-stage.z)
		if (axial>stage.width/2+.15) return 1
		const radius=Math.hypot(x,y)
		if (radius>=root-.55) {
			const tipFraction=T.MathUtils.smoothstep(radius,root-.55,tip)
			return .46+.54*tipFraction+.13*Math.abs(nz)
		}
		if (pinion || axial>9.1) return 1
		const depth=T.MathUtils.smoothstep(axial,4,9)
		return .33+.67*depth*(.66+.34*Math.abs(nz))
	})
}

// Both side gears turn together in straight-line motion. The case and the
// cross-pin orbit as one; the two spider gears don't spin on the pin.
function differential(m: Machining) {
	const z = FINAL.z
	const cone = new T.CylinderGeometry(23,13,10,24)
	cone.rotateX(Math.PI/2)
	for (const sign of [-1,1]) {
		m.add(cone.clone(),steel,0,0,z+sign*21,0,sign>0 ? 0 : Math.PI)
		m.add(cone.clone(),0x9c744a,0,sign*21,z,0,-sign*Math.PI/2)
		m.ring(12,21,z+sign*29-4,z+sign*29+4,alloy,32,1)
		m.ring(17,26,z+sign*31-2,z+sign*31+2,steel,32,.8)
		for (let i=0; i<14; i++) {
			const a = tau*i/14 + (sign<0 ? Math.PI/14 : 0)
			const s = Math.sin(a), c = Math.cos(a)
			m.box(18*c,18*s,z+sign*19,13,3.5,4,bright,a,0,-sign*Math.PI/4)
			m.box(18*c,21*sign,z+18*s,12,4,3.5,copper,0,0,-a)
		}
		m.box(0,sign*40,z,20,29,18,alloy)
		m.socket(0,sign*45,z-9,5,-1)
	}
	cone.dispose()
	m.add(new T.CylinderGeometry(6,6,93,14),bright,0,0,z)
	m.ring(49,54,z-17,z+17,steel,56,1)
	for (let i=0; i<4; i++) {
		const a = i*Math.PI/2+Math.PI/4
		m.box(36*Math.cos(a),36*Math.sin(a),z+14,38,11,10,steel,a,0,.41)
	}
}

function halfShafts(m: Machining) {
	for (const sign of [-1,1]) {
		const sleeve = (lo: number, hi: number, radius: number, colour: number, edge=0) => {
			const a = sign*lo, b = sign*hi
			m.ring(0,radius,Math.min(a,b),Math.max(a,b),colour,24,edge)
		}
		sleeve(sign*FINAL.z+18,795,13,0x738290)
		sleeve(331,379,34,steel,2)
		sleeve(337,343,35,bright,1)
		sleeve(714,783,38,steel,3)
		sleeve(719,727,39,bright,1)
		for (let i=0; i<12; i++) {
			const a = tau*i/12
			m.box(...polar(33,a,sign*359),3,4,26,bright,a)
			m.box(...polar(38,a,sign*752),3,4,38,alloy,a)
		}
		// Accordion CV boots taper from the cups onto the half-shaft.
		for (const end of [1,-1]) {
			const start = end>0 ? 378 : 715
			const profile: [number,number][] = [[12,sign*start]]
			for (let i=0; i<6; i++) {
				const r = 35-i*3
				const offset = sign*(start+end*i*12)
				profile.push([r-6,offset],[r,offset+sign*end*4],[r,offset+sign*end*6],[r-6,offset+sign*end*11])
			}
			profile.push([12,sign*(start+end*72)])
			m.turn(sign*end>0 ? profile : profile.reverse(),shadow,20)
			const z = start+71*end
			sleeve(z-3,z+3,18,alloy,1)
		}
		sleeve(485,607,15,shadow,2)
		sleeve(532,540,15.7,alloy)
		m.box(0,15,sign*588,3,1.3,32,copper)
	}
}

// Common tangent envelope around the three bearings and their gears.
function housingLoop(inset: number) {
	const points: T.Vector2[] = []
	const bearings = [{...AXLE,r:135},{...COUNTER,r:127},{...MOTOR,r:63}]
	for (let i=0; i<72; i++) {
		const c = Math.cos(tau*i/72), s = Math.sin(tau*i/72)
		const support = (b: typeof bearings[number]) => b.x*c+b.y*s+b.r
		const b = bearings.reduce((p,q) => support(q)>support(p) ? q : p)
		points.push(new T.Vector2(b.x+(b.r-inset)*c,b.y+(b.r-inset)*s))
	}
	return points
}

function casting(parent: T.Group) {
	const shell = new Machining(), cover = new Machining()
	const outline = housingLoop(0)
	const plate = (m: Machining, inset: number, z: number, depth: number, rgb: number, hollow = false) => {
		const shape = new T.Shape(housingLoop(inset))
		if (hollow) shape.holes.push(new T.Path(housingLoop(12).reverse()))
		else {
			const bore = new T.Path()
			bore.absarc(AXLE.x,AXLE.y,22,0,tau,true)
			shape.holes.push(bore)
		}
		m.add(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:1,bevelThickness:1,bevelSize:1,curveSegments:16}),rgb,0,0,z)
	}
	plate(shell,3,-170,14,0x303a45)
	plate(shell,3,-290,120,0x425168,true)
	plate(shell,5,-293,3,shadow,true)
	plate(shell,-1,-297,8,alloy,true)
	plate(cover,-1,-305,6,alloy)
	plate(cover,8,-313,7,steel)
	for (let i=0; i<outline.length; i+=4) {
		const a = i*tau/outline.length
		const x = outline[i].x-5*Math.cos(a), y = outline[i].y-5*Math.sin(a)
		shell.ring(2.8,6.5,-296,-171,alloy,10,0,x,y)
		shell.ring(0,4.2,-298.5,-297,steel,12,0,x,y)
		shell.ring(0,3.25,-298.8,-298.45,shadow,10,0,x,y)
		cover.socket(x,y,-306,5.2,-1)
	}
	for (const axis of [AXLE,COUNTER,MOTOR]) {
		const {x,y} = axis
		for (let k=0; k<8; k++) {
			const a = k*tau/8
			const len = axis===MOTOR ? 16 : 65
			cover.box(x+(38+len/2)*Math.cos(a),y+(38+len/2)*Math.sin(a),-316,len,4,7,alloy,a)
		}
		cover.ring(20,43,-323,-313,alloy,40,2,x,y)
		cover.ring(19,37,-324,-323,shadow,36,0,x,y)
		cover.ring(axis===AXLE ? 17 : 0,34,-327,-324,steel,36,1,x,y)
		cover.ring(27,29,-327.5,-327,bright,36,0,x,y)
	}
	shell.ring(17,36,-154,-140,steel,36,2,AXLE.x,AXLE.y)
	shell.ring(14,30,-140,-138,bright,36,1,AXLE.x,AXLE.y)
	shell.ring(13,21,-138,-134,shadow,36,0,AXLE.x,AXLE.y)
	// Carrier for the long-side intermediate axle bearing and mounting ears.
	shell.ring(16,33,124,162,steel,36,2,AXLE.x,AXLE.y)
	shell.ring(14,27,162,164,alloy,36,1,AXLE.x,AXLE.y)
	shell.ring(14,21,164,165,shadow,36,0,AXLE.x,AXLE.y)
	shell.box(1450,393,143,48,25,28,steel)
	shell.box(1450,394,-125,52,29,30,steel)
	// A dark, deep inner wall and a bright machined gasket ledge.
	shell.occlude((_x,_y,z)=>{
		if (z> -153) return 1
		return .28+.72*T.MathUtils.smoothstep(-z,172,298)
	})
	shell.mount(parent,'Reducer casting',pbr(.79,.35))
	return cover.mount(parent,'Reducer inspection cover')
}

export function transmission(parent: T.Group) {
	const base = group(parent,'Two-stage reduction and open differential')
	base.userData.evPart = 'gear'
	const cover = casting(base)
	const hidden = group(base,'9× reduction')
	const input = new Machining()
	gear(input,FIRST,FIRST_LINE,true)
	input.ring(0,16,-274,-113,steel,32,1)
	input.ring(0,12,-278,-274,bright,12,1)
	input.socket(0,0,-278,7,-1)
	toothShade(input,FIRST,true)
	const pinion = input.mount(hidden,'Input · 20',turned(.83,.23))
	pinion.position.set(MOTOR.x,MOTOR.y,0)
	const intermediate = new Machining()
	gear(intermediate,FIRST,FIRST_LINE,false)
	gear(intermediate,FINAL,FINAL_LINE,true)
	intermediate.ring(0,17,-277,-163,steel,32,1)
	intermediate.ring(0,14,-279,-277,bright,12,.6)
	intermediate.socket(0,0,-279,8,-1)
	toothShade(intermediate,FIRST,false)
	toothShade(intermediate,FINAL,true)
	const counter = intermediate.mount(hidden,'Countershaft · 60 + 20',turned(.82,.25))
	counter.position.set(COUNTER.x,COUNTER.y,0)
	const output = new Machining()
	gear(output,FINAL,FINAL_LINE,false)
	differential(output)
	toothShade(output,FINAL,false)
	const carrier = output.mount(hidden,'Final drive · 60',turned(.81,.26))
	carrier.position.set(AXLE.x,AXLE.y,0)
	const shafts = new Machining()
	halfShafts(shafts)
	const hubs = shafts.mount(base,'CV joints and half-shafts',pbr(.52,.34))
	hubs.position.set(AXLE.x,AXLE.y,0)
	return ({wheelAngle,motorAngle,cut}: DrivePose) => {
		hubs.rotation.z = wheelAngle
		hidden.visible = cut>.001
		if (hidden.visible) {
			pinion.rotation.z = motorAngle
			counter.rotation.z = -motorAngle*FIRST.small/FIRST.large
			carrier.rotation.z = wheelAngle
		}
		cover.position.z = -35*cut
		exposure(cover,1-cut)
	}
}
