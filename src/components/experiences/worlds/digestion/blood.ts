import * as T from 'three'
import { crossing } from './crossing'
import { pigment, type Lens, type Vec } from './lens'
import { clamp, ramp } from './model'
import { erythrocyte, field, glow, group, join, loop, mix, part, random, relief, sheet, soft, turn, v3 } from './tissue'
import { makeVein } from './vein'

const { sin, cos, PI, abs, sqrt, exp, pow, max, min, floor } = Math

/** One unit is 8 µm. Cells, vessel and red cells share this scale: a 20 µm
 * tall absorptive cell, a 9 µm capillary, a 7.5 µm red cell. Molecules are
 * enlarged so that they can be followed. */
const R = 10, tall = 2.5, wide = .92, bore = .57
/** Curved like the tip of a villus. s runs along the wall, h away from its base. */
function spot(s: number, h: number, z = 0, out = v3()) {
  const a = s/R
  return out.set((R+h)*sin(a),(R+h)*cos(a)-R-z*z/30,z)
}


const file = 1.5, speed = file*8/crossing.period, lag = .42
/** Distance swept along the vessel since a molecule reached the plasma. */
const carried = (t: number) => t <= 0 ? 0 : speed*(t-lag*(1-exp(-t/lag)))
const middle = -.22-bore

/** The two ends turn down towards the root of the villus. */
function vessel() {
  const pts = [v3(-7.4,-6.6,-1.9),v3(-6.3,-4.3,-1.15),v3(-5.1,-2.45,-.42)]
  for (let s = -3.9; s < 2.1; s += .6) pts.push(spot(s,middle,-.05))
  pts.push(v3(3.0,-1.78,-.03),v3(3.95,-2.72,.02),v3(4.7,-4.05,.05),v3(5.1,-5.7,.02),v3(5.3,-7.6,-.05))
  const line = new T.CatmullRomCurve3(pts,false,'centripetal')
  line.arcLengthDivisions = 600
  const length = line.getLength()
  // The wall is nearly straight below the crossing, so x locates it.
  let lo = 0, hi = 1
  const p = v3()
  for (let i = 0; i < 24; i++) {
    const m = (lo+hi)/2
    if (line.getPointAt(m,p).x < 0) lo = m
    else hi = m
  }
  return { line, length, entry: lo*length }
}

function outline(q: number, half: number, round: number): [number,number] {
  // Base centre, corner, side, corner, crown centre of one cell in section.
  const flat = half-round, side = tall-2*round, arc = round*PI/2
  let d = q*(2*flat+2*arc+side)
  if (d < flat) return [d,0]
  d -= flat
  if (d < arc) { const a = d/round; return [flat+round*sin(a),round*(1-cos(a))] }
  d -= arc
  if (d < side) return [half,round+d]
  d -= side
  if (d < arc) { const a = d/round; return [flat+round*cos(a),tall-round*(1-sin(a))] }
  return [max(0,flat-d+arc),tall]
}
const spread = (y: number) => .5*wide*(1+y/R)*.957

/** An absorptive cell opened lengthwise. The hollow half behind the section
 * holds the nucleus and lets the molecule pass in plain view. */
function openCell() {
  const back = sheet(20,42,(u,v,p,c) => {
    const [r,y] = outline(v,.46,.13), a = PI*u, f = spread(y)/.46
    const x = cos(a), z = sin(a)
    p.set(f*r*Math.sign(x)*pow(abs(x),.62),y,-.47*r/.46*pow(z,.62))
    const depth = pow(z,.6)*min(1,r/.4), high = y/tall
    c.setRGB(1,mix(.52,.79,high),mix(.38,.44,high)).multiplyScalar((.42+.58*depth)*(.76+.33*high))
  },false)
  const loopLine: T.Vector3[] = []
  for (let i = 0; i < 46; i++) {
    const [r,y] = outline(i/45,.46,.13)
    loopLine.push(v3(r*spread(y)/.46,y,0))
  }
  for (let i = 44; i > 0; i--) loopLine.push(v3(-loopLine[i].x,loopLine[i].y,0))
  const rim = new T.TubeGeometry(new T.CatmullRomCurve3(loopLine,true),130,.026,7,true)
  const ink = new Float32Array(rim.getAttribute('position').count*3)
  for (let i = 0; i < ink.length; i += 3) ink.set([1,.9,.7],i)
  rim.setAttribute('color',new T.BufferAttribute(ink,3))
  return join([back,rim])
}

