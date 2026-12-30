import { add, FABRIC, Geometry, GROUND, STRIDE, mix, mul, POLE, random, ROCK, tau, unit, type RGB, type V } from './geometry'

// Foot (x, z), rise and lean (x, z). The snow shader uses the same layout.
export const POSTS: [number, number, number, number, number][] = [
  [3.29, -7.81, 3.3, -.229, .17],
  [-5.36, -11.6, 1.42, .18, -.03],
  [8.65, 2.18, 3.27, -.18, -.28],
  [5.63, 6.2, 2.33, -.16, .14],
  [-7.03, -1.8, 3.45, .244, -.38],
  [-5.48, 7.65, 3.04, .147, -.179],
]
export const LINES = [
  [0, 1, 1.27, 21, .86],
  [0, 2, 1.87, 23, .95],
  [2, 3, 1.04, 14, .91],
  [1, 4, 1.03, 19, 1.14],
  [5, 3, 1.38, 23, .881],
]

// Weathered cloth on sagging ropes. The free ends have a row of independent
// cut points. Their displacement is evaluated in world space before lensing.
export function pennants(g: Geometry) {
  const rng = random(311)
  const colors: RGB[] = [[.84,.16,.077],[.938,.649,.17],[.96,.923,.78],[.12,.314,.44],[.743,.128,.074]]
  const stick: RGB = [.3,.213,.166], hemp: RGB = [.369,.292,.219]
  const rope = (a: V,b: V,drop: number,count: number,scale: number) => {
    const along = (f: number) => add(mix(a,b,f),[0,-4*drop*f*(1-f),0])
    const order = Math.floor(rng(0,5))
    const knots = Array.from({ length: count+1 },(_,i)=>along(i/count))
    g.tube(knots,knots.map(()=>.011*scale),hemp,POLE,5)
    for(let i=0;i<count;i++) {
      const f = (i+rng(.05,.18))/count, width = rng(.62,.879)/count
      const tint = mul(colors[(i+order)%colors.length],rng(.84,1.08))
      const rows=9, cols=7, length=rng(.291,.529)*scale, phase=rng()
      if (i%13===7) continue
      for(let j=0;j<=cols;j++) {
        const u=j/cols, p=along(f+u*width)
        const rag = rng(.93,1)
        for(let k=0;k<=rows;k++) {
          const v=k/rows, bottom=k===rows?rag:1
          const point = add(p,[.051*v,-length*v*bottom, .196*scale*v])
          const h = g.vertex(point,[0,0,1],tint,FABRIC+phase*.91,u,v)
          if(j && k) g.quad(h-rows-2,h-rows-1,h,h-1)
        }
      }
    }
  }
  function slab(center: V, size: number, snow: boolean) {
    // Angular pieces of scree, tilted with respect to their neighbours.
    // The snow lip follows the top of the same broken outline.
    const sides = Math.floor(rng(6, 10)), angle = rng(0,tau)
    const narrow = rng(.57,.87), height = size*rng(.23,.48)
    const tilt = rng(-.32,.32), dip = rng(-.24,.24)
    const rock = mul([.258,.226,.223],rng(.54,1.57))
    const corners = Array.from({ length: sides }, (_,i) => {
      const phi = i*tau/sides + rng(-.15,.15)
      const x = Math.sin(phi)*rng(.78,1.18), z = Math.cos(phi)*narrow*rng(.71,1.26)
      return [Math.cos(angle)*x+Math.sin(angle)*z, Math.cos(angle)*z-Math.sin(angle)*x, rng(.78,1.05)]
    })
    let prev = -1
    const ring = (t: number, scale: number, ny: number, cap = false) => {
      const start = g.vertices.length / STRIDE
      for (let i=0;i<sides;i++) {
        const [x,z,rise] = corners[i]
        const u = x * scale, v = z * scale
        const y = height*(t*rise+tilt*u+dip*v)
        const p = add(center, [u*size,y,v*size])
        const n = unit([x,ny,z])
        const color = cap ? [.87,.91,.963] as RGB : mul(rock,.79+.19*rise+.046*t)
        g.vertex(p,n,color,ROCK)
        if (prev>=0) {
          const j=(i+1)%sides
          g.quad(prev+i,prev+j,start+j,start+i)
        }
      }
      prev=start
    }
    ring(-1.29,.69,-2)
    ring(-.57,1.03,-.26)
    ring(.61,.99,.246)
    ring(.921,.83,1.13)
    if (snow) {
      ring(.766,.856,.64,true)
      ring(1.17,.804,1.36,true)
      ring(1.43,.57,3.14,true)
    }
    ring(snow?1.63:1.09,.021,7,snow)
    for(let i=1;i<sides-1;i++) g.indices.push(prev,prev+i,prev+i+1)
  }

  function post(x: number,z: number,rise: number,dx: number,dz: number): V {
    const foot: V=[x,GROUND,z], top=add(foot,[dx,rise,dz])
    const r=.034
    const path = Array.from({length: 20},(_,j) => mix(foot,top,j/19))
    g.tube(path,path.map((_,j) => r*(1.44-.6*j/19)),stick,POLE,10,.06)
    for(let i=0;i<7;i++) {
      const f=.944-i*.007
      g.tube([mix(foot,top,f),mix(foot,top,f+.005)],[.048,.048],i%2?hemp:stick,POLE,10)
    }
    for(let i=0;i<41;i++) {
      const phi = i*2.397+rng(-.32,.32), dist = .12+Math.sqrt(i/41)*rng(.54,1.)
      const size = rng(.147,.359)*(1-.557*dist)
      const y = .29*(1.-Math.min(dist,1))**2.74 - .027*dist
      slab(add(foot,[Math.sin(phi)*dist,y,Math.cos(phi)*dist]),size,rng()>.44)
    }
    return mix(foot,top,.942)
  }
  const tops = POSTS.map(args => post(...args))
  const bands: number[] = []
  for (const [u,v,drop,count,scale] of LINES) {
    const start = g.vertices.length
    rope(tops[u],tops[v],drop,count,scale)
    // Only the cloth can move. Bound its projected shadow on the ground
    // before flutter, then include the maximum gust and mip-filter support.
    let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity
    for (let j = start; j < g.vertices.length; j += STRIDE) {
      if (g.vertices[j + 9] < FABRIC) continue
      const h = Math.max(0, g.vertices[j + 1] - GROUND)
      const x = g.vertices[j] + h * 9 / 5.3, z = g.vertices[j + 2] - h * .7 / 5.3
      left = Math.min(left,x)
      bottom = Math.min(bottom,z)
      right = Math.max(right,x)
      top = Math.max(top,z)
    }
    // flutter moves the projected x by −0.10..0.71 m and z by ±0.20 m.
    // The widest sample uses level 3 (eight 24/1024 m texels) plus jitter.
    bands.push(left-.44,bottom-.54,right+1.05,top+.54)
  }
  return new Float32Array(bands)
}
