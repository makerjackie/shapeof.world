import * as T from 'three'
import { arrayPose, DEG, DISH, SIDES, SOLAR, type Flight, type Point } from './model'
import { finish as m, group, Parts } from './parts'

/** Separation interface as seen by the camera on the Ariane upper stage.
 * An open ring around a foil-lined recess, not a solid end cap. */
function launchRing(b: Parts) {
  const axis = (y: number): Point => [0,y,0]
  const section = (a: number, y: number, r: number): Point => [Math.sin(a)*r,y,Math.cos(a)*r]
  const wall = (y: number, h: number, r: number, r2: number, mat: number) => {
    b.tube(axis(y),axis(h),r,mat,80,r2,false)
  }
  const land = (r: number, w: number, y: number, material: number) => {
    for (let j = 0; j < 80; j++) {
      const a = j*Math.PI/40, d = a+Math.PI/40
      b.quad(section(a,y,r),section(d,y,r),section(d,y,r+w),section(a,y,r+w),material)
    }
  }
  wall(-1.659,-1.743,1.29,1.312,m.film)
  wall(-1.742,-1.795,1.312,1.32,m.steel)
  wall(-1.795,-1.805,1.32,1.306,m.aluminium)
  land(1.229,.077,-1.805,m.aluminium)
  land(.914,.315,-1.782,m.carbon)
  land(.846,.068,-1.799,m.steel)
  wall(-1.805,-1.735,1.23,1.209,m.dark)
  wall(-1.799,-1.664,.846,.826,m.silver)
  wall(-1.799,-1.751,.916,.933,m.dark)
  for(let j=0;j<104;j++) {
    const a=j*Math.PI/52, p=section(a,-1.783,.923), q=section(a,-1.783,1.211)
    b.tube(p,q,j%13===0 ? .015 : .007,j%13===0 ? m.steel : m.nickel,5,undefined,false)
    if(j%2===0) b.tube(section(a,-1.804,1.264),section(a,-1.809,1.264),.012,m.dark,6)
    if(j%13===0) b.tube(section(a,-1.66,.772),section(a,-1.738,.772),.043,m.steel,8)
  }
  b.tube(axis(-1.669),axis(-1.684),.812,m.silver,40)
  for(const side of SIDES) {
    b.box([side*.31,-1.713,.288],[.444,.085,.296],m.silver,.016)
    b.box([side*.364,-1.7,-.355],[.319,.057,.225],m.wrap,.015)
    b.tube([side*.36,-1.729,-.364],[side*.36,-1.771,-.364],.154,m.steel,20,.139)
    b.tube([side*.36,-1.771,-.364],[side*.36,-1.775,-.364],.122,m.gasket,20)
    b.cable([[side*.58,-1.688,.19],[side*.539,-1.73,-.099],[side*.04,-1.73,-.142],[side*.02,-1.711,-.62]],.022,m.film)
    for(const u of SIDES) {
      const x=side*1.149, z=u*1.13
      b.box([x,-1.703,z],[.39,.082,.332],m.silver,.024)
      b.tube([x,-1.741,z],[x,-1.766,z],.093,m.dark,12)
      b.tube([x,-1.768,z],[x,-1.799,z],.056,m.nickel,12,.071)
      b.tube([x,-1.799,z],[x,-1.8,z],.062,m.gasket,12)
    }
  }
}

