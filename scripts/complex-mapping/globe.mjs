// Re-colour the public-domain Natural Earth II relief for the printed globe.
// See SOURCES.md for the two source files. Only Greenland needs a vector outline.
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const sharp = require(require.resolve('sharp', {
  paths: [process.cwd(), join(process.cwd(), 'node_modules/.pnpm/sharp@0.34.5/node_modules')],
}))
const art = 'src/components/experiences/worlds/complex-mapping/art'
const { features } = JSON.parse(await readFile('out/geo/countries.json', 'utf8'))
const groenland = features.find(f => f.properties.ADM0_A3 === 'GRL').geometry
const rings = groenland.coordinates.flat()
const values = []
for (const ring of rings) {
  values.push(ring.length - 1)
  for (const [x, y] of ring.slice(0, -1)) {
    if (x < -74 || x > -10 || y < 59 || y > 84) throw new Error('Update the projection window')
    values.push(Math.round((x + 74) * 1000), Math.round((84 - y) * 1000))
  }
}
const data = Buffer.alloc(2 * values.length)
values.forEach((n,i) => data.writeUInt16LE(n, i*2))
await writeFile(join(art,'greenland.bin'), data)

const w = 2560, height = w / 2
const rgb = await sharp('out/geo/earth.tif').resize(w).sharpen({ sigma: .75 }).removeAlpha().raw().toBuffer()
const clamp = t => Math.min(1, Math.max(0,t))
const shore = new Uint8Array(w*height)
for (let i=0;i<shore.length;i++) {
  const r=rgb[3*i],g=rgb[3*i+1],b=rgb[3*i+2]
  shore[i]=Math.round(255 * clamp((b-r + b-g-43)/57))
}
// A fine engraved coast, plus a broader watercolour wash in the shallows.
const soften = sigma => sharp(shore,{raw:{width:w,height,channels:1}}).blur(sigma).greyscale().raw().toBuffer()
const fine=await soften(.87), broad=await soften(4)
for (let i=0;i<shore.length;i++) {
  const r=rgb[3*i],g=rgb[3*i+1],b=rgb[3*i+2]
  const shade=(.32*r+.58*g+.1*b)
  const sea=shore[i]/255
  const deep=(shade-142)*.84+(255-broad[i])*.187
  const ocean=[40+deep,86+deep,98+deep*.82]
  const light=(shade-209)*1.13
  const steppe=clamp((g-r+6)*.02)
  const ice=clamp((b-g+15)*.046) * clamp((shade-201)/23)
  const land=[235+light-58*steppe,193+light-17*steppe+ice*20,128+light+13*steppe+ice*53]
  const ink=clamp((fine[i]-45)/107)*(1-sea)*.71
  for (let c=0;c<3;c++) {
    const v=(land[c]*(1-sea)+ocean[c]*sea)*(1-ink)+[46,48,36][c]*ink
    rgb[i*3+c]=Math.max(0,Math.min(255,Math.round(v)))
  }
}
for (let q=88;q>=58;q-=2) {
  const tex=await sharp(rgb,{raw:{width:w,height,channels:3}}).webp({quality:q,effort:5,smartSubsample:true}).toBuffer()
  if(q===58 && tex.length>=295000) throw Error("Map exceeds budget")
  if(tex.length<295000) {
    await writeFile(join(art,'world.webp'),tex)
    console.log('Globe',w,height,q,tex.length,'Greenland',rings.length,data.length)
    break
  }
}
