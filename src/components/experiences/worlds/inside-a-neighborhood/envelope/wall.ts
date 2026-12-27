import * as T from 'three'
import { surface, TAU } from '../flat/forms'
import { box, mat, mesh, pipe, rod } from '../kit'
import { back, front } from './lens'
import { rect, section, type Surfaces } from './surfaces'

// Crescent ribs on either side of a bar, inclined towards the longitudinal seams.
function deformedRib() {
  const xyz:number[]=[],idx:number[]=[],steps=16
  for(let i=0;i<steps;i++) {
    const a=TAU*i/steps,c=Math.cos(a),s=Math.sin(a),first=i*4,next=(i+1)%steps*4
    for(const [dy,r] of [[-.001,.00586],[-.00039,.00682],[.00039,.00682],[.001,.00586]])
      xyz.push(c*r,dy+c*.0026,s*r)
    for(let k=0;k<3;k++)idx.push(first+k,next+k+1,next+k,first+k,first+k+1,next+k+1)
  }
  return surface(xyz,idx)
}

/** A stepped saw cut near the exposed edge reveals one face of the reinforcement. */
export function concrete(g:T.Group,m:Surfaces) {
  const core='#b7b5ad'
  const cut=.062
  section(g,rect(-.020,.1799,.5,.927),m.cut,back,cut,core)
  section(g,[[-.020,.5],[.1799,.5],[.1799,.927],[-.020,.927],[-.020,.854],
    [.056,.854],[.071,.839],[.071,.592],[.056,.577],[-.020,.577]],m.cut,cut,front,core)
  // A paint film with the same colour as the room, kept within a tenth of a mm of the cast face.
  box(g,[.17995,.7135,-.07],[.0001,.427,.5],'#f3eee2')
  const steel=mat('#81543c',.46,.56),rib=mat('#af7960',.45,.57)
  const bright=mat('#b49b88',.25,.71)
  for(const x of [.016,.146]) {
    const vertical=x<.1?x+.012:x-.012
    for(const z of [-.268,-.07,.15]) {
      rod(g,[vertical,.49975,z],[vertical,.902,z],.006,steel,undefined,16)
      rod(g,[vertical,.49965,z],[vertical,.49973,z],.0049,bright)
    }
    for(const h of [.54,.63,.78,.897]){
      rod(g,[x,h,back-.00029],[x,h,front+.00029],.006,steel,undefined,20)
      for(const sign of [-1,1]){
        const z=sign>0?front:back
        rod(g,[x,h,z+sign*.00028],[x,h,z+sign*.00038],.0051,bright)
      }
    }
  }
  // Deformed steel in the inspection cut. The two orthogonal bars are tangent.
  const ring=deformedRib()
  for(let i=0;i<31;i++)mesh(g,ring,rib,[.028,.581+i*.009,.15])
  for(const s of [-1,1])rod(g,[.028+s*.00586,.576,.15],[.028+s*.00586,.855,.15],.00094,rib,undefined,6)
  for(const h of [.63,.78]) {
    for(let i=0;i<13;i++)mesh(g,ring,rib,[.016,h,.065+i*.009]).rotation.x=Math.PI/2
    for(const s of [-1,1])rod(g,[.016+s*.00586,h,.06],[.016+s*.00586,h,front],.00094,rib,undefined,6)
    pipe(g,[[.014,h+.007,.138],[.008,h+.006,.15],[.008,h-.006,.15],[.02,h-.007,.156],
      [.035,h-.005,.155],[.035,h+.005,.145],[.014,h+.007,.138]],.00088,m.bright,undefined,.004,6)
  }
}

export function external(g:T.Group,face:T.Group,m:Surfaces) {
  section(g,rect(-.1,-.02,.5,.927),m.wool,back,front,'#d5b478')
  // Recessed washers and the ends of two fixings stay with the insulation.
  for(const [z,h] of [[-.213,.61],[.019,.829]]) {
    rod(g,[-.1,h,z],[-.098,h,z],.029,'#b6986a',undefined,32)
    rod(g,[-.10014,h,z],[-.09997,h,z],.027,'#ebd0a1',undefined,32)
    rod(g,[-.10019,h,z],[.017,h,z],.0045,m.bright)
    rod(g,[-.10031,h,z],[-.10,h,z],.0025,m.rubber,undefined,6)
    for(let i=0;i<10;i++){
      const y=h+.018*Math.sin(Math.PI*i/5),u=z+.018*Math.cos(Math.PI*i/5)
      rod(g,[-.10025,y,u],[-.10013,y,u],.0036,'#b39565',undefined,8)
    }
  }
  const a=-.12,b=-.1
  section(face,[[a,.5],[b,.5],[b,.927],[a,.927],[a,.674],[a+.002,.672],[a+.002,.668],[a,.666]],
    m.stone,back,front,'#e0d3be')
  box(face,[a+.0019,.67,-.07],[.0004,.004,.5],'#998975')
}

export function ledge(inner:T.Group,outer:T.Group,m:Surfaces) {
  section(inner,[[.0565,.927],[.226,.927],[.237,.935],[.238,.954],[.236,.958],[.232,.96],[.0565,.96]],
    m.stone,back,front,'#f5e6ce')
  section(inner,rect(.00001,.0565,.927,.96),m.stone,back,front,'#c2b3a1')
  section(outer,rect(-.0565,-.00001,.927,.96),m.stone,back,front,'#c2b3a1')
  // Sloped exterior cap, with a folded drip edge clear of the cladding.
  section(outer,[[-.0565,.927],[-.0565,.946],[-.12,.938],[-.12,.927]],m.stone,back,front,'#e0d3be')
  section(outer,[[-.0565,.955],[-.059,.955],[-.059,.948],[-.145,.937],[-.145,.928],
    [-.142,.928],[-.142,.9345],[-.0565,.9458]],m.bronze)
  for(const [host,d] of [[inner,1],[outer,-1]] as const){
    rod(host,[.0565*d,.96,back-.00045],[.0565*d,.96,front+.00045],.004,m.rubber)
  }
}
