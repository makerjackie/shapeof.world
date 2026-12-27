import * as T from 'three'
import { ball, box, group, mesh, pipe, rod, shade, type Ink } from '../kit'
import { port, type P } from '../plan'
import { ash, brass, chalk, cup, disc, ink, ivory, oak, plant, profile, shell, table, TAU, walnut, type Host, type Palette } from './forms'

/** The sink bowl is inset into a cut-out worktop. */
function sink(parent:Host,p:Palette){
  const [x,,z]=port.sink
  const g=group(parent,[x,.906,z],'sink')
  shell(g,[0,0,0],[
    [.445,.642,.069,-.038],[.475,.673,.077,.001],[.471,.668,.076,.008],[.425,.622,.062,.006],
    [.415,.608,.059,-.006],[.393,.589,.056,-.166],[.352,.547,.044,-.188],
  ],p.chrome,6,true)
  disc(g,[0,-.185,0],.052,.009,ink)
  disc(g,[0,-.179,0],.043,.009,p.chrome)
  for(let i=0;i<10;i++) {
    const a=i*TAU/10
    disc(g,[Math.cos(a)*.031,-.174,Math.sin(a)*.031],.004,.002,ink,6)
  }
  const tap=group(g,[-.266,0,0])
  disc(tap,[0,.009,0],.034,.018,p.chrome)
  disc(tap,[0,.069,0],.025,.116,p.chrome)
  pipe(tap,[[0,.105,0],[0,.363,0],[.266,.363,0],[.266,.249,0]],.0135,p.chrome,undefined,.094,12)
  disc(tap,[.266,.246,0],.020,.054,p.chrome)
  disc(tap,[.266,.222,0],.016,.012,ink)
  rod(tap,[0,.091,.023],[0,.091,.058],.018,p.chrome)
  rod(tap,[0,.091,.055],[.031,.149,.055],.007,p.chrome)
  for(const [v,w] of [[-.403,.062],[.397,.071]]){
    disc(g,[-.270,w*.5,v],.0305,w,v<0?green:ash)
    disc(g,[-.270,w+.012,v],.016,.032,brass)
    rod(g,[-.270,w+.031,v],[-.232,w+.031,v],.005,p.chrome)
  }
  const pad=group(g,[.054,.019,.439])
  box(pad,[0,.002,0],[.114,.021,.078],'#d2a554',.009)
  box(pad,[0,.018,0],[.114,.01,.078],green,.004)
}

const green='#345c4c'
function hob(parent:Host,p:Palette,north?:Host){
  const g=group(parent,port.hob,'hob')
  table(g,[0,.003,0],.712,.018,.432,ink,.032)
  for(const d of [-1,1]) {
    const a=group(g,[.166*d,.011,-.016])
    profile(a,[0,0,0],[[.133,0],[.135,.002],[.134,.005],[.132,.006],[.132,0]],'#a09e96',32)
    profile(a,[0,.002,0],[[.107,0],[.107,.006],[.090,.006],[.09,0]],p.hob,26)
    for(let i=0;i<2;i++)disc(a,[-.042+i*.083,.004,.187],.016,.007,'#c8c8c7')
  }
  const pot=group(g,[-.166,.018,-.016])
  profile(pot,[0,0,0],[[.001,0],[.086,0],[.113,.018],[.119,.138],[.117,.154],[.108,.154],[.096,.021],[0,.021]],'#c56841',26)
  for(const sign of [-1,1])pipe(pot,[[sign*.107,.12,-.04],[sign*.162,.12,-.04],[sign*.162,.12,.04],[sign*.107,.12,.04]],.009,ink)
  profile(pot,[0,.147,0],[[.115,0],[.124,.008],[.108,.016],[.038,.04],[0,.043]],p.chrome,26)
  disc(pot,[0,.199,0],.024,.033,ink)
  const vent=group(north??parent,[-4.17,1.616,-4.124],'hood')
  box(vent,[0,.084,0],[.851,.13,.466],p.chrome,.021)
  box(vent,[0,.081,.23],[.838,.089,.012],ink,.006)
  box(vent,[0,.005,.005],[.755,.03,.373],'#6b7977',.006)
  for(let i=0;i<12;i++)box(vent,[.058*(i-5.5),-.011,.005],[.014,.006,.308],p.chrome)
  for(const x of [-.30,.30])box(vent,[x,.026,.174],[.115,.031,.04],p.lamp,.007)
  box(vent,[0,.386,-.039],[.371,.514,.34],p.chrome,.016)
  pipe(vent,[[0,.607,-.039],[0,.72,-.039],[-1.14,.72,-.086],[-1.14,.877,-.086]],.078,p.chrome,undefined,.10)
}

function refrigerator(parent:Host,p:Palette){
  const g=group(parent,[-3.069,0,-3.955],'fridge')
  box(g,[0,.939,-.037],[.658,1.86,.680],'#adb7b4',.032)
  for(const [y,h] of [[.356,.62],[1.262,1.166]]) {
    box(g,[0,y,.321],[.663,h,.086],p.ceramic,.024)
    box(g,[-.237,y,.387],[.031,h*.531,.068],p.chrome,.012)
  }
  box(g,[.067,1.435,.368],[.173,.069,.015],ink,.006)
  box(g,[.067,1.435,.379],[.057,.01,.008],p.pilot.fridge,.0013)
  const note=group(g,[.109,1.018,.366]);note.rotation.z=-.14
  box(note,[0,0,.002],[.149,.205,.003],'#f3d496')
  for(let i=0;i<4;i++)box(note,[-.009,.032-i*.022,.004],[.084-i*.008,.003,.002],oak)
  ball(note,[.017,.084,.009],[.041,.041,.022],'#b85b39')
}

