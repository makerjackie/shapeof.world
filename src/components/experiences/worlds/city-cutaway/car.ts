import { Bodywork, bow, BRIGHT, LAMP, PAINT, WINDOW, limit, mix, points, profile, tau, type P } from './car-skin'
import { HERO } from './car-motion'
const gold = 0xff8c24, panel = 0x724524, rubber = 0x0f141b, alloy = 0xacc1cd
const glass = 0x102534, lamp = 0xe0f8ff
const bodyWidth = profile([
  [-2.38,.76], [-2.28,.882], [-2.04,.933], [-1.46,.966], [-.36,.928],
  [.65,.937], [1.41,.959], [1.91,.926], [2.23,.861], [2.38,.716],
])
const shoulder = profile([
  [-2.38,.773], [-2.22,.872], [-1.51,.935], [-.93,.924], [0,.86],
  [.86,.828], [1.39,.845], [1.85,.807], [2.18,.723], [2.38,.607],
])
const roof = profile([
  [-2.38,.839], [-2.2,.949], [-1.95,.99], [-1.7,1.064], [-1.25,1.31],
  [-.85,1.432], [-.43,1.475], [-.12,1.468], [.23,1.407], [.55,1.262],
  [.93,1.032], [1.14,.966], [1.52,.934], [1.9,.886], [2.18,.801], [2.38,.677],
])
const flank = profile([[0,-.083],[.09,-.042],[.17,-.024],[.36,-.031],[.69,-.002],[.81,0],[.92,-.016],[1,-.037]])
const floor = (x: number) => .162 + .059 * limit((Math.abs(x) - 1.91) * 1.9)
function sill(x: number) {
  const d = Math.abs(Math.abs(x) - HERO.axle)
  const y = HERO.radius + Math.sqrt(Math.max(0, .388 ** 2 - d*d))
  return mix(y, floor(x), limit((d-.388)/.027))
}

function hip(x: number, y: number) {
  return bodyWidth(x) + flank((y - floor(x))/(shoulder(x) - floor(x)))
}
function haunch(x: number, y: number) {
  const height = y - shoulder(x)
  return bodyWidth(x) - .037 - .247*height - .065*(1 - Math.exp(-height*8.8)) - .041*height**2
}
function edge(x: number) {
  const h = roof(x), belt = shoulder(x)
  return h - Math.min(.068, (h-belt) * .54)
}
function lid(x: number, u: number, lift = 0): P {
  const e = edge(x)
  const z = haunch(x, e) * u
  const y = roof(x) - (roof(x)-e) * (.49*u*u + .51*u**10)
  return [x, y + lift, z]
}

// Smooth partial derivatives keep long highlights straight even where a wheel
// arch introduces extra longitudinal sections into a door skin.
function flankNormal([x,y,z]: P): P {
  const side = Math.sign(z)
  const h = .0005
  const dx = (hip(x+h,y)-hip(x-h,y))/(2*h)
  const dy = (hip(x,y+h)-hip(x,y-h))/(2*h)
  const bx = bow(x+h,y,z)-bow(x-h,y,z)
  const by = bow(x,y+h,z)-bow(x,y-h,z)
  const dz = bow(x,y,z+h)-bow(x,y,z-h)
  const ds = 1-(bx+side*dx*dz)/(2*h)
  const dt = -(by+side*dy*dz)/(2*h)
  return [-side*dx,side*(dx*dt-ds*dy),ds]
}

