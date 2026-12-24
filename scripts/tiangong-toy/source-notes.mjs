// Build an offline bibliography. Only data tables go through this adapter.
// The web build keeps the original URLs, including the PDF page fragments.
export function sourceNotes(register,racks){
 const {original,sources,license}=register
 const entries=new Map()
 const notes={}
 function add(url,title,context){
  if(entries.has(url))return
  const id='ref'+entries.size
  entries.set(url,id)
  notes[id]={title,context}
 }
 add(original,'中国载人航天工程办公室 · 神舟十六号乘组拍摄的空间站组合体全景照片','2023 年 10 月 30 日绕飞拍摄，11 月公布。这里展示的是玩家选择角度拍摄的三维模型。')
 for(const [group,items] of sources){
  for(const [name,url,rights] of items){
   const title=url.startsWith('https://www.cmse.gov.cn/')&&!name.includes(' · ')?'中国载人航天 · '+name:name
   const info=[group,rights,url.includes('doi.org/')?'DOI '+new URL(url).pathname.slice(1):''].filter(Boolean)
   add(url,title,info.join('　/　'))
  }
 }
 for(const [name,url] of Object.entries(license))add(url,name,'Creative Commons')
 for(const {url,page,figure} of Object.values(racks.guide)){
  add(url,'中国载人航天 · 中国空间站科学实验资源手册','2019 年设计方案 · 图 '+figure+' · PDF 第 '+page+' 页。实物与在轨装载可能不同。')
 }
 function moduleCode(data){
  return Object.entries(data).map(([name,value])=>{
   if(typeof value==='function')throw Error('Expected only source data: '+name)
   const text=JSON.stringify(value,(_,v)=>{
    if(typeof v!=='string'||!v.startsWith('https://'))return v
    const id=entries.get(v)
    if(!id)throw Error('Add a source note for '+v)
    return id
   })
   return 'export const '+name+'='+text
  }).join('\n')
 }
 return {register:moduleCode(register),racks:moduleCode(racks),notes:JSON.stringify(notes)}
}