/** A whole cell seen from the lumen. Only the crown and shoulders show. */
function closedCell() {
  return sheet(18,12,(u,v,p,c) => {
    const a = u*turn, r = min(1,v*1.24), fall = max(0,v-.8)*5
    const hex = 1-.07*(.5+.5*cos(6*a)), w = .49*hex*r*(1-.03*fall)
    p.set(w*sin(a),tall+.09*sqrt(max(0,1-r*r*.96))-.62*fall,w*cos(a)*.93)
    c.setRGB(1,.73+.09*(1-r),.44+.12*(1-r)).multiplyScalar(.98-.34*pow(r,4)-.3*fall)
  })
}

function epithelium(root: T.Group, grain: T.DataTexture) {
  const wall = group(root,'epithelium'), rnd = random(515), o = new T.Object3D(), p = v3(), tint = new T.Color()
  const put = (cloud: T.InstancedMesh, id: number, s: number, h: number, z: number, scale: Vec, tilt = 0) => {
    o.position.copy(spot(s,h,z,p))
    o.rotation.set(0,0,-s/R+tilt)
    o.scale.set(...scale)
    o.updateMatrix()
    cloud.setMatrixAt(id,o.matrix)
  }
  const near = 19, half = (near-1)/2
  const front = field(wall,openCell(),soft('#ffb98a',{vertexColors:true,side:T.DoubleSide,roughness:.5,bumpMap:grain,bumpScale:.012}),near)
  const nuclei = field(wall,new T.SphereGeometry(1,22,16),soft('#8c5273',{roughness:.42,bumpMap:grain,bumpScale:.03}),near)
  const nucleoli = field(wall,new T.SphereGeometry(1,10,8),soft('#5d2f52',{roughness:.5}),near)
  const power = field(wall,new T.CapsuleGeometry(.036,.1,3,7),soft('#d4703f',{roughness:.44}),near*9)
  for (let i = 0; i < near; i++) {
    const s = (i-half)*wide, v = .9+.1*rnd()
    put(front.cloud,i,s,0,0,[1,1,1])
    front.cloud.setColorAt(i,tint.setRGB(v,v*(.94+.06*rnd()),v*(.93+.07*rnd())))
    const x = s+.13*(rnd()-.5), y = .66+.16*rnd()
    put(nuclei.cloud,i,x,y,-.26,[.215,.31,.17],.2*(rnd()-.5))
    put(nucleoli.cloud,i,x+.05,y+.07,-.11,[.052,.058,.04])
    for (let j = 0; j < 9; j++) {
      const up = 1.2+.115*j+.05*rnd(), side = (j%2 ? 1:-1)*(.17+.14*rnd())
      put(power.cloud,i*9+j,s+side,j < 7 ? up : .2+.12*rnd(),-.16-.12*rnd(),[1,1,1],(rnd()-.5)*1.3)
    }
  }
  const rows = 11, across = 23
  const crowns = field(wall,closedCell(),soft('#ffb98a',{vertexColors:true,roughness:.5,bumpMap:grain,bumpScale:.02}),rows*across)
  let id = 0
  for (let j = 1; j <= rows; j++) for (let i = 0; i < across; i++) {
    const v = .8+.2*rnd()
    put(crowns.cloud,id,(i-(across-1)/2+(j%2)*.5)*wide+.05*(rnd()-.5),.05*(rnd()-.5),-.08-.8*j,[1,1,1])
    crowns.cloud.setColorAt(id++,tint.setRGB(v,v*(.93+.07*rnd()),v*(.9+.1*rnd())))
  }
  // Brush border. Thousands of ~1 µm fingers per cell become a few dozen.
  const hair = new T.CylinderGeometry(.0085,.0125,.17,5,1,true)
  hair.translate(0,.085,0)
  const per = 92, brushRows = 5
  const brush = field(group(root,'brush'),hair,soft('#ffdca6',{roughness:.6}),(near*2+across*brushRows)*per)
  id = 0
  const bristle = (s: number, z: number, h: number, size: number) => {
    put(brush.cloud,id,s,h,z,[size,size*(.86+.28*rnd()),size],.16*(rnd()-.5))
    const v = .72+.28*rnd()
    brush.cloud.setColorAt(id++,tint.setRGB(v,v*.96,v*.88))
  }
  for (let i = 0; i < near; i++) for (let k = 0; k < per*2; k++) {
    const x = (rnd()-.5)*.87, z = -rnd()*rnd()*.46
    bristle((i-half)*wide+x*(1-tall/R*.1),z,tall-.01-.1*max(0,abs(x)*2.3-.85),1)
  }
  for (let j = 1; j <= brushRows; j++) for (let i = 0; i < across; i++) for (let k = 0; k < per; k++) {
    const a = rnd()*turn, r = .43*sqrt(rnd())
    bristle((i-(across-1)/2+(j%2)*.5)*wide+r*sin(a),-.08-.8*j+r*cos(a),tall+.03,1+.1*j)
  }
  // Carriers in both faces of each open cell mark the way in and the way out.
  const doors = field(wall,new T.CapsuleGeometry(.036,.115,4,9),soft('#5fc0c4',{roughness:.3}),near*4)
  for (let i = 0; i < near; i++) for (let j = 0; j < 4; j++) {
    put(doors.cloud,i*4+j,(i-half)*wide+(j%2 ? .066:-.066),j < 2 ? tall-.015 : .015,.012,[1,1,1],(j%2 ? 1:-1)*(j < 2 ? .16:-.16))
  }
  for (const f of [front,nuclei,nucleoli,power,crowns,brush,doors]) f.update()
  // Close the small seams between the open cells and the rows behind them.
  part(wall,sheet(60,4,(u,v,q,c) => { spot((u-.5)*19,v*(tall-.05),-.5,q); c.setRGB(.42,.2,.15) },false),
    soft('#ffffff',{vertexColors:true,side:T.DoubleSide,roughness:.9}))
}

