import { Bodywork, BRIGHT, LAMP, PAINT, CAR, VAN, CAB, mix, points, type P } from './car-skin'
import { chassis, fascias, gasket, glass, lowerBody, paint, rim, sheetNormal, wheels, type Vehicle } from './vehicle-body'

// Rear and front limits at the belt, then at the roof. These define the
// different rakes, overhangs, headroom and daylight openings of the fleet.
const cabin = {
  saloon: [-1.69, 1.128, -.926, .348, .911, .219],
  taxi: [-1.714, 1.087, -1.037, .388, .906, .185],
  suv: [-2.043, 1.164, -1.714, .47, .966, .145],
  van: [-2.061, 1.476, -1.99, .958, .978, .09],
  truck: [.695, 2.099, .727, 1.698, 1.025, .075],
}

export function motorcar(kind: Exclude<Vehicle,'bus'|'bike'>, parked=false) {
  const b=new Bodywork(parked), trim=new Bodywork(), spec=chassis[kind]
  const truck=kind==='truck', van=kind==='van', suv=kind==='suv', taxi=kind==='taxi'
  const [a,d,topRear,topFront,waist,taper]=cabin[kind]
  const height=spec.height, l=spec.length/2, w=spec.width/2
  const rear=truck ? .64 : -l, bottom=suv ? .231 : .182
  // Press the skin, trim, and lights together. Keep a positive longitudinal
  // derivative through the last ring so the corners cannot fold over.
  const shape=(x:number,y:number,z:number):P=>{
    if (truck&&x<0) return [x,y,z]
    const v=z/w, front=x>0
    const f=Math.min(1,Math.max(0,1-(l-Math.abs(x))/.573))
    const tuck=(front ? 1 : .75)*f*f
    const curve=.118*v*v+.066*v**6+.051*Math.pow((y-.45)*2.2,2)
    const droop=(front ? .078 : .045)*tuck*Math.max(0,y-.41)
    return [x-Math.sign(x)*tuck*curve,y-droop+.068*tuck*Math.max(0,1-y*2.5),z]
  }
  const {hip,depth,sidePoint,stations,sideNormal,endNormal}=
    lowerBody(b,trim,spec,rear,waist,bottom,suv || van || truck,shape)
  wheels(b,trim,spec)
  fascias(b,trim,spec,!truck)
  const dome=(v:number)=>.027*(1-v*v)+.051*Math.sqrt(Math.max(0,1-v**10))
  const lid=(x:number,v:number):P => {
    const rim=Math.max(0,1-(l-Math.abs(x))/.129)
    const y=hip(x)
    return [x,y+dome(v)*Math.sqrt(Math.max(0,1-rim*rim)),v*depth(x,y)]
  }
  // One rolled sheet from shoulder to shoulder. Boundary vertices take
  // the adjoining panel normal, oriented for this strip's winding.
  const bonnet=([x,y,z]:P):P=>{
    const t=z/depth(x,hip(x))
    if (Math.abs(x)===l) {
      const [i,j,k]=endNormal(x,y,z), s=Math.sign(x)
      return [i*s,j*s,k*s]
    }
    if (Math.abs(t)>.9999) {
      const s=Math.sign(t), [i,j,k]=sideNormal(x,y,s)
      return [-s*i,-s*j,-s*k]
    }
    return sheetNormal(lid,shape,x,t)
  }
  for (const [from,to] of [[rear,a],[d,l]]) {
    const deck=[from,...stations.filter(x=>x>from&&x<to),to]
    b.skin(deck.length-1,18,paint,PAINT,(u,v)=>
      lid(deck[Math.round(u*(deck.length-1))],-Math.cos(Math.PI*v)),1,bonnet)
  }
  const cabinAt=(u:number,v:number,t:number):P=>{
    const x=mix(mix(a,d,u),mix(topRear,topFront,u),v)
    const belly=.033*Math.sin(Math.PI*v)
    const crown=(truck||van ? .043 : .073)*(1-(u*2-1)**2)
    const y=mix(hip(x)+dome(t),height-.132+crown+dome(t),v)
    return [x+belly*(2*u-1),y,t*(depth(x,hip(x))-taper*v+belly)]
  }
  // Window and pillar quads meet at the same boundaries. There is no
  // second, coplanar shell behind the glazing.
  const frame=(side:boolean,s:number)=>{
    const uv=(u:number,v:number) => side ? cabinAt(u,v,s) : cabinAt(s<0 ? 0 : 1,v,u*2-1)
    const slots=side
      ? truck ? [.073,.906]
      : van ? [.071,.369,.403,.644,.687,.971]
      : suv ? [.078,.221,.247,.546,.586,.959]
      : [.06,.187,.208,.535,.575,.951]
      : [.063,.937]
    const edges=[0,...slots,1]
    for(let i=0;i+1<edges.length;i++){
      const a=edges[i],d=edges[i+1],n=side ? Math.ceil(17*(d-a)) : Math.ceil(10*(d-a))
      for (const [lo,hi] of [[0,.085],[.085,.925],[.925,1]]) {
        const window=lo===.085 && i%2===1
        const post=lo===.085 && i%2===0 && i!==0 && i!==edges.length-2
        const coat=taxi ? 0xe6e5d9 : paint
        const pane=side && (van || suv) && i<=3 ? 0x0b1826 : glass
        b.skin(n,window||post ? 4 : 1,window ? pane : post ? gasket : coat,
          window ? (truck ? CAB : van ? VAN : CAR) : post||taxi ? 0 : PAINT,(u,v)=>uv(mix(a,d,u),mix(lo,hi,v)))
      }
    }
    for (const v of [.085,.925]) trim.bead(points(20,u=>uv(mix(slots[0],slots.at(-1)!,u),v)),
      v<.1 ? .013 : .009,v<.1 && !van ? rim : gasket,v<.1 ? BRIGHT : 0)
    for (const u of slots) trim.bead(points(6,v=>uv(u,.085+v*.84)),.009,gasket)
  }
  for(const s of [-1,1]) {
    frame(true,s)
    frame(false,s)
    const at=(x:number,y:number,extra=.009) => sidePoint(x,y,s,extra)
    if (!truck) {
      const centre = mix(a,d,van ? .665 : .555)
      const doorX = van ? -1.37 : suv ? -1.154 : -1.139
      const y0=bottom+.09, back=doorX+(van ? .449 : .264), front=d-(van ? .546 : .261)
      for (const [start,end] of [[doorX,back],[centre,centre-.018],[d-.069,front]]) {
        trim.seam(16,.009,.024,(v,gap)=>{
          const t=1-(1-v)**2
          const x=mix(start,end,van && start===doorX ? t*t : t)
          return at(x+gap,mix(hip(x),y0,v),.014)
        })
      }
      trim.seam(18,.007,.054,(v,gap)=>at(mix(back,front,v),y0+gap,.014))
      for (const x of [van ? .087 : doorX+.225, centre+.136]) {
        trim.pod(x,waist-.113,s*(depth(x,waist-.113)+.005),.186,.047,.022,0x23313a,0,.76,8)
        trim.pod(x,waist-.111,s*(depth(x,waist-.111)+.02),.171,.029,.033,rim,BRIGHT,.65,8)
      }
      trim.seam(32,.009,.56,(u,offset)=>{
        const x=mix(-1.865,1.66,u)
        return at(x,hip(x)-.049+offset,.012)
      })
      if (van) {
        trim.seam(14,.032,.021,(u,g)=>at(-1.963+u*1.166,.807+g,.018))
        trim.seam(14,.009,.48,(u,g)=>at(-1.963+u*1.166,.818+g,.022))
        b.pod(-2.09,1.167,s*(w-.079),.082,.467,.075,0xb5221c,LAMP,.44)
      }
      if (suv) {
        b.bead([[-1.557,1.502,.602*s],[-1.337,1.651,.602*s],[.173,1.651,.602*s],[.359,1.502,.602*s]],.026,gasket)
        trim.bead([[-1.32,1.673,.602*s],[.164,1.673,.602*s]],.012,rim,BRIGHT)
      }
      if (taxi) {
        b.skin(8,2,0xf7ebce,0,(u,v) => at(mix(-1.021,1.065,u),.773+.068*v))
        b.skin(8,2,0x24504a,0,(u,v) => at(mix(-1.012,1.06,u),.746+.025*v))
      }
    }
    const mirror=d-.172, y=waist+.119
    b.bead([[mirror+.04,waist,s*(w-.056)],[mirror,y-.034,s*(w+.092)]],.026,gasket)
    b.pod(mirror,y,s*(w+.108),.126,.118,.207,truck||van ? gasket : paint,truck||van ? 0 : PAINT,.64,8)
    trim.pod(mirror-.064,y,s*(w+.108),.031,.094,.169,0x86a0ac,BRIGHT,.57,8)
    trim.bead([[mirror+.058,y,s*(w+.08)],[mirror+.033,y,s*(w+.192)]],.007,0xffb941,LAMP)
    if (!truck) trim.seam(16,.005,.055,(u,gap)=>{
      const [x,y,z]=lid(mix(d,l-.074,u),s*mix(.89,.653,u)+gap)
      return [x,y+.006,z]
    })
    const wiper = (u:number) => cabinAt(1,.133+.054*u,mix(-.88,.861,(s>0 ? .476 : 0)+u*.463))
    trim.bead(points(5,wiper),.009,gasket)
  }
  b.skin(12,10,taxi ? 0xf2eedc : paint,taxi ? 0 : PAINT,(u,v)=>cabinAt(u,1,v*2-1))
  if (taxi) {
    b.pod(-.243,height+.008,0,.297,.061,.732,gasket,0,.34)
    b.pod(-.243,height+.084,0,.236,.158,.672,0xffefd2,LAMP,.46)
    trim.pod(-.243,height+.079,0,.25,.094,.445,0x22847b,LAMP,.44)
  }
  if (truck) bed(b,trim)
  return { shell:b.geometry(shape), trim:trim.geometry(shape) }
}

