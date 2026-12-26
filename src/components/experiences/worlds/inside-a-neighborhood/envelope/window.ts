import * as T from 'three'
import { ball, box, group, mat, mesh, pipe, rod } from '../kit'
import { back, front, sill, stile } from './lens'
import { rect, section, type Surfaces } from './surfaces'

/** Each half of the dark aluminium profile stays with the adjacent pane. */
function frame(g:T.Group,d:number,m:Surfaces) {
  const base=sill, top=base+.042
  section(g,[[d*.012,base],[d*.0565,base],[d*.0565,base+.028],[d*.054,base+.033],
    [d*.024,top],[d*.012,top]],m.profile,back,front,undefined,[
      rect(d*.014,d*.031,base+.002,top-.004),
      [[d*.033,base+.002],[d*.0545,base+.002],[d*.0545,base+.027],
        [d*.052,base+.031],[d*.033,base+.036]],
    ])
  for(const [a,b] of [[back,stile-.042],[stile+.042,front]]){
    section(g,rect(d*.011,d*.019,top,top+.011),m.bronze,a,b)
    section(g,[[d*.011,top+.011],[d*.019,top+.011],[d*.019,top+.015],[d*.011,top+.021]],m.rubber,a,b)
  }
  // Rebate at top and bottom of the horizontal transom accepts the edge of each unit.
  section(g,rect(d*.012,d*.028,sill+.4,sill+.442),m.profile,back,front,undefined,[
    rect(d*.014,d*.026,sill+.402,sill+.417),rect(d*.014,d*.026,sill+.419,sill+.440)])
  for(const z of [stile-.021,stile+.021]) {
    const rail=group(g,[0,0,z])
    rail.rotation.x=-Math.PI/2
    for(const [low,high] of [[1.002,1.36],[1.402,1.72]]) {
      section(rail,[[d*.012,-.02075],[d*.029,-.02075],[d*.0305,-.01925],
        [d*.0305,.01925],[d*.029,.02075],[d*.012,.02075]],m.profile,low,high,undefined,[
        rect(d*.014,d*.0285,-.01875,-.001),rect(d*.014,d*.0285,.001,.01875)],high===1.72?'top':'none')
    }
  }
  for(const z of [stile-.042,stile+.042]){
    box(g,[d*.0145,1.367,z],[.007,.706,.008],m.rubber,.0012)
  }
  for(const y of [sill+.4,sill+.442]){
    for(const [a,b] of [[back,stile-.042],[stile+.042,front]]){
      box(g,[.0145*d,y,(a+b)/2],[.007,.01,b-a+.00042],m.rubber,.001)
    }
  }
}

function handle(g:T.Group,m:Surfaces) {
  const z=stile-.025
  for(const y of [1.52,1.634]){
    rod(g,[.0305,y,z],[.033,y,z],.0145,m.rubber,undefined,24)
    rod(g,[.033,y,z],[.037,y,z],.014,m.bronze,undefined,28)
    rod(g,[.037,y,z],[.042,y,z],.011,m.bronze,undefined,28)
  }
  pipe(g,[[.04,1.52,z],[.0728,1.52,z],[.0728,1.634,z],[.04,1.634,z]],.009,m.bronze,undefined,.011,18)
  for(const y of [1.536,1.618])rod(g,[.0728,y,z],[.0728,y+.002,z],.0095,m.alloy,undefined,20)
}

function spacers(g:T.Group,m:Surfaces) {
  for(const y of [sill+.004,sill+.035,sill+.413,sill+.425])
    section(g,rect(-.012,.012,y,y+.003),m.rubber)
  for(const z of [stile-.032,stile-.009,stile+.009,stile+.032])
    box(g,[0,1.361,z],[.024,.718,.0035],m.rubber)
  for(const [a,b] of [[back,stile-.042],[stile+.042,front]]){
    const z=(a+b)/2,depth=b-a
    box(g,[0,1.007,z],[.022,.01,depth],m.rubber,.001)
    for(const [y,d] of [[1.012,1],[1.368,-1],[1.394,1]]){
      box(g,[0,y+d*.0015,z],[.012,.003,depth],m.rubber)
      section(g,rect(-.005,.005,y+d*.003,y+d*.009),m.bright,a,b,undefined,[
        rect(-.004,.004,y+d*.004,y+d*.008)])
      for(const s of [-1,1])box(g,[.0055*s,y+.006*d,z],[.001,.006,depth],m.rubber)
      // The exposed ends of the hollow spacer reveal a desiccant fill.
      const side=a===back?a+.00087:b-.00087
      for(let row=0;row<2;row++)for(let j=0;j<5;j++){
        ball(g,[(j-2)*.00154,y+(.0051+.00175*row)*d,side],[.0015,.00161,.0015],
          (j+row)%2?'#cdab76':'#e3c492',undefined,7)
      }
      for(let at=a+.012;at<b-.008;at+=.011)
        box(g,[0,y+d*.00907,at],[.0011,.00016,.0022],m.rubber)
    }
    const edge=a===back?b-.004:a+.004
    box(g,[0,1.366,edge],[.012,.708,.008],m.rubber)
    box(g,[0,1.366,edge+(a===back?-.004:.004)],[.009,.707,.001],m.bright)
  }
}

/** Solid 5 mm lites with a tinted, polished edge. The only transparency is through glass. */
function glazing(g:T.Group,d:number){
  const glass=mat('#9fbeca',.11,.16,{transparent:true,opacity:.36,depthWrite:false,envMapIntensity:1.38,vertexColors:true})
  const edge=mat('#588e8c',.14,.27,{emissive:'#28686a',emissiveIntensity:.22})
  for(const [a,b] of [[back,stile-.042],[stile+.042,front]])for(const [low,high] of [[1.012,1.368],[1.394,1.72]]){
    const x=d*.0085,h=high-low,w=b-a,y=(low+high)/2,z=(a+b)/2
    const geom=new T.BoxGeometry(.005,h,w,1,8,6)
    const p=geom.attributes.position
    const tint=new Float32Array(p.count*3)
    for(let k=0;k<p.count;k++){
      const q=y+p.getY(k)+.6*(z+p.getZ(k))
      const v=.63+.4*(y+p.getY(k)-1)+.44*Math.exp(-((q-1.46)**2)/.009)
      tint[k*3]=v*.87;tint[k*3+1]=v;tint[k*3+2]=v*1.1
    }
    geom.setAttribute('color',new T.BufferAttribute(tint,3))
    mesh(g,geom,glass,[x,y,z])
    const cut=a===back?a:b
    box(g,[x,y,cut],[.005,h,.00068],edge,.00025)
    if(high===1.72)box(g,[x,high,z],[.005,.00068,w],edge,.00025)
  }
}

export function glazingUnit(inner:T.Group,outer:T.Group,spacer:T.Group,m:Surfaces){
  frame(inner,1,m);frame(outer,-1,m)
  handle(inner,m)
  spacers(spacer,m)
  glazing(inner,1);glazing(outer,-1)
}