/** The thin sheet that carries the epithelium, and the tissue under it. */
function ground(root: T.Group, grain: T.DataTexture) {
  const line = Array.from({length:40},(_,i) => spot((i-19.5)*.52,-.045,.005).toArray())
  const shelf = sheet(90,8,(u,v,p,c) => { spot((u-.5)*20,-.05-.02*sin(u*90),-v*3.4,p); c.setRGB(.9,.62,.46).multiplyScalar(1-.6*v) },false)
  part(root,shelf,soft('#e2a184',{vertexColors:true,side:T.DoubleSide,roughness:.7}),'epithelium')
  const lip = new T.TubeGeometry(new T.CatmullRomCurve3(line.map(q => v3(...q))),150,.034,7)
  part(root,lip,soft('#f3c79f',{roughness:.5}),'epithelium')
  const deep = sheet(110,66,(u,v,p,c) => {
    const s = (u-.5)*24, d = -.1-v*9.5
    const fold = .2*sin(s*1.7+d*.8)+.15*sin(d*2.1-s*.7)+.08*sin(s*4.1+1.9*d)
    spot(s,d,-2.15+fold-.05*d,p)
    const glowing = exp(-.42*abs(d+1))
    c.setRGB(.44,.2,.25).multiplyScalar(.36+.5*glowing+.32*fold)
  },false)
  part(root,deep,soft('#a35561',{vertexColors:true,roughness:.86,bumpMap:grain,bumpScale:.12,envMapIntensity:.4}))
  const rnd = random(88), threads: T.BufferGeometry[] = []
  for (let i = 0; i < 20; i++) {
    const s = -7+14*rnd(), d = -1.7-3.8*rnd(), z = -1.75+.8*rnd(), a = -.8+1.6*rnd(), l = 1.4+2*rnd()
    const pts = Array.from({length:7},(_,j) => {
      const t = j/6-.5
      return v3(s+l*t*cos(a)+.13*sin(j*2.1+i),d+l*t*sin(a)+.16*cos(j*1.7+i),z+.1*sin(j+i))
    })
    threads.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts),26,.017+.026*rnd(),5))
  }
  part(root,join(threads),soft('#b98378',{roughness:.7}))
  // Neighbouring branches of the capillary net, out of focus behind the section.
  const net: T.BufferGeometry[] = []
  for (const [s,d,z] of [[-3.6,-2.7,-1.35],[-.9,-3.3,-1.6],[4.9,-2.3,-1.35]] as Vec[]) {
    net.push(new T.TubeGeometry(new T.CatmullRomCurve3([v3(s-1.7,d-4,z-.2),v3(s-1.1,d-1.7,z),v3(s,d,z+.15),v3(s+1,d-.35,z+.1),v3(s+1.7,d-2,z),v3(s+1.9,d-5,z-.2)]),64,.3,12))
  }
  part(root,join(net),soft('#8d2d31',{roughness:.5,bumpMap:grain,bumpScale:.03}),'capillary')
}

