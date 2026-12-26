import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import type { Lens } from '../views'

/** Keep the closeups on the original handsets / cabinet as the selected flat changes. */
export function communicationLens(j:Journey,v:Frame):Lens|undefined {
  const {media,router,intercom,bell,phone}=j.layout.p
  const shot=(origin:P,offset:P,from:P,width:number,height:number,fov=31):Lens=>({
    at:[origin[0]+offset[0],origin[1]+offset[1],origin[2]+offset[2]],from,width,height,fov,
  })
  switch(v.focus) {
    case 'media':return shot(media,[0,.003,.024],[.28,-.215,1],.64,.51)
    case 'ont':return shot(media,[-.119,.011,.048],[.3,-.51,1],.33,.303)
    case 'switch':return shot(media,[.113,-.007,.048],[-.29,-.52,1],.302,.257)
    case 'fibreDetail':
    case 'ethernetDetail':return shot(media,[0,v.focus==='ethernetDetail'?.01:0,.045],[.6,.33,1],.535,.325,24)
    case 'router':return shot(router,[0,.083,0],v.router==='living'?[1,.9,.58]:[-.58,.9,1],.438,.393)
    case 'packet':
    case 'phone':return shot(phone,[0,0,0],v.phone==='living'?[-.925,1.87,-.391]:[-.23,.89,1],.218,.147,34)
    case 'intercom':return shot(intercom,[0,.001,.02],[.18,.12,1],.338,.256)
    case 'access':return shot(j.layout.p.access,[0,.003,-.036],[-.25,.16,-1],.274,.318,32)
    case 'bell':return shot(bell,[0,.003,-.065],[.27,.13,-1],.304,.407,34)
  }
}
