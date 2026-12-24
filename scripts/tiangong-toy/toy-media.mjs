import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { sourceNotes } from './source-notes.mjs'

const head=`<link rel="icon" href="media/mark.png">
<style>
:root{--toy-top:env(safe-area-inset-top,0px);--toy-right:env(safe-area-inset-right,0px);--toy-bottom:env(safe-area-inset-bottom,0px);--toy-left:env(safe-area-inset-left,0px)}
html[data-toy-container]{--toy-top:0px;--toy-right:0px;--toy-bottom:0px;--toy-left:0px}
@media (max-width:600px) and (min-height:550px) and (orientation:portrait){html[data-toy-container]{--toy-top:88px}}
#station{inset:var(--toy-top) var(--toy-right) var(--toy-bottom) var(--toy-left)}
</style>`
export async function buildMedia({site,shell,source,dir,digest,base}) {
 const app=file=>import(pathToFileURL(join(source,file)))
 const {album}=await app('album.js')
 const {mediaPath}=await app('media.js')
 const register=await app('record.js')
 const {license,sources}=register
 const offline=sourceNotes(register,await app('rack-guide.js'))
 const pathOf=name=>join(site,'public',mediaPath(name))
 const written=new Set(['index.html'])
 const path=name=>{written.add(name);return join(dir,name)}
 const copy=(file,name)=>copyFileSync(file,path('media/'+name))
 mkdirSync(join(dir,'media'),{recursive:true})
 const names={}
 const group=(label,files)=>{
  const data={}
  for(const name of files){
   const asset=pathOf(name)
   let bytes=readFileSync(asset)
   const gz=bytes[0]===31&&bytes[1]===139
   if(name.endsWith('.uv.gz')&&gz)bytes=gunzipSync(bytes)
   data[name]=bytes.toString('base64')
  }
  const part='document.currentScript.payload='+JSON.stringify(data)+';'
  const file=label+'.'+digest(part)+'.js'
  for(const name of files)names[name]=file
  writeFileSync(path('media/'+file),part)
 }
 group('orbit',['earth.webp','clouds.webp','orbital.webp'])
 group('mission',['coast.webp','canary.webp'])
 for(let i=0;i<7;i++)group('room'+i,['room'+i+'.uv.gz','room'+i+'.webp'])
 for(let i=0;i<4;i++)for(const size of ['look','detail'])group(size+i,[size+i+'.webp'])
 for(const [id] of album)copy(pathOf(id+'.webp'),id+'.webp')
 for(const filename of ['mark.png','music.m4a'])copy(join(base,filename),filename)
 copy(join(site,'node_modules/three/LICENSE'),'Three-LICENSE.txt')
 copy(join(site,'LICENSE'),'AGPL.txt')
 const credits=[
  '天宫漫游 · 中国空间站　世界的形状',
  '世界的形状根据公开资料制作的互动科普模型。',
  '舱外展示神舟十六号撤离后的组合体。舱内综合历次任务影像，视角、位置、照明和装载均为示意。',
  '配乐《两圈之后》由世界的形状使用 Suno 生成。默认静音。',
  '程序源代码（AGPL-3.0-only） https://github.com/makerjackie/shapeof.world',
  'Three.js 使用 MIT 许可证，见 media/Three-LICENSE.txt。原创内容与第三方资料分别遵循各自许可。',
  '影像经缩放或转码。对照点与文字标注为本项目添加。央视课堂录像与官方全景原图仅供查阅。',
  '全景照片依据为中国载人航天工程办公室公布的神舟十六号乘组拍摄的空间站组合体全景照片。',
  ...sources.flatMap(([name,items])=>['',name,...items.map(([title,url,cc])=>title+(cc?' '+url+' '+cc+' '+license[cc]:url.includes('doi.org/')?' DOI '+new URL(url).pathname.slice(1):''))]),
  ''
 ]
 writeFileSync(path('CREDITS.txt'),credits.join('\n'))
 const plugin={
  name:'tiangong-embedded-media',enforce:'pre',
  resolveId(id,importer){
   if(id==='./media.js'&&importer===join(source,'host.js'))return join(shell,'media-toy.js')
   if(id==='./source-links.js'&&importer?.startsWith(source+'/'))return join(shell,'source-links.js')
   if(id==='virtual:station-media'||id==='virtual:station-notes')return '\0'+id
  },
  load(id){
   if(id===join(source,'record.js'))return offline.register
   if(id===join(source,'rack-guide.js'))return offline.racks
   if(id==='\0virtual:station-notes')return 'export default '+offline.notes
   if(id==='\0virtual:station-media')return 'export default '+JSON.stringify(names)
  },
  transform(code,id){
   if(id===join(source,'styles/stage.css')+'?raw')return code.replaceAll(/env\(safe-area-inset-bottom[^)]*\)/g,'0px')
  }
 }
 function finish(script){
  written.add(script)
  const fileList=Array.from(written).sort()
  const zip=resolve(dir,'../tiangong-toy.zip')
  const result=spawnSync('python3',['-c',`
import os, pathlib, zipfile, json, sys
root=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
names=json.load(sys.stdin)
assert 'index.html' in names and (root/'index.html').stat().st_size<1000000
with zipfile.ZipFile(out.with_suffix('.part'),'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
 for key in names:
  assert key.isascii() and not key.startswith('.') and '..' not in key
  data=(root/key).read_bytes()
  assert len(data)>0
  f=zipfile.ZipInfo(key,date_time=(2026,1,1,0,0,0))
  f.external_attr=0o100644<<16
  archive.writestr(f,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
with zipfile.ZipFile(out.with_suffix('.part')) as archive:
 assert archive.namelist()==names and archive.testzip() is None
assert out.with_suffix('.part').stat().st_size<50000000, 'ZIP exceeds 50 MB'
os.replace(out.with_suffix('.part'),out)
`,dir,zip],{input:JSON.stringify(fileList),encoding:'utf8'})
  if(result.status!==0)throw Error(result.stderr||result.error?.message||'zip failed')
  const bytes=readFileSync(zip)
  const sha256=b=>createHash('sha256').update(b).digest('hex')
  const files=Object.fromEntries(fileList.map(k=>[k,sha256(readFileSync(join(dir,k)))]))
  const report={bytes:bytes.length,sha256:sha256(bytes),script,files}
  writeFileSync(zip+'.json',JSON.stringify(report,null,2)+'\n')
  console.log('Toy',fileList.length,bytes.length,report.sha256)
 }
 return {head,plugin,finish}
}