function sideGlass(b:Bodywork, windows:Bodywork | undefined, sign:number, color:number) {
  const n = windows ? 49 : 13
  const rear = -1.458, front = .975
  const windowY = (x:number,t:number) => {
    const lower = shoulder(x)+.029
    const f = limit((x-rear)/.414)*limit((front-x)/.35)
    return mix(lower,mix(lower+.007,edge(x)-.029,Math.sqrt(f)),t)
  }
  const panelAt = (x:number,y:number,offset=0):P => [x,y,sign*(haunch(x,y)+offset)]
  const pane = (u:number,v:number):P => {
    const x = mix(rear,front,sign>0 ? u : 1-u)
    return panelAt(x,windowY(x,v), .009*Math.sin(v*Math.PI))
  }
  for (const [x0,x1] of [[-2.38,rear],[front,2.38]]) {
    b.skin(windows ? 35 : 11,3,color,PAINT,(u,v) => {
      const x = mix(x0,x1,u)
      return panelAt(x,mix(shoulder(x),edge(x),v))
    })
  }
  b.skin(n,2,color,PAINT,(u,v) => {
    const x = mix(rear,front,u)
    return panelAt(x,mix(shoulder(x),windowY(x,0),v))
  })
  b.skin(n,2,color,PAINT,(u,v) => {
    const x = mix(rear,front,u)
    return panelAt(x,mix(windowY(x,1),edge(x),v))
  })
  const target = windows ?? b
  target.skin(n,windows ? 8 : 3,glass,WINDOW,pane)
  for (const [x,w] of [[-.249,.063],[-1.096,.016]]) {
    b.skin(1,6,0x17212b,WINDOW,(u,v) => {
      const xp = x+w*(u-.5)-.084*v
      return panelAt(xp,windowY(xp,v),.013)
    })
    if (windows) {
      b.bead(points(5,v => {
        const xp = x+w*.5-.084*v
        return panelAt(xp,windowY(xp,v),.015)
      }),.003,0x3f505d,BRIGHT)
    }
  }
  for (const e of [0,1]) {
    const bead = points(n,t => pane(t,e))
    b.bead(bead,.010,0x23303c,0,4)
    if (windows) b.bead(bead.map(([x,y,z])=>[x,y+(e ? .009 : -.01),z+.006*sign]),.0048,alloy,BRIGHT)
  }
}

function canopy(b:Bodywork, windows:Bodywork | undefined, color:number) {
  // Each pane replaces its patch of bodywork. Seat backs, pillars and the
  // driver's silhouette have true depth and parallax behind this surface.
  const e = .908
  // The seventeen background cars share a coarser roof. The foreground
  // car keeps its full curved glass, headliner and interior.
  const n = windows ? 22 : 7
  const bands = [-2.38,-1.695,-1.079,-.938,.084,.201,1.041,2.38]
  const taper = [0,.075,.024,.022,.008,-.029,-.081,0]
  for (let i=0;i<bands.length-1;i++) {
    const dark = i%2 === 1
    const span = dark && i!==3 && windows ? windows : b
    const from = (z:number) => bands[i]+taper[i]*z*z
    const to = (z:number) => bands[i+1]+taper[i+1]*z*z
    const at = (u:number,z:number):P => lid(mix(from(z),to(z),u),z*e)
    const steps = Math.max(3,Math.round(n*(bands[i+1]-bands[i])))
    span.skin(steps,n,dark ? glass : color,dark ? (span===b ? WINDOW : BRIGHT) : PAINT,(u,v) => at(u,1-2*v))
    for (const side of [-1,1]) {
      b.skin(steps,3,color,PAINT,(u,v) => lid(mix(from(1),to(1),u),side*mix(e,1,v)))
    }
    if (!dark) continue
    for (const s of [-1,1]) b.bead(points(steps,u=>at(u,s)),.007,0x152331,0,4)
    for (const u of [0,1]) b.bead(points(n,v=>at(u,1-2*v)),.008,0x152331,0,4)
  }
  if (windows) {
    // Soft headliner and rear-view mirror.
    b.skin(12,6,0x1f282d,0,(u,v)=>lid(mix(-.994,.135,u),v*1.94-.97,-.017))
    b.box(.287,1.307,0,.036,.057,.206,0x192831)
    b.box(.267,1.306,0,.007,.044,.19,0x627686,BRIGHT)
    b.bead([[.287,1.317,0],[.242,1.405,0]],.014,rubber)
  }
}

