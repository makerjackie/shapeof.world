import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {Machining, alloy, amber, bright, copper, group, milled, pbr, shadow, steel, type Point} from './edrive-geometry'
import {electricalPhase, phaseCurrent, PHASE_COLORS, type DrivePose} from './edrive-kinematics'
import {tracer} from './fabrication'

const graphite = 0x1b2532, pcb = 0x214261, terminal = 0xb26632
const half = Math.PI/2
const socketZ = [-68,20,108]

function basePlate(parent: T.Group) {
	const cast = new Machining()
	cast.add(new RoundedBoxGeometry(365,17,403,1,5),steel,1322.5,416.5,48.5)
	for (const side of [-1,1]) {
		const x = 1322.5+side*178.5, z = 48.5+side*197.5
		cast.box(x,465,48.5,8,84,391,0x778493)
		cast.box(x,436,48.5,10,9,394,steel)
		cast.box(x,500,48.5,10,7,394,bright)
		for (let i=0;i<7;i++) {
			const z=-109+i*52
			cast.box(x+side*6,470,z,6,59,4,steel)
			cast.box(x+side*9,472,z,1,52,2,bright)
		}
		cast.box(1322.5,465,z,365,84,8,0x738192)
		cast.box(x,507,48.5,9,3,395,shadow)
		cast.box(1322.5,507,z,365,3,9,shadow)
		for (let i=0; i<14; i++) {
			cast.box(1162+i*24.7,449,z+side*7,4,62,8,steel)
			cast.box(1162+i*24.7,479,z+side*7,4,3,8,bright)
		}
		// A pair of cast feet positively ties the controller to the motor cradle.
		cast.box(1460,406,side>0 ? 143 : -125,86,22,37,steel)
	}
	for (let i=0; i<2; i++) {
		const port = (z:number,y:number,dc:boolean) => {
			const radius = dc ? 20 : 16
			const end = dc ? 1108 : 1111
			cast.add(new T.CylinderGeometry(radius+3,radius+3,10,8),steel,1138,y,z,half)
			cast.add(new T.CylinderGeometry(radius,radius,30,16),dc ? amber : 0x32435a,end+15,y,z,half)
			cast.add(new T.CylinderGeometry(radius+1,radius+1,7,14),dc ? graphite : bright,end+6,y,z,half)
			cast.box(1126,y+radius,z,13,4,12,dc ? shadow : steel)
		}
		port(97+i*48,465,true)
		port(-112+i*50,447,false)
	}
	// Coolant connections to the water jacket on the underside of the motor.
	for (let i=0; i<2; i++) {
		const z = -104 + i*47
		cast.pipe([[1498,425,z],[1530,420,z],[1544,337,z],[1555,299,z],[1589,294,z]],11,i ? steel : 0x1d3440)
		cast.add(new T.CylinderGeometry(15,15,22,12),bright,1570,297,z,half)
	}
	cast.mount(parent,'Liquid-cooled aluminium base and gland seals',milled(.68,.356))
}

function cover(parent:T.Group) {
	const lid = new Machining()
	lid.add(new RoundedBoxGeometry(369,11,406,1,5),alloy,0,6,197)
	lid.add(new RoundedBoxGeometry(338,10,375,1,4),0x929899,0,13,197)
	for (let i=0; i<15; i++) {
		const x = (i-7)*21
		const length = i>4 && i<10 ? 207 : 335
		lid.box(x,21,25+length/2,5,8,length,alloy)
		lid.box(x-1.4,25,25+length/2,1,1,length,bright)
	}
	// Perimeter gasket, stiffening ribs and captive screw bosses on the underside.
	lid.add(new RoundedBoxGeometry(322,4,357,1,1.9),steel,0,-1,197)
	for(let i=0;i<5;i++) {
		lid.box(0,-4,44+i*76,310,5,4,alloy)
		lid.box(-167+i*83.5,-3,197,3,4,357,alloy)
	}
	for (const side of [-1,1]) {
		lid.box(side*166,-1,197,5,3,379,shadow)
		lid.box(0,-1,197+side*187,334,3,5,shadow)
		for (let i=0; i<5; i++) {
			const bolt = (x:number,z:number) => {
				lid.add(new T.CylinderGeometry(5.8,5.8,5,10),steel,x,-1,z)
				lid.add(new T.CylinderGeometry(3,3,12,8),bright,x,-3,z)
				lid.add(new T.CylinderGeometry(6.5,6.5,2,12),steel,x,12,z)
				lid.add(new T.CylinderGeometry(5,5,4,6),bright,x,15,z)
				lid.add(new T.CylinderGeometry(2.4,2.4,1,6),shadow,x,17,z)
			}
			bolt(side*176,3+i*97)
			if (i>0 && i<4) bolt(-172+i*86,197+side*194)
		}
	}
	// High-voltage warning, modelled as a two-layer enamel badge.
	const badge = (xy: number[][],y:number,rgb:number) => {
		const s = new T.Shape(xy.map(([x,z])=>new T.Vector2(x,-z)))
		lid.add(new T.ShapeGeometry(s),rgb,0,y,304,0,-half)
	}
	badge([[0,-49],[-53,38],[53,38]],19,shadow)
	badge([[0,-40],[-44,33],[44,33]],19.35,0xffb421)
	badge([[2,-24],[-9,3],[2,3],[-5,26],[14,-4],[3,-4],[11,-24]],19.7,shadow)
	const finish=milled(.69,.315)
	const panel = lid.mount(parent,'Lift-off inverter lid',finish)
	panel.position.set(1322.5,509,-148)
	return {panel,finish}
}

