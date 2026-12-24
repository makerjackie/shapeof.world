import {toast} from '@tg/ui.js'
let root

// Only the Bilibili package opts in. A local copy remains self-contained.
// https://www.bilibili.com/toy/publish/sdk
function applyBounds({safeArea}={}){
 if(!safeArea)return
 const root=document.documentElement,edges=['top','right','bottom','left']
 if(!edges.every(k=>Number.isFinite(safeArea[k])&&safeArea[k]>=0))return
 for(const edge of edges)root.style.setProperty('--toy-'+edge,safeArea[edge]+'px')
 root.setAttribute('data-toy-container','')
}

function albumButton(sdk){
 const link=root.getElementById('save'),feedback=root.getElementById('feedback')
 let saving=false
 link.addEventListener('click',async event=>{
  const image=link.href
  if(!image.startsWith('data:image/jpeg;base64,'))return
  event.preventDefault()
  if(image.length>5*1024*1024){feedback.textContent='照片较大，可长按图片保存。';return}
  if(saving)return
  saving=true
  link.setAttribute('aria-busy','true')
  try{
   // Trigger the native permission prompt only on the visitor's own click.
   await sdk.saveImageToAlbum({base64Data:image,hintMsg:'将你拍下的天宫照片保存到相册'})
   if(link.href===image)feedback.textContent='照片已保存到相册。'
  }catch{
   if(link.href===image)feedback.textContent='照片未保存。可长按图片，或检查相册权限后再试。'
  }finally{
   saving=false
   link.removeAttribute('aria-busy')
  }
 })
}

async function connect(sdk){
 if(!sdk?.isSupport)return
 const supports=async name=>{
  try{return typeof sdk[name]==='function'&&await sdk.isSupport(name)}catch{return false}
 }
 supports('saveImageToAlbum').then(ok=>{if(ok)albumButton(sdk)})
 if(await supports('getContainerState')){
  try{applyBounds(await sdk.getContainerState())}catch{}
 }
 if(await supports('onContainerChange')){
  try{sdk.onContainerChange(applyBounds)}catch{}
 }
}

function connectToy(){
 // Embedded mobile web previews have a top bar even without a native SDK.
 // An actual SDK response overrides the CSS fallback, including zero insets.
 if(self!==top)document.documentElement.setAttribute('data-toy-container','')
 if(window.toy)return connect(window.toy)
 if(location.protocol!=='https:')return
 const script=document.createElement('script')
 script.src='https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'
 script.async=true
 script.onload=()=>connect(window.toy)
 document.head.appendChild(script)
}

const skin=`
#mast{display:flex;justify-content:space-between;align-items:center;left:var(--edge);right:var(--edge);top:clamp(10px,2cqh,24px);height:43px;z-index:4}
#mast button{pointer-events:auto}
#sourceNote{width:min(390px,92cqw);user-select:text}
#sourceNote button,#sourceNote time,#references p.original{color:var(--accent)}
#sourceNote button{font-size:14px;min-height:32px}
#sourceNote article{padding:20px;line-height:1.65}
#sourceNote h3{font-size:17px;margin:0}
#sourceNote p{color:#bfccda;font-size:14px;margin:9px 0 0}
#sourceNote article div{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px;padding:8px 0;border-bottom:1px solid var(--rule)}
#sourceNote article div:first-of-type{margin-top:10px}
#sourceNote time{font-variant-numeric:tabular-nums}
a[role=button]:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
#brand{font-size:17px;font-weight:650;letter-spacing:.085em;text-align:left;text-shadow:0 1px 12px #000b}
#brand img{border-radius:50%;box-shadow:0 0 0 1px #d6ebff30,0 0 22px #001d4133}
#brand small{display:block;font-size:8px;font-weight:500;letter-spacing:.13em;color:#e5e9f1;margin-top:4px}
#toyTools{display:flex;align-items:center;gap:6px}
#toyTools button{width:40px;height:40px;border-radius:50%;background:#0c1522ae;border:1px solid #fff3}
#toyTools button:hover{background:#293545}
#sound[aria-pressed=true]{color:var(--accent)}
#sound[aria-pressed=false] .on,#sound[aria-pressed=true] .off{display:none}
dialog[open]{inset:var(--toy-top) var(--toy-right) var(--toy-bottom) var(--toy-left);max-width:calc(100vw - var(--toy-left) - var(--toy-right) - 10px);max-height:calc(100dvh - var(--toy-top) - var(--toy-bottom) - 12px);overflow:auto}
@container (width<760px) or (height<630px){
 #mast{top:10px;height:36px}
 #brand{font-size:14px;gap:8px;letter-spacing:.035em}
 #brand img{width:30px;height:30px}
 #brand small{font-size:6px;letter-spacing:.11em;margin-top:3px}
 #toyTools button{width:34px;height:34px}
 #toyTools svg{width:18px;height:18px}
}
@container (height<=510px) and (orientation:landscape){
 #mast{top:5px;height:32px}
 #brand img{width:26px;height:26px}
 #brand small{display:none}
 #toyTools button{width:31px;height:31px}
}
`
function controls(mast){
 mast.innerHTML=`
 <button id="brand" title="回到全景" aria-label="天宫漫游，回到全景"><img width="39" height="39" draggable="false" src="media/mark.png" alt=""><span>世界的形状<small>SHAPE OF THE WORLD</small></span></button>
 <div id="toyTools">
 <button id="sound" title="开启配乐" aria-label="开启配乐" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path class="on" d="M15.5 8a5.5 5.5 0 0 1 0 8M18.5 5a9.7 9.7 0 0 1 0 14"/><path class="off" d="m16 10 5 5m-5 0 5-5"/></svg></button>
 <button id="full" title="全屏" aria-label="全屏" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"/></svg></button>
 </div>
 <audio id="music" preload="none" src="media/music.m4a" loop></audio>`
 const $=id=>root.getElementById(id)
 $('brand').onclick=()=>root.querySelector('[data-mode="0"]')?.click()
 const sound=$('sound'),music=$('music'),full=$('full')
 const paint=()=>{
  sound.title=music.paused?'开启配乐':'暂停配乐'
  sound.setAttribute('aria-label',sound.title)
  sound.setAttribute('aria-pressed',String(!music.paused))
 }
 sound.onclick=()=>{
  if(!music.paused){music.pause();return}
  music.volume=.61
  music.play().catch(()=>{paint();toast('配乐暂不可用')})
 }
 for(const event of ['play','pause','ended','error'])music.addEventListener(event,paint)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)music.pause()})
 window.addEventListener('pagehide',()=>music.pause())
 if(document.fullscreenEnabled&&document.documentElement.requestFullscreen){
  full.hidden=false
  full.onclick=async()=>{
   try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
   }catch{toast('当前窗口不支持全屏')}
  }
  document.addEventListener('fullscreenchange',()=>{
   full.title=document.fullscreenElement?'退出全屏':'全屏'
   full.setAttribute('aria-label',full.title)
  })
 }
}
export function station(shadow){
 root=shadow
 return {en:false,css:skin,init(){
  controls(root.getElementById('mast'))
  connectToy()
 }}
}
export function observe(){return {}}