function arch(b:Bodywork, a:number, side:number, detail:boolean) {
  const hollow = (u:number,v:number):P => {
    const x = a+.407*Math.cos(u*Math.PI)
    return [x, mix(.131,.358+.397*Math.sin(u*Math.PI),v),side*.632]
  }
  b.skin(detail ? 22 : 10,1,0x11171b,0,hollow)
  if (!detail) return
  // The fixed calliper follows a short arc behind the wheel spokes.
  const brake = (u:number,v:number,z:number):P => {
    const angle = mix(-.512,.54,u)
    const r = mix(.117,.206,v) - .016*(2*u-1)**6
    return [a-Math.sign(a)*r*Math.cos(angle),HERO.radius+r*Math.sin(angle),z*side]
  }
  b.skin(11,2,0xa33524,0,(u,v)=>brake(u,v,.889))
  for (const end of [0,1]) {
    b.skin(11,1,0x782512,0,(u,v)=>brake(u,end,.888-v*.051))
    b.skin(2,1,0x782512,0,(u,v)=>brake(end,u,.888-v*.051))
  }
  b.skin(5,1,0xf18f56,0,(u,v)=>brake(.31+u*.42,v*.087+.39,.891))
  for (const j of [.11,.89]) {
    const [x,y,z] = brake(j,.55,.895)
    b.lathe(x,y,z,side,[[0,.001],[.011,.001],[.011,-.008]],0x536170,BRIGHT,8)
  }
  // Rolled wheel-opening flange and a narrow return to the arch liner.
  const lip = (u:number,v:number):P => {
    const angle = Math.PI*u
    const r = .388+.031*v
    const x = a+Math.cos(angle)*r, y = HERO.radius+Math.sin(angle)*r
    return [x,y,side*(hip(x,y)+.002+.006*Math.sin(Math.PI*v))]
  }
  b.skin(38,4,gold,PAINT,lip)
  b.bead(points(38,u=>lip(u,0)),.0035,0x383029)
}

function shell(b: Bodywork, color: number, windows?:Bodywork) {
  const detailed = !!windows
  const xs: number[] = []
  const resolution = detailed ? 106 : 30
  for (let i = 0; i <= resolution; i++) xs.push(mix(-2.38,2.38,i/resolution))
  for (const a of [-HERO.axle, HERO.axle]) {
    const n = detailed ? 27 : 9
    for (let i = 0; i <= n; i++) xs.push(a + .388*Math.cos(i/n*Math.PI))
    xs.push(a-.415, a+.415)
  }
  xs.sort((a,b) => a-b)
  const at = (u: number) => xs[Math.round(u*(xs.length-1))]
  for (const sign of [-1, 1]) {
    b.skin(xs.length-1,detailed ? 17 : 5,color,PAINT,(u,v) => {
      const x = at(u), y = mix(sill(x),shoulder(x),v)
      return [x,y,sign*hip(x,y)]
    },1,flankNormal)
    b.skin(xs.length-1,1,rubber,0,(u,v) => {
      const x = at(u), y = sill(x)
      return [x,y,sign*mix(hip(x,y),.578,v)]
    })
    sideGlass(b,windows,sign,color)
    if (detailed) sideDetail(b,sign)
    else {
      b.bead([[.735,.893,.812*sign],[.712,.971,1.046*sign]],.036,rubber)
      b.box(.717,.979,1.023*sign,.112,.089,.19,color,PAINT)
      b.bead([[-.979,.222,sign*.922],[0,.21,sign*.884],[.979,.222,sign*.923]],.025,0x1b2e36)
    }
    for (const a of [-HERO.axle,HERO.axle]) arch(b,a,sign,detailed)
  }
  canopy(b,windows,color)
  b.box(0,.185,0,4.48,.085,1.14,0x101720)
  for (const sign of [-1,1]) {
    const x = sign*2.38, belt = shoulder(x)
    b.skin(detailed ? 22 : 10, 3, color, PAINT, (u,v) => {
      const [,top,z] = lid(x,u*2-1)
      return [x,mix(belt,top,v),mix(hip(x,belt)*(u*2-1),z,v)]
    })
    b.skin(detailed ? 26 : 12, 10, color, PAINT, (u,v) => {
      const y = mix(floor(x),belt,v)
      return [x,y,hip(x,y)*(u*2-1)]
    })
  }
  bumpers(b,detailed)
}

