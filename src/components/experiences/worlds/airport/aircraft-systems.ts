import * as THREE from 'three'
import { Skin, PI, TAU, sin, cos, lerp, sum, sides, hull, rad, wingRise, type Pair, type Point } from './aircraft-shapes'
import type { Livery } from './aircraft-paint'

const X:Point=[1,0,0], Z:Point=[0,0,1]
const white = 0xe8eeee, aluminium=0x9eacb1, ink=0x24303c, rubber=0x1b2026

function rotor() {
  const fan = new Skin()
  const blade = (a: number, f: number, t: number): Point => {
    const r = lerp(.208,.939,f)
    const sweep = .31*f*f - .107*sin(f*PI)
    const angle = a + sweep + (.426-.163*f)*t
    const chord = .18-.042*f
    return [.104*(1-f) - t*chord + .047*sin(PI*t), r*sin(angle), r*cos(angle)]
  }
  for(let i=0;i<20;i++) {
    const a = i*TAU/20
    fan.patch(6,3,0x3f5159,(u,v)=>blade(a,u,v))
    fan.patch(6,1,0x9faeb1,(u,v)=>blade(a,u,v*.04-.015))
  }
  fan.lathe([0,0,0],X,[[-.007,.243],[.113,.24],[.267,.18],[.37,.062],[.381,0]],0x1f282d,32)
  fan.patch(42,1,0xf5ece0,(u,v)=>{
    const t=TAU*1.33*u
    const r=.014+.188*u + (.005+.018*u)*v
    const x=r<.062 ? lerp(.381,.37,r/.062) : r<.18 ? lerp(.37,.267,(r-.062)/.118) : lerp(.267,.113,(r-.18)/.06)
    return [x+.004, r*sin(t),r*cos(t)]
  })
  return fan.geometry()
}

