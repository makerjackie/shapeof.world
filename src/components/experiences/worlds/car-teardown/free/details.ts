import * as T from 'three'
import { mergeOwned } from '../repeated-geometry'
import { box } from './hardware'

type Vec = T.Vector3Tuple
type Mount = (g: T.BufferGeometry, finish: string) => void

/** Walk the open boundaries of the actual v4 trimmed surfaces. The edge is
 * swept inward, with a short radius at the outer face and a flat return. */
export function returnEdge(g: T.BufferGeometry, glass: boolean) {
	const { position: p, normal: n } = g.attributes, ix = g.index!.array
	const edge = new Map<number,number>()
	const same = new Map<number,number>(), remap = new Int32Array(p.count)
	for (let i = 0; i < p.count; i++) {
		const key = Math.round(p.getX(i)*1e4) + 65536 * (Math.round(p.getY(i)*1e4) + 65536*Math.round(p.getZ(i)*1e4))
		remap[i] = same.get(key) ?? i
		same.set(key,remap[i])
	}
	for (let i = 0; i < ix.length; i += 3) for (let j = 0; j < 3; j++) {
		const a = remap[ix[i+j]], b = remap[ix[i+(j+1)%3]]
		if (a === b) continue
		const key = Math.min(a,b)*p.count + Math.max(a,b)
		if (!edge.delete(key)) edge.set(key, a*p.count+b)
	}
	const strip: number[] = []
	const profile = glass ? [[.0008,-.00065],[.0008,-.0046],[0,-.0055]] : [[.0012,-.0014],[0,-.008],[-.004,-.011]]
	const a = new T.Vector3(), b = new T.Vector3(), na = new T.Vector3(), nb = new T.Vector3()
	const side = new T.Vector3()
	for (const value of edge.values()) {
		const ia = Math.floor(value / p.count), ib = value % p.count
		a.fromBufferAttribute(p,ia); b.fromBufferAttribute(p,ib)
		na.fromBufferAttribute(n,ia); nb.fromBufferAttribute(n,ib)
		side.subVectors(b,a).cross(na).normalize()
		let u = a.toArray(), v = b.toArray()
		for (const [z,h] of profile) {
			const x = a.clone().addScaledVector(na,h).addScaledVector(side,z).toArray()
			const y = b.clone().addScaledVector(nb,h).addScaledVector(side,z).toArray()
			strip.push(...u,...x,...v,...v,...x,...y)
			u=x; v=y
		}
	}
	if (!strip.length) return
	const rim = new T.BufferGeometry()
	rim.setAttribute('position',new T.Float32BufferAttribute(strip,3))
	rim.computeVertexNormals()
	return rim
}

function shop(attach: Mount) {
	const bins = new Map<string,T.BufferGeometry[]>()
	function add(finish: string, g: T.BufferGeometry) {
		const bin = bins.get(finish) ?? []
		bin.push(g.index ? g.toNonIndexed() : g)
		if (g.index) g.dispose()
		bins.set(finish,bin)
	}
	const rod = (mat: string, x: number, y: number, z: number, r: number, h: number, sides = 10) =>
		add(mat, new T.CylinderGeometry(r,r*1.03,h,sides).translate(x,y,z))
	const wire = (mat: string, points: Vec[], radius: number, steps = 20) => {
		const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
		add(mat,new T.TubeGeometry(path, steps, radius, 7))
	}
	function finish() {
		for (const [name,items] of bins) attach(mergeOwned(items),name)
	}
	return { add, wire, rod, finish }
}

/** Weld flanges, mounting ears, seam bolts and two saddle straps. Leave
 * daylight down the tunnel between the original pressed crossmembers. */
export function frameDetails(attach: Mount) {
	const { add,rod,finish } = shop(attach)
	for (const k of [-1,1]) {
		for (const x of [-.62,-.2,.29]) {
			for (const z of [.275,.57]) {
				add('Stamp',box(.12,.023,.119,.008).translate(x,.263,z*k))
				rod('Machined',x,.281,z*k,.024,.011)
				rod('Iron',x,.289,z*k,.0125,.01,6)
			}
		}
		for (const x of [-1.49,1.47]) {
			add('Stamp',box(.24,.027,.096,.013).translate(x,.522,k*.444))
			for (const dx of [-.082,.082]) rod('Bright',x+dx,.538,k*.444,.015,.012,6)
		}
	}
	finish()
}

/** With v4's complete wheelhouse the battery posts were under the
 * upper cross tie. Set the tray back on the inner shoulder and take
 * both cables to the distribution block on the right-hand harness. */
