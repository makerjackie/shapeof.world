import * as T from 'three'
import { build, group, PI, TAU, type Workshop, type XYZ } from './workshop'
import { amber, blue, copper, enamel, ink, iron, ivory, jacket, radial, Sheet, shadows, silver, yellow, zinc } from './east-tools'
import { smooth } from './model'

const axis: XYZ = [93.6, 5.38, 6.4]
const split = -.178*PI
const angles = (lid:boolean): [number,number] => lid ? [split,split+PI] : [split+PI,split+TAU]
const turning = 0xd19455

/** The six rings grow towards the low pressure exhaust at the left. Each
 * rotating blade has a thick root, a twisted foil and a substantially
 * thinner trailing edge. A stationary nozzle row precedes each rotor row. */
const tip = (x:number) => 2.129-.158*(x-1.48)
function blades(c:Workshop,x:number,tall:number,nozzle:boolean,mobile:boolean) {
  const n = (mobile?13:17)+Math.floor(tall*6.2)
  const sheet = new Sheet()
  const root = .53+.046*(x-1.51)
  const section = [[-.46,-.12],[-.39,-.22],[-.045,-.207],[.53,.255],[.23,.132],[-.07,.013],[-.34,-.042],[-.46,-.12]]
  for(let blade=0;blade<n;blade++){
    const nominal = TAU*blade/n + (nozzle ? .083 : 0)
    if(nozzle && (nominal < 1.36 || nominal > 5.53)) continue
    const point = (u:number,v:number):XYZ => {
      const [a,b] = section[Math.round(u*(section.length-1))]
      const r = root + (tall-root)*v
      const chord = (nozzle ? .294 : .406)*(1-.186*v)
      const sweep = (.42-.87*v)*(nozzle?-1:1)
      const xx = (Math.cos(sweep)*a - Math.sin(sweep)*b)*chord
      const arc = (Math.sin(sweep)*a + Math.cos(sweep)*b)*chord
      return radial(x+xx,r,nominal+(nozzle?-1:1)*(arc/r+.053*v*v))
    }
    sheet.patch(section.length-1,mobile ? 2 : 4,point,nozzle)
    sheet.quad(point(0,1),point(2/7,1),point(3/7,1),point(5/7,1),nozzle)
  }
  sheet.add(c,nozzle?0x526e79:0xb4c4c6,'steel')
}

function axle(c:Workshop) {
  c.rod([-9.69,0,0],[9.74,0,0],.292,0xc2d0cf,'steel',28)
  for (const x of [-8.439,-1.403,1.128,8.601]) {
    c.rod([x-.075,0,0],[x+.075,0,0],x<0 ? .555 : .442,iron,'steel',20)
  }
  // Steel couplings, registration marks and hexagonal shaft bolts.
  for(const x of [-8.489,-1.28,-.577,-.245,.679,8.947]) {
    c.rod([x-.097,0,0],[x+.097,0,0],.494,0x8094a1,'steel',24)
    for(let j=0;j<8;j++) {
      const a=TAU*j/8
      c.rod(radial(x-.121,.429,a),radial(x+.12,.429,a),.039,ivory,'steel',6)
    }
  }
  // Machined coupling faces and a witness band rotating with the shaft.
  for(const x of [-.146,.124]) c.rod([x,0,0],[x+.069,0,0],.369,0xbacacc,'steel',16)
  c.rod([-.081,0,0],[.127,0,0],.335,0x304557,'steel',16)
  for(let i=0;i<6;i++) {
    const a=i*PI/3
    jacket(c,-.069,.111,.327,.343,a,a+PI/3,i%2?ink:yellow,'paint',3)
  }
}

