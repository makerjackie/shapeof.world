import { Shape, ShapeGeometry } from 'three'
import { Bench, fade, surface, type Point } from './fabrication'
import { cap, capTop, deck, JOIN } from './shellSections'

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

  // The centre cushion and pivoting back show a dark shell under the foam.
  // All coplanar inserts have their own small depth step.
  for(const [x,y,w,h,r,a] of [
    [.751,.546,.476,.123,.059,0],[.949,.843,.153,.531,.068,-.226],
    [.876,.832,.056,.309,.027,-.226],[1.014,1.138,.145,.147,.063,0],
  ]) {
    sheet(core,liner,x,y,w,h,r,a,1)
    sheet(core,foam,x,y,w-.014,h-.014,r-.008,a,2)
  }
  sheet(core,liner,.757,.48,.336,.026,.012,0,3)
  sheet(core,liner,.982,.828,.025,.398,.012,-.226,3)
  sheet(core,backing,.773,.424,.218,.129,.026,0,0)
  sheet(core,alloy,.773,.44,.142,.032,.009,0,1)
  sheet(core,backing,.02,.342,2.405,.038,.017)
  sheet(core,alloy,.023,.329,2.381,.006,.001,0,1)
  sheet(core,backing,1.064,.418,.21,.157,.026)
  sheet(core,backing,1.675,.54,1.12,.039,.012)
  sheet(core,alloy,1.675,.523,1.094,.005,.002,0,1)
  sheet(core,backing,2.2,.573,.072,.052,.01)
  // The moulded cross sections of the instrument panel and armrest.
  for(const [x,y,w,h,r,a] of [
    [-1.052,.582,.268,.467,.067,0],[-1.02,.734,.269,.18,.052,-.083],
    [-1.077,.846,.359,.104,.046,-.066],[-1.172,.857,.161,.059,.028,-.21],
    [-.408,.451,.824,.207,.037,0],[-.456,.585,.826,.067,.03,0],
    [-.708,.632,.241,.042,.013,-.22],[.001,.497,.043,.259,.019,-.048],
  ])sheet(core,backing,x,y,w,h,r,a)
  sheet(core,liner,-.159,.622,.34,.109,.038,0,1)
  sheet(core,alloy,-.467,.579,.742,.008,.003,0,1)
  sheet(core,alloy,-1.04,.821,.266,.009,.003,-.066,2)
  sheet(core,liner,-1.037,.744,.231,.054,.024,-.083,1)
  sheet(core,backing,-.188,.478,.303,.106,.019,0,2)

  // Form the hem from the same longitudinal sections as the painted skin.
  for(const [a,b,r] of [[-JOIN,-1.134,.014],[-1.134,-.338,.0065],[-.338,.974,.011],[.974,1.854,.0065],[1.854,JOIN,.013]]) {
    const n=Math.ceil((b-a)*39)
    const route:Point[]=[]
    for(let i=0;i<=n;i++) {
      const u=a+(b-a)*i/n
      const [x,y]=deck(u,z/deck(u,1)[2])
      route.push([x,y-r*.69,z])
    }
    edges.wire(r>.009?alloy:bright,route,r,n,8)
    if(r>.009)edges.wire(backing,route.map(([x,y])=>[x,y-r*1.22,z-.003]),.009,n,6)
  }
  for(const sign of [-1,1]) {
    const path:Point[]=[]
    for(let i=0;i<=38;i++) {
      const y=.16+(capTop(sign,0)-.16)*i/38
      path.push([cap(sign,0,y)[0]-sign*.006,y,z])
    }
    edges.wire(alloy,path,.011,48,7)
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
