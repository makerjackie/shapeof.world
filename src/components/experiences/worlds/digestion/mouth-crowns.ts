import * as T from 'three'
import { field, group, join, mix, part, random, relief, sheet, soft, turn, v3 } from './tissue'

const { sin, cos, abs, exp, pow, max, min, sqrt, PI } = Math
const bell = (x: number) => exp(-x * x)
const lift = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
const arch = (x: number) => .075 + .07 * x - .113 * x * x
type Cusp = [x: number, z: number, height: number, width: number]

/** Frontal x is mesial to distal. +z faces the cheek. Crown forms follow the
 * cusp patterns of adult teeth, not scans of an individual (PMC8375929). */
function peaks(i: number, upper: boolean): Cusp[] {
  if (!i) return [[-.055, .24, .207, .713], [.02, -.46, .077, .46]]
  if (i <= 2) return [[-.06,.49,.182,.567], [.04,-.48,upper ? .175 : .116,.49]]
  if (i === 3 && !upper) return [
    [-.57,.49,.187,.383], [.07,.57,.16,.354], [.635,.386,.139,.339],
    [-.453,-.503,.198,.433], [.434,-.505,.19,.43],
  ]
  if (upper) return [
    [-.499,.491,.181,.468], [.427,.417,.148,.426],
    [-.355,-.548,.204,.493], [.583,-.382,i === 3 ? .151 : .112,.365],
    ...i === 3 ? [[-.565,-.836,.064,.228] as Cusp] : [],
  ]
  return [[-.469,.532,.189,.448], [.452,.493,.166,.417],
    [-.453,-.521,.204,.423], [.434,-.498,.179,.43]]
}

// Around the crown, from buried cervical base to central fossa. The broadest
// diameter is lower on the cheek side. Narrow fissures sit between the cusps.
function crown(i: number, upper: boolean) {
  const profile = new T.CatmullRomCurve3([
    [.001,-1.056], [.59,-.982], [.728,-.75], [.862,-.589], [.972,-.425],
    [1,-.332], [.978,-.22], [.886,-.153], [.674,-.139], [.395,-.143], [.001,-.15],
  ].map(([r,h]) => v3(r,h,0)), false, 'catmullrom',.44).getPoints(52)
  const tips = peaks(i,upper), broad = i > 2, first = i === 3 && !upper
  const enamel = new T.Color('#fcf2d9'), side = new T.Color('#dbb892')
  const cusp = new T.Color('#d7ecf1')
  const corners = upper && broad ? 3.05 : broad ? 3.4 : 2.4
  // Every horizontal ring shares the same azimuths and cusp profile.
  const columns = broad ? 92 : 68
  const rays = Array.from({ length:columns+1 }, (_,k) => {
    const a = turn*(k/columns), s = sin(a), c = cos(a)
    return { a, s, c, divisor:pow(pow(abs(s), corners) + pow(abs(c), corners), 1/corners),
      striation:.011*cos(6*a+i) + .0049*cos(13*a-i) }
  })
  return sheet(columns, 52, (u, v, p, color) => {
    const {a,s,c,divisor,striation} = rays[Math.round(u*columns)]
    const ring = profile[Math.round(v*52)]
    const radius = ring.x / divisor
    let x = s*radius, z = c*radius
    const buccal = lift((z - .04)*2.55), top = lift((v-.35)*2.50)
    const seam = first ? bell((x+.237+.085*z)/.067) + bell((x-.389+.042*z)/.073)
      : bell((x+.029+.071*sin(z*4+i))/.075)
    const line = broad ? seam*(.48+.52*buccal) : 0
    const groove = broad ? bell((z-.048*sin(5*x+i))/.077) * (.95-.55*x*x)
      : bell(z/.076) * .54
    const hollow = top * (line*.8 + groove)
    const facing = 1 - abs(z)
    const st = striation + .0035*sin(22*a+7*v)
    z *= 1 + st - top*line*.038
    x *= 1 + st + .034*z - .024*x
    let h = 0
    for (const [cx,cz,dy,w] of tips) h += dy * bell((x-cx)/w)*bell((z-cz)/(w*.90))
    const ridge = upper && broad ? .049 * bell((z-x*.96+.04)/.27)*bell(x/.78) : 0
    const y = ring.y + top*(h + ridge - .039*line - .029*groove)
      + (1-top)*.041*(1-x*x)
    if (upper && broad) x -= .105*z
    if (i <= 2) x *= .95 + .036*z
    p.set(x,y,z)
    const ao = 1 - .38*pow(abs(x),5) - .27*hollow - .235*(1-lift((v-.27)*5))
    color.copy(side).lerp(enamel,lift((v-.31)*3.55)).lerp(cusp, lift(h*4.9)*.49)
    color.multiplyScalar(max(.34,ao*(.982+st-.022*facing)))
  })
}

