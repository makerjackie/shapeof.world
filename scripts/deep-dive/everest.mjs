// node scripts/deep-dive/everest.mjs [directory containing the four original .hgt.gz tiles]
// SRTM data courtesy of the U.S. Geological Survey, via AWS Terrain Tiles. See SOURCES.md.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { clamp, ease, EVEREST } from '../../src/components/experiences/worlds/deep-dive/model.ts'
import { INCIDENT, MID, offset, POST_METRES, POSTS, RIGHT, TOWARDS } from '../../src/components/experiences/worlds/deep-dive/relief.ts'

const cache = process.argv[2]
async function tile(lat,lon) {
  const name = 'N'+lat+'E0'+lon+'.hgt.gz'
  if (cache) return gunzipSync(readFileSync(join(cache,name)))
  const url = 'https://s3.amazonaws.com/elevation-tiles-prod/skadi/N'+lat+'/'+name
  const response = await fetch(url)
  if (!response.ok) throw new Error(url+' '+response.status)
  return gunzipSync(Buffer.from(await response.arrayBuffer()))
}
const tiles=[[await tile(27,86),await tile(27,87)],[await tile(28,86),await tile(28,87)]]
function sample(i,j) {
  const col = 3332+i, row=40-j
  const x=col>3600 ? 1 : 0, y=row<0 ? 1 : 0
  const z = tiles[y][x].readInt16BE(2*((row+3600*y)*3601+col-3600*x))
  if (z<=0) throw new Error('Void in DEM')
  return z
}
const peak = sample(0,0)
if (peak!==8748) throw new Error('unexpected tile peak '+peak)
const { hypot,min,max,round,floor,sin,cos,exp,abs } = Math
const mix=(a,b,t)=>a+(b-a)*t
function elevation(x,y) {
  // Bilinear resampling of the original 1" postings. Adjacent HGT tiles
  // share an edge. Only the central, unresolved cap gets a datum correction.
  const u=x/27.33, v=y/30.78, i=floor(u), j=floor(v)
  const a=mix(sample(i,j),sample(i+1,j),u-i)
  const b=mix(sample(i,j+1),sample(i+1,j+1),u-i)
  return mix(a,b,v-j)+(EVEREST-peak)*exp(-(x*x+y*y)/(212*212))
}

// Distances read from the divides in the DEM every 15 degrees from north.
// Follow the North and South cols and the valley below the southwest face.
// Exclude the neighbouring peaks of Changtse, Lhotse and Nuptse. On the
// east the real Kangshung valley is retained down to about 5,400 metres.
const divides=[3340, 3610, 4020, 4360, 4710, 5960, 5940, 5210,
  4220, 3060, 2530, 1690, 2070, 2240, 2460, 2610, 2790, 3470,
  4560, 6030, 4300, 3750, 2910, 2680]
function perimeter(a) {
  const k=a*12/Math.PI+24
  const value=i=>divides[(floor(k)+i)%divides.length]
  const t=k-floor(k), a0=value(0), a1=value(1)
  const d0=(a1-value(-1))*.5, d1=(value(2)-a0)*.5
  return mix(a0,a1,ease(0,1,t))+t*(1-t)*(d0*(1-t)-d1*t)
}

// Fractured spurs below the sampled massif. The folds wander and fork
// towards sea level. Nothing from this extension enters the sampled core.
function hash(x,y) {
  let h=Math.imul(x,7302013)^Math.imul(y,4963111)
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/2147483648-1
}
function noise(x,y) {
  const i=floor(x),j=floor(y),t=ease(i,i+1,x)
  return mix(mix(hash(i,j),hash(i+1,j),t),mix(hash(i,j+1),hash(i+1,j+1),t),ease(j,j+1,y))
}
function flutes(x,y) {
  let sum=0, weight=1
  for(let octave=0;octave<6;octave++) {
    const v=noise(x,y)
    sum+=weight*(.414-abs(v))
    weight*=.53
    const x1=1.88*x-.81*y+9.13
    y=.81*x+1.88*y-2.64
    x=x1
  }
  return sum
}
function height(x,y) {
  const a=Math.atan2(x,y), r=hypot(x,y), limit=perimeter(a)
  const beyond=r-limit, high=elevation(x,y)
  if(beyond<=0) return high
  const atDivide=elevation(limit*x/r,limit*y/r)
  // A hypothetical continuation below the massif. Use the actual structure
  // of the neighbouring valleys, removing their regional elevation trend
  // so neither Lhotse nor Nuptse can obscure Everest from the southwest.
  const broad=(elevation(x-1210,y)+elevation(x+1210,y)
    +elevation(x,y-1210)+elevation(x,y+1210))*.25
  const base=mix(high,atDivide+high-broad,ease(0,3000,beyond))
  const fold=noise(x*.00027+5,y*.00031+6)
  const edge=10220+1400*fold+940*noise(x*.00033,y*.0004)+.19*limit
  const relief=base-atDivide*beyond/max(3900,edge-limit)
  const outer=(edge-r)*.81+(high-broad)*1.08
  const spurs=flutes(x*.00072+fold*.26,y*.00083+fold*.23)
  const slope=mix(relief,outer,.83*ease(500,4790,beyond))+385*spurs*ease(0,980,beyond)
  return max(0,slope)*(1-ease(11000,12300,max(abs(x),abs(y))))
}

