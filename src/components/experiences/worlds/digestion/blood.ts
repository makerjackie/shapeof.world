import * as T from 'three'
import { pigment, type Lens } from './lens'
import { dioxide, field, glow, group, loop, part, random, relief, sheet, soft, specks, turn, v3, erythrocyte } from './tissue'
import { pulseAt, ramp } from './model'

const { cos, sin, pow } = Math
const cx = (z: number) => 1.62*sin(z*.196) - .18
const cy = (z: number) => .78*cos(z*.235+.57)
function endothelium(root: T.Group) {
  const m = soft('#752b31',{vertexColors:true,roughness:.54,bumpMap:relief(722,14,16),bumpScale:.078})
  const shape = sheet(148,211,(u,v,p,c) => {
    const a = turn*u, z = 18-54*v
    const k = 17*a+1.72*sin(.98*z+4*a)+.41*z
    const d = 3.33*z + .8*sin(8*a) + sin(k*.8)
    const seam = pow(.5+.5*cos(k),6)+pow(.5+.5*cos(d),8)
    const r = 4.64+.15*sin(3*a+z*.71)+.07*sin(8*a-z*.84)+.106*seam
    p.set(cx(z)+r*cos(a),cy(z)+r*sin(a),z)
    c.setRGB(1,.91,.89).multiplyScalar(.61 + .115*sin(k+.7*d) - .12*seam)
  })
  return part(root,shape,m,'vessel')
}

