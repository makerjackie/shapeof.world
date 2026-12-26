import * as T from 'three'
import { build, TAU, seeded, texture, type Workshop, type XYZ } from './workshop'
import type { WetWorks } from './waterworks-water'

const baluster = 0xd99440, steel = 0x78919f, zinc = 0xb3c2c1, wall = 0x859499, navy = 0x203543
const enamel = 0x1a699a, clean = 0x1778bc, cloudy = 0x80675d

export function viaduct(c: Workshop, x0: number, x1: number, z0: number, z1: number, level: number, base = -5.23) {
  const w = x1 - x0, d = z1 - z0, x = x0 + w * .5, z = z0 + d * .5
  c.box(x,(level + base) / 2 - .11,z,w,level-base-.22,d,0x334552,'wall')
  c.box(x,level-.106,z,w,.209,d,0x63737a,'wall')
  c.box(x,level-.305,z1+.012,w-.06,.173,.06,0x1d3446,'paint')
  c.box(x,level-.207,z1+.051,w-.11,.037,.044,0x81939c,'steel')
  const n = Math.ceil(w/3.44)
  for (let i = 0; i < n; i++) {
    const u = x0 + w / n * (i + .5)
    c.box(u,(level+base)/2-.214,z1+.01,w/n-.042,level-base-.491,.073,i % 2 ? 0x46535c : 0x43525b,'wall')
    if (level-base < 1.6) continue
    for (const side of [-1,1]) c.rod([u + side*(w/n*.5-.22),level-.69,z1+.04],[u + side*(w/n*.5-.22),level-.69,z1+.091],.052,0x80919c,'steel',6)
  }
  for (let i=1; i<n; i++) c.box(x0 + w/n*i,level,z,.033,.003,d-.22,0x3b4f58,'wall')
  for (let i=3.5; i<d; i+=3.5) c.box(x,level,z0+i,w-.27,.004,.036,0x405462,'wall')
}

function railing(c:Workshop, x:number, y:number, from:number, to:number) {
  const n = Math.ceil((to - from) / 2.13)
  for (let j = 0; j <= n; j++) {
    const z = from + (to - from) * j / n
    c.rod([x,y,z],[x,y+1,z],.036,baluster,'paint',7)
  }
  for (const h of [.48,1]) c.rod([x,y+h,from],[x,y+h,to],.03,baluster)
}

// Open steel treads connect the two maintenance levels. Compute risers from
// the actual elevation change so both ends meet the concrete slabs.
function access(c:Workshop,x:number,top:number,floor:number,from:number,to:number,w:number) {
  const n=Math.ceil((top-floor)/.187), rise=(top-floor)/n, run=(to-from)/n
  for(let i=0; i<n; i++) {
    const y=top-rise*(i+1), z=from+run*(i+.5)
    c.box(x,y-.037,z,w,.072,run+.023,steel,'steel')
    c.box(x,y-.023,z+run*.5,w-.074,.049,.035,baluster)
  }
  for (const side of [-1,1]) {
    const u = x + side*(w*.5-.036)
    c.rod([u,top-.141,from],[u,floor-.141,to],.071,steel,'steel',7)
    for(const h of [.489,.952]) c.rod([u,top+h,from],[u,floor+h,to],.036,baluster,'paint',7)
    const count=Math.ceil((to-from)/1.57)
    for(let j=0;j<=count;j++) {
      const y=top-(top-floor)*j/count, z=from+(to-from)*j/count
      c.rod([u,y-.155,z],[u,y+.958,z],.033,baluster,'paint',7)
    }
  }
}

