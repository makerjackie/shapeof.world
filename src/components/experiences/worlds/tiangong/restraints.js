import {box,cable,group,plane} from './kit.js'

// Mengtian, CNS launch-day footage (mtr). Stowage changes over time.
// The broad bands and loops are visible. Mounts, ties and seams are inferred.
export function doorDetails(f,m){
 // Break the light cover at the circular window, leaving its clear area free.
 for(const s of [-1,1]){
  box(f,m.line,0,s*.413,.197,.004,.522,.003)
  box(f,m.line,s*.399,0,.197,.49,.005,.003)
  for(const x of [-.56,-.326]){
   box(f,m.sand,x,s*.015,.198,.017,.031,.006).rotation.z=s*.067
  }
  box(f,m.rim,s*.672,0,.164,.042,.125,.041)
 }
}

// The pair of cross straps already on each bag continue around the sides
// to the ceiling fittings. Local +Z points down into the aisle.
export function overheadTies(b,m){
 for(const s of [-1,1]){
  for(const t of [-1,1]){
   const x=.278*s,y=.276*t
   box(b,m.silver,x,y,-.02,.077,.086,.064)
   box(b,m.blue,x,y,.142,.018,.041,.296)
   box(b,m.blue,.263*s,y,.282,.038,.04,.039,.008)
   box(b,m.rim,x,y,.046,.029,.06,.038)
   box(b,m.blue,x,y,.047,.033,.034,.026)
  }
  const x=s*.173
  box(b,m.blue,x,0,.307,.043,.585,.015)
  // Return over the near and far ends of the package.
  for(const t of [-1,1]){
   const y=.411*t
   box(b,m.blue,x,t*.346,.304,.043,.141,.018)
   box(b,m.blue,x,y,.145,.043,.018,.32)
   box(b,m.silver,x,y,-.023,.074,.092,.064)
   box(b,m.rim,x,y,.254,.061,.029,.043)
  }
 }
}

// Keep the projecting loops below the lowest allowed eye point at this end.
export function tiedParcel(b,m,i){
 for(const side of [-1,1]){
  const dx=.078*side
  box(b,m.webbing,dx,.001,.253,.042,.491,.012)
  box(b,m.webbing,dx,.245,.021,.042,.012,.47)
  box(b,m.webbing,dx,-.244,.021,.042,.012,.47)
  box(b,m.silver,dx,-.218,.258,.051,.027,.014)
  // The loose ends bunch above the tied-down row in the reference.
  cable(b,m.webbing,[[dx,.242,.172],[dx+.014,.303,.147],[dx*.49,.341+.007*i,.131],
   [dx*.31,.327,.086],[dx*.67,.29,.062],[dx,.241,.053]],.014,13)
  cable(b,m.webbing,[[dx,.239,.035],[dx*.78,.317,.017],[dx*.26,.324,-.057],
   [dx*.65,.276,-.119],[dx,.24,-.142]],.011,11)
 }
 box(b,m.blue,0,-.097,.244,.242,.049,.015)
 if(i===1){
  plane(b,m.paper,.006,.056,.247,.095,.063)
  box(b,m.blue,.004,.011,.247,.056,.025,.007)
 }
}

// Short, wide cases sit on two restrained trays alongside the centre seam.
export function deckTray(g,m,x,z){
 const b=group(g,x,-1.081,z)
 box(b,m.silver,0,.016,0,.877,.032,.766,.011)
 box(b,m.rim,0,.034,0,.821,.022,.537)
 for(const s of [-1,1]){
  box(b,m.brass,.427*s,.035,0,.024,.018,.758)
  box(b,m.brass,0,.035,.371*s,.858,.018,.021)
  box(b,m.webbing,.247*s,.136,.259,.042,.233,.015)
  box(b,m.webbing,.247*s,.136,-.259,.042,.233,.015)
  for(const t of [-1,1]){
   box(b,m.rim,.247*s,.043,.279*t,.077,.043,.071)
   box(b,m.webbing,.247*s,.249,.239*t,.042,.018,.054)
  }
 }
}