function armature(c:Workshop,mobile:boolean) {
  // Generator field winding. The copper bars and laminated iron rotate
  // together. The bright inlaid stripes make that rotation legible.
  c.rod([-7.86,0,0],[-1.968,0,0],.832,iron,'steel',36)
  for(let i=0;i<20;i++) {
    const a=TAU*i/20
    const open = i%10>2
    jacket(c,-7.715,-2.119,.826,open ? .858 : .894,a+.012,a+TAU/20-.012,
      open ? (i%2?0xb96b36:0x934924) : 0xb2c2c2,open?'paint':'steel',2)
    if(open) {
      for (const x of [-7.816,-2.022]) {
        c.rod(radial(x,.49,a+.162),radial(x,.835,a+.162),.049,turning,'paint',6)
      }
    }
  }
  for(const x of [-7.798,-2.118]) {
    c.rod([x,0,0],[x+.111,0,0],.909,zinc,'steel',30)
    c.rod([x-.179,0,0],[x+.227,0,0],.524,0x85979e,'steel',22)
  }
  for(let i=0;i<6;i++) {
    const x=1.858+i*1.198
    const radius = tip(x)
    c.rod([x-.31,0,0],[x+.314,0,0],.572+i*.054,0x81929b,'steel',24)
    c.rod([x-.117,0,0],[x+.117,0,0],.623+i*.054,0x9eaeb4,'steel',28)
    // Locking shoulders seat each disc on the spindle.
    c.rod([x+.318,0,0],[x+.39,0,0],.416+i*.026,0x536975,'steel',14)
    blades(c,x,radius,false,mobile)
    jacket(c,x-.092,x+.093,radius-.03,radius+.022,0,TAU,i%2?0x798d99:0xb6bfc4,'steel',mobile?30:44)
  }
}

function stator(c:Workshop,mobile:boolean) {
  const a=.359*PI, b=1.854*PI
  jacket(c,-7.758,-2.06,1.328,1.997,a,b,0x536c7b,'steel',32)
  for (let i=0;i<20;i++) {
    const theta = a+.024+i*.232
    jacket(c,-7.772,-2.039,1.191,1.463,theta,theta+.091,0x95acb5,'steel',2)
    jacket(c,-7.817,-1.968,1.112,1.346,theta+.095,theta+.218,copper,'paint',3)
    for (const s of [-1,1]) {
      // End turns extend beyond the laminated stator core, then return in
      // the adjacent slots. The outer casing can lift independently.
      const edge = s<0?-7.779:-2.027
      const x0=s<0?edge-.327:edge, x1=s<0?edge:edge+.327
      jacket(c,x0,x1,1.173,1.336,theta+.088,theta+.212,0xd16d31,'paint',2)
    }
  }
  // Round copper turns over the two machined cut faces. Each conductor
  // comes back through a neighbouring slot and stays fixed as the field turns.
  for (const edge of [a,b]) {
    const side=edge===a?-1:1
    const count=mobile?3:4
    for (let i=0;i<count;i++) {
      const inner=1.284+i*.065, outer=1.662+i*.075
      const left=-7.936-.098*i, right=-1.859+.098*i
      const point=(x:number,r:number)=>radial(x,r,edge+side*.041)
      c.bend([point(-4.883,inner),point(left,inner),point(left,outer),point(right,outer),
        point(right,inner),point(-4.883,inner)],.032,i%2?0xdf7739:0xfd9f52,'paint',.129,7)
    }
    for (const x of [-7.294,-5.609,-4.016,-2.782]){
      c.rod(radial(x,1.276,edge+side*.069),radial(x,1.916,edge+side*.069),.041,iron,'steel',6)
    }
  }
  for(const x of [-8.244,-1.743]) {
    jacket(c,x,x+.149,1.31,1.516,a,b,0xc37946,'paint',25)
    for(let i=0;i<16;i++) {
      const phase=a+.072+i*.291
      c.rod(radial(x+.09,1.52,phase),radial(x+.09,1.108,phase+.091),.041,0xeaac5c,'paint',6)
    }
  }
  for(let i=0;i<8;i++){
    const x = -7.41+i*.719
    jacket(c,x,x+.043,1.542,2.03,a,b,zinc,'steel',21)
  }
  for(let i=0;i<6;i++) {
    const x=2.298+1.198*i
    blades(c,x,tip(x)+.016,true,mobile)
  }
}