function kettle(parent:Host,p:Palette){
  const g=group(parent,[-5.425,.908,-1.66],'kettle')
  disc(g,[0,.014,0],.099,.027,ink)
  profile(g,[0,.023,0],[[0,0],[.076,0],[.091,.034],[.087,.116],[.063,.186],[.059,.201],[0,.204]],p.ceramic,22)
  disc(g,[0,.226,0],.067,.017,p.bronze)
  disc(g,[0,.239,0],.019,.019,ink)
  pipe(g,[[-.068,.062,0],[-.132,.045,0],[-.14,.191,0],[-.053,.176,0]],.016,ink)
  pipe(g,[[.052,.108,0],[.121,.176,0],[.145,.178,0]],.021,p.ceramic)
  box(g,[.07,.016,.071],[.012,.006,.006],p.pilot.kettle,.001)
}

export function kitchen(parent:Host,p:Palette,rear?:Host){
  const g=group(parent,undefined,'kitchen')
  const north=group(rear??parent,undefined,'kitchen')
  // Oak L-shaped cabinets with a recessed toe kick and an inset sink.
  box(g,[-5.493,.334,-2.554],[.557,.665,2.287],walnut,.01)
  box(g,[-5.493,.757,-1.821],[.557,.207,.807],walnut,.006)
  box(g,[-5.493,.757,-3.317],[.557,.207,.74],walnut,.006)
  box(g,[-5.743,.756,-2.58],[.036,.201,.866],oak)
  box(g,[-5.212,.057,-2.559],[.061,.114,2.293],'#593e31')
  box(g,[-4.254,.057,-3.794],[1.765,.114,.059],'#324338')
  shade(g,[-5.163,.003,-2.526],.337,3.569)
  shade(g,[-4.271,.003,-3.786],2.965,.387)
  box(g,[-4.603,.419,-4.067],[2.33,.816,.56],walnut,.007)
  box(north,[-5.307,2.596,-4.212],[.225,.626,.222],'#c1b6a6',.009,'flue')
  for(let i=0;i<4;i++){
    const z=-1.680-.578*i
    box(g,[-5.165,.464,z],[.053,.766,.565],i%2?'#b58b64':ash,.005)
    box(g,[-5.13,.763,z],[.031,.013,.227],p.bronze,.004)
    const x=-5.013+.448*i
    box(g,[x,.469,-3.739],[.437,.776,.053],green,.005)
    box(g,[x,.775,-3.698],[.178,.012,.026],p.bronze,.004)
  }
  for(const [x0,x1,z0,z1] of [
    [-5.799,-3.425,-4.396,-3.68],[-5.799,-5.102,-3.679,-2.894],[-5.799,-5.102,-2.246,-1.364],
    [-5.799,-5.658,-2.894,-2.246],[-5.222,-5.102,-2.894,-2.246],
  ]) box(g,[(x0+x1)/2,.881,(z0+z1)/2],[x1-x0,.052,z1-z0],'#e7dfcf',.004)
  for(let i=0;i<11;i++)for(let j=0;j<4;j++)box(north,[-5.666+i*.208,.997+j*.175,-4.38],[.205,.172,.022],(i+j)%3?'#d9d3bf':'#dfdac8')
  for(const [x,w] of [[-5.197,1.13],[-3.636,.206]]) {
    const wall=group(north,[x,1.991,-4.221])
    box(wall,[0,0,0],[w,.704,.342],ash,.016)
    for(const d of [-1,1]){
      box(wall,[w*d/4,0,.184],[w*.488,.690,.021],'#e2d4bd',.006)
      box(wall,[w*d/4,-.327,.198],[w*.416,.016,.013],walnut)
    }
    box(wall,[0,-.361,.12],[w-.04,.019,.057],p.lamp,.003)
  }
  const rail=group(north,[-5.005,1.45,-4.321])
  rod(rail,[-.313,0,0],[.312,0,0],.009,p.bronze)
  for(let i=-1;i<=1;i++) {
    rod(rail,[i*.127,.006,0],[i*.127,-.216,0],.008,walnut)
    ball(rail,[i*.127,-.248,0],[.066,.087,.026],i===0?ash:p.chrome)
  }
  stackUtensils(g,p)
  sink(g,p); hob(g,p,north); refrigerator(g,p); kettle(g,p)
}

function stackUtensils(parent:Host,p:Palette){
  const g=group(parent,[-5.093,.909,-3.954])
  shade(g,[0,.002,0],.68,.48)
  table(g,[0,.017,0],.451,.032,.291,oak,.035)
  const veg=group(g,[.089,.061,-.016])
  for(let j=0;j<4;j++)ball(veg,[Math.sin(j*1.58)*.05,.009,Math.cos(j*1.58)*.05],[.067,.054,.067],j===3?'#e1a83c':'#b64e37')
  const holder=group(g,[-.157,.036,.044])
  disc(holder,[0,.068,0],.054,.136,p.ceramic)
  disc(holder,[0,.136,0],.044,.002,walnut)
  for(let j=0;j<9;j++)rod(holder,[.009*Math.sin(j),.091,.009*Math.cos(j)],[.069*Math.sin(j),.233+j*.009,.068*Math.cos(j)],.003,ash,undefined,5)
  plant(parent,[-5.52,.908,-3.463],.54,31,'#bc683f','herb')
  for(let j=0;j<3;j++) {
    disc(parent,[-5.457,.914+j*.017,-3.147],.102,.016,p.ceramic)
  }
  cup(parent,[-5.449,.908,-1.928],chalk)
}
