import { Bodywork, bow, BRIGHT, LAMP, PAINT, WINDOW, limit, mix, points, profile, tau, type P } from './car-skin'
import { HERO } from './car-motion'
import { sheetNormal } from './vehicle-body'
const gold = 0xd9772e, panel = 0x724524, rubber = 0x0f141b, alloy = 0xacc1cd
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

const rear = -1.458, front = .975
const bands = [-2.38,-1.695,-1.079,-.938,.084,.201,1.041,2.38]
const taper = [0,.075,.024,.022,.008,-.029,-.081,0]
const joins = bands.map((x,i) => x + taper[i])
const glassEdge = .908

function sideGlass(b:Bodywork, windows:Bodywork | undefined, sign:number, color:number, xs:number[]) {
  const inset = xs.filter(x=>x>=rear && x<=front)
  const n = inset.length-1
  const station = (u:number) => inset[Math.round(n*u)]
  const windowY = (x:number,t:number) => {
    const lower = shoulder(x)+.029
    const f = limit((x-rear)/.414)*limit((front-x)/.35)
    return mix(lower,mix(lower+.007,edge(x)-.029,Math.sqrt(f)),t)
  }
  const panelAt = (x:number,y:number,offset=0):P => [x,y,sign*(haunch(x,y)+offset)]
  const pane = (u:number,v:number):P => {
    const x = station(sign>0 ? u : 1-u)
    return panelAt(x,windowY(x,v), .009*Math.sin(v*Math.PI))
  }
  for (const [x0,x1] of [[-2.38,rear],[front,2.38]]) {
    const strip = xs.filter(x=>x>=x0 && x<=x1)
    b.skin(strip.length-1,3,color,PAINT,(u,v) => {
      const x = strip[Math.round((strip.length-1)*u)]
      return panelAt(x,mix(shoulder(x),edge(x),v))
    })
  }
  b.skin(n,2,color,PAINT,(u,v) => {
    const x = station(u)
    return panelAt(x,mix(shoulder(x),windowY(x,0),v))
  })
  b.skin(n,2,color,PAINT,(u,v) => {
    const x = station(u)
    return panelAt(x,mix(windowY(x,1),edge(x),v))
  })
  windows?.skin(n,8,glass,WINDOW,pane)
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

function canopy(b:Bodywork, windows:Bodywork | undefined, color:number, xs:number[]) {
  // Each pane replaces its patch of bodywork. Seat backs, pillars and the
  // driver's silhouette have true depth and parallax behind this surface.
  const e = glassEdge
  // The distant car retains the same stations as the curved glass.
  const n = windows ? 18 : 7
  const bend = (x:number,y:number,z:number):P => [x-bow(x,y,z),y,z]
  const normal = (winding:number) => ([x,,z]:P):P => {
    const [a,b,c] = sheetNormal(lid,bend,x,z/haunch(x,edge(x)))
    return [a*winding,b*winding,c*winding]
  }
  for (let i=0;i<bands.length-1;i++) {
    const dark = i%2 === 1
    const span = dark && i!==3 ? windows : b
    const from = (z:number) => bands[i]+taper[i]*z*z
    const to = (z:number) => bands[i+1]+taper[i+1]*z*z
    const strip = xs.filter(x=>x>=joins[i] && x<=joins[i+1])
    const steps = strip.length-1
    const station = (u:number) => strip[Math.round(u*steps)]
    const at = (u:number,z:number):P => {
      const t = (station(u)-joins[i])/(joins[i+1]-joins[i])
      return lid(mix(from(z),to(z),t),z*e)
    }
    span?.skin(steps,n,dark ? glass : color,dark ? (span===b ? WINDOW : BRIGHT) : PAINT,
      (u,v) => at(u,1-2*v),1,normal(-1))
    for (const side of [-1,1]) {
      b.skin(steps,3,color,PAINT,(u,v) => lid(station(u),side*mix(e,1,v)),1,normal(side))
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
  // The wheel arches, doors, quarter panels and bonnet meet at the
  // same stations. Independent grids leave slivers between curved edges.
  const xs = [rear,front,joins[0]]
  for (let i=1;i<joins.length;i++) {
    const n = Math.max(3,Math.round((detailed?18:7)*(joins[i]-joins[i-1])))
    for (let j=1;j<n;j++) xs.push(mix(joins[i-1],joins[i],j/n))
    xs.push(joins[i])
  }
  for (const a of [-HERO.axle, HERO.axle]) {
    const n = detailed ? 27 : 9
    for (let i = 0; i <= n; i++) xs.push(a + .388*Math.cos(i/n*Math.PI))
    xs.push(a-.415, a+.415)
  }
  xs.sort((a,b) => a-b)
  const at = (u: number) => xs[Math.round(u*(xs.length-1))]
  for (const sign of [-1, 1]) {
    b.skin(xs.length-1,detailed ? 12 : 5,color,PAINT,(u,v) => {
      const x = at(u), y = mix(sill(x),shoulder(x),v)
      return [x,y,sign*hip(x,y)]
    },1,flankNormal)
    b.skin(xs.length-1,1,rubber,0,(u,v) => {
      const x = at(u), y = sill(x)
      return [x,y,sign*mix(hip(x,y),.578,v)]
    })
    sideGlass(b,windows,sign,color,xs)
    if (detailed) sideDetail(b,sign)
    else {
      b.bead([[.735,.893,.812*sign],[.712,.971,1.046*sign]],.036,rubber)
      b.box(.717,.979,1.023*sign,.112,.089,.19,color,PAINT)
      b.bead([[-.979,.222,sign*.922],[0,.21,sign*.884],[.979,.222,sign*.923]],.025,0x1b2e36)
    }
    for (const a of [-HERO.axle,HERO.axle]) arch(b,a,sign,detailed)
  }
  canopy(b,windows,color,xs)
  b.box(0,.185,0,4.48,.085,1.14,0x101720)
  for (const sign of [-1,1]) {
    const x = sign*2.38, belt = shoulder(x)
    const n = detailed ? 18 : 7, e = glassEdge
    // The last three folds on either side are the narrow return beside
    // the glass. Match their pitch on both sides of the bumper joint.
    const across = (u:number) => {
      const i = Math.round(u*(n+6))
      return i<3 ? mix(-1,-e,i/3) : i>n+3 ? mix(e,1,(i-n-3)/3) : e*(2*(i-3)/n-1)
    }
    b.skin(n+6,3,color,PAINT,(u,v) => {
      const t = across(u)
      const [,top,z] = lid(x,t)
      const y = mix(belt,top,v)
      return [x,y,Math.abs(t)===1 ? t*haunch(x,y) : mix(hip(x,belt)*t,z,v)]
    })
    b.skin(n+6,detailed ? 12 : 5,color,PAINT,(u,v) => {
      const y = mix(floor(x),belt,v)
      return [x,y,hip(x,y)*across(u)]
    })
  }
  bumpers(b,detailed)
}

function sideDetail(b: Bodywork, sign: number) {
  const p = (x: number, y: number, dz = .005): P => [x,y,sign*(hip(x,y)+dz)]
  const bottom = profile([[0,.206],[.03,.214],[.09,.228],[.84,.222],[1,.255]])
  b.skin(21,2,0x1c252d,BRIGHT,(u,v) => p(mix(-1.016,1.017,u),mix(.148,bottom(u),v),.018))
  b.bead(points(18,u => p(mix(-.956,1.015,u),bottom(u),.022)),.005,alloy,BRIGHT)
  for (const x of [-.934,-.13]) {
    b.bead(points(6,u => p(x+u*.158, shoulder(x+u*.158)-.091,.005)),.011,panel)
    b.bead(points(6,u => p(x+.007+u*.144, shoulder(x+u*.144)-.087,.013)),.0085,0xe09453,PAINT)
  }
  b.bead([[.767,.9,.82*sign],[.822,.918,.958*sign],[.825,.956,1.016*sign]],.031,rubber,0,8)
  const mirror = (u: number,v: number, lift = 0): P => {
    const r = Math.sin(v*Math.PI)
    return [.787 + .096*r*Math.cos(tau*u),.989+.072*Math.cos(v*Math.PI)+lift,sign*(1.039+.132*r*Math.sin(tau*u))]
  }
  b.skin(16,5,gold,PAINT,(u,v) => mirror(u,v*.62))
  b.skin(16,4,rubber,0,(u,v) => mirror(u,.62+v*.38))
  b.bead(points(8,u => mirror(u*.37,.54)),.006,0xffd47e,LAMP,4,1.75)
}

/** The hems and the shoulder are paint on the curved sheet. The same
 * integrated line coverage as the other cars keeps them continuous when
 * a highlight is narrower than a pixel. The roll at the nose bends both. */
function folds(b:Bodywork, sign:number) {
  // The vertical shut line interrupts the highlight at each crossing.
  const side = (x:number,y:number,lift=.010):P => [x,y,sign*(hip(x,y)+lift)]
  for (const [top,base] of [[-1.267,-.79],[-.281,-.24],[.893,.827]]) {
    b.seam(26,.008,.086,(u,offset) => {
      const x = top < -1 ? mix(base,top,u**3.4) : mix(base,top,.55*u+.45*Math.sin(u*Math.PI*.5))
      return side(x+offset,mix(.224,shoulder(x)+.007,u))
    })
  }
  b.seam(44,.006,.96,(u,offset) => {
    const x=mix(-1.29,1.76,u)
    return side(x,shoulder(x)-.057+offset,.007)
  })
  for (const z of [.614,.659]) {
    b.seam(30,.005,z<.65 ? .12 : .84,(u,dz) =>
      lid(mix(1.018,2.21,u),sign*(mix(z,z<.65 ? .848 : .863,u)+dz),.004))
  }
}

function cabin(b:Bodywork, distant=false) {
  const leather = 0x33424b
  const deep = 0x1a2531
  function oval(x:number,y:number,z:number,rx:number,ry:number,rz:number,col:number, tilt=0, square=.78) {
    const rounded = (s:number) => Math.sign(s)*Math.abs(s)**square
    b.skin(distant ? 7 : 14,distant ? 4 : 9,col,0,(u,v) => {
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
    if (!distant) oval(-.106,.789,z,.095,.267,.174,0x47545e,-.21)
    for (const h of [-1,1]) b.bead([[-.149,1.077,z+h*.065],[-.162,1.201,z+h*.065]],.009,0x70858e,BRIGHT)
    oval(-.171,1.217,z,.084,.102,.141,0x364956,-.061,.56)
    oval(-.957,.932,z,.126,.21,.221,leather,-.21)
    oval(-1.018,1.14,z,.084,.079,.139,leather,-.13,.64)
    b.box(-.238,.623,s*.778,2.072,.422,.102,deep)
    b.bead([[-1.18,.895,s*.797],[-.272,.867,s*.802],[.829,.827,s*.795]],.024,deep)
    b.bead([[-.245,.794,s*.794],[-.331,1.392,s*.622]],.043,deep)
  }
  oval(.739,.796,0,.26,.096,.806,0x24313a,0,.52)
  if (distant) {
    oval(.05,.865,-.404,.132,.246,.21,0x253a47,-.17)
    oval(.056,1.204,-.404,.095,.125,.085,0x714832)
    return
  }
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

function plate(b:Bodywork,sign:number,y:number,detail:boolean) {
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
  }
  band(-2.391,.759,.711,.078,0x391925,WINDOW,.004)
  band(-2.398,.752,.729,.021,0xff1b2a,LAMP,.014,0,2.1)
  band(-2.396,.776,.711,.008,0xff573c,LAMP,.014,0,1.68)
  band(-2.395,.264,.652,.085,rubber,0,.01)
  plate(b,1,.45,detail)
  plate(b,-1,.521,detail)
}

export function coupe() {
  const body = new Bodywork(), windows = new Bodywork(), trim = new Bodywork()
  shell(body,gold,windows)
  cabin(body)
  for (const sign of [-1,1]) folds(trim,sign)
  return { body:body.geometry(true), windows:windows.geometry(), trim:trim.geometry(true) }
}

/** One alloy and tyre assembly, reused at all four contact patches. */
export function roadWheel(mobile: boolean) {
  const wheel = new Bodywork()
  const n = mobile ? 32 : 44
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

/** Same stations and wheel centres as the car in the rain close-up. */
export function distantCoupe() {
  const b = new Bodywork()
  shell(b, gold)
  cabin(b,true)
  for (const s of [-1, 1]) for (const x of [-HERO.axle, HERO.axle]) {
    const z = s*HERO.track
    b.lathe(x,HERO.radius,z,s,[[0,-.1],[.32,-.1],[.352,-.073],[.352,.079],[.314,.113],[.199,.115],[0,.102]],rubber,0,16)
    b.lathe(x,HERO.radius,z,s,[[0,.116],[.073,.118],[.214,.111],[.241,.117]],0x737f8a,BRIGHT,16)
  }
  return b.geometry(true)
}
