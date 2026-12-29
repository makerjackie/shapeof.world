// Illustrative parting of the mould of M3-1. The historical total and
// the two cores are documented. Individual parting lines are conjectural.
// From the repository root run node scripts/bianzhong/clay.mjs.
import { Vector3 } from 'three'
import { profile } from '../../src/components/experiences/worlds/bianzhong/model.ts'
import { grid, pack } from './bake.mjs'

const pi=Math.PI, {sin,cos}=Math
const vec=(...args)=>new Vector3(...args)
const shell={vertices:[],indices:[]}
let piece=0
// The piece index occupies the kind byte. The two nibbles otherwise
// used for baked lighting give wall type and relief strength.
function surface(p,wear=0,u=0,v=0,zone=0,relief=0) {
  return {p,kind:16+piece,wear,u,v,angle:0,h:1,ao:zone/15,sun:relief}
}

const latitudes=[0,.162,.471,.617,.778,.924,1]
const stations=[-pi/2,-1.087,-.685,-.264,.264,.685,1.087,pi/2]
function wall(a,h,inset){
  const {x,y,z}=profile(a,h,inset)
  return vec(x,y,z)
}

// Loft each plate round its four edges. The thirty-six plates over
// the mei have *open* sockets and separate female inserts.
for(let half=0;half<2;half++) for(let row=0;row<6;row++) for(let col=0;col<7;col++){
  const plug=row>=2 && row<=4 && col!==3, base=pi*half
  const h0=latitudes[row], h1=latitudes[row+1]
  const edges=row===5 ? [-pi/2,-1.19,-.807,-.427,.427,.807,1.19,pi/2] : stations
  const a0=edges[col], a1=edges[col+1]
  const h=plug?[.536,.698,.860][row-2]:(h0+h1)*.5
  const index=Math.abs(3-col)-1
  const a=plug?Math.sign(col-3)*([.47,.868,1.278][index]+(4-row)*.012*(1-index/2)):(a0+a1)*.5
  const speed=wall(a+.001,h,0).distanceTo(wall(a-.001,h,0))/.002
  const rough=(u,v)=>.0021*Math.sin(173*u+92*v)+.0019*Math.sin(36*u-107*v)
  function at(A,H,d) {
    const w=wall(A+base,Math.min(1,Math.max(0,H)),.003)
    const {nx,nz}=profile(A+base,H)
    const offset=d*(.057+(.041*Math.min(1,Math.max(0,(H-.31)*8)))+.006*sin(13*A+9*H))
    // The wall meets on the two ridges even where the normal changes quickly.
    w.x+=offset*nx
    w.z+=offset*nz
    w.y+=Math.max(0,H-1)
    return w
  }
  const path=[
    // fraction from socket to edge, depth, abrasion, zone, relief
    [0,0,.28,1,1],[.38,0,.04,1,1],[.69,0,.05,1,1],[.927,0,.09,1,1],
    [.971,.024,.69,2,0],[.991,.072,.32,2,0],[.995,.42,.02,2,0],
    [.997,.921,.04,2,0],[.968,.981,.36,0,0],[.906,1,.19,0,0],
    [.494,1,.02,0,0],[0,1,.18,0,0],
  ]
  if(plug) path.push([-.044,.96,.48,2,0],[-.048,.07,.03,2,0],[0,0,.27,2,0])
  grid(shell,24,path.length-1,true,(u,v,i,j)=>{
    const [k,d,wear,zone,relief]=path[j]
    const t=u*2*pi+pi*.25, x=cos(t), y=sin(t), f=Math.max(Math.abs(x),Math.abs(y))
    const r=plug?.049:.00001
    const L=a+r*x/speed, D=h+r*y
    const jitter=.017*sin(i*3.7+piece*13)*Math.min(1,k*4)
    let A=L+((a0+a1)*.5+x/f*(a1-a0)*.5-L)*(k+jitter)
    let H=D+((h0+h1)*.5+y/f*(h1-h0)*.5-D)*(k+jitter)
    // Follow the cheeks round the arch. Adjacent pieces share these seams.
    if(row<=1) {
      const t=Math.min(1,Math.max(0,(.471-H)*8))
      A+=t*(.034*sin(6*A+8*H)-.019*cos(10*A))*cos(A)
      H+=t*Math.min(1,H*13)*(.009*sin(9*A)+.013*cos(14*A+5*H))
    }
    const p=at(A,H,d+rough(A,H)*d*16)
    return surface(p,wear,A/pi+.5,1-p.y,zone,relief)
  })
  piece++
  if(!plug)continue
  // Inner profile follows the tip, stem and flared base of a stud.
  const socket=[
    [.0001,.794,.21],[.015,.698,.1],[.029,.62,.28],[.031,.572,.1],
    [.027,.407,.14],[.032,.155,.25],[.044,.004,.05],[.0465,.024,.13],
    [.0465,.967,.07],[.046,1.057,.21],[.043,1.106,.54],[.035,1.138,.1],
    [.0001,1.14,.04],
  ]
  grid(shell,16,socket.length-1,true,(u,v,i,j)=>{
    const [radius,d,wear]=socket[j], t=u*2*pi
    const p=at(a+radius*cos(t)/speed,h+radius*sin(t),d+.021*sin(7*t+piece)*d)
    return surface(p,wear,0,0,j<7?2:3)
  })
  piece++
}

