// shoot([{pos, idx, color, opacity}], [{from, at, tall, wide, only}], 'out.png'): plain orthographic pictures of meshes, side by side.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const REPO = new URL('../../..', import.meta.url).pathname, { chromium } = createRequire(REPO + '/package.json')('playwright')
export async function shoot(list, views, out, H = 900, back = process.env.BACK ?? '#dfe6ea') {
  const head = [], data = []; let at = 0
  for (const m of list) { head.push({ v: at, vn: m.pos.length, i: at + m.pos.length * 4, in: m.idx.length, color: m.color ?? '#ccc', opacity: m.opacity ?? 1, tag: m.tag }); data.push(Buffer.from(m.pos.buffer, m.pos.byteOffset, m.pos.byteLength), Buffer.from(m.idx.buffer, m.idx.byteOffset, m.idx.byteLength)); at += m.pos.length * 4 + m.idx.length * 4 }
  const bin = Buffer.concat(data), b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const W = views.map(v => Math.round(H * v.wide / v.tall)), p = await b.newPage({ viewport: { width: W.reduce((a, x) => a + x, 0), height: H } })
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('CON', m.text()))
  await p.route('http://x.test/**', r => { const u = r.request().url(); if (u.endsWith('data.bin')) return r.fulfill({ body: bin }); if (/three\.(module|core)\.js$/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: readFileSync(REPO + '/node_modules/three/build/' + u.split('/').pop()) })
    return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0;background:#dfe6ea"><script type="module">
import * as T from './three.module.js'
const head=${JSON.stringify(head)},views=${JSON.stringify(views)},W=${JSON.stringify(W)},H=${H}
const buf=await (await fetch('data.bin')).arrayBuffer(), g=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});g.setSize(${W.reduce((a, x) => a + x, 0)},H);g.localClippingEnabled=true;document.body.append(g.domElement);g.setClearColor('${back}');g.autoClear=false;g.clear()
const s=new T.Scene();s.add(new T.HemisphereLight('#fff','#8a8078',2.2));const d=new T.DirectionalLight('#fff',2);s.add(d)
const ms=head.map(h=>{const q=new T.BufferGeometry();q.setAttribute('position',new T.BufferAttribute(new Float32Array(buf,h.v,h.vn),3));q.setIndex(new T.BufferAttribute(new Uint32Array(buf,h.i,h.in),1));q.computeVertexNormals();const m=new T.Mesh(q,new T.MeshStandardMaterial({color:h.color,roughness:.6,side:T.DoubleSide,transparent:h.opacity<1,opacity:h.opacity,depthWrite:h.opacity===1}));m.userData.tag=h.tag;s.add(m);return m})
let x=0;views.forEach((v,k)=>{const f=new T.Vector3(...v.from).normalize(),a=new T.Vector3(...v.at),c=new T.OrthographicCamera(-v.wide/2,v.wide/2,v.tall/2,-v.tall/2,.001,40);c.position.copy(a).addScaledVector(f,10);if(Math.abs(f.y)>.9)c.up.set(0,0,-1);c.lookAt(a);c.updateMatrixWorld();d.position.copy(f).add(new T.Vector3(.4,.8,.3).applyQuaternion(c.quaternion));
ms.forEach(m=>{m.visible=!v.only||v.only.includes(m.userData.tag);m.material.clippingPlanes=v.cut?[new T.Plane(new T.Vector3(...v.cut.slice(0,3)),v.cut[3])]:[]})
g.setViewport(x,0,W[k],H);g.setScissor(x,0,W[k],H);g.setScissorTest(true);g.render(s,c);x+=W[k]});document.title='done'
</script>` }) })
  await p.goto('http://x.test/'); await p.waitForFunction(() => document.title === 'done', null, { timeout: 90000 }); await p.screenshot({ path: out }); await b.close()
}
