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
  '.woff2':'font/woff2','.woff':'font/woff','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png','.wav':'audio/wav'}
for(const [name,sha] of Object.entries(manifest.assets)){
  if(!/^(?:index\.html|assets\/[a-zA-Z0-9./_-]+)$/.test(name) || name.includes('..') || !types[extname(name)])
    throw Error('Invalid review resource '+name)
  const bytes=await readFile(join(dir,name))
  if(createHash('sha256').update(bytes).digest('hex')!==sha) throw Error('Invalid checksum '+name)
  if(name.endsWith('.wav') && (!/^assets\/evidence\/[a-z0-9-]+\.wav$/.test(name) ||
      bytes.length>10e6 || bytes.toString('ascii',0,4)!=='RIFF' || bytes.toString('ascii',8,12)!=='WAVE'))
    throw Error('Invalid listening copy '+name)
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
  // Only the optional QA gallery can load recordings. The live world
  // keeps its original CSP and creates all sounds in Web Audio.
  if(path==='/assets/beaker-evidence.html') headers['Content-Security-Policy'] += "; media-src 'self'"
  if(record.mime==='audio/wav'){
    headers['Accept-Ranges']='bytes'
    const range=req.headers.range
    if(range){
      const n=record.bytes.length, parts=/^bytes=(\d*)-(\d*)$/.exec(range)
      const from=parts?.[1]?Number(parts[1]):Math.max(0,n-Number(parts?.[2] || 0))
      const to=parts?.[1] && parts[2]?Math.min(n-1,Number(parts[2])):n-1
      if(!parts || !(from<=to && to<n)){
        res.writeHead(416,{'Content-Range':'bytes */'+n,'Cache-Control':'no-store'})
        res.end()
        return
      }
      res.writeHead(206,{...headers,'Content-Length':to-from+1,'Content-Range':'bytes '+from+'-'+to+'/'+n})
      res.end(req.method==='GET'?record.bytes.subarray(from,to+1):undefined)
      return
    }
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