function dcLink(board:Machining) {
	board.box(1233,434,24,155,12,286,graphite)
	for (let i=0; i<2; i++) {
		const x=1187+i*55
		for (let j=0;j<5;j++) {
			const z=-85+j*53
			board.add(new T.CylinderGeometry(24,24,56,20),0x1b3644,x,464,z)
			board.add(new T.CylinderGeometry(22.5,22.5,3,20),steel,x,493,z)
			board.add(new T.CylinderGeometry(20,20,2,20),alloy,x,495,z)
			board.box(x-6,496,z,3,2,24,shadow)
			board.box(x+6,496,z,3,2,24,shadow)
			board.box(x,496,z,12,2,2,shadow)
		}
		const z=97+48*i
		board.box(1156,468,z,9,48,22,amber)
		board.box(1219+9.5*i,500+4*i,z,134+19*i,3,12,terminal)
		board.box(1156,482,z,8,39,12,copper)
		board.box(1280+i*19,478,23,13,8,278,copper)
		board.box(1280+i*19,491,z,11,26,11,terminal)
	}
	for(let i=0;i<4;i++) {
		const z = -88+78*i
		board.box(1289,483,z,37,5,9,shadow)
		for(const x of [1279,1299]) board.add(new T.CylinderGeometry(3,3,3,6),bright,x,487,z)
	}
}

function driverBoard(board: Machining) {
	board.box(1322,481,201,316,4,62,pcb)
	for (let i=0;i<15;i++) {
		const x=1174+21*i
		board.box(x,484,201,1,.7,45,0xb99d7f)
		for(const z of [181,222]) {
			board.box(x,485,z,15,5,6,steel)
			board.box(x,486,z,10,6,6,0xd9bd90)
		}
	}
	for(let i=0;i<4;i++) {
		const x = 1204 + i*78
		board.box(x,487,201,37,8,22,shadow)
		board.box(x,491,201,23,1,13,graphite)
		for(let j=0;j<8;j++) board.box(x-15+j*4.3,485,201,1.8,3,31,alloy)
		board.add(new T.CylinderGeometry(8,8,13,12),steel,x+30,490,201)
		board.add(new T.CylinderGeometry(7,7,1,12),bright,x+30,497,201)
	}
	for(const x of [1175,1434]) for (const z of [187,213]) {
		board.add(new T.CylinderGeometry(4,4,60,8),alloy,x,458,z)
		board.add(new T.CylinderGeometry(2,2,8,6),shadow,x,486,z)
	}
}

