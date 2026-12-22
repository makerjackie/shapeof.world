import {$,icon} from './ui.js'
import {license,sources} from './record.js'
import {mediaPath,requestAnimationFrame} from './host.js'
const records=sources[3][1]
const author='Wang, Zhang & Wang (2023)'
import {album} from './album.js'
export {album}
export function gallery(){
 const grid=$('archiveGrid'),dialog=$('exhibit'),picture=$('plate')
 let index=0,zoomed=false
 const frame=$('plinth')
 function zoom(v){
  zoomed=v;frame.classList.toggle('magnified',v)
  icon($('toggleZoom'),v?'minus':'plus',v?'还原大小':'放大照片')
  if(v)requestAnimationFrame(()=>{frame.scrollLeft=(frame.scrollWidth-frame.clientWidth)/2;frame.scrollTop=(frame.scrollHeight-frame.clientHeight)/2})
 }
 $('toggleZoom').onclick=()=>zoom(!zoomed)
 picture.ondblclick=()=>zoom(!zoomed)
 function show(n){
  index=(n+album.length)%album.length
  zoom(false)
  const [file,title,desc,type,who,id]=album[index]
  const [,uri,cc]=records[id??6]
  const by=id===undefined?author+' · 图 '+who:who
  $('plateTitle').textContent=title
  $('plateInfo').textContent=type+'   /   '+String(index+1).padStart(2,'0')+' — '+album.length
  $('plateDesc').textContent=desc
  picture.alt=title;picture.src=mediaPath(file+'.webp')
  const a=(s,u)=>'<a href="'+u+'" target="_blank" rel="noopener noreferrer">'+s+' ↗</a>'
  $('byline').innerHTML=a(by,uri)+'　'+a(cc,license[cc])
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
 }
 album.forEach(([file,title,desc,type],n)=>{
  const b=document.createElement('button');b.className='preview'
  b.innerHTML='<span>'+type+'</span><b>'+title+'</b>'
  const img=new Image();img.loading='lazy';img.alt='';img.src=mediaPath(file+'.webp')
  b.prepend(img);b.onclick=()=>show(n);grid.appendChild(b)
 })
 $('plateBack').onclick=()=>show(index-1);$('plateNext').onclick=()=>show(index+1)
 dialog.addEventListener('keydown',e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1))}
 })
 let start=null
 picture.onpointerdown=e=>{start=e.clientX}
 picture.onpointerup=e=>{if(!zoomed&&start!==null&&Math.abs(e.clientX-start)>40)show(index+(e.clientX<start?1:-1));start=null}
 picture.onpointercancel=()=>{start=null}
 return show
}