/** A stepped deck, perimeter rodding and the service slots of a modular open tank. */
function tank(c:Workshop,x:number,y:number,z:number,w:number,d:number,floor:number,cut=false) {
  const side = y-floor+.26, mid = floor+side/2
  c.box(x,floor+.061,z,w+.39,.144,d+.39,0x2f4656,'wall')
  for (const k of [-1,1]) {
    c.box(x+k*w*.5,mid,z,.205,side,d+.18,wall,'wall')
    c.box(x+k*w*.5,y+.271,z,.31,.07,d+.256,zinc)
    if (!cut || k < 0) {
      c.box(x,mid,z+k*d*.5,w,side,.197,wall,'wall')
      c.box(x,y+.275,z+k*d*.5,w+.1,.066,.312,zinc)
    } else {
      c.box(x,floor+.184,z+d*.5,w,.368,.161,navy,'steel')
      c.box(x,y+.159,z+d*.5,w,.245,.203,steel,'steel')
    }
    c.box(x,y+.07,z+k*d*.5+k*.104,w,.067,.029,0x42575d,'wall')
  }
}

/** Roof ventilators, a recessed roller door and an inhabited strip of control-room glazing. */
function hall(c: Workshop,x:number,y:number,z:number,w:number,d:number,h:number,color:number) {
  const face = z+d/2, top = y+h
  c.box(x,y+h*.5,z,w,h,d,0x99a4a2,'wall')
  c.box(x,y+.233,z,w+.18,.461,d+.17,0x424d54,'wall')
  c.box(x,top,z,w+.389,.268,d+.452,color)
  c.box(x,top+.146,z,w-.19,.105,d-.091,0x6c7e83,'wall')
  const windows = Math.floor(w/1.61)
  c.box(x,top-.849,face+.034,w-.392,1.082,.079,navy)
  for (let i=0; i<windows; i++) {
    const off = x + (i+.5-windows/2)*(w-.55)/windows
    c.box(off,top-.852,face+.09,(w-.55)/windows-.095,.828,.05,i%3 ? 0xffd28c : 0x7aa6b4,i%3 ? 'light' : 'glass')
    c.box(off,top-.87,face+.138,.039,.849,.067,steel)
  }
  for (const k of [-1,1]) {
    const u = x+k*w*.263
    c.box(u,top+.49,z,1.51,.668,1.382,0x8f9d9e)
    c.rod([u,top+.79,z],[u,top+.922,z],.539,navy,'steel',18)
    for (let j=-2; j<=2; j++) c.box(u+.156*j,top+.943,z,.047,.024,.855,zinc,'steel')
  }
  const dx=x-w*.205
  c.box(dx,y+1.175,face+.097,2.28,2.353,.139,0x425968)
  for (let j=0;j<9;j++) c.box(dx,y+.226+j*.231,face+.181,2.14,.036,.036,steel)
  c.box(dx,y+2.476,face+.35,2.74,.114,.872,color)
  c.box(dx,y+2.376,face+.641,1.65,.041,.19,0xfbe6c6,'light')
  for (let j=0;j<7;j++) c.box(x+w*.252,y+.815+j*.157,face+.079,w*.265,.081,.125,0x485966)
  for (const k of [-1,1]) c.rod([x+k*(w*.5-.17),y,face+.186],[x+k*(w*.5-.17),top-.074,face+.186],.065,steel,'steel')
}

function lamp(c: Workshop, x:number, y:number, z:number, h=4.25) {
  c.rod([x,y,z],[x,y+h,z],.061,steel,'steel')
  c.rod([x,y,z],[x,y+.29,z],.156,navy)
  c.box(x,y+h,z+.412,.33,.138,1.107,0x344656)
  c.box(x,y+h-.086,z+.495,.256,.058,.802,0xffe2a5,'light')
}