function shells(c:Workshop,lid:boolean,mobile:boolean) {
  const [a,b] = angles(lid)
  // Split pressure shell with machined flanges along its two parting planes.
  jacket(c,-8.357,-1.438,2.027,2.181,a,b,enamel,'paint',32)
  for (const x of [-8.362,-7.967,-5.033,-2.075,-1.589]) {
    jacket(c,x,x+.155,2.02,2.268,a,b,x===-5.033?0x225165:zinc,'steel',26)
    for(let h=0;h<10;h++) {
      const angle=a+PI*(h+.55)/10
      c.rod(radial(x-.02,2.211,angle),radial(x+.182,2.211,angle),.032,ivory,'steel',6)
    }
  }
  for(let i=0;i<16;i++){
    const theta=a+PI*(i+.5)/16
    for(const x of [-7.87,-4.893]) {
      jacket(c,x+.089,x+2.776,2.17,2.234,theta,theta+.029,0x7dadbe,'paint',1)
    }
  }
  for(const x of [-8.474,-1.471]){
    jacket(c,x,x+.133,.569,2.179,a,b,0x6e8c9b,'paint',30)
    jacket(c,x-.039,x+.162,1.766,1.844,a,b,silver,'steel')
  }
  for(const [left,right] of [[1.164,3.361],[3.361,6.196],[6.196,8.59]]) {
    const r = tip(left)+.135, taper=tip(right)-tip(left)
    jacket(c,left,right,r,r+.123,a,b,0xc3894b,'paint',32,taper)
    for(const x of [left,(left+right)/2,right-.111]){
      const radius=tip(x)+.14
      jacket(c,x,x+.11,radius,radius+.234,a,b,x===left?0xb3babe:0x8d6240,'steel',20,-.017)
    }
    if(!mobile) for(let k=0;k<8;k++){
      const theta = a+PI*(k+.5)/8
      c.rod(radial(left-.057,r+.169,theta),radial(left+.172,r+.169,theta),.052,zinc,'steel',6)
    }
  }
  if(lid) {
    // The generator barrel and pressure casing have separate lifting lugs.
    for(const x of [-7.268,-2.718,2.616,7.334]){
      const h=x<0?2.195:tip(x)+.262
      c.box(x,h,0,.566,.138,.436,iron,'steel')
      c.rod([x,h+.163,-.063],[x,h+.163,.063],.211,zinc,'steel',12)
      c.rod([x,h+.189,-.07],[x,h+.189,.07],.101,0x21333b,'paint',10)
    }
    // A flanged instrument port follows the taper of the pressure casing.
    const x=4.085, r=tip(x)+.263, theta=.393
    c.rod(radial(x,r-.039,theta),radial(x,r+.085,theta),.326,0x865936,'steel',14)
    c.rod(radial(x,r+.087,theta),radial(x,r+.127,theta),.271,0xb99865,'paint',14)
    c.rod(radial(x,r+.127,theta),radial(x,r+.174,theta),.132,iron,'steel',6)
    for(const px of [-7.436,-2.446]){
      const a0=.248
      c.rod(radial(px,2.171,a0),radial(px,2.304,a0),.178,blue,'paint',12)
      c.rod(radial(px,2.303,a0),radial(px,2.357,a0),.093,silver,'steel',6)
    }
  }
  jacket(c,1.067,1.189,.439,tip(1.067)+.27,a,b,iron,'steel',24)
  jacket(c,8.54,8.663,.457,tip(8.54)+.26,a,b,0x77909a,'steel')
  for(const theta of [a,b]) {
    c.rod(radial(-8.344,2.219,theta),radial(-1.417,2.219,theta),.083,zinc,'steel')
    c.rod(radial(1.048,tip(1.048)+.274,theta),radial(8.638,tip(8.638)+.274,theta),.101,zinc,'steel')
    for(let j=0;j<12;j++) {
      const x=-8.124+j*.586
      c.rod(radial(x,2.255,theta),radial(x,2.345,theta),.047,ivory,'steel',6)
    }
  }
}

