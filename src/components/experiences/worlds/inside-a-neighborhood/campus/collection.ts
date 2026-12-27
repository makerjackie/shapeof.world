import { ball, box, group, rod, shade } from '../kit'
import { binKeys, binX, collectionPoint } from '../plan'
import { chalk, ink, plate, steel, type Holder } from './drawing'

const colours=[0x2268ac,0x378354,0xbf4037,0x5f6971]

// Painted emblems use the same local XY plane as the doors. Shape and
// silhouette distinguish the four examples even without the colour coding.
function emblem(g:Holder,i:number){
  const s=group(g,[0,.728,.456])
  if(i===0){
    for(let k=0;k<3;k++){
      const arrow=plate(s,[[-.068,.082],[.032,.082],[.032,.046],[.132,.12],[.032,.192],[.032,.156],[-.11,.156],[-.147,.092]],chalk)
      arrow.rotation.z=k*Math.PI*2/3+.543
    }
  }else if(i===1){
    plate(s,[[-.124,-.045],[-.145,.017],[-.124,.088],[-.056,.132],[.037,.144],[.151,.196],[.175,.093],[.161,.004],[.111,-.074],[.032,-.108],[-.05,-.09],[.084,.085]],chalk)
    plate(s,[[-.178,-.164],[-.156,-.108],[.034,.052],[-.132,-.164]],chalk)
  }else if(i===2){
    for(let k=0;k<4;k++){
      const edge=plate(s,[[-.159,.113],[.113,.113],[.159,.159],[-.159,.159]],chalk)
      edge.rotation.z=Math.PI*(.25+k*.5)
    }
    plate(s,[[-.026,.097],[.026,.097],[.018,-.031],[-.018,-.031]],chalk)
    ball(s,[0,-.083,0],[.052,.052,.018],chalk)
  }else{
    plate(s,[[-.119,.054],[.119,.054],[.085,-.159],[-.085,-.159]],chalk)
    box(s,[0,.091,0],[.288,.037,.015],chalk)
    box(s,[0,.127,0],[.091,.044,.015],chalk)
    for(const x of [-.046,0,.046])box(s,[x,-.05,.004],[.016,.139,.007],colours[i])
  }
}

// Small objects in recessed display niches above the collection point.
function example(g:Holder,i:number){
  const s=group(g,[0,1.976,-.521])
  box(s,[0,0,-.215],[1.255,.877,.077],0xdddcc7,.029)
  box(s,[0,-.347,-.04],[1.231,.081,.436],0x826449,.019)
  box(s,[0,-.345,.179],[1.242,.068,.017],colours[i])
  if(i===0){
    const parcel=group(s,[0,-.107,-.001])
    parcel.rotation.y=-.187
    box(parcel,[0,0,0],[.522,.399,.268],0xa87141,.012)
    box(parcel,[0,.004,.136],[.09,.379,.009],0xf0ce86)
    box(parcel,[.148,.043,.138],[.119,.082,.009],chalk)
    for(const side of [1,-1]){
      box(parcel,[.322*side,.181,0],[.15,.018,.271],0xdba76f).rotation.z=-side*.314
    }
    box(parcel,[0,.176,.186],[.517,.018,.117],0xc99052).rotation.x=.385
  }else if(i===1){
    for(const [x,y,a,b] of [[.07,.005,-.847,0x688f35],[-.126,-.063,.683,0x4e8f3c],[.022,.036,-.167,0x8ab243]]){
      const leaf=group(s,[x,y,x===.022?.092:-.028])
      leaf.rotation.z=a
      ball(leaf,[0,.041,0],[.233,.472,.091],b)
      rod(leaf,[0,-.313,.033],[0,.134,.044],.014,0xc6d28a)
      for(const dx of [-.07,.07])rod(leaf,[0,-.008,.044],[dx,.073,.042],.007,0xc6d28a)
    }
  }else if(i===2){
    const tube=group(s,[0,.011,-.071])
    tube.rotation.z=.355
    rod(tube,[-.44,0,0],[.44,0,0],.061,0xf8f9fa)
    for(const d of [-1,1]){
      rod(tube,[d*.427,0,0],[d*.481,0,0],.065,steel)
      for(const y of [-.027,.027])rod(tube,[d*.481,y,0],[d*.514,y,0],.009,ink)
    }
  }else{
    const tissue=group(s,[0,-.109,.069])
    for(let k=0;k<5;k++) {
      const fold=box(tissue,[Math.sin(k*3.8)*.102,.039*Math.cos(k),-.034*k],
        [.329,.314,.061],k%2?0xe2e6dc:0xf9fbef,.021)
      fold.rotation.set(.19*k-.36,.29*Math.sin(k),.73*k)
    }
  }
}

export function collection(g:Holder){
  const s=group(g,collectionPoint,'bins')
  box(s,[0,.039,0],[6.789,.117,2.203],0xc5c0a9,.051)
  box(s,[0,1.244,-.876],[6.602,2.435,.238],0x6f5844)
  for(let i=0;i<42;i++) box(s,[i*.154-3.157,1.251,-.734],[.136,2.442,.067],i%3===1?0xba8c62:0xc6996b)
  box(s,[0,2.605,0],[6.915,.206,2.539],ink,.046)
  box(s,[0,2.491,0],[6.715,.042,2.324],0xd6b58e)
  box(s,[0,2.552,1.261],[6.722,.021,.025],steel)
  for(const side of [-1,1]){
    box(s,[3.227*side,1.269,.865],[.129,2.487,.145],ink)
    rod(s,[3.227*side,1.879,.865],[3.227*side,2.483,.262],.046,ink)
    box(s,[3.227*side,.194,.865],[.21,.18,.218],steel,.013)
  }
  for(const [i,id] of binKeys.entries()){
    const bin=group(s,[binX(i),0,0],id), col=colours[i]
    example(bin,i)
    box(bin,[0,.827,-.022],[1.091,1.082,.924],col,.067)
    box(bin,[0,.349,-.022],[1.094,.122,.936],col,.041)
    box(bin,[0,1.362,-.022],[1.179,.081,1.013],ink,.033)
    box(bin,[0,1.427,-.022],[1.187,.098,1.012],col,.036)
    box(bin,[0,1.136,.449],[.83,.269,.038],ink,.019)
    box(bin,[0,1.138,.477],[.741,.175,.031],steel,.013).rotation.x=-.18
    box(bin,[0,1.262,.498],[.881,.034,.168],col,.016)
    for(const d of [-1,1]){
      box(bin,[d*.452,.701,.443],[.039,.511,.024],col,.009)
      rod(bin,[d*.409,.209,-.351],[d*.535,.209,-.351],.109,ink)
      rod(bin,[d*.436,.209,.317],[d*.536,.209,.317],.109,ink)
      box(bin,[d*.406,1.378,.517],[.073,.059,.128],ink,.015)
    }
    rod(bin,[-.45,1.379,.562],[.45,1.379,.562],.029,steel)
    emblem(bin,i)
    shade(bin,[0,.105,-.033],1.702,1.355,.64)
  }
  shade(s,[0,.106,0],9.49,4.145,.45)
}
