// Inline stroke icons, element lookup and small shared widgets.
import {document,setTimeout,clearTimeout} from './host.js'
const svg={
 split:'<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>',
 up:'<path d="M5 13l7-7 7 7M12 6v13"/>',down:'<path d="M5 11l7 7 7-7M12 18V5"/>',
 orbit:'<circle cx="12" cy="12" r="7.4"/><ellipse cx="12" cy="12" rx="11.5" ry="4.1" transform="rotate(-32 12 12)"/>',
 history:'<path d="M3 10a9 9 0 1 1 1.4 7M3 4v6h6M12 7v5l4 2"/>',
 gate:'<path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M7 21V7h10v14M2 21h20M10 13h.5"/>',
 camera:'<path d="M4 6.9h3l2-3h6l2 3h3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13.2" r="4.2"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2.2M12 20v2M22 12h-2M4 12H2M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5"/>',
 dusk:'<path d="M2 16h20m-17 3h14M6 16a6 6 0 0 1 12 0M12 3v3M3.6 7.5l2 2M20.4 7.5l-2 2"/>',
 moon:'<path d="M20 14a9 9 0 0 1-11-11A9.4 9.4 0 1 0 20 14Z"/><path d="M17 3v5m-2.5-2.5h5"/>',
 pins:'<ellipse cx="12" cy="12" rx="3.3" ry="3.3"/><path d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4"/>',
 book:'<path d="M12 6a10 10 0 0 0-10-1v14a10 10 0 0 1 10 1 10 10 0 0 1 10-1V5a10 10 0 0 0-10 1Zm0 0v14"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.35"/>',
 x:'<path d="m6 6 12 12M18 6 6 18"/>',
 play:'<path d="M6 3.8q0-1.4 1.3-.7l13 8.2q1 .7 0 1.5l-13 8.1q-1.3.8-1.3-.7Z" fill="currentColor" stroke="none"/>',
 pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
 plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',
 reset:'<path d="M3.6 4.8v5.9H9m-5.4 0A8.6 8.6 0 1 1 6 18"/>',
 left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 next:'<path d="M6 5v14l10-7Z" fill="currentColor" stroke="none"/><path d="M18 5v14" stroke-width="2"/>',
 drag:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
 download:'<path d="M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5"/>'
}
export const $=id=>document.getElementById(id)
export const arr=q=>Array.from(document.querySelectorAll(q))
export const glyph=i=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+svg[i]+'</svg>'
export function icon(el,i,label){
 let prev=el.querySelector('svg')
 if(prev)prev.remove()
 el.insertAdjacentHTML('afterbegin',glyph(i))
 el.dataset.i=i
 if(label){el.title=label;el.setAttribute('aria-label',label)}
}
let timeout
export function toast(s){
 $('toast').textContent=s;$('toast').hidden=false;clearTimeout(timeout)
 timeout=setTimeout(()=>$('toast').hidden=true,2200)
}
export function updateSlider(el,n){
 if(n!==undefined)el.value=n
 const f=(Number(el.value)-Number(el.min))/(Number(el.max)-Number(el.min))
 el.style.setProperty('--value',(100*f)+'%')
}
export const hasDialog=()=>!!document.querySelector('dialog[open]')
export function lamp(i){
 const v=[
  {sun:[-.77,.86,.42],orbit:.506},
  {sun:[-.492,-.276,-.84],power:5.34,rim:.99,fill:.82,orbit:.492},
  {sun:[.26,-.64,.31],fill:.69,night:.84,rim:1.23,orbit:.51,power:3.3}
 ]
 return v[i]
}
export function dialogs(){
 arr('[data-i]').forEach(el=>icon(el,el.dataset.i))
 $('reload').onclick=()=>globalThis.location.reload()
 $('about').onclick=$('backupGallery').onclick=()=>{$('library').showModal();$('library').scrollTop=0}
 arr('[data-close]').forEach(el=>el.onclick=()=>el.closest('dialog').close())
 arr('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d)d.close()}))
}