export function supply(frame: Mount, loom: Mount) {
	const bracket = shop(frame)
	bracket.add('Stamp', box(.326, .016, .273, .006).translate(1.07, .467, .294))
	for (const x of [.95, 1.19]) {
		bracket.add('Stamp', box(.026, .031, .085, .008).translate(x, .446, .395))
		bracket.rod('Machined', x, .48, .396, .01, .011, 6)
	}
	bracket.finish()
	const { add, wire, rod, finish } = shop(loom)
	add('Graphite', box(.206, .057, .084, .009).translate(1.059, .626, .4))
	add('Panel', box(.186, .012, .072, .005).translate(1.059, .659, .4))
	for (const side of [-1, 1]) {
		const x = 1.07 + side * .075
		const route: Vec[] = [[x, .69, .28], [x, .709, .317], [x, .699, .369],
			[x - .008, .671, .393], [x - .008, .643, .398]]
		wire('Braid', route, .011)
		if (side === 1) wire('Copper', route.map(([x, y, z]) => [x + .01, y, z]), .0027)
		rod('Bright', x, .697, .28, .015, .009, 6)
		rod('Iron', x - .008, .67, .395, .016, .015, 8)
	}
	wire('Rubber', [[.964, .62, .39], [.905, .625, .393], [.819, .651, .407], [.742, .68, .418]], .013)
	finish()
}

/** Flexible loom in its released pose. The straight sill runs form two
 * folded loops, leaving the jacket, connector locks and terminals visible. */
export function foldedLoom(attach: Mount) {
	const { add, wire, finish } = shop(attach)
	for (const sign of [-1,1]) {
		const pts: Vec[] = [[-.61,.02,0],[-.65,.02,sign*.12],[-.33,.018,sign*.17],[.34,.024,sign*.195],
			[.53,.024,sign*.105],[.41,.022,sign*.042],[-.27,.034,sign*.062],[-.52,.034,sign*.035]]
		wire('Braid',pts,.017,54)
		wire('Copper',pts.map(([x,y,z])=>[x,y+.013,z+.01*sign]),.0032,54)
		for (const x of [-.32,-.15,.04,.24,.35]) {
			const z = sign*(.179+.039*x)
			add('Graphite',new T.CylinderGeometry(.021,.021,.023,10).rotateZ(Math.PI/2).translate(x,.021,z))
		}
		const branch: Vec[] = [[.38,.024,sign*.044],[.53,.032,sign*.042],[.627,.016,sign*.13],[.694,.016,sign*.16]]
		wire('Braid',branch,.012)
		add('Panel',box(.089,.039,.061,.007).translate(.70,.021,sign*.16))
		add('Caliper',box(.019,.013,.034,.003).translate(.702,.04,sign*.16))
		wire('Rubber',[[-.345,.022,sign*.062],[-.39,.046,sign*.107],[-.42,.052,sign*.176],[-.485,.026,sign*.245]],.008)
		add('Iron',box(.06,.039,.052,.006).translate(-.485,.021,sign*.241))
	}
	add('Graphite',box(.135,.052,.079,.009).translate(-.642,.032,0))
	for (let i = -2; i <= 2; i++) add('Copper',box(.035,.011,.005,.002).translate(-.719,.027,i*.013))
	finish()
}

/** Rear window shelf. In v4 the high stop light was suspended behind
 * the glazing. Bolt its housing into a turned-down rear header. */
export function header(attach: Mount) {
	const { add, rod, wire, finish } = shop(attach)
	const rim: Vec[] = [[-1.69,.974,-.55],[-1.759,.972,-.38],[-1.794,.972,0],[-1.759,.972,.38],[-1.69,.974,.55]]
	wire('Stamp', rim, .022)
	wire('Seal',rim.map(([x,y,z]) => [x,y+.021,z]),.009)
	for (const k of [-1,1]) {
		add('Stamp',box(.14,.018,.17,.006).rotateY(k*.31).translate(-1.665,.976,k*.506))
		rod('Iron',-1.699,.975,.208*k,.017,.06)
		rod('Shaft',-1.699,.998,.208*k,.009,.012,6)
	}
	add('Panel',box(.113,.029,.478,.009).translate(-1.735,.985,0))
	finish()
}

/** Telescopic jacket, clamp collar and gaiter over the original steering
 * shaft. The pivot stays at the v4 steering wheel centre. */
