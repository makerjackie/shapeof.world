import * as T from 'three'
import type { Lens, Nutrient, Vec } from './lens'
import { arches, tongue } from './mouth-crowns'
import { field, glow, group, join, loop, part, random, relief, sheet, soft, tube, turn, v3 } from './tissue'
import { ramp } from './model'

const { sin, cos, PI, max, pow } = Math

/** At first the three portions meet end to end. Chewing separates them at
 * the contact points and folds the ends back into the bite. Precompute both
 * shapes once and let the GPU interpolate them in the same draw call. */
function strand(path: Vec[], r: number, phase: number) {
  const n = 32, sides = 11
  const g = tube(path,r,n,sides)
  const p = g.getAttribute('position') as T.BufferAttribute, folded = p.clone()
  const colors: number[] = [], curve = g.parameters.path
  const center = v3(), offset = v3(), point = v3(), end = v3()
  for (let row=0;row<=n;row++) {
    const t = row/n
    curve.getPointAt(t,center)
    const depth = Math.min(t,1-t), tip = 1-ramp(0,.25,depth)
    const t2 = t+(t<.5 ? .07 : -.07)*tip
    curve.getPointAt(t2,offset)
    offset.x = offset.x*.88+.103*sin(phase+3*t)
    offset.y = .221+(offset.y-.221)*.86+.063*cos(phase+5*t)
    offset.z = offset.z*.89+.111*sin(phase-3*t)
    for (let i=0;i<=sides;i++) {
      const k = row*(sides+1)+i
      point.fromBufferAttribute(p,k).sub(center)
      end.copy(point).multiplyScalar(ramp(0,.063,depth)).add(offset)
      folded.setXYZ(k,end.x,end.y,end.z)
      const ao = .44 + .42*p.getZ(k) + .36*p.getY(k) + .034*cos(.18*k)
      colors.push(ao*1.18,ao*1.04,ao)
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.morphAttributes.position = [folded]
  return g
}

function morsel(parent: T.Group) {
  const bite = group(parent,'bolus'), seed = random(1956)
  const flour = soft('#ffce75', {
    vertexColors:true, roughness:.279, bumpMap:relief(777,7,1), bumpScale:.0011,
  })
  const noodles: T.BufferGeometry[] = []
  // Each short segment has a loose return over the top of the bite.
  for (let i=0; i<5; i++) {
    const path: Vec[] = [], phi = i*1.41
    const width = .575+seed()*.318
    for (let j=0;j<=18;j++) {
      const v = j/18, a = .213+phi+v*turn*(1.07+seed()*.066)
      path.push([
        width*cos(a)+.067*sin(3*a+phi),
        .072+i*.112+.102*sin(2*a+phi)+.072*sin(3*a),
        .345*sin(a)+.075*sin(2*a+phi)+.112*(v-.5),
      ])
    }
    const r = .076+seed()*.014
    for (let j=0;j<3;j++) {
      noodles.push(strand(path.slice(6*j,6*j+7),r,phi+j*2.06))
    }
  }
  const pasta = part(bite,join(noodles),flour)
  // Folded shreds: a thin leafy margin and pale raised midribs.
  const leaves: T.BufferGeometry[] = []
  for (let i=0;i<6;i++) {
    const w = .104+.105*seed()
    const g = sheet(15,20,(u,v,p,c) => {
      const t = (u-.5)*2, edge = sin(PI*v)**.62
      const crease = Math.exp(-110*t*t)
      p.set((v-.5)*.61, .058*t*t+.048*sin(v*6+2*t)+.028*sin(19*v)*t*t+.012*crease,
        w*t*edge)
      c.setRGB(.45+.50*crease,.72+.24*sin(3*v),.39+.22*crease)
    },false)
    g.rotateX(-.92+seed()*.74)
    g.rotateY(-.61+seed()*1.3)
    g.rotateZ(.24*cos(i))
    g.translate(i === 0 ? .627 : -.735+.295*i, i === 0 ? .391 : .286+.269*seed(), i === 0 ? .427 : .72*(seed()-.37))
    leaves.push(g)
  }
  const cabbage = part(bite,join(leaves),soft('#a6d243',{
    vertexColors:true,roughness:.285,side:T.DoubleSide,bumpMap:relief(327,2,2),bumpScale:.0036,
  }))
  const meat: T.BufferGeometry[] = []
  for (let i=0;i<6;i++) {
    const g = sheet(34,21,(u,v,p,c) => {
      const t = (v-.5)*PI, a = turn*u
      const r = max(.00001,cos(t))**.49
      const ridge = .079*sin(a*5+.5*i)+.088*sin(11*a+2*v)
      const knot = .029*sin(4*a+.59*i)*r
      p.set(.253*r*(sin(a)+.27*ridge),.092*sin(t)+knot,.118*r*(cos(a)+ridge))
      const streak = Math.exp(-pow(13*(v-.37-.075*sin(a*4)),2))
      const n = .63+.195*sin(10*a+4*v)+.086*cos(17*t+a)
      c.setRGB(n+.29*streak,n+1.04*streak,n+.71*streak)
    })
    g.rotateZ(i === 0 ? .306 : (seed()-.5)*1.5)
    g.rotateY((seed()-.5)*1.45)
    g.translate(i === 0 ? -.474 : seed()*1.37-.68, i === 0 ? .331 : .135+.428*seed(), i === 0 ? .472 : .67*(seed()-.501))
    meat.push(g)
  }
  const beef = part(bite,join(meat),soft('#bd5832',{
    vertexColors:true,roughness:.35,bumpMap:relief(752,4,1),bumpScale:.011,
  }))
  const oil = field(bite,new T.SphereGeometry(1,13,8),
    soft('#ff9428',{ roughness:.142,metalness:.1,emissive:'#642403' }),12)
  for (let i=0;i<12;i++) {
    const r = i === 0 ? .093 : .029+seed()*.032
    oil.place(i,i === 0 ? .202 : seed()*1.435-.68, i === 0 ? .453 : .146+seed()*.370,
      i === 0 ? .46 : .32+.117*seed(),r,r*.82,r*.87)
  }
  oil.update()
  const weights: Record<Nutrient,T.Object3D> = { starch:pasta, protein:beef, fat:oil.cloud, fibre:cabbage }
  const anchor: Record<Nutrient,Vec> = {
    starch:[-.12,.25,.56],protein:[-.474,.331,.545],fat:[.202,.453,.516],fibre:[.627,.391,.481],
  }
  const keys = Object.keys(weights) as Nutrient[]
  function chew(t: number, pressure: number, nutrient: Nutrient, mark: T.Vector3) {
    bite.position.set(.175+.085*sin(t*2.4), .023-.009*pressure,.094+.038*cos(4*t))
    bite.rotation.y = .11*sin(3*t)-.057*cos(1.8*t)
    const cycle = (t+.71)%5.2
    const knead = .5*ramp(1.17,1.55,cycle) + .27*ramp(2.45,2.85,cycle)
      + .23*ramp(3.73,4.13,cycle) - ramp(4.97,5.2,cycle)
    if (pasta.morphTargetInfluences) pasta.morphTargetInfluences[0] = knead
    bite.scale.set(1+.073*pressure,1-.626*pressure-.064*knead,1+.133*pressure)
    beef.rotation.y = .1*sin(t*4)
    cabbage.rotation.y = .096*cos(t*3)
    cabbage.position.z = .079*pressure
    oil.cloud.position.x = .053*sin(t*3.8)
    for (const id of keys) {
      const size = id === nutrient ? 1.065 : id === 'starch' ? .95 : .933
      weights[id].scale.setScalar(size)
    }
    mark.set(...anchor[nutrient])
    weights[nutrient].localToWorld(mark)
  }
  return {bite,chew}
}

/** Salivary alpha amylase can cleave an internal glycosidic bond. Our
 * magnified symbols split into shorter chains, not free glucose monomers. */
function starch(bite: T.Group) {
  const chain = group(bite, 'saliva')
  const step = .154
  const gold = soft('#ffd65e',{ roughness:.31, emissive:'#ff8809',emissiveIntensity:.37 })
  const ring = new T.CylinderGeometry(.073,.073,.046,6)
  ring.rotateX(PI*.5)
  const units = field(chain,ring,gold,9)
  const bridge = new T.CylinderGeometry(.0175,.0175,1,8)
  bridge.rotateZ(PI*.5)
  const bonds = field(chain,bridge,soft('#ffec89',{emissive:'#ffb346',emissiveIntensity:.35}),8)
  const enzyme = group(chain,'saliva')
  const aqua = soft('#63c4db',{ roughness:.18, emissive:'#3da8bf', emissiveIntensity:.27 })
  const lobes = field(enzyme,new T.SphereGeometry(1,14,10),aqua,5)
  lobes.place(0,-.053,.017,.029,.055,.081,.066)
  lobes.place(1,.035,.047,.035,.071,.074,.055)
  lobes.place(2,.095,.004,-.001,.038,.071,.062)
  lobes.place(3,.004,.098,-.014,.052,.057,.047)
  lobes.place(4,-.043,.07,-.034,.05,.061,.057)
  lobes.update()
  const spark = glow(chain,'#fff096',.55)
  const old = v3()
  return (t: number, nutrient: Nutrient, mark: T.Vector3) => {
    chain.visible = nutrient==='starch'
    if (!chain.visible) return
    // The chemical event occurs as the teeth move apart, not on jaw contact.
    const a = (t+.72)%2.6
    const split = ramp(1.655,2.25,a)
    const fade = ramp(.068,.534,a) * (1-ramp(2.36,2.59,a))
    const pull = ramp(.77,1.585,a)*(1-ramp(1.68,2.25,a))
    // Keep the molecular key circular as the food is squeezed.
    chain.position.set(-.023,.254,.66)
    chain.scale.set(1,1/bite.scale.y,1)
    const size = max(.001,fade)
    for (let i=0;i<9;i++) {
      const tail = i>=4, offset = (i-3.5)*step
      const x = offset + (tail ? .156 : -.144)*split
      const y = .084*sin(offset*3.25+.52) + (tail ? .086 : -.102)*split
      const z = .04*cos(offset*4.1) + .042*sin(t*3+.67*i)
      units.place(i,x,y,z,size,size,size,.05,.18*sin(i+t),.11*cos(i))
      if (i>0) {
        const w = i===4 ? 1-ramp(1.58,1.70,a) : 1
        bonds.place(i-1,(x+old.x)*.5,(y+old.y)*.5,(z+old.z)*.5,
          Math.hypot(x-old.x,y-old.y,z-old.z)*w*size,size*w,size*w,0,
          -Math.atan2(z-old.z,x-old.x),Math.atan2(y-old.y,x-old.x))
      }
      if (i===3 && fade>.08) {
        mark.set(x,y,z)
        chain.localToWorld(mark)
      }
      old.set(x,y,z)
    }
    units.update(); bonds.update()
    enzyme.position.set(.003-.203*(1-pull),.108+.182*(1-pull),.076)
    enzyme.rotation.z = .65*(1-pull)
    enzyme.scale.setScalar(max(.001,fade*(.34+.87*pull)))
    spark.position.set(.002,.039,.12)
    spark.material.opacity = Math.exp(-pow((a-1.672)/.106,2))*.79
  }
}

function wet(root: T.Group, lower: T.Group, bite: T.Group) {
  const glass = new T.MeshPhysicalMaterial({
    color:'#daf7ff',transparent:true,opacity:.26,roughness:.103,metalness:.014,
    clearcoat:.88,clearcoatRoughness:.124,depthWrite:false,envMapIntensity:1.3,
  })
  glass.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = 1.-abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a += .44*pow(max(0., rim),2.4);
      outgoingLight += vec3(.62,.89,1.0)*pow(max(0., rim),2.4);
      #include <opaque_fragment>`)
  }
  const drop = new T.SphereGeometry(1,14,10)
  const dew = field(bite,drop,glass,37,'saliva')
  const rain = field(root,drop,glass,13,'saliva')
  const rnd = random(7717)
  for (let i=0;i<37;i++) {
    const r = .009+.025*rnd(), x = (rnd()-.5)*1.54
    dew.place(i,x,.043+rnd()*.467,.422-.15*x*x+.037*x+rnd()*.047,r,r*1.21,r*.89)
  }
  dew.update()
  const gleam = glow(root,'#b9f2ff',.184,.54)
  const strands = Array.from({length:13},()=>({
    from:rnd()*1.83-.87,far:rnd()*.198+.282,stagger:rnd(),speed:.69+rnd()*.48, r:.012+rnd()*.022,
  }))
  return (t: number, pressure: number) => {
    strands.forEach(({from,far,stagger,speed,r},i) => {
      const k = loop(speed*t+stagger), x = from+.123*sin(k*2.6)-.063*k
      const z = far+.038*sin(4*k+.44*i)
      const y = .495-(.496-lower.position.y-.33*(1-pressure))*k*k
      const s = r*ramp(0,.17,k)*(1-ramp(.87,1,k))
      rain.place(i,x,y,z,s,s*(1+.73*k),s)
      if (i===0) {
        gleam.position.set(x,y,z+.037)
        gleam.material.opacity = .48*s/r
      }
    })
    rain.update()
  }
}

export function makeMouth(): Lens {
  const root = new T.Group()
  const { lower, masking } = arches(root)
  const base = tongue(root)
  const { bite, chew } = morsel(lower)
  const chemistry = starch(bite)
  const saliva = wet(root,lower,bite)
  const tracked = v3()
  return {
    root,
    shot: () => ({ eye:[-1.51,1.25,6.22], look:[.068,.105,-.211], dive:[.46,.08,-.138],min:2.22 }),
    frame(f) {
      const t = f.age
      // Occlusion is locked to the sound. Mandible closes, glides inward
      // and withdraws as the tongue turns the bite for the next stroke.
      const a = (t-.58)/1.3 * turn
      const closure = .5+.5*cos(a)
      const squeeze = pow(closure,.83)
      const pressure = ramp(.253,1,squeeze)
      lower.position.set(.054*sin(a+.21),-.643+.904*squeeze,.069*sin(a-.38)-.028)
      lower.rotation.z = -.014+.071*(1-squeeze)
      lower.rotation.y = .028*cos(a)
      base.position.set(.048*sin(a),-.695+.25*squeeze,-1.532+.153*(1-squeeze))
      base.rotation.z = -.062+.046*sin(a+.72)
      base.rotation.x = .066*sin(a-.63)
      masking.value = pressure
      chew(t,pressure,f.nutrient,tracked)
      chemistry(t,f.nutrient,tracked)
      saliva(t,pressure)
    },
    marker(out) { out.copy(tracked); return true },
  }
}
