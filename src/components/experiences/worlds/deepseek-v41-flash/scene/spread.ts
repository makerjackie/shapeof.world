import type { Lang } from '../contract'
import { signedGap, type LeaderGap } from '../margin'
import { arc, badge, bead, finish, fraction, lead, relative, type Panel } from './depth-parts'
import { gold, navy, peak, piece, plate, polarity } from './parts'
import type { Pick, V } from './space'

const coordinate=(i:number):Pick=>['node',i]
const word=(id:number):Pick=>['candidate',id]
const ink=(x:number)=>x>0?0x155746:x<0?0x873b32:navy

/** A pair of independent inputs for every product. Neither the two
 * differences nor the intermediate products feed across coordinates.
 * Coordinate H refers to the final RMS vector, not the muted SiLU slot. */
export function spread(view:Panel,lang:Lang,g:LeaderGap,channel:number) {
  const {m,tall,sx,sy,point}=view
  const zh=lang==='zh'
  const size=(u:number,v:number):V=>tall?[v*sy,u*sx,.17]:[u*sx,v*sy,.17]
  const high=peak(g.state), width=peak(g.weights), force=peak(g.terms)
  const origin:V=[2.12,-.44,.71]
  const pulse:V=[5.87,-.44,.56]
  const from:V=[5.87,2.06,.27], to:V=[5.87,-3.31,.63]
  const focus=coordinate(channel)
  const cap=coordinate(g.strongest)
  const top=tall?5.55:5.25
  const header=(u:number,label:string,w:number=2.49)=>
    badge(view,[u,top,.34],label,tall?1.72:w*sx,tall?1.03:.86,navy)
  header(-6.43,'ΔH',1.82)
  header(-4.23,'Wᴮ−Wᴬ')
  header(-1.49,zh?'乘积':'Product')
  // The reader can follow any H_i into the same summation, including
  // negative and exactly zero terms. Only nonzero values carry a pulse.
  function draw(i:number) {
    const t=fraction(i,12), row=-.39-4.43*t, bow=1-t*t
    const selected=i===channel
    const pick=coordinate(i)
    const c=g.terms[i], h=g.state[i], w=g.weights[i]
    const tag:V=[-8.63,row,.15]
    const left:V=[-6.23-.46*bow,row+.207,.04+.81*bow]
    const right:V=[-4.19-.45*bow,row-.218,-.31+.66*bow]
    const product:V=[-1.33-.57*bow,row,.201+1.32*bow]
    const ring=selected?gold:undefined
    badge(view,tag,'H'+(i+1),tall?.735*sy:1.66,tall?.987:.665*sy,
      selected?gold:0x164357,pick,selected)
    bead(view,left,h,high,.597,.105,pick,ring)
    bead(view,right,w,width,.593,.126,pick,ring)
    bead(view,product,c,force,.731,.436,pick,ring)
    for(const [q,value] of [[left,h],[right,w]] as [V,number][]){
      const start=q===left?.015:.134
      lead(view,arc(q,product,q===left?.402:-.126),polarity(value),selected?2.71:1.57,
        selected?.97:.72,value!==0?[start,.436]:undefined,pick)
    }
    const power=relative(c,force)
    const end:V=[origin[0]-(tall?.83:1.09),origin[1]-.414*t,origin[2]-.122]
    lead(view,arc(product,end,selected?1.114:.55*power,22),polarity(c),
      selected?4.362:1.192+2.12*power,selected?.97:.305+.58*power,c!==0?[.436,.735]:undefined,pick)
  }
  g.terms.forEach((_,i)=>{if(i!==channel)draw(i)})
  draw(channel)
  // The sum is a change, so the reference gap enters the last addition too.
  const [sumW,sumH]=size(tall?1.77:2.67,tall?3.08:1.641)
  const [endW,endH]=size(tall?2.04:3.5,tall?3.421:1.728)
  plate(m,point(origin),[sumW,sumH,.2],{title:'Σ',detail:signedGap(g.shift),large:true},ink(g.shift),cap)
  plate(m,point(from),[endW,endH,.216],{title:zh?'原分差':'Before',detail:signedGap(g.start),large:true},ink(g.start))
  plate(m,point(to),[endW,endH,.229],{title:zh?'新分差':'Now',detail:signedGap(g.end),large:true},gold,cap,true)
  badge(view,pulse,'+',1.047,1.047,0x375471)
  lead(view,arc(origin,pulse,.21),polarity(g.shift),2.817,.92,g.shift?[.735,.861]:undefined,cap)
  lead(view,arc(from,pulse,.21),polarity(g.start),2.294,.89,g.start?[.735,.861]:undefined)
  lead(view,arc(pulse,to,.28),gold,3.181,.96,g.end?[.862,1]:undefined)
  if(tall){
    // Two wide word plates read left to right even when the computation
    // runs from the top of a portrait screen down to the score change.
    badge(view,[8.447,2.41,.32],piece(g.b1.text),4.067*sy,1.062,0x22526a,word(g.b1.id))
    badge(view,[8.447,0,.32],'−',.729,.727,navy)
    badge(view,[8.447,-2.41,.32],piece(g.a1.text),4.067*sy,1.062,0x22526a,word(g.a1.id))
  }else{
    badge(view,[3.23,top,.32],piece(g.b1.text),3.793*sx,1.095,0x22526a,word(g.b1.id))
    badge(view,[5.87,top,.32],'−',.813,.81,navy)
    badge(view,[8.51,top,.32],piece(g.a1.text),3.793*sx,1.095,0x22526a,word(g.a1.id))
  }
  badge(view,[tall?-4.46:-4.188,tall?-5.98:-5.985,.12],'H'+(channel+1)+'   '+signedGap(g.terms[channel]),
    tall?1.93:5.472,tall?1.22:1.026,ink(g.terms[channel]),focus)
  return finish(view,origin,.657)
}
