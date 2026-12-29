import * as T from 'three'
import { pigment, type Lens, type Vec } from './lens'
import { clamp, ramp } from './model'
import { field, glow, group, join, loop, mix, part, random, relief, sheet, soft, specks, tube, turn, v3 } from './tissue'

const { sin, cos, PI, abs, pow } = Math
const crown = .8, base = -1.64
// One finger, including its rounded tip. The long axis has a slight helical drift.
function axis(v: number) {
  const cap = Math.max(0,(v-crown)/(1-crown)) * PI/2
  const y = base + 3.5*Math.min(v,crown) + .50*sin(cap)
  return [ .105*sin(v*4.28) - .04 + .1*v, y, .078*sin(v*5.95), cap ] as const
}
function surface(p: T.Vector3, a: number, v: number, d = 0) {
  const [x,y,z,cap] = axis(v)
  const grooves = .014*cos(a*7+v*6) + .012*sin(3*a-v*13) + .027*cos(2*a+v*2)
  const radius = (.473 + .19*Math.exp(-v*6) + .044*sin(4*v) + grooves + d) * Math.max(.0005,cos(cap))
  return p.set(x + 1.08*radius*sin(a), y + d*sin(cap), z+radius*cos(a))
}
const width = 1.454
function exposed(geo: T.BufferGeometry, nx: number, ny: number) {
  // Pack each longitudinal ribbon contiguously. Opening the section is just a
  // shrinking index range, leaving the cells on the far wall undisturbed.
  const tri: number[] = []
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const k = i + j*(nx+1)
    tri.push(k,k+1,k+nx+1,k+1,k+nx+2,k+nx+1)
  }
  geo.setIndex(tri)
  return (amount: number) => {
    const side = Math.round(nx*amount*width/turn)
    geo.setDrawRange(side*ny*6, (nx-2*side)*ny*6)
    return side*turn/nx
  }
}

function lining(hero: T.Group, detail: T.DataTexture) {
  const nx = 160, ny = 136
  const skin = sheet(nx,ny,(u,v,p,c) => {
    const ridges = pow(cos((u*32 + .28*sin(v*19))*PI),8)
    const bands = pow(cos((v*33 + .13*sin(u*turn*7))*PI),8)
    surface(p, u*turn, v, .011 - .009*ridges - .006*bands)
    c.setRGB(1,.89+.08*v,.75+.2*v)
    c.multiplyScalar((.59+.40*v) * (1 - .14*ridges - .09*bands))
  })
  const inner = sheet(80,44,(u,v,p,c) => {
    surface(p, u*turn, v, -.11)
    c.setRGB(.83,.37,.32).multiplyScalar(.72+.28*v)
  })
  const skinMat = soft('#ffb381',{side:T.DoubleSide,vertexColors:true,bumpMap:detail,bumpScale:.052,roughness:.5})
  part(hero,skin,skinMat,'villus')
  part(hero,inner,soft('#cc7362',{side:T.DoubleSide,vertexColors:true,bumpMap:detail,bumpScale:.04}),'villus')
  const outerRange = exposed(skin,nx,ny), innerRange = exposed(inner,80,44)
  const epithelial = group(hero,'epithelium')
  const edge = field(epithelial,new T.SphereGeometry(1,12,10),soft('#fcb686',{roughness:.51}),74)
  const nuclei = field(epithelial,new T.SphereGeometry(1,9,7),soft('#96566b',{roughness:.48}),74)
  const rnd = random(23)
  for (let i = 0; i < 74; i++) {
    const value = .8 + .2*rnd()
    edge.cloud.setColorAt(i,new T.Color(1,value,value*.94))
  }
  // Tiny brush strokes are instances oriented along the actual surface normal.
  const count = 6300, brush = field(hero,new T.CylinderGeometry(.0025,.004,1,4,1,true),soft('#ffcf97',{roughness:.63}),count,'brush')
  const pos = v3(), up = v3(0,1,0), direction = v3(), o = new T.Object3D()
  for (let i = 0; i < count; i++) {
    const a = PI + (i%2 ? -1:1)*PI*i/count
    const v = rnd()*.942
    surface(pos,a,v,.012)
    direction.copy(surface(direction,a+.016,v,.075)).sub(pos).normalize()
    o.quaternion.setFromUnitVectors(up,direction)
    o.scale.set(1,.024+rnd()*.01,1)
    o.position.copy(pos).addScaledVector(direction,.007)
    o.updateMatrix()
    brush.cloud.setMatrixAt(i,o.matrix)
  }
  brush.update()
  let last = -1
  return (cut: number) => {
    const a = outerRange(cut)
    if (a === last) return
    innerRange(cut)
    last = a
    brush.cloud.count = Math.floor(count*(1 - a/PI))
    epithelial.visible = a > .01
    if (!epithelial.visible) return
    for (let i = 0; i < 74; i++) {
      const sign = i%2 ? 1 : -1, angle = a*sign
      const t = (Math.floor(i/2)+.5)/37
      surface(pos,angle,t,-.048)
      direction.copy(surface(direction,angle,t,.1)).sub(pos).normalize()
      o.position.copy(pos)
      o.quaternion.setFromUnitVectors(up,direction)
      o.scale.set(.051,.083,.052)
      o.updateMatrix()
      edge.cloud.setMatrixAt(i,o.matrix)
      // Slender nuclei near the basal side of the exposed epithelial strip.
      o.position.addScaledVector(direction,-.026)
      o.position.z += .041
      o.scale.set(.017,.028,.015)
      o.updateMatrix()
      nuclei.cloud.setMatrixAt(i,o.matrix)
    }
    edge.update()
    nuclei.update()
  }
}