function sideDetail(b: Bodywork, sign: number) {
  const p = (x: number, y: number, dz = .002): P => [x,y,sign*(hip(x,y)+dz)]
  const bottom = profile([[0,.206],[.03,.214],[.09,.228],[.84,.222],[1,.255]])
  b.skin(21,2,0x1c252d,BRIGHT,(u,v) => p(mix(-1.016,1.017,u),mix(.148,bottom(u),v),.018))
  b.bead(points(18,u => p(mix(-.956,1.015,u),bottom(u),.022)),.005,alloy,BRIGHT)
  for (const [x0,x1] of [[-1.267,-.79],[-.281,-.24],[.893,.827]]) {
    b.bead(points(24,u => {
      const x = x0 < -1 ? mix(x1,x0,u**3.4) : mix(x1,x0,.55*u+.45*Math.sin(u*1.57))
      const y = mix(.227,shoulder(x)+.007,u)
      return p(x,y)
    }),.0028,panel)
  }
  for (const x of [-.934,-.13]) {
    b.bead(points(6,u => p(x+u*.158, shoulder(x+u*.158)-.091,.005)),.011,panel)
    b.bead(points(6,u => p(x+.007+u*.144, shoulder(x+u*.144)-.087,.013)),.0085,0xe09453,PAINT)
  }
  b.bead(points(22,u => {
    const x = mix(-1.29,1.76,u)
    return p(x,shoulder(x)-.057,.001)
  }),.0021,0xffba68,PAINT)
  b.bead([[.767,.9,.82*sign],[.822,.918,.958*sign],[.825,.956,1.016*sign]],.031,rubber,0,8)
  const mirror = (u: number,v: number, lift = 0): P => {
    const r = Math.sin(v*Math.PI)
    return [.787 + .096*r*Math.cos(tau*u),.989+.072*Math.cos(v*Math.PI)+lift,sign*(1.039+.132*r*Math.sin(tau*u))]
  }
  b.skin(16,5,gold,PAINT,(u,v) => mirror(u,v*.62))
  b.skin(16,4,rubber,0,(u,v) => mirror(u,.62+v*.38))
  b.bead(points(8,u => mirror(u*.37,.54)),.006,0xffd47e,LAMP,4,1.75)
  for (const z of [.614,.659]) {
    b.bead(points(24,u => lid(mix(1.018,2.21,u),sign*mix(z,.863,u),.003)),.0022,z<.65 ? panel : 0xffaf65,z<.65 ? 0 : PAINT)
  }
}

