import { Bodywork, BRIGHT, BUS, LAMP, WINDOW, mix, points, tau, type P } from './car-skin'
import { chassis, glass, gasket, lowerBody, rim, wheels } from './vehicle-body'

/** Low floor between axles, cab ahead of the front axle. Both passenger
 * doors face the kerb. All four corner posts turn into the end glazing. */
export function omnibus() {
  const b=new Bodywork(), trim=new Bodywork()
  const spec=chassis.bus
  const l=spec.length/2, w=spec.width/2, white=0xdfe6df, jade=0x76cbb9
  const waist=1.269, cornice=2.779
  const {stations,depth}=lowerBody(b,trim,spec,-l,waist,.269,true)
  wheels(b,trim,spec)
  const pane=(x:number,y:number,s:number):P => {
    const v=(y-waist)/(cornice-waist)
    return [x-.067*v*Math.sign(x),y,s*(depth(x,waist)-.029*v+.025*Math.sin(Math.PI*v))]
  }
  const screen=(s:number,u:number,y:number):P => {
    const v=(y-waist)/(cornice-waist)
    return [s*(l-.067*v+.059*Math.sin(Math.PI*v)*(1-u*u)),y,u*(depth(l,waist)-.029*v)]
  }
  for (const s of [-1,1]) {
    const grid=(low:number,high:number,color:number,kind:number)=>{
      b.skin(stations.length-1,4,color,kind,(u,v)=>pane(stations[Math.round(u*(stations.length-1))],mix(low,high,v),s))
    }
    grid(waist,1.313,jade,0)
    grid(1.313,1.398,gasket,0)
    grid(1.398,2.615,glass,BUS)
    grid(2.615,cornice,gasket,0)
    for(const x of [-4.966,-3.657,-2.281,-.849,.56,1.94,3.331,4.914]) {
      b.skin(1,4,gasket,0,(u,v)=>{
        const [a,y,z]=pane(x+.084*(u-.5),mix(1.369,2.667,v),s)
        return [a,y,z+s*.009]
      })
    }
    for (const y of [1.427,2.237,2.589]) {
      trim.bead(points(28,u=>{
        const [x,h,z]=pane(mix(-4.989,4.992,u),y,s)
        return [x,h,z+.019*s]
      }),y===2.237 ? .018 : .009,y>2.5 ? 0x899695 : gasket)
    }
    // A rising ivory sweep over the back wheel.
    b.skin(18,2,white,0,(u,v) => {
      const x=mix(-5.024,-.91,u), h=1-u
      return [x,.944+.181*h+(.066+.041*h)*v,s*(w+.036)]
    })
    for(const x of [-3.513,-2.14,2.344,3.631]) {
      b.pod(x,.549,s*(w+.018),.123,.049,.03,0xff9436,LAMP,.66,8)
    }
    for (const x of [-4.897,-3.531,-2.023,.941,2.203,3.773,4.961]) {
      trim.bead([[x,.332,s*(w+.013)],[x,1.265,s*(w+.013)]],.007,0x1f5256)
    }
    for (let j=0;j<8;j++) trim.box(-4.269,.55+.052*j,s*(w+.019),1.062,.023,.015,0x245358)
    b.skin(14,6,glass,BUS,(u,v)=>screen(s,u*2-1,mix(waist,cornice,v)))
    const c=(u:number,y:number,offset:number):P=>{
      const [x,,z]=screen(s,u,y)
      return [x+s*offset,y,z]
    }
    b.skin(16,2,0x13212a,0,(u,v)=>c((u*2-1)*.957,2.31+.389*v,.014))
    b.skin(16,2,0x13212a,0,(u,v)=>c((u*2-1),waist+.113*v,.015))
    // B67 on both ends, read from the outside of the bus.
    const letter=(column:number, path:number[][]) => trim.bead(path.map(([x,y])=>
      c(-s*(column*.231+(x-.5)*.148),2.391+y*.24,.027)),.0145,0xffb548,LAMP,6,1.79)
    letter(-1,[[0,0],[0,1],[.71,1],[.93,.88],[.93,.65],[.7,.52],[0,.52]])
    letter(-1,[[.67,.52],[1,.405],[1,.126],[.73,0],[0,0]])
    letter(0,[[.93,.99],[.41,.99],[.04,.727],[.04,.134],[.26,0],[.77,0],[1,.125],[1,.4],[.79,.53],[.04,.53]])
    letter(1,[[0,1],[1,1],[1,.864],[.347,.251],[.347,0]])
    for (const k of [-1,1]) {
      const z=k*.877
      b.pod(s*l,.801,z,.115,.34,.31,gasket,0,.51)
      for (const y of [.738,.869]) {
        b.pod(s*(l+.053),y,z,.041,.081,.235,s>0 ? 0xd5f2fd : 0xee352c,LAMP,.44)
        trim.pod(s*(l+.072),y,z+k*.102,.017,.082,.057,0xf09c2f,LAMP,.55,8)
      }
    }
    b.pod(s*l,.379,0,.087,.136,2.094,0x304549,0,.42)
    b.box(s*(l+.016),.587,0,.063,.142,.491,0x91be9f)
    b.pod(s*l,1.104,0,.061,.087,2.209,white,0,.39)
    trim.bead(points(9,u=>c(mix(.056,.746,u)*s,1.416+.169*u,.029)),.014,gasket)
    b.bead([[5.022,2.623,1.118*s],[5.374,2.66,1.36*s],[5.462,2.544,1.376*s]],.039,gasket)
    b.pod(5.45,2.357,s*1.376,.137,.407,.173,gasket,0,.43,8)
    trim.pod(5.388,2.357,s*1.376,.038,.369,.15,0x708795,BRIGHT,.47,8)
  }
  for (const x of [-.11,4.326]) {
    b.pod(x,1.48,1.288,1.302,2.41,.099,gasket,0,.198,16)
    for(const s of [-1,1]) {
      b.pod(x+s*.302,1.552,1.338,.546,2.006,.036,glass,WINDOW,.243)
      trim.box(x+.056*s,1.456,1.362,.033,1.632,.024,0xffb94d)
      trim.box(x+.303*s,1.298,1.364,.589,.049,.024,gasket)
    }
    trim.box(x,.305,1.345,1.22,.049,.045,rim,BRIGHT)
  }
  b.pod(0,2.845,0,10.475,.32,2.498,white,0,.184,32)
  b.pod(-.792,3.035,0,5.996,.31,1.864,0xb8c8c9,BRIGHT,.247,24)
  for (const s of [-1,1]) {
    b.pod(0,2.834,s*1.176,10.082,.145,.164,white,0,.265,16)
    for(let j=0;j<20;j++)trim.box(-2.989+j*.21,3.055,s*.924,.131,.117,.026,0x637682)
    const x=-.79+s*1.44
    trim.skin(28,1,0x506472,BRIGHT,(u,v)=>[x+.571*v*Math.cos(tau*u),3.191,.571*v*Math.sin(tau*u)])
    for(let i=0;i<6;i++) {
      trim.bead(points(20,u=>[x+(.069+.079*i)*Math.cos(tau*u),3.203,(.069+.079*i)*Math.sin(tau*u)]),.013,rim,BRIGHT,4)
    }
  }
  return {shell:b.geometry(),trim:trim.geometry()}
}
