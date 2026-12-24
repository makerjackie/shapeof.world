import * as T from 'three'
import {cos,sin,pi,tau,mesh,box,cyl,torus,group,cable,plane,labelTex,random,weld} from './kit.js'
import {evaDiameters} from './dimensions.js'
import {pointInStation,doors,heading} from './transit.js'

// A short transfer chamber. The corner panels meet along a rounded cube.
// Six real openings in the mesh. Three lead to walkable pressurised rooms.
// The other three end in covers to make the boundary of this tour visible.
function dome(mat,g){
 const plane=new T.PlaneGeometry(2,2,36,36),p=plane.attributes.position
 const a=plane.index.array,visible=[]
 for(let i=0;i<a.length;i+=3){
  let r=0
  for(let j=0;j<3;j++){
   const k=a[i+j]
   r+=Math.hypot(p.getX(k),p.getY(k))
  }
  if(r>3*.604)visible.push(a[i],a[i+1],a[i+2])
 }
 plane.setIndex(visible)
 for(let i=0;i<p.count;i++){
  let x=p.getX(i),y=p.getY(i),s=Math.min(1,1.227/Math.hypot(x,y,1))
  p.setXYZ(i,x*s,y*s,-s)
 }
 plane.computeVertexNormals()
 mesh(g,plane,mat)
}
function seal(b,m,r,kind){
 cyl(b,m.ink,-1.068,r+.04,.086,r+.04,0,0,64)
 cyl(b,m.shell,-1.014,r,.06,r,0,0,64)
 const rim=kind===5?evaDiameters.tianhe/2+.014:.39
 torus(b,m.rim,-.979,rim,.014)
 if(kind!==5){
  torus(b,m.silver,-.977,.149,.028)
  cyl(b,m.ink,-.968,.133,.03,.133)
  cyl(b,m.black,-.949,.107,.015,.107)
 }else{
  torus(b,m.rim,-.946,.203,.03)
  cyl(b,m.rim,-.952,.078,.057,.078)
 }
 for(let k of [-1,1]){
  box(b,m.silver,k*.258,0,-.967,.146,.098,.032,.011)
  box(b,m.ink,k*.258,0,-.938,.114,.061,.035)
  cable(b,m.handle,[[k*.266,-.104,-.986],[k*.266,-.084,-.901],[k*.266,.068,-.901],[k*.266,.105,-.986]],.018,12)
 }
}
// A DoubleSide material alone does not fix a diffuse bake. The sleeve
// must face into the passage so that its texels receive the cabin light.
function innerSurface(tube){
 const geo=tube.geometry.clone(),indices=geo.index.array
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i];indices[i]=indices[i+1];indices[i+1]=a
 }
 const n=geo.getAttribute('normal')
 for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i))
 tube.geometry=geo
}
function sleeve(b,m,id){
 const d=doors[id]
 // Join the interior hatch at d + 0.034. A small overlap covers the jamb.
 const wall=cyl(b,m.shell,-(d+1.047)/2,.534,d-.905,.532,0,0,56,true)
 innerSurface(wall)
 const lip=id===0?1:3
 for(let k=0;k<lip;k++){
  const a=-1.165-k*.342
  torus(b,m.rim,a,.525,.021,0,0,42)
  torus(b,m.handle,a+.026,.523,.015,0,0,42)
  if(k===0||k===2)torus(b,m.light,a-.019,.518,.006,0,0,42)
 }
 for(let i=0;i<3;i++){
  const t=group(b);t.rotation.z=i*tau/3+.163
  const from=-.911,to=-d-.114
  for(let k of [0,1]){
   const x=k*.044
   cable(t,k?m.handle:m.sleeve,[[x,.52,from],[x,.472,from-.148],[x-.008,.46,(from+to)*.5],[x+.018,.469,to+.172],[x,.515,to]],k?.021:.012,19)
  }
  for(let j=0;j<3;j++){
   const z=from-.131-(from-to-.258)*j*.5
   box(t,m.webbing,.024,.488,z,.093,.043,.024)
  }
 }
}
export function junction(m){
 const chamber=group(),rnd=random(724)
 const names=['天和','问天','梦天','前向','径向','出舱口']
 for(let i=0;i<6;i++){
  const b=group(chamber)
  if(i===0)b.rotation.y=pi
  if(i===1||i===2)b.rotation.y=-heading[i]
  if(i===4||i===5)b.rotation.x=i===4?-pi/2:pi/2
  dome(m.front,b)
  innerSurface(cyl(b,m.ink,-1.004,.679,.06,.68,0,0,64,true))
  torus(b,m.silver,-.976,.609,.099,0,0,64)
  torus(b,m.handle,-.94,.599,.071,0,0,64)
  torus(b,m.rim,-.874,.594,.019)
  torus(b,m.brass,-.929,.527,.014)
  const base=group(b)
  for(let j=0;j<16;j++){
   const bar=group(base)
   bar.rotation.z=j*tau/16
   box(bar,m.ink,0,.635,-.895,.044,.058,.042)
   cyl(bar,m.silver,-.867,.013,.018,.013,0,.634,10)
   if(j%2&&j%3){
    cyl(bar,m.line,-.948,.029,.047,.031,.031,.714,10)
    cyl(bar,m.ink,-.919,.016,.03,.019,.031,.714,10)
   }
  }
  for(let k of [-1,1]){
   const s=group(b,k*.718,0,-.914)
   for(let j of [-1,1])box(s,m.rim,0,.191*j,-.034,.068,.096,.056,.011)
   cable(s,i<3?m.blue:m.silver,[[0,-.194,-.04],[-k*.055,-.171,.086],[-k*.052,.147,.086],[0,.195,-.04]],.019,20)
   for(let t of [1,-1]){
    const r=group(b,k*.615,t*.522,-.918)
    r.rotation.z=-k*t*.756
    box(r,m.frame,0,0,.023,.198,.249,.048,.022)
    box(r,m.ivory[(i+1)%4],0,0,.05,.162,.218,.057,.025)
    box(r,m.blue,0,t*.019,.083,.168,.024,.015)
    if(i<3){
     for(let q=0;q<2;q++){
      const x=k*(.041+.038*q)
      cable(r,q?m.handle:m.strap,[[x,.066,.06],[x,.101,.095],[x-k*.048,.142,.133+rnd()*.048],[x,.163,.09]],.009,12)
     }
    }
   }
  }
  // Soft task light above the three labels. This is display lighting.
  if(i<3){
   box(b,m.rim,0,.781,-.827,.331,.061,.058,.006)
   box(b,m.light,0,.77,-.797,.306,.041,.014).rotation.x=.44
  }
  box(b,m.rim,0,.714,-.888,.372,.12,.039,.012)
  const plate=labelTex(names[i],i<3?'#143567':'#52381f','#f8f5ea',97)
  plane(b,plate,0,.714,-.865,.351,.097)
  if(i<3)sleeve(b,m,i)
  else seal(b,m,.519,i)
 }
 return weld(chamber)
}
export function poseRoom(root,i,linked){
 root.position.set(...(linked?pointInStation(i,[0,0,0]):[0,0,0]))
 root.rotation.y=linked?-heading[i]:0
}
