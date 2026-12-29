// Build the comparison relief. Usage: node scripts/deep-dive/everest.mjs [local Skadi tile directory]
// SRTM courtesy of the U.S. Geological Survey, via AWS Terrain Tiles. See SOURCES.md.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { EVEREST } from '../../src/components/experiences/worlds/deep-dive/model.ts'

const cache = process.argv[2]
async function tile(lat) {
  const name = 'N'+lat+'E086.hgt.gz'
  if (cache) return gunzipSync(readFileSync(join(cache,name)))
  const url = 'https://s3.amazonaws.com/elevation-tiles-prod/skadi/N'+lat+'/'+name
  const response = await fetch(url)
  if (!response.ok) throw new Error(url+' '+response.status)
  return gunzipSync(Buffer.from(await response.arrayBuffer()))
}
const low = await tile(27), high = await tile(28)
function sample(i,j) {
  const a = 3332+i, b=40-j
  return (b<0 ? high:low).readInt16BE(2*((b<0 ? b+3600:b)*3601+a))
}
const peak = sample(0,0)
if (peak!==8748) throw new Error('unexpected tile peak '+peak)
const { hypot,min,max,round,sin,cos,exp } = Math
const size=257, centre=size>>1, step=54
const heights = new Float32Array(size*size)
const xStep=27.33, yStep=30.78
for(let j=0;j<size;j++) {
  for(let i=0;i<size;i++) {
    const x=(i-centre)*step,y=(j-centre)*step
    const r=hypot(x,y)
    // A 1 arc-second grid does not resolve the surveyed snow cap.
    // Match the highest sample, tapering the adjustment within the summit.
    const measured = sample(round(x/xStep),round(y/yStep))+(EVEREST-peak)*exp(-((r/212)**2))
    // Hypsometric illustration. The Himalayan massif does not begin at
    // sea level. Continue the outlying ridges down to a zero datum.
    const a = Math.atan2(y,x)
    // Outside the real summit, extend the ridges into a schematic apron.
    // Vary their runout with azimuth instead of ending on a circular cone.
    const bent = a+.041*sin(r*.0022+a*4)+.016*cos(.0044*r+a*8)
    const ridge = .36*cos(5*bent+.64) + .28*sin(9*bent)+.14*sin(16*bent+1.1)
      +.19*cos(23*bent)+.108*sin(34*bent)+.062*cos(57*bent)
    const w=min(1,max(0,(r-2110)/4780))
    const shoulder = (1-(1-w)**1.64)
    const height = min(measured,measured*(1-shoulder)+w*(1-w)*(2600*ridge+373*sin(.013*r+13*bent)))
    heights[i+j*size] = min(EVEREST,max(0,height))
  }
}
function horizon(i,j,dx,dy,distance) {
  const centreH=heights[j*size+i]
  let slope = -.18
  for(let stepN=1;stepN<distance;stepN=stepN*1.085+1) {
    const x=round(i+stepN*dx),y=round(j+stepN*dy)
    if(x<0||x>=size||y<0||y>=size) break
    const rise = heights[y*size+x]-centreH
    slope=max(slope,rise/(step*stepN))
  }
  return slope
}
// Linear elevation in metres, diffuse sky visibility and a directional
// shadow from the ridges. The two visibility fields fit in a single byte.
const count=size*size, data=Buffer.alloc(count*4)
for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
  const k=i+j*size, altitude=heights[k]
  if(altitude<=0) continue
  let open=0
  for(let a=0;a<12;a++){
    const t=a*Math.PI/6
    open += Math.exp(-1.45*max(0,horizon(i,j,cos(t),sin(t),37)))
  }
  const forward=horizon(i,j,-.998,.063,165)
  data.writeUInt16LE(round(altitude),k*4)
  data[4*k+2]=round(63*open/12)
  data[4*k+3]=round(31*min(1,max(0,(.44-forward)*9.7)))
}
await MeshoptEncoder.ready
const header=Buffer.alloc(4)
header.writeUInt16LE(size)
header.writeUInt16LE(step,2)
const packed=MeshoptEncoder.encodeVertexBufferLevel(data,count,4,3)
const out = new URL('../../src/components/experiences/worlds/deep-dive/art/',import.meta.url)
mkdirSync(out,{recursive:true})
const bytes=gzipSync(Buffer.concat([header,packed]),{level:9})
writeFileSync(new URL('everest.bin',out),bytes)
console.log({size,step,peak,metres:EVEREST,bytes:bytes.length})
