import { Bodywork, BRIGHT, LAMP, PAINT, limit, mix, points, tau, type P } from './car-skin'
import { HERO } from './car-motion'

/** Fictional fleet. Lengths in metres. Axles are measured from the body
 * centre, including any rear overhang. Positive x is the front, z the kerb. */
export type Chassis = {
  length: number; width: number; height: number
  rear: number; front: number; radius: number; track: number
}
export const chassis = {
  saloon: { length:HERO.length, width:1.88, height:1.47, rear:-HERO.axle, front:HERO.axle, radius:HERO.radius, track:HERO.track },
  taxi: { length:4.65, width:1.81, height:1.49, rear:-1.32, front:1.4, radius:.321, track:.78 },
  suv: { length:4.48, width:1.88, height:1.62, rear:-1.34, front:1.39, radius:.352, track:.807 },
  van: { length:4.43, width:1.69, height:1.88, rear:-1.42, front:1.43, radius:.318, track:.722 },
  truck: { length:4.58, width:1.64, height:1.91, rear:-1.52, front:1.53, radius:.312, track:.70 },
  bus: { length:10.56, width:2.54, height:3.19, rear:-2.82, front:2.99, radius:.48, track:1.085 },
  bike: { length:1.62, width:.62, height:1.69, rear:-.55, front:.56, radius:.24, track:0 },
} satisfies Record<string, Chassis>
export type Vehicle = keyof typeof chassis
export const paint = 0xffffff, tyre = 0x20242a, gasket = 0x17222c, glass = 0x102635, rim = 0xb1bdc1

/** Recessed centre, rolled lip and shoulder. The faceted inside of the
 * arch is dark even when the wheel passes a pale stripe on the road. */
export function wheels(b: Bodywork, trim: Bodywork, spec: Chassis) {
  const { radius:r, track } = spec
  const bus = spec === chassis.bus
  const width = bus ? .143 : r*.316
  const z = width + .004
  const n = bus ? 24 : 20
  for (const side of [-1,1]) for (const x of [spec.rear, spec.front]) {
    const lathe = (model: Bodywork, shape: Pairs, tint: number, kind = 0, turns = n) =>
      model.lathe(x,r,side*track,side,shape.map(([k,h]) => [k*r, z*h]),tint,kind,turns)
    lathe(b,[[0,-.92],[.9,-.92],[1,-.61],[1,.64],[.91,.93],[.67,1],[.62,.86],[0,.85]],tyre)
    lathe(b,[[.69,1.012],[.64,1.024],[.60,.91],[.15,.93],[0,1]],0x859197,BRIGHT)
    lathe(trim,[[.82,.987],[.85,.987]],0x353a3f,0,32)
    lathe(trim,[[.69,1.02],[.66,1.055],[.628,1.04]],rim,BRIGHT,32)
    lathe(trim,[[.61,.96],[.53,.95],[.19,.96]],0x222a31,0,32)
    lathe(trim,[[.24,.963],[.194,1.083],[0,1.085]],0x97a5a9,BRIGHT)
    lathe(trim,[[.131,1.09],[0,1.09]],0x495157)
    trim.wheel(x, r, () => {
      const count = bus ? 10 : spec === chassis.suv ? 5 : spec===chassis.taxi ? 12 : 8
      for (let i=0;i<count;i++) {
        trim.skin(4,3,rim,BRIGHT,(u,v) => {
          const a = tau*(i + (u-.5)*(bus ? .69 : spec===chassis.suv ? .39+.11*(1-v) : .17+.27*(1-v)) + .17*v*v)/count
          const radius = mix(.18,.65,v)*r
          return [x+radius*Math.cos(a), r+radius*Math.sin(a), side*(track+z*(1.024+.027*Math.sin(v*Math.PI)+.081*Math.sin(u*Math.PI)))]
        })
      }
    })
  }
}
type Pairs = [number,number][]

type Deform = (x:number, y:number, z:number) => P

/** The rings around the wheel and the corners are much denser than those
 * across the doors. Use tangents of the bent sheet, independent of the
 * triangles meeting at a station. */
export function sheetNormal(at: (u:number,v:number) => P, deform: Deform, u:number, v:number): P {
  const h=.0001
  const a=deform(...at(u-h,v)), b=deform(...at(u+h,v))
  const c=deform(...at(u,v-h)), d=deform(...at(u,v+h))
  const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2]
  const i=d[0]-c[0], j=d[1]-c[1], k=d[2]-c[2]
  const nx=y*k-z*j, ny=z*i-x*k, nz=x*j-y*i
  const r = Math.hypot(nx,ny,nz) || 1
  return [nx/r,ny/r,nz/r]
}

/** Sections along the body. The hem actually goes up and around each
 * tyre. The geometry of the folded return and the liner share that arc. */