function clarifier(g:T.Group,c:Workshop,water:WetWorks,x:number,z:number,r:number,deck:number,level:number,tint:number,mobile:boolean) {
  c.rod([x,deck+.022,z],[x,level-.069,z],r+.273,wall,'wall',56)
  c.rod([x,deck+.013,z],[x,deck+.273,z],r+.41,0x344955,'wall',56)
  // A flat, drained coping and inner steel weir rather than a circular pipe.
  const crown = new T.LatheGeometry([
    new T.Vector2(r+.294,-.116),new T.Vector2(r+.294,.147),new T.Vector2(r+.286,.17),
    new T.Vector2(r+.264,.181),new T.Vector2(r-.016,.181),new T.Vector2(r-.042,.158),
    new T.Vector2(r-.042,-.116),
  ],56)
  c.put(crown,0x98a6a6,'wall',new T.Vector3(x,level,z),new T.Quaternion(),new T.Vector3(1,1,1))
  water.clarifier(x,level,z,r+.038,tint)
  const railingRadius = r+.149
  const n = mobile ? 20 : 28
  for (let i=0; i<n; i++) {
    const theta = i*TAU/n
    const a = x + railingRadius*Math.cos(theta), b=z+railingRadius*Math.sin(theta)
    const u = x + railingRadius*Math.cos(theta+TAU/n), v=z+railingRadius*Math.sin(theta+TAU/n)
    if (i%2===0) c.rod([a,level+.18,b],[a,level+.968,b],.034,baluster,'paint',6)
    c.rod([a,level+.964,b],[u,level+.964,v],.03,baluster,'paint',6)
    if (!mobile) c.rod([a,level+.584,b],[u,level+.584,v],.021,steel,'paint',6)
    if (i%2===0) {
      const radial=r-.067
      c.box(x+radial*Math.cos(theta),level+.062,z+radial*Math.sin(theta),.056,.134,.385,steel,'steel',0,0,-theta)
    }
    const fin = r+.293
    const u0 = x+fin*Math.cos(theta), v0 = z+fin*Math.sin(theta)
    c.rod([u0,deck+.127,v0],[u0,level-.21,v0],.116,0x707f84,'wall',6)
  }
  c.rod([x,level-.16,z],[x,level+.319,z],.768,0x406975,'paint',24)
  c.rod([x,level+.29,z],[x,level+.454,z],.845,zinc,'steel')
  c.rod([x,level+.437,z],[x,level+1.15,z],.298,0x385c70)
  return build(g,'Central drive and moving scraper bridge',b=>{
    b.box(0,.577,0,2*r-.061,.197,.62,0x36546a)
    b.box(0,.71,0,2*r-.039,.081,.65,zinc)
    b.rail(-r+.15,r-.15,.691,.254,baluster)
    b.rail(-r+.15,r-.15,.691,-.254,baluster)
    b.box(0,1.283,0,.86,.72,.628,0x287696)
    b.box(0,1.676,0,.939,.092,.703,0xd9d9c8)
    b.box(0,1.249,.33,.638,.395,.036,0x314d5c)
    b.box(-.229,1.358,.357,.069,.057,.025,0x93fac7,'light')
    for (let i=0;i<4;i++) b.box(.016,1.131+i*.04,.352,.415,.021,.037,0x889ca5)
    for (const k of [-1,1]) {
      b.box(0,.205,k*.224,2*r-.901,.062,.078,0x4d697c)
      for(let i=0;i<8;i++) {
        const a=(r-.465)*(i/4-1), u=(r-.465)*((i+1)/4-1)
        b.rod([a,i%2?.496:.204,k*.224],[u,i%2?.204:.496,k*.224],.029,zinc,'paint',6)
      }
      b.box(k*(r-.226),.341,0,.224,.535,.455,steel)
      b.rod([k*(r-.35),.346,0],[k*(r-.35),.014,0],.074,0x3f5454)
    }
  },[x,level,z])
}