function footings(c:Workshop) {
  c.box(0,-3.7,0,21.51,.43,7.37,0x626e76,'wall')
  c.box(0,-3.426,0,21.27,.121,7.26,0x9eacb0,'wall')
  for (const z of [-2.973,2.973]){
    c.box(0,-3.359,z,20.788,.02,.086,0xe8ac38)
    for(let x=-9;x<=9;x+=2) c.box(x,-3.356,z+.15,.046,.023,.119,0xe5cdab)
  }
  for(const x of [-9.049,-.965,.642,9.123]) {
    c.box(x,-1.998,0,1.144,2.768,2.168,0x5c727b,'wall')
    c.box(x,-3.296,0,1.386,.147,2.617,0x3a4855,'wall')
    c.box(x,-3.183,0,1.309,.082,2.53,iron,'steel')
    for (const s of [-1,1]) {
      const px=x+s*.489
      c.rod([px,-3.159,1.151],[px,-3.032,1.151],.073,silver,'steel',6)
      c.box(px,-1.929,1.101,.051,2.346,.061,0x52687a,'steel')
    }
    c.box(x,-.622,0,1.19,.269,1.598,0x8c9ca1,'steel')
    c.rod([x-.375,0,0],[x+.38,0,0],.575,blue,'paint',20)
    for(const side of [-1,1]) {
      c.box(x,-.211,.512*side,.667,.618,.142,0x466272)
      c.box(x,.026,.482*side,.735,.115,.451,0x7a929d,'steel')
      c.rod([x,.065,side*.619],[x,.168,side*.619],.062,silver,'steel',6)
    }
    c.box(x,-1.571,1.076,.754,.753,.076,0x28404e)
    c.box(x,-1.152,1.13,.817,.067,.155,0x90a8b4,'steel')
    if(x> -2 && x<2) {
      c.box(x,-1.003,1.146,.398,.393,.131,iron,'steel')
      c.rod([x,-.828,1.124],[x,-.539,1.124],.04,turning,'paint',7)
      c.rod([x,-.54,1.124],[x,-.136,.601],.041,turning,'paint',7)
    }
    // A split line and an oil cap above each white-metal journal.
    c.box(x,.062,.638,.697,.056,.176,0x1e3644,'paint')
    c.rod([x,.536,0],[x,.703,0],.078,turning,'paint',8)
    c.rod([x,.674,0],[x,.723,0],.124,zinc,'steel',8)
  }
  for(const x of [-7.761,-2.17,3.161,6.587]) {
    c.box(x,-2.877,0,1.223,1.102,4.867,0x717f86,'wall')
    c.box(x,-2.386,0,1.354,.218,4.987,iron,'steel')
    c.box(x,-3.284,0,1.458,.152,5.073,0x485866,'wall')
    c.box(x,-2.514,0,1.317,.068,4.925,0x1e3040)
    c.box(x,-2.419,2.516,1.306,.053,.068,zinc,'steel')
    for(const sign of [-1,1]){
      const px=x+sign*.433
      c.rod([px,-3.106,2.419],[px,-3.106,2.507],.067,iron,'steel',6)
      c.box(px,-2.611,2.437,.075,.181,.096,0x566c74)
    }
    for(const z of [-2.174,2.174]) {
      c.box(x,-2.173,z,1.163,.368,.332,blue)
      // Cradles take the weight of the lower jackets out to the shoes.
      const reach = x<0 ? 1.478 : (tip(x)+.189)*.68
      for(const dx of [-.336,.336]){
        c.rod([x+dx,-2.265,z],[x+dx,-reach,reach*Math.sign(z)],.144,blue,'steel',7)
      }
      c.rod([x,-2.029,z],[x,-1.901,z],.126,zinc,'steel',6)
    }
  }
  for(const x of [3.1,6.5]) {
    c.box(x,-1.96,0,1.02,.807,1.576,0x4e737f)
    c.box(x,-1.692,0,1.109,.095,2.03,zinc,'steel')
  }
  // Condenser under the exhaust, and small-bore cooling and lube-oil lines.
  c.rod([1.77,-1.78,-.6],[1.77,-3.01,-.6],.582,iron,'steel')
  c.rod([1.488,-2.806,-.547],[5.547,-2.806,-.547],.481,0x7397aa,'steel')
  for(const s of [-1,1]){
    const z = s*2.523
    c.bend([[-9.924,-3.322,z],[-9.924,-2.856,z],[9.891,-2.856,z],[9.89,-3.341,z]],.084,0x98aeaf,'steel',.24)
    for(let i=0;i<13;i++)c.rod([-9.284+i*1.545,-3.364,z],[-9.284+i*1.545,-2.909,z],.041,zinc,'steel',6)
  }
  c.bend([[8.9,-3.397,-1.812],[8.9,-1.521,-1.812],[8.9,-1.521,-.81],[8.9,-.388,-.34]],.078,yellow)
  c.bend([[-8.951,-3.354,1.365],[-8.951,-1.621,1.365],[-8.951,-.27,.416]],.094,copper)
  c.box(-4.841,-2.899,-.211,4.118,.821,2.359,ink,'black')
  c.box(-4.841,-2.924,1.003,3.777,.618,.174,0x427186)
  for(let i=0;i<18;i++)c.box(-6.55+.202*i,-2.913,1.103,.041,.526,.134,zinc,'steel')
  for (const x of [-6.58,-4.636,-3.006]){
    c.rod([x,-2.606,1.216],[x,-1.675,1.216],.119,turning)
  }
  // Stamped plates and service covers sit proud of the concrete, and
  // service lines run behind the low rail, clear of the moving cutaway.
  c.box(-9.049,-2.401,1.092,.455,.455,.044,ink)
  c.box(-4.841,-2.836,1.182,2.382,.65,.086,iron,'steel')
  c.box(4.831,-2.812,1.137,1.944,1.05,.901,0x3f6476)
  c.box(4.831,-2.262,1.137,1.983,.089,.937,zinc,'steel')
  c.box(4.831,-2.744,1.604,1.81,.493,.059,iron,'steel')
  for (const x of [-.965,.642]){
    c.rod([x,-2.998,1.186],[x,-2.184,1.186],.066,turning,'paint',8)
    c.rod([x,-2.188,1.186],[x,-2.188,1.011],.069,zinc,'steel',8)
    c.rod([x,-2.432,1.186],[x,-2.317,1.186],.114,0x4c7384,'paint',8)
    c.rod([x,-2.376,1.177],[x,-2.376,1.433],.067,iron,'steel',7)
    c.rod([x,-2.376,1.414],[x,-2.376,1.492],.113,0xb84c2f,'paint',6)
  }
  c.rod([-1.329,-3.01,1.186],[1.41,-3.01,1.186],.079,turning,'paint',8)
  for(const x of [-1.329,1.41]) c.rod([x,-3.359,1.186],[x,-2.931,1.186],.098,iron,'steel',8)
  // Fixed high-pressure inlet outside the moving shell.
  c.rod([9.498,1.011,0],[9.498,1.359,0],.421,0x8a784f,'steel')
  c.rod([9.498,1.333,0],[9.498,1.459,0],.556,silver,'steel')
  c.rod([9.498,-.307,1.797],[9.498,-.188,1.797],.423,iron,'steel')
  c.box(9.795,-1.579,.863,.762,1.889,.615,0x587887)
  c.box(9.795,-2.93,.865,.376,.923,.396,iron,'steel')
  c.box(9.795,-3.31,.865,.804,.128,.826,0x627a85,'steel')
  c.box(9.795,-2.451,.883,.808,.1,.692,0x2c4756)
  c.box(9.795,-1.114,1.193,.659,.641,.082,ink,'black')
  for(let k=0;k<3;k++) c.box(9.598+k*.186,-1.215,1.244,.079,.091,.035,k===2?amber:0x85fedc,'light')
}

