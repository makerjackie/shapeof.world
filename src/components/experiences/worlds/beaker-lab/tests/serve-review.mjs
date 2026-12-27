/** Read-only, time-limited loopback review of one world. No API, source tree,
 * proxy, directory traversal or directory listing. Only validated assets in memory.
 */
import { readFile } from 'node:fs/promises'
import { resolve, join, extname } from 'node:path'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
const [root,stop] = process.argv.slice(2)
const expires = Date.parse(stop)
const ttl = expires-Date.now()
if(!root || !(ttl>0 && ttl<=86400000)) throw Error('Supply review folder and ISO expiry up to 24 hours away')
const dir = resolve(root)
const manifest=JSON.parse(await readFile(join(dir,'review-manifest.json'),'utf8'))
const files=new Map()
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.woff2':'font/woff2','.woff':'font/woff','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png'}
for(const [name,sha] of Object.entries(manifest.assets)){
  if(!/^(?:index\.html|assets\/[a-zA-Z0-9./_-]+)$/.test(name) || name.includes('..') || !types[extname(name)])
    throw Error('Invalid review resource '+name)
  const bytes=await readFile(join(dir,name))
  if(createHash('sha256').update(bytes).digest('hex')!==sha) throw Error('Invalid checksum '+name)
  files.set('/'+name,{bytes,mime:types[extname(name)]})
}
const port=47111
const pages=new Set(['/zh/beaker-lab','/beaker-lab'])
const server = createServer((req,res)=>{
  const deny = code=>{res.writeHead(code,{'Cache-Control':'no-store'});res.end()}
  if(Date.now()>=expires) return deny(410)
  if(req.method!=='GET' && req.method!=='HEAD') return deny(405)
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)) return deny(403)
  const path=req.url.split('?')[0]
  const record=pages.has(path)?files.get('/index.html'):path.startsWith('/assets/')?files.get(path):undefined
  if(!record) return deny(404)
  const headers={
    'Content-Type':record.mime,'Content-Length':record.bytes.length,'Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff',
    'X-Robots-Tag':'noindex, nofollow','Cross-Origin-Resource-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; base-uri 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'",
  }
  res.writeHead(200,headers)
  res.end(req.method==='GET'?record.bytes:undefined)
})
server.listen(port,'127.0.0.1',()=>console.log('READY',new Date().toISOString(),manifest.sha,'until',stop))
const timer=setTimeout(end,ttl)
function end(){
  clearTimeout(timer)
  server.close()
  server.closeAllConnections()
}
for(const signal of ['SIGINT','SIGTERM','SIGHUP']) process.once(signal,end)