export function makeEngines(root: THREE.Group, paint: Skin, metal: Skin, dark: Skin, scheme:Livery, high: boolean) {
  const fans: THREE.Mesh[]=[]
  const fan = high ? rotor() : undefined
  const fanFinish = high ? new THREE.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.38,side:THREE.DoubleSide}) : undefined
  for(const s of sides) {
    const p:Point=[5.78,1.757,5.75*s]
    const n=high ? 48 : 13
    const point = (x:number,r:number,t:number):Point => sum(p,[x,r*sin(t),s*r*cos(t)])
    const ring = (x:number, r:number, w:number, col:number) => metal.lathe(p,X,[[x-w/2,r],[x+w/2,r]],col,n)
    // Annular intake lip and a separate recessed, dark inner acoustic liner.
    paint.lathe(p,X, high ? [[-1.819,.936],[-1.43,1.005],[-.537,1.127],[.012,1.151],[.93,1.145],[1.312,1.104]] : [[-1.81,.932],[-.21,1.15],[1.31,1.10]],scheme.dark,n)
    metal.lathe(p,X,high ? [[1.27,1.109],[1.418,1.08],[1.549,1.035],[1.618,.983],[1.61,.96],[1.576,.937],[1.41,.925]] : [[1.29,1.106],[1.59,1.001],[1.55,.914]],0xcbd0d1,n)
    dark.lathe(p,X,[[1.43,.926],[.74,.955],[.74,0]],0x151e26,n)
    metal.lathe(p,X,[[-1.74,.951],[-1.865,.929],[-1.88,.893],[-1.765,.862]],0x9da6a4,n)
    dark.lathe(p,X,[[-1.81,.869],[-1.67,.735],[-1.71,.585]],0x252c30,n)
    metal.lathe(p,X,[[-2.694,.431],[-2.186,.593],[-1.68,.668]],0x60696e,n)
    dark.lathe(p,X,[[-2.688,.44],[-2.69,.34],[-2.527,.166],[-2.527,0]],0x292d30,n)
    metal.lathe(p,X,[[-3.034,.028],[-2.932,.111],[-2.625,.245]],0x8a827b,high?24:10)

    // The pylon fairing wraps the fan case and tapers under the wing. Each
    // cross-section specifies X, lower/upper shoulders and half-breadth.
    const fairing=[
      [.674,1.116,1.151,.051],[.366,1.073,1.198,.114],[-.112,1.005,1.232,.152],
      [-.94,.814,1.238,.182],[-1.657,.609,1.208,.163],[-2.283,.512,1.173,.157],
      [-2.959,.592,1.103,.147],[-3.505,.722,1.047,.106],[-3.98,.859,.974,.028],
    ]
    const shoulder=(fraction:number,a:number):Point=>{
      const [x,y0,y1,w]=fairing[Math.round(fraction*(fairing.length-1))]
      const r=(y1-y0)/2
      return sum(p,[x,y0+r+r*cos(a),w*sin(a)])
    }
    paint.patch(fairing.length-1,high?16:6,0xa8b5b8,(u,v)=>shoulder(u,v*TAU))
    if(high) {
      for(const f of sides) {
        for(let j=0;j<fairing.length-1;j++) {
          metal.rod(shoulder(j/8,f*1.238),shoulder((j+1)/8,f*1.238),.009,0x77868c,5)
        }
      }
    }
    if(!high || !fan || !fanFinish) {
      dark.lathe(p,X,[[1.199,0],[1.199,.939]],0x182329,13)
      continue
    }

    const spinner=new THREE.Mesh(fan,fanFinish)
    spinner.name='Swept fan and spinner'
    spinner.position.set(...sum(p,[1.064,0,0]))
    spinner.receiveShadow=true
    root.add(spinner)
    fans.push(spinner)
    ring(.748,1.151,.021,0x192f3a)
    ring(-.32,1.146,.027,0x1e3a44)
    ring(-.431,1.142,.053,scheme.trim)
    ring(-1.307,1.025,.045,0x465e68)
    ring(-2.44,.522,.022,0xb8b6ab)
    ring(1.363,.931,.029,0x455765)
    for (const f of sides) {
      const side = f===1 ? 0 : PI
      const at = (x:number,y:number) => point(x,1.16,side+f*y)
      // Small gold flash on both cowls; panel catches below.
      paint.patch(8,1,scheme.trim,(u,v)=>at(-.248+.931*u,-.236+.38*u+.073*v*(1-.73*u)))
      paint.patch(6,1,scheme.trim,(u,v)=>at(-.239+.528*u,.31-.247*u-.076*v))
      paint.patch(6,1,scheme.sea,(u,v)=>at(.05+.373*u,-.24+.178*u+.052*v))
      for(let k=0;k<4;k++) {
        const t = side+f*(-.977+.204*k)
        const q=point(.74,1.147,t)
        metal.rod(sum(q,[-.061,0,0]),sum(q,[.06,0,0]),.014,aluminium,5,true)
      }
      for(const t of [side-.71,side+.98]) {
        paint.rod(point(.72,1.146,t),point(-.28,1.151,t),.009,0x19384d,5)
      }
    }
    // An inboard strake, visible from the terminal.
    const base = sum(p,[.356,.648,-.951*s])
    paint.panel(base,sum(base,[.571,0,.025*s]),sum(base,[.108,.21,-.314*s]),sum(base,[-.41,.182,-.27*s]),0xb8c5c8)
  }
  let angle=0, previous=0
  return (time:number, power:number) => {
    // A short shutter-time proxy, not shaft RPM. Integrating avoids jumps on power changes.
    const dt=Math.min(.09,Math.max(0,time-previous))
    if(time<previous) angle=0
    angle=(angle+dt*power*21)%TAU
    previous=time
    for(const f of fans) f.rotation.x=angle
  }
}

// Both tyres rotate around one local Z axle. The visible face of each rim is
// on the outer side of the pair, including the two inboard main wheels.
const axle = {
  main:{radius:.58, halfTrack:.291, width:.385},
  nose:{radius:.37, halfTrack:.195, width:.216},
}

function tyre(skin:Skin, centre:Point, radius:number,width:number, high:boolean) {
  const profile:Pair[] = high ? [
    [-.49,.46],[-.51,.694],[-.481,.863],[-.39,.971],[-.308,.996],
    [-.217,1],[-.199,.959],[-.173,1],[-.028,1],[-.018,.961],[.018,.961],[.028,1],
    [.173,1],[.199,.959],[.217,1],[.308,.996],[.39,.971],[.481,.863],[.51,.694],[.49,.46],
  ] : [[-.5,.44],[-.48,.914],[-.28,1],[.28,1],[.48,.914],[.5,.44]]
  skin.lathe(centre,Z,profile.map(([u,v])=>[u*width,v*radius]),rubber,high?32:8)
  skin.lathe(centre,Z,[[-width*.51,0],[-width*.51,radius*.48],[width*.51,radius*.48],[width*.51,0]],0xabb3b3,high?22:8)
}