export function lowerBody(b: Bodywork, trim: Bodywork, spec: Chassis, rear: number, waist: number, sill: number, skirt: boolean, deform?: Deform) {
  const { length, width, radius:r } = spec
  const front = length/2, half = width/2, gap = r*1.116
  const bus = spec === chassis.bus, truck = spec === chassis.truck
  const corners = bus ? .225 : .166
  const hood = bus ? 0 : truck ? .085 : spec===chassis.suv ? .126 : .173
  const hip = (x:number) => waist - hood * limit(1+(x-front)/.85)**2
    - (bus || truck ? 0 : .077)*limit(1-(x-rear)/.56)**2
  const span = (x:number) => {
    const f = limit(1-Math.min(x-rear,front-x)/corners)
    return half - corners*(1-Math.sqrt(1-f*f))
  }
  const depth = (x:number,y:number) => {
    const v = limit((y-sill)/(hip(x)-sill))
    if (bus) return span(x)-.012*(1-v)**3-.015*v**4
    const blister = 1-limit((Math.min(Math.abs(x-spec.front), Math.abs(x-spec.rear))-.13)/.79)
    return span(x)-.019+.023*blister*blister*(3-2*blister)-.068*(1-v)**4-.034*v**6-.015*Math.sin(Math.PI*v)**3
  }
  const sidePoint = (x:number,y:number,s:number,dz=0):P => [x,y,s*(depth(x,y)+dz)]
  const stations = [rear,front]
  if (!bus) for(let k=1;k<16;k++) stations.push(mix(rear,front,k/16))
  for (const k of [.012,.067,.19,.39,.67,1,1.8,3]) {
    stations.push(rear+corners*k,front-corners*k)
  }
  const axles = truck ? [spec.front] : [spec.front,spec.rear]
  for (const x of axles) {
    for (let i=0;i<=16;i++) stations.push(x-gap*Math.cos(Math.PI*i/16))
    stations.push(x-gap-.022, x+gap+.022)
  }
  stations.sort((a,b)=>a-b)
  const at = (u:number) => stations[Math.round(u*(stations.length-1))]
  const hem = (x:number) => {
    const dx = Math.min(...axles.map(a=>Math.abs(x-a)))
    return dx>gap+1e-6 ? sill : r+Math.sqrt(Math.max(0,gap*gap-dx*dx))
  }
  const endNormal=(x:number,y:number,z:number) =>
    sheetNormal((u,v)=>[x,v,u],deform!,z,y)
  const sideNormal=(x:number,y:number,s:number):P => {
    // At a rounded end the side has an infinite dz/dx. Use the tangent
    // across the end panel itself, reversing it for this side's winding.
    if (x===front || x===rear) {
      const [i,j,k]=endNormal(x,y,s*depth(x,y)), sign=x===front ? -s : s
      return [sign*i,sign*j,sign*k]
    }
    return sheetNormal((u,v)=>sidePoint(u,v,s),deform!,x,y)
  }
  for (const s of [-1,1]) {
    b.skin(stations.length-1,bus ? 5 : 9,paint,PAINT,(u,v) => {
      const x=at(u)
      return sidePoint(x,mix(hem(x),hip(x),v),s)
    },1,deform ? ([x,y])=>sideNormal(x,y,s) : undefined)
    b.skin(stations.length-1,1,tyre,0,(u,v) => {
      const x=at(u), y=hem(x)
      return sidePoint(x,y,s,-v*(r*.91))
    })
    for (const a of axles) {
      b.skin(16,1,0x111820,0,(u,v) => [a+gap*Math.cos(Math.PI*u),
        mix(sill, r+gap*Math.sin(Math.PI*u),v), s*(half-r*.89)])
      const arch = (u:number,v:number):P => {
        const radius=gap+v*(bus ? .064 : skirt ? .053 : .027)
        const x=a+radius*Math.cos(Math.PI*u), y=r+radius*Math.sin(Math.PI*u)
        return sidePoint(x,y,s,.005+.011*Math.sin(v*Math.PI))
      }
      b.skin(16,2,skirt ? 0x323e45 : paint,skirt ? 0 : PAINT,arch)
      trim.bead(points(24,u=>arch(u,0)),.006,tyre)
      if (skirt) trim.bead(points(24,u=>arch(u,.83)),.005,0x637078,BRIGHT)
    }
    if (!truck) {
      const a=spec.rear+gap, d=spec.front-gap
      b.skin(2,2,skirt ? 0x24303b : paint,skirt ? 0 : PAINT,(u,v) =>
        sidePoint(mix(a,d,u),sill-.021+v*.099,s,.017))
      trim.bead(points(6,u=>sidePoint(mix(a+.042,d-.042,u),sill+.034,s,.027)),.009,rim,BRIGHT)
    }
  }
  // Close the ends and underbody. The top remains open under the cabin.
  for (const s of [-1,1]) {
    const x = s<0 ? rear : front
    // These rings meet both the side panel and the rolled bonnet. The same
    // sampling on each side prevents a row of pinholes on the curved seam.
    b.skin(18,bus ? 5 : 9,paint,PAINT,(u,v) => {
      const y=mix(sill,hip(x),v)
      return [x,y,(bus ? u*2-1 : -Math.cos(Math.PI*u))*depth(x,y)]
    },1,deform ? ([,y,z])=>endNormal(x,y,z) : undefined)
  }
  b.box((rear+front)/2,sill+.019,0,front-rear-.12,.062,width-r*1.97,tyre)
  return { hip, depth, sidePoint, stations, sideNormal, endNormal }
}

