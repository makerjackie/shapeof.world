import { Shape, ShapeGeometry } from 'three'
import { Bench, fade, surface, type Point } from './fabrication'
import { centreCuts, sectionProfile } from './section-profile'

/**
 * End grain for the stable centre cut. The viewer can slide the seats, so
 * the cut goes just inside the centre console, clear of both front seats.
 * All coordinates below are fixed to the floor pan, in vehicle metres.
 * Drawing only these exposed faces avoids stencil redraws of the whole car.
 */
export const SECTION=.683
export const clipOffset=(slice:number)=>1.24-1.86*slice-.58*fade(slice,.71,1)
const z=clipOffset(SECTION)+.0005

export function sectionFaces() {
  const core=new Bench(),edges=new Bench(),caseCore=new Bench()
  const foam=surface(0x956b50,.065,.79),liner=surface(0x302723,.17,.61)
  const backing=surface(0x222e37,.43,.46),alloy=surface(0x89959c,.71,.334)
  const bright=surface(0xbac4cc,.63,.27)
  function sheet(b:Bench,mat:typeof liner,x:number,y:number,w:number,h:number,r:number,angle=0,layer=0) {
    const a=w*.5,d=h*.5,k=Math.min(r,a,d)
    const shape=new Shape()
    shape.moveTo(-a+k,-d)
    shape.lineTo(a-k,-d);shape.quadraticCurveTo(a,-d,a,-d+k)
    shape.lineTo(a,d-k);shape.quadraticCurveTo(a,d,a-k,d)
    shape.lineTo(-a+k,d);shape.quadraticCurveTo(-a,d,-a,d-k)
    shape.lineTo(-a,-d+k);shape.quadraticCurveTo(-a,-d,-a+k,-d)
    b.add(new ShapeGeometry(shape,4),mat,[x,y,z+layer*.001],[0,0,angle])
  }

  // Intersections of the real cushions, bridge, vents and dashboard
  // with the clipping plane. Recess the base of each foam or tube insert.
  const fills={shell:backing,trim:liner,tube:alloy,pad:liner}
  for(const [i,[part,loop]] of centreCuts.entries()){
    const shape=new Shape()
    shape.moveTo(loop[0][0],loop[0][1])
    for(const [x,y] of loop.slice(1))shape.lineTo(x,y)
    shape.closePath()
    const section=new ShapeGeometry(shape)
    const depth=z+i*.00018
    core.add(section,fills[part],[0,0,depth])
    if(part==='pad'||part==='tube'){
      section.computeBoundingBox()
      const {min,max}=section.boundingBox!
      const shrink=part==='pad'?.012:.007
      const x=shrink/(max.x-min.x),y=shrink/(max.y-min.y)
      core.add(section,part==='pad'?foam:liner,
        [x*(min.x+max.x)*.5,y*(min.y+max.y)*.5,depth+.00009],[0,0,0],[1-x,1-y,1])
    }
  }
  sheet(core,alloy,.023,.329,2.381,.006,.001,0,5)
  sheet(core,alloy,1.675,.523,1.094,.005,.002,0,5)
  sheet(core,alloy,-1.04,.821,.266,.009,.003,-.066,5)
  sheet(core,liner,-1.037,.744,.231,.054,.024,-.083,5)
  sheet(core,backing,-.827,.845,.024,.219,.007,.202,5)

  // The curves here come from the actual intersection of the Blender
  // sheets with this plane. The front and rear windscreens are thinner.
  for(const [i,line] of sectionProfile.entries()){
    const glass=i===1||i===2||i===3
    const r=glass?.0065:.012
    const route:Point[]=line.map(([x,y])=>[x+(i===5?r*.65:i===6?-r*.65:0),y-(i<5?r*.65:0),z])
    edges.wire(glass?bright:alloy,route,r,Math.max(line.length*2,24),8)
    if(i===0||i===4)edges.wire(backing,route.map(([x,y])=>[x,y-r*1.22,z-.003]),.009,34,6)
  }
  // The second of the three cases sits astride the section plane.
  sheet(caseCore,backing,1.557,.683,.555,.224,.036)
  sheet(caseCore,liner,1.557,.683,.527,.195,.029,0,1)
  const body=edges.finish('Hems','fixed'),room=core.finish('Closed cabin sections','fixed'),bag=caseCore.finish('Case section','fixed')
  body.userData.evPart='shell'
  room.userData.evPart='cabin'
  bag.userData.evPart='cargo'
  room.add(body,bag)
  room.visible=false
  return {root:room,bag}
}