function cabin(b:Bodywork) {
  const leather = 0x33424b
  const deep = 0x1a2531
  function oval(x:number,y:number,z:number,rx:number,ry:number,rz:number,col:number, tilt=0, square=.78) {
    const rounded = (s:number) => Math.sign(s)*Math.abs(s)**square
    b.skin(14,9,col,0,(u,v) => {
      const t = Math.PI*v
      const dy = ry*rounded(Math.cos(t)), radius = rounded(Math.sin(t))
      return [x+rx*radius*rounded(Math.cos(tau*u))+tilt*dy, y+dy, z+rz*radius*rounded(Math.sin(tau*u))]
    })
  }
  b.box(0,.448,0,3.196,.262,1.471,deep)
  b.box(-1.406,.81,0,.456,.198,1.52,deep)
  for (const s of [-1,1]) {
    const z = .414*s
    oval(-.101,.811,z,.086,.328,.224,leather,-.21,.61)
    oval(-.106,.789,z,.095,.267,.174,0x47545e,-.21)
    for (const h of [-1,1]) b.bead([[-.149,1.077,z+h*.065],[-.162,1.201,z+h*.065]],.009,0x70858e,BRIGHT)
    oval(-.171,1.217,z,.084,.102,.141,0x364956,-.061,.56)
    oval(-.957,.932,z,.126,.21,.221,leather,-.21)
    oval(-1.018,1.14,z,.084,.079,.139,leather,-.13,.64)
    b.box(-.238,.623,s*.778,2.072,.422,.102,deep)
    b.bead([[-1.18,.895,s*.797],[-.272,.867,s*.802],[.829,.827,s*.795]],.024,deep)
    b.bead([[-.245,.794,s*.794],[-.331,1.392,s*.622]],.043,deep)
  }
  oval(.739,.796,0,.26,.096,.806,0x24313a,0,.52)
  b.box(.657,.915,0,.043,.167,.253,deep)
  b.box(.632,.915,0,.006,.149,.228,0x417388,LAMP,.74)
  for (let i=0;i<3;i++) b.box(.627,.947-.028*i,-.056,.006,.007,.08,0xaddcef,LAMP,.84)
  const wheel = (u:number):P => {
    const y = Math.sin(u*tau)*.154
    return [.455+.323*y,.872+y,-.404+.154*Math.cos(u*tau)]
  }
  b.bead(points(26,wheel),.019,0x1c2734,0,8)
  b.bead([[.692,.759,-.42],[.454,.872,-.404]],.04,deep)
  b.bead([wheel(0),[.455,.877,-.404],wheel(.5)],.018,leather)
  // Left-hand-drive silhouette. Hands remain on the rim even as the body pitches.
  oval(.05,.865,-.404,.132,.246,.21,0x253a47,-.17)
  oval(.047,1.095,-.404,.067,.106,.057,0x85583e,.1)
  oval(.056,1.204,-.404,.095,.125,.085,0xa27250,.095,.91)
  oval(.037,1.258,-.404,.107,.101,.097,0x252321,.08)
  oval(.046,1.193,-.324,.018,.027,.014,0x935f42)
  oval(.144,1.198,-.404,.024,.019,.022,0x946548)
  b.bead([[.123,1.227,-.328],[.15,1.226,-.397],[.123,1.227,-.477]],.007,deep)
  for (const s of [-1,1]) {
    const hand = wheel(s<0 ? .411 : .089)
    const elbow:P = [.274,.843,-.404+s*.177]
    b.bead([[.053,1.009,-.404+s*.152],elbow,hand],.041,0x314654,0,9)
    oval(hand[0],hand[1],hand[2],.029,.039,.026,0xa57254)
  }
  b.bead([[.12,1.083,-.564],[.187,.788,-.27]],.019,0x141820,0,4)
}

function emblem(b:Bodywork,sign:number,y:number,detail:boolean) {
  const board = (back:number,half:number,h:number,col:number,kind:number) => {
    b.skin(detail?12:6,2,col,kind,(u,v)=>[sign*back,y+h*(v-.5),half*(2*u-1)])
  }
  board(2.395,.237,.137,0x12212a,0)
  board(2.399,.226,.121,0x7eb6b3,0)
  if (!detail) return
  // Original Tidewater Bay fleet code TW · 3068 in narrow solid strokes.
  const lines = [
    ['79','82'],['71539'],[],['7931','46'],['79317'],['971364'],['79317','46'],
  ]
  const ink = 0x163841
  for (let i=0;i<lines.length;i++) {
    const p = (id:number):P => {
      const row = Math.floor((id-1)/3), col = (id-1)%3
      return [2.404*sign, y+(row-1)*.034, sign*((3-i)*.058-(col-1)*.017)]
    }
    if (i===2) b.box(2.404*sign,y,sign*.058,.009,.013,.013,ink)
    for (const line of lines[i]) {
      for (let j=1;j<line.length;j++) {
        const p0=p(+line[j-1]), p1=p(+line[j])
        const len = Math.hypot(p1[1]-p0[1],p1[2]-p0[2])
        if (len===0) continue
        b.skin(1,1,ink,0,(u,v) => [p0[0],mix(p0[1],p1[1],u)+(v-.5)*.01*(p1[2]-p0[2])/len,
          mix(p0[2],p1[2],u)-(v-.5)*.01*(p1[1]-p0[1])/len])
      }
    }
  }
}