function platform(b: Parts) {
  // Spacecraft bus, white radiator panels, side rails, propellant feed lines.
  b.box([0, -.924, 0], [2.86, 1.39, 2.792], m.carbon, .092)
  b.box([0, -.232, 0], [3.005, .11, 2.912], m.nickel, .023)
  b.box([0, -1.608, 0], [2.954, .123, 2.863], m.silver, .031)
  launchRing(b)
  for (const sign of SIDES) {
    const x = sign * 1.446
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * .669
      b.box([x, -1.093, z], [.062, .822, .656], i === 0 ? m.dark : m.ribs, .009)
      b.box([x, -.466, z], [.078, .366, .651], i === 3 ? m.silver : m.film, .009)
      b.box([x * 1.023, -.92, z - .316], [.035, 1.2, .036], m.steel)
      for (let j = 0; j < 4; j++) {
        const h = j * .199
        b.box([x * 1.023, -1.397 + h, z], [.021, .016, .599], m.dark)
        b.tube([sign * 1.488, -1.397 + h, z - .297], [sign * 1.501, -1.397 + h, z - .297], .013, m.brass, 6)
      }
    }
    for (const y of [-1.522, -.678, -.282]) b.tube([x, y, -1.351], [x, y, 1.351], .023, m.steel, 8)
    b.box([sign * .742, -.822, 1.42], [1.403, 1.174, .07], m.silver, .025)
    for (const y of [-.411, -1.39]) b.box([sign * .731, y, 1.469], [1.405, .032, .038], m.nickel)
    b.box([sign * .812, -1.15, 1.478], [.824, .441, .068], m.ribs, .018)
    b.box([sign * .812, -1.15, 1.518], [.794, .017, .013], m.dark)
    for (let j = 0; j < 6; j++) {
      b.bolt(sign * (.41 + j * .159), -1.359, 1.507, .013, m.brass)
      b.bolt(sign * (.41 + j * .159), -.944, 1.507, .013)
    }
    for (const z of [-1.359, 1.359]) {
      b.box([sign * 1.342, -.935, z], [.173, 1.345, .172], m.film, .023)
      // Attitude thruster, flange and feed.
      const a: Point = [sign * 1.328, -.424, z]
      const p: Point = [sign * 1.493, -.487, z * 1.078]
      const q: Point = [sign * 1.559, -.509, z * 1.116]
      b.tube(a, p, .067, m.brass)
      b.tube(p, q, .042, m.nickel, 12, .079)
      b.tube(q, [q[0] * 1.001, q[1], q[2] * 1.001], .065, m.gasket, 12)
    }
    const edge = sign * 1.324
    b.tube([edge, -1.507, 1.46], [edge, -.383, 1.46], .026, m.steel)
    for (const j of [0, 1, 2, 3]) {
      const z = 1.481 + j * .018
      b.cable([[sign*.04,-.57,z],[sign*.41,-.57,z],[sign*.52,-.718-j*.029,z],[edge,-.718-j*.029,z],[edge,-1.231,z]], .013, j === 1 ? m.brass : m.nickel)
    }
  }
  b.box([0, -.572, 1.486], [.432, .312, .11], m.black, .026)
  b.box([0, -.579, 1.544], [.382, .253, .014], m.kapton)
  b.cable([[-.183,-.883,1.48],[-.183,-1.271,1.48],[.031,-1.417,1.48],[.168,-1.35,1.48],[.168,-.753,1.48]], .038, m.carbon)
  for (const side of SIDES) {
    b.tube([side * .113, -1.626, -1.489], [side * .84, -1.572, -1.455], .046, m.nickel, 8)
    b.tube([side*.354,-1.565,-1.43],[side*.354,-1.51,-1.5], .031, m.nickel, 8)
    b.tube([side*.325,-1.51,-1.5],[side*.378,-1.51,-1.5], .026, m.brass, 10)
  }
}

function antenna(parent: T.Object3D, material: T.Material) {
  const spindle = group(parent, 'Gimballed antenna assembly', [-1.531, -1.465, .386])
  const mast = new Parts()
  mast.tube([0, 0, -.113], [0, 0, .113], .114, m.dark, 16)
  mast.tube([0, 0, .096], [0, 0, .127], .083, m.steel, 16)
  mast.tube([0, .004, 0], [-.13, .764, 0], .066, m.film, 10)
  mast.tube([0, .071, -.05], [-.13, .695, -.05], .024, m.brass)
  mast.tube([-.13, .756, -.13], [-.13, .756, .132], .103, m.nickel, 16)
  mast.mesh(material, 'Antenna boom', spindle)
  const dish = new Parts()
  dish.box([0, .113, 0], [.29, .196, .314], m.kapton, .023)
  dish.tube([0, .193, 0], [0, .226, 0], .116, m.nickel, 24)
  const r = DISH / 2
  for (let j = 0; j < 9; j++) {
    const a = j / 9, b = (j + 1) / 9
    dish.tube([0,.22 + .109 * a * a,0], [0,.22 + .109 * b * b,0], r * a || .002, m.trim, 32, r * b, false)
  }
  dish.tube([0,.327,0], [0,.338,0], r, m.steel, 32, r, false)
  for (const s of SIDES) dish.tube([s * .272, .315, 0], [0, .412, 0], .008, m.steel, 6)
  dish.tube([0,.386,0], [0,.443,0], .032, m.nickel, 10)
  dish.tube([0,.126,-.157], [0,.126,-.248], .056, m.aluminium, 16, .091)
  const reflector = dish.mesh(material, 'High and medium gain antennas', spindle)
  reflector.position.set(-.13, .756, 0)
  return (progress: number) => {
    spindle.rotation.z = 125 * DEG * progress
    reflector.rotation.z = (84 - 27 * progress) * DEG
  }
}

