// The station runs in the shared ScopedWorld shadow root. Every module takes
// the scoped document, timers and observers from here, so leaving the page
// stops all of them and nothing reaches the rest of the site.
export let document,window,requestAnimationFrame,setTimeout,clearTimeout,matchMedia,ResizeObserver,translate
export function bind(environment){
 ({document,window,requestAnimationFrame,setTimeout,clearTimeout,matchMedia,ResizeObserver,translate}=environment)
}

// Large files are kept in R2 under an immutable version. See SOURCE.md.
const media='/assets/tiangong/v1/'
export const mediaPath=name=>media+name

// Pointer and element positions relative to the stage, which starts below
// the site header.
export function stageRect(el){
 const base=document.getElementById('space').getBoundingClientRect(),r=el.getBoundingClientRect()
 return {left:r.left-base.left,right:r.right-base.left,top:r.top-base.top,bottom:r.bottom-base.top,width:r.width,height:r.height}
}
export function stagePoint(event){
 const base=document.getElementById('space').getBoundingClientRect()
 return [event.clientX-base.left,event.clientY-base.top]
}

// English. The copy lives in the modules as complete Chinese strings and in
// content.en.json as their translations. Text written later by any module is
// replaced before the next paint.
const written=/[一-鿿]/
const labels=['title','aria-label','aria-valuetext','alt','data-proof']
export function localize(root){
 const text=node=>{if(written.test(node.data))node.data=translate(node.data)}
 const names=el=>{for(const key of labels){const v=el.getAttribute(key);if(v&&written.test(v))el.setAttribute(key,translate(v))}}
 const visit=node=>{
  if(node.nodeType===3)return text(node)
  if(node.nodeType!==1)return
  names(node)
  node.querySelectorAll('*').forEach(names)
  const walk=globalThis.document.createTreeWalker(node,4)
  while(walk.nextNode())text(walk.currentNode)
 }
 visit(root)
 new MutationObserver(list=>{
  for(const change of list){
   if(change.type==='characterData')text(change.target)
   else if(change.type==='attributes')names(change.target)
   else change.addedNodes.forEach(visit)
  }
 }).observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:labels})
}