function bumpers(b:Bodywork, detail:boolean) {
  function band(x:number,y:number,w:number,h:number,col:number,kind:number,lift:number,
    flare=0,intensity=1) {
    b.skin(detail?24:10,2,col,kind,(u,v)=>{
      const z = u*2-1
      return [x,y+h*(v-.5)+lift*z*z,z*(w+flare*(1-v))]
    },intensity)
  }
  for (const side of [-1,1]) {
    const point = (u:number,lift:number,outward:number):P => {
      const v = limit((u-.442)/.558)
      const x = 2.38-.368*v**1.37
      const y = .541+.134*u+lift
      const z = u<.442 ? mix(.289,hip(2.38,y),u/.442) : hip(x,y)
      return [x+outward*(1-v),y,side*(z+outward*limit(u*2.26))]
    }
    b.skin(detail?31:11,3,0x142434,WINDOW,(u,v)=>point(u,(.107-.07*u)*(v-.54),.013))
    b.bead(points(detail?29:11,u=>point(u,.043-.027*u,.018)),.009,lamp,LAMP,5,3.7)
    b.bead(points(detail?21:9,u=>point(.28+u*.69,-.016+.016*u,.021)),.0045,lamp,LAMP,4,1.86)
    if (detail) {
      for (let i=0;i<3;i++) {
        const u0=.038+.105*i
        b.skin(3,2,0x667f92,BRIGHT,(u,v)=>point(u0+u*.087,(v-.5)*.066-.01,.025))
        b.skin(3,1,0xe7fcff,LAMP,(u,v)=>point(u0+.007+u*.069,(v-.5)*.033-.009,.029),2.13)
      }
      b.bead(points(8,u=>point(.71+u*.276,-.007,.021)),.004,0xffb83c,LAMP,5,1.2)
      b.bead(points(16,u=>{
        const x = -2.38+.327*u
        return [x-.007,.749+.028*u,side*(hip(x,.749+.028*u)+.014)]
      }),.018,0xff1829,LAMP,6,2.13)
    }
    const scoop = (u:number,v:number,x:number):P => [x,.249+.16*v+.022*u,side*(.512+.074*v+(.154-.041*v)*u)]
    b.skin(6,3,0x102332,WINDOW,(u,v)=>scoop(u,v,2.391))
    b.bead(points(4,v=>scoop(1,v,2.396)),.008,alloy,BRIGHT)
    if (detail) {
      for (const v of [.18,.37,.56,.75]) {
        b.bead(points(4,u=>scoop(.09+.849*u,v,2.398)),.004,0x5c7688,BRIGHT)
      }
      b.bead(points(5,u=>scoop(.038+.85*u,.875,2.401)),.006,lamp,LAMP,5,1.84)
    }
    b.box(-2.391,.337,.56*side,.012,.021,.147,0xff4427,LAMP,1.43)
  }
  band(2.391,.539,.352,.014,0x324255,WINDOW,.013)
  band(2.399,.552,.344,.007,0xd2eff5,LAMP,.022)
  band(2.394,.308,.409,.139,0x10191e,0,.012,.081)
  band(2.397,.222,.559,.043,0x2a3541,BRIGHT,.012,.044)
  if (detail) {
    for (let j=0;j<4;j++) band(2.395,.254+j*.032,.459-j*.018,.005,0x43596c,BRIGHT,.015)
    for (let j=-6;j<=6;j++) {
      b.bead([[2.394,.251,j*.065],[2.394,.382,j*.065]],.003,0x293b4d,0,4)
    }
    b.bead([[2.401,.62,-.051],[2.402,.599,0],[2.401,.62,.051]],.006,alloy,BRIGHT)
  }
  band(-2.391,.759,.711,.078,0x391925,WINDOW,.004)
  band(-2.398,.752,.729,.021,0xff1b2a,LAMP,.014,0,2.1)
  band(-2.396,.776,.711,.008,0xff573c,LAMP,.014,0,1.68)
  band(-2.395,.264,.652,.085,rubber,0,.01)
  emblem(b,1,.45,detail)
  emblem(b,-1,.521,detail)
}

