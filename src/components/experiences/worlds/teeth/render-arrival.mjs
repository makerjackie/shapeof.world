// Bake the exact first pose with a transparent background. Keep this small
// enough to ship alongside the world before its 3D texture has been built.
// From the repository root: node src/components/experiences/worlds/teeth/render-arrival.mjs
import { createRequire } from 'node:module'
import { writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const folder = fileURLToPath(new URL('.', import.meta.url))
const { build } = createRequire(import.meta.resolve('vite'))('esbuild')
const source = `
import * as T from 'three'
import { aim,frame,position } from './camera'
import { arrive,NEUTRAL } from './model'
import { makeVolume } from './anatomy'
import { shellGeometry } from './surface'
import { tissueUniforms,tissueMaterial } from './tissues'

window.firstPose=()=>{
 const width=640,height=956
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(width,height,false)
 renderer.setClearColor(0,0)
 const camera=new T.PerspectiveCamera(27,1,.18,1010)
 const layout={px:width/2,py:height/2,width,height,safeWidth:width,safeHeight:height}
 const eye=frame(aim(arrive('whole'),0,false),layout,NEUTRAL)
 position(camera,eye,layout)
 const data=makeVolume()
 const u=tissueUniforms(data)
 const mesh=new T.Mesh(shellGeometry(data,0),tissueMaterial(u,'skin'))
 const scene=new T.Scene()
 scene.add(mesh)
 renderer.render(scene,camera)
 const canvas=renderer.domElement
 const probe=document.createElement('canvas')
 probe.width=width
 probe.height=height
 const ctx=probe.getContext('2d')
 ctx.drawImage(canvas,0,0)
 const pixels=ctx.getImageData(0,0,width,height).data
 let covered=0
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   if(!pixels[4*(y*width+x)+3])continue
   if(x<2||x>=width-2||y<2||y>=height-2)throw Error('The tooth touches the frame')
   covered++
 }
 if(covered<width*height*.24)throw Error('Empty opening frame')
 return canvas.toDataURL('image/png').split(',')[1]
}`
const result = await build({
  stdin: { contents: source, resolveDir: folder, loader: 'ts' },
  format: 'iife',
  bundle: true,
  write: false,
  alias: { '~': resolve('src') },
  minify: true,
})
const browser = await chromium.launch({ channel: process.platform === 'darwin' ? 'chrome' : undefined })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: result.outputFiles[0].text })
  const png = Buffer.from(await page.evaluate(() => window.firstPose()), 'base64')
  const image = execFileSync(
    'cwebp',
    ['-quiet', '-q', '89', '-alpha_q', '98', '-sharp_yuv', '-m', '6', '-metadata', 'none', '-o', '-', '--', '-'],
    { input: png },
  )
  if (image.length < 4000 || image.length > 60000) throw Error('Check the WebP render: ' + image.length + ' bytes')
  await writeFile(resolve(folder, 'arrival.webp'), image)
  console.log('Opening image', image.length, 'bytes')
} finally {
  await browser.close()
}
