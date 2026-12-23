// CMSEO, 2019 science guide, fig. 6.1. The 2022 account confirms 22
// standard interfaces. Only the grouping is taken from the early layout.
// Positions and cover details do not describe installed payloads in 2023.
import {box,cyl,group,pi,rod,surface,torus} from './kit.js'

// Platform coordinates [across, axial] in metres, then [angular offset
// in radians, axial] for attachment to the curved resource compartment.
const rows=[10.166,10.954,11.742]
export const wentianSites={
 top:rows.flatMap(z=>[-.816,0,.816].map(x=>[x,z])),
 ram:[...rows.map(z=>[-.815,z]),[0,rows[2]],[.815,rows[2]]],
 zenith:[[.372,12.42]],
 nadir:[[-.19,12.42],[.34,12.42],[-.49,13.15],[0,13.15],[.49,13.15],[-.23,13.88],[.28,13.88]]
}

function adapter(parent,m){
 // A recessed rectangular face with four corner catches. Avoid suggesting
 // an inventory, electrical rating or exact latch pattern.
 box(parent,m.silver,0,.039,0,.509,.091,.491)
 box(parent,m.edge,0,.083,0,.424,.027,.404)
 box(parent,m.gray,0,.096,0,.383,.012,.366)
 for(const s of [-1,1]){
  box(parent,m.lacquer,0,.091,s*.218,.346,.031,.027)
  for(const t of [-1,1]){
   box(parent,m.lacquer,t*.224,.079,s*.19,.045,.047,.063)
   box(parent,m.socket,t*.225,.104,s*.19,.018,.01,.021)
  }
 }
}

export function airlockPlatforms(g,m){
 // The pressure wall is round. The external decks are planar; the
 // Earth-facing centreline must stay open for the EVA port.
 const centre=10.942
 for(const face of [0,pi/2,pi]){
  const deck=surface(g,centre,1.55,face)
  box(deck,m.silver,0,0,0,2.59,.137,2.43)
  box(deck,m.lacquer,0,.075,0,2.539,.054,2.392)
  for(const s of [-1,1]){
   box(deck,m.edge,s*1.27,.096,0,.063,.037,2.389)
   box(deck,m.silver,0,.11,s*1.172,2.51,.043,.042)
   for(const t of [-1,1]){
    rod(deck,m.lacquer,[s*1.145,-.03,t*1.136],[s*.938,-.481,t*1.016],.059)
    box(deck,m.silver,s*1.203,.131,t*1.115,.109,.066,.144)
   }
  }
  if(face===pi){
   for(let j=-2;j<=2;j++)box(deck,m.silver,j*.491,.11,0,.018,.039,2.293)
   continue
  }
  const sites=face===0?wentianSites.ram:wentianSites.top
  for(const [x,z] of sites)adapter(group(deck,x,.102,z-centre),m)
 }
 for(const s of [-1,1]){
  const seam=group(g,s*1.412,1.412,centre)
  seam.rotation.z=-s*pi/4
  box(seam,m.lacquer,0,0,0,.457,.094,2.31)
  box(seam,m.silver,0,.057,0,.102,.061,2.284)
  // Two outboard features on the sunlit flank are visible edge-on.
  // Show just their outline, without assigning an experiment to them.
  const cover=group(g,1.755,.815,rows[1+s])
  cover.rotation.y=pi/2
  box(cover,m.silver,0,0,.078,.346,.358,.134)
  cyl(cover,m.edge,.213,.19,.159,.176,0,0,12)
  cyl(cover,m.lacquer,.414,.218,.284,.216,0,0,10)
  torus(cover,m.silver,.527,.211,.021,0,0,24)
  cyl(cover,m.foil,.568,.167,.042,.167,0,0,16)
 }
}

export function resourceSites(g,m,mid,r,slope){
 for(const [a,sites] of [[pi/2,wentianSites.zenith],[-pi/2,wentianSites.nadir]]){
  for(const [offset,z] of sites){
   const radius=r+(mid-z)*Math.tan(slope)
   const seat=surface(g,z,radius+.067,a-offset)
   seat.rotation.order='ZXY';seat.rotation.x=slope
   box(seat,m.lacquer,0,-.04,0,.544,.116,.535)
   adapter(seat,m)
  }
 }
}
