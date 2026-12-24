// Build a self-contained copy directly from the site's world and assets.
import {buildMedia} from './toy-media.mjs'
import {build} from 'vite'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const shell=fileURLToPath(new URL('.',import.meta.url))
const site=process.cwd()
if(!process.argv[2])throw Error('Pass a folder with music.m4a and mark.png')
const base=resolve(process.argv[2])
const scope=resolve(site,'src/components/experiences/scoped-world')
const source=resolve(site,'src/components/experiences/worlds/tiangong')
const out=resolve(site,'.local/tiangong-toy')
mkdirSync(out,{recursive:true})
const dir=join(mkdtempSync(join(out,'build-')),'toy')
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,12)
const adapter=await buildMedia({site,shell,source,dir,digest,base})
const platform=join(shell,'toy.js')
const result=await build({root:shell,configFile:false,publicDir:false,base:'./',plugins:[adapter.plugin],build:{
 write:false,target:'es2022',emptyOutDir:false,minify:'esbuild',chunkSizeWarningLimit:2800,assetsInlineLimit:1500000,
 lib:{entry:resolve(shell,'bootstrap.js'),name:'TiangongMuseum',formats:['iife'],fileName:()=> 'app.js'}
},resolve:{alias:{'@tg':source,'@scope':scope,'@platform':platform}}})
const output=(Array.isArray(result)?result[0]:result).output
const js=output.find(o=>o.type==='chunk').code
const script='station.'+digest(js)+'.js'
writeFileSync(join(dir,script),js)
const head=readFileSync(join(shell,'template.html'),'utf8')
writeFileSync(join(dir,'index.html'),head.replace('<!--BOOT-->','<script defer src="'+script+'"></script>').replace('<!--PLATFORM-->',adapter.head))
if(output.length!==1||js.includes('/assets/tiangong/'))throw Error('Unexpected external asset in the Toy bundle')
adapter.finish(script)
console.log('Package',resolve(dir,'../tiangong-toy.zip'))
