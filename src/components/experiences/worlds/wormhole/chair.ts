import { add, CANE, Geometry, GROUND, mix, mul, random, sub, type RGB, type V } from './geometry'

export const SEAT: [number,number] = [-2.87,-2.28]
const angle = 1.064, c = Math.cos(angle), s = Math.sin(angle)
const cane: RGB = [.91,.63,.325], rattan: RGB = [.481,.279,.115]

export function chairPoint(x: number, y: number, z: number): V {
  return [SEAT[0]+c*x+s*z, GROUND+y, SEAT[1]+c*z-s*x]
}

export function bambooChair(g: Geometry) {
  const rng = random(72)
  const pt = (v: V) => chairPoint(...v)
  const rod = (a: V, b: V, r: number, tint = cane, sides = 10) => {
    g.tube([pt(a),pt(b)],[r,r],mul(tint,rng(.87,1.07)),CANE,sides)
  }
  const bent = (path: V[], r: number, f=1) => {
    g.tube(path.map(pt),path.map(() => r),mul(cane,f),CANE,14)
  }
  function stem(a: V, b: V, r: number, knots: number[], f=1) {
    const tint = mul(cane,f*rng(.87,1.04))
    const d = Math.hypot(...sub(a,b))
    const section = [[0,.88],[r*.14,1]]
    for (const knot of knots) {
      for (const [offset,k] of [[-.025,.97],[-.005,1.04],[-.002,1.12],[.002,1.11],[.007,1.01]]) {
        section.push([knot*d+offset,k])
      }
    }
    section.push([d-r*.14,1],[d,.9])
    g.tube(section.map(([y])=>pt(mix(a,b,y/d))),section.map(([,k])=>k*r),tint,CANE,16)
    for (const knot of knots) rod(mix(a,b,knot+.002/d),mix(a,b,knot+.004/d),r*1.112,mul(rattan,.92))
  }
  function binding(a: V, b: V, r: number, at: number) {
    const length = Math.hypot(...sub(a,b))
    for (let k=-2;k<=2;k++) {
      const t = at+.0043*k/length
      rod(mix(a,b,t),mix(a,b,t+.0038/length),r*1.095,mul(rattan,k===0?1.43:1),12)
    }
  }

  for (const sign of [-1,1]) {
    const x = .278*sign
    for (const z of [-.224,.224]) {
      const a: V = [x*1.105,.003,z*1.16], b: V = [x,.649,z*.99]
      stem(a,b,.027,[.153,.511,.834])
      binding(a,b,.027,.582)
      binding(a,b,.027,.24)
    }
    const backA: V = [x,.383,-.214], backB: V = [x*1.047,1.087,-.344]
    stem(backA,backB,.026,[.20,.58,.875],.93)
    binding(backA,backB,.026,.932)
    stem([x,.412,-.286],[x,.412,.286],.026,[.144,.758],1.03)
    stem([x*1.07,.139,-.256],[x*1.07,.139,.256],.017,[.238,.783],.89)
    rod([x*1.07,.178,-.251],[x*1.07,.178,.251],.009,rattan)
    bent([[x,.633,-.274],[x,.643,-.175],[x,.653,.104],[x,.648,.261],[x,.64,.293],[x,.627,.301]],.0265,1.09)
    for (const z of [-.17,-.11,-.05,.01,.07,.13]) {
      rod([x,.418,z],[x,.638,z+.027],.008,mul(cane,.83))
    }
    rod([x,.588,-.231],[x,.588,.231],.009,rattan)
    rod([x,.43,.242],[x,.328,.148],.013)
    rod([x,.399,-.028],[x,.207,-.239],.012)
    rod([x,.399,-.028],[x,.207,.239],.012)
    stem([-.313,.403,sign*.224],[.313,.403,sign*.224],.026,[.215,.662],.91)
    stem([-.301,.145,sign*.243],[.301,.145,sign*.243],.015,[.329,.752],.84)
    rod([-.304,.185,sign*.243],[.304,.185,sign*.243],.009)
    for (const u of [-.36,.36]) binding([x,.412,-.286],[x,.412,.286],.026,.5+u)
  }
  // A low, gently sagging woven seat. The transverse reeds run underneath.
  for (let j=0;j<32;j++) {
    const x=(j-15.5)*.0165
    bent([[x,.438,-.225],[x,.427,-.16],[x,.423,.04],[x,.43,.193],[x,.437,.23]],.0082,rng(.84,1.12))
    if (j%2===0) rod([-.252,.413,x*.82],[.252,.413,x*.82],.008,rattan)
  }
  // Bowed back, narrow splats and a double crest rail.
  for (let j=-7;j<=7;j++) {
    const x=j*.0331, bow=.049*(1-(j/8)**2)
    bent([[x,.439,-.227],[x,.542,-.246-bow*.44],[x,.742,-.271-bow],[x,.897,-.303-bow],
      [x,.98,-.33-bow*.66]],.0101,rng(.85,1.06))
  }
  for (const h of [.481,.553,.908,.998,1.048]) {
    const z=-.224-(h-.44)*.177
    const path: V[] = []
    for(let i=-5;i<=5;i++) path.push([i*.064,h+.017*(i/5)**2,z-.034*(1-(i/5)**2)])
    bent(path,h>1?.029:.016,h>.96?1.14:.86)
  }
}