export function jacket(attach: Mount) {
	const { add, finish } = shop(attach)
	const tube = (mat: string, d: number, r: number, w: number, sides = 14) => {
		const g = new T.CylinderGeometry(r,r*.996,w,sides)
		g.rotateZ(-Math.PI / 2).translate(d,0,0).rotateZ(-.262).translate(.067,.807,0)
		add(mat,g)
	}
	tube('Aluminium',.129,.040,.172)
	tube('Panel',.098,.045,.064)
	tube('Stamp',.198,.055,.035)
	tube('Shaft',.027,.031,.031)
	tube('Iron',.013,.016,.012,6)
	for (let i = 0; i < 5; i++) tube('Rubber',.219+i*.01,.047-i*.003,.007)
	for (const side of [-1,1]) {
		add('Stamp',box(.068,.018,.054,.005).rotateZ(-.262).translate(.257,.756,.068*side))
		add('Bright',new T.CylinderGeometry(.01,.01,.023,6).translate(.255,.759,.077*side))
	}
	finish()
}

/** The belt follows the outer tangents of the crank pulley, alternator
 * and upper idler. A support line selects a pulley at each angle. */
function belt() {
	const wheels = [[.305, 0, .078], [.420, -.17, .038], [.535, 0, .058]]
	const outline = (extra: number) => {
		const polygon: T.Vector2[] = []
		for (let i = 0; i < 96; i++) {
			const a = 2 * Math.PI * i / 96, dy = Math.sin(a), dz = Math.cos(a)
			const reach = ([y,z,r]: number[]) => y*dy + z*dz + r
			const [y,z,r] = wheels.reduce((p,q) => reach(p) > reach(q) ? p : q)
			polygon.push(new T.Vector2(-z - (r+extra)*dz, y + (r+extra)*dy))
		}
		return polygon
	}
	const band = new T.Shape(outline(.005))
	band.holes.push(new T.Path(outline(0)))
	return new T.ExtrudeGeometry(band,{depth:.017, bevelSize:.0006, bevelSegments:1, bevelThickness:.0006})
		.rotateY(Math.PI/2).translate(1.824,0,0)
}

export function accessories(attach: Mount) {
	const {add,rod,wire,finish} = shop(attach)
	const shaft = (mat: string, x: number,y: number,z: number,r: number,length: number, sides = 22) => {
		add(mat,new T.CylinderGeometry(r,r,length,sides).rotateZ(Math.PI/2).translate(x,y,z))
	}
	add('Rubber',belt())
	shaft('Iron',1.815,.535,0,.035,.026)
	shaft('Graphite',1.834,.535,0,.058,.021,32)
	shaft('Machined',1.846,.535,0,.024,.009)
	shaft('Shaft',1.854,.535,0,.013,.013,6)
	for (const k of [-1,1]) {
		for (let i = 0; i < 4; i++) {
			const x = 1.416 + .096*i
			add('Graphite',box(.019,.051,.065,.006).translate(x,.698,k*.0325))
			if (k > 0) add('Stamp',box(.033,.006,.017,.002).translate(x,.74,.005))
			if (k > 0) add('Iron',box(.013,.016,.054,.003).translate(x+.028,.725,-.047))
			if (k > 0) rod('Iron',x+.022,.744,0,.008,.007,6)
			rod('Bright',x,.723,k*.09,.006,.007,6)
			// Webbing between the skirt and sump rail.
			add('Shaft',box(.011,.247,.022,.004).translate(x,.313,k*.126))
		}
		for (let i = 0; i < 2; i++) add('Iron',box(.39,.008,.007,.002).translate(1.56,.723,k*(.079+i*.018)))
		add('Zinc',box(.40,.008,.006,.002).translate(1.56,.726,k*.063))
		add('Stamp',box(.019,.305,.013,.006).translate(1.80,.513,k*.083))
	}
	for (let i = 0; i < 6; i++) {
		const a = i * Math.PI / 3
		shaft('Bright',1.853,.305+.051*Math.cos(a),.051*Math.sin(a),.006,.009,6)
		shaft('Iron',1.845,.535+.04*Math.cos(a),.04*Math.sin(a),.009,.003,12)
	}
	for (let i=0;i<4;i++) shaft('Stamp',1.46+i*.072,.655,-.233,.039,.009)
	for (const x of [1.387,1.731]) shaft('Iron',x,.52,.233,.031,.012)
	// Moulded wiring branches finish at the coil packs, with a common
	// rear plug instead of a cut end suspended on the firewall.
	wire('Braid',[[1.325,.60,-.11],[1.337,.651,-.066],[1.37,.733,-.063],[1.73,.733,-.063]],.008,22)
	add('Panel',box(.051,.05,.038,.005).translate(1.336,.61,-.113))
	finish()
}
