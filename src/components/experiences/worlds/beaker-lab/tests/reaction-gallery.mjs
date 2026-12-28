/** LOCAL REVIEW ONLY. Write a contact sheet next to an isolated review build.
 * Clicks open the actual simulation. No screenshots are loaded by the world. */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { host, open, shot, report, out, save, close } from './browser.mjs'

const app=process.argv[2]
if(!app || !out) throw Error('Set QA_OUT and pass the local review folder.')
const manifestPath=join(app,'review-manifest.json')
const manifest=JSON.parse(await readFile(manifestPath,'utf8'))
const dir='assets/reactions/'
await mkdir(join(app,dir),{recursive:true})
const put=async (name,bytes)=>{
  await writeFile(join(app,name),bytes,{flag:'wx'})
  manifest.assets[name]=createHash('sha256').update(bytes).digest('hex')
}
const samples=[
 ['lime',8,'石灰水的两次变化','Ca(OH)₂ + CO₂','通气到第 8 份，白色最多。按底部主按钮继续，再看看溶液里的钙去了哪里。','0.080'],
 ['copper',12,'蓝色的絮云','CuSO₄ + NaOH','加了 12 份碱，蓝色沉淀有多少？和下一杯比比。','0.060'],
 ['iron',12,'红褐色的絮团','FeCl₃ + NaOH','同样 12 份碱，三价铁离子比铜离子多用一个氢氧根。','0.040'],
 ['silver',6,'盐水里的白雪','AgNO₃ + NaCl','点开白色沉淀。这一次，有哪些离子进入固体？','0.060'],
 ['neutral',8,'绿色只停一瞬','HCl + NaOH','恰好中和时 pH 为 7。再点一次加料，看蓝色从哪里出现。','7.00'],
 ['plate',7,'铁片上长出铜','Fe + CuSO₄','点进铜膜，拖动时间条，跟着两个电子从铁走向铜离子。','0.070'],
 ['chalk',5,'石头冒泡了','CaCO₃ + HCl','划一下液体。点读数，比较气体在杯内和已逸出的份额。','0.025'],
 ['oxygen',6,'不变的黑颗粒','H₂O₂ · MnO₂','打开物种清单。氧气越来越多，黑色催化剂的量变了吗？','0.030'],
]
const browser=await host(process.env.QA_BROWSER || 'chrome')
const cards=[]
try {
  for (const [i,[id,n,name,formula,tip,expected]] of samples.entries()){
    const packed='rx:'+id+',n:'+n+',age:1.7,hold:1'
    const page=await open(browser,{width:1440,height:900,query:'s='+packed})
    page.setDefaultTimeout(4100)
    await page.waitForTimeout(230)
    const data=await shot(page,id)
    assert.equal(data.step,id)
    assert((await page.locator('.bl-sample').innerText()).includes(expected))
    const mini=page.locator('.bl-mini')
    const shape=await mini.locator('svg').boundingBox()
    assert(shape?.height>50 && shape.width>145,JSON.stringify(shape))
    await mini.click()
    await page.locator('.wk-card').waitFor()
    await page.locator('.wk-card-head button').click()
    await page.waitForTimeout(165)
    const jpeg=await page.screenshot({type:'jpeg',quality:90,clip:{x:648,y:167,width:570,height:602}})
    await put(dir+id+'.jpg',jpeg)
    await page.keyboard.press('m')
    await page.locator('.wk-transport').waitFor()
    await page.locator('.wk-transport input').press('End')
    await page.waitForTimeout(1020)
    await shot(page,id+'-particle')
    await close(page)
    const url='/zh/beaker-lab?qa=1&amp;ghost=0&amp;s='+packed
    const final=id==='lime'?'rx:lime,n:16,age:1.4,b:8,bage:1.2,hold:1':packed+',micro:1,p:0.54'
    cards.push('<article><a class="view" href="'+url+'"><img alt="'+name+'" width="570" height="602" src="/'+dir+id+'.jpg"><span>0'+(i+1)+'</span></a>'+
      '<div><p>'+formula+'</p><h2>'+name+'</h2><section>'+tip+'</section><footer><a href="'+url+'">接着做 ↗</a>'+
      '<a href="/zh/beaker-lab?qa=1&amp;ghost=0&amp;s='+final+'">'+(id==='lime'?'两杯对照':'微观回放')+' →</a></footer></div></article>')
    console.log(id,expected,shape.width,shape.height)
    await save()
  }
} finally {await browser.close();await save()}
assert.equal(report.errors.length+report.reporting.length+report.external.length,0)
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>烧杯里下雪了 · 八组反应</title>
<link rel="icon" href="/assets/brand/app-icon-56.webp"><style>
:root{color-scheme:dark;background:#04111c;font:16px/1.65 system-ui,sans-serif;color:#f3f9f8}
body{max-width:1220px;padding:32px clamp(16px,4vw,62px) 80px;margin:auto}
nav,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px}
nav{padding-bottom:19px;border-bottom:1px solid #245264}nav span{color:#96b6bf}
a{color:#b0f1df;text-decoration:none}a:hover{text-decoration:underline}
h1{font:570 clamp(32px,4.2vw,58px)/1.2 system-ui;margin:44px 0 10px}
header>p{color:#bcd0d7;margin:0 0 34px;max-width:690px}
main{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}
article{display:flex;flex-direction:column;background:#0b1e2b;border:1px solid #183745;border-radius:17px;overflow:hidden}
.view{position:relative;display:block;overflow:hidden}img{display:block;width:100%;height:auto}
.view span{position:absolute;left:12px;top:8px;font:13px monospace;color:#bce2e7}
article>div{padding:13px 18px 20px;display:flex;flex-direction:column;flex:1}
article p{margin:0;color:#98c4d6;font-variant-numeric:tabular-nums;font-size:14px}
h2{font-weight:540;font-size:22px;margin:0 0 6px}
section{color:#c2d1d9;font-size:14px;margin-bottom:17px;flex:1}
footer{border-top:1px solid #27404b;padding-top:14px}aside{color:#849eab;margin-top:27px;font-size:13px}
@media(max-width:990px){main{grid-template-columns:1fr 1fr}}
@media(max-width:570px){main{grid-template-columns:1fr}article{display:grid;grid-template-columns:35% 65%}.view img{height:100%;object-fit:cover}.view span{background:#052132a8;padding:3px 6px;border-radius:5px}article>div{padding:13px}footer{font-size:13px}h2{font-size:19px}}
</style><nav><a href="/zh/beaker-lab?qa=1&amp;ghost=0">← 原实验台</a><span>烧杯里下雪了　/　11</span></nav>
<header><h1>再加一份，会怎样？</h1><p>选一只杯子进入实时实验。点杯底读数看方程和曲线，点杯里的光点看粒子变化。按 Z 撤回，按 M 切换镜头。</p></header>
<main>${cards.join('')}</main><aside>本地教学演示 · 图中为可重现的暂停样品。除中和的理想 pH 外，这八组按反应式计算理论量。<br>
<a href="/assets/beaker-evidence.html?qa=1">查看主实验的同机位对比和声音样本 →</a></aside></html>`
await put('assets/beaker-reactions.html',html)
await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n')