export function buildGenerator(parent:T.Group,mobile:boolean) {
  const machine = group(parent,'Steam turbine and synchronous generator',axis)
  build(machine,'Gland seals, pillow blocks and condenser',footings)
  shadows(machine,[
    [-4.892,0,11.354,5.968,-3.363,.49],[4.631,0,11.112,5.801,-3.363,.455],
    [-7.763,0,2.16,6.186],[-2.17,0,2.16,6.186],[3.161,0,2.16,6.186],[6.587,0,2.16,6.186],
    [-4.841,0,4.746,3.144],[4.831,1.137,2.856,1.57],[-9.049,0,2.443,3.872],
    [9.123,0,2.48,3.819],[-.961,0,2.341,3.472],[.642,0,2.341,3.472],[9.791,.865,1.346,1.371],
    [0,2.542,20.75,.561,-3.363,.22],
  ],-3.363)
  const stationary=build(machine,'Stationary return windings and guide vanes',c=>stator(c,mobile))
  build(machine,'Lower split casings',c=>shells(c,false,mobile))
  const shell=build(machine,'Removable half shells',c=>shells(c,true,mobile))
  const rotor=build(machine,'Common rotating shaft',axle)
  const rotating=build(rotor,'Field winding and rotor rows',c=>armature(c,mobile))
  return (t:number,opening:number)=>{
    // The thousands of hidden blade and slot faces do not need to reach
    // the GPU when both jackets are shut. Leave the coupled shaft turning.
    rotating.visible=stationary.visible=opening>.002
    rotor.rotation.x = -t*1.31
    const raised = smooth(0,.8,opening), tilt = smooth(.21,1,opening)
    shell.position.set(0,3.92*raised,-.89*tilt)
    shell.rotation.x = -.595*tilt
  }
}