/** The vessel is a tube with its near side cut away between two smooth lips. */
function capillary(root: T.Group, way: ReturnType<typeof vessel>, grain: T.DataTexture) {
  const { line, length, entry } = way, along = 220
  const frames = line.computeFrenetFrames(along,false)
  const forward = v3(0,.34,.94).normalize(), e1 = v3(), e2 = v3(), p = v3(), q = v3()
  const openness = (u: number) => {
    const s = u*length-entry
    return 1.42*ramp(-5.2,-3.7,s)*(1-ramp(3.3,5.1,s))
  }
  const ring = (u: number, a: number, r: number, out: T.Vector3) => {
    line.getPointAt(u,p)
    const t = frames.tangents[min(along,Math.round(u*along))]
    e1.copy(forward).addScaledVector(t,-forward.dot(t)).normalize()
    e2.crossVectors(t,e1)
    const w = r*(1+.035*sin(u*83)+.02*sin(3*a+u*41))
    return out.copy(p).addScaledVector(e1,w*cos(a)).addScaledVector(e2,w*sin(a))
  }
  const shell = (r: number, dim: number) => sheet(44,along,(k,u,out,c) => {
    const gap = openness(u), a = gap+(turn-2*gap)*k
    ring(u,a,r,out)
    const age = ramp(.34,.86,u), back = .5-.5*cos(a)
    c.setRGB(mix(1,.72,age),mix(.4,.3,age),mix(.33,.44,age)).multiplyScalar(dim*(.56+.5*back))
  },false)
  const body = group(root,'vessel')
  part(body,shell(bore,1),soft('#d8554c',{vertexColors:true,side:T.DoubleSide,roughness:.38,bumpMap:grain,bumpScale:.022}))
  part(body,shell(bore+.055,.74),soft('#e98a75',{vertexColors:true,side:T.DoubleSide,roughness:.5}))
  for (const side of [1,-1]) {
    const lip: T.Vector3[] = []
    for (let i = 0; i <= 90; i++) {
      const u = (entry-5.2+10.3*i/90)/length
      lip.push(ring(u,side*openness(u),bore+.028,v3()))
    }
    part(body,new T.TubeGeometry(new T.CatmullRomCurve3(lip),180,.034,7),soft('#ffb59a',{roughness:.42}))
  }
  // Flat nuclei of the lining cells bulge a little into the stream.
  const seeds = [-2.75,-.72,1.42], beads = field(body,new T.SphereGeometry(1,16,10),soft('#a34458',{roughness:.42}),seeds.length)
  const o = new T.Object3D()
  seeds.forEach((s,i) => {
    const u = (entry+s)/length
    o.position.copy(ring(u,i%2 ? 3.7:2.7,bore-.03,q))
    o.quaternion.setFromUnitVectors(v3(1,0,0),line.getTangentAt(u))
    o.scale.set(.25,.11,.11)
    o.updateMatrix()
    beads.cloud.setMatrixAt(i,o.matrix)
  })
  beads.update()
}

/** A blind-ended lymph vessel in the core of the villus. */
function lymphatic(root: T.Group, grain: T.DataTexture) {
  const duct = group(root,'lacteal')
  const shape = sheet(40,56,(u,v,p,c) => {
    const a = u*turn, y = -1.98-v*7.6, end = sqrt(min(1,v*7.6/.8*(2-min(1,v*7.6/.8))))
    const r = (.86+.05*sin(5*v*7.6)+.03*sin(3*a+v*9))*end
    p.set(.62+.26*sin(v*5)+r*sin(a),y,-.75+.72*r*cos(a))
    c.setRGB(.8+.2*sin(a*4+v*30)*.2,1,.88)
  })
  part(duct,shape,soft('#8fcfae',{vertexColors:true,transparent:true,opacity:.44,roughness:.2,depthWrite:false,bumpMap:grain,bumpScale:.05}))
}

