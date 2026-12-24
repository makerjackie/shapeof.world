// Keep the bibliography, classroom timecodes and photo credits in the Toy.
import {document} from '@tg/host.js'
import {classroom} from '@tg/cabin-poses.js'
import {evidence,original} from '@tg/record.js'
import notes from 'virtual:station-notes'

const labels={
 classSource:'节目出处',nodePaper:'构型论文',document:'资料出处',twinReal:'实物图出处',
 twinSource:'资料依据',rackCulture:'双窗依据',rackRef:'图版出处'
}
export function cite(el,id,label){
 el.textContent=labels[el.id]||(id===original?'照片出处':label)
 el.setAttribute('role','button')
 el.setAttribute('aria-haspopup','dialog')
 el.tabIndex=0
 el.onclick=()=>readSource(id)
 el.onkeydown=event=>{
  if(event.key==='Enter'||event.key===' '){
   event.preventDefault()
   if(!event.repeat)el.click()
  }
 }
}
export function credit(title,id,cls){
 if(cls==='original')return '<p class="original">'+notes[id].title+'</p>'
 return '<span>'+title+'</span>'
}

export function readSource(id){
 const record=notes[id]
 const lesson=classroom.find(group=>evidence[group.ref][1]===id)
 const dialog=document.createElement('dialog')
 dialog.id='sourceNote'
 dialog.setAttribute('aria-labelledby','noteName')
 dialog.innerHTML='<div class="dbar"><b>资料出处</b><button type="button" aria-label="关闭出处">关闭</button></div><article><h3 id="noteName"></h3><p></p></article>'
 const article=dialog.querySelector('article')
 article.querySelector('h3').textContent=lesson?'央视《天宫课堂》'+lesson.source:record.title
 article.querySelector('p').textContent=lesson?'节目时间以央视网完整版为准，包含演播室片段。三维视角按画面估算。':record.context
 if(lesson){
  for(const view of lesson.views){
   const row=document.createElement('div')
   const stamp=document.createElement('time')
   stamp.textContent=view.time
   row.append(view.title,stamp)
   article.append(row)
  }
 }
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.onclick=event=>{if(event.target===dialog)dialog.close()}
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog)
 dialog.showModal()
}