function filterWindow(g:T.Group,x:number,z:number,w:number) {
  const map=texture(512,128,ctx=>{
    const rnd=seeded(517)
    for (const [a,b,tint] of [[0,24,'#548389'],[24,62,'#484d48'],[62,105,'#bc9660'],[105,128,'#666e6b']] as const) {
      ctx.fillStyle=tint
      ctx.fillRect(0,a,512,b-a)
    }
    for (let i=0; i<4800; i++) {
      const u=rnd()*512,v=rnd()*105+23
      const d=v>105 ? 5+rnd()*4 : v<63 ? 1.5+rnd()*3 : .45+rnd()*1.5
      ctx.fillStyle = rnd()>.47 ? '#f6f1be55' : '#12242f54'
      ctx.fillRect(u,v,d,d*.84)
    }
    for (let i=0;i<16;i++) {
      const u = 13+i*32
      ctx.fillStyle='#d4d0bd'
      ctx.fillRect(u,116,12,12)
      ctx.fillRect(u-3,112,18,6)
    }
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(w,1.52),new T.MeshBasicMaterial({map}))
  mesh.position.set(x,6.558,z)
  mesh.name='Filter bed exposed through the concrete'
  g.add(mesh)
}

function transfer(c:Workshop,w:WetWorks,points:XYZ[],radius=.204,gray=false) {
  c.bend(points,radius,gray ? cloudy : 0x377e9d)
  w.trace(points, gray ? 0xffb578 : 0x89ddff,radius,.13)
}

export function drinking(g:T.Group,c:Workshop,water:WetWorks,mobile:boolean) {
  const deck=5.241
  viaduct(c,-98.812,-74.71,-35.86,-7.37,deck)
  viaduct(c,-98.812,-76.959,-7.361,4.938,1.323)
  access(c,-87.566,deck,1.323,-7.37,-1.607,.736)
  c.rail(-98.56,-80.24,1.325,4.738)
  hall(c,-90.39,deck,-30.48,13.23,7.85,5.7,0x236275)
  hall(c,-78.98,deck,-31.5,7.446,5.6,4.68,0x377692)
  for (const x of [-96.95,-84.48,-75.96]) lamp(c,x,deck,-25.41)
  lamp(c,-97.64,deck,-9.04)
  // The pipe from the intake discharges into the first compartment.
  tank(c,-92.55,8.259,-21.27,8.51,4.84,deck)
  water.rect(-92.55,8.259,-21.27,8.419,4.687,0x557668,6)
  for (const x of [-94.2,-91.163]) c.box(x,7.061,-21.24,.162,2.847,3.52,wall,'wall')
  const mixers = [-95.44,-92.54,-89.69].map(x=>{
    c.box(x,8.731,-21.32,.566,.176,5.31,steel,'steel')
    c.box(x,8.972,-21.32,.598,.421,.64,0x266787)
    return build(g,'Slow flocculation paddles',b=>{
      b.rod([0,-.64,0],[0,.62,0],.089,zinc)
      for (const sign of [-1,1]) {
        b.box(.56*sign,.012,0,1.072,.146,.079,0x417c88)
        b.box(.88*sign,.021,0,.233,.336,.079,0x81a1a0)
      }
    },[x,8.26,-21.32])
  })
  c.rail(-96.79,-88.14,8.538,-23.72)
  transfer(c,water,[[-89.6,8.19,-18.96],[-89.6,8.19,-17.93],[-92,8.19,-17.93],[-92,7.756,-17.93],[-92,7.756,-16.773]],.291)
  const bridge=clarifier(g,c,water,-92,-12.8,4.02,deck,7.771,0x406e78,mobile)
  transfer(c,water,[[-88.11,7.53,-12.8],[-86.09,7.53,-12.8]],.278)
  c.flange(-87.011,7.53,-12.8,.278,steel,!mobile)
  c.flange(-90.934,8.19,-17.93,.291,steel,!mobile)

  // Twin filters with longitudinal wash-water troughs and an exposed media section.
  const fx = -83.317
  tank(c,fx,7.499,-12.8,6.085,8.534,deck,true)
  water.rect(fx,7.493,-12.8,5.922,8.321,0x1d7e9b,4)
  filterWindow(g,fx,-8.444,5.84)
  for (let i=0;i<4;i++) {
    const u = fx+[-2.334,-.895,.834,2.294][i]
    water.guide([[u,7.281,-8.417],[u,5.88,-8.417]],1.538,i*.19)
  }
  c.box(fx,7.439,-12.8,5.98,.619,.292,zinc,'wall')
  c.box(fx,5.689,-8.49,5.974,.248,.212,steel,'steel')
  c.box(fx,7.363,-8.457,5.974,.126,.172,steel,'steel')
  for (const side of [-1,1]) c.box(fx+side*2.935,6.548,-8.439,.077,1.57,.114,steel,'steel')
  for (const x of [-85.07,-83.34,-81.58]) {
    c.box(x,7.53,-12.8,.399,.147,8.41,0x25516a)
    for (const v of [-1,1]) c.box(x+v*.207,7.63,-12.8,.071,.26,8.41,zinc)
    c.box(x,6.587,-8.396,.079,1.738,.123,0x455267,'steel')
  }
  railing(c,-86.365,7.799,-17.03,-8.53)
  transfer(c,water,[[-80.464,6.429,-16.21],[-79.801,6.429,-16.21],[-79.801,7.31,-16.21],[-79.1,7.31,-16.21]])
  // Baffled contact chamber. The two end gaps alternate in plan.
  const tx=-77.321
  tank(c,tx,7.279,-12.8,3.671,8.561,deck)
  water.rect(tx,7.272,-12.8,3.51,8.389,0x2588a1,5)
  const contact:XYZ[]=[[tx-1.442,7.306,-16.357]]
  for(let i=0; i<6; i++) {
    const z=-15.779+i*1.16, side=i%2 ? -1 : 1
    c.box(tx-side*.377,7.22,z,2.805,.678,.114,0xabbbbc,'wall')
    contact.push([tx+side*1.371,7.306,z-.58],[tx+side*1.371,7.306,z+.58])
  }
  contact.push([tx,7.306,-9.399],[tx,7.306,-8.86])
  water.guide(contact,4.46)
  railing(c,-75.481,7.58,-17.03,-8.53)
  for (const x of [-80.38,-77.54]) {
    c.rod([x,deck,-21.31],[x,8.553,-21.31],1.142,0x879fa5,'paint',24)
    c.ellipsoid(x,8.519,-21.31,1.144,.384,1.144,0xbdc8c4,'steel')
    c.ring(x,7.76,-21.31,1.156,0x365a79,'paint','y')
    c.bend([[x,8.74,-21.31],[x,9.197,-21.31],[x,9.197,-18.69],[x,7.813,-18.69]],.081,0xb4c7cc,'steel',.18,8)
  }
  c.bend([[-80.38,7.813,-18.69],[tx,7.813,-18.69],[tx,7.813,-16.67],[tx,7.097,-16.67]],.081,0xb4c7cc,'steel',.18,8)
  // Service gantry keeps the process legible from above, as the room roof would hide the pumps.
  hall(c,-92.571,1.323,-2.024,9.073,7.556,4.693,0x345b6d)
  transfer(c,water,[[tx,7.16,-8.62],[tx,7.16,-6.881],[tx,2.615,-6.881],[-84.639,2.615,-6.881]],.319)
  for (const y of [3.578,6.118]) {
    c.rod([tx,y-.067,-6.881],[tx,y+.067,-6.881],.368,steel,'steel',18)
    c.box(tx,y,-7.26,.807,.214,.244,navy)
  }
  c.flange(-82.517,2.615,-6.881,.319,steel,!mobile)
  for (const x of [-87.04,-78.076]) {
    c.box(x,3.457,-5.882,.243,4.282,.283,0x537487,'steel')
    c.box(x,3.457,-.959,.243,4.282,.283,0x537487,'steel')
    c.box(x,5.596,-3.382,.289,.19,5.317,steel,'steel')
  }
  c.box(-82.56,5.678,-5.91,9.265,.274,.277,0xe7aa4d)
  c.box(-82.56,5.644,-.905,9.251,.198,.304,0xb77736)
  c.box(-82.56,5.529,-.894,8.74,.037,.129,0xffce7f,'light')
  for(const x of [-84.639,-80.48]) {
    c.box(x,1.604,-3.732,2.201,.563,4.541,0x364754,'wall')
    c.box(x,1.913,-3.732,2.062,.175,4.366,0x779098,'steel')
    c.rod([x,2.615,-6.91],[x,2.615,-5.308],.257,clean)
    c.rod([x,2.625,-5.365],[x,2.625,-4.396],.746,enamel)
    c.ring(x,2.625,-4.37,.642,zinc,'steel')
    c.rod([x,2.625,-4.389],[x,2.625,-3.854],.201,0xdca050,'steel')
    c.rod([x,2.625,-3.854],[x,2.625,-1.964],.587,0x2e838b)
    c.rod([x,2.625,-2.119],[x,2.625,-1.843],.616,navy,'steel')
    c.ring(x,2.625,-1.828,.491,steel,'steel')
    for(let i=0;i<12;i++) {
      const a = TAU*i/12, px = x+.595*Math.sin(a), py=2.625+.595*Math.cos(a)
      c.rod([px,py,-3.774],[px,py,-2.203],.041,0x74b1ae,'paint',7)
    }
    c.bend([[x,3.101,-4.851],[x,4.13,-4.851],[x+1.041,4.13,-4.851],[x+1.041,4.13,-.51],[x,4.13,-.51],[x,3.114,-.51]],.24,clean)
    c.rod([x-.33,3.16,-4.594],[x-.33,3.733,-4.594],.034,steel,'steel')
    c.rod([x-.33,3.729,-4.683],[x-.33,3.729,-4.515],.176,steel,'steel',16)
    c.rod([x-.33,3.729,-4.519],[x-.33,3.729,-4.499],.142,0xe0ede1,'light',16)
    c.rod([x-.33,3.729,-4.48],[x-.26,3.797,-4.48],.013,0x9f3f22)
  }
  const header:XYZ[] = [[-85.342,3.114,-.51],[-78.999,3.114,-.51],[-78.999,3.114,5.833],[-78.999,.25,5.833],[-78.999,.25,6.7],[-60,.25,6.7]]
  c.bend(header,.435,clean,'paint',.65)
  c.valve(-82.714,3.114,-.51,.368,enamel,0xde6431)
  for (const x of [-77.22,-72.28,-67.34,-62.4]) {
    c.flange(x,.25,6.7,.435,0x76a4c5,!mobile)
    // The overhang keeps the lower sewer clear of the support at the crossing.
    c.box(x,-5.03,6.242,.627,.254,.672,navy,'wall')
    c.box(x,-2.668,6.24,.221,4.99,.369,steel,'steel')
    c.box(x,-.261,6.597,.659,.171,1.243,navy)
    c.rod([x,-1.015,6.24],[x,-.298,7.067],.086,steel,'steel',8)
  }
  return (t:number) => {
    bridge.rotation.y = -.42 + t*.138
    water.rotateBridge(bridge.rotation.y)
    mixers.forEach((m,i)=>{m.rotation.y = t*(.946 + .31*i) + i*1.67})
  }
}

export function sanitary(g:T.Group,c:Workshop,water:WetWorks,mobile:boolean) {
  const deck = -2.831
  viaduct(c,-76.945,-60.061,-7.359,4.916,deck)
  viaduct(c,-74.691,-60.061,-35.834,-7.374,deck)
  // The sewer turns in below deck. A lift well brings screened wastewater up
  // into the process tanks; it has no connection with the supply gallery.
  const inlet:XYZ[] = [[-60,-3.65,7.25],[-64.29,-3.65,7.25],[-64.29,-3.65,2.97],[-64.29,-1.36,2.97]]
  c.bend(inlet,.591,cloudy,'paint',1.08)
  for(const x of [-60.813,-62.61]) {
    c.flange(x,-3.65,7.25,.59,0x94867b,!mobile)
    c.box(x,-4.662,7.25,.465,.893,.897,0x4e6672,'wall')
  }
  const intakeX=-64.29
  tank(c,intakeX,-.541,1.63,3.82,5.27,deck)
  water.rect(intakeX,-.549,1.63,3.663,5.11,0x756345)
  c.box(intakeX,.132,3.45,4.085,.254,1.541,0x62777f,'steel')
  for (const dx of [-1.868,1.868]) c.box(intakeX+dx,-.141,3.45,.198,.379,1.437,steel,'steel')
  for (const dx of [-.85,.85]) {
    c.rod([intakeX+dx,-.732,3.49],[intakeX+dx,.033,3.49],.125,navy,'steel')
    c.rod([intakeX+dx,.22,3.49],[intakeX+dx,.516,3.49],.393,0x3d5665,'steel',16)
    c.rod([intakeX+dx,.429,3.49],[intakeX+dx,1.023,3.49],.291,0x3e7e86,'paint',18)
    c.rod([intakeX+dx,1.009,3.49],[intakeX+dx,1.086,3.49],.31,0x36535c,'paint',18)
    c.bend([[intakeX+dx,.673,3.49],[intakeX+dx,.673,2.062],[intakeX+dx,-.496,2.062]],.145,cloudy)
  }
  for (let i=0; i<19; i++) {
    const px=intakeX-1.7+i*.189
    c.rod([px,-.731,.863],[px,.493,.304],.038,steel,'steel',6)
  }
  c.box(intakeX,.482,.34,3.694,.232,.43,0x415763)
  c.box(intakeX+.612,.879,.35,.701,.589,.494,0xe3a349)
  railing(c,-62.348,-.278,-.958,4.19)
  transfer(c,water,[[-66.082,-.448,-.36],[-67.191,-.448,-.36]],.273,true)

  // Two process lanes, aerated from the low-level laterals. An elevated
  // walkway gives access to the drop pipes and the central air manifold.
  const ax=-70.803, az=-1.645, top=-.451, aw=7.53, ad=9.52
  tank(c,ax,top,az,aw,ad,deck,true)
  water.rect(ax,top,az,aw-.139,ad-.129,0x627052,3)
  water.aerate(ax,top,az,aw-.21,ad-.18,mobile)
  c.box(ax,-.483,az,.162,.731,ad,0x909f9f,'wall')
  const headerZ=az+4.183
  water.bubbleCurtain(ax,top,headerZ,aw-.137,mobile)
  c.box(ax,-1.452,headerZ,.162,2.203,1.257,0x697c80,'wall')
  for (const side of [-1,1]) {
    const start=ax+side*.415, end=ax+side*3.199
    c.rod([start,-2.179,headerZ],[end,-2.179,headerZ],.074,0x72909d,'steel')
    for (let j=0;j<3;j++) {
      const u=ax+side*(j+.5)*1.217
      c.rod([u,-2.178,headerZ],[u,-2.089,headerZ],.219,navy,'paint',14)
      c.rod([u,-2.089,headerZ],[u,-2.047,headerZ],.205,0xb0b9a6,'paint',14)
      c.box(u,-2.365,headerZ,.113,.352,.192,steel,'steel')
    }
    c.box(ax+side*1.847,-2.46,az+4.799,3.686,.157,.166,steel,'steel')
  }
  for (const side of [-1,1]) {
    const x=ax+side*aw*.5
    if (side>0) railing(c,x,top+.287,az-ad*.5,az+ad*.5)
    else {
      railing(c,x,top+.287,az-ad*.5,az-1.247)
      railing(c,x,top+.287,az-.396,az+ad*.5)
    }
    c.rod([x,top+.602,az-ad*.446],[x,top+.602,az+ad*.467],.131,0x659db3,'steel')
    for (const dz of [-4.191,-1.291,1.567,4.392]) {
      c.rod([x,top+.602,az+dz-.047],[x,top+.602,az+dz+.047],.159,steel,'steel',12)
      c.box(x,top+.379,az+dz,.154,.234,.106,0x465f6e,'steel')
    }
    for (let j=0; j<6; j++) {
      const z=az-3.887+j*1.614
      c.bend([[x,top+.587,z],[x-side*.566,top+.587,z],[x-side*.566,j===5 ? -2.179 : top-.13,z]],.067,0xb2c4cf,'steel',.141,8)
      c.rod([x-side*.348,top+.57,z],[x-side*.348,top+.734,z],.063,0x157289)
    }
  }
  c.box(ax,.351,az-.821,aw+.671,.113,.735,0x506674,'steel')
  c.rail(ax-aw/2,ax+aw/2,.413,az-1.135)
  c.rail(ax-aw/2,ax+aw/2,.413,az-.493)
  for(let i=0;i<32;i++) c.box(ax-3.794+i*.244,.422,az-.811,.039,.024,.533,zinc,'steel')
  for (const dx of [-3.709,0,3.709]) c.box(ax+dx,.043,az-.821,.141,.591,.578,steel,'steel')
  c.box(-75.343,.352,az-.821,1.251,.115,.958,steel,'steel')
  c.rail(-75.936,-74.6,.413,az-1.219)
  c.rod([-75.871,deck,az-1.161],[-75.871,.415,az-1.161],.09,steel,'steel')
  access(c,-75.445,.413,deck,az-.342,2.236,.963)
  c.rod([ax-aw*.5,.129,az-4.031],[ax+aw*.5,.129,az-4.031],.123,0x709ba4,'steel')
  // Separate blower and air manifold.
  const bx=-63.86,bz=-4.063
  c.box(bx,-2.32,bz,4.565,1.034,4.185,0x4c6370,'wall')
  for (const side of [-1,1]) {
    const x=bx+side*1.003
    c.box(x,-1.625,bz,1.774,.339,3.692,0x364a53)
    c.rod([x,-.791,bz-1.337],[x,-.791,bz+.327],.628,0x328797,'paint',18)
    c.rod([x,-.791,bz+.315],[x,-.791,bz+1.311],.787,0x62919f,'paint',18)
    c.rod([x,-.791,bz+1.291],[x,-.791,bz+1.434],.501,navy,'steel',18)
    c.ring(x,-.791,bz+1.436,.527,zinc,'steel')
    for(let k=-2;k<=2;k++) c.box(x,-.791+k*.15,bz+1.456,.729,.054,.048,zinc,'steel')
    c.bend([[x,-.282,bz+.811],[x,.602,bz+.811],[x,.602,bz-1.51]],.17,0x84a7b1,'steel')
  }
  c.bend([[bx+1.14,.602,bz-1.51],[ax+aw/2,.602,bz-1.51],[ax+aw/2,.131,bz-1.51]],.169,0x84a7b1,'steel')
  c.valve(-65.93,.602,bz-1.51,.143,0x236977)
  c.box(-61.237,-1.172,-2.136,.774,3.389,.68,0x617982)
  c.box(-61.237,-.22,-1.773,.575,.471,.076,0x1a353a,'black')
  for(const i of [-1,0,1]) c.box(-61.237+i*.157,-.214,-1.721,.089,.131,.047,i ? 0x85f3bf : 0xe9ad5a,'light')

  const clarifierBridge=clarifier(g,c,water,-65.222,-10.772,3.764,deck,-.57,0x467776,mobile)
  transfer(c,water,[[-68.705,-.595,-6.269],[-68.705,-.595,-7.729],[-67.128,-.595,-7.729]],.251,true)
  c.bend([[-68.935,-1.29,-10.947],[-72.671,-1.29,-10.947],[-72.671,-1.29,-6.213]],.173,0x846653)
  c.valve(-70.21,-1.29,-10.947,.159,cloudy)
  // Polishing and residuals handling remain inside the two service halls.
  transfer(c,water,[[-65.222,-.726,-14.244],[-65.222,-.726,-17.09]],.283)
  hall(c,-67.32,deck,-20.19,11.925,7.17,5.451,0x34797a)
  hall(c,-65.52,deck,-30.22,8.193,7.99,3.982,0x615b52)
  for(const x of [-72.56,-70.15]) {
    c.rod([x,deck,-31.1],[x,1.264,-31.1],1.073,0x788487,'wall',24)
    c.ellipsoid(x,1.273,-31.1,1.076,.381,1.076,0x849599)
    c.bend([[x,1.581,-31.1],[x,2.024,-31.1],[x,2.024,-26.11],[x,-.314,-26.11],[x,-.314,-23.14]],.128,0x917764,'steel')
  }
  for(const x of [-73.12,-61.62]) lamp(c,x,deck,-15.682,4.91)
  lamp(c,-75.73,deck,2.95,4.63)
  return (t:number)=>{
    clarifierBridge.rotation.y=.872-t*.153
    water.rotateBridge(clarifierBridge.rotation.y)
  }
}
