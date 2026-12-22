import { CHINA_ASSET_HOST } from '~/lib/asset-host'

/** Set by the page for an hour when the copy could not be reached. */
const OPT_OUT = 'sow.assets=origin'

/**
 * Visitors in mainland China load /assets/ from the copy there.
 * `?assets=cn` and `?assets=origin` force either side for testing. A local
 * server or preview uses its own files: the copy only has what is published.
 */
export function usesChinaAssets(request: Request, live = true): boolean {
  const forced = new URL(request.url).searchParams.get('assets')
  if (forced === 'cn' || forced === 'origin') return forced === 'cn'
  if (!live || request.headers.get('cookie')?.includes(OPT_OUT)) return false
  return (request as { cf?: { country?: string } }).cf?.country === 'CN'
}

/**
 * Runs before anything else on the page. A picture that fails is fetched from
 * shapeof.world instead. A script or style that fails reloads the page once,
 * since a dropped connection is common; the second time within a minute, or when
 * the copy sends nothing for eight seconds, the page reloads without the copy.
 */
const START = `<script>(function(h){
globalThis.__assets=h;var left=false
function again(){if(left)return;var k="sow.assets.retry",t=0;try{t=+sessionStorage.getItem(k);sessionStorage.setItem(k,Date.now())}catch(e){t=Date.now()}
if(Date.now()-t<6e4)leave();else{left=true;location.reload()}}
function leave(){if(left)return;left=true;document.cookie="${OPT_OUT};path=/;max-age=3600;samesite=lax";var u=new URL(location.href);u.searchParams.delete("assets");location.replace(u.href)}
addEventListener("error",function(e){var t=e.target,u=t&&t.tagName&&(t.currentSrc||t.src||t.href);if(typeof u!=="string"||u.indexOf(h)!==0)return
if(t.tagName==="IMG"){var p=t.parentNode;if(p&&p.tagName==="PICTURE")p.querySelectorAll("source").forEach(function(s){s.srcset=s.srcset.split(h).join("")})
if(t.srcset)t.srcset=t.srcset.split(h).join("");t.src=t.src.split(h).join("")}
else if(t.tagName==="SCRIPT"||t.tagName==="LINK"&&t.rel!=="preload")again()},true)
addEventListener("vite:preloadError",again)
setTimeout(function(){if(!performance.getEntriesByType("resource").some(function(r){return r.name.indexOf(h)===0&&r.responseEnd>0}))leave()},8000)
})(${JSON.stringify(CHINA_ASSET_HOST)})</script>`

const PATH = /(["'(=,;\s])\/assets\//gu
/** The start of a path or of `<head>` that the next chunk may complete. */
const UNFINISHED = /(?:["'(=,;\s]\/?a?s?s?e?t?s?|<h?e?a?d?)$/u

/** Points a finished page at the copy: tags, preloads and the data it starts from. */
export function withChinaAssets(response: Response): Response {
  if (!response.body || !response.headers.get('content-type')?.includes('text/html')) return response
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let held = ''
  let started = false
  const point = (text: string) => {
    const pointed = text.replace(PATH, `$1${CHINA_ASSET_HOST}/assets/`)
    if (started || !pointed.includes('<head>')) return pointed
    started = true
    return pointed.replace('<head>', () => `<head>${START}`)
  }
  const body = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      const text = point(held + decoder.decode(chunk, { stream: true }))
      const end = text.search(UNFINISHED)
      held = end < 0 ? '' : text.slice(end)
      controller.enqueue(encoder.encode(end < 0 ? text : text.slice(0, end)))
    },
    flush(controller) { controller.enqueue(encoder.encode(point(held + decoder.decode()))) },
  }))
  const headers = new Headers(response.headers)
  headers.delete('content-length')
  return new Response(body, { status: response.status, statusText: response.statusText, headers })
}