function wheelPair(nose:boolean) {
  const {radius:r, halfTrack, width}=nose ? axle.nose : axle.main
  const g=new Skin()
  const out=halfTrack+width*.51
  const band=0x8e9a9e
  g.rod([0,0,-halfTrack],[0,0,halfTrack],nose ? .067 : .096,ink,12)
  for(const f of sides) {
    tyre(g,[0,0,f*halfTrack],r,width,true)
    const origin:Point=[0,0,f*out], axis:Point=[0,0,f]
    g.lathe(origin,axis,[[0,r*.472],[.009,r*.451],[.009,r*.422],[.002,r*.394]],0xc0c9c9,24)
    g.lathe(origin,axis,[[.001,r*.39],[.001,r*.179]],band,24)
    g.lathe(origin,axis,[[0,r*.183],[.016,r*.172],[.024,r*.107],[.024,0]],0x647983,16)
    g.lathe(origin,axis,[[.024,r*.101],[.027,r*.069],[.027,0]],0xabb5b1,12)
    // Recesses in the tread are longitudinal, with a raised bead at the rim.
    g.lathe(origin,axis,[[-.002,r*.528],[.001,r*.548],[-.001,r*.571]],0x292e32,24)
  }
  const start=g.rgb.length, solid=g.faces.length
  const blur:number[]=[]
  const tint=new THREE.Color()
  function average(hex:number) {
    tint.setHex(hex)
    while(blur.length+start<g.rgb.length) blur.push(tint.r,tint.g,tint.b)
  }
  for(const f of sides) {
    const point=(a:number,d:number,h:number):Point=>[r*d*cos(a),r*d*sin(a),f*(out+h)]
    const dash=(a:number,b:number,lo:number,hi:number,h:number,colour:number,n=1) => {
      g.patch(n,1,colour,(u,v)=>point(lerp(a,b,u),lerp(lo,hi,v),h),f===1)
    }
    for(let i=0;i<9;i++) {
      const a=i*TAU/9+.126*f
      const p=point(a,.299,.003)
      const hub=g.vertex(p,0x202933)
      for(let j=0;j<=8;j++) {
        const t=j*TAU/8
        const k=g.vertex(sum(p,[.053*r*cos(t),.053*r*sin(t),0]),j<4?0x2d3944:0x53606a)
        if(j) g.faces.push(hub,k-1,k)
      }
      dash(a+.288,a+.362,.211,.239,.003,0xd2d4cd)
    }
    average(band)
    // An asymmetric valve, slip marks and a balance dot make slow rolling readable.
    dash(.182,.257,.391,.462,.012,0xc16d34)
    dash(.234,.262,.388,.459,.013,0xf4ecdb)
    average(0xb9c4c4)
    dash(.186,.254,.489,.688,.003,0xd5b47b)
    dash(2.74,2.829,.621,.672,.003,0xcaa04e)
    dash(4.12,4.67,.688,.733,.004,0x343a40,5)
    for(let j=0;j<5;j++) dash(4.17+j*.106,4.229+j*.106,.703,.722,.005,0x565c61)
    average(rubber)
    for(let j=0;j<16;j++) {
      const a=TAU*(j+.29*f)/16
      g.patch(1,1,0x292f32,(u,v)=>{
        const t=a+.064*u+.042*v
        return [r*.999*cos(t),r*.999*sin(t),f*(halfTrack+width*(.048+.101*v))]
      })
    }
    average(rubber)
  }
  const geometry=g.geometry()
  const colour=geometry.getAttribute('color') as THREE.BufferAttribute
  const rgb=colour.array as Float32Array
  const crisp=rgb.slice(start)
  let last=0
  // A shutter-time approximation: at speed, blend isolated markings into
  // their annular average. The wheel angle itself always follows travel.
  function shutter(distance:number,speed:number) {
    const level=distance===0 ? 0 : Math.round(16*THREE.MathUtils.smoothstep(Math.abs(speed)/r,6,24))
    if(level===last) return
    last=level
    geometry.setDrawRange(0,level===16 ? solid : Infinity)
    if(level===16) return
    for(let k=0;k<crisp.length;k++) rgb[start+k]=lerp(crisp[k],blur[k],level/16)
    colour.clearUpdateRanges()
    colour.addUpdateRange(start,crisp.length)
    colour.needsUpdate=true
  }
  return {geometry,shutter}
}

