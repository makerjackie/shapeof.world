/**
 * Build only the beaker and existing shell for local QA. Never written into
 * the site build, app routes, generated site data or a publication directory.
 * Usage from the repo root: node .../tests/review.mjs <new temporary folder>
 */
import { build } from 'vite'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

if (!process.argv[2]) throw Error('Supply a new review output path')
const out = resolve(process.argv[2])
await mkdir(out, {recursive:false})
const src = resolve('src')
const entry = resolve(import.meta.dirname,'beaker-review.tsx')
const sha = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
const source = `
import '~/styles/app.css'
import '~/styles/shell-overrides.css'
import {createRoot} from 'react-dom/client'
import {createRouter, createRootRoute, createRoute, RouterProvider, Outlet} from '@tanstack/react-router'
import {I18nProvider} from '~/i18n'
import {ExperienceI18nProvider} from '~/i18n/experience'
import en from '~/i18n/experience-en/beaker-lab.json'
import {AtlasProvider} from '~/state/atlas'
import {ExperienceShell} from '~/components/ExperienceShell'
import world from '~/data/worlds/catalog/chem-materials/beaker-lab'
import {worldRenderer as Lab} from '~/components/experiences/worlds/beaker-lab'
import {worldPath} from '~/lib/world-urls'

if(world.publication!=='making') throw Error('This preview is for the private beaker only.')
const navigation={displayTotal:0,worldIssues:[],randomWorldIds:[]}
const paths=['zh','en'].map(lang=>worldPath(world.id,lang))
const route=createRootRoute({component:Outlet})
function Bench() {
  return <I18nProvider initialLocale={location.pathname===paths[0]?'zh':'en'}>
    <AtlasProvider><ExperienceShell isPublic={false} world={world} navigation={navigation}>
      {controls=><ExperienceI18nProvider dictionary={en}><Lab controls={controls}/></ExperienceI18nProvider>}
    </ExperienceShell></AtlasProvider>
  </I18nProvider>
}
const routeTree=route.addChildren(paths.map(path=>createRoute({getParentRoute:()=>route,path,component:Bench})))
const router=createRouter({routeTree,defaultPreload:false})
try { sessionStorage.setItem('oneworld.analytics.qa','1') } catch {}
// Navigation beyond this one experience is out of scope for a local review.
// External reference links open only when selected by a reader.
document.addEventListener('click',event=>{
  const a=event.target instanceof Element && event.target.closest('a')
  if(!a || a.download) return
  const url=new URL(a.href,location.href)
  if(url.origin===location.origin && !paths.includes(url.pathname)) {
    event.preventDefault()
    event.stopPropagation()
  }
},true)
const root=createRoot(document.getElementById('app'))
const show=()=>root.render(<RouterProvider router={router}/>)
show()
${process.env.QA_RESOURCE_TEST==='1' ? "window.labMount = visible => visible ? show() : root.render(null)" : ''}
`
const stubs = {
  // No reporting, service worker or intent-based loading of other worlds.
  '~/lib/analytics': 'export function trackEvent() {}',
  '~/lib/world-prefetch': 'export function warmWorldOnIntent() {} export function worldIntentHandlers() {return {}}',
  '~/paraglide/runtime': `import {worldPath} from '~/lib/world-urls'
    export function setLocale(locale) {
      const next=new URL(location.href)
      next.pathname=worldPath('beaker-lab',locale)
      location.assign(next.href)
    }`,
}
const output = await build({
  configFile:false,publicDir:false,logLevel:'warn',
  define:{__WEB_BUILD__:JSON.stringify({channel:'local',commit:sha,version:'review'}),__WORLD_LOAD_BASE__:'""'},
  resolve:{alias:[...Object.keys(stubs).map(find=>({find,replacement:'virtual:beaker-review/'+find})),{find:'~',replacement:src}]},
  plugins:[{
    name:'single-lab-review',
    resolveId(id) {
      if (id===entry || id.startsWith('virtual:beaker-review/')) return id
    },
    load(id) {
      if(id===entry) return source
      if(id.startsWith('virtual:beaker-review/')) return stubs[id.slice('virtual:beaker-review/'.length)]
    },
  }],
  build:{write:false,minify:true,sourcemap:false,cssCodeSplit:false,target:'es2022',
    rolldownOptions:{input:entry,output:{codeSplitting:false,entryFileNames:'assets/beaker-[hash].js'}}},
})
const manifest = {sha,assets:{}}
const file = async(name,content)=>{
  if(!/^(?:index\.html|assets\/[a-zA-Z0-9./_-]+)$/.test(name) || name.includes('..')) throw Error('Refusing unexpected asset '+name)
  const path=join(out,name)
  await mkdir(dirname(path),{recursive:true})
  await writeFile(path,content,{flag:'wx'})
  manifest.assets[name]=createHash('sha256').update(content).digest('hex')
}
let js='',css=''
for (const item of output.output) {
  if(item.type==='chunk') {
    if(!item.isEntry || js) throw Error('The single-lab preview must use one code file')
    const others=Object.keys(item.modules).filter(id=>id.includes('/experiences/worlds/')&&!id.includes('/worlds/beaker-lab/'))
    if(others.length) throw Error('Unexpected world dependencies '+others.join(','))
    js=item.fileName
    console.log('JS bytes',Buffer.byteLength(item.code),'modules',Object.keys(item.modules).length)
    await file(js,item.code)
  } else {
    if(item.fileName.endsWith('.css')) css=item.fileName
    await file(item.fileName,item.source)
  }
}
if (!js || !css) throw Error('Missing review JS or CSS')
for(const name of ['brand/app-icon-56.webp','brand/app-icon-112.webp','posters/beaker-lab.webp',
  'posters/desktop/beaker-lab.webp','posters/mobile/beaker-lab.webp','posters/thumb/beaker-lab.webp',
  'posters/orb/beaker-lab.webp','posters/social/beaker-lab.jpg']) {
  await file('assets/'+name,await readFile('public/assets/'+name))
}
await file('index.html',`<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#050d17">
<link rel="icon" type="image/webp" href="/assets/brand/app-icon-56.webp">
<title>烧杯里下雪了 · Snow in a beaker</title>
<link rel="stylesheet" href="/${css}"><script type="module" src="/${js}"></script>
</head><body><div id="app"></div></body></html>
`)
await writeFile(join(out,'review-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
console.log('Local review',sha,out,Object.keys(manifest.assets).length,'files')