function vessels(hero: T.Group, texture: T.DataTexture) {
  const branches = group(hero,'capillary'), rnd = random(42)
  const colorA = new T.Color('#cf3e39'), colorB = new T.Color('#81547b')
  function along(a: number,v: number,depth: number): Vec {
    return surface(v3(),a,v,depth).toArray()
  }
  const flow = new T.CatmullRomCurve3([
    [-.36,-1.87,.23] as Vec,
    ...Array.from({length:18},(_,i) => along(-1.01+.21*sin(i*.79),i/18*.82,-.17)),
    along(-.93,.89,-.155), along(-.15,.944,-.17), along(.8,.905,-.155),
    ...Array.from({length:18},(_,i) => along(.98+.19*cos(i*.71),(17-i)/17*.825,-.17)),
    [.34,-1.93,.26] as Vec,
  ].map(a => v3(...a)))
  const g = new T.TubeGeometry(flow,180,.051,12)
  const colors: number[] = []
  for (let i = 0; i < g.getAttribute('position').count; i++) {
    const t = g.getAttribute('uv').getX(i)
    const c = colorA.clone().lerp(colorB,ramp(.3,.66,t))
    colors.push(c.r,c.g,c.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  part(branches,g,soft('#ffffff',{vertexColors:true,bumpMap:texture,bumpScale:.019,roughness:.32}))
  // The arteriole breaks into looping capillaries directly below the epithelium.
  const loops: T.BufferGeometry[] = []
  for (let i = 0; i < 12; i++) {
    const start = .039 + i*.066
    const pts: Vec[] = []
    for (let j = 0; j <= 17; j++) {
      const s = j/17, a = -1.05-s*(turn-2.1) + .051*sin(11*s+1.8*i)
      pts.push(along(a,start+.043*sin(s*PI)+.025*sin(10*s+5*i)*sin(PI*s),-.157))
    }
    loops.push(tube(pts,.014+rnd()*.006,34,6))
    if (i%2 === 0) {
      for (const sign of [-1,1]) {
        const a = sign*(.83+rnd()*.18)
        loops.push(tube([along(a,start,-.171),along(.58*a,start+.046,-.176),
          along(.55*a,start+.082,-.152),along(a,start+.12,-.17)],.014,16,6))
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const pts: Vec[] = []
    for (let j = 0; j <= 19; j++) {
      const v = j/19*.894
      pts.push(along(1.38+.51*i+.2*sin(v*17+i),v,-.163))
    }
    loops.push(tube(pts,.012+rnd()*.006,48,6))
  }
  part(branches,join(loops),soft('#db5b60',{roughness:.4}))

  const lymph = group(hero,'lacteal')
  const duct = sheet(44,60, (u,v,p,c) => {
    const t = v*.87
    const [x,y,z] = axis(t), a = u*turn
    const r = (.118+.014*sin(v*16)+.006*cos(a*3-v*7))*Math.sqrt(Math.max(.001,1-((Math.max(0,v-.949))/.051)**2))
    p.set(x+r*sin(a),y-.06,z+.039+r*cos(a))
    c.setRGB(.69+.16*sin(10*v),.95,.89)
  })
  part(lymph,duct,soft('#7fdcc1',{vertexColors:true,transparent:true,opacity:.69,roughness:.23,depthWrite:false,bumpMap:texture,bumpScale:.026}))
  const tributaries: T.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) {
    const side = i%2 ? 1 : -1, v = .15+i*.092
    const [x,y,z] = axis(v)
    tributaries.push(tube([[x+.095*side,y,z+.05],[x+.148*side,y+.046,z+.04],
      [x+.181*side,y+.172,z-.026],[x+.245*side,y+.229,z-.04]],.018,12,6))
  }
  part(lymph,join(tributaries),soft('#68bba4',{roughness:.35}))
  const cells = field(branches,new T.SphereGeometry(1,10,6),soft('#f47856',{emissive:'#721615'}),26)
  const globules = field(lymph,new T.SphereGeometry(1,10,6),soft('#fff2b7',{emissive:'#98682c'}),20)
  const p = v3()
  return (t: number, fat: boolean) => {
    for (let i = 0; i < 26; i++) {
      flow.getPointAt(loop(i/26+t*.102),p)
      cells.place(i,p.x,p.y,p.z+.036,.024,.03,.013,i+t,.6*sin(i),.12)
    }
    for (let i = 0; i < 20; i++) {
      const u = loop(i/20-t*.124)*.793
      const [x,y,z] = axis(u)
      globules.place(i,x+.044*sin(i+t),y,z+.088+.03*cos(i*5),fat ? .031 : .017)
    }
    cells.update()
    globules.update()
  }
}

function folds(root: T.Group, detail: T.DataTexture) {
  const baseSheet = sheet(104,66,(u,v,p,c) => {
    const x = (u-.5)*18, z = 5-v*17
    const crest = .18*sin(3*x+.52*z)+.12*cos(z*3+x*.48)
    const mound = Math.exp(-.46*(x*x+z*z))
    p.set(x,base+.046 + .68*crest + .29*mound + .034*sin(x*7+z*6),z)
    c.setScalar(.22 + .24*crest + .14*Math.exp(-.15*(x*x+z*z)))
  },false)
  part(root,baseSheet,soft('#b65e5f',{vertexColors:true,bumpMap:detail,bumpScale:.13,side:T.DoubleSide}),'villus')
  const copies = sheet(32,38,(u,v,p,c) => {
    surface(p,turn*u,v,.012*sin(turn*6*u+23*v)+.028*sin(turn*3*u-4*v))
    const r = (.3+.66*v) * (1+.07*sin(24*v+18*u))
    c.setRGB(r,r*.8,r*.75)
    p.y -= base
  })
  // One normal for the whole pole, or every fingertip ends in a point.
  const facing = copies.getAttribute('normal')
  for (let i = 0; i <= 32; i++) facing.setXYZ(38*33+i,0,1,0)
  // Clusters of neighbouring absorptive cells, with gently undulating edges.
  // Fine creases run across the finger, as they do on a living villus.
  const dim = 192, cells = new Uint8Array(dim*dim*4)
  const jitter = random(779)
  const seeds = Array.from({length:16*16}, () => [jitter()*.67,jitter()*.67,.6+jitter()*.33])
  const knots = Array.from({length:81}, () => [.12+jitter()*.76,.12+jitter()*.76])
  for (let j=0;j<dim;j++) for (let i=0;i<dim;i++) {
    const x=i*16/dim, y=j*16/dim
    let min = 100, second = 100, value = 0
    for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
      const X=Math.floor(x)+dx, Y=Math.floor(y)+dy, seed=seeds[((Y+16)%16)*16+(X+16)%16]
      const r = (x-X-seed[0])**2+(y-Y-seed[1])**2
      if (r<min) { second=min;min=r;value=seed[2] }
      else if (r<second) second=r
    }
    const fold=.5+.5*sin(turn*(3*j/dim+.16*sin(turn*i/dim)+.07*sin(turn*(2*i/dim+j/dim))))
    // The capillary mesh lies right under the cells and shows through them.
    let near = 100, next = 100
    const X=i*9/dim, Y=j*9/dim
    for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
      const a=Math.floor(X)+dx, b=Math.floor(Y)+dy, seed=knots[((b+9)%9)*9+(a+9)%9]
      const r=Math.hypot(X-a-seed[0],Y-b-seed[1])
      if (r<near) { next=near;near=r } else if (r<next) next=r
    }
    const vein=1-ramp(.02,.34,next-near)
    const h=(.86+.14*ramp(0,.31,second-min))*(1-.07*min)*(.8+.2*value)*(.94+.06*fold)
    cells.set([Math.round(248*h*(1-.03*vein)),Math.round(226*h*(1-.23*vein)),Math.round(219*h*(1-.19*vein)),255],4*(j*dim+i))
  }
  const pores = new T.DataTexture(cells,dim,dim)
  pores.wrapS=pores.wrapT=T.RepeatWrapping
  pores.repeat.set(3,4)
  pores.generateMipmaps=true
  pores.minFilter=T.LinearMipmapLinearFilter
  pores.magFilter=T.LinearFilter
  pores.needsUpdate=true
  const flesh = soft('#fbb3a4',{vertexColors:true,map:pores,bumpMap:pores,bumpScale:.02,roughness:.62})
  const warm = flesh.onBeforeCompile, time = { value:0 }
  flesh.onBeforeCompile = (s,renderer) => {
    warm.call(flesh,s,renderer)
    s.uniforms.villusTime = time
    s.vertexShader = 'uniform float villusTime;\n' + s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float offset = .89*instanceMatrix[3].x + .68*instanceMatrix[3].z;
      float wave = sin(villusTime * 1.22 + offset);
      float tip = smoothstep(.0, 3.24, position.y);
      transformed.x += tip * (.088*wave + .032*sin(villusTime*.53+offset*1.7));
      transformed.y += tip * .052*cos(1.42*villusTime+.6*offset);
      transformed.z += tip * .064*cos(1.08*villusTime+offset);
    `)
  }
  const forest = field(root,copies,flesh,98,'villus')
  const rnd = random(123), color = new T.Color()
  let count = 0
  for (let j = -1; j <= 7; j++) for (let i = -5; i <= 5; i++) {
    const x = (i + (j%2)*.46)*1.32 + .27*(rnd()-.5), z = -j*1.15+.27*(rnd()-.5)
    if ((j === 0 && !i) || (j === -1 && abs(x)<2.5)) continue
    const b = .72+.35*rnd()
    const tall = j === 0 ? .65+rnd()*.24 : .57+.55*rnd()
    forest.place(count,x,base-.17,z,b,tall,b,(rnd()-.5)*.28,rnd()*turn,(rnd()-.5)*.22)
    const haze = .74 / (1+.5*Math.max(0,j))
    forest.cloud.setColorAt(count++,color.setRGB(haze,haze*(.83+.21*rnd()),haze*(1+.14*j)))
  }
  forest.cloud.count = count
  forest.update()
  return (t: number) => { time.value=t; forest.cloud.position.y=.019*sin(1.07*t) }
}

export function makeVillus(): Lens {
  const root = new T.Group(), cradle = group(root), hero = group(cradle)
  const grain = relief(1240,5,7)
  cradle.position.y = base
  hero.position.y = -base
  const open = lining(hero,grain)
  const flow = vessels(hero,grain), forest = folds(root,grain)
  const bits = specks(root,5,150,'#ffd4b3',.4,.1)
  const streams = {
    capillary: [[-.57,2.25,.43],[-.21,1.97,.20],[-.04,1.72,.04],[.065,1.47,.10],[.293,1.23,.135],
      [.363,.887,.14],[.272,.52,.16],[.356,.13,.13],[.421,-.28,.126],[.28,-.80,.19],[.34,-1.39,.23],[.49,-1.78,.29]],
    lymph: [[-.57,2.25,.43],[-.21,1.97,.20],[-.04,1.72,.04],[.025,1.48,.09],[.03,1.26,.12],
      [.089,.82,.05],[.139,.32,.122],[.096,-.189,.126],[.10,-.87,.15],[.02,-1.23,.129],[-.06,-1.72,.106]],
    pass: [[-1.9,1.8,.18],[-1.1,1.91,.27],[-.25,2.02,.49],[.62,1.65,.57],[.92,.8,.76],[1.3,.2,1.09],[2.3,-.5,1.28]],
  } satisfies Record<string,Vec[]>
  const path = (pts: Vec[]) => new T.CatmullRomCurve3(pts.map(p => v3(...p)))
  const capillary = path(streams.capillary), lacteal = path(streams.lymph), pass = path(streams.pass)
  const mat = soft('#ffffff',{roughness:.31,emissiveIntensity:.54})
  const cargo = field(hero,new T.IcosahedronGeometry(1,1),mat,17,'cargo')
  const beacon = glow(hero,'#ffd477',.55,1.18)
  const under = new T.PointLight('#ffcc8a',.86,2.8,1.5)
  under.position.set(-.18,1.36,.59)
  hero.add(under)
  const p = v3()
  let show = true, phase = 0
  return {
    root, mist: {color:'#381728',near:6.65,far:11.1}, shot: () => ({ eye:[.63,.6,5.95],look:[.05,.29,0],dive:[-.02,1.5,.2] }),
    frame(f) {
      const t = f.time, age = f.age, fat = f.nutrient === 'fat', fibre = f.nutrient === 'fibre'
      const swing = sin(1.54*t)*.5+.5
      cradle.rotation.z = -.031 + .042*sin(t*1.21)
      cradle.scale.y = .974+.026*swing
      cradle.scale.x = 1.02-.02*swing
      forest(t)
      bits.rotation.y = t*.022
      open(f.cut)
      flow(t, fat)
      const lane = fibre ? pass : fat ? lacteal : capillary
      mat.color.set(pigment[f.nutrient])
      mat.emissive.copy(mat.color)
      beacon.material.color.copy(mat.color)
      const at = phase = loop(age/5.7+.026)
      for (let i = 0; i < 17; i++) {
        const u = loop(at+i/17)
        lane.getPointAt(u,p)
        const shade = ramp(0,.065,u)*(1-ramp(.88,1,u))
        const dispersion = i ? (fibre ? .26 : mix(.165,.025,ramp(.06,.36,u))) : 0
        p.x += dispersion*sin(i*4.53+t)
        p.z += dispersion*cos(i+t*.74)
        if (!i) beacon.position.copy(p)
        const r = (i ? .024 : .049) * shade * (fat && u>.31 ? 1.31 : 1)
        cargo.place(i,p.x,p.y,p.z,r,fibre ? r*2.5 : r,r,0,i+t,i+.58*t)
      }
      cargo.update()
      show = at>.012 && at<.986 && (fibre || at<.23 || f.cut>.42 || !!f.tracing)
      beacon.visible = show
    },
    marker(out, tangent) {
      hero.updateWorldMatrix(true,false)
      out.copy(beacon.position).applyMatrix4(hero.matrixWorld)
      if (tangent) capillary.getTangentAt(phase,tangent).transformDirection(hero.matrixWorld)
      return show
    },
  }
}