/** Other villi stand around in the warm light of the lumen. */
function neighbours(root: T.Group, grain: T.DataTexture) {
  const dome = sheet(40,30,(u,v,p,c) => {
    const a = u*turn, b = v*1.9, r = b < 1.57 ? sin(b) : 1
    p.set(r*sin(a),b < 1.57 ? cos(b) : -(b-1.57)*7,r*cos(a))
    const cells = pow(abs(sin(a*22)*sin(b*20)),.4)
    c.setRGB(.82,.5,.29).multiplyScalar(.45+.4*cells+.15*cos(b))
  })
  const far = field(root,dome,soft('#f0a26c',{vertexColors:true,roughness:.6,bumpMap:grain,bumpScale:.06}),5,'villus')
  const at: [number,number,number,number][] = [[-9.4,2.1,-11,3.5],[-3.7,4.3,-15.5,3.4],[4.2,3.2,-13,3.1],[10.6,3.6,-14,3.9],[15.5,1.2,-11,3.6]]
  at.forEach(([x,y,z,r],i) => far.place(i,x,y,z,r,r*1.25,r,0,i,(i%2 ? .06:-.05)))
  far.update()
}

type Rider = { cell: number; delay: number; side: number }
/** Riders share the plasma between red cells. Each delay is chosen so that
 * the molecule reaches the stream as the next gap goes past. */
function riders(): Rider[] {
  const list: Rider[] = []
  const wanted: [number,number][] = [[-4,2.2],[-3,6.7],[-2,4.3],[-1,8.1],[-1,3.3],[1,5.6],[1,.9],[2,7.4],[2,2.9],[3,4.8],[4,8.9],[-5,5.1]]
  for (const [cell,when] of wanted) {
    const beat = file/speed
    const exact = cell*wide/speed
    list.push({cell,delay:exact+Math.round((when-exact)/beat)*beat,side:cell%2 ? .5:-.5})
  }
  return list
}

