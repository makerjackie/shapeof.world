import { add, BARK, cross, Geometry, GROUND, LEAF, mix, mul, PEEL, random, sub, tau, unit, type RGB, type V } from './geometry'

export const ROOT: [number,number] = [2.91,-2.58]

export function pomegranate(g: Geometry) {
  const rng = random(9614)
  const bark: RGB = [.323,.228,.158]
  const point = (p: V): V => [ROOT[0]+p[0],GROUND+p[1],ROOT[1]+p[2]]
  const perturb = (v: V,f: number): V => add(v,[rng(-f,f),rng(-f,f),rng(-f,f)])

  function leaf(at: V, dir: V, size: number, tone: number, dry=false) {
    const up = dry ? [0,1,0] as V : perturb([0,1,0],.6)
    const side = unit(cross(dir,up))
    const n = unit(cross(side,dir))
    const m = add(at,mul(dir,size*.42))
    const a = add(at,mul(dir,size))
    a[1] -= size * (dry ? 0 : rng(.061,.292))
    const color: RGB = dry ? [rng(.52,.79),rng(.211,.437),.08] : [rng(.12,.28),rng(.279,.44),rng(.052,.146)]
    const tint = mul(color,tone)
    const start = g.vertex(at,n,mul(tint,.74),LEAF)
    const center = g.vertex(add(m,mul(n,size*.026)),n,mul(tint,1.21),LEAF,0,.42)
    const end = g.vertex(a,n,tint,LEAF,0,1)
    for (const sign of [-1,1]) {
      const half = mul(side,sign*rng(.136,.203))
      const across = unit(add(n,mul(half,2.86)))
      const j=g.vertex(add(m,mul(half,size)),across,tint,LEAF,sign,.4)
      const k=g.vertex(add(mix(a,m,.39),mul(half,.63*size)),across,tint,LEAF,sign,.77)
      g.indices.push(start,j,center,center,j,k,k,end,center)
    }
  }

  function fruit(tip: V) {
    const r = rng(.038,.07)
    const p: V = [tip[0],tip[1]-1.37*r,tip[2]]
    g.tube([tip,p],[.0034,.004],bark,BARK,6)
    const color: RGB = [rng(.611,.945),rng(.091,.358),.047]
    g.ellipsoid(p,[r,.98*r,r],color,PEEL,14)
    const base: V = [p[0],p[1]-.94*r,p[2]]
    g.tube([base,add(base,[0,-.127*r,0])],[.145*r,.203*r],mul(color,.64),PEEL,8)
    for (let i=0;i<6;i++) {
      const a = i*tau/6
      const v: V = [.265*r*Math.sin(a),-.291*r,.265*r*Math.cos(a)]
      g.tube([base,add(base,v)],[.088*r,.0003],mul(color,.47),BARK,4)
    }
  }

  function shoot(a: V, towards: V, length: number, radius: number, depth: number, exposure: number) {
    const mid = perturb(add(a,mul(towards,length*.47)),length*.079)
    const tip = add(mid,mul(unit(perturb(towards,.39)),length*.55))
    g.tube([a,mid,tip],[radius,radius*.81,radius*.46],mul(bark,exposure),BARK,depth>0?7:4,.136)
    if (depth>0) {
      for (let i=0;i<3;i++) {
        const v = perturb(towards,.937)
        v[1] = .62*v[1]+rng(-.19,.31)
        shoot(i===0?mid:tip,unit(v),length*rng(.489,.823),radius*.48,depth-1,exposure*rng(.8,1.159))
      }
    } else {
      if (rng()<.061) fruit(tip)
      const phase=rng(0,tau)
      for (let j=0;j<rng(7,12);j++) {
        const f = (j+1)/13
        const center = f<.5?mix(a,mid,f*2):mix(mid,tip,2*f-1)
        const t = phase+2.395*j
        const dir = unit(add(mul(towards,.66),[Math.sin(t),rng(-.63,.51),Math.cos(t)]))
        leaf(center,dir,rng(.081,.17),exposure*rng(.75,1.2))
      }
    }
  }

  // A pomegranate often forks very low. The overhanging old limb and the
  // young upright suckers use different branch lengths and taper rates.
  const limbs: V[][] = [
    [[0,0,0],[-.053,.234,.037],[.047,.564,-.06],[.11,.832,-.05],[.051,1.247,.13],[.16,1.82,.14],[.5,2.36,-.09],[.87,2.84,.11]],
    [[-.022,.21,0],[-.22,.508,-.088],[-.23,.94,-.22],[-.428,1.375,-.24],[-.7,1.53,-.386],[-.951,1.91,-.544],[-1.36,2.12,-.91]],
    [[.098,.92,.022],[.265,1.167,.187],[.317,1.66,.276],[.124,2.01,.423],[.02,2.437,.495],[-.34,2.74,.517],[-.86,3.197,.36]],
    [[.065,1.25,.132],[-.175,1.66,.004],[-.149,2.228,-.202],[-.36,2.537,-.172],[-.841,2.797,-.267],[-1.18,2.88,-.55],[-1.73,3.37,-.42]],
    [[-.228,.89,-.21],[-.073,1.43,-.49],[-.199,1.951,-.71],[.06,2.56,-1.05],[.254,3.12,-1.32]],
    [[-.014,.126,0],[.23,.642,.055],[.46,.823,.147],[.584,1.268,.084],[.982,1.645,.331]],
  ]
  limbs.forEach((path,index) => {
    const pts = path.map(point)
    const r = [.139,.092,.061,.071,.047,.062][index]
    const radii=pts.map((_,i)=>r*(1-.89*i/(pts.length-1))*(i===0?1.26:1))
    g.tube(pts,radii,mul(bark,rng(.78,1.12)),BARK,16,.179)
    for(let i=2;i<pts.length;i++) {
      const p=pts[i]
      if (p[1]<-.165) continue
      for(let j=0;j<2;j++) {
        const dir = unit(perturb(unit(sub(p,pts[i-1])),1.07))
        if (dir[1] < -.24) dir[1]*=.48
        shoot(mix(pts[i-1],p,rng(.5,1)),dir,rng(.32,.59),Math.min(.021,radii[i]*.65),2,rng(.79,1.16))
      }
    }
  })

  for(let i=0;i<9;i++) {
    const t=i*2.41
    const p: V = [Math.sin(t),0,Math.cos(t)]
    g.tube([point([0,.24,0]),point(add([0,.066,0],mul(p,.157))),point(mul(p,rng(.28,.49)))],
      [.084,.079,.016],mul(bark,.81),BARK,10,.15)
  }
  for(let i=0;i<83;i++) {
    const p: V = [rng(-.37,.37),.021,rng(-.32,.32)]
    leaf(point(p),unit([rng(-.75,.75),rng(.41,1),rng(-.75,.75)]),rng(.13,.51),rng(.5,.9))
  }
  for(let i=0;i<132;i++) {
    const x = rng(-4.89,4.84), z=rng(-4.4,4.49)
    if (x*x+z*z<1.79 || rng()>.37 && x<1.08) continue
    const heading=rng(0,tau)
    leaf([x,GROUND+.009,z],[Math.cos(heading),0,Math.sin(heading)],rng(.057,.118),rng(.54,1.15),true)
  }
}