// The two halves of each drag brace meet at a moving knee. All six links and
// three pins share one draw, with matrices changed only during extension/retraction.
function dragBraces(root:THREE.Group,finish:THREE.Material) {
  const stock=new Skin()
  stock.lathe([0,0,0],[0,1,0],[[-.5,0],[-.5,1],[-.39,1],[-.35,.727],[.35,.727],[.39,1],[.5,1],[.5,0]],0xc8d2d3,8)
  const rods=new THREE.InstancedMesh(stock.geometry(),finish,9)
  rods.name='Folding drag braces'
  rods.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  rods.castShadow=rods.receiveShadow=true
  rods.boundingSphere=new THREE.Sphere(new THREE.Vector3(7.7,1.9,0),9.4)
  root.add(rods)
  const piece=new THREE.Object3D()
  const up=new THREE.Vector3(0,1,0), axis=new THREE.Vector3()
  function link(index:number,a:THREE.Vector3,b:THREE.Vector3,r:number) {
    axis.subVectors(b,a)
    piece.position.lerpVectors(a,b,.5)
    piece.scale.set(r,axis.length(),r)
    piece.quaternion.setFromUnitVectors(up,axis.normalize())
    piece.updateMatrix()
    rods.setMatrixAt(index,piece.matrix)
  }
  const foot=new THREE.Vector3(), knee=new THREE.Vector3()
  const pinA=new THREE.Vector3(), pinB=new THREE.Vector3()
  function fold(side:number, mount:THREE.Vector3, attachment:THREE.Vector3, leg:THREE.Matrix4) {
    const nose=side===0, first=3*(side+1)
    foot.copy(attachment).applyMatrix4(leg)
    axis.subVectors(foot,mount)
    const length=nose ? .887 : .902
    const height=Math.sqrt(Math.max(0,length*length-.25*axis.lengthSq()))
    knee.lerpVectors(mount,foot,.5)
    if(nose) {
      axis.normalize()
      knee.x+=height*axis.y
      knee.y-=height*axis.x
    } else knee.x-=height
    link(first,mount,knee,nose ? .062 : .085)
    link(first+1,knee,foot,nose ? .051 : .076)
    pinA.copy(knee)
    pinB.copy(knee)
    if(nose) { pinA.z-=.084; pinB.z+=.084 }
    else { pinA.x-=.094; pinB.x+=.094 }
    link(first+2,pinA,pinB,nose ? .052 : .069)
  }
  return {rods,fold}
}

// Only the lower torque links and the towing pin follow steering. The upper
// strut, retraction brace and bay doors keep their alignment with the fuselage.
function turningFork(geometry:THREE.BufferGeometry,start:number,end:number) {
  const streams=['position','normal'].map(key=>{
    const attribute=geometry.getAttribute(key) as THREE.BufferAttribute
    attribute.setUsage(THREE.DynamicDrawUsage)
    const data=attribute.array as Float32Array
    return {attribute,data,rest:data.slice(start,end)}
  })
  let previous=0
  return (angle:number) => {
    if(previous===angle) return
    previous=angle
    const c=cos(angle), s=sin(angle)
    for(const {attribute,data,rest} of streams) {
      for(let k=0;k<rest.length;k+=3) {
        data[start+k]=rest[k]*c+rest[k+2]*s
        data[start+k+2]=rest[k+2]*c-rest[k]*s
      }
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(start,rest.length)
      attribute.needsUpdate=true
    }
  }
}