/** Soft stippling and small bifurcating vessels just below the gingival surface. */
function complexion() {
  const rnd = random(510)
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 768
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fffefa'
  ctx.fillRect(0,0,512,768)
  for (let i=0;i<5200;i++) {
    const x = rnd()*512, y = rnd()*768, r = .41+2.37*rnd()
    ctx.fillStyle = i%5 ? 'rgba(172,75,119,.077)' : 'rgba(213,132,54,.092)'
    ctx.beginPath()
    ctx.ellipse(x,y,r,r*.73,0,0,turn)
    ctx.fill()
  }
  ctx.lineCap = 'round'
  function thread(x: number, y: number, a: number, length: number, weight: number, budget: number) {
    for (let i=0; i<8; i++) {
      a += (rnd()-.5)*.73
      const dx = cos(a)*length/8, dy = sin(a)*length/8
      ctx.strokeStyle = 'rgba(124,9,87,.118)'
      ctx.lineWidth = weight*(1-i*.091)
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.quadraticCurveTo(x+dx*.45-dy*.088,y+dy*.45+dx*.088,x+dx,y+dy)
      ctx.stroke()
      x += dx
      y += dy
      if (budget && (i===2 || i===5)) {
        thread(x,y,a+(rnd()-.5)*2.5,length*.48,weight*.59,budget-1)
      }
    }
  }
  for (let i=0;i<32;i++) {
    thread(293+rnd()*94,rnd()*768,PI+(rnd()-.5)*1.15,123+rnd()*126,.95+1.3*rnd(),2)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.offset.x = .5
  return map
}

export function arches(root: T.Group) {
  const teeth = soft('#ffffff', {
    vertexColors: true, roughness: .233, metalness: 0,
    bumpMap: relief(77,2.4,1.1), bumpScale: .003,
  })
  const lining = soft('#ffffff', {
    vertexColors: true, roughness: .382, map: complexion(), bumpMap: relief(39,4.7,7.2), bumpScale: .016,
  })
  const masking = { value: 0 }
  // Recesses between the arches and the local contact beneath the bite.
  for (const material of [teeth, lining]) {
    const initial = material.onBeforeCompile
    material.onBeforeCompile = function (s, renderer) {
      initial.call(this,s,renderer)
      s.uniforms.closed = masking
      s.vertexShader = 'varying vec3 biteP;\n' + s.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n biteP=(modelMatrix*vec4(position,1.)).xyz;')
      s.fragmentShader = 'varying vec3 biteP; uniform float closed;\n' + s.fragmentShader.replace(
        '#include <opaque_fragment>', `
          float side = smoothstep(-.95,.56,biteP.z);
          float at = biteP.y-.47;
          float contact = exp(-1.5*pow(abs(biteP.x-.27),2.0)-5.1*at*at);
          float penumbra = smoothstep(-.10,.71,biteP.z);
          outgoingLight *= mix(.45,1.,side)*(1.-(.29+.35*closed)*contact*(1.-.51*penumbra));
          #include <opaque_fragment>`)
    }
  }
  function jaw(upper: boolean) {
    const carrier = group(root,'tooth')
    const mirror = group(carrier)
    if (upper) mirror.scale.y = -1
    const widths = upper ? [.727,.758,.766,1.028,.962] : [.668,.698,.756,1.083,1.025]
    const intervals: number[] = []
    const crowns: T.BufferGeometry[] = []
    let x = upper ? -1.978 : -2.23
    for (let i = 0; i < widths.length; i++) {
      const width = widths[i]
      if (i) intervals.push(x)
      x += width * .5
      const g = crown(i,upper)
      g.scale(width*.50,[1.13,1.03,.97,1,.953][i],
        [.354,.452,.476,.521,.49][i]+(upper ? .033 : 0))
      g.rotateZ(.026*sin(i*2)-.037*x)
      g.rotateY(-Math.atan(.07-.226*x))
      g.rotateX(upper ? -.066 : -.064)
      g.translate(x,.011*x*x-.007*x-(i === 0 ? .061 : 0),arch(x)+(upper ? .084 : 0))
      crowns.push(g)
      x += width * .5
    }
    part(mirror,join(crowns),teeth)
    const rose = new T.Color('#bf5969'), pale = new T.Color('#f5b9a4')
    const left = upper ? -2.23 : -2.48, right = x+.24
    const gum = sheet(56,164,(u,v,p,color) => {
      const a = u*turn, s = sin(a), c = cos(a), x = mix(left,right,v)
      const edge = min(1, min(v,1-v)*7)
      const taper = sqrt(max(.00001,1-(1-edge)**2))
      let point = 0
      for (const t of intervals) point = max(point,bell((x-t)/.156))
      const m = .008*sin(15*x+5*a)+.008*cos(8*x-3*a)
      const width = (.536+.131*lift(v*1.9)) * (1-.09*point) + m
      const top = max(-s,0)
      const y = -.98 - .033*cos(2*x) + .025*x*x
        - s * (.434 + .034*cos(x*4) + .18*point*top*top + m) * taper
      p.set(x,y,arch(x)+c*width*taper+(upper ? .084 : 0))
      color.copy(rose).lerp(pale,.077+top*.776+m).multiplyScalar(
        (.665 + .23*c + .079*sin(8*x+a) + m)*(1-.26*point*top)*(1-.47*(1-edge)),
      )
    },true)
    part(mirror,gum,lining)
    return carrier
  }
  const upper = jaw(true), lower = jaw(false)
  upper.position.y = .49
  return { lower, masking }
}

export function tongue(root: T.Group) {
  const support = group(root, 'tongue'), rnd = random(350)
  const pale = new T.Color('#ff9a85'), red = new T.Color('#a33d51')
  const surface = (a: number, t: number, p: T.Vector3) => {
    const u = sin(t), ring = pow(max(.000001,cos(t)),.84)
    const x = 2.49*u+.23, z = sin(a)*ring*1.203
    p.set(x, .68*cos(a)*ring-.095*bell(z/.19)+.14*u-.038*sin(x*5+z*2)*ring,z)
  }
  const base = sheet(82,64,(u,v,p,color) => {
    const a = u*turn, t = (v-.5)*PI
    surface(a,t,p)
    color.copy(red).lerp(pale,.28+.28*cos(a)).multiplyScalar(.57-.12*bell(p.z/.2))
  })
  part(support,base,soft('#ffffff',{ vertexColors: true, roughness:.414,
    bumpMap:relief(895,9,7),bumpScale:.031, side:T.DoubleSide }))
  const buds = field(support,new T.SphereGeometry(1,6,4),soft('#d37773',{ roughness:.539 }),1160)
  const p = v3(), shade = new T.Color()
  for (let i=0;i<1160;i++) {
    const a = (rnd()-.28)*1.97, t = (rnd()-.5)*2.65
    surface(a,t,p)
    const thick = rnd() < .074, r = (.008+.012*rnd()) * (thick ? 1.46 : 1)
    buds.place(i,p.x,p.y,p.z,r,.008+r*.6,r*.93,a,0,-.38*t)
    buds.cloud.setColorAt(i,shade.setRGB(.65+rnd()*.23,thick ? .60 : .69,.72))
  }
  buds.update()
  return support
}
