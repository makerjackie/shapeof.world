// Painted lacquer panels, laid out between the individual hangers.
// Original hooked crosses and borders after the structure of the beam
// panels. Run node scripts/bianzhong/lacquer.mjs.
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { RACK, SEATS } from '../../src/components/experiences/worlds/bianzhong/layout.ts'

const sharp=createRequire(import.meta.resolve('vite'))('sharp')
const art=resolve(import.meta.dirname,'../../src/components/experiences/worlds/bianzhong/art')
const orange='#bb3c13', red='#942105', black='#3b140c', ochre='#e3a04b'
const rows=[
  [RACK.middle,false],[RACK.middle,true],[RACK.bass,false],[RACK.bass,true],
]
function repeat(n,f) {return Array.from({length:n},(_,i)=>f(i)).join('')}
const rect=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`
const transform=(str,content)=>`<g transform="${str}">${content}</g>`
const corners=repeat(4,i=>transform(`rotate(${i*90},50,50)`,
  `<path d="M32 5H16Q5 5 5 16V33Q6 43 16 40Q23 37 16 31L12 33" fill="none" stroke="${ochre}" stroke-width="4"/>`))
const fork=repeat(4,i=>transform(`rotate(${i*90},50,50)`,
  `<path d="M46 50L46 18L35 15L29 4H71L65 15L54 18V50Z" fill="${ochre}"/><path d="M9 32V9H30L23 23Z" fill="${ochre}"/>`))
const hooked=corners+repeat(4,i=>transform(`rotate(${i*90+45},50,50)`,
  `<path d="M46 51L47 16L38 6L50 -1L62 6L53 16L54 51Z" fill="${ochre}"/>`))
const curl=`<path d="M2 100V14Q2 2 12 2H37Q47 2 47 14V28Q47 36 36 36H25V23H32" fill="none" stroke="${ochre}" stroke-width="5"/>`

const strip=6720, high=208
function panel(x0,x1,i){
  const w=x1-x0, band=Math.min(w*.125,29), border=10
  const left=band*1.36+border, inner=w-2*left, count=Math.max(2,Math.round(inner/48))
  return transform(`translate(${x0} 0)`,
    rect(1,0,w-2,high,black)+rect(band*.14,0,band,high,i%3?red:orange)
    +rect(w-band*1.14,0,band,high,i%3?red:orange)
    +rect(left-4,0,1.65,high,ochre)+rect(w-left+2,0,1.65,high,ochre)
    +repeat(4,j=>repeat(count,k=>{
      let motif=(k+j+i)%2?fork:hooked
      if(k===0 || k===count-1)motif+=transform(`translate(32 0) scale(.78 .87)`,curl)
      return transform(`translate(${left+k*(inner/count)} ${4+j*50}) scale(${inner/count/105} .48)`,motif)
    })))
}
let pattern=''
rows.forEach(([tier,cross],index)=>{
  const length=cross?RACK.depth-.175:RACK.length
  let bells=SEATS.filter(s=>s.beam===tier && s.cross===cross)
    .map(s=>((cross?RACK.depth-.096-s.at:s.at+length/2)/length)*strip)
    .sort((a,b)=>a-b)
  let d=rect(0,0,strip,high,black)
  bells.forEach((x,i)=>{
    const next=bells[i+1]
    const post=(tier===RACK.bass?.057:.039)*strip/length
    if(next)d+=panel(x+post,next-post,i)
  })
  pattern+=transform(`translate(0 ${index*high})`,d)
})
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${strip}" height="${high*4}" stroke-linejoin="round">${pattern}</svg>`
await sharp(Buffer.from(svg)).resize(2560,320).webp({quality:84,effort:6}).toFile(art+'/lacquer.webp')