// The two halves of the shoulder mould enclose the animal eye. The two
// thinner halves over the tubular shank meet the separate shank core.
for(let row=0;row<2;row++) for(let half=0;half<2;half++) {
  const contour=row ?
    [[.084,1.253],[.079,1.49],[.067,1.744],[.067,1.768],[.073,1.774],
     [.129,1.774],[.138,1.769],[.141,1.762],[.153,1.44],[.156,1.269],
     [.153,1.255],[.147,1.25],[.089,1.25],[.084,1.253]] :
    [[.111,1.001],[.276,1.001],[.352,1.004],[.365,1.012],[.365,1.064],[.352,1.081],
     [.237,1.098],[.216,1.109],[.195,1.236],[.182,1.249],[.089,1.249],
     [.084,1.243],[.084,1.178],[.116,1.167],[.116,1.034],[.111,1.001]]
  function neck(t,i) {
    const [r,h]=contour[i]
    const wide=row?0:Math.max(0,(h-1.1)/.15)
    const z=r*cos(t)
    return vec(r*sin(t),h,z*(row?1:z<0?.78:1.32+.08*wide))
  }
  const start=pi*half+.006, end=pi*(half+1)-.006
  grid(shell,20,contour.length-1,false,(u,v,i,j)=>surface(neck(start+u*(end-start),j),i===0||i===20?.46:.08))
  for(const s of [start,end]){
    const c=vec(.0001,row?1.54:1.113,Math.sign(cos(s))*(row?.109:.141))
    grid(shell,contour.length-1,1,false,(u,v,i)=>surface(v?c:neck(s,i),.03,0,0,2))
  }
  piece++
}

const shaft=[[0,1.122],[.043,1.123],[.044,1.81],[.042,1.819],[.0001,1.822]]
grid(shell,16,shaft.length-1,true,(u,v,i,j)=>{
  const [r,h]=shaft[j]
  return surface(vec(r*sin(u*2*pi),h,r*cos(u*2*pi)),.16,0,0,4)
})
piece++
grid(shell,96,24,true,(u,v,i,j)=>{
  const h=Math.max(0,Math.min(1,(j-2)/21))*.975
  const pt=wall(2*pi*u,h,-.024)
  if(j===0 || j===24)pt.multiplyScalar(.0001)
  if(j===24)pt.y=.975
  if(j<=1)pt.y=j===0?-.019:-.007
  return surface(pt,.04,0,0,4)
})
piece++
if(piece!==126)throw Error('Check mould partition')
await pack('clay',shell)