function bridge(board: Machining, z: number) {
	// A phase leg has two switches between the laminated DC rails. The output
	// leaves the midpoint of the pair through an isolating feedthrough.
	board.box(1395,452,z,160,49,80,graphite)
	board.box(1395,477,z,151,4,74,alloy)
	board.box(1395,481,z,145,5,68,0xbab9ae)
	for (let i=0; i<2; i++) {
		const x=1348+i*65
		const busZ=z-26+i*52
		board.box((x+1280+i*19)/2,488,busZ,x-1280-i*19,4,10,terminal)
		board.box(1280+i*19,484,busZ,11,11,10,copper)
		board.box(x,484,z,52,3,46,copper)
		board.box(x,488,z,39,4,39,shadow)
		for (const sign of [-1,1]) {
			board.box(x+sign*8,491,z,13,2,29,0x475b6e)
			for (let j=0; j<3; j++) {
				const xx=x+sign*8+(j-1)*3
				board.pipe([[xx,492,z+7],[xx,497,z+11],[xx,497,z+19],[xx,486,z+22]],.7,bright,6,5)
			}
		}
	}
	board.box(1380,485,z,10,6,29,terminal)
	for(const dx of [1324,1379,1434]) {
		board.add(new T.CylinderGeometry(3.4,3.4,3,8),steel,dx,485,z+30)
		board.add(new T.CylinderGeometry(1.65,1.65,1,6),shadow,dx,487,z+30)
	}
	board.box(1431,490,z-16,112,4,11,copper)
	board.box(1480,480,z,20,27,40,terminal)
	board.add(new T.CylinderGeometry(11,11,4,16),steel,1480,495,z)
	board.add(new T.CylinderGeometry(7,7,7,6),bright,1480,499,z)
	board.add(new T.CylinderGeometry(3.4,3.4,1,6),shadow,1480,503,z)
}

function phaseLead(parent:T.Group, shell:Machining, z:number, leg:number) {
	const path: Point[]=[[1503,475,z],[1545,475,z],[1580,496,z],[1610,499,z],[1657,460,z]]
	shell.pipe(path,12.5,amber,20,12)
	for (const [x,r,w,rgb] of [[1508,20,18,steel],[1519,17,10,shadow],[1528,15,8,alloy]]) {
		shell.add(new T.CylinderGeometry(r,r,w,12),rgb,x,475,z,half)
	}
	shell.add(new T.CylinderGeometry(19,19,32,8),steel,1657,451,z,0,0,.73)
	shell.add(new T.CylinderGeometry(17,17,8,12),bright,1642,469,z,0,0,.73)
	shell.add(new T.CylinderGeometry(15,15,7,12),shadow,1638,474,z,0,0,.73)
	shell.add(new T.CylinderGeometry(16,16,13,12),shadow,1646,464,z,0,0,.73)
	const tint=new T.Color(PHASE_COLORS[leg])
	const pulse=tracer(path,14.1,tint.getHex(),1.3)
	parent.add(pulse.mesh)
	const pads = new Machining()
	// One phase indicator on the output lug, distinct from the switches.
	pads.box(1463,494,z-5,4.5,2.8,28,bright)
	pads.add(new T.CylinderGeometry(15.3,15.3,8,20),bright,1536,475,z,half)
	pads.add(new T.CylinderGeometry(15.7,15.7,6,20),bright,1634,478,z,0,0,.73)
	const mark=new T.MeshBasicMaterial({toneMapped:false})
	const light=pads.mount(parent,'Phase '+['U','V','W'][leg],mark)
	return (phase:number, load:number, open:number) => {
		const angle=phase-leg*tauThird
		const u=phaseCurrent(phase,leg)
		const intensity=Math.abs(u)*load
		// Integrating cos gives sin. The animated tracer reverses within each
		// AC cycle even when net power continues in the same direction.
		pulse.set(Math.sin(angle)*.83,.98*intensity)
		light.visible=open>.015
		if (light.visible) mark.color.copy(tint).multiplyScalar(.61+.83*intensity)
	}
}
const tauThird = 2*Math.PI/3

export function inverter(parent: T.Group) {
	const part = group(parent,'Three-phase traction inverter')
	part.userData.evPart = 'inverter'
	basePlate(part)
	const {panel:lid,finish}=cover(part)
	const board=new Machining(), cables=new Machining()
	dcLink(board)
	driverBoard(board)
	const legs=socketZ.map((z,i)=>{
		bridge(board,z)
		return phaseLead(part,cables,z,i)
	})
	cables.mount(part,'Three motor leads',pbr(.17,.46))
	const internal=board.mount(part,'DC link, three half bridges and gate drivers',pbr(.41,.34))
	return ({motorAngle, torque, open, field, recovery=0}: DrivePose) => {
		finish.color.setRGB(1-.85*recovery,1-.49*recovery,1)
		const a=T.MathUtils.smoothstep(open,0,.32)
		const b=T.MathUtils.smoothstep(open,.16,1)
		lid.position.y=509+41*a
		lid.position.z=-148-65*b
		lid.rotation.x=-1.73*b
		internal.visible=open>.001
		const phase=electricalPhase(motorAngle,torque)
		const strength=Math.min(1,Math.sqrt(Math.abs(torque)/150)) * Math.max(open,field)
		for (let i=0;i<legs.length;i++) legs[i](phase,strength,open)
	}
}