/** Each fascia is pressed into the same curved surface as the bonnet.
 * The dark surrounds extend onto the quarter panels with the lenses. */
export function fascias(b: Bodywork, trim: Bodywork, spec: Chassis, tail: boolean) {
  const van=spec===chassis.van || spec===chassis.truck
  const suv=spec===chassis.suv
  const x=spec.length/2, w=spec.width/2
  for(const s of [-1,1]) {
    if (s<0&&!tail) continue
    const front=s===1, low=front ? .478 : .514
    const band=(body:Bodywork, offset:number, y:number, half:number, height:number,
      color:number, kind:number, rise=0, flare=0)=>{
      body.skin(18,2,color,kind,(u,v)=>{
        const z=u*2-1
        return [s*(x+offset),y+(v-.5)*height+z*z*rise,z*(half+flare*(1-v))]
      })
    }
    const sill=front && suv ? .327 : .274
    band(b,.009,sill,w-.153,.089,0x24313a,0,.036,-.058)
    band(trim,.021,sill-.018,w-.199,.017,0x92a4ac,BRIGHT,.032)
    if (front) {
      band(b,.019,.355,van ? .376 : .395,.129,gasket,0,.007,.081)
      band(b,.012,suv ? .668 : .605,w-.298,van ? .155 : suv ? .19 : .069,gasket,0,.011)
      if(suv) for(let j=-5;j<=5;j++){
        const z=j*.083
        trim.bead([[x+.021,.565,z],[x+.021,.756,z]],.008,0x5b6872,BRIGHT)
      }
      for (const h of [.314,.347,.38]) band(trim,.031,h,van ? .392 : .418,.009,0x54616a,BRIGHT,.01)
      band(trim,.027,van ? .65 : suv ? .764 : .631,w-.279,.016,rim,BRIGHT,.021)
    } else {
      band(trim,.017,.643,w-.338,.022,rim,BRIGHT,.013)
      band(b,.014,.731,w-.224,.076,0x3d2229,0,.015)
      band(trim,.019,.741,w-.261,.018,0xe53626,LAMP,.017)
    }
    band(b,.022,low,.226,.132,gasket,0)
    band(b,.029,low,.213,.115,0x78aaa7,0)
    for (const side of [-1,1]) {
      const top=front ? van ? .613 : suv ? .714 : .596 : .714
      const lamp=front ? 0xe2f5fe : 0xf43825
      const height=van ? .173 : suv ? .111 : .093
      // A pair of swept housings. The amber marker is at the outer end.
      const lens=(u:number,v:number,lift:number):P=>{
        const z=mix(w-(suv ? .537 : .486),w-.107,u)
        const curve=Math.max(0,u-.79)*4.76
        const y=top+.055*u*u+(v-.5)*height*(1-.32*u)
        return [s*(x+lift-.033*curve*curve),y,side*z]
      }
      b.skin(12,3,front ? 0x21303d : 0x8d2824,0,(u,v)=>lens(u,v,.028))
      b.skin(11,2,front ? 0xc3dcea : lamp,front ? BRIGHT : LAMP,(u,v)=>lens(.054+u*.918,.19+.582*v,.038))
      trim.bead(points(12,u=>lens(.044+u*.919,.844,.044)),.008,lamp,LAMP,6,1.64)
      for (let i=0;i<3;i++) trim.skin(2,2,lamp,LAMP,(u,v)=>lens(.118+i*.237+.173*u,.292+.361*v,.047),1.63)
      trim.bead(points(3,u=>lens(.817+u*.155,.141,.042)),.01,0xffa521,LAMP)
      if (front && (suv||van)) {
        // Rounded inset, clear of the valance and of the upper lens.
        const z=side*(w-.279), y=suv ? .472 : .422
        b.pod(x+.009,y,z,.065,.125,.215,0x21303d,0,.56,12)
        trim.pod(x+.042,y+.006,z,.021,.038,.139,lamp,LAMP,.73,10)
        trim.bead(points(6,u=>[x+.04,y-.037+.022*u*u,z+side*(u-.5)*.161]),.007,rim,BRIGHT)
      } else {
        trim.bead(points(7,u=>[s*(x+.023),.355+.035*u,side*(w-.331+u*.165)]),.018,lamp,LAMP)
      }
    }
  }
}
