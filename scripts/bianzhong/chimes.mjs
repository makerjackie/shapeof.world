// Shared profiles for the distant instruments and a denser version for
// the five playable long-stud bells. Run node scripts/bianzhong/chimes.mjs.
import { bosses, profile } from '../../src/components/experiences/worlds/bianzhong/model.ts'
import { bake, grid, pack } from './bake.mjs'
import { bead,castTube,part,surface,turn,up,vec } from './form.mjs'

const pi=Math.PI
const draft=process.argv.includes('--draft')

for(const style of ['niu','short','plain','long','large','bo','solo']){
  const g=part(), near=style==='solo', bo=style==='bo', niu=style==='niu'
  const big=style==='large'||bo, bare=style==='plain'
  const segments=near?56:big?26:niu?14:18
  // One continuous strip, from the underside of the crown to the
  // polished lip, back over the outer relief and up onto the shoulder.
  const inside=[
    [.974,-.021,0,.0001],[.973,-.021,0,1],[.462,-.021,0,1],
    [.014,-.021,.05,1],[0,-.018,.65,1],[0,-.004,.82,1],
  ]
  const outside=[
    [.004,0,.58,1],[.021,0,.04,1],
    ...Array.from({length:near?33:big?11:7},(_,i)=>[.042+.907*i/(near?32:big?10:6),0,.067,1]),
    [.993,0,.29,1],[1,-.005,.52,1],[1,-.012,.14,.92],[1,-.012,0,.0001],
  ]
  const path=[...inside,...outside]
  for(let half=0;half<2;half++) {
    grid(g,segments,path.length-1,false,(u,v,i,j)=>{
      const [t,d,wear,f]=path[j]
      const a=(u-.5+half)*pi
      const {x,y,z}=profile(a,t,d)
      const p=bo ? vec((.358-t*.05+d)*Math.sin(a)*f,t,(.214-t*.009+d)*Math.cos(a)*f) :
        vec(x*f,y,z*f)
      const style=j<inside.length?1:j>path.length-3?2:0
      return surface(p,style,wear,u,1-p.y)
    })
  }

  if(!bare)for(const {angle,height} of bosses()) {
    const {x,y,z,nx,nz}=profile(angle,height)
    const pos=bo ? vec((.358-height*.05)*Math.sin(angle),height-.07,.214*Math.cos(angle)) : vec(x,y,z)
    const axis=vec(nx,.107,nz)
    const length=niu?.39:style==='short'?.53:bo?.29:1
    const path=near?[
      [.042,-.005,.08],[.043,.003,.49],[.036,.013,.24],[.033,.016,.6],[.029,.019,.25],
      [.025,.049,.08],[.029,.061,.38],[.028,.066,.79],[.014,.071,.31],[.002,.081,.8],
    ]:[
      [.044,-.006,.06],[.029,.019*length,.45],[.028,.063*length,.19],[.002,.076*length,.72],
    ]
    turn(g,pos,axis,path,near?14:big?8:6,5)
  }

  if(niu || bo){
    castTube(g,[[-.118,.992,0,.033],[-.113,1.089,0,.029],[0,1.158,0,.031],
      [.113,1.089,0,.029],[.118,.992,0,.033]],6,bo?11:7,bo?22:9,.39)
    if(bo)for(const s of [-1,1]) {
      castTube(g,[[s*.273,.988,0,.026],[s*.211,1.087,0,.049],[s*.137,1.092,0,.04],
        [s*.151,1.145,0,.027],[s*.206,1.152,0,.029]],6,8,20)
      bead(g,s*.219,1.14,0,.041,.025,.043,6,.41,10,6)
      bead(g,s*.217,1.14,.04,.009,.009,.006,6,.65,6,4)
    }
  } else {
    const path=[
      [.106,.991,.18],[.095,1.022,.36],[.089,1.105,.05],
      [.108,1.11,.42],[.106,1.166,.16],[.084,1.177,.4],
      [.077,1.193,.16,3],[.062,big?1.737:1.733,.23,3],
      [.056,big?1.748:1.744,.68],[.044,big?1.748:1.744,.24],
      [.036,1.32,.03],[.0001,1.31,.12],
    ]
    turn(g,vec(),up,path,near?32:big?14:10,6)
    castTube(g,[[0,1.14,.084,.034],[0,1.143,.204,.032],[0,1.092,.224,.021],
      [0,1.038,.16,.026],[0,1.034,.082,.029]],6,near?14:6,near?20:7,.21)
    if(near || big) {
      bead(g,0,1.125,.213,.042,.04,.035,6,.41,near?16:8,near?9:4)
      for(const side of [-1,1])bead(g,side*.03,1.132,.236,.008,.008,.009,6,.73,6,4)
    }
  }
  bake([g],draft && near)
  await pack(style,g)
}

