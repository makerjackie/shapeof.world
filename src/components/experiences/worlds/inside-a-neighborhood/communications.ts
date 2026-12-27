import { Group } from 'three'
import type { Journey } from './journey'
import type { Assembly, Frame } from './plan'
import { cabinet } from './communications/cabinet'
import { cables } from './communications/cables'
import { phone } from './communications/phone'
import { router } from './communications/router'
import { bell, intercom } from './communications/call'
import { access } from './communications/access'

const views={cabinet,cables,phone,router,bell,intercom,access}
function subject(k:string):keyof typeof views|undefined {
  if(k==='media'||k==='ont'||k==='switch')return 'cabinet'
  if(k==='fibreDetail'||k==='ethernetDetail')return 'cables'
  if(k==='packet'||k==='phone')return 'phone'
  if(k==='router'||k==='bell'||k==='access'||k==='intercom')return k
}

/** Build geometry on first inspection, once per subject. The scene owns disposal. */
export function createCommunications(j:Journey):Assembly {
  const root=new Group()
  const models:Partial<Record<keyof typeof views,Assembly>>={}
  let current:Assembly|undefined
  return {root,update(v:Frame) {
    const key=subject(v.focus)
    if(current) current.root.visible=false
    if(!key)return
    if(!models[key]) {
      const item=views[key](j)
      item.root.traverse(obj=>{obj.userData.stay=true})
      models[key]=item
      root.add(item.root)
    }
    current=models[key]!
    current.root.visible=true
    current.update(v)
  }}
}
