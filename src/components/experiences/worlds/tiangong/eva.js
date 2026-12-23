import {box,cable,cos,cyl,group,pi,rod,sin,tau,torus} from './kit.js'
import {evaDiameters} from './dimensions.js'

// An EVA hatch is not a docking assembly. The circular seal has the
// published clear diameter. The cover, catches and rail are illustrative.
// Local +Z points out of the hull on both the zenith and nadir faces.
export function evaHatch(parent,m,id,z=0){
 const node=id==='tianhe'
 const frame=group(parent,0,node?1.41:-1.473,z)
 frame.rotation.x=node?-pi/2:pi/2
 const r=evaDiameters[id]/2,flange=r+.196,rail=r+.413
 cyl(frame,m.lacquer,-.073,flange+.092,.255,flange,0,0,64)
 cyl(frame,m.edge,.057,flange,.035,flange,0,0,64)
 cyl(frame,m.silver,.081,flange-.025,.025,flange-.025,0,0,64)
 cyl(frame,m.sheet,.092,r-.01,.023,r-.01,0,0,64)
 torus(frame,m.socket,.103,r+.018,.018,0,0,64)
 torus(frame,m.lacquer,.109,r+.067,.031,0,0,64)
 torus(frame,m.silver,.119,r-.053,.012)
 for(let i=0;i<12;i++){
  const seat=group(frame)
  seat.rotation.z=i*tau/12
  box(seat,m.edge,0,flange-.038,.107,.076,.086,.029)
  cyl(seat,m.silver,.128,.018,.02,.018,0,flange-.042,8)
 }
 for(const s of [-1,1]){
  const x=s*(r-.151)
  for(const v of [-1,1])box(frame,m.edge,x,.096*v,.114,.06,.071,.03)
  cable(frame,m.silver,[[x,-.096,.121],[x,-.095,.167],[x,.095,.167],[x,.096,.121]],.016)
 }
 // The annular handrail stands off from the hull, clear of the cover.
 torus(frame,m.rail,.356,rail,.024,0,0,64)
 for(let j=0;j<8;j++){
  const a=tau*(j+.5)/8,u=cos(a),v=sin(a)
  rod(frame,m.lacquer,[u*flange,v*flange,.01],[u*rail,v*rail,.356],.024)
  cyl(frame,m.silver,.347,.044,.042,.043,rail*u,rail*v,10)
 }
 return frame
}