function bed(b:Bodywork, trim:Bodywork) {
  b.box(-.89,.467,0,2.737,.198,.959,0x343d43)
  b.box(-.863,.743,0,2.82,.11,1.583,0x66747b,BRIGHT)
  for(let i=-6;i<=6;i++)trim.box(-.853,.8,.115*i,2.672,.018,.039,0x899293,BRIGHT)
  for(const s of [-1,1]) {
    b.pod(-.863,.949,.772*s,2.806,.348,.072,paint,PAINT,.22,16)
    b.pod(-.865+1.39*s,.946,0,.057,.353,1.54,paint,PAINT,.22)
    b.bead(points(14,u=>[-1.52+.374*Math.cos(u*Math.PI),.313+.374*Math.sin(u*Math.PI),.738*s]),.062,gasket)
    b.box(-1.93,.244,s*.689,.032,.317,.228,0x242c31)
    b.pod(-2.266,.573,s*.591,.127,.102,.33,0xcf342c,LAMP,.46)
    b.pod(-2.267,.575,s*.726,.132,.102,.094,0xfbae46,LAMP,.42)
    for (const y of [.888,1.015]) {
      trim.bead([[-2.235,y,.811*s],[.5,y,.811*s]],.017,paint,PAINT)
      trim.bead([[-2.293,y,.733*s],[-2.293,y,0]],.018,paint,PAINT)
    }
    for(let i=0;i<4;i++){
      const x=-2.199+i*.888
      trim.box(x,.937,s*.832,.056,.362,.038,rim,BRIGHT)
      trim.box(x,.788,s*.836,.133,.037,.045,0x414f54)
    }
    for (const z of [.723,.385]) b.bead([[.531,1.047,s*z],[.531,1.829,s*z]],.023,rim,BRIGHT)
  }
  for (const y of [1.829,1.492]) b.bead([[.531,y,-.73],[.531,y,.73]],.022,rim,BRIGHT)
  b.box(-2.273,.561,0,.064,.124,.403,0x75aca4)
  // A pair of freight cases, secured under a small canvas cover.
  b.pod(-.27,1.012,0,1.366,.493,1.354,0x48685f,0,.29,16)
  for (const x of [-.712,.129]) {
    trim.bead([[x,.904,-.704],[x,1.234,-.633],[x,1.276,0],[x,1.234,.633],[x,.904,.704]],.019,0xc39a54)
  }
}