export function undercarriage(root:THREE.Group,finish:THREE.Material,high:boolean) {
  const low=new Skin()
  const nosePair=high ? wheelPair(true) : null
  const mainPair=high ? wheelPair(false) : null
  const braces=high ? dragBraces(root,finish) : null
  let alignFork: ((turn:number)=>void) | undefined
  const moving:{
    leg:THREE.Mesh, rotor:THREE.Mesh, pivot:Point, side:number,
    mount:THREE.Vector3, attachment:THREE.Vector3,
  }[]=[]
  for(const s of [-1,0,1]) {
    const nose=s===0
    const gear=high ? new Skin() : low
    const {radius:y,halfTrack:r,width}=nose ? axle.nose : axle.main
    const x=nose ? 13.73 : 1.09, z=s*3.795
    const pivot:Point=[x,nose ? 1.889 : 2.59,z]
    const hub:Point=[x,y,z]
    gear.rod(hub,pivot,nose ? .061 : .083,aluminium,high ? 12 : 6)
    if(!high || !mainPair || !nosePair) {
      for(const f of sides) tyre(gear,[x,y,z+f*r],y,width,false)
      gear.rod([x,y,z-r-.058],[x,y,z+r+.058],nose ? .075 : .13,ink,10)
      continue
    }
    const mid:Point=[x,2*y+.103,z]
    gear.rod(mid,pivot,nose ? .091 : .142,0xc6cdd0,14)
    for(const dy of [.123,.402,.521,.722]) {
      const inner=dy<y
      const radius=nose ? (inner ? .074 : .098) : (inner ? .092 : .154)
      gear.rod([x,y+dy,z],[x,y+dy+.063,z],radius,dy===.402 ? 0x778389 : white,12)
    }
    // The torque links straddle the oleo, clear of the inner tyre sidewalls.
    const forkStart=gear.pos.length
    const elbow: Point=[x-.259,y+.343,z]
    for(const f of sides) {
      const point:Point=sum(elbow,[0,0,.048*f])
      for(const dy of [.085,.557]) gear.rod([x,y+dy,z+.049*f],point,.025,ink,7)
      gear.rod(point,sum(point,[0,0,f*.021]),.033,aluminium,6,true)
    }
    // The tug's clevis engages a transverse pin just above the rolling axle.
    if(nose) gear.rod([x,.435,-.072],[x,.435,.072],.027,0x415260,12,true)
    const forkEnd=gear.pos.length
    if(nose) {
      for(const f of sides) {
        gear.block([x-.275,1.354,f*.257],[.712,.347,.028],white,.028)
        gear.block([x-.267,1.334,f*.273],[.353,.087,.007],0x244158,.028)
        gear.rod([x+.031,.576,.051*f],[x+.083,1.38,.091*f],.013,0x495665)
      }
    } else {
      gear.rod(mid,[x+.6,2.47,z],.054,0xc4ced0)
      gear.rod([x-.115,y+.337,z+.059*s],[x-.185,2.25,z+.095*s],.019,ink)
      gear.block([x+.024,1.831,z+.137*s],[.74,.938,.043],0xb7c5c8)
      gear.block([x+.041,2.256,z+.137*s],[1.159,.412,.05],0xdce4e3)
    }
    const leg=gear.finish(root,finish,nose ? 'Steerable nose gear' : 'Main bogie')
    leg.geometry.translate(-pivot[0],-pivot[1],-pivot[2])
    leg.position.set(...pivot)
    if(nose) alignFork=turningFork(leg.geometry,forkStart,forkEnd)
    const rotor=new THREE.Mesh((nose ? nosePair : mainPair).geometry,finish)
    rotor.name=nose ? 'Nose wheels' : 'Main wheels'
    rotor.castShadow=rotor.receiveShadow=true
    rotor.position.y=y-pivot[1]
    leg.add(rotor)
    const mount=nose ? new THREE.Vector3(x+1.306,1.987,0) : new THREE.Vector3(x,2.515,s*2.545)
    const attachment=new THREE.Vector3(0,mid[1]-pivot[1],0)
    moving.push({leg,rotor,pivot,side:s,mount,attachment})
  }
  if(!high) low.finish(root,finish,'Landing gear',false)
  let last=-1
  return (gear:number,mainTravel=0,noseTravel=mainTravel,steering=0,speed=0) => {
    if(!mainPair || !nosePair || !braces) return
    const fold=1-THREE.MathUtils.clamp(gear,0,1)
    const change=last!==fold
    const angle=fold*PI*.5, lift=sin(angle)
    const turn=steering*THREE.MathUtils.smoothstep(gear,.86,1)
    alignFork?.(turn)
    for(const {leg,rotor,pivot,side,mount,attachment} of moving) {
      const nose=side===0
      if(change) {
        // The main trunnions slide inboard as the wheels turn flat into the belly.
        // The nose assembly folds forward. Full retraction clears the cabin floor.
        leg.rotation.set(side*angle,0,nose ? angle : 0)
        leg.position.set(pivot[0],pivot[1]+(nose ? .455*lift*lift : 0),pivot[2]-side*.78*lift)
        leg.visible=fold<1
        leg.updateMatrix()
        braces.fold(side,mount,attachment,leg.matrix)
      }
      if(!leg.visible) continue
      // Local +X is forward. A rolling tyre therefore turns clockwise about +Z.
      // YZX keeps the steering pivot at the midpoint of the twin-wheel axle.
      const spin=nose ? -noseTravel/axle.nose.radius : -mainTravel/axle.main.radius
      rotor.rotation.set(0,nose ? turn : 0,spin,'YZX')
    }
    if(change) {
      braces.rods.visible=fold<1
      braces.rods.instanceMatrix.needsUpdate=true
      last=fold
    }
    mainPair.shutter(mainTravel,speed)
    nosePair.shutter(noseTravel,speed)
  }
}