export function makeBlood(): Lens {
  const root = new T.Group(), site = group(root), grain = relief(911,3,3)
  const way = vessel(), { line, length, entry } = way
  epithelium(site,grain)
  ground(site,grain)
  capillary(site,way,grain)
  lymphatic(site,grain)
  neighbours(site,grain)

  const sun = new T.PointLight('#ffce8a',34,15,1.7), warm = new T.PointLight('#ff6a4c',2.6,4.2,1.5)
  sun.position.set(1.4,6.4,-1.6)
  warm.position.set(.4,-.6,1.2)
  site.add(sun,warm)

  const count = floor(length/file)
  const redMat = soft('#cf2f2a',{roughness:.4,vertexColors:true})
  const cells = field(site,erythrocyte(30),redMat,count+2,'redCell')
  const rnd = random(12)
  const lean = Array.from({length:count+2},() => [rnd()*turn,.5+.5*rnd()] as const)

  const cargo = group(site,'cargo'), ball = new T.SphereGeometry(1,20,14)
  const mat = soft('#ffffff',{roughness:.24,emissive:'#165550',emissiveIntensity:.42})
  const beads = field(cargo,ball,mat,6)
  const drop = part(cargo,ball,soft('#ff9957',{roughness:.24,emissive:'#7a3410',emissiveIntensity:.5}))
  const coat = field(cargo,new T.IcosahedronGeometry(1,1),soft('#fff1d0',{roughness:.39}),64)
  for (let i = 0; i < 64; i++) {
    const h = 1-(i+.5)/32, b = sqrt(1-h*h)
    coat.place(i,b*cos(i*2.39996),h,b*sin(i*2.39996),.125)
  }
  coat.update()
  const strand = part(cargo,new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({length:15},(_,i) => v3((i-7)*.15,.075*sin(i*1.9),.07*cos(i*1.3)))),84,.045,8),
    soft(pigment.fibre,{roughness:.42}))
  const aura = glow(cargo,'#ffbf54',1.5,.62), lamp = new T.PointLight('#ffc46a',2.2,2.6,1.5)
  cargo.add(lamp)

  const flock = riders(), plate = new T.CylinderGeometry(.105,.105,.05,6)
  plate.rotateX(PI/2)
  const crowd = soft('#ffd16a',{roughness:.3,emissive:'#a8661a',emissiveIntensity:.34})
  const sugars = field(site,plate,crowd,flock.length,'cargo'), acids = field(site,ball,crowd,flock.length*2,'cargo')
  const strands = field(site,strand.geometry,crowd,5,'cargo')

  const p = v3(), ahead = v3(), tracer = v3(), direction = v3(), up = v3(0,1,0), o = new T.Object3D()
  const teal = new T.Color('#94eee4'), gold = new T.Color('#ffcb63'), plain = new T.Color(0xffffff)
  const { period, touch, inside, base, stream, gone } = crossing
  const lumen = new T.CatmullRomCurve3([v3(-1.5,2.35,1.05),v3(-1.02,1.72,.9),v3(-.4,.92,.55),v3(-.06,.36,.18),v3(0,.13,.06)])

  /** Lumen, brush border, cell, basement membrane, plasma. */
  function route(t: number, cell: number, side: number, fat: boolean, out: T.Vector3) {
    const s = cell*wide
    if (t < touch) {
      lumen.getPoint(ramp(-.55*touch,touch,t)*1.09-.09,out)
      spot(s,tall,0,p)
      return out.set(out.x*(1+.24*side)+p.x,out.y+p.y,out.z)
    }
    if (t < stream || fat) {
      const h = t < inside ? mix(tall+.13,tall-.3,ramp(touch,inside,t))
        : t < base ? mix(tall-.3,.16,ramp(inside-.35,base+.2,t)) : mix(.16,middle,ramp(base-.1,stream+.15,t))
      const around = .25*(side || 1)*ramp(inside,3.2,t)*(1-ramp(3.7,base,t))
      if (!fat || t < base) return spot(s+around,h,.06*(1-ramp(base,stream,t)),out)
      // A chylomicron is too large for the capillary. It slips behind the
      // vessel and into the lymph duct in the core.
      const f = ramp(base-.1,7.1,t)
      spot(s+.55*f,mix(.14,-2.75,f),mix(.06,-1.0,ramp(base,5.2,t)),out)
      out.z += .32*ramp(6,7.3,t)
      out.y -= 2.4*max(0,t-6.6)*ramp(6.4,7.8,t)*.62
      return out
    }
    line.getPointAt(clamp((entry+s+carried(t-stream))/length,0,1),out)
    out.y += .1*sin(t*1.7+cell)*ramp(stream,6.4,t)
    out.z += .06+.2*ramp(stream,6.2,t)
    return out
  }
  const shade = (t: number) => ramp(0,.7,t)*(1-ramp(gone-.7,gone,t))

  let returning = false, shown = true, last: string | undefined
  let vein: ReturnType<typeof makeVein> | undefined
  return {
    root,
    get mist() { return returning ? vein!.mist : {color:'#4b2a1c',near:11.5,far:27} },
    shot: (_,back) => back ? {eye:[.2,.43,6.25],look:[.02,.16,-.39],dive:[.24,.45,-.96]}
      : {eye:[1.5,4.15,10.1],look:[.42,.72,0],dive:[.1,1.1,0]},
    frame(f) {
      returning = !!f.returning
      if (returning && !vein) { vein = makeVein(); root.add(vein.root) }
      site.visible = !returning
      if (vein) vein.root.visible = returning
      if (returning) { vein!.frame(f); return }
      const { age, nutrient } = f, t = age%period
      const fat = nutrient === 'fat', fibre = nutrient === 'fibre', starch = nutrient === 'starch'
      site.rotation.z = .012*sin(f.time*.5)
      site.position.y = .035*sin(f.time*.62)

      // Red cells file past. A gap reaches the entry as the molecule does.
      const shift = speed*(age-stream-lag)+file/2
      for (let i = 0; i < count+2; i++) {
        const at = loop((i*file+entry+shift)/((count+2)*file))*(count+2)*file
        const u = at/length, [phase,bend] = lean[i]
        if (u >= .999) { cells.place(i,0,-90,0,.001); continue }
        line.getPointAt(u,o.position)
        line.getTangentAt(u,direction)
        const roll = phase+f.time*.35
        direction.multiplyScalar(.86).add(p.set(.2*sin(roll),.34*cos(roll*.8),.78*bend)).normalize()
        o.quaternion.setFromUnitVectors(up,direction)
        o.position.y += .03*sin(roll)
        o.scale.set(.46,.45,.46)
        o.updateMatrix()
        cells.cloud.setMatrixAt(i,o.matrix)
      }
      cells.update()

      crowd.color.set(pigment[nutrient])
      crowd.emissive.set(pigment[nutrient]).multiplyScalar(.5)
      sugars.cloud.visible = starch
      acids.cloud.visible = nutrient === 'protein' || fat
      strands.cloud.visible = fibre
      if (fibre) {
        for (let i = 0; i < 5; i++) {
          const x = loop(i/5+age*.03)*17-8.5
          spot(x,tall+.95+.5*sin(i*2.3)+.13*sin(age+i),.3-1.5*i/5,p)
          strands.place(i,p.x,p.y,p.z,.9,.9,.9,.3*sin(age*.5+i),.5*sin(age*.34+2*i),-x/R+.25*sin(age*.6+i))
        }
        strands.update()
      } else flock.forEach(({cell,delay,side},i) => {
        const local = loop((age-delay)/period)*period, scale = shade(local)
        route(local,cell,side,fat,ahead)
        if (starch) sugars.place(i,ahead.x,ahead.y,ahead.z,scale,scale,scale,.6*sin(age*.7+i),.7*cos(age*.6+i),age*.5+i)
        else {
          const merged = fat ? ramp(3.0,3.9,local) : 0, gap = .085*(1-merged)
          acids.place(i*2,ahead.x-gap,ahead.y+gap*.5*sin(i+age),ahead.z,scale*mix(.078,.125,merged))
          acids.place(i*2+1,ahead.x+gap,ahead.y-gap*.5*sin(i+age),ahead.z,scale*mix(.062,.001,merged))
        }
      })
      if (starch) sugars.update()
      else if (!fibre) acids.update()

      // The selected molecule. Starch keeps the six-carbon sign of the later close-ups.
      let size = shade(t)
      if (fibre) {
        const x = loop(age/14+.32)*11-5.5
        spot(x,tall+.62+.16*sin(age*1.4),.42,tracer)
        cargo.rotation.set(.2*sin(age*.7),.3*sin(age*.4),-x/R+.17*sin(age*1.1))
        size = 1
      } else {
        route(t,0,0,fat,tracer)
        const settle = ramp(touch-.4,inside,t)*(1-ramp(stream,6.1,t))
        cargo.rotation.set(.35*sin(.9*age)*(1-settle),.5*cos(.7*age)*(1-settle),mix(.5*sin(.8*age)+.2,PI/2,settle))
      }
      cargo.position.copy(tracer)
      cargo.scale.setScalar(max(.0001,size))
      const packed = fat ? ramp(3.0,3.9,t) : 0
      drop.visible = fat
      drop.scale.setScalar(mix(.1,.2,packed))
      coat.cloud.visible = packed > .01
      coat.cloud.scale.setScalar(.2*packed)
      strand.visible = fibre
      beads.cloud.visible = !fat && !fibre
      beads.cloud.count = starch ? 6 : 3
      if (last !== nutrient) {
        last = nutrient
        mat.color.set(starch ? '#ffffff' : pigment[nutrient])
        mat.emissive.set(starch ? '#165550' : pigment[nutrient])
        aura.material.color.set(pigment[nutrient])
        lamp.color.set(pigment[nutrient])
        for (let i = 0; i < 6; i++) beads.cloud.setColorAt(i,starch ? i ? teal : gold : plain)
        beads.cloud.instanceColor!.needsUpdate = true
      }
      for (let i = 0; i < beads.cloud.count; i++) {
        if (starch) {
          const j = [2,1,0,3,4,5][i]
          beads.place(i,.128*(j-2.5),j%2 ? .04:-.04,.02*sin(j*2),.074)
        } else beads.place(i,.105*cos(i*turn/3),.105*sin(i*turn/3),i%2 ? .02:-.02,.086)
      }
      beads.update()
      lamp.position.z = .22
      lamp.intensity = 2.4*size*(fibre ? .5:1)
      if (starch) tracer.add(p.set(-.064,-.04,.02*sin(4)).multiplyScalar(size).applyEuler(cargo.rotation))
      site.updateMatrix()
      ahead.copy(tracer)
      if (!fibre) { route(min(t+.05,period),0,0,fat,direction); direction.sub(route(t,0,0,fat,p)) }
      else direction.set(1,0,0)
      tracer.applyMatrix4(site.matrix)
      shown = size > .3
    },
    marker(out,tangent) {
      if (returning) return vein!.marker!(out)
      out.copy(tracer)
      if (tangent && direction.lengthSq() > 1e-8) tangent.copy(direction).normalize()
      return shown
    },
  }
}