const count=POSTS*POSTS, heights=new Float64Array(count)
const axis=Array.from({length:POSTS},(_,k)=>offset(k))
for(let j=0;j<POSTS;j++) for(let i=0;i<POSTS;i++) {
  heights[j*POSTS+i]=height(axis[i],axis[j])
}
if (Math.max(...heights)!==heights[MID*POSTS+MID]) throw new Error('Secondary summit')

const end=axis[POSTS-1]
const inverse=new Float32Array(Math.ceil(end*2)+1)
for(let i=1,k=0;k<inverse.length;k++) {
  while(i<POSTS-1 && axis[i]<k-end) i++
  inverse[k]=i-1+(k-end-axis[i-1])/(axis[i]-axis[i-1])
}
// Lines to the horizon in metres, including the variable grid step.
// A wide soft source above the water grazes the inverted face from the left.
function horizon(i,j,dx,dy,reach) {
  const h=heights[j*POSTS+i], a=axis[i], b=axis[j]
  let slope=-2
  for(let t=max(POST_METRES,(axis[min(i+1,POSTS-1)]-a+axis[min(j+1,POSTS-1)]-b)*.36);t<reach;t=t*1.16+10) {
    const u=inverse[round(end+a+t*dx)], v=inverse[round(end+b+t*dy)]
    if(!(u>=0 && v>=0 && u<POSTS-1 && v<POSTS-1)) break
    const x=floor(u), y=floor(v), k=y*POSTS+x
    const lo=mix(heights[k],heights[k+1],u-x)
    const hi=mix(heights[k+POSTS],heights[k+POSTS+1],u-x)
    slope=max(slope,(mix(lo,hi,v-y)-h)/t)
  }
  return slope
}
// Compare the actual surface to a straight chord spanning each slope.
// A narrow gully holds snow differently from an exposed rib at the same
// grade. Interpolate in metres, not in the variable indices of this grid.
function curvature(i,j,k) {
  const chord=(x,step,d)=>{
    if (x<d || x+d>=POSTS) return 0
    const a=axis[x]-axis[x-d], b=axis[x+d]-axis[x]
    return (heights[k]-heights[k-d*step])/a+(heights[k]-heights[k+d*step])/b
  }
  return .41*(chord(i,1,2)+chord(j,POSTS,2))+.19*(chord(i,1,6)+chord(j,POSTS,6))
}

const data=Buffer.alloc(count*4)
const direction=RIGHT.map((r,i)=>r*INCIDENT[0]+TOWARDS[i]*INCIDENT[2])
for(let j=0;j<POSTS;j++) for(let i=0;i<POSTS;i++) {
  const k=i+j*POSTS, altitude=heights[k]
  if(altitude<=0) continue
  let sky=0
  for(let a=0;a<12;a++){
    const t=a*Math.PI/6
    sky+=exp(-1.67*max(0,horizon(i,j,cos(t),sin(t),1200)))
  }
  const crest=horizon(i,j,...direction,5300)
  data.writeUInt16LE(round(altitude),k*4)
  const rib=round(30*clamp(.5+curvature(i,j,k)))
  const sun=round(7*ease(-.23,.21,INCIDENT[1]-crest))
  data[k*4+2]=round(63*sky/12)
  data[k*4+3]=rib | (sun<<5)
}

await MeshoptEncoder.ready
const header=Buffer.alloc(4)
header.writeUInt16LE(POSTS)
header.writeUInt16LE(POST_METRES,2)
const packed=MeshoptEncoder.encodeVertexBufferLevel(data,count,4,3)
const out = new URL('../../src/components/experiences/worlds/deep-dive/art/',import.meta.url)
mkdirSync(out,{recursive:true})
const bytes=gzipSync(Buffer.concat([header,packed]),{level:9})
writeFileSync(new URL('everest.bin',out),bytes)
console.log({size:POSTS,step:POST_METRES,peak,metres:EVEREST,bytes:bytes.length})