function glowMap() {
  const image=document.createElement('canvas')
  image.width=image.height=64
  const c=image.getContext('2d')
  if(c) {
    const radial=c.createRadialGradient(32,32,0,32,32,32)
    radial.addColorStop(0,'#fff')
    radial.addColorStop(.09,'rgba(255,255,255,.95)')
    radial.addColorStop(.21,'rgba(255,255,255,.47)')
    radial.addColorStop(.47,'rgba(255,255,255,.16)')
    radial.addColorStop(1,'rgba(255,255,255,0)')
    c.fillStyle=radial
    c.fillRect(0,0,64,64)
  }
  return new THREE.CanvasTexture(image)
}

export function lights(root:THREE.Group, trim:Skin) {
  const map=glowMap()
  function points(name:string, bulbs:[Point,number][], size:number) {
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(bulbs.flatMap(([p])=>p),3))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(bulbs.flatMap(([,c])=>new THREE.Color(c).toArray()),3))
    const light=new THREE.Points(geo,new THREE.PointsMaterial({
      map, size, vertexColors:true, sizeAttenuation:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
    }))
    light.name=name
    root.add(light)
    return light
  }
  const nav=points('Position lights',[[[-2.693,4.012,-17.311],0xff2d23],[[-2.693,4.012,17.311],0x25ff8c],[[-18.838,4.49,0],0xfffaf0]],1.97)
  const strobe=points('Wing strobes',[[[-3.835,4.152,-17.385],0xf6fdff],[[-3.835,4.152,17.385],0xf6fdff]],4.95)
  const beacon=points('Anti-collision lights',[[[1.178,5.689,0],0xff271c],[[1.178,1.407,0],0xff271c]],4.23)
  const taxi=points('Landing lights',[[[4.939,2.587,3.002],0xfff4d9],[[4.939,2.587,-3.002],0xfff4d9]],4.6)
  for(const s of sides) {
    trim.ball([4.845,2.587,s*3.002],[.087,.089,.122],0xffeed7)
  }
  const windows = new Skin()
  for(const s of sides) {
    for(let i=0;i<=40;i++) {
      const x=12.02-i*.533
      if(Math.abs(4.37-x)<.46 || Math.abs(3.52-x)<.46 || i===13 || (i+3*s)%9===0 || (i+2*s)%17===0) continue
      const oval=(f:number)=>Math.sign(f)*Math.pow(Math.abs(f),.776)
      const tone=i%4===0?0x294553:0x162c38
      windows.patch(12,1,tone,(u,v)=>hull(x+.107*v*oval(sin(TAU*u)),rad(4.32+.164*v*oval(cos(TAU*u))),s,.012),s===1)
    }
  }
  const windowMaterial=new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, roughness:.264,metalness:.17,emissive:0xffc379,emissiveIntensity:0,
  })
  const cabin=windows.finish(root,windowMaterial,'Cabin lighting',false)
  let lastLoad=0
  function liftLights(points:THREE.Points,y:number) {
    const position=points.geometry.getAttribute('position')
    for(let i=0;i<2;i++) position.setY(i,y+lastLoad*wingRise(position.getZ(i)))
    position.needsUpdate=true
  }
  return (t:number,night:number,power:number,gear:number,cut:number,load:number) => {
    if(lastLoad!==load) {
      lastLoad=load
      liftLights(nav,4.012)
      liftLights(strobe,4.152)
    }
    nav.visible=power>.028
    const phase=t%1.21
    strobe.visible=power>.34 && (phase<.066 || (phase>.136 && phase<.191))
    beacon.visible=power>.025 && cut<.05 && (t%1.173)<.118
    taxi.visible=power>.27 && gear>.77
    nav.material.opacity=.72+.28*night
    cabin.visible=cut<.02
    windowMaterial.emissiveIntensity=night*.91
  }
}