export function makeBlood(): Lens {
  const root = new T.Group()
  const wall = endothelium(root)
  const cellMat = soft('#c12a28',{roughness:.46,vertexColors:true,bumpMap:relief(173,4,3),bumpScale:.021})
  const cells = field(root,erythrocyte(28),cellMat,51,'redCell')
  const plates = field(root,new T.IcosahedronGeometry(1,1),soft('#f5b38a',{roughness:.47}),64,'platelet')
  const dust = specks(root,8,670,'#ffbc85',.51,.097)
  const glowLight = new T.PointLight('#ff8861',13,18,1.64)
  glowLight.position.set(-1,1.6,-4.3)
  const edge = new T.PointLight('#ffb272',4,8,1.25)
  edge.position.set(-2,1.8,1.7)
  root.add(glowLight,edge)
  const distance = glow(root,'#ff905e',19,.71)
  distance.position.set(-1.55,1.0,-13.5)
  const rnd = random(348)
  const flows = Array.from({length:51},(_,i) => {
    const hue = .67+.32*rnd()
    cells.cloud.setColorAt(i,new T.Color(1,hue,hue*.92))
    // Offset adjacent streamlines. Central plasma carries the small solutes.
    return { phase: (i + .52*rnd())/51, speed: .76+.41*rnd(), angle: i*2.408+.32*rnd(),
      r: 1.41 + 2.21*rnd(), scale: .65+.24*rnd(), spin: rnd()*turn }
  })

  const cargo = group(root,'cargo')
  const mat = soft('#ffc265',{roughness:.22,emissive:'#c48415',emissiveIntensity:.38})
  const droplet = part(cargo,new T.SphereGeometry(.173,30,20),mat)
  const coat = field(cargo,new T.IcosahedronGeometry(1,1),soft('#fff1d0',{roughness:.39}),88)
  for (let i = 0; i < 88; i++) {
    const h = 1 - (i+.5)/44, b = Math.sqrt(1-h*h)
    coat.place(i,.18*b*cos(i*2.39996),.18*h,.18*b*sin(i*2.39996),.022)
  }
  coat.update()
  const beads = field(cargo,new T.SphereGeometry(.064,16,12),mat,6)
  const dim = soft('#f1ad76',{roughness:.41,emissive:'#744226',emissiveIntensity:.23})
  const others = field(root,new T.IcosahedronGeometry(1,1),dim,56,'cargo')
  // In the venous close-up one passing red cell surrounds the tagged
  // molecule. Fade the near wall so the transition can be seen inside.
  const membrane = cellMat.clone()
  membrane.transparent = true
  membrane.depthWrite = false
  const carrier = part(root,cells.cloud.geometry,membrane,'redCell')
  const teal = new T.Color('#94eee4'), gold = new T.Color('#ffcb63'), plain = new T.Color(0xffffff)
  let showSkeleton: boolean | undefined
  const aura = glow(cargo,'#ffbf54',1.36,.72)
  const tracer = v3()
  const gas = dioxide(cargo,.125,true)
  return {
    root, mist: {color:'#692130',near:6.9,far:26},
    shot: () => ({ eye:[.2,.43,6.25], look:[.02,.16,-.39], dive:[.24,.45,-.96] }),
    frame(f) {
      const { age, time, work, nutrient } = f
      const pulsePhase = pulseAt(age,work)
      const beat = pow(.5+.5*cos(turn*pulsePhase),6)
      const course = age*1.32 + work*.76 + .057*sin(turn*pulsePhase) + .021*sin(2*turn*pulsePhase)
      glowLight.intensity = 11+2.6*beat
      wall.scale.x = wall.scale.y = 1 + .014*beat
      for (let i = 0; i < flows.length; i++) {
        const lane = flows[i], z = 11 - loop(lane.phase+course*lane.speed/34)*34
        const a = lane.angle + .15*sin(time*.44+i*1.5) + .042*course
        const x = cx(z)+lane.r*cos(a), y = cy(z)+lane.r*sin(a)
        const s = lane.scale, tumble = time*.49 + i*2.66
        cells.place(i,x,y,z,s,s*.94,s*(1+.066*sin(tumble)),.93+.48*sin(tumble),
          lane.spin+.48*cos(.39*tumble),a+.77*cos(.71*tumble))
      }
      cells.update()
      for (let i = 0; i < 64; i++) {
        const a = i*2.4+course*.043, r = 2.45+1.5*sin(i*1.75)
        const z = 8-loop(i/64+.047*course)*23
        plates.place(i,cx(z)+r*cos(a),cy(z)+r*sin(a),z,.079,.03,.059,i+.54*time,a,i)
      }
      plates.update()
      dust.rotation.z = time*.065
      dust.position.z = sin(time*.65)*1.2
      const fat = nutrient === 'fat', rings = nutrient === 'starch' && !f.returning
      gas.root.visible = !!f.returning
      if (f.returning) gas.bicarbonate(ramp(1,2,age))
      // Keep other solutes quiet and distinguish carbon 3 from the five
      // teal carbons in the same order as the membrane close-up.
      mat.color.set(rings ? '#ffffff' : pigment[nutrient])
      mat.emissive.set(rings ? '#165550' : pigment[nutrient])
      dim.color.set(f.tracing ? '#c58972' : pigment[nutrient])
      aura.material.color.set(pigment[nutrient])
      if (showSkeleton !== rings) {
        showSkeleton = rings
        for (let i=0; i<6; i++) beads.cloud.setColorAt(i, rings ? i===0 ? gold : teal : plain)
        beads.cloud.instanceColor!.needsUpdate = true
      }
      droplet.visible = coat.cloud.visible = fat
      beads.cloud.visible = !fat && !f.returning
      beads.cloud.count = rings ? 6 : nutrient === 'fibre' ? 2 : 3
      for (let i = 0; i < beads.cloud.count; i++) {
        const a = i*turn/beads.cloud.count, r = rings ? .136 : .083
        if (rings) {
          const j = [2,1,0,3,4,5][i]
          beads.place(i,.137*(j-2.5),j%2 ? .041:-.041,.025*sin(j*2),1)
        } else beads.place(i,r*cos(a),r*sin(a),i%2 ? .023:-.023,1.23)
      }
      beads.update()
      cargo.position.set(.13+.36*sin(.76*time),.12+.29*sin(1.27*time),.53 + .7*cos(.56*time))
      cargo.rotation.set(.28*sin(.48*time),.57*cos(.74*time),time*.3)
      tracer.copy(cargo.position)
      if (rings) tracer.add(v3(-.0685,-.041,.025*sin(4)).applyQuaternion(cargo.quaternion))
      carrier.visible = !!f.returning
      if (f.returning) {
        const inside = ramp(.08,.96,age) * (1-ramp(2,2.92,age))
        carrier.position.copy(tracer)
        carrier.position.x += -1.92*(1-ramp(.04,1,age)) + 2.42*ramp(2,3.7,age)
        carrier.position.z -= .78*(1-inside)
        carrier.rotation.set(1.21+.25*sin(.85*age), .26*age, -.21+.19*sin(age))
        carrier.scale.setScalar(1.04)
        membrane.opacity = .97-.54*inside
      }
      for (let i = 0; i < 56; i++) {
        const t = loop(i/56+.081*course), z = 6.2-18*t
        const a = i*2.37+.12*sin(time+i), r = .65+1.37*(1+sin(2*i))
        const s = (fat ? .064 : .028)*ramp(0,.11,t)
        others.place(i,cx(z)+r*cos(a),cy(z)+r*sin(a),z,s)
      }
      others.update()
    },
    marker(out) { out.copy(tracer); return true },
  }
}