export function coupe() {
  const body = new Bodywork(), windows = new Bodywork()
  shell(body,gold,windows)
  cabin(body)
  return { body:body.geometry(true), windows:windows.geometry() }
}

/** One alloy and tyre assembly, reused at all four contact patches. */
export function roadWheel(mobile: boolean) {
  const wheel = new Bodywork()
  const n = mobile ? 36 : 56
  const rim = (section: [number, number][], tint: number, kind=0) =>
    wheel.lathe(0,0,0,1,section,tint,kind,n)
  rim([[.241,-.103],[.313,-.106],[.342,-.088],[.352,-.069],[.352,.073],[.345,.096],
    [.32,.115],[.27,.119],[.248,.11],[.247,.087],[.241,-.103]],0x1f252b)
  rim([[.238,.089],[.245,.116],[.259,.116],[.26,.112],[.249,.095],[.244,-.057]],alloy,BRIGHT)
  rim([[.012,.03],[.22,.03],[.22,.055],[.012,.055]],0x30404a,BRIGHT)
  rim([[.266,.117],[.27,.122],[.274,.119]],0x2a323c)
  rim([[.314,.115],[.32,.117],[.323,.113]],0x343d47)
  if (!mobile) {
    for (let i=0;i<56;i++) {
      const a = i*tau/56
      wheel.skin(1,2,0x39424c,0,(u,v) => {
        const r = mix(.275,.306,v)
        const angle = a + u*.013 + v*.094
        return [r*Math.cos(angle),r*Math.sin(angle),.119]
      })
    }
    for (let i=-1;i<=1;i++) rim([[.3524,.045*i-.004],[.3524,.045*i+.004]],0x0c1014)
    rim([[.187,.056],[.205,.056]],0x4b5967,BRIGHT)
    for (let k=0;k<25;k++) {
      const x = .19*Math.cos(k/25*tau), y=.19*Math.sin(k/25*tau)
      wheel.lathe(x,y,.058,1,[[0,0],[.006,0]],rubber,0,6)
    }
  }
  rim([[0,.059],[.081,.059],[.077,.111],[.052,.124],[0,.124]],0x526775,BRIGHT)
  rim([[0,.126],[.04,.126]],0x202c38)
  rim([[.03,.127],[.034,.127]],alloy,BRIGHT)
  for (let i=0;i<5;i++) {
    const angle = i/5*tau
    wheel.lathe(.053*Math.cos(angle),.053*Math.sin(angle),.12,1,[[.009,0],[.008,.006],[0,.006]],0x404e59,BRIGHT,6)
    for (const hand of [-1,1]) {
      const rib = (u:number, v:number, z:number):P => {
        const r = mix(.059,.246,u), w = (.023-.009*u+.007*u**6)*v
        const a = angle + (.082+.182*u**1.7)*hand - .095*u
        return [r*Math.cos(a)-w*Math.sin(a),r*Math.sin(a)+w*Math.cos(a),z+.012*Math.sin(u*Math.PI)]
      }
      wheel.skin(4,1,0x5e6c7c,BRIGHT,(u,v) => rib(u,2*v-1,.103))
      for (const h of [-1,1]) {
        wheel.skin(4,1,0x283744,0,(u,v) => rib(u,h,.065+.038*v))
        wheel.skin(4,1,0xb5bfc2,BRIGHT,(u,v) => rib(u,h*(.79+.2*v),.111-.007*v))
      }
    }
  }
  return wheel.geometry()
}

function staticWheel(b:Bodywork,x:number,y:number,z:number,side:number,scale=1) {
  const lathe = (section:[number,number][],rgb:number,kind=0) =>
    b.lathe(x,y,z,side,section.map(([r,dz]):[number,number] => [r*scale,dz*scale]),rgb,kind,scale > 1 ? 18 : 16)
  lathe([[.04,-.081],[.318,-.103],[.352,-.069],[.352,.078],[.321,.109],[.222,.11],[.22,.083],[.012,.083]],0x111822)
  lathe([[.222,.107],[.241,.114],[.25,.106]],alloy,BRIGHT)
  lathe([[.001,.116],[.091,.111],[.105,.083]],0x6f8291,BRIGHT)
  lathe([[.104,.086],[.221,.085]],0x374652,BRIGHT)
  for (let i=0;i<9;i++) {
    b.skin(1,2,0x96a2a8,BRIGHT,(u,v)=>{
      const a = tau*i/9+u*.143+v*.155, r = mix(.081,.235,v)*scale
      return [x+r*Math.cos(a),y+r*Math.sin(a),z+side*scale*.111]
    })
  }
}