function solarPanel(material: T.Material, bus: T.Group, pin: number) {
  const b = new Parts()
  const length = SOLAR.length / SOLAR.panels
  b.box([0, 0, 0], [SOLAR.width, .023, length - .045], m.kapton, .004)
  b.box([0, .012, 0], [SOLAR.width - .03, .004, length - .061], m.film)
  const x = SOLAR.width / 2 - .018, z = length / 2 - .028, y = -.014
  b.quad([-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], m.cell)
  for (const sign of SIDES) {
    b.box([sign * .95, .015, 0], [.014, .006, length - .067], m.nickel)
    for (const j of [0, 1]) {
      b.box([sign * .92, .013, (j - .5) * .86], [.078, .012, .101], m.dark)
      const x = sign * (.38 + .53*j), end = length / 2
      b.tube([x, pin, end], [x+sign*.073, pin, end], .019, m.nickel, 10)
      b.tube([x+sign*.046, pin, end], [x+sign*.046,0,end-.046], .013, m.dark, 8)
      b.tube([x-sign*.001, -pin, -end], [x-sign*.079, -pin, -end], .019, m.steel, 10)
      b.tube([x-sign*.046, -pin, -end], [x-sign*.046,0,-end+.046], .013, m.dark, 8)
    }
  }
  return b.mesh(material, 'Solar array panel', bus)
}

export function bus(root: T.Object3D, material: T.Material) {
  const bus = group(root, 'Spacecraft bus')
  const b = new Parts()
  platform(b)
  // Central hub and fixed lower collar of the telescoping tower.
  b.tube([0,-.21,0], [0,.16,0], .592, m.dark, 24, .517)
  b.tube([0,.158,0], [0,.24,0], .522, m.film, 24)
  b.tube([0,.239,0], [0,.27,0], .448, m.steel, 24)
  b.mesh(material, 'Service platform', bus)
  const c = new Parts()
  c.tube([0,0,0], [0,1,0], .317, m.carbon, 24)
  // Rising thermal shroud. Alternate folds catch the reflected light from
  // the membrane. The cables are carried in a service loop inside its collar.
  for (let j = 0; j < 11; j++) {
    const h=j/11
    c.tube([0,h,0],[0,h+.045,0], .328, m.wrap,24,.396,false)
    c.tube([0,h+.045,0],[0,(j+1)/11,0], .396,m.darkFoil,24,.328,false)
  }
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2+.64
    const x=Math.cos(a)*.397, z=Math.sin(a)*.397
    c.cable([[x,.04,z],[x*1.04,.37,z],[x*.99,.92,z]],.018,i%2===0 ? m.steel : m.nickel)
  }
  c.tube([0,.912,0],[0,.938,0],.409,m.nickel,28,.414)
  c.tube([0,.938,0],[0,.993,0],.415,m.wrap,28,.441)
  const tower = c.mesh(material, 'Deployable tower', bus)
  tower.position.y = .256
  const dish = antenna(bus, material)
  const panels = [solarPanel(material, bus, SOLAR.pin), solarPanel(material, bus, -SOLAR.pin)]
  for (let i = 2; i < SOLAR.panels; i++) {
    const next = panels[i%2].clone()
    bus.add(next)
    panels.push(next)
  }
  return (f: Flight) => {
    tower.scale.y = .093 + f.lift
    dish(f.antenna)
    const poses = arrayPose(f.solar)
    panels.forEach((panel, i) => {
      panel.position.set(0, poses[i].y, poses[i].z)
      panel.rotation.x = poses[i].angle
    })
  }
}
