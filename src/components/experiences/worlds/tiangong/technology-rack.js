import {box,cable,cyl,glow,group,map,pi,rod,torus,weld} from './kit.js'

// 2019 science handbook, p. 46, fig. 5.13 and table 5.12. Metres,
// width × height × depth. The pitch follows from the three unit heights.
// Hardware layout follows the particular example in Wang et al. fig. 17,
// not a manifest. Each column occupies seven slots in that photograph.
export const payloadSize={width:.440,depth:.600,heights:[.160,.331,.502]}
const {width,depth,heights}=payloadSize
const pitch=heights[1]-heights[0]
const half=(pitch*6+heights[0])*.5
const layout=[[1,1,2,1,2],[1,2,2,1,1]]
export const payloadUnits=layout.flatMap((column,i)=>{
 let edge=half
 return column.map((size,j)=>{
  const height=heights[size-1]
  const unit={x:i?.229:-.229,y:edge-height/2,height,size,
   stirling:i===0&&j===4,draw:i===0&&j===0?1:i===1&&j===2?2:0}
  edge-=pitch*size
  return unit
 })
})

// The two separated units move parallel to their own guides. The gap
// after withdrawal is purely for viewing.
export function trialPositions(u){
 const frame=-.34*u
 return {frame,panels:payloadUnits.filter(p=>p.draw).map(p=>({
  x:p.x,y:p.y,z:frame+(p.draw===1?.838:1.13)*u
 }))}
}
function railHandle(g,m,x,y){
 box(g,m.rim,x,y,.002,.052,.137,.004)
 box(g,m.mat,x,y,.004,.04,.108,.004)
 for(const sign of [-1,1]){
  const at=y+sign*.055
  box(g,m.silver,x,at,.022,.023,.017,.044,.003)
  cyl(g,m.frame,.043,.011,.009,.009,x,at,9)
  cyl(g,m.ink,.006,.0035,.004,.0035,x+.017,at,6)
 }
 rod(g,m.silver,[x,y-.055,.04],[x,y+.055,.04],.009,10)
 rod(g,0x20302b,[x,y-.039,.04],[x,y+.039,.04],.012,12)
}
function unitFace(parent,m,tag,unit,full){
 const {x,y,height,stirling}=unit
 const g=group(parent,x,y,0)
 if(full){
  // The body and front plate together fill the published envelope.
  box(g,m.frame,0,0,-(depth+.013)*.5,width-.008,height-.009,depth-.013)
  for(const side of [-1,1]){
   box(g,m.rim,side*(width/2-.003),-height*.30,-.314,.005,.018,.523)
   for(let i=0;i<12;i++){
    const v=-.114-.022*i
    box(g,m.mat,side*(width/2-.003),.012,v,.002,.044,.007)
   }
   for(const z of [-.044,-.56])box(g,m.silver,0,side*(height/2-.003),z,width-.008,.003,.018)
   box(g,m.ink,side*.095,0,-depth+.0005,.098,.065,.001)
  }
 }
 box(g,m.ivory[unit.size===1?0:1],0,0,-.0065,width,height,.013,.003)
 for(const s of [-1,1]){
  railHandle(g,m,s*.113,stirling?.008:0)
  for(const t of [-1,1]){
   const yy=t*(height/2-.018)
   cyl(g,m.ink,.001,.0045,.004,.0045,s*.204,yy,8)
   cyl(g,m.silver,.003,.0025,.002,.0025,s*.204,yy,6)
  }
 }
 if(stirling){
  tag(g,'斯特林热电转换试验装置',0,.122,.001,.294,.031)
  for(const s of [-1,1]){
   const x=s*.102
   cyl(g,m.black,.018,.038,.036,.032,x,-.097,16)
   torus(g,m.silver,.039,.022,.004,x,-.097,16)
  }
 }else if(x>0&&y>.50){
  box(g,m.rim,0,.018,.003,.112,.079,.006)
  for(const k of [-1,0,1])for(const t of [-1,1])cyl(g,m.ink,.008,.006,.004,.006,.027*k,.017+t*.019,9)
 }else{
  const y0=height/2-.025
  box(g,m.silver,0,y0,.0007,.093,.004,.001)
  for(let k=0;k<3;k++)box(g,m.rim,(k-1)*.011,y0-.018,.0007,.007,.007,.001)
 }
}
function headers(g,m,tag,name){
 box(g,m.shell,0,.7,-.016,.928,.196,.031)
 tag(g,name,0,.751,.001,.364,.055)
 // The two connector fields in fig. 17 are different. Both dark sockets
 // are on the right-hand panel, on opposite sides of the tethered caps.
 for(const x of [-.267,.226]){
  box(g,m.rim,x,.659,.002,.297,.104,.01,.003)
  box(g,m.frame,x,.659,.008,.287,.096,.007,.002)
 }
 for(const x of [.104,.352]){
  cyl(g,m.black,.024,.022,.025,.022,x,.66,18)
  torus(g,m.ink,.037,.019,.002,x,.66,16)
  box(g,m.rim,x,.658,.037,.023,.002,.002)
 }
 for(const x of [-.39,-.317,.222,.282])for(const row of [-1,1]){
  const right=x>0,r=right?.019:.014,y=.66+row*.026
  box(g,m.silver,x,y,.015,.042,.041,.009)
  cyl(g,m.brass,.028,r,.022,r*.82,x,y,12)
  cyl(g,right?m.rim:0x903320,.04,r*.56,.004,r*.56,x,y,11)
  const lift=right&&row>0?.059:.023
  cable(g,m.mat,[[x-r,y,.022],[x-r,y+lift*.72,.039],
   [x+.002,y+lift,.045],[x+r,y+lift*.72,.033],[x+r,y,.02]],.0016,12)
 }
 for(let row=-1;row<=1;row++)for(let col=0;col<4;col++){
  const x=-.251+col*.028,y=.66+row*.028
  box(g,m.silver,x,y,.014,.026,.025,.006)
  cyl(g,m.ink,.019,.0055,.005,.005,x,y,9)
 }
 for(const x of [-.436,-.103,.06,.399])for(const i of [-1,0,1])
  cyl(g,m.ink,.001,.004,.004,.004,x,.66+i*.024,7)
}
function pipes(g,m){
 box(g,m.mat,0,-.694,-.053,.933,.194,.016)
 box(g,m.frame,0,-.775,-.011,.964,.029,.089)
 // A thin line crosses the fixed lower-left panel, clear of its grips.
 cable(g,0x5668a1,[[-.475,.066,.005],[-.419,.013,.047],[-.336,-.014,.065],
  [-.172,-.061,.064],[-.084,-.073,.044],[.001,-.064,.008]],.0017,17)
 for(const s of [-1,1]){
  const inlet=s*.316
  box(g,m.rim,inlet,-.691,-.033,.197,.097,.043,.005)
  for(let i=0;i<3;i++){
   const x=s*(.247+i*.062),y=-.711+(i%2)*.061
   cyl(g,m.silver,-.001,.022,.043,.027,x,y,12)
   torus(g,i===1?m.brass:m.ink,.021,.017,.004,x,y,12)
   cyl(g,i===2?0x8d1a1b:m.mat,.023,.012,.008,.012,x,y,9)
   if(i===2)continue
   cable(g,m.line,[[x,y,.023],[x-s*.012,y+.009,.043],[x-s*.058,-.737,.034],
    [s*.188,-.743,.02],[s*.158,-.714,.005]],.006,12)
  }
  const x=-.229+s*.102,tx=x+.429
  cable(g,m.line,[[x,-.5245,.04],[x,-.554,.064],[x+.053,-.579,.071],
   [x+.252,-.627,.065],[tx-.016,-.66,.046],[tx,-.678,.008]],.008,21)
  cyl(g,m.silver,.046,.013,.021,.012,x,-.5245,12)
  cyl(g,m.silver,-.003,.016,.048,.016,tx,-.678,12)
  box(g,m.silver,s*.148,-.723,-.018,.038,.084,.053)
 }
 rod(g,m.silver,[-.174,-.719,.013],[.166,-.719,.013],.019,12)
 for(let i=0;i<9;i++){
  const x=(i-4)*.035
  rod(g,i%3===0?m.brass:m.rim,[x-.008,-.719,.013],[x+.008,-.719,.013],.025,9)
 }
}
// A labelled face is placed over the deck only while the visitor examines
// it. Its mount and orientation are illustrative. No static light-map,
// panorama or permanently open hole is implied by this inspection layer.
export function technologyRack(parent,m,tag,name,study){
 const rack=group(parent),frame=group(rack)
 const moving=study?[group(rack),group(rack)]:[]
 if(study){
  box(frame,m.mat,0,0,-.622,.97,1.62,.036)
  for(const x of [-.475,0,.475]){
   box(frame,m.rim,x,0,-.304,x===0?.015:.032,1.605,.6)
  }
  for(const {x,y,height} of payloadUnits){
   box(frame,m.silver,x,y-height/2-.005,-.303,.445,.005,.598)
  }
  box(frame,m.shell,0,.703,-.333,.948,.189,.569)
  box(frame,m.shell,0,-.708,-.341,.948,.192,.526)
 }else{
  box(frame,m.ink,0,0,-.064,.985,1.63,.086)
  box(frame,m.mat,0,0,-.018,.941,1.202,.012)
 }
 headers(frame,m,tag,name)
 for(const x of [0,-.473,.473]){
  box(frame,m.rim,x,0,-.009,x===0?.014:.035,1.603,.019)
  for(let j=-3;j<=3;j++)for(let k of [-1,1]){
   cyl(frame,m.ink,.003,.004,.006,.004,x,j*pitch+k*.066,7)
  }
 }
 for(const y of [-.802,.805])box(frame,m.silver,0,y,-.01,.983,.019,.023)
 for(const p of payloadUnits)unitFace(study&&p.draw?moving[p.draw-1]:frame,m,tag,p,study)
 pipes(frame,m)
 if(!study)return weld(rack)
 const pieces=[frame,...moving]
 pieces.forEach(weld)
 // Short depth-tested marks stay between each slot and the back of its
 // unit, even when viewed edge-on or from behind the rack.
 const amber=glow(0xffc883)
 const guides=trialPositions(0).panels.map(({x,y})=>{
  const marks=group(rack,x,y,0)
  for(const side of [-1,1])for(let j=0;j<8;j++)
   box(marks,amber,side*.207,0,(j+.5)/8,.003,.003,.053)
  marks.visible=false
  return weld(marks)
 })
 function stage(t){
  const s=trialPositions(map(t,0,1))
  frame.position.z=s.frame
  moving.forEach((part,i)=>{
   part.position.z=s.panels[i].z
   const gap=part.position.z-depth-s.frame
   guides[i].visible=gap>.002
   guides[i].position.z=s.frame
   guides[i].scale.z=Math.max(.0001,gap)
  })
 }
 return {rack,pieces,guides,stage}
}
export function deckStudy(room,m,tag,item){
 const [x,y,z]=item.pin
 const panel=group(room,x,y,z)
 panel.rotation.x=-pi/2
 const front=technologyRack(panel,m,tag,item.name,false)
 front.rotation.z=pi/2
 return panel
}