export function commuter() {
  const shellBody = new Bodywork()
  shell(shellBody,0xffffff)
  for (const s of [-1,1]) for (const a of [-HERO.axle,HERO.axle]) {
    staticWheel(shellBody,a,HERO.radius,s*HERO.track,s)
  }
  return shellBody.geometry(true)
}

/** Electric bus with inset platform doors, rooftop equipment and interior light bands. */
export function bus() {
  const b = new Bodywork()
  const celadon = 0x158884
  b.box(0,1.92,0,10.24,2.04,2.33,0xbfd7dc)
  b.box(0,2.175,0,10.275,1.342,2.377,glass,WINDOW)
  b.box(0,.724,0,6.08,.643,2.352,celadon,PAINT)
  b.box(0,2.954,0,10.147,.247,2.345,0xdce0d7)
  b.box(.25,3.215,0,4.4,.314,1.756,0x7c8e99)
  for (const s of [-1,1]) {
    b.box(0,1.181,s*1.178,10.26,.615,.065,celadon,PAINT)
    b.box(0,1.482,s*1.212,10.23,.065,.009,0xa8e5ce)
    b.box(0,2.727,s*1.192,10.195,.055,.011,0xffd8a6,LAMP,1.25)
    b.box(0,2.475,s*1.19,10.174,.099,.011,0x745339,LAMP,.93)
    b.box(0,1.99,s*1.196,10.221,.043,.021,0x344049)
    b.box(s*4.61,.662,0,1.03,.586,2.409,celadon,PAINT)
    b.box(s*5.134,.735,0,.052,1.013,2.317,celadon,PAINT)
    b.box(s*5.151,1.966,0,.021,1.526,2.307,0x102633,WINDOW)
    for (let i=0;i<8;i++) b.box(-4.845+i*1.391,2.208,s*1.193,.077,1.286,.044,0x101d27)
    for (let i=0;i<10;i++) b.box(-1.55+i*.244,3.219,s*.88,.079,.203,.019,0x435361)
    for (const a of [-3.554,3.554]) {
      b.box(a,.746,s*.907,1.068,.539,.366,rubber)
      staticWheel(b,a,.481,s*1.049,s,1.37)
      b.bead(points(15,u => [a+.563*Math.cos(Math.PI*u),.487+.563*Math.sin(Math.PI*u),s*1.211]),.049,0x25343b)
      b.box(a+Math.sign(a)*.663,.658,s*1.212,.096,.035,.03,0xff9427,LAMP,1.78)
    }
    b.box(5.167,.75,s*.795,.041,.138,.445,lamp,LAMP,2.7)
    b.box(-5.169,.771,s*.946,.032,.347,.148,0xff3a25,LAMP,2.4)
    b.box(5.116,2.691,s*1.23,.254,.054,.314,0x102333)
    b.box(5.254,2.554,s*1.335,.12,.275,.12,0x111d28)
  }
  for (const x of [.113,4.478]) {
    b.box(x,1.59,1.216,1.036,2.378,.068,0x192731)
    for (const s of [-1,1]) {
      b.box(x+.24*s,1.754,1.263,.385,1.84,.04,glass,WINDOW)
      b.box(x+.042*s,1.576,1.287,.03,1.177,.025,0xffae46)
    }
  }
  b.box(5.173,2.598,0,.024,.299,1.802,0x141f2a)
  for (let i=0;i<15;i++) b.box(5.189,2.599,.045*i-.329,.01,.09+.036*Math.sin(i*3),.029,0xffad3f,LAMP,1.9)
  return b.geometry()
}
